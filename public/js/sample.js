// The demo: the app's own rules, with made-up people, kept only in this browser.
import { browserDb } from './browser-db.js';
import { churchOn } from './church.js';
import { plan } from './plan.js';

const db = browserDb('have-you-read-demo');
const church = churchOn(db);
const readings = Object.values(plan);
const people = [['Ama', [[0], [0], [0]]], ['Kofi', [[1, 0], [0], [0]]], ['Grace', [[0], [0], [2, 0]]], ['Daniel', [[1, 0], [0], [0]]], ['Esi'], ['Samuel'], ['Abena']];

// Start with a church where four people have already read today and three have not.
async function fill() {
  const now = new Date(), day = 86_400_000;
  await db(...['church', 'people', 'names', 'readings', 'key'].map(name => ['DEL', `hyr:${name}`]));
  try { localStorage.removeItem('have-you-read-demo-phone'); } catch { /* nothing was kept */ }
  const { key } = await church.start({ pastor: 'Pastor James', zone: Intl.DateTimeFormat().resolvedOptions().timeZone }, now);
  const { date } = await church.today(now);
  await db(['SET', 'hyr:key', JSON.stringify({ key, date })]);
  for (let i = 0; i < 8; i++) await church.change(key, { date: new Date(Date.parse(date) + i * day).toISOString().slice(0, 10), reading: readings[i] }, now);
  const { reading: { rev } } = await church.today(now);
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  for (const [i, [name, picks]] of people.entries()) {
    const { id } = await church.join({ name }, now);
    if (picks) await church.done({ id, date, rev, picks }, new Date(now - (now - midnight) * [.62, .4, .21, .06][i]));
  }
}

async function ready() {
  const [saved] = await db(['GET', 'hyr:key']);
  const { key, date } = JSON.parse(saved ?? '{}');
  if (key && (await church.today()).date === date) return key;
  await fill();
  return JSON.parse((await db(['GET', 'hyr:key']))[0]).key;
}

// Both halves of the demo page open at once, so only one of them may fill the records.
let key;
const open = () => (key ??= navigator.locks ? navigator.locks.request('have-you-read-demo', ready) : ready());
const forEveryone = name => async details => { await open(); return church[name](details); };
const forPastor = name => async (_, details) => church[name](await open(), details);

export const sample = {
  today: async () => { await open(); return church.today(); },
  join: forEveryone('join'), done: forEveryone('done'), start: forEveryone('start'),
  board: forPastor('board'), change: forPastor('change'), remove: forPastor('remove'),
};
