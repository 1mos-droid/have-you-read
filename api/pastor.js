// The pastor's private page. Every request carries the key from the pastor's own link.
import { board, change, remove } from '../lib/church.js';
import { bodyOf, keyFrom, reply } from '../lib/http.js';
import { Problem } from '../public/js/problem.js';

const tasks = new Map([['change', change], ['remove', remove]]);

export const GET = request => reply(() => board(keyFrom(request), { date: new URL(request.url).searchParams.get('date') }));

export const POST = request => reply(async () => {
  const body = await bodyOf(request);
  const task = tasks.get(body.do);
  if (!task) throw new Problem(400, 'unknown-task');
  return task(keyFrom(request), body);
});
