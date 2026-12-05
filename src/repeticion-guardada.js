// Repeticiones guardadas (documento de gameplay, 07: «repeticiones»). La
// repetición de la pantalla final (las fotos del mapa que toma resumen.js) se
// perdía al salir; aquí se guarda, muy comprimida, la de las últimas partidas
// para volver a verla desde la ficha de cada una en el historial.
//
// Se queda en este navegador (IndexedDB): no se envía a ningún servidor.
//
// Formato: la primera foto (y una de cada KEY_EVERY) va entera, por tramos
// (valor, cuántas casillas seguidas); las demás solo dicen qué ha cambiado
// respecto a la anterior (los tramos iguales llevan el valor SAME). Un mapa
// del mundo con 90 naciones ocupa unos cientos de KB en vez de 15 MB.
import { WATER } from './resumen.js';

export const REPLAY_VERSION = 1;
/** Partidas de las que se guarda la repetición (las últimas). */
export const REPLAY_KEEP = 5;
/** «Igual que en la foto anterior» (ningún dueño llega a este número). */
const SAME = 0xfffe;
const KEY_EVERY = 30;
const MAX_SNAPS = 400;
const MAX_MOMENTS = 60;
const DB = 'trinchera-repeticiones';
const STORE = 'partidas';

const int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));

/** Una foto por tramos; con `prev`, solo lo que cambia respecto a ella. */
export function encodeSnap(data, prev = null) {
  const out = [];
  const n = data.length;
  let i = 0;
  while (i < n) {
    const v = prev && data[i] === prev[i] ? SAME : data[i];
    let j = i + 1;
    while (j < n && j - i < 0xffff && (prev && data[j] === prev[j] ? SAME : data[j]) === v) j++;
    out.push(v, j - i);
    i = j;
  }
  return Uint16Array.from(out);
}

/** La foto de `size` casillas que guarda `code` (o null si no cuadra). */
export function decodeSnap(code, size, prev = null) {
  if (!code || code.length % 2) return null;
  const out = new Uint16Array(size);
  let p = 0;
  for (let k = 0; k < code.length; k += 2) {
    const v = code[k];
    const len = code[k + 1];
    if (!len || p + len > size) return null;
    if (v === SAME) {
      if (!prev) return null;
      out.set(prev.subarray(p, p + len), p);
    } else out.fill(v, p, p + len);
    p += len;
  }
  return p === size ? out : null;
}

/**
 * La grabación `rec` (resumen.js) de una partida, lista para guardar. `id` es
 * la fecha de su entrada en el historial. Devuelve null si no hay nada que ver.
 */
export function packReplay(rec, { id, info = {} } = {}) {
  if (!rec || !Array.isArray(rec.snaps) || rec.snaps.length < 2 || !Number.isFinite(id)) return null;
  const size = rec.sw * rec.sh;
  const snaps = rec.snaps.slice(0, MAX_SNAPS).filter((s) => s && s.data && s.data.length === size);
  if (snaps.length < 2) return null;
  const t = [];
  const d = [];
  const me = new Uint16Array(snaps.length * 3);
  const seen = new Set();
  let prev = null;
  snaps.forEach((s, i) => {
    for (let k = 0; k < s.data.length; k++) if (s.data[k] === SAME) return; // (no pasa: haría falta un dueño n.º 65534)
    const code = encodeSnap(s.data, i % KEY_EVERY === 0 ? null : prev);
    for (let k = 0; k < code.length; k += 2) seen.add(code[k]);
    d.push(code);
    t.push(int(s.t, 0, 86400));
    prev = s.data;
    // Tu territorio y tu puesto en ese instante (la muestra más cercana)
    const samples = rec.samples || [];
    let near = null;
    for (const x of samples) if (!near || Math.abs(x.t - s.t) < Math.abs(near.t - s.t)) near = x;
    if (near) {
      me[i * 3] = int(near.me[0] * 65535, 0, 65535);
      me[i * 3 + 1] = int(near.me[4], 0, 999);
      me[i * 3 + 2] = near.me[3] > 0 ? 1 : 0;
    }
  });
  if (d.length !== snaps.length) return null;
  const pal = [];
  for (const [pid, c] of rec.palette()) if (seen.has(pid) && pid > 0 && pid < SAME) pal.push(pid, int(c[0], 0, 255), int(c[1], 0, 255), int(c[2], 0, 255));
  const moments = (rec.moments || []).slice(0, MAX_MOMENTS).map((m) => ({ t: int(m.t, 0, 86400), icon: String(m.icon || '').slice(0, 8), text: String(m.text || '').slice(0, 140), tone: m.tone === 'bien' || m.tone === 'mal' ? m.tone : '' }));
  return {
    v: REPLAY_VERSION,
    id,
    sw: rec.sw,
    sh: rec.sh,
    yo: int(rec.human ? rec.human.id : rec.meId, 0, SAME - 1),
    t,
    d,
    me,
    pal: Uint16Array.from(pal),
    moments,
    info: { mapa: String(info.mapa || '').slice(0, 24), resultado: String(info.resultado || '').slice(0, 24), duracion: int(info.duracion, 0, 86400), nombre: String(info.nombre || '').slice(0, 18) },
  };
}

/**
 * Lo guardado, de vuelta a algo que se puede dibujar con `drawSnap` y
 * reproducir: { sw, sh, meId, snaps, samples, moments, palette(), info }.
 * Viene de IndexedDB: si está roto o tocado, null.
 */
export function unpackReplay(raw) {
  try {
    if (!raw || typeof raw !== 'object' || raw.v !== REPLAY_VERSION) return null;
    const sw = int(raw.sw, 0, 4096);
    const sh = int(raw.sh, 0, 4096);
    if (sw < 8 || sh < 4 || sw > 640 || sw * sh > 640 * 640) return null;
    const size = sw * sh;
    const n = raw.d && raw.d.length;
    if (!(n >= 2 && n <= MAX_SNAPS) || !raw.t || raw.t.length !== n) return null;
    const snaps = [];
    let prev = null;
    for (let i = 0; i < n; i++) {
      const code = raw.d[i] instanceof Uint16Array ? raw.d[i] : Uint16Array.from(raw.d[i]);
      const data = decodeSnap(code, size, i % KEY_EVERY === 0 ? null : prev);
      if (!data) return null;
      const t = int(raw.t[i], 0, 86400);
      if (i && t < snaps[i - 1].t) return null;
      snaps.push({ t, data });
      prev = data;
    }
    const me = raw.me && raw.me.length === n * 3 ? raw.me : null;
    const samples = snaps.map((s, i) => ({ t: s.t, me: me ? [int(me[i * 3], 0, 65535) / 65535, 0, 0, me[i * 3 + 2] ? 1 : 0, int(me[i * 3 + 1], 0, 999)] : [0, 0, 0, 0, 0], top: {} }));
    const pal = new Map();
    const p = raw.pal || [];
    for (let i = 0; i + 3 < p.length && i < 4 * 4096; i += 4) pal.set(int(p[i], 0, 0xffff), [int(p[i + 1], 0, 255), int(p[i + 2], 0, 255), int(p[i + 3], 0, 255)]);
    const moments = (Array.isArray(raw.moments) ? raw.moments : []).slice(0, MAX_MOMENTS).map((m) => ({ t: int(m && m.t, 0, 86400), icon: String((m && m.icon) || '').slice(0, 8), text: String((m && m.text) || '').slice(0, 140), tone: m && (m.tone === 'bien' || m.tone === 'mal') ? m.tone : '' }));
    const info = raw.info && typeof raw.info === 'object' ? raw.info : {};
    return {
      id: Number(raw.id) || 0,
      sw,
      sh,
      meId: int(raw.yo, 0, SAME - 1),
      snaps,
      samples,
      moments,
      palette: () => pal,
      info: { mapa: String(info.mapa || '').slice(0, 24), resultado: String(info.resultado || '').slice(0, 24), duracion: int(info.duracion, 0, 86400), nombre: String(info.nombre || '').slice(0, 18) },
    };
  } catch {
    return null;
  }
}

/** Lo que ocupa una repetición guardada, en bytes (aprox.: sus tablas). */
export function replayBytes(pack) {
  if (!pack) return 0;
  let n = pack.me.byteLength + pack.pal.byteLength + pack.t.length * 8;
  for (const c of pack.d) n += c.byteLength;
  for (const m of pack.moments) n += 24 + m.text.length * 2;
  return n;
}

/** De las guardadas (`ids`), cuáles sobran si solo se quedan las `keep` más recientes. */
export function replaysToDrop(ids, keep = REPLAY_KEEP) {
  return [...new Set(ids.filter((x) => Number.isFinite(x)))].sort((a, b) => b - a).slice(Math.max(0, keep));
}

// ------------------------------------------------------------- IndexedDB
// Todo con try/catch y sin promesas rechazadas: en un marco aislado, en modo
// privado o sin sitio, simplemente no se guarda (y el juego sigue igual).

function openDb() {
  return new Promise((resolve) => {
    try {
      const idb = globalThis.indexedDB;
      if (!idb) return resolve(null);
      const req = idb.open(DB, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function run(mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve) => {
        if (!db) return resolve(null);
        let out = null;
        try {
          const tx = db.transaction(STORE, mode);
          const done = (v) => {
            try {
              db.close();
            } catch {
              // ya cerrada
            }
            resolve(v);
          };
          tx.oncomplete = () => done(out);
          tx.onerror = () => done(null);
          tx.onabort = () => done(null);
          fn(tx.objectStore(STORE), (v) => (out = v));
        } catch {
          try {
            db.close();
          } catch {
            // ya cerrada
          }
          resolve(null);
        }
      }),
  );
}

/** Fechas (id) de las partidas con repetición guardada, de la más reciente a la más antigua. */
export function replayIds() {
  return run('readonly', (store, set) => {
    const req = store.getAllKeys();
    req.onsuccess = () => set(req.result);
  }).then((keys) => (Array.isArray(keys) ? keys.filter((k) => Number.isFinite(k)).sort((a, b) => b - a) : []));
}

/** Guarda una repetición (de `packReplay`) y borra las que sobran. Devuelve las fechas que quedan. */
export async function saveReplay(pack, keep = REPLAY_KEEP) {
  if (!pack) return replayIds();
  const before = await replayIds();
  const drop = replaysToDrop([...before, pack.id], keep);
  if (drop.includes(pack.id)) return before;
  const ok = await run('readwrite', (store, set) => {
    store.put(pack);
    for (const id of drop) store.delete(id);
    set(true);
  });
  return ok ? replayIds() : before;
}

/** La repetición de la partida `id`, ya lista para reproducir (o null). */
export function loadReplay(id) {
  if (!Number.isFinite(id)) return Promise.resolve(null);
  return run('readonly', (store, set) => {
    const req = store.get(id);
    req.onsuccess = () => set(req.result || null);
  }).then((raw) => unpackReplay(raw));
}

/** Borra todas las repeticiones guardadas (al borrar los datos del juego). */
export function clearReplays() {
  return run('readwrite', (store, set) => {
    store.clear();
    set(true);
  }).then((ok) => !!ok);
}
