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

/** ¿Están ya los datos del mapa real `id` (o no hace falta bajarlos)? */
export function mapReady(id = 'mundo') {
  const files = typeof window !== 'undefined' ? window.__TRINCHERA_MAPAS : null;
  return !files || !files[id] || !!REAL_MAP_DATA[id]?.rle;
}

/** Se cumple cuando REAL_MAP_DATA tiene el mapa `id` (descargándolo si hace falta). */
export function loadMapData(id = 'mundo') {
  if (mapReady(id)) return Promise.resolve();
  let p = loading.get(id);
  if (!p) {
    p = fetch(window.__TRINCHERA_MAPAS[id])
      .then((res) => {
        if (!res.ok) throw new Error(`mapa ${id}: HTTP ${res.status}`);
        return res.json();
      })
      .then(({ rivers, ...heavy }) => {
        // Lo ligero (nombre, tamaño, países) ya estaba; llega el terreno, el relieve y los ríos
        Object.assign(REAL_MAP_DATA[id], heavy);
        if (rivers) RIVERS[id] = rivers;
      })
      .catch((err) => {
        loading.delete(id); // se puede reintentar
        throw err;
      });
    loading.set(id, p);
  }
  return p;
}
