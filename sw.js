// GymFlow Service Worker v3
const CACHE = 'gymflow-v3';
const STATIC = [
  '/index.html',
  '/manifest.json',
  '/css/main.css',
  '/css/themes.css',
  '/css/components.css',
  '/js/app.js',
  '/js/firebase-config.js',
  '/js/cloudinary.js',
  '/js/i18n.js',
  '/js/themes.js',
  '/js/ui.js'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => {
      return Promise.allSettled(STATIC.map(url => c.add(url).catch(() => {})));
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const url = e.request.url;

  // Only handle http/https — skip chrome-extension, data:, blob: etc.
  if (!url.startsWith('http')) return;

  // Skip all external/API requests — let browser handle them normally
  const skipPatterns = [
    'firebaseapp.com', 'googleapis.com', 'gstatic.com',
    'cloudinary.com', 'cdnjs.cloudflare.com', 'cdn.jsdelivr.net',
    'fonts.googleapis.com', 'fonts.gstatic.com', 'identitytoolkit'
  ];
  if (skipPatterns.some(p => url.includes(p))) return;

  // Cache-first for local assets
  e.respondWith(
    caches.match(e.request).then(cached => {
      if (cached) return cached;
      return fetch(e.request).then(response => {
        // Only cache valid same-origin GET responses
        if (
          response.ok &&
          e.request.method === 'GET' &&
          url.startsWith(self.location.origin)
        ) {
          const clone = response.clone();
          caches.open(CACHE).then(c => c.put(e.request, clone)).catch(() => {});
        }
        return response;
      }).catch(() => caches.match('/index.html'));
    })
  );
});
