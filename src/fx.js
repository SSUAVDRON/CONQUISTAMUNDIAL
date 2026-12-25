// Efectos visuales: partículas (chispas, fuego, humo, escombros, espuma),
// ondas expansivas, marcas de cráter y piezas con guion propio (proyectiles
// de buque, interceptores, misiles derribados). Solo es dibujo: no toca la
// simulación y usa tiempo real (segundos), no ticks.
//
// Las posiciones van en casillas del mapa; `z` es la altura (en casillas) y se
// dibuja desplazando hacia arriba, con lo que chispas y escombros hacen arcos.

import { RES } from './config.js';

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Sprite circular difuminado de un color (se escala al dibujar). */
function glowSprite(r, g, b, core = 0.25) {
  const s = 64;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
  grad.addColorStop(core, `rgba(${r},${g},${b},0.85)`);
  grad.addColorStop(0.6, `rgba(${r},${g},${b},0.28)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);
  return c;
}

/** Bocanada de humo irregular. */
function smokeSprite(r, g, b) {
  const s = 64;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  for (let k = 0; k < 7; k++) {
    const x = s / 2 + rnd(-10, 10);
    const y = s / 2 + rnd(-10, 10);
    const rad = rnd(12, 20);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, `rgba(${r},${g},${b},0.55)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
  }
  return c;
}

/** Cráter: centro oscuro, borde chamuscado. */
function scorchSprite() {
  const s = 128;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, 'rgba(20, 14, 10, 0.85)');
  grad.addColorStop(0.45, 'rgba(36, 26, 18, 0.7)');
  grad.addColorStop(0.75, 'rgba(60, 40, 24, 0.35)');
  grad.addColorStop(1, 'rgba(60, 40, 24, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);
  // Brasas
  for (let k = 0; k < 26; k++) {
    const a = rnd(0, TAU);
    const d = rnd(0, s * 0.3);
    ctx.fillStyle = `rgba(255, ${Math.round(rnd(80, 160))}, 40, ${rnd(0.3, 0.8)})`;
    ctx.fillRect(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, 2, 2);
  }
  return c;
}

let SPRITES = null;
function sprites() {
  if (!SPRITES) {
    SPRITES = {
      fire: glowSprite(255, 170, 70, 0.2),
      core: glowSprite(255, 246, 220, 0.35),
      red: glowSprite(255, 80, 50),
      blue: glowSprite(150, 215, 255, 0.3),
      gold: glowSprite(255, 215, 90, 0.3),
      violet: glowSprite(190, 120, 255, 0.3),
      smoke: smokeSprite(70, 70, 74),
      dark: smokeSprite(28, 26, 26),
      dust: smokeSprite(150, 128, 96),
      steam: smokeSprite(225, 236, 242),
      scorch: scorchSprite(),
    };
  }
  return SPRITES;
}

/** Vuelve a dibujar los sprites (si el navegador descartó el contenido de los lienzos). */
export function resetFxSprites() {
  SPRITES = null;
}

/** «+oro» a la vez en pantalla, como mucho (goldLabel). */
const GOLD_MAX = 8;
/** Segundos en los que un «+oro» recién salido aún suma lo que llega al mismo sitio (después, rótulo nuevo). */
const GOLD_BURST = 0.6;

/** Sprites que se dibujan sumando luz. */
const ADDITIVE = new Set(['fire', 'core', 'red', 'blue', 'gold', 'violet']);

export class Fx {
  constructor() {
    this.parts = [];
    this.decals = [];
    this.scripts = [];
    this.max = 1600;
    // Ajuste «Partículas»: parte de las de adorno que entra (las de las explosiones, siempre)
    this.keep = 1;
    this.shake = 0;
    this.flash = 0; // destello de toda la pantalla (0-1)
    sprites();
  }

  /** Sprite de brillo cálido (para halos). */
  get glow() {
    return sprites().fire;
  }

  clear() {
    if (this._golds) this._golds.length = 0;
    this.parts.length = 0;
    this.decals.length = 0;
    this.scripts.length = 0;
    this.shake = 0;
    this.flash = 0;
  }

  /**
   * Añade una partícula. Campos: x, y, z, vx, vy, vz (casillas/s), g (gravedad
   * sobre z), drag, life (s), s0 → s1 (tamaño en casillas), min (px mínimos),
   * a0 (opacidad), sprite | spark | ring | chunk, color.
   */
  add(p) {
    if (this.keep < 1 && !this._priority && Math.random() > this.keep) return;
    if (this.parts.length >= this.max) {
      // Lleno (p. ej. de chispas de los frentes): lo importante (explosiones)
      // entra igualmente, quitando la partícula más vieja
      if (!this._priority) return;
      this.parts.shift();
    }
    // Las recetas usan medidas de la rejilla original: se pasan a casillas actuales
    if (!p.raw) {
      if (p.vx) p.vx *= RES;
      if (p.vy) p.vy *= RES;
      if (p.vz) p.vz *= RES;
      if (p.g) p.g *= RES;
      if (p.s0) p.s0 *= RES;
      if (p.s1) p.s1 *= RES;
      if (p.z && !p.zAbs) p.z *= RES;
    }
    p.age = 0;
    p.z ??= 0;
    p.vx ??= 0;
    p.vy ??= 0;
    p.vz ??= 0;
    p.g ??= 0;
    p.drag ??= 0;
    p.s1 ??= p.s0;
    p.a0 ??= 1;
    p.min ??= 0;
    this.parts.push(p);
  }

  update(dt) {
    dt = Math.min(dt, 0.1);
    const parts = this.parts;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.age += dt;
      if (p.age >= p.life) {
        parts[i] = parts[parts.length - 1];
        parts.pop();
        continue;
      }
      if (p.drag) {
        const k = Math.max(0, 1 - p.drag * dt);
        p.vx *= k;
        p.vy *= k;
        if (!p.g) p.vz *= k;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.g || p.vz) {
        p.vz -= p.g * dt;
        p.z += p.vz * dt;
        if (p.z < 0) {
          p.z = 0;
          p.vz *= -0.25;
          p.vx *= 0.4;
          p.vy *= 0.4;
        }
      }
    }
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.age += dt;
      if (d.age >= d.life) this.decals.splice(i, 1);
    }
    for (let i = this.scripts.length - 1; i >= 0; i--) {
      if (!this.scripts[i].update(dt, this)) this.scripts.splice(i, 1);
    }
    this.shake = Math.max(0, this.shake - dt * 14);
    this.flash = Math.max(0, this.flash - dt * 2.2);
  }

  /** Marcas en el suelo (cráteres, manchas de aceite): debajo de todo lo demás. */
  drawDecals(ctx, cam) {
    if (!this.decals.length) return;
    const S = sprites();
    const z = cam.zoom;
    for (const d of this.decals) {
      const r = d.r * z;
      const sx = (d.x - cam.x) * z;
      const sy = (d.y - cam.y) * z;
      if (sx < -r || sy < -r || sx > cam.viewW + r || sy > cam.viewH + r) continue;
      ctx.globalAlpha = Math.min(1, (d.life - d.age) / 3) * d.a;
      ctx.drawImage(S[d.sprite], sx - r, sy - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  /** Partículas y piezas con guion (en coordenadas de pantalla, CSS px). */
  draw(ctx, cam) {
    const S = sprites();
    const z = cam.zoom;
    const W = cam.viewW;
    const H = cam.viewH;
    // Primero lo que tapa (humo, escombros), luego lo que brilla
    for (let pass = 0; pass < 2; pass++) {
      ctx.globalCompositeOperation = pass ? 'lighter' : 'source-over';
      for (const p of this.parts) {
        const add = p.spark || (p.sprite && ADDITIVE.has(p.sprite)) || p.glowRing;
        if ((pass === 1) !== !!add) continue;
        const t = p.age / p.life;
        const size = Math.max(p.min, (p.s0 + (p.s1 - p.s0) * t) * z);
        const sx = (p.x - cam.x) * z;
        const sy = (p.y - p.z - cam.y) * z;
        if (sx < -size - 20 || sy < -size - 20 || sx > W + size + 20 || sy > H + size + 20) continue;
        const fade = p.fadeIn ? Math.min(1, t / p.fadeIn) * (1 - t) : 1 - t * t;
        const a = p.a0 * fade;
        if (a <= 0.01) continue;
        ctx.globalAlpha = a;
        if (p.sprite) {
          ctx.drawImage(S[p.sprite], sx - size, sy - size, size * 2, size * 2);
        } else if (p.spark) {
          // Trazo en la dirección del movimiento
          const len = Math.min(18, Math.hypot(p.vx, p.vy - p.vz) * z * 0.045 + 1.5);
          const ang = Math.atan2(p.vy - p.vz, p.vx);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1, size * 0.5);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx - Math.cos(ang) * len, sy - Math.sin(ang) * len);
          ctx.stroke();
        } else if (p.ring) {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1, (p.lw || 0.6) * z * (1 - t * 0.7));
          ctx.beginPath();
          ctx.arc(sx, sy, size, 0, TAU);
          ctx.stroke();
        } else if (p.chunk) {
          ctx.fillStyle = p.color;
          ctx.fillRect(sx - size / 2, sy - size / 2, size, size);
        }
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    for (const s of this.scripts) s.draw(ctx, cam);
  }

  // ------------------------------------------------------------ recetas

  /** Choque en el frente: chispas, fogonazo y algo de humo. */
  skirmish(x, y, big = false) {
    const n = big ? 4 : 2;
    for (let k = 0; k < n; k++) {
      const a = rnd(0, TAU);
      const v = rnd(2, 6);
      this.add({
        x, y, z: 0.2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(1, 4), g: 14, drag: 2,
        life: rnd(0.25, 0.5), s0: 0.18, min: 1, spark: true, color: Math.random() < 0.5 ? '#ffd27a' : '#ff9d4a',
      });
    }
    this.add({ x: x + rnd(-0.4, 0.4), y: y + rnd(-0.4, 0.4), life: rnd(0.1, 0.18), s0: rnd(0.7, 1.2), s1: 0.4, min: 3, sprite: 'fire', a0: 0.9 });
    if (Math.random() < (big ? 0.6 : 0.3)) {
      this.add({
        x, y, z: 0.3, vx: rnd(-0.4, 0.4), vy: rnd(-0.4, 0.4), vz: rnd(0.4, 0.9), drag: 0.6,
        life: rnd(1, 1.8), s0: 0.6, s1: rnd(1.6, 2.4), min: 2, sprite: 'smoke', a0: 0.5, fadeIn: 0.15,
      });
    }
  }

  /** Polvo al ocupar tierra libre. */
  dust(x, y) {
    this.add({ x, y, vx: rnd(-0.3, 0.3), vy: rnd(-0.3, 0.3), vz: 0.3, drag: 1, life: rnd(0.6, 1), s0: 0.4, s1: 1.4, min: 1, sprite: 'dust', a0: 0.35, fadeIn: 0.2 });
  }

  /** Explosión de misil (radio R en casillas). */
  explosion(x, y, R) {
    this.shake = Math.max(this.shake, 9);
    this.flash = Math.max(this.flash, 0.55);
    this._priority = true;
    try {
      this._explosion(x, y, R);
    } finally {
      this._priority = false;
    }
  }

  _explosion(x, y, R) {
    this.add({ x, y, life: 0.45, s0: R * 2.4, s1: R * 3, min: 70, sprite: 'core', a0: 1 });
    this.add({ x, y, life: 0.7, s0: R * 1.6, s1: R * 2.5, min: 50, sprite: 'fire', a0: 1 });
    this.add({ x, y, life: 0.9, s0: R * 1.2, s1: R * 2, min: 36, sprite: 'red', a0: 0.8 });
    // Onda expansiva doble
    this.add({ x, y, life: 0.8, s0: R * 0.3, s1: R * 3.4, min: 10, ring: true, glowRing: true, color: 'rgba(255, 236, 200, 0.95)', lw: 1.1 });
    this.add({ x, y, life: 1.3, s0: R * 0.2, s1: R * 2.4, min: 6, ring: true, color: 'rgba(120, 96, 70, 0.75)', lw: 2 });
    // Bola de fuego que sube
    for (let k = 0; k < 14; k++) {
      const a = rnd(0, TAU);
      const d = rnd(0, R * 0.55);
      this.add({
        x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, z: rnd(0, R * 0.3),
        vx: Math.cos(a) * rnd(0.5, 2), vy: Math.sin(a) * rnd(0.5, 2), vz: rnd(1, 4), drag: 1.5,
        life: rnd(0.7, 1.4), s0: rnd(R * 0.3, R * 0.55), s1: rnd(R * 0.6, R * 0.95), min: 10,
        sprite: Math.random() < 0.3 ? 'red' : 'fire', a0: 0.95,
      });
    }
    // Chispas y escombros en arco
    for (let k = 0; k < 64; k++) {
      const a = rnd(0, TAU);
      const v = rnd(R * 0.8, R * 3.4);
      const spark = k % 3 !== 0;
      this.add({
        x, y, z: 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(R * 0.6, R * 2.2), g: R * 3.2, drag: 0.8,
        life: rnd(0.7, 1.6), s0: spark ? 0.25 : rnd(0.3, 0.5), min: spark ? 1.6 : 2,
        spark, chunk: !spark, color: spark ? (Math.random() < 0.5 ? '#ffe2a0' : '#ff8c3a') : '#2a2420',
      });
    }
    // Columna de humo que sube y dura (hongo)
    for (let k = 0; k < 22; k++) {
      const a = rnd(0, TAU);
      const d = rnd(0, R * 0.7);
      this.add({
        x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, z: rnd(0, R * 0.4),
        vx: rnd(-0.6, 0.6) + 0.5, vy: rnd(-0.6, 0.3), vz: rnd(1, k < 8 ? 5 : 2.5), drag: 0.4,
        life: rnd(2.8, 5), s0: R * 0.35, s1: rnd(R * 0.9, R * 1.5), min: 8,
        sprite: Math.random() < 0.5 ? 'dark' : 'smoke', a0: 0.7, fadeIn: 0.12,
      });
    }
    // Brasas que quedan en el suelo
    for (let k = 0; k < 18; k++) {
      const a = rnd(0, TAU);
      const d = rnd(0, R * 0.9);
      this.add({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, life: rnd(1.5, 3), s0: rnd(0.25, 0.5), min: 2, sprite: 'fire', a0: 0.7, fadeIn: 0.3 });
    }
    this.decals.push({ x, y, r: R * 1.25 * RES, age: 0, life: 14, a: 0.9, sprite: 'scorch' });
    // Rescoldo (doc-2.5): la zona arrasada sigue ardiendo unos segundos, con
    // un resplandor rojizo, brasas por toda ella y hilos de humo
    this.add({ x, y, life: 7, s0: R * 2.3, s1: R * 2.5, min: 40, sprite: 'red', a0: 0.32, fadeIn: 0.12 });
    for (let k = 0; k < 28; k++) {
      const a = rnd(0, TAU);
      const d = Math.sqrt(Math.random()) * R * RES * 0.95;
      this.add({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, life: rnd(4, 9), s0: rnd(0.2, 0.45), min: 2, sprite: Math.random() < 0.35 ? 'red' : 'fire', a0: rnd(0.45, 0.85), fadeIn: 0.25 });
    }
    for (let k = 0; k < 9; k++) {
      const a = rnd(0, TAU);
      const d = Math.sqrt(Math.random()) * R * RES * 0.8;
      this.add({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, z: 0.2, vx: rnd(0.1, 0.5), vy: rnd(-0.3, 0.1), vz: rnd(0.4, 1), drag: 0.2, life: rnd(5, 8), s0: R * 0.15, s1: R * 0.7, min: 5, sprite: 'smoke', a0: 0.3, fadeIn: 0.3 });
    }
  }

  /** Estallido en el aire (misil derribado) a altura z. */
  airburst(x, y, z) {
    this.flash = Math.max(this.flash, 0.2);
    this.add({ zAbs: true, x, y, z, life: 0.35, s0: 4, s1: 5.5, min: 44, sprite: 'core' });
    this.add({ zAbs: true, x, y, z, life: 0.6, s0: 2.6, s1: 4.2, min: 30, sprite: 'blue', a0: 0.95 });
    this.add({ zAbs: true, x, y, z, life: 0.65, s0: 2, s1: 3.6, min: 24, sprite: 'fire', a0: 0.9 });
    this.add({ zAbs: true, x, y, z, life: 0.6, s0: 0.4, s1: 7, min: 8, ring: true, glowRing: true, color: 'rgba(190, 230, 255, 0.95)', lw: 0.6 });
    for (let k = 0; k < 6; k++) {
      this.add({ zAbs: true, x: x + rnd(-1, 1), y: y + rnd(-1, 1), z: z + rnd(-0.5, 0.5), vx: rnd(-1, 1), vy: rnd(-1, 1), vz: rnd(-0.5, 1), drag: 1.2, life: rnd(0.5, 0.9), s0: 1, s1: 1.8, min: 6, sprite: 'fire', a0: 0.85 });
    }
    // Fragmentos que caen ardiendo
    for (let k = 0; k < 40; k++) {
      const a = rnd(0, TAU);
      const v = rnd(2, 8);
      this.add({ zAbs: true,
        x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(-1, 5), g: 12, drag: 0.6,
        life: rnd(0.9, 1.8), s0: 0.2, min: 1.2, spark: true, color: Math.random() < 0.6 ? '#fff1c9' : '#ffa552',
      });
    }
    for (let k = 0; k < 5; k++) {
      this.add({ zAbs: true, x: x + rnd(-1, 1), y: y + rnd(-1, 1), z, vx: rnd(-0.5, 0.5), vy: rnd(-0.5, 0.5), vz: rnd(-0.3, 0.3), drag: 0.5, life: rnd(1.8, 3), s0: 0.8, s1: 2.6, min: 4, sprite: 'smoke', a0: 0.55, fadeIn: 0.1 });
    }
    this.shake = Math.max(this.shake, 2);
  }

  /** Disparo de una batería antimisiles: fogonazo, anillo y nube de lanzamiento. */
  samLaunch(x, y) {
    this.add({ x, y, life: 0.9, s0: 0.8, s1: 3, min: 8, sprite: 'steam', a0: 0.8, vz: 0.6 });
    this.add({ x, y, life: 0.3, s0: 1.4, s1: 0.6, min: 16, sprite: 'blue' });
    this.add({ x, y, life: 0.5, s0: 0.3, s1: 2.5, min: 6, ring: true, glowRing: true, color: 'rgba(170, 220, 255, 0.9)', lw: 0.25 });
  }

  /**
   * El misil derribado se parte: dos o tres trozos grandes que caen
   * ardiendo con su humo, siguiendo un poco la inercia del vuelo.
   */
  missileBreakup(x, y, z, vx, vy, color) {
    const n = 3;
    for (let k = 0; k < n; k++) {
      const a = rnd(0, TAU);
      const v = rnd(1, 3);
      this.add({ zAbs: true, x, y, z, vx: vx * 0.25 + Math.cos(a) * v, vy: vy * 0.25 + Math.sin(a) * v, vz: rnd(0, 3), g: 9, drag: 0.4, life: rnd(1.4, 2.2), s0: 0.45, min: 3, chunk: true, color: k === 0 ? color : '#d9dee6' });
      // Humo que sueltan al caer
      for (let j = 0; j < 4; j++) {
        this.add({ zAbs: true, x, y, z: z - j, vx: vx * 0.2 + Math.cos(a) * v * 0.8, vy: vy * 0.2 + Math.sin(a) * v * 0.8, vz: -j * 0.8, drag: 0.7, life: rnd(1.2, 2), s0: 0.6, s1: 2.2, min: 4, sprite: 'dark', a0: 0.45, fadeIn: 0.08 + j * 0.08 });
      }
    }
  }

  /** Petardazo pequeño (interceptor que falla). */
  pop(x, y, z) {
    this.add({ zAbs: true, x, y, z, life: 0.25, s0: 1.2, s1: 2, min: 10, sprite: 'fire' });
    this.add({ zAbs: true, x, y, z, life: 1.6, s0: 0.5, s1: 1.8, min: 4, sprite: 'smoke', a0: 0.5, vz: 0.4, fadeIn: 0.1 });
  }

  /** Salpicadura en el agua (proyectil, barco hundido). */
  splash(x, y, size = 1) {
    this.add({ x, y, life: 0.6, s0: 0.2 * size, s1: 1.8 * size, min: 3, ring: true, color: 'rgba(235, 248, 255, 0.85)', lw: 0.25 * size });
    this.add({ x, y, life: 0.9, s0: 0.3 * size, s1: 2.6 * size, min: 3, ring: true, color: 'rgba(200, 235, 255, 0.5)', lw: 0.18 * size });
    for (let k = 0; k < 8 * size; k++) {
      const a = rnd(0, TAU);
      const v = rnd(0.5, 2.5) * size;
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(2, 5) * size, g: 16, drag: 1, life: rnd(0.4, 0.8), s0: 0.16, min: 1, spark: true, color: '#e9f6ff' });
    }
    this.add({ x, y, vz: 0.6, life: 1.2, s0: 0.5 * size, s1: 1.6 * size, min: 3, sprite: 'steam', a0: 0.5, fadeIn: 0.1 });
  }

  // Solo se emiten al pasar de obra visible a edificio completo.
  finishSite(x, y) {
    this.add({ x, y, life: .65, s0: 1.5, s1: 4.2, min: 7, ring: true, color: '#fff2a1', lw: .25 });
    for (let k = -2; k <= 2; k++) {
      this.add({ x, y, vx: k * .95, vz: 5 - Math.abs(k), g: 6, life: .85, s0: .6, s1: .1, min: 2, sprite: 'gold' });
    }
  }

  collapse(x, y) {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const vx = Math.cos(a) * 2, vy = Math.sin(a) * 1.6;
      this.add({ x, y, vx, vy, z: 1, vz: rnd(1, 3), g: 13, life: .8, s0: .48, min: 2, chunk: true, color: i % 2 ? '#f5cb92' : '#574536' });
      this.add({ x, y, vx, vy, vz: .7, drag: .6, life: 1.45, s0: .7, s1: 2.1, min: 5, sprite: 'dust', a0: .74, fadeIn: .13 });
    }
  }

  /** Barco hundido: llamarada, salpicadura, humo y mancha. */
  sink(x, y, big = false) {
    const k = big ? 1.8 : 1;
    this.add({ x, y, life: 0.35, s0: 1.4 * k, s1: 2.6 * k, min: 12, sprite: 'core' });
    for (let i = 0; i < 6 * k; i++) {
      this.add({ x: x + rnd(-0.5, 0.5) * k, y: y + rnd(-0.5, 0.5) * k, vz: rnd(0.5, 2), drag: 1, life: rnd(0.5, 1), s0: 0.6 * k, s1: 1.4 * k, min: 5, sprite: 'fire', a0: 0.9 });
    }
    for (let i = 0; i < 14 * k; i++) {
      const a = rnd(0, TAU);
      const v = rnd(1, 4) * k;
      this.add({ x, y, z: 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(1, 4) * k, g: 12, drag: 0.8, life: rnd(0.5, 1.1), s0: 0.22, min: 1.2, chunk: i % 2 === 0, spark: i % 2 === 1, color: i % 2 ? '#ffc070' : '#3b302a' });
    }
    this.splash(x, y, big ? 1.6 : 1);
    for (let i = 0; i < 5 * k; i++) {
      this.add({ x: x + rnd(-0.6, 0.6), y: y + rnd(-0.6, 0.6), vx: 0.4, vz: rnd(0.4, 1.2), drag: 0.4, life: rnd(2, 3.5), s0: 0.5 * k, s1: 2.2 * k, min: 4, sprite: 'dark', a0: 0.6, fadeIn: 0.1 });
    }
    this.decals.push({ x, y, r: 1.8 * k * RES, age: 0, life: 9, a: 0.55, sprite: 'dark' });
    if (big) this.shake = Math.max(this.shake, 3);
  }

  /** Desembarco: espuma y polvo en la playa. */
  landing(x, y) {
    this.splash(x, y, 0.7);
    for (let k = 0; k < 3; k++) this.dust(x + rnd(-0.6, 0.6), y + rnd(-0.6, 0.6));
  }

  /** Captura de un barco civil: destello con el color del captor y monedas. */
  capture(x, y, color) {
    this.add({ x, y, life: 0.7, s0: 0.3, s1: 3, min: 4, ring: true, glowRing: true, color, lw: 0.35 });
    for (let k = 0; k < 8; k++) {
      const a = rnd(0, TAU);
      this.add({ x, y, vx: Math.cos(a) * 1.5, vy: Math.sin(a) * 1.5, vz: rnd(2, 4), g: 8, life: rnd(0.6, 1), s0: 0.35, min: 2.5, sprite: 'gold', a0: 1 });
    }
  }

  /** Una nación o una capital que cae en tus manos: dos ondas de tu color, chispas de oro y un temblor corto. */
  celebra(x, y, color) {
    const antes = this._priority;
    this._priority = true; // (también con las partículas al mínimo)
    this.add({ x, y, life: 1.1, s0: 0.6, s1: 13, min: 10, ring: true, glowRing: true, color, lw: 0.7 });
    this.add({ x, y, life: 0.75, s0: 0.3, s1: 7, min: 6, ring: true, glowRing: true, color, lw: 0.45 });
    this._priority = antes;
    for (let k = 0; k < 16; k++) {
      const a = rnd(0, TAU);
      const v = rnd(2, 5);
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(3, 6), g: 9, life: rnd(0.7, 1.3), s0: 0.45, min: 3, sprite: 'gold', a0: 1 });
    }
    this.shake = Math.max(this.shake, 4);
  }

  /** Estela de espuma detrás de un barco que navega. */
  wake(x, y, ang, size) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const back = ang + Math.PI;
    const sp = 0.5 * size;
    this.add({
      x: x + Math.cos(back) * 0.4 * size, y: y + Math.sin(back) * 0.4 * size,
      vx: Math.cos(back + side * 0.5) * sp, vy: Math.sin(back + side * 0.5) * sp, drag: 1.5,
      life: rnd(0.8, 1.4), s0: 0.12 * size, s1: 0.45 * size, min: 1, sprite: 'steam', a0: 0.6,
    });
  }

  /** Humo del motor de un misil. */
  trail(x, y, z) {
    this.add({ zAbs: true, x: x + rnd(-0.15, 0.15), y: y + rnd(-0.15, 0.15), z, vz: rnd(-0.1, 0.2), drag: 0.5, life: rnd(1, 1.8), s0: 0.35, s1: rnd(1, 1.6), min: 2, sprite: 'steam', a0: 0.45 });
  }

  /** Fogonazo del cañón. */
  muzzle(x, y, ang) {
    this.add({ x: x + Math.cos(ang) * 0.5, y: y + Math.sin(ang) * 0.5, life: 0.12, s0: 0.9, s1: 0.5, min: 5, sprite: 'core' });
    this.add({ x: x + Math.cos(ang) * 0.7, y: y + Math.sin(ang) * 0.7, vx: Math.cos(ang) * 1.2, vy: Math.sin(ang) * 1.2, drag: 1, life: 0.9, s0: 0.4, s1: 1.2, min: 2, sprite: 'smoke', a0: 0.5, fadeIn: 0.1 });
  }

  /** Proyectil de buque hasta (tx, ty); al llegar, salpica o estalla. */
  shell(x, y, tx, ty, onWater) {
    const T = 0.22 + (Math.hypot(tx - x, ty - y) / RES) * 0.02;
    let t = 0;
    const fx = this;
    this.scripts.push({
      update(dt) {
        t += dt;
        if (t < T) return true;
        if (onWater) fx.splash(tx, ty, 0.8);
        else fx.skirmish(tx, ty, true);
        fx.add({ x: tx, y: ty, life: 0.18, s0: 0.8, s1: 1.4, min: 6, sprite: 'fire' });
        return false;
      },
      draw(ctx, cam) {
        const k = t / T;
        const px = x + (tx - x) * k;
        const py = y + (ty - y) * k - Math.sin(Math.PI * k) * 1.2 * RES;
        const sx = (px - cam.x) * cam.zoom;
        const sy = (py - cam.y) * cam.zoom;
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#ffe7b0';
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1.5, cam.zoom * RES * 0.18), 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      },
    });
  }

  /**
   * Lluvia de monedas del botín: saltan desde (x, y) hacia arriba, giran (se
   * estrechan y ensanchan) y caen. Tamaño fijo en pantalla.
   */
  coinBurst(x, y, n = 18) {
    const coins = [];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const v = 80 + Math.random() * 130;
      coins.push({ vx: Math.cos(a) * v, vy: Math.sin(a) * v, ox: 0, oy: 0, spin: Math.random() * 6, rate: 7 + Math.random() * 9, delay: Math.random() * 0.18 });
    }
    let age = 0;
    const life = 1.7;
    this.scripts.push({
      update(dt) {
        age += dt;
        for (const c of coins) {
          if (age < c.delay) continue;
          c.vy += 300 * dt;
          c.ox += c.vx * dt;
          c.oy += c.vy * dt;
          c.spin += c.rate * dt;
        }
        return age < life;
      },
      draw(ctx, cam) {
        const sx = (x - cam.x) * cam.zoom;
        const sy = (y - cam.y) * cam.zoom;
        ctx.save();
        ctx.globalAlpha = Math.min(1, (life - age) * 2.5);
        // Destello dorado al principio
        if (age < 0.35) {
          const k = age / 0.35;
          const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 20 + k * 40);
          g.addColorStop(0, `rgba(255, 226, 120, ${0.55 * (1 - k)})`);
          g.addColorStop(1, 'rgba(255, 226, 120, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(sx - 70, sy - 70, 140, 140);
        }
        for (const c of coins) {
          if (age < c.delay) continue;
          const w = Math.abs(Math.cos(c.spin)) * 6 + 1;
          const cx = sx + c.ox;
          const cy = sy + c.oy;
          ctx.beginPath();
          ctx.ellipse(cx, cy, w, 6, 0, 0, TAU);
          ctx.fillStyle = '#f5c542';
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = '#9c6a0c';
          ctx.stroke();
          if (w > 3) {
            ctx.fillStyle = '#fff4b8';
            ctx.fillRect(cx - w * 0.35, cy - 3.5, Math.max(1, w * 0.25), 4);
          }
        }
        ctx.restore();
      },
    });
  }

  /**
   * Rótulo flotante sobre el mapa («¡DERRIBADO!»): tamaño fijo en pantalla,
   * sube un poco y se apaga. Va aparte de las partículas para que nunca se pierda.
   */
  /**
   * «+oro» sobre el mapa: lo que acaba de pagar un tren, un mercante o un
   * pesquero. doc-2.18: cada pago, su rótulo con su cifra; solo se suman los
   * que llegan a la vez al mismo sitio (a `merge` casillas y con el rótulo
   * recién salido, GOLD_BURST), y entonces lo dice («+7k ×2»). Antes un
   * rótulo absorbía todo lo que llegara cerca mientras siguiera vivo, y cada
   * pago lo alargaba: con varias fábricas no se apagaba nunca y su cifra
   * crecía sin parar (no era lo que pagaba ningún tren). Como mucho GOLD_MAX
   * a la vez: lo que no cabe no se pinta (el oro ya está en la barra de arriba).
   */
  goldLabel(x, y, gold, { px = 12, merge = 6, life = 1.5, color = '#ffd76a' } = {}) {
    const list = (this._golds ??= []);
    const fmt = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1000 ? `${(n / 1000).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '')}k` : String(Math.round(n)));
    for (const g of list) {
      if (g.age > GOLD_BURST || Math.hypot(g.x - x, g.y - y) > merge) continue;
      g.gold += gold;
      g.hits++;
      if (Math.abs(gold - g.unit) > 0.5) g.unit = 0; // pagos distintos: la suma, sin «×»
      g.text = g.unit ? `+${fmt(g.unit)} ×${g.hits}` : `+${fmt(g.gold)}`;
      return;
    }
    if (list.length >= GOLD_MAX) return;
    const g = { x, y, gold, unit: gold, text: `+${fmt(gold)}`, age: 0, hits: 1 };
    list.push(g);
    this.scripts.push({
      update(dt) {
        g.age += dt;
        if (g.age < life) return true;
        list.splice(list.indexOf(g), 1);
        return false;
      },
      draw(ctx, cam) {
        const t = g.age / life;
        const z = cam.zoom;
        const sx = (g.x - cam.x) * z;
        // Sube lo bastante para que el siguiente pago del mismo sitio salga debajo, sin pisarlo
        const sy = (g.y - cam.y) * z - 12 - t * 34;
        const pop = t < 0.08 ? 0.7 + 3.75 * t : 1;
        const size = Math.round(Math.min(px + 2, px + Math.log2(g.hits)) * pop);
        ctx.save();
        ctx.globalAlpha = Math.min(1, (1 - t) * 2.4);
        ctx.font = `900 ${size}px "Trinchera Iconos", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(6, 12, 24, 0.85)';
        ctx.strokeText(g.text, sx, sy);
        ctx.fillStyle = color;
        ctx.fillText(g.text, sx, sy);
        ctx.restore();
      },
    });
  }

  label(x, y, text, color, px = 14, life = 1.8) {
    let age = 0;
    this.scripts.push({
      update(dt) {
        age += dt;
        return age < life;
      },
      draw(ctx, cam) {
        const t = age / life;
        const z = cam.zoom;
        const sx = (x - cam.x) * z;
        const sy = (y - cam.y) * z - 14 - t * 22;
        const pop = t < 0.1 ? 0.6 + 4 * t : 1;
        ctx.save();
        ctx.globalAlpha = Math.min(1, (1 - t) * 2.2);
        ctx.font = `900 ${Math.round(px * pop)}px "Trinchera Iconos", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(3, px / 3.5);
        ctx.strokeStyle = 'rgba(6, 12, 24, 0.85)';
        ctx.strokeText(text, sx, sy);
        ctx.fillStyle = color;
        ctx.fillText(text, sx, sy);
        ctx.restore();
      },
    });
  }
}

/**
 * Misil visto desde arriba, apuntando en `ang` (pantalla), con llama: tobera,
 * aletas de cola y de guiado, el cuerpo con su luz y su sombra (un cilindro)
 * y la ojiva con su brillo. `look` (skins.js): cuerpo, ojiva, aletas,
 * franja, dibujo, llama y brillo. Sin degradados: se pinta en cada fotograma.
 */
export function drawMissileSprite(ctx, x, y, ang, len, color, time, look = null) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const w = len * 0.22;
  // Llama del motor
  const flick = 0.82 + Math.sin(time * 60) * 0.1 + Math.sin(time * 37 + 1.7) * 0.07;
  const S = sprites();
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(S[(look && look.flame) || 'fire'] || S.fire, -len * 1.05 - len * 0.5 * flick, -len * 0.35, len * flick, len * 0.7);
  ctx.drawImage(S.core, -len * 0.75, -w * 0.9, len * 0.4, w * 1.8);
  if (look && look.glow) ctx.drawImage(S[look.flame] || S.fire, -len * 0.7, -len * 0.7, len * 1.4, len * 1.4);
  ctx.globalCompositeOperation = 'source-over';
  const big = len >= 26;
  // Tobera
  ctx.fillStyle = '#2a2f37';
  ctx.beginPath();
  ctx.moveTo(-len * 0.47, -w * 0.34);
  ctx.lineTo(-len * 0.57, -w * 0.46);
  ctx.lineTo(-len * 0.57, w * 0.46);
  ctx.lineTo(-len * 0.47, w * 0.34);
  ctx.closePath();
  ctx.fill();
  // Aletas de cola (en flecha) y, de cerca, las de guiado a media caña
  const fins = (look && look.fins) || color;
  ctx.fillStyle = fins;
  ctx.beginPath();
  ctx.moveTo(-len * 0.28, -w * 0.5);
  ctx.lineTo(-len * 0.56, -w * 1.55);
  ctx.lineTo(-len * 0.63, -w * 1.5);
  ctx.lineTo(-len * 0.5, -w * 0.5);
  ctx.lineTo(-len * 0.5, w * 0.5);
  ctx.lineTo(-len * 0.63, w * 1.5);
  ctx.lineTo(-len * 0.56, w * 1.55);
  ctx.lineTo(-len * 0.28, w * 0.5);
  ctx.closePath();
  ctx.fill();
  if (big) {
    ctx.beginPath();
    ctx.moveTo(len * 0.13, -w * 0.5);
    ctx.lineTo(len * 0.01, -w * 0.98);
    ctx.lineTo(-len * 0.04, -w * 0.94);
    ctx.lineTo(-len * 0.01, -w * 0.5);
    ctx.lineTo(-len * 0.01, w * 0.5);
    ctx.lineTo(-len * 0.04, w * 0.94);
    ctx.lineTo(len * 0.01, w * 0.98);
    ctx.lineTo(len * 0.13, w * 0.5);
    ctx.closePath();
    ctx.fill();
    // La sombra de las aletas de abajo (la luz cae de arriba)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath();
    ctx.moveTo(-len * 0.28, w * 0.5);
    ctx.lineTo(-len * 0.56, w * 1.55);
    ctx.lineTo(-len * 0.63, w * 1.5);
    ctx.lineTo(-len * 0.5, w * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  // Cuerpo
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(len * 0.5, 0);
    ctx.quadraticCurveTo(len * 0.36, -w * 0.62, len * 0.2, -w * 0.55);
    ctx.lineTo(-len * 0.5, -w * 0.5);
    ctx.lineTo(-len * 0.5, w * 0.5);
    ctx.lineTo(len * 0.2, w * 0.55);
    ctx.quadraticCurveTo(len * 0.36, w * 0.62, len * 0.5, 0);
  };
  body();
  ctx.fillStyle = (look && look.body) || '#eef1f5';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.stroke();
  // Dibujo del aspecto: manchas de camuflaje, rayo, vetas de plasma o franja
  const pat = look && look.pattern;
  if (pat === 'manchas') {
    ctx.fillStyle = look.spots;
    for (const [px, py, rx] of [[-0.3, -0.18, 0.09], [-0.05, 0.16, 0.11], [0.12, -0.2, 0.07]]) {
      ctx.beginPath();
      ctx.ellipse(len * px, w * py, len * rx, w * 0.24, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pat === 'rayo') {
    ctx.strokeStyle = look.stripe;
    ctx.lineWidth = Math.max(1, w * 0.2);
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(-len * 0.42, -w * 0.1);
    ctx.lineTo(-len * 0.2, w * 0.22);
    ctx.lineTo(-len * 0.12, -w * 0.18);
    ctx.lineTo(len * 0.1, w * 0.14);
    ctx.stroke();
  } else if (pat === 'vetas') {
    ctx.strokeStyle = look.stripe;
    ctx.lineWidth = Math.max(0.8, w * 0.12);
    ctx.beginPath();
    ctx.moveTo(-len * 0.46, 0);
    ctx.lineTo(len * 0.22, 0);
    ctx.moveTo(-len * 0.3, -w * 0.32);
    ctx.lineTo(len * 0.05, -w * 0.32);
    ctx.moveTo(-len * 0.3, w * 0.32);
    ctx.lineTo(len * 0.05, w * 0.32);
    ctx.stroke();
  } else if (look && look.stripe) {
    ctx.fillStyle = look.stripe;
    ctx.fillRect(-len * 0.12, -w * 0.5, len * 0.1, w);
  }
  // Juntas de los tramos del cuerpo y el anillo de la cola
  if (big) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(-len * 0.3, -w * 0.5, Math.max(1, len * 0.012), w);
    ctx.fillRect(len * 0.06, -w * 0.52, Math.max(1, len * 0.012), w * 1.04);
    ctx.fillStyle = fins;
    ctx.fillRect(-len * 0.5, -w * 0.5, len * 0.05, w);
  }
  // El cilindro: brillo arriba y sombra abajo (la luz cae de arriba)
  ctx.fillStyle = look && look.pattern === 'brillo' ? 'rgba(255, 252, 225, 0.7)' : 'rgba(255, 255, 255, 0.34)';
  ctx.fillRect(-len * 0.46, -w * 0.36, len * 0.66, w * 0.13);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
  ctx.fillRect(-len * 0.5, w * 0.2, len * 0.72, w * 0.3);
  // Ojiva con el color del lanzador (o la del aspecto), con su brillo
  ctx.beginPath();
  ctx.moveTo(len * 0.5, 0);
  ctx.quadraticCurveTo(len * 0.36, -w * 0.62, len * 0.24, -w * 0.56);
  ctx.lineTo(len * 0.24, w * 0.56);
  ctx.quadraticCurveTo(len * 0.36, w * 0.62, len * 0.5, 0);
  ctx.fillStyle = (look && look.nose) || color;
  ctx.fill();
  if (big) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.beginPath();
    ctx.moveTo(len * 0.5, 0);
    ctx.quadraticCurveTo(len * 0.36, w * 0.62, len * 0.24, w * 0.56);
    ctx.lineTo(len * 0.24, w * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.ellipse(len * 0.33, -w * 0.24, len * 0.06, w * 0.09, 0.25, 0, Math.PI * 2);
    ctx.fill();
    // Anillo entre la ojiva y el cuerpo
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(len * 0.225, -w * 0.56, Math.max(1, len * 0.018), w * 1.12);
  }
  // Perfil
  body();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.stroke();
  ctx.restore();
}
