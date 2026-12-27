// La pantalla del mapa: cámara, soldaditos, edificios y efectos. El motor va a
// 10 turnos por segundo; aquí se mueve todo a la velocidad de la pantalla.
import { Pintor } from './gl.js';
import { H, TPS, TROPAS, W } from './motor.js';
import { FH, FW, Tierra } from './tierra.js';

const lim = (v, a, b) => (v < a ? a : v > b ? b : v);
const entre = (a, b, k) => a + (b - a) * k;
const suave = (k) => k * k * (3 - 2 * k);
const GOLPE = 360; // ms de un espadazo
const DIANA = 150; // …y cuándo llega
const HUECO = { soldado: 1, defensor: 0.7, tanque: 1.8 };
const ANCHO_VIDA = { soldado: 1, defensor: 1.3, tanque: 2.1 };

/** Giro del arma a lo largo del espadazo (0…1): coge impulso, baja de golpe y vuelve. */
function giroEspada(k) {
  if (k < 0 || k >= 1) return -0.3;
  if (k < 0.27) return entre(-0.3, -1.2, suave(k / 0.27));
  if (k < 0.46) return entre(-1.2, 1.8, ((k - 0.27) / 0.19) ** 1.6);
  if (k < 0.62) return 1.8;
  return entre(1.8, -0.3, suave((k - 0.62) / 0.38));
}

const NP = 900;
class Particulas {
  constructor() {
    this.f = new Float64Array(NP * 15);
    this.tipo = new Array(NP).fill(null);
    this.i = 0;
  }

  /** x, y en casillas; h y vh, altura; `t0` puede ser futuro. */
  pon(tipo, x, y, h, vx, vy, vh, t0, dur, tam, tam1, r, g, b, a) {
    const k = this.i;
    this.i = (this.i + 1) % NP;
    this.tipo[k] = tipo;
    const { f } = this;
    let o = k * 15;
    for (const v of [x, y, h, vx, vy, vh, t0, dur, tam, tam1, r, g, b, a, 0]) f[o++] = v;
  }
}

export class Vista {
  constructor(lienzo, m, { arte, terreno, fina }) {
    this.m = m;
    this.lienzo = lienzo;
    this.arte = arte;
    this.fina = fina;
    this.terreno = terreno;
    this.g = new Pintor(lienzo);
    this.cam = { x: W / 2, y: H / 2, z: 12, vx: 0, vy: 0, meta: null, zMeta: 0, ancla: null };
    this.p = new Particulas();
    this.muertos = [];
    this.vis = [];
    this.insignias = []; // niveles: se pintan encima de la gente
    this.marcas = { sitio: -1, tipo: '', raton: -1, vale: false, elegido: null, toque: null };
    this.efectos = true;
    this.menos = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.mapaDe(m);
    lienzo.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.perdido = true;
    });
    lienzo.addEventListener('webglcontextrestored', () => {
      this.g.monta();
      this._texturas();
      this.perdido = false;
    });
  }

  mapaDe(m) {
    this.m = m;
    this.tierra = new Tierra(m, this.fina);
    this.muertos.length = 0;
    this.golpes = [];
    this._texturas();
  }

  _texturas() {
    this.g.imagen('terreno', this.terreno, { premultiplica: false });
    this.g.imagen('atlas', this.arte.lienzo);
    this.g.tinte(this.tierra.bytes, FW, FH);
  }

  mide(w, h, dpr) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.lienzo.width = Math.round(w * dpr);
    this.lienzo.height = Math.round(h * dpr);
    this.zMin = Math.max(Math.min(w / W, h / H) * 0.98, 2.6);
    this.zMax = 34;
    this._sujeta();
  }

  // ------------------------------------------------------------ cámara

  aPantalla(x, y) {
    return [(x - this.cam.x) * this.cam.z + this.w / 2, (y - this.cam.y) * this.cam.z + this.h / 2];
  }

  aMapa(sx, sy) {
    return [(sx - this.w / 2) / this.cam.z + this.cam.x, (sy - this.h / 2) / this.cam.z + this.cam.y];
  }

  _sujeta() {
    const c = this.cam;
    c.z = lim(c.z, this.zMin, this.zMax);
    const mx = Math.max(0, W / 2 - this.w / 2 / c.z) + 6;
    const my = Math.max(0, H / 2 - this.h / 2 / c.z) + 9;
    c.x = lim(c.x, W / 2 - mx, W / 2 + mx);
    c.y = lim(c.y, H / 2 - my, H / 2 + my);
  }

  arrastra(dx, dy) {
    const c = this.cam;
    c.meta = null;
    c.x -= dx / c.z;
    c.y -= dy / c.z;
    this._sujeta();
  }

  /** Acerca o aleja dejando quieto el punto (sx, sy). */
  zoom(f, sx = this.w / 2, sy = this.h / 2) {
    const c = this.cam;
    const [x, y] = this.aMapa(sx, sy);
    c.z = lim(c.z * f, this.zMin, this.zMax);
    c.x = x - (sx - this.w / 2) / c.z;
    c.y = y - (sy - this.h / 2) / c.z;
    this._sujeta();
  }

  zoomSuave(f, sx = this.w / 2, sy = this.h / 2) {
    const c = this.cam;
    c.meta = null;
    c.ancla = [sx, sy];
    c.zMeta = lim((c.zMeta || c.z) * f, this.zMin, this.zMax);
  }

  /** Va hasta (x, y) sin saltos. */
  ve(x, y, z = this.cam.z) {
    const c = this.cam;
    c.vx = c.vy = 0;
    c.zMeta = 0;
    c.meta = { x, y, z: lim(z, this.zMin, this.zMax) };
  }

  _camara(dt) {
    const c = this.cam;
    if (c.meta) {
      const k = 1 - Math.exp(-dt * 0.0062);
      c.x += (c.meta.x - c.x) * k;
      c.y += (c.meta.y - c.y) * k;
      c.z *= (c.meta.z / c.z) ** k;
      if (Math.abs(c.meta.x - c.x) + Math.abs(c.meta.y - c.y) < 0.02 && Math.abs(c.meta.z - c.z) < 0.02) c.meta = null;
      this._sujeta();
      return;
    }
    if (c.zMeta) {
      const k = 1 - Math.exp(-dt * 0.016);
      this.zoom((c.zMeta / c.z) ** k, c.ancla[0], c.ancla[1]);
      if (Math.abs(c.zMeta / c.z - 1) < 0.002) c.zMeta = 0;
    }
    // Inercia al soltar
    if (Math.abs(c.vx) + Math.abs(c.vy) > 0.004) {
      c.x -= (c.vx * dt) / c.z;
      c.y -= (c.vy * dt) / c.z;
      const f = Math.exp(-dt * 0.0052);
      c.vx *= f;
      c.vy *= f;
      this._sujeta();
    } else c.vx = c.vy = 0;
  }

  seVe(x, y, margen = 2) {
    const [a, b] = this.aPantalla(x, y);
    const k = margen * this.cam.z;
    return a > -k && b > -k && a < this.w + k && b < this.h + k;
  }

  // ------------------------------------------------------------ lo que pasa

  /** Ha acabado un turno: de dónde a dónde va cada uno y lo que ha pasado. */
  publica(ahora) {
    const { m } = this;
    this.t0 = ahora;
    for (const u of m.tropas) {
      u.x0 = u.x1;
      u.y0 = u.y1;
      // (cada uno, un poco a su lado: varios en la misma casilla no se tapan)
      const hueco = HUECO[u.tipo];
      u.x1 = u.x + (((u.n * 0.7549) % 1) - 0.5) * hueco;
      u.y1 = u.y + (((u.n * 0.5698) % 1) - 0.5) * hueco * 0.75;
      if (u.golpeo === m.turno) u.pega = ahora + (u.n % 5) * 11;
      if (u.dolio === m.turno) u.duele = ahora + DIANA;
    }
    let centro = null;
    for (const s of m.sucesos) {
      if (s.tipo === 'rinde') centro = s;
      this._suceso(s, ahora);
    }
    for (const t of m.tocadas) this.golpes.push({ t, cuando: ahora + DIANA });
    m.tocadas.length = 0;
    if (m.cambios.length) {
      const g = centro && m.paises[centro.por];
      this.tierra.cambios(m.cambios, ahora, g?.ayto || centro);
    }
    m.cambios.length = 0;
  }

  _suceso(s, ahora) {
    const { p, m } = this;
    const z = this.cam.z;
    const cerca = this.efectos && z > 7;
    switch (s.tipo) {
      case 'golpe': {
        if (!cerca || !this.seVe(s.u.x, s.u.y)) return;
        // Saltan trocitos de la casilla
        const x = (s.t % W) + 0.5;
        const y = ((s.t / W) | 0) + 0.5;
        const c = this.tierra.c[m.agresor[s.t] === s.id ? m.dueno[s.t] : 0];
        const tono = c ? m.paises[m.dueno[s.t]] : null;
        const [r, g, b] = tono ? rgb01(tono.color) : [0.55, 0.62, 0.36];
        for (let k = 0; k < 4; k++) p.pon('cuadro', entre(s.u.x, x, 0.65), entre(s.u.y, y, 0.65) - 0.1, 0.25, (Math.random() - 0.5) * 2.6 + (x - s.u.x) * 0.8, (Math.random() - 0.5) * 1.4, 2.4 + Math.random() * 2, ahora + DIANA + (s.u.n % 5) * 11, 420 + Math.random() * 160, 0.2, 0.1, r * (0.8 + Math.random() * 0.4), g * (0.8 + Math.random() * 0.4), b, 1);
        return;
      }
      case 'choque':
        if (!cerca || !this.seVe(s.x, s.y)) return;
        p.pon('chispa', entre(s.u.x, s.x, 0.6), entre(s.u.y, s.y, 0.6), 0.75, 0, 0, 0, ahora + DIANA, 130, 0.35, 0.95, 1, 0.95, 0.75, 1);
        s.v.dx = lim(s.x - s.u.x, -1, 1);
        s.v.dy = lim(s.y - s.u.y, -1, 1);
        return;
      case 'disparo': {
        if (!this.seVe(s.u.x, s.u.y, 6)) return;
        const lado = s.x > s.u.x ? 1 : -1;
        const bx = s.u.x + lado * 1.15;
        const by = s.u.y;
        p.pon('chispa', bx, by, 0.95, 0, 0, 0, ahora, 110, 0.6, 1.5, 1, 0.9, 0.55, 1);
        for (let k = 0; k < 3; k++) p.pon('humo', bx, by, 0.95, lado * (0.5 + Math.random()), 0, 0.4, ahora + k * 20, 620, 0.35, 1.2, 0.85, 0.85, 0.85, 0.5);
        p.pon('bala', bx, by, 0.95, (s.x - bx) / 0.16, (s.y - by) / 0.16, -0.95 / 0.16, ahora, 160, 0.26, 0.26, 1, 1, 1, 1);
        this._explosion(s.x, s.y, ahora + 160, 0.9);
        return;
      }
      case 'muere':
        if (s.rinde || !this.seVe(s.u.x, s.u.y)) return;
        this.muertos.push({ u: s.u, t: ahora + DIANA, dx: s.u.dx || -s.u.gira, giro: (s.u.dx || -s.u.gira) > 0 ? 1 : -1 });
        if (this.muertos.length > 120) this.muertos.shift();
        return;
      case 'nace':
        s.u.entra = ahora;
        return;
      case 'casita':
      case 'obra': {
        const e = m.edificioEn.get(s.t);
        if (e) e.v0 = ahora;
        if (cerca) this._polvo(s.t, ahora, s.tipo === 'casita' ? 0.6 : 1.4);
        return;
      }
      case 'lista': {
        const e = m.edificioEn.get(s.t);
        if (e) e.salto = ahora;
        if (cerca) this._polvo(s.t, ahora, 1.5);
        if (s.id === m.yo) p.pon('anillo', (s.t % W) + 0.5, ((s.t / W) | 0) + 0.7, 0, 0, 0, 0, ahora, 600, 1.4, 6, 1, 0.87, 0.5, 0.9);
        return;
      }
      case 'captura': {
        const e = m.edificioEn.get(s.t);
        if (e) e.salto = ahora;
        if (cerca) this._polvo(s.t, ahora, 1.2);
        return;
      }
      case 'cae': {
        const x = (s.t % W) + 0.5;
        const y = ((s.t / W) | 0) + 0.5;
        for (let k = 0; k < 5; k++) this._explosion(x + (Math.random() - 0.5) * 3, y + (Math.random() - 0.5) * 2, ahora + k * 110, 1.6);
        p.pon('anillo', x, y, 0, 0, 0, 0, ahora + 120, 900, 2, 16, 1, 0.9, 0.6, 1);
        return;
      }
      default:
    }
  }

  _explosion(x, y, t0, tam) {
    const { p } = this;
    p.pon('chispa', x, y, 0.3, 0, 0, 0, t0, 150, tam, tam * 2.4, 1, 0.82, 0.45, 1);
    for (let k = 0; k < 4; k++) p.pon('humo', x + (Math.random() - 0.5) * tam, y, 0.2, (Math.random() - 0.5) * 1.6, 0, 0.9 + Math.random(), t0 + 40, 800, tam * 0.7, tam * 1.9, 0.42, 0.38, 0.35, 0.6);
    for (let k = 0; k < 6; k++) p.pon('cuadro', x, y, 0.3, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 3, 3 + Math.random() * 3, t0, 520, 0.24, 0.1, 0.45, 0.36, 0.26, 1);
  }

  _polvo(t, ahora, tam) {
    const x = (t % W) + 0.5;
    const y = ((t / W) | 0) + 0.8;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * 6.28;
      this.p.pon('humo', x + Math.cos(a) * tam * 0.5, y + Math.sin(a) * tam * 0.2, 0, Math.cos(a) * tam, Math.sin(a) * tam * 0.4, 0.3, ahora, 520, tam * 0.4, tam * 1.1, 0.86, 0.8, 0.68, 0.55);
    }
  }

  /** Marca de haber tocado el mapa. */
  toque(x, y, ahora, bien = true) {
    this.p.pon('anillo', x, y, 0, 0, 0, 0, ahora, 420, 0.6, 3.4, 1, bien ? 0.95 : 0.4, bien ? 0.75 : 0.35, 0.95);
  }

  moneda(e, ahora) {
    this.p.pon('moneda', e.x, e.y - 0.6, 1.1, 0, 0, 1.2, ahora, 900, 0.6, 0.6, 1, 1, 1, 1);
  }

  // ------------------------------------------------------------ dibujar

  pinta(ahora, dt) {
    if (this.perdido) return;
    this._camara(dt);
    const { m, g, vis } = this;
    if (this.golpes.length) {
      let q = 0;
      for (const x of this.golpes) {
        if (x.cuando > ahora) this.golpes[q++] = x;
        else this.tierra.golpe(x.t);
      }
      this.golpes.length = q;
    }
    this.tierra.avanza(ahora, dt);
    // (con el doble de turnos que de colores basta: se sube a la gráfica un fotograma sí y otro no)
    this._par = !this._par;
    if (this._par) g.subeTinte(this.tierra);

    const z = this.cam.z;
    const k = lim(((ahora - this.t0) * TPS) / 1000, 0, 1);
    const ox = this.w / 2 - this.cam.x * z;
    const oy = this.h / 2 - this.cam.y * z;
    const margen = z * 3;
    const lejos = z < 5.4;
    vis.length = 0;
    for (const e of m.edificios) {
      const x = e.x * z + ox;
      const y = e.y * z + oy;
      if (x < -margen || y < -margen || x > this.w + margen || y > this.h + margen) continue;
      if (e.tipo === 'casa' && z < 4.4) continue;
      e.sx = x;
      e.sy = y + z * 0.35;
      vis.push(e);
    }
    for (const u of m.tropas) {
      const wx = u.x0 + (u.x1 - u.x0) * k;
      const wy = u.y0 + (u.y1 - u.y0) * k;
      const x = wx * z + ox;
      const y = wy * z + oy;
      if (x < -margen || y < -margen || x > this.w + margen || y > this.h + margen) continue;
      u.sx = x;
      u.sy = y;
      vis.push(u);
    }
    vis.sort((a, b) => a.sy - b.sy);
    this._suelo(ahora, z, lejos);
    this._caidos(ahora, z, ox, oy, lejos);
    for (const v of vis) {
      if (v.vida === undefined) this._edificio(v, ahora, z, lejos);
      else if (lejos) this._punto(v, z);
      else if (v.tipo === 'tanque') this._tanque(v, ahora, z);
      else this._soldadito(v, ahora, dt, z);
    }
    // La vida, encima de todos: así se lee también en plena pelea
    if (!lejos) for (const v of vis) if (v.vida !== undefined) this._vida(v, dt, z);
    for (let i = 0; i < this.insignias.length; i += 2) {
      const e = this.insignias[i];
      const w = this.insignias[i + 1];
      const l = lim(w * 0.3, 11, 20);
      g.pon(this.arte.s[`nivel${e.nivel}`], e.sx + w * 0.42, e.sy + w * 0.03, l, l);
    }
    this.insignias.length = 0;
    this._particulas(ahora, z, ox, oy);
    this._encima(ahora, z, ox, oy);
    g.pinta({ w: this.w, h: this.h, caja: [ox, oy, W * z, H * z], tt: [W * 8, H * 8], tf: [FW, FH], dpr: this.dpr, seg: ahora / 1000, agua: this.efectos && !this.menos });
  }

  _suelo(ahora, z, lejos) {
    const { s } = this.arte;
    const { g, m, marcas } = this;
    if (!lejos) for (const v of this.vis) if (v.vida !== undefined) {
      const w = z * (v.tipo === 'tanque' ? 1.9 : 0.85);
      g.pon(s.sombra, v.sx, v.sy, w, w * 0.42, 0, 0.9);
    }
    const anillo = (x, y, w, r, gr, b, a) => g.pon(s.anillo, x, y, w, w * 0.5, 0, a, 0, r, gr, b);
    const late = this.menos ? 0.5 : (ahora % 1100) / 1100;
    const e = marcas.elegido;
    if (e && !e.fuera) {
      const [x, y] = this.aPantalla(e.x, e.y);
      const w = z * (e.tipo === 'ayto' ? 4.6 : 3.4) * (1 + 0.05 * Math.sin(ahora / 180));
      anillo(x, y + z * 0.4, w, 1, 0.9, 0.6, 1);
    }
    if (marcas.sitio >= 0) {
      const [x, y] = this.aPantalla((marcas.sitio % W) + 0.5, ((marcas.sitio / W) | 0) + 0.7);
      anillo(x, y, z * (2 + late * 2.6), 0.45, 1, 0.65, 1 - late);
      anillo(x, y, z * 2.4, 0.45, 1, 0.65, 0.9);
    }
    for (const b of m.paises[m.yo].banderas) {
      const [x, y] = this.aPantalla((b.t % W) + 0.5, ((b.t / W) | 0) + 0.5);
      anillo(x, y, Math.max(z, 6) * (0.9 + late * 2), 1, 1, 1, (1 - late) * 0.9);
    }
  }

  _punto(u, z) {
    const w = lim(z * 1.05, 3.4, 5.6) * (u.tipo === 'tanque' ? 1.7 : 1);
    this.g.pon(this.arte.s[`punto${u.d}`], u.sx, u.sy, w, w);
  }

  _soldadito(u, ahora, dt, z) {
    const { g } = this;
    const { s } = this.arte;
    const d = u.d;
    const alto = lim(z * 1.18, 8, 34);
    const an = alto * (20 / 24);
    u.gira += (u.mira - u.gira) * Math.min(1, dt * 0.016);
    const cara = u.gira < 0 ? -1 : 1;
    const ancho = an * cara * Math.max(0.35, Math.abs(u.gira));
    const anda = Math.abs(u.x1 - u.x0) + Math.abs(u.y1 - u.y0);
    let x = u.sx;
    let y = u.sy;
    let pose = 0;
    let giro = 0;
    if (anda > 0.03) {
      u.fase = (u.fase + dt * 0.0026 * (0.7 + anda)) % 1;
      pose = (u.fase * 4) | 0;
      y -= Math.abs(Math.sin(u.fase * 6.283)) * alto * 0.07;
      giro = 0.05 * cara;
    } else u.fase = 0;
    // Al nacer sale de la puerta creciendo
    let esc = 1;
    if (ahora - u.entra < 260) esc = suave(lim((ahora - u.entra) / 260, 0.05, 1));
    const kg = (ahora - u.pega) / GOLPE;
    const pegando = kg >= 0 && kg < 1;
    let sesgo = 0;
    if (pegando) {
      const gx = u.gx - (u.x0 + u.x1) / 2;
      const gy = u.gy - (u.y0 + u.y1) / 2;
      const l = Math.hypot(gx, gy) || 1;
      const av = Math.sin(lim((kg - 0.15) / 0.6, 0, 1) * Math.PI) * z * 0.24;
      x += (gx / l) * av;
      y += (gy / l) * av;
      sesgo = lim(Math.atan2(gy, Math.abs(gx) + 0.15), -1.1, 1.1) * 0.7;
      giro += Math.sin(lim((kg - 0.15) / 0.6, 0, 1) * Math.PI) * 0.16 * cara;
    }
    const kd = ahora - u.duele;
    let luz = 0;
    if (kd >= 0 && kd < 220) {
      luz = 0.75 * (1 - kd / 220);
      const e = Math.sin((kd / 220) * Math.PI) * z * 0.16;
      x += (u.dx || 0) * e;
      y += (u.dy || 0) * e;
    }
    const obrero = u.est === 'trabajo' && u.tipo === 'soldado';
    const cuerpo = s[`${obrero ? 'obrero' : 'soldado'}${d}_${pose}`];
    const hx = x + ancho * 0.12;
    const hy = y - alto * 0.42 * esc;
    if (u.tipo === 'defensor') {
      // Lanza (estocada) detrás y escudo delante
      const fuera = pegando ? Math.sin(lim((kg - 0.15) / 0.5, 0, 1) * Math.PI) * alto * 0.4 : 0;
      const a = pegando ? 1.45 + sesgo : 0.12;
      g.pon(s[`lanza${d}`], hx + cara * Math.sin(a) * fuera, hy - Math.cos(a) * fuera, alto * 0.42 * cara, alto * 1.05, a * cara, 1, luz);
      g.pon(cuerpo, x, y, ancho * esc, alto * esc, giro, 1, luz);
      g.pon(s[`escudo${d}`], x + ancho * 0.3, y - alto * 0.36, alto * 0.44 * cara, alto * 0.66, giro, 1, luz);
      return;
    }
    g.pon(cuerpo, x, y, ancho * esc, alto * esc, giro, 1, luz);
    if (obrero || esc < 1) return;
    const a = giroEspada(kg) + sesgo;
    g.pon(s[`espada${d}`], hx, hy, alto * 0.36 * cara, alto * 0.8, a * cara, 1, luz);
    if (kg > 0.3 && kg < 0.62 && z > 9) {
      const q = (kg - 0.3) / 0.32;
      g.pon(s.tajo, hx, hy, alto * 1.15 * cara, alto * 1.15, (sesgo + 0.15) * cara, (1 - q) * 0.75);
    }
  }

  /** Barrita de vida sobre la cabeza: verde, ámbar o roja. Lo que se acaba de perder queda un momento en blanco. */
  _vida(u, dt, z) {
    const { g, dpr } = this;
    const { cuadro } = this.arte.s;
    const f = lim(u.vida / TROPAS[u.tipo].vida, 0, 1);
    u.antes = u.antes === undefined || u.antes < f ? f : Math.max(f, u.antes - dt * 0.0016);
    const px = (v) => Math.round(v * dpr) / dpr;
    const w = px(lim(z * 0.62, 6, 17) * ANCHO_VIDA[u.tipo]);
    const h = Math.max(1.5, px(lim(z * 0.1, 1.5, 3)));
    const x = px(u.sx - w / 2);
    const y = px(u.sy - (u.tipo === 'tanque' ? lim(z * 1.35, 9, 38) : lim(z * 1.18, 8, 34) * 0.98) - h);
    const trozo = (a, b, r, gr, bl) => g.pon(cuadro, x + (w * (a + b)) / 2, y, w * (b - a), h, 0, 1, 0, r, gr, bl);
    g.pon(cuadro, x + w / 2, y, w + 2, h + 2, 0, 0.8, 0, 0.03, 0.05, 0.09);
    if (u.antes > f) trozo(f, u.antes, 1, 0.95, 0.88);
    if (f > 0.6) trozo(0, f, 0.37, 0.85, 0.45);
    else if (f > 0.3) trozo(0, f, 1, 0.74, 0.25);
    else trozo(0, f, 0.98, 0.33, 0.29);
  }

  _tanque(u, ahora, z) {
    const { g } = this;
    const { s } = this.arte;
    const w = lim(z * 2.3, 14, 66);
    const cara = u.mira;
    const anda = Math.abs(u.x1 - u.x0) + Math.abs(u.y1 - u.y0) > 0.02;
    const y = u.sy - (anda && !this.menos ? Math.abs(Math.sin(ahora / 70 + u.n)) * z * 0.05 : 0);
    const k = (ahora - u.pega) / 420;
    const atras = k >= 0 && k < 1 ? (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85) : 0;
    const kd = ahora - u.duele;
    const luz = kd >= 0 && kd < 180 ? 0.6 * (1 - kd / 180) : 0;
    g.pon(s[`tanque${u.d}`], u.sx - atras * z * 0.07 * cara, y, w * cara, (w * 20) / 31, 0, 1, luz);
    g.pon(s[`torre${u.d}`], u.sx - (w * 0.04 + atras * z * 0.22) * cara, y - w * 0.34, w * 0.84 * cara, (w * 0.84 * 10) / 26, 0, 1, luz);
    if (anda && this.efectos && ((ahora / 90) | 0) % 3 === 0 && z > 9 && Math.random() < 0.25) this.p.pon('humo', u.x1 - cara * 1.1, u.y1, 0.1, -cara * 0.3, 0, 0.3, ahora, 520, 0.3, 0.9, 0.75, 0.7, 0.6, 0.4);
  }

  _edificio(e, ahora, z, lejos) {
    const { g } = this;
    const { s } = this.arte;
    const p = e.dueno;
    const mio = p === this.m.yo;
    const nuevo = lim((ahora - (e.v0 ?? -1e9)) / 380, 0, 1);
    if (e.tipo === 'casa') {
      const w = lim(z * 1.2, 5, 26) * (nuevo < 1 ? entre(0.2, 1, 1 - (1 - nuevo) ** 3) : 1);
      const c = s[`casa${p}`];
      g.pon(s.sombra, e.sx + w * 0.1, e.sy, w * 1.15, w * 0.5, 0, 0.8);
      g.pon(c, e.sx, e.sy, w, w / c.prop);
      return;
    }
    if (lejos && !mio && e.tipo !== 'ayto') {
      g.pon(s.cuadro, e.sx, e.sy, 6, 6, 0, 1, 0, 0.05, 0.06, 0.1);
      const [r, gr, b] = rgb01(this.m.paises[p].color);
      g.pon(s.cuadro, e.sx, e.sy, 4, 4, 0, 1, 0, r, gr, b);
      return;
    }
    const w = e.tipo === 'ayto' ? lim(z * 3.3, 19, 92) : lim(z * 2.35, 13, 66);
    const ks = (ahora - (e.salto ?? -1e9)) / 420;
    const salto = ks >= 0 && ks < 1 ? 1 + Math.sin(ks * Math.PI * 2) * 0.12 * (1 - ks) : 1;
    g.pon(s[`peana${p}`], e.sx, e.sy, w * 1.02, w * 0.36);
    const d = s[`${e.tipo}${e.nivel}`];
    if (!e.lista) {
      // En obras: la parte hecha sube desde los cimientos, como en el juego
      const f = 1 - e.obra / e.obraTotal;
      g.pon(d, e.sx, e.sy, w, w, 0, 0.32);
      const corte = 0.12 + 0.72 * (1 - f);
      g.pon({ ...d, v0: entre(d.v0, d.v1, corte), ay: (d.ay - corte) / (1 - corte) }, e.sx, e.sy, w, w * (1 - corte));
    } else g.pon(d, e.sx, e.sy, w / Math.sqrt(salto), w * salto);
    if (e.obra > 0) {
      const f = 1 - e.obra / e.obraTotal;
      const bw = w * 0.9;
      g.pon(s.cuadro, e.sx, e.sy + w * 0.24, bw + 3, 6, 0, 0.85, 0, 0.03, 0.05, 0.1);
      g.pon(s.cuadro, e.sx - (bw * (1 - f)) / 2, e.sy + w * 0.24, bw * f, 3, 0, 1, 0, 1, 0.78, 0.34);
    } else if (z > 8 && (e.nivel > 1 || e.tipo === 'ayto')) this.insignias.push(e, w);
    // Humo de las chimeneas mientras hay gente trabajando
    if (e.tipo === 'fabrica' && e.trabajan && this.efectos && z > 8 && ahora > (e.humo || 0)) {
      e.humo = ahora + 520 - Math.min(300, e.trabajan * 25);
      this.p.pon('humo', e.x + 0.5, e.y + 0.2, 1.9, 0.35, 0, 0.75, ahora, 1700, 0.3, 1.25, 0.88, 0.88, 0.9, 0.42);
    }
    if (mio && e.trabajan && z > 9 && ahora > (e.cobra || 0)) {
      if (e.cobra) this.moneda(e, ahora);
      e.cobra = ahora + 5200 - e.trabajan * 160 + (e.n % 7) * 90;
    }
  }

  _caidos(ahora, z, ox, oy, lejos) {
    let q = 0;
    const { s } = this.arte;
    for (const c of this.muertos) {
      const t = ahora - c.t;
      if (t > 900) continue;
      this.muertos[q++] = c;
      if (lejos) continue;
      const { u } = c;
      const alto = lim(z * 1.18, 8, 34);
      const k = lim(t / 260, 0, 1);
      const x = (u.x1 + c.dx * k * 0.45) * z + ox;
      const y = u.y1 * z + oy;
      const a = t < 480 ? 1 : 1 - (t - 480) / 420;
      if (u.tipo === 'tanque') {
        this.g.pon(s[`tanque${u.d}`], x, y, z * 2.3 * u.mira, (z * 2.3 * 20) / 31, 0, a, 0, 0.35, 0.33, 0.33);
        continue;
      }
      // Cae de espaldas, con un botecito
      const giro = c.giro * 1.5 * k * k;
      const bote = Math.sin(lim((t - 260) / 140, 0, 1) * Math.PI) * z * 0.12;
      this.g.pon(s[`soldado${u.d}_0`], x, y - bote, alto * (20 / 24) * (u.gira < 0 ? -1 : 1), alto, giro, a, t < 0 ? 0 : Math.max(0, 0.6 - t / 300));
    }
    this.muertos.length = q;
  }

  _particulas(ahora, z, ox, oy) {
    const { f, tipo } = this.p;
    const { s } = this.arte;
    for (let i = 0; i < NP; i++) {
      if (!tipo[i]) continue;
      const o = i * 15;
      const t = ahora - f[o + 6];
      if (t < 0) continue;
      const k = t / f[o + 7];
      if (k >= 1) {
        tipo[i] = null;
        continue;
      }
      const seg = t / 1000;
      const cae = tipo[i] === 'cuadro' ? 11 : 0;
      const alto = Math.max(0, f[o + 2] + f[o + 5] * seg - cae * seg * seg);
      const x = (f[o] + f[o + 3] * seg) * z + ox;
      const y = (f[o + 1] + f[o + 4] * seg - alto) * z + oy;
      const w = entre(f[o + 8], f[o + 9], tipo[i] === 'anillo' ? 1 - (1 - k) ** 3 : k) * z;
      const d = s[tipo[i]];
      const a = f[o + 13] * (tipo[i] === 'cuadro' || tipo[i] === 'bala' ? 1 : tipo[i] === 'moneda' ? Math.min(1, (1 - k) * 3) : 1 - k * k);
      this.g.pon(d, x, y, w, w / d.prop, tipo[i] === 'cuadro' ? seg * 7 : 0, a, 0, f[o + 10], f[o + 11], f[o + 12]);
    }
  }

  /** Lo que va por encima de todo: banderas de ataque, peligro y la obra que se está colocando. */
  _encima(ahora, z, ox, oy) {
    const { g, m, marcas } = this;
    const { s } = this.arte;
    const yo = m.paises[m.yo];
    for (const b of yo.banderas) {
      // La bandera va sin saltos de una casilla a otra
      const tx = (b.t % W) + 0.5;
      const ty = ((b.t / W) | 0) + 0.5;
      b.vx = b.vx === undefined ? tx : b.vx + (tx - b.vx) * 0.12;
      b.vy = b.vy === undefined ? ty : b.vy + (ty - b.vy) * 0.12;
      b.v0 ??= ahora;
      const k = lim((ahora - b.v0) / 300, 0, 1);
      const h = lim(z * 2.3, 22, 48);
      const x = b.vx * z + ox;
      const y = b.vy * z + oy - (1 - k) ** 2 * 40;
      const d = s[`pendon${m.yo}_${((ahora / 110) | 0) % 4}`];
      g.pon(d, x, y, h * d.prop, h, 0, k);
      if (b.cuantos) this._numero(b.cuantos, x + h * 0.34, y + 7, lim(h * 0.36, 12, 16));
    }
    for (const [de, a] of yo.alarmas) {
      const [x, y] = this.aPantalla((a.celda % W) + 0.5, (a.celda / W) | 0);
      const w = 24 + (this.menos ? 0 : Math.sin(ahora / 130) * 2.5);
      if (de) g.pon(s.peligro, x, y - z * 1.4, w, w);
    }
    if (marcas.tipo && marcas.raton >= 0) {
      const x = ((marcas.raton % W) + 0.5) * z + ox;
      const y = (((marcas.raton / W) | 0) + 0.85) * z + oy;
      const w = lim(z * 2.35, 13, 66);
      const v = marcas.vale;
      g.pon(s.anillo, x, y, w * 1.3, w * 0.6, 0, 1, 0, v ? 0.45 : 1, v ? 1 : 0.35, v ? 0.65 : 0.3);
      g.pon(s[`${marcas.tipo}1`], x, y, w, w, 0, v ? 0.85 : 0.45);
    }
  }

  _numero(n, x, y, h) {
    const t = String(n);
    const w = h * 0.62;
    for (let i = 0; i < t.length; i++) this.g.pon(this.arte.s[`d${t[i]}`], x + (i - (t.length - 1) / 2) * w, y, (h * 26) / 38, h);
  }
}

const cache = new Map();
function rgb01(hex) {
  let c = cache.get(hex);
  if (!c) cache.set(hex, (c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)));
  return c;
}
