/* Swarlipi Studio — Versioned Offline Service Worker
 * Cache version and precache asset list are injected by vite.config.ts
 * during production builds.
 */

const CACHE_VERSION = '__SW_CACHE_VERSION__';
const PRECACHE_ASSETS = __SW_PRECACHE_ASSETS__;
const CACHE_PREFIX = 'swarlipi-';

function safeCachePut(event, request, response) {
  const copy = response.clone();
  const writePromise = caches
    .open(CACHE_VERSION)
    .then((cache) => cache.put(request, copy))
    .catch(() => {
      // Ignore quota, opaque, or storage errors cleanly so fetch never rejects.
    });
  if (typeof event.waitUntil === 'function') {
    event.waitUntil(writePromise);
  }
}

function offlineResponse(message) {
  return new Response(message, {
    status: 503,
    statusText: 'Service Unavailable',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

self.addEventListener('install', (event) => {
  const assets = Array.isArray(PRECACHE_ASSETS) ? PRECACHE_ASSETS : ['./', './index.html'];
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => {
      const uniqueAssets = Array.from(new Set(assets));
      const requests = uniqueAssets.map((asset) =>
        new Request(asset, { credentials: 'same-origin' }),
      );
      return cache.addAll(requests);
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_VERSION)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigation requests: network-first with cached shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            safeCachePut(event, request, response);
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_VERSION);
          return (
            (await cache.match(request, { ignoreVary: true })) ||
            (await cache.match('./index.html', { ignoreVary: true })) ||
            (await cache.match('./', { ignoreVary: true })) ||
            offlineResponse('Offline — please reconnect to load Swarlipi Studio.')
          );
        }),
    );
    return;
  }

  // Static assets (JS, CSS, WOFF2 fonts, SVG/PNG icons, manifest): cache-first
  // Use ignoreVary so Vite crossorigin module/stylesheet requests match precached Vary: Origin entries offline.
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            safeCachePut(event, request, response);
          }
          return response;
        })
        .catch(() => offlineResponse('Offline resource unavailable.'));
    }),
  );
});
