// Service worker: funciona sin conexión y muestra los avisos.
const VERSION = 'juegos-ecm-v1';
const BASICO = ['./', 'index.html', 'app.js', 'app.css', 'config.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(BASICO)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // escudos, fuentes: los gestiona el navegador
  const datos = url.pathname.includes('/data/');
  if (datos) {
    // Datos: primero la red; sin conexión, lo último guardado.
    e.respondWith(fetch(req).then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(VERSION).then((c) => c.put(url.pathname, copia)); }
      return r;
    }).catch(() => caches.match(url.pathname)));
    return;
  }
  // La app: lo guardado al momento y se renueva por detrás.
  e.respondWith(caches.match(req).then((guardado) => {
    const red = fetch(req).then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(VERSION).then((c) => c.put(req, copia)); }
      return r;
    }).catch(() => guardado);
    return guardado || red;
  }));
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'Juegos ECM', body: e.data?.text() || '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Juegos ECM', {
    body: d.body || '', tag: d.tag, icon: 'icons/icon-192.png', badge: 'icons/badge.png', data: { url: d.url || './' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const destino = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    for (const c of cs) {
      if (c.url.startsWith(self.registration.scope)) { c.postMessage({ url: destino }); return c.focus(); }
    }
    return self.clients.openWindow(destino);
  }));
});
