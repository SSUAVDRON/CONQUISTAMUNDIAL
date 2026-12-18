// Iconos de edificios dibujados con primitivas de canvas. Se usan igual en el
// mapa y en los botones de construcción, así siempre coinciden.
import { CAPITAL_TIERS, capitalTier } from './capital-tier.js';
import { drawMiniature } from './atlas-edificios.js';
import { FLAG_COLS, FLAG_H, FLAG_INDEX, FLAG_SPRITE, FLAG_W } from './banderas.js';
import { POI_TYPES } from './estrategia.js';
import { EXTRA_COLS, EXTRA_H, EXTRA_INDEX, EXTRA_SPRITE, EXTRA_W, FLAG_CATALOG } from './banderas-extra.js';
import { FRAME_EXTENT, SYMBOLS as EMBLEM_SYMBOL_ART, makeCanvas, paintEmblem, paintFrame, paintFrameBack } from './arte-emblemas.js';

const TAU = Math.PI * 2;

/**
 * Dibuja el icono de `kind` centrado en (cx, cy) con tamaño `size` px.
 * `disc` (opcional) pinta un círculo de fondo; `ring` su contorno.
 */
/**
 * Triángulo equilátero con la punta arriba y las esquinas redondeadas,
 * centrado en (0, 0) con «radio» `R` (del centro a cada vértice).
 */
function roundedTriangle(ctx, R, r) {
  const pts = [0, 1, 2].map((i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
    return [Math.cos(a) * R, Math.sin(a) * R + R * 0.18];
  });
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(pts[2], pts[0]);
  ctx.moveTo(start[0], start[1]);
  for (let i = 0; i < 3; i++) {
    const p = pts[i];
    const n = pts[(i + 1) % 3];
    ctx.arcTo(p[0], p[1], n[0], n[1], r);
  }
  ctx.closePath();
}

/** Polígono con las esquinas redondeadas (radio `r`), en el trazo actual. */
function roundedPoly(ctx, pts, r) {
  const n = pts.length;
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(pts[n - 1], pts[0]);
  ctx.moveTo(start[0], start[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    ctx.arcTo(p[0], p[1], q[0], q[1], r);
  }
  ctx.closePath();
}

/**
 * Silueta de una insignia del mapa, de «radio» R (las medidas van en
 * proporción): 'muralla' (escudo con almenas: la capital), 'rombo' (puntos
 * estratégicos), 'hex' (lugares de interés), 'placa' (cuadrado redondeado:
 * edificios), 'escudo' o 'disco'. Antes casi todo eran discos.
 */
export function badgePath(ctx, shape, R) {
  ctx.beginPath();
  const k = R / 10;
  if (shape === 'muralla') {
    // Escudo con tres almenas arriba (el relieve de una muralla)
    const pts = [
      [-9.6, 0.6], [-9.6, -10.2], [-5.9, -10.2], [-5.9, -7.4], [-1.9, -7.4], [-1.9, -10.2],
      [1.9, -10.2], [1.9, -7.4], [5.9, -7.4], [5.9, -10.2], [9.6, -10.2], [9.6, 0.6],
    ];
    ctx.moveTo(pts[0][0] * k, pts[0][1] * k);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * k, pts[i][1] * k);
    ctx.quadraticCurveTo(9.3 * k, 7.6 * k, 0, 10.9 * k);
    ctx.quadraticCurveTo(-9.3 * k, 7.6 * k, -9.6 * k, 0.6 * k);
    ctx.closePath();
  } else if (shape === 'rombo') {
    roundedPoly(ctx, [[0, -11 * k], [11 * k, 0], [0, 11 * k], [-11 * k, 0]], 2.6 * k);
  } else if (shape === 'hex') {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      pts.push([Math.cos(a) * 10.6 * k, Math.sin(a) * 10.6 * k]);
    }
    roundedPoly(ctx, pts, 2 * k);
  } else if (shape === 'placa') {
    ctx.roundRect(-9.2 * k, -9.2 * k, 18.4 * k, 18.4 * k, 4.4 * k);
  } else if (shape === 'escudo') {
    ctx.moveTo(-9.4 * k, -9.2 * k);
    ctx.lineTo(9.4 * k, -9.2 * k);
    ctx.lineTo(9.4 * k, -1 * k);
    ctx.quadraticCurveTo(9 * k, 7 * k, 0, 10.6 * k);
    ctx.quadraticCurveTo(-9 * k, 7 * k, -9.4 * k, -1 * k);
    ctx.closePath();
  } else ctx.arc(0, 0, R, 0, TAU);
}

// --------------------------------------------- iconos de edificios (mapa)
// Pictogramas lisos de un solo color (blanco), sin detalles: un bloque de
// edificios, una fábrica, un ancla, una torre, un misil, un lanzador y un
// barco. En el mapa llevan contorno oscuro y el color del dueño (peana bajo
// ciudad, puerto y fábrica; fondo de la forma en fortaleza, silo y antimisiles).

const GLYPH_DARK = '#141a22';

/** Rectángulo girado `a` radianes alrededor de su centro (cx, cy), como polígono. */
function rotRect(p, cx, cy, w, h, a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < 4; i++) p.lineTo(pts[i][0], pts[i][1]);
  p.closePath();
}

function polyTo(p, pts) {
  p.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]);
  p.closePath();
}

/**
 * Cada pictograma: { fill: Path2D, rule, stroke?: Path2D, lw? } en una caja de
 * 20 × 20 centrada en 0. `rule` 'evenodd' hace huecos (ventanas, puertas).
 */
let GLYPHS = null;
function glyphs() {
  if (GLYPHS) return GLYPHS;
  const city = new Path2D();
  city.rect(-0.6, -8, 7.6, 15); // bloque alto
  city.rect(-8, -2.4, 6.8, 9.4); // bloque bajo
  for (const [x, y] of [[1, -6], [4, -6], [1, -2.6], [4, -2.6], [1, 0.8], [4, 0.8], [-6.6, -0.6], [-3.6, -0.6]]) city.rect(x, y, 2, 2);
  city.rect(-5.2, 3.2, 2.2, 3.8); // puerta

  const factory = new Path2D();
  polyTo(factory, [-8, 7, -8, -2, -4.4, -5, -4.4, -2, -0.8, -5, -0.8, -2, 2.8, -2, 2.8, -8, 5.8, -8, 5.8, 7]);
  for (const x of [-6.4, -2.8]) factory.rect(x, 1, 2, 2);
  factory.rect(3.3, 1, 2, 2);
  factory.moveTo(8.2, -9.4);
  factory.arc(6.6, -9.4, 1.6, 0, TAU);

  const port = new Path2D();
  polyTo(port, [5.8, 1.6, 7.9, 3.6, 4.6, 4]);
  polyTo(port, [-5.8, 1.6, -7.9, 3.6, -4.6, 4]);
  const anchor = new Path2D();
  anchor.moveTo(1.8, -6.2);
  anchor.arc(0, -6.2, 1.8, 0, TAU);
  anchor.moveTo(0, -4.4);
  anchor.lineTo(0, 6.6);
  anchor.moveTo(-3.6, -1.6);
  anchor.lineTo(3.6, -1.6);
  anchor.moveTo(5.9, 1.6);
  anchor.arc(0, 0.4, 6.2, 0.06 * Math.PI, 0.94 * Math.PI);

  const fort = new Path2D();
  polyTo(fort, [-6.4, 7, -6.4, -6, -4, -6, -4, -3.8, -1.2, -3.8, -1.2, -6, 1.2, -6, 1.2, -3.8, 4, -3.8, 4, -6, 6.4, -6, 6.4, 7]);
  fort.moveTo(-2.2, 7);
  fort.lineTo(-2.2, 3);
  fort.arc(0, 3, 2.2, Math.PI, 0);
  fort.lineTo(2.2, 7);
  fort.closePath();
  fort.rect(-0.9, -1.8, 1.8, 2.4);

  const silo = new Path2D();
  polyTo(silo, [0, -9, 2.2, -4, 2.2, 3.4, 4.6, 6.8, 4.6, 7.6, 2.2, 6.4, -2.2, 6.4, -4.6, 7.6, -4.6, 6.8, -2.2, 3.4, -2.2, -4]);

  const sam = new Path2D();
  sam.rect(-7.6, 3, 15.2, 2.6);
  for (const x of [-4.8, 0, 4.8]) {
    sam.moveTo(x + 1.4, 6.4);
    sam.arc(x, 6.4, 1.4, 0, TAU);
  }
  rotRect(sam, 0.2, 0.2, 10.5, 3.8, -0.6); // tubos del lanzador
  for (const off of [-0.95, 0.95]) {
    // puntas de los dos misiles, al final de los tubos
    const a = -0.6;
    const bx = 0.2 + Math.cos(a) * 5.25 - Math.sin(a) * off;
    const by = 0.2 + Math.sin(a) * 5.25 + Math.cos(a) * off;
    const tx = bx + Math.cos(a) * 2.4;
    const ty = by + Math.sin(a) * 2.4;
    const nx = -Math.sin(a) * 0.85;
    const ny = Math.cos(a) * 0.85;
    polyTo(sam, [bx + nx, by + ny, tx, ty, bx - nx, by - ny]);
  }
  sam.rect(-7, -1.6, 1.2, 4.6); // mástil del radar
  sam.moveTo(-3.6, -2.4);
  sam.ellipse(-6.4, -2.4, 2.8, 1.4, -0.4, 0, Math.PI);

  const warship = new Path2D();
  polyTo(warship, [-9.2, 1, 9.2, 1, 6.6, 5.4, -6.6, 5.4]);
  warship.rect(-3.8, -3.2, 5.4, 4.4);
  warship.rect(-1.9, -6.8, 1.4, 3.8);
  rotRect(warship, 4.6, -1.9, 6.2, 1.3, -0.33);

  const missile = new Path2D();
  const m = new DOMMatrix().rotate(45);
  missile.addPath(silo, m);
  // Bomba H: el misil más grande, con un anillo (la explosión mayor)
  const hbomb = new Path2D();
  hbomb.addPath(silo, new DOMMatrix().rotate(45).scale(1.1));
  const hring = new Path2D();
  hring.arc(0, 0, 8.6, 0, Math.PI * 2);
  // MIRV: tres cabezas pequeñas que se separan
  const mirv = new Path2D();
  for (const [x, y] of [[-4.5, 3], [0, -1.5], [4.5, 3]]) mirv.addPath(silo, new DOMMatrix().translate(x, y).rotate(45).scale(0.55));

  // Capital: muralla almenada con dos torres y la torre del homenaje con su bandera
  const capital = new Path2D();
  polyTo(capital, [-9.4, 8, -9.4, -3.4, -7.6, -3.4, -7.6, -1.8, -5.8, -1.8, -5.8, -3.4, -4, -3.4, -4, 0.4, -2.4, 0.4, -2.4, -5.6, 2.4, -5.6, 2.4, 0.4, 4, 0.4, 4, -3.4, 5.8, -3.4, 5.8, -1.8, 7.6, -1.8, 7.6, -3.4, 9.4, -3.4, 9.4, 8]);
  capital.moveTo(-1.6, 8);
  capital.lineTo(-1.6, 4.4);
  capital.arc(0, 4.4, 1.6, Math.PI, 0);
  capital.lineTo(1.6, 8);
  capital.closePath();
  const capFlag = new Path2D();
  capFlag.moveTo(0, -5.6);
  capFlag.lineTo(0, -10.4);
  polyTo(capFlag, [0, -10.4, 4.2, -9.2, 0, -8]);
  // Corona pequeña (las mejoras de la capital)
  const crown = new Path2D();
  polyTo(crown, [-5, -5.4, -5, -9.6, -2.6, -7.4, 0, -10.4, 2.6, -7.4, 5, -9.6, 5, -5.4]);
  // Mejorar la capital (doc-1.7): el castillo con una corona encima
  const capUp = new Path2D();
  capUp.addPath(capital, new DOMMatrix().translate(0, 2.2).scale(0.82));
  capUp.addPath(crown, new DOMMatrix().translate(0, -0.6));

  GLYPHS = {
    capital: { fill: capital, rule: 'evenodd', stroke: capFlag, lw: 1.4 },
    capUp: { fill: capUp, rule: 'evenodd' },
    city: { fill: city, rule: 'evenodd' },
    factory: { fill: factory, rule: 'evenodd' },
    port: { fill: port, rule: 'nonzero', stroke: anchor, lw: 2.2 },
    fort: { fill: fort, rule: 'evenodd' },
    silo: { fill: silo, rule: 'nonzero' },
    sam: { fill: sam, rule: 'nonzero' },
    warship: { fill: warship, rule: 'nonzero' },
    missile: { fill: missile, rule: 'nonzero' },
    hbomb: { fill: hbomb, rule: 'nonzero', stroke: hring, lw: 1.4 },
    mirv: { fill: mirv, rule: 'nonzero' },
  };
  return GLYPHS;
}

/** Pinta un pictograma en `color`; con `outline`, antes un contorno oscuro (se lee sobre cualquier fondo). */
function paintGlyph(ctx, g, color, outline) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (outline) {
    ctx.strokeStyle = GLYPH_DARK;
    ctx.lineWidth = 2.4;
    ctx.stroke(g.fill);
    if (g.stroke) {
      ctx.lineWidth = g.lw + 2.4;
      ctx.stroke(g.stroke);
    }
  }
  ctx.fillStyle = color;
  ctx.fill(g.fill, g.rule);
  if (g.stroke) {
    ctx.strokeStyle = color;
    ctx.lineWidth = g.lw;
    ctx.stroke(g.stroke);
  }
}

/**
 * La barra y el mapa comparten la ilustración. De lejos se usa el pictograma
 * de alto contraste. Los aspectos equipados tienen prioridad sobre el atlas.
 * `ring` identifica al dueño y `outline` añade el filo claro del jugador.
 */
export function drawBuildingReal(ctx, kind, cx, cy, size, { ring = null, outline = false, color = '#ffffff', skin = null, level = 1, compact = false } = {}) {
  if (!skin && !compact && drawMiniature(ctx, kind, cx, cy, size, level, ring, outline)) return;
  const g = glyphs()[kind];
  if (!g) return;
  ctx.save();
  ctx.translate(cx, cy);
  const k = size / 20;
  ctx.scale(k, k);
  if (!ring) {
    ctx.scale(1.05, 1.05);
    paintGlyph(ctx, g, color, false);
    ctx.restore();
    return;
  }
  if (skin) {
    paintSkinnedPlate(ctx, kind, g, ring, outline, skin);
    ctx.restore();
    return;
  }
  const tri = kind === 'sam' || kind === 'silo';
  ctx.beginPath();
  if (tri) roundedTriangle(ctx, 12.5, 2.4);
  else badgePath(ctx, 'placa', 10);
  ctx.fillStyle = 'rgba(30, 34, 42, 0.62)';
  ctx.fill();
  ctx.lineJoin = 'round';
  if (outline) {
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = ring;
  ctx.stroke();
  if (tri) {
    ctx.translate(0, 2.4);
    ctx.scale(0.62, 0.62);
  } else ctx.scale(0.7, 0.7);
  paintGlyph(ctx, g, color === '#ffffff' ? '#eef2f7' : color, false);
  ctx.restore();
}

/** Contorno de la placa de un aspecto de edificio (en la caja de 20 × 20). */
function platePath(ctx, kind, shape) {
  ctx.beginPath();
  if (kind === 'sam' || kind === 'silo') {
    roundedTriangle(ctx, 12.5, 2.4);
    return;
  }
  if (shape === 'hex') {
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i * Math.PI) / 3;
      const x = Math.cos(a) * 10.6;
      const y = Math.sin(a) * 10.6;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
  } else if (shape === 'round') {
    ctx.arc(0, 0, 10.4, 0, TAU);
  } else if (shape === 'shield') {
    ctx.moveTo(-9.4, -9.2);
    ctx.lineTo(9.4, -9.2);
    ctx.lineTo(9.4, -1);
    ctx.quadraticCurveTo(9, 7, 0, 10.6);
    ctx.quadraticCurveTo(-9, 7, -9.4, -1);
    ctx.closePath();
  } else badgePath(ctx, 'placa', 10);
}

/** Aleatorio fijo (las texturas salen siempre iguales). */
function seeded(n) {
  let s = n * 9301 + 49297;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

/**
 * Textura de cada material, dentro de la placa (ya recortada): sillares de
 * piedra, bronce martillado, vetas de mármol, facetas de obsidiana, oro
 * cincelado y cielo de runas.
 */
const MATERIALS = {
  piedra(ctx) {
    const r = seeded(3);
    // Hiladas de sillares con juntas alternas
    ctx.strokeStyle = 'rgba(38, 40, 46, 0.6)';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (let row = 0, y = -10.8; y < 11; row++, y += 3.6) {
      ctx.moveTo(-12, y);
      ctx.lineTo(12, y);
      for (let x = -12 + (row % 2 ? 2.6 : 0); x < 12; x += 5.2) {
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 3.6);
      }
    }
    ctx.stroke();
    // Luz en el canto de arriba de cada sillar y motas de la piedra
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    for (let y = -10.3; y < 11; y += 3.6) {
      ctx.moveTo(-12, y);
      ctx.lineTo(12, y);
    }
    ctx.stroke();
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = r() < 0.5 ? 'rgba(255, 255, 255, 0.16)' : 'rgba(0, 0, 0, 0.18)';
      ctx.fillRect(r() * 22 - 11, r() * 22 - 11, 0.6, 0.6);
    }
  },
  bronce(ctx) {
    // Martillado: hoyuelos con luz arriba a la izquierda y sombra abajo
    for (let i = 0; i < 22; i++) {
      const a = i * 2.39996;
      const d = Math.sqrt(i + 0.5) * 2.05;
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d;
      ctx.fillStyle = 'rgba(60, 30, 8, 0.28)';
      ctx.beginPath();
      ctx.arc(x + 0.25, y + 0.25, 1.05, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 228, 170, 0.3)';
      ctx.beginPath();
      ctx.arc(x - 0.2, y - 0.2, 0.7, 0, TAU);
      ctx.fill();
    }
    // Brillo circular del bruñido
    const g = ctx.createRadialGradient(-3.5, -4, 0, -3.5, -4, 9);
    g.addColorStop(0, 'rgba(255, 240, 200, 0.45)');
    g.addColorStop(1, 'rgba(255, 240, 200, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(-12, -12, 24, 24);
  },
  marmol(ctx) {
    // Vetas grises (unas gruesas y otras finas) y un toque dorado
    const veins = [
      [-12, -6, -4, -9, 2, 1, 12, -2, 0.7],
      [-12, 5, -5, 2, 1, 9, 12, 6, 0.5],
      [-6, -12, -2, -4, -7, 3, -3, 12, 0.35],
      [4, -12, 7, -6, 3, -1, 8, 6, 0.3],
    ];
    for (const [x0, y0, x1, y1, x2, y2, x3, y3, w] of veins) {
      ctx.strokeStyle = 'rgba(110, 112, 124, 0.45)';
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(x1, y1, x2, y2, x3, y3);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(214, 172, 58, 0.45)';
    ctx.lineWidth = 0.3;
    ctx.beginPath();
    ctx.moveTo(-12, 1);
    ctx.bezierCurveTo(-4, -3, 3, 6, 12, 0);
    ctx.stroke();
  },
  obsidiana(ctx, L) {
    // Facetas talladas: triángulos desde el centro, claros y oscuros
    for (let i = 0; i < 6; i++) {
      const a0 = Math.PI / 6 + (i * Math.PI) / 3;
      const a1 = a0 + Math.PI / 3;
      ctx.beginPath();
      ctx.moveTo(0.6, -0.8);
      ctx.lineTo(Math.cos(a0) * 12, Math.sin(a0) * 12);
      ctx.lineTo(Math.cos(a1) * 12, Math.sin(a1) * 12);
      ctx.closePath();
      ctx.fillStyle = i === 3 || i === 4 ? 'rgba(200, 170, 255, 0.16)' : i === 0 || i === 1 ? 'rgba(0, 0, 0, 0.32)' : 'rgba(120, 90, 200, 0.08)';
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(190, 160, 255, 0.35)';
    ctx.lineWidth = 0.35;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i * Math.PI) / 3;
      ctx.moveTo(0.6, -0.8);
      ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
    }
    ctx.stroke();
    // Destellos
    ctx.fillStyle = L.glow;
    for (const [x, y, s] of [[-5, -5.5, 0.9], [4.5, 3.5, 0.6], [-2, 6, 0.5]]) {
      ctx.beginPath();
      ctx.moveTo(x, y - s * 2);
      ctx.lineTo(x + s * 0.5, y - s * 0.5);
      ctx.lineTo(x + s * 2, y);
      ctx.lineTo(x + s * 0.5, y + s * 0.5);
      ctx.lineTo(x, y + s * 2);
      ctx.lineTo(x - s * 0.5, y + s * 0.5);
      ctx.lineTo(x - s * 2, y);
      ctx.lineTo(x - s * 0.5, y - s * 0.5);
      ctx.closePath();
      ctx.fill();
    }
  },
  oro(ctx) {
    // Oro cincelado: rayos finos desde arriba y un filete grabado por dentro
    ctx.strokeStyle = 'rgba(120, 80, 10, 0.25)';
    ctx.lineWidth = 0.35;
    ctx.beginPath();
    for (let i = -6; i <= 6; i++) {
      ctx.moveTo(0, -12);
      ctx.lineTo(i * 2.6, 12);
    }
    ctx.stroke();
    const g = ctx.createRadialGradient(-2, -6, 0, -2, -6, 12);
    g.addColorStop(0, 'rgba(255, 250, 220, 0.55)');
    g.addColorStop(1, 'rgba(255, 250, 220, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(-12, -12, 24, 24);
  },
  arcano(ctx, L) {
    // Cielo profundo con estrellas y dos círculos de conjuro
    const r = seeded(11);
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = `rgba(200, 250, 255, ${0.25 + r() * 0.5})`;
      const s = 0.3 + r() * 0.45;
      ctx.fillRect(r() * 20 - 10, r() * 20 - 10, s, s);
    }
    ctx.strokeStyle = L.glow;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, 5.6, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i * TAU) / 3;
      const b = a + TAU / 3;
      ctx.moveTo(Math.cos(a) * 5.6, Math.sin(a) * 5.6);
      ctx.lineTo(Math.cos(b) * 5.6, Math.sin(b) * 5.6);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  },
};

/** Hoja de laurel apuntada (de 0,0 hacia +x). */
function laurelLeaf(ctx, len, wid) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.45, -wid, len, 0);
  ctx.quadraticCurveTo(len * 0.45, wid, 0, 0);
  ctx.closePath();
}

/** Corona de laurel: dos ramas que suben por los lados desde abajo. */
function laurelWreath(ctx) {
  const R = 12.2;
  for (const side of [-1, 1]) {
    // Tallo
    ctx.strokeStyle = '#3f6b25';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(0, 0.6, R - 0.4, Math.PI / 2 - side * 0.25, Math.PI / 2 - side * 2.3, side > 0);
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const a = Math.PI / 2 - side * (0.4 + i * 0.3);
      const x = Math.cos(a) * R;
      const y = Math.sin(a) * R + 0.6;
      const len = 4.4 - i * 0.26;
      // Dirección de la rama (tangente hacia arriba) y hojas a cada lado
      const t = a - side * Math.PI / 2;
      for (const off of [-0.6, 0.6]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t + off);
        laurelLeaf(ctx, len, 1.45);
        const g = ctx.createLinearGradient(0, -1, 0, 1);
        g.addColorStop(0, '#a7d86f');
        g.addColorStop(1, '#4f8a2c');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = '#2c4d18';
        ctx.lineWidth = 0.3;
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  // Lazo rojo abajo
  ctx.fillStyle = '#b3202e';
  ctx.beginPath();
  ctx.moveTo(0, 11.6);
  ctx.lineTo(-2.6, 13.6);
  ctx.lineTo(-1.6, 11.2);
  ctx.closePath();
  ctx.moveTo(0, 11.6);
  ctx.lineTo(2.6, 13.6);
  ctx.lineTo(1.6, 11.2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 11.4, 1, 0, TAU);
  ctx.fill();
}

/** Corona pequeña de tres puntas sobre el escudo imperial. */
function tinyCrown(ctx) {
  ctx.beginPath();
  ctx.moveTo(-3.6, -9.6);
  ctx.lineTo(-4, -13);
  ctx.lineTo(-1.8, -11.2);
  ctx.lineTo(0, -13.8);
  ctx.lineTo(1.8, -11.2);
  ctx.lineTo(4, -13);
  ctx.lineTo(3.6, -9.6);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -14, 0, -9.6);
  g.addColorStop(0, '#fff1b0');
  g.addColorStop(1, '#c48d22');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#5a3b05';
  ctx.lineWidth = 0.45;
  ctx.stroke();
  ctx.fillStyle = '#e03a4a';
  ctx.beginPath();
  ctx.arc(0, -11.3, 0.7, 0, TAU);
  ctx.fill();
}

/** Remache de metal con su brillo. */
function stud(ctx, x, y, r) {
  ctx.fillStyle = 'rgba(20, 22, 26, 0.7)';
  ctx.beginPath();
  ctx.arc(x + 0.2, y + 0.25, r, 0, TAU);
  ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, 0, x, y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.45, '#c9ccd2');
  g.addColorStop(1, '#5d6068');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.85, 0, TAU);
  ctx.fill();
}

/** Anillo de runas que brillan (doce signos pequeños). */
function runeRing(ctx, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 1.6;
  ctx.lineWidth = 0.55;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, 9.4, 0, TAU);
  ctx.moveTo(7.2, 0);
  ctx.arc(0, 0, 7.2, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = 0.45;
  for (let i = 0; i < 12; i++) {
    ctx.save();
    ctx.rotate((i * TAU) / 12);
    ctx.translate(0, -8.3);
    ctx.beginPath();
    const k = i % 4;
    if (k === 0) {
      ctx.moveTo(0, -0.7);
      ctx.lineTo(0, 0.7);
      ctx.moveTo(-0.5, -0.2);
      ctx.lineTo(0.5, 0.3);
    } else if (k === 1) {
      ctx.moveTo(-0.5, 0.7);
      ctx.lineTo(0, -0.7);
      ctx.lineTo(0.5, 0.7);
    } else if (k === 2) {
      ctx.moveTo(-0.5, -0.6);
      ctx.lineTo(0.5, 0);
      ctx.lineTo(-0.5, 0.6);
    } else {
      ctx.arc(0, 0, 0.5, 0, TAU);
    }
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Edificio con un aspecto (skins.js): placa con su material (textura propia),
 * bisel de luz, filo del material, aro del dueño, adornos (remaches, laurel y
 * corona, runas), reflejo y el pictograma en relieve.
 */
function paintSkinnedPlate(ctx, kind, g, ring, outline, L) {
  const tri = kind === 'sam' || kind === 'silo';
  ctx.lineJoin = 'round';
  // Sombra y brillo detrás de la placa
  ctx.save();
  ctx.translate(0.5, 0.9);
  platePath(ctx, kind, L.shape);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.fill();
  ctx.restore();
  if (L.glow) {
    ctx.save();
    ctx.shadowColor = L.glow;
    ctx.shadowBlur = 8;
    platePath(ctx, kind, L.shape);
    ctx.fillStyle = L.plate[1];
    ctx.fill();
    ctx.restore();
  }
  if (L.ornament === 'laurel' && !tri) laurelWreath(ctx);
  // Placa con su degradado y la textura del material
  platePath(ctx, kind, L.shape);
  const grad = ctx.createLinearGradient(-6, -11, 6, 11);
  grad.addColorStop(0, L.plate[0]);
  grad.addColorStop(1, L.plate[1]);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.save();
  platePath(ctx, kind, L.shape);
  ctx.clip();
  MATERIALS[L.mat]?.(ctx, L);
  // Bisel: luz arriba a la izquierda, sombra abajo a la derecha (solo por dentro)
  const bevel = ctx.createLinearGradient(-8, -9, 8, 9);
  bevel.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  bevel.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  bevel.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
  platePath(ctx, kind, L.shape);
  ctx.strokeStyle = bevel;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();
  // Filo exterior del material
  platePath(ctx, kind, L.shape);
  if (outline) {
    ctx.lineWidth = 3.6;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = L.rim2;
  ctx.stroke();
  // Aro del dueño por dentro
  ctx.save();
  ctx.scale(0.8, 0.8);
  if (tri) ctx.translate(0, 0.8);
  platePath(ctx, kind, L.shape);
  ctx.restore();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.stroke();
  ctx.lineWidth = 1.05;
  ctx.strokeStyle = ring;
  ctx.stroke();
  // Adornos
  if (L.ornament === 'rivets' && !tri) {
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i * Math.PI) / 3;
      stud(ctx, Math.cos(a) * 9.1, Math.sin(a) * 9.1, 0.95);
    }
  } else if (L.ornament === 'laurel' && !tri) tinyCrown(ctx);
  else if (L.ornament === 'runes' && !tri) runeRing(ctx, L.glow || L.rim2);
  // Reflejo de la placa
  ctx.save();
  platePath(ctx, kind, L.shape);
  ctx.clip();
  const shine = ctx.createLinearGradient(-8, -10, 2, 0);
  shine.addColorStop(0, 'rgba(255, 255, 255, 0.3)');
  shine.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.ellipse(-3, -6, 9, 4.6, -0.5, 0, TAU);
  ctx.fill();
  ctx.restore();
  // Pictograma en relieve: sombra oscura debajo y el color del material encima
  if (tri) {
    ctx.translate(0, 2.4);
    ctx.scale(0.6, 0.6);
  } else ctx.scale(0.62, 0.62);
  ctx.save();
  ctx.translate(0.7, 1);
  paintGlyph(ctx, g, L.glyphShadow || 'rgba(0, 0, 0, 0.45)', false);
  ctx.restore();
  if (L.glow) {
    ctx.shadowColor = L.glow;
    ctx.shadowBlur = 5;
  }
  paintGlyph(ctx, g, L.glyph, false);
  ctx.shadowBlur = 0;
}

/**
 * Emblema de la capital (doc-1.8): un medallón de metal con el castillo en
 * relieve. El metal sale del tramo de su nivel (piedra, bronce, plata, oro,
 * oro real y, a nivel 12, la ciudadela dorada con corona). `ring`: anillo
 * del color del dueño; `outline`: filo blanco (la tuya).
 */
export function drawCapitalEmblem(ctx, cx, cy, size, level, { ring = null, outline = false } = {}) {
  if (drawMiniature(ctx, 'capital', cx, cy, size, level, ring, outline)) return;
  const T = CAPITAL_TIERS[capitalTier(level)];
  const [hi, mid, lo] = T.metal;
  const g = glyphs().capital;
  ctx.save();
  ctx.translate(cx, cy);
  const k = size / 20;
  ctx.scale(k, k);
  ctx.lineJoin = 'round';
  // Sombra debajo
  ctx.save();
  ctx.translate(0, 0.9);
  badgePath(ctx, 'muralla', 10.2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fill();
  ctx.restore();
  if (outline) {
    badgePath(ctx, 'muralla', 11.4);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
  if (ring) {
    badgePath(ctx, 'muralla', 10.5);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = ring;
    ctx.stroke();
  }
  // Escudo de metal con almenas (la muralla en relieve) y su bisel
  const grad = ctx.createLinearGradient(-7, -10, 6, 10);
  grad.addColorStop(0, hi);
  grad.addColorStop(0.5, mid);
  grad.addColorStop(1, lo);
  badgePath(ctx, 'muralla', 9.4);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = lo;
  ctx.stroke();
  badgePath(ctx, 'muralla', 7.8);
  ctx.lineWidth = 0.6;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.stroke();
  // Hiladas de piedra muy suaves (textura de muralla)
  ctx.save();
  badgePath(ctx, 'muralla', 9.4);
  ctx.clip();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.lineWidth = 0.45;
  for (let y = -4.5; y < 10; y += 3.2) {
    ctx.beginPath();
    ctx.moveTo(-10, y);
    ctx.lineTo(10, y);
    ctx.stroke();
  }
  ctx.restore();
  // Castillo en relieve: sombra clara debajo y el castillo oscuro encima
  ctx.save();
  ctx.translate(0, 0.9);
  ctx.scale(0.6, 0.6);
  ctx.translate(0.6, 0.8);
  paintGlyph(ctx, g, 'rgba(255, 255, 255, 0.35)', false);
  ctx.translate(-0.6, -0.8);
  paintGlyph(ctx, g, T.id === 'piedra' ? '#2b2f37' : 'rgba(40, 24, 6, 0.9)', false);
  ctx.restore();
  // Ciudadela dorada: corona encima
  if (T.rays) {
    ctx.save();
    ctx.translate(0, -10.6);
    ctx.beginPath();
    ctx.moveTo(-4.6, 2);
    ctx.lineTo(-4.6, -1.8);
    ctx.lineTo(-2.3, 0);
    ctx.lineTo(0, -2.8);
    ctx.lineTo(2.3, 0);
    ctx.lineTo(4.6, -1.8);
    ctx.lineTo(4.6, 2);
    ctx.closePath();
    ctx.fillStyle = '#ffd75a';
    ctx.fill();
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = '#8a5a10';
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

let GLOW = null;
/** Resplandor dorado del emblema (degradado radial, opaco hasta el 27 %), pintado una vez. */
function glowSprite() {
  if (GLOW) return GLOW;
  const n = 96;
  GLOW = makeCanvas(n, n);
  const g = GLOW.getContext('2d');
  const grad = g.createRadialGradient(n / 2, n / 2, n * 0.135, n / 2, n / 2, n / 2);
  grad.addColorStop(0, 'rgba(255, 210, 90, 1)');
  grad.addColorStop(1, 'rgba(255, 210, 90, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, n, n);
  return GLOW;
}

/**
 * Animación del emblema de la capital (cada fotograma): resplandor que late,
 * un brillo que lo recorre (desde plata), chispas (desde oro) y rayos que
 * giran (ciudadela dorada). `t`: milisegundos.
 */
export function drawCapitalFx(ctx, cx, cy, size, level, t, { back = true } = {}) {
  const T = CAPITAL_TIERS[capitalTier(level)];
  // (nada que animar en este nivel: ni save ni restore)
  if (back ? !T.rays && !(T.glow > 0) : !T.shine && !T.sparks) return;
  const r = size / 2;
  ctx.save();
  if (back) {
    if (T.rays) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((t / 4000) % TAU);
      ctx.fillStyle = 'rgba(255, 215, 90, 0.22)';
      for (let i = 0; i < 12; i++) {
        ctx.rotate(TAU / 12);
        ctx.beginPath();
        ctx.moveTo(-r * 0.12, 0);
        ctx.lineTo(r * 0.12, 0);
        ctx.lineTo(0, -r * 2.1);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    if (T.glow > 0) {
      // Resplandor ya pintado: se pega más grande y más fuerte al latir (antes,
      // un degradado nuevo por capital en cada fotograma)
      const k = 0.5 + 0.5 * Math.sin(t / (T.rays ? 380 : 620));
      const R = r * (1.35 + 0.25 * k);
      ctx.globalAlpha = T.glow * (0.55 + 0.45 * k);
      ctx.drawImage(glowSprite(), cx - R, cy - R, R * 2, R * 2);
      ctx.globalAlpha = 1;
    }
  } else {
    if (T.shine) {
      // Una franja de luz que cruza el medallón cada pocos segundos
      const period = T.rays ? 1800 : 3200;
      const f = (t % period) / period;
      if (f < 0.4) {
        const x = cx - r + (f / 0.4) * r * 2;
        ctx.save();
        // (recortada a la silueta del escudo con almenas)
        ctx.translate(cx, cy);
        badgePath(ctx, 'muralla', r * 0.94);
        ctx.translate(-cx, -cy);
        ctx.clip();
        const g = ctx.createLinearGradient(x - r * 0.35, cy - r, x + r * 0.35, cy + r);
        g.addColorStop(0, 'rgba(255, 255, 255, 0)');
        g.addColorStop(0.5, 'rgba(255, 255, 255, 0.55)');
        g.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
        ctx.restore();
      }
    }
    for (let i = 0; i < T.sparks; i++) {
      // Chispas de cuatro puntas que aparecen y se apagan alrededor
      const ph = (t / 900 + i * 0.37) % 1;
      const a = i * 2.39 + Math.floor(t / 900 + i * 0.37) * 1.7;
      const d = r * (1.05 + 0.25 * ((i * 0.61) % 1));
      const s = r * 0.22 * Math.sin(ph * Math.PI);
      if (s <= 0.2) continue;
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      ctx.fillStyle = `rgba(255, 245, 200, ${0.9 * Math.sin(ph * Math.PI)})`;
      ctx.beginPath();
      ctx.moveTo(x, y - s);
      ctx.lineTo(x + s * 0.28, y - s * 0.28);
      ctx.lineTo(x + s, y);
      ctx.lineTo(x + s * 0.28, y + s * 0.28);
      ctx.lineTo(x, y + s);
      ctx.lineTo(x - s * 0.28, y + s * 0.28);
      ctx.lineTo(x - s, y);
      ctx.lineTo(x - s * 0.28, y - s * 0.28);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------- emblemas
// El dibujo está en arte-emblemas.js (formas biseladas, símbolos en relieve,
// marcos ornamentados). Aquí se guarda ya pintado en una caché por tamaño,
// así en el mapa y en las listas cada emblema es un solo drawImage.

/** Escala del contexto a píxeles de verdad (1 si no se puede saber). */
function deviceScale(ctx) {
  if (typeof ctx.getTransform !== 'function') return 1;
  const t = ctx.getTransform();
  return Math.hypot(t.a, t.b) || 1;
}

/** Tamaño en píxeles redondeado a escalones (menos entradas en la caché). */
function sizeBucket(px) {
  const step = px <= 16 ? 2 : px <= 48 ? 4 : px <= 128 ? 8 : 16;
  return Math.min(640, Math.max(8, Math.ceil(px / step) * step));
}

const ART_CACHE = new Map();
let artPixels = 0;
const ART_BUDGET = 6e6; // píxeles (unos 24 MB)

function cached(key, make) {
  let c = ART_CACHE.get(key);
  if (c) {
    ART_CACHE.delete(key);
    ART_CACHE.set(key, c);
    return c;
  }
  c = make();
  if (!c) return null;
  ART_CACHE.set(key, c);
  artPixels += c.width * c.height;
  for (const [k, v] of ART_CACHE) {
    if (artPixels <= ART_BUDGET || ART_CACHE.size <= 1) break;
    ART_CACHE.delete(k);
    artPixels -= v.width * v.height;
  }
  return c;
}

const EMB_PAD = 1.1; // el lienzo del emblema cubre su sombra y su contorno

/** Emblema ya pintado a `px` píxeles (lienzo de px × EMB_PAD), o null sin lienzos. */
function emblemImage(e, px) {
  const b = sizeBucket(px);
  const cell = e.flag ? flagCell(e.flag) : null;
  const key = `e|${e.shape}|${e.symbol}|${e.bg}|${e.fg}|${cell ? e.flag : ''}|${b}`;
  return cached(key, () => {
    const n = Math.ceil(b * EMB_PAD);
    const c = makeCanvas(n, n);
    if (!c) return null;
    const g = c.getContext('2d');
    g.translate(n / 2, n / 2);
    paintEmblem(g, e, b, b, cell);
    return c;
  });
}

/** Marco ya pintado (`back`: el fondo del medallón) para un emblema de `px` píxeles. */
function frameImage(kind, px, back) {
  const ext = (FRAME_EXTENT[kind] || 50) / 100;
  const b = sizeBucket(px);
  return cached(`f|${kind}|${back ? 1 : 0}|${b}`, () => {
    const n = Math.ceil(b * ext * 2 + 4);
    const c = makeCanvas(n, n);
    if (!c) return null;
    const g = c.getContext('2d');
    g.translate(n / 2, n / 2);
    if (back) paintFrameBack(g, kind, b);
    else paintFrame(g, kind, b);
    return c;
  });
}

function blitFrame(ctx, kind, cx, cy, size, back) {
  if (!kind || kind === 'ninguno' || !(kind in FRAME_EXTENT)) return;
  const px = size * deviceScale(ctx);
  const img = frameImage(kind, px, back);
  if (img) {
    const s = (size * img.width) / sizeBucket(px);
    ctx.drawImage(img, cx - s / 2, cy - s / 2, s, s);
    return;
  }
  ctx.save();
  ctx.translate(cx, cy);
  if (back) paintFrameBack(ctx, kind, size);
  else paintFrame(ctx, kind, size);
  ctx.restore();
}

/**
 * Marco alrededor del emblema (perfil), centrado en (cx, cy) para un
 * emblema de diámetro `size`: aro de metal, gemas, laurel, llamas…
 */
export function drawFrame(ctx, kind, cx, cy, size) {
  blitFrame(ctx, kind, cx, cy, size, false);
}

/** Emblema = forma con aro de metal, campo y símbolo en relieve. `e` = { shape, symbol, bg, fg, flag? }. */
export function drawEmblem(ctx, e, cx, cy, size) {
  if (!e) return;
  const img = emblemImage(e, size * deviceScale(ctx));
  if (img) {
    const s = (size * img.width) / sizeBucket(size * deviceScale(ctx));
    ctx.drawImage(img, cx - s / 2, cy - s / 2, s, s);
    return;
  }
  // Sin lienzos (pruebas): dibujo directo
  ctx.save();
  ctx.translate(cx, cy);
  paintEmblem(ctx, e, size, size * deviceScale(ctx), e.flag ? flagCell(e.flag) : null);
  ctx.restore();
}

/**
 * Emblema con su marco, encajado en un cuadrado de lado `box` centrado en
 * (cx, cy): con marco, el emblema se encoge lo justo para que quepan los
 * adornos (corona, alas, llamas…); sin marco ocupa casi todo.
 */
export function drawEmblemFramed(ctx, e, marco, cx, cy, box) {
  const framed = marco && marco !== 'ninguno' && marco in FRAME_EXTENT;
  const size = framed ? box / ((FRAME_EXTENT[marco] / 100) * 2) : box / EMB_PAD;
  if (framed) blitFrame(ctx, marco, cx, cy, size, true);
  drawEmblem(ctx, e, cx, cy, size);
  if (framed) blitFrame(ctx, marco, cx, cy, size, false);
  return size;
}

/** Emblema estable para quien no ha elegido uno (los bots): sale de su nombre. */
export function emblemFor(player) {
  if (player.emblem) return player.emblem;
  let h = 2166136261;
  for (let i = 0; i < player.name.length; i++) h = Math.imul(h ^ player.name.charCodeAt(i), 16777619);
  h >>>= 0;
  const shapes = ['escudo', 'circulo', 'rombo', 'hexagono', 'estandarte'];
  const symbols = Object.keys(EMBLEM_SYMBOL_ART);
  const [r, g, b] = player.color;
  const light = r * 0.3 + g * 0.59 + b * 0.11 > 150;
  player.emblem = {
    shape: shapes[h % shapes.length],
    symbol: symbols[(h >>> 4) % symbols.length],
    bg: `rgb(${r},${g},${b})`,
    fg: light ? '#1d2230' : '#ffffff',
  };
  return player.emblem;
}

// ------------------------------------------------------------- patrones

/**
 * Patrones del territorio: devuelven true en las casillas que se pintan con
 * el tono alternativo. Solo afectan al dibujo, nunca a la simulación.
 */
export const PATTERN_FNS = {
  liso: null,
  rayas: (x, y) => (x + y) % 6 < 2,
  puntos: (x, y) => x % 4 === 1 && y % 4 === 1,
  rejilla: (x, y) => x % 6 === 0 || y % 6 === 0,
  cuadros: (x, y) => ((x >> 2) + (y >> 2)) % 2 === 0,
  ondas: (x, y) => (y + Math.round(1.6 * Math.sin(x / 2.2))) % 6 < 2,
  diamantes: (x, y) => Math.abs((x % 8) - 4) + Math.abs((y % 8) - 4) < 2,
  espiga: (x, y) => ((x % 8 < 4 ? x + y : x - y) % 8 + 8) % 8 < 2,
  mosaico: (x, y) => ((x * 7 + y * 13) ^ (x * y)) % 5 === 0,
  estrellas: (x, y) => {
    const cx = x % 10;
    const cy = y % 10;
    const ox = (Math.floor(y / 10) % 2) * 5;
    const dx = Math.abs(((cx + ox) % 10) - 5);
    const dy = Math.abs(cy - 5);
    return (dx === 0 && dy <= 2) || (dy === 0 && dx <= 2) || (dx === 1 && dy === 1);
  },
  zigzag: (x, y) => (y + Math.abs((x % 8) - 4)) % 6 < 2,
  escamas: (x, y) => {
    const row = Math.floor(y / 4);
    const cx = (x + (row % 2) * 4) % 8;
    const cy = y % 4;
    const d = (cx - 4) * (cx - 4) + (cy - 4) * (cy - 4) * 1.6;
    return d >= 10 && d < 17;
  },
  camuflaje: (x, y) => Math.sin(x * 0.37 + Math.sin(y * 0.21) * 2.1) + Math.sin(y * 0.29 + Math.sin(x * 0.17) * 1.7) > 0.9,
  circuito: (x, y) => (x % 10 === 0 && y % 20 < 12) || (y % 10 === 0 && x % 20 > 6) || (x % 10 === 5 && y % 10 === 5),
  ladrillos: (x, y) => y % 5 === 0 || (x + (Math.floor(y / 5) % 2) * 5) % 10 === 0,
};

// -------------------------------------------------------------- banderas

let flagImage = null;
function flagSprite() {
  if (!flagImage && typeof Image !== 'undefined') {
    flagImage = new Image();
    flagImage.src = FLAG_SPRITE;
  }
  return flagImage && flagImage.complete && flagImage.naturalWidth ? flagImage : null;
}

// Segundo atlas: comunidades, Euskal Herria, históricas, regiones y los países que no salen en los mapas
let extraImage = null;
function extraSprite() {
  if (!extraImage && typeof Image !== 'undefined') {
    extraImage = new Image();
    extraImage.src = EXTRA_SPRITE;
  }
  return extraImage && extraImage.complete && extraImage.naturalWidth ? extraImage : null;
}

/** Espera a que cargue una imagen (o falle: no bloquea). */
function imageReady(img) {
  if (!img || (img.complete && img.naturalWidth)) return Promise.resolve();
  if (typeof img.decode === 'function') return img.decode().catch(() => {});
  return new Promise((resolve) => {
    img.addEventListener('load', resolve, { once: true });
    img.addEventListener('error', resolve, { once: true });
  });
}

/** Promesa que se cumple cuando las imágenes de las banderas están listas (o fallan: no bloquea). */
export function loadFlags() {
  flagSprite();
  extraSprite();
  return Promise.all([imageReady(flagImage), imageReady(extraImage)]);
}

/** Dónde está la bandera `id`: { img, sx, sy, sw, sh } (o null si no hay o aún no ha cargado). */
function flagCell(id) {
  if (Object.hasOwn(FLAG_INDEX, id)) {
    const img = flagSprite();
    if (!img) return null;
    const i = FLAG_INDEX[id];
    return { img, sx: (i % FLAG_COLS) * FLAG_W, sy: Math.floor(i / FLAG_COLS) * FLAG_H, sw: FLAG_W, sh: FLAG_H };
  }
  if (Object.hasOwn(EXTRA_INDEX, id)) {
    const img = extraSprite();
    if (!img) return null;
    const i = EXTRA_INDEX[id];
    return { img, sx: (i % EXTRA_COLS) * EXTRA_W, sy: Math.floor(i / EXTRA_COLS) * EXTRA_H, sw: EXTRA_W, sh: EXTRA_H };
  }
  return null;
}

/** Nombre en español de cada bandera que se puede elegir. */
const FLAG_NAMES = new Map(FLAG_CATALOG.map(([id, name]) => [id, name]));
/** Nombre de una bandera («Cataluña», «II República Española»…), o ''. */
export function flagName(id) {
  return FLAG_NAMES.get(id) || '';
}

/** ¿Está ya cargada la imagen con todas las banderas? */
export function flagReady() {
  return !!flagSprite();
}

export function hasFlag(id) {
  return !!id && (Object.hasOwn(FLAG_INDEX, id) || Object.hasOwn(EXTRA_INDEX, id));
}

/** Dibuja la bandera `id` centrada en (cx, cy) con alto `h`. Devuelve false si no hay (o no ha cargado). */
export function drawFlag(ctx, iso, cx, cy, h) {
  const cell = iso ? flagCell(iso) : null;
  if (!cell) return false;
  const w = (h * 4) / 3;
  ctx.drawImage(cell.img, cell.sx, cell.sy, cell.sw, cell.sh, cx - w / 2, cy - h / 2, w, h);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
  return true;
}

/** Estilo CSS para mostrar una bandera del sprite en un elemento de `w` px de ancho. */
export function flagCss(iso, w = 16) {
  const h = (w * 3) / 4;
  if (Object.hasOwn(FLAG_INDEX, iso)) {
    const i = FLAG_INDEX[iso];
    return `background-size:${FLAG_COLS * w}px auto;background-position:-${(i % FLAG_COLS) * w}px -${Math.floor(i / FLAG_COLS) * h}px`;
  }
  if (Object.hasOwn(EXTRA_INDEX, iso)) {
    const i = EXTRA_INDEX[iso];
    return `background-image:var(--banderas2);background-size:${EXTRA_COLS * w}px auto;background-position:-${(i % EXTRA_COLS) * w}px -${Math.floor(i / EXTRA_COLS) * h}px`;
  }
  return '';
}

/** Para las hojas de estilo: los dos sprites como variables CSS (se llama una vez). */
export function installFlagSprite(root) {
  root.style.setProperty('--banderas', `url("${FLAG_SPRITE}")`);
  root.style.setProperty('--banderas2', `url("${EXTRA_SPRITE}")`);
  flagSprite();
  extraSprite();
}

/** Un color «#rrggbb» aclarado (k > 0) u oscurecido (k < 0). */
function shadeHex(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)));
  return `rgb(${ch.join(',')})`;
}

/**
 * Medallón de un punto o lugar del mapa: anillo (del color de su dueño o
 * oscuro si no tiene), disco del color de su tipo con brillo y un símbolo
 * blanco con sombra. `symbol(ctx, s)` lo dibuja en (0, 0) con radio `s`.
 */
export function drawMedallion(ctx, cx, cy, size, color, symbol, { ring = null, shape = 'rombo' } = {}) {
  const r = size / 2;
  // (las formas angulosas se ven más pequeñas que un disco del mismo radio)
  const R = shape === 'disco' ? r : r * 0.98;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineJoin = 'round';
  ctx.save();
  ctx.translate(0, r * 0.14);
  badgePath(ctx, shape, R * 1.04);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.fill();
  ctx.restore();
  badgePath(ctx, shape, R * 1.04);
  ctx.fillStyle = ring || 'rgba(22, 16, 8, 0.92)';
  ctx.fill();
  const g = ctx.createLinearGradient(-r * 0.6, -r * 0.8, r * 0.5, r * 0.8);
  g.addColorStop(0, shadeHex(color, 0.5));
  g.addColorStop(0.5, color);
  g.addColorStop(1, shadeHex(color, -0.38));
  badgePath(ctx, shape, R * 0.8);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.08);
  ctx.strokeStyle = 'rgba(255, 245, 220, 0.55)';
  ctx.stroke();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = Math.max(1, r * 0.18);
  ctx.shadowOffsetY = Math.max(0.5, r * 0.06);
  symbol(ctx, r * 0.5, shadeHex(color, -0.45));
  ctx.restore();
}

/**
 * Icono de un punto estratégico: un medallón del color de su tipo (dorado la
 * capital, naranja el núcleo industrial, turquesa el puerto clave, piedra el
 * paso) con su símbolo; el anillo, del color de su dueño (oscuro si no tiene).
 */
export function drawPointIcon(ctx, kind, cx, cy, size, { ring = null } = {}) {
  const T = POI_TYPES[kind];
  drawMedallion(ctx, cx, cy, size * (kind === 'capital' ? 1.02 : 1.08), T ? T.color : '#f2c14e', (g, s, dark) => {
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#ffffff';
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.beginPath();
    if (kind === 'capital') {
      g.moveTo(-s, s * 0.55);
      g.lineTo(-s, -s * 0.45);
      g.lineTo(-s * 0.5, s * 0.05);
      g.lineTo(0, -s * 0.7);
      g.lineTo(s * 0.5, s * 0.05);
      g.lineTo(s, -s * 0.45);
      g.lineTo(s, s * 0.55);
      g.closePath();
      g.fill();
    } else if (kind === 'industria') {
      const teeth = 8;
      for (let i = 0; i < teeth * 2; i++) {
        const a = (i / (teeth * 2)) * Math.PI * 2;
        const rr = i % 2 ? s * 0.72 : s;
        g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      g.closePath();
      g.fill();
      g.shadowColor = 'transparent';
      g.beginPath();
      g.arc(0, 0, s * 0.3, 0, Math.PI * 2);
      g.fillStyle = dark;
      g.fill();
    } else if (kind === 'puerto') {
      // Timón: aro y radios
      g.lineWidth = Math.max(1.2, s * 0.22);
      g.arc(0, 0, s * 0.62, 0, Math.PI * 2);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.moveTo(Math.cos(a) * s * 0.2, Math.sin(a) * s * 0.2);
        g.lineTo(Math.cos(a) * s, Math.sin(a) * s);
      }
      g.stroke();
    } else {
      // Paso de montaña: dos picos con nieve
      g.moveTo(-s, s * 0.6);
      g.lineTo(-s * 0.35, -s * 0.55);
      g.lineTo(0, s * 0.05);
      g.lineTo(s * 0.35, -s * 0.75);
      g.lineTo(s, s * 0.6);
      g.closePath();
      g.fill();
    }
  }, { ring, shape: kind === 'capital' ? 'muralla' : 'rombo' });
}
