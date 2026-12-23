import { appendFileSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const ROUTE = 'kimi-code-subscription';
export const TITLE = 'Kimi Code';
export const BASE = Object.freeze({ global: 'https://api.kimi.ai/coding/v1', cn: 'https://api.kimi.com/coding/v1' });
const TIERS = ['andante', 'plus', 'pro'];
const LARGE = 1048576;
const SMALL = 262144;
const MODELS = [
  ['k3.1-pro', 'Kimi K3.1 Pro', 1, LARGE, 'high'],
  ['k3.1-pro-highspeed', 'Kimi K3.1 Pro Highspeed', 2, LARGE, 'high'],
  ['k3', 'Kimi K3', 1, LARGE, 'high'],
  ['k3-256k', 'Kimi K3 256K', 1, SMALL, 'high'],
  ['kimi-for-coding', 'Kimi K2.8 Preview', 0, LARGE, 'max'],
  ['kimi-for-coding-highspeed', 'Kimi K2.7 Code HighSpeed', 2, SMALL, null],
];

// Принимает только ключ подписки и адрес из фиксированного списка регионов.
export function validateConnection(input) {
  const apiKey = typeof input?.apiKey === 'string' ? input.apiKey.trim() : '';
  if (!/^sk-kimi-[A-Za-z0-9_-]{8,256}$/.test(apiKey)) throw new Error('INVALID_KEY');
  if (!Object.hasOwn(BASE, input.region) || !TIERS.includes(input.tier)) throw new Error('INVALID_PLAN');
  return { apiKey, region: input.region, tier: input.tier };
}

// Собирает сводку структуры запроса Responses без промптов и содержимого вложений.
export function requestSummary(body) {
  if (typeof body !== 'string') return {};
  if (body.length > 16777216) return { bodyChars: body.length, parseSkipped: 'too-large' };
  let data;
  try { data = JSON.parse(body); } catch { return { bodyChars: body.length, parseSkipped: 'invalid-json' }; }
  const summary = {};
  if (typeof data?.model === 'string') summary.model = data.model;
  if (Number.isInteger(data?.max_output_tokens)) summary.maxTokens = data.max_output_tokens;
  if (data?.stream === true) summary.stream = true;
  if (data?.reasoning && typeof data.reasoning === 'object') summary.reasoning = true;
  if (Array.isArray(data?.tools)) summary.tools = data.tools.length;
  const input = Array.isArray(data?.input) ? data.input : [];
  summary.inputItems = input.length;
  const roles = {};
  const types = {};
  let textChars = 0;
  let imageParts = 0;
  let imageBytes = 0;
  // Обходит элементы input, считая роли, типы и объём текста/изображений без их содержимого.
  const visit = node => {
    if (Array.isArray(node)) { for (const item of node) visit(item); return; }
    if (!node || typeof node !== 'object') return;
    if (typeof node.role === 'string') roles[node.role] = (roles[node.role] ?? 0) + 1;
    if (typeof node.type === 'string') {
      types[node.type] = (types[node.type] ?? 0) + 1;
      if (node.type === 'input_image' || node.type === 'image') {
        imageParts += 1;
        if (typeof node.image_url === 'string') imageBytes += node.image_url.length;
      }
    }
    if (typeof node.text === 'string') textChars += node.text.length;
    for (const value of Object.values(node)) { if (value && typeof value === 'object') visit(value); }
  };
  for (const item of input) visit(item);
  if (Object.keys(roles).length) summary.roles = roles;
  if (imageParts) { summary.imageParts = imageParts; summary.imageBytes = imageBytes; }
  summary.textChars = textChars;
  return summary;
}

// Собирает запись журнала об отказе Kimi Code без ключа и без полного тела запроса.
export function journalEntry({ status, url, method = 'POST', requestId, body, durationMs, error = '', details = '', model, request = {}, removedEmptyParts }) {
  const message = String(details ?? '').replace(/\s+/g, ' ').trim().slice(0, 2048);
  return {
    ts: new Date().toISOString(),
    status: Number.isInteger(status) ? status : 0,
    method,
    url: String(url ?? ''),
    ...(requestId ? { requestId: String(requestId).slice(0, 200) } : {}),
    ...(model ? { model: String(model).slice(0, 100) } : {}),
    ...request,
    ...(removedEmptyParts ? { removedEmptyParts } : {}),
    ...(body !== undefined && typeof body === 'string' ? { bodyChars: body.length } : {}),
    ...(durationMs !== undefined ? { durationMs } : {}),
    error: String(error).slice(0, 300),
    details: message,
  };
}

// Дописывает запись в JSONL-журнал профиля; при превышении лимита переносит файл в .1.
export function appendJournal(profileDir, entry, { limit = 1024 * 1024 } = {}) {
  if (!profileDir) return undefined;
  const file = join(profileDir, 'logs', 'kimi-code.log');
  mkdirSync(dirname(file), { recursive: true });
  if (statSync(file, { throwIfNoEntry: false })?.size > limit) {
    rmSync(`${file}.1`, { force: true });
    renameSync(file, `${file}.1`);
  }
  appendFileSync(file, `${JSON.stringify(entry)}\n`);
  return file;
}

// Собирает отображаемое имя для новой модели Kimi из её идентификатора.
function deriveModelName(id) {
  const slug = id.replace(/^kimi-/, '').replace(/[-_]+/g, ' ');
  return `Kimi ${slug.replace(/\b\w/g, char => char.toUpperCase())}`;
}

// Проецирует строку каталога сервера на консервативные лимиты выбранного тарифа и умолчания модели.
function projectModelRow(rank, row, meta) {
  const { id } = row;
  const { name, maxContext, effort } = meta;
  const planContext = rank === 1 && ['k3.1-pro', 'k3'].includes(id) ? SMALL : maxContext;
  const capacity = row.limit?.context ?? row.context_length ?? row.context_window ?? row.contextWindow ?? row.max_input_tokens;
  // Все модели Kimi Code принимают изображения; отключаем только при явном отказе сервера.
  const image = row.supports_image_in === false ? false : !Array.isArray(row.modalities?.input) || row.modalities.input.includes('image');
  const allowedEfforts = Array.isArray(row.reasoning?.effort?.valid) ? ['low', 'high', 'max'].filter(level => row.reasoning.effort.valid.includes(level)) : ['low', 'high', 'max'];
  const defaultEffort = allowedEfforts.includes(effort) ? effort : allowedEfforts[0];
  return { id, name, image, effort: effort ? defaultEffort : null, allowedEfforts, contextWindow: Number.isSafeInteger(capacity) && capacity > 0 ? Math.min(capacity, planContext) : planContext };
}

// Пересекает ответ сервера с тарифом; известные модели сохраняют справочные имена и пороги,
// новые модели Kimi проходят с производными умолчаниями, чтобы не ждать обновления плагина.
export function selectModels(tier, catalog) {
  if (!Array.isArray(catalog?.data)) throw new Error('INVALID_CATALOG');
  const rank = TIERS.indexOf(tier);
  const remote = new Map(catalog.data.filter(row => typeof row?.id === 'string').map(row => [row.id, row]));
  const rows = [];
  for (const [id, name, minRank, maxContext, effort] of MODELS) {
    if (rank < minRank || !remote.has(id)) continue;
    rows.push(projectModelRow(rank, remote.get(id), { name, maxContext, effort }));
  }
  // Известные справочнику модели не дублируются проходом новых, даже если тариф их скрыл.
  const seen = new Set(MODELS.map(([id]) => id));
  for (const [id, row] of remote) {
    if (seen.has(id)) continue;
    rows.push(projectModelRow(rank, row, { name: deriveModelName(id), maxContext: LARGE, effort: 'high' }));
  }
  return rows;
}

// Собирает метаданные Responses; у HighSpeed уровня K2.7 переключатель усилия не заявлен.
export function toPiModel(region, row) {
  const { id, name, contextWindow, effort, image, allowedEfforts } = row;
  return {
    id, name, contextWindow, provider: ROUTE, baseUrl: BASE[region], api: 'openai-responses',
    reasoning: Boolean(effort),
    ...(effort ? { thinkingLevelMap: { off: null, minimal: null, low: null, medium: null, high: null, xhigh: null, max: null, ...Object.fromEntries(allowedEfforts.map(level => [level, level])) } } : {}),
    input: image ? ['text', 'image'] : ['text'], maxTokens: 32768,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  };
}

// Удаляет пустые и пробельные текстовые части из тела Responses: Kimi Code отвечает на них 400.
export function sanitizeRequestBody(body) {
  if (typeof body !== 'string') return { body, removed: 0 };
  let data;
  try { data = JSON.parse(body); } catch { return { body, removed: 0 }; }
  if (!Array.isArray(data?.input)) return { body, removed: 0 };
  let removed = 0;
  // Считает часть пустой, если это текст с отсутствующим или пробельным содержимым.
  const isEmptyText = part => part && typeof part === 'object' && ['input_text', 'text', 'output_text'].includes(part.type) && (typeof part.text !== 'string' || part.text.trim() === '');
  data.input = data.input.filter(item => {
    if (!item || typeof item !== 'object') return true;
    if (typeof item.content === 'string') {
      if (item.content.trim() === '') { removed += 1; return false; }
      return true;
    }
    if (Array.isArray(item.content)) {
      const before = item.content.length;
      item.content = item.content.filter(part => !isEmptyText(part));
      removed += before - item.content.length;
      if (before > 0 && item.content.length === 0) return false;
    }
    return true;
  });
  if (removed === 0) return { body, removed: 0 };
  return { body: JSON.stringify(data), removed };
}

// Получает JSON только с подписочного узла; ключ не передаётся при перенаправлении.
export async function getKimi(grant, resource, { fetcher = fetch, signal, logger } = {}) {
  if (!['models', 'usages'].includes(resource) || !Object.hasOwn(BASE, grant.region)) throw new Error('REQUEST_FAILED');
  let response;
  const started = Date.now();
  try {
    const timeout = AbortSignal.timeout(15000);
    response = await fetcher(`${BASE[grant.region]}/${resource}`, {
      headers: { Authorization: `Bearer ${grant.apiKey}`, Accept: 'application/json' },
      redirect: 'error', signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    });
  } catch { throw new Error('NETWORK_ERROR'); }
  if (!response.ok) {
    let details = '';
    try { details = (await response.text()).slice(0, 4096); } catch {}
    logger?.({ resource, url: `${BASE[grant.region]}/${resource}`, method: 'GET', status: response.status, details, durationMs: Date.now() - started });
    throw new Error(`KIMI_HTTP_${response.status}`);
  }
  try { return await response.json(); }
  catch { throw new Error('INVALID_RESPONSE'); }
}

// Нормализует только известные окна из ответа Kimi; пустой ответ не означает нулевой расход.
export function quotaWindows(body) {
  const fields = [['limit_5h', '5h'], ['limit_7d', '7d'], ['limit_weekly', '7d'], ['limit_month_total', 'month'], ['limit_month_code', 'month-code'], ['limit_monthly', 'month'], ['limit_30d', 'month']];
  const windows = new Map();
  // Не допускает отрицательных, бесконечных и неполных числовых значений.
  const number = value => typeof value === 'number' ? value : typeof value === 'string' && /^\d+(\.\d+)?$/.test(value) ? Number(value) : NaN;
  // Возвращает только валидный остаток и дату, пригодную для локального отображения.
  function set(label, remainingPercent, reset) {
    if (!label || windows.has(label) || !Number.isFinite(remainingPercent) || remainingPercent < 0 || remainingPercent > 100) return;
    const date = typeof reset === 'string' ? Date.parse(reset) : NaN;
    windows.set(label, { label, remainingPercent, resetAt: Number.isFinite(date) ? new Date(date).toISOString() : null });
  }
  for (const [key, label] of fields) {
    const item = body?.usages?.[key] ?? body?.[key];
    set(label, 100 * (1 - number(item?.used_ratio)), item?.reset_time);
  }
  for (const item of Array.isArray(body?.limits) ? body.limits : []) {
    const units = { TIME_UNIT_MINUTE: 1, TIME_UNIT_HOUR: 60, TIME_UNIT_DAY: 1440 };
    const minutes = number(item?.window?.duration) * (units[item?.window?.timeUnit ?? item?.window?.time_unit] ?? NaN);
    const label = minutes === 300 ? '5h' : minutes === 10080 ? '7d' : minutes === 43200 ? 'month' : undefined;
    const detail = item?.detail ?? item;
    set(label, 100 * number(detail?.remaining) / number(detail?.limit), detail?.resetTime ?? detail?.reset_time);
  }
  if (windows.size === 0) throw new Error('QUOTA_UNAVAILABLE');
  return [...windows.values()];
}
