// Portada del inicio: de fondo, el mapa de la partida pública que se ve, con
// el relieve del juego y nada encima (como un cartel). Cada vista (un recorte
// del mundo) se pinta una vez y se guarda; con setCrop pasa a otra región con
// un fundido. No hay animación continua: solo se dibuja al cambiar.
import { paintMapPreviewSteps, SEA } from './terreno.js';

/**
 * Lo mínimo de la región que se ve a lo largo (fracción): el mapa de la
 * partida llena el hueco y, si su forma no es la del hueco, se recorta un
 * poco por los lados antes que dejar mucho de alrededor.
 */
const FILL_MIN = 0.9;

/**
 * Recorte del mapa del mundo (`data`, con sus latitudes) que enseña una
 * región (`bounds`: { lon, lat } en grados) en un lienzo de W×H, llenando la
 * parte que se ve (`spot`: fracciones del lienzo; lo de abajo lo tapa el
 * texto). La región llena el hueco de lado a lado: si es más ancha o más alta
 * que él, se recorta como mucho un 10 % de lo largo y lo que aún falte es lo
 * que la rodea de verdad (el mar, si se sale del mundo).
 */
export function regionCrop(data, bounds, W, H, spot = { x0: 0, x1: 1, y0: 0.04, y1: 0.6 }) {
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
  // Píxeles del lienzo por casilla: entre «cabe entera» y «llena el hueco»
  const sw = (spot.x1 - spot.x0) * W;
  const sh = (spot.y1 - spot.y0) * H;
  const fit = Math.min(sw / (rx1 - rx0), sh / (ry1 - ry0));
  const fill = Math.max(sw / (rx1 - rx0), sh / (ry1 - ry0));
  const k = Math.min(fill, fit / FILL_MIN);
  const cw = W / k;
  const ch = H / k;
  // Inicio del recorte en un eje: la región centrada en el hueco, sin salir del
  // mundo si se puede, pero sin que la región deje de llenar el hueco (o de
  // caber en él) por eso; lo que sobre fuera del mundo se pinta de mar
  const place = (r0, r1, s0, s1, c, len) => {
    const a = r0 - s0 / k;
    const b = r1 - s1 / k;
    const want = (r0 + r1) / 2 - (s0 + s1) / 2 / k;
    const inWorld = c <= len ? Math.max(0, Math.min(len - c, want)) : want;
    return Math.max(Math.min(a, b), Math.min(Math.max(a, b), inWorld));
  };
  const x0 = place(rx0, rx1, spot.x0 * W, spot.x1 * W, cw, data.w);
  const y0 = place(ry0, ry1, spot.y0 * H, spot.y1 * H, ch, data.h);
  return {
    x0: x0 / data.w,
    x1: (x0 + cw) / data.w,
    y0: y0 / data.h,
    // La región de la partida en el mundo (para las pruebas y la clave de la vista)
    area: { x0: rx0 / data.w, x1: rx1 / data.w, y0: ry0 / data.h, y1: ry1 / data.h },
  };
}

/** Encuadre con margen para la costa. El reloj ya queda fuera del mapa. */
export function coverSpot() {
  return { x0: 0.04, x1: 0.96, y0: 0.12, y1: 0.88 };
}

export class CoverArt {
  /**
   * `data`: mapa real decodificado ({ w, h, terrain, relief, lat }).
   * `crop`: recorte en fracciones del mapa ({ x0, x1, y0 }, de regionCrop).
   */
  constructor(canvas, data, { crop = null } = {}) {
    this.canvas = canvas;
    this.data = data;
    this.raf = 0;
    this.on = false; // ¿se ve el inicio? (si no, sin fundidos)
    this.views = new Map(); // recorte → lienzo ya pintado (los últimos)
    this.fade = null; // { from: lienzo, t0 } mientras se funde con la anterior
    this._prep = null; // { key, it }: la vista que se está pintando a ratos, de fondo
    this.crop = crop || { x0: 0.415, x1: 0.655, y0: 0.085 };
    this.view = this._viewFor(this.crop);
    this.draw();
  }

  /**
   * Suelta los datos del mundo (23 MB que en una partida no hacen falta): se
   * queda con las vistas ya pintadas y, hasta `recibe`, no pinta otras.
   */
  suelta() {
    this.data = null;
    this._prep = null;
  }

  /** Los datos del mundo, otra vez. */
  recibe(data) {
    this.data = data;
  }

  /**
   * Otro tamaño de lienzo (el del hueco por la densidad de la pantalla): se
   * olvidan las vistas pintadas y se pinta la del recorte dado.
   */
  resize(W, H, crop) {
    if (!this.data || (W === this.canvas.width && H === this.canvas.height)) return false;
    this.canvas.width = W;
    this.canvas.height = H;
    this.views.clear();
    this._prep = null;
    this.fade = null;
    if (crop) this.crop = crop;
    this.view = this._viewFor(this.crop);
    this.draw();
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
    // Si se estaba pintando de fondo, se acaba ahora lo que le falte
    const prep = this._prep && this._prep.key === key ? this._prep : null;
    if (prep) this._prep = null;
    const it = prep ? prep.it : this._buildSteps(crop, 1 << 30);
    let r;
    do r = it.next();
    while (!r.done);
    return this._keep(key, r.value);
  }

  _keep(key, v) {
    this.views.set(key, v);
    // Se guardan las 3 últimas (la que se ve, la anterior y la siguiente)
    while (this.views.size > 3) this.views.delete(this.views.keys().next().value);
    return v;
  }

  /**
   * Pinta la vista de un recorte sin enseñarla (para que el cambio luego sea
   * instantáneo), a ratos y cuando el navegador no tiene nada que hacer: de
   * golpe eran un par de fotogramas perdidos en un móvil.
   */
  prepare(crop) {
    if (!crop || !this.data) return;
    const key = this._key(crop);
    if (this.views.has(key) || this._prep?.key === key) return;
    const prep = { key, it: this._buildSteps(crop) };
    this._prep = prep;
    const rato = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 300 }) : setTimeout(fn, 16));
    const sigue = (dl) => {
      if (this._prep !== prep) return; // ya hay otra, o la acabó `_viewFor`
      const tope = dl && typeof dl.timeRemaining === 'function' && !dl.didTimeout ? Math.max(3, Math.min(10, dl.timeRemaining() - 1)) : 6;
      const t0 = performance.now();
      let r;
      do r = prep.it.next();
      while (!r.done && performance.now() - t0 < tope);
      if (!r.done) return rato(sigue);
      this._prep = null;
      this._keep(key, r.value);
    };
    rato(sigue);
  }

  /** Pasa a otro recorte con un fundido de la imagen anterior. */
  setCrop(crop) {
    if (!crop || !this.data || this._key(crop) === this._key(this.crop)) return;
    const view = this._viewFor(crop);
    if (this.on && !this._still()) {
      const from = document.createElement('canvas');
      from.width = this.canvas.width;
      from.height = this.canvas.height;
      from.getContext('2d').drawImage(this.canvas, 0, 0);
      this.fade = { from, t0: performance.now() };
    }
    this.crop = crop;
    this.view = view;
    this.draw();
    this._kick();
  }

  /** El relieve del recorte (lo que cae fuera del mundo es el mismo mar, sin costura); para cada `filas` filas. */
  *_buildSteps(crop, filas = 8) {
    const { canvas, data } = this;
    const W = canvas.width;
    const H = canvas.height;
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
    const ix0 = Math.max(0, x0);
    const iy0 = Math.max(0, y0);
    const ix1 = Math.min(data.w, x1);
    const iy1 = Math.min(data.h, y0 + cropH);
    if (ix0 > x0 || iy0 > y0 || ix1 < x1 || iy1 < y0 + cropH) {
      ctx.fillStyle = `rgb(${SEA[0]}, ${SEA[1]}, ${SEA[2]})`;
      ctx.fillRect(0, 0, W, H);
      const part = document.createElement('canvas');
      part.width = Math.max(1, Math.round((ix1 - ix0) * k));
      part.height = Math.max(1, Math.round((iy1 - iy0) * k));
      yield* paintMapPreviewSteps(part, data, [ix0, iy0, ix1, iy1], filas);
      ctx.drawImage(part, Math.round((ix0 - x0) * k), Math.round((iy0 - y0) * k));
    } else yield* paintMapPreviewSteps(base, data, [x0, y0, x1, y0 + cropH], filas);
    return base;
  }

  /** ¿Animaciones apagadas? (Ajustes o el sistema; la consulta del sistema se guarda) */
  _still() {
    this._reduce ??= window.matchMedia?.('(prefers-reduced-motion: reduce)') || { matches: false };
    return document.body.classList.contains('sin-animaciones') || this._reduce.matches;
  }

  /** Se ve el inicio: los cambios de región ya van con fundido. */
  start() {
    this.on = true;
    this._kick();
  }

  stop() {
    this.on = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.fade) {
      this.fade = null;
      this.draw();
    }
  }

  /** Un fotograma más mientras dura el fundido. */
  _kick() {
    if (this.raf || !this.fade || !this.on) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.draw();
      this._kick();
    });
  }

  draw() {
    const ctx = this.canvas.getContext('2d');
    // Al cambiar de región: la nueva se acerca un poco mientras se funde la anterior
    const p = this.fade ? Math.min(1, (performance.now() - this.fade.t0) / 900) : 1;
    if (p >= 1) {
      this.fade = null;
      ctx.drawImage(this.view, 0, 0);
      return;
    }
    const e = 1 - (1 - p) ** 3;
    const z = 1.06 - 0.06 * e;
    const cx = this.canvas.width / 2;
    const cy = this.canvas.height * 0.4;
    ctx.save();
    ctx.setTransform(z, 0, 0, z, cx - cx * z, cy - cy * z);
    ctx.drawImage(this.view, 0, 0);
    ctx.restore();
    ctx.globalAlpha = 1 - e;
    ctx.drawImage(this.fade.from, 0, 0);
    ctx.globalAlpha = 1;
  }
}
