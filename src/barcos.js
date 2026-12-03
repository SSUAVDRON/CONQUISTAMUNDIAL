// Barcos vistos desde arriba, orientados según su rumbo. Se dibujan en
// coordenadas de pantalla: (x, y) es el centro, `ang` el rumbo en radianes y
// `len` la eslora en píxeles. `color` es el color CSS del dueño y `mine`
// marca los del jugador (contorno blanco).

const OUTLINE_MINE = '#ffffff';
const OUTLINE = 'rgba(0, 0, 0, 0.7)';

/** Estela en «V» detrás del casco. */
function wakeLines(ctx, len, w, strength) {
  if (strength <= 0) return;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(-len * 0.5, 0, -len * 1.9, 0);
    grad.addColorStop(0, `rgba(240, 250, 255, ${0.55 * strength})`);
    grad.addColorStop(1, 'rgba(240, 250, 255, 0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(1, w * 0.28);
    ctx.beginPath();
    ctx.moveTo(-len * 0.42, side * w * 0.3);
    ctx.quadraticCurveTo(-len * 1.1, side * w * 0.9, -len * 1.9, side * w * 1.8);
    ctx.stroke();
  }
  // Remolino de la hélice
  const g2 = ctx.createLinearGradient(-len * 0.5, 0, -len * 1.4, 0);
  g2.addColorStop(0, `rgba(255, 255, 255, ${0.45 * strength})`);
  g2.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.strokeStyle = g2;
  ctx.lineWidth = Math.max(1, w * 0.45);
  ctx.beginPath();
  ctx.moveTo(-len * 0.5, 0);
  ctx.lineTo(-len * 1.4, 0);
  ctx.stroke();
}

function shadow(ctx, len, w) {
  ctx.fillStyle = 'rgba(0, 20, 40, 0.28)';
  ctx.beginPath();
  ctx.ellipse(len * 0.06, w * 0.28, len * 0.52, w * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Casco puntiagudo: proa en +x. */
function hullPath(ctx, len, w, bow = 0.28, stern = 0.85) {
  ctx.beginPath();
  ctx.moveTo(len * 0.5, 0);
  ctx.quadraticCurveTo(len * 0.38, -w * 0.5, len * (0.5 - bow), -w * 0.5);
  ctx.lineTo(-len * 0.46, -w * 0.5);
  ctx.quadraticCurveTo(-len * 0.5, -w * 0.5, -len * 0.5, -w * 0.5 * stern);
  ctx.lineTo(-len * 0.5, w * 0.5 * stern);
  ctx.quadraticCurveTo(-len * 0.5, w * 0.5, -len * 0.46, w * 0.5);
  ctx.lineTo(len * (0.5 - bow), w * 0.5);
  ctx.quadraticCurveTo(len * 0.38, w * 0.5, len * 0.5, 0);
  ctx.closePath();
}

/** Versión mínima cuando el barco se ve muy pequeño. */
function tiny(ctx, x, y, ang, len, color, mine) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(len * 0.6, 0);
  ctx.lineTo(-len * 0.45, -len * 0.38);
  ctx.lineTo(-len * 0.45, len * 0.38);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = mine ? OUTLINE_MINE : OUTLINE;
  ctx.stroke();
  ctx.restore();
}

/**
 * Detalle de cada aspecto (skins.js) sobre el casco, en coordenadas del barco
 * (proa hacia +x, eslora `L`, manga `W`): tablones de roble, remaches del
 * acero, proa rompehielos, banderín corsario, adornos de oro o la quilla
 * espectral. Pocas órdenes: se pinta en cada fotograma.
 */
function skinDetail(ctx, look, L, W) {
  const d = look.detail;
  if (!d) return;
  ctx.save();
  // Sombra del costado de abajo (da volumen al casco)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  ctx.fillRect(-L * 0.44, W * 0.18, L * 0.6, W * 0.3);
  if (d === 'tablones') {
    ctx.strokeStyle = 'rgba(48, 26, 8, 0.6)';
    ctx.lineWidth = Math.max(0.5, W * 0.05);
    ctx.beginPath();
    for (const f of [-0.4, -0.3, 0.3, 0.4]) {
      ctx.moveTo(-L * 0.46, W * f);
      ctx.lineTo(L * 0.22, W * f);
    }
    ctx.stroke();
  } else if (d === 'remaches') {
    ctx.fillStyle = 'rgba(214, 226, 238, 0.6)';
    const s = Math.max(0.6, W * 0.07);
    for (let i = 0; i < 6; i++) {
      const x = -L * 0.42 + i * L * 0.11;
      ctx.fillRect(x, -W * 0.42, s, s);
      ctx.fillRect(x, W * 0.42 - s, s, s);
    }
  } else if (d === 'hielo') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(L * 0.5, 0);
    ctx.lineTo(L * 0.28, -W * 0.44);
    ctx.lineTo(L * 0.28, W * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = look.trim;
    ctx.lineWidth = Math.max(0.8, W * 0.1);
    ctx.beginPath();
    ctx.moveTo(L * 0.28, -W * 0.44);
    ctx.lineTo(L * 0.28, W * 0.44);
    ctx.stroke();
  } else if (d === 'pirata') {
    // Banderín negro a popa con una calavera blanca
    ctx.fillStyle = '#121216';
    ctx.beginPath();
    ctx.moveTo(-L * 0.36, -W * 0.06);
    ctx.lineTo(-L * 0.6, -W * 0.3);
    ctx.lineTo(-L * 0.55, W * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f1ece0';
    ctx.beginPath();
    ctx.arc(-L * 0.5, -W * 0.08, Math.max(0.6, W * 0.08), 0, Math.PI * 2);
    ctx.fill();
  } else if (d === 'oro') {
    // Mascarón de oro en la proa y dos faroles a popa
    ctx.fillStyle = look.trim;
    ctx.beginPath();
    ctx.moveTo(L * 0.53, 0);
    ctx.lineTo(L * 0.38, -W * 0.16);
    ctx.lineTo(L * 0.38, W * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe7a0';
    const s = Math.max(0.8, W * 0.12);
    ctx.fillRect(-L * 0.49, -W * 0.36, s, s);
    ctx.fillRect(-L * 0.49, W * 0.36 - s, s, s);
  } else if (d === 'espectro') {
    ctx.strokeStyle = 'rgba(210, 255, 248, 0.75)';
    ctx.lineWidth = Math.max(0.6, W * 0.06);
    ctx.beginPath();
    ctx.moveTo(L * 0.42, 0);
    ctx.lineTo(-L * 0.46, 0);
    ctx.moveTo(L * 0.1, -W * 0.38);
    ctx.lineTo(-L * 0.3, -W * 0.38);
    ctx.moveTo(L * 0.1, W * 0.38);
    ctx.lineTo(-L * 0.3, W * 0.38);
    ctx.stroke();
  }
  ctx.restore();
}

/** Lancha de desembarco con las tropas en cubierta. */
export function drawTransport(ctx, x, y, ang, len, color, mine, moving = 1, look = null) {
  if (len < 8) return tiny(ctx, x, y, ang, Math.max(5, len), color, mine);
  const w = len * 0.46;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  wakeLines(ctx, len, w, moving);
  shadow(ctx, len, w);
  // Casco de proa roma (rampa delante)
  ctx.beginPath();
  ctx.moveTo(len * 0.5, -w * 0.38);
  ctx.quadraticCurveTo(len * 0.5, -w * 0.5, len * 0.4, -w * 0.5);
  ctx.lineTo(-len * 0.44, -w * 0.5);
  ctx.quadraticCurveTo(-len * 0.5, -w * 0.5, -len * 0.5, -w * 0.38);
  ctx.lineTo(-len * 0.5, w * 0.38);
  ctx.quadraticCurveTo(-len * 0.5, w * 0.5, -len * 0.44, w * 0.5);
  ctx.lineTo(len * 0.4, w * 0.5);
  ctx.quadraticCurveTo(len * 0.5, w * 0.5, len * 0.5, w * 0.38);
  ctx.closePath();
  // Aspecto (skins.js): casco, brillo y filete
  if (look && look.glow) {
    ctx.save();
    ctx.shadowColor = look.glow;
    ctx.shadowBlur = len * 0.5;
    ctx.fillStyle = look.hull;
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = look ? look.hull : '#4b5661';
  ctx.fill();
  ctx.lineWidth = Math.max(1, len * 0.06);
  ctx.strokeStyle = mine ? OUTLINE_MINE : OUTLINE;
  ctx.stroke();
  if (look && look.trim) {
    ctx.strokeStyle = look.trim;
    ctx.lineWidth = Math.max(0.8, len * 0.035);
    ctx.strokeRect(-len * 0.42, -w * 0.42, len * 0.84, w * 0.84);
  }
  if (look && len >= 12) skinDetail(ctx, look, len, w);
  // Bodega con el color del dueño
  ctx.fillStyle = color;
  ctx.fillRect(-len * 0.34, -w * 0.32, len * 0.7, w * 0.64);
  // Rampa
  ctx.fillStyle = '#6c7884';
  ctx.fillRect(len * 0.36, -w * 0.36, len * 0.1, w * 0.72);
  // Cascos de los soldados
  if (len >= 14) {
    ctx.fillStyle = 'rgba(40, 48, 36, 0.9)';
    const r = Math.max(1, len * 0.045);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 2; j++) {
        ctx.beginPath();
        ctx.arc(-len * 0.24 + i * len * 0.15, (j ? 1 : -1) * w * 0.15, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Puente de mando a popa
  ctx.fillStyle = look ? look.bridge : '#d7dde3';
  ctx.fillRect(-len * 0.47, -w * 0.22, len * 0.12, w * 0.44);
  ctx.restore();
}

/**
 * Buque de guerra como insignia circular (se reconoce a cualquier zoom):
 * anillo del color del dueño, fondo oscuro y la silueta del buque dentro,
 * girada según su rumbo, con las torretas apuntando al blanco si dispara.
 * `r` es el radio en píxeles; `aim`, el ángulo de tiro (o null).
 * `opts.shadow: false` lo dibuja sin sombra y `opts.only: 'shadow'`, solo la
 * sombra (sin desplazar): así la portada guarda las dos piezas ya pintadas.
 */
export function drawWarship(ctx, x, y, ang, r, color, mine, aim = null, moving = 1, opts = {}) {
  ctx.save();
  ctx.translate(x, y);
  const onlyShadow = opts.only === 'shadow';
  // Estela corta detrás de la insignia
  if (moving > 0.05 && !onlyShadow) {
    ctx.save();
    ctx.rotate(ang);
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const g = ctx.createLinearGradient(-r * 0.8, 0, -r * 2.4, 0);
      g.addColorStop(0, `rgba(230, 245, 255, ${0.45 * moving})`);
      g.addColorStop(1, 'rgba(230, 245, 255, 0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = Math.max(1, r * 0.14);
      ctx.beginPath();
      ctx.moveTo(-r * 0.75, side * r * 0.35);
      ctx.quadraticCurveTo(-r * 1.5, side * r * 0.7, -r * 2.4, side * r * 1.1);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Sin círculo alrededor: el casco, más grande, con la cubierta del color
  // de su dueño y el contorno blanco si es tuyo
  const L = r * 1.9;
  const W = r * 0.56;
  const hull = () => {
    ctx.beginPath();
    ctx.moveTo(L * 0.5, 0);
    ctx.quadraticCurveTo(L * 0.3, -W * 0.5, L * 0.15, -W * 0.5);
    ctx.lineTo(-L * 0.44, -W * 0.5);
    ctx.lineTo(-L * 0.5, -W * 0.3);
    ctx.lineTo(-L * 0.5, W * 0.3);
    ctx.lineTo(-L * 0.44, W * 0.5);
    ctx.lineTo(L * 0.15, W * 0.5);
    ctx.quadraticCurveTo(L * 0.3, W * 0.5, L * 0.5, 0);
    ctx.closePath();
  };
  // Sombra con la forma del casco (desplazada en pantalla, no con el rumbo)
  if (opts.shadow !== false) {
    ctx.save();
    if (!onlyShadow) ctx.translate(r * 0.08, r * 0.14);
    ctx.rotate(ang);
    hull();
    ctx.fillStyle = 'rgba(0, 10, 25, 0.38)';
    ctx.fill();
    ctx.restore();
  }
  if (onlyShadow) {
    ctx.restore();
    return;
  }
  // Silueta del buque, girada con su rumbo (con su aspecto, skins.js)
  const look = opts.look || null;
  ctx.save();
  ctx.rotate(ang);
  hull();
  if (look && look.glow) {
    ctx.save();
    ctx.shadowColor = look.glow;
    ctx.shadowBlur = r * 0.9;
    ctx.fillStyle = look.warHull;
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = look ? look.warHull : '#c9d2da';
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, r * 0.09);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = mine ? '#ffffff' : 'rgba(10, 16, 24, 0.7)';
  ctx.stroke();
  if (look && look.trim) {
    ctx.save();
    ctx.scale(0.86, 0.72);
    hull();
    ctx.restore();
    ctx.strokeStyle = look.trim;
    ctx.lineWidth = Math.max(0.8, r * 0.06);
    ctx.stroke();
  }
  if (look && r >= 5) skinDetail(ctx, look, L, W);
  ctx.fillStyle = color;
  ctx.fillRect(-L * 0.36, -W * 0.24, L * 0.62, W * 0.48);
  ctx.fillStyle = look ? look.bridge : '#eef2f5';
  ctx.fillRect(-L * 0.1, -W * 0.3, L * 0.2, W * 0.6);
  const turret = (tx) => {
    ctx.save();
    ctx.translate(tx, 0);
    ctx.rotate(aim === null ? 0 : aim - ang);
    ctx.fillStyle = '#2e3a46';
    ctx.fillRect(0, -W * 0.08, L * 0.2, W * 0.16);
    ctx.beginPath();
    ctx.arc(0, 0, W * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = '#3d4a57';
    ctx.fill();
    ctx.restore();
  };
  turret(L * 0.27);
  turret(-L * 0.27);
  ctx.restore();
  ctx.restore();
}

const CONTAINERS = ['#d9a441', '#4f8fd6', '#c95a4a', '#5fae6b'];
/** Cuántos mercantes distintos salen por el orden de sus contenedores (`seed`). */
export const CONTAINER_VARIANTS = CONTAINERS.length;

/** Mercante: casco oscuro con contenedores y puente blanco a popa. */
export function drawCargo(ctx, x, y, ang, len, color, mine, moving = 1, seed = 0) {
  if (len < 9) return tiny(ctx, x, y, ang, Math.max(5, len), color, mine);
  const w = len * 0.3;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  wakeLines(ctx, len, w, moving);
  shadow(ctx, len, w);
  hullPath(ctx, len, w, 0.22, 0.85);
  ctx.fillStyle = '#2f3540';
  ctx.fill();
  ctx.lineWidth = Math.max(1, len * 0.035);
  ctx.strokeStyle = mine ? OUTLINE_MINE : OUTLINE;
  ctx.stroke();
  // Contenedores: el primero de cada fila, del color del dueño
  const cols = 5;
  const cw = (len * 0.6) / cols;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 3 === 0 ? color : CONTAINERS[(i * 3 + j + seed) % CONTAINERS.length];
      ctx.fillRect(-len * 0.28 + i * cw + 0.5, (j ? 0 : -1) * w * 0.34 + 0.5, cw - 1, w * 0.34 - 1);
    }
  }
  // Puente
  ctx.fillStyle = '#eef1f4';
  ctx.fillRect(-len * 0.44, -w * 0.36, len * 0.13, w * 0.72);
  ctx.restore();
}

/**
 * Pesquero (doc-1.6): casco de madera con una franja del color del dueño y
 * un mástil; faenando (`fishing`), quieto y con la red echada alrededor.
 */
export function drawFishing(ctx, x, y, ang, len, color, mine, moving = 1, fishing = false, t = 0) {
  if (len < 7) return tiny(ctx, x, y, ang, Math.max(5, len), color, mine);
  const w = len * 0.42;
  if (fishing) {
    // La red: un círculo de puntos que gira despacio
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t / 2400);
    ctx.setLineDash([2, 3]);
    ctx.lineWidth = Math.max(1, len * 0.07);
    ctx.strokeStyle = 'rgba(235, 240, 245, 0.75)';
    ctx.beginPath();
    ctx.arc(0, 0, len * 0.95, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  if (!fishing) wakeLines(ctx, len, w, moving);
  shadow(ctx, len, w);
  hullPath(ctx, len, w, 0.42, 0.7);
  ctx.fillStyle = '#8a5a32';
  ctx.fill();
  ctx.lineWidth = Math.max(1, len * 0.06);
  ctx.strokeStyle = mine ? OUTLINE_MINE : OUTLINE;
  ctx.stroke();
  // Franja del dueño y la cabina
  ctx.fillStyle = color;
  ctx.fillRect(-len * 0.3, -w * 0.22, len * 0.42, w * 0.44);
  ctx.fillStyle = '#efe6d4';
  ctx.fillRect(-len * 0.4, -w * 0.28, len * 0.16, w * 0.56);
  // Mástil
  ctx.fillStyle = '#3b2a1c';
  ctx.beginPath();
  ctx.arc(len * 0.18, 0, Math.max(1, len * 0.07), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
