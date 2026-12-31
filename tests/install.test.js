// The app on a phone's own screen: what gets put there, and what still opens without a connection.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import vm from 'node:vm';

const file = path => new URL(`../public${path}`, import.meta.url);
const text = path => readFileSync(file(path), 'utf8');
const page = { '/': '/index.html', '/pastor': '/pastor.html' };

// The size of a picture, and whether it can have see-through parts, read from the PNG itself.
const png = path => {
  const data = readFileSync(file(path));
  assert.equal(data.toString('latin1', 1, 4), 'PNG');
  return { size: `${data.readUInt32BE(16)}x${data.readUInt32BE(20)}`, seeThrough: data[25] >= 4 };
};
const setting = (html, pattern) => html.match(pattern)?.[1];

for (const [name, address] of [['church', '/'], ['pastor', '/pastor']]) describe(`the ${name}’s icon`, () => {
  const manifest = () => JSON.parse(text(`/${name}.webmanifest`));

  test('opens its own page, without the browser around it', () => {
    const { id, start_url, scope, display } = manifest();
    assert.deepEqual({ id, start_url, scope, display }, { id: address, start_url: address, scope: address, display: 'standalone' });
  });

  test('has a name that fits under an icon, the same on every phone', () => {
    const { short_name } = manifest();
    assert.ok(short_name.length <= 13, short_name);
    assert.equal(setting(text(page[address]), /name="apple-mobile-web-app-title" content="([^"]+)"/), short_name);
  });

  test('has a picture in every size and shape phones ask for', () => {
    const { icons } = manifest();
    for (const { src, sizes, type } of icons) {
      assert.equal(png(src).size, sizes, src);
      assert.equal(type, 'image/png');
    }
    const plain = icons.filter(({ purpose = 'any' }) => purpose === 'any').map(({ sizes }) => sizes);
    assert.deepEqual(plain, ['192x192', '512x512']);
    // Android cuts this one into a circle or a square, so it must be filled to its edges.
    const cut = icons.filter(({ purpose }) => purpose === 'maskable');
    assert.equal(cut.length, 1);
    assert.equal(png(cut[0].src).seeThrough, false);
  });

  test('works on an iPhone, which has its own settings', () => {
    const html = text(page[address]);
    assert.deepEqual(png(setting(html, /rel="apple-touch-icon" href="([^"]+)"/)), { size: '180x180', seeThrough: false });
    assert.match(html, /name="apple-mobile-web-app-capable" content="yes"/);
  });
});

test('the two icons look different, for a pastor who has both', () => {
  const pictures = ['church', 'pastor'].map(name => JSON.parse(text(`/${name}.webmanifest`)).icons.map(({ src }) => src));
  assert.equal(new Set(pictures.flat()).size, 6);
  assert.notEqual(setting(text('/index.html'), /rel="apple-touch-icon" href="([^"]+)"/), setting(text('/pastor.html'), /rel="apple-touch-icon" href="([^"]+)"/));
});

test('no page offers an icon by itself, because the demo must never install the real church’s page', () => {
  for (const html of ['/index.html', '/pastor.html', '/demo.html', '/start.html']) assert.doesNotMatch(text(html), /rel="manifest"/, html);
});

describe('without a connection', () => {
  const site = 'https://church.test';

  // The real sw.js, with a pretend network and a pretend place to keep things.
  function phone() {
    const kept = new Map(), events = {}, asked = [];
    let network = path => new Response(`new ${path}`);
    const world = {
      URL, location: new URL(`${site}/sw.js`), clients: { claim: async () => {} }, skipWaiting: async () => {},
      addEventListener: (name, work) => { events[name] = work; },
      caches: {
        open: async () => ({
          addAll: async paths => { for (const path of paths) kept.set(path, new Response(`old ${path}`)); },
          put: async (path, reply) => { kept.set(path, reply); },
        }),
        match: async path => kept.get(path)?.clone(),
      },
      fetch: async ({ url }) => { asked.push(url); return network(new URL(url).pathname); },
    };
    world.self = world;
    vm.runInNewContext(text('/sw.js'), world);
    const send = async (name, details) => {
      const jobs = [];
      let answer;
      events[name]({ ...details, waitUntil: job => jobs.push(job), respondWith: reply => { answer = reply; } });
      const reply = await answer;
      await Promise.all(jobs);
      return reply;
    };
    return {
      kept, asked,
      installs: () => send('install'),
      loses: () => { network = () => { throw new TypeError('offline'); }; },
      breaks: () => { network = () => new Response('broken', { status: 500 }); },
      opens: (path, options) => send('fetch', { request: new Request(new URL(path, site), options) }),
    };
  }
  const said = async reply => (await reply)?.text();

  test('both pages still open', async () => {
    const mine = phone();
    await mine.installs();
    mine.loses();
    assert.equal(await said(mine.opens('/')), 'old /');
    assert.equal(await said(mine.opens('/pastor')), 'old /pastor');
  });

  test('with a connection, everyone gets the newest version, and that is the one kept', async () => {
    const mine = phone();
    await mine.installs();
    assert.equal(await said(mine.opens('/js/read.js')), 'new /js/read.js');
    mine.loses();
    assert.equal(await said(mine.opens('/js/read.js')), 'new /js/read.js');
  });

  test('a broken page is never kept', async () => {
    const mine = phone();
    await mine.installs();
    mine.breaks();
    assert.equal((await mine.opens('/')).status, 500);
    mine.loses();
    assert.equal(await said(mine.opens('/')), 'old /');
  });

  test('the church’s records, the videos and other sites are left alone', async () => {
    const mine = phone();
    await mine.installs();
    for (const path of ['/api/today', '/api/pastor?date=2026-12-31', '/videos/phone.mp4', 'https://elsewhere.test/']) assert.equal(await mine.opens(path), undefined, path);
    assert.equal(await mine.opens('/', { method: 'POST' }), undefined);
    assert.deepEqual(mine.asked, []);
  });

  test('the pastor’s key is never kept with the pages', async () => {
    const mine = phone();
    await mine.installs();
    await mine.opens('/pastor?from=whatsapp#0123456789abcdef');
    assert.deepEqual([...mine.kept.keys()].filter(path => /[?#]/.test(path)), []);
  });

  // The styles, fonts, pictures and scripts a page uses, and the scripts those scripts use.
  function needs(path, found = new Set()) {
    if (found.has(path)) return found;
    found.add(path);
    if (!page[path] && !/\.(css|js)$/.test(path)) return found;
    const source = text(page[path] ?? path);
    const more = page[path] ? source.matchAll(/<(?:link rel="(?:stylesheet|preload)" href|script type="module" src)="([^"]+)"/g)
      : path.endsWith('.css') ? source.matchAll(/url\(([^)]+)\)/g)
        : source.matchAll(/^import .* from '([^']+)';$/gm);
    for (const [, next] of more) needs(new URL(next, new URL(path, site)).pathname, found);
    return found;
  }

  test('nothing a page needs is missing, and everything on the list exists', async () => {
    const mine = phone();
    await mine.installs();
    const needed = [...needs('/'), ...needs('/pastor')];
    assert.ok(needed.includes('/js/ui.js') && needed.includes('/wood.jpg') && needed.includes('/fonts/atkinson-700.woff2'), 'the search itself works');
    assert.deepEqual(needed.filter(path => !mine.kept.has(path)), []);
    assert.deepEqual([...mine.kept.keys()].filter(path => !existsSync(file(page[path] ?? path))), []);
  });
});
