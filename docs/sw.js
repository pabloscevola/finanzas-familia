// Guarda la app para que abra rápido y sin conexión. Los datos NO pasan por acá.
const CACHE = 'finanzas-v1.45.0';
const ARCHIVOS = ['./', 'index.html', 'styles.css', 'nucleo.js', 'motor.js', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'icon.svg', 'fonts/inter-latin.woff2'];
// Al instalar baja todo del servidor ('reload'), nunca del caché del navegador, para no quedar con un archivo viejo.
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.map(u => new Request(u, { cache: 'reload' }))))); self.skipWaiting(); });
// Compartir con la app (share_target del manifiesto): el PDF o la imagen que se comparte desde el banco o el mail llega acá, dentro del
// celular, y queda en un caché propio hasta que la app lo toma para la importación. No pasa por ningún servidor.
const COMPARTIDOS = 'ff-compartidos';
async function recibirCompartido(req) {
  try {
    const fd = await req.formData(), fs = fd.getAll('archivos').filter(f => f && typeof f === 'object' && f.size > 0), c = await caches.open(COMPARTIDOS);
    for (const k of await c.keys()) await c.delete(k);
    await Promise.all(fs.slice(0, 10).map((f, i) => c.put('compartido/' + i, new Response(f, { headers: { 'Content-Type': f.type || 'application/octet-stream', 'X-Nombre': encodeURIComponent(f.name || 'compartido') } }))));
  } catch (x) { /* sin archivos: la app abre la importación vacía */ }
  return Response.redirect(new URL('./?compartido=1#importar', self.registration.scope).href, 303);
}
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== COMPARTIDOS).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'POST' && u.origin === location.origin && u.pathname.endsWith('/compartir')) { e.respondWith(recibirCompartido(e.request)); return; }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // Balances de la SEC (docs/fund): cambian sin nueva versión de la app, así que van primero a la red.
  if (u.pathname.includes('/fund/')) {
    e.respondWith(fetch(e.request).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return res; }).catch(() => caches.match(e.request).then(r => r || Response.error())));
    return;
  }
  // Caché primero: la app abre al instante aun con mala señal. Las versiones nuevas llegan con un sw.js nuevo
  // (otro nombre de CACHE), que vuelve a bajar todos los archivos al instalarse; la app avisa para recargar.
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(res => { if (res.ok) c.put(e.request, res.clone()); return res; }))));
});

// Notificaciones: el servidor manda solo datos (por Firebase Cloud Messaging) y acá se arma el aviso.
self.addEventListener('push', e => {
  let d = {};
  try { const j = e.data ? e.data.json() : {}; d = j.data || j.notification || j; } catch (x) { d = { cuerpo: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.titulo || d.title || 'Finanzas Familia', {
    body: d.cuerpo || d.body || '', icon: 'icon-192.png', tag: d.tag || undefined, renotify: !!d.tag, data: { url: d.url || './' }
  }));
});
// Al tocarla: si la app está abierta va a esa vista; si no, la abre ahí.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    const w = ws.find(x => x.url.startsWith(self.registration.scope));
    if (w) { w.postMessage({ ir: url }); return w.focus(); }
    return self.clients.openWindow(url);
  }));
});
