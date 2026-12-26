// Las reglas del prototipo de soldaditos, sin pantalla. Va por turnos (10 por
// segundo) y solo usa su propio azar: la misma semilla y las mismas órdenes dan
// siempre la misma partida, como el juego (para poder llevarlo luego a línea).
//
// - Cada casita mantiene un soldadito; si cae, la casita saca otro al rato.
// - Al ganar tierra aparecen casitas. Las ciudades alojan a muchos.
// - Fábricas y puertos dan trabajo: oro y soldaditos contentos.
// - Se ataca con banderas: los soldaditos van andando y abren hueco a golpes.
import { ALTO, ANCHO, casillaDe, FILAS } from './mapa.js';

export const TPS = 10;
export const W = ANCHO;
export const H = ALTO;
const N = W * H;

/** Todo lo que se puede ajustar, junto. */
export const R = {
  casaCada: 55, // casillas de tierra por casita
  casaCrono: 12, // segundos que tarda una casita en sacar otro soldadito
  victoria: 0.5, // parte de la tierra con la que se gana
  rendicion: 0.35, // sin ayuntamiento y por debajo de esta parte de su mejor momento, se rinde
  banderas: 3,
  oroInicial: 90,
  impuesto: 0.12, // oro por segundo de cada soldadito en casa sin trabajo
  sueldo: 0.85, // …y con trabajo
  cosecha: 0.004, // …y de cada casilla de tierra, para no quedarse nunca a cero
  radioEscudo: 5, // casillas alrededor de un defensor que cuesta más tomar
  escudo: 3.2, // cuánto más
  muralla: 2.2, // alrededor del ayuntamiento
  tierra: [0, 1.8, 3, 5], // golpes de un soldadito para abrir una casilla: llano, colina, montaña
  tierraEnemiga: 1.5, // × si tiene dueño
  ritmoIA: [0.55, 0.8], // a qué paso crían y cobran los países del ordenador: fácil y normal
  paciencia: [210, 100], // segundos que tardan en atreverse con quien juega
};

export const TROPAS = {
  soldado: { nombre: 'Soldadito', vida: 4, golpe: 1, ritmo: 6, paso: 0.3, tierra: 1 },
  defensor: { nombre: 'Defensor', vida: 15, golpe: 0.8, ritmo: 8, paso: 0.24, tierra: 0.3, oro: 25 },
  tanque: { nombre: 'Tanque', vida: 22, golpe: 4, ritmo: 13, paso: 0.2, tierra: 5, oro: 130 },
};

export const EDIFICIOS = {
  casa: { nombre: 'Casita', cupo: 1, crono: R.casaCrono },
  ayto: { nombre: 'Ayuntamiento', cupo: 5, crono: 5, sep: 4 },
  ciudad: { nombre: 'Ciudad', cupo: 6, crono: 5, oro: 60, sube: 1.38, sep: 5 },
  fabrica: { nombre: 'Fábrica', cupo: 0, empleos: 6, oro: 70, sube: 1.35, sep: 5 },
  puerto: { nombre: 'Puerto', cupo: 0, empleos: 5, oro: 55, sube: 1.35, sep: 5, costa: true },
};

export const PAISES = [
  { nombre: 'España', color: '#e2483d', en: [-4, 40.2] },
  { nombre: 'Francia', color: '#3f7fe8', en: [2.3, 47.4] },
  { nombre: 'Italia', color: '#2fae78', en: [11.8, 43.1] },
  { nombre: 'Alemania', color: '#f0b52e', en: [10.8, 51.4] },
  { nombre: 'Polonia', color: '#e86fa8', en: [21, 51.8] },
  { nombre: 'Rumanía', color: '#8f63dd', en: [25.2, 45.6] },
];

const VEC8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const LEJOS = 65535;

/** Azar propio y repetible (mulberry32). */
function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Motor {
  constructor({ semilla = 1, jugador = 0, nivel = 1 } = {}) {
    this.rnd = azar(semilla);
    this.nivel = nivel; // 0 fácil, 1 normal
    this.ritmoIA = R.ritmoIA[nivel];
    this.turno = 0;
    this.fin = null;
    this.terreno = new Uint8Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) this.terreno[y * W + x] = +FILAS[y][x];
    this.dueno = new Uint8Array(N); // 0: de nadie; 1…6: su país
    this.isla = new Uint8Array(N); // 1: fuera de la tierra grande (de adorno)
    this._apartaIslas();
    this.dano = new Float32Array(N);
    this.danadas = new Map(); // casilla → turno del último golpe
    this.edificioEn = new Map();
    this.edificios = [];
    this.tropas = [];
    this.sucesos = []; // lo que la pantalla anima y suena; se vacía en cada fotograma
    this.cambios = []; // casillas que cambian de dueño
    this._sig = 1;
    this._cola = new Int32Array(N);
    this._cubos = new Map();
    this.paises = [null];
    PAISES.forEach((d, i) => this._funda(d, i + 1));
    this.yo = jugador + 1;
    this.paises[this.yo].humano = true;
  }

  x(t) {
    return t % W;
  }

  y(t) {
    return (t / W) | 0;
  }

  suceso(tipo, datos) {
    this.sucesos.push({ tipo, ...datos });
  }

  _apartaIslas() {
    const id = new Int16Array(N).fill(-1);
    const tam = [];
    for (let s = 0; s < N; s++) {
      if (!this.terreno[s] || id[s] >= 0) continue;
      const cola = [s];
      id[s] = tam.length;
      let n = 0;
      while (cola.length) {
        const u = cola.pop();
        n++;
        for (let k = 0; k < 4; k++) {
          const v = this._junto(u, k);
          if (v >= 0 && this.terreno[v] && id[v] < 0) {
            id[v] = tam.length;
            cola.push(v);
          }
        }
      }
      tam.push(n);
    }
    const mayor = tam.indexOf(Math.max(...tam));
    this.tierraTotal = tam[mayor];
    for (let i = 0; i < N; i++) if (this.terreno[i] && id[i] !== mayor) this.isla[i] = 1;
  }

  /** Casilla vecina de `t` en la dirección k (−1 si se sale). */
  _junto(t, k) {
    const x = (t % W) + VEC8[k][0];
    const y = ((t / W) | 0) + VEC8[k][1];
    return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x;
  }

  esTierra(t) {
    return t >= 0 && this.terreno[t] > 0 && !this.isla[t];
  }

  _funda(d, id) {
    const p = {
      id,
      nombre: d.nombre,
      color: d.color,
      vivo: true,
      humano: false,
      casillas: 0,
      mejor: 0,
      casas: 0,
      casasVistas: 0,
      oro: R.oroInicial,
      ganaba: 0,
      felicidad: 0.5,
      fuerza: 0.6,
      banderas: [],
      ayto: null,
      sinAyto: 0,
      ultimo: 0, // quién le quitó la última casilla
      alarmas: new Map(), // país que ataca → { celda, turno, golpes }
      bajas: 0,
      matados: 0,
      soldados: 0,
      defensores: 0,
      tanques: 0,
      enCasa: 0,
      trabajan: 0,
      luchan: 0,
      empleos: 0,
      sumaX: 0,
      sumaY: 0,
      campoDefensa: null,
    };
    this.paises.push(p);
    const [cx, cy] = casillaDe(...d.en);
    let base = cy * W + cx;
    if (!this.esTierra(base)) for (let r = 1; r < 8 && !this.esTierra(base); r++) for (let k = 0; k < 8; k++) { const v = (cy + VEC8[k][1] * r) * W + cx + VEC8[k][0] * r; if (this.esTierra(v)) { base = v; break; } }
    const bx = this.x(base);
    const by = this.y(base);
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) if (dx * dx + dy * dy <= 27) { const t = (by + dy) * W + bx + dx; if (this.esTierra(t) && !this.dueno[t]) this._toma(t, id, true); }
    p.ayto = this._pon('ayto', base, id);
    for (let k = 0; k < 5; k++) this._nace(p.ayto, true);
    p.casasVistas = p.casillas;
  }

  // ------------------------------------------------------------ tierra

  _toma(t, id, callado = false) {
    const antes = this.dueno[t];
    if (antes === id) return;
    this.dueno[t] = id;
    this.dano[t] = 0;
    this.danadas.delete(t);
    const x = this.x(t);
    const y = this.y(t);
    if (antes) {
      const q = this.paises[antes];
      q.casillas--;
      q.sumaX -= x;
      q.sumaY -= y;
      q.ultimo = id;
    }
    const p = this.paises[id];
    if (p) {
      p.casillas++;
      p.sumaX += x;
      p.sumaY += y;
      if (p.casillas > p.mejor) p.mejor = p.casillas;
    }
    this.cambios.push(t);
    const e = this.edificioEn.get(t);
    if (e && !callado) this._cambiaEdificio(e, id);
    if (!callado) this.suceso('casilla', { t, id, antes });
  }

  _cambiaEdificio(e, id) {
    const antes = this.paises[e.dueno];
    const p = this.paises[id];
    for (const u of this.tropas) {
      if (u.casa === e) u.casa = null;
      if (u.trabajo === e) this._aCasa(u);
    }
    if (e.tipo === 'casa') antes.casas--;
    if (e.tipo === 'ayto') {
      // Cae una vez: paga una vez y no vuelve
      this._quita(e);
      antes.ayto = null;
      antes.sinAyto = this.turno;
      const botin = Math.round(antes.oro * 0.5 + 60);
      antes.oro *= 0.5;
      p.oro += botin;
      this.suceso('cae', { t: e.t, id, antes: antes.id, botin });
      return;
    }
    e.dueno = id;
    e.vivos = 0;
    e.trabajan = 0;
    e.crono = (EDIFICIOS[e.tipo].crono || 0) * 2;
    e.nace = this.turno;
    if (e.tipo === 'casa') p.casas++;
    this.suceso('captura', { t: e.t, id, antes: antes.id, que: e.tipo });
  }

  _quita(e) {
    this.edificios = this.edificios.filter((x) => x !== e);
    this.edificioEn.delete(e.t);
  }

  _pon(tipo, t, id) {
    const e = { tipo, t, x: this.x(t) + 0.5, y: this.y(t) + 0.5, dueno: id, vivos: 0, trabajan: 0, crono: 2, nace: this.turno };
    this.edificios.push(e);
    this.edificioEn.set(t, e);
    if (tipo === 'casa') this.paises[id].casas++;
    return e;
  }

  /** ¿Hay otro edificio a menos de `d` casillas? */
  _cerca(t, d) {
    const x = this.x(t);
    const y = this.y(t);
    for (const e of this.edificios) {
      const s = Math.max(d, e.tipo === 'casa' ? 2 : 4);
      const dx = e.x - 0.5 - x;
      const dy = e.y - 0.5 - y;
      if (dx * dx + dy * dy < s * s) return e;
    }
    return null;
  }

  esCosta(t) {
    for (let k = 0; k < 4; k++) {
      const v = this._junto(t, k);
      if (v >= 0 && !this.terreno[v]) return true;
    }
    return false;
  }

  /** Las casitas salen solas al crecer: una cada R.casaCada casillas. */
  _casitas(p) {
    if (p.casas >= Math.floor(p.casillas / R.casaCada)) return;
    let mejor = -1;
    let nota = -1;
    for (let k = 0; k < 40; k++) {
      const t = (this.rnd() * N) | 0;
      // Se busca cerca de su tierra: alrededor de una casilla suya al azar
      const base = this._casillaDe(p, t);
      if (base < 0 || this.terreno[base] === 3 || this.edificioEn.has(base) || this._cerca(base, 3)) continue;
      let suyas = 0;
      for (let j = 0; j < 8; j++) {
        const v = this._junto(base, j);
        if (v >= 0 && this.dueno[v] === p.id) suyas++;
      }
      if (suyas > nota) {
        nota = suyas;
        mejor = base;
        if (suyas === 8) break;
      }
    }
    if (mejor >= 0) {
      this._pon('casa', mejor, p.id);
      this.suceso('casita', { t: mejor, id: p.id });
    }
  }

  /** Una casilla de `p`, probando desde `t` a saltos. */
  _casillaDe(p, t) {
    for (let i = 0; i < 400; i++) {
      const v = (t + i * 7919) % N;
      if (this.dueno[v] === p.id) return v;
    }
    return -1;
  }

  // ------------------------------------------------------------ edificios

  precio(p, tipo) {
    if (tipo === 'defensor') return TROPAS.defensor.oro;
    if (tipo === 'tanque') return Math.round(TROPAS.tanque.oro * Math.pow(1.3, p.tanques || 0)); // que sean pocos y se noten
    const d = EDIFICIOS[tipo];
    let n = 0;
    for (const e of this.edificios) if (e.dueno === p.id && e.tipo === tipo) n++;
    return Math.round(d.oro * Math.pow(d.sube, n));
  }

  puede(p, tipo, t) {
    if (!p.vivo || this.fin) return 'La partida ha terminado';
    const oro = this.precio(p, tipo);
    if (p.oro < oro) return `Te faltan ${Math.ceil(oro - p.oro)} de oro`;
    if (tipo === 'tanque') {
      const f = this.edificios.filter((e) => e.dueno === p.id && e.tipo === 'fabrica').length;
      if (!f) return 'Primero haz una fábrica';
      if (p.tanques >= f) return 'Un tanque por fábrica: haz otra fábrica';
      return '';
    }
    if (t == null || t < 0 || this.dueno[t] !== p.id) return 'Elige un sitio dentro de tu país';
    if (tipo === 'defensor') return this.tropas.some((u) => u.d === p.id && u.tipo === 'soldado') ? '' : 'No te quedan soldaditos';
    const d = EDIFICIOS[tipo];
    if (d.costa && !this.esCosta(t)) return 'El puerto va en la orilla del mar';
    const e = this._cerca(t, d.sep);
    if (e && e.tipo !== 'casa') return `Muy cerca de otro edificio`;
    return '';
  }

  construye(p, tipo, t) {
    const no = this.puede(p, tipo, t);
    if (no) return no;
    p.oro -= this.precio(p, tipo);
    if (tipo === 'tanque') {
      const f = this.edificios.filter((e) => e.dueno === p.id && e.tipo === 'fabrica');
      const e = f[(this.rnd() * f.length) | 0];
      this._tropa(p, 'tanque', e.x, e.y + 1, null);
      this.suceso('tanque', { t: e.t, id: p.id });
      return '';
    }
    if (tipo === 'defensor') {
      // Un soldadito de los que están en casa coge un escudo y va a ese sitio
      let mejor = null;
      let nota = 1e9;
      for (const u of this.tropas) {
        if (u.d !== p.id || u.tipo !== 'soldado') continue;
        const dx = u.x - this.x(t);
        const dy = u.y - this.y(t);
        const n = dx * dx + dy * dy + (u.est === 'guerra' ? 900 : 0);
        if (n < nota) {
          nota = n;
          mejor = u;
        }
      }
      this._suelta(mejor);
      if (mejor.casa) mejor.casa.vivos--;
      mejor.casa = null;
      mejor.tipo = 'defensor';
      mejor.vida = TROPAS.defensor.vida;
      mejor.est = 'guardia';
      mejor.puesto = t;
      this.suceso('defensor', { t, id: p.id });
      return '';
    }
    // Las casitas que estorban se apartan
    for (const e of [...this.edificios]) if (e.tipo === 'casa' && e.dueno === p.id && Math.abs(e.x - this.x(t)) < 3 && Math.abs(e.y - this.y(t)) < 3) { for (const u of this.tropas) if (u.casa === e) u.casa = null; p.casas--; this._quita(e); }
    this._pon(tipo, t, p.id);
    this.suceso('obra', { t, id: p.id, que: tipo });
    return '';
  }

  // ------------------------------------------------------------ tropas

  _tropa(p, tipo, x, y, casa) {
    const u = { n: this._sig++, d: p.id, tipo, x, y, ax: x, ay: y, vida: TROPAS[tipo].vida, casa, est: 'casa', bandera: null, trabajo: null, obj: -1, puesto: -1, espera: 0, mira: 1, golpeo: -99, dolio: -99, nace: this.turno, vago: -1, atasco: 0 };
    this.tropas.push(u);
    return u;
  }

  _nace(e, callado) {
    e.vivos++;
    const u = this._tropa(this.paises[e.dueno], 'soldado', e.x, e.y + 0.6, e);
    if (!callado) this.suceso('nace', { t: e.t, id: e.dueno });
    return u;
  }

  _muere(u, por) {
    u.muerto = true;
    if (u.casa) u.casa.vivos--;
    this._suelta(u);
    this.paises[u.d].bajas++;
    if (por) this.paises[por].matados++;
    this.suceso('muere', { x: u.x, y: u.y, id: u.d, que: u.tipo });
  }

  _suelta(u) {
    if (u.trabajo) u.trabajo.trabajan--;
    u.trabajo = null;
    u.bandera = null;
    u.obj = -1;
  }

  _aCasa(u) {
    this._suelta(u);
    u.est = u.tipo === 'defensor' ? 'guardia' : 'casa';
    u.vago = -1;
  }

  // ------------------------------------------------------------ banderas

  /** Distancias desde `metas` andando por tierra propia y de `contra`. */
  _campo(p, contra, metas, campo) {
    const c = campo || new Uint16Array(N);
    c.fill(LEJOS);
    const cola = this._cola;
    let a = 0;
    let b = 0;
    for (const m of metas) {
      c[m] = 0;
      cola[b++] = m;
    }
    while (a < b) {
      const u = cola[a++];
      const x = u % W;
      const d = c[u] + 1;
      const y = (u / W) | 0;
      for (let k = 0; k < 4; k++) {
        const v = k === 0 ? (x + 1 < W ? u + 1 : -1) : k === 1 ? (x ? u - 1 : -1) : k === 2 ? (y + 1 < H ? u + W : -1) : y ? u - W : -1;
        if (v < 0 || c[v] !== LEJOS || !this.terreno[v] || this.isla[v]) continue;
        const o = this.dueno[v];
        if (o !== p.id && o !== contra) continue;
        c[v] = d;
        cola[b++] = v;
      }
    }
    return c;
  }

  /** La casilla de `contra` más cercana a `desde` a la que `p` puede llegar (−1 si ninguna). */
  _siguiente(p, contra, desde) {
    const x0 = this.x(desde);
    const y0 = this.y(desde);
    let mejor = -1;
    let nota = 1e9;
    for (let t = 0; t < N; t++) {
      if (this.dueno[t] !== contra || !this.terreno[t] || this.isla[t]) continue;
      const dx = (t % W) - x0;
      const dy = ((t / W) | 0) - y0;
      const d = dx * dx + dy * dy;
      if (d >= nota) continue;
      nota = d;
      mejor = t;
    }
    return mejor;
  }

  /** Planta una bandera en `t`. Devuelve '' o por qué no. */
  bandera(p, t) {
    if (!p.vivo || this.fin) return 'La partida ha terminado';
    if (!this.esTierra(t)) return this.isla[t] ? 'A las islas no se llega andando' : 'Ahí hay mar';
    const contra = this.dueno[t];
    if (contra === p.id) return 'Esa tierra ya es tuya';
    const campo = this._campo(p, contra, [t]);
    if (!this._llega(p, campo)) return contra ? `No tienes frontera con ${this.paises[contra].nombre}` : 'No hay camino hasta ahí sin pasar por otro país';
    // Una por rival (y otra para la tierra libre): plantar otra la mueve
    const vieja = p.banderas.find((b) => b.contra === contra);
    if (vieja) {
      vieja.t = t;
      vieja.campo = campo;
      vieja.puesta = this.turno;
      this.suceso('bandera', { t, id: p.id });
      return '';
    }
    if (p.banderas.length >= R.banderas) return `Ya tienes ${R.banderas} banderas: quita una`;
    p.banderas.push({ n: this._sig++, t, contra, campo, cuantos: 0, puesta: this.turno, ganadas: 0 });
    this.suceso('bandera', { t, id: p.id });
    return '';
  }

  _llega(p, campo) {
    for (const e of this.edificios) if (e.dueno === p.id && campo[e.t] !== LEJOS) return true;
    for (const u of this.tropas) if (u.d === p.id && campo[this._celda(u)] !== LEJOS) return true;
    return false;
  }

  quitaBandera(p, n) {
    const b = p.banderas.find((x) => x.n === n);
    if (!b) return;
    p.banderas = p.banderas.filter((x) => x !== b);
    for (const u of this.tropas) if (u.bandera === b) this._aCasa(u);
  }

  _repasaBanderas(p) {
    for (const b of [...p.banderas]) {
      if (this.dueno[b.t] !== b.contra) {
        const t = this._siguiente(p, b.contra, b.t);
        if (t < 0) {
          this.suceso('hecho', { id: p.id, contra: b.contra });
          this.quitaBandera(p, b.n);
          continue;
        }
        b.t = t;
      }
      b.campo = this._campo(p, b.contra, [b.t], b.campo);
      if (!this._llega(p, b.campo)) {
        // Otro se ha metido en medio: se busca otra entrada o se deja
        b.sinPaso = (b.sinPaso || 0) + 1;
        if (b.sinPaso > 3) {
          const t = this._alcanzable(p, b.contra);
          if (t < 0) this.quitaBandera(p, b.n);
          else b.t = t;
          b.sinPaso = 0;
        }
      } else b.sinPaso = 0;
    }
  }

  /** Una casilla de `contra` pegada a la tierra de `p`. */
  _alcanzable(p, contra) {
    const desde = (this.rnd() * N) | 0;
    for (let i = 0; i < N; i++) {
      const t = (desde + i) % N;
      if (this.dueno[t] !== contra || !this.terreno[t] || this.isla[t]) continue;
      for (let k = 0; k < 4; k++) {
        const v = this._junto(t, k);
        if (v >= 0 && this.dueno[v] === p.id) return t;
      }
    }
    return -1;
  }

  /** Reparte a la gente entre las banderas, según la fuerza elegida. */
  _reparte(p) {
    for (const b of p.banderas) b.cuantos = 0;
    let moviles = 0;
    let guerra = 0;
    for (const u of this.tropas) {
      if (u.d !== p.id || u.tipo === 'defensor') continue;
      if (u.tipo === 'soldado') moviles++;
      if (u.est === 'guerra' && u.bandera) {
        u.bandera.cuantos++;
        if (u.tipo === 'soldado') guerra++;
      }
    }
    if (!p.banderas.length) return;
    const quiere = Math.max(1, Math.round(moviles * p.fuerza));
    const cada = Math.ceil(quiere / p.banderas.length);
    const mandar = (u, b) => {
      this._suelta(u);
      u.est = 'guerra';
      u.bandera = b;
      b.cuantos++;
    };
    for (const u of this.tropas) {
      if (u.d !== p.id || u.tipo !== 'tanque' || u.est === 'guerra') continue;
      const b = p.banderas.reduce((a, c) => ((c.contra ? 1 : 0) > (a.contra ? 1 : 0) ? c : a));
      if (b.campo[this._celda(u)] !== LEJOS) mandar(u, b);
    }
    for (const b of p.banderas) {
      let faltan = Math.min(cada - b.cuantos, quiere - guerra);
      if (faltan > 0) {
        const libres = [];
        for (const u of this.tropas) {
          if (u.d !== p.id || u.tipo !== 'soldado' || (u.est !== 'casa' && u.est !== 'trabajo')) continue;
          const d = b.campo[this._celda(u)];
          if (d !== LEJOS) libres.push([d + (u.est === 'trabajo' ? 25 : 0), u.n, u]);
        }
        libres.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
        for (const [, , u] of libres) {
          if (faltan-- <= 0) break;
          mandar(u, b);
          guerra++;
        }
      } else if (b.cuantos > cada + 1 || guerra > quiere + 1) {
        let sobran = Math.max(b.cuantos - cada, 0);
        // Con otra bandera recién plantada, los que sobran aquí van a ella (de cuatro en cuatro)
        const otra = p.banderas.find((c) => c !== b && c.campo && c.cuantos < cada - 1);
        if (otra) {
          let van = Math.min(4, sobran, cada - otra.cuantos);
          for (const u of this.tropas) {
            if (van <= 0) break;
            if (u.bandera !== b || u.tipo !== 'soldado' || otra.campo[this._celda(u)] === LEJOS) continue;
            mandar(u, otra);
            b.cuantos--;
            sobran--;
            van--;
          }
        }
        for (const u of this.tropas) {
          if (sobran <= 0 || guerra <= quiere) break;
          if (u.bandera !== b || u.tipo !== 'soldado') continue;
          this._aCasa(u);
          b.cuantos--;
          sobran--;
          guerra--;
        }
      }
    }
  }

  // ------------------------------------------------------------ defensa y trabajo

  _defiende(p) {
    for (const [de, a] of p.alarmas) if (this.turno - a.turno > 40) p.alarmas.delete(de);
    if (!p.alarmas.size) {
      if (p.campoDefensa) {
        p.campoDefensa = null;
        for (const u of this.tropas) if (u.d === p.id && u.est === 'defensa') this._aCasa(u);
      }
      return;
    }
    const metas = [];
    let atacan = 0;
    for (const [de, a] of p.alarmas) {
      let t = a.celda;
      if (this.dueno[t] !== p.id) t = this._pegada(p, t);
      if (t >= 0) metas.push(t);
      for (const u of this.tropas) if (u.d === de && u.est === 'guerra' && u.bandera && u.bandera.contra === p.id) atacan += u.tipo === 'tanque' ? 3 : 1;
    }
    if (!metas.length) return;
    p.campoDefensa = this._campo(p, p.id, metas, p.campoDefensa);
    let ya = 0;
    const libres = [];
    for (const u of this.tropas) {
      if (u.d !== p.id || u.tipo !== 'soldado') continue;
      if (u.est === 'defensa') ya++;
      else if (u.est === 'casa' || u.est === 'trabajo') {
        const d = p.campoDefensa[this._celda(u)];
        if (d < 70) libres.push([d, u.n, u]);
      }
    }
    libres.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    // La mitad de los que trabajan se queda en su puesto: si no, el país se arruina
    let deFabrica = p.trabajan >> 1;
    for (const [, , u] of libres) {
      if (u.est === 'trabajo' && deFabrica-- <= 0) continue;
      if (ya++ >= atacan + 1) break;
      this._suelta(u);
      u.est = 'defensa';
    }
  }

  /** La casilla propia más cercana a `t`, en anillos (−1 si está lejos). */
  _pegada(p, t) {
    const x = this.x(t);
    const y = this.y(t);
    for (let r = 1; r < 9; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const X = x + dx;
      const Y = y + dy;
      if (X >= 0 && Y >= 0 && X < W && Y < H && this.dueno[Y * W + X] === p.id) return Y * W + X;
    }
    return -1;
  }

  _trabaja(p) {
    const huecos = this.edificios.filter((e) => e.dueno === p.id && EDIFICIOS[e.tipo].empleos && e.trabajan < EDIFICIOS[e.tipo].empleos);
    if (!huecos.length) return;
    for (const u of this.tropas) {
      if (u.d !== p.id || u.est !== 'casa' || u.tipo !== 'soldado') continue;
      let mejor = null;
      let nota = 1e9;
      for (const e of huecos) {
        if (e.trabajan >= EDIFICIOS[e.tipo].empleos) continue;
        const d = (e.x - u.x) * (e.x - u.x) + (e.y - u.y) * (e.y - u.y);
        if (d < nota) {
          nota = d;
          mejor = e;
        }
      }
      if (!mejor) break;
      u.est = 'trabajo';
      u.trabajo = mejor;
      mejor.trabajan++;
      u.vago = -1;
    }
  }

  // ------------------------------------------------------------ andar y pegar

  _celda(u) {
    return Math.min(H - 1, Math.max(0, u.y | 0)) * W + Math.min(W - 1, Math.max(0, u.x | 0));
  }

  /** Da un paso hacia (x, y) sin pisar el mar ni tierra ajena. Devuelve si ha llegado. */
  _paso(u, x, y, cerca = 0.15) {
    const dx = x - u.x;
    const dy = y - u.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d <= cerca) return true;
    const v = Math.min(d, TROPAS[u.tipo].paso);
    const nx = u.x + (dx / d) * v;
    const ny = u.y + (dy / d) * v;
    if (Math.abs(dx) > 0.05) u.mira = dx > 0 ? 1 : -1;
    const libre = (a, b) => {
      const t = (b | 0) * W + (a | 0);
      return this.terreno[t] && (this.dueno[t] === u.d || t === this._celda(u));
    };
    if (libre(nx, ny)) {
      u.x = nx;
      u.y = ny;
    } else if (libre(nx, u.y) && Math.abs(dx) > 0.05) u.x = nx;
    else if (libre(u.x, ny) && Math.abs(dy) > 0.05) u.y = ny;
    else {
      u.atasco++;
      return false;
    }
    u.anda = this.turno;
    return d - v <= cerca;
  }

  /** Baja por un campo de distancias, sin salir de tierra propia. */
  _baja(u, campo) {
    const t = this._celda(u);
    let mejor = -1;
    let nota = campo[t];
    for (let k = 0; k < 8; k++) {
      const v = this._junto(t, k);
      if (v < 0 || this.dueno[v] !== u.d || campo[v] === LEJOS) continue;
      const n = campo[v] + (k > 3 ? 0.4 : 0) + ((u.n * 31 + v) % 7) * 0.05;
      if (n < nota) {
        nota = n;
        mejor = v;
      }
    }
    if (mejor < 0) return false;
    // Cada uno, por su lado del camino: no van en fila india
    this._paso(u, (mejor % W) + 0.2 + ((u.n * 7) % 10) * 0.06, ((mejor / W) | 0) + 0.2 + ((u.n * 13) % 10) * 0.06, 0);
    return true;
  }

  /** Cuánto aguanta una casilla los golpes de `u`. */
  dureza(t, de) {
    const o = this.dueno[t];
    let v = R.tierra[this.terreno[t]];
    if (!o) return v;
    v *= R.tierraEnemiga;
    const p = this.paises[o];
    if (p.ayto) {
      const dx = p.ayto.x - this.x(t);
      const dy = p.ayto.y - this.y(t);
      if (dx * dx + dy * dy < 20) v *= R.muralla;
    }
    if (this._escudo(t, o)) v *= R.escudo;
    return v;
  }

  _escudo(t, o) {
    const x = this.x(t) + 0.5;
    const y = this.y(t) + 0.5;
    const r = R.radioEscudo;
    for (const u of this._defensores) if (u.d === o && !u.muerto && (u.x - x) * (u.x - x) + (u.y - y) * (u.y - y) <= r * r) return true;
    return false;
  }

  _golpeaTierra(u, t, fuerza) {
    const de = this.dueno[t];
    this.dano[t] += fuerza;
    this.danadas.set(t, this.turno);
    if (de) {
      const q = this.paises[de];
      const a = q.alarmas.get(u.d);
      if (a) {
        a.celda = t;
        a.turno = this.turno;
      } else {
        q.alarmas.set(u.d, { celda: t, turno: this.turno });
        this.suceso('alarma', { t, id: de, de: u.d });
      }
    }
    if (this.dano[t] >= this.dureza(t)) {
      if (u.bandera) u.bandera.ganadas++;
      this._toma(t, u.d);
      return true;
    }
    return false;
  }

  _hayGuerra(a, b) {
    return this.paises[a].banderas.some((x) => x.contra === b) || this.paises[b].banderas.some((x) => x.contra === a);
  }

  /** El enemigo más cercano a `u` a menos de `r` casillas. */
  _enemigo(u, r) {
    const cx = u.x >> 2;
    const cy = u.y >> 2;
    const n = Math.ceil(r / 4);
    let mejor = null;
    let nota = r * r;
    for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) {
      const l = this._cubos.get((cy + dy) * 256 + cx + dx);
      if (!l) continue;
      for (const v of l) {
        if (v.d === u.d || v.muerto) continue;
        const d = (v.x - u.x) * (v.x - u.x) + (v.y - u.y) * (v.y - u.y);
        if (d < nota && this._guerra[u.d * 8 + v.d]) {
          nota = d;
          mejor = v;
        }
      }
    }
    return mejor;
  }

  _pega(u, v) {
    const T = TROPAS[u.tipo];
    const p = this.paises[u.d];
    let f = T.golpe * (0.85 + 0.3 * p.felicidad);
    if (v.tipo === 'defensor' && u.tipo === 'soldado') f *= 0.6;
    if (v.tipo === 'tanque') f *= u.tipo === 'soldado' ? 0.7 : 1.2;
    u.espera = T.ritmo;
    u.golpeo = this.turno;
    if (Math.abs(v.x - u.x) > 0.05) u.mira = v.x > u.x ? 1 : -1;
    v.vida -= f;
    v.dolio = this.turno;
    this.suceso(u.tipo === 'tanque' ? 'cañon' : 'choque', { x: v.x, y: v.y, ux: u.x, uy: u.y, id: u.d });
    if (v.vida <= 0) this._muere(v, u.d);
    // El cañonazo alcanza a los de alrededor
    if (u.tipo === 'tanque') {
      for (const w of this.tropas) {
        if (w === v || w.muerto || w.d !== v.d) continue;
        if ((w.x - v.x) * (w.x - v.x) + (w.y - v.y) * (w.y - v.y) > 2.2) continue;
        w.vida -= f * 0.45;
        w.dolio = this.turno;
        if (w.vida <= 0) this._muere(w, u.d);
      }
    }
  }

  /** La casilla que ataca `u`: cerca, hacia la bandera y con poca gente ya encima. */
  _busca(u, b) {
    const cx = u.x | 0;
    const cy = u.y | 0;
    const r = 6;
    let mejor = -1;
    let nota = 1e9;
    for (let dy = -r; dy <= r; dy++) {
      const y = cy + dy;
      if (y < 0 || y >= H) continue;
      for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx;
        if (x < 0 || x >= W) continue;
        const t = y * W + x;
        if (this.dueno[t] !== b.contra || !this.terreno[t] || this.isla[t] || b.campo[t] === LEJOS) continue;
        let mias = 0;
        if (x + 1 < W && this.dueno[t + 1] === u.d) mias++;
        if (x && this.dueno[t - 1] === u.d) mias++;
        if (y + 1 < H && this.dueno[t + W] === u.d) mias++;
        if (y && this.dueno[t - W] === u.d) mias++;
        if (!mias) continue;
        const gente = this._encima.get(t) || 0;
        const n = Math.sqrt(dx * dx + dy * dy) * 1.1 + b.campo[t] * 0.45 + gente * 2.6 + this.terreno[t] * 0.8 - mias * 1.6 + this.rnd() * 2.2;
        if (n < nota) {
          nota = n;
          mejor = t;
        }
      }
    }
    return mejor;
  }

  /** Casilla propia pegada a `t` desde la que pegarle (la más cercana a `u`). */
  _pie(u, t) {
    let mejor = -1;
    let nota = 1e9;
    for (let k = 0; k < 4; k++) {
      const v = this._junto(t, k);
      if (v < 0 || this.dueno[v] !== u.d || !this.terreno[v]) continue;
      const dx = (v % W) + 0.5 - u.x;
      const dy = ((v / W) | 0) + 0.5 - u.y;
      const n = dx * dx + dy * dy;
      if (n < nota) {
        nota = n;
        mejor = v;
      }
    }
    return mejor;
  }

  _lucha(u) {
    const b = u.bandera;
    if (!b || !this.paises[u.d].banderas.includes(b)) return this._aCasa(u);
    const aqui = this._celda(u);
    // Le han quitado el suelo: lo recupera
    if (this.dueno[aqui] !== u.d) {
      if (u.espera <= 0) {
        u.espera = TROPAS[u.tipo].ritmo;
        u.golpeo = this.turno;
        this._golpeaTierra(u, aqui, TROPAS[u.tipo].tierra);
        this.suceso('golpe', { t: aqui, id: u.d, que: u.tipo });
      }
      return;
    }
    if (u.obj >= 0 && (this.dueno[u.obj] !== b.contra || u.atasco > 12)) {
      u.obj = -1;
      u.atasco = 0;
    }
    if (u.obj < 0) {
      if ((this.turno + u.n) % 2) return;
      const t = this._busca(u, b);
      if (t >= 0) {
        u.obj = t;
        this._encima.set(t, (this._encima.get(t) || 0) + 1);
      } else {
        if (!this._baja(u, b.campo)) u.atasco++;
        if (u.atasco > 40) {
          u.atasco = 0;
          this._aCasa(u);
        }
        return;
      }
    }
    const pie = this._pie(u, u.obj);
    if (pie < 0) {
      u.obj = -1;
      return;
    }
    // Se pega a la casilla que golpea, no al centro de la suya
    const ox = (u.obj % W) + 0.5;
    const oy = ((u.obj / W) | 0) + 0.5;
    const px = (pie % W) + 0.5;
    const py = ((pie / W) | 0) + 0.5;
    const lado = ((u.n * 11) % 9) / 9 - 0.45;
    const gx = px + (ox - px) * 0.25 + (oy !== py ? lado * 0.8 : 0);
    const gy = py + (oy - py) * 0.25 + (ox !== px ? lado * 0.8 : 0);
    if (!this._paso(u, gx, gy, 0.22)) return;
    if (Math.abs(ox - u.x) > 0.2) u.mira = ox > u.x ? 1 : -1;
    if (u.espera > 0) return;
    const T = TROPAS[u.tipo];
    const p = this.paises[u.d];
    u.espera = T.ritmo;
    u.golpeo = this.turno;
    const f = T.tierra * (0.85 + 0.3 * p.felicidad);
    this.suceso('golpe', { t: u.obj, id: u.d, que: u.tipo, x: u.x, y: u.y });
    const t = u.obj;
    const cae = this._golpeaTierra(u, t, f);
    if (u.tipo === 'tanque') for (let k = 0; k < 8; k++) { const v = this._junto(t, k); if (v >= 0 && this.dueno[v] === b.contra && this.esTierra(v)) this._golpeaTierra(u, v, f * 0.55); }
    if (cae) u.obj = -1;
  }

  _vaga(u) {
    // En casa o en el trabajo: pasea alrededor
    const e = u.trabajo || u.casa || this.paises[u.d].ayto;
    if (!e) {
      if (this.dueno[this._celda(u)] !== u.d) {
        const t = this._pegada(this.paises[u.d], this._celda(u));
        if (t >= 0) this._salta(u, t);
      }
      return;
    }
    const dx = e.x - u.x;
    const dy = e.y - u.y;
    const lejos = dx * dx + dy * dy;
    if (lejos > 9) {
      if (!this._paso(u, e.x, e.y + 0.8, 1) && u.atasco > 25) this._rodea(u, e);
      return;
    }
    u.atasco = 0;
    if (u.vago < 0 || this.turno > u.vago) {
      u.vago = this.turno + 15 + ((this.rnd() * 40) | 0);
      const r = u.trabajo ? 2.9 : 1.4;
      u.vx = e.x + (this.rnd() * 2 - 1) * r;
      u.vy = e.y + 0.7 + this.rnd() * r * 0.6;
    }
    const v = u.x;
    this._paso(u, u.vx, u.vy, 0.3);
    if (v === u.x) u.atasco = 0;
  }

  /** Atascado contra el mar o una frontera: va por el camino de verdad. */
  _rodea(u, e) {
    const c = this._campo(this.paises[u.d], u.d, [e.t], (this._campoAux ??= new Uint16Array(N)));
    const t = this._celda(u);
    if (c[t] === LEJOS) {
      u.atasco = 0;
      if (u.trabajo) this._aCasa(u);
      else {
        u.casa && u.casa.vivos--;
        u.casa = null;
      }
      return;
    }
    // Unos cuantos pasos seguidos de camino
    for (let k = 0; k < 3; k++) this._baja(u, c);
    u.atasco = 24;
  }

  _salta(u, t) {
    const x = (t % W) + 0.5;
    const y = ((t / W) | 0) + 0.5;
    const dx = x - u.x;
    const dy = y - u.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const v = TROPAS[u.tipo].paso;
    const nx = u.x + (dx / d) * v;
    const ny = u.y + (dy / d) * v;
    if (!this.terreno[(ny | 0) * W + (nx | 0)]) return;
    u.x = nx;
    u.y = ny;
    u.anda = this.turno;
  }

  // ------------------------------------------------------------ el turno

  tic() {
    if (this.fin) return;
    this.turno++;
    const T = this.turno;
    // Cubos de 4 × 4 para encontrar enemigos sin mirarlos todos
    this._cubos.clear();
    this._encima = new Map();
    this._defensores = [];
    for (const u of this.tropas) {
      u.ax = u.x;
      u.ay = u.y;
      const k = (u.y >> 2) * 256 + (u.x >> 2);
      const l = this._cubos.get(k);
      if (l) l.push(u);
      else this._cubos.set(k, [u]);
      if (u.obj >= 0) this._encima.set(u.obj, (this._encima.get(u.obj) || 0) + 1);
      if (u.tipo === 'defensor') this._defensores.push(u);
    }
    this._guerra = new Uint8Array(64);
    for (let a = 1; a < this.paises.length; a++) for (const b of this.paises[a].banderas) if (b.contra) this._guerra[a * 8 + b.contra] = this._guerra[b.contra * 8 + a] = 1;

    for (let i = 1; i < this.paises.length; i++) {
      const p = this.paises[i];
      if (!p.vivo) continue;
      const k = T + i * 2;
      if (k % 10 === 0) {
        this._repasaBanderas(p);
        this._defiende(p);
        this._casitas(p);
        this._trabaja(p);
      }
      if (k % 5 === 0) this._reparte(p);
      if (!p.humano && k % 12 === 0) this._piensa(p);
    }
    // Las casas sacan gente
    for (const e of this.edificios) {
      const d = EDIFICIOS[e.tipo];
      if (!d.cupo || e.vivos >= d.cupo) continue;
      const p = this.paises[e.dueno];
      e.crono -= ((0.7 + 0.6 * p.felicidad) * (p.humano ? 1 : this.ritmoIA)) / TPS;
      if (e.crono <= 0) {
        e.crono = d.crono;
        this._nace(e);
      }
    }
    for (const u of this.tropas) {
      if (u.muerto) continue;
      if (u.espera > 0) u.espera--;
      const alcance = u.tipo === 'tanque' ? 4.2 : 1.25;
      const vista = u.est === 'guerra' ? alcance + 0.6 : u.est === 'defensa' || u.est === 'guardia' ? 5 : 2;
      const v = u.espera > 0 && u.est === 'guerra' && u.tipo !== 'tanque' ? null : this._enemigo(u, Math.max(vista, alcance));
      if (v) {
        const d = Math.sqrt((v.x - u.x) * (v.x - u.x) + (v.y - u.y) * (v.y - u.y));
        if (d <= alcance) {
          if (u.espera <= 0) this._pega(u, v);
          continue;
        }
        const lejosDelPuesto = u.est === 'guardia' && u.puesto >= 0 && Math.abs(u.x - this.x(u.puesto)) + Math.abs(u.y - this.y(u.puesto)) > 5;
        if (!lejosDelPuesto && u.est !== 'guerra') {
          this._paso(u, v.x, v.y, 0.9);
          continue;
        }
      }
      if (u.est === 'guerra') this._lucha(u);
      else if (u.est === 'defensa') {
        const p = this.paises[u.d];
        const aqui = this._celda(u);
        if (this.dueno[aqui] !== u.d) {
          if (u.espera <= 0) {
            u.espera = TROPAS[u.tipo].ritmo;
            u.golpeo = T;
            this._golpeaTierra(u, aqui, 1);
          }
        } else if (p.campoDefensa) this._baja(u, p.campoDefensa);
      } else if (u.est === 'guardia') {
        const p = this.paises[u.d];
        if (u.puesto >= 0 && this.dueno[u.puesto] !== u.d) u.puesto = this._pegada(p, u.puesto);
        if (u.puesto >= 0) {
          if (this._paso(u, (u.puesto % W) + 0.5, ((u.puesto / W) | 0) + 0.5, 0.3)) u.atasco = 0;
          else if (u.atasco > 20) {
            const c = this._campo(p, p.id, [u.puesto], (this._campoAux ??= new Uint16Array(N)));
            for (let k = 0; k < 3; k++) this._baja(u, c);
            u.atasco = c[this._celda(u)] === LEJOS ? 0 : 19;
          }
        }
      } else this._vaga(u);
    }
    if (this.tropas.some((u) => u.muerto)) this.tropas = this.tropas.filter((u) => !u.muerto);
    // La tierra que nadie golpea se recompone
    if (T % 10 === 0) for (const [t, n] of this.danadas) if (T - n > 60) { this.dano[t] = 0; this.danadas.delete(t); }
    if (T % 20 === 0) this._bolsas();
    if (T % 5 === 0) this._cuentas();
    if (T % 10 === 0) this._finales();
  }

  _cuentas() {
    for (let i = 1; i < this.paises.length; i++) {
      const p = this.paises[i];
      p.soldados = p.defensores = p.tanques = p.enCasa = p.trabajan = p.luchan = p.empleos = 0;
    }
    for (const e of this.edificios) if (EDIFICIOS[e.tipo].empleos) this.paises[e.dueno].empleos += EDIFICIOS[e.tipo].empleos;
    for (const u of this.tropas) {
      const p = this.paises[u.d];
      if (u.tipo === 'defensor') p.defensores++;
      else if (u.tipo === 'tanque') p.tanques++;
      else {
        p.soldados++;
        if (u.est === 'guerra' || u.est === 'defensa') p.luchan++;
        else {
          p.enCasa++;
          if (u.est === 'trabajo') p.trabajan++;
        }
      }
    }
    for (let i = 1; i < this.paises.length; i++) {
      const p = this.paises[i];
      if (!p.vivo) continue;
      const meta = p.enCasa ? 0.35 + 0.65 * (p.trabajan / p.enCasa) : 0.4;
      p.felicidad += (meta - p.felicidad) * 0.06;
      // Oro: quien trabaja y ha llegado a su puesto, mucho más
      let porSeg = 1 + p.casillas * R.cosecha + (p.enCasa - p.trabajan) * R.impuesto;
      for (const u of this.tropas) if (u.d === i && u.est === 'trabajo' && Math.abs(u.x - u.trabajo.x) < 3 && Math.abs(u.y - u.trabajo.y) < 3) porSeg += R.sueldo;
      if (!p.humano) porSeg *= this.ritmoIA;
      p.ganaba = porSeg;
      p.oro += porSeg / (TPS / 5);
    }
  }

  /** Los huecos pequeños que quedan rodeados pasan a quien los rodea. */
  _bolsas() {
    const visto = (this._visto ??= new Uint8Array(N));
    visto.fill(0);
    for (let s = 0; s < N; s++) {
      if (visto[s] || !this.terreno[s] || this.isla[s]) continue;
      const o = this.dueno[s];
      const lista = [s];
      visto[s] = 1;
      let cerca = 0;
      let varios = false;
      for (let a = 0; a < lista.length; a++) {
        const u = lista[a];
        for (let k = 0; k < 4; k++) {
          const v = this._junto(u, k);
          if (v < 0 || !this.terreno[v]) continue;
          const q = this.dueno[v];
          if (q === o) {
            if (!visto[v]) {
              visto[v] = 1;
              lista.push(v);
            }
          } else if (!q || (cerca && cerca !== q)) varios = true;
          else cerca = q;
        }
      }
      if (varios || !cerca || lista.length > (o ? 14 : 22)) continue;
      if (lista.some((t) => this.edificioEn.get(t)?.tipo === 'ayto')) continue;
      for (const t of lista) this._toma(t, cerca);
    }
  }

  _finales() {
    let vivos = 0;
    let lider = null;
    for (let i = 1; i < this.paises.length; i++) {
      const p = this.paises[i];
      if (!p.vivo) continue;
      const hundido = p.sinAyto && p.casillas < p.mejor * R.rendicion && !p.humano;
      if (p.casillas < 6 || hundido) {
        // Se rinde: lo que le queda, a quien lo venció
        const g = this.paises[p.ultimo];
        p.vivo = false;
        p.cayo = this.turno;
        p.banderas = [];
        for (const u of this.tropas) if (u.d === i) { u.muerto = true; this.suceso('muere', { x: u.x, y: u.y, id: i, que: u.tipo, rinde: true }); }
        this.tropas = this.tropas.filter((u) => !u.muerto);
        for (let t = 0; t < N; t++) if (this.dueno[t] === i) this._toma(t, g && g.vivo ? g.id : 0, !(g && g.vivo));
        if (!(g && g.vivo)) for (const e of [...this.edificios]) if (e.dueno === i) this._quita(e);
        for (let j = 1; j < this.paises.length; j++) for (const b of [...this.paises[j].banderas]) if (b.contra === i) this.quitaBandera(this.paises[j], b.n);
        this.suceso('rinde', { id: i, por: g ? g.id : 0 });
        continue;
      }
      vivos++;
      if (!lider || p.casillas > lider.casillas) lider = p;
    }
    const yo = this.paises[this.yo];
    if (lider && (lider.casillas >= this.tierraTotal * R.victoria || vivos === 1)) this._acaba(lider);
    else if (yo.humano && !yo.vivo) this._acaba(this.paises[yo.ultimo] || lider);
  }

  _acaba(p) {
    this.fin = { gana: p.id, turno: this.turno };
    this.suceso('fin', { id: p.id });
  }

  // ------------------------------------------------------------ la IA

  _poder(p) {
    return p.soldados + p.tanques * 4 + p.defensores * 1.6 + 1;
  }

  /** Con quién hace frontera `p`: Map(id → casillas) (0: tierra libre). */
  vecinos(p) {
    const m = new Map();
    for (let t = 0; t < N; t++) {
      if (this.dueno[t] !== p.id) continue;
      for (let k = 0; k < 4; k++) {
        const v = this._junto(t, k);
        if (v < 0 || !this.terreno[v] || this.isla[v] || this.dueno[v] === p.id) continue;
        const o = this.dueno[v];
        const e = m.get(o);
        if (e) {
          e.n++;
          if (this.rnd() < 1 / e.n) e.t = v;
        } else m.set(o, { n: 1, t: v });
      }
    }
    return m;
  }

  _piensa(p) {
    if (this.nivel === 0 && this.rnd() < 0.45) return;
    const ve = this.vecinos(p);
    const libre = ve.get(0);
    const atacado = p.alarmas.size > 0;
    const crecer = p.banderas.find((b) => !b.contra);
    if (libre && libre.n > 5 && !crecer) this.bandera(p, libre.t);
    else if (libre && crecer && this.turno - crecer.puesta > 150) this.bandera(p, libre.t);
    // Guerra: contra el más flojo, si se ve con ventaja
    const guerras = p.banderas.filter((b) => b.contra);
    const yo = this._poder(p);
    const seg = this.turno / TPS;
    if (seg > (this.nivel ? 75 : 130)) {
      let mejor = null;
      let nota = 0;
      for (const [id, e] of ve) {
        if (!id) continue;
        const q = this.paises[id];
        if (q.humano && seg < R.paciencia[this.nivel]) continue;
        const r = yo / this._poder(q) + (q.sinAyto ? 0.5 : 0) + (q.alarmas.size ? 0.35 : 0) - (q.humano && this.nivel === 0 ? 0.3 : 0);
        if (r > nota) {
          nota = r;
          mejor = [id, e.t];
        }
      }
      const corte = (libre && libre.n > 25 ? 1.7 : 1.12) - Math.min(0.25, Math.max(0, seg - 240) / 900);
      if (mejor && nota > corte && !guerras.length) this.bandera(p, mejor[1]);
      for (const b of guerras) if (yo / this._poder(this.paises[b.contra]) < 0.6) this.quitaBandera(p, b.n);
    }
    // En guerra, que no se queden vacías las fábricas: sin sueldo no hay ni oro ni ganas
    p.fuerza = atacado && !guerras.length ? 0.35 : guerras.length ? (p.felicidad < 0.5 ? 0.45 : 0.6) : 0.55;
    // Gastar
    const paz = p.enCasa + p.luchan * 0.3;
    if (atacado && p.oro > TROPAS.defensor.oro * 1.5 && p.defensores < 3 + p.soldados / 7) {
      const a = [...p.alarmas.values()][0];
      const t = this._pegada(p, a.celda);
      if (t >= 0) this.construye(p, 'defensor', this.dueno[a.celda] === p.id ? a.celda : t);
      return;
    }
    if (guerras.length && p.oro > TROPAS.tanque.oro * 1.6 && this.rnd() < 0.3 && !this.construye(p, 'tanque')) return;
    const que = p.empleos < paz * 0.75 ? (this.rnd() < 0.4 ? 'puerto' : 'fabrica') : 'ciudad';
    if (p.oro < this.precio(p, que)) return;
    for (let k = 0; k < 30; k++) {
      const t = this._casillaDe(p, (this.rnd() * N) | 0);
      if (t < 0 || this.terreno[t] === 3) continue;
      if (que !== 'puerto' && k < 20 && [0, 1, 2, 3].some((d) => { const v = this._junto(t, d); return v < 0 || this.dueno[v] !== p.id; })) continue;
      if (!this.construye(p, que, t)) return;
    }
  }
}
