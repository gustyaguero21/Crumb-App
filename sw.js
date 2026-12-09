// Service worker de Crumb: permite instalar la app y abrirla aunque la
// conexión esté floja. Siempre intenta primero la versión nueva (red) y
// usa la copia guardada solo si no hay internet.
const CACHE = 'crumb-v3';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', 'index.html', 'css/estilos.css', 'config.js'])).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // Supabase y otros: directo
  // config.js siempre fresco: así un cambio de configuración se ve enseguida
  const fresco = url.pathname.endsWith('/config.js') ? { cache: 'no-store' } : {};
  e.respondWith(
    fetch(req, fresco)
      .then((res) => {
        if (res.ok) {
          const copia = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copia));
        }
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || caches.match('index.html')))
  );
});
