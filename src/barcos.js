// Barcos vistos desde arriba, orientados según su rumbo. Se dibujan en
// coordenadas de pantalla: (x, y) es el centro, `ang` el rumbo en radianes y
// `len` la eslora en píxeles. `color` es el color CSS del dueño y `mine`
// marca los del jugador (contorno blanco).

const OUTLINE_MINE = '#ffffff';
const OUTLINE = 'rgba(0, 0, 0, 0.7)';

/** Estela en «V» detrás del casco (`tint`: su color «r, g, b» si el aspecto la tiñe). */
function wakeLines(ctx, len, w, strength, tint = null) {
  if (strength <= 0) return;
  const c = tint || '240, 250, 255';
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(-len * 0.5, 0, -len * 1.9, 0);
    grad.addColorStop(0, `rgba(${c}, ${0.55 * strength})`);
    grad.addColorStop(1, `rgba(${c}, 0)`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(1, w * 0.28);
    ctx.beginPath();
    ctx.moveTo(-len * 0.42, side * w * 0.3);
    ctx.quadraticCurveTo(-len * 1.1, side * w * 0.9, -len * 1.9, side * w * 1.8);
    ctx.stroke();
  }
  // Remolino de la hélice
  const g2 = ctx.createLinearGradient(-len * 0.5, 0, -len * 1.4, 0);
  g2.addColorStop(0, `rgba(${tint || '255, 255, 255'}, ${0.45 * strength})`);
  g2.addColorStop(1, `rgba(${tint || '255, 255, 255'}, 0)`);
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
 * Luz y sombra sobre el trazado actual (la luz cae por babor): da volumen
 * al casco sin recortar nada. `W` es la manga.
 */
function volume(ctx, W, a = 1) {
  const g = ctx.createLinearGradient(0, -W * 0.5, 0, W * 0.5);
  g.addColorStop(0, `rgba(255, 255, 255, ${0.34 * a})`);
  g.addColorStop(0.4, 'rgba(255, 255, 255, 0)');
  g.addColorStop(0.6, 'rgba(0, 10, 25, 0)');
  g.addColorStop(1, `rgba(0, 10, 25, ${0.36 * a})`);
  ctx.fillStyle = g;
  ctx.fill();
}

/**
 * Detalle de cada aspecto (skins.js) sobre el casco, en coordenadas del barco
 * (proa hacia +x, eslora `L`, manga `W`), por las bandas que quedan a la
 * vista entre la borda y la cubierta: tablones y tachuelas de latón del
 * roble, remaches y galones del acero, la proa reforzada del rompehielos,
 * los dientes y el banderín del corsario, el mascarón, los faroles y la
 * corona de la armada real o las cuadernas que brillan de la flota
 * espectral. Pocas órdenes: de cerca se pinta en cada fotograma.
 */
function skinDetail(ctx, look, L, W) {
  const d = look.detail;
  if (!d) return;
  ctx.save();
  ctx.lineCap = 'round';
  if (d === 'tablones') {
    // Juntas de los tablones a lo largo de las dos bandas y tachuelas de latón
    ctx.strokeStyle = 'rgba(48, 26, 8, 0.6)';
    ctx.lineWidth = Math.max(0.5, W * 0.045);
    ctx.beginPath();
    for (const f of [-0.41, 0.41]) {
      ctx.moveTo(-L * 0.45, W * f);
      ctx.lineTo(L * 0.2, W * f);
    }
    for (const fx of [-0.3, -0.12, 0.06]) {
      ctx.moveTo(L * fx, -W * 0.48);
      ctx.lineTo(L * fx, -W * 0.36);
      ctx.moveTo(L * (fx + 0.09), W * 0.36);
      ctx.lineTo(L * (fx + 0.09), W * 0.48);
    }
    ctx.stroke();
    ctx.fillStyle = look.trim;
    const s = Math.max(0.7, W * 0.075);
    for (let i = 0; i < 5; i++) {
      const x = -L * 0.4 + i * L * 0.14;
      ctx.fillRect(x, -W * 0.45, s, s);
      ctx.fillRect(x, W * 0.45 - s, s, s);
    }
    // Remate de latón en la proa
    ctx.beginPath();
    ctx.moveTo(L * 0.5, 0);
    ctx.lineTo(L * 0.4, -W * 0.15);
    ctx.lineTo(L * 0.4, W * 0.15);
    ctx.closePath();
    ctx.fill();
  } else if (d === 'remaches') {
    // Remaches por las dos bandas y dos galones claros en la amura
    ctx.fillStyle = 'rgba(224, 234, 244, 0.7)';
    const s = Math.max(0.6, W * 0.07);
    for (let i = 0; i < 7; i++) {
      const x = -L * 0.44 + i * L * 0.095;
      ctx.fillRect(x, -W * 0.45, s, s);
      ctx.fillRect(x, W * 0.45 - s, s, s);
    }
    ctx.strokeStyle = look.trim;
    ctx.lineWidth = Math.max(0.7, W * 0.07);
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    for (const fx of [0.3, 0.37]) {
      ctx.moveTo(L * (fx - 0.06), -W * 0.3);
      ctx.lineTo(L * fx, 0);
      ctx.lineTo(L * (fx - 0.06), W * 0.3);
    }
    ctx.stroke();
    // Franja de aviso a popa
    ctx.fillStyle = 'rgba(255, 196, 46, 0.85)';
    ctx.fillRect(-L * 0.485, -W * 0.3, L * 0.03, W * 0.6);
  } else if (d === 'hielo') {
    // Proa reforzada: cuña blanca con su filo y dos galones azules
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(L * 0.5, 0);
    ctx.lineTo(L * 0.27, -W * 0.45);
    ctx.lineTo(L * 0.27, W * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = look.trim;
    ctx.lineWidth = Math.max(0.8, W * 0.1);
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(L * 0.27, -W * 0.45);
    ctx.lineTo(L * 0.27, W * 0.45);
    ctx.moveTo(L * 0.17, -W * 0.47);
    ctx.lineTo(L * 0.2, 0);
    ctx.lineTo(L * 0.17, W * 0.47);
    ctx.stroke();
    // Banda naranja de salvamento a popa (se ve entre el hielo)
    ctx.fillStyle = '#ff8a2b';
    ctx.fillRect(-L * 0.47, -W * 0.46, L * 0.07, W * 0.1);
    ctx.fillRect(-L * 0.47, W * 0.36, L * 0.07, W * 0.1);
  } else if (d === 'pirata') {
    // Dientes blancos en la amura, a los dos lados de la proa
    ctx.fillStyle = '#f4efe2';
    ctx.beginPath();
    for (const sd of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const x = L * (0.36 - i * 0.06);
        const y0 = sd * W * (0.2 + i * 0.09);
        ctx.moveTo(x, y0);
        ctx.lineTo(x - L * 0.045, y0 + sd * W * 0.02);
        ctx.lineTo(x - L * 0.02, y0 - sd * W * 0.15);
        ctx.closePath();
      }
    }
    ctx.fill();
    // Dos tajos rojos en la aleta
    ctx.strokeStyle = look.trim;
    ctx.lineWidth = Math.max(0.8, W * 0.09);
    ctx.beginPath();
    for (const sd of [-1, 1]) {
      ctx.moveTo(-L * 0.42, sd * W * 0.47);
      ctx.lineTo(-L * 0.36, sd * W * 0.34);
      ctx.moveTo(-L * 0.36, sd * W * 0.47);
      ctx.lineTo(-L * 0.3, sd * W * 0.34);
    }
    ctx.stroke();
    // Banderín negro a popa con una calavera blanca
    ctx.fillStyle = '#121216';
    ctx.beginPath();
    ctx.moveTo(-L * 0.4, -W * 0.04);
    ctx.lineTo(-L * 0.56, -W * 0.3);
    ctx.lineTo(-L * 0.52, W * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f1ece0';
    ctx.beginPath();
    ctx.arc(-L * 0.49, -W * 0.08, Math.max(0.6, W * 0.085), 0, Math.PI * 2);
    ctx.fill();
  } else if (d === 'oro') {
    // Mascarón de oro en la proa, dos faroles a popa que alumbran y un rombo en el castillo
    ctx.fillStyle = look.trim;
    ctx.beginPath();
    ctx.moveTo(L * 0.54, 0);
    ctx.lineTo(L * 0.38, -W * 0.18);
    ctx.lineTo(L * 0.42, 0);
    ctx.lineTo(L * 0.38, W * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(L * 0.34, 0);
    ctx.lineTo(L * 0.29, -W * 0.14);
    ctx.lineTo(L * 0.24, 0);
    ctx.lineTo(L * 0.29, W * 0.14);
    ctx.closePath();
    ctx.fill();
    // Segundo filete de oro por la borda
    const s = Math.max(0.7, W * 0.07);
    for (let i = 0; i < 6; i++) {
      const x = -L * 0.42 + i * L * 0.1;
      ctx.fillRect(x, -W * 0.46, s * 1.6, s * 0.7);
      ctx.fillRect(x, W * 0.46 - s * 0.7, s * 1.6, s * 0.7);
    }
    const f = Math.max(0.9, W * 0.13);
    for (const sd of [-1, 1]) {
      ctx.fillStyle = 'rgba(255, 226, 140, 0.35)';
      ctx.beginPath();
      ctx.arc(-L * 0.47, sd * W * 0.33, f * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3c0';
      ctx.beginPath();
      ctx.arc(-L * 0.47, sd * W * 0.33, f * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (d === 'espectro') {
    // Quilla y cuadernas de luz
    ctx.strokeStyle = 'rgba(220, 255, 250, 0.8)';
    ctx.lineWidth = Math.max(0.6, W * 0.06);
    ctx.beginPath();
    ctx.moveTo(L * 0.44, 0);
    ctx.lineTo(-L * 0.47, 0);
    for (const fx of [-0.36, -0.22, -0.08, 0.06, 0.2]) {
      ctx.moveTo(L * fx, -W * 0.46);
      ctx.quadraticCurveTo(L * (fx + 0.03), -W * 0.4, L * (fx + 0.035), -W * 0.34);
      ctx.moveTo(L * fx, W * 0.46);
      ctx.quadraticCurveTo(L * (fx + 0.03), W * 0.4, L * (fx + 0.035), W * 0.34);
    }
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
  wakeLines(ctx, len, w, moving, look && look.wake);
  shadow(ctx, len, w);
  // Casco de proa roma (rampa delante), con la amura achaflanada
  ctx.beginPath();
  ctx.moveTo(len * 0.5, -w * 0.32);
  ctx.lineTo(len * 0.44, -w * 0.5);
  ctx.lineTo(-len * 0.44, -w * 0.5);
  ctx.quadraticCurveTo(-len * 0.5, -w * 0.5, -len * 0.5, -w * 0.38);
  ctx.lineTo(-len * 0.5, w * 0.38);
  ctx.quadraticCurveTo(-len * 0.5, w * 0.5, -len * 0.44, w * 0.5);
  ctx.lineTo(len * 0.44, w * 0.5);
  ctx.lineTo(len * 0.5, w * 0.32);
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
  if (len >= 12) volume(ctx, w);
  ctx.lineWidth = Math.max(1, len * 0.06);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = mine ? OUTLINE_MINE : OUTLINE;
  ctx.stroke();
  if (look && look.trim) {
    ctx.strokeStyle = look.trim;
    ctx.lineWidth = Math.max(0.8, len * 0.035);
    ctx.strokeRect(-len * 0.42, -w * 0.42, len * 0.84, w * 0.84);
  }
  if (look && len >= 12) skinDetail(ctx, look, len, w);
  // Bodega con el color del dueño (la borda le hace sombra por arriba)
  ctx.fillStyle = color;
  ctx.fillRect(-len * 0.34, -w * 0.32, len * 0.7, w * 0.64);
  if (len >= 12) {
    ctx.fillStyle = 'rgba(0, 10, 25, 0.24)';
    ctx.fillRect(-len * 0.34, -w * 0.32, len * 0.7, w * 0.1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(-len * 0.34, w * 0.26, len * 0.7, w * 0.06);
  }
  // Rampa, con sus nervios
  ctx.fillStyle = '#7b8793';
  ctx.fillRect(len * 0.36, -w * 0.36, len * 0.1, w * 0.72);
  if (len >= 16) {
    ctx.fillStyle = 'rgba(15, 22, 30, 0.4)';
    ctx.fillRect(len * 0.385, -w * 0.36, len * 0.014, w * 0.72);
    ctx.fillRect(len * 0.425, -w * 0.36, len * 0.014, w * 0.72);
  }
  // Cascos de los soldados
  if (len >= 14) {
    const r = Math.max(1, len * 0.045);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 2; j++) {
        const hx = -len * 0.24 + i * len * 0.15;
        const hy = (j ? 1 : -1) * w * 0.15;
        ctx.fillStyle = 'rgba(34, 42, 30, 0.92)';
        ctx.beginPath();
        ctx.arc(hx, hy, r, 0, Math.PI * 2);
        ctx.fill();
        if (len >= 22) {
          ctx.fillStyle = 'rgba(190, 205, 170, 0.5)';
          ctx.beginPath();
          ctx.arc(hx - r * 0.25, hy - r * 0.3, r * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  // Puente de mando a popa, con su ventanal
  ctx.fillStyle = look ? look.bridge : '#d7dde3';
  ctx.fillRect(-len * 0.47, -w * 0.24, len * 0.12, w * 0.48);
  if (len >= 16) {
    ctx.fillStyle = 'rgba(20, 32, 48, 0.7)';
    ctx.fillRect(-len * 0.385, -w * 0.18, len * 0.022, w * 0.36);
  }
  ctx.restore();
}

/**
 * Buque de guerra visto desde arriba (se reconoce a cualquier zoom): casco
 * con volumen, la cubierta del color de su dueño, el puente con su chimenea
 * y dos torres dobles que apuntan al blanco si dispara (en reposo, la de
 * popa mira atrás). `r` es el radio en píxeles; `aim`, el ángulo de tiro (o
 * null). `opts.look`: su aspecto (skins.js).
 * `opts.shadow: false` lo dibuja sin sombra y `opts.only: 'shadow'`, solo la
 * sombra (sin desplazar): así la portada guarda las dos piezas ya pintadas.
 */
export function drawWarship(ctx, x, y, ang, r, color, mine, aim = null, moving = 1, opts = {}) {
  ctx.save();
  ctx.translate(x, y);
  const onlyShadow = opts.only === 'shadow';
  const look = opts.look || null;
  const L = r * 1.9;
  const W = r * 0.62;
  const wake = (look && look.wake) || '230, 245, 255';
  // Estela corta detrás del buque
  if (moving > 0.05 && !onlyShadow) {
    ctx.save();
    ctx.rotate(ang);
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const g = ctx.createLinearGradient(-r * 0.8, 0, -r * 2.4, 0);
      g.addColorStop(0, `rgba(${wake}, ${0.45 * moving})`);
      g.addColorStop(1, `rgba(${wake}, 0)`);
      ctx.strokeStyle = g;
      ctx.lineWidth = Math.max(1, r * 0.14);
      ctx.beginPath();
      ctx.moveTo(-r * 0.75, side * r * 0.35);
      ctx.quadraticCurveTo(-r * 1.5, side * r * 0.7, -r * 2.4, side * r * 1.1);
      ctx.stroke();
    }
    // El bigote de espuma que levanta la proa
    ctx.strokeStyle = `rgba(${wake}, ${0.6 * moving})`;
    ctx.lineWidth = Math.max(0.8, r * 0.075);
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(L * 0.5, 0);
      ctx.quadraticCurveTo(L * 0.38, side * W * 0.62, L * 0.2, side * W * 0.74);
    }
    ctx.stroke();
    ctx.restore();
  }
  // El casco (a escala `a` de eslora y `b` de manga: la cubierta es el mismo trazado, más pequeño)
  const hull = (a = 1, b = 1) => {
    const l = L * a;
    const w = W * b;
    ctx.beginPath();
    ctx.moveTo(l * 0.5, 0);
    ctx.quadraticCurveTo(l * 0.34, -w * 0.47, l * 0.12, -w * 0.5);
    ctx.lineTo(-l * 0.4, -w * 0.5);
    ctx.quadraticCurveTo(-l * 0.5, -w * 0.48, -l * 0.5, -w * 0.24);
    ctx.lineTo(-l * 0.5, w * 0.24);
    ctx.quadraticCurveTo(-l * 0.5, w * 0.48, -l * 0.4, w * 0.5);
    ctx.lineTo(l * 0.12, w * 0.5);
    ctx.quadraticCurveTo(l * 0.34, w * 0.47, l * 0.5, 0);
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
  if (r >= 7) volume(ctx, W);
  ctx.lineWidth = Math.max(1.2, r * 0.09);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = mine ? '#ffffff' : 'rgba(10, 16, 24, 0.7)';
  ctx.stroke();
  // La cubierta, del color del dueño, con el filete del aspecto
  hull(0.84, 0.6);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = Math.max(0.7, r * 0.055);
  ctx.strokeStyle = look && look.trim ? look.trim : 'rgba(8, 14, 24, 0.4)';
  ctx.stroke();
  if (look && r >= 5) skinDetail(ctx, look, L, W);
  // Puente: el bloque, su sombra, el piso de arriba y el ventanal a proa
  ctx.fillStyle = 'rgba(0, 10, 25, 0.28)';
  ctx.fillRect(-L * 0.16, -W * 0.26, L * 0.31, W * 0.6);
  ctx.fillStyle = look ? look.bridge : '#eef2f5';
  ctx.fillRect(-L * 0.17, -W * 0.31, L * 0.31, W * 0.6);
  if (r >= 9) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(-L * 0.02, -W * 0.2, L * 0.1, W * 0.38);
    ctx.fillStyle = 'rgba(20, 32, 48, 0.72)';
    ctx.fillRect(L * 0.085, -W * 0.19, L * 0.022, W * 0.36);
    // Chimenea
    ctx.fillStyle = '#2b3440';
    ctx.beginPath();
    ctx.arc(-L * 0.1, 0, W * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0c1118';
    ctx.beginPath();
    ctx.arc(-L * 0.1, 0, W * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  const turret = (tx) => {
    ctx.save();
    ctx.translate(tx, 0);
    ctx.rotate(aim === null ? (tx < 0 ? Math.PI : 0) : aim - ang);
    ctx.fillStyle = '#26313c';
    if (r >= 13) {
      ctx.fillRect(0, -W * 0.14, L * 0.17, W * 0.09);
      ctx.fillRect(0, W * 0.05, L * 0.17, W * 0.09);
    } else ctx.fillRect(0, -W * 0.08, L * 0.17, W * 0.16);
    ctx.beginPath();
    ctx.arc(0, 0, W * 0.25, 0, Math.PI * 2);
    ctx.fillStyle = '#46525f';
    ctx.fill();
    if (r >= 13) {
      ctx.beginPath();
      ctx.arc(-W * 0.05, -W * 0.07, W * 0.12, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fill();
    }
    ctx.restore();
  };
  turret(L * 0.27);
  turret(-L * 0.31);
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
