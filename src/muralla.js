// Muralla del ayuntamiento en vector (fase 5). Antes era un anillo de
// casillas (2-4 píxeles) con almenas en damero y un borde naranja
// discontinuo que parecía otra frontera. Ahora:
//
//  - Desde doc-2.11 la muralla es un círculo a su radio (ringOutline, más
//    abajo): lo que sigue describe el contorno casilla a casilla, que queda
//    para las zonas sin radio.
//  - `wallOutline(zone, isLand)` saca, una vez por zona (la simulación la
//    recalcula de vez en cuando), el contorno de lo que hay dentro de las
//    murallas: las aristas de casilla que dan a las afueras o a tierra de
//    fuera (junto al mar la costa ya hace de borde), encadenadas en líneas y
//    suavizadas (Chaikin), con muestras cada cuarto de casilla, su dirección
//    y hacia dónde queda fuera. Solo lee la zona: no toca la simulación.
//  - `drawWall(ctx, outline, opts)` la dibuja a resolución de pantalla, con
//    el contexto ya en coordenadas de la zona (una unidad = una casilla): la
//    sombra, el muro grueso, almenas por fuera, torres repartidas, una
//    puerta y, según el nivel, empalizada de madera (0-2), piedra (3-5),
//    piedra con torres altas (6-8) o remates dorados y estandartes (9-12).

const STEP = 0.25; // separación de las muestras, en casillas

/**
 * Contorno de la muralla de una zona { n, m (2 = dentro), x0, y0 [, R, O] };
 * isLand(gx, gy). Con el radio de las murallas (`R`, y `O` el de las afueras:
 * la capital está en el centro de la ventana), la muralla es su círculo
 * (ringOutline); sin él, el borde de lo que hay dentro, casilla a casilla.
 */
export function wallOutline(z, isLand) {
  if (z.R > 0 && z.O >= z.R) return ringOutline(z, isLand);
  const { n, m } = z;
  const at = (x, y) => (x < 0 || y < 0 || x >= n || y >= n ? 0 : m[y * n + x]);
  const out = (x, y) => {
    const v = at(x, y);
    if (v === 1) return true;
    if (v === 2) return false;
    return isLand(z.x0 + x, z.y0 + y);
  };
  // Aristas entre esquinas de casilla (clave de punto: y * (n + 1) + x)
  const W = n + 1;
  const adj = new Map();
  const add = (a, b) => {
    (adj.get(a) || adj.set(a, []).get(a)).push(b);
    (adj.get(b) || adj.set(b, []).get(b)).push(a);
  };
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (m[y * n + x] !== 2) continue;
      if (out(x - 1, y)) add(y * W + x, (y + 1) * W + x);
      if (out(x + 1, y)) add(y * W + x + 1, (y + 1) * W + x + 1);
      if (out(x, y - 1)) add(y * W + x, y * W + x + 1);
      if (out(x, y + 1)) add((y + 1) * W + x, (y + 1) * W + x + 1);
    }
  }
  // Encadenar: cada arista se usa una vez
  const used = new Set();
  const ek = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const chains = [];
  for (const [start, list] of adj) {
    for (const first of list) {
      if (used.has(ek(start, first))) continue;
      used.add(ek(start, first));
      const pts = [start, first];
      // Hacia delante
      for (;;) {
        const last = pts[pts.length - 1];
        const next = (adj.get(last) || []).find((q) => !used.has(ek(last, q)));
        if (next === undefined) break;
        used.add(ek(last, next));
        pts.push(next);
      }
      // Y hacia atrás desde el principio (si no se cerró)
      if (pts[0] !== pts[pts.length - 1]) {
        for (;;) {
          const head = pts[0];
          const prev = (adj.get(head) || []).find((q) => !used.has(ek(head, q)));
          if (prev === undefined) break;
          used.add(ek(head, prev));
          pts.unshift(prev);
        }
      }
      chains.push(pts.map((k) => [k % W, Math.floor(k / W)]));
    }
  }
  const lines = [];
  let total = 0;
  for (const raw of chains) {
    if (raw.length < 3) continue;
    const closed = raw[0][0] === raw[raw.length - 1][0] && raw[0][1] === raw[raw.length - 1][1];
    let pts = simplify(closed ? raw.slice(0, -1) : raw, closed);
    pts = chaikin(chaikin(pts, closed), closed);
    const s = sample(pts, closed, m, n);
    if (s.len < 1) continue;
    total += s.len;
    lines.push({ closed, pts, samples: s.samples, len: s.len });
  }
  lines.sort((a, b) => b.len - a.len);
  // Torres repartidas por todo el contorno (más cuanto más largo) y la puerta
  // en la parte de abajo de la línea más larga
  const towers = [];
  const count = Math.max(3, Math.min(14, Math.round(total / 7)));
  for (const L of lines) {
    const k = Math.round((count * L.len) / Math.max(1, total));
    if (!k || L.len < 3) continue;
    const step = L.samples.length / k;
    for (let i = 0; i < k; i++) towers.push(L.samples[Math.floor((i + (L.closed ? 0 : 0.5)) * step) % L.samples.length]);
  }
  let gate = null;
  if (lines.length) {
    for (const s of lines[0].samples) if (!gate || s.y > gate.y) gate = s;
  }
  // (sin torre encima de la puerta)
  const clearOfGate = gate ? towers.filter((t) => Math.hypot(t.x - gate.x, t.y - gate.y) > 2.2) : towers;
  return { lines, towers: clearOfGate, gate, len: total };
}

/**
 * La muralla como círculo (doc-2.11): antes seguía el borde de tu tierra
 * dentro del radio, así que al nacer abrazaba todo el país y cambiaba de
 * forma a saltos mientras crecías. Ahora está siempre en su sitio, a `R`
 * casillas del ayuntamiento: hay tramo donde la tierra de justo dentro es
 * tuya (zona 2) y justo fuera hay tierra (tus afueras o la de otros). Donde
 * aún no has llegado, o donde te han abierto brecha, falta el tramo; junto
 * al mar la costa hace de borde. Los tramos son arcos del mismo círculo, con
 * muestras cada cuarto de casilla. `sig` cambia solo si cambia el dibujo.
 */
function ringOutline(z, isLand) {
  const { n, m, R, O } = z;
  const c = O + 0.5;
  const rad = R + 0.5;
  const K = Math.max(48, Math.ceil((2 * Math.PI * rad) / STEP));
  const at = (x, y) => (x < 0 || y < 0 || x >= n || y >= n ? 0 : m[y * n + x]);
  let on = new Uint8Array(K);
  let any = 0;
  for (let i = 0; i < K; i++) {
    const a = (i / K) * Math.PI * 2;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    // Una casilla hacia dentro del muro y casilla y media hacia fuera
    if (at(Math.floor(c + ux * (rad - 1.5)), Math.floor(c + uy * (rad - 1.5))) !== 2) continue;
    const ox = Math.floor(c + ux * (rad + 1));
    const oy = Math.floor(c + uy * (rad + 1));
    const v = at(ox, oy);
    if (v === 1 || (v === 0 && isLand(z.x0 + ox, z.y0 + oy))) {
      on[i] = 1;
      any++;
    }
  }
  if (!any) return { lines: [], towers: [], gate: null, len: 0, sig: `${R}|` };
  // Sin huecos de menos de casilla y media ni cabos sueltos de menos de tres
  if (any < K) {
    on = fillRuns(on, 0, Math.round(1.5 / STEP));
    on = fillRuns(on, 1, Math.round(3 / STEP));
  }
  // Tramos: [inicio, fin) dando la vuelta (el primero empieza tras un hueco)
  const runs = [];
  const full = !on.includes(0);
  if (full) runs.push([0, K]);
  else if (on.includes(1)) {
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
    const samples = [];
    for (let i = a0; i < a1 + (full ? 0 : 1); i++) {
      const a = (i / K) * Math.PI * 2;
      const ux = Math.cos(a);
      const uy = Math.sin(a);
      samples.push({ x: c + ux * rad, y: c + uy * rad, tx: -uy, ty: ux, nx: ux, ny: uy });
    }
    const len = ((a1 - a0) / K) * 2 * Math.PI * rad;
    total += len;
    lines.push({ closed: full, pts: samples.map((q) => [q.x, q.y]), samples, len });
  }
  lines.sort((a, b) => b.len - a.len);
  // Torres a trechos iguales (más cuanto más larga) y la puerta al sur
  const towers = [];
  const count = Math.max(3, Math.min(14, Math.round((2 * Math.PI * rad) / 9)));
  for (const L of lines) {
    const k = Math.round((count * L.len) / (2 * Math.PI * rad));
    if (!k || L.len < 3) continue;
    const step = L.samples.length / k;
    for (let i = 0; i < k; i++) towers.push(L.samples[Math.floor((i + (L.closed ? 0.5 : 0.5)) * step) % L.samples.length]);
  }
  let gate = null;
  for (const q of lines[0] ? lines[0].samples : []) if (!gate || q.y > gate.y) gate = q;
  // (la puerta solo si su tramo llega al sur: un portón en un cabo suelto no pinta nada)
  if (gate && gate.ny < 0.8) gate = null;
  const clear = gate ? towers.filter((t) => Math.hypot(t.x - gate.x, t.y - gate.y) > 2.2) : towers;
  return { lines, towers: clear, gate, len: total, ring: true, sig: `${R}|${runs.map(([a, b]) => `${a % K}-${b - a}`).join(',')}` };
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

/** Quita los puntos intermedios de los tramos rectos. */
function simplify(pts, closed) {
  const res = [];
  const N = pts.length;
  for (let i = 0; i < N; i++) {
    const a = pts[(i - 1 + N) % N];
    const b = pts[i];
    const c = pts[(i + 1) % N];
    if ((!closed && (i === 0 || i === N - 1)) || (b[0] - a[0]) * (c[1] - b[1]) !== (b[1] - a[1]) * (c[0] - b[0])) res.push(b);
  }
  return res;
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

/** Muestras cada STEP casillas: posición, dirección y normal hacia fuera de las murallas. */
function sample(pts, closed, m, n) {
  const samples = [];
  const N = pts.length;
  const segs = closed ? N : N - 1;
  let carry = 0;
  let len = 0;
  const inside = (x, y) => {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    return cx >= 0 && cy >= 0 && cx < n && cy < n && m[cy * n + cx] === 2;
  };
  for (let i = 0; i < segs; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % N];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) continue;
    const tx = dx / d;
    const ty = dy / d;
    let nx = -ty;
    let ny = tx;
    for (let t = carry; t < d; t += STEP) {
      const x = a[0] + tx * t;
      const y = a[1] + ty * t;
      // Hacia fuera: donde no hay casilla de dentro de las murallas
      const flip = inside(x + nx * 0.6, y + ny * 0.6) && !inside(x - nx * 0.6, y - ny * 0.6);
      samples.push({ x, y, tx, ty, nx: flip ? -nx : nx, ny: flip ? -ny : ny });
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
 * Dibuja la muralla. `ctx` ya está en coordenadas de la zona (1 = una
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
    for (const L of outline.lines) {
      for (let i = 0; i < L.samples.length; i += k) {
        const s = L.samples[i];
        const cx = s.x + s.nx * (W * 0.5 + sz * 0.35);
        const cy = s.y + s.ny * (W * 0.5 + sz * 0.35);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.transform(s.tx, s.ty, s.nx, s.ny, 0, 0);
        ctx.beginPath();
        ctx.rect(-sz * 0.5, -sz * 0.55, sz, sz * 1.1);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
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
    for (const L of outline.lines) {
      for (let i = 0; i < L.samples.length; i += k) {
        const s = L.samples[i];
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.transform(s.tx, s.ty, s.nx, s.ny, 0, 0);
        const half = W * 0.2;
        ctx.fillStyle = i % (2 * k) === 0 ? M.top : M.body;
        ctx.beginPath();
        ctx.moveTo(-half, -W * 0.55);
        ctx.lineTo(half, -W * 0.55);
        ctx.lineTo(half, W * 0.45);
        ctx.lineTo(0, W * 0.78);
        ctx.lineTo(-half, W * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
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
