// Arte de los emblemas (escudos) y de sus marcos, dibujado con canvas con el
// aspecto de las insignias del competitivo: forma con aro de metal biselado y
// contorno oscuro, campo con degradado, rayos y sombra interior, símbolo en
// relieve (contorno, sombra, degradado, filo de luz y detalles) y un brillo
// de cristal encima. La luz llega siempre de arriba a la izquierda.
//
// Todo se dibuja en una caja de 100 × 100 unidades centrada en (0, 0) (el
// emblema ocupa ±48) que se escala al tamaño pedido. Con lienzos disponibles
// (navegador) el símbolo se compone en capas; sin ellos (pruebas en Node) se
// dibuja directo, más sencillo. Sin DOM: se puede importar en las pruebas.
//
// La caché (icons.js) guarda cada emblema y cada marco ya pintado, así que en
// el mapa y en las listas solo cuesta un drawImage.

const TAU = Math.PI * 2;

// ---------------------------------------------------------------- colores

const _rgb = new Map();

/** [r, g, b] de un color '#rgb', '#rrggbb' o 'rgb(r, g, b)'. */
export function rgbOf(c) {
  let v = _rgb.get(c);
  if (v) return v;
  const s = String(c || '').trim();
  if (s[0] === '#') {
    let h = s.slice(1);
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    const n = parseInt(h.slice(0, 6), 16);
    v = Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [128, 128, 128];
  } else {
    const m = s.match(/(\d+(?:\.\d+)?)[^\d]+(\d+(?:\.\d+)?)[^\d]+(\d+(?:\.\d+)?)/);
    v = m ? [+m[1], +m[2], +m[3]].map((x) => Math.max(0, Math.min(255, Math.round(x)))) : [128, 128, 128];
  }
  if (_rgb.size > 400) _rgb.clear();
  _rgb.set(c, v);
  return v;
}

const hexOf = ([r, g, b]) => `#${[r, g, b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')}`;

/** Mezcla de dos colores (k = 0 → a, k = 1 → b), como '#rrggbb'. */
export function mix(a, b, k) {
  const x = rgbOf(a);
  const y = rgbOf(b);
  return hexOf(x.map((v, i) => v + (y[i] - v) * k));
}

/** Color con transparencia, como 'rgba(...)'. */
function rgba(c, a) {
  const [r, g, b] = rgbOf(c);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/** Luminancia aproximada (0-1). */
function lum(c) {
  const [r, g, b] = rgbOf(c);
  return (0.3 * r + 0.59 * g + 0.11 * b) / 255;
}

/** Tono (0-360) y saturación (0-1). */
function hueSat(c) {
  const [r, g, b] = rgbOf(c).map((x) => x / 255);
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  const s = mx === 0 ? 0 : d / mx;
  let h = 0;
  if (d > 0) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, s];
}

function lin(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c, a = 1] of stops) g.addColorStop(o, a >= 1 ? rgba(c, 1) : rgba(c, a));
  return g;
}

function rad(ctx, x0, y0, r0, x1, y1, r1, stops) {
  const g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
  for (const [o, c, a = 1] of stops) g.addColorStop(o, rgba(c, a));
  return g;
}

// Rampas de metal, de la luz a la sombra
export const ORO = ['#fff3c4', '#ffd87a', '#d9982b', '#8a5d14'];
export const PLATA = ['#ffffff', '#dde6f2', '#97a6bd', '#4a566d'];
export const BRONCE = ['#ffdcae', '#e39d5a', '#a6622b', '#5a300f'];
const HIERRO = ['#c9d2e0', '#7d8aa0', '#434d60', '#1a2030'];
const TINTA = '#1c1106';
const NOCHE = '#0a1022';

function metal(ctx, m, x0, y0, x1, y1) {
  return lin(ctx, x0, y0, x1, y1, [[0, m[0]], [0.3, m[1]], [0.68, m[2]], [1, m[3]]]);
}

/** Metal del aro del emblema según el color de la figura: oro, plata, hierro o el propio color. */
export function rimMetal(fg) {
  const [h, s] = hueSat(fg);
  const l = lum(fg);
  if (s > 0.35 && h >= 30 && h <= 62 && l > 0.45) return ORO;
  if (s > 0.35 && h >= 15 && h < 30 && l > 0.35) return BRONCE;
  if (s < 0.18 && l > 0.55) return PLATA;
  if (l < 0.22) return HIERRO;
  return [mix(fg, '#ffffff', 0.72), mix(fg, '#ffffff', 0.32), mix(fg, '#000000', 0.12), mix(fg, '#000000', 0.62)];
}

// ---------------------------------------------------------------- trazos

function circ(ctx, x, y, r) {
  ctx.moveTo(x + r, y);
  ctx.arc(x, y, r, 0, TAU);
}

function poly(ctx, pts) {
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

/** Polígono simétrico: los puntos de la mitad derecha (de arriba abajo) se reflejan. */
function mirrorPoly(ctx, half) {
  const pts = [...half];
  for (let i = half.length - 2; i >= 0; i -= 2) pts.push(-half[i], half[i + 1]);
  poly(ctx, pts);
}

function rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function starTo(ctx, x, y, R, r, n = 5, rot = -Math.PI / 2) {
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n;
    const d = i % 2 ? r : R;
    if (i) ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    else ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
}

/** Almenas: la línea de arriba de un muro de x0 a x1 en y, con n merlones de alto h. */
function crenel(ctx, x0, x1, y, h, n) {
  const w = (x1 - x0) / (n * 2 - 1);
  ctx.lineTo(x0, y - h);
  for (let i = 0; i < n; i++) {
    const a = x0 + i * 2 * w;
    ctx.lineTo(a + w, y - h);
    if (i < n - 1) {
      ctx.lineTo(a + w, y);
      ctx.lineTo(a + 2 * w, y);
      ctx.lineTo(a + 2 * w, y - h);
    }
  }
}

/** Chispa de cuatro puntas. */
function sparkle(ctx, x, y, r, a = 1) {
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.fillStyle = rad(ctx, x, y, 0, x, y, r * 1.4, [[0, '#fffbe8', 0.8], [1, '#ffe7a0', 0]]);
  ctx.fillRect(x - r * 1.4, y - r * 1.4, r * 2.8, r * 2.8);
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.13, y - r * 0.13, x + r, y);
  ctx.quadraticCurveTo(x + r * 0.13, y + r * 0.13, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.13, y + r * 0.13, x - r, y);
  ctx.quadraticCurveTo(x - r * 0.13, y - r * 0.13, x, y - r);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- formas

/**
 * Formas del emblema en la caja de ±48. `sym`: escala y desplazamiento del
 * símbolo dentro del campo; `rim`: grosor del aro.
 */
export const SHAPES = {
  escudo: {
    sym: [0.74, -4],
    spark: [-34, -40],
    path(ctx) {
      ctx.moveTo(-43, -42);
      ctx.quadraticCurveTo(0, -50, 43, -42);
      ctx.lineTo(43, 2);
      ctx.quadraticCurveTo(41, 33, 0, 48);
      ctx.quadraticCurveTo(-41, 33, -43, 2);
      ctx.closePath();
    },
  },
  circulo: {
    sym: [0.76, 0],
    spark: [-30, -34],
    path(ctx) {
      circ(ctx, 0, 0, 47);
    },
  },
  rombo: {
    sym: [0.6, 0],
    spark: [-20, -24],
    path(ctx) {
      ctx.moveTo(0, -48);
      ctx.quadraticCurveTo(3, -48, 5, -45);
      ctx.lineTo(45, -5);
      ctx.quadraticCurveTo(48, 0, 45, 5);
      ctx.lineTo(5, 45);
      ctx.quadraticCurveTo(0, 49, -5, 45);
      ctx.lineTo(-45, 5);
      ctx.quadraticCurveTo(-48, 0, -45, -5);
      ctx.lineTo(-5, -45);
      ctx.quadraticCurveTo(-3, -48, 0, -48);
      ctx.closePath();
    },
  },
  hexagono: {
    sym: [0.72, 0],
    spark: [-38, -20],
    path(ctx) {
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 48, Math.sin(a) * 48);
      }
      ctx.closePath();
    },
  },
  estandarte: {
    sym: [0.66, -7],
    spark: [-34, -36],
    path(ctx) {
      ctx.moveTo(-38, -42);
      ctx.lineTo(38, -42);
      ctx.lineTo(38, 46);
      ctx.lineTo(0, 28);
      ctx.lineTo(-38, 46);
      ctx.closePath();
    },
    /** Varilla dorada de la que cuelga. */
    extra(ctx) {
      ctx.beginPath();
      rrect(ctx, -46, -49, 92, 7, 3.5);
      ctx.fillStyle = metal(ctx, ORO, -46, -49, -40, -40);
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = TINTA;
      ctx.stroke();
      for (const s of [-1, 1]) {
        ctx.beginPath();
        circ(ctx, s * 46, -45.5, 4.6);
        ctx.fillStyle = rad(ctx, s * 46 - 1.6, -47, 0.5, s * 46, -45.5, 4.6, [[0, ORO[0]], [0.5, ORO[1]], [1, ORO[3]]]);
        ctx.fill();
        ctx.stroke();
      }
    },
  },
  octogono: {
    sym: [0.76, 0],
    spark: [-34, -32],
    path(ctx) {
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI / 4) * i + Math.PI / 8;
        ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 49, Math.sin(a) * 49);
      }
      ctx.closePath();
    },
  },
  cruzado: {
    sym: [0.6, 0],
    spark: [-17, -41],
    path(ctx) {
      // Cruz patada: brazos que se abren hacia fuera
      const arm = (rot) => {
        const c = Math.cos(rot);
        const s = Math.sin(rot);
        const P = (x, y) => [x * c - y * s, x * s + y * c];
        return [P(-11, -11), P(-21, -47), P(0, -44), P(21, -47), P(11, -11)];
      };
      const pts = [];
      for (let i = 0; i < 4; i++) pts.push(...arm((i * Math.PI) / 2));
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 0; i < pts.length; i += 5) {
        const [a, b, m, d, e] = pts.slice(i, i + 5);
        if (i) ctx.lineTo(a[0], a[1]);
        ctx.quadraticCurveTo((a[0] + b[0]) / 2 + (a[0] - b[0]) * 0.0, (a[1] + b[1]) / 2, b[0], b[1]);
        ctx.quadraticCurveTo(m[0], m[1], d[0], d[1]);
        ctx.quadraticCurveTo((d[0] + e[0]) / 2, (d[1] + e[1]) / 2, e[0], e[1]);
      }
      ctx.closePath();
    },
  },
  insignia: {
    sym: [0.68, -2],
    spark: [-32, -32],
    path(ctx) {
      ctx.moveTo(0, -49);
      ctx.lineTo(44, -28);
      ctx.lineTo(44, 14);
      ctx.quadraticCurveTo(40, 28, 0, 49);
      ctx.quadraticCurveTo(-40, 28, -44, 14);
      ctx.lineTo(-44, -28);
      ctx.closePath();
    },
  },
  sello: {
    sym: [0.68, 0],
    wax: true,
    path(ctx) {
      // Lacre: círculo con el borde ondulado e irregular
      for (let i = 0; i <= 72; i++) {
        const a = (i / 72) * TAU;
        const r = 44.5 + Math.sin(a * 11) * 2.6 + Math.sin(a * 5 + 1) * 1.2;
        ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
    },
  },
};

// ---------------------------------------------------------------- símbolos
// Cada símbolo se dibuja en ±40 con el color ya puesto (fillStyle y
// strokeStyle). Los huecos van dentro de H.hole(() => …): en capas borran
// (se ve el campo); dibujando directo, se pintan del color del fondo.
// `detail` (opcional): líneas y luces encima, recortadas al símbolo.

function swordAt(ctx, rot) {
  ctx.save();
  ctx.rotate(rot);
  ctx.beginPath();
  poly(ctx, [0, -47, 5, -39, 5, 12, -5, 12, -5, -39]);
  ctx.fill();
  ctx.beginPath();
  rrect(ctx, -15, 11, 30, 6.5, 3);
  ctx.fill();
  ctx.beginPath();
  rrect(ctx, -3, 17, 6, 13, 2);
  ctx.fill();
  ctx.beginPath();
  circ(ctx, 0, 34, 5.2);
  ctx.fill();
  ctx.restore();
}

function heartTo(ctx, s = 1, dx = 0, dy = 0) {
  ctx.moveTo(dx, dy + 36 * s);
  ctx.bezierCurveTo(dx - 46 * s, dy + 6 * s, dx - 34 * s, dy - 40 * s, dx, dy - 18 * s);
  ctx.bezierCurveTo(dx + 34 * s, dy - 40 * s, dx + 46 * s, dy + 6 * s, dx, dy + 36 * s);
  ctx.closePath();
}

function boneAt(ctx, rot) {
  ctx.save();
  ctx.rotate(rot);
  ctx.beginPath();
  rrect(ctx, -36, -3.6, 72, 7.2, 3);
  for (const x of [-36, 36]) {
    circ(ctx, x, -4.2, 5.4);
    circ(ctx, x, 4.2, 5.4);
  }
  ctx.fill();
  ctx.restore();
}

function flameTo(ctx, s, dy) {
  ctx.moveTo(0, dy - 40 * s);
  ctx.bezierCurveTo(10 * s, dy - 24 * s, 30 * s, dy - 14 * s, 28 * s, dy + 8 * s);
  ctx.bezierCurveTo(27 * s, dy + 28 * s, 14 * s, dy + 38 * s, 0, dy + 38 * s);
  ctx.bezierCurveTo(-16 * s, dy + 38 * s, -28 * s, dy + 26 * s, -27 * s, dy + 8 * s);
  ctx.bezierCurveTo(-26 * s, dy - 6 * s, -16 * s, dy - 12 * s, -14 * s, dy - 25 * s);
  ctx.bezierCurveTo(-8 * s, dy - 15 * s, -5 * s, dy - 9 * s, -2 * s, dy - 7 * s);
  ctx.bezierCurveTo(4 * s, dy - 16 * s, 4 * s, dy - 28 * s, 0, dy - 40 * s);
  ctx.closePath();
}

export const SYMBOLS = {
  estrella: {
    draw(ctx) {
      ctx.beginPath();
      starTo(ctx, 0, 2, 42, 17.5);
      ctx.fill();
    },
    detail(ctx, D) {
      // Facetas: media punta con luz y media en sombra
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * TAU) / 5;
        const b = a - Math.PI / 5;
        const c = a + Math.PI / 5;
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.lineTo(Math.cos(a) * 42, 2 + Math.sin(a) * 42);
        ctx.lineTo(Math.cos(b) * 17.5, 2 + Math.sin(b) * 17.5);
        ctx.closePath();
        ctx.fillStyle = D.light;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.lineTo(Math.cos(a) * 42, 2 + Math.sin(a) * 42);
        ctx.lineTo(Math.cos(c) * 17.5, 2 + Math.sin(c) * 17.5);
        ctx.closePath();
        ctx.fillStyle = D.shade;
        ctx.fill();
      }
    },
  },
  aguila: {
    draw(ctx, H) {
      ctx.beginPath();
      // Alas abiertas hacia arriba, con las plumas largas separadas
      for (const s of [1, -1]) {
        ctx.moveTo(s * 6, -10);
        ctx.quadraticCurveTo(s * 12, -26, s * 21, -36);
        ctx.lineTo(s * 24, -27);
        ctx.lineTo(s * 30, -38);
        ctx.lineTo(s * 31, -26);
        ctx.lineTo(s * 37, -33);
        ctx.lineTo(s * 36, -20);
        ctx.lineTo(s * 42, -21);
        ctx.lineTo(s * 37, -10);
        ctx.lineTo(s * 41, -7);
        ctx.lineTo(s * 33, -1);
        ctx.quadraticCurveTo(s * 20, 3, s * 6, 4);
        ctx.closePath();
      }
      ctx.fill();
      ctx.beginPath();
      // Cuerpo, cuello y cabeza mirando a la izquierda con el pico
      ctx.ellipse(0, 2, 10, 17, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      poly(ctx, [-6, -18, 6, -18, 9, -6, -9, -6]);
      ctx.fill();
      ctx.beginPath();
      circ(ctx, -1, -23, 7.6);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-6, -27);
      ctx.quadraticCurveTo(-15, -28, -18, -22);
      ctx.quadraticCurveTo(-13, -23, -11, -19);
      ctx.lineTo(-6, -19);
      ctx.closePath();
      ctx.fill();
      // Cola en abanico
      ctx.beginPath();
      poly(ctx, [-7, 13, -15, 33, -8, 29.5, 0, 37, 8, 29.5, 15, 33, 7, 13]);
      ctx.fill();
      // Garras
      ctx.beginPath();
      for (const s of [1, -1]) poly(ctx, [s * 4, 11, s * 13, 18, s * 19, 16.5, s * 16.5, 21, s * 21, 23.5, s * 14, 24, s * 3, 17]);
      ctx.fill();
      H.hole(() => {
        ctx.beginPath();
        circ(ctx, -2.5, -24.5, 1.9);
        ctx.fill();
      });
    },
    detail(ctx, D) {
      ctx.strokeStyle = D.line;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (const s of [1, -1]) {
        ctx.moveTo(s * 10, -6);
        ctx.quadraticCurveTo(s * 18, -16, s * 25, -27);
        ctx.moveTo(s * 13, -3);
        ctx.quadraticCurveTo(s * 22, -12, s * 31, -25);
        ctx.moveTo(s * 17, -1);
        ctx.quadraticCurveTo(s * 27, -8, s * 35, -19);
        ctx.moveTo(s * 21, 0);
        ctx.quadraticCurveTo(s * 30, -3, s * 37, -9);
      }
      // Plumas del pecho
      for (const y of [-2, 5, 12]) {
        ctx.moveTo(-5, y);
        ctx.lineTo(0, y + 3.5);
        ctx.lineTo(5, y);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-4, -4, 4, 10, 0.2, 0, TAU);
      ctx.fillStyle = D.light;
      ctx.fill();
    },
  },
  castillo: {
    draw(ctx, H) {
      ctx.beginPath();
      ctx.moveTo(-37, 36);
      crenel(ctx, -37, -21, -12, 6.5, 3);
      ctx.lineTo(-21, -1);
      crenel(ctx, -21, -10, -1, 5, 2);
      ctx.lineTo(-10, -22);
      crenel(ctx, -10, 10, -22, 6.5, 3);
      ctx.lineTo(10, -1);
      crenel(ctx, 10, 21, -1, 5, 2);
      ctx.lineTo(21, -12);
      crenel(ctx, 21, 37, -12, 6.5, 3);
      ctx.lineTo(37, 36);
      ctx.closePath();
      ctx.fill();
      // Mástil y banderín
      ctx.beginPath();
      ctx.rect(-1.2, -44, 2.4, 16);
      ctx.fill();
      ctx.beginPath();
      poly(ctx, [1.2, -44, 13, -40, 1.2, -35.5]);
      ctx.fill();
      H.hole(() => {
        ctx.beginPath();
        // Puerta con arco y ventanas
        ctx.moveTo(-7, 36);
        ctx.lineTo(-7, 22);
        ctx.arc(0, 22, 7, Math.PI, 0);
        ctx.lineTo(7, 36);
        ctx.closePath();
        rrect(ctx, -30.5, 2, 3.4, 10, 1.7);
        rrect(ctx, 27.1, 2, 3.4, 10, 1.7);
        rrect(ctx, -2.3, -12, 4.6, 9, 2.3);
        ctx.fill();
      });
    },
    detail(ctx, D) {
      ctx.strokeStyle = D.line;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (const y of [20, 28]) {
        ctx.moveTo(-37, y);
        ctx.lineTo(37, y);
      }
      for (const y of [-2, 10]) {
        ctx.moveTo(-37, y);
        ctx.lineTo(-21, y);
        ctx.moveTo(21, y);
        ctx.lineTo(37, y);
      }
      ctx.moveTo(-10, 8);
      ctx.lineTo(10, 8);
      ctx.stroke();
      ctx.fillStyle = D.light;
      ctx.fillRect(-37, -12, 5, 48);
      ctx.fillRect(-10, -22, 4, 26);
    },
  },
  copo: {
    draw(ctx) {
      ctx.lineCap = 'round';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        const c = Math.cos(a);
        const s = Math.sin(a);
        ctx.moveTo(c * 8, s * 8);
        ctx.lineTo(c * 38, s * 38);
        for (const [d, l] of [[17, 10], [28, 8]]) {
          const bx = c * d;
          const by = s * d;
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(a + 0.75) * l, by + Math.sin(a + 0.75) * l);
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(a - 0.75) * l, by + Math.sin(a - 0.75) * l);
        }
      }
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 11, Math.sin(a) * 11);
      }
      ctx.closePath();
      ctx.fill();
    },
  },
  ojo: {
    draw(ctx, H) {
      ctx.beginPath();
      ctx.moveTo(-40, 4);
      ctx.quadraticCurveTo(0, -34, 40, 4);
      ctx.quadraticCurveTo(0, 40, -40, 4);
      ctx.closePath();
      ctx.fill();
      // Rayos arriba
      ctx.lineCap = 'round';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      for (const a of [-2.35, -1.95, -1.57, -1.19, -0.79]) {
        ctx.moveTo(Math.cos(a) * 26, 4 + Math.sin(a) * 26);
        ctx.lineTo(Math.cos(a) * 38, 4 + Math.sin(a) * 38);
      }
      ctx.stroke();
      H.hole(() => {
        ctx.beginPath();
        circ(ctx, 0, 4, 16.5);
        ctx.fill();
      });
      ctx.beginPath();
      circ(ctx, 0, 4, 12.5);
      ctx.fill();
      H.hole(() => {
        ctx.beginPath();
        circ(ctx, 0, 4, 5.5);
        ctx.fill();
      });
      ctx.beginPath();
      circ(ctx, 3, 1, 2.2);
      ctx.fill();
    },
  },
  lis: {
    draw(ctx) {
      ctx.beginPath();
      // Pétalo central
      ctx.moveTo(0, -41);
      ctx.bezierCurveTo(13, -29, 12, -8, 4.5, 5);
      ctx.lineTo(-4.5, 5);
      ctx.bezierCurveTo(-12, -8, -13, -29, 0, -41);
      ctx.closePath();
      ctx.fill();
      // Pétalos laterales que se curvan hacia fuera y abajo
      for (const s of [1, -1]) {
        ctx.beginPath();
        ctx.moveTo(s * 3, 7);
        ctx.bezierCurveTo(s * 2, -12, s * 18, -27, s * 31, -21);
        ctx.bezierCurveTo(s * 42, -15, s * 41, 0, s * 31, 4);
        ctx.bezierCurveTo(s * 34, -4, s * 31, -11, s * 25, -10);
        ctx.bezierCurveTo(s * 17, -9, s * 13, -2, s * 14, 7);
        ctx.closePath();
        ctx.fill();
      }
      // Banda
      ctx.beginPath();
      rrect(ctx, -21, 5, 42, 8, 3);
      ctx.fill();
      // Remates de abajo
      ctx.beginPath();
      poly(ctx, [-4.5, 13, 4.5, 13, 3.5, 27, 0, 34, -3.5, 27]);
      ctx.fill();
      for (const s of [1, -1]) {
        ctx.beginPath();
        ctx.moveTo(s * 5, 13);
        ctx.bezierCurveTo(s * 11, 18, s * 21, 17, s * 26, 28);
        ctx.bezierCurveTo(s * 17, 26, s * 10, 23, s * 4, 21);
        ctx.closePath();
        ctx.fill();
      }
    },
    detail(ctx, D) {
      ctx.strokeStyle = D.line;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -35);
      ctx.lineTo(0, 3);
      for (const s of [1, -1]) {
        ctx.moveTo(s * 7, 4);
        ctx.bezierCurveTo(s * 8, -10, s * 18, -20, s * 30, -16);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -38);
      ctx.bezierCurveTo(-10, -27, -9, -10, -3, 3);
      ctx.lineTo(0, 3);
      ctx.lineTo(0, -38);
      ctx.fillStyle = D.light;
      ctx.fill();
    },
  },
  brujula: {
    draw(ctx, H) {
      ctx.beginPath();
      circ(ctx, 0, 0, 39);
      ctx.fill();
      H.hole(() => {
        ctx.beginPath();
        circ(ctx, 0, 0, 33);
        ctx.fill();
      });
      ctx.beginPath();
      starTo(ctx, 0, 0, 22, 6.5, 4, -Math.PI / 4);
      ctx.fill();
      ctx.beginPath();
      starTo(ctx, 0, 0, 37, 7.5, 4, -Math.PI / 2);
      ctx.fill();
      H.hole(() => {
        ctx.beginPath();
        circ(ctx, 0, 0, 3);
        ctx.fill();
      });
    },
    detail(ctx, D) {
      ctx.fillStyle = D.shade;
      for (let i = 0; i < 4; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 37, Math.sin(a) * 37);
        ctx.lineTo(Math.cos(a + Math.PI / 4) * 7.5, Math.sin(a + Math.PI / 4) * 7.5);
        ctx.closePath();
        ctx.fill();
      }
    },
  },
  engranaje: {
    draw(ctx, H) {
      ctx.beginPath();
      const n = 10;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const w = TAU / n;
        const pts = [[a - w * 0.5, 30], [a - w * 0.26, 30], [a - w * 0.17, 39], [a + w * 0.17, 39], [a + w * 0.26, 30]];
        for (const [b, r] of pts) ctx[i || b !== pts[0][0] ? 'lineTo' : 'moveTo'](Math.cos(b) * r, Math.sin(b) * r);
      }
      ctx.closePath();
      ctx.fill();
      H.hole(() => {
        ctx.beginPath();
        circ(ctx, 0, 0, 11);
        ctx.fill();
      });
    },
    detail(ctx, D) {
      ctx.strokeStyle = D.line;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      circ(ctx, 0, 0, 22);
      ctx.stroke();
    },
  },
  montana: {
    draw(ctx) {
      ctx.beginPath();
      poly(ctx, [-42, 32, -17, -12, -8, 2, 8, -32, 42, 32]);
      ctx.fill();
    },
    detail(ctx, D) {
      ctx.fillStyle = D.snow;
      ctx.beginPath();
      poly(ctx, [8, -32, -1, -15, 4, -18, 8, -11, 12, -18, 18, -13]);
      poly(ctx, [-17, -12, -23, -1, -19, -3, -16, 1, -12, -3]);
      ctx.fill();
      ctx.fillStyle = D.shade;
      ctx.beginPath();
      poly(ctx, [8, -32, 42, 32, 14, 32, 12, 4]);
      ctx.fill();
    },
  },
  ola: {
    draw(ctx, H) {
      ctx.beginPath();
      ctx.moveTo(-42, 34);
      ctx.lineTo(-42, 8);
      ctx.bezierCurveTo(-42, -22, -14, -40, 10, -32);
      ctx.bezierCurveTo(28, -26, 30, -6, 16, -3);
      ctx.bezierCurveTo(6, -1, 1, -10, 8, -15);
      ctx.bezierCurveTo(-6, -20, -20, -6, -16, 8);
      ctx.bezierCurveTo(-12, 21, 8, 22, 22, 15);
      ctx.bezierCurveTo(31, 11, 37, 12, 42, 16);
      ctx.lineTo(42, 34);
      ctx.closePath();
      ctx.fill();
      H.hole(() => {
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-36, 27);
        ctx.bezierCurveTo(-20, 32, 0, 32, 14, 26);
        ctx.bezierCurveTo(24, 22, 32, 23, 38, 27);
        ctx.stroke();
      });
    },
    detail(ctx, D) {
      ctx.fillStyle = D.snow;
      ctx.beginPath();
      ctx.moveTo(-36, 0);
      ctx.bezierCurveTo(-34, -20, -14, -34, 8, -29);
      ctx.bezierCurveTo(-10, -28, -26, -16, -30, 2);
      ctx.closePath();
      ctx.fill();
    },
  },
  arbol: {
    draw(ctx) {
      ctx.beginPath();
      mirrorPoly(ctx, [0, -42, 14, -21, 7, -21, 21, -2, 12, -2, 28, 19]);
      ctx.fill();
      ctx.beginPath();
      rrect(ctx, -5.5, 16, 11, 20, 2);
      ctx.fill();
    },
    detail(ctx, D) {
      ctx.fillStyle = D.light;
      ctx.beginPath();
      poly(ctx, [0, -42, -14, -21, -7, -21, -21, -2, -12, -2, -28, 19, 0, 19]);
      ctx.fill();
      ctx.strokeStyle = D.line;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-7, -21);
      ctx.lineTo(7, -21);
      ctx.moveTo(-12, -2);
      ctx.lineTo(12, -2);
      ctx.stroke();
    },
  },
  corona: {
    draw(ctx, H) {
      ctx.beginPath();
      poly(ctx, [-31, 14, -36, -15, -17, 1, 0, -24, 17, 1, 36, -15, 31, 14]);
      ctx.fill();
      ctx.beginPath();
      rrect(ctx, -33, 12, 66, 14, 3);
      ctx.fill();
      ctx.beginPath();
      circ(ctx, -36, -20, 5.5);
      circ(ctx, 0, -30, 6);
      circ(ctx, 36, -20, 5.5);
      ctx.fill();
      H.hole(() => {
        ctx.beginPath();
        for (const x of [-17, 0, 17]) circ(ctx, x, 19, 3.6);
        ctx.fill();
      });
    },
    detail(ctx, D) {
      ctx.strokeStyle = D.line;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-33, 12);
      ctx.lineTo(33, 12);
      ctx.stroke();
      ctx.fillStyle = D.light;
      ctx.beginPath();
      poly(ctx, [-36, -15, -31, 12, -26, 12, -30, -6]);
      poly(ctx, [0, -24, -6, 4, 0, 4]);
      ctx.fill();
    },
  },
  torre: {
    draw(ctx, H) {
      ctx.beginPath();
      ctx.moveTo(-21, 37);
      ctx.lineTo(-16, -18);
      ctx.lineTo(-23, -18);
      crenel(ctx, -23, 23, -28, 8, 4);
      ctx.lineTo(23, -18);
      ctx.lineTo(16, -18);
      ctx.lineTo(21, 37);
      ctx.closePath();
      ctx.fill();
      H.hole(() => {
        ctx.beginPath();
        ctx.moveTo(-7.5, 37);
        ctx.lineTo(-7.5, 24);
        ctx.arc(0, 24, 7.5, Math.PI, 0);
        ctx.lineTo(7.5, 37);
        ctx.closePath();
        rrect(ctx, -2.6, -8, 5.2, 13, 2.6);
        ctx.fill();
      });
    },
    detail(ctx, D) {
      ctx.strokeStyle = D.line;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-23, -18);
      ctx.lineTo(23, -18);
      for (const y of [-2, 12]) {
        ctx.moveTo(-20, y);
        ctx.lineTo(20, y);
      }
      ctx.stroke();
      ctx.fillStyle = D.light;
      ctx.beginPath();
      poly(ctx, [-16, -18, -21, 37, -14, 37, -10, -18]);
      ctx.fill();
    },
  },
  ancla: {
    draw(ctx, H) {
      ctx.beginPath();
      circ(ctx, 0, -31, 7.5);
      ctx.fill();
      H.hole(() => {
        ctx.beginPath();
        circ(ctx, 0, -31, 3.6);
        ctx.fill();
      });
      ctx.beginPath();
      rrect(ctx, -4, -24, 8, 58, 2);
      rrect(ctx, -17, -18, 34, 7, 3.5);
      ctx.fill();
      ctx.lineWidth = 7.5;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(0, 6, 28, 0.17 * Math.PI, 0.83 * Math.PI);
      ctx.stroke();
      // Uñas
      ctx.beginPath();
      for (const s of [1, -1]) poly(ctx, [s * 17, 21, s * 38, 6, s * 30, 30]);
      poly(ctx, [-6, 31, 0, 40, 6, 31]);
      ctx.fill();
    },
    detail(ctx, D) {
      ctx.fillStyle = D.light;
      ctx.fillRect(-4, -24, 3, 58);
    },
  },
  espadas: {
    draw(ctx) {
      swordAt(ctx, Math.PI / 4.2);
      swordAt(ctx, -Math.PI / 4.2);
    },
    detail(ctx, D) {
      for (const r of [Math.PI / 4.2, -Math.PI / 4.2]) {
        ctx.save();
        ctx.rotate(r);
        ctx.fillStyle = D.light;
        ctx.beginPath();
        poly(ctx, [0, -47, -5, -39, -5, 12, 0, 12]);
        ctx.fill();
        ctx.strokeStyle = D.line;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, -36);
        ctx.lineTo(0, 9);
        ctx.stroke();
        ctx.restore();
      }
    },
  },
  luna: {
    draw(ctx, H) {
      ctx.beginPath();
      circ(ctx, -3, 2, 36);
      ctx.fill();
      H.hole(() => {
        ctx.beginPath();
        circ(ctx, 12, -8, 30);
        ctx.fill();
      });
      ctx.beginPath();
      starTo(ctx, 18, -2, 11, 4.6);
      ctx.fill();
    },
  },
  sol: {
    draw(ctx) {
      ctx.beginPath();
      circ(ctx, 0, 0, 19);
      ctx.fill();
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU - Math.PI / 2;
        const R = i % 2 ? 31 : 41;
        const w = i % 2 ? 0.17 : 0.15;
        ctx.moveTo(Math.cos(a - w) * 23, Math.sin(a - w) * 23);
        ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
        ctx.lineTo(Math.cos(a + w) * 23, Math.sin(a + w) * 23);
        ctx.closePath();
      }
      ctx.fill();
    },
    detail(ctx, D) {
      ctx.fillStyle = D.light;
      ctx.beginPath();
      circ(ctx, -5, -5, 10);
      ctx.fill();
    },
  },
  rayo: {
    draw(ctx) {
      ctx.beginPath();
      poly(ctx, [6, -42, -20, 4, -3, 4, -13, 42, 23, -7, 5, -7, 19, -42]);
      ctx.fill();
    },
    detail(ctx, D) {
      ctx.fillStyle = D.light;
      ctx.beginPath();
      poly(ctx, [6, -42, -20, 4, -13, 4, 11, -42]);
      ctx.fill();
    },
  },
  cruz: {
    draw(ctx) {
      ctx.beginPath();
      const pts = [];
      for (let i = 0; i < 4; i++) {
        const r = (i * Math.PI) / 2;
        const c = Math.cos(r);
        const s = Math.sin(r);
        for (const [x, y] of [[-6, -6], [-17, -40], [17, -40], [6, -6]]) pts.push([x * c - y * s, x * s + y * c]);
      }
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 0; i < pts.length; i += 4) {
        const [a, b, d, e] = pts.slice(i, i + 4);
        if (i) ctx.lineTo(a[0], a[1]);
        ctx.quadraticCurveTo(a[0] * 0.9 + b[0] * 0.1 + (a[0] + b[0]) * 0, (a[1] + b[1]) * 0.62, b[0], b[1]);
        ctx.lineTo(d[0], d[1]);
        ctx.quadraticCurveTo(e[0] * 0.9 + d[0] * 0.1, (d[1] + e[1]) * 0.62, e[0], e[1]);
      }
      ctx.closePath();
      ctx.fill();
    },
    detail(ctx, D) {
      ctx.strokeStyle = D.line;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.moveTo(0, 0);
        ctx.lineTo(x * 6, y * 6);
      }
      ctx.stroke();
      ctx.fillStyle = D.light;
      ctx.beginPath();
      poly(ctx, [0, 0, -6, -6, -17, -40, 0, -40]);
      poly(ctx, [0, 0, -6, -6, -40, -17, -40, 0]);
      ctx.fill();
    },
  },
  diana: {
    draw(ctx, H) {
      ctx.beginPath();
      circ(ctx, -3, 3, 36);
      ctx.fill();
      H.hole(() => {
        ctx.beginPath();
        circ(ctx, -3, 3, 29);
        ctx.fill();
      });
      ctx.beginPath();
      circ(ctx, -3, 3, 22);
      ctx.fill();
      H.hole(() => {
        ctx.beginPath();
        circ(ctx, -3, 3, 15);
        ctx.fill();
        ctx.lineCap = 'round';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(-1, 1);
        ctx.lineTo(30, -30);
        ctx.stroke();
      });
      ctx.beginPath();
      circ(ctx, -3, 3, 8);
      ctx.fill();
      // Flecha clavada en el centro
      ctx.lineCap = 'round';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(-3, 3);
      ctx.lineTo(30, -30);
      ctx.stroke();
      ctx.beginPath();
      poly(ctx, [26, -26, 26, -40, 32, -34, 40, -34, 34, -28, 40, -26]);
      ctx.fill();
    },
  },
  corazon: {
    draw(ctx) {
      ctx.beginPath();
      heartTo(ctx, 1.02, 0, 2);
      ctx.fill();
    },
    detail(ctx, D) {
      ctx.fillStyle = D.light;
      ctx.beginPath();
      ctx.ellipse(-16, -12, 7, 10, -0.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = D.shade;
      ctx.beginPath();
      ctx.moveTo(0, 39);
      ctx.bezierCurveTo(28, 22, 44, 2, 38, -14);
      ctx.bezierCurveTo(34, 6, 18, 24, 0, 39);
      ctx.fill();
    },
  },
  trebol: {
    draw(ctx) {
      for (const a of [-Math.PI / 2, Math.PI / 6 - 0.05, (5 * Math.PI) / 6 + 0.05]) {
        ctx.save();
        ctx.translate(Math.cos(a) * 3, -4 + Math.sin(a) * 3);
        ctx.rotate(a - Math.PI / 2);
        ctx.beginPath();
        // Hoja con forma de corazón, la punta en el centro
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-24, 8, -18, 32, 0, 24);
        ctx.bezierCurveTo(18, 32, 24, 8, 0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.lineWidth = 5.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.quadraticCurveTo(4, 22, 14, 38);
      ctx.stroke();
    },
    detail(ctx, D) {
      ctx.strokeStyle = D.line;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (const a of [-Math.PI / 2, Math.PI / 6 - 0.05, (5 * Math.PI) / 6 + 0.05]) {
        ctx.moveTo(Math.cos(a) * 3, -4 + Math.sin(a) * 3);
        ctx.lineTo(Math.cos(a) * 24, -4 + Math.sin(a) * 24);
      }
      ctx.stroke();
    },
  },
  flecha: {
    draw(ctx) {
      ctx.beginPath();
      mirrorPoly(ctx, [0, -42, 18, -14, 5, -17, 5, 36]);
      ctx.fill();
      ctx.beginPath();
      for (const s of [1, -1]) poly(ctx, [s * 4, 12, s * 17, 24, s * 17, 40, s * 4, 30]);
      ctx.fill();
    },
    detail(ctx, D) {
      ctx.fillStyle = D.light;
      ctx.beginPath();
      poly(ctx, [0, -42, -18, -14, -5, -17, -5, 36, 0, 36]);
      ctx.fill();
      ctx.strokeStyle = D.line;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (const s of [1, -1]) {
        ctx.moveTo(s * 6, 20);
        ctx.lineTo(s * 15, 28);
        ctx.moveTo(s * 6, 27);
        ctx.lineTo(s * 15, 35);
      }
      ctx.stroke();
    },
  },
  casco: {
    draw(ctx, H) {
      // Casco de hoplita de perfil (mira a la izquierda) con cimera
      ctx.beginPath();
      ctx.moveTo(26, 30);
      ctx.bezierCurveTo(34, 10, 32, -18, 8, -22);
      ctx.bezierCurveTo(-16, -25, -31, -9, -31, 7);
      ctx.lineTo(-25, 9);
      ctx.lineTo(-27, 34);
      ctx.lineTo(-15, 34);
      ctx.lineTo(-13, 20);
      ctx.bezierCurveTo(-6, 26, 0, 37, 10, 37);
      ctx.lineTo(16, 28);
      ctx.closePath();
      ctx.fill();
      H.hole(() => {
        ctx.beginPath();
        poly(ctx, [-25, 11, -9, 9, -6, 18, -13, 18, -14, 14, -24, 15]);
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-28, -10);
        ctx.bezierCurveTo(-20, -26, 16, -30, 30, -8);
        ctx.stroke();
      });
      ctx.beginPath();
      ctx.moveTo(-26, -14);
      ctx.bezierCurveTo(-24, -42, 22, -48, 38, -14);
      ctx.bezierCurveTo(30, -26, 14, -33, -2, -29);
      ctx.bezierCurveTo(-14, -26, -22, -20, -26, -14);
      ctx.closePath();
      ctx.fill();
    },
    detail(ctx, D) {
      ctx.strokeStyle = D.line;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const x = -18 + i * 7.5;
        ctx.moveTo(x, -37 + Math.abs(x - 6) * 0.25);
        ctx.lineTo(x + 3, -29 + Math.abs(x - 6) * 0.25);
      }
      ctx.moveTo(18, -14);
      ctx.bezierCurveTo(22, 4, 20, 20, 14, 30);
      ctx.stroke();
      ctx.fillStyle = D.light;
      ctx.beginPath();
      ctx.ellipse(-8, -12, 12, 5, -0.25, 0, TAU);
      ctx.fill();
    },
  },
  avion: {
    draw(ctx) {
      ctx.beginPath();
      mirrorPoly(ctx, [0, -42, 4, -36, 5.5, -22, 6, -10, 40, 9, 40, 16, 6, 9, 5, 26, 16, 34, 16, 39, 2, 36]);
      ctx.fill();
    },
    detail(ctx, D) {
      ctx.fillStyle = D.light;
      ctx.beginPath();
      mirrorPoly(ctx, [0, -36, 2.6, -31, 3, -22]);
      ctx.fill();
      ctx.fillStyle = D.shade;
      ctx.beginPath();
      poly(ctx, [6, -10, 40, 9, 40, 16, 6, 9]);
      ctx.fill();
    },
  },
  calavera: {
    draw(ctx, H) {
      boneAt(ctx, Math.PI / 4);
      boneAt(ctx, -Math.PI / 4);
      H.hole(() => {
        ctx.lineWidth = 7;
        ctx.beginPath();
        circ(ctx, 0, -6, 24);
        ctx.stroke();
        ctx.beginPath();
        rrect(ctx, -16.5, 8, 33, 23, 6);
        ctx.stroke();
      });
      ctx.beginPath();
      circ(ctx, 0, -6, 24);
      ctx.fill();
      ctx.beginPath();
      rrect(ctx, -14, 8, 28, 20, 5);
      ctx.fill();
      H.hole(() => {
        ctx.beginPath();
        ctx.ellipse(-9.5, -5, 7, 8, 0.15, 0, TAU);
        ctx.ellipse(9.5, -5, 7, 8, -0.15, 0, TAU);
        poly(ctx, [0, 5, -3.6, 12, 3.6, 12]);
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (const x of [-7, 0, 7]) {
          ctx.moveTo(x, 18);
          ctx.lineTo(x, 28);
        }
        ctx.stroke();
      });
    },
    detail(ctx, D) {
      ctx.fillStyle = D.light;
      ctx.beginPath();
      ctx.ellipse(-10, -20, 8, 5, -0.5, 0, TAU);
      ctx.fill();
    },
  },
  llama: {
    draw(ctx, H) {
      ctx.beginPath();
      flameTo(ctx, 1.05, -1);
      ctx.fill();
      H.hole(() => {
        ctx.beginPath();
        flameTo(ctx, 0.58, 14);
        ctx.fill();
      });
      ctx.beginPath();
      flameTo(ctx, 0.3, 25);
      ctx.fill();
    },
  },
};

// ---------------------------------------------------------------- lienzos

/** Lienzo nuevo (null si no hay ninguno, como en las pruebas). */
export function makeCanvas(w, h) {
  w = Math.max(1, Math.ceil(w));
  h = Math.max(1, Math.ceil(h));
  if (typeof document !== 'undefined' && document.createElement) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  return null;
}

const _tmp = [];
/** Lienzo de trabajo `i` del tamaño dado, limpio. */
function scratch(i, w, h) {
  let c = _tmp[i];
  if (!c) c = _tmp[i] = makeCanvas(w, h);
  if (!c) return null;
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  const g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, w, h);
  return c;
}

/** Copia de la máscara `m` pintada con `style` (en el lienzo de trabajo i). */
function tint(i, m, style) {
  const c = scratch(i, m.width, m.height);
  const g = c.getContext('2d');
  g.drawImage(m, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = style;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

/** Filo: la máscara menos ella misma desplazada (dx, dy), pintado con `color`. */
function edge(i, m, dx, dy, color) {
  const c = scratch(i, m.width, m.height);
  const g = c.getContext('2d');
  g.drawImage(m, 0, 0);
  g.globalCompositeOperation = 'destination-out';
  g.drawImage(m, dx, dy);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

// ---------------------------------------------------------------- emblema

/** Colores del relieve del símbolo a partir de la figura y el fondo. */
function symbolColors(fg, bg) {
  const l = lum(fg);
  return {
    top: mix(fg, '#ffffff', l > 0.8 ? 0.2 : 0.5),
    mid: fg,
    bot: mix(fg, '#000000', l > 0.8 ? 0.28 : 0.38),
    // Figura oscura: filo claro (como la bordura heráldica); si no, oscuro
    outline: l < 0.3 ? mix(bg, '#ffffff', 0.62) : mix(mix(bg, '#000000', 0.78), TINTA, 0.4),
    detail: {
      line: rgba(mix(fg, '#000000', 0.6), 0.5),
      light: rgba('#ffffff', 0.22),
      shade: rgba(mix(fg, '#000000', 0.5), 0.28),
      snow: rgba('#ffffff', l > 0.8 ? 0.55 : 0.75),
    },
  };
}

/**
 * Símbolo en relieve compuesto en capas, como un lienzo de px × px que
 * cubre la caja de 100 del emblema. null si no hay lienzos.
 */
function symbolLayer(e, px, shape) {
  const n = Math.max(8, Math.ceil(px));
  const S = SYMBOLS[e.symbol] || SYMBOLS.estrella;
  const [k0, dy] = shape.sym;
  const k = px < 30 ? k0 * 1.12 : k0; // en pequeño, el símbolo más grande
  const m = makeCanvas(n, n);
  if (!m) return null;
  const u = n / 100; // píxeles por unidad
  // Máscara en blanco
  const g = m.getContext('2d');
  const place = (ctx) => {
    ctx.setTransform(u, 0, 0, u, n / 2, n / 2);
    ctx.translate(0, dy);
    ctx.scale(k, k);
  };
  place(g);
  g.fillStyle = g.strokeStyle = '#ffffff';
  g.lineJoin = 'round';
  const H = {
    hole(fn) {
      g.save();
      g.globalCompositeOperation = 'destination-out';
      fn();
      g.restore();
    },
  };
  S.draw(g, H);
  const C = symbolColors(e.fg, e.bg);
  const out = makeCanvas(n, n);
  const o = out.getContext('2d');
  const ow = Math.max(1, px * 0.024); // contorno en píxeles
  // Sombra caída y contorno
  const dark = tint(0, m, C.outline);
  o.globalAlpha = 0.45;
  o.drawImage(dark, 0, Math.max(1, px * 0.035));
  o.globalAlpha = 1;
  const steps = px < 40 ? 8 : 16;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * TAU;
    o.drawImage(dark, Math.cos(a) * ow, Math.sin(a) * ow);
  }
  // Cuerpo con degradado
  const yTop = n / 2 + (dy - 42 * k) * u;
  const yBot = n / 2 + (dy + 42 * k) * u;
  const body = tint(0, m, lin(o, 0, yTop, 0, yBot, [[0, C.top], [0.5, C.mid], [1, C.bot]]));
  o.drawImage(body, 0, 0);
  // Detalles (líneas, luces y sombras) recortados al símbolo
  if (S.detail && px >= 30) {
    const d = scratch(1, n, n);
    const dg = d.getContext('2d');
    place(dg);
    dg.lineJoin = 'round';
    dg.lineCap = 'round';
    S.detail(dg, C.detail);
    dg.setTransform(1, 0, 0, 1, 0, 0);
    dg.globalCompositeOperation = 'destination-in';
    dg.drawImage(m, 0, 0);
    o.drawImage(d, 0, 0);
  }
  // Filo de luz arriba a la izquierda y de sombra abajo a la derecha
  const d1 = Math.max(1, px * 0.014);
  o.globalAlpha = 0.75;
  o.drawImage(edge(0, m, d1, d1, '#ffffff'), 0, 0);
  o.globalAlpha = 0.4;
  o.drawImage(edge(0, m, -d1, -d1, C.bot), 0, 0);
  o.globalAlpha = 1;
  return out;
}

/** Símbolo dibujado directo (sin lienzos): relleno, huecos del color del fondo y contorno. */
function symbolDirect(ctx, e, shape, px) {
  const S = SYMBOLS[e.symbol] || SYMBOLS.estrella;
  const [k0, dy] = shape.sym;
  const k = px < 30 ? k0 * 1.12 : k0;
  ctx.save();
  ctx.translate(0, dy);
  ctx.scale(k, k);
  const C = symbolColors(e.fg, e.bg);
  const body = lin(ctx, 0, -42, 0, 42, [[0, C.top], [0.5, C.mid], [1, C.bot]]);
  ctx.fillStyle = ctx.strokeStyle = body;
  ctx.lineJoin = 'round';
  const H = {
    hole(fn) {
      ctx.save();
      ctx.fillStyle = ctx.strokeStyle = e.bg;
      fn();
      ctx.restore();
    },
  };
  S.draw(ctx, H);
  ctx.restore();
}

/** Campo del emblema: degradado del fondo, rayos y sombra interior (recortado a la forma interior). */
function paintField(ctx, e, shape, inner, flagCell) {
  const bg = e.bg || '#2f7dff';
  ctx.save();
  inner();
  ctx.clip();
  if (flagCell) {
    const h = 98;
    const w = (h * 4) / 3;
    ctx.drawImage(flagCell.img, flagCell.sx, flagCell.sy, flagCell.sw, flagCell.sh, -w / 2, -h / 2, w, h);
  } else {
    ctx.fillStyle = rad(ctx, -12, -22, 4, 0, 0, 62, [[0, mix(bg, '#ffffff', 0.3)], [0.45, bg], [1, mix(bg, '#000000', 0.5)]]);
    ctx.fillRect(-50, -50, 100, 100);
    // Rayos suaves detrás del símbolo
    ctx.save();
    ctx.globalAlpha = lum(bg) > 0.6 ? 0.1 : 0.13;
    ctx.fillStyle = mix(bg, '#ffffff', 0.6);
    ctx.beginPath();
    const cy = shape.sym[1];
    for (let i = 0; i < 16; i++) {
      const b = (i * TAU) / 16;
      ctx.moveTo(0, cy);
      ctx.arc(0, cy, 70, b - 0.09, b + 0.09);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }
  // Sombra interior pegada al aro (más fuerte arriba)
  ctx.save();
  inner();
  ctx.lineWidth = 9;
  ctx.strokeStyle = lin(ctx, 0, -48, 0, 48, [[0, '#000000', 0.42], [0.5, '#000000', 0.16], [1, '#000000', 0.28]]);
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

/** Brillo de cristal en la mitad de arriba del campo. */
function paintGloss(ctx, inner) {
  ctx.save();
  inner();
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(-6, -40, 62, 36, -0.12, 0, TAU);
  ctx.fillStyle = lin(ctx, 0, -50, 0, -4, [[0, '#ffffff', 0.3], [1, '#ffffff', 0.03]]);
  ctx.fill();
  ctx.restore();
}

/**
 * Pinta el emblema `e` = { shape, symbol, bg, fg } centrado en (0, 0) con
 * diámetro `size` (en las unidades del contexto). `px`: tamaño en píxeles de
 * verdad (para el detalle y las capas). `flagCell`: celda de la bandera, si
 * el emblema la lleva y ya está cargada.
 */
export function paintEmblem(ctx, e, size, px = size, flagCell = null) {
  if (!e) return;
  const shape = SHAPES[e.shape] || SHAPES.escudo;
  const fg = e.fg || '#ffffff';
  const bg = e.bg || '#2f7dff';
  const small = px < 30;
  const rim = shape.wax ? 0 : small ? 5 : 7;
  const f = (48 - rim) / 48;
  const outer = () => {
    ctx.beginPath();
    shape.path(ctx);
  };
  const inner = () => {
    ctx.beginPath();
    ctx.save();
    ctx.scale(f, f);
    shape.path(ctx);
    ctx.restore();
  };
  ctx.save();
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round';
  // Sombra suave debajo
  if (!small) {
    ctx.save();
    ctx.translate(0, 3);
    outer();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.fill();
    ctx.restore();
  }
  // Contorno oscuro y aro de metal
  outer();
  ctx.lineWidth = small ? 4.5 : 3.6;
  ctx.strokeStyle = TINTA;
  ctx.stroke();
  if (shape.wax) {
    // Lacre: del color del fondo, con un relieve redondo hacia dentro
    ctx.fillStyle = rad(ctx, -14, -18, 4, 0, 0, 56, [[0, mix(bg, '#ffffff', 0.35)], [0.5, bg], [1, mix(bg, '#000000', 0.55)]]);
    ctx.fill();
  } else {
    const M = rimMetal(fg);
    ctx.fillStyle = metal(ctx, M, -40, -48, 36, 48);
    ctx.fill();
    // Bisel: luz por fuera arriba, sombra por dentro
    ctx.save();
    outer();
    ctx.clip();
    outer();
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = lin(ctx, -40, -48, 30, 40, [[0, '#ffffff', 0.85], [0.45, '#ffffff', 0.15], [1, '#ffffff', 0]]);
    ctx.stroke();
    ctx.restore();
  }
  paintField(ctx, e, shape, inner, flagCell);
  if (shape.wax) {
    // Anillo grabado del sello
    ctx.beginPath();
    circ(ctx, 0, 0, 38);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = rgba(mix(bg, '#000000', 0.6), 0.7);
    ctx.stroke();
    ctx.beginPath();
    circ(ctx, 0.8, 1.2, 38);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = rgba('#ffffff', 0.3);
    ctx.stroke();
  } else {
    inner();
    ctx.lineWidth = small ? 1.6 : 1.8;
    ctx.strokeStyle = rgba(TINTA, 0.85);
    ctx.stroke();
  }
  // Símbolo (no va sobre una bandera)
  if (!flagCell) {
    const layer = typeof ctx.drawImage === 'function' ? symbolLayer({ ...e, fg, bg }, px, shape) : null;
    if (layer) ctx.drawImage(layer, -50, -50, 100, 100);
    else symbolDirect(ctx, { ...e, fg, bg }, shape, px);
  }
  paintGloss(ctx, inner);
  if (shape.extra) shape.extra(ctx);
  if (px >= 56 && shape.spark) sparkle(ctx, shape.spark[0], shape.spark[1], 6, 0.85);
  ctx.restore();
}

// ---------------------------------------------------------------- marcos

/** Hasta dónde llega cada marco (en unidades del emblema de 100: radio). */
export const FRAME_EXTENT = {
  ninguno: 50, bronce: 72, plata: 80, oro: 96, laurel: 88, esmeralda: 78, rubi: 78, zafiro: 78, hielo: 86, llamas: 98, corona: 100, diamante: 92,
};

const RING = 62; // radio del aro de los marcos (rodea las esquinas de las formas)

/** Corona circular (evenodd) entre r0 y r1. */
function annulus(ctx, r0, r1) {
  ctx.beginPath();
  circ(ctx, 0, 0, r1);
  ctx.moveTo(r0, 0);
  ctx.arc(0, 0, r0, 0, TAU, true);
}

/** Aro de metal biselado de radio R y ancho w. */
function ringBand(ctx, R, w, M, ink = TINTA) {
  annulus(ctx, R - w / 2 - 1.8, R + w / 2 + 1.8);
  ctx.fillStyle = ink;
  ctx.fill();
  annulus(ctx, R - w / 2, R + w / 2);
  ctx.fillStyle = metal(ctx, M, -R, -R, R * 0.8, R);
  ctx.fill();
  // Luz por fuera arriba a la izquierda y sombra por dentro
  ctx.beginPath();
  circ(ctx, 0, 0, R + w / 2 - 1.2);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = lin(ctx, -R, -R, R, R, [[0, '#ffffff', 0.9], [0.5, '#ffffff', 0.15], [1, '#ffffff', 0]]);
  ctx.stroke();
  ctx.beginPath();
  circ(ctx, 0, 0, R - w / 2 + 1.1);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = lin(ctx, -R, -R, R, R, [[0, '#000000', 0.45], [0.6, '#000000', 0.1], [1, '#ffffff', 0.35]]);
  ctx.stroke();
}

/** Remache redondo con brillo. */
function rivet(ctx, x, y, r, M, ink = TINTA) {
  ctx.beginPath();
  circ(ctx, x, y, r);
  ctx.fillStyle = rad(ctx, x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r, [[0, M[0]], [0.45, M[1]], [1, M[3]]]);
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = ink;
  ctx.stroke();
}

/** Gema tallada (redonda u oval) con engaste de metal. */
function gem(ctx, x, y, rx, ry, G, M, ink = TINTA) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx + 2.4, ry + 2.4, 0, 0, TAU);
  ctx.fillStyle = metal(ctx, M, x - rx, y - ry, x + rx, y + ry);
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fillStyle = rad(ctx, x - rx * 0.35, y - ry * 0.4, 0.3, x, y, Math.max(rx, ry) * 1.1, [[0, G[0]], [0.35, G[1]], [0.8, G[2]], [1, G[3]]]);
  ctx.fill();
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = rgba(G[3], 0.9);
  ctx.stroke();
  // Facetas y destello
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(x - rx, y);
  ctx.lineTo(x, y - ry * 0.45);
  ctx.lineTo(x + rx, y);
  ctx.lineTo(x, y + ry * 0.45);
  ctx.closePath();
  ctx.lineWidth = 0.7;
  ctx.strokeStyle = rgba('#ffffff', 0.35);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(x - rx * 0.35, y - ry * 0.4, rx * 0.3, ry * 0.22, -0.5, 0, TAU);
  ctx.fillStyle = rgba('#ffffff', 0.85);
  ctx.fill();
}

/** Diamante de talla brillante visto de frente (octógono con facetas). */
function brilliant(ctx, x, y, r, ink = NOCHE) {
  ctx.save();
  ctx.translate(x, y);
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  ctx.beginPath();
  pts.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px, py));
  ctx.closePath();
  ctx.fillStyle = rad(ctx, -r * 0.3, -r * 0.35, 0.2, 0, 0, r * 1.1, [[0, '#ffffff'], [0.45, '#dff4ff'], [0.8, '#8ec8f0'], [1, '#5a86c0']]);
  ctx.fill();
  ctx.lineWidth = Math.max(0.8, r * 0.14);
  ctx.strokeStyle = ink;
  ctx.stroke();
  // Facetas: estrella interior
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const [px, py] = pts[i];
    ctx.moveTo(px, py);
    ctx.lineTo(px * 0.45, py * 0.45);
  }
  pts.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px * 0.45, py * 0.45));
  ctx.closePath();
  ctx.lineWidth = Math.max(0.5, r * 0.08);
  ctx.strokeStyle = rgba('#3a6fa8', 0.55);
  ctx.stroke();
  ctx.fillStyle = rgba('#ffffff', 0.55);
  ctx.beginPath();
  poly(ctx, [pts[4][0], pts[4][1], pts[5][0], pts[5][1], pts[5][0] * 0.45, pts[5][1] * 0.45, pts[4][0] * 0.45, pts[4][1] * 0.45]);
  ctx.fill();
  ctx.restore();
}

/** Hoja de laurel (almendra con nervio) en (x, y) girada `ang`, de largo `len`. */
function leaf(ctx, x, y, ang, len, G, ink = '#15300a') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const w = len * 0.36;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(w, -len * 0.45, 0, -len);
  ctx.quadraticCurveTo(-w, -len * 0.45, 0, 0);
  ctx.closePath();
  ctx.fillStyle = lin(ctx, -w, -len, w, 0, [[0, G[0]], [0.4, G[1]], [1, G[2]]]);
  ctx.fill();
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -len * 0.08);
  ctx.lineTo(0, -len * 0.85);
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = rgba(G[0], 0.8);
  ctx.stroke();
  ctx.restore();
}

/** Rama de laurel a un lado (s = ±1) desde abajo hasta arriba. */
function laurelBranch(ctx, s, R, G, n = 9, a0 = 0.62, a1 = 3.0) {
  // Tallo
  ctx.beginPath();
  for (let i = 0; i <= 20; i++) {
    const a = Math.PI / 2 + s * (a0 + ((a1 - a0) * i) / 20);
    ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * R, Math.sin(a) * R);
  }
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = '#15300a';
  ctx.stroke();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = G[1];
  ctx.stroke();
  // Hojas por pares: una abierta hacia fuera y otra hacia dentro
  for (let i = n - 1; i >= 0; i--) {
    const t = i / (n - 1);
    const a = Math.PI / 2 + s * (a0 + (a1 - a0) * t);
    const x = Math.cos(a) * R;
    const y = Math.sin(a) * R;
    const len = 19 - t * 6;
    const dIn = a + s * (Math.PI / 2 + 0.75);
    const dOut = a + s * (Math.PI / 2 - 0.85);
    leaf(ctx, x, y, dIn + Math.PI / 2, len * 0.78, G);
    leaf(ctx, x, y, dOut + Math.PI / 2, len, G);
  }
}

/** Lazo rojo con dos colas. */
function bow(ctx, y, C = ['#ff9a8a', '#d9352b', '#7a1010']) {
  ctx.save();
  ctx.translate(0, y);
  for (const s of [1, -1]) {
    ctx.beginPath();
    ctx.moveTo(s * 3, 2);
    ctx.lineTo(s * 13, 18);
    ctx.lineTo(s * 9, 15);
    ctx.lineTo(s * 7, 21);
    ctx.lineTo(s * -1, 4);
    ctx.closePath();
    ctx.fillStyle = lin(ctx, 0, 0, 0, 20, [[0, C[1]], [1, C[2]]]);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = TINTA;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(s * 6, -9, s * 15, -7, s * 13, 0);
    ctx.bezierCurveTo(s * 12, 6, s * 5, 4, 0, 0);
    ctx.fillStyle = lin(ctx, 0, -8, 0, 6, [[0, C[0]], [0.5, C[1]], [1, C[2]]]);
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  rrect(ctx, -3.4, -3.6, 6.8, 7.2, 2.4);
  ctx.fillStyle = C[1];
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Ala dorada a un lado (s = ±1) pegada al aro. */
function wing(ctx, s, M) {
  ctx.save();
  ctx.scale(s, 1);
  const feathers = [
    [64, -6, 94, -34, 9],
    [64, 2, 96, -16, 8.5],
    [64, 10, 93, 2, 8],
    [62, 18, 86, 18, 7],
  ];
  for (let i = feathers.length - 1; i >= 0; i--) {
    const [x0, y0, x1, y1, w] = feathers[i];
    ctx.beginPath();
    ctx.moveTo(x0, y0 - w);
    ctx.quadraticCurveTo((x0 + x1) / 2, y1 - w * 0.6, x1, y1);
    ctx.quadraticCurveTo((x0 + x1) / 2 + 2, y1 + w * 1.1, x0, y0 + w);
    ctx.closePath();
    ctx.fillStyle = metal(ctx, M, x0, y1 - 10, x1, y0 + 10);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = TINTA;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x0 + 3, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2, y1 + 1, x1 - 4, y1 + 1);
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = rgba('#ffffff', 0.55);
    ctx.stroke();
  }
  ctx.restore();
}

/** Resplandor fuera del aro (no tapa el emblema). */
function outerGlow(ctx, r0, r1, c, a) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  annulus(ctx, r0, r1);
  ctx.fillStyle = rad(ctx, 0, 0, r0, 0, 0, r1, [[0, c, a], [0.5, c, a * 0.4], [1, c, 0]]);
  ctx.fill();
  ctx.restore();
}

/** Rayos de luz fuera del aro. */
function outerRays(ctx, r0, r1, c, a, n = 16, rot = 0) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const b = rot + (i * TAU) / n;
    ctx.moveTo(Math.cos(b - 0.05) * r0, Math.sin(b - 0.05) * r0);
    ctx.arc(0, 0, r1, b - 0.08, b + 0.08);
    ctx.lineTo(Math.cos(b + 0.05) * r0, Math.sin(b + 0.05) * r0);
    ctx.closePath();
  }
  ctx.fillStyle = rad(ctx, 0, 0, r0, 0, 0, r1, [[0, c, a], [1, c, 0]]);
  ctx.fill();
  ctx.restore();
}

/** Lengua de fuego en el ángulo `a`, de largo `len`, desde el radio r. */
function flameTongue(ctx, a, r, len, w, C) {
  ctx.save();
  ctx.rotate(a + Math.PI / 2);
  ctx.translate(0, -r);
  ctx.beginPath();
  ctx.moveTo(-w, 2);
  ctx.bezierCurveTo(-w * 1.1, -len * 0.4, w * 0.2, -len * 0.55, -w * 0.15, -len);
  ctx.bezierCurveTo(w * 0.9, -len * 0.6, w * 1.2, -len * 0.3, w, 2);
  ctx.closePath();
  ctx.fillStyle = lin(ctx, 0, 2, 0, -len, [[0, C[0]], [0.55, C[1]], [1, C[2], 0.85]]);
  ctx.fill();
  ctx.restore();
}

/** Corona real encima del aro. */
function royalCrown(ctx, y) {
  ctx.save();
  ctx.translate(0, y);
  // Terciopelo rojo detrás
  ctx.beginPath();
  ctx.moveTo(-24, 0);
  ctx.bezierCurveTo(-24, -26, 24, -26, 24, 0);
  ctx.closePath();
  ctx.fillStyle = rad(ctx, -6, -16, 1, 0, -8, 26, [[0, '#ff6a7a'], [0.5, '#b3122e'], [1, '#4a0612']]);
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = TINTA;
  ctx.stroke();
  // Puntas
  ctx.beginPath();
  ctx.moveTo(-30, 2);
  ctx.lineTo(-33, -20);
  ctx.lineTo(-19, -8);
  ctx.lineTo(-11, -27);
  ctx.lineTo(0, -12);
  ctx.lineTo(11, -27);
  ctx.lineTo(19, -8);
  ctx.lineTo(33, -20);
  ctx.lineTo(30, 2);
  ctx.closePath();
  ctx.fillStyle = metal(ctx, ORO, -30, -27, 24, 4);
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // Arco central con la cruz y el orbe
  ctx.beginPath();
  circ(ctx, 0, -27, 4.2);
  ctx.fillStyle = metal(ctx, ORO, -4, -31, 4, -23);
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  rrect(ctx, -1.4, -38, 2.8, 9, 1);
  rrect(ctx, -4.2, -35.4, 8.4, 2.8, 1);
  ctx.fillStyle = ORO[1];
  ctx.fill();
  ctx.stroke();
  // Perlas en las puntas
  for (const [x, yy] of [[-33, -20], [-11, -27], [11, -27], [33, -20]]) {
    ctx.beginPath();
    circ(ctx, x, yy - 2, 3.4);
    ctx.fillStyle = rad(ctx, x - 1.2, yy - 3.4, 0.2, x, yy - 2, 3.4, [[0, '#ffffff'], [0.6, '#f1e9dc'], [1, '#a89b86']]);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // Banda con gemas
  ctx.beginPath();
  rrect(ctx, -31, -3, 62, 10, 3);
  ctx.fillStyle = metal(ctx, ORO, -31, -3, 20, 9);
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.stroke();
  gem(ctx, 0, 2, 3.6, 3.6, ['#ffd0d6', '#ff3355', '#9c0f2e', '#4a0612'], ORO);
  gem(ctx, -17, 2, 2.6, 2.6, ['#d6f0ff', '#3d9cff', '#1641a8', '#0a1a4a'], ORO);
  gem(ctx, 17, 2, 2.6, 2.6, ['#d6ffe6', '#2fd07a', '#0c7a45', '#05361e'], ORO);
  ctx.restore();
}

const GEMS = {
  esmeralda: ['#e2ffef', '#3ee08a', '#0c7a45', '#03301a'],
  rubi: ['#ffe0e6', '#ff3a5c', '#9c0f2e', '#3e0410'],
  zafiro: ['#e0efff', '#4c8dff', '#1641a8', '#071a52'],
};
const ENAMEL = {
  esmeralda: ['#46d68c', '#0b5e34'],
  rubi: ['#e23a55', '#5e0818'],
  zafiro: ['#3f78e6', '#0c2366'],
};

/** Aro esmaltado: labios de metal y el esmalte de color en medio. */
function enamelRing(ctx, R, w, M, E) {
  ringBand(ctx, R, w, M);
  annulus(ctx, R - w / 2 + 2.6, R + w / 2 - 2.6);
  ctx.fillStyle = lin(ctx, -R, -R, R, R, [[0, E[0]], [1, E[1]]]);
  ctx.fill();
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = rgba(TINTA, 0.8);
  ctx.stroke();
  // Brillo del esmalte arriba
  ctx.save();
  annulus(ctx, R - w / 2 + 2.6, R + w / 2 - 2.6);
  ctx.clip();
  ctx.fillStyle = lin(ctx, 0, -R - w, 0, -R * 0.2, [[0, '#ffffff', 0.45], [1, '#ffffff', 0]]);
  ctx.fillRect(-R - w, -R - w, (R + w) * 2, R + w);
  ctx.restore();
}

/** Tono del fondo del medallón de cada marco. */
const BACK = {
  bronce: '#5a300f', plata: '#3d4a62', oro: '#7a4f10', laurel: '#2c4a1a', esmeralda: '#0c4a2c', rubi: '#5e0818',
  zafiro: '#0c2366', hielo: '#1f5f99', llamas: '#5a1a06', corona: '#5e0818', diamante: '#3d4a62',
};

/**
 * Fondo del medallón dentro del aro (va antes que el emblema): un disco
 * oscuro con el tono del marco, para que el emblema no flote.
 */
export function paintFrameBack(ctx, kind, size) {
  const tone = BACK[kind];
  if (!tone) return;
  ctx.save();
  ctx.scale(size / 100, size / 100);
  ctx.beginPath();
  circ(ctx, 0, 0, RING - 3);
  ctx.fillStyle = rad(ctx, -10, -18, 4, 0, 0, RING, [[0, mix(tone, '#ffffff', 0.12)], [0.55, mix(tone, '#000000', 0.45)], [1, mix(tone, '#000000', 0.78)]]);
  ctx.fill();
  // Rayos suaves y un anillo grabado
  ctx.save();
  ctx.clip();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = mix(tone, '#ffffff', 0.7);
  ctx.beginPath();
  for (let i = 0; i < 20; i++) {
    const b = (i * TAU) / 20;
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, RING, b - 0.07, b + 0.07);
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  circ(ctx, 0, 0, RING - 8);
  ctx.lineWidth = 1;
  ctx.strokeStyle = rgba(mix(tone, '#ffffff', 0.5), 0.35);
  ctx.stroke();
  ctx.restore();
}

/**
 * Pinta el marco `kind` alrededor de un emblema de diámetro `size`
 * centrado en (0, 0). Lo de fuera del aro no tapa el emblema.
 */
export function paintFrame(ctx, kind, size) {
  if (!kind || kind === 'ninguno' || !(kind in FRAME_EXTENT)) return;
  ctx.save();
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const R = RING;
  switch (kind) {
    case 'bronce': {
      ringBand(ctx, R, 10, BRONCE);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + Math.PI / 8;
        rivet(ctx, Math.cos(a) * R, Math.sin(a) * R, 2.8, BRONCE);
      }
      break;
    }
    case 'plata': {
      // Puntas en los cuatro lados
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU - Math.PI / 2;
        ctx.save();
        ctx.rotate(a + Math.PI / 2);
        ctx.beginPath();
        poly(ctx, [0, -80, 7, -66, 0, -62, -7, -66]);
        ctx.fillStyle = metal(ctx, PLATA, -7, -80, 7, -62);
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = NOCHE;
        ctx.stroke();
        ctx.beginPath();
        poly(ctx, [0, -80, 0, -62, -7, -66]);
        ctx.fillStyle = rgba('#ffffff', 0.4);
        ctx.fill();
        ctx.restore();
      }
      ringBand(ctx, R, 10, PLATA, NOCHE);
      ctx.beginPath();
      circ(ctx, 0, 0, R);
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba('#4a566d', 0.8);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU - Math.PI / 4;
        rivet(ctx, Math.cos(a) * R, Math.sin(a) * R, 2.6, PLATA, NOCHE);
      }
      break;
    }
    case 'oro': {
      outerGlow(ctx, R, R + 30, '#ffcf6a', 0.35);
      wing(ctx, 1, ORO);
      wing(ctx, -1, ORO);
      ringBand(ctx, R, 11, ORO);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        rivet(ctx, Math.cos(a) * R, Math.sin(a) * R, 2.3, ORO);
      }
      // Tres estrellas arriba
      for (const [x, y, r] of [[0, -82, 10], [-21, -76, 6.5], [21, -76, 6.5]]) {
        ctx.beginPath();
        starTo(ctx, x + 0.8, y + 1.4, r, r * 0.46);
        ctx.fillStyle = rgba(ORO[3], 0.8);
        ctx.fill();
        ctx.beginPath();
        starTo(ctx, x, y, r, r * 0.46);
        ctx.fillStyle = lin(ctx, x - r, y - r, x + r, y + r, [[0, ORO[0]], [0.45, ORO[1]], [1, ORO[2]]]);
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = TINTA;
        ctx.stroke();
      }
      sparkle(ctx, -44, -52, 7);
      break;
    }
    case 'laurel': {
      const G = ['#e4f7b0', '#8cc84b', '#3f7a24'];
      ringBand(ctx, R, 6, ORO);
      laurelBranch(ctx, 1, R + 8, G, 8);
      laurelBranch(ctx, -1, R + 8, G, 8);
      // Bayas doradas
      for (const s of [1, -1]) {
        for (const t of [0.3, 0.62]) {
          const a = Math.PI / 2 + s * (0.62 + 2.38 * t);
          rivet(ctx, Math.cos(a) * (R + 4), Math.sin(a) * (R + 4), 2.6, ORO);
        }
      }
      bow(ctx, R + 10);
      break;
    }
    case 'esmeralda':
    case 'rubi':
    case 'zafiro': {
      const M = kind === 'zafiro' ? PLATA : ORO;
      const G = GEMS[kind];
      outerGlow(ctx, R, R + 22, G[1], 0.3);
      enamelRing(ctx, R, 12, M, ENAMEL[kind]);
      const n = kind === 'esmeralda' ? 6 : 4;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU - Math.PI / 2;
        const x = Math.cos(a) * R;
        const y = Math.sin(a) * R;
        if (kind === 'rubi') gem(ctx, x, y, 6.2, 6.2, G, M);
        else if (kind === 'zafiro') gem(ctx, x, y, 5.2, 7, G, M, NOCHE);
        else {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(a + Math.PI / 2);
          gem(ctx, 0, 0, 5, 6.6, G, M);
          ctx.restore();
        }
      }
      // Piedras pequeñas entre las grandes
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * TAU - Math.PI / 2;
        if (kind === 'zafiro') {
          ctx.beginPath();
          starTo(ctx, Math.cos(a) * R, Math.sin(a) * R, 4.6, 2);
          ctx.fillStyle = PLATA[0];
          ctx.fill();
          ctx.lineWidth = 0.9;
          ctx.strokeStyle = NOCHE;
          ctx.stroke();
        } else rivet(ctx, Math.cos(a) * R, Math.sin(a) * R, 2.3, M);
      }
      sparkle(ctx, -42, -50, 6);
      break;
    }
    case 'hielo': {
      outerGlow(ctx, R, R + 26, '#7fd3ff', 0.35);
      // Esquirlas de hielo alrededor
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU - Math.PI / 2;
        const len = i % 2 ? 13 : 22;
        const w = i % 2 ? 4.2 : 5.6;
        ctx.save();
        ctx.rotate(a + Math.PI / 2);
        ctx.beginPath();
        poly(ctx, [0, -R - 4 - len, w, -R - 4 - len * 0.55, w * 0.8, -R + 2, -w * 0.8, -R + 2, -w, -R - 4 - len * 0.55]);
        ctx.fillStyle = lin(ctx, -w, -R - len, w, -R, [[0, '#ffffff'], [0.45, '#bdeeff'], [1, '#3f9ad6']]);
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = NOCHE;
        ctx.stroke();
        ctx.beginPath();
        poly(ctx, [0, -R - 4 - len, -w, -R - 4 - len * 0.55, -w * 0.8, -R + 2, 0, -R + 2]);
        ctx.fillStyle = rgba('#ffffff', 0.5);
        ctx.fill();
        ctx.restore();
      }
      ringBand(ctx, R, 10, ['#ffffff', '#c9f0ff', '#6cc0ee', '#1f5f99'], NOCHE);
      // Escarcha
      ctx.strokeStyle = rgba('#ffffff', 0.85);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + 0.3;
        const x = Math.cos(a) * R;
        const y = Math.sin(a) * R;
        ctx.moveTo(x - 2.6, y);
        ctx.lineTo(x + 2.6, y);
        ctx.moveTo(x, y - 2.6);
        ctx.lineTo(x, y + 2.6);
      }
      ctx.stroke();
      sparkle(ctx, -46, -48, 6);
      sparkle(ctx, 52, 30, 4.5, 0.8);
      break;
    }
    case 'llamas': {
      outerGlow(ctx, R, R + 34, '#ff7a1c', 0.45);
      // Llamas: más altas arriba, en tres capas (roja, naranja y amarilla)
      const n = 18;
      for (const [k, C] of [[1, ['#b3160a', '#ff4a1c', '#ff9a3c']], [0.72, ['#ff5a14', '#ff9d2e', '#ffd36a']], [0.45, ['#ffb03a', '#ffe27a', '#fffbe0']]]) {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU - Math.PI / 2;
          const up = Math.max(0, -Math.sin(a));
          const len = (12 + up * 24 + (i % 2) * 5) * k;
          flameTongue(ctx, a, R + 3, len, 5.6 * (0.6 + 0.4 * k), C);
        }
      }
      ringBand(ctx, R, 10, HIERRO, '#120804');
      // Grietas de lava
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + 0.2;
        ctx.moveTo(Math.cos(a) * (R - 4), Math.sin(a) * (R - 4));
        ctx.lineTo(Math.cos(a + 0.05) * R, Math.sin(a + 0.05) * R);
        ctx.lineTo(Math.cos(a - 0.02) * (R + 4), Math.sin(a - 0.02) * (R + 4));
      }
      ctx.stroke();
      break;
    }
    case 'corona': {
      outerGlow(ctx, R, R + 26, '#ffd36a', 0.3);
      enamelRing(ctx, R, 11, ORO, ['#c8243e', '#4a0612']);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + Math.PI / 10;
        rivet(ctx, Math.cos(a) * R, Math.sin(a) * R, 2.3, ORO);
      }
      royalCrown(ctx, -R - 6);
      sparkle(ctx, 38, -84, 6);
      break;
    }
    case 'diamante': {
      outerRays(ctx, R, R + 32, '#cfeaff', 0.5, 16, 0.1);
      outerGlow(ctx, R, R + 24, '#bfe6ff', 0.35);
      ringBand(ctx, R, 12, PLATA, NOCHE);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        if (Math.abs(a - (3 * Math.PI) / 2) < 0.2) continue;
        brilliant(ctx, Math.cos(a) * R, Math.sin(a) * R, 4.3);
      }
      // Gran diamante arriba
      ctx.save();
      ctx.translate(0, -R - 6);
      ctx.beginPath();
      poly(ctx, [-15, -8, -8, -16, 8, -16, 15, -8, 0, 12]);
      ctx.fillStyle = lin(ctx, -15, -16, 15, 12, [[0, '#ffffff'], [0.4, '#d8f1ff'], [0.75, '#8ec8f0'], [1, '#4b78b8']]);
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = NOCHE;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-15, -8);
      ctx.lineTo(15, -8);
      ctx.moveTo(-8, -16);
      ctx.lineTo(-5, -8);
      ctx.lineTo(0, 12);
      ctx.lineTo(5, -8);
      ctx.lineTo(8, -16);
      ctx.moveTo(-5, -8);
      ctx.lineTo(0, -16);
      ctx.lineTo(5, -8);
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = rgba('#2c5a94', 0.7);
      ctx.stroke();
      ctx.beginPath();
      poly(ctx, [-15, -8, -8, -16, -5, -8, 0, 12]);
      ctx.fillStyle = rgba('#ffffff', 0.45);
      ctx.fill();
      ctx.restore();
      sparkle(ctx, -48, -50, 7);
      sparkle(ctx, 54, 34, 5, 0.85);
      sparkle(ctx, 22, -88, 4.5, 0.8);
      break;
    }
    default:
      break;
  }
  ctx.restore();
}
