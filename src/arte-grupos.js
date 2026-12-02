// Iconos de los grupos de edificios de la barra de abajo (Economía, Defensa y
// Ataque) y el candado de lo que aún no se puede construir, con el estilo del
// castillo del ayuntamiento (arte-hud.js): ilustración con contorno oscuro,
// luz de arriba a la izquierda y sombra en el suelo.
//   Economía: un saco de oro atado, con monedas apiladas delante.
//   Defensa: una torre almenada con escudo, tras un parapeto de sacos terreros.
//   Ataque: un cañón de bronce disparando, con su pila de balas.
// Solo canvas 2D (en unidades de una caja de 100×100).

const LINEA = '#2b1c0b';

let sinSombra = false;

/** Sombra en el suelo. */
function sombra(ctx, cx, cy, rx, ry, a = 0.4) {
  if (sinSombra) return;
  ctx.fillStyle = `rgba(0, 0, 0, ${a})`;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Montículo de hierba (como el del castillo). */
function monticulo(ctx, cx, cy, rx, ry) {
  ctx.fillStyle = '#5a3c1f';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 3.5, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(cx - rx * 0.25, cy - ry * 0.6, 2, cx, cy, rx);
  g.addColorStop(0, '#9bd866');
  g.addColorStop(1, '#3d7a2a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 40, 10, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

/** Estrella de cinco puntas. */
function estrella(ctx, x, y, r, fill, stroke) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
}

/** Destello de cuatro puntas. */
function destello(ctx, x, y, r, a = 0.95) {
  ctx.save();
  ctx.fillStyle = `rgba(255, 255, 240, ${a})`;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.16, y - r * 0.16, x + r, y);
  ctx.quadraticCurveTo(x + r * 0.16, y + r * 0.16, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.16, y + r * 0.16, x - r, y);
  ctx.quadraticCurveTo(x - r * 0.16, y - r * 0.16, x, y - r);
  ctx.fill();
  ctx.restore();
}

/** Oro: cara de una moneda o un lingote (claro arriba a la izquierda). */
function oroCara(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#fff6c4');
  g.addColorStop(0.35, '#ffd659');
  g.addColorStop(0.75, '#e09a1e');
  g.addColorStop(1, '#a8650c');
  return g;
}

/** Una moneda vista de lado y desde arriba, con su canto estriado. */
function moneda(ctx, x, y, r) {
  const ry = r * 0.42;
  const h = r * 0.34;
  // Canto
  const canto = ctx.createLinearGradient(x - r, 0, x + r, 0);
  canto.addColorStop(0, '#c98a1c');
  canto.addColorStop(0.4, '#f3bf3c');
  canto.addColorStop(1, '#8a520a');
  ctx.fillStyle = canto;
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  ctx.lineTo(x - r, y + h);
  ctx.ellipse(x, y + h, r, ry, 0, Math.PI, 0, true);
  ctx.lineTo(x + r, y);
  ctx.ellipse(x, y, r, ry, 0, 0, Math.PI, false);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(110, 60, 0, 0.55)';
  ctx.lineWidth = 0.7;
  for (let i = 1; i < 12; i++) {
    const a = (i / 12) * Math.PI;
    const ex = x + Math.cos(a) * r;
    const ey = y + Math.sin(a) * ry;
    ctx.beginPath();
    ctx.moveTo(ex, ey + 0.6);
    ctx.lineTo(ex, ey + h - 0.4);
    ctx.stroke();
  }
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - r, y);
  ctx.lineTo(x - r, y + h);
  ctx.ellipse(x, y + h, r, ry, 0, Math.PI, 0, true);
  ctx.lineTo(x + r, y);
  ctx.stroke();
  // Cara
  ctx.fillStyle = oroCara(ctx, x - r, y - ry, x + r * 0.6, y + ry);
  ctx.beginPath();
  ctx.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(150, 85, 5, 0.75)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.74, ry * 0.74, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / r);
  estrella(ctx, 0, 0, r * 0.42, '#f0a823', 'rgba(140, 80, 0, 0.8)');
  ctx.restore();
}

/** Una pila de `n` monedas con la base en (x, y). */
function pila(ctx, x, y, r, n) {
  const paso = r * 0.36;
  for (let i = 0; i < n; i++) moneda(ctx, x, y - i * paso - r * 0.34, r);
}

/** Economía: un saco de oro atado, con monedas apiladas delante. */
function economia(ctx) {
  sombra(ctx, 50, 91, 45, 7.5);
  monticulo(ctx, 50, 85, 43, 8.5);
  // Cuerpo del saco
  const cuerpo = new Path2D();
  cuerpo.moveTo(37, 41);
  cuerpo.bezierCurveTo(20, 50, 13, 68, 19, 81);
  cuerpo.bezierCurveTo(25, 92, 77, 93, 83, 81);
  cuerpo.bezierCurveTo(89, 67, 81, 50, 64, 41);
  cuerpo.closePath();
  const tela = ctx.createLinearGradient(18, 36, 86, 92);
  tela.addColorStop(0, '#f4d9a0');
  tela.addColorStop(0.45, '#cf9d58');
  tela.addColorStop(1, '#7c5226');
  ctx.fillStyle = tela;
  ctx.fill(cuerpo);
  // Arpillera: trama suave y pliegues
  ctx.save();
  ctx.clip(cuerpo);
  ctx.strokeStyle = 'rgba(95, 60, 22, 0.16)';
  ctx.lineWidth = 0.8;
  for (let i = -60; i < 100; i += 4.5) {
    ctx.beginPath();
    ctx.moveTo(i, 30);
    ctx.lineTo(i + 60, 95);
    ctx.stroke();
  }
  const luz = ctx.createRadialGradient(33, 58, 2, 33, 60, 30);
  luz.addColorStop(0, 'rgba(255, 246, 220, 0.5)');
  luz.addColorStop(1, 'rgba(255, 246, 220, 0)');
  ctx.fillStyle = luz;
  ctx.fillRect(0, 30, 100, 70);
  ctx.strokeStyle = 'rgba(90, 52, 18, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(42, 46);
  ctx.quadraticCurveTo(35, 58, 37, 72);
  ctx.moveTo(60, 46);
  ctx.quadraticCurveTo(68, 57, 66, 70);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.stroke(cuerpo);
  // Boca fruncida por encima del nudo
  const boca = new Path2D();
  boca.moveTo(39, 38);
  boca.bezierCurveTo(30, 33, 29, 21, 37, 17);
  boca.lineTo(43, 24);
  boca.lineTo(49.5, 13);
  boca.lineTo(56, 23);
  boca.lineTo(63.5, 16);
  boca.bezierCurveTo(71, 21, 70, 33, 62, 38);
  boca.closePath();
  const tela2 = ctx.createLinearGradient(30, 14, 70, 40);
  tela2.addColorStop(0, '#f0d296');
  tela2.addColorStop(1, '#9b6a33');
  ctx.fillStyle = tela2;
  ctx.fill(boca);
  ctx.stroke(boca);
  ctx.strokeStyle = 'rgba(90, 52, 18, 0.6)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(43, 24);
  ctx.lineTo(45, 35);
  ctx.moveTo(56, 23);
  ctx.lineTo(55, 35);
  ctx.stroke();
  // Cordón rojo y nudo
  const cordon = ctx.createLinearGradient(0, 35, 0, 44);
  cordon.addColorStop(0, '#f0644c');
  cordon.addColorStop(1, '#8e1f14');
  ctx.fillStyle = cordon;
  ctx.beginPath();
  ctx.roundRect(34.5, 35.5, 32, 7.5, 3.5);
  ctx.fill();
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(52, 41);
  ctx.quadraticCurveTo(55, 49, 51, 54);
  ctx.moveTo(54, 41);
  ctx.quadraticCurveTo(60, 47, 60, 53);
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 3.6;
  ctx.stroke();
  ctx.strokeStyle = '#c8392a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = cordon;
  ctx.beginPath();
  ctx.arc(53, 39.5, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Medallón de oro cosido al saco
  ctx.fillStyle = oroCara(ctx, 40, 56, 60, 78);
  ctx.beginPath();
  ctx.arc(50, 66, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(150, 85, 5, 0.8)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(50, 66, 7.6, 0, Math.PI * 2);
  ctx.stroke();
  estrella(ctx, 50, 66.4, 5.6, '#e9a21e', 'rgba(120, 66, 0, 0.9)');
  // Monedas delante
  pila(ctx, 24, 90, 12.5, 4);
  pila(ctx, 79, 92, 11, 2);
  moneda(ctx, 64, 86, 8.5);
  // Brillos
  destello(ctx, 19, 62, 6);
  destello(ctx, 74, 30, 5, 0.85);
  destello(ctx, 85, 66, 3.6, 0.8);
}

/** Saco terrero (para el parapeto de Defensa). */
function sacoTerrero(ctx, x, y, w, h) {
  const g = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
  g.addColorStop(0, '#e8d3a2');
  g.addColorStop(0.55, '#bf9a5e');
  g.addColorStop(1, '#7d5a2e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h * 0.48);
  ctx.fill();
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(90, 60, 25, 0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.2, y + h * 0.28);
  ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.45, x + w * 0.8, y + h * 0.28);
  ctx.stroke();
}

/** Piedra clara de las torres (como las del castillo). */
function piedraCilindro(ctx, x, w) {
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, '#f6ecd4');
  g.addColorStop(0.42, '#d9c49b');
  g.addColorStop(1, '#8c7550');
  return g;
}

/** Hiladas de sillares. */
function sillares(ctx, x, y, w, h, alto) {
  ctx.save();
  ctx.strokeStyle = 'rgba(80, 58, 30, 0.35)';
  ctx.lineWidth = 0.9;
  for (let yy = y + alto, f = 0; yy < y + h - 0.5; yy += alto, f++) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, yy);
    ctx.lineTo(x + w - 0.5, yy);
    ctx.stroke();
    for (let xx = x + (f % 2 ? 4 : 9); xx < x + w - 1; xx += 10) {
      ctx.beginPath();
      ctx.moveTo(xx, yy - alto);
      ctx.lineTo(xx, yy);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Defensa: torre almenada con escudo, tras un parapeto de sacos terreros. */
function defensa(ctx, t) {
  sombra(ctx, 50, 91, 45, 7.5);
  monticulo(ctx, 50, 84, 44, 9);
  // Estandarte azul en lo alto
  ctx.strokeStyle = '#3a2a16';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(50, 16);
  ctx.lineTo(50, 1.5);
  ctx.stroke();
  const ola = Math.sin(t * 3) * 1.2;
  const azul = ctx.createLinearGradient(50, 0, 70, 12);
  azul.addColorStop(0, '#6fb0ff');
  azul.addColorStop(1, '#2457a8');
  ctx.fillStyle = azul;
  ctx.beginPath();
  ctx.moveTo(51, 2);
  ctx.quadraticCurveTo(59, 0 + ola, 69, 4);
  ctx.lineTo(66, 8);
  ctx.lineTo(69, 12);
  ctx.quadraticCurveTo(59, 9.5 + ola, 51, 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Cuerpo de la torre
  ctx.fillStyle = piedraCilindro(ctx, 31, 38);
  ctx.fillRect(31, 33, 38, 42);
  sillares(ctx, 31, 33, 38, 42, 7);
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 2;
  ctx.strokeRect(31, 33, 38, 42);
  // Remate volado con matacanes y almenas
  ctx.fillStyle = piedraCilindro(ctx, 26, 48);
  ctx.fillRect(26, 22, 48, 11);
  ctx.strokeRect(26, 22, 48, 11);
  ctx.fillStyle = 'rgba(60, 40, 18, 0.55)';
  for (let mx = 29; mx < 72; mx += 7) {
    ctx.beginPath();
    ctx.arc(mx + 2.5, 33, 2.5, 0, Math.PI);
    ctx.fill();
  }
  ctx.fillStyle = '#e8d8b2';
  for (const mx of [26, 39, 52.5, 66]) {
    ctx.fillRect(mx, 14, 8, 8);
    ctx.strokeRect(mx, 14, 8, 8);
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(27.5, 23.5, 13, 2);
  // Escudo colgado: campo azul, borde de plata y una estrella de oro
  const escudo = new Path2D();
  escudo.moveTo(38, 38);
  escudo.lineTo(62, 38);
  escudo.lineTo(62, 50);
  escudo.bezierCurveTo(62, 58, 56, 63, 50, 66);
  escudo.bezierCurveTo(44, 63, 38, 58, 38, 50);
  escudo.closePath();
  const campo = ctx.createLinearGradient(38, 38, 62, 66);
  campo.addColorStop(0, '#5c9cf2');
  campo.addColorStop(1, '#1b3f80');
  ctx.fillStyle = campo;
  ctx.fill(escudo);
  ctx.strokeStyle = '#eef3fb';
  ctx.lineWidth = 3.2;
  ctx.stroke(escudo);
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 1.4;
  ctx.stroke(escudo);
  ctx.save();
  ctx.clip(escudo);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.moveTo(38, 38);
  ctx.lineTo(50, 38);
  ctx.lineTo(42, 66);
  ctx.lineTo(38, 66);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  estrella(ctx, 50, 50.5, 7, '#ffd659', '#7a4a06');
  // Parapeto de sacos terreros
  for (const [x, y] of [[9, 70], [25, 70], [41, 70], [57, 70], [73, 70]]) sacoTerrero(ctx, x, y, 18, 10.5);
  for (const [x, y] of [[3, 79], [18.5, 79.5], [34, 80], [49.5, 80], [65, 79.5], [80.5, 79]]) sacoTerrero(ctx, x, y, 16.5, 10.5);
}

/** Bala de cañón. */
function bala(ctx, x, y, r) {
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r);
  g.addColorStop(0, '#c4cbd8');
  g.addColorStop(0.45, '#4d5463');
  g.addColorStop(1, '#14171e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

/** Rueda de madera con llanta de hierro. */
function rueda(ctx, x, y, r, oscura) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = oscura ? '#3e2814' : '#6e4520';
  ctx.lineWidth = r * 0.16;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + 0.2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2);
    ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
    ctx.stroke();
  }
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = r * 0.42;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = oscura ? '#5a3a1c' : '#a06a34';
  ctx.lineWidth = r * 0.22;
  ctx.stroke();
  ctx.strokeStyle = oscura ? '#2c2f36' : '#5d6370';
  ctx.lineWidth = r * 0.14;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = oscura ? '#2c2f36' : '#7b8290';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.restore();
}

/** Ataque: un cañón de bronce disparando, con su pila de balas. */
function ataque(ctx, t) {
  sombra(ctx, 50, 91, 45, 7.5);
  monticulo(ctx, 50, 85, 43, 8.5);
  ctx.save();
  ctx.translate(-4, 1);
  // Humo y fogonazo en la boca (delante de ella: la boca queda en 80,6 / 41,1)
  const bx = 86;
  const by = 38;
  const humo = [[bx + 5, by - 9, 8], [bx - 1, by - 16, 6], [bx + 10, by - 1, 5]];
  for (const [x, y, r] of humo) {
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    g.addColorStop(1, 'rgba(190, 196, 210, 0.85)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60, 64, 80, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  const pulso = 1 + Math.sin(t * 6) * 0.06;
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(-0.42);
  ctx.scale(pulso, pulso);
  ctx.beginPath();
  for (let i = 0; i < 14; i++) {
    const r = i % 2 ? 4 : i % 4 === 0 ? 13 : 9;
    const a = (i / 14) * Math.PI * 2;
    ctx.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.75);
  }
  ctx.closePath();
  ctx.fillStyle = '#ff8a1e';
  ctx.fill();
  ctx.strokeStyle = '#8e2a08';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, 5.5, 3.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#fff2a0';
  ctx.fill();
  ctx.restore();
  // Rueda de atrás (más oscura)
  rueda(ctx, 50, 72, 12.5, true);
  // Cureña de madera
  const cur = ctx.createLinearGradient(14, 56, 62, 86);
  cur.addColorStop(0, '#b77a42');
  cur.addColorStop(1, '#5a3216');
  ctx.fillStyle = cur;
  ctx.beginPath();
  ctx.moveTo(8, 84);
  ctx.lineTo(13, 80);
  ctx.lineTo(36, 61);
  ctx.lineTo(54, 55);
  ctx.lineTo(60, 63);
  ctx.lineTo(44, 74);
  ctx.lineTo(14, 87);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = '#3a3f4a';
  for (const [x, y] of [[22, 77], [34, 69], [48, 62]]) {
    ctx.beginPath();
    ctx.arc(x, y, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Tubo de bronce (apuntando arriba a la derecha)
  ctx.save();
  ctx.translate(45, 57);
  ctx.rotate(-0.42);
  const tubo = new Path2D();
  tubo.moveTo(-22, -10.5);
  tubo.lineTo(30, -7.2);
  tubo.lineTo(31.5, -9.3);
  tubo.lineTo(39, -9.3);
  tubo.lineTo(39, 9.3);
  tubo.lineTo(31.5, 9.3);
  tubo.lineTo(30, 7.2);
  tubo.lineTo(-22, 10.5);
  tubo.bezierCurveTo(-29, 10.5, -31, 5, -31, 0);
  tubo.bezierCurveTo(-31, -5, -29, -10.5, -22, -10.5);
  tubo.closePath();
  const bronce = ctx.createLinearGradient(0, -10.5, 0, 10.5);
  bronce.addColorStop(0, '#fff3c6');
  bronce.addColorStop(0.22, '#f2c062');
  bronce.addColorStop(0.62, '#c07c2a');
  bronce.addColorStop(1, '#5e3a10');
  ctx.fillStyle = bronce;
  ctx.fill(tubo);
  // Refuerzos
  const aro = ctx.createLinearGradient(0, -12, 0, 12);
  aro.addColorStop(0, '#ffe7a3');
  aro.addColorStop(0.5, '#b0701f');
  aro.addColorStop(1, '#4e2e0a');
  for (const [x, w, r] of [[-17, 4, 11.6], [3, 3.6, 9.8], [24, 3.4, 8.6]]) {
    ctx.fillStyle = aro;
    ctx.fillRect(x, -r, w, r * 2);
    ctx.strokeStyle = LINEA;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(x, -r, w, r * 2);
  }
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 2;
  ctx.stroke(tubo);
  ctx.strokeStyle = 'rgba(255, 252, 230, 0.7)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-20, -6.5);
  ctx.lineTo(29, -4.6);
  ctx.stroke();
  // Boca y cascabel
  ctx.fillStyle = '#1a0f05';
  ctx.beginPath();
  ctx.ellipse(39, 0, 2.4, 6.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = bronce;
  ctx.beginPath();
  ctx.arc(-34, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
  // Muñón sobre la cureña
  ctx.fillStyle = '#7b8290';
  ctx.beginPath();
  ctx.arc(45, 58, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  // Rueda de delante
  rueda(ctx, 40, 75, 14, false);
  ctx.restore();
  // Pila de balas
  bala(ctx, 74, 84, 6.2);
  bala(ctx, 87, 84, 6.2);
  bala(ctx, 80.5, 74, 6.2);
}

const DIBUJOS = { economia, defensa, ataque };

/**
 * Icono del grupo `id` ('economia', 'defensa' o 'ataque') centrado en
 * (cx, cy) en una caja de `size`. opts: { t (segundos, para la bandera y el
 * fogonazo), contorno (px de un borde oscuro alrededor, para tamaños
 * pequeños) }. Devuelve false si no hay dibujo para ese grupo.
 */
export function drawGroupIcon(ctx, id, cx, cy, size, opts = {}) {
  const fn = DIBUJOS[id];
  if (!fn) return false;
  // Con contorno (para la barra, a 24–34 px): la silueta, sin la sombra del
  // suelo, en oscuro y ensanchada `contorno` píxeles por debajo del dibujo
  const borde = typeof document !== 'undefined' ? opts.contorno || 0 : 0;
  if (borde > 0) {
    const px = Math.max(8, Math.ceil(size));
    const pad = Math.ceil(borde) + 1;
    const lado = px + pad * 2;
    const lienzo = () => {
      const c = document.createElement('canvas');
      c.width = c.height = lado;
      return c;
    };
    const icono = lienzo();
    drawGroupIcon(icono.getContext('2d'), id, lado / 2, lado / 2, px, { t: opts.t });
    const solo = lienzo();
    sinSombra = true;
    drawGroupIcon(solo.getContext('2d'), id, lado / 2, lado / 2, px, { t: opts.t });
    sinSombra = false;
    const sil = lienzo();
    const g = sil.getContext('2d');
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      g.drawImage(solo, Math.cos(a) * borde, Math.sin(a) * borde);
    }
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = opts.colorContorno || 'rgba(6, 9, 18, 0.92)';
    g.fillRect(0, 0, lado, lado);
    const k = size / px;
    const x0 = cx - (lado * k) / 2;
    const y0 = cy - (lado * k) / 2;
    ctx.drawImage(sil, x0, y0, lado * k, lado * k);
    ctx.drawImage(icono, x0, y0, lado * k, lado * k);
    return true;
  }
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round';
  fn(ctx, opts.t || 0);
  ctx.restore();
  return true;
}

/**
 * Candado (lo que aún no se puede construir): arco de acero y cuerpo de
 * bronce con su bocallave, centrado en (cx, cy) en una caja de `size`.
 */
export function drawPadlock(ctx, cx, cy, size) {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Arco
  ctx.beginPath();
  ctx.moveTo(30, 50);
  ctx.lineTo(30, 33);
  ctx.arc(50, 33, 20, Math.PI, 0);
  ctx.lineTo(70, 50);
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 15;
  ctx.stroke();
  const acero = ctx.createLinearGradient(30, 10, 70, 50);
  acero.addColorStop(0, '#f2f5fb');
  acero.addColorStop(0.5, '#a7afbf');
  acero.addColorStop(1, '#5b6272');
  ctx.strokeStyle = acero;
  ctx.lineWidth = 9;
  ctx.stroke();
  // Cuerpo
  const cuerpo = ctx.createLinearGradient(18, 44, 78, 94);
  cuerpo.addColorStop(0, '#ffe9a0');
  cuerpo.addColorStop(0.4, '#f0b43c');
  cuerpo.addColorStop(1, '#94560c');
  ctx.fillStyle = cuerpo;
  ctx.beginPath();
  ctx.roundRect(17, 44, 66, 50, 10);
  ctx.fill();
  ctx.strokeStyle = LINEA;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.beginPath();
  ctx.roundRect(22, 49, 56, 8, 4);
  ctx.fill();
  // Bocallave
  ctx.fillStyle = '#2b1606';
  ctx.beginPath();
  ctx.arc(50, 66, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(46.5, 68);
  ctx.lineTo(53.5, 68);
  ctx.lineTo(55, 84);
  ctx.lineTo(45, 84);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
