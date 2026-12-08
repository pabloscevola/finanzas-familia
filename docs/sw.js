// Guarda la app para que abra rápido y sin conexión. Los datos NO pasan por acá.
const CACHE = 'finanzas-v1.20.2';
const ARCHIVOS = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'icon.svg', 'fonts/inter-latin.woff2'];
// Al instalar baja todo del servidor ('reload'), nunca del caché del navegador, para no quedar con un archivo viejo.
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.map(u => new Request(u, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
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
