import { capitalTier } from './capital-tier.js';

// La primera fila (192 px) contiene las seis capitales. Las dos siguientes
// (96 px) contienen tres series de seis edificios ordenadas por nivel.
const kinds = ['city', 'port', 'factory', 'fort', 'sam', 'silo'];
const atlas = typeof document === 'undefined' ? null : document.getElementById?.('atlas-edificios');
let ready = false;

export function atlasReady() {
  if (!ready && atlas?.complete && atlas.naturalWidth === 1152 && atlas.naturalHeight === 384) ready = true;
  return ready;
}

/**
 * Pide la imagen, si no se ha pedido ya. La portada no la enseña: se baja al
 * abrirse el menú o al empezar una partida, lo que llegue antes.
 */
export function pideAtlas() {
  const src = atlas?.dataset?.src;
  if (src && !atlas.getAttribute('src')) atlas.src = src;
}

export function whenAtlasLoads(repaint) {
  if (atlas && !atlasReady()) atlas.addEventListener('load', repaint, { once: true });
}

export function buildingCell(kind, level) {
  if (kind === 'capital') return [capitalTier(level) * 192, 0, 192];
  const index = kinds.indexOf(kind);
  if (index < 0) return null;
  const n = index + 6 * (Math.min(3, Math.max(1, level || 1)) - 1);
  return [(n % 12) * 96, 192 + Math.floor(n / 12) * 96, 96];
}

// Solo se compone al crear el icono en caché o al mostrar una previsualización.
// Las peanas de color se mantienen separadas del dibujo para cualquier nación.
export function drawMiniature(ctx, kind, x, y, size, level, ring = null, mine = false) {
  if (!atlasReady()) return false;
  const cell = buildingCell(kind, level);
  if (!cell) return false;
  const [u, v, side] = cell;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (ring) {
    ctx.beginPath();
    ctx.ellipse(x, y + size * .39, size * .54, size * .16, 0, 0, Math.PI * 2);
    ctx.strokeStyle = mine ? '#fffade' : '#101e32';
    ctx.lineWidth = Math.max(1.3, size * .065);
    ctx.stroke();
    ctx.fillStyle = ring;
    ctx.fill();
    y -= size * .055;
  }
  ctx.drawImage(atlas, u, v, side, side, x - size / 2, y - size / 2, size, size);
  ctx.restore();
  return true;
}
