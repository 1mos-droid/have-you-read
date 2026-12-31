// Talks to the Upstash Redis database over HTTPS. Vercel adds the address and token once the database is connected.
import { Problem } from '../public/js/problem.js';

const setting = name => Object.entries(process.env).find(([key, value]) => value && name.test(key))?.[1];

export async function redis(...commands) {
  const address = setting(/(^|_)(KV_REST_API_URL|UPSTASH_REDIS_REST_URL)$/);
  const token = setting(/(^|_)(KV_REST_API_TOKEN|UPSTASH_REDIS_REST_TOKEN)$/);
  if (!address || !token) throw new Problem(503, 'no-database');
  const answer = await fetch(`${address.replace(/\/$/, '')}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if (!answer.ok) throw new Error(`The database answered ${answer.status}`);
  return (await answer.json()).map(({ result, error }) => {
    if (error) throw new Error(error);
    return result;
  });
}
