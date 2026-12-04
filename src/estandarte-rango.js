// El revestimiento del estandarte en Competitivo: el paño (emblema, nombre,
// título y nivel) cuelga de un travesaño del metal de la liga, con su cenefa,
// su marco, sus remates, sus hombreras y una joya en la punta. Cada liga, con
// su material: hierro forjado (picado, con óxido y tachas), bronce batido con
// pátina, plata pulida con puntas de lanza, oro bruñido con soles y laurel,
// platino satinado con alas, diamante tallado en facetas, amatista con vetas,
// cuernos y runas en Maestro, y oro con esmalte azul, corona y llamas en
// Challenger; sin clasificar, acero liso.
// El metal se pinta una vez por liga y tamaño en un lienzo que va encima del
// paño (y sobresale por los lados). Encima, otro lienzo con los brillos: un
// destello que cruza el metal, guiños en las joyas, luces que recorren el
// marco, chispas… cuanto más alta la liga, más (y nada sin movimiento).

import { estrella as selloEstrella, pon, punto } from './insignia-fx.js';
import { sinMovimiento } from './movimiento.js';

const TAU = Math.PI * 2;
const DOC = typeof document !== 'undefined' ? document : null;
const rgb = (c, a = 1) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
const mezcla = (a, b, t) => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));

/**
 * Por liga (-1 = sin clasificar, 0-7): el metal (luz, base, oscuro), la joya
 * (o null: tachas del propio metal), el grosor del marco, la forma de los
 * remates del travesaño, lo que va en la punta y a los lados, y el resplandor.
 */
const LIGAS = {
  '-1': { luz: [222, 232, 246], base: [122, 140, 170], osc: [38, 48, 70], joya: null, g: 6, remate: 'bola', punta: 'rombo', lado: null, tachas: 0, halo: 0, cenefa: 'lisa', mat: 'acero', canto: [0.6, 0.6] },
  0: { luz: [170, 174, 182], base: [92, 96, 104], osc: [30, 32, 38], joya: null, g: 7, remate: 'taco', punta: 'rombo', lado: 'tacha', tachas: 3, halo: 0, cenefa: 'almenas', mat: 'hierro', canto: [0.5, 0.72] },
  1: { luz: [255, 212, 158], base: [190, 114, 58], osc: [68, 34, 12], joya: null, g: 7, remate: 'pomo', punta: 'umbo', lado: 'placa', tachas: 3, halo: 0.1, cenefa: 'ondas', mat: 'bronce', canto: [0.7, 0.66] },
  2: { luz: [252, 254, 255], base: [196, 208, 224], osc: [70, 84, 108], joya: [96, 156, 236], g: 7, remate: 'lanza', punta: 'estrella', lado: 'placa', tachas: 1, halo: 0.2, cenefa: 'picos', mat: 'plata', canto: [0.92, 0.58] },
  3: { luz: [255, 246, 196], base: [240, 186, 62], osc: [112, 70, 6], joya: [226, 52, 58], g: 7.5, remate: 'sol', punta: 'gema', lado: 'placa', tachas: 1, laurel: true, halo: 0.32, cenefa: 'guirnalda', mat: 'oro', canto: [0.9, 0.6] },
  4: { luz: [234, 255, 251], base: [112, 208, 192], osc: [14, 78, 80], joya: [130, 255, 228], g: 7.5, remate: 'ala', punta: 'gema', lado: 'ala', tachas: 1, halo: 0.4, cenefa: 'alas', mat: 'platino', canto: [0.85, 0.55] },
  5: { luz: [246, 251, 255], base: [136, 186, 255], osc: [30, 62, 156], joya: [200, 234, 255], g: 8, remate: 'cristal', punta: 'cristal', lado: 'cristal', tachas: 1, halo: 0.5, cenefa: 'facetas', mat: 'diamante', canto: [1, 0.45] },
  6: { luz: [238, 208, 255], base: [152, 88, 226], osc: [42, 12, 88], joya: [255, 120, 214], g: 8.5, remate: 'cuerno', punta: 'ojo', lado: 'cuerno', tachas: 0, runas: true, halo: 0.6, cenefa: 'colmillos', mat: 'amatista', canto: [0.8, 0.62] },
  7: { luz: [255, 248, 206], base: [248, 202, 92], osc: [114, 72, 8], joya: [96, 176, 255], g: 8.5, remate: 'corona', punta: 'corona', lado: 'llama', tachas: 1, laurel: true, halo: 0.7, cenefa: 'corona', mat: 'esmalte', canto: [0.92, 0.6] },
};

/**
 * Los brillos de cada liga (lo que se mueve): `barrido` es el destello que
 * cruza el metal (cada cuántos segundos, cuánto dura, fuerza y color);
 * `guinos`, cuántos centelleos saltan a la vez entre joyas y remates;
 * `corre`, luces que recorren el marco; `late`, la joya de la punta respira;
 * y lo propio de cada una (soles, escarcha, runas, ascuas, llamas, fogonazo).
 */
const BLANCO = [255, 255, 255];
export const BRILLOS = {
  '-1': { barrido: { cada: 9, dura: 1.7, a: 0.28 } },
  0: { barrido: { cada: 7.5, dura: 1.6, a: 0.34 }, guinos: 1, guinoA: 0.5, guinoCol: [226, 232, 244], cadaGuino: 4.2 },
  1: { barrido: { cada: 6.4, dura: 1.5, a: 0.46, col: [255, 226, 186] }, guinos: 1, guinoA: 0.75, guinoCol: [255, 208, 150], cadaGuino: 3 },
  2: { barrido: { cada: 5.4, dura: 1.3, a: 0.7 }, guinos: 2, guinoA: 0.95, guinoCol: [214, 232, 255], cadaGuino: 2.4 },
  3: { barrido: { cada: 4.8, dura: 1.25, a: 0.72, col: [255, 244, 200] }, guinos: 3, guinoA: 1, guinoCol: [255, 226, 140], cadaGuino: 2, soles: true, late: 0.5 },
  4: { barrido: { cada: 4.4, dura: 1.2, a: 0.7, col: [214, 255, 246] }, guinos: 3, guinoA: 1, guinoCol: [160, 255, 232], cadaGuino: 1.9, corre: [{ col: [150, 255, 232], v: 0.11, r: 8 }], late: 0.7, plumas: true },
  5: { barrido: { cada: 3.8, dura: 1.15, a: 0.85, col: [214, 240, 255], iris: true }, guinos: 5, guinoA: 1, guinoCol: [200, 232, 255], cadaGuino: 1.5, corre: [{ col: [170, 220, 255], v: 0.13, r: 9 }], late: 0.8, escarcha: 9 },
  6: { barrido: { cada: 3.6, dura: 1.2, a: 0.7, col: [240, 200, 255] }, guinos: 4, guinoA: 1, guinoCol: [255, 150, 232], cadaGuino: 1.5, corre: [{ col: [226, 140, 255], v: 0.12, r: 9 }, { col: [255, 130, 214], v: -0.09, r: 8 }], late: 1, runas: true, ascuas: { n: 12, cols: [[214, 130, 255], [255, 140, 220]] } },
  7: { barrido: { cada: 3.2, dura: 1.15, a: 0.85, col: [255, 246, 204], doble: [120, 190, 255] }, guinos: 6, guinoA: 1, guinoCol: [255, 232, 150], cadaGuino: 1.2, corre: [{ col: [255, 226, 140], v: 0.14, r: 10 }, { col: [110, 184, 255], v: -0.11, r: 10 }], late: 1, llamas: true, ascuas: { n: 16, cols: [[255, 214, 120], [110, 184, 255]] }, fogonazo: 5.5 },
};

/**
 * La cenefa: la chapa que cubre lo alto del paño, bajo el travesaño. Su borde
 * de abajo, de izquierda al centro, como puntos [x (0-0,5 del ancho), y (en
 * unidades de `s`), curva?]: con `curva`, el tramo hasta ese punto se comba.
 */
const CENEFAS = {
  lisa: [[0, 10], [0.5, 10]],
  almenas: [[0, 20], [0.1, 20], [0.1, 10], [0.2, 10], [0.2, 20], [0.3, 20], [0.3, 10], [0.4, 10], [0.4, 20], [0.5, 20]],
  ondas: [[0, 10], [0.1, 21, 1], [0.2, 10, 1], [0.3, 21, 1], [0.4, 10, 1], [0.5, 21, 1]],
  picos: [[0, 24], [0.1, 10], [0.2, 22], [0.3, 10], [0.4, 10], [0.5, 24]],
  guirnalda: [[0, 30], [0.07, 24, 1], [0.2, 10, 1], [0.36, 12, 1], [0.44, 18, 1], [0.5, 27, 1]],
  alas: [[0, 38], [0.05, 22, 1], [0.16, 15, 1], [0.3, 10, 1], [0.42, 12, 1], [0.5, 20, 1]],
  facetas: [[0, 40], [0.08, 17], [0.2, 10], [0.36, 10], [0.43, 15], [0.5, 27]],
  colmillos: [[0, 46], [0.05, 22, 1], [0.15, 11, 1], [0.24, 12], [0.29, 23], [0.34, 11], [0.42, 12], [0.5, 30]],
  corona: [[0, 40], [0.09, 13], [0.19, 26], [0.3, 10], [0.4, 14], [0.5, 32]],
};

/** Márgenes del lienzo alrededor del paño (en px de pantalla, para la escala `s`). */
export function margenes(forma, s) {
  return forma === 'ficha' ? { m: Math.round(40 * s), t: Math.round(22 * s), b: Math.round(24 * s) } : { m: Math.round(68 * s), t: Math.round(48 * s), b: Math.round(50 * s) };
}

function lienzo(w, h) {
  const c = DOC.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** El contorno del paño: banderín (rectángulo con punta al 82 %) o ficha (píldora). */
function contorno(x, G) {
  const { W, H } = G;
  x.beginPath();
  if (G.forma === 'ficha') {
    const r = H / 2;
    x.moveTo(r, 0);
    x.lineTo(W - r, 0);
    x.arc(W - r, r, r, -Math.PI / 2, Math.PI / 2);
    x.lineTo(r, H);
    x.arc(r, r, r, Math.PI / 2, (Math.PI * 3) / 2);
  } else {
    x.moveTo(0, 0);
    x.lineTo(W, 0);
    x.lineTo(W, G.Hs);
    x.lineTo(W / 2, H);
    x.lineTo(0, G.Hs);
  }
  x.closePath();
}

/** Hace `pinta(x)` a la derecha y, reflejado, a la izquierda. */
function aLosDos(x, G, pinta) {
  pinta(x);
  x.save();
  x.translate(G.W, 0);
  x.scale(-1, 1);
  pinta(x);
  x.restore();
}

function poli(x, pts) {
  x.beginPath();
  x.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) x.lineTo(pts[i][0], pts[i][1]);
  x.closePath();
  x.fill();
}

function disco(x, cx, cy, r) {
  x.beginPath();
  x.arc(cx, cy, r, 0, TAU);
  x.fill();
}

/** Hoja (pluma, llama, cristal fino): de la base a la punta, con panza a un lado y a otro. */
function hoja(x, bx, by, ang, largo, ancho, curva = 0) {
  x.save();
  x.translate(bx, by);
  x.rotate(ang);
  x.beginPath();
  x.moveTo(0, 0);
  x.bezierCurveTo(largo * 0.25, -ancho + curva, largo * 0.7, -ancho * 0.8 + curva, largo, curva * 0.4);
  x.bezierCurveTo(largo * 0.7, ancho * 0.55 + curva, largo * 0.3, ancho * 0.7, 0, 0);
  x.closePath();
  x.fill();
  x.restore();
}

/** Estrella de `n` puntas. */
function estrella(x, cx, cy, n, R, r, rot = -Math.PI / 2) {
  x.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n;
    const d = i % 2 ? r : R;
    x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * d, cy + Math.sin(a) * d);
  }
  x.closePath();
  x.fill();
}

/** Los remates del travesaño (origen en su extremo, +x hacia fuera), en unidades de `s`. */
const REMATES = {
  bola(x) {
    disco(x, 5.5, 0, 6.5);
  },
  taco(x) {
    poli(x, [[-1, -6], [9, -8], [13, -5], [13, 5], [9, 8], [-1, 6]]);
  },
  pomo(x) {
    disco(x, 6, 0, 7.6);
    disco(x, 15.5, 0, 4.2);
  },
  lanza(x) {
    x.fillRect(-1, -6.5, 4, 13);
    poli(x, [[2, -4], [8, -8], [26, 0], [8, 8], [2, 4]]);
  },
  sol(x) {
    disco(x, 9, 0, 6.6);
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      const c = Math.cos(a);
      const s = Math.sin(a);
      poli(x, [[9 + c * 5.5 - s * 2.6, s * 5.5 + c * 2.6], [9 + c * 14, s * 14], [9 + c * 5.5 + s * 2.6, s * 5.5 - c * 2.6]]);
    }
  },
  ala(x) {
    disco(x, 3, 0, 6.2);
    hoja(x, 2, 0, -0.12, 34, 7.5, -2);
    hoja(x, 1, -2, -0.52, 30, 7.5, -2);
    hoja(x, 0, -3, -0.92, 24, 7, -1.5);
    hoja(x, -1, -4, -1.3, 17, 6, -1);
  },
  cristal(x) {
    poli(x, [[-1, -4.5], [7, -8.5], [28, 0], [7, 8.5], [-1, 4.5]]);
    poli(x, [[3, -6], [10, -21], [14, -7]]);
    poli(x, [[3, 6], [9, 16], [13, 7]]);
  },
  cuerno(x) {
    x.beginPath();
    x.moveTo(-1, -5.5);
    x.quadraticCurveTo(18, -6, 27, -25);
    x.quadraticCurveTo(25, -3, 11, 6);
    x.lineTo(-1, 5.5);
    x.closePath();
    x.fill();
    x.beginPath();
    x.moveTo(3, 3);
    x.quadraticCurveTo(13, 6, 17, 16);
    x.quadraticCurveTo(9, 12, 2, 6);
    x.closePath();
    x.fill();
  },
  corona(x) {
    x.fillRect(-1, -6.5, 4, 13);
    poli(x, [[2, -4.5], [9, -7], [30, 0], [9, 7], [2, 4.5]]);
    hoja(x, 3, -4, -0.95, 24, 4.6, -1);
    hoja(x, 3, 4, 0.95, 24, 4.6, 1);
  },
};

/** Lo que cuelga de la punta: el engaste de metal (origen en la punta, y hacia abajo). */
const PUNTAS = {
  rombo: (x, R) => poli(x, [[0, -R * 1.25], [R, 0], [0, R * 1.25], [-R, 0]]),
  umbo: (x, R) => disco(x, 0, 0, R),
  estrella: (x, R) => {
    disco(x, 0, 0, R * 0.62);
    estrella(x, 0, 0, 4, R * 1.3, R * 0.42);
  },
  gema: (x, R) => poli(x, [[0, -R * 1.3], [R, 0], [0, R * 1.3], [-R, 0]]),
  cristal: (x, R) => {
    poli(x, [[0, -R * 1.2], [R * 0.82, -R * 0.45], [R * 0.82, R * 0.5], [0, R * 1.5], [-R * 0.82, R * 0.5], [-R * 0.82, -R * 0.45]]);
    poli(x, [[R * 0.9, -R * 0.2], [R * 1.9, R * 0.5], [R * 1.0, R * 0.9]]);
    poli(x, [[-R * 0.9, -R * 0.2], [-R * 1.9, R * 0.5], [-R * 1.0, R * 0.9]]);
  },
  ojo: (x, R) => {
    poli(x, [[0, -R * 1.3], [R, 0], [0, R * 1.3], [-R, 0]]);
    for (const k of [1, -1]) {
      x.beginPath();
      x.moveTo(k * R * 0.6, -R * 0.5);
      x.quadraticCurveTo(k * R * 2.0, -R * 0.4, k * R * 2.2, R * 1.2);
      x.quadraticCurveTo(k * R * 1.5, R * 0.3, k * R * 0.5, R * 0.5);
      x.closePath();
      x.fill();
    }
  },
  corona: (x, R) => {
    poli(x, [[0, -R * 1.3], [R, 0], [0, R * 1.35], [-R, 0]]);
    // Tres puntas de corona sobre la joya
    poli(x, [[-R * 1.25, -R * 0.55], [-R * 1.45, -R * 1.9], [-R * 0.7, -R * 1.3], [0, -R * 2.35], [R * 0.7, -R * 1.3], [R * 1.45, -R * 1.9], [R * 1.25, -R * 0.55]]);
  },
};

/** Geometría común: tamaños del paño, escala y la tabla de la liga. */
function geometria(tier, w, h, forma) {
  const L = LIGAS[tier] || LIGAS[-1];
  const ficha = forma === 'ficha';
  // Escala de los adornos: 1 en el estandarte grande (210 de ancho); la ficha del móvil, por su alto
  const s = ficha ? Math.max(0.55, Math.min(0.8, h / 70)) : Math.max(0.62, Math.min(1.1, w / 210));
  return { L, tier, W: w, H: h, Hs: ficha ? h : h * 0.82, forma: ficha ? 'ficha' : 'banderin', s, g: L.g * (ficha ? 0.62 : Math.max(0.75, s)), hb: 13 * s, ov: 17 * s };
}

/** Todo lo que es metal, en blanco sobre transparente (la máscara). */
function mascaraMetal(x, G) {
  const { L, W, H, Hs, s, g, hb, ov } = G;
  x.fillStyle = '#fff';
  x.strokeStyle = '#fff';
  // El marco, a caballo del borde del paño
  x.lineJoin = 'miter';
  x.miterLimit = 6;
  x.lineWidth = g;
  contorno(x, G);
  x.stroke();
  if (G.forma === 'ficha') {
    // Remates a izquierda y derecha, a media altura
    aLosDos(x, G, (c) => {
      c.save();
      c.translate(W + g * 0.2, H / 2);
      c.scale(s, s);
      REMATES[L.remate](c);
      c.restore();
    });
    // Engaste bajo el centro
    x.save();
    x.translate(W / 2, H + g * 0.1);
    PUNTAS[L.punta === 'corona' || L.punta === 'ojo' || L.punta === 'cristal' ? 'gema' : L.punta](x, 6.2 * s);
    x.restore();
    return;
  }
  // La cenefa: la chapa de lo alto, con el corte de la liga (reflejado a la derecha)
  const corte = CENEFAS[L.cenefa] || CENEFAS.lisa;
  x.beginPath();
  x.moveTo(0, 0);
  for (const lado of [0, 1]) {
    const pts = lado ? [...corte].reverse().slice(1) : corte;
    let [ax, ay] = lado ? [0.5, corte[corte.length - 1][1]] : [0, 0];
    for (let i = 0; i < pts.length; i++) {
      const [fx, fy, curva] = pts[i];
      const px = (lado ? 1 - fx : fx) * W;
      const py = fy * s;
      // (reflejada, la curva de un tramo es la del punto del que viene)
      const comba = lado ? corte[corte.length - 1 - i][2] : curva;
      if (comba && i + (lado ? 1 : 0) > 0) x.quadraticCurveTo(lado ? px : ax * W, lado ? ay * s : py, px, py);
      else x.lineTo(px, py);
      ax = lado ? 1 - fx : fx;
      ay = fy;
    }
  }
  x.lineTo(W, 0);
  x.closePath();
  x.fill();
  // La chapa de la punta: las dos caídas, más anchas hacia el centro
  const hondo = (15 + Math.min(7, Math.max(0, G.tier)) * 0.9) * s;
  poli(x, [[0, Hs - 2 * s], [W / 2, H - hondo], [W, Hs - 2 * s], [W, Hs], [W / 2, H], [0, Hs]]);
  // Travesaño con sus abrazaderas
  const r = hb / 2;
  x.beginPath();
  x.roundRect(-ov, -r, W + ov * 2, hb, r * 0.5);
  x.fill();
  for (const cx of [0, W]) x.fillRect(cx - 4 * s, -r - 1.6 * s, 8 * s, hb + 3.2 * s);
  if (G.tier >= 2) for (const cx of [W * 0.25, W * 0.75]) x.fillRect(cx - 2.5 * s, -r - 1 * s, 5 * s, hb + 2 * s);
  aLosDos(x, G, (c) => {
    c.save();
    c.translate(W + ov, 0);
    c.scale(s, s);
    REMATES[L.remate](c);
    c.restore();
  });
  // Hombreras: donde el lado se quiebra hacia la punta
  aLosDos(x, G, (c) => {
    c.save();
    c.translate(W, Hs);
    c.scale(s, s);
    if (L.lado === 'tacha') disco(c, 0, 0, 4.6);
    else if (L.lado === 'placa') poli(c, [[0, -9], [7, 0], [0, 9], [-7, 0]]);
    else if (L.lado === 'ala') {
      poli(c, [[0, -9], [7, 0], [0, 9], [-7, 0]]);
      hoja(c, 1, -3, -0.3, 34, 7.5, -2);
      hoja(c, 1, -1, 0.14, 30, 7.5, -2);
      hoja(c, 0, 1, 0.58, 25, 7, -1.5);
      hoja(c, -1, 3, 1.02, 18, 6, -1);
    } else if (L.lado === 'cristal') {
      poli(c, [[-3, -8], [6, -12], [27, 2], [8, 8], [-3, 5]]);
      poli(c, [[0, 3], [16, 22], [3, 12]]);
      poli(c, [[2, -8], [15, -24], [9, -8]]);
    } else if (L.lado === 'cuerno') {
      c.beginPath();
      c.moveTo(-4, -9);
      c.quadraticCurveTo(20, -8, 30, 16);
      c.quadraticCurveTo(14, 4, -4, 8);
      c.closePath();
      c.fill();
      c.beginPath();
      c.moveTo(-2, -12);
      c.quadraticCurveTo(12, -18, 20, -34);
      c.quadraticCurveTo(15, -14, 2, -4);
      c.closePath();
      c.fill();
    } else if (L.lado === 'llama') {
      poli(c, [[0, -9], [7, 0], [0, 9], [-7, 0]]);
      hoja(c, 1, -3, -0.5, 34, 6.4, -3);
      hoja(c, 1, 0, 0.12, 30, 6, -2);
      hoja(c, 0, 3, 0.74, 23, 5.4, -1);
    }
    c.restore();
  });
  // Laurel por fuera de las dos caídas hacia la punta
  if (L.laurel) {
    aLosDos(x, G, (c) => {
      const dx = -W / 2;
      const dy = H - Hs;
      const largo = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // (hojas de dos en dos, hacia fuera y hacia la punta, cada vez más pequeñas)
      for (let i = 0; i < 5; i++) {
        const t = 0.1 + i * 0.165;
        const px = W + dx * t + (dy / largo) * g * 0.35;
        const py = Hs + dy * t - (dx / largo) * g * 0.35;
        hoja(c, px, py, ang - 2.2, (19 - i * 1.6) * s, 6.6 * s, -1.5 * s);
        hoja(c, px, py, ang - 2.95, (13 - i * 1.1) * s, 5 * s, 1 * s);
      }
    });
  }
  // La joya de la punta (su engaste)
  x.save();
  x.translate(W / 2, H - 1 * s);
  PUNTAS[L.punta](x, radioPunta(G) * s);
  x.restore();
}

/** Radio (en unidades de `s`) de lo que cuelga de la punta: crece con la liga. */
const radioPunta = (G) => (G.L.punta === 'umbo' ? 10 : G.tier < 1 ? 9 : 11.5 + Math.min(3, G.tier * 0.4));

/** Dónde van las joyas (o tachas): [x, y, radio, tipo]. */
function joyas(G) {
  const { L, W, H, Hs, s } = G;
  if (G.forma === 'ficha') return L.joya ? [[W / 2, H + 0.5, 3.4 * s, 'rombo']] : [[W / 2, H + 0.5, 1.8 * s, 'tacha']];
  const out = [];
  const tipo = L.joya ? 'rombo' : 'tacha';
  const R = radioPunta(G);
  // Punta
  out.push([W / 2, H - 1 * s, (L.joya ? R - 3.8 : 3) * s, L.punta === 'ojo' ? 'ojo' : L.punta === 'cristal' ? 'cristal' : L.punta === 'umbo' ? 'tacha' : tipo]);
  // Hombreras
  if (L.lado && L.lado !== 'cristal' && L.lado !== 'cuerno') for (const cx of [0, W]) out.push([cx, Hs, (L.joya ? 3.2 : 1.9) * s, tipo]);
  // Lados y abrazaderas del travesaño
  for (let i = 0; i < L.tachas; i++) {
    const y = Hs * (L.tachas === 1 ? 0.5 : 0.22 + (i * 0.56) / (L.tachas - 1));
    for (const cx of [0, W]) out.push([cx, y, (L.joya ? 2.9 : 1.7) * s, tipo]);
  }
  for (const cx of [0, W]) out.push([cx, 0, (L.joya ? 2.6 : 1.8) * s, tipo]);
  return out;
}

/** Capa con relieve: la máscara pintada con `pinta` y con canto de luz arriba a la izquierda y de sombra abajo a la derecha. */
function pieza(mascara, pinta, cantos, luz = 'rgb(255, 255, 255)') {
  const { width: w, height: h } = mascara;
  const capa = lienzo(w, h);
  const c = capa.getContext('2d');
  c.drawImage(mascara, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  pinta(c);
  for (const [d, aLuz, aSombra] of cantos) {
    for (const [sx, color, alfa] of [[1, luz, aLuz], [-1, 'rgb(4, 6, 12)', aSombra]]) {
      const canto = lienzo(w, h);
      const k = canto.getContext('2d');
      k.drawImage(mascara, 0, 0);
      k.globalCompositeOperation = 'destination-out';
      k.drawImage(mascara, sx * d * 0.7, sx * d);
      k.globalCompositeOperation = 'source-in';
      k.fillStyle = color;
      k.fillRect(0, 0, w, h);
      c.globalAlpha = alfa;
      c.drawImage(canto, 0, 0);
    }
  }
  c.globalAlpha = 1;
  return capa;
}

/** Azar repetible (el mismo dibujo cada vez que se pinta la liga). */
function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * La textura del material sobre el metal ya coloreado (`k` pinta solo donde
 * hay metal; coordenadas del paño, con `x0,y0,ww,hh` la caja del lienzo).
 */
function textura(k, G, x0, y0, ww, hh) {
  const { L, s } = G;
  const r = azar(977 + G.tier * 131);
  const sitio = () => [x0 + r() * ww, y0 + r() * hh];
  const area = (ww * hh) / 1000;
  const motas = (n, radio, color) => {
    k.fillStyle = color;
    for (let i = 0; i < n; i++) {
      const [px, py] = sitio();
      disco(k, px, py, radio[0] + r() * (radio[1] - radio[0]));
    }
  };
  const manchas = (n, radio, col, a) => {
    for (let i = 0; i < n; i++) {
      const [px, py] = sitio();
      const R = radio[0] + r() * (radio[1] - radio[0]);
      const g = k.createRadialGradient(px, py, 0, px, py, R);
      g.addColorStop(0, rgb(col, a));
      g.addColorStop(1, rgb(col, 0));
      k.fillStyle = g;
      k.fillRect(px - R, py - R, R * 2, R * 2);
    }
  };
  /** Golpes de martillo: hoyuelo oscuro con su canto de luz. */
  const batido = (n, radio, aOsc, aLuz) => {
    for (let i = 0; i < n; i++) {
      const [px, py] = sitio();
      const R = (radio[0] + r() * (radio[1] - radio[0])) * s;
      k.fillStyle = `rgba(0, 0, 0, ${aOsc})`;
      disco(k, px, py, R);
      k.fillStyle = `rgba(255, 255, 255, ${aLuz})`;
      disco(k, px + R * 0.3, py + R * 0.34, R * 0.72);
      k.fillStyle = `rgba(0, 0, 0, ${aOsc * 0.5})`;
      disco(k, px + R * 0.12, py + R * 0.14, R * 0.5);
    }
  };
  /** Rayas finas del cepillado (horizontales). */
  const cepillado = (n, a) => {
    for (let i = 0; i < n; i++) {
      const [px, py] = sitio();
      k.fillStyle = r() < 0.5 ? `rgba(255, 255, 255, ${a * (0.4 + r() * 0.6)})` : `rgba(0, 0, 0, ${a * (0.4 + r() * 0.6)})`;
      k.fillRect(px, py, (10 + r() * 40) * s, 0.6);
    }
  };
  /** Bandas de reflejo del pulido (en diagonal). */
  const reflejos = (n, a, col = BLANCO) => {
    k.save();
    k.transform(1, 0, -0.55, 1, 0, 0);
    for (let i = 0; i < n; i++) {
      const cx = x0 + ((i + 0.35 + r() * 0.3) / n) * (ww + hh * 0.55);
      const w = (9 + r() * 12) * s;
      const g = k.createLinearGradient(cx - w, 0, cx + w, 0);
      g.addColorStop(0, rgb(col, 0));
      g.addColorStop(0.5, rgb(col, a * (0.7 + r() * 0.3)));
      g.addColorStop(1, rgb(col, 0));
      k.fillStyle = g;
      k.fillRect(cx - w, y0, w * 2, hh);
    }
    k.restore();
  };
  /** Filete grabado a lo largo del marco (surco oscuro con su canto de luz). */
  const filete = (colLuz, aLuz, aOsc) => {
    k.lineJoin = 'miter';
    k.lineWidth = Math.max(0.8, 1.1 * s);
    k.strokeStyle = `rgba(0, 0, 0, ${aOsc})`;
    contorno(k, G);
    k.stroke();
    k.save();
    k.translate(0.7 * s, 0.9 * s);
    k.strokeStyle = rgb(colLuz, aLuz);
    k.lineWidth = Math.max(0.6, 0.8 * s);
    contorno(k, G);
    k.stroke();
    k.restore();
  };
  switch (L.mat) {
    case 'hierro':
      // Forjado: manchas de fragua, picado, golpes de martillo y óxido
      manchas(Math.round(area * 0.55), [6 * s, 15 * s], [0, 0, 0], 0.3);
      manchas(Math.round(area * 0.3), [5 * s, 12 * s], [210, 216, 228], 0.13);
      manchas(Math.round(area * 0.2), [4 * s, 11 * s], [146, 78, 36], 0.34);
      batido(Math.round(area * 1.1), [1.4, 3.2], 0.2, 0.09);
      motas(Math.round(area * 22), [0.3, 0.85], 'rgba(0, 0, 0, 0.3)');
      motas(Math.round(area * 9), [0.3, 0.7], 'rgba(226, 232, 244, 0.2)');
      break;
    case 'acero':
      // Acero liso: cepillado y un grano fino
      cepillado(Math.round(area * 5), 0.11);
      motas(Math.round(area * 8), [0.3, 0.7], 'rgba(0, 0, 0, 0.16)');
      reflejos(2, 0.14);
      break;
    case 'bronce':
      // Batido a martillo, con pátina verde en los huecos
      batido(Math.round(area * 2.6), [1.5, 3.4], 0.15, 0.17);
      manchas(Math.round(area * 0.22), [5 * s, 13 * s], [56, 150, 128], 0.26);
      manchas(Math.round(area * 0.3), [5 * s, 12 * s], [40, 16, 4], 0.26);
      motas(Math.round(area * 8), [0.3, 0.7], 'rgba(40, 14, 0, 0.24)');
      reflejos(2, 0.2, [255, 232, 196]);
      break;
    case 'plata':
      // Pulida: reflejos limpios y un filete grabado
      reflejos(4, 0.5);
      manchas(Math.round(area * 0.2), [6 * s, 14 * s], [60, 90, 150], 0.14);
      filete(BLANCO, 0.55, 0.32);
      break;
    case 'oro': {
      // Bruñido: reflejos cálidos, filete y un granulado de bolitas
      reflejos(3, 0.44, [255, 250, 214]);
      manchas(Math.round(area * 0.2), [6 * s, 14 * s], [150, 70, 0], 0.2);
      filete([255, 250, 210], 0.6, 0.36);
      break;
    }
    case 'platino':
      // Satinado: cepillado fino y un reflejo suave
      cepillado(Math.round(area * 9), 0.1);
      reflejos(2, 0.3, [236, 255, 250]);
      filete([240, 255, 252], 0.5, 0.3);
      break;
    case 'diamante': {
      // Tallado: facetas claras y oscuras, y aristas de luz
      const n = Math.round(area * 3.4);
      for (let i = 0; i < n; i++) {
        const [px, py] = sitio();
        const R = (5 + r() * 11) * s;
        const a0 = r() * TAU;
        const claro = r() < 0.6;
        k.fillStyle = claro ? `rgba(255, 255, 255, ${0.07 + r() * 0.24})` : `rgba(14, 40, 130, ${0.08 + r() * 0.2})`;
        k.beginPath();
        for (let j = 0; j < 3; j++) {
          const a = a0 + (j * TAU) / 3 + (r() - 0.5) * 0.9;
          k[j ? 'lineTo' : 'moveTo'](px + Math.cos(a) * R, py + Math.sin(a) * R);
        }
        k.closePath();
        k.fill();
        if (claro && r() < 0.5) {
          k.strokeStyle = 'rgba(255, 255, 255, 0.3)';
          k.lineWidth = 0.6;
          k.stroke();
        }
      }
      reflejos(3, 0.3, [226, 244, 255]);
      break;
    }
    case 'amatista': {
      // Piedra oscura con vetas de energía
      manchas(Math.round(area * 0.5), [6 * s, 15 * s], [20, 0, 50], 0.34);
      manchas(Math.round(area * 0.25), [5 * s, 12 * s], [255, 170, 250], 0.16);
      k.save();
      k.lineCap = 'round';
      k.lineJoin = 'round';
      k.shadowColor = rgb(L.joya, 0.9);
      k.shadowBlur = 4 * s;
      const n = Math.round(area * 0.45);
      for (let i = 0; i < n; i++) {
        let [px, py] = sitio();
        let a = r() * TAU;
        k.strokeStyle = rgb(mezcla(L.joya, BLANCO, 0.45), 0.34 + r() * 0.3);
        k.lineWidth = (0.5 + r() * 0.6) * s;
        k.beginPath();
        k.moveTo(px, py);
        for (let j = 0; j < 4; j++) {
          a += (r() - 0.5) * 1.5;
          px += Math.cos(a) * (3 + r() * 5) * s;
          py += Math.sin(a) * (3 + r() * 5) * s;
          k.lineTo(px, py);
        }
        k.stroke();
      }
      k.restore();
      reflejos(2, 0.22, [244, 214, 255]);
      break;
    }
    case 'esmalte':
      // Oro bruñido con un filete de esmalte azul que luce
      reflejos(3, 0.46, [255, 250, 214]);
      manchas(Math.round(area * 0.2), [6 * s, 14 * s], [150, 70, 0], 0.2);
      k.save();
      k.lineJoin = 'miter';
      k.shadowColor = rgb(L.joya, 0.95);
      k.shadowBlur = 5 * s;
      k.strokeStyle = rgb(mezcla(L.osc, [0, 0, 0], 0.4), 0.8);
      k.lineWidth = Math.max(1.6, 2.6 * s);
      contorno(k, G);
      k.stroke();
      k.strokeStyle = rgb(mezcla(L.joya, BLANCO, 0.25));
      k.lineWidth = Math.max(0.9, 1.5 * s);
      contorno(k, G);
      k.stroke();
      k.restore();
      break;
    default:
  }
}

const hechos = new Map();

/**
 * El revestimiento de la liga `tier` (-1 sin clasificar, 0-7) para un paño de
 * `w`×`h` px de pantalla con forma de 'banderin' o de 'ficha': un lienzo (a
 * `dpr`) con los márgenes de `margenes()` alrededor. Se guarda: pedirlo otra
 * vez no vuelve a pintar.
 */
export function revestimiento(tier, w, h, forma = 'banderin', dpr = 1) {
  if (!DOC) return null;
  const key = `${tier}|${forma}|${Math.round(w)}|${Math.round(h)}|${dpr}`;
  let c = hechos.get(key);
  if (c) return c;
  const G = geometria(tier, Math.round(w), Math.round(h), forma);
  const { L, s } = G;
  const { m, t, b } = margenes(G.forma, G.forma === 'ficha' ? 1 : s);
  const cw = Math.round((G.W + m * 2) * dpr);
  const ch = Math.round((G.H + t + b) * dpr);
  const coloca = (x) => x.setTransform(dpr, 0, 0, dpr, m * dpr, t * dpr);
  c = lienzo(cw, ch);
  const x = c.getContext('2d');

  // La máscara del metal
  const mk = lienzo(cw, ch);
  const mx = mk.getContext('2d');
  coloca(mx);
  mascaraMetal(mx, G);

  // Resplandor de la liga alrededor (ligas altas)
  if (L.halo > 0) {
    x.save();
    x.shadowColor = rgb(L.base, Math.min(0.9, L.halo + 0.15));
    x.shadowBlur = (8 + L.halo * 10) * dpr * s;
    x.globalAlpha = 0.9;
    x.drawImage(mk, 0, 0);
    x.restore();
    x.save();
    x.globalCompositeOperation = 'destination-out';
    x.drawImage(mk, 0, 0);
    x.restore();
  }

  // Contorno oscuro (la máscara, un punto más ancha) con su sombra sobre el paño
  const borde = lienzo(cw, ch);
  const bx = borde.getContext('2d');
  const d = Math.max(1, dpr * 0.9);
  for (const [ox, oy] of [[-d, 0], [d, 0], [0, -d], [0, d], [-d, -d], [d, d], [-d, d], [d, -d]]) bx.drawImage(mk, ox, oy);
  bx.globalCompositeOperation = 'source-in';
  bx.fillStyle = rgb(mezcla(L.osc, [0, 0, 0], 0.55));
  bx.fillRect(0, 0, cw, ch);
  x.save();
  x.shadowColor = 'rgba(0, 0, 0, 0.6)';
  x.shadowBlur = 5 * dpr * s;
  x.shadowOffsetY = 2.5 * dpr * s;
  x.drawImage(borde, 0, 0);
  x.restore();

  // El metal: luz arriba a la izquierda, vetas hacia abajo, y el travesaño redondo
  const metal = pieza(
    mk,
    (k) => {
      coloca(k);
      const gr = k.createLinearGradient(-m, -t, G.W * 0.7 + m, G.H + b);
      gr.addColorStop(0, rgb(L.luz));
      gr.addColorStop(0.2, rgb(L.base));
      gr.addColorStop(0.46, rgb(mezcla(L.base, L.osc, 0.62)));
      gr.addColorStop(0.6, rgb(mezcla(L.base, L.luz, 0.25)));
      gr.addColorStop(0.82, rgb(mezcla(L.base, L.osc, 0.5)));
      gr.addColorStop(1, rgb(L.osc));
      k.fillStyle = gr;
      k.fillRect(-m, -t, G.W + m * 2, G.H + t + b);
      // Lo que hace de cada metal el suyo: picado, batido, cepillado, facetas, vetas…
      textura(k, G, -m, -t, G.W + m * 2, G.H + t + b);
      if (G.forma !== 'ficha') {
        // El travesaño y sus remates: redondos (claro arriba, oscuro abajo); el hierro, mate
        const alto = 14 * s;
        const lustre = L.mat === 'hierro' ? 0.28 : L.mat === 'acero' || L.mat === 'bronce' ? 0.4 : 0.56;
        const v = k.createLinearGradient(0, -alto, 0, alto);
        v.addColorStop(0, 'rgba(255, 255, 255, 0)');
        v.addColorStop(0.32, `rgba(255, 255, 255, ${lustre})`);
        v.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
        v.addColorStop(0.78, 'rgba(0, 0, 0, 0.46)');
        v.addColorStop(1, 'rgba(0, 0, 0, 0)');
        k.fillStyle = v;
        k.fillRect(-m, -alto, G.W + m * 2, alto * 2);
      }
      k.setTransform(1, 0, 0, 1, 0, 0);
    },
    [[Math.max(1, 1.15 * dpr * s), L.canto[0], L.canto[1]], [Math.max(2, 2.6 * dpr * s), L.canto[0] * 0.28, 0.3]],
    rgb(mezcla(L.luz, [255, 255, 255], 0.6)),
  );
  x.drawImage(metal, 0, 0);

  // Runas de Maestro: marcas de luz grabadas en los lados del marco
  if (L.runas && G.forma !== 'ficha') {
    coloca(x);
    x.save();
    x.strokeStyle = rgb(mezcla(L.joya, [255, 255, 255], 0.35), 0.95);
    x.shadowColor = rgb(L.joya, 0.9);
    x.shadowBlur = 5 * s;
    x.lineWidth = 1.15 * s;
    x.lineCap = 'round';
    x.lineJoin = 'round';
    const marcas = [[[-1.6, -3], [1.6, 0], [-1.6, 3]], [[0, -3.4], [0, 3.4], [1.8, 1.2]], [[-1.7, 0], [0, -3], [1.7, 0], [0, 3], [-1.7, 0]], [[1.6, -3], [-1.6, 0], [1.6, 3]]];
    for (const cx of [0, G.W]) {
      marcas.forEach((pts, i) => {
        const y = G.Hs * (0.2 + i * 0.2);
        x.beginPath();
        pts.forEach(([px, py], j) => x[j ? 'lineTo' : 'moveTo'](cx + px * s, y + py * s));
        x.stroke();
      });
    }
    x.restore();
    x.setTransform(1, 0, 0, 1, 0, 0);
  }

  // Joyas y tachas
  const lista = joyas(G);
  if (L.joya) {
    // Su luz, por debajo
    coloca(x);
    x.save();
    x.globalCompositeOperation = 'lighter';
    for (const [jx, jy, r, tipo] of lista) {
      if (tipo === 'tacha') continue;
      const R = r * (r > 5 * s ? 3 : 2.6);
      const gl = x.createRadialGradient(jx, jy, 0, jx, jy, R);
      gl.addColorStop(0, rgb(L.joya, 0.55 * (0.5 + L.halo)));
      gl.addColorStop(1, rgb(L.joya, 0));
      x.fillStyle = gl;
      x.fillRect(jx - R, jy - R, R * 2, R * 2);
    }
    x.restore();
    x.setTransform(1, 0, 0, 1, 0, 0);
  }
  const jm = lienzo(cw, ch);
  const jx2 = jm.getContext('2d');
  coloca(jx2);
  jx2.fillStyle = '#fff';
  for (const [px, py, r, tipo] of lista) {
    if (tipo === 'tacha') disco(jx2, px, py, r);
    else if (tipo === 'cristal') poli(jx2, [[px, py - r * 1.25], [px + r * 0.78, py - r * 0.45], [px + r * 0.78, py + r * 0.5], [px, py + r * 1.55], [px - r * 0.78, py + r * 0.5], [px - r * 0.78, py - r * 0.45]]);
    else poli(jx2, [[px, py - r * 1.28], [px + r, py], [px, py + r * 1.28], [px - r, py]]);
  }
  const col = L.joya || mezcla(L.osc, [0, 0, 0], 0.25);
  const joya = pieza(
    jm,
    (k) => {
      coloca(k);
      for (const [px, py, r] of lista) {
        const gr = k.createLinearGradient(px - r, py - r * 1.3, px + r, py + r * 1.3);
        if (L.joya) {
          gr.addColorStop(0, rgb(mezcla(col, [255, 255, 255], 0.75)));
          gr.addColorStop(0.45, rgb(col));
          gr.addColorStop(1, rgb(mezcla(col, [0, 0, 20], 0.62)));
        } else {
          gr.addColorStop(0, rgb(mezcla(L.base, L.luz, 0.5)));
          gr.addColorStop(1, rgb(col));
        }
        k.fillStyle = gr;
        k.fillRect(px - r * 1.2, py - r * 1.7, r * 2.4, r * 3.4);
      }
      k.setTransform(1, 0, 0, 1, 0, 0);
    },
    [[Math.max(1, 0.9 * dpr * s), 0.85, 0.55]],
  );
  x.drawImage(joya, 0, 0);
  // Brillos de las joyas (y la pupila del ojo de Maestro)
  coloca(x);
  for (const [px, py, r, tipo] of lista) {
    if (tipo === 'tacha') {
      x.fillStyle = 'rgba(255, 255, 255, 0.45)';
      disco(x, px - r * 0.3, py - r * 0.35, r * 0.34);
      continue;
    }
    if (tipo === 'ojo') {
      x.fillStyle = 'rgba(20, 4, 30, 0.9)';
      x.beginPath();
      x.ellipse(px, py, r * 0.2, r * 0.95, 0, 0, TAU);
      x.fill();
    }
    if (r > 4 * s) {
      // Facetas: la mitad de arriba, más clara
      x.fillStyle = 'rgba(255, 255, 255, 0.2)';
      poli(x, [[px, py - r * 1.15], [px + r * 0.72, py - r * 0.1], [px, py + r * 0.15], [px - r * 0.72, py - r * 0.1]]);
    }
    x.fillStyle = 'rgba(255, 255, 255, 0.9)';
    disco(x, px - r * 0.3, py - r * 0.5, Math.max(0.6, r * 0.17));
  }
  x.setTransform(1, 0, 0, 1, 0, 0);

  // (la máscara del metal y las medidas van con la imagen: las usan los brillos)
  c.metal = mk;
  c.G = G;
  c.margen = { m, t, b };
  c.dpr = dpr;
  if (hechos.size > 40) hechos.delete(hechos.keys().next().value);
  hechos.set(key, c);
  return c;
}

/**
 * Pone el revestimiento de `tier` sobre el paño `banner` en su lienzo `c`
 * (hermano suyo, dentro de un contenedor con `position: relative`), al tamaño
 * que el paño tenga en pantalla; `fx`, si se da, es el lienzo de los brillos
 * (se coloca igual). Devuelve la imagen pintada, o null si aún no se ve.
 */
export function pintaRevestido(banner, c, tier, fx = null) {
  const w = banner.offsetWidth;
  const h = banner.offsetHeight;
  if (!w || !h || !c.offsetParent) return null;
  // La ficha del móvil es más ancha que alta y redonda; el banderín, alto y con punta
  const forma = w > h * 1.6 ? 'ficha' : 'banderin';
  const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  const img = revestimiento(tier, w, h, forma, dpr);
  if (!img) return null;
  const { m, t } = img.margen;
  for (const l of fx ? [c, fx] : [c]) {
    if (l.width !== img.width || l.height !== img.height) {
      l.width = img.width;
      l.height = img.height;
    }
    l.style.width = `${img.width / dpr}px`;
    l.style.height = `${img.height / dpr}px`;
    l.style.left = `${banner.offsetLeft - m}px`;
    l.style.top = `${banner.offsetTop - t}px`;
  }
  const x = c.getContext('2d');
  x.clearRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0);
  return img;
}

// ------------------------------------------------------------------ brillos

const hash = (i) => {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Cuánto sobresale cada remate del extremo del travesaño (su centro de luz), en unidades de `s`. */
const CENTRO_REMATE = { bola: 6, taco: 7, pomo: 12, lanza: 22, sol: 9, ala: 20, cristal: 24, cuerno: 22, corona: 26 };

/** Lo que los brillos necesitan saber de un revestimiento ya pintado (se calcula una vez por imagen). */
function escena(img) {
  if (img.escena) return img.escena;
  const G = img.G;
  const { W, H, Hs, s, ov, g } = G;
  const ficha = G.forma === 'ficha';
  const c = (CENTRO_REMATE[G.L.remate] || 8) * s;
  const remates = ficha ? [[-g * 0.2 - c, H / 2], [W + g * 0.2 + c, H / 2]] : [[-ov - c, 0], [W + ov + c, 0]];
  const hombros = ficha ? [] : [[-9 * s, Hs + 2 * s], [W + 9 * s, Hs + 2 * s]];
  // Por dónde saltan los guiños: joyas, tachas y remates
  const anclas = [...joyas(G).map(([x, y, r]) => [x, y, r]), ...remates.map(([x, y]) => [x, y, 4 * s])];
  // El recorrido del marco, para las luces que lo recorren
  let pts;
  if (ficha) {
    const r = H / 2;
    pts = [];
    for (let i = 0; i <= 8; i++) pts.push([W - r + Math.cos(-Math.PI / 2 + (i / 8) * Math.PI) * r, r + Math.sin(-Math.PI / 2 + (i / 8) * Math.PI) * r]);
    for (let i = 0; i <= 8; i++) pts.push([r + Math.cos(Math.PI / 2 + (i / 8) * Math.PI) * r, r + Math.sin(Math.PI / 2 + (i / 8) * Math.PI) * r]);
    pts.push(pts[0]);
  } else pts = [[0, 0], [W, 0], [W, Hs], [W / 2, H], [0, Hs], [0, 0]];
  const tramos = [];
  let total = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    tramos.push([pts[i], pts[i + 1], total, d]);
    total += d;
  }
  img.escena = { remates, hombros, anclas, tramos, total, punta: ficha ? [W / 2, H + 0.5] : [W / 2, H - s] };
  return img.escena;
}

/** El punto del recorrido en `u` (0-1, da vueltas). */
function enRecorrido(E, u) {
  const d = (((u % 1) + 1) % 1) * E.total;
  for (const [a, b, d0, len] of E.tramos) {
    if (d <= d0 + len) {
      const k = (d - d0) / len;
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    }
  }
  return E.tramos[0][0];
}

/** Un fotograma de los brillos de `v` (su lienzo `fx`, sobre la imagen `img`) en el segundo `t`. */
function pintaBrillos(v, t) {
  const { fx, img } = v;
  const { G, margen, dpr } = img;
  const { W, H, Hs, s } = G;
  const { m, t: mt, b: mb } = margen;
  const B = BRILLOS[G.tier] || BRILLOS[-1];
  const E = escena(img);
  const ficha = G.forma === 'ficha';
  const x = fx.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalCompositeOperation = 'source-over';
  x.globalAlpha = 1;
  x.clearRect(0, 0, fx.width, fx.height);
  const coloca = () => x.setTransform(dpr, 0, 0, dpr, m * dpr, mt * dpr);
  t += v.desfase;

  // El destello que cruza el metal (solo donde hay metal: se recorta con su máscara)
  const b = B.barrido;
  const tb = t % b.cada;
  if (tb < b.dura) {
    const e = 0.5 - 0.5 * Math.cos((Math.PI * tb) / b.dura);
    const ancho = (ficha ? 24 : 44) * s;
    const col = b.col || BLANCO;
    coloca();
    x.transform(1, 0, -0.5, 1, 0, 0);
    const desde = -m - mt * 0.5 - ancho * 2.6;
    const hasta = W + m + (H + mb) * 0.5 + ancho * 2.6;
    const cx = desde + (hasta - desde) * e;
    const banda = (c0, w, color, alfa) => {
      const gr = x.createLinearGradient(c0 - w, 0, c0 + w, 0);
      gr.addColorStop(0, rgb(color, 0));
      gr.addColorStop(0.5, rgb(color, alfa));
      gr.addColorStop(1, rgb(color, 0));
      x.fillStyle = gr;
      x.fillRect(c0 - w, -mt, w * 2, H + mt + mb);
    };
    banda(cx, ancho, col, b.a);
    banda(cx, ancho * 0.28, BLANCO, b.a * 0.9);
    if (b.doble) banda(cx - ancho * 1.7, ancho * 0.7, b.doble, b.a * 0.85);
    if (b.iris) {
      banda(cx - ancho * 1.1, ancho * 0.5, [110, 255, 250], b.a * 0.6);
      banda(cx + ancho * 1.1, ancho * 0.5, [255, 150, 240], b.a * 0.6);
    }
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(img.metal, 0, 0);
  }

  x.globalCompositeOperation = 'lighter';
  coloca();
  const joya = G.L.joya || B.guinoCol || BLANCO;

  // La joya de la punta respira
  if (B.late) {
    const a = 0.5 + 0.5 * Math.sin(t * 2.1);
    pon(x, 1, punto(joya), E.punta[0], E.punta[1], (15 + 7 * a) * s, B.late * (0.22 + 0.3 * a));
  }

  // Luces que recorren el marco, con su estela
  if (B.corre) {
    B.corre.forEach((l, j) => {
      const u = t * l.v + j * 0.5;
      const sello = punto(l.col);
      const r = l.r * (ficha ? 0.75 : 1) * s;
      for (let q = 7; q >= 0; q--) {
        const [px, py] = enRecorrido(E, u - Math.sign(l.v) * q * 0.011);
        pon(x, 1, sello, px, py, r * (1 - q * 0.1), q ? 0.5 * (1 - q / 8) : 0.95);
      }
    });
  }

  if (!ficha) {
    // Oro: los soles de los remates giran despacio y laten
    if (B.soles) {
      E.remates.forEach(([px, py], i) => {
        const a = 0.5 + 0.5 * Math.sin(t * 1.7 + i * 2.2);
        pon(x, 1, selloEstrella(B.guinoCol), px, py, (12 + 4 * a) * s, 0.4 + 0.35 * a, t * 0.5 + i);
        pon(x, 1, punto(B.guinoCol), px, py, (9 + 3 * a) * s, 0.3 + 0.2 * a);
      });
    }
    // Platino: una luz que pasa de ala en ala
    if (B.plumas) {
      [...E.remates, ...E.hombros].forEach(([px, py], i) => {
        const a = Math.max(0, Math.sin(t * 1.3 - i * 1.4)) ** 2;
        pon(x, 1, punto(B.guinoCol), px, py, (13 + 5 * a) * s, 0.55 * a);
      });
    }
    // Diamante: escarcha que cae por los lados
    if (B.escarcha) {
      const sello = punto(B.guinoCol);
      for (let i = 0; i < B.escarcha; i++) {
        const ciclo = 3.4 + hash(i * 2.3) * 3;
        const k = ((t + hash(i * 9.1) * ciclo) % ciclo) / ciclo;
        const px = i % 3 === 0 ? hash(i * 5.1) * W : i % 2 ? W + (hash(i * 1.7) - 0.3) * 16 * s : (0.3 - hash(i * 1.7)) * 16 * s;
        const py = -8 * s + k * H * 0.92;
        const a = Math.sin(Math.PI * k);
        const r = (1.6 + hash(i * 4.4) * 2) * s;
        pon(x, 1, sello, px + Math.sin(t * 1.4 + i) * 2 * s, py, r, a * 0.85);
        if (i % 3 === 1) pon(x, 1, selloEstrella(B.guinoCol), px, py, r * 3.2, a * (0.4 + 0.4 * Math.sin(t * 5 + i)), t + i);
      }
    }
    // Maestro: las runas se encienden una tras otra
    if (B.runas) {
      const sello = punto(joya);
      [0, W].forEach((cx, lado) => {
        for (let i = 0; i < 4; i++) {
          const a = Math.max(0, Math.sin(t * 1.9 - i * 0.95 - lado * 1.3)) ** 3;
          pon(x, 1, sello, cx, Hs * (0.2 + i * 0.2), (6 + 3 * a) * s, a * 0.95);
        }
      });
    }
    // Ascuas que suben por fuera del marco (y de la punta)
    if (B.ascuas) {
      const { n, cols } = B.ascuas;
      for (let i = 0; i < n; i++) {
        const ciclo = 2.4 + hash(i * 3.3) * 2.6;
        const k = ((t + hash(i * 7.7) * ciclo) % ciclo) / ciclo;
        const lado = i % 2 ? 1 : -1;
        let px;
        let py;
        if (i % 4 === 3) {
          px = W / 2 + (hash(i * 1.9) - 0.5) * 30 * s + Math.sin(t * 2.2 + i) * 3 * s;
          py = H + 8 * s - k * 46 * s;
        } else {
          px = (lado > 0 ? W : 0) + lado * (3 + hash(i * 1.9) * 12) * s + Math.sin(t * 2 + i * 1.7) * 3 * s;
          py = Hs + 4 * s - k * (Hs + 16 * s);
        }
        pon(x, 1, punto(cols[i % cols.length]), px, py, (1.5 + hash(i * 5.9) * 2) * s * (1 - k * 0.45), Math.sin(Math.PI * k) ** 0.8 * 0.9);
      }
    }
    // Challenger: llamas azules que tiemblan en hombros y remates
    if (B.llamas) {
      const sello = punto(G.L.joya);
      [...E.hombros, ...E.remates].forEach(([px, py], i) => {
        const f = 0.5 + 0.25 * Math.sin(t * 9 + i * 2.1) + 0.25 * Math.sin(t * 14.3 + i * 0.7);
        pon(x, 1, sello, px + (i % 2 ? 4 : -4) * s, py - 3 * s * f, (11 + 6 * f) * s, 0.34 + 0.3 * f);
      });
    }
  }

  // Guiños: centelleos que saltan de joya en joya
  const A = E.anclas;
  for (let i = 0; i < (B.guinos || 0) && A.length; i++) {
    const cada = B.cadaGuino * (0.8 + 0.5 * hash(i * 3.1));
    const ti = t + i * 1.37;
    const vuelta = Math.floor(ti / cada);
    const k = (ti - vuelta * cada) / 0.75;
    if (k >= 1) continue;
    const [ax, ay, ar] = A[Math.floor(hash(vuelta * 7.3 + i * 3.1) * A.length) % A.length];
    const a = Math.sin(Math.PI * k);
    pon(x, 1, selloEstrella(B.guinoCol), ax, ay, (6 + G.tier * 0.9 + ar * 0.5) * (ficha ? 0.8 : 1) * s * (0.55 + 0.45 * a), a * B.guinoA, k * 0.7);
  }

  // Challenger: de vez en cuando, un fogonazo en la joya de la corona y en los remates
  if (B.fogonazo) {
    const k = (t % B.fogonazo) / 0.95;
    if (k < 1) {
      const a = Math.sin(Math.PI * k);
      pon(x, 1, selloEstrella(B.guinoCol), E.punta[0], E.punta[1], (16 + 26 * a) * (ficha ? 0.6 : 1) * s, a, k * 0.8);
      pon(x, 1, punto(G.L.joya), E.punta[0], E.punta[1], (14 + 16 * a) * (ficha ? 0.6 : 1) * s, a * 0.7);
      for (const [px, py] of E.remates) pon(x, 1, selloEstrella(G.L.joya), px, py, (8 + 12 * a) * (ficha ? 0.6 : 1) * s, a * 0.85, -k * 0.6);
    }
  }
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalAlpha = 1;
}

/** Paños revestidos que se están siguiendo (por su paño) y los que están en pantalla. */
const seguidos = new WeakMap();
const porLienzo = new WeakMap();
const vivos = new Set();
let vigia = null;
let ojo = null;
let raf = 0;
let ultimo = 0;
let cuenta = 0;
let anterior = 0;
let lento = 16;

const seVe = (v) => v.img && v.aLaVista && v.fx.isConnected;

function borra(v) {
  if (v.limpio) return;
  v.fx.getContext('2d').clearRect(0, 0, v.fx.width, v.fx.height);
  v.limpio = true;
}

/** Milisegundos de cada turno de pintado de las luces de Competitivo (insignia y estandarte pintan en el mismo). */
export const TURNO = 1000 / 30;

/** Un fotograma (a unos 30 por segundo) de todos los brillos a la vista; se para solo si no hay ninguno. */
function tic(ahora) {
  raf = 0;
  if (DOC.visibilityState !== 'visible' || sinMovimiento()) {
    for (const v of vivos) borra(v);
    anterior = 0;
    return;
  }
  let alguno = false;
  // Si el equipo va justo (menos de unos 33 fotogramas por segundo, sostenido), los brillos van a la mitad
  if (anterior) lento += (Math.min(100, ahora - anterior) - lento) * 0.05;
  anterior = ahora;
  // (a 30 por segundo y en los mismos fotogramas que la insignia: así la pantalla se recompone la mitad de veces)
  const turno = Math.floor(ahora / TURNO);
  const toca = turno !== ultimo && (lento < 30 || turno % 2 === 0);
  ultimo = turno;
  for (const v of vivos) {
    if (!v.fx.isConnected) {
      vivos.delete(v);
      ojo?.unobserve(v.fx);
      continue;
    }
    if (!seVe(v)) continue;
    alguno = true;
    if (toca) {
      pintaBrillos(v, ahora / 1000);
      v.limpio = false;
    }
  }
  if (alguno) raf = requestAnimationFrame(tic);
  else anterior = 0;
}

function arranca() {
  if (!raf && DOC && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(tic);
}

/**
 * Reviste `banner` con la liga `tier` en el lienzo `c` y lo mantiene al día
 * si el paño cambia de tamaño (otra pantalla, otro nombre, móvil ↔ ordenador).
 * Encima pone (lo crea la primera vez) el lienzo de los brillos, que se anima
 * mientras esté en pantalla.
 */
export function revestir(banner, c, tier) {
  if (!DOC || !banner || !c) return;
  let v = seguidos.get(banner);
  if (!v || v.c !== c) {
    const fx = DOC.createElement('canvas');
    fx.className = 'cp-revestido cp-revestido-fx';
    fx.setAttribute('aria-hidden', 'true');
    c.after(fx);
    v = { banner, c, fx, tier, img: null, aLaVista: typeof IntersectionObserver !== 'function', limpio: true, desfase: hash(++cuenta) * 9 };
    seguidos.set(banner, v);
    porLienzo.set(fx, v);
    vivos.add(v);
    if (typeof IntersectionObserver === 'function') {
      ojo ||= new IntersectionObserver((entradas) => {
        for (const e of entradas) {
          const s = porLienzo.get(e.target);
          if (s) s.aLaVista = e.isIntersecting;
        }
        arranca();
      });
      ojo.observe(fx);
    }
    if (typeof ResizeObserver === 'function') {
      vigia ||= new ResizeObserver((entradas) => {
        for (const e of entradas) {
          const s = seguidos.get(e.target);
          if (!s) continue;
          if (!s.c.isConnected) {
            vigia.unobserve(e.target);
            continue;
          }
          s.img = pintaRevestido(s.banner, s.c, s.tier, s.fx);
          s.limpio = false;
          borra(s);
        }
        arranca();
      });
      vigia.observe(banner);
    }
  }
  v.tier = tier;
  v.img = pintaRevestido(banner, c, tier, v.fx);
  v.limpio = false;
  borra(v);
  arranca();
}

if (DOC) DOC.addEventListener('visibilitychange', () => DOC.visibilityState === 'visible' && arranca());
