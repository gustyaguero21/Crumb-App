// Service worker de Crumb: permite instalar la app y abrirla aunque la
// conexión esté floja. Siempre intenta primero la versión nueva (red) y
// usa la copia guardada solo si no hay internet.
const CACHE = 'crumb-v26';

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
  // config.js siempre fresco. El resto se revisa con el servidor en cada carga (si no cambió, la respuesta es mínima):
  // así una versión nueva subida a GitHub llega enseguida también a los celulares.
  const fresco = url.pathname.endsWith('/config.js') ? { cache: 'no-store' } : { cache: 'no-cache' };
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

// Tocar un aviso de Crumb abre la app en la página del aviso
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const destino = new URL('./' + (e.notification.data?.enlace || '#/'), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
    const abierta = ventanas.find((v) => v.url.startsWith(self.registration.scope));
    if (abierta) return abierta.focus().then((v) => v.navigate ? v.navigate(destino) : v);
    return self.clients.openWindow(destino);
  }));
});
