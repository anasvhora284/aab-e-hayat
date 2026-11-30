// Precache the whole book on install; serve cache-first, refresh in background
// (stale-while-revalidate), so new data.js/app.js land on the next launch.
const CACHE = 'aab-e-hayat-v3';
const ASSETS = [
  './', 'index.html', 'styles.css', 'app.js', 'cursor-light.js', 'theme-init.js', 'data.js',
  'book-cover.jpg', 'cover.svg', 'divider.svg', 'chapter-art.svg',
  'manifest.webmanifest', 'seo.css', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const isShell = req.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/index.html');
  if (req.mode === 'navigate' && !isShell) {
    // Static pages (/chapter/N/, 404): network-first, then cache, then the app shell.
    e.respondWith(
      fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(async () => {
        const cache = await caches.open(CACHE);
        return (await cache.match(req)) || (await cache.match('index.html'));
      })
    );
    return;
  }
  const key = isShell ? 'index.html' : req;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(key, { ignoreSearch: true });
      const fresh = fetch(req).then((res) => {
        if (res.ok) cache.put(key, res.clone());
        return res;
      }).catch(() => cached);
      return cached || fresh;
    })
  );
});
