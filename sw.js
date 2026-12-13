const CACHE_NAME = 'calmroot-cache-v5';

const APP_FILES = [
  './index.html',
  './manifest.webmanifest',
  './icon.svg'
];

const INDEX_URL = new URL(
  './index.html',
  self.registration.scope
).href;

// Install the updated service worker.
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);

    await Promise.all(
      APP_FILES.map(async file => {
        try {
          const url = new URL(file, self.registration.scope).href;
          const response = await fetch(url, {
            cache: 'reload'
          });

          if (response.ok) {
            await cache.put(url, response);
          }
        } catch (error) {
          // Continue installation if an asset is unavailable.
        }
      })
    );

    await self.skipWaiting();
  })());
});

// Activate the new version and remove old CALMROOT caches.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();

    await Promise.all(
      keys
        .filter(key =>
          key.startsWith('calmroot-cache-') &&
          key !== CACHE_NAME
        )
        .map(key => caches.delete(key))
    );

    await self.clients.claim();
  })());
});

// Fetch pages and assets.
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);

  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin
  ) {
    return;
  }

  // Always check the network first for page navigation.
  if (
    request.mode === 'navigate' ||
    request.destination === 'document'
  ) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request, {
          cache: 'no-store'
        });

        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(INDEX_URL, response.clone());
        }

        return response;
      } catch (error) {
        const cached = await caches.match(INDEX_URL);

        if (cached) {
          return cached;
        }

        return new Response(
          'CALMROOT is offline. Please reconnect and reload.',
          {
            status: 503,
            headers: {
              'Content-Type': 'text/plain; charset=utf-8'
            }
          }
        );
      }
    })());

    return;
  }

  // Refresh assets online and use cached assets when offline.
  event.respondWith((async () => {
    try {
      const response = await fetch(request);

      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }

      return response;
    } catch (error) {
      return (await caches.match(request)) || Response.error();
    }
  })());
});
