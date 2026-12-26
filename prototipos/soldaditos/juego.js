// La pantalla del prototipo: dibuja el mapa y las tropas, y convierte los
// toques en órdenes. Las reglas están en motor.js; aquí no se decide nada.
import { dibujo, mezcla, pintaTerreno, PX, ruido } from './arte.js';
import { EDIFICIOS, H, Motor, PAISES, R, TPS, TROPAS, W } from './motor.js';

const $ = (id) => document.getElementById(id);
const lienzo = $('mapa');
const g = lienzo.getContext('2d', { alpha: false });
const TINTA = '#2a2320';
const quieto = matchMedia('(prefers-reduced-motion: reduce)');

let m = null; // la partida
let yo = null;
let demo = true;
let terreno = null;
let capa = null; // de quién es cada casilla, ya pintado
let cg = null;
let pausa = false;
let prisa = 1;
let modo = null; // edificio o tropa que se va a colocar
let elegido = 0; // país del inicio
let nivel = 0;
let acum = 0;
let antes = 0;
let reloj = 0;
let ancho = 0;
let alto = 0;
let dpr = 1;
const cam = { x: W / 2, y: H / 2, z: 6, ax: null, ay: null, az: null };
const brillos = []; // casillas recién tomadas
const chispas = [];
const letreros = [];
const cortes = [];
let sacude = 0;

// ---------------------------------------------------------------- partida

function nueva(jugador, dificultad, solo = false) {
  m = new Motor({ semilla: (Math.random() * 1e9) | 0, jugador, nivel: solo ? 1 : dificultad });
  yo = m.paises[m.yo];
  if (solo) yo.humano = false;
  demo = solo;
  terreno = pintaTerreno(m, W, H);
  capa = document.createElement('canvas');
  capa.width = W * PX;
  capa.height = H * PX;
  cg = capa.getContext('2d');
  m.cambios.length = 0;
  for (let t = 0; t < W * H; t++) if (m.dueno[t]) pintaCasilla(t);
  for (const l of [brillos, chispas, letreros, cortes]) l.length = 0;
  pausa = false;
  modo = null;
  acum = 0;
}

/** Repinta la capa de color de una casilla, con su frontera. */
function pintaCasilla(t) {
  const x = t % W;
  const y = (t / W) | 0;
  const X = x * PX;
  const Y = y * PX;
  cg.clearRect(X, Y, PX, PX);
  const o = m.dueno[t];
  if (!o) return;
  const col = m.paises[o].color;
  cg.globalAlpha = 0.5;
  cg.fillStyle = col;
  cg.fillRect(X, Y, PX, PX);
  // Tramado: que se note que son cuadros
  cg.globalAlpha = 0.16;
  cg.fillStyle = (x + y) % 2 ? '#fff6dc' : col;
  cg.fillRect(X, Y, PX, PX);
  cg.globalAlpha = 1;
  cg.fillStyle = mezcla(col, '#241a2e', 0.38);
  const otro = (a, b) => a < 0 || b < 0 || a >= W || b >= H || m.dueno[b * W + a] !== o;
  if (otro(x, y - 1)) cg.fillRect(X, Y, PX, 2);
  if (otro(x, y + 1)) cg.fillRect(X, Y + PX - 2, PX, 2);
  if (otro(x - 1, y)) cg.fillRect(X, Y, 2, PX);
  if (otro(x + 1, y)) cg.fillRect(X + PX - 2, Y, 2, PX);
}

function repinta() {
  const v = new Set();
  for (const t of m.cambios) {
    v.add(t);
    if (t % W) v.add(t - 1);
    if (t % W < W - 1) v.add(t + 1);
    if (t >= W) v.add(t - W);
    if (t < W * (H - 1)) v.add(t + W);
  }
  m.cambios.length = 0;
  for (const t of v) pintaCasilla(t);
}

// ---------------------------------------------------------------- sonido

const son = { ctx: null, on: true, ultimo: {} };
function suena(que, x, y) {
  if (!son.ctx || !son.on || demo) return;
  const c = son.ctx;
  const T = c.currentTime;
  const cada = { golpe: 0.07, choque: 0.06, casilla: 0.09, cañon: 0.12, nace: 0.15 }[que] || 0.03;
  if (T - (son.ultimo[que] || 0) < cada) return;
  let v = 1;
  if (x !== undefined) {
    // Lo que no se ve, no se oye; de lejos, más bajo
    const sx = (x - cam.x) * cam.z;
    const sy = (y - cam.y) * cam.z;
    if (Math.abs(sx) > ancho / 2 + 40 || Math.abs(sy) > alto / 2 + 40) return;
    v = Math.min(1, cam.z / 14);
  }
  son.ultimo[que] = T;
  const nota = (f, d, tipo, vol, f2 = f, en = 0) => {
    const o = c.createOscillator();
    const a = c.createGain();
    o.type = tipo;
    o.frequency.setValueAtTime(f, T + en);
    o.frequency.exponentialRampToValueAtTime(f2, T + en + d);
    a.gain.setValueAtTime(vol * v, T + en);
    a.gain.exponentialRampToValueAtTime(0.0001, T + en + d);
    o.connect(a).connect(son.sal);
    o.start(T + en);
    o.stop(T + en + d);
  };
  const soplo = (d, vol, corte) => {
    const s = c.createBufferSource();
    s.buffer = son.ruido;
    const f = c.createBiquadFilter();
    f.type = corte > 1500 ? 'highpass' : 'lowpass';
    f.frequency.value = corte;
    const a = c.createGain();
    a.gain.setValueAtTime(vol * v, T);
    a.gain.exponentialRampToValueAtTime(0.0001, T + d);
    s.connect(f).connect(a).connect(son.sal);
    s.start(T, Math.random() * 0.5, d);
  };
  const r = 0.92 + Math.random() * 0.16;
  if (que === 'golpe') soplo(0.05, 0.16, 900 * r);
  else if (que === 'choque') {
    nota(2100 * r, 0.07, 'square', 0.035, 1500);
    soplo(0.04, 0.08, 3200);
  } else if (que === 'casilla') nota(420 * r, 0.07, 'square', 0.04, 640);
  else if (que === 'cañon') {
    soplo(0.35, 0.5, 420);
    nota(120, 0.25, 'sine', 0.4, 45);
  } else if (que === 'casita') [660, 880].forEach((f, i) => nota(f, 0.09, 'triangle', 0.12, f, i * 0.07));
  else if (que === 'obra') [330, 440, 660].forEach((f, i) => nota(f, 0.1, 'square', 0.06, f, i * 0.07));
  else if (que === 'bandera') [520, 780].forEach((f, i) => nota(f, 0.1, 'square', 0.07, f, i * 0.08));
  else if (que === 'alarma') [440, 330, 440, 330].forEach((f, i) => nota(f, 0.13, 'sawtooth', 0.07, f, i * 0.14));
  else if (que === 'cae') [523, 659, 784, 1047].forEach((f, i) => nota(f, 0.2, 'square', 0.08, f, i * 0.1));
  else if (que === 'pierde') [392, 330, 262, 196].forEach((f, i) => nota(f, 0.3, 'triangle', 0.16, f, i * 0.17));
  else if (que === 'no') nota(180, 0.12, 'square', 0.06, 140);
}
function abreSonido() {
  if (son.ctx) return son.ctx.resume();
  try {
    const c = (son.ctx = new (window.AudioContext || window.webkitAudioContext)());
    son.sal = c.createGain();
    son.sal.gain.value = 0.7;
    const comp = c.createDynamicsCompressor();
    son.sal.connect(comp).connect(c.destination);
    son.ruido = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = son.ruido.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch {
    son.ctx = null;
  }
}

// ---------------------------------------------------------------- sucesos

function visible(x, y) {
  return Math.abs((x - cam.x) * cam.z) < ancho / 2 + 60 && Math.abs((y - cam.y) * cam.z) < alto / 2 + 60;
}
function chispa(x, y, col, n = 4, f = 1) {
  if (chispas.length > 260 || cam.z < 5 || !visible(x, y)) return;
  for (let i = 0; i < n; i++) chispas.push({ x, y, vx: (Math.random() - 0.5) * 5 * f, vy: -Math.random() * 5 * f - 1, t: 0, d: 0.35 + Math.random() * 0.25, col, k: Math.random() < 0.4 ? 2 : 1 });
}
function letrero(x, y, texto, col = '#fff') {
  if (cam.z >= 7) letreros.push({ x, y, texto, col, t: 0 });
}

function atiende() {
  for (const s of m.sucesos) {
    const x = s.t !== undefined ? (s.t % W) + 0.5 : s.x;
    const y = s.t !== undefined ? ((s.t / W) | 0) + 0.5 : s.y;
    const mio = s.id === yo.id && !demo;
    if (s.tipo === 'golpe') {
      chispa(x, y, m.dueno[s.t] ? mezcla(m.paises[m.dueno[s.t]].color, '#6b4a32', 0.4) : '#8a6b45', s.que === 'tanque' ? 9 : 3, s.que === 'tanque' ? 1.7 : 1);
      if (s.que === 'tanque') {
        suena('cañon', x, y);
        if (visible(x, y)) sacude = 0.18;
      } else suena('golpe', x, y);
    } else if (s.tipo === 'choque') {
      if (cam.z >= 7 && cortes.length < 60 && visible(x, y)) cortes.push({ x: (s.x + s.ux) / 2, y: (s.y + s.uy) / 2 - 0.7, t: 0 });
      suena('choque', x, y);
    } else if (s.tipo === 'cañon') {
      chispa(x, y, '#ffb347', 9, 1.6);
      suena('cañon', x, y);
      if (visible(x, y)) sacude = 0.15;
    } else if (s.tipo === 'casilla') {
      if (brillos.length < 400) brillos.push({ t: s.t, a: 0, col: s.id ? m.paises[s.id].color : '#fff' });
      if (mio) suena('casilla', x, y);
    } else if (s.tipo === 'casita') {
      if (mio) {
        suena('casita', x, y);
        letrero(x, y - 1, 'Casita nueva');
      }
    } else if (s.tipo === 'obra' || s.tipo === 'tanque') {
      chispa(x, y, '#fdf3dc', 12, 1.3);
      if (mio) suena('obra');
    } else if (s.tipo === 'muere') {
      chispa(x, y - 0.5, s.rinde ? '#ffffff' : m.paises[s.id].color, 6, 1.1);
    } else if (s.tipo === 'bandera' && mio) suena('bandera');
    else if (s.tipo === 'alarma' && mio) {
      suena('alarma');
      sabe.atacado = true;
    } else if (s.tipo === 'captura' && mio && s.que !== 'casa') letrero(x, y - 1.5, `${EDIFICIOS[s.que].nombre} tuya`.replace('Puerto tuya', 'Puerto tuyo'), '#ffe38a');
    else if (s.tipo === 'cae' && !demo) {
      sacude = 0.3;
      chispa(x, y, '#e9dcc4', 26, 2);
      if (mio) {
        suena('cae');
        letrero(x, y - 2, `+${s.botin} de oro`, '#ffe38a');
        avisa(`Has tomado el ayuntamiento de ${m.paises[s.antes].nombre}: +${s.botin} de oro`);
      } else if (s.antes === yo.id) {
        suena('pierde');
        avisa(`${m.paises[s.id].nombre} ha tomado tu ayuntamiento`);
      }
    } else if (s.tipo === 'rinde' && !demo) {
      const quien = m.paises[s.id];
      if (s.por === yo.id) {
        suena('cae');
        avisa(`${quien.nombre} se rinde: su tierra es tuya`);
      } else if (s.id !== yo.id) avisa(s.por ? `${quien.nombre} se rinde a ${m.paises[s.por].nombre}` : `${quien.nombre} desaparece`);
    } else if (s.tipo === 'hecho' && mio) avisa(s.contra ? `Ya no queda nada de ${m.paises[s.contra].nombre}` : 'No queda tierra libre: ahora, a por los vecinos');
    else if (s.tipo === 'fin' && !demo) setTimeout(termina, 900);
  }
  m.sucesos.length = 0;
}

// ---------------------------------------------------------------- dibujo

function mide() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  ancho = window.innerWidth;
  alto = window.innerHeight;
  lienzo.width = Math.round(ancho * dpr);
  lienzo.height = Math.round(alto * dpr);
}
const zMin = () => Math.max(2, Math.min(ancho / W, alto / H) * 0.95);

const blancos = new Map();
function enBlanco(c) {
  let b = blancos.get(c);
  if (!b) {
    b = document.createElement('canvas');
    b.width = c.width;
    b.height = c.height;
    const q = b.getContext('2d');
    q.drawImage(c, 0, 0);
    q.globalCompositeOperation = 'source-in';
    q.fillStyle = '#fff';
    q.fillRect(0, 0, c.width, c.height);
    blancos.set(c, b);
  }
  return b;
}

let ox = 0;
let oy = 0;
let esc = 1; // píxeles de pantalla por casilla
const px = (x) => Math.round((x - ox) * esc);
const py = (y) => Math.round((y - oy) * esc);

/** Dibuja la figura `c` con los pies en (x, y); k: píxeles de pantalla por cuadro. */
function pon(c, x, y, k, vuelta = false, est = 1) {
  const w = c.width * k;
  const h = c.height * k * est;
  const X = px(x) - (w >> 1);
  const Y = py(y) - h;
  if (X > lienzo.width || Y > lienzo.height || X + w < 0 || Y + h < 0) return;
  if (vuelta) {
    g.save();
    g.translate(X + w, Y);
    g.scale(-1, 1);
    g.drawImage(c, 0, 0, w, h);
    g.restore();
  } else g.drawImage(c, X, Y, w, h);
}
function sombra(x, y, w, k) {
  g.fillStyle = 'rgba(42,35,32,.26)';
  g.fillRect(px(x) - ((w * k) >> 1), py(y) - k, w * k, 2 * k);
}
function texto(t, x, y, tam, col, grosor = 4, cifra = false) {
  // Rotular con borde es lo más caro del cuadro: cada letrero se pinta una vez
  tam = Math.round(tam);
  const k = `${t}|${tam}|${col}|${grosor}|${cifra}`;
  let r = rotulos.get(k);
  if (!r) {
    if (rotulos.size > 500) rotulos.clear();
    r = rotula(t, tam, col, grosor, cifra);
    // Hasta que llegan las letras, no se guarda nada
    if (document.fonts.status === 'loaded') rotulos.set(k, r);
  }
  g.drawImage(r, Math.round(x - r.width / 2), Math.round(y - r.height / 2));
}
const rotulos = new Map();
function rotula(t, tam, col, grosor, cifra) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const letra = cifra ? `900 ${tam}px Nunito, system-ui, sans-serif` : `700 ${tam}px "Pixelify Sans", "Trebuchet MS", sans-serif`;
  g.font = letra;
  c.width = Math.ceil(g.measureText(t).width + grosor * dpr * 2 + 4);
  c.height = Math.ceil(tam * 1.4 + grosor * dpr * 2);
  g.font = letra;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = grosor * dpr;
  g.strokeStyle = TINTA;
  g.strokeText(t, c.width / 2, c.height / 2);
  g.fillStyle = col;
  g.fillText(t, c.width / 2, c.height / 2);
  return c;
}

function postura(u) {
  const T = m.turno;
  if (u.tipo === 'tanque') return T - u.golpeo <= 1 ? 'corta' : u.anda === T && ((reloj * 8) | 0) % 2 ? 'paso2' : 'paso1';
  if (T - u.golpeo <= 2) return 'corta';
  if (u.espera > 0 && u.espera <= 3 && u.est !== 'casa' && u.est !== 'trabajo') return 'alza';
  if (u.est === 'trabajo' && u.trabajo && T - (u.anda || -9) > 1 && Math.abs(u.x - u.trabajo.x) < 3.4) return ((reloj * 3 + u.n * 0.29) | 0) % 2 ? 'curra1' : 'curra2';
  if (T - (u.anda || -9) <= 1) return ((reloj * 7 + u.n * 0.37) | 0) % 2 ? 'paso1' : 'paso2';
  return 'quieto';
}

function pinta(a) {
  esc = cam.z * dpr;
  let mx = 0;
  let my = 0;
  if (sacude > 0 && !quieto.matches) {
    mx = (Math.random() - 0.5) * sacude * 1.6;
    my = (Math.random() - 0.5) * sacude * 1.6;
  }
  ox = cam.x - ancho / 2 / cam.z + mx;
  oy = cam.y - alto / 2 / cam.z + my;
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#3f8fa5';
  g.fillRect(0, 0, lienzo.width, lienzo.height);
  const X0 = px(0);
  const Y0 = py(0);
  g.imageSmoothingEnabled = esc < PX;
  g.drawImage(terreno, X0, Y0, W * esc, H * esc);
  g.drawImage(capa, X0, Y0, W * esc, H * esc);
  g.imageSmoothingEnabled = false;
  const cel = Math.ceil(esc);
  const cerca = esc / PX >= 0.95;
  const k = Math.max(1, Math.round(esc / PX));

  // Casillas recién tomadas: un fogonazo de su color
  for (const b of brillos) {
    const f = 1 - b.a / 0.35;
    g.globalAlpha = Math.max(0, f) * 0.85;
    g.fillStyle = b.a < 0.1 ? '#fff' : mezcla(b.col, '#ffffff', 0.4);
    g.fillRect(px(b.t % W), py((b.t / W) | 0), cel, cel);
  }
  g.globalAlpha = 1;
  // Grietas en las que están golpeando
  if (cerca) {
    for (const t of m.danadas.keys()) {
      const f = Math.min(1, m.dano[t] / m.dureza(t));
      if (f <= 0) continue;
      const X = px(t % W);
      const Y = py((t / W) | 0);
      g.fillStyle = 'rgba(42,35,32,.5)';
      for (let i = 0; i < Math.ceil(f * 9); i++) {
        const r = ruido(t, i, 5);
        g.fillRect(X + ((r * 7) | 0) * k, Y + (((r * 91) % 7) | 0) * k, k * (r > 0.5 ? 2 : 1), k * (r > 0.5 ? 1 : 2));
      }
    }
  }
  // Donde se puede construir
  if (modo && cerca) pintaSitios(k);

  // Edificios y tropas, de arriba abajo
  const cola = [];
  const x0 = ox - 4;
  const x1 = ox + ancho / cam.z + 4;
  const y0 = oy - 3;
  const y1 = oy + alto / cam.z + 6;
  const T = m.turno + a;
  for (const e of m.edificios) {
    if (e.x < x0 || e.x > x1 || e.y < y0 || e.y > y1) continue;
    if (!cerca && e.tipo !== 'ayto' && (e.tipo === 'casa' || cam.z < 4.5)) continue;
    cola.push([e.y + 0.45, 0, e]);
  }
  const grupos = cerca ? null : new Map();
  for (const u of m.tropas) {
    const x = u.ax + (u.x - u.ax) * a;
    const y = u.ay + (u.y - u.ay) * a;
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    if (cerca) cola.push([y, 1, u, x, y]);
    else {
      // De lejos: una figura por grupo, con su número
      const L = Math.max(5, 46 / cam.z);
      const q = (((x / L) | 0) * 64 + ((y / L) | 0)) * 32 + u.d * 4 + (u.tipo === 'soldado' ? 0 : u.tipo === 'tanque' ? 1 : 2);
      const h = grupos.get(q);
      if (h) {
        h.n++;
        h.x += x;
        h.y += y;
        if (u.est === 'guerra' || u.est === 'defensa') h.lucha++;
      } else grupos.set(q, { u, n: 1, x, y, lucha: u.est === 'guerra' ? 1 : 0 });
    }
  }
  if (grupos) for (const h of grupos.values()) if (h.n > 1 || h.u.tipo !== 'soldado') cola.push([h.y / h.n, 2, h]);
  for (const b of yo.banderas) if (!demo) cola.push([((b.t / W) | 0) + 1, 3, b, yo.color]);
  if (!demo) for (const p of m.paises) if (p && p !== yo) for (const b of p.banderas) if (b.contra === yo.id) cola.push([((b.t / W) | 0) + 1, 3, b, p.color]);
  cola.sort((p, q) => p[0] - q[0]);

  for (const c of cola) {
    if (c[1] === 0) {
      const e = c[2];
      const col = m.paises[e.dueno].color;
      const s = dibujo(e.tipo, col, 0);
      const ke = cerca ? k : Math.max(1, Math.round(dpr * 0.75));
      const d = (T - e.nace) / 4;
      const est = d < 1 && !quieto.matches ? 0.3 + 0.7 * d + Math.sin(d * Math.PI) * 0.35 : 1;
      sombra(e.x, e.y + 0.5, s.width - 4, ke);
      pon(s, e.x, e.y + 0.55, ke, false, est);
      if (cerca && e.tipo === 'fabrica' && e.trabajan && Math.random() < 0.05 && chispas.length < 200) chispas.push({ x: e.x - 1.4, y: e.y - 3.4, vx: 0.4, vy: -1.6, t: 0, d: 1.6, col: '#efe6d6', k: 3, humo: true });
      const emp = EDIFICIOS[e.tipo].empleos;
      if (emp && e.dueno === yo.id && !demo && cam.z >= 8) texto(`${e.trabajan}/${emp}`, px(e.x), py(e.y + 1.15), 14 * dpr, e.trabajan ? '#fff' : '#ffd0c2', 3, true);
    } else if (c[1] === 1) {
      const [, , u, x, y] = c;
      const s = dibujo(u.tipo, m.paises[u.d].color, postura(u));
      const blanco = m.turno - u.dolio <= 0;
      sombra(x, y + 0.35, u.tipo === 'tanque' ? 28 : 11, k);
      pon(s, x, y + 0.4, k, u.mira < 0);
      if (blanco) {
        g.globalAlpha = 0.55;
        pon(enBlanco(s), x, y + 0.4, k, u.mira < 0);
        g.globalAlpha = 1;
      }
      const V = TROPAS[u.tipo].vida;
      if (u.vida < V && cam.z >= 9) {
        const w = (u.tipo === 'tanque' ? 24 : 12) * k;
        const X = px(x) - (w >> 1);
        const Y = py(y + 0.4) - (s.height + 3) * k;
        g.fillStyle = TINTA;
        g.fillRect(X - k, Y - k, w + 2 * k, 3 * k);
        g.fillStyle = u.vida > V * 0.4 ? '#8fdc6b' : '#ff6a4d';
        g.fillRect(X, Y, Math.max(k, Math.round((w * u.vida) / V)), k);
      }
      if (u.d === yo.id && u.est === 'guardia' && cam.z >= 9 && !demo) {
        g.strokeStyle = 'rgba(255,246,220,.38)';
        g.lineWidth = dpr * 2;
        g.setLineDash([6 * dpr, 6 * dpr]);
        g.beginPath();
        g.arc(px(x), py(y), R.radioEscudo * esc, 0, 7);
        g.stroke();
        g.setLineDash([]);
      }
    } else if (c[1] === 2) {
      const h = c[2];
      const kg = Math.max(1, Math.round(dpr));
      const x = h.x / h.n;
      const y = h.y / h.n;
      const s = dibujo(h.u.tipo, m.paises[h.u.d].color, h.lucha && ((reloj * 5 + h.u.n) | 0) % 2 ? 'corta' : 'quieto');
      pon(s, x, y + 1, kg);
      if (h.n > 1) texto(String(h.n), px(x) - 1 * dpr, py(y + 1) + 6 * dpr, 13 * dpr, '#fff', 3, true);
    } else {
      const b = c[2];
      const s = dibujo('bandera', c[3], quieto.matches ? 0 : ((reloj * 6) | 0) % 3);
      const kb = cerca ? k : Math.max(1, Math.round(dpr));
      const cae = Math.max(0, 1 - (T - b.puesta) / 4);
      pon(s, (b.t % W) + 0.9, ((b.t / W) | 0) + 0.8 - cae * 3, kb);
    }
  }
  // Espadazos
  for (const c of cortes) {
    const f = c.t / 0.16;
    g.strokeStyle = `rgba(255,255,255,${0.9 - f * 0.8})`;
    g.lineWidth = 2 * k;
    g.beginPath();
    g.arc(px(c.x), py(c.y), esc * 0.75, -2.2 + f * 1.4, -0.9 + f * 1.8);
    g.stroke();
  }
  for (const c of chispas) {
    g.globalAlpha = c.humo ? Math.max(0, 0.7 - c.t / c.d) : 1;
    g.fillStyle = c.col;
    const s = c.k * k;
    g.fillRect(px(c.x), py(c.y), s, s);
  }
  g.globalAlpha = 1;
  nombres();
  for (const l of letreros) {
    g.globalAlpha = Math.min(1, (1.4 - l.t) * 3);
    texto(l.texto, px(l.x), py(l.y) - l.t * 26 * dpr, 15 * dpr, l.col, 4, true);
  }
  g.globalAlpha = 1;
}

function nombres() {
  for (const p of m.paises) {
    if (!p || !p.vivo || p.casillas < 30 || (p === yo && !demo && cam.z > 9)) continue;
    const t = Math.min(30, Math.max(13, Math.sqrt(p.casillas) * cam.z * 0.085)) * dpr;
    const x = px(p.sumaX / p.casillas + 0.5);
    const y = py(p.sumaY / p.casillas + 0.5) + (cam.z >= 7 ? 2.6 * esc : 0);
    g.globalAlpha = cam.z > 13 ? 0.7 : 1;
    texto(p.nombre, x, y, t, mezcla(p.color, '#ffffff', 0.72), 4);
  }
  g.globalAlpha = 1;
}

/** Al colocar algo: se aclara dónde cabe. */
function pintaSitios(k) {
  const d = EDIFICIOS[modo];
  const x0 = Math.max(0, Math.floor(ox));
  const x1 = Math.min(W - 1, Math.ceil(ox + ancho / cam.z));
  const y0 = Math.max(0, Math.floor(oy));
  const y1 = Math.min(H - 1, Math.ceil(oy + alto / cam.z));
  const f = 0.3 + 0.12 * Math.sin(reloj * 5);
  g.fillStyle = `rgba(255,246,220,${f})`;
  const cel = Math.ceil(esc);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const t = y * W + x;
      if (m.dueno[t] !== yo.id) continue;
      if (d && d.costa && !m.esCosta(t)) continue;
      if (d && (x + y) % 2) continue;
      g.fillRect(px(x), py(y), cel, cel);
    }
  }
  void k;
}

/** Lo que producen tus fábricas y puertos sale de ellos cada 4 segundos. */
function jornales(dt) {
  if (demo || pausa || m.fin) return;
  for (const e of m.edificios) {
    if (e.dueno !== yo.id || !e.trabajan || !EDIFICIOS[e.tipo].empleos) continue;
    e.jornal = (e.jornal ?? Math.random() * 4) + dt * prisa;
    if (e.jornal < 4) continue;
    e.jornal = 0;
    if (visible(e.x, e.y)) letrero(e.x, e.y - 3, `+${Math.round(e.trabajan * R.sueldo * 4)}`, '#ffe38a');
  }
}

function mueve(dt) {
  const vive = (l, d) => {
    for (let i = l.length - 1; i >= 0; i--) if (d(l[i])) l.splice(i, 1);
  };
  vive(brillos, (b) => (b.a += dt) > 0.35);
  vive(cortes, (c) => (c.t += dt) > 0.16);
  vive(letreros, (l) => (l.t += dt) > 1.4);
  vive(chispas, (c) => {
    c.t += dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    if (!c.humo) c.vy += 17 * dt;
    return c.t > c.d;
  });
  sacude = Math.max(0, sacude - dt);
  // La cámara va a donde se le pide
  if (cam.ax !== null) {
    const f = quieto.matches ? 1 : 1 - Math.exp(-dt * 7);
    cam.x += (cam.ax - cam.x) * f;
    cam.y += (cam.ay - cam.y) * f;
    if (cam.az) cam.z += (cam.az - cam.z) * f;
    if (Math.abs(cam.ax - cam.x) + Math.abs(cam.ay - cam.y) < 0.05) cam.ax = null;
  }
  if (demo) {
    cam.z = Math.max(9, ancho / 74);
    cam.x = 62 + Math.sin(reloj * 0.05) * 26;
    cam.y = 52 + Math.cos(reloj * 0.037) * 16;
  }
}

function cuadro(t) {
  requestAnimationFrame(cuadro);
  const dt = Math.min(0.1, (t - antes) / 1000 || 0);
  antes = t;
  reloj += dt;
  if (!pausa && !m.fin) {
    acum += dt * prisa * TPS;
    let n = 0;
    while (acum >= 1 && n++ < 6) {
      m.tic();
      acum -= 1;
    }
    if (acum > 1) acum = 1;
  } else if (demo && m.fin) nueva(0, 1, true);
  atiende();
  if (m.cambios.length) repinta();
  jornales(dt);
  mueve(dt);
  pinta(pausa || m.fin ? 1 : Math.min(1, acum));
  if (!demo && (reloj * 5 | 0) !== ((reloj - dt) * 5 | 0)) tablero();
}

// ---------------------------------------------------------------- tablero

const icono = (id, que, col, pose) => {
  const c = $(id);
  const s = dibujo(que, col, pose);
  const k = `${que}${col}${pose}`;
  if (c.dataset.k === k) return;
  c.dataset.k = k;
  c.width = s.width;
  c.height = s.height;
  c.getContext('2d').drawImage(s, 0, 0);
};
const pon1 = (id, v) => {
  if ($(id).textContent !== v) $(id).textContent = v;
};
const OBRAS = ['ciudad', 'fabrica', 'puerto', 'defensor', 'tanque'];
const sabe = { bandera: false, trabajo: false, guerra: false, atacado: false, defensor: false };

function tablero() {
  icono('i-soldado', 'soldado', yo.color, 'quieto');
  pon1('n-soldados', String(yo.soldados));
  pon1('t-soldados', yo.luchan ? `${yo.luchan} fuera` : 'en casa');
  const c = yo.felicidad > 0.72 ? 2 : yo.felicidad > 0.45 ? 1 : 0;
  icono('i-cara', 'cara', '#888888', c);
  pon1('n-cara', ['Tristes', 'Bien', 'Felices'][c]);
  pon1('t-cara', yo.empleos ? `empleo ${yo.trabajan}/${yo.empleos}` : 'sin trabajo');
  icono('i-oro', 'moneda', '#888888', 0);
  pon1('n-oro', String(Math.floor(yo.oro)));
  pon1('t-oro', `+${yo.ganaba.toFixed(yo.ganaba < 10 ? 1 : 0).replace('.', ',')} por s`);
  const pct = (p) => (100 * p.casillas) / m.tierraTotal;
  pon1('t-mundo', `${Math.round(pct(yo))}\u00a0% tuyo, ganas con ${R.victoria * 100}\u00a0%`);
  const orden = [yo, ...m.paises.filter((p) => p && p !== yo && p.vivo).sort((a, b) => b.casillas - a.casillas)];
  const tarta = $('tarta');
  while (tarta.children.length < orden.length) tarta.append(document.createElement('i'));
  [...tarta.children].forEach((i, k) => {
    i.style.width = orden[k] ? `${pct(orden[k])}%` : '0';
    if (orden[k]) i.style.background = orden[k].color;
  });
  for (const b of $('obras').children) {
    const que = b.dataset.que;
    const oro = m.precio(yo, que);
    pon1(`p-${que}`, String(oro));
    const caro = yo.oro < oro || (que === 'tanque' && !!m.puede(yo, 'tanque'));
    if (b.classList.contains('caro') && !caro) {
      b.classList.add('listo');
      setTimeout(() => b.classList.remove('listo'), 600);
    }
    b.classList.toggle('caro', caro);
    b.setAttribute('aria-pressed', String(modo === que));
  }
  fichas();
  consejos();
}

let ultimasFichas = '';
function fichas() {
  const l = [];
  for (const [de] of yo.alarmas) l.push({ k: `a${de}`, ataca: true, col: m.paises[de].color, texto: `${m.paises[de].nombre} te ataca`, t: yo.alarmas.get(de).celda });
  for (const b of yo.banderas) l.push({ k: `b${b.n}`, n: b.n, col: b.contra ? m.paises[b.contra].color : '#b9cd90', texto: `${b.contra ? m.paises[b.contra].nombre : 'Tierra libre'}: ${b.cuantos}`, t: b.t });
  const firma = JSON.stringify(l.map((x) => [x.k, x.texto]));
  if (firma === ultimasFichas) return;
  const mismas = JSON.stringify(l.map((x) => x.k)) === $('fichas').dataset.k;
  ultimasFichas = firma;
  if (mismas) {
    l.forEach((f, i) => ($('fichas').children[i].querySelector('span').textContent = f.texto));
    return;
  }
  $('fichas').dataset.k = JSON.stringify(l.map((x) => x.k));
  $('fichas').replaceChildren(
    ...l.map((f) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      const i = document.createElement('i');
      i.style.background = f.col;
      const s = document.createElement('span');
      s.textContent = f.texto;
      b.append(i, s);
      if (f.ataca) li.className = 'ataca';
      b.onclick = () => {
        const a = f.ataca ? yo.alarmas.get(+f.k.slice(1)) : yo.banderas.find((x) => x.n === f.n);
        if (a) mira(f.ataca ? a.celda : a.t);
      };
      li.append(b);
      if (!f.ataca) {
        const q = document.createElement('button');
        q.type = 'button';
        q.textContent = 'x';
        q.setAttribute('aria-label', `Quitar la bandera: ${f.texto}`);
        q.onclick = () => {
          m.quitaBandera(yo, f.n);
          fichas();
        };
        li.append(q);
      }
      return li;
    }),
  );
}

function mira(t, z) {
  cam.ax = (t % W) + 0.5;
  cam.ay = ((t / W) | 0) + 0.5;
  cam.az = z || Math.max(cam.z, 11);
}

function consejos() {
  if (m.fin) return;
  let t = '';
  const seg = m.turno / TPS;
  if (modo) t = modo === 'puerto' ? 'Toca la orilla, dentro de tu país' : modo === 'defensor' ? 'Toca el sitio que tiene que defender' : 'Toca un sitio de tu país';
  else if (!sabe.bandera) t = 'Toca la tierra verde: tus soldaditos irán a por ella';
  else if (yo.alarmas.size && !sabe.defensor && yo.oro >= TROPAS.defensor.oro) t = 'Te atacan: pon un defensor en esa frontera';
  else if (!sabe.trabajo && seg > 6 && yo.oro >= m.precio(yo, 'puerto')) t = 'Haz una fábrica: les da trabajo y te da más oro';
  else if (!sabe.guerra && seg > 90 && seg < 150) t = 'Toca un país vecino para atacarlo';
  else if (yo.oro > 330 && !yo.tanques && !m.puede(yo, 'tanque')) t = 'Ya tienes oro para un tanque';
  $('consejo').hidden = !t || !$('rival').hidden || !$('aviso').hidden;
  if (t) pon1('consejo', t);
}

let finAviso = 0;
function avisa(t) {
  $('aviso').textContent = t;
  $('aviso').hidden = false;
  $('consejo').hidden = true;
  clearTimeout(finAviso);
  finAviso = setTimeout(() => ($('aviso').hidden = true), 3200);
}

// ---------------------------------------------------------------- órdenes

let destino = -1;
function toca(x, y) {
  if (demo || !m || m.fin) return;
  const cx = Math.floor(ox + x / cam.z);
  const cy = Math.floor(oy + y / cam.z);
  if (cx < 0 || cy < 0 || cx >= W || cy >= H) return;
  const t = cy * W + cx;
  if (modo) return coloca(t);
  const o = m.dueno[t];
  if (o === yo.id) {
    $('rival').hidden = true;
    return;
  }
  if (o) return rival(o, t);
  $('rival').hidden = true;
  const no = m.bandera(yo, t);
  if (no) {
    avisa(no);
    suena('no');
  } else sabe.bandera = true;
  tablero();
}

function coloca(t) {
  // El dedo no acierta a la primera: se busca el sitio bueno más cercano
  let no = m.puede(yo, modo, t);
  if (no) {
    const x = t % W;
    const y = (t / W) | 0;
    busca: for (let r = 1; r <= 4; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const X = x + dx;
          const Y = y + dy;
          if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
          if (!m.puede(yo, modo, Y * W + X)) {
            t = Y * W + X;
            no = '';
            break busca;
          }
        }
  }
  if (no) {
    avisa(no);
    suena('no');
    return;
  }
  m.construye(yo, modo, t);
  if (modo === 'fabrica' || modo === 'puerto') sabe.trabajo = true;
  if (modo === 'defensor') sabe.defensor = true;
  // El defensor se puede seguir poniendo; lo demás, de uno en uno
  if (modo !== 'defensor' || yo.oro < TROPAS.defensor.oro) modo = null;
  tablero();
}

const n1 = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
function rival(o, t) {
  const q = m.paises[o];
  destino = t;
  icono('i-rival', 'soldado', q.color, 'quieto');
  $('r-nombre').textContent = q.nombre;
  $('r-tropas').textContent = [n1(q.soldados, 'soldadito', 'soldaditos'), q.defensores ? n1(q.defensores, 'defensor', 'defensores') : '', q.tanques ? n1(q.tanques, 'tanque', 'tanques') : ''].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' y $1');
  const f = (yo.soldados * yo.fuerza + yo.tanques * 4) / Math.max(1, q.soldados * 0.7 + q.defensores * 1.8 + q.tanques * 3);
  $('r-pronostico').textContent = f > 1.5 ? 'Mandas a muchos más: deberías ganar terreno rápido.' : f > 0.9 ? 'Vais parejos: costará.' : 'Es más fuerte: espera, o ve con tanques.';
  $('rival').hidden = false;
  consejos();
}

function ajusta(z, x, y) {
  // Acerca o aleja dejando quieto el punto (x, y)
  const nz = Math.min(36, Math.max(zMin(), z));
  const wx = cam.x + (x - ancho / 2) / cam.z;
  const wy = cam.y + (y - alto / 2) / cam.z;
  cam.x = wx - (x - ancho / 2) / nz;
  cam.y = wy - (y - alto / 2) / nz;
  cam.z = nz;
  sujeta();
}
function sujeta() {
  cam.x = Math.min(W, Math.max(0, cam.x));
  cam.y = Math.min(H, Math.max(0, cam.y));
}

const dedos = new Map();
let gesto = null;
lienzo.addEventListener('pointerdown', (e) => {
  if (demo) return;
  lienzo.setPointerCapture(e.pointerId);
  dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
  cam.ax = null;
  if (dedos.size === 1) gesto = { x: e.clientX, y: e.clientY, movido: false };
  else {
    const [a, b] = [...dedos.values()];
    gesto = { movido: true, d: Math.hypot(a.x - b.x, a.y - b.y), z: cam.z };
  }
});
lienzo.addEventListener('pointermove', (e) => {
  const d = dedos.get(e.pointerId);
  if (!d || !gesto) return;
  const dx = e.clientX - d.x;
  const dy = e.clientY - d.y;
  d.x = e.clientX;
  d.y = e.clientY;
  if (dedos.size >= 2) {
    const [a, b] = [...dedos.values()];
    cam.x -= dx / 2 / cam.z;
    cam.y -= dy / 2 / cam.z;
    if (gesto.d) ajusta((gesto.z * Math.hypot(a.x - b.x, a.y - b.y)) / gesto.d, (a.x + b.x) / 2, (a.y + b.y) / 2);
    return;
  }
  if (!gesto.movido && Math.hypot(e.clientX - gesto.x, e.clientY - gesto.y) < 8) return;
  gesto.movido = true;
  cam.x -= dx / cam.z;
  cam.y -= dy / cam.z;
  sujeta();
});
const suelta = (e) => {
  if (!dedos.delete(e.pointerId)) return;
  if (gesto && !gesto.movido && e.type === 'pointerup') toca(e.clientX, e.clientY);
  if (dedos.size === 1) gesto = { movido: true };
  else if (!dedos.size) gesto = null;
};
lienzo.addEventListener('pointerup', suelta);
lienzo.addEventListener('pointercancel', suelta);
lienzo.addEventListener('wheel', (e) => {
  if (demo) return;
  e.preventDefault();
  ajusta(cam.z * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
}, { passive: false });
addEventListener('keydown', (e) => {
  if (demo) return;
  const v = 40 / cam.z;
  if (e.key === 'ArrowLeft' || e.key === 'a') cam.x -= v;
  else if (e.key === 'ArrowRight' || e.key === 'd') cam.x += v;
  else if (e.key === 'ArrowUp' || e.key === 'w') cam.y -= v;
  else if (e.key === 'ArrowDown' || e.key === 's') cam.y += v;
  else if (e.key === '+') ajusta(cam.z * 1.2, ancho / 2, alto / 2);
  else if (e.key === '-') ajusta(cam.z / 1.2, ancho / 2, alto / 2);
  else if (e.key === 'Escape') {
    modo = null;
    $('rival').hidden = true;
    tablero();
  } else if (e.key >= '1' && e.key <= '5') $('obras').children[+e.key - 1].click();
  else return;
  sujeta();
});

// ---------------------------------------------------------------- botones

for (const que of OBRAS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.que = que;
  const c = document.createElement('canvas');
  c.id = `o-${que}`;
  const n = document.createElement('span');
  n.textContent = (EDIFICIOS[que] || TROPAS[que]).nombre;
  const p = document.createElement('b');
  p.id = `p-${que}`;
  b.append(c, n, p);
  b.onclick = () => {
    if (m.fin) return;
    $('rival').hidden = true;
    if (modo === que) modo = null;
    else if (que === 'tanque') {
      modo = null;
      const no = m.construye(yo, 'tanque');
      if (no) {
        avisa(no);
        suena('no');
      } else avisa(yo.banderas.length ? 'Tanque listo: va a tus banderas' : 'Tanque listo: planta una bandera y sale');
    } else {
      const oro = m.precio(yo, que);
      if (yo.oro < oro) {
        avisa(`Te faltan ${Math.ceil(oro - yo.oro)} de oro`);
        suena('no');
        modo = null;
      } else {
        modo = que;
        if (cam.z < 9) mira(yo.ayto ? yo.ayto.t : m._casillaDe(yo, 0), 11);
      }
    }
    tablero();
  };
  $('obras').append(b);
}
const marca = (caja, b) => {
  for (const x of caja.querySelectorAll('[role=radio]')) x.setAttribute('aria-checked', String(x === b));
};
for (const b of $('fuerza').querySelectorAll('button')) {
  b.onclick = () => {
    yo.fuerza = +b.dataset.f;
    marca($('fuerza'), b);
  };
}
$('r-cierra').onclick = () => ($('rival').hidden = true);
$('r-ataca').onclick = () => {
  const o = m.dueno[destino];
  const no = !o || o === yo.id ? 'Esa tierra ha cambiado de manos: toca otra' : m.bandera(yo, destino);
  if (no) {
    avisa(no);
    suena('no');
  } else sabe.guerra = true;
  $('rival').hidden = true;
  tablero();
};
$('b-pausa').onclick = (e) => {
  pausa = !pausa;
  e.currentTarget.setAttribute('aria-pressed', String(pausa));
};
$('b-prisa').onclick = (e) => {
  prisa = prisa === 1 ? 2 : 1;
  e.currentTarget.setAttribute('aria-pressed', String(prisa === 2));
};
$('b-sonido').onclick = (e) => {
  son.on = !son.on;
  e.currentTarget.setAttribute('aria-pressed', String(son.on));
};

PAISES.forEach((p, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('role', 'radio');
  b.setAttribute('aria-checked', String(i === elegido));
  const c = document.createElement('canvas');
  const s = dibujo('soldado', p.color, 'quieto');
  c.width = s.width;
  c.height = s.height;
  c.getContext('2d').drawImage(s, 0, 0);
  const n = document.createElement('span');
  n.textContent = p.nombre;
  b.append(c, n);
  b.onclick = () => {
    elegido = i;
    marca($('paises'), b);
  };
  $('paises').append(b);
});
for (const b of $('nivel').children) b.onclick = () => {
  nivel = +b.dataset.n;
  marca($('nivel'), b);
};

function empieza() {
  abreSonido();
  nueva(elegido, nivel);
  $('inicio').hidden = true;
  $('final').hidden = true;
  $('partida').hidden = false;
  for (const que of OBRAS) icono(`o-${que}`, que, yo.color, que === 'defensor' ? 'quieto' : que === 'tanque' ? 'paso1' : 0);
  yo.fuerza = 0.6;
  marca($('fuerza'), $('fuerza').querySelectorAll('button')[1]);
  prisa = 1;
  $('b-prisa').setAttribute('aria-pressed', 'false');
  $('b-pausa').setAttribute('aria-pressed', 'false');
  cam.x = yo.ayto.x;
  cam.y = yo.ayto.y;
  cam.ax = null;
  cam.z = Math.min(16, Math.max(11, ancho / 60));
  $('fuerza').hidden = $('obras').hidden = false;
  $('b-fin').hidden = true;
  $('rival').hidden = true;
  ultimasFichas = '';
  $('fichas').dataset.k = '';
  $('aviso').hidden = true;
  m._cuentas();
  tablero();
}
$('b-jugar').onclick = empieza;
$('b-otra').onclick = () => {
  $('final').hidden = true;
  $('partida').hidden = true;
  $('inicio').hidden = false;
  nueva(0, 1, true);
};
$('b-fin').onclick = () => ($('final').hidden = false);
$('b-mirar').onclick = () => {
  $('final').hidden = true;
  cam.ax = W / 2;
  cam.ay = H / 2;
  cam.az = zMin();
  for (const id of ['fuerza', 'obras', 'consejo']) $(id).hidden = true;
  $('b-fin').hidden = false;
};

function termina() {
  if (!m.fin || demo) return;
  const gana = m.paises[m.fin.gana];
  const mia = gana === yo;
  suena(mia ? 'cae' : 'pierde');
  icono('i-final', 'soldado', gana.color, mia ? 'alza' : 'quieto');
  $('f-titulo').textContent = mia ? '¡Europa es tuya!' : `Gana ${gana.nombre}`;
  $('f-texto').textContent = mia ? 'Tus soldaditos ya tienen media Europa llena de casitas.' : yo.vivo ? 'Se te ha adelantado. Prueba a atacar antes a quien crece más.' : 'Te has quedado sin tierra. Un par de defensores en la frontera aguantan mucho.';
  const s = m.fin.turno / TPS;
  const datos = [
    ['Tiempo', `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`],
    ['Tu mejor momento', `${Math.round((100 * yo.mejor) / m.tierraTotal)} % de Europa`],
    ['Rivales vencidos en combate', String(yo.matados)],
    ['Soldaditos perdidos', String(yo.bajas)],
  ];
  $('f-datos').replaceChildren(
    ...datos.map(([a, b]) => {
      const d = document.createElement('div');
      const t = document.createElement('dt');
      const v = document.createElement('dd');
      t.textContent = a;
      v.textContent = b;
      d.append(t, v);
      return d;
    }),
  );
  $('final').hidden = false;
}

addEventListener('resize', mide);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !demo && !pausa) $('b-pausa').click();
});
mide();
nueva(0, 1, true);
// Que el inicio no salga vacío: la demostración ya va empezada
for (let i = 0; i < 900; i++) {
  m.tic();
  m.sucesos.length = 0;
}
repinta();
requestAnimationFrame(cuadro);
// Para las pruebas automáticas
window.__soldaditos = { get m() { return m; }, get yo() { return yo; }, cam, toca, empieza };
