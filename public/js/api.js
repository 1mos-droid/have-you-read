// How the pages talk to the church's records. The demo keeps made-up records in the browser instead.
import { Problem } from './problem.js';

async function call(name, { method = 'GET', key, body, query = '' } = {}) {
  let reply;
  try {
    reply = await fetch(`/api/${name}${query}`, {
      method, cache: 'no-store', signal: AbortSignal.timeout?.(20_000),
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(key && { Authorization: `Bearer ${key}` }) },
      body: body && JSON.stringify(body),
    });
  } catch { throw new Problem(0, 'offline'); }
  const answer = await reply.json().catch(() => null);
  if (!reply.ok || !answer) throw new Problem(reply.status, answer?.error ?? 'broken');
  return answer;
}

const real = {
  today: () => call('today'),
  join: body => call('join', { method: 'POST', body }),
  done: body => call('done', { method: 'POST', body }),
  start: body => call('start', { method: 'POST', body }),
  board: (key, { date } = {}) => call('pastor', { key, query: date ? `?date=${date}` : '' }),
  change: (key, body) => call('pastor', { method: 'POST', key, body: { ...body, do: 'change' } }),
  remove: (key, body) => call('pastor', { method: 'POST', key, body: { ...body, do: 'remove' } }),
};

export const demo = new URLSearchParams(location.search).has('demo');
export const api = !demo ? real : Object.fromEntries(Object.keys(real).map(name =>
  [name, async (...details) => (await import('./sample.js')).sample[name](...details)]));
