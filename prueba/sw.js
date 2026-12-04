// Trabajador de servicio de Trinchera (fase 6: web instalable). Plantilla:
// herramientas/empaquetar.js la copia a dist/web/sw.js poniendo la
// compilación (__BUILD__) y lo que se guarda al instalar (__PRECACHE__: la
// página, el mapa del mundo, los iconos y el manifiesto).
//
//  - La página: primero la red (así llegan las versiones nuevas) y, sin
//    conexión, la guardada: contra la IA se puede jugar sin internet.
//  - Mapas, miniaturas e iconos llevan su huella en el nombre: si están
//    guardados, de la caché (no cambian nunca); si no, de la red y se guardan.
//  - Las fuentes de Google: la guardada y, por detrás, se refresca.
//  - La API (api/…) y la web de prueba (prueba/…), siempre de la red: no se
//    tocan.
//  - Al activarse una compilación nueva se borran las cachés viejas.

const BUILD = "73173f6 2026-12-04 00:14 UTC";
const PRECACHE = ["./","mapas-mundo-c9d36ef6b5f3.json","manifest.webmanifest","icono-180-5455b0830c.png","icono-192-914a99a595.png","icono-512-adaptable-48a0b6ed22.png","icono-512-aabbb35e42.png"];
const CACHE = `trinchera-${BUILD}`;
const SCOPE = new URL('./', self.registration.scope);
const HASHED = /^(mapas|mini|icono)-[a-z0-9-]+\.(json|png)$/;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((u) => new Request(new URL(u, SCOPE), { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('trinchera-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Primero la red; si falla, lo guardado (con `key`, una sola entrada para la página). */
async function networkFirst(request, key = request) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (res && res.ok) cache.put(key, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(key, { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
}

/** Lo guardado; si no está, de la red (y se guarda). */
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res && res.ok) cache.put(request, res.clone());
  return res;
}

/** Lo guardado al momento y, por detrás, la versión de la red. */
async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  const fresh = fetch(request)
    .then((res) => {
      if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
      return res;
    })
    .catch(() => hit);
  return hit || fresh;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (fonts) {
    event.respondWith(staleWhileRevalidate(req));
    return;
  }
  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) return;
  const rel = url.pathname.slice(SCOPE.pathname.length);
  if (rel.startsWith('api/') || rel.startsWith('prueba/')) return;
  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(req, new URL('./', SCOPE).href));
    return;
  }
  if (HASHED.test(rel)) {
    event.respondWith(cacheFirst(req));
    return;
  }
  event.respondWith(networkFirst(req));
});
