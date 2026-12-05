// Resumen de partida: graba cómo va la partida (sin tocar la simulación, así
// que no afecta al multijugador) y lo dibuja al acabar.
//
// - Cada 2 s: porcentaje de tierra de las 8 primeras naciones y el tuyo, y tus
//   tropas, tu oro, tus casillas y tu puesto.
// - Momentos clave: lo importante de los avisos de la partida (eliminaciones,
//   alianzas y traiciones, capitales, bombas, derrota y victoria).
// - Repetición: una foto reducida del mapa de dueños cada 6 s (como mucho
//   150; al llenarse se descarta una de cada dos y se espacian el doble).
import { CONFIG, TICK_MS } from './config.js';

export const SAMPLE_TICKS = 20;
export const SNAP_TICKS = 60;
export const MAX_SNAPS = 150;
const MAX_MOMENTS = 60;
const SNAP_W = 320;
/** Valor de una casilla de agua en las fotos. */
export const WATER = 0xffff;

/** Segundos de partida (desde que acaba el despliegue) en el tick `tick`. */
export function gameSeconds(tick) {
  return (Math.max(0, tick - CONFIG.spawnTicks) * TICK_MS) / 1000;
}

/**
 * Puesto final de `p` entre las naciones (sin colonias): el ganador (o la
 * alianza ganadora) primero; los que siguen en pie, por territorio; los
 * eliminados, por cuánto aguantaron. Devuelve { place, of }.
 */
export function placement(game, p) {
  const nations = game.players.filter((x) => x && !x.weak);
  const winners = game.winningAlliance ? game.winningAlliance : game.winner ? [game.winner] : [];
  const rank = (x) => [
    winners.includes(x) ? 1 : 0,
    x.alive ? 1 : 0,
    x.alive ? x.tiles : x.eliminatedTick ?? 0,
  ];
  const better = (a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    for (let i = 0; i < 3; i++) if (ra[i] !== rb[i]) return ra[i] > rb[i];
    return false;
  };
  let place = 1;
  for (const x of nations) if (x !== p && better(x, p)) place++;
  return { place, of: nations.length };
}

/**
 * El puesto en el que te retiras si te rindes (o sales) ahora: detrás de
 * todas las naciones que siguen en pie y delante de las ya eliminadas, como
 * si te eliminaran en este momento. Así rendirse siendo segundo por casillas
 * no te deja segundo: sigue siendo tu puesto de eliminado.
 */
export function withdrawPlace(game, p) {
  const nations = game.players.filter((x) => x && !x.weak);
  let place = 1;
  for (const x of nations) if (x !== p && x.alive) place++;
  return { place, of: nations.length };
}

/**
 * Tu puesto para el HUD (la clasificación y la barra de arriba): el mismo
 * que el informe final y sobre el mismo total (todas las naciones de la
 * partida, también las eliminadas). Durante el despliegue, ninguno (antes
 * salía «91.º / 90»: tú aún sin casillas y el total, de las que las tenían).
 */
export function hudRank(game, p) {
  if (!p || (game.phase !== 'playing' && game.phase !== 'ended')) return null;
  return placement(game, p);
}

/**
 * Clasificación final de las naciones (sin colonias), con el mismo orden y
 * los mismos puestos que `placement`: quien gana (o la alianza que gana),
 * primero; después, las que siguen en pie, por territorio; y las eliminadas,
 * de la que más aguantó a la que menos. Las empatadas comparten puesto.
 * [{ id, name, color, flag, human, level, place, alive, winner, share,
 *    maxShare, out (segundo en que cayó, o null), kills }]
 */
export function finalStandings(game) {
  const land = Math.max(1, game.map.landCount);
  const winners = game.winningAlliance ? game.winningAlliance : game.winner ? [game.winner] : [];
  const key = (x) => [winners.includes(x) ? 1 : 0, x.alive ? 1 : 0, x.alive ? x.tiles : x.eliminatedTick ?? 0];
  const cmp = (a, b) => {
    const ka = key(a);
    const kb = key(b);
    for (let i = 0; i < 3; i++) if (ka[i] !== kb[i]) return kb[i] - ka[i];
    return 0;
  };
  const nations = game.players.filter((x) => x && !x.weak).sort((a, b) => cmp(a, b) || a.id - b.id);
  let place = 0;
  return nations.map((x, i) => {
    if (!i || cmp(nations[i - 1], x) !== 0) place = i + 1;
    return {
      id: x.id,
      name: x.name,
      color: x.color,
      flag: x.flag || '',
      human: !!x.isHuman,
      level: x.level || 0,
      place,
      alive: !!x.alive,
      winner: winners.includes(x),
      share: x.tiles / land,
      maxShare: (x.maxTilesReached || 0) / land,
      out: x.alive ? null : gameSeconds(x.eliminatedTick ?? 0),
      kills: x.stats ? x.stats.kills : 0,
    };
  });
}

/**
 * Las filas de la clasificación que se enseñan sin desplegarla: las `top`
 * primeras y las `around` de cada lado de la tuya (con `null` donde se salta
 * un tramo), y al menos `min` filas. Si caben todas, todas.
 */
export function standingsWindow(rows, meId, top = 5, around = 2, min = 0) {
  const mine = rows.findIndex((r) => r.id === meId);
  const keep = new Set();
  for (let i = 0; i < Math.min(top, rows.length); i++) keep.add(i);
  if (mine >= 0) for (let i = Math.max(0, mine - around); i <= Math.min(rows.length - 1, mine + around); i++) keep.add(i);
  // Si quedan pocas (vas entre las primeras), se sigue por arriba hasta `min`
  for (let i = top; i < rows.length && keep.size < min; i++) keep.add(i);
  // Un hueco de una sola fila no se salta (ocuparía lo mismo que el salto)
  for (let i = 1; i < rows.length - 1; i++) if (!keep.has(i) && keep.has(i - 1) && keep.has(i + 1)) keep.add(i);
  const out = [];
  let last = -1;
  for (const i of [...keep].sort((a, b) => a - b)) {
    if (i > last + 1) out.push(null);
    out.push(rows[i]);
    last = i;
  }
  if (last < rows.length - 1 && last >= 0) out.push(null);
  return out;
}

/**
 * Tus cifras de la partida para la pantalla final: territorio (final y
 * máximo), oro ganado (por origen) y gastado, tropas máximas, mejor puesto y
 * lo que hiciste (eliminaciones, edificios, desembarcos, alianzas…).
 */
export function playerSummary(game, human, rec = null) {
  const land = Math.max(1, game.map.landCount);
  const inc = human.income || {};
  let earned = 0;
  let mainSource = '';
  let mainGold = 0;
  for (const [k, v] of Object.entries(inc)) {
    if (!(v > 0)) continue;
    earned += v;
    if (v > mainGold) {
      mainGold = v;
      mainSource = k;
    }
  }
  const st = human.stats || {};
  let peakTroops = Math.max(0, human.troops || 0);
  let bestRank = null;
  if (rec) {
    for (const s of rec.samples) {
      if (s.me[1] > peakTroops) peakTroops = s.me[1];
      if (s.me[4] && (bestRank == null || s.me[4] < bestRank)) bestRank = s.me[4];
    }
  }
  return {
    share: human.tiles / land,
    maxShare: (human.maxTilesReached || 0) / land,
    earned,
    mainSource,
    spent: ((human.spent && human.spent.buildings) || 0) + ((human.spent && human.spent.research) || 0),
    loot: inc.loot || 0,
    peakTroops,
    bestRank,
    kills: st.kills || 0,
    nations: st.nations || 0,
    colonies: st.colonies || 0,
    built: st.built || 0,
    landings: st.landings || 0,
    alliances: st.alliances || 0,
    betrayals: human.betrayals || 0,
    missiles: st.missiles || 0,
    sunk: st.sunk || 0,
    points: st.points || 0,
    disputes: st.disputes || 0,
    capitals: st.capitals || 0,
    maxCities: st.maxCities || 0,
    maxFactories: st.maxFactories || 0,
  };
}

/**
 * ¿Te importa un aviso sobre los países `ids`? (C4) Sí si eres tú o un
 * aliado, si es tu vecino o si está entre los tres primeros; si no, el aviso
 * va solo al historial de la campana.
 */
export function eventRelevant(game, human, ids) {
  if (!game || !human) return true;
  if (ids.some((id) => id === human.id || human.allies.has(id))) return true;
  if (human.alive) {
    const nbs = game.neighborSummaryView ? game.neighborSummaryView(human).counts : null;
    if (nbs && ids.some((id) => nbs.has(id))) return true;
  }
  const top = game.players.filter((p) => p && p.alive && !p.weak).sort((a, b) => b.tiles - a.tiles).slice(0, 3);
  return ids.some((id) => top.some((p) => p.id === id));
}

/**
 * Qué aviso de la partida es un momento clave para `human` (o null):
 * { icon, text, tone } con tone 'bien', 'mal' o ''.
 */
export function momentOf(evt, game, human) {
  if (!evt || evt.feedback || evt.kind === 'request') return null;
  const text = String(evt.text || '');
  if (evt.loot) return { icon: '🏆', text: text.replace(/^🏆\s*/, ''), tone: 'bien' };
  if (text === 'Has sido derrotado') return { icon: '💀', text: 'Has sido derrotado', tone: 'mal' };
  if (text === '🏳️ Te has rendido') return { icon: '🏳️', text: 'Te rendiste', tone: 'mal' };
  if (/^¡Victoria|vas en cabeza: victoria/.test(text)) return { icon: '🏁', text: text.replace(/^¡Victoria!\s*/, 'Victoria: '), tone: 'bien' };
  if (/domina el mundo|va en cabeza$/.test(text) && evt.kind === 'danger') return { icon: '🏁', text, tone: 'mal' };
  if (evt.sfx === 'alliance') return { icon: text.startsWith('📜') ? '📜' : text.startsWith('🕊') ? '🕊' : '🤝', text: text.replace(/^[🤝📜🕊]\s*/u, ''), tone: 'bien' };
  if (evt.sfx === 'betray' || /^Has roto (la alianza|el pacto)/.test(text)) return { icon: '💔', text: text.replace(/^💔\s*/u, ''), tone: evt.sfx === 'betray' ? 'mal' : '' };
  // (doc-2.16) Puntos en disputa: solo es un momento tuyo el que cobras (que se abra una ronda no lo es)
  if (text.startsWith('🎯')) return evt.kind === 'good' ? { icon: '🎯', text: text.replace(/^🎯\s*/u, ''), tone: 'bien' } : null;
  if (evt.point !== undefined) return { icon: '⭐', text: text.replace(/^⭐\s*/u, ''), tone: evt.kind === 'good' ? 'bien' : 'mal' };
  if (/^🚀|^💥/u.test(text)) return { icon: text.startsWith('💥') ? '💥' : '🚀', text: text.replace(/^[🚀💥]\s*/u, ''), tone: evt.kind === 'danger' ? 'mal' : evt.kind === 'good' ? 'bien' : '' };
  if (evt.sfx === 'war' && /te ataca/.test(text)) return { icon: '⚔', text: text.replace(/^⚔\s*/u, ''), tone: 'mal', key: `ataque:${text.split(' te ataca')[0]}` };
  if (text === '¡Comienza la conquista!') return { icon: '🚩', text: 'Empieza la partida', tone: '' };
  return null;
}

export class Grabador {
  constructor(game, human) {
    this.game = game;
    this.human = human;
    this.land = Math.max(1, game.map.landCount);
    /** [{ t, me: [pct, tropas, oro, casillas, puesto (0 si ya no estás)], top: { id: pct } }] */
    this.samples = [];
    /** id → { name, color } de las naciones que han salido entre las 8 primeras */
    this.names = new Map();
    this.moments = [];
    this.snaps = [];
    this.snapEvery = SNAP_TICKS;
    this.nextSample = 0;
    this.nextSnap = 0;
    this._keys = new Set();
    const m = game.map;
    this.sw = Math.min(SNAP_W, m.width);
    this.sh = Math.max(1, Math.round((this.sw * m.height) / m.width));
    // Qué casilla del mapa representa cada píxel de la foto
    this._pick = new Int32Array(this.sw * this.sh);
    for (let y = 0; y < this.sh; y++) {
      const ty = Math.min(m.height - 1, Math.floor(((y + 0.5) * m.height) / this.sh));
      for (let x = 0; x < this.sw; x++) this._pick[y * this.sw + x] = ty * m.width + Math.min(m.width - 1, Math.floor(((x + 0.5) * m.width) / this.sw));
    }
  }

  /** Llamar tras cada paso de la simulación (cuesta poco: muestrea cada 2 s). */
  update() {
    const g = this.game;
    if (g.phase === 'spawn') return;
    if (g.ticks >= this.nextSample) {
      this._sample();
      this.nextSample = g.ticks + SAMPLE_TICKS;
    }
    if (g.ticks >= this.nextSnap) {
      this._snap();
      this.nextSnap = g.ticks + this.snapEvery;
    }
  }

  /** Último muestreo y última foto (al acabar o al abandonar). */
  finish() {
    const g = this.game;
    const last = this.samples[this.samples.length - 1];
    if (!last || last.t < gameSeconds(g.ticks)) this._sample();
    const lastSnap = this.snaps[this.snaps.length - 1];
    if (!lastSnap || lastSnap.t < gameSeconds(g.ticks)) this._snap();
  }

  /** Aviso de la partida: se queda si es un momento clave. */
  onEvent(evt) {
    if (this.moments.length >= MAX_MOMENTS) return;
    const m = momentOf(evt, this.game, this.human);
    if (!m) return;
    // Cada nación que te ataca sale una vez (la primera)
    if (m.key) {
      if (this._keys.has(m.key)) return;
      this._keys.add(m.key);
    }
    this.moments.push({ t: gameSeconds(evt.tick ?? this.game.ticks), icon: m.icon, text: m.text, tone: m.tone });
  }

  _sample() {
    const g = this.game;
    const h = this.human;
    const top = {};
    const alive = [];
    for (const p of g.players) if (p && p.alive && !p.weak && p.tiles > 0) alive.push(p);
    alive.sort((a, b) => b.tiles - a.tiles);
    for (const p of alive.slice(0, 8)) {
      top[p.id] = p.tiles / this.land;
      if (!this.names.has(p.id)) this.names.set(p.id, { name: p.name, color: p.color });
    }
    if (!this.names.has(h.id)) this.names.set(h.id, { name: h.name, color: h.color });
    // Tu puesto entre las naciones que siguen en pie. Con empates, el del
    // medio (al empezar todas tienen lo mismo: no eres 1.ª ni última)
    let rank = 0;
    if (h.alive && h.tiles > 0) {
      let ties = 0;
      rank = 1;
      for (const p of alive) {
        if (p === h) continue;
        if (p.tiles > h.tiles) rank++;
        else if (p.tiles === h.tiles) ties++;
      }
      rank += ties >> 1;
    }
    this.samples.push({ t: gameSeconds(g.ticks), me: [h.tiles / this.land, Math.max(0, h.troops), Math.max(0, h.gold), h.tiles, rank], top });
  }

  _snap() {
    const g = this.game;
    const owner = g.owner;
    const terrain = g.map.terrain;
    const pick = this._pick;
    const data = new Uint16Array(pick.length);
    for (let i = 0; i < pick.length; i++) {
      const t = pick[i];
      data[i] = terrain[t] === 0 ? WATER : owner[t];
    }
    this.snaps.push({ t: gameSeconds(g.ticks), data });
    if (this.snaps.length > MAX_SNAPS) {
      // Una de cada dos de las que ya había; las siguientes, el doble de espaciadas
      this.snaps = this.snaps.filter((_, i) => i % 2 === 0 || i === this.snaps.length - 1);
      this.snapEvery *= 2;
    }
  }

  /** Colores [r, g, b] de cada dueño que sale en las fotos. */
  palette() {
    const pal = new Map();
    for (const p of this.game.players) if (p) pal.set(p.id, p.color);
    return pal;
  }
}

/** Tu territorio a lo largo de la partida en `n` puntos (enteros de 0 a 1000), para el historial. */
export function compactCurve(samples, n = 30) {
  if (!samples.length) return [];
  const out = [];
  for (let i = 0; i < n; i++) {
    const k = Math.round((i * (samples.length - 1)) / Math.max(1, n - 1));
    out.push(Math.round(samples[k].me[0] * 1000));
  }
  return out;
}

/**
 * Series de territorio para la gráfica: tú y las `k` naciones que más tierra
 * llegaron a tener. [{ id, name, color, me, points: [[t, pct]] }]
 */
export function territorySeries(rec, k = 6) {
  const best = new Map();
  for (const s of rec.samples) for (const [id, v] of Object.entries(s.top)) best.set(Number(id), Math.max(best.get(Number(id)) || 0, v));
  best.delete(rec.human.id);
  const ids = [...best.entries()].sort((a, b) => b[1] - a[1]).slice(0, k).map(([id]) => id);
  const series = ids.map((id) => ({ id, ...rec.names.get(id), me: false, points: rec.samples.map((s) => [s.t, s.top[id] ?? null]) }));
  series.push({ id: rec.human.id, ...rec.names.get(rec.human.id), me: true, points: rec.samples.map((s) => [s.t, s.me[0]]) });
  return series;
}

// ----------------------------------------------------------------- dibujo

const css = (c, a = 1) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
/** Segundos como «m:ss». */
export function mmss(s) {
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

/** Prepara un lienzo a su tamaño en pantalla y a la densidad de la pantalla. */
function fit(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(200, canvas.clientWidth || 600);
  const h = Math.max(120, canvas.clientHeight || 220);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

/** Un paso «redondo» (1, 2, 2,5 o 5 por una potencia de 10) que no baje de `raw`. */
function niceStep(raw) {
  if (!(raw > 0)) return 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const k = raw / pow;
  return (k <= 1 ? 1 : k <= 2 ? 2 : k <= 2.5 ? 2.5 : k <= 5 ? 5 : 10) * pow;
}

/** Cada cuántos segundos va una marca del eje del tiempo para que salgan como mucho `n`. */
function timeStep(span, n) {
  for (const s of [5, 10, 15, 30, 60, 120, 180, 300, 600, 900, 1800, 3600]) if (span / s <= n) return s;
  return 7200;
}

/**
 * Menos puntos para dibujar: como mucho `max`, cada uno la media de su tramo
 * (los huecos, `null`, se conservan si el tramo entero lo es).
 */
function thin(points, max) {
  if (points.length <= max) return points;
  const out = [];
  const step = points.length / max;
  for (let i = 0; i < max; i++) {
    const a = Math.floor(i * step);
    const b = Math.max(a + 1, Math.floor((i + 1) * step));
    let t = 0;
    let v = 0;
    let n = 0;
    for (let j = a; j < b && j < points.length; j++) {
      if (points[j][1] == null) continue;
      t += points[j][0];
      v += points[j][1];
      n++;
    }
    out.push(n ? [t / n, v / n] : [points[a][0], null]);
  }
  // El último punto, tal cual (donde acaba la partida)
  const last = points[points.length - 1];
  if (last[1] != null) out[out.length - 1] = last;
  return out;
}

/**
 * Traza `pts` ([[x, y]], en píxeles) como una curva suave que no se pasa de
 * los puntos (interpolación cúbica monótona). `move`: empezar con moveTo.
 */
function smoothPath(ctx, pts, move = true) {
  const n = pts.length;
  if (!n) return;
  if (move) ctx.moveTo(pts[0][0], pts[0][1]);
  else ctx.lineTo(pts[0][0], pts[0][1]);
  if (n < 3) {
    for (let i = 1; i < n; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    return;
  }
  const d = new Array(n - 1);
  const m = new Array(n);
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0];
    d[i] = dx > 0 ? (pts[i + 1][1] - pts[i][1]) / dx : 0;
  }
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const k = a * a + b * b;
    if (k > 9) {
      const q = 3 / Math.sqrt(k);
      m[i] = q * a * d[i];
      m[i + 1] = q * b * d[i];
    }
  }
  for (let i = 0; i < n - 1; i++) {
    const dx = (pts[i + 1][0] - pts[i][0]) / 3;
    ctx.bezierCurveTo(pts[i][0] + dx, pts[i][1] + m[i] * dx, pts[i + 1][0] - dx, pts[i + 1][1] - m[i + 1] * dx, pts[i + 1][0], pts[i + 1][1]);
  }
}

/**
 * Gráfica de líneas con el estilo del juego: curvas suaves, tu línea con
 * brillo y relleno, y un punto donde acaba cada una. `series`: [{ color,
 * points: [[t, v]], me, stroke }]. Opciones:
 * - `format(v, max)` / `xFormat(t)`: textos de los ejes; `max`: tope vertical.
 * - `fitX` / `fitY`: ejes ajustados a los valores (no desde 0).
 * - `fill` (false: sin relleno) y `fillColor`.
 * - `invert`: el 1 arriba (para los puestos; valores enteros).
 * - `progress` (0 a 1): cuánto de la gráfica se ve, de izquierda a derecha
 *   (para animarla al aparecer).
 * - `hoverT`: instante que se señala (línea vertical y un punto en cada serie).
 * - `peak`: marca el máximo de tu línea con su valor.
 * Devuelve la geometría: { tMin, tMax, left, right, tAt(xPx) }.
 */
export function drawChart(canvas, series, opts = {}) {
  const { ctx, w, h } = fit(canvas);
  const pad = { l: 46, r: 14, t: 14, b: 24 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const inv = !!opts.invert;
  let tMax = 1;
  let tMin = opts.fitX ? Infinity : 0;
  let vMax = opts.max || 0;
  let vMin = opts.fitY || inv ? Infinity : 0;
  for (const s of series) {
    for (const [t, v] of s.points) {
      if (t > tMax) tMax = t;
      if (opts.fitX && t < tMin) tMin = t;
      if (!opts.max && v != null && v > vMax) vMax = v;
      if ((opts.fitY || inv) && v != null && v < vMin) vMin = v;
    }
  }
  if (!Number.isFinite(tMin) || tMin >= tMax) tMin = 0;
  let ticks;
  if (inv) {
    // Puestos: del mejor posible (1) al peor que hubo, en marcas enteras
    vMin = 1;
    vMax = Math.max(2, Math.ceil(vMax));
    const set = new Set();
    for (let i = 0; i <= 4; i++) set.add(Math.round(vMin + ((vMax - vMin) * i) / 4));
    ticks = [...set];
  } else if (opts.fitY) {
    // Eje ajustado a los valores (con margen), para que se vean las subidas y bajadas
    if (!Number.isFinite(vMin)) vMin = 0;
    const span = Math.max(20, vMax - vMin);
    vMin = Math.max(0, vMin - span * 0.15);
    vMax = vMin + span * 1.3;
    ticks = [0, 1, 2, 3, 4].map((i) => vMin + (vMax - vMin) * (i / 4));
  } else if (opts.max) {
    vMax *= 1.08;
    ticks = [0, 1, 2, 3, 4].map((i) => (vMax / 1.08) * (i / 4));
  } else {
    // Marcas en cifras redondas (0, 0,5 %, 1 %…; 0, 5k, 10k…)
    if (!(vMax > 0)) vMax = 1;
    const step = niceStep(vMax / 4);
    const n = Math.max(1, Math.ceil(vMax / step - 1e-9));
    ticks = [];
    for (let i = 0; i <= n; i++) ticks.push(step * i);
    vMax = Math.max(step * n, vMax * 1.04);
  }
  const X = (t) => pad.l + ((t - tMin) / (tMax - tMin)) * pw;
  const Y = inv ? (v) => pad.t + ((v - vMin) / (vMax - vMin)) * ph : (v) => pad.t + ph - ((v - vMin) / (vMax - vMin)) * ph;
  const base = pad.t + ph;
  ctx.clearRect(0, 0, w, h);

  // Rejilla y ejes
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(150, 164, 190, 0.9)';
  ctx.lineWidth = 1;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const v of ticks) {
    const y = Math.round(Y(v)) + 0.5;
    const onBase = Math.abs(y - base) < 1.5;
    ctx.strokeStyle = onBase ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.06)';
    ctx.setLineDash(onBase ? [] : [3, 5]);
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(w - pad.r, y);
    ctx.stroke();
    ctx.fillText(opts.format ? opts.format(v, vMax) : String(Math.round(v)), pad.l - 8, y);
  }
  ctx.setLineDash([]);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const steps = Math.min(6, Math.max(2, Math.floor(pw / 90)));
  if (opts.xFormat || opts.fitX) {
    for (let i = 0; i <= steps; i++) {
      const t = tMin + ((tMax - tMin) * i) / steps;
      ctx.textAlign = i === 0 ? 'left' : i === steps ? 'right' : 'center';
      ctx.fillText(opts.xFormat ? opts.xFormat(t) : mmss(t), X(t), h - pad.b + 7);
    }
  } else {
    // El tiempo, en marcas redondas (cada 30 s, cada minuto…) y el final
    const every = timeStep(tMax - tMin, steps);
    const endX = X(tMax);
    for (let t = tMin; t < tMax - every * 0.45; t += every) {
      ctx.textAlign = t === tMin ? 'left' : 'center';
      ctx.fillText(mmss(t), X(t), h - pad.b + 7);
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(233, 238, 247, 0.92)';
    ctx.fillText(mmss(tMax), endX, h - pad.b + 7);
    ctx.fillStyle = 'rgba(150, 164, 190, 0.9)';
  }

  // Cada serie, en tramos sin huecos y con menos puntos que píxeles
  const maxPts = Math.max(24, Math.floor(pw / 3));
  const runsOf = (s) => {
    const runs = [];
    let run = [];
    for (const [t, v] of thin(s.points, maxPts)) {
      if (v == null) {
        if (run.length) runs.push(run);
        run = [];
      } else run.push([X(t), Y(v)]);
    }
    if (run.length) runs.push(run);
    return runs;
  };
  const progress = opts.progress == null ? 1 : Math.max(0, Math.min(1, opts.progress));
  ctx.save();
  if (progress < 1) {
    ctx.beginPath();
    ctx.rect(0, 0, pad.l + pw * progress + 1, h);
    ctx.clip();
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const me = series.find((s) => s.me);
  const meRuns = me ? runsOf(me) : [];
  const accent = (me && me.stroke) || '#ffe9b8';

  // Relleno suave bajo tu línea
  if (me && opts.fill !== false) {
    const grad = ctx.createLinearGradient(0, pad.t, 0, base);
    const fc = opts.fillColor || 'rgba(255, 214, 120, 0.3)';
    grad.addColorStop(0, fc);
    grad.addColorStop(1, fc.replace(/,\s*[\d.]+\)$/, ', 0)'));
    ctx.fillStyle = grad;
    for (const run of meRuns) {
      if (run.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(run[0][0], base);
      smoothPath(ctx, run, false);
      ctx.lineTo(run[run.length - 1][0], base);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Las demás líneas, debajo de la tuya
  const ends = [];
  for (const s of series) {
    if (s.me) continue;
    const runs = runsOf(s);
    ctx.beginPath();
    for (const run of runs) smoothPath(ctx, run);
    ctx.strokeStyle = 'rgba(6, 10, 20, 0.5)';
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.strokeStyle = css(s.color, 0.95);
    ctx.lineWidth = 1.8;
    ctx.stroke();
    const lastRun = runs[runs.length - 1];
    if (lastRun) ends.push({ p: lastRun[lastRun.length - 1], color: css(s.color, 1), me: false });
  }
  // La tuya: borde oscuro, brillo y color
  if (me) {
    ctx.beginPath();
    for (const run of meRuns) smoothPath(ctx, run);
    ctx.strokeStyle = 'rgba(4, 8, 16, 0.6)';
    ctx.lineWidth = 5.5;
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = opts.glow || me.stroke || 'rgba(255, 214, 120, 0.7)';
    ctx.shadowBlur = 12;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.restore();
    const lastRun = meRuns[meRuns.length - 1];
    if (lastRun) ends.push({ p: lastRun[lastRun.length - 1], color: accent, me: true });
  }
  ctx.restore();

  // Donde acaba cada línea (con la gráfica ya entera)
  if (progress >= 1) {
    for (const e of ends) {
      ctx.beginPath();
      ctx.arc(e.p[0], e.p[1], e.me ? 4.2 : 2.8, 0, Math.PI * 2);
      ctx.fillStyle = e.me ? '#ffffff' : e.color;
      ctx.fill();
      ctx.lineWidth = e.me ? 2 : 1.2;
      ctx.strokeStyle = e.me ? e.color : 'rgba(6, 10, 20, 0.7)';
      ctx.stroke();
      if (e.me) {
        ctx.beginPath();
        ctx.arc(e.p[0], e.p[1], 8, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 233, 184, 0.28)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    // Tu máximo, con su valor
    if (me && opts.peak) {
      let best = null;
      for (const [t, v] of me.points) if (v != null && (!best || (inv ? v < best[1] : v > best[1]))) best = [t, v];
      if (best && (inv || best[1] > 0)) {
        const x = X(best[0]);
        const y = Y(best[1]);
        const label = `${opts.peakLabel || 'máx.'} ${opts.format ? opts.format(best[1], vMax) : Math.round(best[1])}`;
        ctx.font = '700 11px system-ui, sans-serif';
        const tw = ctx.measureText(label).width + 12;
        const bx = Math.max(pad.l + 2, Math.min(w - pad.r - tw - 2, x - tw / 2));
        const above = y - 26 > 2;
        const by = above ? y - 26 : y + 10;
        ctx.fillStyle = 'rgba(8, 13, 24, 0.86)';
        ctx.strokeStyle = 'rgba(255, 227, 161, 0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(bx, by, tw, 18, 9);
        else ctx.rect(bx, by, tw, 18);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffe3a1';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, bx + tw / 2, by + 9.5);
        ctx.beginPath();
        ctx.moveTo(x, above ? y - 7 : y + 9);
        ctx.lineTo(x, above ? y - 3 : y + 4);
        ctx.strokeStyle = 'rgba(255, 227, 161, 0.7)';
        ctx.stroke();
      }
    }
  }

  // Instante señalado: línea vertical y un punto en cada serie
  if (opts.hoverT != null && progress >= 1) {
    const ht = Math.max(tMin, Math.min(tMax, opts.hoverT));
    const x = Math.round(X(ht)) + 0.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(x, pad.t);
    ctx.lineTo(x, base);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const s of series) {
      let near = null;
      for (const p of s.points) if (p[1] != null && (!near || Math.abs(p[0] - ht) < Math.abs(near[0] - ht))) near = p;
      if (!near || Math.abs(near[0] - ht) > (tMax - tMin) / 20 + 2.1) continue;
      ctx.beginPath();
      ctx.arc(X(near[0]), Y(near[1]), s.me ? 4.5 : 3.4, 0, Math.PI * 2);
      ctx.fillStyle = s.me ? '#ffffff' : css(s.color, 1);
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(6, 10, 20, 0.85)';
      ctx.stroke();
    }
  }
  return { tMin, tMax, left: pad.l, right: w - pad.r, tAt: (px) => tMin + (Math.max(pad.l, Math.min(w - pad.r, px)) - pad.l) / pw * (tMax - tMin) };
}

/** Mini gráfica (para el historial): `curve` de 0 a 1000. */
export function drawSparkline(canvas, curve, color = '#ffe3a1') {
  const { ctx, w, h } = fit(canvas);
  ctx.clearRect(0, 0, w, h);
  if (!curve || curve.length < 2) return;
  const max = Math.max(1, ...curve);
  ctx.beginPath();
  curve.forEach((v, i) => {
    const x = (i / (curve.length - 1)) * (w - 2) + 1;
    const y = h - 1 - (v / max) * (h - 3);
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  });
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Pinta la foto `snap` del mapa en `ctx` (a su tamaño: rec.sw × rec.sh). */
export function drawSnap(ctx, rec, snap, palette, meId) {
  const img = ctx.createImageData(rec.sw, rec.sh);
  const px = img.data;
  const data = snap.data;
  for (let i = 0; i < data.length; i++) {
    const o = data[i];
    let r;
    let g;
    let b;
    if (o === WATER) {
      r = 22;
      g = 54;
      b = 95;
    } else if (!o) {
      r = 104;
      g = 122;
      b = 92;
    } else {
      const c = palette.get(o) || [200, 200, 200];
      // Tu nación, un poco más viva para encontrarla
      const k = o === meId ? 1 : 0.86;
      r = c[0] * k;
      g = c[1] * k;
      b = c[2] * k;
    }
    const j = i * 4;
    px[j] = r;
    px[j + 1] = g;
    px[j + 2] = b;
    px[j + 3] = 255;
  }
  // Tu frontera en blanco
  const W = rec.sw;
  for (let i = 0; i < data.length; i++) {
    if (data[i] !== meId) continue;
    const x = i % W;
    if ((x > 0 && data[i - 1] !== meId) || (x < W - 1 && data[i + 1] !== meId) || (i >= W && data[i - W] !== meId) || (i + W < data.length && data[i + W] !== meId)) {
      const j = i * 4;
      px[j] = 255;
      px[j + 1] = 255;
      px[j + 2] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

