// Música de fondo medieval y bélica, compuesta y sintetizada con Web Audio (sin
// ficheros). Instrumentos:
// - laúd: cuerda pulsada de verdad (algoritmo de Karplus-Strong, calculado una
//   vez por registro y transportado);
// - cuerno de guerra (metal con el filtro que se abre al soplar y vibrato);
// - flauta (con soplo), coro de voces graves («ah», con formantes);
// - bordón de zanfona (re y la sostenidos, siempre de fondo);
// - tambores de guerra, tamboril, caja con redoble y gong.
// La música va en re menor (eólico, dórico y la cadencia andaluza) y tiene
// tres ambientes que se cruzan en el compás siguiente:
//   menú   → procesión majestuosa (laúd, cuerno con el tema, tambores lentos);
//   calma  → laúd y flauta, tambor como un latido;
//   guerra → más rápida: tambores de batalla, ostinato grave al galope,
//            coro y llamadas de cuerno.
// Competitivo tiene su propia banda sonora, más épica y con orquesta (cuerdas
// con arco y en «spiccato», timbales afinados, metales a octavas, platillos y
// campana), sobre el mismo re menor y con el mismo salto de quinta (re–la–re)
// con el que se abre su portón:
//   liga   → la página de Competitivo: marcha heroica que respira y vuelve;
//   duelo  → clasificatoria en calma: cuerdas graves que laten, coro y cuerno;
//   gesta  → clasificatoria en guerra: galope de cuerdas, timbales y metales.
// Cada frase (4 compases) elige progresión y arreglo, así que no suena igual
// dos veces seguidas. Cada compás se renderiza aparte, unos segundos antes de
// sonar (ver Musica): un tirón del juego no la corta.
// Solo escucha: no toca nada de la simulación.

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'D4', 'Bb3', 'C#5' → número MIDI (C4 = 60). */
export function midi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
}
export const mtof = (n) => 440 * 2 ** ((n - 69) / 12);

/** Notas de cada acorde (clases de altura) con su fundamental. */
const CHORD = {
  Dm: ['D', 'F', 'A'],
  C: ['C', 'E', 'G'],
  Bb: ['Bb', 'D', 'F'],
  A: ['A', 'C#', 'E'],
  F: ['F', 'A', 'C'],
  G: ['G', 'B', 'D'],
  Gm: ['G', 'Bb', 'D'],
};
const pc = (n) => (midi(`${n}4`) % 12 + 12) % 12;

/**
 * Progresiones (un acorde por compás) con sus melodías: por compás, notas
 * [paso de semicorchea, nota, duración en pasos].
 */
const PROGS = {
  // Cadencia andaluza: re menor, do, si bemol, la
  andaluza: {
    chords: ['Dm', 'C', 'Bb', 'A'],
    horn: [
      [[0, 'D4', 3], [3, 'E4', 1], [4, 'F4', 4], [8, 'A4', 6], [14, 'G4', 2]],
      [[0, 'G4', 3], [3, 'F4', 1], [4, 'E4', 4], [8, 'C4', 4], [12, 'E4', 4]],
      [[0, 'F4', 3], [3, 'E4', 1], [4, 'D4', 4], [8, 'F4', 4], [12, 'Bb4', 4]],
      [[0, 'A4', 8], [8, 'E4', 4], [12, 'C#4', 4]],
    ],
    flute: [
      [[0, 'A5', 6], [6, 'F5', 2], [8, 'E5', 4], [12, 'D5', 4]],
      [[0, 'E5', 6], [6, 'G5', 2], [8, 'E5', 4], [12, 'C5', 4]],
      [[0, 'D5', 6], [6, 'F5', 2], [8, 'D5', 4], [12, 'Bb4', 4]],
      [[0, 'C#5', 8], [8, 'E5', 4], [12, 'A4', 4]],
    ],
  },
  // Eólica: re menor, fa, do, re menor
  eolia: {
    chords: ['Dm', 'F', 'C', 'Dm'],
    horn: [
      [[0, 'A4', 4], [4, 'A4', 2], [6, 'G4', 2], [8, 'F4', 4], [12, 'D4', 4]],
      [[0, 'C5', 6], [6, 'A4', 2], [8, 'F4', 8]],
      [[0, 'G4', 4], [4, 'E4', 2], [6, 'F4', 2], [8, 'G4', 4], [12, 'E4', 4]],
      [[0, 'D4', 12]],
    ],
    flute: [
      [[0, 'D5', 2], [2, 'E5', 2], [4, 'F5', 4], [8, 'A5', 8]],
      [[0, 'A5', 4], [4, 'G5', 2], [6, 'F5', 2], [8, 'C5', 8]],
      [[0, 'E5', 2], [2, 'F5', 2], [4, 'G5', 4], [8, 'E5', 4], [12, 'C5', 4]],
      [[0, 'D5', 12]],
    ],
  },
  // Dórica: re menor, sol mayor (la sexta alta), re menor, do
  dorica: {
    chords: ['Dm', 'G', 'Dm', 'C'],
    flute: [
      [[0, 'D5', 4], [4, 'F5', 4], [8, 'E5', 2], [10, 'D5', 2], [12, 'A4', 4]],
      [[0, 'B4', 4], [4, 'D5', 4], [8, 'G5', 6], [14, 'F5', 2]],
      [[0, 'E5', 4], [4, 'D5', 2], [6, 'C5', 2], [8, 'D5', 4], [12, 'F5', 4]],
      [[0, 'E5', 4], [4, 'G5', 4], [8, 'E5', 4], [12, 'C5', 4]],
    ],
  },
  // Batalla: re menor, si bemol, do, re menor (llamadas de cuerno)
  batalla: {
    chords: ['Dm', 'Bb', 'C', 'Dm'],
    horn: [
      [[0, 'D4', 2], [2, 'D4', 1], [3, 'D4', 1], [4, 'A4', 6], [10, 'G4', 2], [12, 'F4', 2], [14, 'E4', 2]],
      [[0, 'F4', 4], [4, 'D4', 4], [8, 'F4', 4], [12, 'D4', 4]],
      [[0, 'E4', 2], [2, 'E4', 1], [3, 'E4', 1], [4, 'G4', 6], [10, 'F4', 2], [12, 'E4', 2], [14, 'C4', 2]],
      [[0, 'D4', 4], [4, 'A3', 4], [8, 'D4', 8]],
    ],
  },
  // --- Competitivo ---
  // Gloria: re menor, si bemol, fa, do. El tema: la quinta que sube a la octava
  // (re–la–re, la llamada del portón) y baja por grados hasta la semicadencia
  gloria: {
    chords: ['Dm', 'Bb', 'F', 'C'],
    horn: [
      [[0, 'D4', 4], [4, 'A4', 4], [8, 'D5', 6], [14, 'C5', 2]],
      [[0, 'Bb4', 6], [6, 'A4', 2], [8, 'F4', 4], [12, 'D5', 4]],
      [[0, 'C5', 6], [6, 'A4', 2], [8, 'F4', 4], [12, 'A4', 4]],
      [[0, 'G4', 4], [4, 'C5', 4], [8, 'E5', 6], [14, 'C5', 2]],
    ],
    flute: [
      [[0, 'F5', 6], [6, 'E5', 2], [8, 'D5', 4], [12, 'A5', 4]],
      [[0, 'F5', 8], [8, 'D5', 4], [12, 'F5', 4]],
      [[0, 'A5', 6], [6, 'G5', 2], [8, 'F5', 4], [12, 'C5', 4]],
      [[0, 'E5', 8], [8, 'G5', 8]],
    ],
  },
  // Juramento: re menor, si bemol, sol menor, la (la dominante pide volver a empezar)
  juramento: {
    chords: ['Dm', 'Bb', 'Gm', 'A'],
    horn: [
      [[0, 'A4', 6], [6, 'D5', 2], [8, 'F5', 4], [12, 'E5', 2], [14, 'D5', 2]],
      [[0, 'D5', 8], [8, 'Bb4', 4], [12, 'D5', 4]],
      [[0, 'Bb4', 6], [6, 'A4', 2], [8, 'G4', 4], [12, 'Bb4', 4]],
      [[0, 'A4', 4], [4, 'C#5', 4], [8, 'E5', 8]],
    ],
    flute: [
      [[0, 'D5', 4], [4, 'F5', 4], [8, 'A5', 8]],
      [[0, 'Bb5', 6], [6, 'A5', 2], [8, 'F5', 8]],
      [[0, 'G5', 4], [4, 'Bb5', 4], [8, 'D5', 8]],
      [[0, 'E5', 8], [8, 'C#5', 4], [12, 'E5', 4]],
    ],
  },
  // Carga: re menor, fa, sol menor, la (notas repetidas, como una orden)
  carga: {
    chords: ['Dm', 'F', 'Gm', 'A'],
    horn: [
      [[0, 'D5', 3], [3, 'D5', 1], [4, 'D5', 4], [8, 'A4', 4], [12, 'F4', 2], [14, 'A4', 2]],
      [[0, 'C5', 3], [3, 'C5', 1], [4, 'C5', 4], [8, 'A4', 4], [12, 'F4', 4]],
      [[0, 'Bb4', 3], [3, 'Bb4', 1], [4, 'Bb4', 4], [8, 'D5', 4], [12, 'G4', 4]],
      [[0, 'A4', 6], [6, 'C#5', 2], [8, 'E5', 4], [12, 'C#5', 2], [14, 'E5', 2]],
    ],
  },
  // Asedio: re menor dos veces, si bemol, la (tensión que vuelve a empezar)
  asedio: {
    chords: ['Dm', 'Dm', 'Bb', 'A'],
    horn: [
      [[0, 'A4', 4], [4, 'F4', 2], [6, 'A4', 2], [8, 'D5', 8]],
      [[0, 'C5', 4], [4, 'A4', 2], [6, 'F4', 2], [8, 'A4', 8]],
      [[0, 'Bb4', 4], [4, 'A4', 2], [6, 'G4', 2], [8, 'F4', 8]],
      [[0, 'E4', 4], [4, 'C#4', 4], [8, 'A3', 8]],
    ],
  },
};

/** Ritmos de percusión por compás (16 semicorcheas): [paso, intensidad]. */
const DRUMS = {
  procesion: { grande: [[0, 0.8], [8, 0.7]], tambor: [[4, 0.45], [12, 0.45], [14, 0.25]], caja: [[6, 0.15], [10, 0.15]], redoble: 0.5 },
  latido: { grande: [[0, 0.5], [3, 0.3]], tambor: [[8, 0.25]], caja: [], redoble: 0 },
  guerra: {
    grande: [[0, 1], [3, 0.6], [6, 0.7], [8, 1], [10, 0.55], [11, 0.7]],
    tambor: [[4, 0.7], [12, 0.7]],
    caja: [[2, 0.2], [4, 0.65], [7, 0.2], [9, 0.2], [12, 0.65], [14, 0.25], [15, 0.3]],
    redoble: 0.8,
    gong: true,
  },
};

// Marcha de Competitivo: bombo en los tiempos fuertes y caja de desfile
DRUMS.marcha = {
  grande: [[0, 0.9], [8, 0.75], [14, 0.4]],
  tambor: [[4, 0.5], [12, 0.5]],
  caja: [[0, 0.3], [3, 0.2], [4, 0.5], [6, 0.2], [7, 0.22], [8, 0.3], [11, 0.2], [12, 0.5], [14, 0.25], [15, 0.3]],
  redoble: 0.7,
};

/** Timbales afinados por compás: [paso, 'r' fundamental o 'f' quinta, intensidad]. */
const TIMPANI = {
  paso: [[0, 'r', 0.8], [8, 'f', 0.5]],
  latido: [[0, 'r', 0.6], [3, 'r', 0.32], [10, 'f', 0.3]],
  marcha: [[0, 'r', 0.9], [6, 'r', 0.45], [8, 'f', 0.7], [12, 'r', 0.55], [14, 'f', 0.5]],
  carga: [[0, 'r', 1], [3, 'r', 0.5], [6, 'f', 0.6], [8, 'r', 0.9], [11, 'r', 0.5], [12, 'f', 0.7], [14, 'f', 0.55], [15, 'r', 0.6]],
};

/** Acentos 3+3+2 del ostinato de cuerdas (dos veces por compás). */
const ACENTOS = [0, 3, 6, 8, 11, 14];

const MOODS = {
  menu: {
    bpm: 84,
    progs: ['andaluza', 'eolia'],
    drone: 1,
    arrange: (p) => ({ lute: 'arpegio', choir: p % 4 !== 1 ? 'quinta' : null, drums: p % 4 === 0 ? null : 'procesion', melody: p % 2 === 1 ? 'horn' : p % 4 === 2 ? 'flute' : null }),
  },
  calma: {
    bpm: 76,
    progs: ['eolia', 'dorica', 'andaluza'],
    drone: 1.1,
    arrange: (p) => ({ lute: p % 3 === 2 ? 'arpegio' : 'suelto', choir: p % 2 === 0 ? 'triada' : null, drums: p % 3 === 0 ? null : 'latido', melody: p % 2 === 1 ? 'flute' : null }),
  },
  guerra: {
    bpm: 100,
    progs: ['batalla', 'asedio'],
    drone: 0.7,
    war: true,
    start: 0,
    arrange: (p) => ({ lute: null, bass: true, choir: 'quinta', drums: 'guerra', melody: p % 2 === 0 ? 'horn' : null }),
  },
  // --- Competitivo ---
  // La página: frases de cuatro en cuatro. Respiro (cuerdas y coro), el tema en
  // un cuerno solo mientras crece la caja, y dos frases con toda la orquesta.
  // Se entra por la tercera: lo primero que se oye es el tema entero.
  liga: {
    bpm: 92,
    progs: ['gloria', 'juramento'],
    drone: 0.75,
    start: 2,
    arrange: (p) =>
      [
        { strings: 'ostinato', level: 0.62, pad: true, choir: 'triada', timpani: 'paso', melody: 'flute', swell: true },
        { strings: 'ostinato', level: 0.76, low: true, choir: 'quinta', timpani: 'paso', drums: 'procesion', melody: 'horn', roll: true, swell: true },
        { strings: 'ostinato', level: 0.86, low: true, pad: true, choir: 'pleno', timpani: 'marcha', drums: 'marcha', melody: 'brass', crash: true, bell: true, roll: true },
        { strings: 'ostinato', level: 0.86, low: true, pad: true, choir: 'pleno', timpani: 'marcha', drums: 'marcha', melody: 'brass', crash: true, roll: true },
      ][p % 4],
  },
  // Clasificatoria en calma: las cuerdas graves laten bajo el laúd; coro y cuerno lejanos
  duelo: {
    bpm: 80,
    progs: ['eolia', 'juramento', 'andaluza'],
    drone: 1,
    rest: true,
    arrange: (p) => ({
      strings: 'pulso',
      level: 0.9,
      lute: p % 2 === 0 ? 'suelto' : null,
      pad: p % 2 === 1,
      choir: p % 2 === 0 ? 'quinta' : null,
      timpani: p % 4 === 0 ? null : 'latido',
      melody: p % 4 === 1 ? 'horn' : p % 4 === 3 ? 'flute' : p % 4 === 2 ? 'cuerdas' : null,
    }),
  },
  // Clasificatoria en guerra: galope de cuerdas, timbales y el tema en los metales;
  // en las frases impares contestan las cuerdas agudas
  gesta: {
    bpm: 108,
    progs: ['carga', 'batalla', 'asedio'],
    drone: 0.6,
    war: true,
    start: 0,
    arrange: (p) => ({
      strings: 'galope',
      level: 0.88,
      bass: true,
      low: p % 2 === 0,
      choir: p % 2 === 0 ? 'pleno' : 'quinta',
      drums: 'guerra',
      timpani: 'carga',
      melody: p % 2 === 0 ? 'brass' : 'cuerdas',
      crash: p % 2 === 0,
      roll: true,
      swell: p % 2 === 1,
    }),
  },
};
MOODS.calma.rest = true;

/** ¿Existe ese ambiente? */
export const isMood = (m) => Object.prototype.hasOwnProperty.call(MOODS, m);

// ------------------------------------------------------------ instrumentos

/** Cuerdas pulsadas ya calculadas, por frecuencia de muestreo y registro (sirven a cualquier contexto). */
const KS = new Map();
/** Golpes de arco y timbales ya calculados, igual (ver _spicBuffer y _timpBuffer). */
const SPIC = new Map();
const TIMP = new Map();
/**
 * Tambores de la música ya renderizados: tres versiones de cada golpe (para que
 * un redoble no suene a máquina), por frecuencia de muestreo. Un golpe pasa de
 * media docena de nodos con filtros que se mueven a una fuente y una ganancia:
 * la percusión era lo que más costaba de cada compás. [segundos, parte al eco]
 */
const KIT = new Map();
const KIT_KINDS = { grande: [0.66, 0.16], tambor: [0.22, 0.1], caja: [0.18, 0.08] };
const KIT_VARIANTS = 3;
let kitBusy = false;

/** Renderiza los tambores una vez, sin pantalla y de uno en uno; hasta que estén, suenan sintetizados al momento. */
function bakeKit(sr, noise) {
  const OAC = offlineCtor();
  if (kitBusy || !OAC || !noise || KIT.has(`${sr}:listo`)) return;
  kitBusy = true;
  const jobs = [];
  for (const [kind, [secs]] of Object.entries(KIT_KINDS)) for (let v = 0; v < KIT_VARIANTS; v++) jobs.push([kind, v, secs]);
  const next = () => {
    const job = jobs.shift();
    if (!job) {
      KIT.set(`${sr}:listo`, true);
      kitBusy = false;
      return;
    }
    const [kind, v, secs] = job;
    try {
      const off = new OAC(1, Math.ceil(secs * sr), sr);
      new Instrumentos(off, null, noise).drum(off.destination, 0.001, kind, 1);
      renderOffline(off).then(
        (buf) => {
          KIT.set(`${sr}:${kind}:${v}`, buf);
          next();
        },
        () => {
          kitBusy = false;
        },
      );
    } catch {
      kitBusy = false;
    }
  };
  next();
}

/** ¿Se pueden pre-renderizar sonidos (OfflineAudioContext con promesa o con evento)? */
export function offlineCtor() {
  if (typeof window === 'undefined') return null;
  return window.OfflineAudioContext || window.webkitOfflineAudioContext || null;
}

/** Renderiza un contexto sin pantalla y devuelve el AudioBuffer (vale para la versión antigua de Safari). */
export function renderOffline(off) {
  return new Promise((resolve, reject) => {
    let done = false;
    off.oncomplete = (e) => {
      if (!done) {
        done = true;
        resolve(e.renderedBuffer);
      }
    };
    try {
      const p = off.startRendering();
      if (p && typeof p.then === 'function') {
        p.then(
          (b) => {
            if (!done) {
              done = true;
              resolve(b);
            }
          },
          (err) => {
            if (!done) {
              done = true;
              reject(err);
            }
          },
        );
      }
    } catch (err) {
      done = true;
      reject(err);
    }
  });
}

/** Paneo estéreo (si el navegador no lo tiene, una ganancia sin más). */
export function panner(ctx, pan) {
  if (pan && typeof ctx.createStereoPanner === 'function') {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    return p;
  }
  return ctx.createGain();
}

/**
 * Instrumentos sintetizados, compartidos por la música y los efectos. Cada
 * nota crea sus nodos y los suelta al terminar. Valen igual en el contexto
 * de audio de verdad que en uno sin pantalla (para pre-renderizar): `end`
 * guarda el último momento en que algo suena.
 */
export class Instrumentos {
  constructor(ctx, reverb, noise) {
    this.ctx = ctx;
    this.reverb = reverb;
    this.noise = noise;
    this.end = 0;
  }

  _send(node, amount) {
    if (!amount || !this.reverb) return;
    const s = this.ctx.createGain();
    s.gain.value = amount;
    node.connect(s).connect(this.reverb);
  }

  /** Programa el final de una fuente y apunta hasta cuándo suena algo. */
  _stop(node, t) {
    node.stop(t);
    if (t > this.end) this.end = t;
  }

  /** Cuerda pulsada (Karplus-Strong) para la nota MIDI `base`, una sola vez por frecuencia de muestreo. */
  _ksBuffer(base) {
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const key = `${sr}:${base}`;
    let e = KS.get(key);
    if (e) return e;
    const seconds = 2.6;
    const n = Math.floor(sr * seconds);
    const N = Math.max(2, Math.round(sr / mtof(base) - 0.5));
    const buf = ctx.createBuffer(1, n, sr);
    const d = buf.getChannelData(0);
    const ring = new Float32Array(N);
    // Excitación: ruido suavizado (pulsar con la yema, no con púa de metal)
    let lp = 0;
    for (let i = 0; i < N; i++) {
      lp = lp * 0.45 + (Math.random() * 2 - 1) * 0.55;
      ring[i] = lp;
    }
    let idx = 0;
    let peak = 0;
    for (let i = 0; i < n; i++) {
      const cur = ring[idx];
      const nxt = ring[idx + 1 === N ? 0 : idx + 1];
      ring[idx] = 0.4985 * (cur + nxt);
      d[i] = cur;
      if (Math.abs(cur) > peak) peak = Math.abs(cur);
      idx = idx + 1 === N ? 0 : idx + 1;
    }
    const k = peak > 0 ? 0.9 / peak : 1;
    for (let i = 0; i < n; i++) d[i] *= k;
    // Sin chasquido al principio: entrada de 1,5 ms
    const ramp = Math.min(n, Math.floor(sr * 0.0015));
    for (let i = 0; i < ramp; i++) d[i] *= i / ramp;
    e = { buf, f: sr / (N + 0.5) };
    KS.set(key, e);
    return e;
  }

  /** Laúd / arpa: nota MIDI `m`. */
  pluck(dest, t, m, vol, { rev = 0.25, dur = 2.2, bright = 2600 } = {}) {
    const ctx = this.ctx;
    const base = [45, 50, 57, 62, 69, 74, 81].reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a));
    const { buf, f } = this._ksBuffer(base);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = mtof(m) / f;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = bright;
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(vol, t);
    g.gain.setTargetAtTime(0, t + dur - 0.35, 0.1);
    src.connect(lpf).connect(g);
    g.connect(dest);
    this._send(g, rev);
    src.start(t);
    this._stop(src, t + dur);
  }

  /** Cuerno de guerra: metal con el filtro que se abre al soplar y vibrato si dura. */
  horn(dest, t, m, dur, vol, { rev = 0.35, bright = 1, sub = 0 } = {}) {
    const ctx = this.ctx;
    const f = mtof(m);
    const end = t + dur;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.Q.value = 1.4;
    lpf.frequency.setValueAtTime(f * 1.1, t);
    lpf.frequency.linearRampToValueAtTime(f * 6 * bright, t + 0.07);
    lpf.frequency.setTargetAtTime(f * 3.6 * bright, t + 0.08, 0.18);
    lpf.frequency.setTargetAtTime(f * 1.2, end - 0.05, 0.06);
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.045);
    g.gain.setTargetAtTime(vol * 0.82, t + 0.06, 0.12);
    g.gain.setTargetAtTime(0, end - 0.04, 0.07);
    lpf.connect(g);
    g.connect(dest);
    this._send(g, rev);
    const oscs = [];
    // `sub`: otro metal una octava por debajo, por el mismo filtro (metales a octavas)
    const voices = [['sawtooth', -5, 0.55, 1], ['sawtooth', 6, 0.55, 1], ['triangle', 0, 0.9, 1]];
    if (sub) voices.push(['sawtooth', 3, sub, 0.5]);
    for (const [type, det, lvl, mul] of voices) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f * mul * 0.985, t);
      o.frequency.exponentialRampToValueAtTime(f * mul, t + 0.06);
      o.detune.value = det;
      const og = ctx.createGain();
      og.gain.value = lvl;
      o.connect(og).connect(lpf);
      oscs.push(o);
    }
    if (dur > 0.45) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5.2;
      const depth = ctx.createGain();
      depth.gain.setValueAtTime(0, t);
      depth.gain.setValueAtTime(0, t + 0.25);
      depth.gain.linearRampToValueAtTime(9, t + 0.55); // centésimas de semitono
      lfo.connect(depth);
      for (const o of oscs) depth.connect(o.detune);
      oscs.push(lfo);
    }
    for (const o of oscs) {
      o.start(t);
      this._stop(o, end + 0.4);
    }
  }

  /**
   * Cuerno suave (sin el metal áspero del cuerno de guerra): triángulo y su
   * octava grave, filtro cerrado y entrada lenta. Para avisos que se repiten.
   */
  softHorn(dest, t, m, dur, vol, { rev = 0.4 } = {}) {
    const ctx = this.ctx;
    const f = mtof(m);
    const end = t + dur;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.Q.value = 0.7;
    lpf.frequency.setValueAtTime(f * 1.5, t);
    lpf.frequency.linearRampToValueAtTime(f * 3, t + 0.12);
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.09);
    g.gain.setTargetAtTime(vol * 0.8, t + 0.12, 0.2);
    g.gain.setTargetAtTime(0, end - 0.06, 0.1);
    lpf.connect(g);
    g.connect(dest);
    this._send(g, rev);
    const nodes = [];
    for (const [type, mul, lvl] of [['triangle', 1, 1], ['sine', 0.5, 0.6], ['sine', 2, 0.12]]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f * mul * 0.99, t);
      o.frequency.exponentialRampToValueAtTime(f * mul, t + 0.08);
      const og = ctx.createGain();
      og.gain.value = lvl;
      o.connect(og).connect(lpf);
      nodes.push(o);
    }
    for (const o of nodes) {
      o.start(t);
      this._stop(o, end + 0.5);
    }
  }

  /** Flauta de madera con algo de soplo. */
  flute(dest, t, m, dur, vol, { rev = 0.45 } = {}) {
    const ctx = this.ctx;
    const f = mtof(m);
    const end = t + dur;
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.07);
    g.gain.setTargetAtTime(vol * 0.85, t + 0.1, 0.3);
    g.gain.setTargetAtTime(0, end - 0.05, 0.08);
    g.connect(dest);
    this._send(g, rev);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.4;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.setValueAtTime(0, t + 0.18);
    depth.gain.linearRampToValueAtTime(11, t + 0.45);
    lfo.connect(depth);
    const nodes = [lfo];
    for (const [type, lvl, mul] of [['sine', 1, 1], ['triangle', 0.22, 1], ['sine', 0.12, 2]]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mul;
      depth.connect(o.detune);
      const og = ctx.createGain();
      og.gain.value = lvl;
      o.connect(og).connect(g);
      nodes.push(o);
    }
    // Soplo: ruido en banda alrededor del segundo armónico, sobre todo al empezar
    if (this.noise) {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f * 2;
      bp.Q.value = 1.6;
      const ng = ctx.createGain();
      ng.gain.value = 0;
      ng.gain.setValueAtTime(0, t);
      ng.gain.linearRampToValueAtTime(0.5, t + 0.03);
      ng.gain.setTargetAtTime(0.12, t + 0.05, 0.08);
      ng.gain.setTargetAtTime(0, end - 0.05, 0.06);
      src.connect(bp).connect(ng).connect(g);
      src.start(t, Math.random() * 1.2);
      this._stop(src, end + 0.3);
    }
    for (const o of nodes) {
      o.start(t);
      this._stop(o, end + 0.3);
    }
  }

  /** Coro de voces graves cantando «ah» (formantes); `ms`: notas MIDI a la vez. */
  choir(dest, t, ms, dur, vol, { rev = 0.55, attack = 0.7 } = {}) {
    const ctx = this.ctx;
    const end = t + dur;
    const sum = ctx.createGain();
    sum.gain.value = 1 / Math.sqrt(ms.length * 3);
    const out = ctx.createGain();
    out.gain.value = 0;
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(vol, t + attack);
    out.gain.setValueAtTime(vol, Math.max(t + attack, end - 0.2));
    out.gain.setTargetAtTime(0, Math.max(t + attack, end - 0.2), 0.35);
    out.connect(dest);
    this._send(out, rev);
    for (const [fq, q, lvl] of [[730, 6, 1], [1100, 7, 0.55], [2500, 8, 0.18]]) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = fq;
      bp.Q.value = q;
      const fg = ctx.createGain();
      fg.gain.value = lvl * 4.5;
      sum.connect(bp).connect(fg).connect(out);
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 4.6;
    const depth = ctx.createGain();
    depth.gain.value = 7;
    lfo.connect(depth);
    const nodes = [lfo];
    for (const m of ms) {
      for (const det of [-11, 0, 12]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = mtof(m);
        o.detune.value = det;
        depth.connect(o.detune);
        o.connect(sum);
        nodes.push(o);
      }
    }
    for (const o of nodes) {
      o.start(t);
      this._stop(o, end + 1.6);
    }
  }

  /** Bajo grave al galope (cuerdas y metal graves). */
  bass(dest, t, m, dur, vol) {
    const ctx = this.ctx;
    const f = mtof(m);
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.Q.value = 2;
    lpf.frequency.setValueAtTime(f * 7, t);
    lpf.frequency.exponentialRampToValueAtTime(f * 2, t + dur);
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    lpf.connect(g).connect(dest);
    for (const [type, mul, lvl] of [['sawtooth', 1, 0.6], ['triangle', 0.5, 0.8]]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mul;
      const og = ctx.createGain();
      og.gain.value = lvl;
      o.connect(og).connect(lpf);
      o.start(t);
      this._stop(o, t + dur + 0.05);
    }
  }

  /**
   * Sección de cuerdas con arco: sierras algo desafinadas, el filtro que se
   * abre con el arco y vibrato si la nota dura. `m` es una nota MIDI o varias
   * a la vez (un acorde o una octava: comparten filtro, que es lo caro). Con
   * `attack` largo hace de colchón; corto, canta la melodía.
   */
  strings(dest, t, m, dur, vol, { rev = 0.42, attack = 0.09, bright = 1, vib = true } = {}) {
    const ctx = this.ctx;
    const ms = Array.isArray(m) ? m : [m];
    const end = t + dur;
    // El filtro se abre según la nota «media» del grupo
    const f = mtof(ms.reduce((a, b) => a + b, 0) / ms.length);
    const top = Math.min(6200, f * 5 * bright);
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.Q.value = 0.8;
    // (rampas que acaban: un filtro o una ganancia que se mueven toda la nota cuestan mucho más de renderizar)
    lpf.frequency.setValueAtTime(Math.min(top, f * 1.8), t);
    lpf.frequency.linearRampToValueAtTime(top, t + attack);
    const rel = Math.max(t + attack, end - 0.08);
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.setValueAtTime(vol, rel);
    g.gain.linearRampToValueAtTime(0, rel + 0.16);
    lpf.connect(g);
    g.connect(dest);
    this._send(g, rev);
    const nodes = [];
    const dets = ms.length > 1 ? [-8, 7] : [-9, 0, 8];
    for (const note of ms) {
      for (const det of dets) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = mtof(note);
        o.detune.value = det + (Math.random() * 4 - 2);
        const og = ctx.createGain();
        og.gain.value = 1.5 / dets.length;
        o.connect(og).connect(lpf);
        nodes.push(o);
      }
    }
    if (vib && dur > 0.5) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5.7;
      const depth = ctx.createGain();
      depth.gain.setValueAtTime(0, t);
      depth.gain.setValueAtTime(0, t + 0.22);
      depth.gain.linearRampToValueAtTime(8, t + 0.55);
      lfo.connect(depth);
      for (const o of nodes) depth.connect(o.detune);
      nodes.push(lfo);
    }
    for (const o of nodes) {
      o.start(t);
      this._stop(o, rel + 0.2);
    }
  }

  /**
   * Golpe de arco corto («spiccato») ya calculado para la nota MIDI `base`:
   * dos arcos algo desafinados, armónico a armónico, con el brillo que se
   * cierra mientras la nota se apaga, y el roce del arco al morder la cuerda.
   * Se calcula una vez por registro y se transporta (como el laúd): así un
   * ostinato de semicorcheas cuesta una fuente por nota y no media docena de nodos.
   */
  _spicBuffer(base) {
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const key = `${sr}:${base}`;
    let buf = SPIC.get(key);
    if (buf) return buf;
    const f = mtof(base);
    const dur = 0.26;
    const n = Math.floor(sr * dur);
    buf = ctx.createBuffer(1, n, sr);
    const d = buf.getChannelData(0);
    const fc0 = Math.min(7000, f * 9);
    const fc1 = Math.max(220, f * 2.1);
    const H = Math.min(26, Math.floor(Math.min(8000, sr / 2 - 500) / f));
    // Brillo en ocho tramos (no hace falta por muestra): ganancia de cada armónico al principio y al final del tramo
    const SEG = 8;
    const gains = [];
    for (let k = 0; k <= SEG; k++) {
      const fc = fc0 * (fc1 / fc0) ** (k / SEG);
      const row = new Float32Array(H + 1);
      for (let h = 1; h <= H; h++) row[h] = 1 / h / Math.sqrt(1 + ((h * f) / fc) ** 4);
      gains.push(row);
    }
    for (const cents of [-8, 9]) {
      const w = 2 * Math.PI * f * 2 ** (cents / 1200);
      for (let h = 1; h <= H; h++) {
        const ph = Math.random() * Math.PI * 2;
        const wh = (w * h) / sr;
        for (let i = 0; i < n; i++) {
          const x = (i / n) * SEG;
          const k = Math.min(SEG - 1, x | 0);
          const a = gains[k][h] + (gains[k + 1][h] - gains[k][h]) * (x - k);
          d[i] += a * Math.sin(wh * i + ph);
        }
      }
    }
    // Roce del arco: ruido en banda en los primeros 25 ms
    let lp = 0;
    let hp = 0;
    const nb = Math.floor(sr * 0.025);
    for (let i = 0; i < nb; i++) {
      const x = Math.random() * 2 - 1;
      lp += (x - lp) * 0.35;
      hp += (lp - hp) * 0.08;
      d[i] += (lp - hp) * 0.9 * (1 - i / nb);
    }
    // Envolvente: entra en 7 ms y cae 60 dB a lo largo del golpe
    let peak = 0;
    const att = Math.floor(sr * 0.007);
    for (let i = 0; i < n; i++) {
      const e = (i < att ? i / att : 1) * Math.exp((-6.9 * i) / n) * Math.min(1, (n - i) / (sr * 0.004));
      d[i] *= e;
      if (Math.abs(d[i]) > peak) peak = Math.abs(d[i]);
    }
    const k = peak > 0 ? 0.9 / peak : 1;
    for (let i = 0; i < n; i++) d[i] *= k;
    SPIC.set(key, buf);
    return buf;
  }

  /** Cuerdas en «spiccato» (golpe de arco corto que rebota): para los ostinatos. `dur` recorta el golpe. */
  spiccato(dest, t, m, vol, { rev = 0.3, dur = 0.2 } = {}) {
    const ctx = this.ctx;
    const base = [50, 55, 60, 65, 70, 75, 80].reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a));
    const src = ctx.createBufferSource();
    src.buffer = this._spicBuffer(base);
    src.playbackRate.value = mtof(m) / mtof(base);
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(vol, t);
    g.gain.setTargetAtTime(0, t + dur * 0.55, dur * 0.22);
    src.connect(g);
    g.connect(dest);
    this._send(g, rev);
    src.start(t);
    this._stop(src, t + Math.min(0.3, dur + 0.12));
  }

  /**
   * Timbal sinfónico ya calculado para la nota MIDI `base`: parciales
   * 1 : 1,5 : 2 : 2,5 (el primero baja un poco al sonar) y el golpe de la baqueta.
   */
  _timpBuffer(base) {
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const key = `${sr}:${base}`;
    let buf = TIMP.get(key);
    if (buf) return buf;
    const f = mtof(base);
    const n = Math.floor(sr * 1.3);
    buf = ctx.createBuffer(1, n, sr);
    const d = buf.getChannelData(0);
    // [razón, nivel, segundos hasta -60 dB]
    const parts = [[1, 0.9, 1.25], [1.5, 0.42, 0.8], [2, 0.2, 0.5], [2.5, 0.09, 0.3]];
    for (const [ratio, lvl, t60] of parts) {
      let ph = 0;
      for (let i = 0; i < n; i++) {
        const x = i / sr;
        // La membrana recién golpeada suena un pelo alta y se asienta
        const bend = ratio === 1 ? 1 + 0.05 * Math.exp(-x / 0.05) : 1;
        ph += (2 * Math.PI * f * ratio * bend) / sr;
        d[i] += lvl * Math.exp((-6.9 * x) / t60) * Math.sin(ph);
      }
    }
    // Baqueta de fieltro: ruido grave, 80 ms
    let lp = 0;
    const nb = Math.floor(sr * 0.08);
    for (let i = 0; i < nb; i++) {
      lp += (Math.random() * 2 - 1 - lp) * 0.07;
      d[i] += lp * 2.2 * Math.exp((-5 * i) / nb);
    }
    let peak = 0;
    const att = Math.floor(sr * 0.003);
    for (let i = 0; i < n; i++) {
      d[i] *= (i < att ? i / att : 1) * Math.min(1, (n - i) / (sr * 0.02));
      if (Math.abs(d[i]) > peak) peak = Math.abs(d[i]);
    }
    const k = peak > 0 ? 0.9 / peak : 1;
    for (let i = 0; i < n; i++) d[i] *= k;
    TIMP.set(key, buf);
    return buf;
  }

  /** Timbal afinado en la nota MIDI `m`. */
  timpani(dest, t, m, vol, { rev = 0.3 } = {}) {
    const ctx = this.ctx;
    const base = [38, 43, 48, 53].reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a));
    const src = ctx.createBufferSource();
    src.buffer = this._timpBuffer(base);
    src.playbackRate.value = mtof(m) / mtof(base);
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(g);
    g.connect(dest);
    this._send(g, rev);
    src.start(t);
    this._stop(src, t + 1.4);
  }

  /** Platillos: un golpe que se apaga o, con `swell` (segundos), un redoble que crece hasta el final. */
  cymbal(dest, t, vol, { swell = 0, rev = 0.5 } = {}) {
    if (!this.noise) return;
    const ctx = this.ctx;
    const dur = swell ? swell + 0.45 : 2.1;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = swell ? 4300 : 4800;
    hp.Q.value = 0.6;
    const pk = ctx.createBiquadFilter();
    pk.type = 'peaking';
    pk.frequency.value = 8200;
    pk.Q.value = 0.8;
    pk.gain.value = 5;
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    if (swell) {
      g.gain.linearRampToValueAtTime(0.12 * vol, t + swell * 0.45);
      g.gain.linearRampToValueAtTime(0.5 * vol, t + swell);
      g.gain.setTargetAtTime(0, t + swell, 0.09);
    } else {
      g.gain.linearRampToValueAtTime(0.55 * vol, t + 0.004);
      g.gain.setTargetAtTime(0.2 * vol, t + 0.01, 0.07);
      g.gain.setTargetAtTime(0, t + 0.12, 0.42);
    }
    src.connect(hp).connect(pk).connect(g);
    g.connect(dest);
    this._send(g, rev);
    src.start(t, Math.random() * 1.5);
    this._stop(src, t + dur);
  }

  _noise(dest, t, type, f0, f1, dur, vol, { q = 1, attack = 0.002, rev = 0 } = {}) {
    if (!this.noise) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    src.connect(f).connect(g).connect(dest);
    this._send(g, rev);
    src.start(t, Math.random() * 1.5);
    this._stop(src, t + dur + 0.05);
  }

  _sine(dest, t, f0, f1, dur, vol, { rev = 0, attack = 0.003, type = 'sine' } = {}) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g).connect(dest);
    this._send(g, rev);
    o.start(t);
    this._stop(o, t + dur + 0.05);
  }

  /** Percusión: 'grande' (tambor de guerra), 'tambor', 'caja', 'gong' o 'madera'. */
  drum(dest, t, kind, vol) {
    // En la música (`kit`), el golpe ya renderizado si lo hay
    if (this.kit && KIT_KINDS[kind]) {
      const ctx = this.ctx;
      const buf = KIT.get(`${ctx.sampleRate}:${kind}:${(Math.random() * KIT_VARIANTS) | 0}`);
      if (buf) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        g.gain.value = vol;
        src.connect(g);
        g.connect(dest);
        this._send(g, KIT_KINDS[kind][1]);
        src.start(t);
        this._stop(src, t + buf.duration);
        return;
      }
      bakeKit(ctx.sampleRate, this.noise);
    }
    if (kind === 'grande') {
      // Parche grave con su segundo modo, el golpe de la maza y el cuerpo
      this._sine(dest, t, 92, 44, 0.6, 0.95 * vol, { rev: 0.18 });
      this._sine(dest, t, 140, 68, 0.2, 0.3 * vol);
      this._noise(dest, t, 'lowpass', 900, 160, 0.14, 0.45 * vol);
      this._noise(dest, t, 'bandpass', 2400, 1900, 0.018, 0.1 * vol, { q: 1.4 });
    } else if (kind === 'tambor') {
      this._sine(dest, t, 210, 128, 0.16, 0.5 * vol, { rev: 0.12 });
      this._noise(dest, t, 'bandpass', 1100, 700, 0.12, 0.55 * vol, { q: 1.1 });
    } else if (kind === 'caja') {
      // Parche y bordones (el chisporroteo de la caja)
      this._noise(dest, t, 'bandpass', 2600, 1900, 0.13, 0.6 * vol, { q: 0.8, rev: 0.1 });
      this._noise(dest, t, 'highpass', 5200, 4200, 0.07, 0.16 * vol);
      this._sine(dest, t, 240, 180, 0.06, 0.25 * vol, { type: 'triangle' });
    } else if (kind === 'gong') {
      for (const [r, d, l] of [[1, 3.2, 0.3], [1.48, 2.6, 0.2], [2.12, 2, 0.16], [2.95, 1.5, 0.1], [4.1, 1.1, 0.07]]) this._sine(dest, t, 96 * r, 96 * r * 0.985, d, l * vol, { rev: 0.5, attack: 0.01 });
      this._noise(dest, t, 'highpass', 3000, 6000, 1.6, 0.12 * vol, { rev: 0.5, attack: 0.02 });
    } else if (kind === 'madera') {
      this._noise(dest, t, 'bandpass', 1500, 1300, 0.05, 0.6 * vol, { q: 3 });
      this._sine(dest, t, 620, 420, 0.06, 0.3 * vol);
    }
  }

  /** Campana de bronce (parciales inarmónicos que se apagan a distinto ritmo). */
  bell(dest, t, m, vol, { rev = 0.55, dur = 2.6 } = {}) {
    const f = mtof(m);
    for (const [r, d, l] of [[0.5, 1, 0.5], [1, 1, 1], [1.19, 0.8, 0.45], [1.5, 0.7, 0.4], [2, 0.6, 0.35], [2.74, 0.4, 0.25], [3.76, 0.3, 0.18]]) {
      this._sine(dest, t, f * r, f * r, dur * d, l * vol * 0.4, { rev, attack: 0.002 });
    }
  }

  /** Choque de espadas: metal agudo e inarmónico, muy corto. */
  clash(dest, t, vol, { rev = 0.25 } = {}) {
    const k = 0.92 + Math.random() * 0.16;
    for (const [fq, d, l] of [[2870, 0.42, 0.5], [3460, 0.36, 0.42], [4150, 0.3, 0.36], [5320, 0.22, 0.28], [6990, 0.16, 0.2]]) {
      this._sine(dest, t, fq * k, fq * k * 0.995, d, l * vol * 0.32, { rev, attack: 0.001 });
    }
    this._noise(dest, t, 'highpass', 3500, 5000, 0.07, 0.35 * vol, { attack: 0.001 });
  }

  /** Gritos de una tropa («¡aaah!»): voces que suben y bajan, con formantes. */
  shout(dest, t, vol, { voices = 6, dur = 0.9, rev = 0.35 } = {}) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(vol, t + 0.12);
    out.gain.setTargetAtTime(0, t + dur * 0.55, dur * 0.22);
    out.connect(dest);
    this._send(out, rev);
    const sum = ctx.createGain();
    sum.gain.value = 1 / Math.sqrt(voices);
    for (const [fq, q, lvl] of [[800, 3, 1], [1200, 4, 0.6], [2600, 5, 0.2]]) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = fq;
      bp.Q.value = q;
      const fg = ctx.createGain();
      fg.gain.value = lvl * 3;
      sum.connect(bp).connect(fg).connect(out);
    }
    for (let i = 0; i < voices; i++) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      const f = 150 + Math.random() * 110;
      const s = t + Math.random() * 0.12;
      o.frequency.setValueAtTime(f * 0.85, s);
      o.frequency.linearRampToValueAtTime(f * 1.12, s + dur * 0.3);
      o.frequency.linearRampToValueAtTime(f * 0.9, s + dur);
      o.connect(sum);
      o.start(s);
      this._stop(o, s + dur + 0.6);
    }
    this._noise(out, t, 'bandpass', 1400, 900, dur, 0.25, { q: 0.7, attack: 0.1 });
  }
}

// ----------------------------------------------------------------- música

/** Segundos de música preparados por delante (con el compás ya renderizado, un tirón del juego no la corta). */
const AHEAD = 5;
/** Por delante en el modo en directo (sin pre-renderizar): como antes, medio segundo. */
const AHEAD_LIVE = 0.45;
/** Margen al principio de cada compás renderizado (el laúd se adelanta unos milisegundos). */
const PRE = 0.04;
/** Cola que se renderiza tras el compás: el final del coro, del laúd y del gong (el eco se pone en directo). */
const TAIL = 2.3;
/** Lo que mandan al eco los compases renderizados (algo más seco que en directo: se entiende mejor). */
const REV_MUSIC = 0.85;
/** Milisegundos seguidos, como mucho, montando notas de un compás (el resto, en el siguiente hueco). */
const SLICE_MS = 3;
/** Dónde suena cada instrumento (paneo estéreo, de -1 a 1). */
const STAGE = { lute: -0.32, flute: 0.3, horn: 0.12, choir: 0, bass: 0, grande: 0, tambor: -0.2, caja: 0.24, violines: -0.36, violas: 0.34, graves: 0.14, timbal: -0.12, platos: 0.2, campana: 0.26 };

/**
 * La música se prepara por compases: cada compás se renderiza aparte (en un
 * contexto sin pantalla, fuera del hilo del juego) y suena como un solo
 * sonido programado unos segundos por delante. Así un tirón del juego no deja
 * huecos, y el contexto de audio de verdad solo mueve una o dos fuentes en vez
 * de cientos de osciladores. Cada compás trae tres pistas: izquierda, derecha
 * y lo que va al eco (el eco es el compartido, ya montado: prepararlo en cada
 * compás costaba 20 ms del hilo del juego). Las notas se montan a trozos de
 * 3 ms. Si el navegador no puede, se toca en directo, nota a nota, como antes.
 */
export class Musica {
  constructor(ctx, dest, ins, { live = false } = {}) {
    this.ctx = ctx;
    this.ins = ins;
    ins.kit = true;
    bakeKit(ctx.sampleRate, ins.noise);
    this.out = ctx.createGain();
    this.out.connect(dest);
    // Entrada de los compases renderizados: dos pistas al sonido y una al eco
    this.revSend = ctx.createGain();
    this.revSend.gain.value = REV_MUSIC;
    if (ins.reverb) this.revSend.connect(ins.reverb);
    this.barIn = ctx.createChannelSplitter(3);
    const lr = ctx.createChannelMerger(2);
    this.barIn.connect(lr, 0, 0);
    this.barIn.connect(lr, 1, 1);
    lr.connect(this.out);
    this.barIn.connect(this.revSend, 2);
    this._jobs = [];
    this.enabled = true;
    this.want = 'menu';
    this.mood = 'menu'; // el del compás que suena ahora
    this.seq = { mood: 'menu', bar: -1, phrase: 0, prog: null, arr: null, lastProg: null };
    this.bars = [];
    this.next = ctx.currentTime + 0.3; // inicio del siguiente compás por preparar
    this.offline = !live && !!offlineCtor();
    this.renderMs = 120; // lo que tarda en renderizarse un compás (media móvil)
    this._fails = 0;
    this._liveBuses = null;
    this._makeDrone();
    this._timer = setInterval(() => this._schedule(), this.offline ? 200 : 100);
  }

  /**
   * 'menu', 'calma', 'guerra' o los de Competitivo ('liga', 'duelo', 'gesta'):
   * entra en el compás siguiente (la calma tras una guerra, al acabar la frase).
   */
  setMood(m, { en = 0 } = {}) {
    if (!MOODS[m] || m === this.want) return;
    this.want = m;
    // Con `en` (segundos), el ambiente nuevo entra justo entonces, cortando el
    // compás que suene con un fundido (para casarlo con una animación: el
    // portón de Competitivo). Si no, los compases ya preparados con el
    // ambiente de antes se rehacen si da tiempo y entra en el siguiente
    if (en > 0 && this.enabled && this.offline && this.ctx.state === 'running') this._cutTo(this.ctx.currentTime + Math.max(en, 0.35 + (this.renderMs / 1000) * 1.6));
    else this._replan(Math.max(0.8, (this.renderMs / 1000) * 2.5));
  }

  /** Corta la música en el momento `T`: lo que suene se funde ahí y la secuencia sigue desde `T` (con el ambiente pedido). */
  _cutTo(T) {
    const i = this.bars.findIndex((b) => b.start > T - 0.3);
    if (i >= 0) {
      const first = this.bars[i];
      for (const b of this.bars.slice(i)) this._cancel(b);
      this.bars.length = i;
      this.seq = { ...first.snap };
    }
    for (const b of this.bars) {
      b.cutAt = T;
      this._fade(b);
    }
    this.next = T;
    this._schedule();
  }

  /** Fundido de salida de un compás cortado (si ya tiene su fuente; si no, al programarla). */
  _fade(b) {
    if (!b.gain || b.cutAt == null) return;
    const t0 = Math.max(this.ctx.currentTime, b.cutAt - 0.15);
    b.gain.gain.setValueAtTime(1, t0);
    b.gain.gain.linearRampToValueAtTime(0, Math.max(t0 + 0.05, b.cutAt + 0.35));
  }

  setEnabled(on) {
    if (on === this.enabled) return;
    this.enabled = on;
    if (!on) this._replan(0);
    this._droneLevel();
    if (on) this._schedule();
  }

  /** Baja la música un momento (fanfarrias y avisos importantes por encima), sin saltos de volumen. */
  duck(depth = 0.35, secs = 2.5) {
    const t = this.ctx.currentTime;
    for (const [g, full] of [[this.out.gain, 1], [this.revSend.gain, REV_MUSIC]]) {
      if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(t);
      else {
        const v = g.value;
        g.cancelScheduledValues(t);
        g.setValueAtTime(v, t);
      }
      g.setTargetAtTime(depth * full, t, 0.08);
      g.setTargetAtTime(full, t + secs, 0.6);
    }
  }

  stop() {
    clearInterval(this._timer);
    clearTimeout(this._pumpTimer);
    for (const o of this._droneOscs || []) {
      try {
        o.stop();
      } catch {
        /* ya parado */
      }
    }
    for (const b of this.bars) this._cancel(b);
    this.bars = [];
  }

  /** Bordón de zanfona: re y la graves sostenidos todo el rato, con el filtro que respira. */
  _makeDrone() {
    const ctx = this.ctx;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 560;
    lpf.Q.value = 2.2;
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0;
    lpf.connect(this.droneGain).connect(this.out);
    this.ins._send(this.droneGain, 0.3);
    const oscs = [];
    for (const [m, type, lvl, det] of [[midi('D2'), 'sawtooth', 0.5, -4], [midi('A2'), 'sawtooth', 0.38, 3], [midi('D3'), 'square', 0.12, 0]]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = mtof(m);
      o.detune.value = det;
      const g = ctx.createGain();
      g.gain.value = lvl;
      o.connect(g).connect(lpf);
      oscs.push(o);
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const depth = ctx.createGain();
    depth.gain.value = 170;
    lfo.connect(depth).connect(lpf.frequency);
    oscs.push(lfo);
    for (const o of oscs) o.start();
    this._droneOscs = oscs;
    this._droneLevel();
  }

  _droneLevel() {
    if (!this.droneGain) return;
    const lvl = this.enabled ? 0.11 * MOODS[this.mood].drone : 0;
    this.droneGain.gain.setTargetAtTime(lvl, this.ctx.currentTime, 1.2);
  }

  _newPhrase() {
    const s = this.seq;
    const M = MOODS[s.mood];
    // Otra progresión que la anterior (si hay donde elegir)
    const options = M.progs.filter((p) => p !== s.lastProg);
    const name = options[Math.floor(Math.random() * options.length)] || M.progs[0];
    s.lastProg = name;
    s.prog = PROGS[name];
    s.arr = M.arrange(s.phrase);
    // Si la progresión no tiene melodía para ese instrumento, se usa la otra
    // ('brass' y 'cuerdas' tocan la del cuerno; `arrange` devuelve un objeto nuevo o uno fijo: se copia)
    s.arr = { ...s.arr };
    const line = s.arr.melody === 'brass' || s.arr.melody === 'cuerdas' ? 'horn' : s.arr.melody;
    if (line && !s.prog[line]) s.arr.melody = s.prog.horn ? 'horn' : s.prog.flute ? 'flute' : null;
  }

  /** Decide el compás siguiente (ambiente, acorde y arreglo) y avanza la secuencia. */
  _planBar() {
    const s = this.seq;
    let intro = null;
    if (s.bar < 0) {
      s.mood = this.want;
      s.bar = 0;
      s.phrase = MOODS[s.mood].start ?? 0;
      this._newPhrase();
    } else {
      s.bar++;
      const leavingWar = !!MOODS[s.mood].war && !!MOODS[this.want].rest;
      if (this.want !== s.mood && (!leavingWar || s.bar >= 4)) {
        const fromWar = !!MOODS[s.mood].war;
        s.mood = this.want;
        s.bar = 0;
        s.phrase = MOODS[s.mood].start ?? 1; // al volver a la calma, ya con melodía
        this._newPhrase();
        intro = MOODS[s.mood].war ? 'gong' : fromWar ? 'grande' : null;
      } else if (s.bar >= 4) {
        s.bar = 0;
        s.phrase++;
        this._newPhrase();
      }
    }
    return { mood: s.mood, bar: s.bar, phrase: s.phrase, prog: s.prog, arr: s.arr, intro, dur: (60 / MOODS[s.mood].bpm) * 4 };
  }

  _schedule() {
    const ctx = this.ctx;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    // Fuera los compases que ya han sonado del todo
    if (this.bars.length && this.bars[0].start + this.bars[0].dur + TAIL < now) this.bars = this.bars.filter((b) => b.start + b.dur + TAIL >= now);
    // El bordón sigue al ambiente del compás que suena
    const cur = this.bars.find((b) => b.start <= now && now < Math.min(b.start + b.dur, b.cutAt ?? Infinity));
    if (cur && cur.mood !== this.mood) {
      this.mood = cur.mood;
      this._droneLevel();
    }
    if (!this.enabled) return;
    // En directo: las notas del compás, poco a poco
    if (!this.offline) this._liveSteps(now);
    // Tras una pausa larga se sigue desde ahora, sin ráfaga de notas atrasadas
    // (con margen para renderizar el primero: si no, entraría tarde y sin su primer golpe)
    if (this.next < now + 0.02) this.next = now + (this.offline ? Math.min(0.6, 0.1 + (this.renderMs / 1000) * 1.3) : 0.12);
    const ahead = this.offline ? AHEAD : AHEAD_LIVE;
    while (this.next < now + ahead) {
      const snap = { ...this.seq };
      const b = this._planBar();
      b.start = this.next;
      b.snap = snap;
      b.step = 0;
      this.next += b.dur;
      this.bars.push(b);
      if (this.offline) this._render(b);
      else this._liveSteps(now);
    }
  }

  /** Quita los compases que aún no han empezado (y empiezan dentro de más de `lead` s) y rehace la secuencia desde ahí. */
  _replan(lead) {
    const now = this.ctx.currentTime;
    const i = this.bars.findIndex((b) => b.start > now + lead && b.step === 0);
    if (i < 0) return;
    const first = this.bars[i];
    for (const b of this.bars.slice(i)) this._cancel(b);
    this.bars.length = i;
    this.seq = { ...first.snap };
    this.next = first.start;
    if (this.enabled) this._schedule();
  }

  _cancel(b) {
    b.cancelled = true;
    try {
      b.src?.stop();
    } catch {
      /* no había empezado */
    }
  }

  /** Prepara el compás `b` para renderizarlo sin pantalla: sus notas se montan a trozos (ver _pump). */
  _render(b) {
    const OAC = offlineCtor();
    const sr = this.ctx.sampleRate;
    try {
      const off = new OAC(3, Math.ceil((PRE + b.dur + TAIL) * sr), sr);
      b.job = { off, rig: this._rig(off), step: 0, t0: performance.now() };
    } catch {
      this._fallback(b);
      return;
    }
    this._jobs.push(b);
    this._pump();
  }

  /** Monta notas de los compases pendientes, como mucho 3 ms seguidos, y renderiza los que estén listos. */
  _pump() {
    clearTimeout(this._pumpTimer);
    const t0 = performance.now();
    while (this._jobs.length && performance.now() - t0 < SLICE_MS) {
      const b = this._jobs[0];
      const job = b.job;
      if (b.cancelled || !job) {
        this._jobs.shift();
        b.job = null;
        continue;
      }
      try {
        this._playStep(job.rig, b, job.step, PRE + job.step * (b.dur / 16));
      } catch {
        this._jobs.shift();
        b.job = null;
        this._fallback(b);
        continue;
      }
      if (++job.step < 16) continue;
      this._jobs.shift();
      b.job = null;
      this._finish(b, job);
    }
    if (this._jobs.length) this._pumpTimer = setTimeout(() => this._pump(), 16);
  }

  /** Renderiza el compás ya montado y lo programa en su sitio. */
  _finish(b, { off, t0 }) {
    const ctx = this.ctx;
    renderOffline(off).then(
      (buf) => {
        this.renderMs = this.renderMs * 0.7 + (performance.now() - t0) * 0.3;
        this._fails = 0;
        if (b.cancelled || !this.enabled) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        // Cada compás, por su propia ganancia (para poder fundirlo si se corta: ver _cutTo)
        b.gain = ctx.createGain();
        src.connect(b.gain).connect(this.barIn);
        this._fade(b);
        const at = b.start - PRE;
        const now = ctx.currentTime;
        if (at >= now) src.start(at);
        else {
          // Llegó tarde (el juego estuvo ocupado): entra por donde iría
          const skip = now - at;
          if (skip > PRE + b.dur - 0.1) return;
          src.start(now, skip);
        }
        b.src = src;
      },
      () => this._fallback(b),
    );
  }

  /** Si no se puede renderizar, ese compás (y los siguientes, si falla seguido) se tocan en directo. */
  _fallback(b) {
    if (++this._fails >= 2) {
      this.offline = false;
      clearInterval(this._timer);
      this._timer = setInterval(() => this._schedule(), 100);
    }
    if (!b.cancelled) {
      b.live = true;
      this._liveSteps(this.ctx.currentTime);
    }
  }

  /** Instrumentos y atriles (paneo) sobre un contexto sin pantalla: pistas 0-1 el sonido, 2 lo que va al eco. */
  _rig(off) {
    const mix = off.createChannelMerger(3);
    mix.connect(off.destination);
    const dry = off.createGain();
    const split = off.createChannelSplitter(2);
    dry.connect(split);
    split.connect(mix, 0, 0);
    split.connect(mix, 1, 1);
    const send = off.createGain();
    send.connect(mix, 0, 2);
    const ins = new Instrumentos(off, send, this.ins.noise);
    ins.kit = true;
    const buses = {};
    for (const [k, pan] of Object.entries(STAGE)) {
      const p = panner(off, pan);
      p.connect(dry);
      buses[k] = p;
    }
    return { ins, buses };
  }

  /** Atriles en directo (modo sin pre-renderizar). */
  _live() {
    if (!this._liveBuses) {
      const buses = {};
      for (const [k, pan] of Object.entries(STAGE)) {
        const p = panner(this.ctx, pan);
        p.connect(this.out);
        buses[k] = p;
      }
      this._liveBuses = { ins: this.ins, buses };
    }
    return this._liveBuses;
  }

  /** En directo: programa las notas de los compases que caen en el próximo medio segundo. */
  _liveSteps(now) {
    for (const b of this.bars) {
      if (b.cancelled || (this.offline && !b.live)) continue;
      const sd = b.dur / 16;
      while (b.step < 16 && b.start + b.step * sd < now + AHEAD_LIVE) {
        const t = b.start + b.step * sd;
        if (t >= now - 0.05) this._playStep(this._live(), b, b.step, Math.max(t, now));
        b.step++;
      }
    }
  }

  _playStep({ ins, buses }, b, s, t) {
    const M = MOODS[b.mood];
    const bar = b.bar;
    const stepDur = 60 / M.bpm / 4;
    const war = !!M.war;
    // Cambio de ambiente: gong al entrar en guerra; tambor al salir
    if (s === 0 && b.intro) ins.drum(buses.grande, t, b.intro, b.intro === 'gong' ? 0.8 : 0.6);
    const chord = CHORD[b.prog.chords[bar]];
    const root = ((pc(chord[0]) - 48) % 12 + 12) % 12 + 48; // fundamental entre do3 y si3
    const tones = [root];
    for (const n of chord.slice(1)) {
      let m = pc(n) + 48;
      while (m <= tones[tones.length - 1]) m += 12;
      tones.push(m);
    }
    const [r, th, fi] = tones;
    const arr = b.arr;
    // Nivel del arreglo (los de Competitivo se templan aquí: más instrumentos, no más volumen)
    const lvl = arr.level ?? 1;
    // Coro: al empezar cada compás, todo el compás
    if (s === 0 && arr.choir) {
      // 'pleno' (Competitivo): la quinta grave y, encima, la tercera
      const voices = arr.choir === 'quinta' ? [r, r + 7, r + 12] : arr.choir === 'pleno' ? [r, r + 7, th + 12] : [r + 12, th + 12, fi + 12];
      ins.choir(buses.choir, t, voices, stepDur * 16 + 0.3, (arr.choir === 'quinta' ? (war ? 0.16 : 0.13) : arr.choir === 'pleno' ? 0.16 : 0.09) * lvl);
    }
    // --- Orquesta de Competitivo ---
    if (arr.strings === 'ostinato') {
      // Semicorcheas en spiccato con acentos 3+3+2: los violines llevan la voz
      // de arriba (que sube y baja por el acorde) y las violas contestan en los acentos
      const ai = ACENTOS.indexOf(s);
      const top = [r + 12, th + 12, fi + 12, th + 12, r + 12, th + 12];
      if (ai >= 0) {
        ins.spiccato(buses.violines, t + Math.random() * 0.006, top[ai], 0.2 * lvl, { dur: 0.2 });
        ins.spiccato(buses.violas, t + Math.random() * 0.006, ai % 2 ? fi : r, 0.15 * lvl, { dur: 0.2 });
      } else ins.spiccato(buses.violines, t + Math.random() * 0.006, fi, (0.085 + Math.random() * 0.02) * lvl, { dur: 0.13 });
    } else if (arr.strings === 'galope' && [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15].includes(s)) {
      // Galope (larga, corta, corta): cada tiempo sube un escalón del acorde
      const beat = s >> 2;
      const note = [r + 12, th + 12, fi + 12, th + 12][beat];
      const strong = s % 4 === 0;
      ins.spiccato(buses.violines, t + Math.random() * 0.005, note, (strong ? 0.19 : 0.11) * lvl, { dur: strong ? 0.2 : 0.12 });
      if (strong) ins.spiccato(buses.violas, t + Math.random() * 0.005, beat % 2 ? fi : r, 0.15 * lvl, { dur: 0.2 });
    } else if (arr.strings === 'pulso' && s % 2 === 0) {
      // Corcheas graves, casi un latido (violas y violonchelos)
      const seq = [r, r, fi, r, r, r, fi, th];
      const strong = s % 8 === 0;
      ins.spiccato(buses.violas, t + Math.random() * 0.008, seq[s / 2], (strong ? 0.15 : 0.085) * lvl, { dur: strong ? 0.26 : 0.18, rev: 0.4 });
    }
    // Colchón de cuerdas (el acorde entero, sin ataque) y graves con arco
    if (s === 0 && arr.pad) ins.strings(buses.violas, t, [r + 12, th + 12, fi + 12], stepDur * 16, 0.034 * lvl, { attack: 0.5, bright: 0.8, vib: false });
    if (s === 0 && arr.low) ins.strings(buses.graves, t, [r - 12, r], stepDur * 16, 0.07 * lvl, { attack: 0.16, bright: 1.4, rev: 0.3, vib: false });
    // Timbales en la fundamental y la quinta; redoble que crece al cerrar la frase
    if (arr.timpani) {
      const k = war ? 0.3 : 0.36;
      const closing = arr.roll && bar === 3 && s >= 12;
      if (!closing) for (const [st, deg, v] of TIMPANI[arr.timpani]) if (st === s) ins.timpani(buses.timbal, t, deg === 'r' ? r - 12 : r - 5, v * k * lvl);
      if (closing) for (let j = 0; j < 2; j++) ins.timpani(buses.timbal, t + (j * stepDur) / 2, r - 5, k * lvl * (0.22 + ((s - 12) * 2 + j) * 0.075));
    }
    // Platillos: golpe al empezar la frase y redoble que la lleva a la siguiente
    if (arr.crash && bar === 0 && s === 0) ins.cymbal(buses.platos, t, 0.42 * lvl);
    if (arr.swell && bar === 3 && s === 8) ins.cymbal(buses.platos, t, 0.4 * lvl, { swell: stepDur * 8 });
    if (arr.bell && bar === 0 && s === 0) ins.bell(buses.campana, t, midi('D5'), 0.2, { dur: 2.8 });
    // Laúd (con un poco de vida: ni todas las notas iguales ni a la vez exacta)
    if (arr.lute === 'arpegio' && s % 2 === 0) {
      const seq = [r, fi, r + 12, th + 12, fi + 12, th + 12, r + 12, fi];
      ins.pluck(buses.lute, t + Math.random() * 0.012, seq[s / 2], s === 0 ? 0.34 : 0.22 + Math.random() * 0.05);
    } else if (arr.lute === 'suelto' && (s === 0 || s === 6 || s === 8 || s === 12)) {
      const seq = { 0: r, 6: fi, 8: r + 12, 12: th + 12 };
      ins.pluck(buses.lute, t + Math.random() * 0.008, seq[s], s === 0 ? 0.3 : 0.2, { rev: 0.35 });
    }
    // Bajo al galope (guerra)
    if (arr.bass && [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15].includes(s)) {
      // Fundamental grave (re2…), con un salto de octava en el tercer tiempo
      const m = s >= 8 && s < 12 ? r : r - 12;
      ins.bass(buses.bass, t, m, stepDur * (s % 4 === 0 ? 1.8 : 0.9), s % 4 === 0 ? 0.4 : 0.27);
    }
    // Percusión
    if (arr.drums) {
      const D = DRUMS[arr.drums];
      // Por debajo de la melodía: la percusión marca, no tapa
      const k = (war ? 0.6 : 0.78) * lvl;
      for (const [st, v] of D.grande) if (st === s) ins.drum(buses.grande, t, 'grande', v * 0.9 * k);
      for (const [st, v] of D.tambor) if (st === s) ins.drum(buses.tambor, t, 'tambor', v * 0.8 * k);
      for (const [st, v] of D.caja) if (st === s) ins.drum(buses.caja, t, 'caja', v * 0.7 * k);
      // Redoble al final de la frase, cada vez más fuerte
      if (D.redoble && bar === 3 && s >= 12) {
        for (let j = 0; j < 2; j++) ins.drum(buses.caja, t + (j * stepDur) / 2, 'caja', k * D.redoble * (0.25 + ((s - 12) * 2 + j) * 0.06));
      }
      if (D.gong && bar === 0 && s === 0 && b.phrase % 2 === 0 && !b.intro) ins.drum(buses.grande, t, 'gong', 0.5);
    }
    // Melodía (cuerno o flauta)
    if (arr.melody) {
      const notes = b.prog[arr.melody === 'brass' || arr.melody === 'cuerdas' ? 'horn' : arr.melody][bar];
      for (const [st, name, len] of notes) {
        if (st !== s) continue;
        const dur = len * stepDur;
        if (arr.melody === 'horn') ins.horn(buses.horn, t, midi(name), dur * 0.95, war ? 0.2 : 0.16);
        else if (arr.melody === 'brass') {
          // Metales a octavas: el cuerno con otro más grave y abierto debajo
          ins.horn(buses.horn, t, midi(name), dur * 0.95, 0.2 * lvl, { bright: 1.15, sub: 0.6 });
        } else if (arr.melody === 'cuerdas') {
          // Violines a octavas cantando el tema
          ins.strings(buses.violines, t, [midi(name), midi(name) + 12], dur * 0.97, 0.075 * lvl, { attack: 0.07, bright: 1.2 });
        } else ins.flute(buses.flute, t, midi(name), dur * 0.95, 0.14);
      }
    }
  }
}
