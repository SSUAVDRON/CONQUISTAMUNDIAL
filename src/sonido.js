// Sonido del juego, todo sintetizado con Web Audio (sin ficheros):
// - música medieval y bélica que cambia con la partida (ver musica.js): una
//   procesión en el menú, laúd y flauta en calma, tambores y cuernos en guerra;
// - efectos del menú: madera al pulsar, roce al pasar por encima, pergamino al
//   cambiar de pestaña, diálogos que se despliegan, interruptores, equipar
//   (espada que se desenvaina), compras, «listo» y la cuenta atrás de la sala;
// - efectos de la pantalla de progreso: reclamar premios, monedas que vuelan
//   al contador, cofres que se abren, compras, subidas de nivel y de rango,
//   misiones cumplidas y lo que está bloqueado;
// - tonos de apertura: uno suave mientras carga el juego y una fanfarria
//   cuando las puertas se abren y se despliega el menú;
// - efectos de la batalla: un aviso corto al ordenar un ataque y otro cuando
//   una nación empieza a atacarte (con límites: si atacas o te atacan mucho,
//   no se amontonan), retiradas, despliegue, obras (martillo) y edificios
//   terminados con su sonido (campana, yunque…), cañonazos, misiles,
//   explosiones, barcos, monedas, avisos y fanfarrias. Lo que pasa en el mapa
//   suena a su lado (izquierda o derecha de la pantalla) y lo lejano, más
//   apagado y con más eco.
//
// Para que no se trabe ni sature (dic-2026):
// - cada efecto se «hornea» la primera vez que suena (se renderiza aparte,
//   fuera del hilo del juego) y después es una sola fuente en vez de decenas
//   de osciladores; los de batalla, con 2-3 variantes y un poco de tono al azar;
//   los de la partida se hornean al empezarla, sin prisa, por tandas;
// - como mucho 22 voces a la vez y pocas del mismo efecto: si hay que hacer
//   sitio, se apaga suave la más vieja de lo menos importante;
// - al final de todo, un limitador y un recorte suave: nunca satura;
// - el contexto de audio se recupera solo al volver a la pestaña y con el
//   primer toque si el sistema lo interrumpió (llamadas en el iPhone).
// Solo escucha: no cambia nada de la simulación.
import { CONFIG } from './config.js';
import { Instrumentos, Musica, midi, offlineCtor, panner, renderOffline } from './musica.js';

/** Sonido al terminar cada tipo de edificio. */
const BUILT_SFX = { city: 'campana', port: 'campanaPuerto', factory: 'yunque', fort: 'piedra', silo: 'mecanismo', sam: 'mecanismo' };

/** Voces de efectos sonando a la vez, como mucho. */
const MAX_VOICES = 22;
/** Cuántas veces puede sonar a la vez el mismo efecto (3 si no se dice). */
const MAX_SAME = { hover: 1, click: 2, tick: 2, cuenta: 2, boom: 4, boomGrande: 2, cannon: 3, intercept: 3, missile: 3, coin: 2, coins: 2, build: 2, capture: 2 };
/** Importancia: 3, fanfarrias y avisos; 2, la interfaz; 1 (el resto), la batalla de fondo. */
const PRIO = {
  victory: 3, defeat: 3, conquer: 3, start: 3, apertura: 3, presentacion: 3, carga: 3, nivel: 3, nivelSube: 3, rango: 3, alliance: 3, betray: 3,
  portonCierra: 3, portonCerrojo: 3, portonAbre: 3, parte: 3, tregua: 3, guerra: 3,
  alert: 3, defensa: 3, error: 3, compra: 3, reclamar: 3, cofreAbre: 3, cofreRaro: 3, logro: 3, descenso: 3, misionHecha: 3, despliegue: 3,
  click: 2, hover: 2, pagina: 2, abrir: 2, cerrar: 2, cancelar: 2, interruptorOn: 2, interruptorOff: 2, elegir: 2, equipar: 2, listo: 2, cuenta: 2,
  tick: 2, chime: 2, ding: 2, bloqueado: 2, monedas: 2, plSube: 2, plBaja: 2, cofreCae: 2, cofreCarga: 2,
};
/** Efectos con varias versiones horneadas (para que repetidos no suenen idénticos). */
const VARIANTS = { boom: 3, boomGrande: 2, cannon: 3, intercept: 2, missile: 2, coin: 2, coins: 2, monedas: 2, build: 2, click: 2, capture: 2, land: 2, sink: 2 };
/** Efectos sin nota musical: suenan cada vez con un tono un poco distinto. */
const JITTER = new Set(['boom', 'boomGrande', 'cannon', 'intercept', 'missile', 'build', 'click', 'hover', 'sink', 'piedra']);
/** Memoria para los efectos horneados (los menos usados se sueltan). */
const BUDGET = 18 * 1024 * 1024;
/** Se hornean al primer toque (menú) y al empezar una partida, sin prisa. */
const PREWARM_UI = ['click', 'hover', 'pagina', 'abrir', 'cerrar', 'elegir', 'interruptorOn', 'interruptorOff', 'error'];
const PREWARM_GAME = ['despliegue', 'tick', 'start', 'build', 'ataque', 'expandir', 'defensa', 'capture', 'conquerColony', 'coin', 'coins', 'boom', 'cannon', 'intercept', 'missile', 'campana', 'alert', 'chime'];
const PREWARM_GAME2 = ['conquer', 'land', 'sink', 'boomGrande', 'fall', 'retirada', 'boat', 'alliance', 'betray', 'victory', 'defeat', 'campanaPuerto', 'yunque', 'piedra', 'mecanismo', 'ding'];

/**
 * Volumen de cada efecto en la mezcla. Las recetas salían entre −7 y −53 dB:
 * las fanfarrias, a gritos, y los botones, 12 dB por debajo de la música (no
 * se oían). Lo calcula `node herramientas/sonidos.cjs --ajusta`: al tocar una
 * receta o añadir otra, se vuelve a pasar.
 */
export const MEZCLA = {
  abrir: 2.76, alert: 1.03, alliance: 1.61, apertura: 0.62, ataque: 1.06, betray: 0.64, bloqueado: 1.71, boat: 1.79, boom: 0.72, boomGrande: 0.75,
  build: 1.42, built: 1.82, campana: 1.19, campanaPuerto: 1.1, cancelar: 1.77, cannon: 0.82, capture: 0.72, carga: 1, cerrar: 6.94, chime: 1.29,
  click: 5.07, cofreAbre: 1.48, cofreCae: 1.35, cofreCarga: 4.77, cofreRaro: 1.01, coin: 1.54, coins: 2.03, compra: 2.17, conquer: 0.62,
  conquerColony: 0.76, cuenta: 0.98, defeat: 0.85, defensa: 1.19, descenso: 0.87, despliegue: 1.08, ding: 1.66, elegir: 0.91, equipar: 2.17,
  error: 4.71, expandir: 2.07, fall: 1.09, guerra: 0.65, hover: 6.46, intercept: 1.48, interruptorOff: 6.05, interruptorOn: 4.96, land: 0.99,
  listo: 0.8, logro: 1.38, mecanismo: 0.94, misionHecha: 2.81, missile: 1.56, monedas: 2.95, nivel: 0.66, nivelSube: 0.77, pagina: 4.19, parte: 0.97,
  piedra: 0.82, plBaja: 2.89, plSube: 5.12, portonAbre: 0.76, portonCerrojo: 1.98, portonCierra: 0.61, presentacion: 0.7, rango: 0.64, reclamar: 1.64,
  retirada: 1.41, sink: 1.3, start: 0.74, tick: 1.16, tregua: 1.42, victory: 0.62, yunque: 1.15,
};

/** Dónde se tocan las recetas: los instrumentos y la salida (en directo o al hornear). */
export class Mesa {
  constructor(ins, bus) {
    this.ins = ins;
    this.sfxBus = bus;
  }

  /** Tono con envolvente: forma, frecuencia inicial → final, duración, volumen. */
  _tone(t, type, f0, f1, dur, vol, { reverb = 0, attack = 0.005 } = {}) {
    this.ins._sine(this.sfxBus, t, f0, f1, dur, vol, { rev: reverb, attack, type });
  }

  /** Ruido filtrado (soplos, explosiones): paso banda/bajo que se desliza de f0 a f1. */
  _noiseBurst(t, type, f0, f1, dur, vol, { q = 1, reverb = 0, attack = 0.005 } = {}) {
    this.ins._noise(this.sfxBus, t, type, f0, f1, dur, vol, { q, attack, rev: reverb });
  }
}

/** Curva del recorte suave final: lineal hasta 0,85 y una rodilla redonda hasta 1. */
export function softClipCurve() {
  const n = 2048;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    c[i] = a <= 0.85 ? x : Math.sign(x) * (0.85 + 0.15 * Math.tanh((a - 0.85) / 0.15));
  }
  return c;
}

export class Sound {
  constructor() {
    this.ctx = null;
    this._vacio = null; // contexto creado al abrir la página, aún sin mesa (ver prime)
    this.opts = { music: true, sfx: true, musicVol: 0.5, sfxVol: 0.8, muted: false };
    this._last = new Map(); // tipo → último momento (para no saturar)
    this._seenFx = new WeakSet();
    this._seenAtk = new WeakSet();
    this._seenRetreat = new WeakSet();
    this._seenMissile = new WeakSet();
    this._shots = new Map(); // buque → último disparo oído
    this._prev = null; // datos del humano del fotograma anterior
    this._ended = false;
    this._warUntil = 0;
    this._warCheck = 0;
    this._hold = false; // música en espera (durante la carga, hasta que se abre el menú)
    this._cues = []; // momentos de los últimos avisos de ataque (para bajarlos si se amontonan)
    this._voices = [];
    this._cache = new Map(); // 'efecto#variante' → { buf, rev } horneado (orden = uso reciente)
    this._bytes = 0;
    this._baking = new Set();
    this._dur = new Map(); // efecto → segundos que dura
    this._queue = Promise.resolve();
    this._bakeFails = 0;
    this._warmGame = null;
    this.onUnlock = null;
  }

  /**
   * Intenta preparar el audio sin esperar a un gesto (algunos navegadores lo
   * permiten en sitios que ya conocen). Devuelve true si ya puede sonar. Si no
   * dejan, la mesa de sonido no se monta todavía (cuesta, y sería a costa de
   * que la portada salga más tarde): lo hace `prepara()` o el primer toque.
   */
  async prime() {
    const ctx = this._contexto();
    if (!ctx) return false;
    if (ctx.state !== 'running') {
      try {
        await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 300))]);
      } catch {
        /* sin permiso hasta el primer gesto */
      }
    }
    if (ctx.state !== 'running' || !this._ensure()) return false;
    // (la fanfarria de las puertas, la primera: así al abrirse ya está hecha
    // y no se sintetiza justo cuando empieza la animación)
    if (this.canPlay()) this.prewarm(['apertura']);
    return this.canPlay();
  }

  /** Monta la mesa de sonido por adelantado (en un rato libre), para que el primer toque no la espere. */
  prepara() {
    if (this._ensure() && this.canPlay()) this.prewarm(PREWARM_UI);
  }

  /** ¿Puede sonar ya (sin esperar a un gesto)? */
  canPlay() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /** Música en espera (true) o en marcha (false): no empieza hasta que se abre el menú. */
  hold(on) {
    this._hold = on;
    this._applyVolumes();
  }

  /** Suelta lo que recordaba de la partida anterior (buques y datos del humano). */
  releaseGame() {
    this._shots.clear();
    this._prev = null;
    this._warUntil = 0;
    this._warmGame = null;
  }

  /** El contexto de audio: el que hay o uno nuevo, sin montar nada encima (null si no se puede). */
  _contexto() {
    if (this.ctx && this.ctx.state !== 'closed') return this.ctx;
    if (this._vacio && this._vacio.state !== 'closed') return this._vacio;
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    // En el móvil, un búfer algo mayor: evita chasquidos cuando el juego va cargado
    const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    try {
      this._vacio = new AC({ latencyHint: touch ? 'balanced' : 'interactive' });
    } catch {
      try {
        this._vacio = new AC();
      } catch {
        this._vacio = null;
      }
    }
    return this._vacio;
  }

  /** Crea el contexto de audio si no hay (o si el sistema lo cerró) y monta la mesa. */
  _ensure() {
    if (this.ctx && this.ctx.state !== 'closed') return true;
    const ctx = this._contexto();
    if (!ctx) return false;
    try {
      this.music?.stop();
      this._vacio = null;
      this._build(ctx);
      this._watchVisibility();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Se llama en cada gesto del usuario (los navegadores no dejan sonar antes).
   * También despierta el audio si el sistema lo interrumpió (una llamada en
   * el iPhone, otra app con sonido…).
   */
  unlock() {
    const had = !!this.ctx && this.ctx.state !== 'closed';
    if (!this._ensure()) return Promise.resolve(false);
    const wasRunning = had && this.ctx.state === 'running';
    const p = this.ctx.state !== 'running' && !document.hidden ? this.ctx.resume().catch(() => {}) : Promise.resolve();
    if (!wasRunning) {
      this._despierta = { t: performance.now(), p };
      p.then(() => {
        if (!this.canPlay()) return;
        this.onUnlock?.();
        this.prewarm(PREWARM_UI);
      });
    }
    return p.then(() => this.canPlay());
  }

  _watchVisibility() {
    if (this._watching) return;
    this._watching = true;
    const sync = () => {
      const ctx = this.ctx;
      if (!ctx || ctx.state === 'closed') return;
      // Oculta: se suspende (no gasta batería); al volver, sigue donde iba
      if (document.hidden) ctx.suspend?.().catch(() => {});
      else if (ctx.state !== 'running') ctx.resume().catch(() => {});
    };
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pageshow', sync);
  }

  /** Monta el grafo de audio sobre `ctx`. */
  _build(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    // Compresión suave que empasta, limitador y, por si se escapa un pico, un
    // recorte redondo: varias fanfarrias y explosiones juntas no saturan
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 8;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -2.5;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.001;
    lim.release.value = 0.1;
    const clip = ctx.createWaveShaper();
    clip.curve = softClipCurve();
    clip.oversample = '2x';
    this.master.connect(comp).connect(lim).connect(clip).connect(ctx.destination);
    this.outNode = clip;
    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);
    // Eco de sala de piedra, en estéreo, compartido; la música y los efectos
    // le mandan su parte con su propio volumen
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(2.8);
    this.reverbOut = ctx.createGain();
    this.reverbOut.gain.value = 0.5;
    this.reverb.connect(this.reverbOut).connect(this.master);
    this.sfxRev = ctx.createGain();
    this.sfxRev.connect(this.reverb);
    this.musRev = ctx.createGain();
    this.musRev.connect(this.reverb);
    this._noise = this._noiseBuffer();
    this.ins = new Instrumentos(ctx, this.sfxRev, this._noise);
    this.music = new Musica(ctx, this.musicBus, new Instrumentos(ctx, this.musRev, this._noise));
    this._voices = [];
    this._cache.clear();
    this._bytes = 0;
    this._canBake = !!offlineCtor();
    // Al volver a sonar (tras una pausa o una interrupción), la música sigue sin esperar
    ctx.onstatechange = () => {
      if (ctx.state === 'running') this.music?._schedule();
    };
    this._applyVolumes();
  }

  setOptions(o) {
    Object.assign(this.opts, o);
    this._applyVolumes();
  }

  _applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.opts;
    const music = o.music ? (o.musicVol ?? 0.5) : 0;
    const sfx = o.sfx ? (o.sfxVol ?? 0.8) : 0;
    // La música, por debajo de los efectos; los efectos, bien audibles (el
    // compresor y el limitador del final evitan que se saturen)
    this.master.gain.setTargetAtTime(o.muted ? 0 : (o.masterVol ?? 1), t, 0.08);
    this.musicBus.gain.setTargetAtTime(0.36 * music, t, 0.4);
    this.sfxBus.gain.setTargetAtTime(1.1 * sfx, t, 0.05);
    // El eco también sigue al volumen de cada uno (antes quedaba eco con el volumen a cero)
    this.musRev.gain.setTargetAtTime(music / 0.5, t, 0.4);
    this.sfxRev.gain.setTargetAtTime(sfx / 0.8, t, 0.05);
    this.music?.setEnabled(o.music && !o.muted && !this._hold);
  }

  /** Ambiente de la música: 'menu', 'calma', 'guerra' o los de Competitivo ('liga', 'duelo', 'gesta'). */
  setMood(m, opts) {
    this.music?.setMood(m, opts);
  }

  /**
   * Música del menú: 'menu', o 'liga' en la página de Competitivo (suena
   * mientras no hay partida). Con `en` (segundos) entra justo entonces (ver
   * Musica.setMood): el tema de Competitivo, al acabar la llamada del portón.
   */
  setMenuMood(m, opts) {
    this._menuMood = m === 'liga' ? 'liga' : 'menu';
    if (!this._inGame) this.setMood(this._menuMood, opts);
  }

  // -------------------------------------------------------------- efectos

  /**
   * Reproduce el efecto `name` con volumen `vol` (0-1). `gap`: ms mínimos entre
   * dos iguales. `at`: { pan (-1 a 1), far (0 cerca – 1 lejos) } para lo que
   * pasa en el mapa.
   */
  play(name, vol = 1, gap = 60, at = null) {
    if (!at) this.alSonar?.(name); // (la vibración, también con el sonido apagado)
    const ctx = this.ctx;
    const fn = SFX[name];
    if (!ctx || !fn || !this.opts.sfx || this.opts.muted || vol <= 0.02) return;
    if (ctx.state !== 'running') {
      // El toque que despierta el audio también tiene que sonar: espera a que
      // arranque (si tarda más, ya no viene a cuento)
      if (this._despierta && performance.now() - this._despierta.t < 400) {
        const d = this._despierta;
        d.p.then(() => this.canPlay() && performance.now() - d.t < 700 && this.play(name, vol, gap, at || { pan: 0, far: 0 }));
      }
      return;
    }
    vol *= MEZCLA[name] ?? 1;
    const now = performance.now();
    if (now - (this._last.get(name) || 0) < gap) return;
    const prio = PRIO[name] ?? 1;
    if (!this._admit(name, prio)) return;
    this._last.set(name, now);
    const t = ctx.currentTime + 0.01;
    const pan = at?.pan || 0;
    const far = Math.max(0, Math.min(1, at?.far || 0));
    const baked = this._pick(name);
    let voice;
    try {
      voice = baked ? this._playBuffer(name, baked, t, vol, pan, far) : this._playLive(fn, t, vol, pan, far);
    } catch {
      return;
    }
    voice.name = name;
    voice.prio = prio;
    this._voices.push(voice);
    // Las fanfarrias y avisos grandes se oyen por encima de la música
    if (DUCK[name]) this.music?.duck(0.3, DUCK[name]);
  }

  /** ¿Hay sitio para otra voz? Si no, se apaga suave la más vieja de lo menos importante. */
  _admit(name, prio) {
    const now = this.ctx.currentTime;
    const vs = (this._voices = this._voices.filter((v) => v.end > now));
    const same = vs.filter((v) => v.name === name);
    if (same.length >= (MAX_SAME[name] ?? 3)) {
      same[0].stop();
      return true;
    }
    if (vs.length < MAX_VOICES) return true;
    let victim = null;
    for (const v of vs) if (v.prio <= prio && (!victim || v.prio < victim.prio)) victim = v;
    if (!victim) return false;
    victim.stop();
    return true;
  }

  /** La salida de una voz: volumen, apagado por la distancia y paneo. */
  _chain(vol, pan, far) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = vol * (1 - 0.3 * far);
    let head = g;
    if (far > 0.05) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900 + 15000 * (1 - far) ** 2;
      lp.Q.value = 0.6;
      head.connect(lp);
      head = lp;
    }
    if (pan) {
      const p = panner(ctx, pan);
      head.connect(p);
      head = p;
    }
    head.connect(this.sfxBus);
    return g;
  }

  /** Voz con un efecto ya horneado (el sonido y cuánto manda al eco). */
  _playBuffer(name, { buf, rev }, t, vol, pan, far) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    let rate = 1;
    if (JITTER.has(name)) {
      rate = 1 + (Math.random() - 0.5) * 0.07;
      src.playbackRate.value = rate;
    }
    const g = this._chain(vol, pan, far);
    src.connect(g);
    // Lo lejano tiene proporcionalmente más eco
    const send = ctx.createGain();
    send.gain.value = vol * rev * (1 + 0.6 * far);
    src.connect(send).connect(this.sfxRev);
    src.start(t);
    const voice = {
      end: t + buf.duration / rate,
      stop: () => {
        const n = ctx.currentTime;
        voice.end = 0;
        for (const p of [g.gain, send.gain]) {
          p.cancelScheduledValues(n);
          p.setTargetAtTime(0, n, 0.012);
        }
        try {
          src.stop(n + 0.08);
        } catch {
          /* ya parado */
        }
      },
    };
    return voice;
  }

  /** Voz en directo (la primera vez, mientras se hornea, o si el navegador no puede hornear). */
  _playLive(fn, t, vol, pan, far) {
    const ctx = this.ctx;
    const g = this._chain(1, pan, far);
    this.ins.end = 0;
    fn(new Mesa(this.ins, g), t, vol);
    const voice = {
      end: this.ins.end || t + 1,
      stop: () => {
        const n = ctx.currentTime;
        voice.end = 0;
        g.gain.cancelScheduledValues(n);
        g.gain.setTargetAtTime(0, n, 0.012);
      },
    };
    return voice;
  }

  /** Una versión horneada del efecto (y encarga la que falte). */
  _pick(name) {
    if (!this._canBake) return null;
    const n = VARIANTS[name] || 1;
    const k = Math.floor(Math.random() * n);
    const key = `${name}#${k}`;
    const hit = this._cache.get(key);
    if (hit) {
      // El más usado, al final de la cola (lo último que se soltaría)
      this._cache.delete(key);
      this._cache.set(key, hit);
      return hit;
    }
    this._bake(name, k);
    for (let j = 0; j < n; j++) {
      const b = this._cache.get(`${name}#${j}`);
      if (b) return b;
    }
    return null;
  }

  /** Hornea por adelantado (uno detrás de otro, sin cargar el hilo del juego). */
  prewarm(names) {
    for (const n of names) this._bake(n, 0);
  }

  _bake(name, k = 0) {
    if (!this._canBake || !this.ctx || !SFX[name]) return;
    const key = `${name}#${k}`;
    if (this._cache.has(key) || this._baking.has(key)) return;
    this._baking.add(key);
    const ctx = this.ctx;
    this._queue = this._queue
      .then(() => (this.ctx === ctx ? this._render(name) : null))
      .then((baked) => {
        if (baked && this.ctx === ctx) this._store(key, baked);
      })
      .catch(() => {
        if (++this._bakeFails >= 3) this._canBake = false;
      })
      .then(() => {
        this._baking.delete(key);
        return new Promise((r) => setTimeout(r, 25));
      });
  }

  /** Renderiza un efecto aparte: canal 0 el sonido, canal 1 lo que manda al eco (se guarda como una proporción). */
  async _render(name) {
    const OAC = offlineCtor();
    const sr = this.ctx.sampleRate;
    let dur = this._dur.get(name);
    if (dur == null) {
      // Primero, cuánto dura (se toca sobre un contexto que no llega a renderizarse)
      const probe = new OAC(1, 128, sr);
      const pins = new Instrumentos(probe, probe.createGain(), this._noise);
      SFX[name](new Mesa(pins, probe.createGain()), 0.005, 1);
      dur = Math.min(9, pins.end + 0.15);
      this._dur.set(name, dur);
    }
    const off = new OAC(2, Math.max(128, Math.ceil(dur * sr)), sr);
    const merger = off.createChannelMerger(2);
    merger.connect(off.destination);
    const dry = off.createGain();
    dry.connect(merger, 0, 0);
    const send = off.createGain();
    send.connect(merger, 0, 1);
    const ins = new Instrumentos(off, send, this._noise);
    SFX[name](new Mesa(ins, dry), 0.005, 1);
    const out = await renderOffline(off);
    return this._trim(out);
  }

  /**
   * Se queda con el sonido (mono, sin el silencio del final y con un fundido
   * de 5 ms) y con cuánto manda al eco: la mitad de memoria que guardar las
   * dos pistas, y suena igual.
   */
  _trim(buf) {
    const a = buf.getChannelData(0);
    const b = buf.getChannelData(1);
    let last = -1;
    for (let i = buf.length - 1; i >= 0; i--) {
      if (Math.abs(a[i]) > 2e-4) {
        last = i;
        break;
      }
    }
    if (last < 0) return null;
    let ea = 0;
    let eb = 0;
    for (let i = 0; i < buf.length; i++) {
      ea += a[i] * a[i];
      eb += b[i] * b[i];
    }
    const len = Math.min(buf.length, last + 256);
    const out = this.ctx.createBuffer(1, len, buf.sampleRate);
    const d = out.getChannelData(0);
    d.set(a.subarray(0, len));
    const fade = Math.min(len, 256);
    for (let i = 0; i < fade; i++) d[len - 1 - i] *= i / fade;
    return { buf: out, rev: ea > 0 ? Math.min(2, Math.sqrt(eb / ea)) : 0 };
  }

  _store(key, baked) {
    this._cache.set(key, baked);
    this._bytes += baked.buf.length * 4;
    while (this._bytes > BUDGET && this._cache.size > 1) {
      const [k0, b0] = this._cache.entries().next().value;
      this._cache.delete(k0);
      this._bytes -= b0.buf.length * 4;
    }
  }

  _noiseBuffer() {
    const ctx = this.ctx;
    const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  /**
   * Eco de sala de piedra en estéreo: unas primeras reflexiones distintas en
   * cada oído y una cola que se oscurece al apagarse (los agudos se pierden antes).
   */
  _impulse(seconds) {
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const n = Math.floor(sr * seconds);
    const b = ctx.createBuffer(2, n, sr);
    const pre = Math.floor(0.012 * sr);
    const rt60 = 2.1;
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let lp = 0;
      for (let i = pre; i < n; i++) {
        const x = (i - pre) / sr;
        const env = Math.exp((-6.9 * x) / rt60) * Math.min(1, x / 0.025);
        const a = Math.min(0.9, 0.12 + x * 0.55); // más apagada cuanto más tarde
        lp = lp * a + (Math.random() * 2 - 1) * (1 - a);
        d[i] = lp * env * Math.sqrt((1 + a) / (1 - a));
      }
      // Primeras reflexiones (paredes cercanas), distintas a cada lado
      for (let k = 0; k < 8; k++) {
        const at = pre + Math.floor((0.004 + Math.random() * 0.075) * sr);
        const amp = (0.9 - k * 0.08) * (Math.random() < 0.5 ? -1 : 1);
        for (let j = 0; j < 24 && at + j < n; j++) d[at + j] += amp * (1 - j / 24) * (j % 2 ? -0.4 : 1);
      }
    }
    return b;
  }

  // ------------------------------------------------- escucha de la partida

  /** Aviso de la partida (el mismo que va al recuadro de avisos). */
  onEvent(evt) {
    if (!this.ctx) return;
    // Avisos con sonido propio (conquista, guerra, alianza, desembarco…)
    if (evt.sfx) {
      // Te atacan: un cuerno suave, como mucho uno cada 20 s (aunque te ataquen muchos)
      if (evt.sfx === 'war') {
        this._warUntil = performance.now() + 30000;
        this.play('defensa', 0.85, 20000);
        return;
      }
      // Los que llegan en ráfaga (capturas, monedas, conquistas) se espacian y
      // bajan de volumen cuanto más se repiten: conquistando mucho saturaban
      if (BURSTY.has(evt.sfx)) {
        const now = performance.now();
        const seen = (this._bursts ??= new Map());
        const list = (seen.get(evt.sfx) || []).filter((t) => now - t < 8000);
        if (now - (list[list.length - 1] || 0) < 1100) return;
        list.push(now);
        seen.set(evt.sfx, list);
        this.play(evt.sfx, 0.9 / (1 + 0.55 * (list.length - 1)), 0);
        return;
      }
      this.play(evt.sfx, 1, evt.sfx === 'fall' ? 3000 : 250);
      return;
    }
    if (evt.kind === 'request') this.play('ding', 0.6, 400);
    else if (evt.feedback && evt.kind === 'warn') this.play('error', 0.7, 300);
    else if (evt.feedback) return;
    else if (evt.kind === 'danger') this.play('alert', 0.7, 12000);
    else if (evt.kind === 'good') this.play('chime', 0.7, 500);
  }

  /**
   * Cada fotograma: mira qué ha pasado en la partida y suena lo que toca.
   * Lo lejano suena flojo, apagado y con más eco; lo que queda muy fuera de
   * la vista, nada. Lo de la izquierda de la pantalla, por la izquierda.
   */
  update(game, camera, human, demo, ranked = false) {
    this._inGame = !!game && !demo;
    if (!this.ctx) return;
    if (!this._inGame) {
      this.setMood(this._menuMood || 'menu');
      return;
    }
    const now = performance.now();
    // Partida nueva: se hornean sus efectos sin prisa (tras el tirón de la entrada)
    if (game !== this._warmGame) {
      this._warmGame = game;
      setTimeout(() => this._warmGame === game && this.prewarm(PREWARM_GAME), 1500);
      setTimeout(() => this._warmGame === game && this.prewarm(PREWARM_GAME2), 9000);
    }
    // Música: en guerra mientras luchas contra una nación (o te atacan), y
    // un rato después; si no, calma
    // (las clasificatorias, con la orquesta de Competitivo: 'duelo' y 'gesta')
    const calm = ranked ? 'duelo' : 'calma';
    if (game.phase === 'spawn' || !human) this.setMood(calm);
    else {
      if (now > this._warCheck) {
        this._warCheck = now + 500;
        if (human.alive && atWar(game, human)) this._warUntil = Math.max(this._warUntil, now + 20000);
      }
      this.setMood(now < this._warUntil && game.phase !== 'ended' ? (ranked ? 'gesta' : 'guerra') : calm);
    }
    // (doc-2.8) Cuenta atrás de la victoria por dominio: un aviso al empezar
    // (campanas si eres tú) y un tambor por segundo en los 10 últimos
    const dm = game.phase === 'playing' ? game.dominion : null;
    const dk = dm ? `${dm.id}:${dm.since}` : '';
    if (dk !== this._domKey) {
      this._domKey = dk;
      this._domLeft = null;
      if (dm) this.play(human && dm.id === human.id ? 'chime' : 'alert', 1, 0);
    }
    if (dm) {
      const left = game.dominionLeft();
      if (left <= 10 && left > 0 && left !== this._domLeft) {
        this._domLeft = left;
        this.play('tick', 0.8, 0);
      }
    }
    const map = game.map;
    const halfW = camera.viewW / camera.zoom / 2;
    const cx = camera.x + halfW;
    const cy = camera.y + camera.viewH / camera.zoom / 2;
    const span = Math.max(camera.viewW, camera.viewH) / camera.zoom;
    const wide = camera.zoom > 0.5 ? 0 : 0.25;
    const hear = (x, y) => {
      const d = Math.hypot(x - cx, y - cy) / span;
      if (d > 1.2) return null;
      return {
        vol: Math.min(1, 1.25 - d) * (wide ? 0.7 : 1),
        pan: Math.max(-0.85, Math.min(0.85, ((x - cx) / halfW) * 0.7)),
        far: Math.min(1, Math.max(0, (d - 0.3) / 0.9) + wide),
      };
    };
    const at = (name, x, y, k, gap) => {
      const h = hear(x, y);
      if (h) this.play(name, h.vol * k, gap, h);
    };
    for (const e of game.effects) {
      if (this._seenFx.has(e)) continue;
      this._seenFx.add(e);
      if (game.ticks - e.tick > 5) continue;
      if (e.kind === 'boom') at(e.r > CONFIG.missileRadius * 1.5 ? 'boomGrande' : 'boom', e.x, e.y, 1, 120);
      else if (e.kind === 'intercept' || e.kind === 'miss') at('intercept', e.x, e.y, 1, 120);
      // (doc-2.18) Solo si el oro es tuyo: el tren de otro que para en tu estación no te paga
      else if (e.kind === 'train' && human && e.owner === human.id) at('coin', e.x, e.y, 0.5, 700);
    }
    for (const m of game.missiles) {
      if (this._seenMissile.has(m)) continue;
      this._seenMissile.add(m);
      const x = map.x(m.from) + 0.5;
      const y = map.y(m.from) + 0.5;
      // Los tuyos se oyen siempre (desde su lado de la pantalla)
      if (human && m.owner === human.id) this.play('missile', 0.9, 200, { pan: hear(x, y)?.pan ?? 0 });
      else at('missile', x, y, 0.8, 200);
    }
    for (const ws of game.warships) {
      if (this._shots.get(ws) === ws.fireTick || ws.fireTick < game.ticks - 3) continue;
      this._shots.set(ws, ws.fireTick);
      at('cannon', map.x(ws.tile), map.y(ws.tile), 0.7, 150);
    }
    if (human) {
      const builtNow = human.stats.built;
      const prev = this._prev;
      const same = prev && prev.game === game;
      if (same) {
        if (builtNow > prev.built) this.play('build', 0.8, 150);
        // Obra tuya terminada (nueva o subida de nivel): el sonido de su tipo.
        // Se cuenta lo que terminan tus obras (stats.finished), no los
        // edificios activos: al capturar decenas sonaba uno por cada uno
        if ((human.stats.finished || 0) > prev.finished) {
          const k = human.stats.lastFinished;
          if (BUILT_SFX[k]) this.play(BUILT_SFX[k], 0.75, 300);
        }
        if (human.boatCount > prev.boats) this.play('boat', 0.7, 300);
        if (human.spawned && !prev.spawned) this.play('despliegue', 0.9, 500);
        if (prev.alive && !human.alive) this.play('defeat', 1, 0);
      }
      // Una orden de ataque nueva: un aviso corto (más suave contra tierra libre
      // o colonias). Nada mientras avanza ni al perder casillas: la música ya
      // pasa a «guerra»; así, atacar o defenderse mucho no se vuelve molesto.
      for (const atk of human.attacks.values()) {
        if (atk.retreatAt && !this._seenRetreat.has(atk)) {
          this._seenRetreat.add(atk);
          this.play('retirada', 0.7, 3000);
        }
        if (this._seenAtk.has(atk)) continue;
        this._seenAtk.add(atk);
        const target = atk.targetId ? game.players[atk.targetId] : null;
        this._cue(!target || target.weak ? 'expandir' : 'ataque', now);
      }
      this._prev = { game, built: builtNow, finished: human.stats.finished || 0, boats: human.boatCount, tiles: human.tiles, spawned: human.spawned, alive: human.alive };
      if (game.phase === 'ended' && !this._ended) {
        this._ended = true;
        const won = game.winner === human || !!(game.winningAlliance && game.winningAlliance.includes(human));
        if (human.alive || won) this.play(won ? 'victory' : 'defeat', 1, 0);
      } else if (game.phase !== 'ended') this._ended = false;
    }
  }

  /**
   * Aviso de una orden de ataque: como mucho uno cada 0,9 s y cada vez más
   * flojo si se amontonan (diez órdenes seguidas no suenan como diez).
   */
  _cue(name, now) {
    this._cues = this._cues.filter((t) => now - t < 6000);
    const vol = 0.75 / (1 + 0.45 * this._cues.length);
    if (now - (this._last.get('aviso-ataque') || 0) < 900) return;
    this._last.set('aviso-ataque', now);
    this._cues.push(now);
    this.play(name, vol, 0);
  }
}

/** Avisos con sonido que pueden llegar muchos seguidos (se espacian y se atenúan). */
const BURSTY = new Set(['capture', 'coin', 'coins', 'conquer', 'conquerColony', 'land', 'sink']);

/** ¿Lucha el humano contra una nación (no una colonia), atacando o atacado? */
function atWar(game, human) {
  for (const atk of human.attacks.values()) {
    if (atk.done || !atk.targetId) continue;
    const t = game.players[atk.targetId];
    if (t && !t.weak) return true;
  }
  for (const atk of game.attacks) {
    if (atk.done || atk.targetId !== human.id) continue;
    if (!atk.attacker.weak) return true;
  }
  return false;
}

/** Segundos que la música se aparta para estos efectos. */
const DUCK = { conquer: 2.2, victory: 4.5, defeat: 4, start: 2, nivel: 2.5, alliance: 1.2, betray: 1.4, apertura: 3.2, presentacion: 2, nivelSube: 1.8, rango: 2.8, portonAbre: 1.9 };

/** Tintineo de una moneda: parciales inarmónicos de metal y el roce del canto. */
function tink(s, t, f, v, reverb = 0) {
  s._tone(t, 'sine', f, f, 0.22, 0.07 * v, { reverb, attack: 0.001 });
  s._tone(t, 'sine', f * 2.76, f * 2.76, 0.1, 0.03 * v, { attack: 0.001 });
  s._tone(t, 'sine', f * 5.4, f * 5.4, 0.05, 0.014 * v, { attack: 0.001 });
  s._noiseBurst(t, 'highpass', 8000, 7000, 0.012, 0.05 * v, { attack: 0.001 });
}

/** Cascotes que caen tras una explosión. */
function debris(s, t, v, n, from, spread) {
  for (let i = 0; i < n; i++) {
    const d = from + Math.random() * spread;
    s._noiseBurst(t + d, 'bandpass', 1400 + Math.random() * 2600, 800, 0.035 + Math.random() * 0.03, (0.03 + Math.random() * 0.04) * v, { q: 2.5 });
  }
}

/** Recetas de efectos: (mesa, momento, volumen). */
export const SFX = {
  // ---- apertura
  // Presentación de la partida: redoble que crece, golpe y acorde de cuernos
  presentacion: (s, t, v) => {
    for (let i = 0; i < 12; i++) s.ins.drum(s.sfxBus, t + i * 0.06, 'caja', (0.1 + i * 0.035) * v);
    s.ins.drum(s.sfxBus, t + 0.74, 'grande', 0.75 * v);
    s.ins.drum(s.sfxBus, t + 0.74, 'gong', 0.35 * v);
    s.ins.horn(s.sfxBus, t + 0.76, midi('D4'), 1.2, 0.12 * v, { rev: 0.5 });
    s.ins.horn(s.sfxBus, t + 0.76, midi('A4'), 1.2, 0.1 * v, { rev: 0.5 });
    s.ins.choir(s.sfxBus, t + 0.76, [midi('D3'), midi('A3')], 1.8, 0.12 * v, { attack: 0.25 });
  },
  // Mientras carga: un amanecer en las trincheras (coro grave que crece, un
  // tambor lejano y una llamada de cuerno suave que se pierde a lo lejos)
  carga: (s, t, v) => {
    s.ins.choir(s.sfxBus, t, [midi('D3'), midi('A3')], 3.6, 0.1 * v, { attack: 1.3, rev: 0.7 });
    s.ins.drum(s.sfxBus, t + 0.15, 'grande', 0.35 * v);
    s.ins.softHorn(s.sfxBus, t + 0.9, midi('D4'), 0.7, 0.11 * v, { rev: 0.6 });
    s.ins.softHorn(s.sfxBus, t + 1.6, midi('A4'), 1.5, 0.1 * v, { rev: 0.7 });
    s.ins.bell(s.sfxBus, t + 2.3, midi('D5'), 0.16 * v, { rev: 0.7, dur: 2.4 });
  },
  // Se abren las puertas y se despliega el menú: golpe y gong, un rasgueo de
  // laúd en re mayor, fanfarria de cuernos y el coro que la sostiene
  apertura: (s, t, v) => {
    s.ins.drum(s.sfxBus, t, 'grande', 0.85 * v);
    s.ins.drum(s.sfxBus, t, 'gong', 0.55 * v);
    [midi('D3'), midi('A3'), midi('D4'), midi('F#4'), midi('A4')].forEach((m, i) => s.ins.pluck(s.sfxBus, t + 0.04 + i * 0.035, m, 0.24 * v, { rev: 0.45 }));
    [['D4', 0.22, 0.16], ['A4', 0.4, 0.16], ['D5', 0.58, 1.5]].forEach(([n, d, l]) => s.ins.horn(s.sfxBus, t + d, midi(n), l, 0.16 * v, { rev: 0.5 }));
    s.ins.choir(s.sfxBus, t + 0.58, [midi('D3'), midi('A3'), midi('D4'), midi('F#4')], 2.2, 0.17 * v, { attack: 0.35, rev: 0.6 });
    s.ins.bell(s.sfxBus, t + 0.58, midi('D5'), 0.2 * v, { dur: 2.6 });
  },

  // Portón de Competitivo (porton.js). Se cierra: portazo de madera gruesa, el
  // golpe grave que deja en el suelo y el pestillo de hierro
  portonCierra: (s, t, v) => {
    const k = t + 0.31; // las hojas tardan 0,34 s en juntarse
    s._noiseBurst(t, 'bandpass', 460, 1500, 0.32, 0.05 * v, { q: 1.2, attack: 0.16 });
    s.ins.drum(s.sfxBus, k, 'grande', 0.95 * v);
    s._tone(k, 'sine', 72, 38, 0.45, 0.3 * v, { reverb: 0.3 });
    s._noiseBurst(k, 'lowpass', 420, 140, 0.22, 0.3 * v, { reverb: 0.35 });
    s.ins.drum(s.sfxBus, k + 0.02, 'madera', 0.5 * v);
    s._noiseBurst(k + 0.09, 'highpass', 3600, 3000, 0.03, 0.1 * v);
    s._tone(k + 0.09, 'triangle', 640, 520, 0.09, 0.05 * v, { reverb: 0.3 });
  },
  // El cerrojo: dos dientes de la corona que saltan y los pasadores, que se
  // recogen con un golpe de hierro (0,24 s antes de que el portón ceda)
  portonCerrojo: (s, t, v) => {
    for (const d of [0, 0.075]) {
      s._noiseBurst(t + d, 'highpass', 3800, 3200, 0.022, 0.09 * v);
      s._tone(t + d, 'triangle', 980, 760, 0.05, 0.035 * v, { reverb: 0.25 });
    }
    const k = t + 0.16;
    s.ins.drum(s.sfxBus, k, 'madera', 0.42 * v);
    s._tone(k, 'sine', 150, 84, 0.2, 0.16 * v, { reverb: 0.3 });
    s._noiseBurst(k, 'bandpass', 1500, 700, 0.07, 0.09 * v, { q: 2.5, reverb: 0.3 });
    s._tone(k + 0.01, 'triangle', 520, 400, 0.12, 0.04 * v, { reverb: 0.35 });
  },
  // Se abre: los goznes crujen, sube el coro y entra la llamada de cuernos en
  // re (la misma quinta con la que empieza el tema de Competitivo). Las hojas
  // tardan 0,94 s en girar: el acorde cae cuando ya dejan ver la página
  portonAbre: (s, t, v) => {
    s._noiseBurst(t, 'bandpass', 250, 620, 0.86, 0.07 * v, { q: 7, attack: 0.24 });
    s._noiseBurst(t + 0.16, 'bandpass', 900, 380, 0.6, 0.035 * v, { q: 9, attack: 0.18 });
    s.ins.drum(s.sfxBus, t + 0.04, 'grande', 0.6 * v);
    s.ins.choir(s.sfxBus, t + 0.05, [midi('D3'), midi('A3'), midi('D4')], 2.4, 0.15 * v, { attack: 0.55, rev: 0.65 });
    [['D4', 0.12, 0.22], ['A4', 0.34, 0.22], ['D5', 0.56, 1.4]].forEach(([n, d, l]) => s.ins.horn(s.sfxBus, t + d, midi(n), l, 0.15 * v, { rev: 0.55 }));
    s.ins.horn(s.sfxBus, t + 0.56, midi('A4'), 1.4, 0.09 * v, { rev: 0.55 });
    s.ins.drum(s.sfxBus, t + 0.56, 'grande', 0.7 * v);
    s.ins.bell(s.sfxBus, t + 0.56, midi('D5'), 0.14 * v, { dur: 2.4 });
  },

  // ---- menú
  // Madera: un golpe seco y corto (botones)
  click: (s, t, v) => {
    s.ins.drum(s.sfxBus, t, 'madera', 0.32 * v);
    s._noiseBurst(t, 'highpass', 5200, 4200, 0.012, 0.035 * v, { attack: 0.001 });
  },
  // Pasar el ratón por encima: un roce casi inaudible
  hover: (s, t, v) => s._noiseBurst(t, 'bandpass', 2400, 2900, 0.035, 0.05 * v, { q: 3 }),
  // Pestañas: pergamino que se pasa
  pagina: (s, t, v) => {
    s._noiseBurst(t, 'bandpass', 1100, 3800, 0.2, 0.16 * v, { q: 0.8, attack: 0.05 });
    s._noiseBurst(t + 0.13, 'highpass', 5000, 4000, 0.04, 0.05 * v);
  },
  // Diálogo: se despliega (soplo que sube y golpe suave); al cerrar, al revés
  abrir: (s, t, v) => {
    s._noiseBurst(t, 'bandpass', 700, 2600, 0.24, 0.12 * v, { q: 0.9, attack: 0.08 });
    s._tone(t + 0.18, 'sine', 180, 120, 0.12, 0.12 * v);
  },
  cerrar: (s, t, v) => s._noiseBurst(t, 'bandpass', 2400, 700, 0.18, 0.1 * v, { q: 0.9, attack: 0.03 }),
  // Cancelar o salir de una espera: dos notas de laúd que bajan
  cancelar: (s, t, v) => {
    s.ins.drum(s.sfxBus, t, 'madera', 0.3 * v);
    s.ins.pluck(s.sfxBus, t + 0.01, midi('A4'), 0.2 * v, { rev: 0.2, dur: 0.5 });
    s.ins.pluck(s.sfxBus, t + 0.09, midi('D4'), 0.2 * v, { rev: 0.25, dur: 0.7 });
  },
  // Interruptor: pestillo de metal
  interruptorOn: (s, t, v) => {
    s._noiseBurst(t, 'highpass', 4000, 3500, 0.02, 0.12 * v);
    s._tone(t + 0.01, 'triangle', 1500, 1700, 0.05, 0.08 * v);
  },
  interruptorOff: (s, t, v) => {
    s._noiseBurst(t, 'highpass', 3500, 3000, 0.02, 0.1 * v);
    s._tone(t + 0.01, 'triangle', 1300, 1050, 0.05, 0.07 * v);
  },
  // Elegir un modo de juego: tambor de guerra y un acorde de laúd
  elegir: (s, t, v) => {
    s.ins.drum(s.sfxBus, t, 'grande', 0.35 * v);
    [midi('D3'), midi('A3'), midi('D4'), midi('F4')].forEach((m, i) => s.ins.pluck(s.sfxBus, t + 0.02 + i * 0.035, m, 0.22 * v, { rev: 0.4 }));
  },
  // Equipar: espada que se desenvaina
  equipar: (s, t, v) => {
    s._noiseBurst(t, 'bandpass', 1800, 6500, 0.32, 0.14 * v, { q: 5, attack: 0.04 });
    s.ins.clash(s.sfxBus, t + 0.3, 0.45 * v, { rev: 0.45 });
  },
  // «Estoy listo»: tambor y nota de cuerno
  listo: (s, t, v) => {
    s.ins.drum(s.sfxBus, t, 'grande', 0.6 * v);
    s.ins.horn(s.sfxBus, t + 0.05, midi('A3'), 0.45, 0.16 * v);
  },
  // Cuenta atrás de la sala: un tambor por segundo
  cuenta: (s, t, v) => s.ins.drum(s.sfxBus, t, 'tambor', 0.9 * v),
  // Subes de nivel: fanfarria de cuernos con campana
  nivel: (s, t, v) => {
    [['D4', 0, 0.16], ['A4', 0.16, 0.16], ['D5', 0.32, 0.9]].forEach(([n, d, l]) => s.ins.horn(s.sfxBus, t + d, midi(n), l, 0.2 * v, { rev: 0.45 }));
    s.ins.bell(s.sfxBus, t + 0.32, midi('D5'), 0.35 * v);
    s.ins.drum(s.sfxBus, t + 0.32, 'grande', 0.6 * v);
  },
  logro: (s, t, v) => {
    s.ins.bell(s.sfxBus, t, midi('A5'), 0.3 * v);
    [midi('D4'), midi('F4'), midi('A4'), midi('D5')].forEach((m, i) => s.ins.pluck(s.sfxBus, t + 0.05 + i * 0.06, m, 0.3 * v, { rev: 0.45 }));
  },
  error: (s, t, v) => {
    s._tone(t, 'triangle', 220, 200, 0.12, 0.12 * v);
    s._tone(t + 0.1, 'triangle', 185, 170, 0.16, 0.1 * v);
  },

  // ---- progreso y recompensas
  // Reclamar un premio: campanilla clara con un arpegio de chispas
  reclamar: (s, t, v) => {
    s.ins.bell(s.sfxBus, t, midi('E6'), 0.2 * v, { dur: 0.8, rev: 0.4 });
    [2093, 2637, 3136, 4186].forEach((f, i) => s._tone(t + 0.03 + i * 0.045, 'sine', f, f, 0.22, 0.06 * v, { reverb: 0.35 }));
    s._noiseBurst(t + 0.02, 'highpass', 6500, 9000, 0.28, 0.035 * v, { attack: 0.03 });
  },
  // Monedas que vuelan al contador: cascada de tintineos pequeños que se
  // apaga y una última moneda que suena más clara
  monedas: (s, t, v) => {
    for (let i = 0; i < 11; i++) {
      const d = i * 0.052 + Math.random() * 0.018;
      const f = 1900 + Math.random() * 1500;
      const l = (1 - i / 15) * v;
      s._tone(t + d, 'sine', f, f, 0.12, 0.075 * l);
      s._tone(t + d, 'sine', f * 2.76, f * 2.76, 0.05, 0.03 * l);
      s._noiseBurst(t + d, 'highpass', 7000, 6000, 0.015, 0.07 * l);
    }
    s._tone(t + 0.6, 'sine', 2637, 2637, 0.35, 0.07 * v, { reverb: 0.4 });
  },
  // Se abre un cofre: crujido de madera, golpe de la tapa, brillo mágico que
  // sube y un estallido suave con campana
  cofreAbre: (s, t, v) => {
    for (let i = 0; i < 12; i++) s._noiseBurst(t + i * 0.022 + Math.random() * 0.008, 'bandpass', 620 + i * 18, 560, 0.03, 0.06 * v, { q: 6 });
    s._tone(t, 'sawtooth', 95, 128, 0.28, 0.018 * v, { attack: 0.05 });
    s.ins.drum(s.sfxBus, t + 0.3, 'madera', 0.4 * v);
    s._tone(t + 0.3, 'sine', 130, 60, 0.22, 0.28 * v);
    s._noiseBurst(t + 0.3, 'highpass', 3000, 9000, 0.65, 0.05 * v, { attack: 0.4 });
    [midi('D5'), midi('F#5'), midi('A5'), midi('D6'), midi('F#6'), midi('A6')].forEach((m, i) => s.ins.pluck(s.sfxBus, t + 0.36 + i * 0.07, m, 0.16 * v, { rev: 0.55, dur: 1.2, bright: 4200 }));
    s._noiseBurst(t + 0.82, 'lowpass', 2600, 380, 0.4, 0.12 * v, { attack: 0.02, reverb: 0.4 });
    s.ins.bell(s.sfxBus, t + 0.82, midi('D6'), 0.2 * v, { dur: 1.4, rev: 0.6 });
  },
  // El cofre cae y golpea el suelo: golpe sordo de madera, retumbe y polvo
  cofreCae: (s, t, v) => {
    s.ins.drum(s.sfxBus, t, 'madera', 0.55 * v);
    s._tone(t, 'sine', 120, 42, 0.26, 0.3 * v);
    s._noiseBurst(t, 'lowpass', 1100, 220, 0.32, 0.12 * v);
  },
  // Carga antes de abrirse: traqueteo de la tapa que se acelera y un brillo que sube
  cofreCarga: (s, t, v) => {
    for (let i = 0; i < 10; i++) {
      const d = 1.05 * (1 - (1 - i / 10) ** 1.7);
      s._noiseBurst(t + d, 'bandpass', 680 + i * 45, 560, 0.035, (0.035 + i * 0.008) * v, { q: 5 });
    }
    s._tone(t + 0.1, 'sine', 520, 2100, 1.05, 0.028 * v, { attack: 0.85, reverb: 0.45 });
    s._noiseBurst(t + 0.3, 'highpass', 4000, 9000, 0.85, 0.03 * v, { attack: 0.7, reverb: 0.3 });
  },
  // Premio épico o legendario: llamada corta de cuernos, coro y campana
  cofreRaro: (s, t, v) => {
    [['A4', 0, 0.1], ['D5', 0.1, 0.1], ['F#5', 0.2, 0.1]].forEach(([n, d, l]) => s.ins.horn(s.sfxBus, t + d, midi(n), l, 0.14 * v));
    s.ins.horn(s.sfxBus, t + 0.3, midi('A5'), 0.9, 0.16 * v, { rev: 0.5 });
    s.ins.choir(s.sfxBus, t + 0.3, [midi('D4'), midi('A4'), midi('D5'), midi('F#5')], 1, 0.14 * v, { attack: 0.15 });
    s.ins.bell(s.sfxBus, t + 0.3, midi('D6'), 0.22 * v, { dur: 1.6, rev: 0.6 });
    [2349, 2960, 3520, 4699, 5920].forEach((f, i) => s._tone(t + 0.36 + i * 0.06, 'sine', f, f, 0.3, 0.03 * v, { reverb: 0.5 }));
  },
  // Compra hecha: mecanismo de caja registradora, cajón y dos campanillas
  compra: (s, t, v) => {
    s._noiseBurst(t, 'bandpass', 3200, 2600, 0.03, 0.14 * v, { q: 3 });
    s._tone(t, 'triangle', 900, 700, 0.04, 0.06 * v);
    s._noiseBurst(t + 0.07, 'bandpass', 2400, 1800, 0.06, 0.1 * v, { q: 2 });
    s._tone(t + 0.07, 'sine', 220, 150, 0.08, 0.12 * v);
    s.ins.bell(s.sfxBus, t + 0.12, midi('B5'), 0.18 * v, { dur: 0.8, rev: 0.35 });
    s.ins.bell(s.sfxBus, t + 0.2, midi('E6'), 0.2 * v, { dur: 1, rev: 0.4 });
  },
  // Subes de nivel (pantalla de progreso): arpegio de cuernos que sube, laúd
  // y un platillo de chispas
  nivelSube: (s, t, v) => {
    [['D4', 0, 0.12], ['F#4', 0.12, 0.12], ['A4', 0.24, 0.12]].forEach(([n, d, l]) => s.ins.horn(s.sfxBus, t + d, midi(n), l, 0.16 * v));
    s.ins.horn(s.sfxBus, t + 0.36, midi('D5'), 0.8, 0.18 * v, { rev: 0.5 });
    s.ins.horn(s.sfxBus, t + 0.36, midi('A4'), 0.8, 0.12 * v, { rev: 0.5 });
    s.ins.drum(s.sfxBus, t + 0.36, 'grande', 0.5 * v);
    [midi('D4'), midi('A4'), midi('D5'), midi('F#5')].forEach((m, i) => s.ins.pluck(s.sfxBus, t + 0.38 + i * 0.04, m, 0.2 * v, { rev: 0.45 }));
    s._noiseBurst(t + 0.36, 'highpass', 5000, 8000, 0.7, 0.05 * v, { attack: 0.02, reverb: 0.3 });
    s.ins.bell(s.sfxBus, t + 0.4, midi('A5'), 0.16 * v, { dur: 1.2 });
  },
  // Nuevo rango militar: redoble que crece, llamada de cuernos y golpe con
  // gong, acorde de cuernos y coro, campana y chispas
  rango: (s, t, v) => {
    for (let i = 0; i < 9; i++) s.ins.drum(s.sfxBus, t + i * 0.045, 'caja', (0.1 + i * 0.035) * v);
    [['A4', 0.42, 0.12], ['D5', 0.56, 0.12], ['F#5', 0.7, 0.12]].forEach(([n, d, l]) => s.ins.horn(s.sfxBus, t + d, midi(n), l, 0.15 * v));
    s.ins.drum(s.sfxBus, t + 0.84, 'grande', 0.8 * v);
    s.ins.drum(s.sfxBus, t + 0.84, 'gong', 0.25 * v);
    s.ins.horn(s.sfxBus, t + 0.84, midi('D5'), 1, 0.18 * v, { rev: 0.5 });
    s.ins.horn(s.sfxBus, t + 0.84, midi('A4'), 1, 0.13 * v, { rev: 0.5 });
    s.ins.choir(s.sfxBus, t + 0.84, [midi('D3'), midi('A3'), midi('D4'), midi('F#4')], 1.2, 0.18 * v, { attack: 0.2 });
    s.ins.bell(s.sfxBus, t + 0.84, midi('D6'), 0.22 * v, { dur: 1.5 });
    [2349, 2960, 3520, 4699].forEach((f, i) => s._tone(t + 0.95 + i * 0.07, 'sine', f, f, 0.3, 0.035 * v, { reverb: 0.5 }));
  },
  // PL al contar en el final de una clasificatoria: punteo agudo (suben) o grave (bajan)
  plSube: (s, t, v) => s.ins.pluck(s.sfxBus, t, midi('A5'), 0.07 * v, { rev: 0.2, dur: 0.6 }),
  plBaja: (s, t, v) => s.ins.pluck(s.sfxBus, t, midi('D4'), 0.08 * v, { rev: 0.2, dur: 0.6 }),
  // Bajar de división: cuerno que cae y golpe sordo
  descenso: (s, t, v) => {
    s.ins.horn(s.sfxBus, t, midi('A4'), 0.45, 0.12 * v, { rev: 0.4 });
    s.ins.horn(s.sfxBus, t + 0.4, midi('E4'), 0.9, 0.13 * v, { rev: 0.5 });
    s.ins.drum(s.sfxBus, t + 0.4, 'grande', 0.5 * v);
    s.ins.bell(s.sfxBus, t + 0.42, midi('D4'), 0.12 * v, { rev: 0.6, dur: 2 });
  },
  // Misión cumplida: toque de madera y un «ding» de dos notas
  misionHecha: (s, t, v) => {
    s.ins.drum(s.sfxBus, t, 'madera', 0.18 * v);
    s._tone(t + 0.03, 'sine', 1760, 1760, 0.2, 0.08 * v, { reverb: 0.25 });
    s._tone(t + 0.09, 'sine', 2637, 2637, 0.24, 0.07 * v, { reverb: 0.3 });
  },
  // Bloqueado: golpe sordo y corto (sin la insistencia del error)
  bloqueado: (s, t, v) => {
    s._tone(t, 'sine', 170, 90, 0.18, 0.22 * v);
    s._noiseBurst(t, 'lowpass', 700, 200, 0.1, 0.12 * v);
    s._tone(t, 'triangle', 240, 190, 0.06, 0.05 * v);
  },

  // ---- construcción
  // Obras: martillo sobre madera, dos golpes
  build: (s, t, v) => {
    for (const [d, l] of [[0, 1], [0.17, 0.82]]) {
      s._noiseBurst(t + d, 'highpass', 4200, 3000, 0.012, 0.16 * l * v, { attack: 0.001 });
      s._tone(t + d, 'sine', 310, 150, 0.09, 0.3 * l * v);
      s._noiseBurst(t + d, 'bandpass', 880, 760, 0.13, 0.2 * l * v, { q: 7, reverb: 0.15 });
      s._noiseBurst(t + d, 'bandpass', 1800, 1200, 0.05, 0.16 * l * v, { q: 2 });
    }
  },
  built: (s, t, v) => {
    s._tone(t, 'sine', 660, 660, 0.7, 0.13 * v, { reverb: 0.5 });
    s._tone(t + 0.09, 'sine', 990, 990, 0.8, 0.1 * v, { reverb: 0.5 });
  },
  // Ciudad: campana de iglesia; puerto: campana de barco (más aguda y corta)
  campana: (s, t, v) => s.ins.bell(s.sfxBus, t, midi('G4'), 0.4 * v, { dur: 3 }),
  campanaPuerto: (s, t, v) => {
    s.ins.bell(s.sfxBus, t, midi('E6'), 0.32 * v, { dur: 1.2 });
    s.ins.bell(s.sfxBus, t + 0.22, midi('E6'), 0.26 * v, { dur: 1.4 });
  },
  // Fábrica: yunque (metal con eco)
  yunque: (s, t, v) => {
    for (const d of [0, 0.22]) {
      s.ins.clash(s.sfxBus, t + d, 0.6 * v, { rev: 0.3 });
      s._tone(t + d, 'sine', 1050, 1040, 0.5, 0.08 * v, { reverb: 0.3 });
    }
  },
  // Puesto defensivo: piedra que encaja
  piedra: (s, t, v) => {
    s._noiseBurst(t, 'lowpass', 900, 200, 0.22, 0.35 * v);
    s._tone(t, 'sine', 110, 60, 0.25, 0.4 * v);
    s._noiseBurst(t + 0.08, 'bandpass', 2500, 1500, 0.1, 0.08 * v, { q: 1.5 });
  },
  // Silo y antimisiles: mecanismo que se cierra
  mecanismo: (s, t, v) => {
    [0, 0.07, 0.14].forEach((d, i) => s._noiseBurst(t + d, 'bandpass', 3000 - i * 400, 2500, 0.03, 0.2 * v, { q: 4 }));
    s._tone(t + 0.2, 'sine', 180, 70, 0.35, 0.3 * v);
    s._noiseBurst(t + 0.2, 'lowpass', 1200, 200, 0.3, 0.2 * v);
  },

  // ---- parte de guerra (parón de 30 s cada 5 min de partida: src/parte-ui.js)
  // Entra el parte: el mapa que se aleja (un soplo), redoble corto de caja,
  // golpe y una llamada de cuernos que queda en el aire
  parte: (s, t, v) => {
    s._noiseBurst(t, 'bandpass', 520, 2300, 0.4, 0.07 * v, { q: 0.9, attack: 0.12 });
    for (let i = 0; i < 6; i++) s.ins.drum(s.sfxBus, t + i * 0.055, 'caja', (0.1 + i * 0.045) * v);
    s.ins.drum(s.sfxBus, t + 0.36, 'grande', 0.6 * v);
    s.ins.horn(s.sfxBus, t + 0.38, midi('D4'), 0.26, 0.11 * v, { rev: 0.5 });
    s.ins.horn(s.sfxBus, t + 0.62, midi('G4'), 0.95, 0.11 * v, { rev: 0.55 });
    s.ins.choir(s.sfxBus, t + 0.62, [midi('G3'), midi('D4')], 1.6, 0.08 * v, { attack: 0.3, rev: 0.6 });
  },
  // Alto el fuego: dos campanas suaves, un coro que se abre y un cuerno lejano (calma)
  tregua: (s, t, v) => {
    s.ins.bell(s.sfxBus, t, midi('A4'), 0.16 * v, { rev: 0.7, dur: 2.2 });
    s.ins.bell(s.sfxBus, t + 0.32, midi('E5'), 0.13 * v, { rev: 0.7, dur: 2.6 });
    s.ins.choir(s.sfxBus, t + 0.1, [midi('A3'), midi('E4')], 2.2, 0.09 * v, { attack: 0.6, rev: 0.7 });
    s.ins.softHorn(s.sfxBus, t + 0.55, midi('A4'), 1.2, 0.07 * v, { rev: 0.7 });
  },
  // Vuelve la guerra: dos golpes de tambor, acero y la llamada de cuernos
  guerra: (s, t, v) => {
    s.ins.drum(s.sfxBus, t, 'grande', 0.8 * v);
    s.ins.drum(s.sfxBus, t + 0.16, 'grande', 0.9 * v);
    s.ins.clash(s.sfxBus, t + 0.18, 0.38 * v, { rev: 0.4 });
    s.ins.horn(s.sfxBus, t + 0.2, midi('D4'), 0.9, 0.14 * v, { rev: 0.5 });
    s.ins.horn(s.sfxBus, t + 0.2, midi('A4'), 0.9, 0.11 * v, { rev: 0.5 });
  },

  // ---- batalla
  // Ordenas atacar a una nación: dos golpes apagados de tambor y una quinta de laúd
  ataque: (s, t, v) => {
    s.ins.drum(s.sfxBus, t, 'grande', 0.32 * v);
    s.ins.drum(s.sfxBus, t + 0.13, 'grande', 0.22 * v);
    s.ins.pluck(s.sfxBus, t + 0.02, midi('D3'), 0.2 * v, { rev: 0.3, dur: 1.2, bright: 1600 });
    s.ins.pluck(s.sfxBus, t + 0.05, midi('A3'), 0.16 * v, { rev: 0.3, dur: 1.2, bright: 1600 });
  },
  // A por tierra libre o una colonia: una nota de laúd y un roce de tela, casi nada
  expandir: (s, t, v) => {
    s.ins.pluck(s.sfxBus, t, midi('A3'), 0.17 * v, { rev: 0.3, dur: 1, bright: 1800 });
    s._noiseBurst(t, 'bandpass', 700, 1300, 0.16, 0.035 * v, { q: 0.9, attack: 0.04 });
  },
  // Una nación empieza a atacarte: tambor lejano y el cuerno suave, una vez
  defensa: (s, t, v) => {
    s.ins.drum(s.sfxBus, t, 'grande', 0.3 * v);
    s.ins.softHorn(s.sfxBus, t + 0.06, midi('A3'), 0.32, 0.13 * v);
    s.ins.softHorn(s.sfxBus, t + 0.4, midi('D4'), 0.8, 0.14 * v, { rev: 0.5 });
  },
  // Retirada: el cuerno suave baja
  retirada: (s, t, v) => {
    s.ins.softHorn(s.sfxBus, t, midi('A3'), 0.3, 0.14 * v);
    s.ins.softHorn(s.sfxBus, t + 0.28, midi('E3'), 0.65, 0.13 * v);
  },
  // Despliegue: estandarte clavado en la tierra (golpe y tela)
  despliegue: (s, t, v) => {
    s._tone(t, 'sine', 140, 55, 0.3, 0.5 * v);
    s._noiseBurst(t, 'lowpass', 700, 150, 0.2, 0.3 * v);
    for (let i = 0; i < 4; i++) s._noiseBurst(t + 0.14 + i * 0.07, 'bandpass', 900 + i * 150, 700, 0.07, 0.07 * v, { q: 0.8 });
    s.ins.horn(s.sfxBus, t + 0.18, midi('D4'), 0.6, 0.12 * v);
  },
  boat: (s, t, v) => {
    s._tone(t, 'sawtooth', 98, 96, 0.7, 0.05 * v, { attack: 0.08, reverb: 0.3 });
    s._tone(t, 'sine', 196, 194, 0.7, 0.07 * v, { attack: 0.08 });
    // Remos en el agua
    [0.15, 0.55].forEach((d) => s._noiseBurst(t + d, 'bandpass', 900, 400, 0.25, 0.1 * v, { q: 0.7, attack: 0.04 }));
  },
  // Lanzamiento de misil: encendido, el rugido del motor y el silbido que se aleja subiendo
  missile: (s, t, v) => {
    s._noiseBurst(t, 'lowpass', 2600, 380, 0.2, 0.24 * v, { attack: 0.002 });
    s._tone(t, 'sine', 92, 48, 0.3, 0.2 * v);
    s._noiseBurst(t + 0.04, 'lowpass', 720, 300, 1.3, 0.12 * v, { attack: 0.08 });
    s._noiseBurst(t + 0.06, 'bandpass', 300, 2600, 1.05, 0.2 * v, { q: 1.4, attack: 0.18, reverb: 0.35 });
  },
  // Explosión: chasquido, golpe de presión, retumbo grave que se arrastra y cascotes
  boom: (s, t, v) => {
    s._noiseBurst(t, 'highpass', 2600, 1300, 0.05, 0.3 * v, { attack: 0.001 });
    s._noiseBurst(t, 'lowpass', 1500, 90, 1.4, 0.55 * v, { reverb: 0.45, attack: 0.002 });
    s._tone(t, 'sine', 78, 32, 0.9, 0.5 * v, { attack: 0.002 });
    s._noiseBurst(t + 0.05, 'lowpass', 320, 60, 1.9, 0.26 * v, { attack: 0.16, reverb: 0.3 });
    debris(s, t, v, 5, 0.22, 0.75);
  },
  // Gran explosión: dos golpes, un retumbo largo y la onda que vuelve
  boomGrande: (s, t, v) => {
    s._noiseBurst(t, 'highpass', 3000, 1500, 0.06, 0.36 * v, { attack: 0.001 });
    s._noiseBurst(t, 'lowpass', 1900, 70, 2.4, 0.68 * v, { reverb: 0.55, attack: 0.002 });
    s._tone(t, 'sine', 66, 24, 1.9, 0.58 * v, { attack: 0.002 });
    s._tone(t + 0.02, 'sine', 118, 42, 0.5, 0.24 * v);
    s._noiseBurst(t + 0.1, 'lowpass', 420, 50, 3, 0.36 * v, { attack: 0.35, reverb: 0.45 });
    s._noiseBurst(t + 0.38, 'lowpass', 900, 120, 1.5, 0.2 * v, { attack: 0.18, reverb: 0.4 });
    debris(s, t, v, 9, 0.3, 1.3);
  },
  // Interceptación: el zumbido del antimisil, un estallido seco y un tañido de metal
  intercept: (s, t, v) => {
    s._tone(t, 'sawtooth', 1900, 380, 0.17, 0.05 * v);
    s._noiseBurst(t + 0.13, 'highpass', 3600, 1800, 0.04, 0.2 * v, { attack: 0.001 });
    s._noiseBurst(t + 0.13, 'bandpass', 2000, 500, 0.4, 0.2 * v, { q: 0.8, reverb: 0.4 });
    s._tone(t + 0.13, 'sine', 170, 60, 0.3, 0.17 * v);
    s._tone(t + 0.14, 'sine', 3300, 3240, 0.28, 0.025 * v, { reverb: 0.45, attack: 0.001 });
  },
  // Cañonazo de un buque: estampido, cuerpo grave y el eco sobre el agua
  cannon: (s, t, v) => {
    s._noiseBurst(t, 'highpass', 3000, 1500, 0.03, 0.2 * v, { attack: 0.001 });
    s._noiseBurst(t, 'lowpass', 1400, 180, 0.35, 0.3 * v, { reverb: 0.35, attack: 0.002 });
    s._tone(t, 'sine', 110, 42, 0.32, 0.36 * v, { attack: 0.002 });
    s._noiseBurst(t + 0.05, 'lowpass', 300, 80, 0.8, 0.1 * v, { attack: 0.08, reverb: 0.3 });
  },
  coin: (s, t, v) => {
    tink(s, t, 1568, v);
    tink(s, t + 0.075, 2093, 0.95 * v, 0.3);
  },
  // Lluvia de monedas (botín)
  coins: (s, t, v) => {
    const notes = [1568, 1760, 2093, 2349, 2637, 2093, 3136, 2637];
    notes.forEach((f, i) => tink(s, t + i * 0.055 + Math.random() * 0.02, f * (0.99 + Math.random() * 0.02), 1.2 * v, 0.25));
  },
  // Has conquistado una nación: fanfarria de cuernos, timbales, gong y coro
  conquer: (s, t, v) => {
    s.ins.drum(s.sfxBus, t, 'grande', 0.9 * v);
    [['D4', 0, 0.13], ['D4', 0.14, 0.13], ['A4', 0.28, 0.26], ['F4', 0.56, 0.13], ['A4', 0.7, 0.13]].forEach(([n, d, l]) => s.ins.horn(s.sfxBus, t + d, midi(n), l, 0.2 * v));
    s.ins.horn(s.sfxBus, t + 0.84, midi('D5'), 1.3, 0.22 * v, { rev: 0.5 });
    s.ins.horn(s.sfxBus, t + 0.84, midi('A4'), 1.3, 0.14 * v, { rev: 0.5 });
    s.ins.drum(s.sfxBus, t + 0.84, 'gong', 0.7 * v);
    s.ins.choir(s.sfxBus, t + 0.84, [midi('D3'), midi('A3'), midi('D4')], 1.8, 0.22 * v, { attack: 0.25 });
  },
  // Has conquistado una colonia: fanfarria corta
  conquerColony: (s, t, v) => {
    s.ins.drum(s.sfxBus, t, 'grande', 0.6 * v);
    s.ins.horn(s.sfxBus, t, midi('A4'), 0.14, 0.16 * v);
    s.ins.horn(s.sfxBus, t + 0.15, midi('D5'), 0.6, 0.17 * v, { rev: 0.45 });
  },
  // Una nación cae a lo lejos (no por ti): tambor apagado y campana lejana
  fall: (s, t, v) => {
    s.ins.drum(s.sfxBus, t, 'grande', 0.45 * v);
    s.ins.bell(s.sfxBus, t + 0.1, midi('D4'), 0.25 * v, { rev: 0.7, dur: 2.4 });
  },
  capture: (s, t, v) => {
    s.ins.drum(s.sfxBus, t, 'grande', 0.5 * v);
    s.ins.horn(s.sfxBus, t + 0.05, midi('E4'), 0.15, 0.13 * v);
    s.ins.horn(s.sfxBus, t + 0.2, midi('A4'), 0.5, 0.14 * v, { rev: 0.4 });
  },
  sink: (s, t, v) => {
    s._noiseBurst(t, 'lowpass', 1200, 150, 1.0, 0.35 * v, { reverb: 0.4 });
    s._tone(t + 0.1, 'sine', 160, 50, 1.0, 0.2 * v);
    s._noiseBurst(t + 0.35, 'bandpass', 600, 250, 0.8, 0.15 * v, { q: 0.6, attack: 0.2 });
    // Burbujas que suben
    for (let i = 0; i < 7; i++) {
      const f = 260 + Math.random() * 480;
      s._tone(t + 0.5 + Math.random() * 0.9, 'sine', f, f * 2.2, 0.06, 0.035 * v);
    }
  },
  land: (s, t, v) => {
    s._noiseBurst(t, 'lowpass', 1500, 300, 0.4, 0.25 * v);
    s.ins.drum(s.sfxBus, t + 0.1, 'grande', 0.5 * v);
    s.ins.shout(s.sfxBus, t + 0.2, 0.14 * v, { voices: 5, dur: 0.8 });
  },
  // Empieza la conquista (fin del despliegue): llamada de cuernos con tambores
  start: (s, t, v) => {
    [0, 0.2, 0.4].forEach((d) => s.ins.drum(s.sfxBus, t + d, 'grande', 0.7 * v));
    s.ins.horn(s.sfxBus, t + 0.4, midi('D4'), 0.25, 0.18 * v);
    s.ins.horn(s.sfxBus, t + 0.66, midi('A4'), 0.25, 0.18 * v);
    s.ins.horn(s.sfxBus, t + 0.92, midi('D5'), 1.1, 0.2 * v, { rev: 0.5 });
    s.ins.drum(s.sfxBus, t + 0.92, 'gong', 0.6 * v);
  },
  // Alianza: arpa que sube y campana
  alliance: (s, t, v) => {
    [midi('D4'), midi('F4'), midi('A4'), midi('C5'), midi('D5'), midi('F5')].forEach((m, i) => s.ins.pluck(s.sfxBus, t + i * 0.06, m, 0.3 * v, { rev: 0.5 }));
    s.ins.bell(s.sfxBus, t + 0.36, midi('A5'), 0.22 * v);
  },
  // Traición: cuernos disonantes que caen
  betray: (s, t, v) => {
    s.ins.horn(s.sfxBus, t, midi('E3'), 0.9, 0.15 * v);
    s.ins.horn(s.sfxBus, t, midi('F3'), 0.9, 0.13 * v);
    s.ins.drum(s.sfxBus, t, 'grande', 0.7 * v);
  },
  ding: (s, t, v) => s.ins.bell(s.sfxBus, t, midi('A5'), 0.22 * v, { dur: 1.6 }),
  // Últimos segundos del despliegue
  tick: (s, t, v) => s.ins.drum(s.sfxBus, t, 'tambor', 0.75 * v),
  chime: (s, t, v) => {
    s.ins.pluck(s.sfxBus, t, midi('A4'), 0.3 * v, { rev: 0.45 });
    s.ins.pluck(s.sfxBus, t + 0.1, midi('D5'), 0.28 * v, { rev: 0.45 });
  },
  // Alarma (peligro): una nota grave del cuerno suave
  alert: (s, t, v) => {
    s.ins.softHorn(s.sfxBus, t, midi('D3'), 0.55, 0.15 * v);
    s.ins.drum(s.sfxBus, t, 'grande', 0.3 * v);
  },
  // Victoria: fanfarria completa con coro, campanas y gong
  victory: (s, t, v) => {
    s.ins.drum(s.sfxBus, t, 'grande', 0.9 * v);
    [['D4', 0, 0.2], ['F4', 0.22, 0.2], ['A4', 0.44, 0.2], ['D5', 0.66, 0.42], ['C5', 1.1, 0.2], ['D5', 1.32, 1.6]].forEach(([n, d, l]) => s.ins.horn(s.sfxBus, t + d, midi(n), l, 0.2 * v, { rev: 0.5 }));
    s.ins.horn(s.sfxBus, t + 1.32, midi('A4'), 1.6, 0.14 * v, { rev: 0.5 });
    s.ins.drum(s.sfxBus, t + 1.32, 'gong', 0.8 * v);
    s.ins.choir(s.sfxBus, t + 1.32, [midi('D3'), midi('A3'), midi('D4'), midi('F#4')], 2.6, 0.24 * v, { attack: 0.3 });
    s.ins.bell(s.sfxBus, t + 1.32, midi('D5'), 0.3 * v, { dur: 3 });
  },
  // Derrota: lamento del coro y un cuerno que cae
  defeat: (s, t, v) => {
    s.ins.drum(s.sfxBus, t, 'grande', 0.7 * v);
    s.ins.choir(s.sfxBus, t, [midi('D3'), midi('F3'), midi('A3')], 2.8, 0.2 * v, { attack: 0.5 });
    [['A3', 0.2, 0.5], ['F3', 0.75, 0.5], ['D3', 1.3, 1.5]].forEach(([n, d, l]) => s.ins.horn(s.sfxBus, t + d, midi(n), l, 0.15 * v, { rev: 0.55 }));
    s.ins.bell(s.sfxBus, t + 1.3, midi('D4'), 0.28 * v, { rev: 0.7, dur: 3 });
  },
};
