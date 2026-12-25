// Estandartes pintados (dic-2026). Cada escena de arte-estandartes.js se
// pinta una sola vez, se guarda como imagen (JPEG en memoria) y se pone de
// fondo con una regla `.est-<id>` en una hoja de estilo propia. Así vale para
// todos los sitios que ya usan esas clases: tu tarjeta, la chapa de la
// cabecera, el hueco del competitivo, la carta de la presentación en línea, la
// colección, la tienda y los amigos. Mientras se pinta se ve el degradado de
// estilo.css (el de siempre), así que nunca queda en blanco.
//
// `estClass(id)` devuelve la clase y pide la pintura (en un rato libre, sin
// tirones: unos 3 ms por escena). `pintarYa(id)` la pinta en el momento (tu
// estandarte, al arrancar).
import { BANNERS } from './profile.js';
import { BH, BW, paintBanner } from './arte-estandartes.js';
import { portada } from './ratos.js';

const IDS = new Set(BANNERS.map((b) => b.id));
/** id → 'cola' | 'pintando' | 'listo' */
const estado = new Map();
const cola = [];
let lienzo = null;
let hoja = null;
let programado = false;

/** Id válido (uno desconocido, de una versión más nueva o vieja, usa el de serie). */
export function estId(id) {
  return IDS.has(id) ? id : 'noche';
}

/** Clase CSS del estandarte `id` (y lo deja pedido para pintarlo). */
export function estClass(id) {
  const v = estId(id);
  pedir(v);
  return `est-${v}`;
}

function pedir(id) {
  if (estado.has(id) || typeof document === 'undefined') return;
  estado.set(id, 'cola');
  cola.push(id);
  programar();
}

function programar() {
  if (programado || !cola.length) return;
  programado = true;
  // Mientras se abre la página, solo los que se van a ver (pintarYa)
  if (!portada.abierta()) {
    portada.tras(() => trabajar(null));
    return;
  }
  const ric = globalThis.requestIdleCallback;
  if (ric) ric((dl) => trabajar(dl), { timeout: 600 });
  else setTimeout(() => trabajar(null), 30);
}

function trabajar(dl) {
  programado = false;
  const t0 = performance.now();
  // Pinta mientras quede rato libre (o ~8 ms si el navegador no lo dice); al menos uno
  for (let n = 0; cola.length; n++) {
    const libre = dl && !dl.didTimeout ? dl.timeRemaining() : 8 - (performance.now() - t0);
    if (n > 0 && libre < 4) break;
    pintar(cola.shift());
  }
  programar();
}

/** Pinta ya el estandarte `id` (si no lo estaba). */
export function pintarYa(id) {
  const v = estId(id);
  if (estado.get(v) === 'pintando' || estado.get(v) === 'listo') return;
  const i = cola.indexOf(v);
  if (i >= 0) cola.splice(i, 1);
  estado.set(v, 'cola');
  pintar(v);
}

function pintar(id) {
  if (estado.get(id) !== 'cola') return;
  estado.set(id, 'pintando');
  try {
    if (!lienzo) {
      lienzo = document.createElement('canvas');
      lienzo.width = BW;
      lienzo.height = BH;
    }
    const g = lienzo.getContext('2d');
    g.clearRect(0, 0, BW, BH);
    paintBanner(g, id);
    // toBlob copia el lienzo al llamarlo: se puede volver a usar enseguida
    if (lienzo.toBlob) {
      lienzo.toBlob((b) => (b ? poner(id, URL.createObjectURL(b)) : estado.set(id, 'cola')), 'image/jpeg', 0.88);
    } else poner(id, lienzo.toDataURL('image/jpeg', 0.88));
  } catch {
    // Sin lienzo (o sin memoria): se queda el degradado de estilo.css
    estado.set(id, 'listo');
  }
}

function poner(id, url) {
  if (!hoja) {
    const st = document.createElement('style');
    st.id = 'estandartes-pintados';
    document.head.append(st);
    hoja = st.sheet;
  }
  // Un velo suave abajo para que los nombres se lean sobre cualquier escena
  hoja.insertRule(`.est-${id}{background:linear-gradient(180deg,rgba(6,8,14,0) 52%,rgba(6,8,14,.34)),url("${url}") center 58%/cover no-repeat,#10141f}`, hoja.cssRules.length);
  estado.set(id, 'listo');
}

