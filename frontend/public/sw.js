// Sésamo POS Service Worker v10 - Auto-cache refresh & PWA support
const CACHE_NAME = 'sesamo-pos-v10';
const STATIC_ASSETS = [
  '/pos/manifest.json',
  '/pos/logo.png',
  '/pos/icon-512.png',
  '/pos/icon-192.png'
];

// Install: Cache essential static images and skip waiting immediately
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('Error precaching static assets:', err);
      });
    })
  );
  self.skipWaiting();
});

// Activate: Delete ALL old caches and claim clients immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('[SW] Purging old cache:', key);
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch: Always bypass cache for navigation / HTML so code updates apply immediately!
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  
  const url = new URL(event.request.url);
  
  // Skip backend API requests
  if (url.pathname.startsWith('/api') || url.port === '4000') {
    return;
  }

  // Navigation requests (HTML documents): NEVER serve stale cache, always fetch fresh from network!
  if (event.request.mode === 'navigate' || event.request.destination === 'document' || url.pathname.endsWith('index.html')) {
    event.respondWith(
      fetch(event.request).catch(() => caches.match('/pos/index.html') || caches.match('./index.html') || caches.match('index.html'))
    );
    return;
  }

  // Network first for all other assets with cache fallback
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch(() => {
        return caches.match(event.request);
      })
  );
});
