// Efectos de la apertura de cofres (src/progreso-ui.js, _abrirAnimacion): un
// lienzo a pantalla completa, por encima del fondo y por debajo de las
// cartas, con el cofre (la «escena», que se dibuja en cada fotograma) y
// encima chispas que brillan, monedas que giran y caen, confeti y ondas que
// se abren. Todo en píxeles CSS y por segundos (igual a 60 o a 120 Hz); solo
// se anima mientras la escena se mueve o queda algo vivo.

/** Brillo ya dibujado de cada color (se pega escalado; mucho más barato que un degradado por chispa). */
const GLOWS = new Map();
function glow(color) {
  let g = GLOWS.get(color);
  if (g) return g;
  g = document.createElement('canvas');
  g.width = g.height = 64;
  const ctx = g.getContext('2d');
  const r = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#ffffff');
  r.addColorStop(0.18, color);
  r.addColorStop(0.5, `${color}55`);
  r.addColorStop(1, `${color}00`);
  ctx.fillStyle = r;
  ctx.fillRect(0, 0, 64, 64);
  GLOWS.set(color, g);
  return g;
}

/** Color en «#rrggbb» (para poder añadirle transparencia en hexadecimal). */
function hex6(c) {
  if (/^#[0-9a-f]{6}$/i.test(c)) return c;
  if (/^#[0-9a-f]{3}$/i.test(c)) return `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`;
  return '#ffd36b';
}

const MAX = 600;

export class FxCofre {
  constructor(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.p = [];
    this.raf = 0;
    this.last = 0;
    this.enCurso = false;
    /** Dibujo de cada fotograma bajo los efectos: (ctx, now, dt) → ¿sigue moviéndose? */
    this.escena = null;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this._tick = this._tick.bind(this);
    this.resize();
  }

  resize() {
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.c.width = Math.round(this.w * this.dpr);
    this.c.height = Math.round(this.h * this.dpr);
    this.frame();
  }

  /** Pinta un fotograma ya (si no hay uno en marcha), sin seguir animando. */
  frame() {
    if (!this.raf) this._tick(performance.now(), false);
  }

  /** Empieza a animar (la escena y lo que haya vivo). */
  mover() {
    this._kick();
  }

  _add(p) {
    this.p.push(p);
    if (this.p.length > MAX) this.p.splice(0, this.p.length - MAX);
  }

  /** Chispas desde (x, y): `n`, de `color`; `ang` y `abre`: hacia dónde salen (radianes), `vel` en px/s. */
  chispas(x, y, n, color, { ang = -Math.PI / 2, abre = Math.PI * 2, vel = 420, g = 520, vida = 0.9, size = 10 } = {}) {
    const col = hex6(color);
    for (let i = 0; i < n; i++) {
      const a = ang + (Math.random() - 0.5) * abre;
      const v = vel * (0.35 + Math.random() * 0.75);
      this._add({ k: 'chispa', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g, drag: 1.6, t: 0, vida: vida * (0.6 + Math.random() * 0.6), size: size * (0.5 + Math.random() * 0.8), col });
    }
    this._kick();
  }

  /** Monedas que saltan de (x, y) y caen girando. */
  monedas(x, y, n, { vel = 620, abre = 1.9 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * abre;
      const v = vel * (0.55 + Math.random() * 0.6);
      this._add({ k: 'moneda', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 1500, drag: 0.4, t: 0, vida: 1.6 + Math.random() * 0.6, size: 9 + Math.random() * 5, spin: Math.random() * 6, vs: 8 + Math.random() * 10 });
    }
    this._kick();
  }

  /** Confeti de varios colores que cae despacio, aleteando. */
  confeti(x, y, n, colores, { vel = 560 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
      const v = vel * (0.4 + Math.random() * 0.7);
      this._add({ k: 'confeti', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 420, drag: 2.2, t: 0, vida: 2 + Math.random() * 1.2, size: 5 + Math.random() * 4, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, col: colores[i % colores.length] });
    }
    this._kick();
  }

  /** Onda que se abre desde (x, y) hasta el radio `r`. */
  onda(x, y, color, { r = 200, vida = 0.6, ancho = 7 } = {}) {
    this._add({ k: 'onda', x, y, t: 0, vida, r, ancho, col: hex6(color) });
    this._kick();
  }

  /** Polvo del golpe al caer: una nube baja que se abre a los lados. */
  polvo(x, y, n = 16) {
    for (let i = 0; i < n; i++) {
      const lado = i % 2 ? 1 : -1;
      const v = 120 + Math.random() * 220;
      this._add({ k: 'polvo', x: x + lado * Math.random() * 30, y, vx: lado * v, vy: -20 - Math.random() * 60, g: 60, drag: 3, t: 0, vida: 0.7 + Math.random() * 0.4, size: 12 + Math.random() * 14 });
    }
    this._kick();
  }

  vivos() {
    return this.p.length > 0;
  }

  clear() {
    this.p.length = 0;
    this.ctx.clearRect(0, 0, this.c.width, this.c.height);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.p.length = 0;
    this.escena = null;
    window.removeEventListener('resize', this._onResize);
  }

  _kick() {
    if (this.raf || this.enCurso) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this._tick);
  }

  _tick(now, seguir = true) {
    this.enCurso = true;
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const { ctx } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    let mueve = false;
    if (this.escena) {
      ctx.save();
      try {
        mueve = this.escena(ctx, now, dt) !== false;
      } catch {
        mueve = false;
      }
      ctx.restore();
    }
    const vivos = [];
    for (const p of this.p) {
      p.t += dt;
      if (p.t >= p.vida) continue;
      vivos.push(p);
      if (p.vx !== undefined) {
        const d = Math.exp(-p.drag * dt);
        p.vx *= d;
        p.vy = p.vy * d + p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      const f = p.t / p.vida;
      if (p.k === 'chispa') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, (1 - f) * 1.6);
        const s = p.size * (1 - f * 0.5) * 2;
        ctx.drawImage(glow(p.col), p.x - s, p.y - s, s * 2, s * 2);
      } else if (p.k === 'moneda') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = Math.min(1, (1 - f) * 3);
        p.spin += p.vs * dt;
        const sx = Math.max(0.12, Math.abs(Math.cos(p.spin)));
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(sx, 1);
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fillStyle = '#9a6a12';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, -0.6, p.size * 0.82, 0, Math.PI * 2);
        const gr = ctx.createLinearGradient(0, -p.size, 0, p.size);
        gr.addColorStop(0, '#fff3b8');
        gr.addColorStop(0.45, '#ffcf4a');
        gr.addColorStop(1, '#c98b1c');
        ctx.fillStyle = gr;
        ctx.fill();
        ctx.restore();
      } else if (p.k === 'confeti') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = Math.min(1, (1 - f) * 2.5);
        p.rot += p.vr * dt;
        ctx.save();
        ctx.translate(p.x + Math.sin(p.t * 7 + p.rot) * 6, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(p.t * 9 + p.rot));
        ctx.fillStyle = p.col;
        ctx.fillRect(-p.size / 2, -p.size * 0.8, p.size, p.size * 1.6);
        ctx.restore();
      } else if (p.k === 'onda') {
        ctx.globalCompositeOperation = 'lighter';
        const e = 1 - (1 - f) ** 3;
        ctx.globalAlpha = (1 - f) * 0.9;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, p.r * e), 0, Math.PI * 2);
        ctx.lineWidth = Math.max(0.5, p.ancho * (1 - f));
        ctx.strokeStyle = p.col;
        ctx.stroke();
      } else if (p.k === 'polvo') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = (1 - f) * 0.35;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.6 + f), 0, Math.PI * 2);
        ctx.fillStyle = '#c9b48f';
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    this.p = vivos;
    this.enCurso = false;
    this.raf = seguir && (vivos.length || mueve) ? requestAnimationFrame(this._tick) : 0;
  }
}
