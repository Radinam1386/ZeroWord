const scope = self.registration.scope;
const prefix = 'zeroword-shell:' + scope + ':';
const cacheName = prefix + VERSION;
const assets = new Set(FILES.map(file => new URL(file, scope).href));
const index = new URL('index.html', scope).href;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll([...assets].map(url => new Request(url, { cache: 'reload' }))),
  ).catch(async error => {
    await caches.delete(cacheName);
    throw error;
  }));
});

self.addEventListener('activate', event => {
  // A waiting update activates only after the previous version's clients close.
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== cacheName)
    .map(key => caches.delete(key)),
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const url = new URL(request.url);
  if (request.mode === 'navigate' && [new URL(scope).pathname, new URL(index).pathname].includes(url.pathname)) {
    // Serve the version that controls this tab so HTML and lazy chunks agree.
    event.respondWith(caches.open(cacheName).then(cache => cache.match(index, { ignoreVary: true })).then(response => response ?? fetch(request)));
  } else if (assets.has(url.href)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(request.url, { ignoreVary: true })).then(response => response ?? fetch(request)));
  }
});
