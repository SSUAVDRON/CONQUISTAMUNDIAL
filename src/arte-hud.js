// Ilustración del ayuntamiento para el HUD de la partida (doc-2.6): un
// castillo de piedra en un montículo de hierba, con torres de tejado cónico,
// torre del homenaje almenada, portón y estandartes. Cambia con el nivel: los
// tejados pasan de pizarra a teja, azul y oro, y aparecen más torres y
// remates dorados. Solo canvas 2D (en unidades de una caja de 100×100).

import { CAPITAL_TIERS, capitalTier } from './capital-tier.js';
import { drawMiniature } from './atlas-edificios.js';

/** Tejado de cada tramo: claro, medio y oscuro. */
const TEJADOS = [
  ['#8fa0be', '#5e6f8f', '#36425a'], // piedra: pizarra
  ['#e0775a', '#b4432f', '#6b2014'], // bronce: teja
  ['#7fb0ec', '#3d6fb6', '#1d3a66'], // plata: azul
  ['#ffe28a', '#e0a530', '#8a5a10'], // oro
  ['#fff0a8', '#f2bb36', '#9a6410'], // oro real
  ['#fff8d0', '#ffd75a', '#b07a12'], // ciudadela dorada
];

function piedra(ctx, x, y, w, h) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#f1e6cc');
  g.addColorStop(0.55, '#cdb68c');
  g.addColorStop(1, '#9c855e');
  return g;
}

function almenas(ctx, x, y, w, n, h = 4) {
  const paso = w / (n * 2 - 1);
  for (let i = 0; i < n; i++) {
    const mx = x + i * paso * 2;
    ctx.fillRect(mx, y - h, paso, h);
    ctx.strokeRect(mx, y - h, paso, h);
  }
}

function hiladas(ctx, x, y, w, h, alto = 5) {
  ctx.save();
  ctx.strokeStyle = 'rgba(80, 58, 30, 0.28)';
  ctx.lineWidth = 0.6;
  for (let yy = y + alto, f = 0; yy < y + h - 0.5; yy += alto, f++) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, yy);
    ctx.lineTo(x + w - 0.5, yy);
    ctx.stroke();
    for (let xx = x + (f % 2 ? 3 : 6); xx < x + w - 1; xx += 7) {
      ctx.beginPath();
      ctx.moveTo(xx, yy - alto);
      ctx.lineTo(xx, yy);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function bandera(ctx, x, y, alto, color, t) {
  ctx.strokeStyle = '#3a2a16';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - alto);
  ctx.stroke();
  const ola = Math.sin(t * 3) * 1.2;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - alto);
  ctx.quadraticCurveTo(x + 6, y - alto - 2 + ola, x + 12, y - alto + 1);
  ctx.lineTo(x + 12, y - alto + 7);
  ctx.quadraticCurveTo(x + 6, y - alto + 5 + ola, x, y - alto + 7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.lineWidth = 0.7;
  ctx.stroke();
  // estrella dorada
  ctx.fillStyle = '#ffd36b';
  const sx = x + 6;
  const sy = y - alto + 3.6 + ola * 0.5;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 1.1 : 2.4;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

function torre(ctx, x, y, w, h, tejado, oro, t) {
  // Cuerpo cilíndrico
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, '#f4ead2');
  g.addColorStop(0.45, '#d8c39a');
  g.addColorStop(1, '#8f7854');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  hiladas(ctx, x, y, w, h, 4.5);
  ctx.strokeStyle = '#4a3820';
  ctx.lineWidth = 1.1;
  ctx.strokeRect(x, y, w, h);
  // Base redondeada
  ctx.fillStyle = '#9c855e';
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h, w / 2, 2.2, 0, 0, Math.PI);
  ctx.fill();
  ctx.stroke();
  // Ventana encendida
  ctx.fillStyle = '#2a1c0c';
  ctx.fillRect(x + w / 2 - 1.6, y + h * 0.35, 3.2, 5);
  ctx.fillStyle = 'rgba(255, 196, 90, 0.85)';
  ctx.fillRect(x + w / 2 - 1, y + h * 0.35 + 1, 2, 3.4);
  // Tejado cónico
  const ap = y - w * 1.15;
  const rg = ctx.createLinearGradient(x - 2, 0, x + w + 2, 0);
  rg.addColorStop(0, tejado[0]);
  rg.addColorStop(0.5, tejado[1]);
  rg.addColorStop(1, tejado[2]);
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(x - 2, y + 1);
  ctx.lineTo(x + w / 2, ap);
  ctx.lineTo(x + w + 2, y + 1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2a1c0c';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  if (oro) {
    ctx.strokeStyle = '#ffd36b';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - 2, y + 1);
    ctx.lineTo(x + w + 2, y + 1);
    ctx.stroke();
  }
  bandera(ctx, x + w / 2, ap, 7, '#c0392b', t);
}

/**
 * Castillo del ayuntamiento de nivel `lvl` centrado en (cx, cy) en una caja
 * de `size`. opts: { fundado (false: boceto en gris), t (segundos, para la
 * bandera), bandera (su color; en el mapa, el del dueño) }.
 */
export function drawCastillo(ctx, cx, cy, size, lvl = 0, opts = {}) {
  const fundado = opts.fundado !== false;
  // Sin fundar: el boceto en gris azulado (en un lienzo aparte, para que no se
  // transparenten unas piezas a través de otras)
  if (!fundado && typeof document !== 'undefined') {
    const px = Math.max(8, Math.ceil(size * 2));
    const c = document.createElement('canvas');
    c.width = c.height = px;
    const g = c.getContext('2d');
    drawCastillo(g, px / 2, px / 2, px, lvl, { ...opts, fundado: true });
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(70, 82, 110, 0.72)';
    g.fillRect(0, 0, px, px);
    ctx.save();
    ctx.globalAlpha *= 0.85;
    ctx.drawImage(c, cx - size / 2, cy - size / 2, size, size);
    ctx.restore();
    return;
  }
  if (drawMiniature(ctx, 'capital', cx, cy, size, lvl, opts.bandera, opts.propio)) return;
  const t = opts.t || 0;
  const tier = capitalTier(lvl);
  const tejado = TEJADOS[Math.min(tier, TEJADOS.length - 1)];
  const oro = tier >= 3;
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round';
  // Sombra y montículo
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(50, 88, 44, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b4a28';
  ctx.beginPath();
  ctx.ellipse(50, 84, 45, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  const hierba = ctx.createRadialGradient(42, 76, 4, 50, 80, 46);
  hierba.addColorStop(0, '#8fcf5f');
  hierba.addColorStop(1, '#3f7a2c');
  ctx.fillStyle = hierba;
  ctx.beginPath();
  ctx.ellipse(50, 80, 45, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  // Torres de atrás (desde el nivel de plata)
  if (tier >= 2) {
    torre(ctx, 25, 42, 9, 24, tejado, oro, t + 1);
    torre(ctx, 66, 42, 9, 24, tejado, oro, t + 2);
  }
  // Torre del homenaje
  ctx.fillStyle = piedra(ctx, 37, 26, 26, 40);
  ctx.fillRect(37, 26, 26, 40);
  hiladas(ctx, 37, 26, 26, 40);
  ctx.strokeStyle = '#4a3820';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(37, 26, 26, 40);
  ctx.fillStyle = '#e3d2ac';
  almenas(ctx, 36, 26, 28, 5, 4.5);
  if (oro) {
    ctx.fillStyle = '#ffd36b';
    ctx.fillRect(36, 25.2, 28, 1.6);
  }
  // Ventanas y estandartes de la torre
  ctx.fillStyle = '#2a1c0c';
  for (const wx of [43, 54]) {
    ctx.beginPath();
    ctx.moveTo(wx, 40);
    ctx.lineTo(wx, 35);
    ctx.arc(wx + 1.6, 35, 1.6, Math.PI, 0);
    ctx.lineTo(wx + 3.2, 40);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 196, 90, 0.8)';
  ctx.fillRect(43.6, 36, 2, 3.4);
  ctx.fillRect(54.6, 36, 2, 3.4);
  for (const bx of [39.5, 57.5]) {
    ctx.fillStyle = '#b3261e';
    ctx.beginPath();
    ctx.moveTo(bx, 44);
    ctx.lineTo(bx + 3.5, 44);
    ctx.lineTo(bx + 3.5, 53);
    ctx.lineTo(bx + 1.75, 51.4);
    ctx.lineTo(bx, 53);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd36b';
    ctx.fillRect(bx + 1.1, 46.4, 1.3, 1.3);
  }
  bandera(ctx, 50, 21.5, 15, opts.bandera || '#c0392b', t); // (en el mapa, del color de su dueño)
  // Muralla delantera con almenas
  ctx.fillStyle = piedra(ctx, 16, 56, 68, 22);
  ctx.fillRect(16, 56, 68, 22);
  hiladas(ctx, 16, 56, 68, 22);
  ctx.strokeStyle = '#4a3820';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(16, 56, 68, 22);
  ctx.fillStyle = '#e3d2ac';
  almenas(ctx, 16, 56, 68, 9, 4);
  if (oro) {
    ctx.fillStyle = '#ffd36b';
    ctx.fillRect(16, 55.3, 68, 1.4);
  }
  // Portón: arco de piedra, madera y rastrillo
  ctx.fillStyle = '#8f7854';
  ctx.beginPath();
  ctx.moveTo(41, 78);
  ctx.lineTo(41, 67);
  ctx.arc(50, 67, 9, Math.PI, 0);
  ctx.lineTo(59, 78);
  ctx.closePath();
  ctx.fill();
  const madera = ctx.createLinearGradient(43, 60, 57, 78);
  madera.addColorStop(0, '#6b4424');
  madera.addColorStop(1, '#3a2312');
  ctx.fillStyle = madera;
  ctx.beginPath();
  ctx.moveTo(43.5, 78);
  ctx.lineTo(43.5, 67.5);
  ctx.arc(50, 67.5, 6.5, Math.PI, 0);
  ctx.lineTo(56.5, 78);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 12, 4, 0.75)';
  ctx.lineWidth = 0.8;
  for (const gx of [46, 48.7, 51.3, 54]) {
    ctx.beginPath();
    ctx.moveTo(gx, 62);
    ctx.lineTo(gx, 78);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(43.5, 71);
  ctx.lineTo(56.5, 71);
  ctx.stroke();
  // Torres de las esquinas
  torre(ctx, 9, 46, 14, 34, tejado, oro, t + 0.5);
  torre(ctx, 77, 46, 14, 34, tejado, oro, t + 1.5);
  // Estandarte con el escudo sobre el portón (desde bronce)
  if (tier >= 1) {
    ctx.fillStyle = '#b3261e';
    ctx.beginPath();
    ctx.moveTo(46.5, 58.5);
    ctx.lineTo(53.5, 58.5);
    ctx.lineTo(53.5, 63);
    ctx.lineTo(50, 65.5);
    ctx.lineTo(46.5, 63);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = oro ? '#ffd36b' : '#e3d2ac';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
  // Brillo de los tramos dorados
  const glow = CAPITAL_TIERS[tier].glow;
  if (fundado && glow > 0.3) {
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(50, 45, 4, 50, 50, 46);
    halo.addColorStop(0, `rgba(255, 214, 110, ${(glow * 0.35).toFixed(3)})`);
    halo.addColorStop(1, 'rgba(255, 214, 110, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 100, 100);
  }
  ctx.restore();
}
