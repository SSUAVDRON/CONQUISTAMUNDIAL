// Los dibujos del prototipo: todo a cuadros gordos y hecho aquí, sin imágenes
// de fuera. Cada figura se pinta una vez por país (con su color) y se guarda.
// Una casilla del mapa son 8 cuadros de dibujo.
export const PX = 8;
const TINTA = '#2a2320';

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const mezcla = (a, b, k) => {
  const A = hex(a);
  const B = hex(b);
  return `#${A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
};
const claro = (c, k = 0.35) => mezcla(c, '#fff6dc', k);
const oscuro = (c, k = 0.35) => mezcla(c, '#241a2e', k);

/** Un lienzo de w × h; `fn(r)` lo pinta con r(x, y, ancho, alto, color). Con `borde`, contorno de tinta. */
function figura(w, h, fn, borde = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  fn((x, y, a, b, col) => {
    g.fillStyle = col;
    g.fillRect(x, y, a, b);
  }, g);
  if (!borde) return c;
  const d = g.getImageData(0, 0, w, h);
  const lleno = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d.data[(y * w + x) * 4 + 3] > 200;
  g.fillStyle = TINTA;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!lleno(x, y) && (lleno(x + 1, y) || lleno(x - 1, y) || lleno(x, y + 1) || lleno(x, y - 1))) g.fillRect(x, y, 1, 1);
  return c;
}

const PIEL = '#f3c294';
const PIEL2 = '#d99a6c';
const BOTA = '#5b3b27';
const BOTA2 = '#3f2819';
const HIERRO = '#dfe7ea';
const HIERRO2 = '#97a5b1';
const LATON = '#e9b13f';

/**
 * Un soldadito mirando a la derecha, en 22 × 20. `pose`: quieto, dos pasos y
 * dos del espadazo (arriba y abajo).
 */
function soldado(col, pose) {
  const L = claro(col);
  const D = oscuro(col, 0.32);
  const DD = oscuro(col, 0.55);
  return figura(22, 20, (r) => {
    const paso = pose === 'paso1' ? 1 : pose === 'paso2' ? -1 : 0;
    const y = paso ? 0 : 1; // bota un poco al andar
    // Piernas
    r(6 - (paso > 0 ? 1 : 0), 15, 3, 3 - (paso < 0 ? 1 : 0), BOTA);
    r(10 + (paso > 0 ? 1 : 0), 15, 3, 3 - (paso > 0 ? 1 : 0), BOTA2);
    r(6 - (paso > 0 ? 1 : 0), 17 - (paso < 0 ? 1 : 0), 4, 1, BOTA2);
    // Cuerpo: guerrera con correaje
    r(5, 9 + y, 9, 6, col);
    r(5, 9 + y, 2, 6, L);
    r(12, 9 + y, 2, 6, D);
    r(5, 13 + y, 9, 1, BOTA);
    r(9, 13 + y, 1, 1, LATON);
    r(8, 10 + y, 1, 1, LATON);
    r(8, 12 + y, 1, 1, LATON);
    // Cara
    r(5, 5 + y, 9, 4, PIEL);
    r(5, 5 + y, 2, 4, PIEL2);
    r(9, 6 + y, 1, 2, TINTA);
    r(12, 6 + y, 1, 2, TINTA);
    // Casco de ala
    r(5, 1 + y, 9, 3, col);
    r(6, y, 7, 1, col);
    r(6, 1 + y, 3, 1, L);
    r(4, 4 + y, 11, 1, DD);
    r(5, 3 + y, 9, 1, D);
    // Brazo y espada
    if (pose === 'alza') {
      r(12, 8 + y, 2, 3, D);
      r(13, 7 + y, 2, 2, PIEL);
      r(14, 5 + y, 3, 1, LATON);
      r(15, 0, 2, 5 + y, HIERRO);
      r(16, 0, 1, 5 + y, HIERRO2);
    } else if (pose === 'corta') {
      r(12, 10 + y, 3, 2, D);
      r(14, 10 + y, 2, 2, PIEL);
      r(16, 9 + y, 1, 4, LATON);
      r(17, 10 + y, 4, 2, HIERRO);
      r(17, 11 + y, 4, 1, HIERRO2);
    } else if (pose === 'curra1' || pose === 'curra2') {
      // Trabajando: la espada se queda en casa y sale el martillo
      const b = pose === 'curra1' ? 0 : 4;
      r(12, 9 + y + b / 2, 3, 2, D);
      r(14, 8 + y + b, 2, 2, PIEL);
      if (b) {
        r(16, 13 + y, 3, 1, '#8a5a34');
        r(18, 11 + y, 3, 5, HIERRO2);
        r(18, 11 + y, 3, 1, HIERRO);
      } else {
        r(15, 3 + y, 1, 5, '#8a5a34');
        r(13, 1 + y, 5, 3, HIERRO2);
        r(13, 1 + y, 5, 1, HIERRO);
      }
    } else {
      r(13, 10 + y, 2, 3, D);
      r(13, 12 + y, 2, 2, PIEL);
      r(13, 11 + y, 5, 1, LATON);
      r(15, 5 + y, 2, 6, HIERRO);
      r(16, 5 + y, 1, 6, HIERRO2);
    }
  });
}

/** El defensor: casco cerrado y un escudo más grande que él. */
function defensor(col, pose) {
  const L = claro(col);
  const D = oscuro(col, 0.32);
  const DD = oscuro(col, 0.55);
  return figura(22, 20, (r) => {
    const paso = pose === 'paso1' ? 1 : pose === 'paso2' ? -1 : 0;
    const y = paso ? 0 : 1;
    const e = pose === 'corta' ? 2 : 0; // empuja con el escudo
    r(4 - (paso > 0 ? 1 : 0), 15, 3, 3, BOTA);
    r(8 + (paso > 0 ? 1 : 0), 15, 3, 3, BOTA2);
    r(3, 9 + y, 9, 6, HIERRO2);
    r(3, 9 + y, 2, 6, HIERRO);
    r(3, 13 + y, 9, 1, BOTA);
    // Yelmo con rendija y penacho
    r(3, 2 + y, 9, 7, HIERRO);
    r(3, 2 + y, 2, 7, '#f6fafb');
    r(10, 2 + y, 2, 7, HIERRO2);
    r(6, 5 + y, 6, 2, TINTA);
    r(5, y, 5, 2, col);
    r(3, 1 + y, 3, 2, D);
    // Escudo
    const x = 11 + e;
    r(x, 6 + y, 8, 9, col);
    r(x + 1, 15 + y, 6, 1, col);
    r(x + 2, 16 + y, 4, 1, D);
    r(x, 6 + y, 8, 1, L);
    r(x, 6 + y, 1, 9, L);
    r(x + 7, 7 + y, 1, 8, D);
    r(x + 2, 9 + y, 4, 4, LATON);
    r(x + 3, 10 + y, 2, 2, DD);
    r(x + 1, 7 + y, 1, 1, HIERRO);
    r(x + 6, 7 + y, 1, 1, HIERRO);
    r(x + 1, 14 + y, 1, 1, HIERRO);
    r(x + 6, 14 + y, 1, 1, HIERRO);
  });
}

function tanque(col, pose) {
  const L = claro(col);
  const D = oscuro(col, 0.3);
  const DD = oscuro(col, 0.55);
  return figura(38, 22, (r) => {
    const k = pose === 'paso2' ? 1 : 0;
    const atras = pose === 'corta' ? -2 : 0;
    // Orugas
    r(3, 13, 25, 7, '#3a3433');
    r(5, 12, 21, 1, '#3a3433');
    r(5, 20, 21, 1, '#3a3433');
    for (let i = 0; i < 6; i++) r(4 + i * 4 + k * 2, 12, 2, 1, '#6d6460');
    for (let i = 0; i < 6; i++) r(4 + i * 4 + (1 - k) * 2, 20, 2, 1, '#6d6460');
    for (let i = 0; i < 4; i++) {
      r(5 + i * 6, 14, 4, 5, '#8b807a');
      r(6 + i * 6, 15, 2, 3, '#554c48');
    }
    // Casco
    r(4, 9, 24, 4, col);
    r(4, 9, 24, 1, L);
    r(4, 12, 24, 1, D);
    r(26, 10, 3, 3, D);
    r(6, 10, 3, 2, DD);
    // Torreta y cañón
    r(9, 3, 13, 6, col);
    r(10, 2, 9, 1, L);
    r(9, 3, 3, 6, L);
    r(19, 4, 3, 5, D);
    r(12, 1, 5, 1, DD);
    r(13, 4, 4, 3, LATON);
    r(14, 5, 2, 1, DD);
    r(22 + atras, 5, 11, 2, HIERRO2);
    r(22 + atras, 5, 11, 1, HIERRO);
    r(32 + atras, 4, 3, 4, '#5e5753');
    if (pose === 'corta') {
      r(33, 3, 3, 6, '#ffd55e');
      r(34, 4, 3, 4, '#fff3c4');
    }
  });
}

// --------------------------------------------------------------- edificios

function tejado(r, x, y, w, h, col) {
  // A dos aguas, de cuadros
  for (let i = 0; i < h; i++) r(x + h - 1 - i, y + i, w - 2 * (h - 1 - i), 1, i % 2 ? col : mezcla(col, '#fff6dc', 0.12));
  for (let i = 0; i < h; i++) r(x + w - 2 - (h - 1 - i), y + i, 2, 1, oscuro(col, 0.25));
  r(x + h - 1, y, w - 2 * (h - 1), 1, claro(col));
}

const PARED = '#f4e6c8';
const PARED2 = '#d8bf96';
const LUZ = '#ffd977';

const casa = (col) =>
  figura(18, 18, (r) => {
    r(12, 2, 2, 4, '#8d6a55');
    r(3, 9, 12, 7, PARED);
    r(12, 9, 3, 7, PARED2);
    tejado(r, 1, 4, 16, 6, col);
    r(5, 12, 3, 4, '#7a4c30');
    r(7, 14, 1, 1, LATON);
    r(10, 11, 3, 3, LUZ);
    r(11, 11, 1, 3, '#b98b4a');
  });

const ciudad = (col) =>
  figura(40, 40, (r) => {
    const torre = (x, y, w, h, c, v) => {
      r(x, y, w, h, c);
      r(x + w - 3, y, 3, h, mezcla(c, '#241a2e', 0.18));
      for (let j = y + 3; j < y + h - 4; j += 4) for (let i = x + 2; i < x + w - 3; i += 4) r(i, j, 2, 2, (i * 7 + j * 3) % 5 < v ? LUZ : '#6f7f8f');
    };
    torre(4, 15, 11, 22, '#e8d3ad', 3);
    r(3, 13, 13, 2, col);
    torre(25, 11, 11, 26, '#d9c7b4', 4);
    r(24, 9, 13, 2, col);
    r(30, 4, 1, 5, HIERRO2);
    torre(13, 6, 13, 31, PARED, 4);
    tejado(r, 11, 1, 17, 6, col);
    r(17, 31, 5, 6, '#7a4c30');
    r(19, 31, 1, 6, '#5a3520');
    r(6, 33, 4, 4, col);
    r(28, 33, 5, 4, col);
    r(2, 37, 36, 1, '#b7a27c');
  });

const fabrica = (col) =>
  figura(40, 34, (r) => {
    r(6, 2, 5, 18, '#a8543c');
    r(9, 2, 2, 18, '#7f3d2c');
    r(5, 2, 7, 2, '#d9cbb8');
    r(6, 8, 5, 1, '#d9cbb8');
    // Tejado de sierra
    for (let k = 0; k < 3; k++) for (let i = 0; i < 6; i++) r(12 + k * 8 + i, 17 - i, 8 - i, 1, i > 1 ? col : oscuro(col, 0.2));
    for (let k = 0; k < 3; k++) r(17 + k * 8, 13, 2, 4, '#cfe3e6');
    r(4, 18, 32, 13, '#c9836a');
    r(4, 18, 32, 1, '#e3a58c');
    r(31, 18, 5, 13, '#a5634d');
    for (let i = 0; i < 4; i++) {
      r(7 + i * 6, 21, 4, 4, LUZ);
      r(8 + i * 6, 21, 1, 4, '#b98b4a');
    }
    r(24, 26, 8, 5, '#5a4338');
    r(24, 27, 8, 1, '#7d6153');
    r(24, 29, 8, 1, '#7d6153');
  });

const puerto = (col) =>
  figura(40, 34, (r) => {
    // Almacén
    r(3, 16, 16, 12, '#e6c99a');
    r(16, 16, 3, 12, '#c4a272');
    tejado(r, 1, 10, 20, 7, col);
    r(7, 21, 6, 7, '#5f7d8c');
    r(9, 21, 1, 7, '#466070');
    // Muelle
    r(1, 28, 38, 3, '#9b6b43');
    for (let i = 0; i < 9; i++) r(3 + i * 4, 28, 1, 3, '#74492b');
    r(6, 31, 2, 2, '#5b3b27');
    r(20, 31, 2, 2, '#5b3b27');
    r(33, 31, 2, 2, '#5b3b27');
    // Grúa y caja
    r(26, 6, 3, 22, LATON);
    r(28, 6, 1, 22, '#b67f25');
    r(20, 4, 17, 3, LATON);
    r(20, 6, 17, 1, '#b67f25');
    r(34, 7, 1, 8, '#4a4340');
    r(31, 15, 7, 6, col);
    r(31, 15, 7, 1, claro(col));
    r(34, 15, 1, 6, oscuro(col));
    r(30, 24, 6, 4, '#b98b4a');
  });

const ayto = (col) =>
  figura(46, 44, (r) => {
    const P = '#e9dcc4';
    const Q = '#bfae90';
    // Alas
    r(4, 24, 38, 16, P);
    r(36, 24, 6, 16, Q);
    for (let i = 0; i < 7; i++) r(4 + i * 6, 21, 3, 3, P);
    r(4, 24, 38, 1, '#fffaf0');
    // Torre
    r(15, 10, 16, 30, P);
    r(26, 10, 5, 30, Q);
    for (let i = 0; i < 4; i++) r(14 + i * 5, 7, 3, 3, i > 2 ? Q : P);
    r(14, 9, 18, 2, col);
    r(20, 14, 6, 6, '#fffaf0');
    r(22, 15, 1, 3, TINTA);
    r(23, 17, 2, 1, TINTA);
    // Puerta y estandartes
    r(19, 30, 8, 10, '#7a4c30');
    r(20, 28, 6, 2, '#7a4c30');
    r(22, 28, 1, 12, '#5a3520');
    r(8, 27, 4, 8, col);
    r(9, 35, 2, 1, col);
    r(33, 27, 4, 8, col);
    r(34, 35, 2, 1, col);
    r(22, 0, 1, 7, '#6b4a32');
    r(2, 40, 42, 2, '#a89878');
  });

/** La bandera de ataque, ondeando (3 posturas). */
const bandera = (col, k) =>
  figura(20, 28, (r) => {
    r(3, 2, 2, 24, '#7a4c30');
    r(3, 1, 2, 1, LATON);
    r(1, 25, 6, 2, '#5a3520');
    for (let i = 0; i < 13; i++) {
      const y = 3 + [0, 0, 1, 1, 1, 0, 0, -1, -1, 0, 0, 1, 1][(i + k * 4) % 13];
      r(5 + i, y, 1, 10, i % 13 > 9 ? oscuro(col, 0.15) : col);
      r(5 + i, y, 1, 1, claro(col));
      r(5 + i, y + 9, 1, 1, oscuro(col, 0.3));
      r(5 + i, y + 4, 1, 2, '#fff6dc');
    }
  });

const moneda = () =>
  figura(12, 12, (r) => {
    r(3, 1, 6, 10, LATON);
    r(1, 3, 10, 6, LATON);
    r(2, 2, 8, 8, LATON);
    r(3, 2, 4, 1, '#ffe7a6');
    r(2, 3, 1, 4, '#ffe7a6');
    r(5, 4, 2, 4, '#a96f1b');
  });

const cara = (k) =>
  figura(16, 16, (r) => {
    const c = k === 2 ? '#ffd45c' : k === 1 ? '#f3c25f' : '#e59a63';
    r(4, 1, 8, 14, c);
    r(1, 4, 14, 8, c);
    r(2, 2, 12, 12, c);
    r(5, 5, 2, 3, TINTA);
    r(9, 5, 2, 3, TINTA);
    if (k === 2) {
      r(4, 9, 1, 1, TINTA);
      r(5, 10, 6, 2, TINTA);
      r(11, 9, 1, 1, TINTA);
      r(6, 11, 4, 1, '#d8523f');
    } else if (k === 1) r(5, 11, 6, 1, TINTA);
    else {
      r(5, 10, 6, 1, TINTA);
      r(4, 11, 1, 1, TINTA);
      r(11, 11, 1, 1, TINTA);
    }
  });

const guardado = new Map();
/** Dibujo `que` con el color `col` en la postura `pose`, pintado una sola vez. */
export function dibujo(que, col = '#888888', pose = 0) {
  const k = `${que}|${col}|${pose}`;
  let c = guardado.get(k);
  if (!c) {
    c = { soldado, defensor, tanque, casa, ciudad, fabrica, puerto, ayto, bandera, moneda, cara: (_, p) => cara(p) }[que](col, pose);
    guardado.set(k, c);
  }
  return c;
}

// --------------------------------------------------------------- terreno

const RUIDO = (x, y, s = 0) => {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + s * 1013 + 1274126177, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export { RUIDO as ruido };

/** El mapa entero pintado una vez: mar, orilla, prado, árboles en las colinas y picos. */
export function pintaTerreno(m, W, H) {
  const c = document.createElement('canvas');
  c.width = W * PX;
  c.height = H * PX;
  const g = c.getContext('2d');
  const r = (x, y, a, b, col) => {
    g.fillStyle = col;
    g.fillRect(x, y, a, b);
  };
  const T = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : m.terreno[y * W + x]);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = T(x, y);
      const X = x * PX;
      const Y = y * PX;
      const n = RUIDO(x, y);
      if (!t) {
        // Mar: más claro junto a la costa
        let d = 4;
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (T(x + dx, y + dy)) d = Math.min(d, Math.max(Math.abs(dx), Math.abs(dy)));
        const canto = Math.min(x, y, W - 1 - x, H - 1 - y);
        r(X, Y, PX, PX, mezcla('#3f8fa5', ['#7cc4c6', '#7cc4c6', '#5cadb8', '#4a9cae', '#3f8fa5'][d], Math.min(1, canto / 5)));
        if (n < 0.05) r(X + 1, Y + 3, 5, 1, '#8fd0d0');
        else if (n > 0.96) r(X + 2, Y + 5, 4, 1, '#368299');
        continue;
      }
      const isla = m.isla[y * W + x];
      const canto = Math.min(x, y, W - 1 - x, H - 1 - y);
      const base = isla ? mezcla('#3f8fa5', '#b9c3a0', Math.min(1, canto / 5)) : t === 1 ? (n < 0.5 ? '#a9c878' : '#a3c372') : t === 2 ? '#93b364' : '#a99d86';
      r(X, Y, PX, PX, base);
      // Cantos de playa hacia el mar
      const playa = isla ? mezcla('#3f8fa5', '#cdc9ab', Math.min(1, canto / 5)) : '#ecd9a0';
      if (!T(x, y - 1)) r(X, Y, PX, 1, playa);
      if (!T(x - 1, y)) r(X, Y, 1, PX, playa);
      if (!T(x + 1, y)) r(X + PX - 1, Y, 1, PX, playa);
      if (!T(x, y + 1)) {
        r(X, Y + PX - 2, PX, 2, playa);
        r(X, Y + PX, PX, 2, '#4f97a3');
      }
      if (isla) continue;
      if (t === 1) {
        if (n < 0.16) {
          r(X + 2, Y + 3, 1, 2, '#7fa552');
          r(X + 3, Y + 2, 1, 3, '#7fa552');
          r(X + 5, Y + 4, 1, 2, '#7fa552');
        } else if (n > 0.95) {
          r(X + 3, Y + 3, 1, 1, '#fff2c9');
          r(X + 5, Y + 5, 1, 1, '#f3a6a0');
        }
      }
    }
  }
  // Árboles y picos, de arriba abajo, encima de todo lo demás
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = T(x, y);
      if (t < 2 || m.isla[y * W + x]) continue;
      const X = x * PX;
      const Y = y * PX;
      const n = RUIDO(x, y, 3);
      if (t === 2 && n < 0.6) {
        const o = (n * 40) % 3 | 0;
        r(X + 3 + o, Y + 5, 1, 2, '#6b4a32');
        r(X + 1 + o, Y + 1, 5, 4, '#4f7f3f');
        r(X + 2 + o, Y, 3, 1, '#4f7f3f');
        r(X + 2 + o, Y + 1, 2, 1, '#77a653');
        r(X + 5 + o, Y + 2, 1, 3, '#3d6632');
      } else if (t === 3) {
        for (let i = 0; i < 7; i++) {
          r(X + 4 - (i >> 1) - 1, Y - 2 + i, 2 + i, 1, i < 2 ? '#fdfbf3' : '#8f8475');
          r(X + 4 + (i >> 1), Y - 2 + i, 1 + (i >> 1), 1, i < 2 ? '#d9dfe0' : '#6d6458');
        }
      }
    }
  }
  return c;
}
