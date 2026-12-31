// Runs the app on this computer the way Vercel does, with a real but temporary Redis: npm run dev
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { startRedis } from './redis-rest.js';

const root = new URL('../', import.meta.url);
const { headers } = JSON.parse(readFileSync(new URL('vercel.json', root)));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain' };

export async function serve(port = 0, { database = true } = {}) {
  const db = database && await startRedis();
  if (db) { process.env.KV_REST_API_URL = db.url; process.env.KV_REST_API_TOKEN = db.token; }
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    for (const { source, headers: extra } of headers) if (new RegExp(`^${source}$`).test(url.pathname)) for (const { key, value } of extra) response.setHeader(key, value);
    const api = url.pathname.match(/^\/api\/(\w+)$/);
    if (api && existsSync(new URL(`api/${api[1]}.js`, root))) {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const handler = (await import(new URL(`api/${api[1]}.js`, root)))[request.method];
      if (!handler) { response.writeHead(405).end(); return; }
      const reply = await handler(new Request(url, { method: request.method, headers: request.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }));
      response.writeHead(reply.status, Object.fromEntries(reply.headers)).end(Buffer.from(await reply.arrayBuffer()));
      return;
    }
    const file = ['', '.html', 'index.html'].map(end => new URL(`public${url.pathname}${end}`, root)).find(path => existsSync(path) && statSync(path).isFile());
    if (!file) { response.writeHead(404).end('Not found'); return; }
    response.setHeader('Content-Type', types[extname(file.pathname)] ?? 'application/octet-stream');
    response.end(readFileSync(file));
  });
  await new Promise(done => server.listen(port, done));
  return { address: `http://localhost:${server.address().port}`, db, stop() { server.close(); server.closeAllConnections(); if (db) db.stop(); } };
}

if (process.argv[1] === new URL(import.meta.url).pathname) console.log((await serve(4321)).address);
