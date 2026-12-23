import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BASE, ROUTE, appendJournal, getKimi, journalEntry, quotaWindows, requestSummary, sanitizeRequestBody, selectModels, toPiModel, validateConnection } from '../core.js';

const connection = { apiKey: 'sk-kimi-fakeTestKeyOnly', region: 'global', tier: 'plus' };
const data = [
  { id: 'k3.1-pro', limit: { context: 1048576 }, modalities: { input: ['text'] }, reasoning: { effort: { valid: ['low', 'high'] } } },
  { id: 'k3-256k', context_length: 200000 }, { id: 'k3.1-pro-highspeed' }, { id: 'kimi-for-coding' }, { id: 'unknown' },
];

test('принимает только ключ Kimi Code, известный тариф и регион', () => {
  assert.deepEqual(validateConnection({ ...connection, apiKey: ` ${connection.apiKey} ` }), connection);
  assert.throws(() => validateConnection({ ...connection, apiKey: 'sk-moonshot-fake' }), /INVALID_KEY/);
  assert.throws(() => validateConnection({ ...connection, region: 'constructor' }), /INVALID_PLAN/);
  assert.throws(() => validateConnection({ ...connection, tier: 'go' }), /INVALID_PLAN/);
});

test('каталог учитывает сервер, контекст и модели тарифа', () => {
  const plus = selectModels('plus', { data });
  assert.deepEqual(plus.map(row => row.id), ['k3.1-pro', 'k3-256k', 'kimi-for-coding', 'unknown']);
  assert.equal(plus[0].contextWindow, 262144);
  assert.equal(plus[1].contextWindow, 200000);
  assert.equal(selectModels('pro', { data })[0].contextWindow, 1048576);
  assert.equal(selectModels('pro', { data })[1].id, 'k3.1-pro-highspeed');
  assert.deepEqual(selectModels('andante', { data }).map(row => row.id), ['kimi-for-coding', 'unknown']);
  assert.deepEqual(selectModels('plus', { data: [] }), []);
  assert.throws(() => selectModels('plus', { models: [] }), /INVALID_CATALOG/);
});

test('каталог пропускает новые модели Kimi с именем из идентификатора и консервативными умолчаниями', () => {
  const catalog = { data: [{ id: 'k3.2-flash' }, { id: 'kimi-next-2' }] };
  const rows = selectModels('plus', catalog);
  assert.deepEqual(rows.map(row => row.name), ['Kimi K3.2 Flash', 'Kimi Next 2']);
  assert.equal(rows[0].contextWindow, 1048576);
  assert.equal(rows[0].effort, 'high');
  assert.equal(rows[0].image, true);
  assert.deepEqual(selectModels('andante', catalog).map(row => row.id), rows.map(row => row.id));
});

test('каталог включает изображения, если сервер их не запретил', () => {
  const rows = selectModels('plus', { data: [
    { id: 'k3.1-pro', modalities: { input: ['text'] } },
    { id: 'k3-256k' },
    { id: 'kimi-for-coding', supports_image_in: false },
  ] });
  assert.equal(rows.find(row => row.id === 'k3.1-pro').image, false);
  assert.equal(rows.find(row => row.id === 'k3-256k').image, true);
  assert.equal(rows.find(row => row.id === 'kimi-for-coding').image, false);
});

test('метаданные Responses сохраняют вход и усилия Kimi', () => {
  const rows = selectModels('plus', { data });
  const model = toPiModel('cn', rows[0]);
  assert.equal(model.provider, ROUTE);
  assert.equal(model.baseUrl, BASE.cn);
  assert.equal(model.api, 'openai-responses');
  assert.deepEqual(model.input, ['text']);
  assert.equal(model.thinkingLevelMap.high, 'high');
  assert.equal(model.thinkingLevelMap.off, null);
  assert.equal(model.thinkingLevelMap.max, null);
  assert.deepEqual(toPiModel('global', rows[1]).input, ['text', 'image']);
  assert.deepEqual(toPiModel('global', { id: 'vision', name: 'Vision', contextWindow: 1024, effort: null, image: true, allowedEfforts: [] }).input, ['text', 'image']);
  assert.deepEqual(toPiModel('global', { id: 'text', name: 'Text', contextWindow: 1024, effort: null, image: false, allowedEfforts: [] }).input, ['text']);
});

test('квоты читаются из нового и старого ответа, пустой ответ не считается полным лимитом', () => {
  const windows = quotaWindows({ usages: { limit_5h: { used_ratio: '0.25', reset_time: '2026-11-25T10:00:00Z' }, limit_month_total: { used_ratio: 1 } }, limits: [
    { window: { duration: 7, timeUnit: 'TIME_UNIT_DAY' }, detail: { limit: '100', remaining: '10' } },
  ] });
  assert.deepEqual(windows, [{ label: '5h', remainingPercent: 75, resetAt: '2026-11-25T10:00:00.000Z' }, { label: 'month', remainingPercent: 0, resetAt: null }, { label: '7d', remainingPercent: 10, resetAt: null }]);
  assert.throws(() => quotaWindows({ usages: { limit_5h: { used_ratio: '' } } }), /QUOTA_UNAVAILABLE/);
  assert.throws(() => quotaWindows({}), /QUOTA_UNAVAILABLE/);
});

test('сетевой запрос не подменяет клиент и не следует за перенаправлением', async () => {
  const result = await getKimi(connection, 'models', { fetcher: async (url, init) => {
    assert.equal(url, `${BASE.global}/models`);
    assert.equal(init.redirect, 'error');
    assert.deepEqual(init.headers, { Authorization: `Bearer ${connection.apiKey}`, Accept: 'application/json' });
    return Response.json({ data });
  } });
  assert.deepEqual(result.data, data);
  await assert.rejects(getKimi(connection, 'models', { fetcher: async () => new Response(connection.apiKey, { status: 401 }) }), { message: 'KIMI_HTTP_401' });
  await assert.rejects(getKimi(connection, 'usages', { fetcher: async () => { throw new Error(connection.apiKey); } }), { message: 'NETWORK_ERROR' });
  await assert.rejects(getKimi({ ...connection, region: 'https://example.org' }, 'models', { fetcher: () => assert.fail() }), /REQUEST_FAILED/);
});

test('журнал отказа не содержит ключ, обрезает тело и сохраняет модель', () => {
  const entry = journalEntry({ status: 400, url: 'https://api.kimi.ai/coding/v1/responses', method: 'POST', model: 'k3.1-pro', body: '{"model":"k3.1-pro"}', requestId: 'req-1', durationMs: 12, error: 'Kimi Code HTTP 400', details: 'x'.repeat(5000) });
  assert.match(entry.ts, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(entry.status, 400);
  assert.equal(entry.model, 'k3.1-pro');
  assert.equal(entry.bodyChars, 20);
  assert.equal(entry.details.length, 2048);
  assert.equal(JSON.stringify(entry).includes(connection.apiKey), false);
  assert.equal(entry.method, 'POST');
  assert.equal(entry.requestId, 'req-1');
});

test('сводка запроса выделяет структуру без текста и содержимого изображений', () => {
  const body = JSON.stringify({
    model: 'k3.1-pro', max_output_tokens: 8192, stream: true, reasoning: { effort: 'high' },
    tools: [{ type: 'function', name: 'a' }, { type: 'function', name: 'b' }],
    input: [
      { role: 'developer', content: 'system' },
      { role: 'user', content: [{ type: 'input_text', text: 'hello' }, { type: 'input_image', image_url: `data:image/png;base64,${'A'.repeat(100)}` }] },
    ],
  });
  const summary = requestSummary(body);
  assert.equal(summary.model, 'k3.1-pro');
  assert.equal(summary.maxTokens, 8192);
  assert.equal(summary.tools, 2);
  assert.equal(summary.inputItems, 2);
  assert.deepEqual(summary.roles, { developer: 1, user: 1 });
  assert.equal(summary.imageParts, 1);
  assert.equal(summary.imageBytes, 122);
  assert.equal(summary.textChars, 5);
  assert.equal(summary.stream, true);
  assert.equal(summary.reasoning, true);
  assert.deepEqual(requestSummary(undefined), {});
  assert.equal(requestSummary('{not json').parseSkipped, 'invalid-json');
});

test('нормализация убирает пустые текстовые части и пустые сообщения', () => {
  const body = JSON.stringify({ input: [
    { role: 'developer', content: 'system' },
    { role: 'user', content: [{ type: 'input_text', text: 'hello' }, { type: 'input_text', text: '   ' }, { type: 'input_text', text: '' }] },
    { role: 'assistant', content: [{ type: 'text', text: '' }] },
  ] });
  const result = sanitizeRequestBody(body);
  assert.equal(result.removed, 3);
  const parsed = JSON.parse(result.body);
  assert.equal(parsed.input.length, 2);
  assert.equal(parsed.input[1].content.length, 1);
  assert.equal(parsed.input[1].content[0].text, 'hello');
  assert.equal(sanitizeRequestBody('не json').removed, 0);
  assert.equal(sanitizeRequestBody(undefined).body, undefined);
  assert.deepEqual(sanitizeRequestBody(JSON.stringify({ input: [{ role: 'user', content: 'hi' }] })).removed, 0);
});

test('getKimi передаёт тело отказа наверх в журнал, но наружу отдаёт только код', async () => {
  const entries = [];
  await assert.rejects(getKimi(connection, 'models', { logger: entry => entries.push(entry), fetcher: async () => Response.json({ error: { message: 'bad request body' } }, { status: 400 }) }), { message: 'KIMI_HTTP_400' });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].status, 400);
  assert.match(entries[0].details, /bad request body/);
  assert.equal(JSON.stringify(entries[0]).includes(connection.apiKey), false);
});

test('журнал дописывает JSONL-записи и ротируется по лимиту', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kimi-journal-'));
  try {
    assert.equal(appendJournal(undefined, journalEntry({ status: 500 })), undefined);
    const file = appendJournal(dir, journalEntry({ status: 400, details: 'first' }), { limit: 30 });
    appendJournal(dir, journalEntry({ status: 500, details: 'second' }), { limit: 1 });
    assert.equal(readFileSync(file, 'utf8').trim().split('\n').length, 1);
    assert.match(readFileSync(file, 'utf8'), /"status":500/);
    assert.match(readFileSync(`${file}.1`, 'utf8'), /"status":400/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
