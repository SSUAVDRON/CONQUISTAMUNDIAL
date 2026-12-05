// Volver a una partida en línea tras recargar la página. Al empezar la partida
// se guarda, solo en esta pestaña (sessionStorage), lo necesario para repetirla
// desde el principio: el código de la sala, el inicio que repartió el
// anfitrión y la identidad de red de esta página (su clave: con ella los demás
// siguen reconociendo a este jugador). Al arrancar, si hay una partida guardada
// y reciente, se ofrece volver; el juego la repite con los turnos que guardan
// los demás y la alcanza. Se borra al salir de la partida o al terminar.

import { isKeyId } from './firma.js';

const KEY = 'trinchera.partida';
/** Pasado este tiempo sin dar señales, la partida guardada ya no se ofrece. */
export const SESSION_MAX_AGE_MS = 20 * 60 * 1000;
/** Tope de lo guardado (el inicio de una sala de 32 ocupa unos pocos KB). */
const MAX_CHARS = 300000;

function tabStore() {
  try {
    return globalThis.sessionStorage || null;
  } catch {
    return null; // almacenamiento bloqueado
  }
}

function valid(d, version, now) {
  if (!d || typeof d !== 'object' || d.v !== 1 || d.version !== version) return false;
  if (typeof d.code !== 'string' || !/^[a-z0-9]{4,8}$/i.test(d.code)) return false;
  if (!isKeyId(d.peer) || !d.key || typeof d.key !== 'object' || typeof d.key.d !== 'string') return false;
  if (d.hostPeer !== null && typeof d.hostPeer !== 'string') return false;
  const p = d.payload;
  if (!p || typeof p !== 'object' || !p.settings || !Array.isArray(p.players) || !p.players.some((x) => x && x.peer === d.peer)) return false;
  return Number.isFinite(d.at) && d.at <= now + 60000 && now - d.at <= SESSION_MAX_AGE_MS;
}

/**
 * Guarda la partida en curso. `data`: { version, code, peer, key, payload,
 * hostPeer, pub } (`key`: lo que devuelve `identity.save()`; `pub`: id de la
 * partida pública, si lo es). Devuelve si se pudo.
 */
export function saveSession(data, { now = Date.now(), store = tabStore() } = {}) {
  if (!store) return false;
  try {
    const text = JSON.stringify({ v: 1, pub: null, ...data, at: now });
    if (text.length > MAX_CHARS) return false;
    store.setItem(KEY, text);
    return true;
  } catch {
    return false; // sin sitio o en modo privado: no se podrá volver, nada más
  }
}

/** La partida guardada, si es de esta versión del juego y reciente; si no, null (y se borra). */
export function loadSession(version, { now = Date.now(), store = tabStore() } = {}) {
  if (!store) return null;
  try {
    const text = store.getItem(KEY);
    if (!text) return null;
    const d = text.length <= MAX_CHARS ? JSON.parse(text) : null;
    if (valid(d, version, now)) return d;
  } catch {
    /* ilegible: se borra */
  }
  clearSession({ store });
  return null;
}

/** Sigue en la partida: renueva la hora de lo guardado (cada poco, mientras se juega). */
export function touchSession({ now = Date.now(), store = tabStore() } = {}) {
  if (!store) return;
  try {
    const text = store.getItem(KEY);
    if (!text) return;
    const d = JSON.parse(text);
    d.at = now;
    store.setItem(KEY, JSON.stringify(d));
  } catch {
    /* nada */
  }
}

export function clearSession({ store = tabStore() } = {}) {
  try {
    store?.removeItem(KEY);
  } catch {
    /* nada */
  }
}
