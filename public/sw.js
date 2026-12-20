// Service worker — keep the home-screen PWA refreshing cleanly.
//
// Strategy:
//   • HTML/navigation → network-first so new deploys are picked up every open,
//     falling back to the last good cached copy when offline.
//   • Everything else → stale-while-revalidate: serve from cache instantly,
//     refresh the cache in the background for next time.
//
// Hashed Vite assets (/assets/*-<hash>.js|css) change filename every build so
// stale copies naturally stop being requested; non-hashed public assets
// (scene PNGs, SVGs) revalidate in the background.

const CACHE = 'autalk-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // The page's update check asks for the live index.html with no-store;
  // let it go straight to the network instead of the cache.
  if (req.cache === 'no-store') return;

  // Network-first for HTML / navigation
  if (req.mode === 'navigate' || req.destination === 'document') {
    event.respondWith((async () => {
      try {
        const resp = await fetch(req, { cache: 'no-cache' });
        if (resp && resp.status === 200) {
          const cache = await caches.open(CACHE);
          cache.put(req, resp.clone());
        }
        return resp;
      } catch (_) {
        const cached = await caches.match(req);
        if (cached) return cached;
        const indexFallback = await caches.match(new URL('./index.html', self.registration.scope).href);
        if (indexFallback) return indexFallback;
        return new Response('offline', { status: 503, statusText: 'offline' });
      }
    })());
    return;
  }

  // Stale-while-revalidate for everything else
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req);
    const fetching = fetch(req).then((resp) => {
      if (resp && resp.status === 200 && resp.type === 'basic') {
        cache.put(req, resp.clone());
      }
      return resp;
    }).catch(() => null);
    return cached || (await fetching) || new Response('offline', { status: 503 });
  })());
});

// Allow the page to ask for a one-shot update check: postMessage {type:'skip-waiting'}
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'skip-waiting') self.skipWaiting();
});
