// Escaparate de los aspectos que se ven en el mapa (edificios, barcos y
// bombas): una escena pequeña con lo que cambia ese aspecto, para las fichas
// de la tienda, las cartas de los cofres y la colección. El icono suelto se
// quedaba pequeño y plano en una ficha grande; aquí salen tres edificios
// sobre un trozo de tu territorio, el buque y la lancha navegando con su
// estela, o el misil en vuelo con su llama y su humo. Se pinta una vez (no se
// anima) con los mismos dibujos que usa la partida, en tu color.

import { drawBuildingReal } from './icons.js';
import { drawTransport, drawWarship } from './barcos.js';
import { drawMissileSprite } from './fx.js';

const TAU = Math.PI * 2;

/** Categorías de la colección que tienen escaparate. */
export const SKIN_CATS = new Set(['edificios', 'barcos', 'bombas']);

/** Un trozo de territorio (tu color, con su orilla clara y su sombra). */
function patch(ctx, cx, cy, rx, ry, color) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy + ry * 0.2, rx * 1.02, ry, 0, 0, TAU);
  ctx.fillStyle = 'rgba(0, 6, 16, 0.42)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
  // Relieve: más claro arriba, más oscuro hacia el borde de abajo
  const g = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.2)');
  g.addColorStop(0.5, 'rgba(8, 14, 30, 0.18)');
  g.addColorStop(1, 'rgba(8, 14, 30, 0.5)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(1, ry * 0.07);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.stroke();
  ctx.restore();
}

/** Un edificio con su sombra en el suelo. */
function plate(ctx, kind, x, y, size, color, look, outline = false) {
  ctx.beginPath();
  ctx.ellipse(x + size * 0.03, y + size * 0.5, size * 0.44, size * 0.12, 0, 0, TAU);
  ctx.fillStyle = 'rgba(0, 6, 16, 0.4)';
  ctx.fill();
  drawBuildingReal(ctx, kind, x, y, size, { ring: color, skin: look, outline });
}

/** Un disco de mar con unas olas (los barcos van encima, recortados a él). */
function sea(ctx, cx, cy, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  const g = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
  g.addColorStop(0, '#3a8fd0');
  g.addColorStop(1, '#154a85');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = Math.max(1, ry * 0.035);
  ctx.lineCap = 'round';
  for (const [fx, fy] of [[-0.62, -0.3], [0.5, -0.52], [0.62, 0.42], [-0.38, 0.6], [0.02, -0.72]]) {
    const x = cx + rx * fx;
    const y = cy + ry * fy;
    const s = rx * 0.07;
    ctx.beginPath();
    ctx.moveTo(x - s * 2, y);
    ctx.quadraticCurveTo(x - s, y - s, x, y);
    ctx.quadraticCurveTo(x + s, y + s, x + s * 2, y);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Pinta el escaparate de un aspecto en una caja de `w` × `h` px.
 * `cat`: 'edificios' | 'barcos' | 'bombas'; `look`: el del aspecto
 * (skins.js; null = el estándar); `color`: el del jugador.
 */
export function drawSkinShowcase(ctx, cat, look, w, h, color = '#3d9cff') {
  const s = Math.min(w, h);
  const cx = w / 2;
  if (cat === 'edificios') {
    // La ciudad delante y, detrás a los lados, el puerto y la fábrica (más separados si la caja es ancha)
    const dx = Math.min(w * 0.31, s * 0.46);
    patch(ctx, cx, h * 0.7, Math.min(w * 0.47, s * 0.74), h * 0.22, color);
    const back = s * 0.36;
    plate(ctx, 'port', cx - dx, h * 0.36, back, color, look);
    plate(ctx, 'factory', cx + dx, h * 0.36, back, color, look);
    plate(ctx, 'city', cx, h * 0.58, s * 0.5, color, look, true);
  } else if (cat === 'barcos') {
    const cy = h * 0.54;
    const rx = Math.min(w * 0.48, s * 0.62);
    const ry = h * 0.38;
    // Resplandor del agua bajo los cascos que brillan
    if (look && look.glow) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx * 1.15);
      g.addColorStop(0, 'rgba(95, 255, 224, 0.28)');
      g.addColorStop(1, 'rgba(95, 255, 224, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - rx * 1.2, cy - rx * 1.2, rx * 2.4, rx * 2.4);
      ctx.restore();
    }
    sea(ctx, cx, cy, rx, ry);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
    ctx.clip();
    drawTransport(ctx, cx - s * 0.2, cy - s * 0.17, -0.42, s * 0.3, color, false, 1, look);
    drawWarship(ctx, cx + s * 0.07, cy + s * 0.07, -0.42, s * 0.27, color, false, null, 1, { look });
    ctx.restore();
    // Orilla clara del disco
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
    ctx.lineWidth = Math.max(1, s * 0.016);
    ctx.strokeStyle = 'rgba(190, 228, 255, 0.55)';
    ctx.stroke();
  } else if (cat === 'bombas') {
    const ang = -0.62;
    const len = s * (w > s * 1.2 ? 0.7 : 0.6);
    const mx = cx + s * 0.1;
    const my = h * 0.42;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    // Estela de humo, cada vez más ancha y más tenue hacia atrás
    for (let i = 5; i >= 0; i--) {
      const d = len * (0.78 + i * 0.13);
      const r = len * (0.07 + i * 0.022);
      ctx.beginPath();
      ctx.arc(mx - dx * d + Math.sin(i * 2.1) * len * 0.02, my - dy * d + Math.cos(i * 1.7) * len * 0.02, r, 0, TAU);
      ctx.fillStyle = `rgba(226, 233, 242, ${0.3 - i * 0.045})`;
      ctx.fill();
    }
    // Rayas de velocidad
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = Math.max(1, s * 0.012);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [o, a, b] of [[-0.3, 0.1, 0.42], [0.3, -0.05, 0.3], [-0.42, -0.35, -0.1]]) {
      const ox = -dy * len * o;
      const oy = dx * len * o;
      ctx.moveTo(mx + ox - dx * len * b, my + oy - dy * len * b);
      ctx.lineTo(mx + ox - dx * len * a, my + oy - dy * len * a);
    }
    ctx.stroke();
    drawMissileSprite(ctx, mx, my, ang, len, color, 0.3, look);
  }
}

/**
 * El escaparate ya pintado: un lienzo de `px` de alto y `px * ratio` de
 * ancho (al doble de resolución, para pantallas densas).
 */
export function skinShowcase(cat, look, px, color, ratio = 1) {
  const w = Math.round(px * ratio);
  const c = document.createElement('canvas');
  c.width = w * 2;
  c.height = px * 2;
  c.style.width = `${w}px`;
  c.style.height = `${px}px`;
  c.setAttribute('aria-hidden', 'true');
  c.className = 'skin-escena';
  const g = c.getContext('2d');
  g.scale(2, 2);
  drawSkinShowcase(g, cat, look, w, px, color);
  return c;
}
