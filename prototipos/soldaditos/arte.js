// Los dibujos del mapa, todos en una sola imagen (así la tarjeta gráfica los
// pinta de una vez). Los edificios son los del juego (img/edificios.webp);
// lo nuevo son los soldaditos, los tanques y las casitas, pequeños y con el
// mismo acabado: luz de arriba a la izquierda, borde oscuro y color sobrio.
import { mutedRgb, shadeRgb, territoryRgb, vividRgb } from '../../src/colors.js';

export const LADO = 2048;
const ALTO = 1024;
const E = 3; // píxeles por unidad de dibujo
const TINTA = '#171a24';

export const rgbDe = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const css = ([r, g, b], a = 1) => (a === 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`);

/** Los colores de un país, con las mismas cuentas que el juego (src/render.js). */
export function colores(p, mio) {
  const c = rgbDe(p.color);
  const palido = mio ? mutedRgb(c, 0.82, 0.42, 0.62) : territoryRgb(c);
  return {
    base: c,
    relleno: palido,
    linea: mio ? [255, 255, 255] : vividRgb(palido, 0.2, 0.46, 0.08, 0.28),
    franja: mio ? vividRgb(c, 0.1, 1.1, 0.36, 0.7) : vividRgb(palido, 0.12, 0.76, 0.2, 0.52),
    ropa: mutedRgb(c, 0.5, 0.3, 0.44),
    tejado: mutedRgb(c, 0.48, 0.28, 0.42),
  };
}

class Atlas {
  constructor() {
    this.lienzo = document.createElement('canvas');
    this.lienzo.width = LADO;
    this.lienzo.height = ALTO;
    this.g = this.lienzo.getContext('2d');
    this.x = this.y = 2;
    this.alto = 0;
    this.s = {};
  }

  /** Reserva `w` × `h` píxeles y dibuja dentro. (ax, ay): dónde pisa, de 0 a 1. */
  pon(nombre, w, h, pinta, ax = 0.5, ay = 0.5) {
    if (this.x + w + 4 > LADO) {
      this.x = 2;
      this.y += this.alto + 4;
      this.alto = 0;
    }
    if (this.y + h > ALTO) throw new Error(`no cabe ${nombre}`);
    const { g, x, y } = this;
    g.save();
    g.beginPath();
    g.rect(x - 1, y - 1, w + 2, h + 2);
    g.clip();
    g.translate(x, y);
    pinta(g, w, h);
    g.restore();
    this.s[nombre] = { u0: x / LADO, v0: y / ALTO, u1: (x + w) / LADO, v1: (y + h) / ALTO, w, h, ax, ay, prop: w / h };
    this.x += w + 4;
    this.alto = Math.max(this.alto, h);
  }
}

const caja = (g, x, y, w, h, r) => {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
};
const degrada = (g, x0, y0, x1, y1, ...pasos) => {
  const d = g.createLinearGradient(x0, y0, x1, y1);
  pasos.forEach((c, i) => d.addColorStop(i / (pasos.length - 1), c));
  return d;
};

const ACERO = ['#e4e9f1', '#a9b3c2', '#6c7686'];
const PIEL = ['#e9c09a', '#c08f69'];

/** Un soldadito mirando a la derecha, en 20 × 24 unidades; pisa en (10, 22). */
function soldadito(g, ropa, tipo, paso) {
  g.scale(E, E);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.lineWidth = 0.85;
  g.strokeStyle = TINTA;
  // Piernas: el paso las separa (−1…1)
  const p = paso * 2;
  for (const [x, dx, sube, c] of [[7.7, -p, paso < 0 ? 0.9 : 0, '#2a2d38'], [11, p, paso > 0 ? 0.9 : 0, '#3b4050']]) {
    caja(g, x + dx * 0.75 - 1.4, 15 - sube, 2.9, 6.2, 0.6);
    g.fillStyle = c;
    g.fill();
    g.stroke();
    caja(g, x + dx - 1.4, 19.9 - sube, 3.7, 2.1, 0.6);
    g.fillStyle = '#3d2d20';
    g.fill();
    g.stroke();
  }
  // Casaca, casi cuadrada, con hombreras, correaje y cinturón
  const cl = shadeRgb(ropa, 1.22);
  const os = shadeRgb(ropa, 0.55);
  caja(g, 5.9, 8, 8.4, 9.2, 1.3);
  g.fillStyle = degrada(g, 5.5, 8, 14.4, 16, css(cl), css(ropa), css(os));
  g.fill();
  g.stroke();
  g.strokeStyle = 'rgba(38,26,16,.75)';
  g.lineWidth = 1.1;
  g.beginPath();
  g.moveTo(7, 8.8);
  g.lineTo(12.6, 13.6);
  g.stroke();
  g.fillStyle = '#4b3521';
  g.fillRect(6.3, 13.5, 7.6, 1.3);
  g.fillStyle = '#c9a24e';
  g.fillRect(9.6, 13.4, 1.4, 1.5);
  g.strokeStyle = TINTA;
  g.lineWidth = 0.85;
  if (tipo !== 'obrero') {
    caja(g, 4.9, 7.8, 3.4, 2.7, 1.1);
    g.fillStyle = degrada(g, 5, 8, 8, 10.5, ACERO[0], ACERO[2]);
    g.fill();
    g.stroke();
  }
  // Cabeza, pequeña
  caja(g, 7.6, 4.4, 5.4, 4.2, 1.1);
  g.fillStyle = degrada(g, 7.6, 5, 13, 8.6, ...PIEL);
  g.fill();
  g.stroke();
  g.beginPath();
  if (tipo === 'obrero') {
    // Gorra de faena
    g.moveTo(6.9, 5.6);
    g.quadraticCurveTo(7, 2.8, 10, 2.8);
    g.quadraticCurveTo(12.8, 2.8, 13.1, 5);
    g.lineTo(14.6, 5.6);
    g.lineTo(14.4, 6.1);
    g.lineTo(6.9, 6.1);
    g.closePath();
    g.fillStyle = degrada(g, 7, 2.6, 13.6, 6.4, '#d8bd80', '#9c7a40');
    g.fill();
    g.stroke();
    return;
  }
  // Casco de acero de ala corta
  g.moveTo(6.7, 6);
  g.quadraticCurveTo(6.5, 2, 10.3, 2);
  g.quadraticCurveTo(13.8, 2, 13.9, 5.7);
  g.lineTo(14.8, 6.5);
  g.lineTo(6, 6.5);
  g.closePath();
  g.fillStyle = degrada(g, 7, 2, 14, 6.5, ...ACERO);
  g.fill();
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,.75)';
  g.fillRect(8.3, 3, 1.7, 0.7);
}

/** El brazo con la espada, en vertical: gira por el hombro, que está en (4, 15.5) de 8 × 18. */
function espada(g, ropa) {
  g.scale(E, E);
  g.lineJoin = 'round';
  g.strokeStyle = TINTA;
  g.lineWidth = 0.9;
  g.beginPath();
  g.moveTo(3, 9.4);
  g.lineTo(3, 2.6);
  g.lineTo(4, 0.9);
  g.lineTo(5, 2.6);
  g.lineTo(5, 9.4);
  g.closePath();
  g.fillStyle = degrada(g, 3, 0, 5, 0, '#ffffff', '#c3ccd8', '#8791a1');
  g.fill();
  g.stroke();
  caja(g, 1.6, 9, 4.8, 1.4, 0.5);
  g.fillStyle = '#d9a83f';
  g.fill();
  g.stroke();
  caja(g, 2.6, 10.6, 2.8, 5.6, 1.2);
  g.fillStyle = css(shadeRgb(ropa, 0.9));
  g.fill();
  g.stroke();
  g.fillStyle = PIEL[0];
  g.fillRect(3.1, 10.8, 1.9, 1.5);
}

function lanza(g, ropa) {
  g.scale(E, E);
  g.lineJoin = 'round';
  g.strokeStyle = TINTA;
  g.lineWidth = 0.9;
  caja(g, 3.3, 5, 1.4, 14, 0.4);
  g.fillStyle = '#8a6238';
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(4, 0.8);
  g.lineTo(5.8, 4.4);
  g.lineTo(4, 6);
  g.lineTo(2.2, 4.4);
  g.closePath();
  g.fillStyle = degrada(g, 2, 0, 6, 0, '#ffffff', '#98a3b3');
  g.fill();
  g.stroke();
  caja(g, 2.6, 12, 2.8, 3, 1);
  g.fillStyle = css(shadeRgb(ropa, 0.9));
  g.fill();
  g.stroke();
}

function escudo(g, ropa) {
  g.scale(E, E);
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(1, 1.6);
  g.quadraticCurveTo(5, 0.4, 9, 1.6);
  g.lineTo(9, 8);
  g.quadraticCurveTo(8.6, 12, 5, 13.6);
  g.quadraticCurveTo(1.4, 12, 1, 8);
  g.closePath();
  g.fillStyle = degrada(g, 1, 1, 9, 12, css(shadeRgb(ropa, 1.35)), css(ropa), css(shadeRgb(ropa, 0.6)));
  g.fill();
  g.strokeStyle = TINTA;
  g.lineWidth = 2;
  g.stroke();
  g.strokeStyle = '#cfd6e0';
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = '#e9eef5';
  g.beginPath();
  g.arc(5, 6.4, 1.5, 0, 7);
  g.fill();
  g.strokeStyle = TINTA;
  g.lineWidth = 0.6;
  g.stroke();
}

/** Tanque de lado, mirando a la derecha: el casco (34 × 20) y, aparte, la torre con su cañón. */
function tanque(g, ropa) {
  g.scale(E, E);
  g.lineJoin = 'round';
  g.lineWidth = 1.1;
  g.strokeStyle = TINTA;
  caja(g, 2, 11, 27, 7.4, 3.7);
  g.fillStyle = degrada(g, 0, 11, 0, 18, '#5b606c', '#2c303a');
  g.fill();
  g.stroke();
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.arc(6 + i * 4.8, 14.9, 2, 0, 7);
    g.fillStyle = i % 2 ? '#8b93a1' : '#79808e';
    g.fill();
    g.stroke();
  }
  g.beginPath();
  g.moveTo(3, 11.4);
  g.lineTo(5.6, 7.2);
  g.lineTo(25, 7.2);
  g.lineTo(29.4, 11.4);
  g.closePath();
  g.fillStyle = degrada(g, 4, 7, 26, 12, css(shadeRgb(ropa, 1.3)), css(ropa), css(shadeRgb(ropa, 0.6)));
  g.fill();
  g.stroke();
}
function torre(g, ropa) {
  g.scale(E, E);
  g.lineJoin = 'round';
  g.lineWidth = 1.1;
  g.strokeStyle = TINTA;
  caja(g, 11, 3.4, 13, 2.6, 0.8);
  g.fillStyle = degrada(g, 0, 3, 0, 6, '#c3cad6', '#5d6573');
  g.fill();
  g.stroke();
  caja(g, 2, 1.4, 11, 7, 2.4);
  g.fillStyle = degrada(g, 2, 1, 12, 8, css(shadeRgb(ropa, 1.35)), css(ropa), css(shadeRgb(ropa, 0.62)));
  g.fill();
  g.stroke();
  caja(g, 4.6, 0.7, 4.4, 1.8, 0.7);
  g.fillStyle = '#7b8392';
  g.fill();
  g.stroke();
}

/** Casita: como las casas blancas de la ciudad del juego, pero una sola y con el tejado de su país. */
function casita(g, tejado) {
  g.scale(E, E);
  g.lineJoin = 'round';
  g.lineWidth = 0.9;
  g.strokeStyle = TINTA;
  // Lado en sombra y fachada
  g.beginPath();
  g.moveTo(11, 9);
  g.lineTo(18.4, 9);
  g.lineTo(18.4, 16);
  g.lineTo(11, 17.4);
  g.closePath();
  g.fillStyle = degrada(g, 11, 0, 18, 0, '#cbb893', '#a08c69');
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(3, 9.6);
  g.lineTo(7, 5);
  g.lineTo(11, 9.6);
  g.lineTo(11, 17.4);
  g.lineTo(3, 16.6);
  g.closePath();
  g.fillStyle = degrada(g, 3, 6, 11, 17, '#fbf1da', '#e2d0aa');
  g.fill();
  g.stroke();
  g.fillStyle = '#5b3d24';
  g.fillRect(5.6, 12.2, 2.8, 4.7);
  g.fillStyle = '#3f5870';
  g.fillRect(13.4, 11.4, 2.4, 2.4);
  // Tejado a dos aguas
  g.beginPath();
  g.moveTo(7, 3.4);
  g.lineTo(15.6, 3);
  g.lineTo(19.6, 9.2);
  g.lineTo(11.6, 10.4);
  g.closePath();
  g.fillStyle = degrada(g, 8, 3, 18, 10, css(shadeRgb(tejado, 1.25)), css(tejado), css(shadeRgb(tejado, 0.68)));
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(7, 3.4);
  g.lineTo(1.8, 10);
  g.lineTo(3.2, 10.6);
  g.lineTo(7, 6);
  g.lineTo(10.8, 10.9);
  g.lineTo(12, 10.2);
  g.closePath();
  g.fillStyle = css(shadeRgb(tejado, 1.1));
  g.fill();
  g.stroke();
}

/** Bandera de ataque, ondeando (4 poses). */
function pendon(g, color, k) {
  g.scale(E, E);
  g.lineJoin = 'round';
  g.strokeStyle = TINTA;
  g.lineWidth = 1;
  caja(g, 3, 1.4, 1.7, 26, 0.7);
  g.fillStyle = degrada(g, 3, 0, 5, 0, '#e8c98a', '#8a6238');
  g.fill();
  g.stroke();
  const a = (k / 4) * Math.PI * 2;
  const borde = (x) => Math.sin(x * 0.42 - a) * 1.1 * (x / 14);
  g.beginPath();
  g.moveTo(4.8, 2.6);
  for (let x = 0; x <= 14; x++) g.lineTo(4.8 + x, 2.6 + borde(x));
  g.lineTo(16, 7 + borde(11));
  for (let x = 14; x >= 0; x--) g.lineTo(4.8 + x, 11.4 + borde(x));
  g.closePath();
  g.fillStyle = degrada(g, 4, 2, 19, 11, css(shadeRgb(color, 1.3)), css(color), css(shadeRgb(color, 0.7)));
  g.fill();
  g.stroke();
}

/** Monta la imagen: `edificios` es la del juego; `paises`, los del motor; `yo`, el tuyo. */
export function montaArte(edificios, paises, yo) {
  const A = new Atlas();
  A.g.imageSmoothingQuality = 'high';
  // Los edificios del juego: seis ayuntamientos y tres niveles de cada uno
  for (let i = 0; i < 6; i++) A.pon(`ayto${i + 1}`, 168, 168, (g) => g.drawImage(edificios, i * 192, 0, 192, 192, 0, 0, 168, 168), 0.5, 0.86);
  const col = { ciudad: 0, puerto: 1, fabrica: 2, puesto: 3 };
  for (const [tipo, c] of Object.entries(col)) for (let n = 0; n < 3; n++) {
    const k = c + 6 * n;
    A.pon(`${tipo}${n + 1}`, 96, 96, (g) => g.drawImage(edificios, (k % 12) * 96, 192 + Math.floor(k / 12) * 96, 96, 96, 0, 0, 96, 96), 0.5, 0.84);
  }
  for (const p of paises) {
    if (!p) continue;
    const c = colores(p, p.id === yo);
    const n = p.id;
    for (const tipo of ['soldado', 'obrero']) [0, 1, 0.1, -1].forEach((paso, k) => A.pon(`${tipo}${n}_${k}`, 20 * E, 24 * E, (g) => soldadito(g, c.ropa, tipo, paso), 0.5, 22 / 24));
    A.pon(`espada${n}`, 8 * E, 18 * E, (g) => espada(g, c.ropa), 0.5, 15 / 18);
    A.pon(`lanza${n}`, 8 * E, 20 * E, (g) => lanza(g, c.ropa), 0.5, 13.5 / 20);
    A.pon(`escudo${n}`, 10 * E, 15 * E, (g) => escudo(g, c.ropa));
    A.pon(`tanque${n}`, 31 * E, 20 * E, (g) => tanque(g, c.ropa), 0.5, 18 / 20);
    A.pon(`torre${n}`, 26 * E, 10 * E, (g) => torre(g, c.ropa), 0.3, 0.8);
    A.pon(`casa${n}`, 21 * E, 19 * E, (g) => casita(g, c.tejado), 0.5, 16 / 19);
    for (let k = 0; k < 4; k++) A.pon(`pendon${n}_${k}`, 21 * E, 29 * E, (g) => pendon(g, c.base, k), 3.8 / 21, 27.6 / 29);
    // La peana de los edificios, como en el juego: un óvalo de su color
    A.pon(`peana${n}`, 120, 42, (g) => {
      g.beginPath();
      g.ellipse(60, 21, 55, 17, 0, 0, 7);
      g.strokeStyle = n === yo ? '#fffade' : '#101e32';
      g.lineWidth = 7;
      g.stroke();
      g.fillStyle = css(c.base);
      g.fill();
    });
    // De lejos, cada soldadito es un punto de su color
    A.pon(`punto${n}`, 18, 18, (g) => {
      g.beginPath();
      g.arc(9, 9, 6.4, 0, 7);
      g.fillStyle = css(shadeRgb(c.ropa, 1.35));
      g.fill();
      g.lineWidth = 2.6;
      g.strokeStyle = n === yo ? '#ffffff' : '#10131c';
      g.stroke();
    });
  }
  // Comunes
  A.pon('sombra', 48, 24, (g) => {
    const d = g.createRadialGradient(24, 24, 2, 24, 24, 22);
    d.addColorStop(0, 'rgba(6,10,20,.55)');
    d.addColorStop(1, 'rgba(6,10,20,0)');
    g.scale(1, 0.5);
    g.fillStyle = d;
    g.fillRect(0, 0, 48, 48);
  });
  A.pon('cuadro', 8, 8, (g) => {
    g.fillStyle = '#fff';
    g.fillRect(-1, -1, 10, 10);
  });
  A.pon('humo', 48, 48, (g) => {
    const d = g.createRadialGradient(24, 24, 2, 24, 24, 23);
    d.addColorStop(0, 'rgba(255,255,255,.9)');
    d.addColorStop(0.55, 'rgba(255,255,255,.45)');
    d.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = d;
    g.fillRect(0, 0, 48, 48);
  });
  // El rastro del espadazo: una media luna
  A.pon('tajo', 72, 72, (g) => {
    g.translate(18, 54);
    const d = g.createRadialGradient(0, 0, 24, 0, 0, 52);
    d.addColorStop(0, 'rgba(255,255,255,0)');
    d.addColorStop(0.75, 'rgba(255,255,255,.75)');
    d.addColorStop(1, 'rgba(255,255,255,.95)');
    g.fillStyle = d;
    g.beginPath();
    g.arc(0, 0, 51, -1.5, 0.35);
    g.arc(-6, -4, 40, 0.3, -1.4, true);
    g.closePath();
    g.fill();
  }, 0.25, 0.75);
  A.pon('chispa', 48, 48, (g) => {
    g.translate(24, 24);
    g.fillStyle = '#fff';
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const r = i % 2 ? 4 : i % 4 ? 14 : 22;
      g.lineTo(Math.cos((i / 16) * 2 * Math.PI) * r, Math.sin((i / 16) * 2 * Math.PI) * r);
    }
    g.closePath();
    g.fill();
  });
  A.pon('anillo', 128, 64, (g) => {
    g.beginPath();
    g.ellipse(64, 32, 57, 27, 0, 0, 7);
    g.lineWidth = 6;
    g.strokeStyle = '#fff';
    g.stroke();
  });
  A.pon('moneda', 32, 32, (g) => {
    g.beginPath();
    g.arc(16, 16, 12.5, 0, 7);
    g.fillStyle = degrada(g, 6, 4, 26, 28, '#ffe9a8', '#f2b33d', '#b47f22');
    g.fill();
    g.lineWidth = 2.4;
    g.strokeStyle = '#5d3f0c';
    g.stroke();
    g.beginPath();
    g.arc(16, 16, 7.4, 0, 7);
    g.lineWidth = 1.8;
    g.strokeStyle = 'rgba(120,80,15,.75)';
    g.stroke();
  });
  A.pon('bala', 14, 14, (g) => {
    g.beginPath();
    g.arc(7, 7, 5, 0, 7);
    g.fillStyle = '#23262f';
    g.fill();
  });
  // Peligro: dos espadas cruzadas en un disco rojo (donde te atacan)
  A.pon('peligro', 64, 64, (g) => {
    g.beginPath();
    g.arc(32, 32, 27, 0, 7);
    g.fillStyle = degrada(g, 10, 8, 50, 56, '#ff7a6b', '#b3261e');
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = '#fff1ea';
    g.stroke();
    g.translate(32, 32);
    for (const s of [-1, 1]) {
      g.save();
      g.rotate(s * 0.78);
      g.fillStyle = '#fff';
      g.fillRect(-2.4, -18, 4.8, 26);
      g.fillRect(-7, 7, 14, 3.6);
      g.fillRect(-2, 10, 4, 7);
      g.restore();
    }
  });
  // Insignias de nivel, como las del juego
  for (let n = 1; n <= 6; n++) A.pon(`nivel${n}`, 40, 40, (g) => {
    g.beginPath();
    g.arc(20, 20, 16.5, 0, 7);
    g.fillStyle = '#101d30';
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = '#ffcf68';
    g.stroke();
    g.fillStyle = '#fff2cd';
    g.font = '800 23px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(n), 20, 21.5);
  });
  for (let n = 0; n < 10; n++) A.pon(`d${n}`, 26, 38, (g) => {
    g.font = '800 32px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 7;
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(7,14,28,.9)';
    g.strokeText(String(n), 13, 20);
    g.fillStyle = '#fff';
    g.fillText(String(n), 13, 20);
  });
  return { lienzo: A.lienzo, s: A.s };
}
