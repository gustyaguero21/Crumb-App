// Service worker de Crumb: permite instalar la app y abrirla aunque la
// conexión esté floja. Siempre intenta primero la versión nueva (red) y
// usa la copia guardada solo si no hay internet.
const CACHE = 'crumb-v66';

self.addEventListener('install', (e) => {
  // Lo mínimo para que, sin internet, Crumb abra y muestre "Sin conexión" en vez del dinosaurio.
  // Se guarda de a un archivo: si uno falla, los demás igual quedan.
  const BASE = ['./', 'index.html', 'css/estilos.css', 'config.js', 'manifest.webmanifest',
    'js/tema.js', 'js/inicio-ios.js', 'js/app.js', 'js/sb.js', 'js/ui.js', 'js/integridad.js', 'js/notificaciones.js', 'js/instalar.js', 'js/sesion-pestana.js',
    'js/vistas/ingreso.js', 'js/vistas/inicio.js', 'vendor/supabase.js', 'assets/logo-crumb-128.png', 'assets/escudo-san-nicolas.png',
    'assets/iconos/icono-192.png', 'assets/iconos/favicon.png', 'assets/fuentes/jakarta.woff2'];
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(BASE.map((u) => c.add(new Request(u, { cache: 'no-cache' }))))));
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
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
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
