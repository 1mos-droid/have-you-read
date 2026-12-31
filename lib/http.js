// One place that turns results, and problems, into replies.
import { Problem } from '../public/js/problem.js';

const send = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function reply(work) {
  try {
    return send(await work());
  } catch (error) {
    if (error instanceof Problem) return send({ error: error.code }, error.status);
    console.error(error);
    return send({ error: 'broken' }, 500);
  }
}

export const keyFrom = request => (request.headers.get('authorization') ?? '').replace(/^Bearer /, '');
export const bodyOf = async request => (await request.json().catch(() => null)) ?? {};
