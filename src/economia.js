// Progresión y economía de la cuenta (doc-2.5): qué recompensas hay y en qué
// estado están (bloqueada, disponible o recogida), reclamarlas (una sola vez,
// por su referencia), las misiones del día, de la semana y de la temporada,
// los cofres, los impulsos de experiencia y las compras de la tienda.
//
// Todo lo que se cobra o se gasta pasa por el monedero (cartera.js) con una
// referencia única; con cuenta, además, se avisa al servidor (api/progreso.php
// vía cartera-remota.js), que es quien manda en el saldo de las cuentas.
// Nada de esto toca la partida: las monedas y la experiencia solo sirven
// fuera de ella.
import { ACHIEVEMENTS, achievementProgress, dayKey, hasAchievement, isUnlocked, levelInfo, recordGame, saveProfile, weekKey } from './profile.js';
import {
  BONUS_DIARIO, BONUS_SEMANAL, COFRES, COFRES_VENTA, COFRE_SEMANAL, COMPENSACION_REPETIDO, ECONOMIA, IMPULSOS, MISIONES_DIARIAS, MISIONES_ESPECIALES, MISIONES_SEMANALES, NIVEL_MAX, TEMPORADA,
  categoriaGesta, monedasGesta, monedasPartida, partidaValida, premioNivel, premioTemporada, rangoDe, temporadaEn,
} from './catalogo.js';
import { diaTienda, objetoPorClave, ofertaDe, poolCofres, precioDe, ventaHoy } from './tienda.js';
import { anotado, dispositivo, gastar, ingresar, podarCartera, saldo } from './cartera.js';
import { Rng, hashString } from './rng.js';

const DIA = 86400000;
const GRACIA = ECONOMIA.graciaDias * DIA;

// ------------------------------------------------------- reloj y servidor

let desfase = 0;
/** Ajusta el reloj a la hora del servidor (`ms` = hora del servidor − hora local). */
export function ajustarReloj(ms) {
  desfase = Number.isFinite(ms) ? ms : 0;
}
/** Hora de referencia (la del servidor si se conoce): reinicios, cofres y plazos. */
export const ahora = () => Date.now() + desfase;

let remota = null;
/** Monedero del servidor de la cuenta (cartera-remota.js) o null sin cuenta. */
export function usarCarteraRemota(r) {
  remota = r || null;
}

const oyentes = new Set();
/** Avisa a `fn` cuando cambia el saldo del servidor (al confirmar una reclamación). */
export function alCambiarSaldo(fn) {
  oyentes.add(fn);
  return () => oyentes.delete(fn);
}
export function saldoCambiado() {
  for (const fn of oyentes) {
    try {
      fn();
    } catch {
      /* que un oyente roto no pare a los demás */
    }
  }
}

function avisar(ref, importe, motivo, objeto) {
  if (!remota) return;
  try {
    const p = remota.reclamar({ ref, importe, motivo: String(motivo || '').slice(0, 80), objeto: objeto || undefined });
    if (p && p.then) p.then(saldoCambiado, () => {});
  } catch {
    /* sin servidor: queda en la cola o se pierde el aviso; el saldo local sigue */
  }
}

/** Monedas que se muestran: las del servidor con cuenta (si ya respondió), si no las del perfil. */
export function monedas(profile) {
  const u = remota && remota.ultimo;
  if (u && Number.isFinite(u.saldo)) return Math.max(0, u.saldo + (remota.importePendiente || 0));
  return saldo(profile);
}

// ------------------------------------------------------------- misiones

/** Fin del día local de la clave «AAAA-MM-DD» (medianoche siguiente). */
function finDia(dia) {
  const [y, m, d] = dia.split('-').map(Number);
  return new Date(y, m - 1, d + 1).getTime();
}
/** Fin de la semana de `t` (lunes siguiente a medianoche, hora local). */
function finSemana(t) {
  const d = new Date(t);
  const dow = d.getDay() || 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 8 - dow).getTime();
}

function estadoMisiones(profile) {
  const m = profile.misiones;
  if (!m || typeof m !== 'object' || !m.dias || !m.semanas) profile.misiones = { dias: {}, semanas: {} };
  return profile.misiones;
}

/** Las 3 misiones de un día (las mismas para todos ese día; las de nivel alto, solo a partir de ese nivel). */
export function misionesDelDia(dia, nivel = 1) {
  const rng = new Rng(hashString(`trinchera-misiones-${dia}`));
  const pool = MISIONES_DIARIAS.filter((m) => !m.nivel || m.nivel <= nivel).map((m) => m.id);
  const out = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
  return out;
}

/** El día de misiones `dia` del perfil (se crea al verlo por primera vez). */
export function diaDe(profile, t = ahora()) {
  const M = estadoMisiones(profile);
  const dia = dayKey(new Date(t));
  if (!M.dias[dia]) M.dias[dia] = { retos: misionesDelDia(dia, levelInfo(profile.xp).level), p: {}, partidas: 0, fin: finDia(dia) };
  return { key: dia, ...M.dias[dia], ref: M.dias[dia] };
}

export function semanaDe(profile, t = ahora()) {
  const M = estadoMisiones(profile);
  const sem = weekKey(new Date(t));
  if (!M.semanas[sem]) M.semanas[sem] = { p: {}, fin: finSemana(t) };
  return { key: sem, ...M.semanas[sem], ref: M.semanas[sem] };
}

/** La temporada del perfil (si empezó otra, la anterior queda para reclamar lo pendiente). */
export function temporadaDe(profile, t = ahora()) {
  const cur = temporadaEn(t);
  let tp = profile.temporada;
  if (!tp || tp.id !== cur.id) {
    if (tp && tp.id && tp.fin && t < tp.fin + GRACIA) profile.temporadaAnterior = tp;
    tp = profile.temporada = { id: cur.id, n: cur.n, xp: 0, especiales: {}, inicio: cur.inicio, fin: cur.fin };
  }
  return tp;
}

export const pasosTemporada = (xp) => Math.min(TEMPORADA.pasos, Math.floor(Math.max(0, xp) / TEMPORADA.xpPorPaso));

/** Borra lo que ya no se puede reclamar (días y semanas pasados su plazo, la temporada anterior). */
function limpiar(profile, t) {
  const M = estadoMisiones(profile);
  for (const [k, d] of Object.entries(M.dias)) if (!(d.fin + GRACIA > t)) delete M.dias[k];
  for (const [k, w] of Object.entries(M.semanas)) if (!(w.fin + GRACIA > t)) delete M.semanas[k];
  const prev = profile.temporadaAnterior;
  if (prev && !(prev.fin + GRACIA > t)) profile.temporadaAnterior = null;
  podarCartera(profile, t);
}

// ----------------------------------------------------------- recompensas

/**
 * Una recompensa: { ref, grupo, titulo, detalle, icono, monedas, cofre,
 * estado ('bloqueada' | 'disponible' | 'recogida'), progreso { have, need },
 * caduca (ms o null), orden }. `grupo`: nivel, diaria, semanal, especial,
 * gesta o temporada.
 */
function rec(profile, ref, campos) {
  const hecho = campos.hecho;
  delete campos.hecho;
  return { ref, cofre: null, progreso: null, caduca: null, detalle: '', ...campos, estado: anotado(profile, ref) ? 'recogida' : hecho ? 'disponible' : 'bloqueada' };
}

/** Premios de nivel de `desde` a `hasta` (los del camino de recompensas). */
export function recompensasNivel(profile, desde = 2, hasta = levelInfo(profile.xp).level) {
  const nivel = levelInfo(profile.xp).level;
  const out = [];
  for (let n = Math.max(2, desde); n <= Math.min(NIVEL_MAX, hasta); n++) {
    const pr = premioNivel(n);
    const rg = pr.rango ? rangoDe(n) : null;
    out.push(rec(profile, `nivel:${n}`, {
      grupo: 'nivel', nivel: n, hecho: n <= nivel, monedas: pr.monedas, cofre: pr.cofre, rango: rg,
      titulo: rg ? `Rango: ${rg.nombre}` : pr.cofre ? COFRES[pr.cofre].nombre : `${pr.monedas} monedas`,
      detalle: `Nivel ${n}`, icono: rg ? 'insignia' : pr.cofre ? `cofre-${pr.cofre}` : 'monedas', orden: n,
    }));
  }
  return out;
}

const DETALLE = { diaria: 'Misión del día', semanal: 'Misión de la semana', especial: 'Misión de temporada' };

function misionRec(profile, grupo, clave, m, have, fin, t) {
  return rec(profile, `${grupo}:${clave}:${m.id}`, {
    grupo, mision: m.id, hecho: have >= m.need, monedas: m.coins, titulo: m.name, icono: m.icon, detalle: DETALLE[grupo],
    progreso: { have: Math.min(have, m.need), need: m.need }, caduca: fin + GRACIA, fin, enCurso: t < fin,
  });
}

/** Misiones del día (hoy y los días anteriores que aún se pueden reclamar). */
export function recompensasDiarias(profile, t = ahora()) {
  diaDe(profile, t);
  const out = [];
  const M = estadoMisiones(profile);
  for (const [dia, d] of Object.entries(M.dias).sort((a, b) => (a[0] < b[0] ? 1 : -1))) {
    if (!(d.fin + GRACIA > t)) continue;
    const hoy = t < d.fin;
    const items = d.retos.map((id) => MISIONES_DIARIAS.find((m) => m.id === id)).filter(Boolean).map((m) => misionRec(profile, 'diaria', dia, m, d.p[m.id] || 0, d.fin, t));
    const todas = items.length > 0 && items.every((x) => x.estado !== 'bloqueada');
    const bonus = rec(profile, `diaria-bonus:${dia}`, {
      grupo: 'diaria', bonus: true, hecho: todas, monedas: BONUS_DIARIO, titulo: 'Completa las tres misiones del día', detalle: 'Bonus del día', icono: 'cofre-suministros',
      progreso: { have: items.filter((x) => x.estado !== 'bloqueada').length, need: items.length }, caduca: d.fin + GRACIA, fin: d.fin, enCurso: hoy,
    });
    // De días pasados solo quedan las que se pueden recoger
    for (const x of [...items, bonus]) if (hoy || x.estado === 'disponible') out.push({ ...x, dia });
  }
  return out;
}

export function recompensasSemanales(profile, t = ahora()) {
  semanaDe(profile, t);
  const out = [];
  const M = estadoMisiones(profile);
  for (const [sem, w] of Object.entries(M.semanas).sort((a, b) => (a[0] < b[0] ? 1 : -1))) {
    if (!(w.fin + GRACIA > t)) continue;
    const actual = t < w.fin;
    const items = MISIONES_SEMANALES.map((m) => misionRec(profile, 'semanal', sem, m, w.p[m.id] || 0, w.fin, t));
    const todas = items.every((x) => x.estado !== 'bloqueada');
    const bonus = rec(profile, `semanal-bonus:${sem}`, {
      grupo: 'semanal', bonus: true, hecho: todas, monedas: BONUS_SEMANAL, cofre: COFRE_SEMANAL, titulo: 'Completa las misiones de la semana', detalle: 'Bonus de la semana', icono: 'cofre-campana',
      progreso: { have: items.filter((x) => x.estado !== 'bloqueada').length, need: items.length }, caduca: w.fin + GRACIA, fin: w.fin, enCurso: actual,
    });
    for (const x of [...items, bonus]) if (actual || x.estado === 'disponible') out.push({ ...x, semana: sem });
  }
  return out;
}

/** Misiones especiales y camino de la temporada (la actual y lo pendiente de la anterior). */
export function recompensasTemporada(profile, t = ahora()) {
  const out = [];
  const tps = [temporadaDe(profile, t), profile.temporadaAnterior].filter((tp) => tp && tp.fin + GRACIA > t);
  for (const tp of tps) {
    const actual = t < tp.fin;
    const pasos = pasosTemporada(tp.xp);
    for (const m of MISIONES_ESPECIALES) {
      const x = misionRec(profile, 'especial', tp.id, m, (tp.especiales || {})[m.id] || 0, tp.fin, t);
      if (actual || x.estado === 'disponible') out.push({ ...x, temporada: tp.id });
    }
    for (let k = 1; k <= TEMPORADA.pasos; k++) {
      const pr = premioTemporada(k);
      const x = rec(profile, `temporada:${tp.id}:${k}`, {
        grupo: 'temporada', paso: k, hecho: k <= pasos, monedas: pr.monedas, cofre: pr.cofre, temporada: tp.id,
        titulo: pr.cofre ? COFRES[pr.cofre].nombre : `${pr.monedas} monedas`, detalle: `Temporada · paso ${k}`, icono: pr.cofre ? `cofre-${pr.cofre}` : 'monedas',
        progreso: { have: Math.min(TEMPORADA.xpPorPaso, Math.max(0, tp.xp - (k - 1) * TEMPORADA.xpPorPaso)), need: TEMPORADA.xpPorPaso }, caduca: tp.fin + GRACIA, orden: k,
      });
      if (actual || x.estado === 'disponible') out.push(x);
    }
  }
  return out;
}

/** Gestas: todas, con su categoría, su progreso y su premio. */
export function recompensasGestas(profile) {
  return ACHIEVEMENTS.map((a) => {
    const prog = achievementProgress(profile, a);
    return rec(profile, `gesta:${a.id}`, {
      grupo: 'gesta', gesta: a.id, hecho: hasAchievement(profile, a.id), monedas: monedasGesta(a), titulo: a.name, detalle: a.desc, emoji: a.icon, icono: 'laurel',
      categoria: categoriaGesta(a.id), progreso: prog, cercania: hasAchievement(profile, a.id) ? 1 : prog ? prog.have / prog.need : 0,
    });
  });
}

/** Todas las recompensas que se pueden mirar ahora. */
export function todasLasRecompensas(profile, t = ahora()) {
  return [
    ...recompensasNivel(profile),
    ...recompensasDiarias(profile, t),
    ...recompensasSemanales(profile, t),
    ...recompensasTemporada(profile, t),
    ...recompensasGestas(profile),
  ];
}

/** Las que están listas para recoger, de la que caduca antes a la que menos. */
export function disponibles(profile, t = ahora()) {
  return todasLasRecompensas(profile, t)
    .filter((x) => x.estado === 'disponible')
    .sort((a, b) => (a.caduca || Infinity) - (b.caduca || Infinity));
}

/** Las 3 gestas más cercanas: primero las que se pueden recoger, luego las de más progreso. */
export function gestasCercanas(profile, n = 3) {
  const peso = (x) => (x.estado === 'disponible' ? 2 : x.estado === 'bloqueada' ? x.cercania : -1);
  return recompensasGestas(profile).sort((a, b) => peso(b) - peso(a)).slice(0, n);
}

/**
 * Recoge una recompensa disponible: suma sus monedas (una sola vez, por su
 * referencia) y, si trae cofre, lo guarda para abrirlo. Devuelve la
 * recompensa recogida o null si no estaba disponible.
 */
export function reclamar(profile, ref, t = ahora()) {
  const r = todasLasRecompensas(profile, t).find((x) => x.ref === ref);
  if (!r || r.estado !== 'disponible') return null;
  ingresar(profile, ref, r.monedas, t);
  if (r.cofre) guardarCofre(profile, ref, r.cofre, t);
  avisar(ref, r.monedas, r.titulo);
  saveProfile(profile);
  return { ...r, estado: 'recogida' };
}

/** Recoge todo lo disponible. Devuelve { monedas, cofres, recogidas }. */
export function reclamarTodo(profile, t = ahora()) {
  const out = { monedas: 0, cofres: [], recogidas: [] };
  for (const r of disponibles(profile, t)) {
    if (anotado(profile, r.ref)) continue;
    ingresar(profile, r.ref, r.monedas, t);
    if (r.cofre) out.cofres.push(guardarCofre(profile, r.ref, r.cofre, t));
    avisar(r.ref, r.monedas, r.titulo);
    out.monedas += r.monedas;
    out.recogidas.push({ ...r, estado: 'recogida' });
  }
  if (out.recogidas.length) saveProfile(profile);
  return out;
}

/** Ingreso que no sale de la lista (el premio de la liga al cambiar de temporada). */
export function ingresoExterno(profile, ref, importe, motivo, t = ahora()) {
  const n = ingresar(profile, ref, importe, t);
  if (n) {
    avisar(ref, n, motivo);
    saveProfile(profile);
  }
  return n;
}

// --------------------------------------------------------------- cofres

function guardarCofre(profile, origen, tipo, t) {
  if (!Array.isArray(profile.cofres)) profile.cofres = [];
  const c = { ref: origen, tipo, t };
  if (!profile.cofres.some((x) => x.ref === origen)) profile.cofres.push(c);
  return c;
}

/** Cofres por abrir (de los niveles, la semana o la temporada). */
export function cofresPendientes(profile) {
  return (profile.cofres || []).filter((c) => COFRES[c.tipo] && !anotado(profile, `cofre:${c.ref}`));
}

function elegirRareza(prob, rng) {
  let x = rng.float();
  for (const [r, p] of Object.entries(prob)) {
    x -= p;
    if (x < 0) return r;
  }
  return Object.keys(prob).pop();
}

/**
 * Lo que sale de un cofre (con la semilla de su referencia: el mismo cofre da
 * lo mismo en cualquier dispositivo). Un objeto que ya tienes se cambia por
 * monedas según su rareza.
 */
export function contenidoCofre(profile, tipo, semilla) {
  const def = COFRES[tipo];
  const rng = new Rng(hashString(`cofre-${semilla}`));
  const [a, b] = def.monedas;
  const out = { tipo, monedas: a + rng.int(0, Math.floor((b - a) / 10)) * 10, objeto: null, rareza: null, repetido: false, compensacion: 0 };
  if (rng.chance(def.probObjeto)) {
    out.rareza = elegirRareza(def.probabilidades, rng);
    const pool = poolCofres().filter((e) => e.rareza === out.rareza);
    if (pool.length) {
      const e = pool[rng.int(0, pool.length - 1)];
      out.objeto = e.key;
      out.repetido = isUnlocked(profile, e.item);
    } else out.repetido = true;
    if (out.repetido) out.compensacion = COMPENSACION_REPETIDO[out.rareza] || 0;
  }
  out.total = out.monedas + out.compensacion;
  return out;
}

function cobrarCofre(profile, ref, res, motivo, t) {
  // Se anota antes de enseñarlo: si se cierra la página a mitad de la animación, ya es tuyo
  ingresar(profile, ref, res.total, t);
  if (res.objeto && !res.repetido) profile.comprados[res.objeto] = t;
  avisar(ref, res.total, motivo, res.objeto && !res.repetido ? res.objeto : null);
  saveProfile(profile);
}

/** Abre un cofre pendiente. Devuelve lo que ha salido o null. */
export function abrirCofre(profile, origen, t = ahora()) {
  const c = cofresPendientes(profile).find((x) => x.ref === origen);
  if (!c) return null;
  const ref = `cofre:${origen}`;
  const res = contenidoCofre(profile, c.tipo, ref);
  cobrarCofre(profile, ref, res, COFRES[c.tipo].nombre, t);
  profile.cofres = profile.cofres.filter((x) => x.ref !== origen);
  saveProfile(profile);
  return res;
}

/** Fecha válida del último cofre de suministros: entre 0 y ahora (un reloj adelantado no lo llena antes). */
function marcaSuministros(v, t) {
  const x = Math.floor(Number(v));
  return Number.isFinite(x) && x > 0 ? Math.min(x, t) : 0;
}

/** Cofre de suministros: gratis cada 4 horas (no acumula: si no lo abres, espera lleno). */
export function estadoSuministros(profile, t = ahora()) {
  const cada = COFRES.suministros.cadaMs;
  let last = marcaSuministros(profile.cofre, t);
  // Con cuenta manda el servidor: si se abrió en otro dispositivo, cuenta desde entonces
  const srv = remota && remota.ultimo && remota.ultimo.cofre;
  if (srv && Number(srv.ultimo) > last) last = Math.min(t, Number(srv.ultimo));
  if ((Number(profile.cofre) || 0) > t) profile.cofre = last;
  const pasado = t - last;
  const fill = last ? Math.max(0, Math.min(1, pasado / cada)) : 1;
  return { fill, full: fill >= 1, msLeft: last ? Math.max(0, cada - pasado) : 0, readyAt: last + cada };
}

export function abrirSuministros(profile, t = ahora()) {
  if (!estadoSuministros(profile, t).full) return null;
  const ref = `cofre:suministros:${t.toString(36)}`;
  const res = contenidoCofre(profile, 'suministros', ref);
  profile.cofre = t;
  cobrarCofre(profile, ref, res, COFRES.suministros.nombre, t);
  return res;
}

// ------------------------------------------------------- tienda e impulsos

/** El impulso de experiencia activo (el de más multiplicador) o null. */
export function impulsoActivo(profile, t = ahora()) {
  let best = null;
  for (const x of profile.impulsos || []) {
    if (!(x.hasta > t)) continue;
    const def = IMPULSOS.find((d) => d.id === x.id);
    if (def && (!best || def.mult > best.mult)) best = { ...def, hasta: x.hasta };
  }
  return best;
}

/** ¿Se puede comprar más de una vez? (impulsos y cofres) */
export const consumible = (key) => key.startsWith('impulso:') || key.startsWith('cofre:');

/**
 * Anota la compra de `key` (lo que se recibe) por `precio`. `refOferta`: la
 * de la oferta del día («oferta:<dia>:<slot>»), que es también su ref.
 */
function aplicarCompra(profile, key, precio, t, forzar, refOferta = null) {
  const ref = refOferta || (consumible(key) ? `compra:${key}:${t.toString(36)}` : `compra:${key}`);
  if (!gastar(profile, ref, precio, t)) {
    if (!forzar) return false;
    // El servidor ya lo ha cobrado: se anota aunque la copia local diga otra cosa
    profile.cartera.refs[ref] = [-precio, t];
    profile.stats.monedasGastadas += precio;
    profile.monedas = saldo(profile);
  }
  if (key.startsWith('impulso:')) {
    const def = IMPULSOS.find((d) => `impulso:${d.id}` === key);
    const act = (profile.impulsos || []).filter((x) => x.hasta > t);
    const same = act.find((x) => x.id === def.id);
    if (same) same.hasta += def.ms;
    else act.push({ id: def.id, hasta: t + def.ms });
    profile.impulsos = act;
  } else if (key.startsWith('cofre:')) guardarCofre(profile, `tienda:${key.slice(6)}:${t.toString(36)}`, key.slice(6), t);
  else profile.comprados[key] = t;
  saveProfile(profile);
  return true;
}

/**
 * Precio de lo que se compra con su clave ahora (`t`): impulsos y cofres,
 * siempre; una oferta («oferta:<dia>:<slot>»), solo su día; un objeto, solo
 * si está en la tienda de hoy (con su descuento si es una oferta). 0 si hoy
 * no se vende.
 */
export function precioClave(key, t = ahora()) {
  key = String(key);
  if (key.startsWith('impulso:')) {
    const def = IMPULSOS.find((d) => `impulso:${d.id}` === key);
    return def ? def.precio : 0;
  }
  if (key.startsWith('cofre:')) return COFRES_VENTA[key.slice(6)] || 0;
  if (key.startsWith('oferta:')) {
    const o = ofertaDe(key);
    return o && diaTienda(t) === Number(key.split(':')[1]) ? o.precio : 0;
  }
  const v = ventaHoy(key, t);
  return v ? v.precio : 0;
}

/** ¿Ya se ha comprado esta oferta del día? */
export const ofertaComprada = (profile, key) => anotado(profile, key);

/**
 * Compra con monedas. Con cuenta, primero lo cobra el servidor (que comprueba
 * el saldo); sin cuenta, el perfil. Un objeto que hoy está de oferta se
 * compra con la oferta. Devuelve { ok, precio, motivo }.
 */
export async function comprar(profile, key, t = ahora()) {
  key = String(key);
  if (!key.startsWith('oferta:') && !consumible(key)) {
    const v = ventaHoy(key, t);
    if (!v) return { ok: false, motivo: objetoPorClave(key) ? 'Hoy no está en la tienda: la tienda cambia cada día.' : 'No está a la venta.' };
    key = v.key;
  }
  const oferta = key.startsWith('oferta:') ? ofertaDe(key) : null;
  if (key.startsWith('oferta:')) {
    if (!oferta) return { ok: false, motivo: 'No está a la venta.' };
    if (diaTienda(t) !== Number(key.split(':')[1])) return { ok: false, motivo: 'Esa oferta ya ha terminado: la tienda ha cambiado.' };
    if (anotado(profile, key)) return { ok: false, motivo: 'Ya has comprado esta oferta hoy.' };
  }
  const recibe = oferta ? oferta.objeto : key;
  const precio = precioClave(key, t);
  if (!precio) return { ok: false, motivo: 'No está a la venta.' };
  const item = consumible(recibe) ? null : objetoPorClave(recibe);
  if (item && isUnlocked(profile, item)) return { ok: false, motivo: 'Ya lo tienes.' };
  if (remota && remota.disponible) {
    if (monedas(profile) < precio) return { ok: false, motivo: 'No tienes monedas suficientes.', falta: precio - monedas(profile) };
    try {
      // La oferta tiene su propia ref: el servidor solo la cobra una vez
      await remota.comprar({ ref: oferta ? key : `compra:${key}:${t.toString(36)}:${dispositivo()}`, objeto: key });
    } catch (e) {
      return { ok: false, motivo: (e && e.message) || 'No se ha podido comprar. Inténtalo otra vez.' };
    }
    aplicarCompra(profile, recibe, precio, t, true, oferta ? key : null);
    return { ok: true, precio, recibe };
  }
  if (saldo(profile) < precio) return { ok: false, motivo: 'No tienes monedas suficientes.', falta: precio - saldo(profile) };
  return aplicarCompra(profile, recibe, precio, t, false, oferta ? key : null) ? { ok: true, precio, recibe } : { ok: false, motivo: 'No se ha podido comprar.' };
}

// ------------------------------------------------------------- partidas

/**
 * Anota una partida terminada: estadísticas, experiencia (con el impulso
 * activo), gestas nuevas (para reclamar), monedas de la partida (si es
 * válida y no se ha llegado al tope del día), misiones y temporada.
 */
export function registrarPartida(profile, r, t = ahora()) {
  const antes = levelInfo(profile.xp).level;
  const imp = impulsoActivo(profile, t);
  const out = recordGame(profile, r, { mult: imp ? imp.mult : 1 });
  const valida = partidaValida(r);
  const res = { ...out, coins: 0, motivoMonedas: '', valida, misiones: [], impulso: imp, topeDiario: false };
  const tp = temporadaDe(profile, t);
  const pasosAntes = pasosTemporada(tp.xp);
  tp.xp += out.xp;
  res.pasosTemporada = pasosTemporada(tp.xp) - pasosAntes;
  if (valida) {
    const dia = diaDe(profile, t);
    if (dia.partidas < ECONOMIA.partidasDiaMax) {
      dia.ref.partidas = dia.partidas + 1;
      const m = monedasPartida(r);
      ingresar(profile, `partida:${dia.key}:${dispositivo()}`, m.total, t, { acumular: true });
      avisar(`partida:${t.toString(36)}:${dispositivo()}`, m.total, m.motivo);
      res.coins = m.total;
      res.motivoMonedas = m.motivo;
    } else res.topeDiario = true;
    // Misiones: suman lo de esta partida; las que se completan quedan para reclamar
    const avanza = (lista, ids, p, nombre) => {
      for (const id of ids) {
        const m = lista.find((x) => x.id === id);
        if (!m || !m.step) continue;
        const prev = p[id] || 0;
        if (prev >= m.need) continue;
        p[id] = Math.min(m.need, prev + Math.max(0, m.step(r) || 0));
        if (p[id] >= m.need) res.misiones.push({ ...m, tipo: nombre });
      }
    };
    avanza(MISIONES_DIARIAS, dia.retos, dia.ref.p, 'diaria');
    const sem = semanaDe(profile, t);
    avanza(MISIONES_SEMANALES, MISIONES_SEMANALES.map((m) => m.id), sem.ref.p, 'semanal');
    // «Completa N misiones diarias»
    const diariasHechas = res.misiones.filter((m) => m.tipo === 'diaria').length;
    for (const m of MISIONES_SEMANALES.filter((x) => x.fuente === 'diarias')) {
      const prev = sem.ref.p[m.id] || 0;
      if (prev >= m.need || !diariasHechas) continue;
      sem.ref.p[m.id] = Math.min(m.need, prev + diariasHechas);
      if (sem.ref.p[m.id] >= m.need) res.misiones.push({ ...m, tipo: 'semanal' });
    }
    if (!tp.especiales) tp.especiales = {};
    avanza(MISIONES_ESPECIALES, MISIONES_ESPECIALES.map((m) => m.id), tp.especiales, 'especial');
  }
  const despues = levelInfo(profile.xp).level;
  res.nivelesNuevos = [];
  for (let n = antes + 1; n <= Math.min(NIVEL_MAX, despues); n++) res.nivelesNuevos.push(n);
  res.rango = rangoDe(despues).id !== rangoDe(antes).id ? rangoDe(despues) : null;
  limpiar(profile, t);
  res.pendientes = disponibles(profile, t).length;
  saveProfile(profile);
  return res;
}

/** Cuántas recompensas hay para recoger (para la insignia del botón). */
export function cuantasDisponibles(profile, t = ahora()) {
  return disponibles(profile, t).length + cofresPendientes(profile).length + (estadoSuministros(profile, t).full ? 1 : 0);
}
