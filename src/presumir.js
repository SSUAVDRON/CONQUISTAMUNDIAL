// Presumir: tu tarjeta de rango como imagen de 1080×1350 (la proporción de
// las historias y los chats del móvil) para compartirla o guardarla. Lleva tu
// insignia grande con la luz de tu liga, tu liga y tus PL, tu emblema, tu
// nombre y las cifras de la temporada. Se dibuja en el momento (no se guarda).
import { PLACEMENT_GAMES, UNRANKED, drawBadge, inPlacement, rankOf, rankArtReady, whenRankArt } from './rangos.js';
import { drawEmblemFramed } from './icons.js';

const W = 1080;
const H = 1350;
const GOLD = '#e9b955';

/** Espera a que estén la fuente de los títulos y los emblemas de liga (como mucho ~2,5 s). */
async function ready(needArt) {
  const waits = [];
  if (document.fonts?.load) waits.push(document.fonts.load('900 64px Cinzel').catch(() => {}), document.fonts.load('800 40px Cinzel').catch(() => {}));
  if (needArt && !rankArtReady()) waits.push(new Promise((res) => whenRankArt(res)));
  await Promise.race([Promise.all(waits), new Promise((res) => setTimeout(res, 2500))]);
}

const rgba = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Texto con espaciado entre letras (si el navegador lo admite) y ajustado a `max` px de ancho. */
function text(ctx, s, x, y, { font, size, color, max = W - 160, spacing = 0, align = 'center', glow = null }) {
  let px = size;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  do {
    ctx.font = font.replace('{px}', `${px}px`);
    if (ctx.measureText(s).width <= max) break;
    px -= 2;
  } while (px > 12);
  ctx.save();
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = px * 0.45;
  }
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
  ctx.restore();
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  return px;
}

/**
 * Dibuja la tarjeta y la devuelve en PNG.
 * d: { r (rango de la cola), cola ('ia'|'sala'), temporada (texto), nombre,
 *      colorNombre, titulo, nivel, emblema, marco, racha, mejor (texto) }
 */
export async function rankCard(d) {
  const r = d.r;
  const placing = inPlacement(r);
  const k = rankOf(r.puntos);
  await ready(!placing);
  const col = placing ? UNRANKED.color : k.league.color;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  // Fondo: noche con la luz de tu liga detrás de la insignia, haces y una mesa de guerra cuadriculada
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#150c27');
  bg.addColorStop(0.55, '#0a1121');
  bg.addColorStop(1, '#0d0819');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, H);
    ctx.stroke();
  }
  for (let y = 0; y <= H; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(W, y + 0.5);
    ctx.stroke();
  }
  const cx = W / 2;
  const cy = 575;
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 24; i++) {
    ctx.rotate((Math.PI * 2) / 24);
    const g = ctx.createLinearGradient(0, 0, 0, -760);
    g.addColorStop(0, rgba(col, i % 2 ? 0.16 : 0.1));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-26, -760);
    ctx.lineTo(26, -760);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  const glow = ctx.createRadialGradient(cx, cy, 30, cx, cy, 520);
  glow.addColorStop(0, rgba(col, 0.42));
  glow.addColorStop(0.55, rgba(col, 0.12));
  glow.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  const foot = ctx.createLinearGradient(0, H * 0.62, 0, H);
  foot.addColorStop(0, 'rgba(0, 0, 0, 0)');
  foot.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
  ctx.fillStyle = foot;
  ctx.fillRect(0, 0, W, H);

  // Marco doble del color de tu liga
  ctx.lineWidth = 5;
  ctx.strokeStyle = rgba(col, 0.75);
  roundRect(ctx, 26, 26, W - 52, H - 52, 40);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = rgba(col, 0.25);
  roundRect(ctx, 44, 44, W - 88, H - 88, 28);
  ctx.stroke();

  // Cabecera: la marca, la cola y la temporada
  const gold = ctx.createLinearGradient(0, 70, 0, 140);
  gold.addColorStop(0, '#fff1c2');
  gold.addColorStop(0.5, '#f2c45a');
  gold.addColorStop(1, '#b07a1c');
  text(ctx, 'TRINCHERA', cx, 128, { font: '900 {px} Cinzel, Georgia, serif', size: 70, color: gold, spacing: 10, glow: 'rgba(233, 185, 85, 0.45)' });
  text(ctx, `COMPETITIVO · ${d.cola === 'sala' ? 'EN LÍNEA' : 'CONTRA LA IA'}`, cx, 174, { font: '800 {px} Cinzel, Georgia, serif', size: 26, color: GOLD, spacing: 5 });
  text(ctx, d.temporada, cx, 212, { font: '600 {px} system-ui, sans-serif', size: 24, color: 'rgba(225, 218, 245, 0.8)' });

  // La insignia, grande (con su cinta de división debajo)
  drawBadge(ctx, cx, cy, 470, placing ? null : k.league, placing ? 0 : k.div, { shine: NaN, t: 0, ...(placing ? { placement: r.colocacion } : {}) });

  // Tu liga y tus PL, con su barra
  const label = placing ? 'SIN CLASIFICAR' : k.label.toUpperCase();
  text(ctx, label, cx, 936, { font: '900 {px} Cinzel, Georgia, serif', size: 88, color: `rgb(${col.join(',')})`, spacing: 4, glow: rgba(col, 0.6) });
  const pl = placing ? `Colocación: ${r.colocacion} de ${PLACEMENT_GAMES} partidas` : k.league.apex ? `${k.pl.toLocaleString('es-ES')} PL` : `${k.pl} / 100 PL`;
  text(ctx, pl, cx, 988, { font: '800 {px} system-ui, sans-serif', size: 40, color: '#ffffff' });
  const frac = placing ? r.colocacion / PLACEMENT_GAMES : k.league.apex ? Math.min(1, k.pl / 300) : k.pl / 100;
  const bw = 600;
  const bx = cx - bw / 2;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  roundRect(ctx, bx, 1008, bw, 14, 7);
  ctx.fill();
  if (frac > 0) {
    const bar = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    bar.addColorStop(0, rgba(col, 0.6));
    bar.addColorStop(1, `rgb(${col.join(',')})`);
    ctx.save();
    ctx.shadowColor = rgba(col, 0.8);
    ctx.shadowBlur = 16;
    ctx.fillStyle = bar;
    roundRect(ctx, bx, 1008, Math.max(14, bw * Math.min(1, frac)), 14, 7);
    ctx.fill();
    ctx.restore();
  }

  // Tú: emblema con su marco, nombre y título
  const nameY = 1096;
  ctx.font = '800 46px Cinzel, Georgia, serif';
  const nameW = Math.min(620, ctx.measureText(d.nombre).width);
  const ex = cx - (nameW + 104) / 2 + 40;
  drawEmblemFramed(ctx, d.emblema, d.marco, ex, nameY - 22, 108);
  text(ctx, d.nombre, ex + 64, nameY - 4, { font: '800 {px} Cinzel, Georgia, serif', size: 46, color: d.colorNombre || '#ffffff', max: 620, align: 'left', glow: 'rgba(0, 0, 0, 0.8)' });
  text(ctx, `${d.titulo} · Nivel ${d.nivel}`, ex + 64, nameY + 34, { font: '600 {px} system-ui, sans-serif', size: 24, color: 'rgba(255, 255, 255, 0.7)', max: 620, align: 'left' });

  // Las cifras de la temporada, en cuatro fichas
  const pct = r.partidas ? Math.round((r.victorias / r.partidas) * 100) : 0;
  const stats = [
    [String(r.victorias), r.victorias === 1 ? 'victoria' : 'victorias'],
    [`${pct} %`, 'de victorias'],
    [d.racha > 1 ? `${d.racha}` : String(r.partidas), d.racha > 1 ? 'seguidas' : 'partidas'],
    [d.mejor, 'mejor rango'],
  ];
  const sw = 222;
  const gap = 18;
  let sx = cx - (stats.length * sw + (stats.length - 1) * gap) / 2;
  for (const [v, l] of stats) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    roundRect(ctx, sx, 1150, sw, 82, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, v, sx + sw / 2, 1192, { font: '800 {px} system-ui, sans-serif', size: 34, color: '#ffffff', max: sw - 24 });
    text(ctx, l, sx + sw / 2, 1218, { font: '600 {px} system-ui, sans-serif', size: 19, color: 'rgba(255, 255, 255, 0.6)', max: sw - 24 });
    sx += sw + gap;
  }
  text(ctx, '¿Te atreves a alcanzarme?', cx, 1278, { font: '800 {px} Cinzel, Georgia, serif', size: 26, color: GOLD, spacing: 2 });

  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('sin imagen'))), 'image/png'));
}
