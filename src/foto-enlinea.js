// La foto de una partida en línea, en este dispositivo: si se recarga la
// página (reentrada.js), se vuelve a ella desde la foto y solo se juegan los
// turnos que faltan, en vez de repetirla entera. Es la misma foto que la de
// las partidas contra la IA (partida-guardada.js) con lo que la red necesita
// (NetSync.paraFoto), en su propio cajón: no pisa la partida contra la IA que
// se haya dejado a medias. Una por partida y jugador (dos pestañas no se cruzan).
import { cajon } from './cajon.js';
import { fotografia, guardaGrabacion } from './partida-guardada.js';
import { SESSION_MAX_AGE_MS } from './reentrada.js';

/** Vale lo mismo que la vuelta a la partida: pasado ese rato ya no se ofrece. */
export const CADUCA_ENLINEA_MS = SESSION_MAX_AGE_MS;

/** Cómo se llama la foto de la partida guardada en la pestaña (ver saveSession). */
export const idEnLinea = ({ code, payload, peer }) => `${code}.${payload.ronda || 1}.${payload.seed >>> 0}.${peer}`;

/** La foto de `game` ahora mismo, o null si no hay nada fiable que guardar (`red`: lo que dé paraFoto). */
export function hazEnLinea(game, { id, red, extra = {}, rec = null }, { reglas, ahora = Date.now() }) {
  if (!red) return null;
  return { id, reglas, en: ahora, red, extra, partida: fotografia(game), rec: guardaGrabacion(rec) };
}

const caja = cajon('trinchera-enlinea', 'partida', { sigueAbierto: true });
// De una en una y en orden: que guardar y olvidar no se crucen
let turno = Promise.resolve();
const enOrden = (fn) => (turno = turno.then(fn, fn));
// Cada foto lleva aparte su hora, para saber cuáles sobran sin leerlas enteras
const HORA = 'hora.';

/** Guarda la foto (sustituye a la anterior de esa partida). Devuelve si se pudo. */
export const guardaEnLinea = (foto) =>
  enOrden(() =>
    caja('readwrite', (a, da) => {
      a.put(foto);
      a.put({ id: HORA + foto.id, en: foto.en });
      da(true);
    }),
  ).then(Boolean);

/** La foto de esa partida, si sirve para volver ahora; si no, null. */
export const leeEnLinea = (id, { reglas, ahora = Date.now() }) =>
  enOrden(() => caja('readonly', (a, da) => (a.get(id).onsuccess = (e) => da(e.target.result || null)))).then((f) =>
    f && f.reglas === reglas && f.red && f.partida && f.en <= ahora + 60e3 && ahora - f.en <= CADUCA_ENLINEA_MS ? f : null,
  );

const borra = (ids) =>
  caja('readwrite', (a, da) => {
    for (const id of ids) {
      a.delete(id);
      a.delete(HORA + id);
    }
    da(true);
  });

/** Olvida la foto de esa partida (se ha acabado o se ha dejado). */
export const olvidaEnLinea = (id) => enOrden(() => borra([id])).then(Boolean);

/** Borra las que ya no sirven para volver (partidas que se dejaron cerrando la pestaña). */
export const limpiaEnLinea = ({ ahora = Date.now() } = {}) =>
  enOrden(async () => {
    const viejas = [];
    await caja('readonly', (a) => {
      a.getAllKeys().onsuccess = (e) => {
        for (const k of e.target.result) {
          if (!String(k).startsWith(HORA)) continue;
          a.get(k).onsuccess = (e2) => {
            const en = e2.target.result?.en;
            if (!(ahora - en <= CADUCA_ENLINEA_MS)) viejas.push(k.slice(HORA.length));
          };
        }
      };
    });
    return viejas.length ? borra(viejas) : null;
  }).then(Boolean);
