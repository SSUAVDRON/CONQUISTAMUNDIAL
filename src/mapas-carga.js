// Datos de los mapas reales. En la web (dist/web, ver herramientas/empaquetar.js)
// el terreno, el relieve, el fondo del mar y los ríos de cada mapa no van
// dentro del HTML (sí el nombre, el tamaño, los países y su miniatura): cada
// mapa está en su propio archivo, con su huella en el nombre (el navegador lo
// guarda para siempre), y se descarga solo cuando hace falta: el mundo nada
// más arrancar (portada y partida rápida) y los demás al elegirlos o al
// empezar una partida en ellos. En desarrollo, en el artifact y en
// dist/dominia.html (un solo archivo) ya vienen dentro y esto no hace nada.
import { FalloMapa, SILENCIO_MS, bajar } from './descarga.js';
import { frase } from './idioma.js';
import { REAL_MAP_DATA } from './mapas-reales.js';
import { RIVERS } from './rios.js';

const loading = new Map();

/** Por qué no se ha podido bajar el mapa ('' si el fallo es otra cosa). */
export function motivoFallo(err) {
  return err instanceof FalloMapa ? err.motivo : '';
}

/** ¿Están ya los datos del mapa real `id` (o no hace falta bajarlos)? */
export function mapReady(id = 'mundo') {
  const files = typeof window !== 'undefined' ? window.__TRINCHERA_MAPAS : null;
  return !files || !files[id] || !!REAL_MAP_DATA[id]?.rle;
}

/** Se cumple cuando REAL_MAP_DATA tiene el mapa `id` (descargándolo si hace falta). */
export function loadMapData(id = 'mundo', { silencio = SILENCIO_MS } = {}) {
  if (mapReady(id)) return Promise.resolve();
  let p = loading.get(id);
  if (!p) {
    p = bajar(id, window.__TRINCHERA_MAPAS[id], silencio)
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
    lento: frase('mapa.fallo.lento'),
    red: frase('mapa.fallo.red'),
    version: frase('mapa.fallo.version'),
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
      avisar(frase('mapa.insistiendo'));
      await new Promise((ok) => setTimeout(ok, pausa * intento));
    }
  }
}
