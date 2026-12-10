// Arte de la pantalla de progreso y recompensas, dibujado con canvas (sin
// imágenes externas): cofres, monedas, marcos, tickets, coronas… con el
// aspecto brillante de los juegos de móvil (degradados, brillos, contorno
// oscuro y sombra suave; la luz siempre llega de arriba a la izquierda), las
// insignias de los rangos militares y el fondo de trincheras al atardecer
// que va detrás de la cabecera.
//
// Cada premio se dibuja en una caja de 100 × 100 unidades centrada en (0, 0)
// que se escala al tamaño pedido. Solo usa el lienzo que le pasan, así que se
// puede importar sin DOM (rewardImage devuelve '' si no hay documento).

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Todo lo que sabe dibujar drawReward. */
export const ARTE_KINDS = [
  'monedas', 'moneda',
  'cofre-suministros', 'cofre-campana', 'cofre-comandante', 'cofre-temporada', 'cofre-cerrado-gris',
  'marco', 'destello', 'cohete', 'ticket', 'corona', 'diana', 'laurel', 'espadas', 'equipo', 'carrito',
  'trofeo', 'insignia', 'mapa', 'ciudad', 'martillo', 'calavera', 'pacto', 'ancla', 'escudo',
];

// ---------------------------------------------------------------- colores

/** Dibujo «bloqueado»: todos los colores salen grises y apagados (sin chispas ni halos). */
let GRIS = false;
const _colores = new Map();

function rgbOf(h) {
  let s = h.slice(1);
  if (s.length === 3) s = s.replace(/./g, '$&$&');
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Color '#rrggbb' con transparencia `a` (en gris si se dibuja bloqueado). */
function col(h, a = 1) {
  const key = `${h}|${a}|${GRIS}`;
  let v = _colores.get(key);
  if (v) return v;
  let [r, g, b] = rgbOf(h);
  if (GRIS) {
    const y = 0.3 * r + 0.59 * g + 0.11 * b;
    [r, g, b] = [y * 0.52 + 20, y * 0.54 + 23, y * 0.58 + 31];
  }
  v = a >= 1 ? `rgb(${r | 0}, ${g | 0}, ${b | 0})` : `rgba(${r | 0}, ${g | 0}, ${b | 0}, ${a})`;
  _colores.set(key, v);
  return v;
}

/** Mezcla de dos colores '#rrggbb' (k = 0 → a, k = 1 → b). */
function mix(a, b, k) {
  const x = rgbOf(a);
  const y = rgbOf(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
}

/** Degradado lineal con paradas [posición, color, alfa?]. */
function lin(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c, a = 1] of stops) g.addColorStop(o, col(c, a));
  return g;
}

/** Degradado radial con paradas [posición, color, alfa?]. */
function rad(ctx, x0, y0, r0, x1, y1, r1, stops) {
  const g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
  for (const [o, c, a = 1] of stops) g.addColorStop(o, col(c, a));
  return g;
}

// Rampas de metal, de la luz a la sombra
const ORO = ['#fff3c4', '#ffd87a', '#d9982b', '#8a5d14'];
const PLATA = ['#ffffff', '#dde6f2', '#97a6bd', '#4a566d'];
const BRONCE = ['#ffdcae', '#e39d5a', '#a6622b', '#5a300f'];
const ACERO = ['#f2f7ff', '#bccbe3', '#6c81a8', '#27365a'];
// Contornos: tinta parda para lo dorado y la madera, azul noche para lo demás
const TINTA = '#1c1106';
const NOCHE = '#0a1022';

/** Degradado de metal en diagonal (luz arriba a la izquierda). */
function metal(ctx, m, x0, y0, x1, y1) {
  return lin(ctx, x0, y0, x1, y1, [[0, m[0]], [0.28, m[1]], [0.7, m[2]], [1, m[3]]]);
}

// ---------------------------------------------------------------- trazos

function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

function oval(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
}

function starPath(ctx, x, y, R, r = R * 0.47, n = 5, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n;
    const d = i % 2 ? r : R;
    if (i) ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    else ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
}

/** Escudo heráldico (punta abajo) de semiancho w y semialto h. */
function shieldPath(ctx, w, h, y = 0) {
  ctx.beginPath();
  ctx.moveTo(-w, y - h);
  ctx.quadraticCurveTo(0, y - h * 1.18, w, y - h);
  ctx.lineTo(w, y + h * 0.05);
  ctx.quadraticCurveTo(w * 0.94, y + h * 0.72, 0, y + h);
  ctx.quadraticCurveTo(-w * 0.94, y + h * 0.72, -w, y + h * 0.05);
  ctx.closePath();
}

/** Perfila el trazado actual (contorno oscuro de grosor w). */
function ink(ctx, w = 2.6, c = TINTA) {
  ctx.lineWidth = w;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = col(c);
  ctx.stroke();
}

/** Brillo: degradado blanco de y0 a y1, recortado al trazado actual. */
function gloss(ctx, x0, y0, x1, y1, a = 0.55) {
  ctx.save();
  ctx.clip();
  ctx.fillStyle = lin(ctx, 0, y0, 0, y1, [[0, '#ffffff', a], [1, '#ffffff', 0]]);
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  ctx.restore();
}

/** Rellena, da brillo arriba y perfila el trazado actual. */
function solid(ctx, fill, box, w = 2.6, c = TINTA, a = 0.5) {
  ctx.fillStyle = fill;
  ctx.fill();
  if (box && a > 0) gloss(ctx, box[0], box[1], box[2], box[1] + (box[3] - box[1]) * 0.5, a);
  if (w > 0) ink(ctx, w, c);
}

/** Línea gruesa con contorno: trazo oscuro ancho y encima el relleno. */
function tube(ctx, path, w, fill, o = 2.4, c = TINTA) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  path();
  ctx.lineWidth = w + o * 2;
  ctx.strokeStyle = col(c);
  ctx.stroke();
  path();
  ctx.lineWidth = w;
  ctx.strokeStyle = fill;
  ctx.stroke();
}

/** Sombra suave en el suelo. */
function shadow(ctx, y = 42, w = 36, h = 6) {
  ctx.save();
  ctx.translate(0, y);
  ctx.scale(1, h / w);
  ctx.fillStyle = rad(ctx, 0, 0, 0, 0, 0, w, [[0, '#000000', 0.45], [0.55, '#000000', 0.2], [1, '#000000', 0]]);
  circle(ctx, 0, 0, w);
  ctx.fill();
  ctx.restore();
}

/** Resplandor redondo (se suma a lo que hay debajo). */
function halo(ctx, x, y, r, c, a) {
  if (GRIS || a <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = rad(ctx, x, y, 0, x, y, r, [[0, c, a], [0.45, c, a * 0.35], [1, c, 0]]);
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

/** Rayos de luz que giran despacio detrás de un premio destacado. */
function rays(ctx, x, y, r, c, a, rot, n = 12) {
  if (GRIS || a <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = rad(ctx, x, y, 0, x, y, r, [[0, c, a], [0.6, c, a * 0.4], [1, c, 0]]);
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const b = rot + (i * TAU) / n;
    ctx.moveTo(x, y);
    ctx.arc(x, y, r, b - 0.1, b + 0.1);
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

/** Chispa de cuatro puntas con halo. */
function sparkle(ctx, x, y, r, a = 1) {
  if (GRIS || a <= 0.03) return;
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.fillStyle = rad(ctx, x, y, 0, x, y, r * 1.3, [[0, '#fffbe8', 0.75], [1, '#ffe7a0', 0]]);
  ctx.fillRect(x - r * 1.3, y - r * 1.3, r * 2.6, r * 2.6);
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.13, y - r * 0.13, x + r, y);
  ctx.quadraticCurveTo(x + r * 0.13, y + r * 0.13, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.13, y + r * 0.13, x - r, y);
  ctx.quadraticCurveTo(x - r * 0.13, y - r * 0.13, x, y - r);
  ctx.fillStyle = col('#ffffff');
  ctx.fill();
  ctx.restore();
}

/** Parpadeo de una chispa (0.1-1) en el momento t. */
const twinkle = (t, ph) => 0.55 + 0.45 * Math.sin(t * 3.3 + ph);

/** Estrella en relieve: sombra abajo a la derecha, cuerpo con luz y contorno. */
function embossStar(ctx, x, y, R, m = ORO, w = 1.6, c = TINTA) {
  starPath(ctx, x + R * 0.08, y + R * 0.12, R);
  ctx.fillStyle = col(m[3], 0.75);
  ctx.fill();
  starPath(ctx, x, y, R);
  ctx.fillStyle = lin(ctx, x - R, y - R, x + R * 0.8, y + R, [[0, m[0]], [0.45, m[1]], [1, m[2]]]);
  ctx.fill();
  if (w > 0) ink(ctx, w, c);
  // faceta de luz (mitad de arriba a la izquierda de cada punta)
  ctx.save();
  ctx.globalAlpha *= 0.45;
  ctx.fillStyle = col('#ffffff');
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * TAU) / 5;
    const b = a - Math.PI / 5;
    if (Math.cos(a - 0.6) < -0.2 && Math.sin(a) > 0.5) continue;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
    ctx.lineTo(x + Math.cos(b) * R * 0.47, y + Math.sin(b) * R * 0.47);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- monedas

/** Moneda de frente (estrella en relieve) de radio r. */
function coinFace(ctx, x, y, r) {
  circle(ctx, x + r * 0.13, y + r * 0.08, r);
  ctx.fillStyle = lin(ctx, x, y - r, x, y + r, [[0, '#c4851f'], [1, '#6e480e']]);
  ctx.fill();
  ink(ctx, Math.max(1.2, r * 0.09));
  circle(ctx, x, y, r);
  ctx.fillStyle = metal(ctx, ORO, x - r, y - r, x + r, y + r);
  ctx.fill();
  ink(ctx, Math.max(1.2, r * 0.09));
  // disco interior hundido (luz al revés que el borde)
  circle(ctx, x, y, r * 0.76);
  ctx.fillStyle = lin(ctx, x - r, y - r, x + r, y + r, [[0, '#d39324'], [0.55, '#f0bb4f'], [1, '#ffe6a0']]);
  ctx.fill();
  ctx.lineWidth = r * 0.07;
  ctx.strokeStyle = col('#8a5d14', 0.75);
  ctx.stroke();
  embossStar(ctx, x, y + r * 0.02, r * 0.5, ORO, Math.max(0.8, r * 0.05), '#6b440b');
  // reflejo en diagonal
  circle(ctx, x, y, r);
  ctx.save();
  ctx.clip();
  ctx.globalAlpha *= 0.4;
  ctx.fillStyle = col('#ffffff');
  ctx.beginPath();
  ctx.moveTo(x - r * 0.9, y - r * 0.1);
  ctx.lineTo(x - r * 0.1, y - r * 0.9);
  ctx.lineTo(x + r * 0.15, y - r * 0.75);
  ctx.lineTo(x - r * 0.75, y + r * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Moneda tumbada (vista desde arriba, con su canto) de radio r. */
function flatCoin(ctx, x, y, r) {
  const ry = r * 0.42;
  const th = r * 0.26;
  const w = Math.max(1.1, r * 0.1);
  // canto
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  ctx.lineTo(x - r, y + th);
  ctx.ellipse(x, y + th, r, ry, 0, Math.PI, 0, true);
  ctx.lineTo(x + r, y);
  ctx.ellipse(x, y, r, ry, 0, 0, Math.PI, false);
  ctx.closePath();
  ctx.fillStyle = lin(ctx, x - r, 0, x + r, 0, [[0, '#f5c560'], [0.3, '#d9982b'], [1, '#6e470d']]);
  ctx.fill();
  ink(ctx, w);
  // estrías del canto
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = col('#6b440b', 0.5);
  ctx.lineWidth = r * 0.05;
  ctx.beginPath();
  for (let a = 0.25; a < Math.PI; a += 0.28) {
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * ry;
    ctx.moveTo(px, py);
    ctx.lineTo(px, py + th);
  }
  ctx.stroke();
  ctx.restore();
  // cara de arriba
  oval(ctx, x, y, r, ry);
  ctx.fillStyle = lin(ctx, x - r, y - ry, x + r * 0.6, y + ry, [[0, '#fff3c4'], [0.4, '#ffd87a'], [1, '#c98a22']]);
  ctx.fill();
  ink(ctx, w);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.42);
  circle(ctx, 0, 0, r * 0.74);
  ctx.lineWidth = r * 0.08;
  ctx.strokeStyle = col('#b07a1c', 0.7);
  ctx.stroke();
  starPath(ctx, 0, 0, r * 0.45);
  ctx.fillStyle = col('#c78b25');
  ctx.fill();
  starPath(ctx, -r * 0.03, -r * 0.05, r * 0.4);
  ctx.fillStyle = col('#ffeaa6');
  ctx.fill();
  ctx.restore();
}

/** Pila de n monedas tumbadas (y = la de abajo). */
function coinStack(ctx, x, y, r, n) {
  for (let i = 0; i < n; i++) flatCoin(ctx, x + ((i * 7) % 3 - 1) * r * 0.05, y - i * r * 0.27, r);
}

function monedas(ctx, o) {
  shadow(ctx, 40, 44, 8);
  coinStack(ctx, 15, 30, 21, 6);
  coinFace(ctx, -12, 2, 24);
  coinStack(ctx, -20, 36, 17, 2);
  flatCoin(ctx, 8, 38, 13);
  sparkle(ctx, -27, -15, 7, twinkle(o.t, 0));
  sparkle(ctx, 30, -6, 5, twinkle(o.t, 2.1));
}

function moneda(ctx, o) {
  shadow(ctx, 44, 30, 5);
  coinFace(ctx, -2, -2, 38);
  sparkle(ctx, -24, -26, 7, twinkle(o.t, 0.4));
  sparkle(ctx, 28, 20, 5, twinkle(o.t, 2.6));
}

// ---------------------------------------------------------------- cofres

const COFRES = {
  'cofre-suministros': { cuerpo: ['#dd9f5e', '#9d5e2b', '#4e2a10'], tabla: '#3a1d08', metal: BRONCE, cierre: ORO, adorno: 'clavos' },
  'cofre-campana': { cuerpo: ['#86c6ff', '#3374cc', '#14306a'], tabla: '#0c2252', metal: PLATA, cierre: ORO, tinta: NOCHE, adorno: 'alas', gema: ['#d6f2ff', '#3aa0ff', '#0c3a8c'] },
  'cofre-comandante': { cuerpo: ['#cf9bff', '#7c37d6', '#33106c'], tabla: '#22084a', metal: ORO, cierre: ORO, adorno: 'corona', gema: ['#f3dcff', '#b46bff', '#4a1496'] },
  'cofre-temporada': { cuerpo: ['#575d78', '#2a2e40', '#10121b'], tabla: '#06070c', metal: ORO, cierre: ORO, brasa: '#ff9d2e', adorno: 'llama', gema: ['#fff0c2', '#ff9d2e', '#a8400a'] },
  'cofre-cerrado-gris': { cuerpo: ['#a0a6b1', '#646a75', '#30343c'], tabla: '#23262c', metal: PLATA, cierre: PLATA, candado: true },
};

/** Fleje de metal (esquinas, bandas) con remaches en los extremos. */
function strap(ctx, m, x, y, w, h, rivets = true) {
  rr(ctx, x, y, w, h, Math.min(w, h) * 0.3);
  solid(ctx, metal(ctx, m, x, y, x + w, y + h), [x, y, x + w, y + h], 2, TINTA, 0.45);
  if (!rivets) return;
  const r = Math.min(w, h) * 0.16;
  const pts = w > h ? [[x + r * 2.4, y + h / 2], [x + w - r * 2.4, y + h / 2]] : [[x + w / 2, y + r * 2.4], [x + w / 2, y + h - r * 2.4]];
  for (const [px, py] of pts) {
    circle(ctx, px, py, r);
    ctx.fillStyle = rad(ctx, px - r * 0.4, py - r * 0.4, 0, px, py, r, [[0, m[0]], [1, m[3]]]);
    ctx.fill();
  }
}

function lidClosedPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(-42, -6);
  ctx.lineTo(-42, -18);
  ctx.bezierCurveTo(-42, -40, 42, -40, 42, -18);
  ctx.lineTo(42, -6);
  ctx.closePath();
}

function lidOpenPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(-42, -10);
  ctx.lineTo(-37, -38);
  ctx.quadraticCurveTo(0, -48, 37, -38);
  ctx.lineTo(42, -10);
  ctx.closePath();
}

function chestLid(ctx, pal, abierto) {
  const [c0, c1, c2] = pal.cuerpo;
  const tinta = pal.tinta || TINTA;
  if (abierto) {
    // tapa echada atrás: se ve por dentro, con las tablas, el marco de
    // metal y abajo la luz dorada del tesoro
    lidOpenPath(ctx);
    ctx.fillStyle = lin(ctx, 0, -46, 0, -10, [[0, mix(c2, '#000000', 0.2)], [0.6, mix(c1, '#000000', 0.2)], [1, mix(c1, '#ffd87a', 0.35)]]);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = col(pal.tabla, 0.6);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const y of [-35, -25]) {
      ctx.moveTo(-44, y + 4);
      ctx.quadraticCurveTo(0, y - 5, 44, y + 4);
    }
    ctx.stroke();
    lidOpenPath(ctx);
    ctx.lineWidth = 10;
    ctx.strokeStyle = metal(ctx, pal.metal, -42, -46, 42, -10);
    ctx.stroke();
    ctx.restore();
    lidOpenPath(ctx);
    ink(ctx, 2.6, tinta);
    return;
  }
  lidClosedPath(ctx);
  ctx.fillStyle = lin(ctx, -42, -34, 30, -4, [[0, mix(c0, '#ffffff', 0.12)], [0.45, c1], [1, c2]]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  // tablas curvas de la tapa
  ctx.strokeStyle = col(pal.tabla, 0.55);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const k of [0.4, 0.72]) {
    ctx.moveTo(-42, -6 - 12 * k - 2);
    ctx.bezierCurveTo(-42, -6 - 34 * k, 42, -6 - 34 * k, 42, -6 - 12 * k - 2);
  }
  ctx.stroke();
  // flejes que pasan por encima de la tapa
  for (const x of [-33, 23]) {
    ctx.fillStyle = metal(ctx, pal.metal, x, -40, x + 10, -6);
    ctx.fillRect(x, -40, 10, 34);
    ctx.strokeStyle = col(TINTA, 0.85);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x, -44, 10, 40);
  }
  ctx.restore();
  lidClosedPath(ctx);
  gloss(ctx, -42, -36, 42, -20, 0.38);
  ink(ctx, 2.6, tinta);
  // reflejo que recorre la curva de la tapa (arriba a la izquierda)
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = col('#ffffff', 0.5);
  ctx.beginPath();
  ctx.moveTo(-36, -21);
  ctx.bezierCurveTo(-34, -31, -20, -34.5, -6, -35.5);
  ctx.stroke();
  ctx.restore();
  // borde de metal de la tapa
  strap(ctx, pal.metal, -44, -12, 88, 8, false);
  chestCrest(ctx, pal);
}

/** Gema tallada en rombo (de la luz a la sombra) con su engaste. */
function gem(ctx, x, y, r, g, m) {
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.25);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r * 1.25);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  if (m) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = r * 0.9;
    ctx.strokeStyle = col(TINTA);
    ctx.stroke();
    ctx.lineWidth = r * 0.5;
    ctx.strokeStyle = metal(ctx, m, x - r, y - r, x + r, y + r);
    ctx.stroke();
  }
  ctx.fillStyle = lin(ctx, x - r, y - r, x + r, y + r, [[0, g[0]], [0.45, g[1]], [1, g[2]]]);
  ctx.fill();
  // faceta de luz
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.25);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x, y - r * 0.15);
  ctx.closePath();
  ctx.fillStyle = col('#ffffff', 0.45);
  ctx.fill();
}

/**
 * Remate de la tapa, lo que distingue cada cofre de un vistazo (no solo el
 * color): clavos de bronce en el de suministros, una gema con dos alas de
 * plata en el de campaña, una corona en el de comandante y una llama viva en
 * el de temporada. Va con la tapa (se levanta con ella).
 */
function chestCrest(ctx, pal) {
  const a = pal.adorno;
  if (!a) return;
  if (a === 'clavos') {
    for (const x of [-14, 0, 14]) {
      circle(ctx, x, -29 + Math.abs(x) * 0.09, 2);
      ctx.fillStyle = rad(ctx, x - 0.7, -29.7, 0, x, -29, 2, [[0, pal.metal[0]], [1, pal.metal[3]]]);
      ctx.fill();
      ink(ctx, 0.9);
    }
    return;
  }
  if (a === 'alas') {
    // dos alas de plata abiertas, de tres plumas, a los lados de la gema
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 5, -30);
      ctx.quadraticCurveTo(s * 15, -41, s * 29, -40);
      ctx.quadraticCurveTo(s * 25, -36.5, s * 23, -35.5);
      ctx.lineTo(s * 26, -33.5);
      ctx.quadraticCurveTo(s * 21, -31, s * 19, -30.5);
      ctx.lineTo(s * 21, -28);
      ctx.quadraticCurveTo(s * 13, -24.5, s * 5, -25.5);
      ctx.closePath();
      solid(ctx, metal(ctx, PLATA, s * 5, -41, s * 29, -24), s > 0 ? [5, -41, 29, -24] : [-29, -41, -5, -24], 1.8, NOCHE, 0.4);
      ctx.strokeStyle = col(PLATA[3], 0.7);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(s * 9, -30);
      ctx.quadraticCurveTo(s * 15, -35, s * 22, -36);
      ctx.moveTo(s * 9, -27.5);
      ctx.quadraticCurveTo(s * 14, -30, s * 18.5, -31);
      ctx.stroke();
    }
    circle(ctx, 0, -29, 7.6);
    solid(ctx, metal(ctx, PLATA, -7.6, -36.6, 7.6, -21.4), [-7.6, -36.6, 7.6, -21.4], 1.8, NOCHE, 0.4);
    circle(ctx, 0, -29, 5);
    ctx.fillStyle = rad(ctx, -1.6, -30.8, 0, 0, -29, 5, [[0, pal.gema[0]], [0.45, pal.gema[1]], [1, pal.gema[2]]]);
    ctx.fill();
    ink(ctx, 1.1, NOCHE);
    sparkle(ctx, -2, -31, 3.2, 0.9);
    return;
  }
  if (a === 'corona') {
    // corona de cinco puntas con sus perlas, asentada en lo alto de la tapa
    ctx.beginPath();
    ctx.moveTo(-15, -31);
    ctx.lineTo(-18, -44);
    ctx.lineTo(-10, -38.5);
    ctx.lineTo(-7, -47);
    ctx.lineTo(-2.5, -40);
    ctx.lineTo(0, -50);
    ctx.lineTo(2.5, -40);
    ctx.lineTo(7, -47);
    ctx.lineTo(10, -38.5);
    ctx.lineTo(18, -44);
    ctx.lineTo(15, -31);
    ctx.quadraticCurveTo(0, -34.5, -15, -31);
    ctx.closePath();
    solid(ctx, metal(ctx, ORO, -18, -50, 18, -31), [-18, -50, 18, -31], 2, TINTA, 0.45);
    // banda de la corona
    ctx.beginPath();
    ctx.moveTo(-15.5, -33.5);
    ctx.quadraticCurveTo(0, -37, 15.5, -33.5);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = col(ORO[3], 0.8);
    ctx.stroke();
    for (const [x, y] of [[-18, -44.5], [-7, -47.5], [0, -50.5], [7, -47.5], [18, -44.5]]) {
      circle(ctx, x, y + 0.6, 1.9);
      ctx.fillStyle = rad(ctx, x - 0.6, y, 0, x, y + 0.6, 1.9, [[0, '#ffffff'], [1, '#e9c9ff']]);
      ctx.fill();
      ink(ctx, 0.8);
    }
    gem(ctx, 0, -36.5, 2.6, pal.gema);
    gem(ctx, -8.5, -34.6, 1.9, ['#ffd0d6', '#e2283f', '#7a0a1c']);
    gem(ctx, 8.5, -34.6, 1.9, ['#ffd0d6', '#e2283f', '#7a0a1c']);
    return;
  }
  if (a === 'llama') {
    // llama viva en lo alto: la de fuera, naranja; la de dentro, clara
    halo(ctx, 0, -38, 20, pal.brasa, 0.5);
    ctx.beginPath();
    ctx.moveTo(-9, -30.5);
    ctx.bezierCurveTo(-15, -37, -8, -41, -7, -46);
    ctx.bezierCurveTo(-3.5, -44, -2.5, -42, -1.5, -39.5);
    ctx.bezierCurveTo(-1.5, -44, 1, -47.5, 4, -50);
    ctx.bezierCurveTo(4, -45, 11, -42, 9.5, -35);
    ctx.bezierCurveTo(9, -33, 8, -31.5, 6.5, -30.5);
    ctx.closePath();
    solid(ctx, lin(ctx, 0, -50, 0, -30, [[0, '#ffd36b'], [0.5, '#ff8a1e'], [1, '#d6400c']]), null, 1.8, TINTA, 0);
    ctx.beginPath();
    ctx.moveTo(-4, -31);
    ctx.bezierCurveTo(-7.5, -35, -3, -37.5, -2, -41);
    ctx.bezierCurveTo(1.5, -39, 5.5, -36.5, 3.5, -31);
    ctx.closePath();
    ctx.fillStyle = lin(ctx, 0, -41, 0, -31, [[0, '#fff6d6'], [1, '#ffc24a']]);
    ctx.fill();
  }
}

function chestBody(ctx, pal) {
  const [c0, c1, c2] = pal.cuerpo;
  const tinta = pal.tinta || TINTA;
  rr(ctx, -42, -8, 84, 44, 4);
  ctx.fillStyle = lin(ctx, -42, -8, 34, 40, [[0, c0], [0.5, c1], [1, c2]]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  // tablas: línea oscura y su filo con luz
  for (const y of [7, 21]) {
    ctx.fillStyle = col(pal.tabla, 0.55);
    ctx.fillRect(-42, y, 84, 1.6);
    ctx.fillStyle = col('#ffffff', 0.14);
    ctx.fillRect(-42, y + 1.6, 84, 1.4);
  }
  // sombra que deja la tapa
  ctx.fillStyle = lin(ctx, 0, -8, 0, 6, [[0, '#000000', 0.38], [1, '#000000', 0]]);
  ctx.fillRect(-42, -8, 84, 14);
  ctx.restore();
  rr(ctx, -42, -8, 84, 44, 4);
  ink(ctx, 2.6, tinta);
  // flejes de las esquinas y banda de abajo
  strap(ctx, pal.metal, -33, -8, 10, 44);
  strap(ctx, pal.metal, 23, -8, 10, 44);
  strap(ctx, pal.metal, -44, 29, 88, 8, false);
  for (const x of [-38, 38]) {
    circle(ctx, x, 33, 1.8);
    ctx.fillStyle = col(pal.metal[3]);
    ctx.fill();
  }
  // en mitad de cada fleje: una gema (los cofres de categoría) o un remache más
  for (const x of [-28, 28]) {
    if (pal.gema) gem(ctx, x, 11, 2.7, pal.gema, pal.metal);
    else {
      circle(ctx, x, 11, 1.6);
      ctx.fillStyle = rad(ctx, x - 0.6, 10.4, 0, x, 11, 1.6, [[0, pal.metal[0]], [1, pal.metal[3]]]);
      ctx.fill();
    }
  }
}

/** Asas (una argolla de metal a cada costado) y patas: van detrás del cuerpo. */
function chestFittings(ctx, pal) {
  for (const s of [-1, 1]) {
    const a0 = s > 0 ? -Math.PI / 2 : Math.PI / 2;
    tube(ctx, () => {
      ctx.beginPath();
      ctx.arc(s * 42.5, 12, 4.6, a0, a0 + Math.PI);
    }, 2.4, metal(ctx, pal.metal, s * 40, 6, s * 49, 18), 1.3);
  }
  for (const x of [-37, 27]) {
    rr(ctx, x, 34, 10, 7, 2);
    solid(ctx, metal(ctx, pal.metal, x, 34, x + 10, 41), [x, 34, x + 10, 41], 2, TINTA, 0.25);
  }
}

/** Cierre: placa con estrella (o candado, en el cofre bloqueado). */
function chestLock(ctx, pal, abierto) {
  if (pal.candado) {
    ctx.beginPath();
    ctx.arc(0, -4, 7.5, Math.PI, 0);
    ctx.lineWidth = 7;
    ctx.strokeStyle = col(TINTA);
    ctx.stroke();
    ctx.lineWidth = 3.6;
    ctx.strokeStyle = metal(ctx, PLATA, -8, -12, 8, -2);
    ctx.stroke();
    rr(ctx, -12, -4, 24, 20, 4);
    solid(ctx, metal(ctx, PLATA, -12, -4, 12, 16), [-12, -4, 12, 16]);
    circle(ctx, 0, 4, 2.6);
    ctx.fillStyle = col(TINTA);
    ctx.fill();
    ctx.fillRect(-1.1, 4, 2.2, 6);
    return;
  }
  const y = abierto ? 0 : -13;
  ctx.beginPath();
  ctx.moveTo(-12, y);
  ctx.lineTo(12, y);
  ctx.lineTo(12, y + 16);
  ctx.quadraticCurveTo(12, y + 24, 0, y + 29);
  ctx.quadraticCurveTo(-12, y + 24, -12, y + 16);
  ctx.closePath();
  solid(ctx, metal(ctx, pal.cierre, -12, y, 12, y + 29), [-12, y, 12, y + 29], 2.4, TINTA, 0.4);
  embossStar(ctx, 0, y + 12, 8.5, ORO, 1.4);
  circle(ctx, 0, y + 23.5, 1.5);
  ctx.fillStyle = col(TINTA);
  ctx.fill();
}

/** Tesoro asomando por la boca del cofre abierto. */
function chestTreasure(ctx, t) {
  for (const [x, y, r] of [[-25, -12, 10], [-8, -13, 11], [10, -13, 11], [27, -12, 9], [-17, -18, 10], [18, -19, 10]]) flatCoin(ctx, x, y, r);
  coinFace(ctx, 1, -24, 10);
  // gemas
  ctx.save();
  ctx.translate(-26, -21);
  ctx.rotate(-0.3);
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(5, -1);
  ctx.lineTo(0, 6);
  ctx.lineTo(-5, -1);
  ctx.closePath();
  solid(ctx, lin(ctx, -5, -6, 5, 6, [[0, '#ff9aa6'], [0.5, '#e2283f'], [1, '#7a0a1c']]), [-5, -6, 5, 6], 1.4);
  ctx.restore();
  circle(ctx, 28, -21, 4.2);
  solid(ctx, rad(ctx, 26.5, -22.5, 0, 28, -21, 4.2, [[0, '#d6f2ff'], [0.4, '#3aa0ff'], [1, '#0c3a8c']]), null, 1.4);
  sparkle(ctx, -14, -30, 6, twinkle(t, 0.3));
  sparkle(ctx, 20, -32, 5, twinkle(t, 1.9));
  sparkle(ctx, 33, -16, 3.5, twinkle(t, 3.7));
}

/** Haces de luz que salen del cofre abierto. */
function chestBeams(ctx, t, c) {
  if (GRIS) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = rad(ctx, 0, -10, 0, 0, -10, 46, [[0, '#fff6d6', 0.8], [0.45, c, 0.32], [1, c, 0]]);
  ctx.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.3 + Math.sin(t * 0.9 + i * 1.7) * 0.04;
    const w = i % 2 ? 0.07 : 0.11;
    const len = 46 - Math.abs(i - 3) * 2;
    ctx.moveTo(0, -10);
    ctx.lineTo(Math.cos(a - w) * len, -10 + Math.sin(a - w) * len);
    ctx.lineTo(Math.cos(a + w) * len, -10 + Math.sin(a + w) * len);
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

function chest(ctx, o, pal) {
  const { abierto, t } = o;
  // Un poco más pequeño y más abajo: deja sitio arriba al remate de la tapa (la corona, la llama)
  ctx.translate(0, 3);
  ctx.scale(0.93, 0.93);
  // En el aire (al caer) la sombra se queda en el suelo y encoge
  const alto = Math.max(0, o.alto || 0);
  shadow(ctx, 39, 48 * (1 - Math.min(0.55, alto / 140)), 7);
  if (alto) ctx.translate(0, -alto);
  // Tapa que se levanta un poco antes de abrirse: deja escapar la luz del tesoro
  const tapa = abierto || GRIS ? 0 : clamp(+o.tapa || 0, 0, 1);
  const luz = o.luz || '#ffd87a';
  const levanta = () => {
    ctx.translate(Math.sin(t * 27) * tapa * 1.5, -tapa * 13);
    ctx.rotate(Math.sin(t * 31) * tapa * 0.05);
  };
  if (tapa) {
    rr(ctx, -41, -24, 82, 18, 3);
    ctx.fillStyle = lin(ctx, 0, -24, 0, -6, [[0, luz], [0.55, '#fff6d6'], [1, '#ffffff']]);
    ctx.fill();
  }
  if (pal.brasa) {
    // aura de brasa: halo que late y rayos solo por arriba
    halo(ctx, 0, 0, 56, pal.brasa, 0.5 + 0.12 * Math.sin(t * 2.4));
    ctx.save();
    ctx.beginPath();
    ctx.rect(-60, -60, 120, 62);
    ctx.clip();
    rays(ctx, 0, 0, 54, '#ffb347', 0.3, t * 0.25, 10);
    ctx.restore();
  }
  if (abierto) {
    halo(ctx, 0, -14, 46, '#ffd87a', 0.55);
    chestLid(ctx, pal, true);
    chestBeams(ctx, t, pal.brasa || '#ffd87a');
    rr(ctx, -40, -13, 80, 9, 3);
    ctx.fillStyle = col('#170b03');
    ctx.fill();
    halo(ctx, 0, -10, 30, '#ffe7a0', 0.5);
    chestTreasure(ctx, t);
  } else if (tapa) {
    ctx.save();
    levanta();
    chestLid(ctx, pal, false);
    ctx.restore();
  } else {
    chestLid(ctx, pal, false);
  }
  chestFittings(ctx, pal);
  chestBody(ctx, pal);
  if (pal.brasa && !GRIS) {
    // filo de luz naranja en la tapa y vetas de brasa en las juntas
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const k = 0.75 + 0.25 * Math.sin(t * 2.4 + 1);
    if (!abierto) {
      ctx.beginPath();
      ctx.moveTo(-39, -14);
      ctx.bezierCurveTo(-39, -36, 39, -36, 39, -14);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = lin(ctx, -40, 0, 40, 0, [[0, '#ffb347', 0.9 * k], [0.5, '#ffb347', 0.25], [1, '#ffb347', 0.6 * k]]);
      ctx.stroke();
    }
    halo(ctx, 0, abierto ? 12 : -1, 18, '#ffb347', 0.55 * k);
    for (const y of [7.8, 21.8]) {
      ctx.fillStyle = lin(ctx, -42, 0, 42, 0, [[0, '#ff9d2e', 0], [0.25, '#ffb347', 0.85 * k], [0.75, '#ffb347', 0.85 * k], [1, '#ff9d2e', 0]]);
      ctx.fillRect(-22, y - 0.9, 44, 1.8);
    }
    ctx.restore();
  }
  if (tapa) {
    // la luz que sale por la rendija: haces hacia arriba y resplandor
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, tapa * 1.3);
    ctx.fillStyle = lin(ctx, 0, -10, 0, -70, [[0, '#fff6d6', 0.9], [0.35, luz, 0.45], [1, luz, 0]]);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const x = -34 + i * 13.6 + Math.sin(t * 3 + i * 2.1) * 2;
      const w = i % 2 ? 2.2 : 3.6;
      ctx.moveTo(x - w, -9);
      ctx.lineTo(x + w, -9);
      ctx.lineTo(x + w * 2.6 + (x / 40) * 10, -66);
      ctx.lineTo(x - w * 2.6 + (x / 40) * 10, -66);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
    halo(ctx, 0, -12, 56, luz, 0.6 * tapa);
    ctx.save();
    levanta();
    chestLock(ctx, pal, false);
    ctx.restore();
  } else chestLock(ctx, pal, abierto);
  if (!abierto && !pal.candado) {
    sparkle(ctx, -30, -26, 5.5, twinkle(t, 0.8));
    sparkle(ctx, 36, -6, 4, twinkle(t, 2.9));
  }
}

// ------------------------------------------------------- laurel y ramas

/** Hoja de laurel con nervio, de largo len, girada `ang` en (x, y). */
function leaf(ctx, x, y, ang, len, m, c = TINTA) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.45, -len * 0.42, len, 0);
  ctx.quadraticCurveTo(len * 0.45, len * 0.42, 0, 0);
  ctx.fillStyle = lin(ctx, 0, -len * 0.3, 0, len * 0.3, [[0, m[0]], [0.45, m[1]], [1, m[3]]]);
  ctx.fill();
  ink(ctx, Math.max(0.9, len * 0.09), c);
  ctx.beginPath();
  ctx.moveTo(len * 0.12, 0);
  ctx.lineTo(len * 0.8, 0);
  ctx.lineWidth = len * 0.06;
  ctx.strokeStyle = col(m[3], 0.8);
  ctx.stroke();
  ctx.restore();
}

/**
 * Corona de laurel: dos ramas de radio r alrededor de (0, cy), de abajo
 * (a0, grados desde la vertical de abajo) hasta arriba (a1).
 */
function wreath(ctx, cy, r, n, len, m = ORO, a0 = 14, a1 = 150) {
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(0, cy);
    ctx.scale(s, 1);
    // tallo
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI / 2 + (a0 * Math.PI) / 180, Math.PI / 2 + (a1 * Math.PI) / 180);
    ctx.lineWidth = len * 0.32;
    ctx.strokeStyle = col(TINTA);
    ctx.stroke();
    ctx.lineWidth = len * 0.14;
    ctx.strokeStyle = col(m[2]);
    ctx.stroke();
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 + ((a0 + ((i + 0.6) * (a1 - a0)) / n) * Math.PI) / 180;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      const tan = a + Math.PI / 2;
      const l = len * (1 - (i / n) * 0.3);
      leaf(ctx, x, y, tan + 0.62, l, m);
      leaf(ctx, x, y, tan - 0.5, l * 0.92, m);
    }
    // hoja final en la punta
    const af = Math.PI / 2 + (a1 * Math.PI) / 180;
    leaf(ctx, Math.cos(af) * r, Math.sin(af) * r, af + Math.PI / 2, len * 0.75, m);
    ctx.restore();
  }
}

/** Lazo con dos colas (rojo por defecto). */
function ribbon(ctx, x, y, w, c = ['#ff8a7a', '#d9352b', '#7a1010']) {
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + s * w * 0.1, y);
    ctx.lineTo(x + s * w * 0.55, y + w * 0.7);
    ctx.lineTo(x + s * w * 0.38, y + w * 0.62);
    ctx.lineTo(x + s * w * 0.32, y + w * 0.82);
    ctx.lineTo(x - s * w * 0.06, y + w * 0.1);
    ctx.closePath();
    solid(ctx, lin(ctx, x - w, y, x + w, y + w, [[0, c[1]], [1, c[2]]]), null, 2);
  }
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + s * w * 0.55, y - w * 0.45, x + s * w * 0.6, y - w * 0.05);
    ctx.quadraticCurveTo(x + s * w * 0.5, y + w * 0.3, x, y);
    ctx.closePath();
    solid(ctx, lin(ctx, x, y - w * 0.4, x, y + w * 0.3, [[0, c[0]], [0.5, c[1]], [1, c[2]]]), null, 2);
  }
  oval(ctx, x, y, w * 0.14, w * 0.16);
  solid(ctx, col(c[1]), null, 1.8);
}

function laurel(ctx, o) {
  shadow(ctx, 44, 30, 5);
  wreath(ctx, -2, 34, 7, 15);
  ribbon(ctx, 0, 33, 22);
  sparkle(ctx, 0, -36, 6, twinkle(o.t, 1.2));
}

// -------------------------------------------------------- marco y escudo

function marco(ctx, o) {
  shadow(ctx, 45, 32, 5);
  wreath(ctx, 2, 38, 6, 15, ORO, 20, 140);
  // anillo dorado con bisel
  circle(ctx, 0, -2, 33);
  solid(ctx, metal(ctx, ORO, -33, -35, 33, 31), [-33, -35, 33, 31], 2.8, TINTA, 0.45);
  circle(ctx, 0, -2, 27.5);
  ctx.fillStyle = lin(ctx, -28, -30, 28, 26, [[0, '#8a5d14'], [0.5, '#d9982b'], [1, '#ffe7a6']]);
  ctx.fill();
  ink(ctx, 1.6);
  // retrato: fondo azul noche y silueta con casco
  circle(ctx, 0, -2, 24.5);
  ctx.fillStyle = rad(ctx, -6, -12, 2, 0, -2, 26, [[0, '#33456e'], [1, '#0e1424']]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  const sil = lin(ctx, -10, -18, 10, 22, [[0, '#4a6496'], [1, '#1c2946']]);
  ctx.fillStyle = sil;
  ctx.beginPath();
  ctx.ellipse(0, 26, 22, 17, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  circle(ctx, 0, -4, 10);
  ctx.fill();
  // casco
  ctx.beginPath();
  ctx.ellipse(0, -8, 14, 9, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = lin(ctx, 0, -17, 0, -8, [[0, '#6d86b8'], [1, '#2c3d63']]);
  ctx.fill();
  ctx.fillRect(-16, -9, 32, 3);
  ctx.restore();
  circle(ctx, 0, -2, 24.5);
  ink(ctx, 2);
  // gemas en el anillo
  for (const [x, y, c] of [[-30.5, -2, '#3aa0ff'], [30.5, -2, '#3aa0ff']]) {
    oval(ctx, x, y, 3.4, 4.4);
    solid(ctx, rad(ctx, x - 1, y - 1.6, 0, x, y, 4.4, [[0, '#ffffff'], [0.35, c], [1, '#0c2d6e']]), null, 1.4);
  }
  // cresta: estrella con alas de rayos
  embossStar(ctx, 0, -38, 10, ORO, 2);
  // cinta abajo
  ctx.beginPath();
  ctx.moveTo(-30, 24);
  ctx.quadraticCurveTo(0, 33, 30, 24);
  ctx.lineTo(32, 33);
  ctx.quadraticCurveTo(0, 42, -32, 33);
  ctx.closePath();
  solid(ctx, lin(ctx, 0, 24, 0, 40, [[0, '#ff7a6a'], [0.5, '#d9352b'], [1, '#7a1010']]), [-32, 24, 32, 42], 2.2, TINTA, 0.35);
  sparkle(ctx, 26, -28, 5, twinkle(o.t, 2.2));
}

function escudo(ctx, o) {
  shadow(ctx, 44, 30, 5);
  shieldPath(ctx, 34, 40, 0);
  solid(ctx, metal(ctx, ORO, -34, -40, 34, 40), [-34, -46, 34, 40], 2.8, TINTA, 0.4);
  ctx.save();
  ctx.translate(0, -1);
  ctx.scale(0.8, 0.8);
  shieldPath(ctx, 34, 40, 0);
  ctx.restore();
  ctx.fillStyle = lin(ctx, -26, -32, 26, 32, [[0, '#6fb2ff'], [0.45, '#2f6fd0'], [1, '#13306b']]);
  ctx.fill();
  gloss(ctx, -30, -36, 30, -2, 0.35);
  ink(ctx, 2, TINTA);
  // banda diagonal y estrella
  ctx.save();
  ctx.clip();
  ctx.rotate(-0.62);
  ctx.fillStyle = col('#ffffff', 0.12);
  ctx.fillRect(-60, -6, 120, 12);
  ctx.restore();
  embossStar(ctx, 0, 0, 15, ORO, 2);
  for (const [x, y] of [[-27, -30], [27, -30], [-26, 6], [26, 6]]) {
    circle(ctx, x, y, 2);
    ctx.fillStyle = col('#8a5d14');
    ctx.fill();
  }
  sparkle(ctx, -22, -24, 5, twinkle(o.t, 0.5));
}

// ---------------------------------------------------- premios especiales

/** Trazado de la estela de magia: curva que se ensancha hacia la cabeza. */
function swooshPath(ctx, wMax, p0, p1, p2) {
  const N = 26;
  const L = [];
  const R = [];
  let nx = 0;
  let ny = 0;
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const x = (1 - u) ** 2 * p0[0] + 2 * (1 - u) * u * p1[0] + u * u * p2[0];
    const y = (1 - u) ** 2 * p0[1] + 2 * (1 - u) * u * p1[1] + u * u * p2[1];
    const dx = 2 * (1 - u) * (p1[0] - p0[0]) + 2 * u * (p2[0] - p1[0]);
    const dy = 2 * (1 - u) * (p1[1] - p0[1]) + 2 * u * (p2[1] - p1[1]);
    const d = Math.hypot(dx, dy) || 1;
    nx = -dy / d;
    ny = dx / d;
    const w = (wMax / 2) * u ** 1.3;
    L.push([x + nx * w, y + ny * w]);
    R.push([x - nx * w, y - ny * w]);
  }
  ctx.beginPath();
  ctx.moveTo(L[0][0], L[0][1]);
  for (const [x, y] of L) ctx.lineTo(x, y);
  const a = Math.atan2(ny, nx);
  ctx.arc(p2[0], p2[1], wMax / 2, a, a - Math.PI, true);
  for (let i = R.length - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
  ctx.closePath();
}

function destello(ctx, o) {
  const { t } = o;
  halo(ctx, 6, -6, 50, '#a24dff', 0.45);
  const a = [[-42, 36], [-30, -26], [30, -24]];
  const b = [[-30, 40], [6, 6], [34, -2]];
  // estela de fuera y de dentro
  swooshPath(ctx, 26, ...a);
  solid(ctx, lin(ctx, -40, 30, 34, -26, [[0, '#5a1aa8', 0], [0.35, '#7b2cdc'], [0.75, '#b46bff'], [1, '#f1d6ff']]), null, 2.6, '#1c0838');
  swooshPath(ctx, 12, [-36, 30], [-24, -18], [28, -22]);
  ctx.fillStyle = lin(ctx, -36, 30, 30, -22, [[0, '#ffffff', 0], [0.6, '#f0c8ff', 0.7], [1, '#ffffff']]);
  ctx.fill();
  swooshPath(ctx, 16, ...b);
  solid(ctx, lin(ctx, -30, 40, 34, -2, [[0, '#3b0f80', 0], [0.4, '#6d24c8'], [1, '#e2b4ff']]), null, 2.2, '#1c0838');
  // cabeza brillante y chispas
  halo(ctx, 30, -24, 18, '#ffe9ff', 0.8);
  sparkle(ctx, 30, -24, 13, 0.9 + 0.1 * Math.sin(t * 4));
  sparkle(ctx, -14, -26, 7, twinkle(t, 0.7));
  sparkle(ctx, 14, 22, 6, twinkle(t, 2.2));
  sparkle(ctx, 38, 14, 4.5, twinkle(t, 4.1));
  sparkle(ctx, -32, 4, 4, twinkle(t, 5.3));
  for (const [x, y, r] of [[-4, -36, 1.6], [22, 34, 1.3], [-38, -12, 1.2], [40, -40, 1.4]]) {
    circle(ctx, x, y, r);
    ctx.fillStyle = col('#f4ddff', GRIS ? 0 : 0.9);
    ctx.fill();
  }
}

function cohete(ctx, o) {
  const { t } = o;
  shadow(ctx, 44, 24, 4);
  ctx.save();
  ctx.translate(-2, 4);
  ctx.rotate(Math.PI / 4);
  // humo y llama (la llama tiembla)
  if (!GRIS) {
    for (const [y, r, a] of [[52, 8, 0.35], [44, 10, 0.45]]) {
      circle(ctx, Math.sin(t * 3 + y) * 1.5, y, r);
      ctx.fillStyle = rad(ctx, 0, y, 0, 0, y, r, [[0, '#ffffff', a], [1, '#c9d4ea', 0]]);
      ctx.fill();
    }
  }
  const f = 1 + 0.07 * Math.sin(t * 22) + 0.04 * Math.sin(t * 37);
  const flame = (w, l, stops) => {
    ctx.beginPath();
    ctx.moveTo(-w, 24);
    ctx.quadraticCurveTo(-w, 24 + l * 0.55, 0, 24 + l * f);
    ctx.quadraticCurveTo(w, 24 + l * 0.55, w, 24);
    ctx.closePath();
    ctx.fillStyle = lin(ctx, 0, 24, 0, 24 + l, stops);
    ctx.fill();
  };
  flame(10, 26, [[0, '#ffd34d'], [0.6, '#ff7a1a'], [1, '#ff3d00', 0]]);
  flame(6.5, 18, [[0, '#ffffff'], [0.5, '#ffe27a'], [1, '#ffb000', 0]]);
  // aletas
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 11, 2);
    ctx.quadraticCurveTo(s * 24, 10, s * 24, 26);
    ctx.lineTo(s * 9, 18);
    ctx.closePath();
    solid(ctx, lin(ctx, -24, 0, 24, 0, [[0, '#ff6a5c'], [0.5, '#c81e22'], [1, '#5e070b']]), null, 2.4);
  }
  // tobera
  rr(ctx, -8, 18, 16, 8, 2);
  solid(ctx, metal(ctx, ACERO, -8, 18, 8, 26), null, 2.2, NOCHE);
  // cuerpo
  ctx.beginPath();
  ctx.moveTo(0, -44);
  ctx.quadraticCurveTo(15, -32, 14, -8);
  ctx.lineTo(12, 20);
  ctx.lineTo(-12, 20);
  ctx.lineTo(-14, -8);
  ctx.quadraticCurveTo(-15, -32, 0, -44);
  ctx.closePath();
  ctx.fillStyle = lin(ctx, -14, 0, 14, 0, [[0, '#ff8a78'], [0.3, '#ef3a2e'], [0.75, '#b5161c'], [1, '#5e070b']]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  // punta blanca y franja
  ctx.fillStyle = lin(ctx, -14, 0, 14, 0, [[0, '#ffffff'], [0.45, '#e3e9f4'], [1, '#7b88a3']]);
  ctx.fillRect(-16, -46, 32, 16);
  ctx.fillRect(-16, 8, 32, 5);
  ctx.fillStyle = col('#ffffff', 0.4);
  ctx.fillRect(-10, -40, 4, 56);
  ctx.restore();
  ink(ctx, 2.6);
  ctx.beginPath();
  ctx.moveTo(-14, -30);
  ctx.lineTo(14, -30);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = col(TINTA, 0.7);
  ctx.stroke();
  // ojo de buey
  circle(ctx, 0, -12, 8);
  solid(ctx, metal(ctx, ORO, -8, -20, 8, -4), null, 2);
  circle(ctx, 0, -12, 5.2);
  ctx.fillStyle = rad(ctx, -2, -14.5, 0.5, 0, -12, 5.2, [[0, '#e6f6ff'], [0.35, '#59b5ff'], [1, '#123c8c']]);
  ctx.fill();
  ctx.restore();
  sparkle(ctx, 26, -30, 5, twinkle(t, 1.1));
  sparkle(ctx, -32, -18, 4, twinkle(t, 3.1));
}

function ticket(ctx, o) {
  shadow(ctx, 40, 38, 6);
  ctx.save();
  ctx.rotate(-0.2);
  const path = () => {
    const r = 5;
    ctx.beginPath();
    ctx.moveTo(-42 + r, -24);
    ctx.lineTo(42 - r, -24);
    ctx.arcTo(42, -24, 42, -24 + r, r);
    ctx.lineTo(42, -7);
    ctx.arc(42, 0, 7, -Math.PI / 2, Math.PI / 2, true);
    ctx.lineTo(42, 24 - r);
    ctx.arcTo(42, 24, 42 - r, 24, r);
    ctx.lineTo(-42 + r, 24);
    ctx.arcTo(-42, 24, -42, 24 - r, r);
    ctx.lineTo(-42, 7);
    ctx.arc(-42, 0, 7, Math.PI / 2, -Math.PI / 2, true);
    ctx.lineTo(-42, -24 + r);
    ctx.arcTo(-42, -24, -42 + r, -24, r);
    ctx.closePath();
  };
  // grosor del papel
  ctx.save();
  ctx.translate(1.6, 2.4);
  path();
  ctx.fillStyle = col('#7a500f');
  ctx.fill();
  ink(ctx, 2.6);
  ctx.restore();
  path();
  solid(ctx, metal(ctx, ORO, -42, -24, 42, 24), [-42, -24, 42, 24], 2.6, TINTA, 0.45);
  // borde punteado y la línea para cortar
  ctx.save();
  ctx.setLineDash([3, 2.5]);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = col('#8a5d14', 0.85);
  rr(ctx, -35, -18, 70, 36, 3);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-18, -22);
  ctx.lineTo(-18, 22);
  ctx.stroke();
  ctx.restore();
  // talón: tres rayas; cuerpo: estrella grande
  ctx.fillStyle = col('#a8721a', 0.85);
  for (const y of [-8, -1, 6]) ctx.fillRect(-31, y, 8, 2.6);
  embossStar(ctx, 10, 0, 14, ['#fffbe8', '#fff0b8', '#e9b045', '#8a5d14'], 2);
  ctx.restore();
  sparkle(ctx, 30, -26, 6, twinkle(o.t, 0.9));
  sparkle(ctx, -34, 22, 4, twinkle(o.t, 2.8));
}

function corona(ctx, o) {
  shadow(ctx, 40, 38, 6);
  // terciopelo de dentro
  oval(ctx, 0, -2, 30, 18);
  ctx.fillStyle = lin(ctx, 0, -20, 0, 14, [[0, '#d9353b'], [1, '#5c0a14']]);
  ctx.fill();
  ink(ctx, 2.2);
  const crown = () => {
    ctx.beginPath();
    ctx.moveTo(-34, 14);
    ctx.lineTo(-42, -20);
    ctx.lineTo(-19, -1);
    ctx.lineTo(0, -30);
    ctx.lineTo(19, -1);
    ctx.lineTo(42, -20);
    ctx.lineTo(34, 14);
    ctx.closePath();
  };
  crown();
  solid(ctx, metal(ctx, ORO, -40, -30, 30, 20), [-42, -30, 42, 14], 2.8, TINTA, 0.35);
  // banda
  ctx.beginPath();
  ctx.moveTo(-36, 8);
  ctx.quadraticCurveTo(0, 15, 36, 8);
  ctx.lineTo(36, 22);
  ctx.quadraticCurveTo(0, 30, -36, 22);
  ctx.closePath();
  solid(ctx, metal(ctx, ORO, -36, 6, 30, 30), [-36, 8, 36, 28], 2.8, TINTA, 0.5);
  // perlas en las puntas
  for (const [x, y, r] of [[-42, -21, 5], [0, -32, 6], [42, -21, 5]]) {
    circle(ctx, x, y, r);
    solid(ctx, rad(ctx, x - r * 0.4, y - r * 0.4, 0, x, y, r, [[0, '#ffffff'], [0.5, '#ffe9b0'], [1, '#c98a22']]), null, 2);
  }
  // gemas: rubí en el centro y zafiros a los lados
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(6, -7);
  ctx.lineTo(0, 1);
  ctx.lineTo(-6, -7);
  ctx.closePath();
  solid(ctx, lin(ctx, -6, -16, 6, 1, [[0, '#ffb3bd'], [0.5, '#e2283f'], [1, '#6e0817']]), null, 1.8);
  oval(ctx, 0, 18, 7, 5.4);
  solid(ctx, rad(ctx, -2, 16, 0, 0, 18, 7, [[0, '#ffc2ca'], [0.4, '#e2283f'], [1, '#6e0817']]), null, 1.8);
  for (const x of [-21, 21]) {
    circle(ctx, x, 16.5, 4);
    solid(ctx, rad(ctx, x - 1.4, 15, 0, x, 16.5, 4, [[0, '#d6f2ff'], [0.4, '#3aa0ff'], [1, '#0c3a8c']]), null, 1.6);
  }
  sparkle(ctx, -24, -30, 6, twinkle(o.t, 0.2));
  sparkle(ctx, 30, 2, 4, twinkle(o.t, 2.4));
}

function diana(ctx, o) {
  shadow(ctx, 44, 34, 6);
  const cx = -5;
  const cy = 4;
  circle(ctx, cx + 3, cy + 3, 37);
  ctx.fillStyle = col('#5e0c12');
  ctx.fill();
  ink(ctx, 2.6);
  const rings = [[37, '#ff6b5e', '#c41e25'], [29, '#ffffff', '#cfd6e4'], [21, '#ff6b5e', '#c41e25'], [13, '#ffffff', '#cfd6e4'], [6, '#ff6b5e', '#c41e25']];
  for (const [r, c0, c1] of rings) {
    circle(ctx, cx, cy, r);
    ctx.fillStyle = rad(ctx, cx - r * 0.5, cy - r * 0.5, 0, cx, cy, r * 1.2, [[0, c0], [1, c1]]);
    ctx.fill();
  }
  circle(ctx, cx, cy, 37);
  gloss(ctx, cx - 37, cy - 37, cx + 37, cy, 0.3);
  ink(ctx, 2.6);
  // flecha clavada en el centro
  const ang = Math.atan2(-34, 38);
  const tip = [cx + 1, cy - 1];
  const end = [tip[0] + Math.cos(ang) * 50, tip[1] + Math.sin(ang) * 50];
  circle(ctx, tip[0], tip[1], 2.6);
  ctx.fillStyle = col('#2a0508', 0.8);
  ctx.fill();
  tube(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(tip[0], tip[1]);
    ctx.lineTo(end[0], end[1]);
  }, 4, lin(ctx, tip[0], tip[1] - 3, tip[0], tip[1] + 3, [[0, '#f0c27a'], [1, '#8a5520']]), 2);
  // plumas
  ctx.save();
  ctx.translate(end[0], end[1]);
  ctx.rotate(ang);
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(-6, s * 9);
    ctx.lineTo(3, s * 9);
    ctx.lineTo(-3, 0);
    ctx.closePath();
    solid(ctx, lin(ctx, -14, 0, 3, s * 9, [[0, '#ffe08a'], [1, '#e9a21b']]), null, 2);
  }
  ctx.restore();
  sparkle(ctx, -30, -26, 5, twinkle(o.t, 1.5));
}

/** Espada en vertical (punta arriba), centrada en el cruce. */
function sword(ctx) {
  ctx.beginPath();
  ctx.moveTo(0, -49);
  ctx.lineTo(6, -40);
  ctx.lineTo(6, 12);
  ctx.lineTo(-6, 12);
  ctx.lineTo(-6, -40);
  ctx.closePath();
  ctx.fillStyle = lin(ctx, -6, 0, 6, 0, [[0, '#ffffff'], [0.48, '#cfdcf0'], [0.52, '#8193b3'], [1, '#56678a']]);
  ctx.fill();
  ink(ctx, 2.4, NOCHE);
  ctx.beginPath();
  ctx.moveTo(0, -42);
  ctx.lineTo(0, 10);
  ctx.lineWidth = 1;
  ctx.strokeStyle = col('#ffffff', 0.7);
  ctx.stroke();
  // guarda, empuñadura y pomo
  rr(ctx, -16, 11, 32, 6, 3);
  solid(ctx, metal(ctx, ORO, -16, 11, 16, 17), null, 2.2);
  rr(ctx, -3.6, 17, 7.2, 17, 2);
  solid(ctx, lin(ctx, -4, 0, 4, 0, [[0, '#d24a3a'], [1, '#5e0d0d']]), null, 2.2);
  ctx.strokeStyle = col('#3a0606', 0.7);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (const y of [21, 25, 29]) {
    ctx.moveTo(-3.6, y);
    ctx.lineTo(3.6, y + 2.4);
  }
  ctx.stroke();
  circle(ctx, 0, 37, 4.6);
  solid(ctx, rad(ctx, -1.6, 35.4, 0, 0, 37, 4.6, [[0, ORO[0]], [0.5, ORO[2]], [1, ORO[3]]]), null, 2.2);
}

function espadas(ctx, o) {
  shadow(ctx, 44, 34, 6);
  // se cruzan a media hoja, con las empuñaduras abajo
  for (const a of [-0.74, 0.74]) {
    ctx.save();
    ctx.translate(0, -8);
    ctx.rotate(a);
    ctx.scale(0.9, 0.9);
    ctx.translate(0, 16);
    sword(ctx);
    ctx.restore();
  }
  sparkle(ctx, -22, -30, 5.5, twinkle(o.t, 0.6));
  sparkle(ctx, 24, -32, 4, twinkle(o.t, 2.7));
}

/** Persona en silueta (busto) con los pies del busto en (x, y) y escala s. */
function person(ctx, x, y, s, m) {
  ctx.beginPath();
  ctx.moveTo(x - 21 * s, y);
  ctx.bezierCurveTo(x - 21 * s, y - 22 * s, x - 12 * s, y - 25 * s, x, y - 25 * s);
  ctx.bezierCurveTo(x + 12 * s, y - 25 * s, x + 21 * s, y - 22 * s, x + 21 * s, y);
  ctx.closePath();
  solid(ctx, lin(ctx, x - 20 * s, y - 25 * s, x + 18 * s, y, [[0, m[0]], [0.5, m[1]], [1, m[2]]]), [x - 21 * s, y - 25 * s, x + 21 * s, y], 2.4, NOCHE, 0.3);
  circle(ctx, x, y - 37 * s, 11 * s);
  solid(ctx, rad(ctx, x - 4 * s, y - 41 * s, 1, x, y - 37 * s, 12 * s, [[0, m[0]], [0.6, m[1]], [1, m[2]]]), null, 2.4, NOCHE);
}

function equipo(ctx, o) {
  shadow(ctx, 42, 42, 6);
  const atras = ['#6d8fd0', '#33508f', '#17264d'];
  person(ctx, -19, 34, 0.82, atras);
  person(ctx, 19, 34, 0.82, atras);
  person(ctx, 0, 40, 1, ['#a9d3ff', '#3f86e8', '#183f8f']);
  // estrella en el pecho del de delante
  embossStar(ctx, 0, 27, 6, ORO, 1.4);
  sparkle(ctx, 30, -26, 4.5, twinkle(o.t, 1.3));
}

function carrito(ctx, o) {
  shadow(ctx, 44, 38, 5);
  // asa
  tube(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(-44, -30);
    ctx.lineTo(-36, -30);
    ctx.lineTo(-24, 16);
    ctx.lineTo(32, 16);
  }, 4.4, lin(ctx, 0, -30, 0, 16, [[0, '#dfe7f2'], [1, '#6c7a94']]), 2.2, NOCHE);
  rr(ctx, -48, -34, 12, 8, 3);
  solid(ctx, lin(ctx, 0, -34, 0, -26, [[0, '#ff7a6a'], [1, '#a3141a']]), null, 2.2);
  // mercancía: moneda y caja de regalo asomando
  coinFace(ctx, -6, -22, 11);
  rr(ctx, 8, -30, 20, 18, 2);
  solid(ctx, lin(ctx, 8, -30, 28, -12, [[0, '#9fd0ff'], [1, '#2a5fb8']]), null, 2.2, NOCHE);
  ctx.fillStyle = col('#ffd87a');
  ctx.fillRect(16, -30, 4, 18);
  ribbon(ctx, 18, -31, 12, ['#fff3c4', '#ffd87a', '#b5781c']);
  // cesta
  ctx.beginPath();
  ctx.moveTo(-32, -14);
  ctx.lineTo(42, -14);
  ctx.lineTo(34, 10);
  ctx.lineTo(-25, 10);
  ctx.closePath();
  ctx.fillStyle = lin(ctx, -30, -14, 36, 10, [[0, '#7cc0ff'], [0.5, '#3374cc'], [1, '#14306a']]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = col('#0a1a40', 0.55);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let x = -24; x < 42; x += 10) {
    ctx.moveTo(x, -14);
    ctx.lineTo(x - 2, 10);
  }
  ctx.moveTo(-32, -2);
  ctx.lineTo(42, -2);
  ctx.stroke();
  ctx.restore();
  ink(ctx, 2.6, NOCHE);
  rr(ctx, -34, -18, 78, 6, 3);
  solid(ctx, metal(ctx, PLATA, -34, -18, 44, -12), null, 2.2, NOCHE);
  // ruedas
  for (const x of [-16, 26]) {
    circle(ctx, x, 30, 7.5);
    solid(ctx, rad(ctx, x - 2, 28, 0, x, 30, 7.5, [[0, '#4c5875'], [1, '#121a2e']]), null, 2.2, NOCHE);
    circle(ctx, x, 30, 2.8);
    ctx.fillStyle = metal(ctx, ORO, x - 3, 27, x + 3, 33);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(-20, 16);
  ctx.lineTo(-16, 24);
  ctx.moveTo(30, 16);
  ctx.lineTo(26, 24);
  ink(ctx, 3, NOCHE);
  sparkle(ctx, 32, -36, 5, twinkle(o.t, 0.4));
}

function trofeo(ctx, o) {
  shadow(ctx, 44, 30, 5);
  // asas
  for (const s of [-1, 1]) {
    tube(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(s * 24, -30);
      ctx.bezierCurveTo(s * 44, -32, s * 42, -6, s * 14, -4);
    }, 5, metal(ctx, ORO, -40, -32, 40, 0), 2.2);
  }
  // copa
  ctx.beginPath();
  ctx.moveTo(-28, -36);
  ctx.lineTo(28, -36);
  ctx.bezierCurveTo(28, -10, 14, 2, 5, 4);
  ctx.lineTo(-5, 4);
  ctx.bezierCurveTo(-14, 2, -28, -10, -28, -36);
  ctx.closePath();
  solid(ctx, metal(ctx, ORO, -28, -36, 28, 4), [-28, -36, 28, 4], 2.8, TINTA, 0.4);
  oval(ctx, 0, -36, 28, 5.5);
  solid(ctx, metal(ctx, ORO, -28, -42, 28, -30), null, 2.4);
  oval(ctx, 0, -35.5, 23, 3.6);
  ctx.fillStyle = lin(ctx, 0, -39, 0, -32, [[0, '#6e470d'], [1, '#c98a22']]);
  ctx.fill();
  embossStar(ctx, 0, -16, 10, ORO, 1.8);
  // pie
  rr(ctx, -5, 3, 10, 11, 2);
  solid(ctx, metal(ctx, ORO, -5, 3, 5, 14), null, 2.2);
  oval(ctx, 0, 7, 8, 3);
  solid(ctx, metal(ctx, ORO, -8, 4, 8, 10), null, 1.8);
  ctx.beginPath();
  ctx.moveTo(-12, 14);
  ctx.lineTo(12, 14);
  ctx.lineTo(17, 22);
  ctx.lineTo(-17, 22);
  ctx.closePath();
  solid(ctx, metal(ctx, ORO, -17, 14, 17, 22), null, 2.4);
  rr(ctx, -24, 22, 48, 15, 3);
  solid(ctx, lin(ctx, -24, 22, 20, 37, [[0, '#3b4a6e'], [1, '#121a30']]), [-24, 22, 24, 37], 2.6, NOCHE, 0.25);
  rr(ctx, -11, 26.5, 22, 6, 1.5);
  solid(ctx, metal(ctx, ORO, -11, 26.5, 11, 32.5), null, 1.4);
  sparkle(ctx, -18, -28, 6, twinkle(o.t, 0.1));
  sparkle(ctx, 22, -10, 4, twinkle(o.t, 2.3));
}

function mapa(ctx, o) {
  shadow(ctx, 42, 42, 6);
  const P = [
    [[-42, -28], [-14, -34], [-14, 30], [-42, 36]],
    [[-14, -34], [14, -28], [14, 36], [-14, 30]],
    [[14, -28], [42, -34], [42, 30], [14, 36]],
  ];
  const panel = (p) => {
    ctx.beginPath();
    p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  };
  P.forEach((p, i) => {
    panel(p);
    ctx.fillStyle = i === 1 ? lin(ctx, -14, 0, 14, 0, [[0, '#cdb47e'], [1, '#e8d3a2']]) : lin(ctx, p[0][0], -30, p[2][0], 30, [[0, '#fbefcf'], [1, '#e2c98f']]);
    ctx.fill();
  });
  // mar, tierra y ruta (recortados al mapa entero)
  ctx.save();
  ctx.beginPath();
  for (const p of P) p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.clip();
  ctx.fillStyle = col('#6fb4d6', 0.55);
  ctx.beginPath();
  ctx.ellipse(-30, 22, 20, 16, 0, 0, TAU);
  ctx.ellipse(36, -22, 16, 14, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = col('#7fae5a', 0.75);
  ctx.beginPath();
  ctx.ellipse(-24, -12, 14, 10, 0.4, 0, TAU);
  ctx.ellipse(8, 14, 16, 9, -0.3, 0, TAU);
  ctx.ellipse(26, 0, 10, 7, 0.2, 0, TAU);
  ctx.fill();
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = col('#c8282e');
  ctx.beginPath();
  ctx.moveTo(-32, 18);
  ctx.bezierCurveTo(-18, -14, 6, 30, 24, -10);
  ctx.stroke();
  ctx.setLineDash([]);
  // sombra de los pliegues
  ctx.fillStyle = col('#5a3a10', 0.18);
  panel(P[1]);
  ctx.fill();
  ctx.restore();
  for (const p of P) {
    panel(p);
    ink(ctx, 2.4);
  }
  // cruz del destino
  ctx.beginPath();
  ctx.moveTo(19, -16);
  ctx.lineTo(29, -6);
  ctx.moveTo(29, -16);
  ctx.lineTo(19, -6);
  ctx.lineWidth = 6;
  ctx.strokeStyle = col(TINTA);
  ctx.stroke();
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = col('#e23038');
  ctx.stroke();
  sparkle(ctx, 24, -11, 8, twinkle(o.t, 1.6) * 0.8);
}

function ciudad(ctx, o) {
  shadow(ctx, 40, 46, 6);
  const pared = (x, y, w, h) => {
    rr(ctx, x, y, w, h, 1.5);
    solid(ctx, lin(ctx, x, y, x + w, y + h, [[0, '#f4e7c6'], [0.55, '#cdb58a'], [1, '#8a7250']]), null, 2.4);
  };
  const tejado = (pts, c = ['#ff7a5c', '#c8382a', '#6e1610']) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    solid(ctx, lin(ctx, pts[0][0], pts[1][1], pts[2][0], pts[0][1], [[0, c[0]], [0.5, c[1]], [1, c[2]]]), null, 2.4);
  };
  const ventanas = (list) => {
    for (const [x, y, w, h] of list) {
      rr(ctx, x, y, w, h, 1);
      ctx.fillStyle = GRIS ? col('#3a3f4a') : lin(ctx, x, y, x, y + h, [[0, '#fff3b0'], [1, '#ffb43a']]);
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = col(TINTA, 0.8);
      ctx.stroke();
    }
  };
  // torre del fondo con bandera
  ctx.beginPath();
  ctx.moveTo(-4, -34);
  ctx.lineTo(-4, -48);
  ink(ctx, 1.8);
  ctx.beginPath();
  ctx.moveTo(-4, -48);
  ctx.lineTo(10, -44);
  ctx.lineTo(-4, -40);
  ctx.closePath();
  solid(ctx, col('#e23038'), null, 1.4);
  pared(-14, -20, 20, 56);
  tejado([[-17, -20], [-4, -36], [9, -20]]);
  ventanas([[-8, -12, 7, 9], [-8, 4, 7, 9]]);
  // edificio de la derecha con cúpula dorada
  ctx.beginPath();
  ctx.arc(22, -2, 13, Math.PI, 0);
  ctx.closePath();
  solid(ctx, metal(ctx, ORO, 9, -15, 35, -2), [9, -15, 35, -2], 2.4, TINTA, 0.4);
  pared(6, -2, 32, 38);
  ventanas([[11, 6, 6, 8], [20, 6, 6, 8], [29, 6, 6, 8], [11, 20, 6, 8], [29, 20, 6, 8]]);
  rr(ctx, 19, 21, 8, 15, 4);
  ctx.fillStyle = col('#4a2c12');
  ctx.fill();
  // casa de la izquierda
  pared(-40, 8, 28, 28);
  tejado([[-44, 9], [-26, -8], [-8, 9]]);
  ventanas([[-35, 15, 7, 8], [-22, 15, 7, 8]]);
  rr(ctx, -31, 26, 8, 10, 3);
  ctx.fillStyle = col('#4a2c12');
  ctx.fill();
  // suelo
  rr(ctx, -46, 35, 92, 6, 3);
  solid(ctx, lin(ctx, 0, 35, 0, 41, [[0, '#8fb35e'], [1, '#3f5e22']]), null, 2.2);
  sparkle(ctx, 34, -26, 4.5, twinkle(o.t, 2));
}

function martillo(ctx, o) {
  shadow(ctx, 44, 30, 5);
  ctx.save();
  ctx.rotate(-0.62);
  // mango de madera con empuñadura
  rr(ctx, -4.5, -14, 9, 60, 4);
  solid(ctx, lin(ctx, -4.5, 0, 4.5, 0, [[0, '#f0b878'], [0.5, '#b06a30'], [1, '#5a2e10']]), null, 2.4);
  rr(ctx, -5.5, 26, 11, 18, 3);
  solid(ctx, lin(ctx, -5.5, 0, 5.5, 0, [[0, '#d24a3a'], [1, '#5e0d0d']]), null, 2.2);
  ctx.strokeStyle = col('#3a0606', 0.7);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (const y of [30, 35, 40]) {
    ctx.moveTo(-5.5, y);
    ctx.lineTo(5.5, y + 2.6);
  }
  ctx.stroke();
  // cabeza de acero
  ctx.beginPath();
  ctx.moveTo(-30, -26);
  ctx.lineTo(16, -30);
  ctx.lineTo(16, -8);
  ctx.lineTo(-30, -12);
  ctx.closePath();
  solid(ctx, metal(ctx, ACERO, -30, -30, 16, -8), [-30, -30, 16, -8], 2.6, NOCHE, 0.45);
  rr(ctx, 14, -34, 16, 30, 3);
  solid(ctx, metal(ctx, ACERO, 14, -34, 30, -4), [14, -34, 30, -4], 2.6, NOCHE, 0.45);
  rr(ctx, -6.5, -32, 13, 26, 2);
  solid(ctx, metal(ctx, ORO, -6.5, -32, 6.5, -6), null, 2.2);
  ctx.restore();
  sparkle(ctx, 26, -34, 5.5, twinkle(o.t, 1));
}

function calavera(ctx, o) {
  shadow(ctx, 44, 30, 5);
  const shape = () => {
    ctx.beginPath();
    ctx.arc(0, -8, 31, 0, TAU);
    rrSub(ctx, -17, 6, 34, 28, 8);
  };
  // contorno por debajo y luego el hueso encima (así no se ven las juntas)
  shape();
  ctx.lineWidth = 5.6;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = col(TINTA);
  ctx.stroke();
  shape();
  ctx.fillStyle = rad(ctx, -12, -22, 2, 0, -4, 44, [[0, '#ffffff'], [0.45, '#efe8d6'], [1, '#a89a7c']]);
  ctx.fill('nonzero');
  // sombras de los pómulos
  ctx.fillStyle = col('#8c8068', 0.35);
  oval(ctx, 0, 8, 22, 5);
  ctx.fill();
  // cuencas
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(s * 12, -4);
    ctx.rotate(s * -0.18);
    oval(ctx, 0, 0, 9, 10);
    ctx.fillStyle = rad(ctx, 0, 2, 1, 0, 0, 10, [[0, '#3a1e2a'], [1, '#120a14']]);
    ctx.fill();
    ink(ctx, 1.4);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.lineTo(4, 13);
  ctx.lineTo(-4, 13);
  ctx.closePath();
  ctx.fillStyle = col('#24141c');
  ctx.fill();
  // dientes
  ctx.strokeStyle = col('#5a4a36');
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-13, 22);
  ctx.lineTo(13, 22);
  for (const x of [-9, -3, 3, 9]) {
    ctx.moveTo(x, 17);
    ctx.lineTo(x, 31);
  }
  ctx.stroke();
  sparkle(ctx, -24, -32, 5, twinkle(o.t, 0.9));
}

/** Rectángulo redondeado añadido al trazado actual (sin beginPath). */
function rrSub(ctx, x, y, w, h, r) {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function pacto(ctx, o) {
  shadow(ctx, 44, 34, 5);
  // pergamino
  rr(ctx, -27, -32, 54, 62, 3);
  solid(ctx, lin(ctx, -27, -32, 27, 30, [[0, '#fff6dc'], [0.6, '#efd9a6'], [1, '#c9a868']]), null, 2.4);
  ctx.fillStyle = col('#8a6a3a', 0.6);
  for (const [y, w] of [[-20, 38], [-12, 32], [-4, 38], [4, 26], [12, 18]]) ctx.fillRect(-19, y, w, 2.6);
  // rodillos de arriba y abajo
  for (const y of [-34, 30]) {
    rr(ctx, -31, y - 5, 62, 10, 5);
    solid(ctx, lin(ctx, 0, y - 5, 0, y + 5, [[0, '#f3c78a'], [0.5, '#b06a30'], [1, '#5a2e10']]), null, 2.2);
    for (const s of [-1, 1]) {
      circle(ctx, s * 33, y, 4.6);
      solid(ctx, rad(ctx, s * 33 - 1.6, y - 1.6, 0, s * 33, y, 4.6, [[0, ORO[0]], [0.5, ORO[2]], [1, ORO[3]]]), null, 2);
    }
  }
  // sello de lacre con cintas
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(16 + s * 2, 18);
    ctx.lineTo(16 + s * 9, 42);
    ctx.lineTo(16 + s * 4.5, 39);
    ctx.lineTo(16 + s * 1, 43);
    ctx.lineTo(16 - s * 3, 20);
    ctx.closePath();
    solid(ctx, lin(ctx, 10, 18, 22, 42, [[0, '#3f86e8'], [1, '#14306a']]), null, 2);
  }
  ctx.beginPath();
  for (let i = 0; i < 20; i++) {
    const a = (i * TAU) / 20;
    const r = i % 2 ? 11 : 12.4;
    if (i) ctx.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r);
    else ctx.moveTo(16 + r, 16);
  }
  ctx.closePath();
  solid(ctx, rad(ctx, 12, 12, 1, 16, 16, 13, [[0, '#ff7a6a'], [0.6, '#c81e22'], [1, '#6e0a0e']]), null, 2.2);
  circle(ctx, 16, 16, 7.5);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = col('#6e0a0e', 0.8);
  ctx.stroke();
  starPath(ctx, 16, 16.5, 5.4);
  ctx.fillStyle = col('#ff9a8a');
  ctx.fill();
  sparkle(ctx, -26, -42, 4.5, twinkle(o.t, 2.5));
}

function ancla(ctx, o) {
  shadow(ctx, 44, 30, 5);
  const m = metal(ctx, ACERO, -30, -44, 30, 40);
  // brazos
  tube(ctx, () => {
    ctx.beginPath();
    ctx.arc(0, 4, 30, 0.32, Math.PI - 0.32);
  }, 7, m, 2.4, NOCHE);
  for (const s of [-1, 1]) {
    const a = s < 0 ? Math.PI - 0.32 : 0.32;
    const x = Math.cos(a) * 30;
    const y = 4 + Math.sin(a) * 30;
    ctx.beginPath();
    ctx.moveTo(x + s * 2, y - 14);
    ctx.lineTo(x + s * 9, y + 3);
    ctx.lineTo(x - s * 7, y + 4);
    ctx.closePath();
    solid(ctx, m, null, 2.4, NOCHE);
  }
  // caña, cepo y argolla
  tube(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(0, -27);
    ctx.lineTo(0, 33);
  }, 8, m, 2.4, NOCHE);
  tube(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(-19, -22);
    ctx.lineTo(19, -22);
  }, 6, m, 2.4, NOCHE);
  for (const s of [-1, 1]) {
    circle(ctx, s * 21, -22, 4.4);
    solid(ctx, m, null, 2.2, NOCHE);
  }
  tube(ctx, () => {
    circle(ctx, 0, -35, 7.5);
  }, 4.6, metal(ctx, ORO, -8, -43, 8, -27), 2.2, TINTA);
  circle(ctx, 0, 34, 5);
  solid(ctx, metal(ctx, ORO, -5, 29, 5, 39), null, 2.2);
  // brillo de la caña
  ctx.beginPath();
  ctx.moveTo(-1.8, -24);
  ctx.lineTo(-1.8, 26);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = col('#ffffff', 0.6);
  ctx.stroke();
  sparkle(ctx, 22, -36, 5, twinkle(o.t, 1.7));
}

// ---------------------------------------------------- insignias de rango

/** Galón (V invertida) con el vértice en (0, y). */
function chevron(ctx, y, w = 22, h = 13, d = 7) {
  ctx.beginPath();
  ctx.moveTo(-w, y + h);
  ctx.lineTo(0, y);
  ctx.lineTo(w, y + h);
  ctx.lineTo(w, y + h + d);
  ctx.lineTo(0, y + d);
  ctx.lineTo(-w, y + h + d);
  ctx.closePath();
}

/**
 * Insignia del rango i (0-10) en la caja de 100: galones (0-3), barras (4-5),
 * estrellas (6-10); el borde pasa de tela a plata y a oro, y los dos últimos
 * llevan corona de laurel (y el último, rayos y una corona encima).
 */
function rankBadge(ctx, i, color, t = 0) {
  const luz = mix(color, '#ffffff', 0.6);
  const sombra = mix(color, '#000000', 0.55);
  const ins = [luz, mix(color, '#ffffff', 0.2), color, sombra];
  const borde = i >= 6 ? ORO : i >= 4 ? PLATA : null;
  if (i >= 9) {
    halo(ctx, 0, 0, 52, i === 10 ? '#ffd87a' : color, 0.4);
    if (i === 10) rays(ctx, 0, 0, 50, '#ffe7a0', 0.32, t * 0.2, 14);
    wreath(ctx, 4, 38, 6, 14, ORO, 24, 140);
  } else if (i >= 6) {
    halo(ctx, 0, 0, 46, color, 0.22);
  }
  ctx.save();
  const k = i >= 9 ? 0.8 : 1;
  ctx.scale(k, k);
  shieldPath(ctx, 30, 38, 2);
  if (borde) {
    solid(ctx, metal(ctx, borde, -30, -40, 30, 40), [-30, -42, 30, 40], 2.8, TINTA, 0.4);
    ctx.save();
    ctx.translate(0, 1.5);
    ctx.scale(0.82, 0.84);
    shieldPath(ctx, 30, 38, 2);
    ctx.restore();
  } else {
    shieldPath(ctx, 30, 38, 2);
  }
  ctx.fillStyle = lin(ctx, -28, -36, 26, 40, [[0, mix('#26324f', color, 0.32)], [0.55, mix('#141c30', color, 0.18)], [1, mix('#0a0f1c', color, 0.08)]]);
  ctx.fill();
  gloss(ctx, -30, -40, 30, 0, 0.16);
  if (borde) ink(ctx, 2, TINTA);
  else {
    // parche de tela: borde del color del rango y pespunte
    ink(ctx, 3.4, NOCHE);
    ctx.save();
    ctx.translate(0, 1);
    ctx.scale(0.88, 0.89);
    shieldPath(ctx, 30, 38, 2);
    ctx.restore();
    ctx.setLineDash([3, 2.6]);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = col(luz, 0.75);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const fill = (x0, y0, x1, y1) => lin(ctx, x0, y0, x1, y1, [[0, ins[0]], [0.4, ins[1]], [1, ins[3]]]);
  if (i <= 3) {
    const n = Math.min(3, i + 1);
    const step = 12;
    const y0 = -6 - ((n - 1) * step) / 2 - (i === 3 ? 6 : 0);
    for (let j = 0; j < n; j++) {
      chevron(ctx, y0 + j * step);
      solid(ctx, fill(-22, y0 + j * step, 22, y0 + j * step + 20), null, 2, NOCHE);
    }
    if (i === 3) {
      // balancín debajo de los galones
      ctx.beginPath();
      ctx.moveTo(-20, y0 + 3 * step + 2);
      ctx.quadraticCurveTo(0, y0 + 3 * step + 14, 20, y0 + 3 * step + 2);
      ctx.lineTo(20, y0 + 3 * step + 8);
      ctx.quadraticCurveTo(0, y0 + 3 * step + 20, -20, y0 + 3 * step + 8);
      ctx.closePath();
      solid(ctx, fill(-20, 0, 20, 30), null, 2, NOCHE);
    }
  } else if (i <= 5) {
    const n = i - 3;
    for (let j = 0; j < n; j++) {
      const y = n === 1 ? -5 : -14 + j * 17;
      rr(ctx, -18, y, 36, 11, 2.5);
      solid(ctx, metal(ctx, [ins[0], ins[1], ins[2], ins[3]], -18, y, 18, y + 11), [-18, y, 18, y + 11], 2, NOCHE, 0.45);
    }
  } else {
    const n = i - 5;
    const rows = { 1: [[0, -2, 14]], 2: [[-11, -2, 10], [11, -2, 10]], 3: [[0, -15, 10], [-12, 5, 10], [12, 5, 10]], 4: [[-11, -13, 9], [11, -13, 9], [-11, 9, 9], [11, 9, 9]], 5: [[0, -17, 9], [-14, -2, 8.5], [14, -2, 8.5], [-8, 15, 8], [8, 15, 8]] }[n];
    for (const [x, y, r] of rows) embossStar(ctx, x, y, r, ins, 1.8, NOCHE);
  }
  ctx.restore();
  if (i === 10) {
    ctx.save();
    ctx.translate(0, -38);
    ctx.scale(0.36, 0.36);
    corona(ctx, { t });
    ctx.restore();
  }
  if (i >= 6) sparkle(ctx, -20, -28, 4 + (i - 6), twinkle(t, i));
}

function insignia(ctx, o) {
  shadow(ctx, 44, 30, 5);
  rankBadge(ctx, 3, '#ffd87a', o.t);
}

// ------------------------------------------------------------ dibujo

const DIBUJOS = {
  monedas,
  moneda,
  marco,
  destello,
  cohete,
  ticket,
  corona,
  diana,
  laurel,
  espadas,
  equipo,
  carrito,
  trofeo,
  insignia,
  mapa,
  ciudad,
  martillo,
  calavera,
  pacto,
  ancla,
  escudo,
};
for (const [k, pal] of Object.entries(COFRES)) DIBUJOS[k] = (ctx, o) => chest(ctx, o, pal);

/** Color del resplandor de cada premio cuando se destaca (opts.brillo). */
const BRILLO = { destello: '#b46bff', 'cofre-campana': '#7cc0ff', 'cofre-comandante': '#c48cff', 'cofre-temporada': '#ff9d2e', cohete: '#ff8a5c', equipo: '#7cc0ff', ancla: '#7cc0ff' };

/**
 * Dibuja el premio `kind` centrado en (cx, cy) dentro de un cuadrado de lado
 * `size`. opts: { abierto (cofres), gris (bloqueado), brillo (0-1, halo y
 * rayos), t (segundos, para el parpadeo de las chispas), y en los cofres:
 * tapa (0-1, se levanta y sale luz), alto (en el aire, en centésimas de
 * `size`) y luz (color del brillo) }. Devuelve false si no conoce el tipo.
 */
export function drawReward(ctx, kind, cx, cy, size, opts = {}) {
  const fn = DIBUJOS[kind];
  if (!fn || !(size > 0)) return false;
  const prev = GRIS;
  GRIS = !!opts.gris || kind === 'cofre-cerrado-gris';
  const o = { abierto: !!opts.abierto, brillo: GRIS ? 0 : clamp(+opts.brillo || 0, 0, 1), t: +opts.t || 0, tapa: +opts.tapa || 0, alto: +opts.alto || 0, luz: opts.luz };
  ctx.save();
  try {
    ctx.translate(cx, cy);
    ctx.scale(size / 100, size / 100);
    if (o.brillo > 0) {
      const c = o.luz || BRILLO[kind] || '#ffd87a';
      rays(ctx, 0, 0, 50, c, 0.3 * o.brillo, o.t * 0.3, 12);
      halo(ctx, 0, 0, 50, c, 0.55 * o.brillo);
    }
    fn(ctx, o);
  } finally {
    ctx.restore();
    GRIS = prev;
  }
  return true;
}

const _imagenes = new Map();

function claveImagen(kind, size, dpr, opts) {
  return [kind, size, dpr, opts.abierto ? 1 : 0, opts.gris ? 1 : 0, (+opts.brillo || 0).toFixed(2), (+opts.t || 0).toFixed(2)].join('|');
}

/** ¿Está ya hecha esa imagen? (rewardImage la devolvería sin dibujar nada) */
export function rewardImageReady(kind, size, opts = {}) {
  if (typeof document === 'undefined' || !DIBUJOS[kind] || !(size > 0)) return true;
  const dpr = Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  return _imagenes.has(claveImagen(kind, size, dpr, opts));
}

/**
 * Imagen (dataURL PNG) del premio para un <img>, de `size` píxeles CSS y
 * dibujada a la densidad de la pantalla. Se guarda: pedirla otra vez con
 * las mismas opciones no vuelve a dibujar. Sin documento devuelve ''.
 */
export function rewardImage(kind, size, opts = {}) {
  if (typeof document === 'undefined' || !DIBUJOS[kind] || !(size > 0)) return '';
  const dpr = Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  const key = claveImagen(kind, size, dpr, opts);
  let url = _imagenes.get(key);
  if (url) return url;
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(size * dpr);
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  drawReward(ctx, kind, size / 2, size / 2, size, opts);
  url = c.toDataURL('image/png');
  if (_imagenes.size > 400) _imagenes.delete(_imagenes.keys().next().value);
  _imagenes.set(key, url);
  return url;
}

/**
 * Insignia del rango militar `rankIndex` (0 = Recluta … 10 = Leyenda) en un
 * cuadrado de lado `size` centrado en (cx, cy); `color` es el del rango.
 */
export function drawRankBadge(ctx, cx, cy, size, rankIndex, color = '#ffd87a') {
  if (!(size > 0)) return;
  const i = clamp(Math.round(+rankIndex || 0), 0, 10);
  const c = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(color) ? color : '#ffd87a';
  const prev = GRIS;
  GRIS = false;
  ctx.save();
  try {
    ctx.translate(cx, cy);
    ctx.scale(size / 100, size / 100);
    rankBadge(ctx, i, c);
  } finally {
    ctx.restore();
    GRIS = prev;
  }
}

// ------------------------------------------------- fondo de trincheras

/** Generador pseudoaleatorio pequeño (el fondo sale siempre igual). */
function rand(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const SILUETA = '#070a14';
const _capas = new Map();

/** Escala real del lienzo (para guardar las capas a su resolución). */
function scaleOf(ctx) {
  const m = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
  const k = m ? Math.hypot(m.a, m.b) : 1;
  return Number.isFinite(k) && k > 0 ? Math.min(4, k) : 1;
}

/** Pinta una capa fija desde su copia guardada (o directamente si no hay DOM). */
function layer(ctx, name, W, H, paint) {
  if (typeof document === 'undefined') {
    paint(ctx, W, H);
    return;
  }
  const k = scaleOf(ctx);
  const key = `${name}|${W}|${H}|${k}`;
  let c = _capas.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(W * k));
    c.height = Math.max(1, Math.ceil(H * k));
    const g = c.getContext('2d');
    g.scale(k, k);
    paint(g, W, H);
    if (_capas.size >= 8) _capas.delete(_capas.keys().next().value);
    _capas.set(key, c);
  }
  ctx.drawImage(c, 0, 0, W, H);
}

/** Medidas compartidas por las capas del fondo. */
function geo(W, H) {
  const s = H / 220;
  return { s, hy: H * 0.78, L: Math.min(W * 0.36, 430 * s) };
}

/** Cielo de anochecer, resplandor en el horizonte y colinas lejanas. */
function paintSky(ctx, W, H) {
  const { s, hy } = geo(W, H);
  ctx.fillStyle = lin(ctx, 0, 0, 0, H, [[0, '#0b1020'], [0.42, '#111a2e'], [0.66, '#231f33'], [0.8, '#4a2c2c'], [1, '#160f14']]);
  ctx.fillRect(0, 0, W, H);
  // resplandor ancho y bajo (elipse) con el sol ya puesto
  const R = Math.max(W * 0.55, 300 * s);
  ctx.save();
  ctx.translate(W / 2, hy);
  ctx.scale(1, 0.3);
  ctx.fillStyle = rad(ctx, 0, 0, 0, 0, 0, R, [[0, '#ffb35c', 0.6], [0.22, '#ff8a3d', 0.32], [0.55, '#b4462a', 0.12], [1, '#b4462a', 0]]);
  ctx.fillRect(-R, -R, R * 2, R * 2);
  ctx.restore();
  // estrellas tenues arriba
  const rnd = rand(7);
  ctx.fillStyle = col('#dfe8ff', 0.5);
  for (let i = 0; i < Math.round(W / 22); i++) {
    const x = rnd() * W;
    const y = rnd() * H * 0.45;
    const r = (0.4 + rnd() * 0.7) * Math.max(0.7, s);
    ctx.globalAlpha = 0.25 + rnd() * 0.5;
    ctx.fillRect(x, y, r, r);
  }
  ctx.globalAlpha = 1;
  // colinas lejanas con el filo encendido por el sol; la segunda es la
  // llanura, que aún recoge algo de luz cálida y se oscurece hacia delante
  const rim = (a) => lin(ctx, 0, 0, W, 0, [[0, '#ffb35c', 0], [0.3, '#ffc070', a * 0.6], [0.5, '#ffd08a', a], [0.7, '#ffc070', a * 0.6], [1, '#ffb35c', 0]]);
  const hills = [
    [3, hy - 9 * s, 10 * s, '#1d1a2a', 0.55],
    [9, hy + 1 * s, 5 * s, lin(ctx, 0, hy - 4 * s, 0, H, [[0, '#211922'], [0.45, '#15111c'], [1, '#0b0a12']]), 0],
  ];
  for (const [seed, y0, amp, fill, a] of hills) {
    const r = rand(seed);
    const ph = [r() * TAU, r() * TAU];
    const yAt = (x) => y0 - amp * (0.5 + 0.5 * Math.sin(x / (90 * s) + ph[0]) * Math.sin(x / (37 * s) + ph[1]));
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, yAt(x));
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = typeof fill === 'string' ? col(fill) : fill;
    ctx.fill();
    if (!a) continue;
    ctx.beginPath();
    for (let x = 0; x <= W + 8; x += 8) (x ? ctx.lineTo(x, yAt(x)) : ctx.moveTo(x, yAt(x)));
    ctx.strokeStyle = rim(a);
    ctx.lineWidth = 1.1 * s;
    ctx.stroke();
  }
}

/** Saco terrero en silueta con el canto de arriba iluminado. */
function sandbag(ctx, x, y, w, h) {
  rr(ctx, x - w / 2, y - h, w, h, h * 0.45);
  ctx.fillStyle = col(SILUETA);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - w * 0.38, y - h + 0.6);
  ctx.quadraticCurveTo(x, y - h - h * 0.12, x + w * 0.38, y - h + 0.6);
  ctx.strokeStyle = col('#ff9d5c', 0.32);
  ctx.lineWidth = Math.max(0.8, h * 0.13);
  ctx.stroke();
}

/** Pareja de postes en aspa con alambre de espino entre (x0, x1). */
function wire(ctx, x0, x1, gy, s, rnd) {
  ctx.strokeStyle = col(SILUETA);
  ctx.lineCap = 'round';
  const posts = [x0, (x0 + x1) / 2, x1];
  ctx.lineWidth = 2.4 * s;
  ctx.beginPath();
  for (const x of posts) {
    const h = (24 + rnd() * 8) * s;
    ctx.moveTo(x - 7 * s, gy(x));
    ctx.lineTo(x + 6 * s, gy(x) - h);
    ctx.moveTo(x + 7 * s, gy(x));
    ctx.lineTo(x - 6 * s, gy(x) - h);
  }
  ctx.stroke();
  // alambres que cuelgan y sus púas
  ctx.lineWidth = 0.9 * s;
  for (const k of [0.45, 0.75]) {
    ctx.beginPath();
    for (let i = 0; i < posts.length - 1; i++) {
      const a = posts[i];
      const b = posts[i + 1];
      const ya = gy(a) - 26 * s * k;
      const yb = gy(b) - 26 * s * k;
      ctx.moveTo(a, ya);
      ctx.quadraticCurveTo((a + b) / 2, (ya + yb) / 2 + 6 * s, b, yb);
      for (let u = 0.15; u < 1; u += 0.2) {
        const x = a + (b - a) * u;
        const y = ya + (yb - ya) * u + 6 * s * 2 * u * (1 - u);
        ctx.moveTo(x - 2 * s, y - 2 * s);
        ctx.lineTo(x + 2 * s, y + 2 * s);
      }
    }
    ctx.stroke();
  }
}

/** Un lado del frente: loma, sacos, alambradas y (a la izquierda) el mástil. */
function paintSide(ctx, W, H, left) {
  const { s, hy, L } = geo(W, H);
  const rnd = rand(left ? 11 : 23);
  ctx.save();
  if (!left) {
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }
  const top = hy - (left ? 22 : 14) * s;
  // perfil de la loma: alta junto al borde y baja hacia el centro
  const gy = (x) => {
    const u = clamp(x / (L * 1.25), 0, 1);
    const e = u * u * (3 - 2 * u);
    return top + (H * 0.97 - top) * e + Math.sin(x / (23 * s)) * 1.6 * s;
  };
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= L * 1.3; x += 4) ctx.lineTo(x, gy(x));
  ctx.lineTo(L * 1.3, H);
  ctx.closePath();
  ctx.fillStyle = col(SILUETA);
  ctx.fill();
  // filo de luz de la loma
  ctx.beginPath();
  for (let x = 0; x <= L * 1.1; x += 4) (x ? ctx.lineTo(x, gy(x)) : ctx.moveTo(x, gy(x)));
  ctx.strokeStyle = lin(ctx, 0, 0, L * 1.1, 0, [[0, '#ff9d5c', 0.28], [1, '#ff9d5c', 0]]);
  ctx.lineWidth = 1.2 * s;
  ctx.stroke();
  // muro de sacos terreros
  const bw = 21 * s;
  const bh = 8.5 * s;
  const x0 = L * (left ? 0.3 : 0.1);
  const x1 = L * (left ? 0.74 : 0.62);
  // soldados que asoman por detrás de los sacos: casco y cañón del fusil
  for (const u of left ? [0.46, 0.6] : [0.31]) {
    const x = L * u;
    const y = gy(x) - 2 * s - bh * 2.64;
    ctx.fillStyle = col(SILUETA);
    ctx.beginPath();
    ctx.ellipse(x, y, 7 * s, 6 * s, 0, Math.PI, 0);
    ctx.closePath();
    ctx.ellipse(x, y, 10.5 * s, 1.8 * s, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, y, 7 * s, 6 * s, 0, Math.PI * 1.4, Math.PI * 1.92);
    ctx.strokeStyle = col('#ff9d5c', 0.4);
    ctx.lineWidth = 1 * s;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 6 * s, y + 8 * s);
    ctx.lineTo(x + 17 * s, y - 15 * s);
    ctx.strokeStyle = col(SILUETA);
    ctx.lineWidth = 1.8 * s;
    ctx.stroke();
  }
  for (let row = 0; row < 3; row++) {
    for (let x = x0 + (row % 2) * bw * 0.5 + row * bw * 0.4; x < x1 - row * bw * 0.4; x += bw * 0.92) {
      sandbag(ctx, x, gy(x) + 2 * s - row * bh * 0.82, bw * (0.9 + rnd() * 0.15), bh);
    }
  }
  // alambrada hacia el centro
  wire(ctx, L * 0.82, L * 1.12, gy, s, rnd);
  if (left) {
    // mástil (la bandera se pinta aparte porque ondea)
    const px = L * 0.16;
    ctx.fillStyle = col(SILUETA);
    ctx.fillRect(px - 1.6 * s, gy(px) - 118 * s, 3.2 * s, 120 * s);
    circle(ctx, px, gy(px) - 119 * s, 3 * s);
    ctx.fill();
    ctx.fillStyle = col('#ff9d5c', 0.3);
    ctx.fillRect(px - 1.6 * s, gy(px) - 116 * s, 0.9 * s, 112 * s);
  } else {
    // árbol roto y estacas
    const tx = L * 0.2;
    ctx.strokeStyle = col(SILUETA);
    ctx.lineCap = 'round';
    ctx.lineWidth = 6 * s;
    ctx.beginPath();
    ctx.moveTo(tx, gy(tx) + 2 * s);
    ctx.lineTo(tx + 3 * s, gy(tx) - 64 * s);
    ctx.stroke();
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(tx + 1.5 * s, gy(tx) - 34 * s);
    ctx.lineTo(tx + 20 * s, gy(tx) - 54 * s);
    ctx.moveTo(tx + 2.5 * s, gy(tx) - 50 * s);
    ctx.lineTo(tx - 13 * s, gy(tx) - 68 * s);
    ctx.moveTo(tx + 3 * s, gy(tx) - 62 * s);
    ctx.lineTo(tx + 8 * s, gy(tx) - 78 * s);
    ctx.stroke();
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    for (const [u, h, a] of [[0.68, 20, 0.2], [0.74, 15, -0.15]]) {
      const x = L * u;
      ctx.moveTo(x, gy(x));
      ctx.lineTo(x + Math.sin(a) * h * s, gy(x) - h * s);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Capa de delante: los dos lados del frente y el suelo del centro. */
function paintFront(ctx, W, H) {
  const { s } = geo(W, H);
  paintSide(ctx, W, H, true);
  paintSide(ctx, W, H, false);
  // tierra de nadie: franja baja con algún bache
  const r = rand(5);
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W + 10; x += 10) ctx.lineTo(x, H * 0.965 - (0.5 + 0.5 * Math.sin(x / (40 * s) + r() * 0.3)) * 3 * s);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fillStyle = col(SILUETA);
  ctx.fill();
  // velo arriba para que se lea el título y fundido abajo con la página
  ctx.fillStyle = lin(ctx, 0, 0, 0, H * 0.5, [[0, '#0e1424', 0.55], [1, '#0e1424', 0]]);
  ctx.fillRect(0, 0, W, H * 0.5);
  ctx.fillStyle = lin(ctx, 0, H * 0.9, 0, H, [[0, '#0e1424', 0], [1, '#0e1424', 0.9]]);
  ctx.fillRect(0, H * 0.9, W, H * 0.1);
}

/** Humo que va a la deriva por delante del horizonte. */
function smoke(ctx, W, H, t) {
  const { s, hy } = geo(W, H);
  const rnd = rand(31);
  for (let i = 0; i < 7; i++) {
    const r = (50 + rnd() * 60) * s;
    const span = W + r * 4;
    const x = ((rnd() * span + t * (5 + rnd() * 7) * s) % span) - r * 2;
    const y = hy - (8 + rnd() * 50) * s;
    const a = 0.07 + rnd() * 0.07;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(2.2, 1);
    ctx.fillStyle = rad(ctx, 0, 0, 0, 0, 0, r, [[0, '#b9a5a3', a], [0.6, '#8a7a82', a * 0.45], [1, '#8a7a82', 0]]);
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }
  // pavesas que suben despacio
  ctx.fillStyle = col('#ffc27a');
  for (let i = 0; i < 9; i++) {
    const x = (rnd() * W + Math.sin(t * 0.7 + i) * 6 * s) % W;
    const rise = (t * (4 + rnd() * 5) * s + rnd() * 90 * s) % (90 * s);
    ctx.globalAlpha = 0.5 * (1 - rise / (90 * s));
    ctx.fillRect(x, hy - rise, 1.4 * s, 1.4 * s);
  }
  ctx.globalAlpha = 1;
}

/** La bandera del mástil, que ondea. */
function flag(ctx, W, H, t) {
  const { s, hy, L } = geo(W, H);
  const px = L * 0.16;
  const top = hy - 22 * s;
  const u = clamp(px / (L * 1.25), 0, 1);
  const gy = top + (H * 0.97 - top) * u * u * (3 - 2 * u) + Math.sin(px / (23 * s)) * 1.6 * s;
  const y = gy - 116 * s;
  const fw = 38 * s;
  const fh = 22 * s;
  const wave = (k) => Math.sin(k * 5 - t * 4) * 2.6 * s * k;
  ctx.beginPath();
  ctx.moveTo(px, y);
  for (let k = 0.1; k <= 1.001; k += 0.1) ctx.lineTo(px + fw * k, y + wave(k) + k * 2 * s);
  for (let k = 1; k >= -0.001; k -= 0.1) ctx.lineTo(px + fw * k, y + fh + wave(k) + k * 2 * s);
  ctx.closePath();
  ctx.fillStyle = lin(ctx, px, y, px + fw, y + fh, [[0, '#3a1418'], [1, '#14080c']]);
  ctx.fill();
  ctx.strokeStyle = col('#ff9d5c', 0.28);
  ctx.lineWidth = 0.9 * s;
  ctx.stroke();
}

/**
 * Fondo de la cabecera: trincheras en silueta a los dos lados (sacos
 * terreros, alambradas, un mástil con bandera), el centro despejado para el
 * texto, resplandor cálido en el horizonte y humo a la deriva (t en
 * segundos). Las partes fijas se guardan; cada fotograma solo pinta el humo
 * y la bandera.
 */
export function drawTrincheraBackdrop(ctx, W, H, t = 0) {
  if (!(W > 0 && H > 0)) return;
  const prev = GRIS;
  GRIS = false;
  try {
    layer(ctx, 'cielo', W, H, paintSky);
    smoke(ctx, W, H, +t || 0);
    layer(ctx, 'frente', W, H, paintFront);
    flag(ctx, W, H, +t || 0);
  } finally {
    GRIS = prev;
  }
}
