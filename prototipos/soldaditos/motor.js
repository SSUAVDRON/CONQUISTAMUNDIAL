// Las reglas del prototipo de soldaditos, sin pantalla. Va por turnos (10 por
// segundo) y solo usa su propio azar: la misma semilla y las mismas órdenes dan
// siempre la misma partida, como el juego (para poder llevarlo luego a línea).
//
// - Las tropas las crea cada uno (`recluta`): cuestan oro, tardan un poco y ocupan
//   espacio (soldadito 1, guardia 2, tanque 3). El ordenador juega con lo mismo.
// - El espacio lo dan las casitas (salen solas al ganar tierra), las ciudades y el ayuntamiento.
// - Fábricas y puertos dan trabajo: oro y soldaditos contentos.
// - Los guardias llenan los puestos defensivos y guardan su zona con el escudo.
// - Se ataca abriendo frentes: los soldaditos van andando y abren hueco a golpes.
//
// Un turno se puede hacer a trozos (`pasos()`): la pantalla va gastando unos
// milisegundos en cada fotograma y ninguno se atasca.
import { ALTO, ANCHO, casillaDe, FILAS } from './mapa.js';

export const TPS = 10;
export const W = ANCHO;
export const H = ALTO;
export const N = W * H;

/** Todo lo que se puede ajustar, junto. */
export const R = {
  casaCada: 80, // casillas de tierra por casita
  cura: 0.05, // parte de la vida que recupera por segundo quien no está luchando
  victoria: 0.5, // parte de la tierra con la que se gana
  rendicion: 0.5, // sin ayuntamiento y por debajo de esta parte de su mejor momento, se rinde
  frentes: [2, 2, 3, 3, 4, 4], // ataques a la vez, según el nivel del ayuntamiento
  topeNivel: [1, 2, 2, 3, 3, 3], // hasta qué nivel deja subir los edificios
  oroInicial: 100,
  impuesto: 0.06, // oro por segundo de cada soldadito en casa sin trabajo
  sueldo: 0.34, // …y con trabajo
  cosecha: 0.0016, // …y de cada casilla de tierra, para no quedarse nunca a cero
  escudo: 3, // cuánto más cuesta la tierra que guarda un defensor
  radioEscudo: 5,
  muralla: 2.4, // alrededor del ayuntamiento
  tierra: [0, 2.1, 3.2, 5], // golpes de un soldadito para abrir una casilla: llano, colina, montaña
  tierraEnemiga: 1.15, // × si tiene dueño
  sinAyto: 0.65, // …y si ese país ya perdió su ayuntamiento: se viene abajo
  ayuda: [1.7, 1.22, 1.08], // cuánto más deprisa crías, cobras y golpeas tú
  prisa: [360, 240], // desde ese segundo la tierra se abre cada vez más fácil (el doble a los otros tantos): que la partida se cierre
  ritmoIA: [0.48, 0.68, 0.78], // a qué paso crían y cobran los países del ordenador: fácil, normal y difícil
  filo: 0.25, // cada nivel del ayuntamiento, tanto más abren los golpes en la tierra
  paciencia: [240, 150, 90], // segundos que tardan en atreverse con quien juega
  respeto: [0.5, 0.85, 0.95], // lo que se lo piensan antes de atacarte a ti
  tregua: 90, // segundos
  descanso: 45, // entre una tregua y la siguiente con el mismo país
  grande: 0.4, // con esta parte de la tierra, los demás se ponen de acuerdo contra ti
  grandeHasta: 720, // …hasta este segundo: después, que gane quien va delante
};

export const TROPAS = {
  soldado: { nombre: 'Soldadito', espacio: 1, oro: 5, crea: 4, vida: 4, golpe: 1, ritmo: 6, paso: 0.35, tierra: 1 },
  defensor: { nombre: 'Guardia', espacio: 2, oro: 14, crea: 7, vida: 14, golpe: 0.8, ritmo: 8, paso: 0.24, tierra: 0.3 },
  tanque: { nombre: 'Tanque', espacio: 3, oro: 70, crea: 12, vida: 24, golpe: 4, ritmo: 14, paso: 0.2, tierra: 5 },
};

/** `cupo`: el espacio que da (en el puesto, los guardias que caben). `crea`: qué tropas salen de él. `mejora`: lo que cuesta pasar al nivel 2, 3… (× el precio de partida si es edificio). `obra`: segundos. */
export const EDIFICIOS = {
  casa: { nombre: 'Casita', cupo: [1] },
  ayto: { nombre: 'Ayuntamiento', cupo: [6, 7, 9, 11, 13, 16], crea: ['soldado', 'defensor'], sep: 4, oro: 200, mejora: [150, 320, 600, 1000, 1600], obra: 8 },
  ciudad: { nombre: 'Ciudad', cupo: [5, 8, 12], crea: ['soldado', 'defensor'], oro: 60, sube: 1.5, sep: 5, mejora: [90, 190], obra: 5 },
  fabrica: { nombre: 'Fábrica', cupo: [0, 0, 0], crea: ['tanque'], empleos: [6, 10, 15], oro: 70, sube: 1.38, sep: 5, mejora: [100, 210], obra: 5 },
  puerto: { nombre: 'Puerto', cupo: [0, 0, 0], empleos: [5, 9, 13], oro: 55, sube: 1.38, sep: 5, costa: true, mejora: [80, 170], obra: 5 },
  puesto: { nombre: 'Puesto defensivo', cupo: [2, 3, 5], oro: 65, sube: 1.22, sep: 5, mejora: [85, 180], obra: 4 },
};

export const PAISES = [
  { nombre: 'España', iso: 'ES', color: '#c94a3d', en: [-3.8, 40.4] },
  { nombre: 'Francia', iso: 'FR', color: '#3d6fd0', en: [2.6, 47.2] },
  { nombre: 'Italia', iso: 'IT', color: '#3f9a5c', en: [11.4, 43.6] },
  { nombre: 'Alemania', iso: 'DE', color: '#d6a43a', en: [10.2, 51.6] },
  { nombre: 'Polonia', iso: 'PL', color: '#c55f8f', en: [20.4, 52.2] },
  { nombre: 'Rumanía', iso: 'RO', color: '#8560c4', en: [25.4, 45.6] },
  { nombre: 'Ucrania', iso: 'UA', color: '#3fa3b8', en: [31, 49.6] },
  { nombre: 'Grecia', iso: 'GR', color: '#5a87a8', en: [22, 40.6] },
  { nombre: 'Turquía', iso: 'TR', color: '#c8743a', en: [31.6, 39.4] },
  { nombre: 'Lituania', iso: 'LT', color: '#8a9a3c', en: [25.4, 55.6] },
];

const NOMBRE_CON = { ciudad: 'la ciudad', fabrica: 'la fábrica', puerto: 'el puerto', puesto: 'el puesto' };
const MAXP = 16;
const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];
export const LEJOS = 65535;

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

/** Un número fijo por casilla (0…1), que no gasta azar de la partida. */
const suerte = (t, k) => {
  let h = Math.imul(t ^ Math.imul(k, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export class Motor {
  constructor({ semilla = 1, jugador = 0, nivel = 1 } = {}) {
    this.rnd = azar(semilla);
    this.nivel = nivel; // 0 fácil, 1 normal, 2 difícil
    this.ritmoIA = R.ritmoIA[nivel];
    this.ayuda = R.ayuda[nivel];
    this.turno = 0;
    this.fin = null;
    this.terreno = new Uint8Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) this.terreno[y * W + x] = FILAS[y].charCodeAt(x) - 48;
    this.pisable = new Uint8Array(N); // tierra de la masa grande: por donde se anda
    this.isla = new Uint8Array(N); // 1: fuera de la tierra grande (de adorno)
    this._apartaIslas();
    this.dueno = new Uint8Array(N); // 0: de nadie; 1…10: su país
    this.dano = new Float32Array(N);
    this.parte = new Float32Array(N); // 0…1: cuánto lleva abierta la casilla (para pintarla)
    this.agresor = new Uint8Array(N);
    this.desde = new Uint8Array(N); // por qué lado le pegan (0…7)
    this.danadas = new Map(); // casilla → turno del último golpe
    this.tocadas = []; // casillas con golpes nuevos, para la pantalla
    this.cambios = []; // casillas que cambian de dueño, para la pantalla
    this.sucesos = []; // lo que la pantalla anima y suena
    this.edificioEn = new Map();
    this.edificios = [];
    this.tropas = [];
    this.treguas = new Int32Array(MAXP * MAXP); // hasta qué turno
    this.oferta = null; // la tregua que te ofrece un país: { de, hasta }
    this._sig = 1;
    this._cola = new Int32Array(N);
    this._visto = new Uint8Array(N);
    this._hondo = new Uint8Array(N);
    this._cubos = new Map();
    this._encima = new Uint8Array(N);
    this._guerra = new Uint8Array(MAXP * MAXP);
    this._defensores = [];
    this._caminos = new Map();
    this.paises = [null];
    PAISES.forEach((d, i) => this._funda(d, i + 1));
    this.yo = jugador + 1;
    this.paises[this.yo].humano = true;
    this._cuentas();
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
    for (let i = 0; i < N; i++) {
      if (!this.terreno[i]) continue;
      if (id[i] === mayor) this.pisable[i] = 1;
      else this.isla[i] = 1;
    }
  }

  /** Casilla vecina de `t` en la dirección k (−1 si se sale). */
  _junto(t, k) {
    const x = (t % W) + DX[k];
    const y = ((t / W) | 0) + DY[k];
    return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x;
  }

  esTierra(t) {
    return t >= 0 && this.pisable[t] === 1;
  }

  _funda(d, id) {
    const p = {
      id,
      nombre: d.nombre,
      iso: d.iso,
      color: d.color,
      vivo: true,
      humano: false,
      estilo: (this.rnd() * 3) | 0, // 0 industria, 1 población, 2 fortaleza
      casillas: 0,
      mejor: 0,
      casas: 0,
      oro: R.oroInicial,
      ganaba: 0,
      felicidad: 0.5,
      fuerza: 0.5,
      banderas: [],
      ayto: null,
      sinAyto: 0,
      ultimo: 0, // quién le quitó la última casilla
      alarmas: new Map(), // país que ataca → { celda, turno }
      bajas: 0,
      matados: 0,
      gente: [],
      soldados: 0,
      defensores: 0,
      tanques: 0,
      cupo: 0,
      cola: [], // tropas pedidas que aún no han empezado
      frente: 0,
      enCasa: 0,
      trabajan: 0,
      luchan: 0,
      empleos: 0,
      sumaX: 0,
      sumaY: 0,
      campoDefensa: null,
      defiende: false,
    };
    this.paises.push(p);
    const [cx, cy] = casillaDe(...d.en);
    let base = cy * W + cx;
    for (let r = 1; r < 9 && !this.esTierra(base); r++) for (let k = 0; k < 8; k++) {
      const v = (cy + DY[k] * r) * W + cx + DX[k] * r;
      if (this.esTierra(v)) {
        base = v;
        break;
      }
    }
    const bx = this.x(base);
    const by = this.y(base);
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) if (dx * dx + dy * dy <= 34) {
      const t = (by + dy) * W + bx + dx;
      if (this.esTierra(t) && !this.dueno[t]) this._toma(t, id, true);
    }
    p.ayto = this._pon('ayto', base, id);
    for (let k = 0; k < 5; k++) this._nace(p.ayto, 'soldado', true);
  }

  // ------------------------------------------------------------ tierra

  _toma(t, id, callado = false) {
    const antes = this.dueno[t];
    if (antes === id) return;
    this.dueno[t] = id;
    this.dano[t] = 0;
    this.parte[t] = 0;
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
    if (!p) return this._quita(e);
    this._desaloja(e);
    if (e.tipo === 'casa') antes.casas--;
    if (e.tipo === 'ayto') {
      // Cae una vez: paga una vez y no vuelve
      this._quita(e);
      antes.ayto = null;
      antes.sinAyto = this.turno;
      const botin = Math.round(antes.oro * 0.5 + 80);
      antes.oro *= 0.5;
      p.oro += botin;
      this.suceso('cae', { t: e.t, id, antes: antes.id, botin });
      return;
    }
    e.dueno = id;
    e.obra = 0;
    if (!e.lista) {
      // A medio hacer: se pierde
      this._quita(e);
      return;
    }
    if (e.nivel > 1) e.nivel--;
    e.nace = this.turno;
    if (e.tipo === 'casa') p.casas++;
    this.suceso('captura', { t: e.t, id, antes: antes.id, que: e.tipo });
  }

  /** Quien vivía o trabajaba en `e` se queda sin sitio. */
  _desaloja(e) {
    if (e.crea) {
      // Lo que se estaba creando vuelve a la cola
      this.paises[e.dueno].cola.unshift(e.crea);
      e.crea = '';
    }
    for (const u of this.tropas) {
      if (u.casa === e) u.casa = null;
      if (u.trabajo === e) this._aCasa(u);
    }
    e.vivos = 0;
    e.trabajan = 0;
  }

  _quita(e) {
    this.edificios = this.edificios.filter((x) => x !== e);
    this.edificioEn.delete(e.t);
    this._caminos.delete(e);
    e.fuera = true;
  }

  _pon(tipo, t, id, obra = 0) {
    const e = {
      n: this._sig++, tipo, t, x: this.x(t) + 0.5, y: this.y(t) + 0.5, dueno: id, nivel: 1, vivos: 0, trabajan: 0, crea: '', falta: 0,
      lista: !obra, obra, obraTotal: obra, nace: this.turno,
    };
    this.edificios.push(e);
    this.edificioEn.set(t, e);
    if (tipo === 'casa') this.paises[id].casas++;
    return e;
  }

  /** ¿Hay otro edificio a menos de `d` casillas? (las casitas estorban menos) */
  _cerca(t, d, conCasas = true) {
    const x = this.x(t) + 0.5;
    const y = this.y(t) + 0.5;
    for (const e of this.edificios) {
      if (e.tipo === 'casa' && !conCasas) continue;
      const s = e.tipo === 'casa' ? 2.2 : Math.max(d, 3.6);
      const dx = e.x - x;
      const dy = e.y - y;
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
    // (y a quien se quedó sin casa se le busca otra)
    let sin = 4;
    for (const u of p.gente) {
      if (sin <= 0) break;
      if (u.casa || u.tipo !== 'soldado' || u.muerto || u.est !== 'casa') continue;
      sin--;
      u.casa = this._hogar(p, u.x, u.y);
      if (u.casa) u.casa.vivos++;
    }
    if (p.casas >= Math.floor(p.casillas / R.casaCada)) return;
    let mejor = -1;
    let nota = 3;
    for (let k = 0; k < 24; k++) {
      const base = this._casillaDe(p, (this.rnd() * N) | 0);
      if (base < 0 || this.terreno[base] === 3 || this.edificioEn.has(base)) continue;
      let suyas = 0;
      for (let j = 0; j < 8; j++) {
        const v = this._junto(base, j);
        if (v >= 0 && this.dueno[v] === p.id) suyas++;
      }
      if (suyas <= nota || this._cerca(base, 3)) continue;
      nota = suyas;
      mejor = base;
      if (suyas === 8) break;
    }
    if (mejor >= 0) {
      this._pon('casa', mejor, p.id);
      this.suceso('casita', { t: mejor, id: p.id });
    }
  }

  /** Una casilla de `p`, probando desde `t` a saltos. */
  _casillaDe(p, t) {
    for (let i = 0; i < 300; i++) {
      const v = (t + i * 7919) % N;
      if (this.dueno[v] === p.id) return v;
    }
    return -1;
  }

  // ------------------------------------------------------------ edificios

  cuantos(p, tipo) {
    let n = 0;
    for (const e of this.edificios) if (e.dueno === p.id && e.tipo === tipo) n++;
    return n;
  }

  precio(p, tipo) {
    if (TROPAS[tipo]) return TROPAS[tipo].oro;
    const d = EDIFICIOS[tipo];
    return Math.round(d.oro * (d.sube || 1) ** (d.sube ? this.cuantos(p, tipo) : 0));
  }

  nivelAyto(p) {
    return p.ayto ? p.ayto.nivel : 1;
  }

  frentes(p) {
    return R.frentes[this.nivelAyto(p) - 1];
  }

  /** ¿Puede tenerlo ya? (sin mirar el oro ni el sitio). '' o por qué no. */
  bloqueo(p, tipo) {
    if (tipo === 'ayto') return p.ayto ? 'Ya tienes ayuntamiento' : '';
    if (!TROPAS[tipo]) return '';
    if (tipo === 'tanque' && this.nivelAyto(p) < 2) return 'Con el ayuntamiento a nivel 2';
    if (this.edificios.some((e) => e.dueno === p.id && e.lista && EDIFICIOS[e.tipo].crea?.includes(tipo))) return '';
    return tipo === 'tanque' ? 'Primero haz una fábrica' : 'Necesitas un ayuntamiento o una ciudad';
  }

  puede(p, tipo, t) {
    if (!p.vivo || this.fin) return 'La partida ha terminado';
    const no = this.bloqueo(p, tipo);
    if (no) return no;
    const oro = this.precio(p, tipo);
    if (p.oro < oro) return `Te faltan ${Math.ceil(oro - p.oro)} de oro`;
    return this.sitio(p, tipo, t);
  }

  /** ¿Vale la casilla `t` para ese edificio? '' o por qué no. */
  sitio(p, tipo, t) {
    if (t == null || t < 0 || this.dueno[t] !== p.id) return 'Tiene que ser dentro de tu país';
    const d = EDIFICIOS[tipo];
    if (d.costa && !this.esCosta(t)) return 'El puerto va en la orilla del mar';
    if (this._cerca(t, d.sep, false)) return 'Demasiado cerca de otro edificio';
    return '';
  }

  construye(p, tipo, t) {
    const no = this.puede(p, tipo, t);
    if (no) return no;
    p.oro -= this.precio(p, tipo);
    // Las casitas que estorban se apartan
    for (const e of [...this.edificios]) if (e.tipo === 'casa' && Math.abs(e.x - 0.5 - this.x(t)) < 2.5 && Math.abs(e.y - 0.5 - this.y(t)) < 2.5) {
      this._desaloja(e);
      this.paises[e.dueno].casas--;
      this._quita(e);
    }
    const e = this._pon(tipo, t, p.id, EDIFICIOS[tipo].obra);
    if (tipo === 'ayto') p.ayto = e;
    this.suceso('obra', { t, id: p.id, que: tipo });
    return '';
  }

  /** Lo que cuesta subir `e` de nivel (0 si ya no sube más). */
  precioMejora(e) {
    return EDIFICIOS[e.tipo].mejora?.[e.nivel - 1] || 0;
  }

  /** '' si se puede mejorar ya; si no, por qué. */
  puedeMejorar(p, e) {
    if (!p.vivo || this.fin) return 'La partida ha terminado';
    if (!e || e.fuera || e.dueno !== p.id) return 'Ese edificio ya no es tuyo';
    const oro = this.precioMejora(e);
    if (!oro) return 'Está al máximo';
    if (e.obra) return 'Está en obras';
    if (e.tipo !== 'ayto' && e.nivel >= R.topeNivel[this.nivelAyto(p) - 1]) return `Antes, el ayuntamiento a nivel ${e.nivel === 1 ? 2 : 4}`;
    if (p.oro < oro) return `Te faltan ${Math.ceil(oro - p.oro)} de oro`;
    return '';
  }

  mejora(p, e) {
    const no = this.puedeMejorar(p, e);
    if (no) return no;
    p.oro -= this.precioMejora(e);
    e.obra = e.obraTotal = EDIFICIOS[e.tipo].obra * (1 + 0.5 * e.nivel);
    this.suceso('mejora', { t: e.t, id: p.id, que: e.tipo });
    return '';
  }

  /** Cuántas casillas hay hasta la tierra de otro, en cada casilla de `p` (con tope). */
  _honduras(p) {
    const c = this._hondo;
    c.fill(0);
    const cola = this._cola;
    let b = 0;
    for (let t = 0; t < N; t++) {
      if (this.dueno[t] !== p.id) continue;
      for (let k = 0; k < 4; k++) {
        const v = this._junto(t, k);
        if (v >= 0 && this.pisable[v] && this.dueno[v] !== p.id) {
          c[t] = 1;
          cola[b++] = t;
          break;
        }
      }
    }
    for (let a = 0; a < b; a++) {
      const u = cola[a];
      if (c[u] > 40) break;
      for (let k = 0; k < 4; k++) {
        const v = this._junto(u, k);
        if (v < 0 || this.dueno[v] !== p.id || c[v]) continue;
        c[v] = c[u] + 1;
        cola[b++] = v;
      }
    }
    return c;
  }

  /** El mejor sitio de `p` para un edificio (−1 si no cabe). No gasta azar: lo usan la IA y los consejos. */
  mejorSitio(p, tipo) {
    const hondo = this._honduras(p);
    const amenaza = tipo === 'puesto' ? this._amenaza(p) : null;
    const salto = Math.max(1, Math.floor(p.casillas / 500));
    let i = 0;
    let mejor = -1;
    let nota = -1e9;
    for (let t = 0; t < N; t++) {
      if (this.dueno[t] !== p.id) continue;
      if (tipo === 'puerto' ? !this.esCosta(t) : i++ % salto) continue;
      const h = hondo[t] || 40; // (0: sin vecinos por tierra)
      let n = suerte(t, 7) * 2;
      if (tipo === 'puesto') {
        if (h < 3 || h > 7) continue;
        n -= Math.abs(h - 4);
        if (amenaza) n -= Math.hypot(this.x(t) - this.x(amenaza), this.y(t) - this.y(amenaza)) * 0.35;
      } else {
        n += Math.min(h, 9) - (this.terreno[t] - 1) * 1.5;
        if (p.ayto) n -= Math.hypot(this.x(t) + 0.5 - p.ayto.x, this.y(t) + 0.5 - p.ayto.y) * 0.12;
      }
      if (n <= nota || this.sitio(p, tipo, t)) continue;
      nota = n;
      mejor = t;
    }
    return mejor;
  }

  /** Dónde hace más falta defenderse: donde le pegan o junto al vecino más fuerte. */
  _amenaza(p) {
    for (const [, a] of p.alarmas) return a.celda;
    let mejor = null;
    let nota = 0;
    for (const [id, v] of this.vecinos(p)) {
      if (!id || this.enTregua(p.id, id)) continue;
      const n = this.poder(this.paises[id]);
      if (n > nota) {
        nota = n;
        mejor = v.t;
      }
    }
    return mejor;
  }

  // ------------------------------------------------------------ treguas

  enTregua(a, b) {
    return this.treguas[a * MAXP + b] > this.turno;
  }

  /** Segundos de tregua que quedan (0 si no hay). */
  quedaTregua(a, b) {
    return Math.max(0, Math.ceil((this.treguas[a * MAXP + b] - this.turno) / TPS));
  }

  _pactan(a, b) {
    const hasta = this.turno + R.tregua * TPS;
    this.treguas[a.id * MAXP + b.id] = this.treguas[b.id * MAXP + a.id] = hasta;
    for (const [p, q] of [[a, b], [b, a]]) {
      const f = p.banderas.find((x) => x.contra === q.id);
      if (f) this.quitaBandera(p, f.n);
      p.alarmas.delete(q.id);
    }
    if (this.oferta && (this.oferta.de === a.id || this.oferta.de === b.id)) this.oferta = null;
    this.suceso('tregua', { a: a.id, b: b.id });
  }

  /** `p` le propone una tregua a `q`. '' si acepta; si no, por qué. */
  propone(p, q) {
    if (!p.vivo || !q.vivo || this.fin) return 'La partida ha terminado';
    if (this.enTregua(p.id, q.id)) return 'Ya estáis en tregua';
    const falta = this.treguas[p.id * MAXP + q.id] + R.descanso * TPS - this.turno;
    if (this.treguas[p.id * MAXP + q.id] && falta > 0) return `Aún no: prueba dentro de ${Math.ceil(falta / TPS)} s`;
    const ofrece = this.oferta?.de === q.id;
    if (!ofrece) {
      const r = this.poder(p) / this.poder(q);
      const liado = q.alarmas.size + q.banderas.filter((b) => b.contra).length;
      if (r < 0.6 && liado < 2) return `${q.nombre} no quiere: te ve débil`;
      if (p.casillas > this.tierraTotal * R.grande) return `${q.nombre} no se fía: eres demasiado grande`;
    }
    this._pactan(p, q);
    return '';
  }

  // ------------------------------------------------------------ tropas

  /** El espacio que ocupan las tropas de `p`, también las que se están creando. */
  usado(p) {
    let n = 0;
    for (const u of this.tropas) if (u.d === p.id && !u.muerto) n += TROPAS[u.tipo].espacio;
    for (const t of p.cola) n += TROPAS[t].espacio;
    for (const e of this.edificios) if (e.crea && e.dueno === p.id) n += TROPAS[e.crea].espacio;
    return n;
  }

  /** Cuántos `tipo` tiene pedidos `p` y cómo va el primero (0…1). */
  pedidos(p, tipo) {
    let n = 0;
    let va = 0;
    for (const t of p.cola) if (t === tipo) n++;
    for (const e of this.edificios) if (e.crea === tipo && e.dueno === p.id) {
      n++;
      va = Math.max(va, 1 - e.falta / TROPAS[tipo].crea);
    }
    return { n, va };
  }

  /** Cuántas tropas de un tipo caben todavía. */
  cabe(p, tipo) {
    return Math.floor((p.cupo - this.usado(p)) / TROPAS[tipo].espacio);
  }

  /** `p` pide `n` tropas de un tipo (o las que quepan y pueda pagar). '' o por qué no. */
  recluta(p, tipo, n = 1) {
    if (!p.vivo || this.fin) return 'La partida ha terminado';
    const no = this.bloqueo(p, tipo);
    if (no) return no;
    const T = TROPAS[tipo];
    const caben = this.cabe(p, tipo);
    if (caben < 1) return 'No queda espacio: haz ciudades o gana tierra';
    const paga = Math.floor(p.oro / T.oro);
    if (paga < 1) return `Te faltan ${Math.ceil(T.oro - p.oro)} de oro`;
    const k = Math.min(n, caben, paga);
    p.oro -= k * T.oro;
    for (let i = 0; i < k; i++) p.cola.push(tipo);
    this.suceso('recluta', { id: p.id, que: tipo, n: k });
    return '';
  }

  /** La casa con sitio más cercana (null si están todas llenas). */
  _hogar(p, x, y) {
    let mejor = null;
    let nota = 1e9;
    for (const e of this.edificios) {
      if (e.dueno !== p.id || !e.lista || e.tipo === 'puesto' || e.vivos >= EDIFICIOS[e.tipo].cupo[e.nivel - 1]) continue;
      const d = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y);
      if (d < nota) {
        nota = d;
        mejor = e;
      }
    }
    return mejor;
  }

  _tropa(p, tipo, x, y, casa) {
    const u = {
      n: this._sig++, d: p.id, tipo, x, y, vida: TROPAS[tipo].vida, casa, est: tipo === 'defensor' ? 'guardia' : 'casa', bandera: null, trabajo: null,
      obj: -1, puesto: -1, espera: 0, golpeo: -99, dolio: -99, anda: -99, nace: this.turno, vago: -1, vx: 0, vy: 0, atasco: 0, muerto: false,
      // Lo que va usando la pantalla: de dónde a dónde va en este turno, hacia dónde mira…
      x0: x, y0: y, x1: x, y1: y, mira: 1, gx: 0, gy: 0, gira: 1, fase: (this._sig * 0.37) % 1, pega: -1e9, duele: -1e9, entra: -1e9, dx: 0, dy: 0,
    };
    this.tropas.push(u);
    p.gente.push(u);
    return u;
  }

  _nace(e, tipo, callado) {
    const p = this.paises[e.dueno];
    const casa = tipo === 'soldado' ? this._hogar(p, e.x, e.y) : null;
    if (casa) casa.vivos++;
    const u = this._tropa(p, tipo, e.x, e.y + 0.6, casa);
    if (!callado) this.suceso('nace', { t: e.t, id: e.dueno, u });
    return u;
  }

  _muere(u, por) {
    if (u.muerto) return;
    u.muerto = true;
    if (u.casa) u.casa.vivos--;
    this._suelta(u);
    this.paises[u.d].bajas++;
    if (por) this.paises[por].matados++;
    this.suceso('muere', { u, id: u.d });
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

  // ------------------------------------------------------------ frentes

  /** Distancias desde `metas` andando por tierra propia y de `contra`. */
  _campo(p, contra, metas, campo) {
    const c = campo || new Uint16Array(N);
    c.fill(LEJOS);
    const { _cola: cola, pisable, dueno } = this;
    const yo = p.id;
    let b = 0;
    for (const m of metas) {
      c[m] = 0;
      cola[b++] = m;
    }
    for (let a = 0; a < b; a++) {
      const u = cola[a];
      const x = u % W;
      const d = c[u] + 1;
      for (let k = 0; k < 4; k++) {
        let v;
        if (k === 0) {
          if (x + 1 >= W) continue;
          v = u + 1;
        } else if (k === 1) {
          if (!x) continue;
          v = u - 1;
        } else if (k === 2) {
          v = u + W;
          if (v >= N) continue;
        } else {
          v = u - W;
          if (v < 0) continue;
        }
        if (c[v] !== LEJOS || !pisable[v]) continue;
        const o = dueno[v];
        if (o !== yo && o !== contra) continue;
        c[v] = d;
        cola[b++] = v;
      }
    }
    return c;
  }

  /** La casilla de `contra` más cercana a `desde` (−1 si ninguna). */
  _siguiente(contra, desde) {
    const x0 = this.x(desde);
    const y0 = this.y(desde);
    let mejor = -1;
    let nota = 1e9;
    for (let t = 0; t < N; t++) {
      if (this.dueno[t] !== contra || !this.pisable[t]) continue;
      const dx = (t % W) - x0;
      const dy = ((t / W) | 0) - y0;
      const d = dx * dx + dy * dy;
      if (d >= nota) continue;
      nota = d;
      mejor = t;
    }
    return mejor;
  }

  /** Abre un frente hacia `t` (o lo mueve). Devuelve '' o por qué no. */
  bandera(p, t) {
    if (!p.vivo || this.fin) return 'La partida ha terminado';
    if (!this.esTierra(t)) return t >= 0 && this.isla[t] ? 'A las islas no se llega andando' : 'Ahí hay mar';
    const contra = this.dueno[t];
    if (contra === p.id) return 'Esa tierra ya es tuya';
    if (contra && this.enTregua(p.id, contra)) return `En tregua con ${this.paises[contra].nombre} ${this.quedaTregua(p.id, contra)} s más`;
    const vieja = p.banderas.find((b) => b.contra === contra);
    if (!vieja && p.banderas.length >= this.frentes(p)) return `Ya tienes ${p.banderas.length} frentes abiertos: retira uno`;
    const campo = this._campo(p, contra, [t], vieja?.campo);
    if (!this._llega(p, campo)) {
      if (vieja) this._campo(p, contra, [vieja.t], vieja.campo);
      return contra ? `No tienes frontera con ${this.paises[contra].nombre}` : 'No hay camino hasta ahí sin pasar por otro país';
    }
    if (vieja) {
      vieja.t = t;
      vieja.puesta = this.turno;
    } else p.banderas.push({ n: this._sig++, t, contra, campo, peso: 1, cuantos: 0, puesta: this.turno, ganadas: 0, sinPaso: 0 });
    this.suceso('bandera', { t, id: p.id, contra });
    return '';
  }

  _llega(p, campo) {
    for (const e of this.edificios) if (e.dueno === p.id && campo[e.t] !== LEJOS) return true;
    for (const u of p.gente) if (campo[this._celda(u)] !== LEJOS) return true;
    return false;
  }

  /** Más o menos gente a ese frente (1…3 partes). */
  refuerza(p, n, peso) {
    const b = p.banderas.find((x) => x.n === n);
    if (b) b.peso = Math.max(1, Math.min(3, peso));
  }

  quitaBandera(p, n) {
    const b = p.banderas.find((x) => x.n === n);
    if (!b) return;
    p.banderas = p.banderas.filter((x) => x !== b);
    for (const u of p.gente) if (u.bandera === b) this._aCasa(u);
  }

  _repasaBanderas(p) {
    for (const b of [...p.banderas]) {
      if (this.dueno[b.t] !== b.contra) {
        const t = this._siguiente(b.contra, b.t);
        if (t < 0) {
          this.suceso('hecho', { id: p.id, contra: b.contra });
          this.quitaBandera(p, b.n);
          continue;
        }
        b.t = t;
      }
      this._campo(p, b.contra, [b.t], b.campo);
      if (this._llega(p, b.campo)) {
        b.sinPaso = 0;
        continue;
      }
      // Otro se ha metido en medio: se busca otra entrada o se deja
      if (++b.sinPaso <= 3) continue;
      b.sinPaso = 0;
      const v = this.vecinos(p).get(b.contra);
      if (v) b.t = v.t;
      else {
        this.suceso('sinpaso', { id: p.id, contra: b.contra });
        this.quitaBandera(p, b.n);
      }
    }
  }

  /** Reparte a la gente entre los frentes, según la fuerza elegida y el peso de cada uno. */
  _reparte(p) {
    if (!p.banderas.length) return;
    let pesos = 0;
    for (const b of p.banderas) {
      b.cuantos = 0;
      pesos += b.peso;
    }
    let moviles = 0;
    let guerra = 0;
    for (const u of p.gente) {
      if (u.muerto || u.tipo === 'defensor') continue;
      if (u.tipo === 'soldado') moviles++;
      if (u.est !== 'guerra' || !u.bandera) continue;
      if (u.tipo === 'soldado') {
        u.bandera.cuantos++;
        guerra++;
      }
    }
    const quiere = Math.max(1, Math.round(moviles * p.fuerza));
    const mandar = (u, b) => {
      this._suelta(u);
      u.est = 'guerra';
      u.bandera = b;
      u.atasco = 0;
      if (u.tipo === 'soldado') b.cuantos++;
    };
    for (const u of p.gente) {
      if (u.tipo !== 'tanque' || u.est === 'guerra' || u.muerto) continue;
      const b = p.banderas.reduce((a, c) => ((c.contra ? 1 : 0) > (a.contra ? 1 : 0) ? c : a));
      if (b.campo[this._celda(u)] !== LEJOS) mandar(u, b);
    }
    for (const b of p.banderas) {
      const cada = Math.ceil((quiere * b.peso) / pesos);
      let faltan = Math.min(cada - b.cuantos, quiere - guerra);
      if (faltan > 0) {
        const libres = [];
        for (const u of p.gente) {
          if (u.muerto || u.tipo !== 'soldado' || (u.est !== 'casa' && u.est !== 'trabajo')) continue;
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
        // Con otro frente falto de gente, los que sobran aquí van a él (de cuatro en cuatro)
        const otra = p.banderas.find((c) => c !== b && c.cuantos < Math.ceil((quiere * c.peso) / pesos) - 1);
        if (otra) {
          let van = Math.min(4, sobran);
          for (const u of p.gente) {
            if (van <= 0) break;
            if (u.bandera !== b || u.tipo !== 'soldado' || otra.campo[this._celda(u)] === LEJOS) continue;
            mandar(u, otra);
            b.cuantos--;
            sobran--;
            van--;
          }
        }
        for (const u of p.gente) {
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
      if (p.defiende) {
        p.defiende = false;
        for (const u of p.gente) if (u.est === 'defensa') this._aCasa(u);
      }
      return;
    }
    const metas = [];
    let atacan = 0;
    for (const [de, a] of p.alarmas) {
      let t = a.celda;
      if (this.dueno[t] !== p.id) t = this._pegada(p, t);
      if (t >= 0) metas.push(t);
      for (const u of this.paises[de].gente) if (u.est === 'guerra' && u.bandera && u.bandera.contra === p.id) atacan += u.tipo === 'tanque' ? 3 : 1;
    }
    if (!metas.length) return;
    p.campoDefensa = this._campo(p, p.id, metas, p.campoDefensa);
    p.defiende = true;
    let ya = 0;
    const libres = [];
    for (const u of p.gente) {
      if (u.muerto || u.tipo === 'tanque') continue;
      if (u.tipo === 'defensor') {
        // Los guardias sin puesto acuden siempre
        if (!u.casa && u.est === 'guardia' && p.campoDefensa[this._celda(u)] < 120) u.est = 'defensa';
        continue;
      }
      if (u.est === 'defensa') ya++;
      else if (u.est === 'casa' || u.est === 'trabajo') {
        const d = p.campoDefensa[this._celda(u)];
        if (d < 80) libres.push([d, u.n, u]);
      }
    }
    libres.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    // La mitad de los que trabajan se queda en su puesto: si no, el país se arruina
    let deFabrica = p.trabajan >> 1;
    for (const [, , u] of libres) {
      if (ya >= atacan + 1) break;
      if (u.est === 'trabajo' && deFabrica-- <= 0) continue;
      ya++;
      this._suelta(u);
      u.est = 'defensa';
    }
  }

  /** Cada puesto coloca a sus defensores entre él y la frontera más cercana. */
  _puestos(p) {
    // Quien no tiene puesto va al hueco más cercano; si no hay, se queda junto al ayuntamiento
    let sueltos = 0;
    for (const u of p.gente) {
      if (u.tipo !== 'defensor' || u.muerto || u.casa || u.est !== 'guardia') continue;
      let mejor = null;
      let nota = 1e9;
      for (const e of this.edificios) {
        if (e.dueno !== p.id || e.tipo !== 'puesto' || !e.lista || e.vivos >= EDIFICIOS.puesto.cupo[e.nivel - 1]) continue;
        const d = (e.x - u.x) * (e.x - u.x) + (e.y - u.y) * (e.y - u.y);
        if (d < nota) {
          nota = d;
          mejor = e;
        }
      }
      if (mejor) {
        u.casa = mejor;
        mejor.vivos++;
        u.puesto = mejor.t;
      } else if (p.ayto) {
        const a = sueltos++ * 0.8 + 0.6;
        const r = 2.4 + (sueltos >> 3) * 1.2;
        const t = Math.floor(p.ayto.y + Math.sin(a) * r) * W + Math.floor(p.ayto.x + Math.cos(a) * r * 1.3);
        u.puesto = t >= 0 && t < N && this.dueno[t] === p.id ? t : p.ayto.t;
      }
    }
    for (const e of this.edificios) {
      if (e.dueno !== p.id || e.tipo !== 'puesto' || !e.lista) continue;
      let mejor = -1;
      let nota = 200;
      for (let dy = -13; dy <= 13; dy++) for (let dx = -13; dx <= 13; dx++) {
        const X = this.x(e.t) + dx;
        const Y = this.y(e.t) + dy;
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const o = this.dueno[Y * W + X];
        if (!o || o === p.id) continue;
        const d = dx * dx + dy * dy - (p.alarmas.has(o) ? 60 : 0);
        if (d < nota) {
          nota = d;
          mejor = Y * W + X;
        }
      }
      const dx = mejor < 0 ? 0 : this.x(mejor) + 0.5 - e.x;
      const dy = mejor < 0 ? 1 : this.y(mejor) + 0.5 - e.y;
      const l = Math.hypot(dx, dy) || 1;
      const avance = Math.min(4, Math.max(1.6, l - 2));
      let i = 0;
      const n = EDIFICIOS.puesto.cupo[e.nivel - 1];
      for (const u of p.gente) {
        if (u.casa !== e || u.muerto) continue;
        const lado = (i++ - (n - 1) / 2) * 1.5;
        const x = Math.floor(e.x + (dx / l) * avance - (dy / l) * lado);
        const y = Math.floor(e.y + (dy / l) * avance + (dx / l) * lado);
        const t = y * W + x;
        u.puesto = x >= 0 && y >= 0 && x < W && y < H && this.dueno[t] === p.id ? t : e.t;
      }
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

  _empleos(e) {
    return e.lista ? EDIFICIOS[e.tipo].empleos?.[e.nivel - 1] || 0 : 0;
  }

  _trabaja(p) {
    const huecos = this.edificios.filter((e) => e.dueno === p.id && e.trabajan < this._empleos(e));
    if (!huecos.length) return;
    for (const u of p.gente) {
      if (u.muerto || u.est !== 'casa' || u.tipo !== 'soldado') continue;
      let mejor = null;
      let nota = 1e9;
      for (const e of huecos) {
        if (e.trabajan >= this._empleos(e)) continue;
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

  _libre(u, x, y, aqui) {
    const t = (y | 0) * W + (x | 0);
    return this.pisable[t] === 1 && (this.dueno[t] === u.d || t === aqui);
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
    if (Math.abs(dx) > 0.12) u.mira = dx > 0 ? 1 : -1;
    const aqui = this._celda(u);
    if (this._libre(u, nx, ny, aqui)) {
      u.x = nx;
      u.y = ny;
    } else if (Math.abs(dx) > 0.05 && this._libre(u, nx, u.y, aqui)) u.x = nx;
    else if (Math.abs(dy) > 0.05 && this._libre(u, u.x, ny, aqui)) u.y = ny;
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

  /** Cuánto aguanta una casilla los golpes. */
  dureza(t) {
    const o = this.dueno[t];
    let v = R.tierra[this.terreno[t]];
    if (!o) return v;
    const prisa = 1 + Math.max(0, this.turno / TPS - R.prisa[0]) / R.prisa[1];
    v *= R.tierraEnemiga / prisa;
    const p = this.paises[o];
    if (!p.ayto) v *= R.sinAyto;
    else {
      const dx = p.ayto.x - 0.5 - this.x(t);
      const dy = p.ayto.y - 0.5 - this.y(t);
      if (dx * dx + dy * dy < 16 + p.ayto.nivel * 5) v *= R.muralla;
    }
    if (this._escudo(t, o)) v *= 1 + (R.escudo - 1) / prisa;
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
    if (this.agresor[t] !== u.d || !this.parte[t]) {
      this.agresor[t] = u.d;
      const dx = u.x - this.x(t) - 0.5;
      const dy = u.y - this.y(t) - 0.5;
      this.desde[t] = (Math.round((Math.atan2(dy, dx) / Math.PI) * 4) + 8) & 7;
    }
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
    const aguanta = this.dureza(t);
    if (this.dano[t] >= aguanta) {
      if (u.bandera) u.bandera.ganadas++;
      this._toma(t, u.d);
      return true;
    }
    this.parte[t] = this.dano[t] / aguanta;
    this.tocadas.push(t);
    return false;
  }

  /** El enemigo más cercano a `u` a menos de `r` casillas. */
  _enemigo(u, r) {
    const cx = u.x >> 2;
    const cy = u.y >> 2;
    const n = Math.ceil(r / 4);
    let mejor = null;
    let nota = r * r;
    const guerra = u.d * MAXP;
    for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) {
      const l = this._cubos.get((cy + dy) * 256 + cx + dx);
      if (!l) continue;
      for (const v of l) {
        if (v.d === u.d || v.muerto || !this._guerra[guerra + v.d]) continue;
        const d = (v.x - u.x) * (v.x - u.x) + (v.y - u.y) * (v.y - u.y);
        if (d < nota) {
          nota = d;
          mejor = v;
        }
      }
    }
    return mejor;
  }

  _hiere(v, f, por) {
    v.vida -= f;
    v.dolio = this.turno;
    if (v.vida <= 0) this._muere(v, por);
  }

  _pega(u, v) {
    const T = TROPAS[u.tipo];
    const p = this.paises[u.d];
    let f = T.golpe * (0.85 + 0.3 * p.felicidad) * (this.nivelAyto(p) >= 5 ? 1.15 : 1) * (p.humano ? this.ayuda : 1);
    if (v.tipo === 'defensor' && u.tipo === 'soldado') f *= 0.6;
    if (v.tipo === 'tanque') f *= u.tipo === 'soldado' ? 0.7 : 1.2;
    u.espera = T.ritmo;
    u.golpeo = this.turno;
    u.gx = v.x;
    u.gy = v.y;
    if (Math.abs(v.x - u.x) > 0.05) u.mira = v.x > u.x ? 1 : -1;
    this.suceso(u.tipo === 'tanque' ? 'disparo' : 'choque', { u, v, x: v.x, y: v.y, id: u.d });
    this._hiere(v, f, u.d);
    // El cañonazo alcanza a los de alrededor
    if (u.tipo === 'tanque') for (const w of this.paises[v.d].gente) {
      if (w === v || w.muerto) continue;
      if ((w.x - v.x) * (w.x - v.x) + (w.y - v.y) * (w.y - v.y) <= 2.2) this._hiere(w, f * 0.45, u.d);
    }
  }

  /** La casilla que ataca `u`: cerca, hacia la bandera y con poca gente ya encima. */
  _busca(u, b) {
    const cx = u.x | 0;
    const cy = u.y | 0;
    const r = 6;
    const { dueno, pisable } = this;
    const yo = u.d;
    let mejor = -1;
    let nota = 1e9;
    for (let dy = -r; dy <= r; dy++) {
      const y = cy + dy;
      if (y < 0 || y >= H) continue;
      for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx;
        if (x < 0 || x >= W) continue;
        const t = y * W + x;
        if (dueno[t] !== b.contra || !pisable[t] || b.campo[t] === LEJOS) continue;
        let mias = 0;
        if (x + 1 < W && dueno[t + 1] === yo) mias++;
        if (x && dueno[t - 1] === yo) mias++;
        if (y + 1 < H && dueno[t + W] === yo) mias++;
        if (y && dueno[t - W] === yo) mias++;
        if (!mias) continue;
        const n = Math.sqrt(dx * dx + dy * dy) * 1.1 + b.campo[t] * 0.45 + this._encima[t] * 2.6 + this.terreno[t] * 0.8 - mias * 1.6 + this.rnd() * 2.2;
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
      if (v < 0 || this.dueno[v] !== u.d || !this.pisable[v]) continue;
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

  /** Le han quitado el suelo de debajo: lo recupera a golpes. */
  _recupera(u, aqui) {
    if (u.espera > 0) return;
    u.espera = TROPAS[u.tipo].ritmo;
    u.golpeo = this.turno;
    u.gx = (aqui % W) + 0.5;
    u.gy = ((aqui / W) | 0) + 0.9;
    this.suceso('golpe', { t: aqui, id: u.d, u });
    this._golpeaTierra(u, aqui, TROPAS[u.tipo].tierra);
  }

  _lucha(u) {
    const b = u.bandera;
    if (!b || !this.paises[u.d].banderas.includes(b)) return this._aCasa(u);
    const aqui = this._celda(u);
    const suelo = this.dueno[aqui];
    if (suelo !== u.d) {
      // (en tregua no se pega: vuelve a lo suyo)
      if (suelo && !this._guerra[u.d * MAXP + suelo]) return this._vuelve(u, aqui);
      return this._recupera(u, aqui);
    }
    if (u.obj >= 0 && (this.dueno[u.obj] !== b.contra || u.atasco > 12)) {
      u.obj = -1;
      u.atasco = 0;
    }
    if (u.obj < 0) {
      if ((this.turno + u.n) % 2) return undefined;
      const t = this._busca(u, b);
      if (t < 0) {
        if (!this._baja(u, b.campo)) u.atasco++;
        if (u.atasco > 40) {
          u.atasco = 0;
          this._aCasa(u);
        }
        return undefined;
      }
      u.obj = t;
      this._encima[t]++;
    }
    const pie = this._pie(u, u.obj);
    if (pie < 0) {
      u.obj = -1;
      return undefined;
    }
    // Se pega a la casilla que golpea, no al centro de la suya
    const ox = (u.obj % W) + 0.5;
    const oy = ((u.obj / W) | 0) + 0.5;
    const px = (pie % W) + 0.5;
    const py = ((pie / W) | 0) + 0.5;
    const lado = ((u.n * 11) % 9) / 9 - 0.45;
    const gx = px + (ox - px) * 0.25 + (oy !== py ? lado * 0.8 : 0);
    const gy = py + (oy - py) * 0.25 + (ox !== px ? lado * 0.8 : 0);
    if (!this._paso(u, gx, gy, 0.22)) return undefined;
    if (Math.abs(ox - u.x) > 0.2) u.mira = ox > u.x ? 1 : -1;
    if (u.espera > 0) return undefined;
    const T = TROPAS[u.tipo];
    const p = this.paises[u.d];
    u.espera = T.ritmo;
    u.golpeo = this.turno;
    u.gx = ox;
    u.gy = oy;
    const f = T.tierra * (0.85 + 0.3 * p.felicidad) * (1 + R.filo * (this.nivelAyto(p) - 1)) * (p.humano ? this.ayuda : 1);
    const t = u.obj;
    this.suceso(u.tipo === 'tanque' ? 'disparo' : 'golpe', { t, id: u.d, u, x: ox, y: oy });
    const cae = this._golpeaTierra(u, t, f);
    if (u.tipo === 'tanque') for (let k = 0; k < 8; k++) {
      const v = this._junto(t, k);
      if (v >= 0 && this.dueno[v] === b.contra && this.pisable[v]) this._golpeaTierra(u, v, f * 0.55);
    }
    if (cae) u.obj = -1;
    return undefined;
  }

  /** En tierra ajena sin guerra: sale por lo más corto. */
  _vuelve(u, aqui) {
    const t = this._pegada(this.paises[u.d], aqui);
    if (t >= 0) return this._salta(u, t);
    // Demasiado lejos de casa: se pierde
    if (++u.atasco > 80) this._muere(u, 0);
    return undefined;
  }

  _vaga(u) {
    const aqui = this._celda(u);
    if (this.dueno[aqui] !== u.d) return this._vuelve(u, aqui);
    // En casa o en el trabajo: pasea alrededor
    const e = u.trabajo || u.casa || this.paises[u.d].ayto;
    if (!e) return undefined;
    if (u.tipo === 'tanque') {
      // Los tanques parados aparcan repartidos alrededor, sin tapar el ayuntamiento
      const a = u.n * 2.4;
      const r = 3.6 + (u.n % 5) * 0.9;
      const t = this._celdaDe(e.x + Math.cos(a) * r * 1.25, e.y + Math.sin(a) * r);
      const x = t >= 0 && this.dueno[t] === u.d ? this.x(t) + 0.5 : e.x + (u.n % 2 ? 2.4 : -2.4);
      const y = t >= 0 && this.dueno[t] === u.d ? this.y(t) + 0.5 : e.y + 1.4;
      if (!this._paso(u, x, y, 0.3) && u.atasco > 25) this._rodea(u, e);
      else if (Math.abs(u.x - x) + Math.abs(u.y - y) < 0.7) u.atasco = 0;
      return undefined;
    }
    const dx = e.x - u.x;
    const dy = e.y - u.y;
    if (dx * dx + dy * dy > 9) {
      if (!this._paso(u, e.x, e.y + 0.8, 1) && u.atasco > 25) this._rodea(u, e);
      return undefined;
    }
    u.atasco = 0;
    if (u.vago < 0 || this.turno > u.vago) {
      u.vago = this.turno + 15 + ((this.rnd() * 40) | 0);
      const r = u.trabajo ? 2.7 : 1.3;
      u.vx = e.x + (this.rnd() * 2 - 1) * r;
      u.vy = e.y + 0.7 + this.rnd() * r * 0.6;
    }
    if (!this._paso(u, u.vx, u.vy, 0.3)) u.atasco = 0;
    return undefined;
  }

  /** El camino de verdad hasta `e`, guardado unos segundos (lo usan todos los que van allí). */
  _camino(p, e) {
    let c = this._caminos.get(e);
    if (c && this.turno - c.turno < 60) return c.campo;
    if (!c) {
      let campo = null;
      if (this._caminos.size >= 24) {
        const [viejo, o] = this._caminos.entries().next().value;
        this._caminos.delete(viejo);
        campo = o.campo;
      }
      c = { campo, turno: 0 };
    } else this._caminos.delete(e);
    c.campo = this._campo(p, p.id, [e.t], c.campo);
    c.turno = this.turno;
    this._caminos.set(e, c);
    return c.campo;
  }

  /** Atascado contra el mar o una frontera: va por el camino de verdad. */
  _rodea(u, e) {
    const c = this._camino(this.paises[u.d], e);
    if (c[this._celda(u)] === LEJOS) {
      // No hay camino: se busca la vida aquí
      u.atasco = 0;
      if (u.trabajo) this._aCasa(u);
      else if (u.casa) {
        u.casa.vivos--;
        u.casa = null;
      }
      return;
    }
    for (let k = 0; k < 2; k++) this._baja(u, c);
    u.atasco = 24;
  }

  _celdaDe(x, y) {
    return x < 0 || y < 0 || x >= W || y >= H ? -1 : (y | 0) * W + (x | 0);
  }

  _salta(u, t) {
    const dx = (t % W) + 0.5 - u.x;
    const dy = ((t / W) | 0) + 0.5 - u.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const v = TROPAS[u.tipo].paso;
    const nx = u.x + (dx / d) * v;
    const ny = u.y + (dy / d) * v;
    if (!this.pisable[(ny | 0) * W + (nx | 0)]) return;
    u.x = nx;
    u.y = ny;
    u.anda = this.turno;
  }

  // ------------------------------------------------------------ el turno

  /** El turno entero, de una vez. */
  tic() {
    for (const _ of this.pasos());
  }

  /** El turno, a trozos: cada `yield` es un buen momento para soltar el hilo. */
  *pasos() {
    if (this.fin) return;
    this.turno++;
    const T = this.turno;
    // Cubos de 4 × 4 para encontrar enemigos sin mirarlos todos
    for (const l of this._cubos.values()) l.length = 0;
    this._encima.fill(0);
    this._defensores.length = 0;
    for (let i = 1; i < this.paises.length; i++) this.paises[i].gente.length = 0;
    for (const u of this.tropas) {
      const k = (u.y >> 2) * 256 + (u.x >> 2);
      const l = this._cubos.get(k);
      if (l) l.push(u);
      else this._cubos.set(k, [u]);
      if (u.obj >= 0) this._encima[u.obj]++;
      if (u.tipo === 'defensor') this._defensores.push(u);
      this.paises[u.d].gente.push(u);
    }
    this._guerra.fill(0);
    for (let a = 1; a < this.paises.length; a++) for (const b of this.paises[a].banderas) if (b.contra) this._guerra[a * MAXP + b.contra] = this._guerra[b.contra * MAXP + a] = 1;
    yield;

    for (let i = 1; i < this.paises.length; i++) {
      const p = this.paises[i];
      if (!p.vivo) continue;
      const k = T + i;
      // (cada cosa, en su turno: así ninguno carga con todo)
      if (k % 10 === 0) {
        for (const _ of p.banderas) {
          this._repasaBanderas(p);
          break;
        }
        yield;
      } else if (k % 10 === 3) {
        this._defiende(p);
        yield;
      } else if (k % 10 === 6) {
        this._casitas(p);
        this._trabaja(p);
      }
      if (k % 25 === 4) this._puestos(p);
      if (k % 5 === 1) this._reparte(p);
      if (!p.humano && k % 13 === 0) {
        this._piensa(p);
        yield;
      }
    }
    this._obras();
    yield;
    let n = 0;
    for (const u of this.tropas) {
      if (u.muerto) continue;
      this._mueve(u);
      if (++n % 60 === 0) yield;
    }
    let quita = false;
    for (const u of this.tropas) if (u.muerto) quita = true;
    if (quita) this.tropas = this.tropas.filter((u) => !u.muerto);
    yield;
    // La tierra que nadie golpea se recompone
    if (T % 10 === 0) for (const [t, cuando] of this.danadas) if (T - cuando > 60) {
      this.dano[t] = 0;
      this.parte[t] = 0;
      this.danadas.delete(t);
      this.tocadas.push(t);
    }
    if (T % 20 === 7) yield* this._bolsas();
    if (T % 5 === 0) this._cuentas();
    if (T % 10 === 8) this._finales();
  }

  _obras() {
    for (const e of this.edificios) {
      const d = EDIFICIOS[e.tipo];
      const p = this.paises[e.dueno];
      if (e.obra > 0) {
        e.obra -= 1 / TPS;
        if (e.obra <= 0) {
          e.obra = 0;
          const nuevo = !e.lista;
          if (nuevo) e.lista = true;
          else e.nivel++;
          this.suceso('lista', { t: e.t, id: e.dueno, que: e.tipo, nivel: e.nivel, nuevo });
        }
      }
      if (!e.lista) continue;
      // Cada edificio crea una tropa cada vez, por orden de llegada
      if (!d.crea) continue;
      if (!e.crea) {
        const i = p.cola.length ? p.cola.findIndex((t) => d.crea.includes(t)) : -1;
        if (i < 0) continue;
        e.crea = p.cola.splice(i, 1)[0];
        e.falta = TROPAS[e.crea].crea;
      }
      e.falta -= ((0.7 + 0.6 * p.felicidad) * (0.75 + 0.25 * e.nivel) * (p.humano ? this.ayuda : this.ritmoIA)) / TPS;
      if (e.falta <= 0) {
        const tipo = e.crea;
        e.crea = '';
        this._nace(e, tipo);
      }
    }
  }

  _mueve(u) {
    if (u.espera > 0) u.espera--;
    // Quien lleva un rato sin pelear se cura
    if ((this.turno + u.n) % 10 === 0 && u.est !== 'guerra' && this.turno - u.dolio > 40) {
      const max = TROPAS[u.tipo].vida;
      if (u.vida < max) u.vida = Math.min(max, u.vida + max * R.cura);
    }
    const alcance = u.tipo === 'tanque' ? 4.2 : 1.25;
    const vista = u.est === 'guerra' ? alcance + 0.6 : u.est === 'casa' || u.est === 'trabajo' ? 2 : 5;
    const v = u.espera > 0 && u.est === 'guerra' && u.tipo !== 'tanque' ? null : this._enemigo(u, Math.max(vista, alcance));
    if (v) {
      const d = Math.sqrt((v.x - u.x) * (v.x - u.x) + (v.y - u.y) * (v.y - u.y));
      if (d <= alcance) {
        if (u.espera <= 0) this._pega(u, v);
        return;
      }
      const lejosDelPuesto = u.est === 'guardia' && u.puesto >= 0 && Math.abs(u.x - this.x(u.puesto)) + Math.abs(u.y - this.y(u.puesto)) > 5;
      if (!lejosDelPuesto && u.est !== 'guerra') {
        this._paso(u, v.x, v.y, 0.9);
        return;
      }
    }
    if (u.est === 'guerra') this._lucha(u);
    else if (u.est === 'defensa') {
      const p = this.paises[u.d];
      const aqui = this._celda(u);
      if (this.dueno[aqui] !== u.d) this._recupera(u, aqui);
      else if (p.defiende) this._baja(u, p.campoDefensa);
    } else if (u.est === 'guardia') this._guarda(u);
    else this._vaga(u);
  }

  _guarda(u) {
    const p = this.paises[u.d];
    const aqui = this._celda(u);
    if (this.dueno[aqui] !== u.d) {
      if (this._guerra[u.d * MAXP + this.dueno[aqui]]) this._recupera(u, aqui);
      else this._vuelve(u, aqui);
      return;
    }
    if (u.puesto >= 0 && this.dueno[u.puesto] !== u.d) u.puesto = this._pegada(p, u.puesto);
    if (u.puesto < 0) return;
    if (this._paso(u, (u.puesto % W) + 0.5, ((u.puesto / W) | 0) + 0.5, 0.3)) u.atasco = 0;
    else if (u.atasco > 20 && (u.casa || p.ayto)) this._rodea(u, u.casa || p.ayto);
  }

  _cuentas() {
    for (let i = 1; i < this.paises.length; i++) {
      const p = this.paises[i];
      p.frente = p.soldados = p.defensores = p.tanques = p.enCasa = p.trabajan = p.luchan = p.empleos = p.cupo = 0;
    }
    for (const e of this.edificios) {
      if (!e.lista) continue;
      const p = this.paises[e.dueno];
      p.empleos += this._empleos(e);
      if (e.tipo !== 'puesto') p.cupo += EDIFICIOS[e.tipo].cupo[e.nivel - 1];
    }
    // Pedidos que ya no se pueden crear (sin fábrica, sin ayuntamiento…): se devuelve el oro
    for (let i = 1; i < this.paises.length; i++) {
      const p = this.paises[i];
      if (!p.cola.length) continue;
      for (const tipo of new Set(p.cola)) if (!this.edificios.some((e) => e.dueno === i && e.lista && EDIFICIOS[e.tipo].crea?.includes(tipo))) {
        p.oro += p.cola.filter((t) => t === tipo).length * TROPAS[tipo].oro;
        p.cola = p.cola.filter((t) => t !== tipo);
      }
    }
    const cobra = new Float64Array(this.paises.length);
    for (const u of this.tropas) {
      if (u.muerto) continue;
      const p = this.paises[u.d];
      if (u.est === 'guerra' || u.est === 'defensa') p.frente++;
      if (u.tipo === 'defensor') p.defensores++;
      else if (u.tipo === 'tanque') p.tanques++;
      else {
        p.soldados++;
        if (u.est === 'guerra' || u.est === 'defensa') p.luchan++;
        else {
          p.enCasa++;
          if (u.est === 'trabajo') {
            p.trabajan++;
            // Cobra quien ya ha llegado a su puesto
            const e = u.trabajo;
            if (Math.abs(u.x - e.x) < 3 && Math.abs(u.y - e.y) < 3) cobra[u.d] += R.sueldo * (0.9 + 0.1 * e.nivel);
          }
        }
      }
    }
    for (let i = 1; i < this.paises.length; i++) {
      const p = this.paises[i];
      if (!p.vivo) continue;
      const meta = p.enCasa ? 0.35 + 0.65 * (p.trabajan / p.enCasa) : 0.4;
      p.felicidad += (meta - p.felicidad) * 0.05;
      let porSeg = 1 + p.casillas * R.cosecha + (p.enCasa - p.trabajan) * R.impuesto + cobra[i];
      porSeg *= p.humano ? this.ayuda : this.ritmoIA;
      p.ganaba = porSeg;
      p.oro += porSeg / (TPS / 5);
    }
  }

  /** Los huecos pequeños que quedan rodeados pasan a quien los rodea. */
  *_bolsas() {
    const visto = this._visto;
    visto.fill(0);
    const lista = this._cola;
    const { dueno, pisable } = this;
    let vistas = 0;
    for (let s = 0; s < N; s++) {
      if (visto[s] || !pisable[s]) continue;
      const o = dueno[s];
      let n = 1;
      lista[0] = s;
      visto[s] = 1;
      let cerca = 0;
      let varios = false;
      for (let a = 0; a < n; a++) {
        if (++vistas % 2500 === 0) yield;
        const u = lista[a];
        for (let k = 0; k < 4; k++) {
          const v = this._junto(u, k);
          if (v < 0 || !pisable[v]) continue;
          const q = dueno[v];
          if (q === o) {
            if (!visto[v]) {
              visto[v] = 1;
              lista[n++] = v;
            }
          } else if (!q || (cerca && cerca !== q)) varios = true;
          else cerca = q;
        }
      }
      if (varios || !cerca || n > (o ? 18 : 30)) continue;
      if (o && this.enTregua(o, cerca)) continue;
      const suyas = Array.from(lista.subarray(0, n));
      if (suyas.some((t) => this.edificioEn.get(t)?.tipo === 'ayto')) continue;
      for (const t of suyas) this._toma(t, cerca);
    }
  }

  _finales() {
    let vivos = 0;
    let lider = null;
    for (let i = 1; i < this.paises.length; i++) {
      const p = this.paises[i];
      if (!p.vivo) continue;
      const hundido = p.sinAyto && !p.ayto && p.casillas < p.mejor * R.rendicion && !p.humano;
      if (p.casillas < 8 || hundido) {
        this._rinde(p);
        continue;
      }
      vivos++;
      if (!lider || p.casillas > lider.casillas) lider = p;
    }
    const yo = this.paises[this.yo];
    if (lider && (lider.casillas >= this.tierraTotal * R.victoria || vivos === 1)) this._acaba(lider);
    else if (yo.humano && !yo.vivo) this._acaba(this.paises[yo.ultimo] || lider);
  }

  /** Se rinde: lo que le queda, a quien lo venció. */
  _rinde(p) {
    const g = this.paises[p.ultimo];
    const gana = g && g.vivo ? g.id : 0;
    p.vivo = false;
    p.cayo = this.turno;
    p.banderas = [];
    this.suceso('rinde', { id: p.id, por: gana, x: p.casillas ? p.sumaX / p.casillas : 0, y: p.casillas ? p.sumaY / p.casillas : 0 });
    for (const u of this.tropas) if (u.d === p.id && !u.muerto) {
      u.muerto = true;
      this.suceso('muere', { u, id: p.id, rinde: true });
    }
    this.tropas = this.tropas.filter((u) => !u.muerto);
    p.gente.length = 0;
    for (let t = 0; t < N; t++) if (this.dueno[t] === p.id) {
      const e = this.edificioEn.get(t);
      this._toma(t, gana, true);
      if (e) this._cambiaEdificio(e, gana);
    }
    for (let j = 1; j < this.paises.length; j++) {
      this.paises[j].alarmas.delete(p.id);
      for (const b of [...this.paises[j].banderas]) if (b.contra === p.id) this.quitaBandera(this.paises[j], b.n);
    }
    if (this.oferta?.de === p.id) this.oferta = null;
  }

  _acaba(p) {
    this.fin = { gana: p.id, turno: this.turno };
    this.suceso('fin', { id: p.id });
  }

  // ------------------------------------------------------------ consejos

  /**
   * Lo más útil que puede hacer `p` ahora mismo, con su orden lista: { clave,
   * texto, boton, haz() }, o null. No gasta azar ni cambia nada hasta `haz()`.
   */
  consejo(p) {
    if (!p.vivo || this.fin) return null;
    const seg = this.turno / TPS;
    const pon = (tipo) => () => {
      const t = this.mejorSitio(p, tipo);
      return t < 0 ? 'No queda sitio libre' : this.construye(p, tipo, t);
    };
    const llega = (tipo) => p.oro >= this.precio(p, tipo);
    if (!p.ayto && llega('ayto')) return { clave: 'ayto', texto: 'Te has quedado sin ayuntamiento', boton: 'Fundar otro', haz: pon('ayto') };
    // Le atacan y ese lado está sin guardar
    for (const [de, a] of p.alarmas) {
      const q = this.paises[de];
      const guardado = this.edificios.some((e) => e.dueno === p.id && e.tipo === 'puesto' && Math.hypot(e.x - this.x(a.celda), e.y - this.y(a.celda)) < 14);
      if (!guardado && llega('puesto')) return { clave: `puesto${de}`, texto: `${q.nombre} te ataca`, boton: 'Poner un puesto', haz: pon('puesto') };
      if (this.poder(q) > this.poder(p) * 1.5 && !this.treguas[p.id * MAXP + de]) return { clave: `tregua${de}`, texto: `${q.nombre} es más fuerte y te ataca`, boton: 'Pedir tregua', haz: () => this.propone(p, q) };
    }
    const espacio = p.cupo - this.usado(p);
    const hueco = this.edificios.some((e) => e.dueno === p.id && e.tipo === 'puesto' && e.lista && !e.vivos);
    if (hueco && espacio >= 2 && llega('defensor') && !p.cola.includes('defensor') && !this.pedidos(p, 'defensor').n) return { clave: 'guardia', texto: 'Tienes un puesto sin guardias', boton: 'Crear un guardia', haz: () => this.recluta(p, 'defensor') };
    if (espacio >= Math.max(2, p.cupo * 0.15) && p.cola.length < 4 && p.oro >= TROPAS.soldado.oro * 2) {
      const n = Math.min(espacio, Math.floor(p.oro / TROPAS.soldado.oro), Math.max(5, Math.ceil(p.cupo / 10)));
      return { clave: 'tropas', texto: `Te sobra espacio: ${espacio}`, boton: `Crear ${n} soldaditos`, haz: () => this.recluta(p, 'soldado', n) };
    }
    const ve = this.vecinos(p);
    const libre = ve.get(0);
    if (libre && libre.n > 6 && !p.banderas.some((b) => !b.contra) && p.banderas.length < this.frentes(p)) return { clave: 'crecer', texto: 'Hay tierra libre a tu lado', boton: 'Crecer', haz: () => this.bandera(p, libre.t) };
    const sube = (tipos) => this.edificios.filter((e) => e.dueno === p.id && tipos.includes(e.tipo) && !this.puedeMejorar(p, e)).sort((a, b) => a.nivel - b.nivel)[0];
    const paro = p.enCasa - p.trabajan;
    if (paro >= 5 && p.empleos <= p.trabajan + 1) {
      const f = sube(['fabrica', 'puerto']);
      if (f && this.precioMejora(f) <= this.precio(p, 'fabrica') * 1.1) return { clave: 'trabajo', texto: `${paro} soldaditos sin trabajo`, boton: `Mejorar ${NOMBRE_CON[f.tipo]}`, haz: () => this.mejora(p, f) };
      if (llega('fabrica')) return { clave: 'trabajo', texto: `${paro} soldaditos sin trabajo`, boton: 'Hacer una fábrica', haz: pon('fabrica') };
    }
    if (p.ayto && !this.puedeMejorar(p, p.ayto)) return { clave: `ayto${p.ayto.nivel}`, texto: 'Tienes oro para el ayuntamiento', boton: `Subir a nivel ${p.ayto.nivel + 1}`, haz: () => this.mejora(p, p.ayto) };
    if (espacio <= 2) {
      const c = sube(['ciudad']);
      if (c && this.precioMejora(c) <= this.precio(p, 'ciudad') * 1.1) return { clave: 'sitio', texto: 'Te has quedado sin espacio', boton: 'Mejorar la ciudad', haz: () => this.mejora(p, c) };
      if (llega('ciudad') && p.oro > this.precio(p, 'ciudad') * 1.15) return { clave: 'sitio', texto: 'Te has quedado sin espacio', boton: 'Hacer una ciudad', haz: pon('ciudad') };
    }
    if (p.banderas.some((b) => b.contra) && espacio >= 3 && (p.tanques + this.pedidos(p, 'tanque').n) * 3 < p.cupo * 0.3 && !this.bloqueo(p, 'tanque') && p.oro > this.precio(p, 'tanque') * 2) return { clave: 'tanque', texto: 'Un tanque abriría camino', boton: 'Hacer un tanque', haz: () => this.recluta(p, 'tanque') };
    if (p.oro > 160 + p.casillas / 20) {
      const e = sube(['ciudad', 'fabrica', 'puerto', 'puesto']);
      if (e) return { clave: 'sobra', texto: 'Tienes oro de sobra', boton: `Mejorar ${NOMBRE_CON[e.tipo]}`, haz: () => this.mejora(p, e) };
      const tipo = paro > 3 || !llega('ciudad') ? 'fabrica' : 'ciudad';
      if (llega(tipo)) return { clave: 'sobra', texto: 'Tienes oro de sobra', boton: tipo === 'ciudad' ? 'Hacer una ciudad' : 'Hacer una fábrica', haz: pon(tipo) };
    }
    if (seg > 90 && !p.banderas.some((b) => b.contra) && p.banderas.length < this.frentes(p)) {
      let mejor = null;
      let nota = 1.35;
      for (const [id, v] of ve) {
        if (!id || this.enTregua(p.id, id)) continue;
        const n = this.poder(p) / this.poder(this.paises[id]);
        if (n > nota) {
          nota = n;
          mejor = [this.paises[id], v.t];
        }
      }
      if (mejor) return { clave: `ataca${mejor[0].id}`, texto: `${mejor[0].nombre} es más débil que tú`, boton: 'Atacar', haz: () => this.bandera(p, mejor[1]) };
    }
    return null;
  }

  // ------------------------------------------------------------ la IA

  poder(p) {
    return p.soldados + p.tanques * 4 + p.defensores * 1.6 + 1;
  }

  /** Con quién hace frontera `p`: Map(id → { n casillas, t una de ellas }) (0: tierra libre). No gasta azar. */
  vecinos(p) {
    const m = new Map();
    const { dueno, pisable } = this;
    const k0 = this.turno >> 5;
    for (let t = 0; t < N; t++) {
      if (dueno[t] !== p.id) continue;
      for (let k = 0; k < 4; k++) {
        const v = this._junto(t, k);
        if (v < 0 || !pisable[v]) continue;
        const o = dueno[v];
        if (o === p.id) continue;
        const e = m.get(o);
        const s = suerte(v, k0);
        if (!e) m.set(o, { n: 1, t: v, s });
        else {
          e.n++;
          if (s > e.s) {
            e.s = s;
            e.t = v;
          }
        }
      }
    }
    return m;
  }

  _piensa(p) {
    if (this.nivel === 0 && this.rnd() < 0.4) return;
    const ve = this.vecinos(p);
    const libre = ve.get(0);
    const atacado = p.alarmas.size > 0;
    const crecer = p.banderas.find((b) => !b.contra);
    if (libre && libre.n > 5 && !crecer) this.bandera(p, libre.t);
    else if (libre && crecer && this.turno - crecer.puesta > 150) this.bandera(p, libre.t);
    this._diplomacia(p, ve, libre);
    const guerras = p.banderas.filter((b) => b.contra);
    // En guerra, que no se queden vacías las fábricas: sin sueldo no hay ni oro ni ganas
    p.fuerza = atacado && !guerras.length ? 0.35 : guerras.length ? (p.felicidad < 0.5 ? 0.45 : 0.6) : 0.5;
    this._gasta(p, ve, atacado, guerras.length > 0);
  }

  _diplomacia(p, ve, libre) {
    const guerras = p.banderas.filter((b) => b.contra);
    const yo = this.poder(p);
    const seg = this.turno / TPS;
    const lider = this.lider();
    const contraLider = lider && lider !== p && seg < R.grandeHasta && lider.casillas > this.tierraTotal * R.grande;
    for (const b of guerras) if (yo / this.poder(this.paises[b.contra]) < 0.55) this.quitaBandera(p, b.n);
    // Con dos enemigos encima, pide tregua a uno
    if (p.alarmas.size + guerras.length > 1 && this.rnd() < 0.12) {
      const de = [...p.alarmas.keys()].find((id) => this.paises[id].vivo && !this.enTregua(p.id, id) && this.treguas[p.id * MAXP + id] + R.descanso * TPS < this.turno);
      const q = de && this.paises[de];
      if (q && q.humano) {
        if (!this.oferta && (p.pidio || -9999) < this.turno - 900) {
          p.pidio = this.turno;
          this.oferta = { de: p.id, hasta: this.turno + 15 * TPS };
          this.suceso('oferta', { de: p.id });
        }
      } else if (q && (contraLider ? q !== lider : this.poder(q) < yo * 1.8)) this._pactan(p, q);
    }
    if (this.oferta && this.turno > this.oferta.hasta) this.oferta = null;
    if (seg < [130, 100, 75][this.nivel] || guerras.length >= (yo > 60 ? 2 : 1)) return;
    // Guerra: contra el más flojo, si se ve con ventaja; o contra el que se está haciendo con todo
    let mejor = null;
    let nota = 0;
    for (const [id, e] of ve) {
      if (!id || this.enTregua(p.id, id) || guerras.some((b) => b.contra === id)) continue;
      const q = this.paises[id];
      if (q.humano && seg < R.paciencia[this.nivel]) continue;
      let r = yo / this.poder(q) + (q.sinAyto && !q.ayto ? 0.5 : 0) + (q.alarmas.size ? 0.3 : 0);
      if (q.humano) r *= R.respeto[this.nivel];
      if (contraLider && q === lider) r = r * 1.3 + 0.25;
      else if (contraLider) r *= 0.75;
      if (r > nota) {
        nota = r;
        mejor = e.t;
      }
    }
    const corte = (libre && libre.n > 25 ? 1.75 : 1.2) - Math.min(0.45, Math.max(0, seg - 300) / 800);
    if (mejor != null && nota > corte) this.bandera(p, mejor);
  }

  lider() {
    let l = null;
    for (let i = 1; i < this.paises.length; i++) if (this.paises[i].vivo && (!l || this.paises[i].casillas > l.casillas)) l = this.paises[i];
    return l;
  }

  /** Las tropas del ordenador: guardias para los puestos, algún tanque en guerra y, con el resto, soldaditos. */
  _alista(p, atacado, enGuerra) {
    if (p.cola.length > 8) return;
    const espacio = p.cupo - this.usado(p);
    if (espacio < 1) return;
    let huecos = -this.pedidos(p, 'defensor').n;
    for (const e of this.edificios) if (e.dueno === p.id && e.tipo === 'puesto' && e.lista) huecos += EDIFICIOS.puesto.cupo[e.nivel - 1] - e.vivos;
    if (huecos > 0) this.recluta(p, 'defensor', Math.min(2, huecos));
    if (enGuerra && p.tanques * 3 < p.cupo * 0.15 && this.rnd() < 0.3) this.recluta(p, 'tanque');
    const n = Math.min(6, Math.floor((p.oro * (atacado || enGuerra ? 0.9 : 0.5)) / TROPAS.soldado.oro));
    if (n > 0) this.recluta(p, 'soldado', n);
  }

  _gasta(p, ve, atacado, enGuerra) {
    this._alista(p, atacado, enGuerra);
    if (p.oro < 55) return;
    const n = (tipo) => this.cuantos(p, tipo);
    const pon = (tipo) => {
      if (p.oro < this.precio(p, tipo)) return false;
      const t = this.mejorSitio(p, tipo);
      return t >= 0 && !this.construye(p, tipo, t);
    };
    const paz = p.enCasa + p.luchan * 0.4;
    // Donde le pegan, un puesto (los de carácter defensivo, antes de que les peguen)
    const puestos = n('puesto');
    if ((atacado && puestos < Math.min(5, 1 + p.casillas / 700)) || (p.estilo === 2 && puestos < Math.min(4, p.casillas / 700) && ve.size > 1)) if (pon('puesto')) return;
    // El ayuntamiento, a su tiempo
    if (p.ayto && !p.ayto.obra) {
      const cuesta = this.precioMejora(p.ayto);
      if (cuesta && this.turno / TPS > [70, 200, 340, 500, 640][p.ayto.nivel - 1]) {
        if (p.oro >= cuesta) {
          this.mejora(p, p.ayto);
          return;
        }
        if (!atacado && this.rnd() < 0.75) return; // ahorra
      }
    }
    const faltaTrabajo = p.empleos < paz * (p.estilo === 0 ? 0.95 : 0.7);
    const suben = this.edificios.filter((e) => e.dueno === p.id && e.tipo !== 'casa' && e.tipo !== 'ayto' && !this.puedeMejorar(p, e) && (faltaTrabajo ? EDIFICIOS[e.tipo].empleos : e.tipo === 'ciudad' || (atacado && e.tipo === 'puesto')));
    const tipo = faltaTrabajo ? (this.rnd() < 0.4 ? 'puerto' : 'fabrica') : 'ciudad';
    if (suben.length && this.precioMejora(suben[0]) < this.precio(p, tipo) * 1.1) {
      this.mejora(p, suben[0]);
      return;
    }
    if (pon(tipo)) return;
    if (suben.length && this.rnd() < 0.3) this.mejora(p, suben[0]);
  }
}
