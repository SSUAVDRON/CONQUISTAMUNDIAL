// Portada del inicio: nuestro mapa del mundo como si hubiera una partida en
// marcha. Naciones con su color y su bandera, capitales, puntos
// estratégicos, flechas de ataque que avanzan, explosiones en los frentes y
// buques patrullando. Cada vista (un recorte del mundo) se pinta una vez y se
// guarda; encima, una animación suave (30 fps como mucho y solo mientras se
// ve el inicio). Con setCrop pasa a otra región con un fundido (la de la
// partida pública que se ve en la portada).
import { paintMapPreview } from './terreno.js';
import { drawFlag, drawPointIcon, flagReady } from './icons.js';
import { drawWarship } from './barcos.js';

function hslRgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

/**
 * Recorte del mapa del mundo (`data`, con sus latitudes) que enseña una
 * región (`bounds`: { lon, lat } en grados) en un lienzo de W×H, colocada en
 * la parte que se ve (`spot`: fracciones del lienzo; lo de abajo lo tapa el
 * texto y lo de arriba a la izquierda, la diagonal). Nunca sale del mapa: si
 * la región es más alta que el mundo (el mundo entero), se acerca.
 */
export function regionCrop(data, bounds, W, H, spot = { x0: 0.18, x1: 0.94, y0: 0.06, y1: 0.52 }) {
  if (!data?.lat || !bounds) return null;
  const miller = (deg) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * ((deg * Math.PI) / 180)));
  const top = miller(data.lat[1]);
  const bottom = miller(data.lat[0]);
  const fx = (lon) => ((lon + 180) / 360) * data.w;
  const fy = (lat) => ((top - miller(Math.max(data.lat[0], Math.min(data.lat[1], lat)))) / (top - bottom)) * data.h;
  const rx0 = fx(bounds.lon[0]);
  const rx1 = fx(bounds.lon[1]);
  const ry0 = fy(bounds.lat[1]);
  const ry1 = fy(bounds.lat[0]);
  // Píxeles del lienzo por casilla: el mapa de la partida entero en la parte que se ve
  const k = Math.min(((spot.x1 - spot.x0) * W) / (rx1 - rx0), ((spot.y1 - spot.y0) * H) / (ry1 - ry0));
  const cw = W / k;
  const ch = H / k;
  let x0 = (rx0 + rx1) / 2 - ((spot.x0 + spot.x1) / 2) * cw;
  let y0 = (ry0 + ry1) / 2 - ((spot.y0 + spot.y1) / 2) * ch;
  // Sin salir del mundo si cabe (si no, como el mundo entero en un hueco alto, lo que sobra es mar)
  if (cw <= data.w) x0 = Math.max(0, Math.min(data.w - cw, x0));
  if (ch <= data.h) y0 = Math.max(0, Math.min(data.h - ch, y0));
  return {
    x0: x0 / data.w,
    x1: (x0 + cw) / data.w,
    y0: y0 / data.h,
    // La zona de juego: el mapa de la partida (lo de alrededor sale más oscuro)
    area: { x0: rx0 / data.w, x1: rx1 / data.w, y0: ry0 / data.h, y1: ry1 / data.h },
  };
}

/**
 * La zona de juego sobre el mapa: fuera, un velo oscuro; el borde, una línea
 * dorada fina con esquinas más marcadas (como un mapa de operaciones).
 */
function paintArea(ctx, W, H, [ax0, ay0, ax1, ay1]) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 8, 19, 0.58)';
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.rect(ax0, ay0, ax1 - ax0, ay1 - ay0);
  ctx.fill('evenodd');
  ctx.shadowColor = 'rgba(255, 200, 100, 0.75)';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = 'rgba(255, 221, 140, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ax0 + 0.75, ay0 + 0.75, ax1 - ax0 - 1.5, ay1 - ay0 - 1.5);
  // Esquinas
  const c = Math.min(18, (ax1 - ax0) / 5, (ay1 - ay0) / 5);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(255, 226, 150, 1)';
  ctx.beginPath();
  for (const [x, y, dx, dy] of [[ax0, ay0, 1, 1], [ax1, ay0, -1, 1], [ax0, ay1, 1, -1], [ax1, ay1, -1, -1]]) {
    const px = x + dx * 1.5;
    const py = y + dy * 1.5;
    ctx.moveTo(px, py + dy * c);
    ctx.lineTo(px, py);
    ctx.lineTo(px + dx * c, py);
  }
  ctx.stroke();
  ctx.restore();
}

/** Radio de los buques de la portada (px del lienzo). */
const SHIP_R = 13;

export class CoverArt {
  /**
   * `data`: mapa real decodificado ({ w, h, terrain, relief, countries }).
   * `crop`: recorte en fracciones del mapa ({ x0, x1, y0 }); `labelFrom` y
   * `labelTo`: entre qué fracciones del ancho y `labelMaxY`: hasta qué
   * fracción del alto se rotulan países y se animan frentes (lo demás queda
   * tapado); `labelAvoid`: rectángulo ({ x0, x1, y0, y1 }, fracciones) sin
   * rótulos (lo tapa otra cosa); `ships`: dónde buscar mar para los buques.
   */
  constructor(canvas, data, { crop = null, ships = null, ...labels } = {}) {
    this.canvas = canvas;
    this.data = data;
    this._labelOpts(labels);
    this.shipSpots = ships || [[0.5, 0.75], [0.86, 0.85], [0.58, 0.3]];
    this.raf = 0;
    this.last = 0;
    this.views = new Map(); // recorte → vista ya pintada (las últimas)
    this.fade = null; // { from: lienzo, t0 } mientras se funde con la anterior
    this.crop = crop || { x0: 0.235, x1: 0.67, y0: 0.13 };
    this.view = this._viewFor(this.crop);
  }

  _labelOpts({ labelFrom = 0.44, labelTo = 1, labelMaxY = 1, labelAvoid = null } = {}) {
    this.labelFrom = labelFrom;
    this.labelTo = labelTo;
    this.labelMaxY = labelMaxY;
    this.labelAvoid = labelAvoid;
  }

  /**
   * Otro tamaño de lienzo (la portada cambia de forma entre el ordenador y el
   * móvil): se olvidan las vistas pintadas y se pinta la del recorte dado.
   */
  resize(W, H, crop, labels) {
    if (W === this.canvas.width && H === this.canvas.height) return false;
    if (labels) this._labelOpts(labels);
    this.canvas.width = W;
    this.canvas.height = H;
    this.views.clear();
    this.fade = null;
    if (crop) this.crop = crop;
    this.view = this._viewFor(this.crop);
    if (!this.raf) this.draw(1.2);
    return true;
  }

  _key(crop) {
    const a = crop.area;
    return `${crop.x0.toFixed(4)}|${crop.x1.toFixed(4)}|${crop.y0.toFixed(4)}${a ? `|${a.x0.toFixed(3)},${a.y0.toFixed(3)},${a.x1.toFixed(3)},${a.y1.toFixed(3)}` : ''}`;
  }

  /** La vista de un recorte (de las guardadas o pintándola ahora). */
  _viewFor(crop) {
    const key = this._key(crop);
    let v = this.views.get(key);
    if (v) {
      this.views.delete(key);
      this.views.set(key, v);
      return v;
    }
    v = this._build(crop);
    this.views.set(key, v);
    // Se guardan las 4 últimas (cada una, dos lienzos del tamaño de la portada)
    while (this.views.size > 4) this.views.delete(this.views.keys().next().value);
    return v;
  }

  /** Pinta ya la vista de un recorte, sin enseñarla (para que el cambio luego sea instantáneo). */
  prepare(crop) {
    if (crop) this._viewFor(crop);
  }

  /** Pasa a otro recorte con un fundido de la imagen anterior. */
  setCrop(crop) {
    if (!crop || this._key(crop) === this._key(this.crop)) return;
    const view = this._viewFor(crop);
    if (!this._still() && this.raf) {
      const from = document.createElement('canvas');
      from.width = this.canvas.width;
      from.height = this.canvas.height;
      from.getContext('2d').drawImage(this.canvas, 0, 0);
      this.fade = { from, t0: performance.now() };
    }
    this.crop = crop;
    this.view = view;
    if (!this.raf) this.draw(1.2);
  }

  _build(crop) {
    const { canvas, data } = this;
    const W = canvas.width;
    const H = canvas.height;
    // De la costa de América a Oriente Próximo: Europa y el Mediterráneo, a la derecha
    const x0 = Math.round(data.w * crop.x0);
    const x1 = Math.round(data.w * crop.x1);
    const cropW = x1 - x0;
    const cropH = Math.round((cropW * H) / W);
    const y0 = Math.round(data.h * crop.y0);
    const base = document.createElement('canvas');
    base.width = W;
    base.height = H;
    const ctx = base.getContext('2d');
    const k = W / cropW;
    // Lo que cae fuera del mapa del mundo (el mundo entero en un hueco alto) es mar abierto
    const ix0 = Math.max(0, x0);
    const iy0 = Math.max(0, y0);
    const ix1 = Math.min(data.w, x1);
    const iy1 = Math.min(data.h, y0 + cropH);
    if (ix0 > x0 || iy0 > y0 || ix1 < x1 || iy1 < y0 + cropH) {
      ctx.fillStyle = 'rgb(14, 37, 78)';
      ctx.fillRect(0, 0, W, H);
      const part = document.createElement('canvas');
      part.width = Math.max(1, Math.round((ix1 - ix0) * k));
      part.height = Math.max(1, Math.round((iy1 - iy0) * k));
      paintMapPreview(part, data, [ix0, iy0, ix1, iy1]);
      ctx.drawImage(part, Math.round((ix0 - x0) * k), Math.round((iy0 - y0) * k));
    } else paintMapPreview(base, data, [x0, y0, x1, y0 + cropH]);
    const toScreen = (tile) => [((tile % data.w) - x0 + 0.5) * k, (Math.floor(tile / data.w) - y0 + 0.5) * k];
    // Países a la vista (o cerca): territorio de cada uno por cercanía a su centro (pesando su tamaño)
    const nations = [];
    data.countries.forEach(([name, tile, area, iso], i) => {
      const [x, y] = toScreen(tile);
      if (x < -W * 0.3 || y < -H * 0.5 || x > W * 1.3 || y > H * 1.5) return;
      const hue = (i * 137.508 + 20) % 360;
      nations.push({ name, iso, x, y, area, w: (area / Math.PI) * k * k * 0.7, c: hslRgb(hue, 0.28, 0.68), e: hslRgb(hue, 0.28, 0.4) });
    });
    const img = ctx.getImageData(0, 0, W, H);
    const d = img.data;
    const owner = new Int16Array(W * H).fill(-1);
    const maxD2 = (110 * k) ** 2;
    const land = new Uint8Array(W * H);
    for (let py = 0; py < H; py++) {
      const ty = Math.floor(y0 + (py + 0.5) / k);
      if (ty < 0 || ty >= data.h) continue;
      for (let px = 0; px < W; px++) {
        const tx = Math.floor(x0 + (px + 0.5) / k);
        if (tx < 0 || tx >= data.w) continue;
        const tr = data.terrain[ty * data.w + tx];
        if (tr === 0) continue;
        land[py * W + px] = tr;
        let best = -1;
        let bestV = Infinity;
        let bestD2 = 0;
        for (let n = 0; n < nations.length; n++) {
          const q = nations[n];
          const d2 = (q.x - px) ** 2 + (q.y - py) ** 2;
          const v = d2 - q.w;
          if (v < bestV) {
            bestV = v;
            best = n;
            bestD2 = d2;
          }
        }
        if (best >= 0 && bestD2 < maxD2 + nations[best].w) owner[py * W + px] = best;
      }
    }
    for (let i = 0; i < W * H; i++) {
      const o = owner[i];
      if (o < 0) continue;
      const x = i % W;
      const edge = (x > 0 && owner[i - 1] !== o) || (x < W - 1 && owner[i + 1] !== o) || (i >= W && owner[i - W] !== o) || (i < W * (H - 1) && owner[i + W] !== o);
      const [r, g, b] = edge ? nations[o].e : nations[o].c;
      // Como en la partida: relleno apagado y semitransparente, frontera opaca
      const a = edge ? 1 : 0.5;
      const p = i * 4;
      d[p] = d[p] + (r - d[p]) * a;
      d[p + 1] = d[p + 1] + (g - d[p + 1]) * a;
      d[p + 2] = d[p + 2] + (b - d[p + 2]) * a;
    }
    ctx.putImageData(img, 0, 0);

    // La zona de juego (el mapa de la partida): lo de fuera, más oscuro, y ella con un marco
    const A = crop.area ? [(crop.area.x0 * data.w - x0) * k, (crop.area.y0 * data.h - y0) * k, (crop.area.x1 * data.w - x0) * k, (crop.area.y1 * data.h - y0) * k] : null;
    if (A) paintArea(ctx, W, H, A);
    const inA = (x, y, m = 0) => !A || (x > A[0] + m && x < A[2] - m && y > A[1] + m && y < A[3] - m);

    // Lo que se anima, en la parte que no tapa el texto (y dentro de la zona de juego)
    const yMax = Math.min(H - 16, H * this.labelMaxY);
    const visible = nations.filter((n) => n.x > W * this.labelFrom && n.x < Math.min(W - 20, W * this.labelTo) && n.y > 20 && n.y < yMax && inA(n.x, n.y, 8)).sort((a, b) => b.area - a.area);
    // Rótulos sin pisarse: de mayor a menor, se salta el que choca con uno ya puesto
    const meas = document.createElement('canvas').getContext('2d');
    meas.font = '600 15px system-ui, sans-serif';
    const boxes = [];
    const labels = [];
    for (const n of visible) {
      if (labels.length >= 8) break;
      const w = meas.measureText(n.name).width + (n.iso ? 26 : 0) + 8;
      const box = [n.x - w / 2, n.y - 12, n.x + w / 2, n.y + 30];
      if (box[0] < 4 || box[2] > W - 4) continue;
      if (A && (box[0] < A[0] + 2 || box[2] > A[2] - 2)) continue;
      const av = this.labelAvoid;
      if (av && box[0] < av.x1 * W && box[2] > av.x0 * W && box[1] < av.y1 * H && box[3] > av.y0 * H) continue;
      if (boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
      boxes.push(box);
      labels.push(n);
    }
    // Frentes: parejas de vecinos cercanos entre los más grandes
    const fronts = [];
    const used = new Set();
    for (const a of visible.slice(0, 14)) {
      if (fronts.length >= 4) break;
      let best = null;
      let bd = Infinity;
      for (const b of visible) {
        if (b === a || used.has(b)) continue;
        const dd = Math.hypot(a.x - b.x, a.y - b.y);
        if (dd > 55 && dd < 190 && dd < bd) {
          bd = dd;
          best = b;
        }
      }
      if (best && !used.has(a)) {
        fronts.push({ from: a, to: best, hostile: fronts.length % 2 === 0 });
        used.add(a);
        used.add(best);
      }
    }
    // Puntos estratégicos: un paso en las montañas, un puerto clave en la costa y un núcleo industrial
    // (sin zona de juego, en la mitad derecha; con ella, repartidos por la zona)
    const ax = (f) => (A ? A[0] + (A[2] - A[0]) * f : W * (0.5 + f / 2));
    const pick = (test) => {
      for (let y = Math.max(30, A ? Math.round(A[1]) + 16 : 0); y < Math.min(yMax, A ? A[3] : H) - 14; y += 7) {
        for (let x = Math.round(ax(0.08)); x < Math.min(W, A ? A[2] : W) - 30; x += 9) if (test(x, y)) return [x, y];
      }
      return null;
    };
    const coast = (x, y) => land[y * W + x] && (!land[y * W + x - 4] || !land[y * W + x + 4] || !land[(y - 4) * W + x] || !land[(y + 4) * W + x]);
    const points = [
      ['paso', pick((x, y) => land[y * W + x] === 3 && x > ax(0.24))],
      ['puerto', pick((x, y) => x > ax(0.44) && coast(x, y))],
      ['industria', labels[2] ? [labels[2].x + 26, labels[2].y + 18] : null],
    ].filter((p) => p[1]);
    // Buques: en el mar, en zonas despejadas
    const sea = (x, y) => x > 0 && y > 0 && x < W && y < H && inA(x, y, 16) && !land[(y | 0) * W + (x | 0)];
    const ships = [];
    for (const [fx, fy] of this.shipSpots) {
      let sx = A ? A[0] + (A[2] - A[0]) * fx : W * fx;
      let sy = A ? A[1] + (Math.min(A[3], yMax) - A[1]) * fy : H * fy;
      for (let r = 0; r < 60 && !(sea(sx, sy) && sea(sx + 14, sy) && sea(sx - 14, sy)); r += 3) {
        sx += 3;
        sy -= 1;
      }
      if (sea(sx, sy)) ships.push({ x: sx, y: sy, phase: ships.length * 2.1 });
    }
    return { base, labels, fronts, points, ships, over: null, overFlags: false };
  }

  /** ¿Animaciones apagadas? (Ajustes o el sistema; se mira en cada fotograma, la consulta del sistema se guarda) */
  _still() {
    this._reduce ??= window.matchMedia?.('(prefers-reduced-motion: reduce)') || { matches: false };
    return document.body.classList.contains('sin-animaciones') || this._reduce.matches;
  }

  start() {
    if (this.raf) return;
    const loop = (now) => {
      if (this._still()) {
        // Se apagaron las animaciones: una imagen fija y se para
        this.raf = 0;
        this.draw(1.2);
        return;
      }
      this.raf = requestAnimationFrame(loop);
      if (now - this.last < 33) return;
      this.last = now;
      this.draw(now / 1000);
    };
    if (this._still()) this.draw(1.2);
    else this.raf = requestAnimationFrame(loop);
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  draw(t) {
    const ctx = this.canvas.getContext('2d');
    const v = this.view;
    // Al cambiar de región: la nueva se acerca un poco mientras se funde la anterior
    let p = 1;
    if (this.fade) {
      p = Math.min(1, (performance.now() - this.fade.t0) / 900);
      if (p < 1) {
        const e = 1 - (1 - p) ** 3;
        const z = 1.06 - 0.06 * e;
        const cx = this.canvas.width / 2;
        const cy = this.canvas.height * 0.35;
        ctx.save();
        ctx.setTransform(z, 0, 0, z, cx - cx * z, cy - cy * z);
      }
    }
    ctx.drawImage(v.base, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Flechas de ataque que avanzan (rojas y verdes) y su explosión en el frente
    for (const f of v.fronts) {
      const { from: a, to: b } = f;
      const mx = (a.x + b.x) / 2 - (b.y - a.y) * 0.25;
      const my = (a.y + b.y) / 2 + (b.x - a.x) * 0.25;
      const col = f.hostile ? '255, 95, 95' : '95, 211, 141';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.lineWidth = 11;
      ctx.strokeStyle = `rgba(${col}, 0.2)`;
      ctx.stroke();
      ctx.setLineDash([14, 10]);
      ctx.lineDashOffset = -t * 40;
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = `rgba(${col}, 0.95)`;
      ctx.stroke();
      ctx.setLineDash([]);
      // Punta de flecha
      const ang = Math.atan2(b.y - my, b.x - mx);
      ctx.beginPath();
      ctx.moveTo(b.x + Math.cos(ang) * 11, b.y + Math.sin(ang) * 11);
      ctx.lineTo(b.x + Math.cos(ang + 2.5) * 14, b.y + Math.sin(ang + 2.5) * 14);
      ctx.lineTo(b.x + Math.cos(ang - 2.5) * 14, b.y + Math.sin(ang - 2.5) * 14);
      ctx.closePath();
      ctx.fillStyle = `rgba(${col}, 0.95)`;
      ctx.fill();
      // Explosión latiendo un poco antes de la punta
      const ex = b.x - Math.cos(ang) * 16;
      const ey = b.y - Math.sin(ang) * 16;
      const pulse = 0.5 + 0.5 * Math.sin(t * 3 + a.x);
      const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, 14 + pulse * 14);
      g.addColorStop(0, 'rgba(255, 240, 190, 0.9)');
      g.addColorStop(0.4, 'rgba(255, 150, 60, 0.55)');
      g.addColorStop(1, 'rgba(255, 90, 30, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(ex - 30, ey - 30, 60, 60);
      for (let s = 0; s < 5; s++) {
        const k = (t * 1.6 + s / 5) % 1;
        const sa = s * 1.26 + a.y;
        ctx.fillStyle = `rgba(255, 220, 140, ${1 - k})`;
        ctx.beginPath();
        ctx.arc(ex + Math.cos(sa) * k * 22, ey + Math.sin(sa) * k * 22 - k * 8, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Buques de guerra patrullando (de su sprite ya dibujado, girado con su rumbo)
    const base = ctx.getTransform();
    for (const s of v.ships) {
      const a = t * 0.35 + s.phase;
      const x = s.x + Math.cos(a) * 10;
      const y = s.y + Math.sin(a) * 4;
      const sp = this._shipSprite(s.phase > 2 ? '#e0483f' : '#2f7dff');
      const ang = a + Math.PI / 2;
      ctx.save();
      ctx.translate(x + SHIP_R * 0.08, y + SHIP_R * 0.14);
      ctx.rotate(ang);
      ctx.drawImage(sp.shadow, -sp.half, -sp.half);
      ctx.setTransform(base);
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.drawImage(sp.ship, -sp.half, -sp.half);
      ctx.restore();
    }
    // Lo fijo (puntos estratégicos, banderas, nombres y capitales), ya pintado encima
    if (!v.over || (!v.overFlags && flagReady())) this._paintOver(v);
    ctx.drawImage(v.over, 0, 0);
    if (this.fade) {
      if (p < 1) {
        ctx.restore();
        ctx.globalAlpha = 1 - p;
        ctx.drawImage(this.fade.from, 0, 0);
        ctx.globalAlpha = 1;
      } else this.fade = null;
    }
  }

  /**
   * La capa de encima, que no cambia: puntos estratégicos, rótulos de las
   * naciones (con su bandera en cuanto están cargadas) y sus capitales. Antes
   * se dibujaba todo en cada fotograma (banderas incluidas) y era lo que más
   * pesaba de la portada.
   */
  _paintOver(v) {
    const over = v.over || document.createElement('canvas');
    over.width = this.canvas.width;
    over.height = this.canvas.height;
    const ctx = over.getContext('2d');
    for (const [kind, [x, y]] of v.points) drawPointIcon(ctx, kind, x, y, 22);
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    v.overFlags = flagReady();
    for (const n of v.labels) {
      const flag = v.overFlags && n.iso;
      const tw = ctx.measureText(n.name).width;
      const x = n.x - (tw + (flag ? 26 : 0)) / 2;
      if (flag) drawFlag(ctx, n.iso, x + 10, n.y, 13);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.strokeText(n.name, x + (flag ? 24 : 0), n.y);
      ctx.fillStyle = 'rgba(48, 48, 48, 0.95)';
      ctx.fillText(n.name, x + (flag ? 24 : 0), n.y);
    }
    for (const n of v.labels.slice(0, 5)) {
      drawPointIcon(ctx, 'capital', n.x, n.y + 20, 16, { ring: `rgb(${n.e.join(',')})` });
    }
    v.over = over;
  }

  /**
   * Buque de la portada ya dibujado (rumbo 0): la silueta con su estela y,
   * aparte, su sombra (que se desplaza en pantalla, no con el rumbo). Cada
   * fotograma solo se giran y se pegan.
   */
  _shipSprite(color) {
    this._ships ??= new Map();
    let sp = this._ships.get(color);
    if (sp) return sp;
    const half = Math.ceil(SHIP_R * 2.8);
    const make = () => {
      const c = document.createElement('canvas');
      c.width = c.height = half * 2;
      return c;
    };
    const ship = make();
    drawWarship(ship.getContext('2d'), half, half, 0, SHIP_R, color, false, null, 1, { shadow: false });
    const shadow = make();
    drawWarship(shadow.getContext('2d'), half, half, 0, SHIP_R, color, false, null, 0, { only: 'shadow' });
    sp = { ship, shadow, half };
    this._ships.set(color, sp);
    return sp;
  }
}
