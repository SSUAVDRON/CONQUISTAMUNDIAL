// El mapa de una partida, preparado en segundo plano (ver taller-fondo.js). Se
// encarga en cuanto se sabe qué mapa va a hacer falta y la partida lo recoge;
// si todavía no está, espera con la pantalla de carga moviéndose. Si el
// navegador no puede (o un trabajador falla), quien lo pidió se entera y lo
// hace la página, a ratos, como antes de tener esto.
//
// Un mapa real se reparte entre dos trabajadores a la vez: uno calcula las
// masas, las costas y los países, y otro lo pinta (que es lo más largo). En la
// web, el del mundo lo empieza la propia página nada más abrirse, sin esperar
// a que cargue el juego (`adelanto`, en herramientas/empaquetar.js): aquí se
// recoge lo que lleve hecho.
import { MAP_SIZES, REAL_MAPS } from './config.js';
import { GameMap, adoptRealMap, realMapCached } from './map.js';
import { REAL_MAP_DATA } from './mapas-reales.js';
import { RIVERS } from './rios.js';
import { adoptPixels, terrainReady } from './terreno.js';

/** Lo más que se espera sin una señal del trabajador (da una cada 200 ms). */
const SILENCIO_MS = 8000;

let actual = null; // el encargo en marcha (uno a la vez: cada mapa son decenas de megas)
let impedido = false; // este navegador no deja: no se vuelve a intentar
let alFallar = () => {};

/** `fn(motivo)`: el trabajador ha fallado haciendo un mapa (no: el navegador no deja tenerlos). */
export function setTallerFallo(fn) {
  alFallar = fn;
}

/**
 * El trabajador, según de dónde venga el juego: en la web, su propio archivo;
 * en el juego de un solo archivo, el código que lleva dentro; y en
 * desarrollo, el módulo.
 */
function creaObrero() {
  if (impedido || typeof Worker === 'undefined' || typeof document === 'undefined') return null;
  if (window.__TRINCHERA_TALLER) return new Worker(window.__TRINCHERA_TALLER);
  const codigo = document.getElementById('codigo-taller');
  if (!codigo) return new Worker('./src/taller-fondo.js', { type: 'module' });
  const url = URL.createObjectURL(new Blob([codigo.textContent], { type: 'text/javascript' }));
  setTimeout(() => URL.revokeObjectURL(url), 20000);
  return new Worker(url);
}

/** Marca en la cronología del navegador (la lee herramientas/carga.cjs). */
const marca = (que) => {
  try {
    performance.mark(`taller:${que}`);
  } catch {
    /* sin cronología */
  }
};

/** ¿Dos trabajadores a la vez? (Con pocos núcleos se estorbarían, y uno solo gasta menos memoria.) */
const cabenDos = () => typeof navigator !== 'undefined' && navigator.hardwareConcurrency >= 4;

const si = Promise.resolve(true);
const yaHecho = (hecho) => ({ mapa: Promise.resolve(hecho), suelo: si, listo: si, alAvanzar: (fn) => fn(1) });

/** Suelta lo que se estuviera haciendo (quien lo esperaba recibe que no está). */
export function olvidaEncargos() {
  actual?.suelta();
}

/** Lo que la página empezó al abrirse: { mapa, obreros, cola, mal }, una sola vez (null si no hay o ya se usó). */
function recogeAdelanto() {
  const a = typeof window !== 'undefined' ? window.__TRINCHERA_ADELANTO : null;
  if (a) window.__TRINCHERA_ADELANTO = null;
  return a || null;
}

/** Lo que hay que pedir a cada trabajador. `tengo`: el mapa ya calculado (solo falta pintarlo). */
function pedidos(mapSize, seed, tengo, dos) {
  if (tengo) {
    const { width, height, terrain, shade, river, lat, tileKm, relief, depth } = tengo.map;
    return [{ campos: { width, height, terrain, shade, river, lat, tileKm, relief, depth } }];
  }
  if (!REAL_MAPS[mapSize]) {
    const { w, h } = MAP_SIZES[mapSize] || MAP_SIZES.mediano;
    return [{ al_azar: { w, h, seed } }];
  }
  const pedido = { real: mapSize, datos: REAL_MAP_DATA[mapSize], rios: RIVERS[mapSize] || [] };
  return dos ? [{ ...pedido, parte: 'mapa' }, { ...pedido, parte: 'dibujo' }] : [pedido];
}

/**
 * El encargo de ese mapa real que ya esté en marcha: el que empezó la página al
 * abrirse (baja él mismo sus datos) o uno anterior. null si no hay.
 */
export function encargoEnMarcha(mapSize) {
  if (typeof window !== 'undefined' && window.__TRINCHERA_ADELANTO?.mapa === mapSize) return encargaMapa(mapSize);
  return actual && actual.clave === mapSize ? actual : null;
}

/**
 * Encarga el mapa `mapSize` (uno real, con sus datos ya bajados, o uno al azar
 * con su semilla). Devuelve:
 *  - mapa: promesa de { map, countries }, o null si lo tiene que hacer la página;
 *  - suelo: promesa de true cuando además tiene su suelo (ya se puede crear la partida);
 *  - listo: promesa de true cuando también está pintado (paintTerrain ya no
 *    calcula nada). `suelo` y `listo` dan false si eso lo tiene que hacer la página;
 *  - alAvanzar(fn): llama a fn(0-1) según avanza.
 * Si ya se está haciendo ese mismo mapa, devuelve ese encargo; si era otro, lo
 * suelta. `crea`, `dos` y `silencio`, solo para las pruebas.
 */
export function encargaMapa(mapSize, seed = 0, { crea = creaObrero, dos = cabenDos(), silencio = SILENCIO_MS } = {}) {
  const real = !!REAL_MAPS[mapSize];
  const clave = real ? mapSize : `${mapSize}:${seed >>> 0}`;
  const adelanto = recogeAdelanto();
  const sueltaAdelanto = () => adelanto?.obreros.forEach((w) => w.terminate());
  const tengo = real ? realMapCached(mapSize) : null;
  if (tengo && terrainReady(tengo.map)) {
    sueltaAdelanto();
    return yaHecho(tengo);
  }
  if (actual && actual.clave === clave) return actual;
  actual?.suelta();

  let obreros = [];
  let hecho = tengo; // { map, countries } en cuanto se tienen
  let suelo = null; // lo que ha llegado antes que el mapa espera aquí
  let dibujo = null;
  let reloj = 0;
  const avances = [];
  let avance = 0;
  const oyentes = [];
  const di = (f) => {
    avance = Math.max(avance, f);
    for (const fn of oyentes) fn(avance);
  };
  let daMapa;
  let daSuelo;
  let daListo;
  const encargo = {
    clave,
    mapa: new Promise((ok) => (daMapa = ok)),
    suelo: new Promise((ok) => (daSuelo = ok)),
    listo: new Promise((ok) => (daListo = ok)),
    alAvanzar: (fn) => {
      oyentes.push(fn);
      fn(avance);
    },
    suelta: () => acaba(false),
  };
  const acaba = (bien) => {
    clearTimeout(reloj);
    for (const w of obreros) {
      w.onmessage = w.onerror = null;
      w.terminate();
    }
    obreros = [];
    if (actual === encargo) actual = null;
    if (bien) di(1);
    // (lo que ya se dio no cambia: una promesa solo se cumple una vez)
    daMapa(hecho);
    daSuelo(bien);
    daListo(bien);
  };
  actual = encargo;

  const fallo = (motivo, red = false) => {
    acaba(false);
    if (!red) alFallar(motivo); // (de la descarga ya se encarga la página, que pregunta)
  };
  const noDeja = () => {
    impedido = true;
    acaba(false);
  };
  // Si callan, se deja. (Con la página ocupada un rato largo, este reloj puede
  // saltar antes de que se atiendan los mensajes que ya habían llegado: se
  // les da un momento)
  const vigila = () => {
    clearTimeout(reloj);
    reloj = setTimeout(() => (reloj = setTimeout(() => fallo('no-contesta'), Math.min(1000, silencio))), silencio);
  };
  const junta = () => {
    if (!hecho) return;
    const { map } = hecho;
    if (suelo) {
      map.soil ??= suelo.soil;
      map.soilKind ??= suelo.soilKind;
      suelo = null;
      daSuelo(true);
    }
    if (dibujo) {
      adoptPixels(map, dibujo);
      acaba(true);
    }
  };
  const recibe = (n, m) => {
    vigila();
    if (m.tipo === 'fallo') return fallo(m.motivo, m.red);
    if (m.tipo === 'late') avances[n] = m.f;
    else if (m.tipo === 'mapa') {
      if (obreros.length > 1) avances[n] = 1;
      if (!hecho) {
        hecho = { map: GameMap.from(m.campos), countries: m.countries };
        if (real) hecho = adoptRealMap(mapSize, hecho.map, hecho.countries);
        daMapa(hecho);
      }
    } else if (m.tipo === 'suelo') suelo = m;
    else if (m.tipo === 'dibujo') dibujo = { pixels: m.pixels, scale: m.scale };
    if (m.tipo !== 'late') marca(m.tipo);
    di(avances.reduce((a, f) => a + f, 0) / avances.length);
    junta();
  };
  const escucha = (w, n) => {
    avances[n] = 0;
    w.onmessage = (e) => recibe(n, e.data);
    // No ha llegado a arrancar (el navegador no deja, o su archivo no está)
    w.onerror = (e) => {
      e.preventDefault?.();
      noDeja();
    };
  };

  if (tengo) daMapa(tengo);
  vigila();
  if (adelanto && adelanto.mapa === mapSize) {
    obreros = adelanto.obreros;
    obreros.forEach(escucha);
    if (adelanto.mal) noDeja();
    for (const [n, m] of adelanto.cola) if (actual === encargo) recibe(n, m);
    return encargo;
  }
  sueltaAdelanto();
  try {
    pedidos(mapSize, seed, tengo, dos).forEach((pedido, n) => {
      const w = crea();
      if (!w) throw new Error('sin-trabajadores');
      obreros.push(w);
      escucha(w, n);
      w.postMessage(pedido);
    });
    marca('encargo');
  } catch {
    noDeja();
  }
  return encargo;
}
