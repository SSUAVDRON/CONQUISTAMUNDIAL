// Trabajador de servicio de Trinchera (fase 6: web instalable). Plantilla:
// herramientas/empaquetar.js la copia a dist/web/sw.js poniendo la
// compilación (__BUILD__) y lo que se guarda al instalar (__PRECACHE__: la
// página, el mapa del mundo, los iconos y el manifiesto).
//
//  - La página del juego: primero la red (así llegan las versiones nuevas) y,
//    sin conexión, la guardada: contra la IA se puede jugar sin internet. Con
//    una copia guardada, la red tiene unos segundos para contestar: en una
//    conexión que no responde (el móvil con una raya de cobertura) sale la
//    guardada en vez de quedarse en blanco, y la nueva se guarda por detrás.
//  - Mapas, miniaturas e iconos llevan su huella en el nombre: si están
//    guardados, de la caché (no cambian nunca); si no, de la red y se guardan.
//  - Las fuentes de Google: la guardada y, por detrás, se refresca.
//  - La API (api/…) y la web de prueba (prueba/…), siempre de la red: no se
//    tocan. Tampoco nada que no sea de lo de arriba (antes se guardaba
//    cualquier cosa que se pidiera, con su dirección entera).
//  - Al activarse una compilación nueva se borran las cachés viejas DE ESTE
//    SITIO: la raíz y …/prueba/ comparten origen, y cada una borraba las de
//    la otra.

const BUILD = "37e652f 2026-12-25 18:49 UTC";
const PRECACHE = ["./","mapas-mundo-0f4583bcacce.json","mapas-mediterraneo-150b80b204e3.json","manifest.webmanifest","icono-180-5455b0830c.png","icono-192-914a99a595.png","icono-512-adaptable-48a0b6ed22.png","icono-512-aabbb35e42.png","arte-e7fdf0cf9e11.js","taller-7f17f6cb30a2.js","escena-60bab7c9f1.webp","escena-3c44fcc52a.webp"];
const SCOPE = new URL('./', self.registration.scope);
// Las cachés de este sitio (su carpeta va en el nombre)
const PREFIX = `trinchera@${SCOPE.pathname}@`;
const CACHE = PREFIX + BUILD;
const HASHED = /^((mapas|mini|icono)-[a-z0-9-]+\.(json|png)|(arte|taller)-[0-9a-f]+\.js|escena-[0-9a-f]+\.webp)$/;
// Lo que se guarda al instalar, por su ruta
const SHELL = new Set(PRECACHE.map((u) => new URL(u, SCOPE).pathname));
// Lo que se espera a la red al abrir la página si ya hay una copia guardada
const ESPERA_RED_MS = 4000;

/**
 * Lo que lleva su huella en el nombre no cambia nunca: si la versión anterior
 * ya lo guardó, se copia de su caché en vez de bajarlo otra vez (el mapa del
 * mundo y el arte son casi todo el peso de una actualización).
 */
async function copiaAnterior(href) {
  for (const k of await caches.keys()) {
    if (!k.startsWith(PREFIX) || k === CACHE) continue;
    const hit = await (await caches.open(k)).match(href);
    if (hit && hit.ok) return hit;
  }
  return null;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(async (cache) => {
        const bajar = [];
        for (const u of PRECACHE) {
          const url = new URL(u, SCOPE);
          const anterior = HASHED.test(url.pathname.slice(SCOPE.pathname.length)) ? await copiaAnterior(url.href) : null;
          if (anterior) await cache.put(url.href, anterior.clone());
          else bajar.push(new Request(url, { cache: 'reload' }));
        }
        await cache.addAll(bajar);
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      // (las «trinchera-…» son las de antes de separar por sitio: ya no las usa nadie)
      .then((keys) => Promise.all(keys.filter((k) => (k.startsWith(PREFIX) && k !== CACHE) || k.startsWith('trinchera-')).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/**
 * Primero la red; si falla (o el servidor da error), lo guardado (con `key`,
 * una sola entrada para la página). Con `espera` > 0 y una copia guardada, la
 * red solo tiene ese tiempo: después sale la copia, y la respuesta de la red
 * se guarda igual cuando llegue (para la próxima vez).
 */
async function networkFirst(event, request, key = request, espera = 0) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(key, { ignoreSearch: true });
  const red = fetch(request).then((res) => {
    if (res && res.ok) return cache.put(key, res.clone()).then(() => res, () => res);
    return res;
  });
  if (!hit) return red;
  // Que el trabajador siga vivo hasta guardar la nueva, aunque ya se haya respondido
  event.waitUntil(red.catch(() => {}));
  const llega = red.then((res) => (res && res.ok ? res : null), () => null);
  if (!(espera > 0)) return (await llega) || hit;
  const tarde = new Promise((done) => setTimeout(() => done(null), espera));
  return (await Promise.race([llega, tarde])) || hit;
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
    // Solo la página del juego: otra dirección del sitio no es «la guardada»
    // (ni se sirve en su lugar ni la pisa en la caché)
    if (rel === '' || rel === 'index.html') event.respondWith(networkFirst(event, req, SCOPE.href, ESPERA_RED_MS));
    return;
  }
  if (HASHED.test(rel)) {
    event.respondWith(cacheFirst(req));
    return;
  }
  // Lo demás que se guardó al instalar (el manifiesto): la red y, sin ella, lo guardado
  if (SHELL.has(url.pathname)) event.respondWith(networkFirst(event, req));
});
