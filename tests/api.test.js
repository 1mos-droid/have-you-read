import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { startRedis } from './redis-rest.js';

let db;
const connect = () => { process.env.KV_REST_API_URL = db.url; process.env.KV_REST_API_TOKEN = db.token; };
const disconnect = () => { for (const name of Object.keys(process.env)) if (/REST_API|REDIS_REST/.test(name)) delete process.env[name]; };
before(async () => { db = await startRedis(); });
after(() => db.stop());
beforeEach(async () => { disconnect(); connect(); await db.send(['FLUSHALL']); });

const call = async (name, { method = 'GET', body, key, query = '' } = {}) => {
  const handlers = await import(`../api/${name}.js`);
  const reply = await handlers[method](new Request(`https://church.test/api/${name}${query}`, {
    method, headers: key ? { Authorization: `Bearer ${key}` } : {}, body: body && JSON.stringify(body),
  }));
  return { status: reply.status, body: await reply.json(), cache: reply.headers.get('cache-control') };
};

test('from the first tap to the pastor’s list', async () => {
  const { body: { key } } = await call('start', { method: 'POST', body: { pastor: 'Pastor John', zone: 'Africa/Accra' } });
  const { body: today, cache } = await call('today');
  assert.equal(cache, 'no-store');
  assert.equal(today.pastor, 'Pastor John');
  const mine = { ...question(), key };
  await call('pastor', { method: 'POST', key, body: { do: 'change', date: today.date, reading: mine.reading } });
  const { body: { id } } = await call('join', { method: 'POST', body: { name: 'Ama' } });
  const { body: { reading: { rev } } } = await call('today');
  const sent = await call('done', { method: 'POST', body: { id, date: today.date, rev, picks: [[1, 0]] } });
  assert.deepEqual([sent.status, sent.body], [200, { ok: true }]);
  const { body: board } = await call('pastor', { key, query: `?date=${today.date}` });
  assert.deepEqual(board.read.map(({ name, first, of }) => [name, first, of]), [['Ama', 0, 1]]);
  await call('pastor', { method: 'POST', key, body: { do: 'remove', id } });
  assert.deepEqual((await call('pastor', { key })).body.read, []);
});
const question = () => ({ reading: { book: 'PSA', chapter: 23, from: 1, to: 6, questions: [{ q: 'Where does he lead me?', options: ['Beside still waters', 'Up a hill'] }] } });

test('problems come back with a code the pages can explain', async () => {
  assert.deepEqual(await call('today'), { status: 404, body: { error: 'not-started' }, cache: 'no-store' });
  await call('start', { method: 'POST', body: { pastor: 'Pastor John' } });
  assert.equal((await call('pastor')).status, 401);
  assert.equal((await call('pastor', { method: 'POST', body: { do: 'remove', id: 'x' } })).status, 401);
  assert.deepEqual((await call('join', { method: 'POST' })).body, { error: 'no-name' });
});

test('an unknown request to the pastor’s page is refused', async () => {
  const { body: { key } } = await call('start', { method: 'POST', body: { pastor: 'Pastor John' } });
  for (const task of ['', 'start', 'constructor', undefined]) assert.equal((await call('pastor', { method: 'POST', key, body: { do: task } })).status, 400);
});

test('it says so when the database is not connected yet', async () => {
  disconnect();
  assert.deepEqual(await call('today'), { status: 503, body: { error: 'no-database' }, cache: 'no-store' });
});

test('it finds the database settings under any of the names Vercel gives them', async () => {
  for (const [url, token] of [['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'], ['STORAGE_KV_REST_API_URL', 'STORAGE_KV_REST_API_TOKEN']]) {
    disconnect();
    process.env[url] = db.url; process.env[token] = db.token;
    process.env.KV_REST_API_READ_ONLY_TOKEN = 'wrong';
    assert.equal((await call('today')).body.error, 'not-started', url);
  }
});

test('a broken database is not reported as an empty church', async t => {
  t.mock.method(console, 'error', () => {});
  process.env.KV_REST_API_TOKEN = 'wrong';
  assert.deepEqual((await call('today')), { status: 500, body: { error: 'broken' }, cache: 'no-store' });
});
