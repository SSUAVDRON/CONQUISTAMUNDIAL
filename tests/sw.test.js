// El trabajador de servicio (herramientas/sw.js) en marcha, con un navegador
// de mentira: cachés por sitio (la raíz y …/prueba/ no se pisan), la página
// con la red por delante pero sin esperar para siempre, y nada de guardar lo
// que no es del juego.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const PLANTILLA = readFileSync('herramientas/sw.js', 'utf8');
const ORIGEN = 'https://juego.ejemplo';

/** Un origen con su almacén de cachés (lo comparten todos sus trabajadores). */
function origen() {
  const almacen = new Map(); // nombre → Map(url → respuesta)
  const abrir = (nombre) => {
    if (!almacen.has(nombre)) almacen.set(nombre, new Map());
    const m = almacen.get(nombre);
    const clave = (k) => String(typeof k === 'string' ? k : k.url);
    return {
      match: async (k, { ignoreSearch = false } = {}) => {
        const u = clave(k);
        if (m.has(u)) return m.get(u);
        if (!ignoreSearch) return undefined;
        for (const [url, res] of m) if (url.split('?')[0] === u.split('?')[0]) return res;
        return undefined;
      },
      put: async (k, res) => void m.set(clave(k), res),
      addAll: async (reqs) => {
        for (const r of reqs) m.set(clave(r), respuesta(`instalado ${clave(r)}`));
      },
    };
  };
  return { almacen, caches: { open: async (n) => abrir(n), keys: async () => [...almacen.keys()], delete: async (n) => almacen.delete(n) } };
}

const respuesta = (cuerpo, ok = true) => ({ ok, status: ok ? 200 : 503, cuerpo, clone() { return this; } });

/** Un trabajador de servicio de `sitio` («/» o «/prueba/») con la compilación `build`. */
function trabajador(org, sitio, build, red, precache = ['./', 'mapas-mundo-abc123.json', 'manifest.webmanifest', 'icono-192-abc123.png', 'arte-0123456789ab.js']) {
  const oyentes = {};
  const src = PLANTILLA.replace('const BUILD = __BUILD__;', `const BUILD = ${JSON.stringify(build)};`).replace('const PRECACHE = __PRECACHE__;', `const PRECACHE = ${JSON.stringify(precache)};`);
  const self = { registration: { scope: ORIGEN + sitio }, addEventListener: (t, fn) => (oyentes[t] = fn), skipWaiting: async () => {}, clients: { claim: async () => {} } };
  class Req {
    constructor(u) {
      this.url = String(u);
    }
  }
  vm.runInNewContext(src, { self, caches: org.caches, fetch: (r) => red(typeof r === 'string' ? r : r.url), URL, Request: Req, Promise, Set, setTimeout });
  const ciclo = async (tipo) => {
    let p;
    oyentes[tipo]({ waitUntil: (x) => (p = x) });
    await p;
  };
  /** Pide `ruta`: la respuesta que da el trabajador, o null si la deja pasar a la red. */
  const pedir = async (ruta, { mode = 'no-cors', method = 'GET' } = {}) => {
    let r = null;
    const fondo = [];
    oyentes.fetch({ request: { url: ruta.startsWith('http') ? ruta : ORIGEN + ruta, method, mode }, respondWith: (x) => (r = x), waitUntil: (x) => fondo.push(x) });
    const res = r ? await r : null;
    return { res, fondo: () => Promise.all(fondo) };
  };
  return { instalar: () => ciclo('install'), activar: () => ciclo('activate'), pedir };
}

test('cada sitio con sus cachés: la raíz y …/prueba/ no se borran entre sí; las de antes («trinchera-…») sí se van', async () => {
  const org = origen();
  org.almacen.set('trinchera-vieja 2026', new Map());
  org.almacen.set('otra-cosa', new Map());
  const red = async (u) => respuesta(`red ${u}`);
  const raiz1 = trabajador(org, '/', 'b1', red);
  await raiz1.instalar();
  await raiz1.activar();
  const prueba = trabajador(org, '/prueba/', 'b2', red);
  await prueba.instalar();
  await prueba.activar();
  assert.deepEqual([...org.almacen.keys()].sort(), ['otra-cosa', 'trinchera@/@b1', 'trinchera@/prueba/@b2'], 'la de prueba no ha borrado la de la raíz');
  // Una compilación nueva en la raíz se lleva la vieja de la raíz y nada más
  const raiz2 = trabajador(org, '/', 'b3', red);
  await raiz2.instalar();
  await raiz2.activar();
  assert.deepEqual([...org.almacen.keys()].sort(), ['otra-cosa', 'trinchera@/@b3', 'trinchera@/prueba/@b2']);
});

test('la página: la red por delante; si tarda, la guardada (y la nueva se guarda por detrás); sin red, la guardada', async () => {
  const org = origen();
  let modo = 'rapida';
  let version = 1;
  let soltar = () => {};
  const red = (u) => {
    if (modo === 'sin') return Promise.reject(new TypeError('Failed to fetch'));
    if (modo === 'error') return Promise.resolve(respuesta('503', false));
    if (modo === 'lenta') return new Promise((ok) => (soltar = () => ok(respuesta(`pagina v${version} ${u}`))));
    return Promise.resolve(respuesta(`pagina v${version} ${u}`));
  };
  const sw = trabajador(org, '/', 'b1', red);
  await sw.instalar();
  await sw.activar();
  const nav = (ruta = '/') => sw.pedir(ruta, { mode: 'navigate' });
  // Con red: lo de la red (también con ?sala=…, que es la misma página)
  assert.match((await nav('/?sala=ABCD')).res.cuerpo, /^pagina v1/);
  // Sin red: la guardada
  modo = 'sin';
  assert.match((await nav()).res.cuerpo, /^pagina v1/);
  // El servidor da error: la guardada, no el error
  modo = 'error';
  assert.match((await nav()).res.cuerpo, /^pagina v1/);
  // Red que no contesta: a los 4 s sale la guardada…
  modo = 'lenta';
  version = 2;
  const t0 = Date.now();
  const lenta = await nav();
  assert.match(lenta.res.cuerpo, /^pagina v1/);
  assert.ok(Date.now() - t0 >= 3900 && Date.now() - t0 < 6000, `esperó ${Date.now() - t0} ms`);
  // …y cuando por fin llega la nueva, se guarda para la próxima
  soltar();
  await lenta.fondo();
  modo = 'sin';
  assert.match((await nav()).res.cuerpo, /^pagina v2/);
  // Otra dirección del sitio no es la página del juego: ni se sirve la guardada ni la pisa
  modo = 'rapida';
  assert.equal((await nav('/otra-cosa.html')).res, null);
  assert.equal((await nav('/prueba/')).res, null, 'la web de prueba tiene su propio trabajador');
});

test('una compilación nueva no vuelve a bajar lo que lleva huella: lo copia de la caché anterior de su sitio', async () => {
  const org = origen();
  const red = async (u) => respuesta(`red ${u}`);
  const v1 = trabajador(org, '/', 'b1', red);
  await v1.instalar();
  await v1.activar();
  // Lo que guardó la primera, marcado para reconocerlo
  const c1 = org.almacen.get('trinchera@/@b1');
  for (const k of [...c1.keys()]) c1.set(k, respuesta(`de b1 ${k}`));
  // La segunda: el mismo mapa y los mismos iconos, pero arte nuevo
  const v2 = trabajador(org, '/', 'b2', red, ['./', 'mapas-mundo-abc123.json', 'manifest.webmanifest', 'icono-192-abc123.png', 'arte-ba9876543210.js']);
  await v2.instalar();
  const c2 = org.almacen.get('trinchera@/@b2');
  const de = (ruta) => c2.get(ORIGEN + ruta).cuerpo;
  assert.match(de('/mapas-mundo-abc123.json'), /^de b1 /, 'el mapa del mundo, copiado');
  assert.match(de('/icono-192-abc123.png'), /^de b1 /);
  assert.match(de('/arte-ba9876543210.js'), /^instalado /, 'el arte nuevo no estaba: se baja');
  assert.match(de('/'), /^instalado /, 'la página siempre se baja: es lo que cambia');
  assert.match(de('/manifest.webmanifest'), /^instalado /);
  await v2.activar();
  assert.ok(!org.almacen.has('trinchera@/@b1'), 'y la vieja se va al activarse');
  // El arte con huella se sirve de la caché, como los mapas
  assert.match((await v2.pedir('/arte-ba9876543210.js')).res.cuerpo, /^instalado /);
  // La web de prueba no toma nada de las cachés de la raíz (otra carpeta, otros archivos)
  const p = trabajador(org, '/prueba/', 'b3', red);
  await p.instalar();
  for (const [, r] of org.almacen.get('trinchera@/prueba/@b3')) assert.match(r.cuerpo, /^instalado /);
  // Una copia estropeada (respuesta de error) no se hereda
  c2.set(ORIGEN + '/mapas-mundo-abc123.json', respuesta('503', false));
  const v3 = trabajador(org, '/', 'b4', red);
  await v3.instalar();
  assert.match(org.almacen.get('trinchera@/@b4').get(ORIGEN + '/mapas-mundo-abc123.json').cuerpo, /^instalado /);
});

test('sin copia guardada no hay nada que adelantar: se espera a la red', async () => {
  const org = origen();
  const sw = trabajador(org, '/', 'b1', async (u) => respuesta(`red ${u}`));
  // (sin instalar: caché vacía)
  assert.match((await sw.pedir('/', { mode: 'navigate' })).res.cuerpo, /^red /);
});

test('lo que se guarda y lo que no: mapas con huella sí; la API, lo de prueba y cualquier otra cosa, no', async () => {
  const org = origen();
  const pedidas = [];
  const sw = trabajador(org, '/', 'b1', async (u) => {
    pedidas.push(u);
    return respuesta(`red ${u}`);
  });
  await sw.instalar();
  await sw.activar();
  // Un mapa con huella: de la red la primera vez, y después de la caché
  const mapa = '/mapas-europa-0f0f0f.json';
  assert.match((await sw.pedir(mapa)).res.cuerpo, /^red /);
  pedidas.length = 0;
  assert.match((await sw.pedir(mapa)).res.cuerpo, /^red /);
  assert.deepEqual(pedidas, [], 'la segunda vez no toca la red');
  // El manifiesto (guardado al instalar): red y, sin ella, lo guardado
  assert.ok((await sw.pedir('/manifest.webmanifest')).res);
  // Lo que no se toca
  for (const ruta of ['/api/rangos.php?temporada=2026-6', '/prueba/mapas-europa-0f0f0f.json', '/cualquier/otra.json?x=1', '/src/main.js?v=abc123'])
    assert.equal((await sw.pedir(ruta)).res, null, ruta);
  assert.equal((await sw.pedir('/', { mode: 'navigate', method: 'POST' })).res, null, 'solo GET');
  const claves = [...org.almacen.get('trinchera@/@b1').keys()];
  assert.ok(!claves.some((k) => /otra\.json|main\.js|api\//.test(k)), claves.join(' '));
});
