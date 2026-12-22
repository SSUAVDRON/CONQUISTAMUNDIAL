// Trabajador en segundo plano: calcula el mapa de una partida y lo pinta en
// otro núcleo del procesador, para que la página no se quede parada (eran
// varios segundos en un ordenador y más de diez en un móvil). Hace las mismas
// cuentas que la página (map.js y terreno.js), así que el resultado es
// idéntico; quien lo encarga y lo recoge es taller.js.
//
// En la web va en su propio archivo (taller-<huella>.js, ver
// herramientas/empaquetar.js) con solo los módulos que usa.
import { SILENCIO_MS, bajar } from './descarga.js';
import { GameMap, generateMap, realMapSteps } from './map.js';
import { REAL_MAP_DATA } from './mapas-reales.js';
import { RIVERS } from './rios.js';
import { soilKinds } from './suelo.js';
import { terrainPixelSteps } from './terreno.js';

/** Cada cuánto da señales de vida (ms). */
const LATIDO_MS = 200;
/** Parte del trabajo que es calcular el mapa (el resto, pintarlo): si lo hace uno solo, y si solo pinta. */
const PARTE_MAPA = 0.4;
const PARTE_MAPA_SI_PINTA = 0.15;
/** Lo que el dibujo no necesita: se traspasa sin copiar aunque luego haya que pintar. */
const SOLO_PARTIDA = ['shade', 'landBody', 'waterBody', 'waterOpen', 'landTiles', 'coastal', 'coastTiles'];

/**
 * Hace el `pedido` y va mandando con `enviar(mensaje, traspaso)`:
 *  - { tipo: 'late', f }: sigue vivo y lleva `f` (0-1);
 *  - { tipo: 'mapa', campos, countries }: el mapa (GameMap.from lo rehace);
 *  - { tipo: 'suelo', soil, soilKind }: el suelo de cada casilla;
 *  - { tipo: 'dibujo', pixels, scale }: los píxeles de su dibujo.
 * El pedido: { real, datos, rios } (un mapa real y lo que se bajó de él),
 * { al_azar: { w, h, seed } } o { campos } (el mapa ya está: solo pintarlo).
 * Con `parte` ('mapa' o 'dibujo'; mapas reales), solo esa mitad: la otra la
 * hace a la vez otro trabajador.
 */
export function trabaja(pedido, enviar, ahora = () => performance.now()) {
  let ultimo = ahora();
  const late = (f) => {
    const t = ahora();
    if (t - ultimo < LATIDO_MS) return;
    ultimo = t;
    enviar({ tipo: 'late', f });
  };
  const { parte } = pedido;
  let map;
  let desde = 0; // por dónde va la cuenta al empezar a pintar
  if (pedido.campos) map = GameMap.from(pedido.campos);
  else {
    let countries = null;
    desde = parte === 'mapa' ? 1 : parte === 'dibujo' ? PARTE_MAPA_SI_PINTA : PARTE_MAPA;
    if (pedido.real) {
      REAL_MAP_DATA[pedido.real] = pedido.datos;
      RIVERS[pedido.real] = pedido.rios;
      const pasos = realMapSteps(pedido.real, { soloDibujo: parte === 'dibujo' });
      let paso = pasos.next();
      for (; !paso.done; paso = pasos.next()) late(paso.value * desde);
      ({ map, countries } = paso.value);
    } else {
      const { w, h, seed } = pedido.al_azar;
      map = generateMap(w, h, seed, (f) => late(f * desde));
    }
    if (parte !== 'dibujo') {
      const traspaso = parte === 'mapa' ? [...SOLO_PARTIDA, 'terrain', 'river'] : SOLO_PARTIDA;
      enviar({ tipo: 'mapa', campos: { ...map }, countries }, traspaso.map((k) => map[k].buffer));
    }
  }
  if (parte === 'mapa') return;
  const pasos = terrainPixelSteps(map);
  let paso = pasos.next();
  let conSuelo = false;
  for (let f = 0; !paso.done; paso = pasos.next()) {
    if (paso.value > f) f = paso.value;
    late(desde + f * (1 - desde));
    if (map.soil && !conSuelo) {
      // Con el mapa y el suelo ya se puede crear la partida: que no espere al dibujo
      conSuelo = true;
      const soilKind = soilKinds(map);
      enviar({ tipo: 'suelo', soil: map.soil, soilKind }, [soilKind.buffer]);
    }
  }
  const { pixels, scale } = paso.value;
  enviar({ tipo: 'dibujo', pixels, scale }, [pixels.buffer]);
}

/**
 * Atiende un encargo de principio a fin; si algo falla, lo dice: { tipo:
 * 'fallo', motivo, red } (`red`: no se ha podido bajar el mapa). Los datos de
 * un mapa real pueden venir en el pedido, o bien:
 *  - `url`: los baja él (y, con `pasa`, un puerto, se los da al compañero);
 *  - `espera`: un puerto por el que le llegarán del compañero.
 */
export async function atiende(pedido, enviar) {
  const { url, pasa, espera, ...encargo } = pedido;
  enviar({ tipo: 'late', f: 0 });
  // Mientras llega el mapa también da señales de vida
  const pulso = setInterval(() => enviar({ tipo: 'late', f: 0 }), 1000);
  try {
    if (url || espera) {
      const m = url
        ? await bajar(pedido.real, url).then(({ rivers, ...datos }) => ({ datos, rios: rivers }), (err) => ({ mal: String(err.message) }))
        : await new Promise((ok) => {
            const harto = setTimeout(ok, SILENCIO_MS * 5, { mal: 'companero-mudo' });
            espera.onmessage = (e) => {
              clearTimeout(harto);
              ok(e.data);
            };
          });
      pasa?.postMessage(m);
      if (m.mal) return enviar({ tipo: 'fallo', motivo: m.mal, red: true });
      Object.assign(encargo, m);
    }
    clearInterval(pulso);
    trabaja(encargo, enviar);
  } catch (err) {
    enviar({ tipo: 'fallo', motivo: String((err && err.message) || err) });
  } finally {
    clearInterval(pulso);
  }
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data }) => atiende(data, (m, traspaso = []) => self.postMessage(m, traspaso));
}
