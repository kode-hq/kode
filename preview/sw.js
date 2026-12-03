/* Kode service worker - app shell cache only. */
const V = 'kode-v1';
const SHELL = [
  '/kode/',
  '/kode/index.html',
  '/kode/explore.html',
  '/kode/search.html',
  '/kode/style.css',
  '/kode/common.js',
  '/kode/manifest.webmanifest',
  '/kode/icon.svg',
  '/kode/favicon-32.png',
  '/kode/favicon-192.png',
  '/kode/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(V).then((c) => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== V).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Never cache the Apps Script API or Firebase traffic.
  if (!url.pathname.startsWith('/kode/')) return;

  // Navigations: network first, fall back to cached shell when offline.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).catch(() =>
        caches.match('/kode/index.html').then((r) => r || caches.match('/kode/'))
      )
    );
    return;
  }

  // Static assets: stale-while-revalidate.
  e.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(V).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || net;
    })
  );
});
