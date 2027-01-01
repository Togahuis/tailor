// Bewaart de app op het toestel zodat hij snel en offline start. Verhoog VERSION bij elke wijziging.
const VERSION = 'tailor-v25';
const CORE = ['./', 'index.html', 'controle.html', 'privacy.html', 'css/app.css', 'js/config.js', 'js/core.js', 'js/klant.js', 'js/controle.js', 'js/marker.js', 'js/stem.js', 'merkteken.pdf', 'manifest.webmanifest', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // eerst netwerk voor de app zelf (zodat updates meteen werken), cache als terugval; modelbestanden uit cache
  const heavy = u.pathname.includes('/mp/');
  e.respondWith(heavy
    ? caches.match(e.request).then(r => r || fetch(e.request).then(res => { const c = res.clone(); caches.open(VERSION).then(ca => ca.put(e.request, c)); return res; }))
    : fetch(e.request).then(res => { const c = res.clone(); caches.open(VERSION).then(ca => ca.put(e.request, c)); return res; }).catch(() => caches.match(e.request)));
});
