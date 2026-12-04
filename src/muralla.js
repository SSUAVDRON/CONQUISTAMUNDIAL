// Muralla del ayuntamiento en vector. Historia: primero fue un anillo de
// casillas; después (fase 5) el contorno de la zona amurallada, que abrazaba
// la frontera del país recién nacido, tapaba el frente y se rehacía a saltos
// con cada recálculo; después (doc-2.11) un círculo perfecto que aparecía por
// arcos según ibas teniendo ese suelo. Ahora (5-dic-2026):
//
//  - `wallProfile(...)` dice, en cada dirección desde el ayuntamiento, hasta
//    dónde puede llegar la muralla: su silueta (un lazo irregular, nunca más
//    allá del radio de las murallas) o, si tu tierra se acaba antes, unas
//    casillas por dentro de tu frontera (así no tapa el frente ni la costa).
//    Suavizado alrededor: no hay picos ni escalones. Solo lee de quién es
//    cada casilla: no toca la simulación.
//  - El dibujo (render.js) lleva su propio perfil y lo acerca poco a poco al
//    objetivo: la muralla nace pegada al ayuntamiento y se ensancha con tu
//    territorio, sin saltos.
//  - `profileOutline(perfil, R)` saca de un perfil el trazado (líneas con
//    muestras cada cuarto de casilla, torres a ángulos fijos y la puerta al
//    sur) que pinta `drawWall`.
//  - `drawWall(ctx, outline, opts)` la dibuja a resolución de pantalla, con
//    el contexto centrado en el ayuntamiento (una unidad = una casilla): la
//    sombra, el muro grueso, almenas por fuera, torres repartidas, una
//    puerta y, según el nivel, empalizada de madera (0-2), piedra (3-5),
//    piedra con torres altas (6-8) o remates dorados y estandartes (9-12).

const STEP = 0.25; // separación de las muestras, en casillas
const TAU = Math.PI * 2;

/** Direcciones del perfil (una cada 2,8°). */
export const WALL_RAYS = 128;
/** Casillas que la muralla se queda por dentro de tu frontera: no tapa el frente ni la franja del borde. */
export const WALL_INSET = 3;
/** Por debajo de este radio no hay tramo (quedaría debajo del propio ayuntamiento). */
export const WALL_MIN = 2;

/**
 * Hasta dónde llega la muralla en cada dirección (en casillas desde el
 * centro de la casilla del ayuntamiento; 0 = sin tramo). `own(gx, gy)` dice
 * si la casilla es de su dueño; `R`, el radio de las murallas; `seed` (la
 * casilla de la capital) fija la silueta, igual en todas las pantallas.
 * Escribe en `out` (WALL_RAYS valores) y lo devuelve.
 */
export function wallProfile({ cx, cy, R, seed = 0, own }, out = new Float32Array(WALL_RAYS)) {
  const K = out.length;
  const top = R + 0.5;
  // Silueta: un lazo con tres ondas suaves, entre `top - amp` y `top`
  const amp = Math.min(0.12 * R, 2.5);
  let h = Math.imul((seed | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  const f1 = ((h & 1023) / 1024) * TAU;
  const f2 = (((h >>> 10) & 1023) / 1024) * TAU;
  const f3 = (((h >>> 20) & 1023) / 1024) * TAU;
  const far = top + WALL_INSET + 1;
  const raw = (wallProfile._a ??= new Float32Array(K));
  const tmp = (wallProfile._b ??= new Float32Array(K));
  for (let i = 0; i < K; i++) {
    const a = (i / K) * TAU;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const lim = top - amp * (0.5 + 0.5 * (0.5 * Math.sin(2 * a + f1) + 0.3 * Math.sin(3 * a + f2) + 0.2 * Math.sin(5 * a + f3)));
    // Tu tierra en esta dirección: hasta la primera casilla que no es tuya
    let d = 0.5;
    while (d <= far && own(Math.floor(cx + 0.5 + ux * d), Math.floor(cy + 0.5 + uy * d))) d += 0.5;
    raw[i] = d > far ? lim : Math.min(lim, d - 0.25 - WALL_INSET);
  }
  // Suavizado que nunca se sale: mínimo de ±3 direcciones y media de ±1 y ±2
  // (cada mínimo incluye a la propia dirección, así que la media no la supera)
  for (let i = 0; i < K; i++) {
    let m = raw[i];
    for (let k = 1; k <= 3; k++) m = Math.min(m, raw[(i + k) % K], raw[(i - k + K) % K]);
    tmp[i] = m;
  }
  for (let i = 0; i < K; i++) raw[i] = (tmp[(i - 1 + K) % K] + tmp[i] + tmp[(i + 1) % K]) / 3;
  for (let i = 0; i < K; i++) {
    const v = (raw[(i - 2 + K) % K] + raw[(i - 1 + K) % K] + raw[i] + raw[(i + 1) % K] + raw[(i + 2) % K]) / 5;
    out[i] = v >= WALL_MIN ? v : 0;
  }
  return out;
}

/**
 * Trazado de la muralla de un perfil (radios por dirección, ver wallProfile),
 * en casillas desde el centro del ayuntamiento: tramos donde el perfil llega
 * a WALL_MIN (sin cabos sueltos ni huecos de un par de direcciones), con
 * muestras cada cuarto de casilla y su normal hacia fuera; torres a ángulos
 * fijos (no se deslizan mientras la muralla crece; cuántas, según el radio
 * `R` de las murallas) y la puerta al sur.
 */
export function profileOutline(prof, R) {
  const K = prof.length;
  let on = new Uint8Array(K);
  let any = 0;
  for (let i = 0; i < K; i++) {
    if (prof[i] >= WALL_MIN) {
      on[i] = 1;
      any++;
    }
  }
  if (!any) return { lines: [], towers: [], gate: null, len: 0 };
  if (any < K) {
    on = fillRuns(on, 0, 3);
    on = fillRuns(on, 1, 6);
    if (!on.includes(1)) return { lines: [], towers: [], gate: null, len: 0 };
  }
  const rad = (i) => Math.max(WALL_MIN, prof[((i % K) + K) % K]);
  const point = (i) => {
    const a = (i / K) * TAU;
    const r = rad(i);
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  // Tramos: [inicio, fin) dando la vuelta (el primero empieza tras un hueco)
  const runs = [];
  const full = !on.includes(0);
  if (full) runs.push([0, K]);
  else {
    let start = 0;
    while (on[start] || !on[(start + 1) % K]) start++;
    for (let i = start + 1, from = -1; i <= start + K; i++) {
      const v = on[i % K];
      if (v && from < 0) from = i;
      if (!v && from >= 0) {
        runs.push([from, i]);
        from = -1;
      }
    }
  }
  const lines = [];
  let total = 0;
  for (const [a0, a1] of runs) {
    const raw = [];
    for (let i = a0; i < a1; i++) raw.push(point(i));
    const pts = chaikin(raw, full);
    const s = sample(pts, full);
    if (s.len < 1) continue;
    total += s.len;
    lines.push({ closed: full, pts, samples: s.samples, len: s.len });
  }
  lines.sort((a, b) => b.len - a.len);
  /** Muestra en la dirección `i`: sobre el muro, con su tangente y su normal hacia fuera. */
  const at = (i) => {
    const [x, y] = point(i);
    const [ax, ay] = point(i - 1);
    const [bx, by] = point(i + 1);
    const d = Math.hypot(bx - ax, by - ay) || 1;
    const tx = (bx - ax) / d;
    const ty = (by - ay) / d;
    return { x, y, tx, ty, nx: ty, ny: -tx };
  };
  // Torres: repartidas a ángulos fijos a los dos lados de la puerta (ninguna encima)
  const towers = [];
  const count = Math.max(3, Math.min(14, Math.round((TAU * (R + 0.5)) / 9)));
  for (let j = 0; j < count; j++) {
    const i = Math.round((0.25 + (j + 0.5) / count) * K) % K;
    if (on[i] && on[(i + 2) % K] && on[(i - 2 + K) % K]) towers.push(at(i));
  }
  // La puerta, al sur, si ahí hay muro de sobra a los dos lados
  const g = K / 4;
  let gate = null;
  if (on[g] && on[(g + 4) % K] && on[(g - 4 + K) % K]) gate = at(g);
  return { lines, towers, gate, len: total };
}

/** Borra, en un anillo de ceros y unos, las rachas del valor `v` de menos de `min` muestras. */
function fillRuns(on, v, min) {
  const K = on.length;
  if (!on.includes(v ? 0 : 1)) return on;
  const out = on.slice();
  let start = 0;
  while (on[start] === v) start++; // empieza fuera de una racha
  for (let i = start + 1, from = -1; i <= start + K; i++) {
    const is = on[i % K] === v;
    if (is && from < 0) from = i;
    if (!is && from >= 0) {
      if (i - from < min) for (let j = from; j < i; j++) out[j % K] = v ? 0 : 1;
      from = -1;
    }
  }
  return out;
}

/** Esquinas redondeadas (Chaikin): una pasada. */
function chaikin(pts, closed) {
  if (pts.length < 3) return pts;
  const res = closed ? [] : [pts[0]];
  const N = pts.length;
  const last = closed ? N : N - 1;
  for (let i = 0; i < last; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % N];
    res.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
  }
  if (!closed) res.push(pts[N - 1]);
  return res;
}

/** Muestras cada STEP casillas: posición, dirección y normal hacia fuera (lejos del ayuntamiento, que está en el origen). */
function sample(pts, closed) {
  const samples = [];
  const N = pts.length;
  const segs = closed ? N : N - 1;
  let carry = 0;
  let len = 0;
  for (let i = 0; i < segs; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % N];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) continue;
    const tx = dx / d;
    const ty = dy / d;
    for (let t = carry; t < d; t += STEP) {
      const x = a[0] + tx * t;
      const y = a[1] + ty * t;
      const flip = -ty * x + tx * y < 0;
      samples.push({ x, y, tx, ty, nx: flip ? ty : -ty, ny: flip ? -tx : tx });
    }
    // (la primera muestra del tramo siguiente sigue el paso)
    const steps = Math.max(0, Math.ceil((d - carry) / STEP));
    carry = carry + steps * STEP - d;
    len += d;
  }
  return { samples, len };
}

/** Material de la muralla según el nivel del ayuntamiento. */
export function wallMaterial(level) {
  if (level >= 9) return { id: 'oro', body: '#a7acb5', top: '#e1e4ea', dark: '#2f333b', merlons: true, towers: 1, tall: true, trim: '#ffcf4a', banners: true };
  if (level >= 6) return { id: 'piedra-alta', body: '#9499a2', top: '#cfd3d9', dark: '#30343c', merlons: true, towers: 1, tall: true };
  if (level >= 3) return { id: 'piedra', body: '#8a8f98', top: '#c2c6cd', dark: '#30343c', merlons: true, towers: 0.6, tall: false };
  return { id: 'madera', body: '#7a5532', top: '#b0814f', dark: '#33200f', merlons: false, towers: 0, tall: false, posts: true };
}

/**
 * Dibuja la muralla. `ctx` ya está centrado en el ayuntamiento (1 = una
 * casilla) y `scale` son los píxeles por casilla. opts: { level, scale,
 * thick (1-3, según el banco), empty (sin banco: más apagada), owner (color
 * [r,g,b] del dueño, para los estandartes) }.
 */
export function drawWall(ctx, outline, { level = 0, scale = 1, thick = 1, empty = false, owner = [200, 60, 50] } = {}) {
  if (!outline || !outline.lines.length) return;
  const M = wallMaterial(level);
  const u = 1 / scale; // un píxel, en casillas
  const w = Math.max(3.5, Math.min(18, scale * 1.25)) * (1 + 0.2 * (thick - 1)); // grosor del muro, en píxeles
  const W = w * u;
  const detail = w >= 4.5;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (empty) ctx.globalAlpha *= 0.62;
  const trace = (L) => {
    ctx.beginPath();
    ctx.moveTo(L.pts[0][0], L.pts[0][1]);
    for (let i = 1; i < L.pts.length; i++) ctx.lineTo(L.pts[i][0], L.pts[i][1]);
    if (L.closed) ctx.closePath();
  };
  // Sombra
  ctx.save();
  ctx.translate(0.9 * w * u * 0.6, 1.6 * u + W * 0.25);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.lineWidth = W + 3 * u;
  for (const L of outline.lines) {
    trace(L);
    ctx.stroke();
  }
  ctx.restore();
  // Almenas por fuera (piedra y oro): bloques a lo largo del filo exterior
  const every = (px) => Math.max(1, Math.round((px * u) / STEP));
  if (M.merlons && detail) {
    const sz = W * 0.55;
    const k = every(w * 1.3);
    ctx.fillStyle = M.body;
    ctx.strokeStyle = M.dark;
    ctx.lineWidth = 1.1 * u;
    // (todas en un solo trazo: una orden de relleno y otra de borde, no dos por almena)
    const hx = sz * 0.5;
    const hy = sz * 0.55;
    ctx.beginPath();
    for (const L of outline.lines) {
      for (let i = 0; i < L.samples.length; i += k) {
        const s = L.samples[i];
        const cx = s.x + s.nx * (W * 0.5 + sz * 0.35);
        const cy = s.y + s.ny * (W * 0.5 + sz * 0.35);
        ctx.moveTo(cx - s.tx * hx - s.nx * hy, cy - s.ty * hx - s.ny * hy);
        ctx.lineTo(cx + s.tx * hx - s.nx * hy, cy + s.ty * hx - s.ny * hy);
        ctx.lineTo(cx + s.tx * hx + s.nx * hy, cy + s.ty * hx + s.ny * hy);
        ctx.lineTo(cx - s.tx * hx + s.nx * hy, cy - s.ty * hx + s.ny * hy);
        ctx.closePath();
      }
    }
    ctx.fill();
    ctx.stroke();
  }
  // El muro: filo oscuro, cuerpo y, encima, la luz del adarve
  ctx.strokeStyle = M.dark;
  ctx.lineWidth = W + 2.2 * u;
  for (const L of outline.lines) {
    trace(L);
    ctx.stroke();
  }
  ctx.strokeStyle = M.body;
  ctx.lineWidth = W;
  for (const L of outline.lines) {
    trace(L);
    ctx.stroke();
  }
  if (detail) {
    ctx.strokeStyle = M.top;
    ctx.lineWidth = W * 0.34;
    ctx.globalAlpha *= 0.9;
    for (const L of outline.lines) {
      trace(L);
      ctx.stroke();
    }
    ctx.globalAlpha /= 0.9;
    // Sillares (piedra): juntas a lo largo del adarve
    if (!M.posts) {
      ctx.save();
      ctx.setLineDash([Math.max(3, w * 0.9) * u, 1.3 * u]);
      ctx.lineCap = 'butt';
      ctx.strokeStyle = 'rgba(40, 44, 52, 0.45)';
      ctx.lineWidth = W * 0.12;
      for (const L of outline.lines) {
        trace(L);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (M.trim) {
      ctx.strokeStyle = M.trim;
      ctx.lineWidth = Math.max(1.2, w * 0.14) * u;
      for (const L of outline.lines) {
        trace(L);
        ctx.stroke();
      }
    }
  }
  // Empalizada: troncos de través, apretados, con la punta hacia fuera
  if (M.posts && detail) {
    const k = every(w * 0.5);
    ctx.strokeStyle = M.dark;
    ctx.lineWidth = 0.9 * u;
    // (los claros en un trazo y los oscuros en otro: dos rellenos y dos bordes
    // para toda la empalizada, no dos órdenes por tronco: es lo que más pesaba)
    const half = W * 0.2;
    const post = (s) => {
      const p = (lx, ly) => [s.x + s.tx * lx + s.nx * ly, s.y + s.ty * lx + s.ny * ly];
      const [x0, y0] = p(-half, -W * 0.55);
      const [x1, y1] = p(half, -W * 0.55);
      const [x2, y2] = p(half, W * 0.45);
      const [x3, y3] = p(0, W * 0.78);
      const [x4, y4] = p(-half, W * 0.45);
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.lineTo(x4, y4);
      ctx.closePath();
    };
    for (let tone = 0; tone < 2; tone++) {
      ctx.fillStyle = tone === 0 ? M.top : M.body;
      ctx.beginPath();
      for (const L of outline.lines) for (let i = tone * k; i < L.samples.length; i += 2 * k) post(L.samples[i]);
      ctx.fill();
      ctx.stroke();
    }
  }
  // Torres
  if (M.towers > 0) {
    const n = Math.max(2, Math.round(outline.towers.length * M.towers));
    const pick = outline.towers.length <= n ? outline.towers : outline.towers.filter((_, i) => i % Math.ceil(outline.towers.length / n) === 0);
    const r = W * (M.tall ? 1.15 : 0.92);
    pick.forEach((s, i) => {
      // Sombra
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.arc(s.x + r * 0.35, s.y + r * 0.45, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = M.body;
      ctx.strokeStyle = M.dark;
      ctx.lineWidth = 1.4 * u;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (!detail) return;
      // Almenas de la torre (un anillo de dientes) y su tejado o adarve
      ctx.save();
      ctx.setLineDash([r * 0.42, r * 0.36]);
      ctx.lineCap = 'butt';
      ctx.strokeStyle = M.top;
      ctx.lineWidth = r * 0.34;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = M.tall ? (M.trim ? '#7a1f1a' : '#3c4a63') : M.dark;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r * (M.tall ? 0.5 : 0.36), 0, Math.PI * 2);
      ctx.fill();
      if (M.trim) {
        ctx.strokeStyle = M.trim;
        ctx.lineWidth = Math.max(1, r * 0.12 / u) * u;
        ctx.stroke();
      }
      // Estandartes del dueño en una torre de cada dos (oro)
      if (M.banners && i % 2 === 0) {
        const h = r * 1.5;
        ctx.strokeStyle = '#e9edf4';
        ctx.lineWidth = 1.2 * u;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x, s.y - h);
        ctx.stroke();
        ctx.fillStyle = `rgb(${owner[0]}, ${owner[1]}, ${owner[2]})`;
        ctx.strokeStyle = M.dark;
        ctx.lineWidth = 0.9 * u;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - h);
        ctx.lineTo(s.x + h * 0.62, s.y - h * 0.82);
        ctx.lineTo(s.x, s.y - h * 0.62);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    });
  }
  // La puerta: un arco oscuro con su portón, de través en el muro
  const g = outline.gate;
  if (g && detail) {
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.transform(g.tx, g.ty, g.nx, g.ny, 0, 0);
    const gw = W * 1.25;
    const gh = W * 1.2;
    ctx.fillStyle = M.dark;
    ctx.fillRect(-gw * 0.5 - 1.2 * u, -gh * 0.5 - 1.2 * u, gw + 2.4 * u, gh + 2.4 * u);
    ctx.fillStyle = M.posts ? '#4a2f16' : '#5a3a1c';
    ctx.fillRect(-gw * 0.5, -gh * 0.5, gw, gh);
    ctx.strokeStyle = M.trim || '#c9a25a';
    ctx.lineWidth = Math.max(1, w * 0.1) * u;
    ctx.beginPath();
    ctx.moveTo(0, -gh * 0.5);
    ctx.lineTo(0, gh * 0.5);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
