// Lo que rodea a los emblemas de liga (src/arte-rangos.js) cuando la insignia
// está viva, y el emblema de «Sin clasificar», que se dibuja aquí (no hay arte
// para él: es un escudo en blanco con un interrogante forjado).
//
// Cada liga se mueve a su manera, pensada sobre su dibujo:
//   Hierro      ascuas de fragua y un brillo frío en la cimera del yelmo
//   Bronce      ascuas cálidas y un destello en el umbo del escudo
//   Plata       centelleos de estrella por el marco y la melena
//   Oro         rayos de sol que giran detrás, chispas y centelleos en las puntas
//   Platino     los ojos del yelmo se encienden, dos luces orbitan el aro
//   Diamante    rayos de hielo, destellos en las puntas del cristal y escarcha que cae
//   Maestro     un círculo de runas que gira, el ojo del dragón arde, llamas violetas
//   Challenger  rayos de oro y azul, llamas azules, cometas en órbita y una onda de luz
//   Sin clasificar  el interrogante respira y sube polvo de luz
//
// Todo se pinta con sellos ya dibujados (un punto de luz, una estrella, una
// corona de rayos por color): por fotograma solo hay `drawImage`, nada de
// degradados nuevos. Solo interfaz: no toca la partida.

const TAU = Math.PI * 2;
const rgb = (c, a = 1) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
const hash = (i) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const DOC = typeof document !== 'undefined' ? document : null;

// ------------------------------------------------------------------ sellos

const sellos = new Map();
function sello(key, size, draw) {
  let c = sellos.get(key);
  if (!c) {
    c = DOC.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    sellos.set(key, c);
  }
  return c;
}

/** Punto de luz: núcleo blanco y halo del color. */
export const punto = (col) =>
  sello(`p${col}`, 48, (x, n) => {
    const g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    g.addColorStop(0, 'rgba(255, 255, 255, 1)');
    g.addColorStop(0.22, rgb(col, 0.9));
    g.addColorStop(0.6, rgb(col, 0.22));
    g.addColorStop(1, rgb(col, 0));
    x.fillStyle = g;
    x.fillRect(0, 0, n, n);
  });

/** Estrella de cuatro puntas (un centelleo). */
export const estrella = (col) =>
  sello(`e${col}`, 96, (x, n) => {
    const h = n / 2;
    x.translate(h, h);
    const halo = x.createRadialGradient(0, 0, 0, 0, 0, h * 0.5);
    halo.addColorStop(0, rgb(col, 0.75));
    halo.addColorStop(1, rgb(col, 0));
    x.fillStyle = halo;
    x.fillRect(-h, -h, n, n);
    for (let k = 0; k < 2; k++) {
      const g = x.createLinearGradient(-h, 0, h, 0);
      g.addColorStop(0, rgb(col, 0));
      g.addColorStop(0.5, 'rgba(255, 255, 255, 1)');
      g.addColorStop(1, rgb(col, 0));
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(-h, 0);
      x.quadraticCurveTo(0, -h * 0.09, h, 0);
      x.quadraticCurveTo(0, h * 0.09, -h, 0);
      x.fill();
      x.rotate(Math.PI / 2);
    }
  });

/** Corona de `n` rayos que se apagan hacia fuera (`ancho`: media anchura en radianes). */
const corona = (col, n, ancho) =>
  sello(`c${col}|${n}|${ancho}`, 256, (x, size) => {
    const h = size / 2;
    x.translate(h, h);
    const g = x.createRadialGradient(0, 0, h * 0.18, 0, 0, h);
    g.addColorStop(0, rgb(col, 0));
    g.addColorStop(0.3, rgb(col, 0.9));
    g.addColorStop(1, rgb(col, 0));
    x.fillStyle = g;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const w = ancho * (i % 2 ? 0.6 : 1);
      x.beginPath();
      x.moveTo(0, 0);
      x.arc(0, 0, h, a - w, a + w);
      x.closePath();
      x.fill();
    }
  });

/** Pone un sello centrado en (x, y) con radio r, opacidad a (sobre la base A) y giro. */
export function pon(ctx, A, img, x, y, r, a, rot = 0) {
  if (a <= 0.004 || r <= 0) return;
  ctx.globalAlpha = A * Math.min(1, a);
  if (rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.drawImage(img, -r, -r, r * 2, r * 2);
    ctx.restore();
  } else ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
}

// ------------------------------------------------------- guion de cada liga
// Coordenadas en unidades de insignia: el emblema ocupa x∈[-64, 64], y∈[-70, 58].

const ORO = [255, 220, 120];
const HIELO = [170, 210, 255];
export const GUION = {
  // Sin clasificar
  '-1': {
    rayos: [{ col: [150, 184, 232], n: 10, ancho: 0.06, r: 80, a: [0.08, 0.03], w: 0.05 }],
    chispas: { n: 6, cols: [[190, 214, 240]], r: [0.8, 1.5], v: [0.07, 0.07], a: 0.55, ancho: 84 },
    aliento: { x: 0, y: -9, r: 34, col: [170, 205, 245], a: [0.1, 0.16], w: 1.7 },
    luces: [{ x: 0, y: -21, s: 10, col: [215, 232, 255], cada: 6.5, fase: 0.3 }],
  },
  // Hierro
  0: {
    rayos: [{ col: [176, 184, 200], n: 10, ancho: 0.07, r: 80, a: [0.08, 0.03], w: 0.05 }],
    chispas: { n: 5, cols: [[255, 150, 80], [255, 196, 130]], r: [0.7, 1.4], v: [0.1, 0.1], a: 0.6, ancho: 80 },
    luces: [{ x: -2, y: -40, s: 12, col: [214, 226, 240], cada: 5.5, fase: 0 }],
  },
  // Bronce
  1: {
    rayos: [{ col: [236, 156, 92], n: 10, ancho: 0.08, r: 82, a: [0.11, 0.04], w: 0.06 }],
    chispas: { n: 7, cols: [[255, 160, 80], [255, 212, 140]], r: [0.8, 1.6], v: [0.12, 0.12], a: 0.7, ancho: 90 },
    luces: [
      { x: -1, y: -9, s: 15, col: [255, 214, 160], cada: 4.2, fase: 0 },
      { x: 30, y: -34, s: 8, col: [255, 214, 160], cada: 6.4, fase: 0.5 },
    ],
  },
  // Plata
  2: {
    rayos: [{ col: [212, 224, 244], n: 12, ancho: 0.07, r: 84, a: [0.14, 0.05], w: 0.07 }],
    chispas: { n: 5, cols: [[222, 234, 255]], r: [0.7, 1.3], v: [0.08, 0.08], a: 0.6, ancho: 96 },
    luces: [
      { x: 0, y: -64, s: 13, col: [230, 240, 255], cada: 3.8, fase: 0 },
      { x: -53, y: -45, s: 10, col: [230, 240, 255], cada: 4.6, fase: 0.35 },
      { x: 54, y: -45, s: 10, col: [230, 240, 255], cada: 4.6, fase: 0.8 },
      { x: 14, y: -34, s: 9, col: [240, 246, 255], cada: 3.1, fase: 0.55 },
      { x: -22, y: 6, s: 8, col: [240, 246, 255], cada: 5.2, fase: 0.15 },
      { x: 26, y: 18, s: 8, col: [240, 246, 255], cada: 4.3, fase: 0.7 },
    ],
  },
  // Oro
  3: {
    rayos: [{ col: ORO, n: 12, ancho: 0.11, r: 84, a: [0.24, 0.07], w: 0.1 }],
    chispas: { n: 10, cols: [ORO, [255, 245, 200]], r: [0.9, 1.8], v: [0.15, 0.13], a: 0.85, ancho: 104 },
    luces: [
      { x: 0, y: -55, s: 15, col: [255, 240, 190], cada: 3.4, fase: 0 },
      { x: -40, y: -32, s: 10, col: [255, 240, 190], cada: 4.4, fase: 0.4 },
      { x: 39, y: -32, s: 10, col: [255, 240, 190], cada: 4.4, fase: 0.75 },
      { x: 0, y: 44, s: 12, col: [255, 240, 190], cada: 3.9, fase: 0.55 },
    ],
  },
  // Platino
  4: {
    rayos: [{ col: [110, 240, 210], n: 10, ancho: 0.07, r: 80, a: [0.13, 0.05], w: -0.07 }],
    chispas: { n: 9, cols: [[120, 255, 220], [205, 255, 242]], r: [0.9, 1.7], v: [0.14, 0.12], a: 0.8, ancho: 100 },
    ojos: [
      { x: -17.1, y: -2.4, r: 4.6 },
      { x: 1.3, y: -2.9, r: 4.2 },
    ],
    ojosCol: [110, 255, 205],
    orbitas: { n: 2, rx: 62, ry: 17, giro: -0.28, w: 1.25, col: [150, 255, 228], cola: 7, r: 3.4, cy: -8 },
    luces: [
      { x: -1, y: -58, s: 13, col: [200, 255, 240], cada: 3.6, fase: 0.1 },
      { x: -1, y: 42, s: 11, col: [200, 255, 240], cada: 4.1, fase: 0.6 },
    ],
  },
  // Diamante
  5: {
    rayos: [
      { col: HIELO, n: 16, ancho: 0.05, r: 88, a: [0.24, 0.06], w: -0.08 },
      { col: [120, 170, 255], n: 8, ancho: 0.1, r: 70, a: [0.14, 0.05], w: 0.05 },
    ],
    chispas: { n: 13, cols: [[150, 200, 255], [232, 245, 255]], r: [0.8, 1.7], v: [0.11, 0.1], a: 0.85, ancho: 112, cae: true },
    luces: [
      { x: 0, y: -64, s: 18, col: [225, 240, 255], cada: 2.9, fase: 0 },
      { x: -48, y: -47, s: 13, col: [225, 240, 255], cada: 3.7, fase: 0.3 },
      { x: 47, y: -47, s: 13, col: [225, 240, 255], cada: 3.7, fase: 0.65 },
      { x: 0, y: 44, s: 12, col: [225, 240, 255], cada: 4.3, fase: 0.5 },
      { x: -8, y: -22, s: 11, col: [240, 248, 255], cada: 2.3, fase: 0.8 },
      { x: 14, y: 4, s: 9, col: [240, 248, 255], cada: 3.3, fase: 0.2 },
    ],
  },
  // Maestro
  6: {
    runas: { r: 61, col: [214, 150, 255], cy: -8 },
    chispas: { n: 15, cols: [[200, 130, 255], [255, 140, 250]], r: [1, 2.4], v: [0.17, 0.15], a: 0.9, ancho: 108, llama: true },
    ojos: [{ x: -19.1, y: -13.8, r: 6.5 }],
    ojosCol: [255, 120, 250],
    luces: [
      { x: -5, y: -56, s: 15, col: [240, 205, 255], cada: 3.2, fase: 0.1 },
      { x: -4, y: 41, s: 13, col: [240, 205, 255], cada: 3.8, fase: 0.6 },
      { x: -49, y: -41, s: 9, col: [240, 205, 255], cada: 5.1, fase: 0.35 },
      { x: 41, y: -42, s: 9, col: [240, 205, 255], cada: 5.1, fase: 0.85 },
    ],
  },
  // Challenger
  7: {
    rayos: [
      { col: [255, 214, 110], n: 14, ancho: 0.09, r: 92, a: [0.26, 0.08], w: 0.09 },
      { col: [90, 170, 255], n: 9, ancho: 0.13, r: 82, a: [0.2, 0.07], w: -0.13 },
    ],
    onda: { cada: 5.4, col: [150, 205, 255], cy: -6 },
    chispas: { n: 20, cols: [[90, 180, 255], [150, 224, 255], [255, 214, 110]], r: [1, 2.6], v: [0.19, 0.17], a: 0.95, ancho: 124, llama: true },
    orbitas: { n: 2, rx: 68, ry: 20, giro: 0.3, w: 1.05, col: [255, 226, 150], cola: 9, r: 4, cy: -6 },
    luces: [
      { x: 2, y: -40, s: 16, col: [190, 228, 255], cada: 2.7, fase: 0 },
      { x: 2.6, y: 41.5, s: 15, col: [190, 228, 255], cada: 3.1, fase: 0.5 },
      { x: 2, y: -61, s: 12, col: [255, 240, 196], cada: 3.9, fase: 0.25 },
      { x: -53, y: -44, s: 10, col: [255, 240, 196], cada: 4.7, fase: 0.7 },
      { x: 57, y: -33, s: 10, col: [255, 240, 196], cada: 4.7, fase: 0.15 },
    ],
  },
};

/**
 * Lo que va DETRÁS del emblema (rayos, runas, onda). `tier`: 0-7, o -1 sin
 * clasificar; `t` en segundos. Se llama con el origen en el centro de la insignia.
 */
export function fxDetras(ctx, tier, t) {
  const F = DOC && GUION[tier];
  if (!F) return;
  const A = ctx.globalAlpha;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (F.rayos) {
    for (let i = 0; i < F.rayos.length; i++) {
      const R = F.rayos[i];
      pon(ctx, A, corona(R.col, R.n, R.ancho), 0, -6, R.r, R.a[0] + R.a[1] * Math.sin(t * 1.3 + i * 2), t * R.w + i);
    }
  }
  if (F.runas) {
    // Dos aros de runas que giran en sentidos contrarios
    const R = F.runas;
    const lat = 0.5 + 0.5 * Math.sin(t * 1.1);
    ctx.lineCap = 'butt';
    for (let k = 0; k < 2; k++) {
      const r = R.r - k * 9;
      const giro = (k ? -0.21 : 0.16) * t;
      ctx.globalAlpha = A * (0.3 + 0.2 * lat) * (k ? 0.7 : 1);
      ctx.strokeStyle = rgb(R.col);
      ctx.lineWidth = k ? 0.9 : 1.3;
      ctx.beginPath();
      ctx.arc(0, R.cy, r, 0, TAU);
      ctx.stroke();
      // Las marcas: trazos cortos y rombos alternos
      const n = k ? 12 : 16;
      for (let i = 0; i < n; i++) {
        const a = giro + (i / n) * TAU;
        const cx = Math.cos(a) * r;
        const cy = R.cy + Math.sin(a) * r;
        if (i % 4 === 0 && !k) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(a);
          ctx.fillStyle = rgb(R.col);
          ctx.beginPath();
          ctx.moveTo(-4.2, 0);
          ctx.lineTo(0, -2.6);
          ctx.lineTo(4.2, 0);
          ctx.lineTo(0, 2.6);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else {
          const l = i % 2 ? 2.4 : 4.2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * (r - l), R.cy + Math.sin(a) * (r - l));
          ctx.lineTo(Math.cos(a) * (r + l), R.cy + Math.sin(a) * (r + l));
          ctx.stroke();
        }
      }
    }
  }
  if (F.onda) {
    // Una onda de luz que sale del centro cada pocos segundos
    const k = (t % F.onda.cada) / 1.5;
    if (k < 1) {
      ctx.globalAlpha = A * (1 - k) * (1 - k) * 0.6;
      ctx.strokeStyle = rgb(F.onda.col);
      ctx.lineWidth = 3.2 * (1 - k) + 0.6;
      ctx.beginPath();
      ctx.arc(0, F.onda.cy, 26 + 62 * (1 - (1 - k) * (1 - k)), 0, TAU);
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.globalAlpha = A;
}

/** Lo que va DELANTE del emblema (chispas, centelleos, ojos, órbitas). `bob`: lo que flota el emblema. */
export function fxDelante(ctx, tier, t, bob = 0) {
  const F = DOC && GUION[tier];
  if (!F) return;
  const A = ctx.globalAlpha;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // El aliento de luz (sin clasificar: el interrogante respira)
  if (F.aliento) {
    const R = F.aliento;
    pon(ctx, A, punto(R.col), R.x, R.y + bob, R.r, R.a[0] + R.a[1] * (0.5 + 0.5 * Math.sin(t * R.w)));
  }

  // Ojos que arden
  if (F.ojos) {
    const img = punto(F.ojosCol);
    for (let i = 0; i < F.ojos.length; i++) {
      const o = F.ojos[i];
      // Late despacio y, de vez en cuando, da una llamarada
      const lat = 0.5 + 0.5 * Math.sin(t * 2.3 + i * 0.4);
      const llama = Math.max(0, Math.sin(t * 0.9 + 1)) ** 8;
      pon(ctx, A, img, o.x, o.y + bob, o.r * (0.85 + 0.25 * lat + 0.9 * llama), 0.5 + 0.3 * lat + 0.2 * llama);
    }
  }

  // Chispas: suben (o caen, la escarcha del diamante); las «llamas» nacen en el contorno
  const S = F.chispas;
  if (S) {
    for (let i = 0; i < S.n; i++) {
      const speed = S.v[0] + hash(i) * S.v[1];
      const ph = (hash(i + 50) + t * speed) % 1;
      let px = (hash(i + 9) - 0.5) * S.ancho;
      // Las llamas se pegan a los lados (no tapan el dibujo del centro)
      if (S.llama) px = Math.sign(px || 1) * (S.ancho * 0.24 + Math.abs(px) * 0.56);
      px += Math.sin(t * 1.3 + i * 1.7) * (S.llama ? 7 : 5);
      const py = S.cae ? -62 + ph * 116 : 46 - ph * 116;
      const a = Math.sin(ph * Math.PI) * S.a * (0.6 + 0.4 * hash(i + 3));
      const r = (S.r[0] + hash(i + 7) * (S.r[1] - S.r[0])) * 3 * (S.llama ? 1.25 - ph * 0.5 : 1);
      pon(ctx, A, punto(S.cols[i % S.cols.length]), px, py, r, a);
    }
  }

  // Luces en órbita, con su cola (la mitad de atrás se ve más floja)
  const O = F.orbitas;
  if (O) {
    const img = punto(O.col);
    const cg = Math.cos(O.giro);
    const sg = Math.sin(O.giro);
    for (let i = 0; i < O.n; i++) {
      for (let j = O.cola; j >= 0; j--) {
        const a = t * O.w + (i / O.n) * TAU - j * 0.085;
        const ex = Math.cos(a) * O.rx;
        const ey = Math.sin(a) * O.ry;
        const fondo = Math.sin(a) < 0 ? 0.38 : 1;
        const k = 1 - j / (O.cola + 1);
        pon(ctx, A, img, ex * cg - ey * sg, O.cy + bob + ex * sg + ey * cg, O.r * (0.45 + 0.75 * k) * (0.75 + 0.25 * fondo), 0.9 * k * k * fondo);
      }
    }
  }

  // Centelleos: cada uno a su ritmo, una estrella que nace, gira un poco y se apaga
  if (F.luces) {
    for (let i = 0; i < F.luces.length; i++) {
      const L = F.luces[i];
      const k = ((t / L.cada + L.fase) % 1) / (0.9 / L.cada);
      if (k >= 1) continue;
      const e = Math.sin(k * Math.PI);
      pon(ctx, A, estrella(L.col), L.x, L.y + bob, L.s * (0.35 + 0.65 * e), e, (k - 0.5) * 0.7);
    }
  }
  ctx.restore();
  ctx.globalAlpha = A;
}

/** Rayos que giran para el ascenso (pantalla de fin): una corona del color de la liga. */
export function rayosDeLiga(ctx, col, x, y, r, a, rot) {
  if (!DOC || a <= 0.004) return;
  const A = ctx.globalAlpha;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  pon(ctx, A, corona(col, 14, 0.07), x, y, r, a, rot);
  pon(ctx, A, corona(col, 7, 0.12), x, y, r * 0.8, a * 0.6, -rot * 0.7);
  ctx.restore();
  ctx.globalAlpha = A;
}

// ------------------------------------------------- emblema «Sin clasificar»
// Un escudo de acero sin blasón (aún no hay liga que pintar en él) con un
// interrogante forjado que guarda una luz fría, y laureles apagados. Se dibuja
// una vez, al doble de la casilla de los emblemas, por capas con relieve (cada
// pieza es una máscara a la que se le sacan el canto de luz y el de sombra), y
// luego se usa como una imagen más.

// En dos tamaños: el pequeño basta para la placa de la portada, y dibujarlo
// cuesta la cuarta parte (es de lo primero que se ve al abrir el juego).
const LADO = 208; // se dibuja en una casilla de 208
let K = 2; // píxeles por unidad del que se está dibujando
const sinArt = new Map(); // K → lienzo

/** La imagen del emblema «Sin clasificar» para verla a `px` píxeles de lado (un lienzo cuadrado), o null fuera del navegador. */
export function arteSinClasificar(px = Infinity) {
  if (!DOC) return null;
  K = px <= LADO ? 1 : 2;
  let c = sinArt.get(K) || sinArt.get(2);
  if (!c) {
    c = lienzo();
    dibujaSinClasificar(c.getContext('2d'));
    sinArt.set(K, c);
  }
  return c;
}

function lienzo() {
  const c = DOC.createElement('canvas');
  c.width = c.height = LADO * K;
  c.getContext('2d').scale(K, K);
  return c;
}

/** Pinta el lienzo `img` tal cual (sin la escala de dibujo) sobre `x`. */
function vuelca(x, img, dx = 0, dy = 0) {
  x.save();
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.drawImage(img, dx * K, dy * K);
  x.restore();
}

/**
 * Una pieza con relieve: `mascara` (su silueta) rellena con `pinta(ctx)` y con
 * los cantos que miran a la luz (arriba a la izquierda) claros y los
 * contrarios oscuros. `cantos`: [desplazamiento, luz, sombra]…
 */
function pieza(mascara, pinta, cantos) {
  const capa = lienzo();
  const c = capa.getContext('2d');
  vuelca(c, mascara);
  c.globalCompositeOperation = 'source-atop';
  pinta(c);
  for (const [d, aLuz, aSombra] of cantos) {
    for (const [sx, color, alfa] of [[1, 'rgb(244, 249, 255)', aLuz], [-1, 'rgb(6, 9, 18)', aSombra]]) {
      const canto = lienzo();
      const k = canto.getContext('2d');
      vuelca(k, mascara);
      k.globalCompositeOperation = 'destination-out';
      vuelca(k, mascara, sx * d * 0.8, sx * d);
      k.globalCompositeOperation = 'source-in';
      k.fillStyle = color;
      k.fillRect(0, 0, 208, 208);
      c.globalAlpha = alfa;
      vuelca(c, canto);
    }
  }
  c.globalAlpha = 1;
  return capa;
}

// El contorno del escudo (mitad derecha; se refleja), la arista del marco y el campo de dentro
const FUERA = [[104, 8], [147, 27], [150, 36], [193, 50], [184, 72], [179, 115], [158, 159], [104, 202]];
const ARISTA = [[104, 18], [152, 40], [177, 52], [171, 112], [151, 154], [104, 192]];
const DENTRO = [[104, 29], [161, 54], [162, 110], [144, 150], [104, 183]];
function trazo(x, pts) {
  x.beginPath();
  x.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) x.lineTo(pts[i][0], pts[i][1]);
  for (let i = pts.length - 2; i > 0; i--) x.lineTo(208 - pts[i][0], pts[i][1]);
  x.closePath();
}

/** El interrogante, con remate de gota, cuello que se afina y un rombo por punto. */
function interrogante(x, color) {
  x.fillStyle = x.strokeStyle = color;
  x.lineCap = 'butt';
  x.lineJoin = 'round';
  // El gancho
  x.beginPath();
  x.arc(104, 80, 25, Math.PI * 1.03, Math.PI * 2.24);
  x.lineWidth = 12.5;
  x.stroke();
  // La gota del remate
  x.beginPath();
  x.arc(79.4, 79.6, 8.4, 0, TAU);
  x.fill();
  // El cuello: del gancho al astil
  const ex = 104 + 25 * Math.cos(Math.PI * 0.24);
  const ey = 80 + 25 * Math.sin(Math.PI * 0.24);
  x.beginPath();
  x.moveTo(ex, ey);
  x.quadraticCurveTo(105, 103, 104, 114);
  x.lineWidth = 11.6;
  x.stroke();
  // El astil, en cuña
  x.beginPath();
  x.moveTo(98.2, 108);
  x.lineTo(109.8, 108);
  x.lineTo(107.2, 131);
  x.lineTo(100.8, 131);
  x.closePath();
  x.fill();
  // El punto: un rombo
  rombo(x, 104, 153, 10.4);
  x.fill();
}
function rombo(x, cx, cy, r) {
  x.beginPath();
  x.moveTo(cx, cy - r);
  x.lineTo(cx + r * 0.86, cy);
  x.lineTo(cx, cy + r);
  x.lineTo(cx - r * 0.86, cy);
  x.closePath();
}

function hoja(x, px, py, ang, largo, ancho) {
  x.save();
  x.translate(px, py);
  x.rotate(ang);
  x.beginPath();
  x.moveTo(0, 0);
  x.bezierCurveTo(largo * 0.2, -ancho * 1.25, largo * 0.72, -ancho * 0.9, largo, 0);
  x.bezierCurveTo(largo * 0.7, ancho * 0.75, largo * 0.25, ancho * 0.85, 0, 0);
  x.closePath();
  const g = x.createLinearGradient(0, -ancho, largo * 0.3, ancho);
  g.addColorStop(0, 'rgb(142, 154, 176)');
  g.addColorStop(0.4, 'rgb(78, 88, 110)');
  g.addColorStop(1, 'rgb(22, 27, 40)');
  x.fillStyle = g;
  x.fill();
  x.lineWidth = 1.2;
  x.strokeStyle = 'rgba(7, 9, 15, 0.9)';
  x.stroke();
  // El nervio (oscuro) y el filo que coge la luz
  x.beginPath();
  x.moveTo(largo * 0.06, 0);
  x.quadraticCurveTo(largo * 0.5, -ancho * 0.12, largo * 0.95, 0);
  x.lineWidth = 0.8;
  x.strokeStyle = 'rgba(8, 10, 18, 0.55)';
  x.stroke();
  x.beginPath();
  x.moveTo(largo * 0.1, -ancho * 0.36);
  x.bezierCurveTo(largo * 0.28, -ancho * 0.98, largo * 0.7, -ancho * 0.72, largo * 0.95, -0.6);
  x.lineWidth = 1;
  x.strokeStyle = 'rgba(214, 224, 242, 0.62)';
  x.stroke();
  x.restore();
}

function laurel(x, lado) {
  // La rama: del pie del escudo hacia fuera y arriba
  const P = (t) => {
    const u = 1 - t;
    return [u * u * 88 + 2 * u * t * 28 + t * t * 14, u * u * 193 + 2 * u * t * 176 + t * t * 100];
  };
  x.save();
  if (lado > 0) {
    x.translate(208, 0);
    x.scale(-1, 1);
  }
  x.lineCap = 'round';
  x.beginPath();
  x.moveTo(88, 193);
  x.quadraticCurveTo(28, 176, 14, 100);
  x.lineWidth = 4;
  x.strokeStyle = 'rgb(12, 15, 23)';
  x.stroke();
  x.lineWidth = 1.8;
  x.strokeStyle = 'rgb(84, 94, 116)';
  x.stroke();
  // De la punta al pie, para que cada hoja monte sobre la siguiente
  const [tx, ty] = P(1);
  hoja(x, tx, ty + 2, -Math.PI / 2 - 0.1, 24, 6.4);
  for (let i = 6; i >= 0; i--) {
    const t = 0.08 + i * 0.142;
    const [px, py] = P(t);
    const [qx, qy] = P(t + 0.02);
    const tan = Math.atan2(qy - py, qx - px);
    const largo = 36 - i * 1.7;
    if (i < 6) hoja(x, px, py, tan + 0.56, largo * 0.82, 7.4); // hacia dentro (asoma tras el escudo)
    hoja(x, px, py, tan - 0.6, largo, 8.8); // hacia fuera
  }
  x.restore();
}

function dibujaSinClasificar(x) {
  x.lineJoin = 'round';

  // ---- Laureles apagados (detrás)
  laurel(x, -1);
  laurel(x, 1);

  // ---- El campo: hundido, azul pizarra oscuro, con la luz fría del interrogante
  trazo(x, ARISTA);
  const campo = x.createLinearGradient(0, 24, 0, 190);
  campo.addColorStop(0, 'rgb(34, 43, 64)');
  campo.addColorStop(0.5, 'rgb(22, 28, 44)');
  campo.addColorStop(1, 'rgb(9, 12, 21)');
  x.fillStyle = campo;
  x.fill();
  x.save();
  trazo(x, ARISTA);
  x.clip();
  const luz = x.createRadialGradient(104, 92, 4, 104, 92, 72);
  luz.addColorStop(0, 'rgba(128, 184, 255, 0.4)');
  luz.addColorStop(0.5, 'rgba(96, 140, 220, 0.13)');
  luz.addColorStop(1, 'rgba(96, 140, 220, 0)');
  x.fillStyle = luz;
  x.fillRect(24, 14, 160, 180);
  // Vetas del acero del campo y un velo de luz en diagonal
  for (let i = 0; i < 22; i++) {
    const px = 46 + hash(i + 2000) * 116;
    const py = 34 + hash(i + 2100) * 140;
    const l = 8 + hash(i + 2200) * 20;
    x.strokeStyle = `rgba(190, 208, 238, ${0.03 + hash(i + 2300) * 0.05})`;
    x.lineWidth = 0.7;
    x.beginPath();
    x.moveTo(px, py);
    x.lineTo(px + l * 0.5, py + l);
    x.stroke();
  }
  const velo = x.createLinearGradient(50, 30, 150, 150);
  velo.addColorStop(0.2, 'rgba(210, 226, 255, 0)');
  velo.addColorStop(0.42, 'rgba(210, 226, 255, 0.07)');
  velo.addColorStop(0.5, 'rgba(210, 226, 255, 0)');
  x.fillStyle = velo;
  x.fillRect(24, 14, 160, 180);
  x.restore();

  // ---- El marco: un aro de planchas de acero, con arista y cantos
  const aro = lienzo();
  {
    const m = aro.getContext('2d');
    trazo(m, FUERA);
    m.fillStyle = '#fff';
    m.fill();
    m.globalCompositeOperation = 'destination-out';
    trazo(m, DENTRO);
    m.fill();
  }
  const marco = pieza(
    aro,
    (c) => {
      // La cara de fuera: clara arriba a la izquierda
      const fuera = c.createLinearGradient(30, 8, 176, 200);
      fuera.addColorStop(0, 'rgb(206, 216, 234)');
      fuera.addColorStop(0.3, 'rgb(140, 152, 176)');
      fuera.addColorStop(0.65, 'rgb(88, 98, 122)');
      fuera.addColorStop(1, 'rgb(42, 48, 66)');
      c.fillStyle = fuera;
      c.fillRect(0, 0, 208, 208);
      // El chaflán de dentro: al revés (arriba mira al suelo; abajo, a la luz)
      trazo(c, ARISTA);
      const chaf = c.createLinearGradient(40, 20, 168, 190);
      chaf.addColorStop(0, 'rgb(40, 47, 66)');
      chaf.addColorStop(0.45, 'rgb(70, 80, 104)');
      chaf.addColorStop(1, 'rgb(148, 162, 190)');
      c.fillStyle = chaf;
      c.fill();
      // El reflejo azul que le llega del interrogante
      const refl = c.createRadialGradient(104, 96, 30, 104, 96, 84);
      refl.addColorStop(0, 'rgba(110, 170, 255, 0.3)');
      refl.addColorStop(1, 'rgba(110, 170, 255, 0)');
      c.fillStyle = refl;
      c.fill();
      // La arista: un hilo de luz y otro de sombra
      c.lineJoin = 'miter';
      trazo(c, ARISTA);
      c.lineWidth = 1.5;
      c.strokeStyle = 'rgba(8, 11, 20, 0.6)';
      c.stroke();
      c.save();
      c.translate(-0.9, -1.1);
      trazo(c, ARISTA);
      c.lineWidth = 0.9;
      c.strokeStyle = 'rgba(240, 246, 255, 0.5)';
      c.stroke();
      c.restore();
      // Manchas de pintura: el metal no es liso
      for (let i = 0; i < 44; i++) {
        const px = 6 + hash(i + 3000) * 196;
        const py = 6 + hash(i + 3100) * 198;
        const r = 5 + hash(i + 3200) * 11;
        const claro = hash(i + 3300) > 0.55;
        const g = c.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, claro ? `rgba(226, 236, 252, ${0.1 + hash(i + 3400) * 0.1})` : `rgba(10, 13, 24, ${0.14 + hash(i + 3400) * 0.16})`);
        g.addColorStop(1, claro ? 'rgba(226, 236, 252, 0)' : 'rgba(10, 13, 24, 0)');
        c.fillStyle = g;
        c.fillRect(px - r, py - r, r * 2, r * 2);
      }
      // Desgaste: picaduras y arañazos
      for (let i = 0; i < 190; i++) {
        const px = 6 + hash(i) * 196;
        const py = 6 + hash(i + 400) * 198;
        const claro = hash(i + 800) > 0.6;
        c.fillStyle = claro ? `rgba(236, 243, 255, ${0.07 + hash(i + 90) * 0.13})` : `rgba(6, 8, 16, ${0.12 + hash(i + 90) * 0.2})`;
        c.beginPath();
        c.arc(px, py, 0.4 + hash(i + 33) * 1.4, 0, TAU);
        c.fill();
      }
      c.lineCap = 'round';
      for (let i = 0; i < 34; i++) {
        const px = 8 + hash(i + 1200) * 192;
        const py = 8 + hash(i + 1300) * 194;
        const a = -0.9 + hash(i + 1400) * 0.7;
        const l = 4 + hash(i + 1500) * 10;
        c.strokeStyle = hash(i + 1600) > 0.5 ? 'rgba(240, 246, 255, 0.2)' : 'rgba(5, 7, 13, 0.3)';
        c.lineWidth = 0.6;
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
        c.stroke();
      }
      // Juntas de las planchas
      c.lineCap = 'butt';
      for (const [ax, ay, bx, by] of [[147, 27, 139, 45], [193, 50, 161, 55], [179, 115, 162, 110], [158, 159, 144, 150], [104, 8, 104, 29], [104, 183, 104, 202]]) {
        for (const lado of ax === 104 ? [1] : [1, -1]) {
          const f = (v) => (lado > 0 ? v : 208 - v);
          c.beginPath();
          c.moveTo(f(ax), ay);
          c.lineTo(f(bx), by);
          c.lineWidth = 1.7;
          c.strokeStyle = 'rgba(6, 8, 16, 0.7)';
          c.stroke();
          c.beginPath();
          c.moveTo(f(ax) + 1.2, ay + 1.3);
          c.lineTo(f(bx) + 1.2, by + 1.3);
          c.lineWidth = 0.8;
          c.strokeStyle = 'rgba(226, 236, 252, 0.34)';
          c.stroke();
        }
      }
    },
    [
      [4.4, 0.2, 0.26],
      [1.7, 0.78, 0.6],
    ],
  );
  // Con su sombra (cae sobre el campo y por fuera) y su filo oscuro
  x.save();
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.shadowColor = 'rgba(0, 0, 0, 0.78)';
  x.shadowBlur = 11 * K;
  x.shadowOffsetX = 2.5 * K;
  x.shadowOffsetY = 5 * K;
  x.drawImage(marco, 0, 0);
  x.restore();
  for (const pts of [FUERA, DENTRO]) {
    trazo(x, pts);
    x.lineWidth = pts === FUERA ? 2.2 : 1.6;
    x.strokeStyle = 'rgb(9, 11, 19)';
    x.stroke();
  }

  // ---- Remaches
  for (const [rx, ry] of [[104, 19], [170, 53], [38, 53], [171, 112], [37, 112], [104, 193]]) {
    x.beginPath();
    x.arc(rx, ry, 3.5, 0, TAU);
    const g = x.createRadialGradient(rx - 1.1, ry - 1.3, 0.2, rx, ry, 3.6);
    g.addColorStop(0, 'rgb(244, 248, 255)');
    g.addColorStop(0.5, 'rgb(132, 144, 168)');
    g.addColorStop(1, 'rgb(30, 36, 52)');
    x.fillStyle = g;
    x.fill();
    x.lineWidth = 0.9;
    x.strokeStyle = 'rgba(5, 7, 13, 0.9)';
    x.stroke();
  }

  // ---- El interrogante forjado
  const silueta = lienzo();
  interrogante(silueta.getContext('2d'), '#fff');
  const signo = pieza(
    silueta,
    (c) => {
      const acero = c.createLinearGradient(74, 52, 132, 166);
      acero.addColorStop(0, 'rgb(252, 254, 255)');
      acero.addColorStop(0.3, 'rgb(206, 222, 246)');
      acero.addColorStop(0.62, 'rgb(134, 156, 196)');
      acero.addColorStop(1, 'rgb(84, 100, 136)');
      c.fillStyle = acero;
      c.fillRect(0, 0, 208, 208);
      // Un velo de luz que lo cruza (bruñido)
      const br = c.createLinearGradient(70, 60, 130, 120);
      br.addColorStop(0.3, 'rgba(255, 255, 255, 0)');
      br.addColorStop(0.5, 'rgba(255, 255, 255, 0.4)');
      br.addColorStop(0.62, 'rgba(255, 255, 255, 0)');
      c.fillStyle = br;
      c.fillRect(0, 0, 208, 208);
    },
    [
      [3.6, 0.3, 0.3],
      [1.5, 0.95, 0.62],
    ],
  );
  // Su resplandor frío sobre el campo, su sombra y su contorno oscuro
  x.save();
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalCompositeOperation = 'lighter';
  x.shadowColor = 'rgba(96, 164, 255, 0.85)';
  x.shadowBlur = 20 * K;
  x.globalAlpha = 0.5;
  x.drawImage(silueta, 0, 0);
  x.restore();
  const borde = lienzo();
  {
    const b = borde.getContext('2d');
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      vuelca(b, silueta, Math.cos(a) * 2, Math.sin(a) * 2);
    }
    b.globalCompositeOperation = 'source-in';
    b.fillStyle = 'rgb(8, 11, 22)';
    b.fillRect(0, 0, 208, 208);
  }
  x.save();
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.shadowColor = 'rgba(0, 0, 0, 0.7)';
  x.shadowBlur = 6 * K;
  x.shadowOffsetX = 2 * K;
  x.shadowOffsetY = 4 * K;
  x.drawImage(borde, 0, 0);
  x.restore();
  vuelca(x, signo);
}
