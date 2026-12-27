// El color de los países sobre el terreno, a cuadritos finos (5 × 5 por casilla
// de juego) con las cuentas del juego: relleno translúcido, borde de dos tonos y
// el tuyo en blanco. Cada espadazo se lleva unos cuantos cuadritos de la casilla.
// Aquí solo se calculan los colores; vista.js los sube a la tarjeta gráfica.
import { colores } from './arte.js';
import { H, N, W } from './motor.js';

export const F = 5; // cuadritos por casilla y lado
export const FW = W * F;
export const FH = H * F;
const NF = FW * FH;
const TROZO = 40; // se sube por trozos de este lado
const TW = Math.ceil(FW / TROZO);
const TH = Math.ceil(FH / TROZO);

const azarFijo = (a, b) => {
  let h = Math.imul(a ^ 0x5bd1e995, 0x9e3779b1) ^ Math.imul(b + 77, 0x85ebca6b);
  h ^= h >>> 15;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
/** Ruido suave (0…1) para que las fronteras no vayan a escuadra. */
function ruido(x, y, s) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = x - xi;
  const v = y - yi;
  const a = u * u * (3 - 2 * u);
  const b = v * v * (3 - 2 * v);
  const q = (i, j) => azarFijo(xi + i + s * 991, yi + j);
  return (q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b;
}
const mezcla = (r, g, b, a) => ((a << 24) | (Math.round((b * a) / 255) << 16) | (Math.round((g * a) / 255) << 8) | Math.round((r * a) / 255)) >>> 0;

export class Tierra {
  /** `tierraFina`: 1 donde hay tierra en la imagen del terreno, por cuadrito. */
  constructor(m, tierraFina) {
    this.m = m;
    this.px = new Uint32Array(NF); // el color de cada cuadrito, ya multiplicado por su opacidad
    this.bytes = new Uint8Array(this.px.buffer);
    this.dv = new Uint8Array(NF); // dueño que se ve (puede ir por detrás del de verdad)
    this.brillo = new Uint8Array(NF); // recién tomado: 2, 1, 0
    this.sucio = new Uint8Array(NF);
    this.lista = [];
    this.trozos = new Uint8Array(TW * TH);
    this.hay = false;
    this.brillan = [];
    this.pendientes = []; // casillas que cambiarán de color más tarde: { t, cuando }
    this.orden = new Map(); // casilla a medio abrir → sus cuadritos, por orden de caída
    this._celdas(tierraFina);
    this._paleta();
    for (let t = 0; t < N; t++) if (m.dueno[t]) this._pon(t, m.dueno[t], false);
    this._repinta();
  }

  /** A qué casilla pertenece cada cuadrito, con los bordes ondulados. */
  _celdas(fina) {
    const { m } = this;
    const celda = (this.celda = new Int32Array(NF).fill(-1));
    const cuenta = new Int32Array(N + 1);
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
      const f = y * FW + x;
      if (!fina[f]) continue;
      const dx = (ruido(x * 0.13, y * 0.13, 1) - 0.5) * 2.2 + (ruido(x * 0.34, y * 0.34, 2) - 0.5) * 1.1;
      const dy = (ruido(x * 0.13, y * 0.13, 3) - 0.5) * 2.2 + (ruido(x * 0.34, y * 0.34, 4) - 0.5) * 1.1;
      const cx = Math.max(0, Math.min(W - 1, Math.floor((x + 0.5) / F + dx * 0.55)));
      const cy = Math.max(0, Math.min(H - 1, Math.floor((y + 0.5) / F + dy * 0.55)));
      let t = cy * W + cx;
      if (!m.terreno[t]) {
        // En la orilla: la casilla de tierra más cercana
        let nota = 9;
        let mejor = -1;
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
          const X = cx + i;
          const Y = cy + j;
          if (X < 0 || Y < 0 || X >= W || Y >= H || !m.terreno[Y * W + X] || i * i + j * j >= nota) continue;
          nota = i * i + j * j;
          mejor = Y * W + X;
        }
        t = mejor;
      }
      if (t < 0 || !m.pisable[t]) continue;
      celda[f] = t;
      cuenta[t + 1]++;
    }
    for (let t = 0; t < N; t++) cuenta[t + 1] += cuenta[t];
    this.ini = cuenta;
    this.suyos = new Int32Array(cuenta[N]);
    const pos = cuenta.slice();
    for (let f = 0; f < NF; f++) if (celda[f] >= 0) this.suyos[pos[celda[f]]++] = f;
  }

  _paleta() {
    const { m } = this;
    this.c = m.paises.map((p) => {
      if (!p) return null;
      const mio = p.id === m.yo;
      const k = colores(p, mio);
      const hacia = (c, q, s) => c.map((v, i) => Math.round(v + (q[i] - v) * s));
      const pon = (c, a) => mezcla(c[0], c[1], c[2], a);
      return {
        relleno: [pon(k.relleno, 162), pon(hacia(k.relleno, [255, 255, 255], 0.4), 190), pon(hacia(k.relleno, [255, 255, 255], 0.8), 235)],
        linea: pon(k.linea, mio ? 250 : 240),
        franja: pon(k.franja, 225),
        claro: pon(hacia(k.franja, [255, 255, 255], mio ? 0.34 : 0.22), 225),
      };
    });
  }

  _marca(f) {
    if (this.sucio[f]) return;
    this.sucio[f] = 1;
    this.lista.push(f);
  }

  /** El cuadrito `f` pasa a ser de `d`. */
  _cambia(f, d, luz) {
    if (this.dv[f] === d) return;
    this.dv[f] = d;
    if (luz && d) {
      this.brillo[f] = 2;
      this.brillan.push(f);
    }
    const x = f % FW;
    for (const [i, j] of CERCA) {
      const X = x + i;
      const g = f + i + j * FW;
      if (X >= 0 && X < FW && g >= 0 && g < NF && this.celda[g] >= 0) this._marca(g);
    }
  }

  /** La casilla entera, de `d`. */
  _pon(t, d, luz) {
    this.orden.delete(t);
    for (let k = this.ini[t]; k < this.ini[t + 1]; k++) this._cambia(this.suyos[k], d, luz);
  }

  /** Deja ver los golpes que lleva la casilla `t`. */
  golpe(t) {
    const { m } = this;
    const parte = m.parte[t];
    if (!parte) return this._pon(t, m.dueno[t], false);
    const de = m.agresor[t];
    let o = this.orden.get(t);
    if (!o || o.de !== de) {
      // Caen primero los del lado por el que entra, con algo de desorden
      const a = (m.desde[t] / 4) * Math.PI;
      const cx = ((t % W) + 0.5) * F;
      const cy = (((t / W) | 0) + 0.5) * F;
      const l = Array.from(this.suyos.subarray(this.ini[t], this.ini[t + 1]));
      const nota = (f) => ((f % FW) - cx) * Math.cos(a) + (((f / FW) | 0) - cy) * Math.sin(a) + azarFijo(f, 5) * 3.4;
      l.sort((p, q) => nota(q) - nota(p));
      o = { de, l };
      this.orden.set(t, o);
    }
    const n = Math.floor(o.l.length * parte);
    for (let k = 0; k < o.l.length; k++) this._cambia(o.l[k], k < n ? de : m.dueno[t], k < n);
    return undefined;
  }

  /** Las casillas que han cambiado de dueño en este turno; `centro`, si se ha rendido un país entero (se ve en oleada). */
  cambios(lista, ahora, centro) {
    for (const t of lista) {
      if (!centro) this.pendientes.push({ t, cuando: ahora + 110 });
      else this.pendientes.push({ t, cuando: ahora + Math.hypot((t % W) - centro.x, ((t / W) | 0) - centro.y) * 26 + azarFijo(t, 3) * 90 });
    }
  }

  /** Avanza lo que esté a medias. Se llama en cada fotograma. */
  avanza(ahora, dt) {
    if (this.pendientes.length) {
      let q = 0;
      for (const p of this.pendientes) {
        if (p.cuando > ahora) this.pendientes[q++] = p;
        else this._pon(p.t, this.m.dueno[p.t], true);
      }
      this.pendientes.length = q;
    }
    this._reloj = (this._reloj || 0) + dt;
    if (this._reloj > 85 && this.brillan.length) {
      this._reloj = 0;
      let q = 0;
      for (const f of this.brillan) {
        if (!this.brillo[f]) continue;
        this.brillo[f]--;
        this._marca(f);
        if (this.brillo[f]) this.brillan[q++] = f;
      }
      this.brillan.length = q;
    }
    if (this.lista.length) this._repinta();
  }

  _repinta() {
    const { dv, celda, px, lista, sucio, trozos } = this;
    for (const f of lista) {
      sucio[f] = 0;
      const o = dv[f];
      const x = f % FW;
      const y = (f / FW) | 0;
      if (!o) px[f] = 0;
      else {
        const c = this.c[o];
        const igual = (i, j) => {
          const X = x + i;
          const Y = y + j;
          return X >= 0 && Y >= 0 && X < FW && Y < FH && dv[f + i + j * FW] === o && celda[f + i + j * FW] >= 0;
        };
        if (!igual(-1, 0) || !igual(1, 0) || !igual(0, -1) || !igual(0, 1)) px[f] = c.linea;
        else if (!igual(-2, 0) || !igual(0, -2) || !igual(-1, -1)) px[f] = c.claro;
        else if (!igual(2, 0) || !igual(0, 2) || !igual(1, 1) || !igual(-1, 1) || !igual(1, -1)) px[f] = c.franja;
        else px[f] = c.relleno[this.brillo[f]];
        if (this.brillo[f] === 2) px[f] = c.relleno[2];
      }
      trozos[((y / TROZO) | 0) * TW + ((x / TROZO) | 0)] = 1;
    }
    this.hay = lista.length > 0 || this.hay;
    lista.length = 0;
  }

  /** Recorre los trozos que han cambiado (x, y, ancho, alto, en cuadritos) y los da por subidos. */
  sube(fn) {
    if (!this.hay) return 0;
    let n = 0;
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
      if (!this.trozos[y * TW + x]) continue;
      // Los seguidos de una fila, juntos
      let x1 = x;
      while (x1 < TW && this.trozos[y * TW + x1]) this.trozos[y * TW + x1++] = 0;
      fn(x * TROZO, y * TROZO, Math.min(FW, x1 * TROZO) - x * TROZO, Math.min(FH, (y + 1) * TROZO) - y * TROZO);
      n++;
      x = x1;
    }
    this.hay = false;
    return n;
  }
}

const CERCA = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, -1], [1, -1], [-1, 1]];
