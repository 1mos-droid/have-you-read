// The rules of the app. They run in two places, on the real database and in the demo's browser storage, so every test runs on both.
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { browserDb } from '../public/js/browser-db.js';
import { churchOn } from '../public/js/church.js';
import { redis } from '../lib/redis.js';
import { startRedis } from './redis-rest.js';

let server;
before(async () => {
  server = await startRedis();
  process.env.KV_REST_API_URL = server.url;
  process.env.KV_REST_API_TOKEN = server.token;
});
after(() => server.stop());

const shelf = new Map();
const storage = { getItem: name => shelf.get(name) ?? null, setItem: (name, value) => { shelf.set(name, String(value)); } };
const places = [
  ['on the database', redis, () => server.send(['FLUSHALL'])],
  ['in the demo', browserDb('demo', () => storage), () => shelf.clear()],
];

const evening = new Date('2026-12-31T18:05:00Z');
const morning = new Date('2027-01-01T06:10:00Z');
const right = [[0], [0], [0]];
const problem = (status, code) => ({ status, code });
const names = people => people.map(person => person.name);
const chosen = { book: 'LAM', chapter: 3, from: 22, to: 26, questions: [{ q: 'When are his mercies new?', options: ['Every morning', 'Once a year'], verse: 23 }] };

for (const [place, db, empty] of places) describe(place, () => {
  const church = churchOn(db);
  beforeEach(empty);

  const begin = () => church.start({ pastor: 'Pastor John', zone: 'Africa/Accra' }, evening);
  const reads = async (name, picks = right, now = evening) => {
    const { id } = await church.join({ name }, now);
    const { date, reading } = await church.today(now);
    await church.done({ id, date, rev: reading.rev, picks }, now);
    return id;
  };

  test('nobody can read until the pastor’s page has been made', async () => {
    await assert.rejects(church.today(evening), problem(404, 'not-started'));
  });

  test('the private page can be made only once', async () => {
    const { key } = await begin();
    assert.match(key, /^[\w-]{20,}$/);
    await assert.rejects(begin(), problem(409, 'already-started'));
  });

  test('the pastor’s key is never stored as it is', async () => {
    const { key } = await begin();
    const [saved] = await db(['GET', 'hyr:church']);
    assert.ok(saved && !saved.includes(key));
  });

  test('a church needs to say what it calls its pastor', async () => {
    await assert.rejects(church.start({ pastor: '  ', zone: 'Africa/Accra' }, evening), problem(400, 'no-name'));
  });

  test('an unknown time zone falls back to GMT', async () => {
    await church.start({ pastor: 'Pastor John', zone: 'Mars/Olympus' }, evening);
    assert.equal((await church.today(evening)).date, '2026-12-31');
  });

  test('tonight is Psalm 121 and tomorrow starts Mark', async () => {
    await begin();
    const tonight = await church.today(evening);
    assert.equal(tonight.pastor, 'Pastor John');
    assert.equal(tonight.date, '2026-12-31');
    assert.deepEqual([tonight.reading.book, tonight.reading.chapter, tonight.reading.from, tonight.reading.to], ['PSA', 121, 1, 8]);
    assert.equal(tonight.reading.questions.length, 3);
    assert.deepEqual([tonight.next.book, tonight.next.chapter, tonight.next.from, tonight.next.to], ['MRK', 1, 1, 20]);
    assert.equal(tonight.next.questions, undefined);
  });

  test('the day changes at midnight where the church is', async () => {
    await church.start({ pastor: 'Pastor John', zone: 'Pacific/Auckland' }, evening);
    assert.equal((await church.today(evening)).date, '2027-01-01');
  });

  test('a day with nothing set has no reading', async () => {
    await begin();
    assert.equal((await church.today(new Date('2028-06-01T08:00:00Z'))).reading, null);
  });

  test('people join with a tidy name', async () => {
    await begin();
    const { id, name } = await church.join({ name: '  Ama   Serwaa ' }, evening);
    assert.equal(name, 'Ama Serwaa');
    assert.match(id, /^[\w-]{10,}$/);
    await assert.rejects(church.join({ name: '' }, evening), problem(400, 'no-name'));
    await assert.rejects(church.join({ name: 'x'.repeat(41) }, evening), problem(400, 'long-name'));
  });

  test('a name already in use is checked, not duplicated', async () => {
    await begin();
    const first = await church.join({ name: 'Ama' }, evening);
    assert.deepEqual(await church.join({ name: 'ama ' }, evening), { taken: true, name: 'Ama' });
    assert.deepEqual(await church.join({ name: 'AMA', same: true }, evening), first);
  });

  test('the pastor sees who has read, newest first, and how many they got right first time', async () => {
    const { key } = await begin();
    await reads('Ama');
    await reads('Daniel', [[2, 0], [0], [1, 2, 0]], new Date('2026-12-31T18:09:00Z'));
    await church.join({ name: 'Grace' }, evening);
    const board = await church.board(key, {}, evening);
    assert.deepEqual(board.read.map(({ name, first, of, at }) => ({ name, first, of, at })), [
      { name: 'Daniel', first: 1, of: 3, at: '2026-12-31T18:09:00.000Z' },
      { name: 'Ama', first: 3, of: 3, at: '2026-12-31T18:05:00.000Z' },
    ]);
    assert.deepEqual(names(board.notYet), ['Grace']);
  });

  test('the pastor sees which question people got wrong, and what they chose instead', async () => {
    const { key } = await begin();
    await reads('Ama', [[0], [2, 0], [0]]);
    await reads('Daniel', [[0], [2, 1, 0], [0]]);
    const { reading } = await church.board(key, {}, evening);
    assert.deepEqual(reading.questions.map(question => question.chose), [[2, 0, 0], [0, 0, 2], [2, 0, 0]]);
  });

  test('nobody else can open the pastor’s page', async () => {
    await begin();
    for (const key of ['', undefined, 'guess', 'x'.repeat(32)]) await assert.rejects(church.board(key, {}, evening), problem(401, 'wrong-key'));
  });

  test('only finished answers count', async () => {
    const { key } = await begin();
    const { id } = await church.join({ name: 'Ama' }, evening);
    const { date, reading: { rev } } = await church.today(evening);
    for (const picks of [undefined, [], [[0], [0]], [[0], [1], [0]], [[0], [], [0]], [[0], [9, 0], [0]], [[0], [1, 1, 0], [0]], [[0], ['0'], [0]]]) {
      await assert.rejects(church.done({ id, date, rev, picks }, evening), problem(400, 'unfinished'), JSON.stringify(picks));
    }
    assert.deepEqual((await church.board(key, {}, evening)).read, []);
  });

  test('a stranger’s id and another day are refused', async () => {
    await begin();
    const { id } = await church.join({ name: 'Ama' }, evening);
    const { date, reading: { rev } } = await church.today(evening);
    await assert.rejects(church.done({ id: 'nobody', date, rev, picks: right }, evening), problem(404, 'unknown-person'));
    await assert.rejects(church.done({ id, date: '2027-01-01', rev, picks: right }, evening), problem(400, 'wrong-day'));
    await assert.rejects(church.done({ id, date: '2026-12-01', rev, picks: right }, evening), problem(400, 'wrong-day'));
  });

  test('answers sent late, after midnight, still count for the day they were read', async () => {
    const { key } = await begin();
    const { id } = await church.join({ name: 'Ama' }, evening);
    const { date, reading: { rev } } = await church.today(evening);
    await church.done({ id, date, rev, picks: right }, new Date('2027-01-01T00:20:00Z'));
    assert.deepEqual(names((await church.board(key, { date: '2026-12-31' }, morning)).read), ['Ama']);
  });

  test('the first answers stand if someone sends again', async () => {
    const { key } = await begin();
    const id = await reads('Ama', [[1, 0], [0], [0]]);
    const { date, reading: { rev } } = await church.today(evening);
    await church.done({ id, date, rev, picks: right }, evening);
    assert.equal((await church.board(key, {}, evening)).read[0].first, 2);
  });

  test('each day starts empty, and earlier days can be looked back on', async () => {
    const { key } = await begin();
    await reads('Ama');
    const newDay = await church.board(key, {}, morning);
    assert.equal(newDay.day, '2027-01-01');
    assert.deepEqual(newDay.read, []);
    assert.deepEqual(names(newDay.notYet), ['Ama']);
    const dayBefore = await church.board(key, { date: '2026-12-31' }, morning);
    assert.equal(dayBefore.today, '2027-01-01');
    assert.deepEqual(names(dayBefore.read), ['Ama']);
  });

  test('someone who joined later is not shown as missing on earlier days', async () => {
    const { key } = await begin();
    await church.join({ name: 'Grace' }, morning);
    assert.deepEqual((await church.board(key, { date: '2026-12-31' }, morning)).notYet, []);
  });

  test('the pastor can set his own reading and question for a coming day', async () => {
    const { key } = await begin();
    await church.change(key, { date: '2027-01-01', reading: chosen }, evening);
    const { reading } = await church.today(morning);
    assert.deepEqual([reading.book, reading.chapter, reading.from, reading.to], ['LAM', 3, 22, 26]);
    assert.deepEqual(reading.questions, chosen.questions);
    const { coming } = await church.board(key, {}, evening);
    assert.equal(coming.length, 7);
    assert.equal(coming[0].reading.book, 'LAM');
    assert.equal(coming[1].reading.book, 'MRK');
  });

  test('changing today’s reading starts the day again for everyone', async () => {
    const { key } = await begin();
    const id = await reads('Ama');
    const old = await church.today(evening);
    await church.change(key, { date: '2026-12-31', reading: chosen }, evening);
    assert.deepEqual((await church.board(key, {}, evening)).read, []);
    await assert.rejects(church.done({ id, date: old.date, rev: old.reading.rev, picks: right }, evening), problem(409, 'changed'));
    const { reading: { rev } } = await church.today(evening);
    await church.done({ id, date: old.date, rev, picks: [[0]] }, evening);
    assert.deepEqual(names((await church.board(key, {}, evening)).read), ['Ama']);
  });

  test('the pastor can go back to the planned reading', async () => {
    const { key } = await begin();
    await church.change(key, { date: '2027-01-01', reading: chosen }, evening);
    await church.change(key, { date: '2027-01-01', reading: null }, evening);
    assert.equal((await church.today(morning)).reading.book, 'MRK');
  });

  test('a reading has to exist in the Bible and have a proper question', async () => {
    const { key } = await begin();
    const question = chosen.questions[0];
    const bad = [
      { ...chosen, book: 'XYZ' }, { ...chosen, chapter: 6 }, { ...chosen, chapter: 0 }, { ...chosen, from: 0 }, { ...chosen, to: 67 }, { ...chosen, from: 30 },
      { ...chosen, questions: [] }, { ...chosen, questions: [{ ...question, q: ' ' }] }, { ...chosen, questions: [{ ...question, options: ['Only one'] }] },
      { ...chosen, questions: [{ ...question, options: ['Same', 'same '] }] }, { ...chosen, questions: [{ ...question, options: ['Fine', ''] }] }, {}, 'text',
    ];
    for (const reading of bad) await assert.rejects(church.change(key, { date: '2027-01-01', reading }, evening), problem(400, 'bad-reading'), JSON.stringify(reading));
    await assert.rejects(church.change(key, { date: '2026-12-30', reading: chosen }, evening), problem(400, 'wrong-day'));
    await assert.rejects(church.change('guess', { date: '2027-01-01', reading: chosen }, evening), problem(401, 'wrong-key'));
  });

  test('the pastor can take a name off the list, and it can be used again', async () => {
    const { key } = await begin();
    const id = await reads('Someone Else');
    await church.remove(key, { id });
    const board = await church.board(key, {}, evening);
    assert.deepEqual([board.read, board.notYet], [[], []]);
    assert.notEqual((await church.join({ name: 'Someone Else' }, evening)).id, id);
    await assert.rejects(church.remove('guess', { id }), problem(401, 'wrong-key'));
  });

  test('names keep their accents', async () => {
    const { key } = await begin();
    await reads('Akɔsua Ɛsi');
    assert.deepEqual(names((await church.board(key, {}, evening)).read), ['Akɔsua Ɛsi']);
  });
});

test('the demo still works in a browser that blocks storage', async () => {
  const church = churchOn(browserDb('demo', () => { throw new Error('blocked'); }));
  const { key } = await church.start({ pastor: 'Pastor John' }, evening);
  await church.join({ name: 'Ama' }, evening);
  assert.deepEqual(names((await church.board(key, {}, evening)).notYet), ['Ama']);
});
