import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ROUTE } from '../core.js';

// Журнал тестов пишется во временный каталог, а не в реальный профиль DSH.
const journalDir = mkdtempSync(join(tmpdir(), 'kimi-host-'));
process.env.DSH_PROFILE_DIR = journalDir;
test.after(() => rmSync(journalDir, { recursive: true, force: true }));

// Подменяет контракты DSH, чтобы проверить сам Host-плагин без профиля и сети.
const modules = {
  '@deepseek-ai/schemastery': 'const schema = new Proxy(() => schema, { get: () => schema }); export default schema;',
  '@deepseek-ai/dsh-credentials': 'export const credentialKey = (scope, name) => `${scope}/${name}`;',
  '@deepseek-ai/dsh-llm': 'export class LlmError extends Error { constructor(message, code) { super(message); this.code = code; } } export const resolveImageAttachmentAccess = () => undefined;',
  '@deepseek-ai/dsh-llm-pi-ai': 'export class PiAiAdapter { constructor(options) { this.options = options; } }',
  '@earendil-works/pi-ai/api/openai-responses.lazy': 'export const openAIResponsesApi = () => ({});',
};
const hook = registerHooks({
  resolve(specifier, context, next) {
    return Object.hasOwn(modules, specifier) ? { url: `data:text/javascript,${encodeURIComponent(modules[specifier])}`, shortCircuit: true } : next(specifier, context);
  },
});
const { apply } = await import('../index.js').finally(() => hook.deregister());

// Создаёт минимальное хранилище настроек и credentials, регистрирует обработчики Host.
async function fixture(record, providers = {}) {
  const routes = new Map();
  let adapter;
  let change;
  const ctx = {
    fiber: { entry: { options: { id: ROUTE } } },
    effect: fn => fn(),
    emit() {},
    on(event, fn) { if (event === 'loader/volatile-update') change = fn; },
    llm: { registerConfigurableProviders() {}, registerAdapter(_ids, value) { adapter = value; } },
    connection: { fetch: { register(route) { routes.set(route.path, route); } } },
    settings: { configure() {}, async mutate(_ns, [step]) { providers = step.op === 'unset' ? {} : { [ROUTE]: step.value }; change(); } },
    credentials: {
      async readRecord() { return record; },
      async modifyRecord(_key, mutation) { record = await mutation(record); return record; },
      async deleteRecord() { record = undefined; },
    },
  };
  await apply(ctx, { providers: { get: () => providers } });
  return {
    get record() { return record; },
    get providers() { return providers; },
    adapter,
    // Вызывает зарегистрированный обработчик тем же методом, который использует клиент.
    async call(action, body, signal) {
      const path = `/api/${ROUTE}/${action}`;
      const route = routes.get(path);
      const response = await route.fetch(new Request(`http://localhost${path}`, {
        method: route.methods[0], ...(body && { body: JSON.stringify(body) }), signal,
      }));
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      return { status: response.status, body: await response.json() };
    },
  };
}

const apiKey = 'sk-kimi-unitTestSecret';
const input = { apiKey, tier: 'plus', region: 'global' };

test('Host проверяет ключ до сохранения, восстанавливает каталог и удаляет ключ при отключении', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ data: [{ id: 'k3.1-pro' }] }));
  const host = await fixture();
  assert.equal((await host.call('status')).body.connected, false);
  assert.equal((await host.call('connect', { ...input, apiKey: 'sk-moonshot-not-allowed' })).body.error, 'INVALID_KEY');
  assert.equal(fetch.mock.callCount(), 0);
  const staged = await host.call('connect', input);
  assert.equal(staged.body.connected, false);
  assert.equal(staged.body.modelCount, 0);
  assert.equal(staged.body.draftModelCount, 1);
  assert.equal(typeof staged.body.draftId, 'string');
  assert.equal(JSON.stringify(staged).includes(apiKey), false);
  assert.equal(host.record, undefined);
  assert.deepEqual(host.providers, {});
  assert.equal((await host.call('status')).body.draftId, undefined);
  const connected = await host.call('apply', { draftId: staged.body.draftId });
  assert.equal(connected.body.connected, true);
  assert.equal(connected.body.modelCount, 1);
  assert.equal(JSON.stringify(connected).includes(apiKey), false);
  assert.equal(host.record.payload.apiKey, apiKey);
  assert.deepEqual((await host.call('apply', { draftId: staged.body.draftId })).body, { error: 'DRAFT_EXPIRED' });
  const restarted = await fixture(host.record, host.providers);
  assert.equal((await restarted.call('status')).body.connected, true);
  assert.deepEqual(restarted.adapter.options.profiles().get(ROUTE).piProvider.getModels().map(x => x.id), ['k3.1-pro']);
  const profile = restarted.adapter.options.profiles().get(ROUTE);
  assert.equal(Number.isSafeInteger(profile.requestImageBudgetCount) && profile.requestImageBudgetCount > 0, true);
  assert.equal(Number.isSafeInteger(profile.maxImageBytes) && profile.maxImageBytes > 0, true);
  const perImageBytes = Math.min(Math.floor(profile.maxRequestImageBytes / profile.requestImageBudgetCount / 4) * 3, profile.maxImageBytes);
  assert.equal(Number.isSafeInteger(perImageBytes) && perImageBytes > 0, true);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal((await restarted.call('disconnect')).body.connected, false);
  assert.equal(restarted.record, undefined);
  assert.deepEqual(restarted.providers, {});
});

test('Host не заменяет подключение при отказе API и не сохраняет отменённый вход', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(apiKey, { status: 403 }));
  const host = await fixture();
  const failure = await host.call('connect', input);
  assert.deepEqual(failure.body, { error: 'KIMI_HTTP_403' });
  assert.equal(host.record, undefined);
  assert.deepEqual(host.providers, {});
  const abort = new AbortController();
  fetch.mock.mockImplementation(async () => {
    abort.abort();
    return Response.json({ data: [{ id: 'k3.1-pro' }] });
  });
  assert.equal((await host.call('connect', input, abort.signal)).status, 400);
  assert.equal(host.record, undefined);
  assert.deepEqual(host.providers, {});
});

test('Host держит один черновик; отмена и устаревшие ID не меняют действующий ключ', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ data: [{ id: 'k3.1-pro' }] }));
  const old = { kind: 'grant', payload: { ...input, cataloguedAt: Date.now(), rows: [{ id: 'k3', allowedEfforts: [] }] } };
  const enabled = { [ROUTE]: { enabled: true } };
  const host = await fixture(old, enabled);
  const first = (await host.call('connect', { ...input, apiKey: 'sk-kimi-unitTestAlternate' })).body;
  const second = (await host.call('connect', { ...input, apiKey: 'sk-kimi-unitTestAlternate' })).body;
  assert.notEqual(first.draftId, second.draftId);
  assert.equal(second.connected, true);
  assert.deepEqual((await host.call('cancel', { draftId: first.draftId })).body, { error: 'DRAFT_EXPIRED' });
  assert.deepEqual((await host.call('apply', { draftId: 1 })).body, { error: 'INVALID_REQUEST' });
  assert.equal((await host.call('cancel', { draftId: second.draftId })).body.connected, true);
  assert.deepEqual((await host.call('apply', { draftId: second.draftId })).body, { error: 'DRAFT_EXPIRED' });
  assert.equal(host.record, old);
  assert.equal(host.providers, enabled);
});

test('Host сам перечитывает устаревший каталог и подхватывает новые модели Kimi', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ data: [{ id: 'k3.1-pro' }, { id: 'k3.2-flash' }] }));
  const stale = { kind: 'grant', payload: { ...input, cataloguedAt: Date.now() - 7 * 60 * 60 * 1000, rows: [{ id: 'k3.1-pro' }] } };
  const host = await fixture(stale, { [ROUTE]: { enabled: true } });
  for (let i = 0; i < 100 && host.record.payload.rows.length < 2; i++) await new Promise(resolve => setTimeout(resolve, 1));
  assert.equal(fetch.mock.callCount(), 1);
  assert.deepEqual(host.record.payload.rows.map(row => row.id), ['k3.1-pro', 'k3.2-flash']);
  assert.equal((await host.call('status')).body.modelCount, 2);
  assert.equal(fetch.mock.callCount(), 1);
});

test('Host не сохраняет просроченный или прерванный при применении черновик', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ data: [{ id: 'k3.1-pro' }] }));
  t.mock.timers.enable({ apis: ['Date'], now: 0 });
  const host = await fixture();
  const { draftId } = (await host.call('connect', input)).body;
  const abort = new AbortController();
  abort.abort();
  assert.equal((await host.call('apply', { draftId }, abort.signal)).status, 400);
  t.mock.timers.setTime(5 * 60 * 1000);
  assert.deepEqual((await host.call('apply', { draftId })).body, { error: 'DRAFT_EXPIRED' });
  assert.equal(host.record, undefined);
  assert.deepEqual(host.providers, {});
});
