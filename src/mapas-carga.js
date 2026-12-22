// Datos de los mapas reales. En la web (dist/web, ver herramientas/empaquetar.js)
// el terreno, el relieve, el fondo del mar y los ríos de cada mapa no van
// dentro del HTML (sí el nombre, el tamaño, los países y su miniatura): cada
// mapa está en su propio archivo, con su huella en el nombre (el navegador lo
// guarda para siempre), y se descarga solo cuando hace falta: el mundo nada
// más arrancar (portada y partida rápida) y los demás al elegirlos o al
// empezar una partida en ellos. En desarrollo, en el artifact y en
// dist/dominia.html (un solo archivo) ya vienen dentro y esto no hace nada.
import { REAL_MAP_DATA } from './mapas-reales.js';
import { RIVERS } from './rios.js';

const loading = new Map();

/** Lo más que se espera sin que llegue NADA (una descarga lenta pero viva sigue hasta acabar). */
const SILENCIO_MS = 12000;

/** Fallo al bajar un mapa, con su motivo: 'lento' (no contesta), 'version' (ese archivo ya no está) o 'red'. */
class FalloMapa extends Error {
  constructor(motivo, id, causa = '') {
    super(`mapa ${id}: ${causa || motivo}`);
    this.motivo = motivo;
  }
}

/** Por qué no se ha podido bajar el mapa ('' si el fallo es otra cosa). */
export function motivoFallo(err) {
  return err instanceof FalloMapa ? err.motivo : '';
}

/** ¿Están ya los datos del mapa real `id` (o no hace falta bajarlos)? */
export function mapReady(id = 'mundo') {
  const files = typeof window !== 'undefined' ? window.__TRINCHERA_MAPAS : null;
  return !files || !files[id] || !!REAL_MAP_DATA[id]?.rle;
}

/** Baja el JSON de un mapa. Si pasan `silencio` ms sin recibir nada, se corta (`fetch` esperaría para siempre). */
async function bajar(id, silencio) {
  const corte = new AbortController();
  let reloj;
  let callada = false;
  const oido = () => {
    clearTimeout(reloj);
    reloj = setTimeout(() => {
      callada = true;
      corte.abort();
    }, silencio);
  };
  oido();
  try {
    const res = await fetch(window.__TRINCHERA_MAPAS[id], { signal: corte.signal });
    // (tras publicar una versión, a una pestaña antigua puede faltarle su archivo: reintentar no sirve)
    if (!res.ok) throw new FalloMapa(res.status === 404 || res.status === 410 ? 'version' : 'red', id, `HTTP ${res.status}`);
    if (!res.body?.getReader) return await res.json();
    const lector = res.body.getReader();
    const texto = new TextDecoder();
    let json = '';
    for (;;) {
      oido();
      const { done, value } = await lector.read();
      if (done) break;
      json += texto.decode(value, { stream: true });
    }
    return JSON.parse(json + texto.decode());
  } catch (err) {
    if (callada) throw new FalloMapa('lento', id, `${silencio} ms sin respuesta`);
    throw err instanceof FalloMapa ? err : new FalloMapa('red', id, String(err?.message || err));
  } finally {
    clearTimeout(reloj);
  }
}

/** Se cumple cuando REAL_MAP_DATA tiene el mapa `id` (descargándolo si hace falta). */
export function loadMapData(id = 'mundo', { silencio = SILENCIO_MS } = {}) {
  if (mapReady(id)) return Promise.resolve();
  let p = loading.get(id);
  if (!p) {
    p = bajar(id, silencio)
      .then(({ rivers, ...heavy }) => {
        // Lo ligero (nombre, tamaño, países) ya estaba; llega el terreno, el relieve y los ríos
        Object.assign(REAL_MAP_DATA[id], heavy);
        if (rivers) RIVERS[id] = rivers;
      })
      .finally(() => loading.delete(id)); // (si ha fallado, se puede volver a pedir)
    loading.set(id, p);
  }
  return p;
}

/** Qué decirle al jugador cuando no llega el mapa (null si el fallo no es de la descarga). */
export function avisoFallo(err) {
  const motivo = motivoFallo(err);
  if (!motivo) return null;
  const texto = {
    lento: 'El mapa no llega: tu conexión no responde.',
    red: 'No se ha podido descargar el mapa. Comprueba tu conexión a internet.',
    version: 'Hay una versión nueva de Trinchera. Recarga la página para jugar.',
  }[motivo];
  return { texto, recargar: motivo === 'version' };
}

/**
 * Baja el mapa insistiendo un poco (un corte breve no tiene que preguntar
 * nada) y diciéndolo con `avisar`. Agotados los intentos, sale con el fallo.
 */
export async function insistir(id, { avisar = () => {}, pausa = 1000, silencio } = {}) {
  for (let intento = 1; ; intento++) {
    try {
      return await loadMapData(id, { silencio });
    } catch (err) {
      const motivo = motivoFallo(err);
      // (sin respuesta, cada intento son 12 s: con dos ya se pregunta)
      if (motivo === 'version' || intento >= (motivo === 'lento' ? 2 : 3)) throw err;
      avisar('La conexión falla: volviendo a pedir el mapa…');
      await new Promise((ok) => setTimeout(ok, pausa * intento));
    }
  }
}
