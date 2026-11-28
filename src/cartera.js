// Monedero de la cuenta: un registro de movimientos con clave única (la
// «referencia» de cada reclamación o compra) además de los dos totales del
// perfil (lo ganado y lo gastado). Con la referencia nada se cobra dos veces
// y, al unir dos copias del perfil (dos dispositivos o la nube), se suma lo
// que cada una tiene y la otra no: ni se pierden ni se duplican monedas.
//
// Puro (salvo el id del dispositivo, en localStorage): no conoce el resto del
// perfil, para que profile.js y economia.js lo usen sin importarse entre sí.
//
// Referencias: «tipo:resto», p. ej. nivel:12, gesta:veterano,
// diaria:2026-11-28:d_jugar2, cofre:suministros:mf3k2, compra:marco:oro. El
// tipo es lo que comprueba el servidor (LIMITES_RECLAMO en catalogo.js).
// Importe positivo: ingreso; negativo: gasto.

const DIA = 86400000;
/** Al unir copias, solo se miran los movimientos de estos últimos días. */
export const VENTANA_MS = 35 * DIA;
/** Los movimientos que ya no se pueden repetir se borran pasado este tiempo. */
export const PODA_MS = 45 * DIA;
/** Tipos que no se borran nunca (se pueden reclamar una sola vez en la vida). */
const PERMANENTES = new Set(['nivel', 'gesta', 'compra']);

export const tipoDe = (ref) => String(ref).split(':', 1)[0];

/** Registro vacío o limpio: { refs: { ref: [importe, fecha] } }. */
export function normalizarCartera(c) {
  const refs = {};
  const src = c && typeof c === 'object' && c.refs && typeof c.refs === 'object' ? c.refs : {};
  for (const [ref, v] of Object.entries(src)) {
    if (!Array.isArray(v) || typeof ref !== 'string' || ref.length > 80 || !ref.includes(':')) continue;
    const i = Math.trunc(Number(v[0]));
    const t = Math.max(0, Math.trunc(Number(v[1])));
    if (Number.isFinite(i) && Number.isFinite(t)) refs[ref] = [i, t];
  }
  return { refs };
}

const totales = (p) => {
  p.stats.monedasGanadas = Math.max(0, Math.floor(Number(p.stats.monedasGanadas) || 0));
  p.stats.monedasGastadas = Math.max(0, Math.floor(Number(p.stats.monedasGastadas) || 0));
};

/** Monedas que tiene el perfil (nunca negativas). */
export function saldo(p) {
  return Math.max(0, (p.stats.monedasGanadas || 0) - (p.stats.monedasGastadas || 0));
}

/** ¿Ya está anotada esta referencia? (cobrada o gastada) */
export function anotado(p, ref) {
  return !!(p.cartera && Object.hasOwn(p.cartera.refs, ref));
}

/**
 * Anota un ingreso (importe > 0). `acumular`: la referencia puede crecer
 * (las monedas de las partidas del día en este dispositivo). Devuelve lo que
 * se ha sumado (0 si la referencia ya estaba y no se acumula).
 */
export function ingresar(p, ref, importe, t = Date.now(), { acumular = false } = {}) {
  importe = Math.max(0, Math.floor(importe));
  if (!p.cartera) p.cartera = { refs: {} };
  totales(p);
  const prev = p.cartera.refs[ref];
  if (prev && !acumular) return 0;
  p.cartera.refs[ref] = prev ? [prev[0] + importe, prev[1]] : [importe, t];
  p.stats.monedasGanadas += importe;
  p.monedas = saldo(p);
  return importe;
}

/** Anota un gasto si hay saldo. Devuelve true si se ha cobrado. */
export function gastar(p, ref, importe, t = Date.now()) {
  importe = Math.max(0, Math.floor(importe));
  if (!p.cartera) p.cartera = { refs: {} };
  totales(p);
  if (Object.hasOwn(p.cartera.refs, ref)) return false;
  if (saldo(p) < importe) return false;
  p.cartera.refs[ref] = [-importe, t];
  p.stats.monedasGastadas += importe;
  p.monedas = saldo(p);
  return true;
}

/** Borra los movimientos viejos que ya no se pueden repetir. */
export function podarCartera(p, now = Date.now()) {
  if (!p.cartera) return;
  const corte = now - PODA_MS;
  for (const [ref, [, t]] of Object.entries(p.cartera.refs)) {
    if (t >= corte) continue;
    const tipo = tipoDe(ref);
    if (PERMANENTES.has(tipo) && !ref.startsWith('compra:impulso:')) continue;
    delete p.cartera.refs[ref];
  }
}

/**
 * Une los monederos de dos perfiles. Cada copia aporta lo que la otra no
 * tiene (o tiene con menos importe, en las referencias que crecen); los
 * movimientos de fuera de la ventana no se cuentan otra vez (una copia puede
 * haberlos borrado ya). Devuelve { cartera, ganadas, gastadas }.
 */
export function unirCarteras(a, b, now = Date.now()) {
  const ra = (a.cartera && a.cartera.refs) || {};
  const rb = (b.cartera && b.cartera.refs) || {};
  const corte = now - VENTANA_MS;
  // Lo que `y` tiene de más respecto a `x`
  const extra = (x, y) => {
    let g = 0;
    let s = 0;
    for (const [ref, [i, t]] of Object.entries(y)) {
      if (t < corte) continue;
      const xi = x[ref] ? x[ref][0] : 0;
      if (i > 0 && i > xi && xi >= 0) g += i - xi;
      else if (i < 0 && i < xi && xi <= 0) s += xi - i;
    }
    return { g, s };
  };
  const ga = a.stats.monedasGanadas || 0;
  const gb = b.stats.monedasGanadas || 0;
  const sa = a.stats.monedasGastadas || 0;
  const sb = b.stats.monedasGastadas || 0;
  const ab = extra(ra, rb);
  const ba = extra(rb, ra);
  const refs = { ...ra };
  for (const [ref, v] of Object.entries(rb)) {
    const w = refs[ref];
    // La misma referencia en las dos: el importe más grande (las que crecen) y la fecha más antigua
    refs[ref] = !w ? [...v] : [Math.abs(v[0]) > Math.abs(w[0]) ? v[0] : w[0], Math.min(v[1], w[1])];
  }
  return {
    cartera: { refs },
    ganadas: Math.max(ga + ab.g, gb + ba.g),
    gastadas: Math.max(sa + ab.s, sb + ba.s),
  };
}

/** Movimientos (los más recientes primero) para mostrarlos: [{ ref, tipo, importe, fecha }]. */
export function movimientos(p, max = 60) {
  const refs = (p.cartera && p.cartera.refs) || {};
  return Object.entries(refs)
    .filter(([, [i, t]]) => i !== 0 && t > 0)
    .map(([ref, [importe, fecha]]) => ({ ref, tipo: tipoDe(ref), importe, fecha }))
    .sort((x, y) => y.fecha - x.fecha)
    .slice(0, max);
}

/** Id corto de este dispositivo (para las referencias que crecen, una por dispositivo). */
let disp = null;
export function dispositivo() {
  if (disp) return disp;
  try {
    disp = localStorage.getItem('trinchera-dispositivo');
    if (!disp) {
      disp = Math.random().toString(36).slice(2, 8);
      localStorage.setItem('trinchera-dispositivo', disp);
    }
  } catch {
    disp = disp || Math.random().toString(36).slice(2, 8);
  }
  return disp;
}
