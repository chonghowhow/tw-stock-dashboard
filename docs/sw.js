const V = 'hs-e89ba0b35d', SHELL = ['./', 'app.js?v=e89ba0b35d', 'app.css?v=e89ba0b35d', 'd3.min.js', 'icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x !== 'hs-data').map(x => caches.delete(x)))).then(() => self.clients.claim())));
// 先用網路，沒網路才用上次的（資料檔本身是加密的）
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const data = u.pathname.includes('/data/') || u.pathname.endsWith('/keys.json');
  e.respondWith(fetch(e.request).then(async r => { if (r.ok) { const c = await caches.open(data ? 'hs-data' : V); if (data) await c.delete(e.request, { ignoreSearch: true }); await c.put(e.request, r.clone()); } return r; })
    .catch(async () => (await caches.match(e.request)) || (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
