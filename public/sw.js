// Lets both pages open without a connection. The network always comes first, so everyone gets the newest version.
// The copies kept here are only for when there is no network. The church's records (/api) are never kept.
const files = [
  '/', '/pastor', '/app.css', '/wood.jpg',
  '/fonts/atkinson-400.woff2', '/fonts/atkinson-700.woff2', '/fonts/besley-700.woff2',
  ...['api', 'books', 'install', 'pastor', 'plan', 'problem', 'read', 'ui'].map(name => `/js/${name}.js`),
];
const shelf = () => caches.open('have-you-read');

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(shelf().then(kept => kept.addAll(files)));
});
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
  const { method, url } = event.request;
  const { origin, pathname } = new URL(url);
  if (method !== 'GET' || origin !== self.location.origin || !files.includes(pathname)) return;
  event.respondWith(fetch(event.request).then(reply => {
    if (reply.ok) {
      const copy = reply.clone();
      event.waitUntil(shelf().then(kept => kept.put(pathname, copy)));
    }
    return reply;
  }, () => caches.match(pathname)));
});
