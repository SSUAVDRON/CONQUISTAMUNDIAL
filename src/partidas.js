// Registro de las clasificatorias en línea (Competitivo C5). Al acabar TU
// partida (eliminado, retirado o al final), tu navegador manda al servidor
// (api/partidas.php) un informe firmado con tu clave (la de src/identidad.js,
// la misma con la que firmas tu rango en la sala): tu puesto y cómo viste
// quedar a los demás. El servidor coteja los informes de todos; un resultado
// solo cuenta para la tabla oficial en línea cuando lo confirma el de otro
// participante, y los PL de esa tabla los calcula el servidor.
//
// Tu rango en este dispositivo no espera a eso (se calcula aquí, como
// siempre): lo que cambia es que cada partida en línea del historial dice si
// está confirmada, y que la tabla en línea existe.
//
// Solo en la web del juego (en el enlace de Claude no hay servidor). Los
// informes que no se pueden enviar (sin conexión) esperan en este navegador
// y se reintentan al volver a abrir el juego.
import { getIdentity, signClaim } from './identidad.js';
import { apiIdentity, cleanRankRow, publicId } from './ladder.js';

const API = 'api/partidas.php';
const QUEUE_KEY = 'trinchera.informes';
/** Informes que esperan como mucho en este navegador (los más viejos se descartan). */
export const REPORT_QUEUE = 12;
/** Jugadores de una sala clasificatoria como mucho (los que admite el servidor). */
const MAX_PLAYERS = 8;

/**
 * Estado de validación de una clasificatoria en línea → letra que se guarda
 * con la partida en el historial (`val`).
 */
export const VALIDATION = { pendiente: 'p', valida: 'v', disputa: 'd', sinefecto: 's', anulada: 'a', rechazada: 'r' };

const isKey = (x) => typeof x === 'string' && /^[0-9a-f]{16}$/.test(x);

/** Reglas de la sala, con solo los caracteres que admite el registro (igual para todos los de la sala). */
export function reportRules(ruleset) {
  return String(ruleset || '').replace(/[^A-Za-z0-9._#-]/g, '-').slice(0, 40);
}

/**
 * Lo que dice un informe (lo que se firma), o null si la partida no se puede
 * registrar: falta la clave firmada de algún jugador, no hay rivales o los
 * datos no cuadran. `rivales`: [{ id (clave de 16 hex), place, alive }] como
 * los viste al acabar tú; `tipo`: 'fin' (eliminado o al final), 'retirada'
 * (rendirte no: irte, cerrar o perder la conexión) o 'anulada'.
 */
export function reportData({ partida, temporada, reglas, build = '', yo, rivales, naciones, tipo = 'fin', puesto = 0, dur = 0, motivo = '' } = {}) {
  if (typeof partida !== 'string' || !/^[A-Za-z0-9._-]{6,64}$/.test(partida)) return null;
  if (typeof temporada !== 'string' || !/^\d{4}-[1-6]$/.test(temporada)) return null;
  const rules = reportRules(reglas);
  if (!rules || !isKey(yo) || !Array.isArray(rivales) || !rivales.length || rivales.length > MAX_PLAYERS - 1) return null;
  if (!rivales.every((h) => h && isKey(h.id) && h.id !== yo)) return null;
  const jugadores = [yo, ...rivales.map((h) => h.id)].sort();
  if (new Set(jugadores).size !== jugadores.length) return null;
  const n = Math.floor(Number(naciones));
  if (!(n >= 2 && n <= 400)) return null;
  const place = (v) => (Number.isFinite(v) && v > 0 ? Math.min(n, Math.floor(v)) : 0);
  if (!['fin', 'retirada', 'anulada'].includes(tipo)) return null;
  const mine = tipo === 'anulada' ? 0 : place(puesto);
  if (tipo === 'fin' && !mine) return null;
  return {
    v: 1,
    partida,
    temporada,
    cola: 'online',
    reglas: rules,
    build: String(build || '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 40),
    yo,
    jugadores,
    naciones: n,
    tipo,
    puesto: mine,
    rivales: rivales.map((h) => ({ id: h.id, puesto: tipo === 'anulada' ? 0 : place(h.place), vivo: !!h.alive })),
    dur: Math.max(0, Math.min(86400, Math.round(Number(dur) || 0))),
    ...(tipo === 'anulada' && motivo ? { motivo: String(motivo).slice(0, 60) } : {}),
  };
}

/** Los informes que esperan en este navegador (limpios). */
function readQueue(storage) {
  try {
    const list = JSON.parse(storage.getItem(QUEUE_KEY) || '[]');
    return (Array.isArray(list) ? list : []).filter((e) => e && typeof e.partida === 'string' && typeof e.datos === 'string' && typeof e.firma === 'string' && e.pub && typeof e.pub.x === 'string' && typeof e.pub.y === 'string').slice(-REPORT_QUEUE);
  } catch {
    return [];
  }
}

function writeQueue(storage, list) {
  try {
    if (list.length) storage.setItem(QUEUE_KEY, JSON.stringify(list.slice(-REPORT_QUEUE)));
    else storage.removeItem(QUEUE_KEY);
  } catch {
    /* sin almacenamiento: el informe solo vive en esta sesión */
  }
}

export class MatchRegistry {
  /**
   * `enabled()`: si hay servidor (la web del juego). `card()`: lo que se
   * enseña de ti en la tabla ({ nombre, titulo, color, emblema }).
   * `onResult(partida, resp)`: lo que dijo el servidor de un informe
   * ({ estado, oficial, … }). `fetchFn`, `storage`, `identity` y
   * `ladderIdentity` se pueden cambiar en los tests.
   */
  constructor({ enabled = () => false, card = () => ({}), onResult = null, fetchFn = typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null, base = '', storage = typeof localStorage !== 'undefined' ? localStorage : null, identity = getIdentity, ladderIdentity = apiIdentity, retry = (fn, ms) => setTimeout(fn, ms) } = {}) {
    this.enabled = enabled;
    this.card = card;
    this.onResult = onResult;
    this.fetch = fetchFn;
    this.url = `${base}${API}`;
    this.storage = storage;
    this.identity = identity;
    this.ladderIdentity = ladderIdentity;
    this.retry = retry;
    this.memory = []; // (sin almacenamiento)
    this.busy = false;
    this.timer = null;
  }

  _queue() {
    return this.storage ? readQueue(this.storage) : this.memory;
  }

  _save(list) {
    if (this.storage) writeQueue(this.storage, list);
    else this.memory = list.slice(-REPORT_QUEUE);
  }

  /** ¿Cuántos informes esperan? */
  pending() {
    return this._queue().length;
  }

  /**
   * Firma el informe `data` (de `reportData`) y lo manda (o lo deja en espera
   * si no hay conexión). Devuelve false si no se puede registrar aquí.
   */
  async report(data) {
    if (!data || !this.enabled() || !this.fetch) return false;
    const ident = await this.identity().catch(() => null);
    if (!ident || ident.id !== data.yo) return false;
    const datos = JSON.stringify(data);
    const signed = await signClaim(datos, ident).catch(() => null);
    if (!signed) return false;
    const list = this._queue().filter((e) => e.partida !== data.partida);
    list.push({ partida: data.partida, datos, firma: signed.sig, pub: { x: signed.pub.x, y: signed.pub.y } });
    this._save(list);
    await this.flush();
    return true;
  }

  /** Manda los informes en espera, de uno en uno. Los que el servidor no acepta no se reintentan. */
  async flush() {
    if (this.busy || !this.enabled() || !this.fetch) return;
    const who = this.ladderIdentity();
    if (!who) return;
    this.busy = true;
    let wait = 0;
    try {
      for (const e of this._queue()) {
        let res;
        try {
          res = await this.fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store', body: JSON.stringify({ accion: 'informe', id: who.id, secreto: who.secreto, pub: e.pub, firma: e.firma, datos: e.datos, tarjeta: this.card() }) });
        } catch {
          wait = wait || 60000; // sin conexión: más tarde
          break;
        }
        const body = await res.json().catch(() => ({}));
        if (res.status === 429 || res.status >= 500) {
          // Demasiado seguido (o el servidor falla): el informe espera
          wait = Math.max(wait, Math.min(600, Number(body.espera) > 0 ? Number(body.espera) + 2 : 60) * 1000);
          if (res.status >= 500) break;
          continue;
        }
        this._save(this._queue().filter((x) => x.partida !== e.partida));
        // (un sitio sin registro —404— no dice nada de la partida: se descarta sin más)
        if (res.ok) this.onResult?.(e.partida, body);
        else if (res.status !== 404 && res.status !== 405) this.onResult?.(e.partida, { estado: 'rechazada', error: body.error || '' });
      }
    } finally {
      this.busy = false;
    }
    if (wait && this.pending() && !this.timer) {
      this.timer = this.retry(() => {
        this.timer = null;
        this.flush();
      }, wait);
    }
  }

  /**
   * Estado de tus informes de las partidas `ids` y tu fila oficial:
   * { partidas: { id: { estado, … } }, oficial } o null si no se puede saber.
   */
  async states(ids = []) {
    if (!this.enabled() || !this.fetch) return null;
    const ident = await this.identity().catch(() => null);
    if (!ident) return null;
    const who = this.ladderIdentity();
    try {
      const res = await this.fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store', body: JSON.stringify({ accion: 'estado', clave: ident.id, partidas: ids.filter((x) => typeof x === 'string').slice(0, 40), ...(who ? { id: who.id, secreto: who.secreto } : {}) }) });
      if (!res.ok) return null;
      const body = await res.json();
      return { partidas: body.partidas && typeof body.partidas === 'object' ? body.partidas : {}, oficial: body.oficial || null };
    } catch {
      return null;
    }
  }

  /** La tabla oficial en línea de la temporada `season`: { available, rows, myId, error }. */
  async board(season) {
    if (!this.enabled() || !this.fetch) return { available: false, rows: [], myId: null, error: '' };
    try {
      const res = await this.fetch(`${this.url}?temporada=${encodeURIComponent(season)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      const body = await res.json();
      const rows = (Array.isArray(body.filas) ? body.filas : []).map((f) => cleanRankRow(f.id, { ...f, temporada: f.temporada || season }));
      const who = this.ladderIdentity();
      const myId = who ? await publicId(who.id).catch(() => null) : null;
      return { available: true, rows, myId, error: '' };
    } catch {
      return { available: false, rows: [], myId: null, error: '' };
    }
  }

  /** Quita tu fila oficial y tus informes del servidor (al borrar la cuenta). → true si ya no están. */
  async remove() {
    this._save([]);
    if (!this.enabled() || !this.fetch) return false;
    const who = this.ladderIdentity();
    if (!who) return false;
    try {
      const res = await this.fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accion: 'borrar', id: who.id, secreto: who.secreto }) });
      return res.ok;
    } catch {
      return false;
    }
  }
}

/**
 * Anota en el historial de la cola en línea lo que el servidor dijo de una
 * partida (`estado`: pendiente, valida, disputa, sinefecto, anulada o
 * rechazada). Devuelve true si cambió algo (para guardar el perfil).
 */
export function noteValidation(rank, partida, estado) {
  const val = VALIDATION[estado];
  if (!rank || !partida || !val) return false;
  let changed = false;
  for (const list of [rank.historial, rank.archivo]) {
    for (const h of list || []) {
      if (h && h.partida === partida && h.val !== val) {
        h.val = val;
        changed = true;
      }
    }
  }
  return changed;
}

/** Partidas del historial cuyo estado aún puede cambiar (pendientes o en disputa): sus ids. */
export function openValidations(rank, max = 20) {
  const out = [];
  for (const h of (rank && rank.historial) || []) {
    if (h && h.partida && (h.val === 'p' || h.val === 'd') && out.length < max) out.push(h.partida);
  }
  return out;
}
