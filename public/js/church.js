// Everything the app does: who is in the church, what today's reading is, and who has read it.
// The server runs this on the real database. The demo runs the same code on the browser's own storage.
import { books } from './books.js';
import { plan } from './plan.js';
import { Problem } from './problem.js';

const CHURCH = 'hyr:church', PEOPLE = 'hyr:people', NAMES = 'hyr:names', READINGS = 'hyr:readings';
const answersOf = day => `hyr:answers:${day}`;

const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
const digest = async text => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text ?? '')))));
const newId = size => hex(crypto.getRandomValues(new Uint8Array(size)));
const tidy = text => (typeof text === 'string' ? text.normalize('NFC').replace(/\s+/g, ' ').trim() : '');
const plain = text => tidy(text).toLowerCase();
const rows = flat => Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i], JSON.parse(flat[2 * i + 1])]);

// Days are written 2026-12-31 and change at midnight where the church is.
const dayIn = (zone, now) => {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const { year, month, day } = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${year}-${month}-${day}`;
};
const shift = (day, by) => new Date(Date.parse(day) + by * 86_400_000).toISOString().slice(0, 10);
const isDay = text => typeof text === 'string' && /^\d{4}-\d\d-\d\d$/.test(text) && !Number.isNaN(Date.parse(text));
const knownZone = zone => {
  try { return typeof zone === 'string' && new Intl.DateTimeFormat('en-GB', { timeZone: zone }) ? zone : 'Etc/GMT'; } catch { return 'Etc/GMT'; }
};

// The pastor's own choice for a day wins over the plan. In every question the first option is the right one.
const readingOn = (day, saved) => (saved ? JSON.parse(saved) : plan[day] ? { ...plan[day], rev: 'plan' } : null);
const passage = reading => reading && { book: reading.book, chapter: reading.chapter, from: reading.from, to: reading.to };

const isFinished = (questions, picks) => Array.isArray(picks) && picks.length === questions.length && picks.every((tries, i) =>
  Array.isArray(tries) && tries.at(-1) === 0 && new Set(tries).size === tries.length
  && tries.every(pick => Number.isInteger(pick) && pick >= 0 && pick < questions[i].options.length));

function checked(reading) {
  const problem = new Problem(400, 'bad-reading');
  const { book, chapter, from, to, questions } = Object(reading);
  const verses = books.find(({ code }) => code === book)?.verses[chapter - 1];
  if (!verses || ![chapter, from, to].every(Number.isInteger) || from < 1 || from > to || to > verses) throw problem;
  if (!Array.isArray(questions) || !questions.length || questions.length > 5) throw problem;
  return {
    book, chapter, from, to,
    questions: questions.map(question => {
      const q = tidy(question?.q), verse = question?.verse;
      const options = Array.isArray(question?.options) ? question.options.map(tidy) : [];
      if (!q || q.length > 200 || options.length < 2 || options.length > 4) throw problem;
      if (options.some(option => !option || option.length > 120) || new Set(options.map(plain)).size < options.length) throw problem;
      return { q, options, ...(Number.isInteger(verse) && verse >= from && verse <= to && { verse }) };
    }),
  };
}

export function churchOn(db) {
  async function church() {
    const [saved] = await db(['GET', CHURCH]);
    if (!saved) throw new Problem(404, 'not-started');
    return JSON.parse(saved);
  }

  async function admit(key) {
    const home = await church();
    if (await digest(key) !== home.key) throw new Problem(401, 'wrong-key');
    return home;
  }

  async function start({ pastor, zone } = {}, now = new Date()) {
    const name = tidy(pastor);
    if (!name) throw new Problem(400, 'no-name');
    if (name.length > 40) throw new Problem(400, 'long-name');
    const key = newId(24), where = knownZone(zone);
    const [saved] = await db(['SET', CHURCH, JSON.stringify({ pastor: name, zone: where, since: dayIn(where, now), key: await digest(key) }), 'NX']);
    if (!saved) throw new Problem(409, 'already-started');
    return { key };
  }

  async function today(now = new Date()) {
    const { pastor, zone } = await church();
    const date = dayIn(zone, now), next = shift(date, 1);
    const [[mine, after]] = await db(['HMGET', READINGS, date, next]);
    return { pastor, date, reading: readingOn(date, mine), next: passage(readingOn(next, after)) };
  }

  async function join({ name, same } = {}, now = new Date()) {
    const wanted = tidy(name);
    if (!wanted) throw new Problem(400, 'no-name');
    if (wanted.length > 40) throw new Problem(400, 'long-name');
    const { zone } = await church();
    const id = newId(9);
    const [isNew, known] = await db(['HSETNX', NAMES, plain(wanted), id], ['HGET', NAMES, plain(wanted)]);
    if (isNew) {
      await db(['HSET', PEOPLE, id, JSON.stringify({ name: wanted, since: dayIn(zone, now) })]);
      return { id, name: wanted };
    }
    const [saved] = await db(['HGET', PEOPLE, known]);
    const person = saved ? JSON.parse(saved) : { name: wanted };
    return same ? { id: known, name: person.name } : { taken: true, name: person.name };
  }

  async function done({ id, date, rev, picks } = {}, now = new Date()) {
    const { zone } = await church();
    const current = dayIn(zone, now);
    if (!isDay(date) || date > current || date < shift(current, -2)) throw new Problem(400, 'wrong-day');
    const [person, saved] = await db(['HGET', PEOPLE, String(id)], ['HGET', READINGS, date]);
    if (!person) throw new Problem(404, 'unknown-person');
    const reading = readingOn(date, saved);
    if (!reading || reading.rev !== rev) throw new Problem(409, 'changed');
    if (!isFinished(reading.questions, picks)) throw new Problem(400, 'unfinished');
    await db(['HSETNX', answersOf(date), id, JSON.stringify({ at: now.toISOString(), picks })]);
    return { ok: true };
  }

  async function board(key, { date } = {}, now = new Date()) {
    const { pastor, zone, since } = await admit(key);
    const current = dayIn(zone, now);
    const day = isDay(date) && date <= current ? date : current;
    const ahead = Array.from({ length: 7 }, (_, i) => shift(current, i + 1));
    const [everyone, sent, [mine, ...next]] = await db(['HGETALL', PEOPLE], ['HGETALL', answersOf(day)], ['HMGET', READINGS, day, ...ahead]);
    const people = new Map(rows(everyone));
    const answers = rows(sent).filter(([id]) => people.has(id));
    const finished = new Set(answers.map(([id]) => id));
    const reading = readingOn(day, mine);
    return {
      pastor, since, today: current, day,
      reading: reading && {
        ...reading,
        questions: reading.questions.map((question, i) => ({
          ...question,
          chose: question.options.map((_, option) => answers.filter(([, { picks }]) => picks[i]?.[0] === option).length),
        })),
      },
      read: answers
        .map(([id, { at, picks }]) => ({ id, name: people.get(id).name, at, first: picks.filter(tries => tries[0] === 0).length, of: picks.length }))
        .sort((a, b) => b.at.localeCompare(a.at)),
      notYet: [...people]
        .filter(([id, person]) => !finished.has(id) && person.since <= day)
        .map(([id, { name }]) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      coming: ahead.map((date, i) => ({ date, reading: readingOn(date, next[i]) })),
    };
  }

  // Changing a day clears its answers, so everyone reads the new passage. A reading of null goes back to the plan.
  async function change(key, { date, reading } = {}, now = new Date()) {
    const { zone } = await admit(key);
    if (!isDay(date) || date < dayIn(zone, now)) throw new Problem(400, 'wrong-day');
    const save = reading === null
      ? ['HDEL', READINGS, date]
      : ['HSET', READINGS, date, JSON.stringify({ ...checked(reading), rev: newId(6) })];
    await db(save, ['DEL', answersOf(date)]);
    return { ok: true };
  }

  async function remove(key, { id } = {}) {
    await admit(key);
    const [saved] = await db(['HGET', PEOPLE, String(id)]);
    if (saved) await db(['HDEL', PEOPLE, id], ['HDEL', NAMES, plain(JSON.parse(saved).name)]);
    return { ok: true };
  }

  return { start, today, join, done, board, change, remove };
}
