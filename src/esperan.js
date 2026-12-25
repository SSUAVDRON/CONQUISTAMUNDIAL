// Cuántos esperan en cada partida pública, para la tarjeta de la portada, sin
// conectarse al multijugador: una consulta pequeña a la propia web cada 15 s
// mientras la portada se ve (api/relay.php?esperan=1). Donde no hay web propia
// (Claude o el archivo suelto) o si falla, no se sabe, y la tarjeta no dice
// ninguna cifra.

const CADA_MS = 15000;
/** Pasado esto sin una respuesta, lo último que se supo ya no vale. */
const VALE_MS = 35000;

/** Map id → { jugadores } con las salas de esta versión del juego (lo escriben otros navegadores: no es de fiar). */
export function leeEsperan(datos, version) {
  const out = new Map();
  for (const s of Array.isArray(datos?.salas) ? datos.salas : []) {
    if (!Array.isArray(s)) continue;
    const [id, n, v] = s;
    if (v !== version || typeof id !== 'string' || !/^[a-z]{3,16}-\d{1,10}$/.test(id) || !Number.isInteger(n) || n < 1) continue;
    if (n > (out.get(id)?.jugadores || 0)) out.set(id, { jugadores: Math.min(64, n) });
  }
  return out;
}

/**
 * @param url      la del repetidor (relayUrl()), o null si no hay web propia
 * @param toca     () → bool: ¿se ve la portada y no se sabe ya por la conexión?
 * @param alSaber  (Map id → { jugadores }) con cada respuesta
 */
export function preguntaEsperan({ url, version, toca, alSaber = () => {}, pide = (u) => fetch(u), ahora = () => Date.now() }) {
  let ultima = -Infinity;
  let sabido = null;
  let sabidoEn = -Infinity;
  return {
    /** Llamar a menudo: pregunta solo si toca y ya ha pasado el rato. */
    mira() {
      if (!url || ahora() - ultima < CADA_MS || !toca()) return;
      ultima = ahora();
      Promise.resolve(pide(`${url}?esperan=1`))
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d) return;
          sabido = leeEsperan(d, version);
          sabidoEn = ahora();
          alSaber(sabido);
        })
        .catch(() => {});
    },
    /** Cuántos hay en esa partida según la última respuesta, o null si no se sabe. */
    sabe: (id) => (sabido && ahora() - sabidoEn < VALE_MS ? sabido.get(id)?.jugadores || 0 : null),
  };
}
