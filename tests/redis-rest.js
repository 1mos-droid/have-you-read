// A real Redis behind the same REST interface Upstash uses, so the tests run the app's own database code.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { connect } from 'node:net';

const wait = ms => new Promise(done => setTimeout(done, ms));
const free = () => new Promise(done => { const s = createServer().listen(0, () => { const { port } = s.address(); s.close(() => done(port)); }); });

function read(text, at = 0) {
  const end = text.indexOf('\r\n', at);
  if (end < 0) return null;
  const kind = text[at], line = text.slice(at + 1, end), next = end + 2;
  if (kind === '+') return [{ result: line }, next];
  if (kind === '-') return [{ error: line }, next];
  if (kind === ':') return [{ result: Number(line) }, next];
  const size = Number(line);
  if (size < 0) return [{ result: null }, next];
  if (kind === '$') return text.length < next + size + 2 ? null : [{ result: text.slice(next, next + size) }, next + size + 2];
  const list = [];
  let place = next;
  for (let i = 0; i < size; i++) { const item = read(text, place); if (!item) return null; list.push(item[0].result); place = item[1]; }
  return [{ result: list }, place];
}

export async function startRedis() {
  const port = await free();
  const server = spawn('redis-server', ['--port', port, '--save', '', '--appendonly', 'no'], { stdio: 'ignore' });
  let socket;
  for (let i = 0; i < 100 && !socket; i++) {
    await wait(30);
    socket = await new Promise(done => { const s = connect(port, '127.0.0.1', () => done(s)); s.on('error', () => done(null)); });
  }
  socket.setEncoding('latin1');
  let buffer = '';
  const waiting = [];
  socket.on('data', part => {
    buffer += part;
    for (let item; (item = read(buffer));) { buffer = buffer.slice(item[1]); waiting.shift()(item[0]); }
  });
  const bytes = text => Buffer.from(String(text), 'utf8');
  const utf8 = value => typeof value === 'string' ? Buffer.from(value, 'latin1').toString('utf8') : Array.isArray(value) ? value.map(utf8) : value;
  const send = command => new Promise(done => {
    waiting.push(({ result, error }) => done(error ? { error } : { result: utf8(result) }));
    socket.write(Buffer.concat([bytes(`*${command.length}\r\n`), ...command.flatMap(word => [bytes(`$${bytes(word).length}\r\n`), bytes(word), bytes('\r\n')])]));
  });
  const rest = createServer(async (request, response) => {
    let body = '';
    for await (const part of request) body += part;
    if (request.headers.authorization !== 'Bearer test-token') { response.writeHead(401).end('{"error":"Unauthorized"}'); return; }
    const results = [];
    for (const command of JSON.parse(body)) results.push(await send(command));
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify(results));
  });
  await new Promise(done => rest.listen(0, '127.0.0.1', done));
  return {
    url: `http://127.0.0.1:${rest.address().port}`, token: 'test-token', send,
    stop() { socket.destroy(); server.kill(); rest.close(); rest.closeAllConnections(); },
  };
}
