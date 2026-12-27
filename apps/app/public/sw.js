// Keeps a copy of the web app in the browser, so that it opens with no network.
// scripts/build.mjs fills in the two values below. The data itself is in SQLite, not here.
const VERSION = '__VERSION__';
const FILES = ['__FILES__'];

self.addEventListener('install', (event) => {
  // cache: 'reload' skips the browser's own cache, so files of two versions can't be mixed.
  const fresh = FILES.map((file) => new Request(file, { cache: 'reload' }));
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(fresh)));
});

// A new version takes over when every tab of the old one is closed, and only then removes its files.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== VERSION).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  const file = request.mode === 'navigate' ? '/' : request;
  event.respondWith(caches.match(file).then((saved) => saved ?? fetch(request)));
});
