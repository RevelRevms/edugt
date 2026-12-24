/* Hace posible instalar cada institución como una app con su nombre y su logo, y recibe los avisos de cambio de clase.
   No guarda páginas ni datos: solo entrega la ficha de la app que prepara js/instalar.js; todo lo demás va directo a la red. */
const BASE = self.registration.scope, FICHA = new URL('manifest.webmanifest', BASE).pathname;
self.addEventListener('install', e => {
  self.skipWaiting(); // donde se puede, el navegador ni siquiera pasa por aquí para lo demás
  if (e.addRoutes) try { e.waitUntil(e.addRoutes({ condition: { not: { urlPattern: new URLPattern({ pathname: FICHA }) } }, source: 'network' }).catch(() => {})); } catch { /* navegador anterior */ }
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (new URL(e.request.url).pathname === FICHA) e.respondWith(caches.open('gestor-app').then(c => c.match(e.request.url)).then(r => r || fetch(e.request)));
});
// Aviso que manda la función gestor-avisos. Cada uno reemplaza al anterior: en el teléfono solo queda el más reciente
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch { /* sin contenido */ }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Cambio de clase', { body: d.cuerpo || 'Revisa tu horario.', icon: d.icono || new URL('images/icono-192.png', BASE).href, badge: new URL('images/insignia.png', BASE).href, tag: 'clase', renotify: true, lang: 'es', vibrate: [250, 120, 250], data: { url: BASE + (d.codigo ? `?i=${encodeURIComponent(d.codigo)}` : '') } })
    .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true })).then(l => l.forEach(c => c.postMessage({ aviso: true })))); // la página abierta sabe que ya se mostró
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { const c = l.find(x => x.url.startsWith(BASE)); return c ? c.focus() : self.clients.openWindow(e.notification.data.url); }));
});
