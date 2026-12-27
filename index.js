import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import z from '@deepseek-ai/schemastery';
import { credentialKey } from '@deepseek-ai/dsh-credentials';
import { LlmError, resolveImageAttachmentAccess } from '@deepseek-ai/dsh-llm';
import { PiAiAdapter } from '@deepseek-ai/dsh-llm-pi-ai';
import { openAIResponsesApi } from '@earendil-works/pi-ai/api/openai-responses.lazy';
import { BASE, ROUTE, TITLE, appendJournal, getKimi, journalEntry, quotaWindows, requestSummary, sanitizeRequestBody, selectModels, toPiModel, validateConnection } from './core.js';

export const name = ROUTE;
export const inject = ['llm', 'credentials', 'connection', 'settings'];
export const Config = z.object({ providers: z.dict(z.object({ enabled: z.boolean().default(true) })).default({}).volatile() });
const key = credentialKey(ROUTE, 'subscription');
const path = ['providers', ROUTE];
const DRAFT_TTL_MS = 5 * 60 * 1000;
// Снимок каталога старше этого срока перечитывается в фоне: новые модели Kimi появляются без ручного обновления.
const CATALOG_TTL_MS = 6 * 60 * 60 * 1000;
const errors = /^(?:INVALID_KEY|INVALID_PLAN|INVALID_REQUEST|INVALID_CATALOG|NO_MODELS|INVALID_RESPONSE|NETWORK_ERROR|NOT_CONNECTED|BUSY|DRAFT_EXPIRED|QUOTA_UNAVAILABLE|KIMI_HTTP_\d{3})$/;

// Определяет каталог профиля: переменная DSH_PROFILE_DIR, иначе DSH_HOME/profiles/<профиль>.
function journalDir() {
  if (process.env.DSH_PROFILE_DIR) return process.env.DSH_PROFILE_DIR;
  if (process.env.DSH_HOME) return join(process.env.DSH_HOME, 'profiles', process.env.DSH_PROFILE ?? 'desktop');
  return join(homedir(), '.dsh', 'profiles', process.env.DSH_PROFILE ?? 'desktop');
}

// Дописывает диагностическую запись об отказе Kimi Code в журнал профиля, не прерывая запрос.
function writeJournal(entry) {
  try {
    appendJournal(journalDir(), entry);
  } catch (error) {
    console.error('kimi-code journal:', error?.message ?? error);
  }
}

// Извлекает название модели из тела запроса без чтения промптов и вложений.
// Читает ограниченное по размеру JSON-тело без передачи ошибок разбора клиенту.
async function readInput(request) {
  try {
    const text = await request.text();
    if (text.length > 2048) throw new Error();
    return JSON.parse(text);
  } catch { throw new Error('INVALID_REQUEST'); }
}

// Не пересылает ключ при перенаправлении; тело отказа пишет в журнал, наружу отдаёт только статус.
async function inferenceFetch(input, init) {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (!Object.values(BASE).some(base => `${base}/responses` === url.href)) throw new Error('Unexpected Kimi Code endpoint');
  const started = Date.now();
  const sanitized = sanitizeRequestBody(init?.body);
  const requestBody = sanitized.body;
  let response;
  try {
    response = await fetch(input, { ...init, body: requestBody, redirect: 'error' });
  } catch (error) {
    if (error?.name !== 'AbortError') {
      writeJournal(journalEntry({ status: 0, url: url.href, method: 'POST', body: requestBody, removedEmptyParts: sanitized.removed || undefined, request: requestSummary(requestBody), durationMs: Date.now() - started, error: 'NETWORK_ERROR', details: error?.message ?? String(error) }));
    }
    throw error;
  }
  if (response.ok) return response;
  let details = '';
  try { details = (await response.text()).slice(0, 4096); } catch {}
  writeJournal(journalEntry({
    status: response.status, url: url.href, method: 'POST', body: requestBody,
    removedEmptyParts: sanitized.removed || undefined,
    requestId: response.headers.get('x-request-id') ?? response.headers.get('request-id'),
    durationMs: Date.now() - started,
    error: `Kimi Code HTTP ${response.status}`, details,
    request: requestSummary(requestBody),
  }));
  const code = response.status === 402 ? 'insufficient_quota' : undefined;
  return Response.json({ error: { message: `Kimi Code HTTP ${response.status}`, code } }, { status: response.status });
}

// Использует штатный Responses-транспорт, проекцию вложений и воспроизведение инструментов DSH.
function buildProfiles(grant) {
  const rows = grant?.rows ?? [];
  const models = rows.map(row => toPiModel(grant.region, row));
  const api = openAIResponsesApi();
  const provider = {
    id: ROUTE, name: TITLE,
    auth: { apiKey: { name: TITLE, resolve: async ({ credential }) => ({ auth: { apiKey: credential?.key }, source: TITLE }) } },
    getModels: () => models,
    stream: (model, context, options) => api.stream(model, context, { ...options, fetch: inferenceFetch }),
    streamSimple: (model, context, options) => api.streamSimple(model, context, {
      ...options, fetch: inferenceFetch, reasoning: options?.reasoning ?? rows.find(row => row.id === model.id)?.effort ?? undefined,
    }),
  };
  return new Map([[ROUTE, {
    provider: ROUTE, displayName: TITLE, piProvider: provider,
    apiKey: grant?.apiKey, modelErrors: new Map(), configuredMaxTokens: new Map(), streamIdleTimeoutMs: 300000,
    // Kimi Code отклоняет тело больше 2 МБ: бюджет изображений держим с запасом под текст и инструменты.
    // requestImageBudgetCount обязателен для PiAiAdapter (иначе расчёт бюджета даёт NaN), а maxImageBytes — внутреннее поле профиля.
    maxRequestImageBytes: 1048576, maxRequestImages: 5, imageOffloadCountQuantum: 5,
    requestImageBudgetCount: 5, requestImagePixelBudget: 4194304, maxImageBytes: 786432,
  }]]);
}

// Проверяет доступность реальных API-ручек провайдера моделей и публикует вердикт в __DEVOS_API_HEALTH__.
function reportKimiApiHealth(ctx) {
  const handles = [
    { id: 'llm.registerConfigurableProviders', kind: 'critical', ok: typeof ctx?.llm?.registerConfigurableProviders === 'function' },
    { id: 'credentials.readRecord', kind: 'critical', ok: typeof ctx?.credentials?.readRecord === 'function' },
    { id: 'connection.fetch.register', kind: 'critical', ok: typeof ctx?.connection?.fetch?.register === 'function' },
    { id: 'settings.configure', kind: 'critical', ok: typeof ctx?.settings?.configure === 'function' },
  ];
  const missing = handles.filter(h => !h.ok && h.kind === 'critical').map(h => h.id);
  const store = globalThis.__DEVOS_API_HEALTH__ || (globalThis.__DEVOS_API_HEALTH__ = Object.create(null));
  store['@devos-dsh/dsh-kimi-code'] = {
    ...(store['@devos-dsh/dsh-kimi-code'] || {}),
    host: { version: '0.1.4', ok: missing.length === 0, handles, missing, degraded: [], checkedAt: Date.now() },
  };
}

// Регистрирует один подписочный маршрут; ключ и проверенный каталог хранятся вместе в DSH credentials.
export async function apply(ctx, config) {
  reportKimiApiHealth(ctx);
  const read = async () => (await ctx.credentials.readRecord(key))?.payload;
  const enabled = () => config.providers.get()[ROUTE]?.enabled === true;
  const settingsNs = ctx.fiber.entry.options.id;
  const lifetime = new AbortController();
  let busy = false;
  let refreshing = false;
  let draft;
  let grant = await read();
  let profiles = buildProfiles(enabled() ? grant : undefined);

  // Перестраивает атомарный снимок моделей и уведомляет штатные селекторы.
  function publish() {
    profiles = buildProfiles(enabled() ? grant : undefined);
    ctx.emit('llm/models-updated', ROUTE);
  }

  ctx.effect(() => ctx.settings.configure({ auto: false }, ctx.fiber));
  ctx.llm.registerConfigurableProviders([{ provider: ROUTE, displayName: TITLE, settingsNs, settingsPath: path }]);
  ctx.on('loader/volatile-update', publish);
  ctx.on('dispose', () => { lifetime.abort(); clearDraft(); });
  ctx.on('credentials/record-updated', async changed => {
    if (changed !== key || busy) return;
    const current = await read();
    if (busy || lifetime.signal.aborted) return;
    grant = current;
    publish();
  });
  ctx.llm.registerAdapter([ROUTE], new PiAiAdapter({
    profiles: () => profiles,
    auth: { authContext: {}, credentials: { read: async () => undefined } },
    resolveApiKey: async (_provider, profile) => {
      if (!profile.apiKey || !grant || !enabled()) throw new LlmError('Kimi Code connection is not configured', 'MISSING_CREDENTIAL');
      return profile.apiKey;
    },
    resolveAttachments: () => ctx.get('attachments'),
    resolveImageAccess: (attachments, ref) => resolveImageAttachmentAccess(attachments, p => ctx.get('fs')?.processPathFromHostPath(p), ref),
  }));

  // Формирует безопасное состояние без ключа и сырых ответов API.
  function status() {
    const connected = Boolean(grant && enabled());
    return { connected, hasCredential: Boolean(grant), modelCount: connected ? grant.rows.length : 0, catalogSource: connected ? 'server' : null,
      ...(grant ? { region: grant.region, tier: grant.tier } : {}) };
  }

  // Обновляет только каталог выбранного тарифа; пустой ответ не заменяет рабочее подключение.
  async function catalogue(input, signal) {
    const rows = selectModels(input.tier, await getKimi(input, 'models', { signal, logger: writeJournal }));
    if (!rows.length) throw new Error('NO_MODELS');
    return { ...input, rows, cataloguedAt: Date.now() };
  }

  // Перечитывает устаревший снимок каталога в фоне; неудача лишь откладывает повтор до следующего цикла TTL.
  async function refreshStale() {
    if (refreshing || busy || !grant || !enabled() || lifetime.signal.aborted) return;
    const age = typeof grant.cataloguedAt === 'number' ? Date.now() - grant.cataloguedAt : Number.POSITIVE_INFINITY;
    if (age <= CATALOG_TTL_MS) return;
    refreshing = true;
    try {
      const current = grant;
      const next = await catalogue({ apiKey: current.apiKey, region: current.region, tier: current.tier }, lifetime.signal);
      if (lifetime.signal.aborted || grant !== current || !enabled()) return;
      await ctx.credentials.modifyRecord(key, async () => ({ kind: 'grant', payload: next }));
      if (lifetime.signal.aborted || grant !== current) return;
      grant = next;
      publish();
    } catch {
      // Откладывает повтор, не трогая действующее подключение и интерфейс.
      if (grant) grant = { ...grant, cataloguedAt: Date.now() };
    } finally {
      refreshing = false;
    }
  }

  // Удаляет черновой ключ из памяти и останавливает таймер его хранения.
  function clearDraft() {
    clearTimeout(draft?.timer);
    draft = undefined;
  }

  // Проверяет подписку, но не изменяет настройки, учётные данные и список активных моделей.
  async function connect(request, signal) {
    const next = await catalogue(validateConnection(await readInput(request)), signal);
    signal.throwIfAborted();
    clearDraft();
    const id = randomUUID();
    const timer = setTimeout(clearDraft, DRAFT_TTL_MS).unref();
    draft = { id, grant: next, expiresAt: Date.now() + DRAFT_TTL_MS, timer };
    return { ...status(), draftId: id, draftModelCount: next.rows.length };
  }

  // Проверяет, что запрос относится к текущему черновику, а не к более ранней попытке.
  async function requireDraft(request, signal) {
    const { draftId } = (await readInput(request)) ?? {};
    if (typeof draftId !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(draftId)) throw new Error('INVALID_REQUEST');
    signal.throwIfAborted();
    if (draft && draft.expiresAt <= Date.now()) clearDraft();
    if (draft?.id !== draftId) throw new Error('DRAFT_EXPIRED');
    return draft;
  }

  // Записывает проверенный ключ, откатывая изменения настроек при отказе хранилища.
  async function applyDraft(current, signal) {
    const previous = config.providers.get()[ROUTE];
    const needsEnable = previous?.enabled !== true;
    if (needsEnable) await ctx.settings.mutate(settingsNs, [{ op: 'set', path, value: { enabled: true } }]);
    try {
      await ctx.credentials.modifyRecord(key, async () => {
        signal.throwIfAborted();
        if (draft !== current || current.expiresAt <= Date.now()) throw new Error('DRAFT_EXPIRED');
        return { kind: 'grant', payload: current.grant };
      });
    } catch (error) {
      if (needsEnable) await ctx.settings.mutate(settingsNs, [previous === undefined ? { op: 'unset', path } : { op: 'set', path, value: previous }]).catch(() => {});
      throw error;
    }
    grant = current.grant;
    clearDraft();
  }

  // Принимает только операции владельца через Connection, не раскрывая внутренние ошибки и секреты.
  async function handle(action, request) {
    const signal = AbortSignal.any([lifetime.signal, request.signal]);
    const headers = { 'Cache-Control': 'no-store' };
    try {
      if (action === 'status') {
        void refreshStale();
        return Response.json(status(), { headers });
      }
      if (action === 'quota') {
        const current = grant;
        if (!current || !enabled()) throw new Error('NOT_CONNECTED');
        const windows = quotaWindows(await getKimi(current, 'usages', { signal, logger: writeJournal }));
        if (grant !== current || !enabled()) throw new Error('NOT_CONNECTED');
        return Response.json({ windows }, { headers });
      }
      if (busy) throw new Error('BUSY');
      busy = true;
      try {
        if (action === 'connect') return Response.json(await connect(request, signal), { headers });
        if (action === 'apply') await applyDraft(await requireDraft(request, signal), signal);
        if (action === 'cancel') {
          await requireDraft(request, signal);
          signal.throwIfAborted();
          clearDraft();
          return Response.json(status(), { headers });
        }
        if (action === 'refresh') {
          if (!grant || !enabled()) throw new Error('NOT_CONNECTED');
          const next = await catalogue({ apiKey: grant.apiKey, region: grant.region, tier: grant.tier }, signal);
          await ctx.credentials.modifyRecord(key, async () => {
            signal.throwIfAborted();
            return { kind: 'grant', payload: next };
          });
          grant = next;
        }
        if (action === 'disconnect') {
          clearDraft();
          await ctx.credentials.deleteRecord(key);
          grant = undefined;
          publish();
          if (enabled()) await ctx.settings.mutate(settingsNs, [{ op: 'unset', path }]);
        }
        publish();
      } finally { busy = false; }
      return Response.json(status(), { headers });
    } catch (error) {
      return Response.json({ error: errors.test(error?.message ?? '') ? error.message : 'REQUEST_FAILED' }, { status: 400, headers });
    }
  }

  for (const action of ['status', 'connect', 'apply', 'cancel', 'disconnect', 'refresh', 'quota']) {
    ctx.connection.fetch.register({ path: `/api/${ROUTE}/${action}`, methods: [['status', 'quota'].includes(action) ? 'GET' : 'POST'], requestBody: 'buffered', fetch: request => handle(action, request) });
  }
  void refreshStale();
}
