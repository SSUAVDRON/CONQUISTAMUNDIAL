// La señal de conexión de cada jugador: tres barras, como en el móvil. Se mide
// con lo que tarda en volver del servidor el eco de los propios latidos
// (PeerChannel, net.js), viaja con la presencia (`red`: 3 buena, 2 justa, 1
// mala) y se ve en la sala y en la partida. No cambia nada del juego.
import { frase } from './idioma.js';

/** Hasta cuánto (ms, ida y vuelta) es buena, y hasta cuánto justa: con más, se nota en cada orden. */
const BUENA_MS = 300;
const JUSTA_MS = 700;

/** Señal de las últimas medidas (ms de ida y vuelta; Infinity: no volvió): 3, 2, 1, o null si aún son pocas. */
export function nivelDe(medidas) {
  if (medidas.length < 2) return null;
  const perdidas = medidas.filter((ms) => ms === Infinity).length;
  const ms = mediana(medidas);
  if (ms > JUSTA_MS || perdidas > 1) return 1;
  return ms > BUENA_MS || perdidas ? 2 : 3;
}

/** La medida de en medio: un tirón suelto no cambia la señal. */
export const mediana = (medidas) => [...medidas].sort((a, b) => a - b)[(medidas.length - 1) >> 1];

/** Lo que dice otro de su señal: 3, 2, 1, o null si no lo dice (o dice algo raro). */
export const nivelValido = (v) => (v === 1 || v === 2 || v === 3 ? v : null);

/** Cada estado: barras encendidas, y si es para fijarse. De peor a mejor. */
export const SENALES = {
  cortada: { barras: 0, ojo: true, texto: () => frase('senal.cortada') },
  fondo: { barras: 0, ojo: true, texto: () => frase('senal.fondo') },
  mala: { barras: 1, ojo: true, texto: () => frase('senal.mala') },
  justa: { barras: 2, ojo: false, texto: () => frase('senal.justa') },
  buena: { barras: 3, ojo: false, texto: () => frase('senal.buena') },
  fuera: { barras: 0, ojo: false, texto: () => frase('senal.fuera') },
};
const ORDEN = Object.keys(SENALES);
export const SENAL_DE_NIVEL = { 3: 'buena', 2: 'justa', 1: 'mala' };

/** La peor de varias (dos que llevan la misma nación): quien se fue solo cuenta si no queda nadie, y '' es que no se sabe. */
export const peorSenal = (lista) => lista.filter(Boolean).sort((a, b) => ORDEN.indexOf(a) - ORDEN.indexOf(b))[0] || '';

const BARRAS = ['M1 8h3.4v5H1z', 'M6 4.5h3.4V13H6z', 'M11 1h3.4v12H11z'];

/** El dibujo: tres barras (con su texto, para quien no las ve; `mudo`: el texto ya está al lado). */
export function barrasDe(senal, { mudo = false } = {}) {
  const s = SENALES[senal];
  if (!s) return '';
  const que = mudo ? 'aria-hidden="true"' : `role="img" aria-label="${s.texto()}"`;
  const barras = BARRAS.map((d, k) => `<path d="${d}"${k < s.barras ? ' class="si"' : ''}/>`).join('');
  return `<svg class="senal s-${senal}" viewBox="0 0 16 14" ${que}>${barras}${s.barras ? '' : '<path class="aspa" d="M1.5 1l4.5 4.5M6 1L1.5 5.5"/>'}</svg>`;
}
