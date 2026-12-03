// Estandartes (dic-2026): escenas medievales y bélicas pintadas en canvas
// (campamentos, flotas, fortalezas, asedios, dragones, legiones y tapices).
// Cada una se pinta una vez a 720 × 450 y va de fondo («cover») en tu
// tarjeta, la cabecera, el competitivo y la colección (estandartes.js). El
// centro queda luminoso (sol, luna, fuego, rayos o un aro): ahí va tu escudo,
// como en un retrato; las siluetas van a los lados y en el horizonte.
// Solo dibujo (sin DOM): recibe un contexto 2D.

export const BW = 720;
export const BH = 450;
const TAU = Math.PI * 2;

// ------------------------------------------------------------ utilidades

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed) {
  let s = seed || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lg(g, x0, y0, x1, y1, stops) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
}

function sky(g, stops) {
  g.fillStyle = lg(g, 0, 0, 0, BH, stops);
  g.fillRect(0, 0, BW, BH);
}

/** Resplandor redondo (`rgb` como «r,g,b»); `add`: suma luz. */
function glow(g, x, y, r, rgb, a = 1, add = false) {
  g.save();
  if (add) g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${rgb},${a})`);
  gr.addColorStop(0.4, `rgba(${rgb},${a * 0.38})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
}

/** Haces de luz desde un punto. */
function rays(g, x, y, n, len, rgb, a, width = 0.45, rot = 0) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  const gr = g.createRadialGradient(x, y, 0, x, y, len);
  gr.addColorStop(0, `rgba(${rgb},${a})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  for (let i = 0; i < n; i++) {
    const ang = rot + (i * TAU) / n;
    const w = (width * TAU) / n / 2;
    g.beginPath();
    g.moveTo(x, y);
    g.arc(x, y, len, ang - w, ang + w);
    g.closePath();
    g.fill();
  }
  g.restore();
}

function stars(g, R, n, maxY, a = 1) {
  g.save();
  for (let i = 0; i < n; i++) {
    const x = R() * BW;
    const y = R() * maxY;
    const big = R() < 0.06;
    g.globalAlpha = a * (0.35 + R() * 0.65);
    g.fillStyle = R() < 0.15 ? '#ffe9c4' : '#ffffff';
    g.beginPath();
    g.arc(x, y, big ? 1.6 : 0.5 + R() * 0.9, 0, TAU);
    g.fill();
    if (big) {
      g.fillRect(x - 5, y - 0.4, 10, 0.8);
      g.fillRect(x - 0.4, y - 5, 0.8, 10);
    }
  }
  g.restore();
}

function moon(g, x, y, r, tint = '255,244,214') {
  glow(g, x, y, r * 5, tint, 0.26);
  glow(g, x, y, r * 2.2, tint, 0.35);
  g.fillStyle = lg(g, x - r, y - r, x + r, y + r, [[0, '#fffaf0'], [1, '#d6ccb0']]);
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(140, 130, 110, 0.22)';
  for (const [dx, dy, rr] of [[-0.3, -0.2, 0.22], [0.25, 0.1, 0.16], [-0.05, 0.4, 0.12], [0.36, -0.36, 0.09], [-0.42, 0.22, 0.08]]) {
    g.beginPath();
    g.arc(x + dx * r, y + dy * r, rr * r, 0, TAU);
    g.fill();
  }
}

function sun(g, x, y, r, core = '255,238,190', halo = '255,160,70', disc = ['#fff6d6', '#ffc062']) {
  glow(g, x, y, r * 7, halo, 0.5);
  glow(g, x, y, r * 2.6, core, 0.7);
  g.fillStyle = lg(g, x, y - r, x, y + r, [[0, disc[0]], [1, disc[1]]]);
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}

/** Colinas suaves; devuelve la altura (y) en cada x. */
function hills(g, R, base, amp, color, step = 8) {
  const p1 = R() * TAU;
  const p2 = R() * TAU;
  const f1 = 0.004 + R() * 0.004;
  const f2 = 0.012 + R() * 0.01;
  const y = (x) => base - amp * (0.55 + 0.3 * Math.sin(x * f1 + p1) + 0.15 * Math.sin(x * f2 + p2));
  g.beginPath();
  g.moveTo(0, BH);
  for (let x = 0; x <= BW + step; x += step) g.lineTo(x, y(x));
  g.lineTo(BW, BH);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  return y;
}

/** Montañas con sombra a la derecha y nieve. peaks: [[x, alto, semiancho]]. */
function mountains(g, R, base, peaks, color, snow = null, shade = 0.24) {
  const step = 4;
  let j = 0;
  g.save();
  g.beginPath();
  g.moveTo(-step, BH);
  for (let x = -step; x <= BW + step; x += step) {
    let h = 0;
    for (const [px, ph, pw] of peaks) h = Math.max(h, ph * (1 - Math.abs(x - px) / pw));
    j = j * 0.7 + (R() - 0.5) * 5;
    g.lineTo(x, base - Math.max(0, h + (h > 2 ? j : 0)));
  }
  g.lineTo(BW + step, BH);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.clip();
  g.fillStyle = `rgba(0, 0, 0, ${shade})`;
  for (const [px, ph, pw] of peaks) {
    g.beginPath();
    g.moveTo(px, base - ph - 6);
    g.lineTo(px + pw, base);
    g.lineTo(px + pw * 0.1, base);
    g.closePath();
    g.fill();
  }
  if (snow) {
    for (const [px, ph, pw] of peaks) {
      if (ph < 50) continue;
      const y0 = base - ph;
      const k = 0.34;
      g.fillStyle = snow;
      g.beginPath();
      g.moveTo(px, y0 - 8);
      g.lineTo(px - pw * k, y0 + ph * k);
      for (let i = 1; i <= 6; i++) g.lineTo(px - pw * k + (2 * pw * k * i) / 6, y0 + ph * k * (i % 2 ? 0.7 : 1.05));
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(60, 80, 120, 0.25)';
      g.beginPath();
      g.moveTo(px, y0 - 8);
      g.lineTo(px + pw * k, y0 + ph * k);
      g.lineTo(px + pw * 0.06, y0 + ph * k);
      g.closePath();
      g.fill();
    }
  }
  g.restore();
}

/** Rectángulo con almenas arriba (subcamino; se rellena fuera). */
function crenRect(g, x, y, w, h, m = 8) {
  const n = Math.max(3, Math.round(w / (m * 1.3))) | 1;
  const sw = w / n;
  g.moveTo(x, y + h);
  for (let i = 0; i < n; i++) {
    const top = i % 2 === 0 ? y - m : y;
    g.lineTo(x + i * sw, top);
    g.lineTo(x + (i + 1) * sw, top);
  }
  g.lineTo(x + w, y + h);
  g.closePath();
}

/** Banderola ondeando en lo alto de un asta (de cola de golondrina). */
function pennant(g, x, y, pole, len, color, { wave = 1, pole: poleColor = null, phase = 0 } = {}) {
  const top = y - pole;
  if (pole > 0) {
    g.strokeStyle = poleColor || 'rgba(20, 14, 8, 0.9)';
    g.lineWidth = Math.max(1.2, len * 0.05);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x, top - 3);
    g.stroke();
  }
  const h = len * 0.42;
  const wv = (t) => Math.sin(t * Math.PI * 1.6 * wave + phase) * len * 0.07 * t;
  g.beginPath();
  g.moveTo(x, top);
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    g.lineTo(x + len * t, top + wv(t) + h * 0.1 * t);
  }
  g.lineTo(x + len * 0.78, top + h * 0.5 + wv(0.78));
  for (let i = 10; i >= 0; i--) {
    const t = i / 10;
    g.lineTo(x + len * t, top + h * (1 - 0.3 * t) + wv(t));
  }
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

/** Castillo en silueta: muralla, dos torres, torre del homenaje, ventanas y banderas. */
function castle(g, x, base, s, color, o = {}) {
  g.save();
  g.translate(x, base);
  g.scale(s, s);
  g.fillStyle = color;
  g.beginPath();
  crenRect(g, -80, -70, 160, 70, 8);
  crenRect(g, -114, -120, 38, 120, 7);
  crenRect(g, 76, -120, 38, 120, 7);
  crenRect(g, -34, -172, 68, 172, 8);
  crenRect(g, -12, -204, 24, 34, 5);
  g.fill();
  if (o.spires) {
    g.beginPath();
    for (const tx of [-95, 95]) {
      g.moveTo(tx - 24, -126);
      g.lineTo(tx, -176);
      g.lineTo(tx + 24, -126);
    }
    g.moveTo(-16, -210);
    g.lineTo(0, -246);
    g.lineTo(16, -210);
    g.fill();
  }
  if (o.lit) {
    for (const [wx, wy] of [[-8, -140], [8, -140], [0, -110], [-96, -90], [96, -90], [-50, -40], [50, -40]]) {
      glow(g, wx, wy, 14, o.litRgb || '255,180,90', 0.5);
      g.fillStyle = o.lit;
      g.beginPath();
      g.rect(wx - 2.6, wy - 5, 5.2, 9);
      g.arc(wx, wy - 5, 2.6, Math.PI, 0);
      g.fill();
    }
    g.fillStyle = o.lit;
    g.globalAlpha = 0.8;
    g.beginPath();
    g.rect(-12, -26, 24, 26);
    g.arc(0, -26, 12, Math.PI, 0);
    g.fill();
    g.globalAlpha = 1;
  }
  if (o.flag) {
    pennant(g, 0, o.spires ? -244 : -212, 34, 44, o.flag, { pole: color });
    pennant(g, -95, o.spires ? -174 : -128, 24, 30, o.flag, { pole: color, phase: 1 });
    pennant(g, 95, o.spires ? -174 : -128, 24, 30, o.flag, { pole: color, phase: 2 });
  }
  g.restore();
}

/** Ejército en silueta: cascos, escudos, lanzas y banderolas. */
function army(g, R, base, x0, x1, color, o = {}) {
  const s = o.scale || 1;
  const men = [];
  g.save();
  g.fillStyle = color;
  g.beginPath();
  for (let x = x0; x < x1; x += (o.gap || 10) * s * (0.7 + R() * 0.6)) {
    const h = (15 + R() * 5) * s;
    const y = base + (R() - 0.5) * 3 * s;
    men.push([x, y, h]);
    g.rect(x - 3.6 * s, y - h, 7.2 * s, h + 2);
    g.moveTo(x + 4.2 * s, y - h - 3.6 * s);
    g.arc(x, y - h - 3.6 * s, 4.2 * s, 0, TAU);
    if (R() < 0.4) {
      g.moveTo(x + 5 * s, y - h * 0.5);
      g.arc(x - 1 * s, y - h * 0.5, 6.2 * s, 0, TAU);
    }
  }
  g.fill();
  g.strokeStyle = color;
  g.lineWidth = 1.5 * s;
  g.beginPath();
  const tips = [];
  for (const [x, y, h] of men) {
    if (R() < (o.spears ?? 0.7)) {
      const len = (34 + R() * 26) * s;
      const tilt = (o.tilt ?? 0.08) * len + (R() - 0.5) * 4 * s;
      g.moveTo(x + 5 * s, y - h * 0.3);
      g.lineTo(x + 5 * s + tilt, y - h - len);
      tips.push([x + 5 * s + tilt, y - h - len]);
    }
  }
  g.stroke();
  g.beginPath();
  for (const [tx, ty] of tips) {
    g.moveTo(tx, ty - 6 * s);
    g.lineTo(tx - 2 * s, ty + 1 * s);
    g.lineTo(tx + 2 * s, ty + 1 * s);
    g.closePath();
  }
  g.fill();
  if (o.flags) {
    for (let i = 0; i < tips.length; i++) {
      if (R() > (o.flagRate || 0.12)) continue;
      const [tx, ty] = tips[i];
      pennant(g, tx, ty + 18 * s, 0, 22 * s, o.flags[i % o.flags.length], { phase: i });
    }
  }
  g.restore();
}

function tent(g, x, base, w, h, color, door) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x - w / 2, base);
  g.lineTo(x, base - h);
  g.lineTo(x + w / 2, base);
  g.closePath();
  g.fill();
  g.strokeStyle = color;
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(x, base - h);
  g.lineTo(x, base - h - 10);
  g.stroke();
  if (door) {
    glow(g, x, base - h * 0.2, h * 0.9, '255,160,70', 0.35);
    g.fillStyle = door;
    g.beginPath();
    g.moveTo(x - w * 0.12, base);
    g.lineTo(x, base - h * 0.5);
    g.lineTo(x + w * 0.12, base);
    g.closePath();
    g.fill();
  }
}

/** Hoguera: lenguas de fuego y su resplandor. */
function fire(g, R, x, y, s, a = 1) {
  glow(g, x, y - s * 0.6, s * 4.5, '255,130,40', 0.5 * a, true);
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const w = s * (0.3 + R() * 0.35);
    const hh = s * (1 + R() * 1.3);
    const dx = (R() - 0.5) * s * 0.9;
    g.fillStyle = lg(g, 0, y, 0, y - hh, [[0, `rgba(255,240,180,${0.9 * a})`], [0.4, `rgba(255,140,40,${0.8 * a})`], [1, 'rgba(200,40,10,0)']]);
    g.beginPath();
    g.moveTo(x + dx - w, y);
    g.quadraticCurveTo(x + dx - w * 0.7, y - hh * 0.6, x + dx + (R() - 0.5) * w, y - hh);
    g.quadraticCurveTo(x + dx + w * 0.7, y - hh * 0.6, x + dx + w, y);
    g.closePath();
    g.fill();
  }
  g.restore();
}

function embers(g, R, n, x0, x1, y0, y1, rgb = '255,170,60') {
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const x = x0 + R() * (x1 - x0);
    const y = y0 + R() * (y1 - y0);
    const r = 0.6 + R() * 1.8;
    g.fillStyle = `rgba(${rgb},${0.35 + R() * 0.65})`;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    if (r > 2) glow(g, x, y, r * 5, rgb, 0.25, true);
  }
  g.restore();
}

function smoke(g, R, x, y, w, n, rgb = '30,24,24', a = 0.5) {
  for (let i = 0; i < n; i++) {
    const t = i / n;
    glow(g, x + (R() - 0.3) * w * t, y - t * w * 1.2, w * (0.35 + t * 0.5), rgb, a * (1 - t * 0.5));
  }
}

function lightning(g, R, x, y0, y1, w = 2.6) {
  const pts = [[x, y0]];
  let cx = x;
  for (let y = y0; y < y1; y += 14 + R() * 16) {
    cx += (R() - 0.5) * 38;
    pts.push([cx, y]);
  }
  const branches = [];
  for (let k = 0; k < 3; k++) {
    const [bx, by] = pts[2 + Math.floor(R() * (pts.length - 3))];
    const b = [[bx, by]];
    let xx = bx;
    for (let y = by; y < by + 60 + R() * 60; y += 12 + R() * 10) {
      xx += (R() - 0.3) * 30;
      b.push([xx, y]);
    }
    branches.push(b);
  }
  glow(g, x, y0 + (y1 - y0) * 0.3, 200, '170,190,255', 0.35, true);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.lineJoin = 'round';
  for (const [lw, a] of [[w * 7, 0.08], [w * 3.2, 0.25], [w, 1]]) {
    g.strokeStyle = `rgba(215, 228, 255, ${a})`;
    for (const line of [pts, ...branches]) {
      g.lineWidth = line === pts ? lw : lw * 0.5;
      g.beginPath();
      line.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
      g.stroke();
    }
  }
  g.restore();
}

function rain(g, R, n, a = 0.25, ang = 0.25) {
  g.save();
  g.strokeStyle = `rgba(200, 215, 240, ${a})`;
  g.lineWidth = 1;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const x = R() * (BW + 100) - 50;
    const y = R() * BH;
    const l = 12 + R() * 14;
    g.moveTo(x, y);
    g.lineTo(x - l * ang, y + l);
  }
  g.stroke();
  g.restore();
}

function snow(g, R, n, a = 0.8) {
  g.save();
  g.fillStyle = '#ffffff';
  for (let i = 0; i < n; i++) {
    g.globalAlpha = a * (0.3 + R() * 0.7);
    g.beginPath();
    g.arc(R() * BW, R() * BH, 0.6 + R() * 2, 0, TAU);
    g.fill();
  }
  g.restore();
}

function fog(g, y, h, rgb, a = 0.5) {
  g.fillStyle = lg(g, 0, y - h, 0, y + h, [[0, `rgba(${rgb},0)`], [0.5, `rgba(${rgb},${a})`], [1, `rgba(${rgb},0)`]]);
  g.fillRect(0, y - h, BW, h * 2);
}

/** Mar con olas en perspectiva (más juntas lejos). */
function sea(g, R, top, stops, wave = '255,255,255', n = 160) {
  g.fillStyle = lg(g, 0, top, 0, BH, stops);
  g.fillRect(0, top, BW, BH - top);
  g.save();
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const t = R() ** 1.6;
    const y = top + 4 + t * (BH - top);
    const x = R() * BW;
    const l = 6 + t * 40;
    g.strokeStyle = `rgba(${wave},${0.08 + R() * 0.18})`;
    g.lineWidth = 0.8 + t * 1.6;
    g.beginPath();
    g.moveTo(x - l / 2, y);
    g.quadraticCurveTo(x, y - 2 - t * 3, x + l / 2, y);
    g.stroke();
  }
  g.restore();
}

/** Galeón en silueta con velas hinchadas. */
function galleon(g, x, y, s, hull, sail, flag) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = hull;
  g.beginPath();
  g.moveTo(-74, -16);
  g.lineTo(-44, -12);
  g.lineTo(78, -16);
  g.lineTo(60, 8);
  g.quadraticCurveTo(0, 22, -58, 8);
  g.closePath();
  g.rect(-74, -34, 30, 20);
  g.moveTo(78, -16);
  g.lineTo(112, -30);
  g.lineTo(80, -12);
  g.fill();
  g.strokeStyle = hull;
  g.lineWidth = 3;
  const masts = [[-34, 104, 44, 74], [10, 128, 54, 92], [50, 90, 40, 64]];
  g.beginPath();
  for (const [mx, mh] of masts) {
    g.moveTo(mx, -12);
    g.lineTo(mx, -12 - mh);
  }
  g.stroke();
  for (const [mx, mh, w, h] of masts) {
    for (const [top, hh, ww] of [[-12 - mh + 8, h * 0.48, w], [-12 - mh + 12 + h * 0.5, h * 0.46, w * 1.12]]) {
      g.fillStyle = sail;
      g.beginPath();
      g.moveTo(mx - ww / 2, top);
      g.quadraticCurveTo(mx, top + 6, mx + ww / 2, top);
      g.lineTo(mx + ww / 2 + 5, top + hh);
      g.quadraticCurveTo(mx, top + hh + 10, mx - ww / 2 - 5, top + hh);
      g.closePath();
      g.fill();
    }
  }
  if (flag) {
    for (const [mx, mh] of masts) pennant(g, mx, -12 - mh + 2, 0, 26, flag, { phase: mx });
  }
  g.restore();
}

/** Barco vikingo: proa y popa enroscadas, escudos en la borda y vela a rayas. */
function longship(g, x, y, s, hull, sail, shields) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = hull;
  g.beginPath();
  g.moveTo(-96, -30);
  g.quadraticCurveTo(-104, -44, -92, -50);
  g.quadraticCurveTo(-82, -52, -84, -42);
  g.quadraticCurveTo(-88, -34, -80, -14);
  g.lineTo(80, -14);
  g.quadraticCurveTo(88, -34, 84, -42);
  g.quadraticCurveTo(82, -52, 92, -50);
  g.quadraticCurveTo(104, -44, 96, -30);
  g.quadraticCurveTo(92, 2, 60, 6);
  g.lineTo(-60, 6);
  g.quadraticCurveTo(-92, 2, -96, -30);
  g.closePath();
  g.fill();
  g.strokeStyle = hull;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, -14);
  g.lineTo(0, -120);
  g.moveTo(-40, -110);
  g.lineTo(40, -110);
  g.stroke();
  const n = 6;
  for (let i = 0; i < n; i++) {
    g.fillStyle = sail[i % sail.length];
    g.beginPath();
    const x0 = -38 + (76 * i) / n;
    const x1 = -38 + (76 * (i + 1)) / n;
    g.moveTo(x0, -108);
    g.lineTo(x1, -108);
    g.quadraticCurveTo(x1 + 4, -70, x1 + 2, -34);
    g.lineTo(x0 + 2, -34);
    g.quadraticCurveTo(x0 + 4, -70, x0, -108);
    g.fill();
  }
  for (let i = 0; i < 9; i++) {
    const sx = -64 + i * 16;
    g.fillStyle = shields[i % shields.length];
    g.beginPath();
    g.arc(sx, -14, 7, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.beginPath();
    g.arc(sx, -14, 2, 0, TAU);
    g.fill();
  }
  g.restore();
}

function pines(g, R, base, x0, x1, color, hMin, hMax, gap = 14) {
  g.fillStyle = color;
  g.beginPath();
  for (let x = x0; x < x1; x += gap * (0.6 + R() * 0.8)) {
    const h = hMin + R() * (hMax - hMin);
    const w = h * 0.38;
    const y = base + R() * 6;
    for (let k = 0; k < 3; k++) {
      const ty = y - h + k * h * 0.22;
      const ww = w * (0.55 + k * 0.25);
      g.moveTo(x, ty);
      g.lineTo(x - ww, ty + h * 0.42);
      g.lineTo(x + ww, ty + h * 0.42);
      g.closePath();
    }
    g.rect(x - h * 0.03, y - h * 0.12, h * 0.06, h * 0.14);
  }
  g.fill();
}

/** Dragón en silueta con las alas abiertas (mira a la derecha). */
function dragon(g, x, y, s, color, bone = null) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(0, 0, 50, 19, -0.12, 0, TAU);
  // cuello y cabeza
  g.moveTo(30, -12);
  g.quadraticCurveTo(64, -46, 96, -26);
  g.lineTo(126, -16);
  g.lineTo(106, -8);
  g.lineTo(122, 2);
  g.lineTo(98, 0);
  g.quadraticCurveTo(70, 2, 36, 10);
  g.closePath();
  g.moveTo(96, -27);
  g.lineTo(84, -46);
  g.lineTo(102, -26);
  g.closePath();
  // cola
  g.moveTo(-42, 2);
  g.quadraticCurveTo(-110, 34, -176, 14);
  g.lineTo(-196, 2);
  g.lineTo(-182, 24);
  g.quadraticCurveTo(-112, 48, -40, 14);
  g.closePath();
  // patas
  g.moveTo(-18, 12);
  g.lineTo(-26, 36);
  g.lineTo(-16, 38);
  g.lineTo(-8, 14);
  g.moveTo(18, 10);
  g.lineTo(14, 34);
  g.lineTo(24, 36);
  g.lineTo(28, 10);
  // alas
  const wing = (S, E, tips) => {
    g.moveTo(S[0], S[1]);
    g.lineTo(E[0], E[1]);
    g.lineTo(tips[0][0], tips[0][1]);
    for (let i = 1; i < tips.length; i++) {
      const [px, py] = tips[i - 1];
      const [qx, qy] = tips[i];
      g.quadraticCurveTo((px + qx) / 2 + (E[0] - (px + qx) / 2) * 0.28, (py + qy) / 2 + (E[1] - (py + qy) / 2) * 0.28, qx, qy);
    }
    const [lx, ly] = tips[tips.length - 1];
    g.quadraticCurveTo((lx + S[0]) / 2, (ly + S[1]) / 2 - 12, S[0], S[1]);
    g.closePath();
  };
  const L = [[-6, -14], [-72, -100], [[-176, -150], [-206, -74], [-160, -26], [-100, -6]]];
  const Rw = [[14, -16], [84, -116], [[196, -160], [216, -84], [172, -32], [104, -10]]];
  wing(L[0], L[1], L[2]);
  wing(Rw[0], Rw[1], Rw[2]);
  g.fill();
  if (bone) {
    g.strokeStyle = bone;
    g.lineWidth = 2;
    g.beginPath();
    for (const [, E, tips] of [L, Rw]) {
      for (const t of tips) {
        g.moveTo(E[0], E[1]);
        g.lineTo(t[0], t[1]);
      }
    }
    g.stroke();
  }
  g.restore();
}

/** Jinete con lanza al galope (mira a la derecha). */
function rider(g, x, base, s, color, flag = null, phase = 0) {
  g.save();
  g.translate(x, base);
  g.scale(s, s);
  g.fillStyle = color;
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.beginPath();
  g.ellipse(0, -36, 27, 11, -0.05, 0, TAU);
  // cuello y cabeza
  g.moveTo(16, -42);
  g.quadraticCurveTo(28, -62, 36, -66);
  g.lineTo(50, -58);
  g.lineTo(48, -52);
  g.lineTo(36, -54);
  g.quadraticCurveTo(30, -44, 24, -32);
  g.closePath();
  // cola
  g.moveTo(-24, -40);
  g.quadraticCurveTo(-42, -40, -48, -24);
  g.quadraticCurveTo(-36, -32, -24, -32);
  g.closePath();
  // jinete
  g.moveTo(-8, -44);
  g.lineTo(-6, -72);
  g.lineTo(6, -72);
  g.lineTo(8, -44);
  g.closePath();
  g.moveTo(6, -80);
  g.arc(0, -80, 6, 0, TAU);
  g.moveTo(-2, -86);
  g.lineTo(-10, -96);
  g.lineTo(2, -88);
  g.fill();
  // escudo
  g.beginPath();
  g.ellipse(-8, -56, 7, 9, 0, 0, TAU);
  g.fill();
  // patas al galope
  g.lineWidth = 4;
  g.beginPath();
  for (const [hx, kx, fx] of [[18, 30, 38], [10, 4, 14], [-14, -26, -34], [-20, -12, -20]]) {
    g.moveTo(hx, -30);
    g.lineTo(kx, -16);
    g.lineTo(fx, -2);
  }
  g.stroke();
  // lanza
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(-14, -60);
  g.lineTo(96, -96);
  g.stroke();
  if (flag) pennant(g, 74, -82, 0, 26, flag, { phase });
  g.restore();
}

/** Águila de estandarte con las alas abiertas. */
function eagle(g, x, y, s, fill) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(0, 8, 13, 24, 0, 0, TAU);
  g.moveTo(5, -18);
  g.arc(-4, -18, 9, 0, TAU);
  g.moveTo(-11, -22);
  g.lineTo(-24, -14);
  g.lineTo(-10, -12);
  g.closePath();
  for (const side of [-1, 1]) {
    g.moveTo(side * 8, -6);
    g.quadraticCurveTo(side * 30, -50, side * 74, -66);
    for (let i = 0; i < 6; i++) {
      const tx = side * (78 - i * 9);
      const ty = -58 + i * 13;
      g.lineTo(tx, ty);
      g.lineTo(side * (70 - i * 9), ty + 4);
    }
    g.quadraticCurveTo(side * 30, 10, side * 10, 14);
    g.closePath();
  }
  g.moveTo(-10, 28);
  g.lineTo(0, 52);
  g.lineTo(10, 28);
  g.closePath();
  g.fill();
  g.restore();
}

/** Estandarte de legión: asta, travesaño con paño y el águila encima. */
function aquila(g, x, base, s, gold, cloth) {
  g.save();
  g.translate(x, base);
  g.scale(s, s);
  g.strokeStyle = gold;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, -190);
  g.moveTo(-26, -140);
  g.lineTo(26, -140);
  g.stroke();
  g.fillStyle = cloth;
  g.fillRect(-24, -140, 48, 46);
  g.fillStyle = gold;
  for (let i = 0; i < 9; i++) g.fillRect(-24 + i * 6, -94, 2.4, 7);
  g.fillRect(-24, -138, 48, 3);
  g.beginPath();
  g.arc(0, -160, 6, 0, TAU);
  g.fill();
  eagle(g, 0, -192, 0.34, gold);
  g.restore();
}

/** Corona de laurel abierta por arriba (rodea el centro). */
function wreath(g, x, y, r, fill, stem) {
  g.save();
  g.translate(x, y);
  for (const side of [-1, 1]) {
    g.strokeStyle = stem;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, r, Math.PI / 2 - side * 0.12, Math.PI / 2 - side * 2.6, side > 0);
    g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = Math.PI / 2 - side * (0.25 + i * 0.2);
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      const t = a - (side * Math.PI) / 2;
      for (const off of [-0.55, 0.55]) {
        g.save();
        g.translate(px, py);
        g.rotate(t + off);
        g.fillStyle = fill;
        g.beginPath();
        const len = 24 - i * 0.8;
        g.moveTo(0, 0);
        g.quadraticCurveTo(len * 0.45, -len * 0.3, len, 0);
        g.quadraticCurveTo(len * 0.45, len * 0.3, 0, 0);
        g.fill();
        g.restore();
      }
    }
  }
  g.restore();
}

/** Espada recta (de pie, punta arriba) con su brillo de acero. */
function sword(g, x, y, len, ang, steel = ['#f4f7fb', '#8b95a3'], hilt = '#c9a24a') {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  const w = len * 0.06;
  g.fillStyle = lg(g, -w, 0, w, 0, [[0, steel[1]], [0.5, steel[0]], [1, steel[1]]]);
  g.beginPath();
  g.moveTo(-w, 0);
  g.lineTo(-w, -len * 0.82);
  g.lineTo(0, -len);
  g.lineTo(w, -len * 0.82);
  g.lineTo(w, 0);
  g.closePath();
  g.fill();
  g.fillStyle = hilt;
  g.fillRect(-w * 2.6, -2, w * 5.2, w * 1.1);
  g.fillStyle = '#3a2412';
  g.fillRect(-w * 0.7, w * 1.2 - 2, w * 1.4, len * 0.16);
  g.fillStyle = hilt;
  g.beginPath();
  g.arc(0, len * 0.16 + w * 1.6, w * 1.1, 0, TAU);
  g.fill();
  g.restore();
}

function crown(g, x, y, s, metal = ['#fff1b0', '#e0a92e', '#8a5a0c'], gems = ['#e0283e', '#2a7fff', '#21b06a']) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = lg(g, 0, -60, 0, 10, [[0, metal[0]], [0.55, metal[1]], [1, metal[2]]]);
  g.beginPath();
  g.moveTo(-60, 10);
  g.lineTo(-66, -40);
  g.lineTo(-36, -14);
  g.lineTo(-18, -54);
  g.lineTo(0, -20);
  g.lineTo(18, -54);
  g.lineTo(36, -14);
  g.lineTo(66, -40);
  g.lineTo(60, 10);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(60, 30, 0, 0.6)';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = metal[2];
  g.fillRect(-60, -2, 120, 12);
  for (const [px, py, k] of [[-66, -44, 0], [-18, -58, 1], [18, -58, 2], [66, -44, 0], [0, 4, 0], [-34, 4, 1], [34, 4, 2]]) {
    g.fillStyle = gems[k];
    g.beginPath();
    g.arc(px, py, 5.5, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.beginPath();
    g.arc(px - 1.6, py - 1.6, 1.6, 0, TAU);
    g.fill();
  }
  g.restore();
}

/** Destello de cuatro puntas. */
function sparkle(g, x, y, r, color = '#fffbe6') {
  g.save();
  g.globalCompositeOperation = 'lighter';
  glow(g, x, y, r * 2.4, '255,236,170', 0.45, true);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y - r);
  g.lineTo(x + r * 0.16, y - r * 0.16);
  g.lineTo(x + r, y);
  g.lineTo(x + r * 0.16, y + r * 0.16);
  g.lineTo(x, y + r);
  g.lineTo(x - r * 0.16, y + r * 0.16);
  g.lineTo(x - r, y);
  g.lineTo(x - r * 0.16, y - r * 0.16);
  g.closePath();
  g.fill();
  g.restore();
}

/** Pliegues verticales de tela (sombras y luces alternas). */
function folds(g, n = 8, a = 0.28) {
  for (let i = 0; i < n; i++) {
    const x0 = (i * BW) / n;
    const w = BW / n;
    g.fillStyle = lg(g, x0, 0, x0 + w, 0, [[0, `rgba(0,0,0,${a})`], [0.45, 'rgba(255,255,255,0.06)'], [0.6, 'rgba(255,255,255,0.1)'], [1, `rgba(0,0,0,${a})`]]);
    g.fillRect(x0, 0, w, BH);
  }
}

/** Ribete dorado (doble filete) y fleco abajo. */
function goldTrim(g, inset = 14, fringe = true) {
  g.save();
  const gold = lg(g, 0, 0, BW, BH, [[0, '#fff0b0'], [0.3, '#d9a234'], [0.6, '#ffe08a'], [1, '#a2701c']]);
  g.strokeStyle = gold;
  g.lineWidth = 6;
  g.strokeRect(inset, inset, BW - inset * 2, BH - inset * 2);
  g.lineWidth = 2;
  g.strokeRect(inset + 9, inset + 9, BW - (inset + 9) * 2, BH - (inset + 9) * 2);
  if (fringe) {
    g.fillStyle = gold;
    for (let x = inset; x < BW - inset; x += 7) g.fillRect(x, BH - inset - 2, 3, 12);
  }
  g.restore();
}

/** Grano de pintura y viñeta (lo último de cada escena). */
function finish(g, R, vig = 0.55) {
  for (let i = 0; i < 2400; i++) {
    g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
    g.fillRect(R() * BW, R() * BH, 1.6, 1.6);
  }
  const v = g.createRadialGradient(BW / 2, BH * 0.46, BH * 0.32, BW / 2, BH * 0.5, BW * 0.64);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, `rgba(0,0,0,${vig})`);
  g.fillStyle = v;
  g.fillRect(0, 0, BW, BH);
}

// ------------------------------------------------------------- escenas

const SCENES = {
  /** Campamento nocturno: luna, fortaleza lejana, tiendas y hogueras. */
  noche(g, R) {
    sky(g, [[0, '#050a1c'], [0.55, '#14254f'], [1, '#2a3b6a']]);
    stars(g, R, 160, 280);
    moon(g, 360, 150, 46);
    mountains(g, R, 330, [[90, 110, 170], [250, 70, 150], [520, 95, 170], [680, 120, 160]], '#18244a', null, 0.18);
    const h = hills(g, R, 360, 60, '#101a36');
    castle(g, 130, h(130) + 6, 0.62, '#0b1228', { lit: '#ffcf7a', flag: '#a3202e' });
    hills(g, R, 410, 40, '#0a1024');
    for (const [x, w, hh] of [[430, 70, 56], [520, 86, 66], [610, 64, 50], [690, 80, 60], [250, 60, 46]]) tent(g, x, 418, w, hh, '#070b1a', '#ffb45e');
    fire(g, R, 470, 430, 16);
    fire(g, R, 300, 436, 12);
    embers(g, R, 50, 260, 520, 300, 430);
    army(g, R, 446, 0, 210, '#04070f', { gap: 12, scale: 0.9, flags: ['#a3202e'] });
    finish(g, R);
  },
  /** Armada: galeones al atardecer sobre el mar. */
  oceano(g, R) {
    sky(g, [[0, '#0b2140'], [0.45, '#3d5f86'], [0.72, '#e39a5a'], [0.78, '#ffd28a']]);
    sun(g, 360, 336, 40);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = `rgba(255, 200, 150, ${0.12 + i * 0.03})`;
      g.beginPath();
      g.ellipse(120 + i * 130, 90 + (i % 2) * 40, 120, 10, 0, 0, TAU);
      g.fill();
    }
    sea(g, R, 340, [[0, '#2b4a66'], [1, '#081a2b']], '255,220,170', 200);
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = lg(g, 0, 340, 0, BH, [[0, 'rgba(255,200,120,0.55)'], [1, 'rgba(255,200,120,0)']]);
    g.fillRect(330, 340, 60, BH - 340);
    g.restore();
    galleon(g, 140, 372, 0.95, '#120c0a', '#2a1c16', '#b3202e');
    galleon(g, 590, 360, 0.7, '#1a120e', '#33241a', '#b3202e');
    galleon(g, 470, 348, 0.38, '#2a1d17', '#3a2a20', null);
    galleon(g, 260, 346, 0.32, '#2a1d17', '#3a2a20', null);
    g.strokeStyle = 'rgba(20, 16, 20, 0.6)';
    g.lineWidth = 2;
    for (const [bx, by] of [[230, 120], [260, 104], [520, 150]]) {
      g.beginPath();
      g.moveTo(bx - 8, by);
      g.quadraticCurveTo(bx - 4, by - 5, bx, by);
      g.quadraticCurveTo(bx + 4, by - 5, bx + 8, by);
      g.stroke();
    }
    finish(g, R);
  },
  /** Bosque de la emboscada: haces de luz, niebla y estandartes entre pinos. */
  selva(g, R) {
    sky(g, [[0, '#0c2418'], [0.5, '#1f4a2c'], [1, '#08160d']]);
    rays(g, 360, -40, 9, 520, '220,255,200', 0.12, 0.35, 1.2);
    glow(g, 360, 170, 220, '200,255,190', 0.28);
    pines(g, R, 330, 0, BW, '#163a24', 120, 190, 22);
    fog(g, 320, 50, '170,220,180', 0.35);
    pines(g, R, 380, 0, 260, '#0d2717', 150, 240, 26);
    pines(g, R, 380, 470, BW, '#0d2717', 150, 240, 26);
    fog(g, 380, 40, '160,210,170', 0.3);
    pines(g, R, 450, 0, 170, '#06140b', 220, 320, 30);
    pines(g, R, 450, 560, BW, '#06140b', 220, 320, 30);
    pennant(g, 210, 430, 130, 54, '#1f6b3a', { pole: '#06140b' });
    pennant(g, 520, 430, 150, 60, '#c9a227', { pole: '#06140b', phase: 1 });
    army(g, R, 448, 200, 540, '#04100a', { gap: 14, scale: 0.85, spears: 0.9 });
    embers(g, R, 40, 0, BW, 120, 420, '210,255,140');
    finish(g, R);
  },
  /** Fortaleza del desierto: sol enorme, dunas y almenas de adobe. */
  desierto(g, R) {
    sky(g, [[0, '#f2a64a'], [0.5, '#ffd38a'], [1, '#e08a48']]);
    sun(g, 360, 200, 70, '255,245,210', '255,190,110', ['#fffbe8', '#ffd98a']);
    g.fillStyle = 'rgba(255, 240, 210, 0.25)';
    for (let i = 0; i < 4; i++) g.fillRect(0, 150 + i * 30, BW, 2);
    hills(g, R, 330, 50, '#d7904c');
    castle(g, 560, 330, 0.85, '#8a4b24', { flag: '#b3202e' });
    castle(g, 140, 336, 0.42, '#a5602e', { flag: '#b3202e' });
    hills(g, R, 390, 60, '#c27536');
    hills(g, R, 440, 50, '#a35b28');
    army(g, R, 438, 240, 470, '#5a2c12', { gap: 13, scale: 0.75, flags: ['#b3202e', '#f2d27a'], flagRate: 0.25 });
    embers(g, R, 60, 0, BW, 200, 450, '255,230,180');
    finish(g, R, 0.45);
  },
  /** Ocaso de batalla: dos ejércitos en las lomas con el sol entre ellos. */
  atardecer(g, R) {
    sky(g, [[0, '#2a1440'], [0.4, '#8c2c45'], [0.7, '#e8643a'], [0.85, '#ffb455']]);
    sun(g, 360, 300, 60, '255,230,170', '255,120,60', ['#fff2c8', '#ff9a3e']);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = `rgba(60, 20, 40, ${0.35 + i * 0.05})`;
      g.beginPath();
      g.ellipse(60 + i * 130, 120 + (i % 3) * 36, 140, 9, 0, 0, TAU);
      g.fill();
    }
    mountains(g, R, 330, [[120, 70, 200], [600, 90, 220]], '#4a1b2c', null, 0.15);
    const h = hills(g, R, 380, 70, '#2b0f1c');
    army(g, R, h(120) + 4, 0, 290, '#1a0810', { gap: 9, scale: 1.1, flags: ['#b3202e', '#e9b955'], flagRate: 0.18 });
    army(g, R, h(560) + 4, 440, BW, '#1a0810', { gap: 9, scale: 1.1, flags: ['#1b4f9c', '#f2f4f8'], flagRate: 0.18, tilt: -0.1 });
    hills(g, R, 440, 40, '#16060e');
    embers(g, R, 40, 0, BW, 200, 420, '255,190,120');
    finish(g, R);
  },
  /** Bastión helado: montañas nevadas, fortaleza de hielo y ventisca. */
  artico(g, R) {
    sky(g, [[0, '#0f2a44'], [0.5, '#4f86ad'], [1, '#bcdcef']]);
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      g.fillStyle = `rgba(120, 255, 210, ${0.08 + i * 0.03})`;
      g.beginPath();
      g.ellipse(360 + (i - 1) * 140, 70 + i * 16, 260, 26, -0.15 + i * 0.1, 0, TAU);
      g.fill();
    }
    g.restore();
    moon(g, 360, 140, 30, '220,240,255');
    mountains(g, R, 330, [[70, 180, 160], [230, 130, 150], [500, 160, 170], [670, 200, 150]], '#5d7f9e', '#f4f9ff', 0.22);
    hills(g, R, 380, 50, '#a7c6db');
    castle(g, 520, 386, 0.8, '#5d8bb0', { spires: true, lit: '#d6f4ff', litRgb: '180,230,255', flag: '#2f7dff' });
    hills(g, R, 430, 40, '#d6e9f5');
    army(g, R, 440, 40, 300, '#2a3e55', { gap: 12, scale: 0.85, flags: ['#2f7dff'] });
    snow(g, R, 240);
    finish(g, R, 0.42);
  },
  /** Forja del volcán: erupción, ríos de lava y una fortaleza negra. */
  volcan(g, R) {
    sky(g, [[0, '#0d0405'], [0.5, '#3a0b08'], [1, '#7a1d0a']]);
    smoke(g, R, 360, 140, 240, 8, '40,20,18', 0.6);
    glow(g, 360, 210, 260, '255,90,30', 0.55);
    g.fillStyle = '#1a0806';
    g.beginPath();
    g.moveTo(130, BH);
    g.lineTo(310, 220);
    g.lineTo(410, 220);
    g.lineTo(600, BH);
    g.closePath();
    g.fill();
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const [x0, x1] of [[330, 260], [360, 380], [390, 470]]) {
      g.strokeStyle = 'rgba(255, 120, 30, 0.85)';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(x0, 224);
      g.bezierCurveTo(x0 + (x1 - x0) * 0.3, 300, x1 - 20, 340, x1, BH);
      g.stroke();
      g.strokeStyle = 'rgba(255, 230, 150, 0.8)';
      g.lineWidth = 1.6;
      g.stroke();
    }
    g.restore();
    fire(g, R, 360, 226, 40);
    embers(g, R, 140, 200, 520, 40, 260, '255,150,50');
    castle(g, 110, 420, 0.75, '#0a0303', { lit: '#ff7a2e', litRgb: '255,110,40', flag: '#7a0d0d' });
    hills(g, R, 450, 30, '#0b0303');
    embers(g, R, 60, 0, BW, 260, 450);
    finish(g, R);
  },
  /** Tapiz real: terciopelo carmesí, rombos de oro con lises y corona. */
  real(g, R) {
    g.fillStyle = lg(g, 0, 0, 0, BH, [[0, '#6a0d1c'], [0.5, '#9b1528'], [1, '#4a0812']]);
    g.fillRect(0, 0, BW, BH);
    glow(g, 360, 220, 300, '255,120,120', 0.25);
    g.save();
    g.strokeStyle = 'rgba(240, 196, 90, 0.35)';
    g.lineWidth = 1.4;
    g.beginPath();
    for (let k = -BH; k < BW + BH; k += 52) {
      g.moveTo(k, 0);
      g.lineTo(k + BH, BH);
      g.moveTo(k + BH, 0);
      g.lineTo(k, BH);
    }
    g.stroke();
    g.fillStyle = 'rgba(240, 196, 90, 0.55)';
    for (let k = -BH; k < BW + BH; k += 52) {
      for (let y = 26; y < BH; y += 52) {
        const x = k + y + 26;
        if (x < 0 || x > BW) continue;
        g.beginPath();
        g.moveTo(x, y - 7);
        g.quadraticCurveTo(x + 6, y - 2, x, y + 6);
        g.quadraticCurveTo(x - 6, y - 2, x, y - 7);
        g.fill();
        g.fillRect(x - 5, y + 1, 10, 1.6);
      }
    }
    g.restore();
    folds(g, 9, 0.3);
    rays(g, 360, 210, 24, 300, '255,215,130', 0.12, 0.5);
    crown(g, 360, 76, 0.75);
    goldTrim(g, 16);
    finish(g, R, 0.4);
  },
  /** Aurora del norte: cortinas de luz sobre un fiordo con drakares. */
  aurora(g, R) {
    sky(g, [[0, '#040b1e'], [0.6, '#0b2238'], [1, '#0a1a24']]);
    stars(g, R, 180, 300);
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 4; k++) {
      const col = k % 2 ? '150,110,255' : '80,255,170';
      const y0 = 40 + k * 22;
      for (let x = 0; x < BW; x += 6) {
        const y = y0 + Math.sin(x * 0.012 + k) * 30 + Math.sin(x * 0.031 + k * 2) * 10;
        g.fillStyle = lg(g, 0, y, 0, y + 170, [[0, `rgba(${col},0)`], [0.15, `rgba(${col},0.16)`], [1, `rgba(${col},0)`]]);
        g.fillRect(x, y, 6, 170);
      }
    }
    g.restore();
    mountains(g, R, 320, [[60, 150, 150], [210, 90, 120], [520, 130, 150], [690, 170, 140]], '#0a1626', '#c9e6ff', 0.25);
    sea(g, R, 320, [[0, '#0e2a32'], [1, '#040b10']], '140,255,200', 120);
    g.save();
    g.globalAlpha = 0.25;
    g.scale(1, -0.5);
    g.translate(0, -320 * 3);
    g.restore();
    longship(g, 170, 386, 1.05, '#050a0f', ['#a3202e', '#e8e0d0'], ['#c9a227', '#a3202e', '#1b4f9c']);
    longship(g, 560, 372, 0.75, '#050a0f', ['#1b4f9c', '#e8e0d0'], ['#a3202e', '#c9a227']);
    finish(g, R);
  },
  /** Asedio en la tormenta: castillo en el acantilado, rayo y lluvia. */
  tormenta(g, R) {
    sky(g, [[0, '#0b0f18'], [0.5, '#262f42'], [1, '#141a26']]);
    for (let i = 0; i < 14; i++) glow(g, R() * BW, 40 + R() * 160, 120 + R() * 80, '70,80,100', 0.5);
    lightning(g, R, 470, 0, 330);
    g.fillStyle = '#0a0d14';
    g.beginPath();
    g.moveTo(0, BH);
    g.lineTo(0, 250);
    g.lineTo(120, 236);
    g.lineTo(230, 270);
    g.lineTo(260, 340);
    g.lineTo(330, BH);
    g.closePath();
    g.fill();
    castle(g, 120, 246, 0.72, '#0a0d14', { lit: '#ffcf7a', flag: '#3a5a8a' });
    sea(g, R, 380, [[0, '#1a2638'], [1, '#05080e']], '200,215,240', 120);
    galleon(g, 560, 400, 0.6, '#06080c', '#121822', '#3a5a8a');
    rain(g, R, 520, 0.22);
    finish(g, R);
  },
  /** Legión imperial: corona de laurel de oro, rayos y águilas de estandarte. */
  imperial(g, R) {
    g.fillStyle = lg(g, 0, 0, 0, BH, [[0, '#3a0610'], [0.5, '#7a1020'], [1, '#2a040b']]);
    g.fillRect(0, 0, BW, BH);
    glow(g, 360, 215, 300, '255,180,90', 0.35);
    rays(g, 360, 215, 28, 420, '255,215,130', 0.16, 0.55);
    const goldG = lg(g, 0, 60, 0, 380, [[0, '#fff2b8'], [0.5, '#e2a634'], [1, '#9a6614']]);
    wreath(g, 360, 215, 150, goldG, '#a8741c');
    for (const [x, s] of [[70, 1], [150, 0.82], [570, 0.82], [650, 1]]) aquila(g, x, BH - 6, s, goldG, '#8e1426');
    goldTrim(g, 14, false);
    finish(g, R, 0.45);
  },
  /** Abismo: luz que baja, un galeón hundido y los tentáculos del kraken. */
  abismo(g, R) {
    sky(g, [[0, '#1a8aa6'], [0.35, '#0a4a66'], [1, '#02101a']]);
    rays(g, 360, -60, 11, 560, '170,245,255', 0.16, 0.35, 1.3);
    glow(g, 360, 110, 280, '140,230,255', 0.38);
    for (let i = 0; i < 8; i++) glow(g, R() * BW, 140 + R() * 200, 60 + R() * 60, '60,170,200', 0.12);
    g.save();
    g.translate(170, 404);
    g.rotate(-0.22);
    glow(g, 0, -40, 160, '60,200,220', 0.25);
    galleon(g, 0, 0, 0.95, '#0a3444', '#0f4658', null);
    g.restore();
    g.fillStyle = '#04141e';
    g.beginPath();
    g.moveTo(0, BH);
    for (let x = 0; x <= BW; x += 20) g.lineTo(x, 418 + Math.sin(x * 0.03) * 10);
    g.lineTo(BW, BH);
    g.fill();
    const arm = (x0, y0, c1x, c1y, c2x, c2y, x1, y1, w) => {
      g.fillStyle = lg(g, x0, y0, x1, y1, [[0, '#0b3d4c'], [1, '#1d7a86']]);
      g.beginPath();
      g.moveTo(x0 - w, y0);
      g.bezierCurveTo(c1x - w, c1y, c2x - w * 0.4, c2y, x1, y1);
      g.bezierCurveTo(c2x + w * 0.4, c2y, c1x + w, c1y, x0 + w, y0);
      g.closePath();
      g.fill();
      for (let t = 0.12; t < 0.86; t += 0.08) {
        const u = 1 - t;
        const bx = u ** 3 * x0 + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t ** 3 * x1;
        const by = u ** 3 * y0 + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t ** 3 * y1;
        g.fillStyle = 'rgba(190, 255, 240, 0.55)';
        g.beginPath();
        g.arc(bx - w * 0.35 * u, by, w * u * 0.32, 0, TAU);
        g.fill();
      }
    };
    arm(560, BH, 640, 330, 470, 250, 560, 186, 24);
    arm(680, BH, 730, 290, 640, 170, 700, 104, 19);
    arm(470, BH, 440, 380, 396, 330, 428, 290, 13);
    arm(40, BH, 0, 380, 60, 320, 30, 286, 12);
    glow(g, 610, 400, 40, '255,220,120', 0.7, true);
    g.fillStyle = '#fff0b0';
    g.beginPath();
    g.ellipse(610, 400, 10, 6, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#05141c';
    g.fillRect(608.5, 395, 3, 10);
    g.save();
    g.strokeStyle = 'rgba(210, 255, 255, 0.5)';
    g.lineWidth = 1.2;
    for (let i = 0; i < 40; i++) {
      g.beginPath();
      g.arc(R() * BW, R() * 420, 1.5 + R() * 4, 0, TAU);
      g.stroke();
    }
    g.restore();
    embers(g, R, 70, 0, BW, 0, BH, '150,255,240');
    finish(g, R, 0.5);
  },
  /** Ciudad en llamas: murallas ardiendo, humo, brasas y una catapulta. */
  brasas(g, R) {
    sky(g, [[0, '#0d0506'], [0.55, '#4a1208'], [1, '#a33a10']]);
    smoke(g, R, 200, 230, 200, 7, '35,22,20', 0.6);
    smoke(g, R, 540, 220, 220, 7, '35,22,20', 0.6);
    glow(g, 360, 330, 340, '255,110,30', 0.5);
    g.fillStyle = '#1a0805';
    g.beginPath();
    crenRect(g, 0, 330, BW, 120, 9);
    for (const tx of [90, 300, 520, 660]) crenRect(g, tx - 26, 270, 52, 180, 8);
    g.fill();
    for (const tx of [90, 300, 520, 660]) fire(g, R, tx, 268, 28);
    for (let x = 30; x < BW; x += 90) fire(g, R, x + R() * 40, 326, 18);
    embers(g, R, 220, 0, BW, 20, 420);
    g.fillStyle = '#060202';
    g.save();
    g.translate(150, 446);
    g.beginPath();
    g.moveTo(-60, 0);
    g.lineTo(-30, -70);
    g.lineTo(-24, -70);
    g.lineTo(10, 0);
    g.closePath();
    g.rect(-80, -10, 110, 10);
    g.fill();
    g.strokeStyle = '#060202';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(-60, -40);
    g.lineTo(60, -120);
    g.stroke();
    g.beginPath();
    g.arc(64, -124, 10, 0, TAU);
    g.fill();
    g.restore();
    finish(g, R);
  },
  /** Augurio estelar: nebulosa, constelaciones y un astrolabio de oro. */
  galaxia(g, R) {
    sky(g, [[0, '#05031a'], [0.5, '#170a35'], [1, '#07031a']]);
    glow(g, 230, 180, 260, '120,110,255', 0.45);
    glow(g, 500, 250, 240, '255,110,200', 0.35);
    glow(g, 360, 215, 140, '255,220,160', 0.35);
    stars(g, R, 320, BH);
    g.save();
    g.strokeStyle = 'rgba(200, 220, 255, 0.45)';
    g.lineWidth = 1;
    for (const pts of [[[60, 80], [110, 120], [160, 100], [200, 150]], [[540, 70], [600, 110], [650, 90], [620, 170]], [[520, 360], [580, 330], [640, 380]]]) {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
      for (const [x, y] of pts) sparkle(g, x, y, 5);
    }
    g.restore();
    g.save();
    g.translate(360, 215);
    const gold = 'rgba(240, 200, 110, 0.85)';
    g.strokeStyle = gold;
    for (const [r, w] of [[190, 3], [172, 1.4], [132, 2]]) {
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.stroke();
    }
    g.lineWidth = 1.2;
    g.beginPath();
    for (let i = 0; i < 72; i++) {
      const a = (i * TAU) / 72;
      const r0 = i % 6 ? 176 : 166;
      g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      g.lineTo(Math.cos(a) * 188, Math.sin(a) * 188);
    }
    g.stroke();
    g.rotate(0.3);
    g.beginPath();
    g.ellipse(0, 0, 190, 70, 0, 0, TAU);
    g.stroke();
    g.restore();
    finish(g, R);
  },
  /** Mapa de guerra: pergamino, curvas de nivel, río, flechas y castillos. */
  topografico(g, R) {
    g.fillStyle = '#d8c091';
    g.fillRect(0, 0, BW, BH);
    for (let i = 0; i < 40; i++) glow(g, R() * BW, R() * BH, 40 + R() * 90, R() < 0.5 ? '160,120,60' : '255,240,200', 0.12);
    g.save();
    g.strokeStyle = 'rgba(110, 80, 40, 0.45)';
    g.lineWidth = 1.2;
    for (const [cx, cy, k] of [[160, 140, 7], [560, 300, 8], [600, 90, 5], [140, 360, 5]]) {
      for (let i = 1; i <= k; i++) {
        g.beginPath();
        for (let a = 0; a <= TAU + 0.01; a += 0.15) {
          const r = i * 14 * (1 + 0.18 * Math.sin(a * 3 + i) + 0.1 * Math.sin(a * 5 + cx));
          const x = cx + Math.cos(a) * r * 1.3;
          const y = cy + Math.sin(a) * r;
          a ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      }
    }
    g.strokeStyle = 'rgba(50, 100, 150, 0.7)';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(0, 250);
    g.bezierCurveTo(180, 200, 260, 330, 400, 290);
    g.bezierCurveTo(520, 250, 600, 420, BW, 400);
    g.stroke();
    const arrow = (pts, col) => {
      g.strokeStyle = col;
      g.fillStyle = col;
      g.lineWidth = 8;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      g.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
      g.stroke();
      const [ax, ay] = pts[2];
      const ang = Math.atan2(ay - pts[1][1], ax - pts[1][0]);
      g.beginPath();
      g.moveTo(ax + Math.cos(ang) * 18, ay + Math.sin(ang) * 18);
      g.lineTo(ax + Math.cos(ang + 2.4) * 18, ay + Math.sin(ang + 2.4) * 18);
      g.lineTo(ax + Math.cos(ang - 2.4) * 18, ay + Math.sin(ang - 2.4) * 18);
      g.closePath();
      g.fill();
    };
    arrow([[60, 400], [140, 280], [250, 250]], 'rgba(170, 30, 40, 0.85)');
    arrow([[660, 60], [600, 170], [480, 190]], 'rgba(30, 70, 150, 0.85)');
    arrow([[680, 420], [560, 380], [470, 330]], 'rgba(30, 70, 150, 0.85)');
    for (const [x, y, c] of [[110, 100, '#5a1a10'], [620, 240, '#122a55'], [300, 380, '#5a1a10']]) castle(g, x, y, 0.14, c, {});
    g.translate(640, 380);
    g.fillStyle = 'rgba(90, 60, 30, 0.8)';
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2);
      g.beginPath();
      g.moveTo(0, -46);
      g.lineTo(8, 0);
      g.lineTo(-8, 0);
      g.closePath();
      g.fill();
    }
    g.restore();
    g.save();
    const burn = g.createRadialGradient(BW / 2, BH / 2, BH * 0.4, BW / 2, BH / 2, BW * 0.6);
    burn.addColorStop(0, 'rgba(60,30,10,0)');
    burn.addColorStop(1, 'rgba(60,30,10,0.75)');
    g.fillStyle = burn;
    g.fillRect(0, 0, BW, BH);
    g.restore();
    finish(g, R, 0.3);
  },
  /** Círculo de runas: piedra oscura y un sello que brilla. */
  neon(g, R) {
    g.fillStyle = '#0c0a14';
    g.fillRect(0, 0, BW, BH);
    for (let i = 0; i < 60; i++) glow(g, R() * BW, R() * BH, 30 + R() * 70, R() < 0.5 ? '40,34,60' : '0,0,0', 0.5);
    g.save();
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.lineWidth = 2;
    g.beginPath();
    for (let y = 0; y < BH; y += 60) {
      g.moveTo(0, y);
      g.lineTo(BW, y);
      for (let x = (y / 60) % 2 ? 0 : 50; x < BW; x += 100) {
        g.moveTo(x, y);
        g.lineTo(x, y + 60);
      }
    }
    g.stroke();
    g.restore();
    glow(g, 360, 215, 270, '170,70,255', 0.45, true);
    g.save();
    g.translate(360, 215);
    g.globalCompositeOperation = 'lighter';
    for (const [lw, a] of [[10, 0.12], [4, 0.35], [1.6, 1]]) {
      g.lineWidth = lw;
      g.strokeStyle = `rgba(255, 120, 255, ${a})`;
      for (const r of [198, 170, 70]) {
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.stroke();
      }
      g.strokeStyle = `rgba(90, 230, 255, ${a})`;
      g.beginPath();
      for (let i = 0; i <= 3; i++) {
        const a0 = -Math.PI / 2 + (i * TAU) / 3;
        i ? g.lineTo(Math.cos(a0) * 162, Math.sin(a0) * 162) : g.moveTo(Math.cos(a0) * 162, Math.sin(a0) * 162);
      }
      for (let i = 0; i < 3; i++) {
        const a0 = -Math.PI / 2 + (i * TAU) / 3;
        g.moveTo(Math.cos(a0) * 162 + 22, Math.sin(a0) * 162);
        g.arc(Math.cos(a0) * 162, Math.sin(a0) * 162, 22, 0, TAU);
      }
      g.moveTo(112, 0);
      g.arc(0, 0, 112, 0, TAU);
      g.stroke();
      g.beginPath();
      for (let i = 0; i < 12; i++) {
        const a0 = (i * TAU) / 12;
        g.moveTo(Math.cos(a0) * 70, Math.sin(a0) * 70);
        g.lineTo(Math.cos(a0) * 162, Math.sin(a0) * 162);
      }
      g.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a0 = (i * TAU) / 12;
      g.fillStyle = i % 2 ? 'rgba(90, 230, 255, 0.95)' : 'rgba(255, 140, 255, 0.95)';
      g.beginPath();
      g.arc(Math.cos(a0) * 170, Math.sin(a0) * 170, 4.5, 0, TAU);
      g.fill();
    }
    g.strokeStyle = 'rgba(255, 210, 255, 0.95)';
    g.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      g.save();
      g.rotate((i * TAU) / 24 + 0.13);
      g.translate(0, -184);
      g.beginPath();
      const k = i % 5;
      if (k === 0) {
        g.moveTo(0, -7);
        g.lineTo(0, 7);
        g.moveTo(0, -7);
        g.lineTo(5, -2);
      } else if (k === 1) {
        g.moveTo(-5, 7);
        g.lineTo(0, -7);
        g.lineTo(5, 7);
      } else if (k === 2) {
        g.moveTo(-4, -6);
        g.lineTo(4, 0);
        g.lineTo(-4, 6);
      } else if (k === 3) {
        g.moveTo(0, -7);
        g.lineTo(0, 7);
        g.moveTo(-5, -4);
        g.lineTo(5, 4);
      } else {
        g.moveTo(-4, -7);
        g.lineTo(-4, 7);
        g.moveTo(-4, -2);
        g.lineTo(4, -7);
        g.moveTo(-4, 2);
        g.lineTo(4, 7);
      }
      g.stroke();
      g.restore();
    }
    g.restore();
    glow(g, 360, 215, 80, '255,230,255', 0.5, true);
    embers(g, R, 120, 0, BW, 0, BH, '220,140,255');
    finish(g, R);
  },
  /** Red de camuflaje: manchas, sacos terreros y alambre de espino. */
  camuflaje(g, R) {
    g.fillStyle = '#4a5a2c';
    g.fillRect(0, 0, BW, BH);
    for (const [col, n, s] of [['#6b6a3a', 26, 70], ['#2f3b1e', 30, 60], ['#1d2414', 22, 50], ['#7d7a48', 12, 40]]) {
      g.fillStyle = col;
      for (let i = 0; i < n; i++) {
        const x = R() * BW;
        const y = R() * BH;
        g.beginPath();
        for (let a = 0; a < TAU; a += 0.6) {
          const r = s * (0.5 + R() * 0.6);
          const px = x + Math.cos(a) * r;
          const py = y + Math.sin(a) * r * 0.6;
          a ? g.lineTo(px, py) : g.moveTo(px, py);
        }
        g.closePath();
        g.fill();
      }
    }
    glow(g, 360, 200, 220, '255,240,200', 0.18);
    for (let row = 0; row < 3; row++) {
      for (let x = -20 + (row % 2) * 30; x < BW + 40; x += 60) {
        const y = BH - 20 - row * 26;
        g.fillStyle = lg(g, 0, y - 14, 0, y + 14, [[0, '#c9b07a'], [1, '#7a6538']]);
        g.beginPath();
        g.ellipse(x, y, 32, 15, 0, 0, TAU);
        g.fill();
        g.strokeStyle = 'rgba(60, 45, 20, 0.6)';
        g.lineWidth = 1.5;
        g.stroke();
      }
    }
    g.strokeStyle = '#2a2a2a';
    g.lineWidth = 2;
    for (const by of [330, 345]) {
      g.beginPath();
      for (let x = 0; x <= BW; x += 30) {
        g.lineTo(x, by + Math.sin(x * 0.05) * 6);
        g.moveTo(x - 5, by - 5);
        g.lineTo(x + 5, by + 5);
        g.moveTo(x + 5, by - 5);
        g.lineTo(x - 5, by + 5);
        g.moveTo(x, by + Math.sin(x * 0.05) * 6);
      }
      g.stroke();
    }
    finish(g, R, 0.5);
  },
  /** Castillo del cerezo: sol rojo, torre de tejados curvos y pétalos. */
  cerezo(g, R) {
    sky(g, [[0, '#3a1530'], [0.5, '#c25476'], [1, '#f6c1c8']]);
    sun(g, 360, 210, 72, '255,220,220', '255,120,140', ['#ff6a6a', '#d42c45']);
    mountains(g, R, 360, [[150, 90, 200], [560, 120, 220]], '#7a2e4c', null, 0.15);
    g.save();
    g.translate(560, 380);
    g.fillStyle = '#2a0f1c';
    g.beginPath();
    g.moveTo(-90, 0);
    g.lineTo(-70, -40);
    g.lineTo(70, -40);
    g.lineTo(90, 0);
    g.closePath();
    g.fill();
    for (let i = 0; i < 4; i++) {
      const w = 64 - i * 12;
      const y = -40 - i * 44;
      g.fillRect(-w * 0.7, y - 30, w * 1.4, 30);
      g.beginPath();
      g.moveTo(-w - 18, y - 22);
      g.quadraticCurveTo(-w * 0.6, y - 34, 0, y - 50);
      g.quadraticCurveTo(w * 0.6, y - 34, w + 18, y - 22);
      g.quadraticCurveTo(w, y - 30, 0, y - 36);
      g.quadraticCurveTo(-w, y - 30, -w - 18, y - 22);
      g.fill();
    }
    g.restore();
    hills(g, R, 420, 40, '#3a1428');
    const branch = (x0, y0, pts) => {
      g.strokeStyle = '#2a1014';
      g.lineCap = 'round';
      let w = 14;
      let [px, py] = [x0, y0];
      for (const [x, y] of pts) {
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(x, y);
        g.stroke();
        for (let k = 0; k < 7; k++) {
          g.fillStyle = R() < 0.5 ? 'rgba(255, 190, 215, 0.95)' : 'rgba(255, 228, 238, 0.9)';
          g.beginPath();
          g.arc(x + (R() - 0.5) * 50, y + (R() - 0.5) * 34, 5 + R() * 8, 0, TAU);
          g.fill();
        }
        [px, py] = [x, y];
        w *= 0.7;
      }
    };
    branch(-10, 20, [[80, 50], [170, 40], [240, 80], [300, 70]]);
    branch(-10, 120, [[60, 110], [120, 140]]);
    g.fillStyle = 'rgba(255, 205, 225, 0.9)';
    for (let i = 0; i < 60; i++) {
      g.beginPath();
      g.ellipse(R() * BW, R() * BH, 3, 1.6, R() * TAU, 0, TAU);
      g.fill();
    }
    finish(g, R, 0.45);
  },
  /** Tesoro del rey: montañas de monedas de oro en la oscuridad. */
  oro_negro(g, R) {
    g.fillStyle = '#050403';
    g.fillRect(0, 0, BW, BH);
    glow(g, 360, 230, 330, '255,190,80', 0.35);
    rays(g, 360, 230, 20, 380, '255,210,120', 0.1, 0.5);
    g.save();
    g.strokeStyle = 'rgba(255, 210, 110, 0.25)';
    g.lineWidth = 1;
    for (let i = 0; i < 10; i++) {
      g.beginPath();
      g.arc(360, 230, 60 + i * 26, 0, TAU);
      g.stroke();
    }
    g.restore();
    const pile = (cx, base, w, h) => {
      for (let i = 0; i < 220; i++) {
        const t = R();
        const x = cx + (R() - 0.5) * w * (1 - t * 0.85);
        const y = base - t * h + R() * 8;
        g.fillStyle = lg(g, x - 9, y - 4, x + 9, y + 4, [[0, '#fff3b8'], [0.5, '#e2a634'], [1, '#8a5a0c']]);
        g.beginPath();
        g.ellipse(x, y, 9, 4, (R() - 0.5) * 0.5, 0, TAU);
        g.fill();
        g.strokeStyle = 'rgba(80, 50, 0, 0.6)';
        g.lineWidth = 0.8;
        g.stroke();
      }
    };
    pile(110, 470, 300, 140);
    pile(610, 470, 300, 160);
    pile(360, 480, 420, 70);
    crown(g, 600, 300, 0.4);
    for (let i = 0; i < 14; i++) sparkle(g, R() * BW, 280 + R() * 160, 6 + R() * 10);
    goldTrim(g, 14, false);
    finish(g, R, 0.45);
  },
  /** Trinchera: bengala en el cielo, alambradas y soldados tras los sacos. */
  trinchera(g, R) {
    sky(g, [[0, '#1a1712'], [0.6, '#4a3e2a'], [1, '#2a2116']]);
    smoke(g, R, 150, 300, 200, 6, '60,52,40', 0.5);
    smoke(g, R, 600, 290, 200, 6, '60,52,40', 0.5);
    glow(g, 360, 120, 320, '255,240,200', 0.38);
    glow(g, 360, 120, 40, '255,255,240', 0.9, true);
    g.strokeStyle = 'rgba(255, 230, 180, 0.45)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(360, 130);
    g.quadraticCurveTo(330, 260, 250, 400);
    g.stroke();
    hills(g, R, 330, 30, '#2a2218');
    g.strokeStyle = '#141008';
    g.lineWidth = 3;
    for (let x = 20; x < BW; x += 80) {
      g.beginPath();
      g.moveTo(x, 330);
      g.lineTo(x + 6, 290);
      g.stroke();
    }
    g.lineWidth = 1.4;
    g.beginPath();
    for (let x = 0; x < BW; x += 4) g.lineTo(x, 305 + Math.sin(x * 0.2) * 5 + Math.sin(x * 0.05) * 6);
    g.stroke();
    const soldier = (x, y, s, dir) => {
      g.save();
      g.translate(x, y);
      g.scale(s * dir, s);
      g.fillStyle = '#0d0a06';
      g.strokeStyle = '#0d0a06';
      g.beginPath();
      g.ellipse(0, -30, 20, 5, 0, 0, TAU);
      g.moveTo(-11, -30);
      g.quadraticCurveTo(0, -48, 11, -30);
      g.moveTo(-7, -30);
      g.lineTo(-7, -16);
      g.lineTo(7, -16);
      g.lineTo(7, -30);
      g.moveTo(-26, 30);
      g.quadraticCurveTo(-24, -12, 0, -14);
      g.quadraticCurveTo(24, -12, 26, 30);
      g.closePath();
      g.fill();
      g.lineWidth = 3.4;
      g.beginPath();
      g.moveTo(-6, 18);
      g.lineTo(48, -34);
      g.stroke();
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(48, -34);
      g.lineTo(62, -48);
      g.stroke();
      g.restore();
    };
    for (const [x, s, d] of [[60, 1.45, 1], [190, 1.3, 1], [470, 1.3, -1], [600, 1.45, -1]]) soldier(x, 366, s, d);
    for (let row = 0; row < 3; row++) {
      for (let x = -20 + (row % 2) * 30; x < BW + 40; x += 60) {
        const y = BH - 18 - row * 24;
        g.fillStyle = lg(g, 0, y - 14, 0, y + 14, [[0, '#8a7650'], [1, '#3a3020']]);
        g.beginPath();
        g.ellipse(x, y, 32, 14, 0, 0, TAU);
        g.fill();
        g.strokeStyle = 'rgba(30, 22, 10, 0.6)';
        g.lineWidth = 1.4;
        g.stroke();
      }
    }
    finish(g, R);
  },
  /** Dragón de guerra: alas sobre un castillo en llamas. */
  dragon(g, R) {
    sky(g, [[0, '#120406'], [0.55, '#5a0e0a'], [1, '#c2410f']]);
    smoke(g, R, 360, 300, 300, 8, '30,10,10', 0.55);
    glow(g, 360, 250, 300, '255,120,40', 0.5);
    castle(g, 380, 450, 0.95, '#120403', { lit: '#ff8a30', litRgb: '255,120,40', flag: '#7a0d0d' });
    for (const [x, y] of [[270, 386], [490, 386], [380, 290], [320, 412], [450, 412]]) fire(g, R, x, y, 26);
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = lg(g, 452, 150, 400, 300, [[0, 'rgba(255,240,170,0.95)'], [0.5, 'rgba(255,140,40,0.75)'], [1, 'rgba(255,80,20,0)']]);
    g.beginPath();
    g.moveTo(446, 150);
    g.quadraticCurveTo(470, 230, 392, 300);
    g.quadraticCurveTo(452, 240, 462, 152);
    g.closePath();
    g.fill();
    glow(g, 452, 156, 30, '255,220,140', 0.8, true);
    g.restore();
    dragon(g, 330, 170, 0.92, '#0b0203', 'rgba(255, 90, 40, 0.4)');
    embers(g, R, 200, 0, BW, 60, 450);
    finish(g, R);
  },
  /** Carga de caballería: jinetes con lanzas al galope en el polvo dorado. */
  caballeria(g, R) {
    sky(g, [[0, '#3a2430'], [0.45, '#c26a3a'], [0.75, '#ffc46a'], [1, '#a35a2a']]);
    sun(g, 360, 250, 54, '255,240,200', '255,170,80', ['#fff6d8', '#ffc260']);
    mountains(g, R, 320, [[100, 60, 180], [620, 80, 200]], '#7a3a2a', null, 0.12);
    hills(g, R, 360, 30, '#6a3020');
    for (let i = 0; i < 12; i++) glow(g, R() * BW, 360 + R() * 70, 80 + R() * 60, '230,170,110', 0.35);
    for (let i = 0; i < 9; i++) {
      const x = 20 + i * 82 + (R() - 0.5) * 20;
      const back = i % 2;
      rider(g, x, back ? 400 : 446, back ? 0.85 : 1.15, back ? '#3a1a12' : '#160806', ['#b3202e', '#e9b955', '#1b4f9c'][i % 3], i);
    }
    hills(g, R, 460, 14, '#160806');
    embers(g, R, 80, 0, BW, 300, 450, '255,220,160');
    finish(g, R);
  },
  /** Muro de escudos: tres filas de escudos pintados y lanzas al frente. */
  legion(g, R) {
    sky(g, [[0, '#121822'], [0.6, '#3a4658'], [1, '#1a1f2a']]);
    glow(g, 360, 150, 280, '255,230,180', 0.34);
    rays(g, 360, 60, 10, 320, '255,240,200', 0.12, 0.35, 1.2);
    const pats = [['#a3202e', '#e8dcc0'], ['#1b4f9c', '#e8dcc0'], ['#c9a227', '#3a1a10'], ['#2a6b3a', '#e8dcc0']];
    const shield = (x, y, r, k) => {
      const [a, b] = pats[k % pats.length];
      g.save();
      g.translate(x, y);
      g.fillStyle = a;
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.fill();
      g.fillStyle = b;
      g.beginPath();
      if (k % 3 === 0) {
        g.rect(-r * 0.18, -r, r * 0.36, r * 2);
        g.rect(-r, -r * 0.18, r * 2, r * 0.36);
      } else if (k % 3 === 1) {
        g.moveTo(0, 0);
        g.arc(0, 0, r, 0, Math.PI / 2);
        g.moveTo(0, 0);
        g.arc(0, 0, r, Math.PI, Math.PI * 1.5);
      } else {
        g.arc(0, 0, r * 0.66, 0, TAU);
        g.arc(0, 0, r * 0.4, 0, TAU, true);
      }
      g.fill();
      g.strokeStyle = '#2a2a2a';
      g.lineWidth = r * 0.1;
      g.beginPath();
      g.arc(0, 0, r * 0.96, 0, TAU);
      g.stroke();
      g.fillStyle = lg(g, -r * 0.2, -r * 0.2, r * 0.2, r * 0.2, [[0, '#e6e6e6'], [1, '#5a5a5a']]);
      g.beginPath();
      g.arc(0, 0, r * 0.2, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(255, 255, 255, 0.12)';
      g.beginPath();
      g.ellipse(-r * 0.3, -r * 0.35, r * 0.45, r * 0.25, -0.6, 0, TAU);
      g.fill();
      g.restore();
    };
    g.strokeStyle = '#1a1a1a';
    for (const [row, y, r] of [[0, 300, 22], [1, 350, 30], [2, 412, 40]]) {
      g.lineWidth = 2 + row;
      g.beginPath();
      for (let x = -10 + row * 12; x < BW + 40; x += r * 1.55) {
        g.moveTo(x + r * 0.4, y - r * 0.4);
        g.lineTo(x + r * 0.4 + (row - 1) * 6, y - r * 3.4);
      }
      g.stroke();
      let k = row;
      for (let x = -10 + row * 12; x < BW + 40; x += r * 1.55) shield(x, y, r, k++);
      if (row < 2) fog(g, y + r * 0.6, 26, '40,48,62', 0.55);
    }
    finish(g, R, 0.6);
  },
  /** Asedio: torre de asedio y trebuchet al amanecer, flechas en el cielo. */
  asedio(g, R) {
    sky(g, [[0, '#1c2440'], [0.5, '#7a5a6a'], [0.8, '#f2b27a'], [1, '#c27a4a']]);
    sun(g, 360, 300, 44, '255,236,200', '255,170,110', ['#fff4dc', '#ffc58a']);
    g.strokeStyle = 'rgba(20, 16, 20, 0.6)';
    g.lineWidth = 1.4;
    g.beginPath();
    for (let i = 0; i < 40; i++) {
      const x = 80 + R() * 560;
      const y = 40 + R() * 160;
      g.moveTo(x, y);
      g.lineTo(x + 18, y - 6);
    }
    g.stroke();
    g.fillStyle = '#1a1214';
    g.beginPath();
    crenRect(g, 470, 260, 260, 190, 9);
    crenRect(g, 560, 200, 60, 250, 8);
    g.fill();
    fire(g, R, 590, 198, 22);
    g.fillStyle = '#120c0c';
    g.beginPath();
    g.moveTo(330, 440);
    g.lineTo(350, 210);
    g.lineTo(430, 210);
    g.lineTo(450, 440);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(120, 80, 60, 0.4)';
    g.lineWidth = 1.5;
    g.beginPath();
    for (let y = 230; y < 440; y += 22) {
      g.moveTo(340, y);
      g.lineTo(440, y);
    }
    g.stroke();
    g.fillStyle = '#120c0c';
    g.beginPath();
    crenRect(g, 346, 196, 88, 18, 6);
    g.moveTo(430, 214);
    g.lineTo(480, 262);
    g.lineTo(474, 268);
    g.lineTo(426, 224);
    g.fill();
    g.save();
    g.translate(150, 440);
    g.fillStyle = '#120c0c';
    g.beginPath();
    g.moveTo(-70, 0);
    g.lineTo(0, -120);
    g.lineTo(70, 0);
    g.lineTo(56, 0);
    g.lineTo(0, -100);
    g.lineTo(-56, 0);
    g.closePath();
    g.rect(-90, -8, 180, 8);
    g.fill();
    g.strokeStyle = '#120c0c';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(-60, -40);
    g.lineTo(110, -230);
    g.stroke();
    g.fillRect(-80, -62, 40, 36);
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(110, -230);
    g.lineTo(130, -190);
    g.stroke();
    g.restore();
    army(g, R, 446, 0, 330, '#0a0606', { gap: 11, scale: 0.9, flags: ['#b3202e', '#e9b955'] });
    finish(g, R);
  },
  /** Corona de hierro: hachas cruzadas tras una corona negra entre ascuas. */
  corona_hierro(g, R) {
    g.fillStyle = lg(g, 0, 0, 0, BH, [[0, '#14171c'], [0.5, '#262a32'], [1, '#08090c']]);
    g.fillRect(0, 0, BW, BH);
    for (let y = 0; y < BH; y += 90) {
      for (let x = (y / 90) % 2 ? -60 : 0; x < BW; x += 120) {
        g.fillStyle = lg(g, x, y, x + 120, y + 90, [[0, 'rgba(255,255,255,0.06)'], [1, 'rgba(0,0,0,0.25)']]);
        g.fillRect(x + 2, y + 2, 116, 86);
        g.fillStyle = 'rgba(160, 170, 185, 0.35)';
        for (const [rx, ry] of [[10, 10], [110, 10], [10, 80], [110, 80]]) {
          g.beginPath();
          g.arc(x + rx, y + ry, 3, 0, TAU);
          g.fill();
        }
      }
    }
    glow(g, 360, 300, 330, '255,70,30', 0.55);
    rays(g, 360, 230, 32, 420, '255,120,70', 0.12, 0.5);
    const axe = (ang) => {
      g.save();
      g.translate(360, 240);
      g.rotate(ang);
      g.fillStyle = lg(g, -5, 0, 5, 0, [[0, '#3a2412'], [0.5, '#7a5432'], [1, '#2a180a']]);
      g.fillRect(-5, -200, 10, 400);
      g.fillStyle = '#7a2a1a';
      for (let i = 0; i < 6; i++) g.fillRect(-6, 120 + i * 12, 12, 5);
      g.fillStyle = lg(g, -70, 0, 70, 0, [[0, '#59606c'], [0.3, '#d8dee8'], [0.5, '#8a929e'], [0.7, '#d8dee8'], [1, '#59606c']]);
      g.beginPath();
      g.moveTo(-8, -190);
      g.quadraticCurveTo(-40, -200, -72, -236);
      g.quadraticCurveTo(-90, -180, -72, -124);
      g.quadraticCurveTo(-40, -160, -8, -150);
      g.closePath();
      g.moveTo(8, -190);
      g.quadraticCurveTo(40, -200, 72, -236);
      g.quadraticCurveTo(90, -180, 72, -124);
      g.quadraticCurveTo(40, -160, 8, -150);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(20, 20, 24, 0.7)';
      g.lineWidth = 2;
      g.stroke();
      g.restore();
    };
    axe(-0.62);
    axe(0.62);
    glow(g, 360, 210, 120, '255,90,50', 0.45, true);
    crown(g, 360, 226, 1.25, ['#d0d4dc', '#6a7080', '#22262e'], ['#ff3a30', '#ff7a30', '#ff3a30']);
    embers(g, R, 200, 0, BW, 0, BH, '255,110,60');
    finish(g, R, 0.5);
  },
  /** Fénix: un ave de fuego con las alas abiertas sobre el campo de batalla. */
  fenix(g, R) {
    sky(g, [[0, '#1a0608'], [0.5, '#5a140a'], [1, '#2a0806']]);
    glow(g, 360, 210, 340, '255,140,40', 0.55);
    rays(g, 360, 210, 30, 420, '255,200,110', 0.14, 0.5);
    g.save();
    g.translate(360, 200);
    g.globalCompositeOperation = 'lighter';
    const feather = (ang, len, wid, a) => {
      g.save();
      g.rotate(ang);
      g.fillStyle = lg(g, 0, 0, len, 0, [[0, `rgba(255,250,200,${a})`], [0.35, `rgba(255,170,40,${a})`], [1, 'rgba(220,40,10,0)']]);
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(len * 0.5, -wid, len, -wid * 0.2);
      g.quadraticCurveTo(len * 0.55, wid * 0.4, 0, 0);
      g.fill();
      g.restore();
    };
    for (const side of [-1, 1]) {
      for (let i = 0; i < 11; i++) {
        const ang = side > 0 ? -0.3 - i * 0.09 : Math.PI + 0.3 + i * 0.09;
        feather(ang, 300 - i * 14, 34 - i, 0.85);
      }
      for (let i = 0; i < 8; i++) {
        const ang = side > 0 ? -0.02 - i * 0.12 : Math.PI + 0.02 + i * 0.12;
        feather(ang, 170 - i * 8, 26, 0.7);
      }
    }
    for (let i = 0; i < 7; i++) feather(Math.PI / 2 + (i - 3) * 0.1, 200 + (3 - Math.abs(i - 3)) * 24, 20, 0.75);
    g.restore();
    g.save();
    g.translate(360, 200);
    g.fillStyle = lg(g, 0, -80, 0, 60, [[0, '#fffbe0'], [0.5, '#ffd060'], [1, '#ff7a20']]);
    g.beginPath();
    g.ellipse(0, 6, 18, 46, 0, 0, TAU);
    g.moveTo(12, -40);
    g.arc(0, -52, 14, 0, TAU);
    g.moveTo(-8, -54);
    g.lineTo(-30, -46);
    g.lineTo(-10, -44);
    g.closePath();
    g.fill();
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(4, -62);
      g.quadraticCurveTo(14 + i * 6, -86 - i * 6, 26 + i * 10, -84 - i * 4);
      g.quadraticCurveTo(14 + i * 4, -74, 8, -58);
      g.fill();
    }
    g.fillStyle = '#5a0e04';
    g.beginPath();
    g.arc(-4, -55, 2.6, 0, TAU);
    g.fill();
    g.restore();
    glow(g, 360, 190, 110, '255,250,220', 0.45, true);
    army(g, R, 446, 0, BW, '#120403', { gap: 10, scale: 1, flags: ['#e9b955'] });
    embers(g, R, 200, 0, BW, 0, BH);
    finish(g, R);
  },
  /** Manada del norte: luna llena, un lobo aullando y pinos nevados. */
  lobo(g, R) {
    sky(g, [[0, '#040814'], [0.6, '#122040'], [1, '#1a2c4a']]);
    stars(g, R, 160, 300);
    moon(g, 330, 170, 92, '220,235,255');
    pines(g, R, 360, 0, BW, '#0d1830', 90, 150, 20);
    fog(g, 350, 40, '150,180,230', 0.3);
    g.fillStyle = '#05080f';
    g.beginPath();
    g.moveTo(400, BH);
    g.lineTo(450, 356);
    g.lineTo(520, 334);
    g.lineTo(640, 330);
    g.lineTo(700, 360);
    g.lineTo(730, BH);
    g.closePath();
    g.fill();
    g.save();
    g.translate(570, 336);
    g.scale(1.15, 1.15);
    g.lineJoin = 'round';
    g.beginPath();
    const W = [[-30, 0], [-31, -36], [-36, -64], [-40, -92], [-48, -112], [-64, -138], [-76, -150], [-72, -156], [-60, -146], [-74, -166], [-68, -170], [-52, -160], [-40, -166], [-34, -170], [-26, -192], [-18, -168], [-12, -158], [-6, -132], [14, -106], [40, -90], [58, -68], [64, -40], [62, -16], [80, -14], [102, -22], [110, -14], [96, -4], [70, 0], [10, 0], [6, -26], [-6, -30], [-12, 0]];
    W.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill();
    g.restore();
    pines(g, R, 450, 0, 380, '#050a16', 140, 220, 26);
    pennant(g, 110, 430, 160, 64, '#e8eef8', { pole: '#050a16' });
    pennant(g, 180, 440, 120, 50, '#7a1a20', { pole: '#050a16', phase: 1.5 });
    snow(g, R, 120, 0.6);
    finish(g, R);
  },
  /** Orden de caballeros: tapiz partido con un yelmo sobre espadas cruzadas. */
  orden(g, R) {
    g.fillStyle = lg(g, 0, 0, 0, BH, [[0, '#7a1020'], [1, '#3a0610']]);
    g.fillRect(0, 0, BW / 2, BH);
    g.fillStyle = lg(g, 0, 0, 0, BH, [[0, '#14306a'], [1, '#081638']]);
    g.fillRect(BW / 2, 0, BW / 2, BH);
    g.save();
    g.fillStyle = 'rgba(240, 196, 90, 0.16)';
    for (let y = 30; y < BH; y += 60) {
      for (let x = 30 + ((y / 60) % 2) * 30; x < BW; x += 60) {
        g.beginPath();
        g.moveTo(x, y - 10);
        g.lineTo(x + 7, y);
        g.lineTo(x, y + 10);
        g.lineTo(x - 7, y);
        g.closePath();
        g.fill();
      }
    }
    g.restore();
    folds(g, 10, 0.26);
    glow(g, 360, 215, 260, '255,215,130', 0.32);
    rays(g, 360, 215, 24, 360, '255,225,150', 0.14, 0.5);
    sword(g, 268, 352, 300, 0.6, ['#f4f7fb', '#7d8794'], '#d9a234');
    sword(g, 452, 352, 300, -0.6, ['#f4f7fb', '#7d8794'], '#d9a234');
    g.save();
    g.translate(360, 210);
    g.fillStyle = lg(g, 0, -90, 0, 20, [[0, '#ff4a4a'], [1, '#8e0f1f']]);
    g.beginPath();
    g.moveTo(0, -78);
    g.bezierCurveTo(30, -130, 90, -120, 110, -70);
    g.bezierCurveTo(80, -100, 40, -96, 18, -70);
    g.closePath();
    g.fill();
    g.fillStyle = lg(g, -46, 0, 46, 0, [[0, '#5a626e'], [0.35, '#e6ebf2'], [0.6, '#aab3bf'], [1, '#4a525e']]);
    g.beginPath();
    g.moveTo(-46, 64);
    g.lineTo(-48, -40);
    g.quadraticCurveTo(-46, -78, 0, -82);
    g.quadraticCurveTo(46, -78, 48, -40);
    g.lineTo(46, 64);
    g.quadraticCurveTo(0, 74, -46, 64);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(30, 34, 40, 0.8)';
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = '#d9a234';
    g.fillRect(-5, -80, 10, 144);
    g.fillRect(-48, -12, 96, 9);
    g.fillStyle = '#0a0c10';
    g.fillRect(-40, -26, 32, 8);
    g.fillRect(8, -26, 32, 8);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 3; j++) {
        g.beginPath();
        g.arc(-30 + j * 9, 16 + i * 10, 2.2, 0, TAU);
        g.arc(12 + j * 9, 16 + i * 10, 2.2, 0, TAU);
        g.fill();
      }
    }
    g.restore();
    wreath(g, 360, 215, 165, lg(g, 0, 60, 0, 380, [[0, '#fff2b8'], [0.5, '#e2a634'], [1, '#9a6614']]), '#a8741c');
    for (const [x, ph, col] of [[60, 0, '#b3202e'], [660, 2, '#1b4f9c']]) {
      g.strokeStyle = '#2a1a0a';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(x, BH);
      g.lineTo(x, 30);
      g.stroke();
      pennant(g, x, 150, 0, 70, col, { phase: ph });
    }
    goldTrim(g, 16);
    finish(g, R, 0.45);
  },
};

/** Ids que tienen escena (los demás usan la de noche). */
export const BANNER_SCENES = Object.keys(SCENES);

/** Pinta el estandarte `id` en `g` (lienzo de BW × BH). */
export function paintBanner(g, id) {
  const R = rng(hash(`est-${id}`));
  g.save();
  (SCENES[id] || SCENES.noche)(g, R);
  g.restore();
}
