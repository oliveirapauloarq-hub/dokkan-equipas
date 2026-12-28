// Rede primeiro (dados e app sempre atuais); sem rede, usa a última cópia. As imagens ficam guardadas depois de vistas.
const C = 'dokkan-1', I = 'dokkan-img-1'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return
  const url = new URL(e.request.url)
  if (url.hostname === 'cdn.dokkan.fyi') {
    e.respondWith(caches.open(I).then(async c => (await c.match(e.request)) ?? fetch(e.request).then(r => { c.put(e.request, r.clone()); return r })))
  } else if (url.origin === location.origin) {
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)) } return r }).catch(() => caches.match(e.request)))
  }
})
