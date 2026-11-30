const CACHE = 'subversum-next-v1';
const CACHE_PREFIX = 'subversum-next-';

self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

async function fromCache(request) {
  const cache = await caches.open(CACHE);
  return cache.match(request);
}

async function fromNetwork(request) {
  const response = await fetch(request);
  if (response.ok) {
    try {
      const cache = await caches.open(CACHE);
      await cache.put(request, response.clone());
    } catch {
      // A cache write failure should still leave the network response usable.
    }
  }
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== location.origin || !url.pathname.startsWith('/next/')) return;

  if (request.mode === 'navigate' || url.pathname === '/next/engine.wasm') {
    event.respondWith(fromNetwork(request).catch(async () => (await fromCache(request)) ?? Response.error()));
    return;
  }

  event.respondWith(fromCache(request).then(hit => hit ?? fromNetwork(request)));
});
