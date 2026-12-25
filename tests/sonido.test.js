// Sonido (dic-2026): cada receta de efecto suena sobre un contexto de audio de
// mentira sin números rotos ni rampas exponenciales a cero (el navegador las
// rechaza y el efecto se queda mudo o cruje) y acaba en un tiempo razonable;
// el recorte suave final no pasa de 1 y deja intacto lo normal; la música
// cambia de ambiente como debe (la guerra entra con gong, la calma espera al
// final de la frase) y, al cambiar, rehace solo los compases que no han
// empezado; y el tope de voces suelta antes lo menos importante.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { Instrumentos, Musica } from '../src/musica.js';
import { Mesa, MEZCLA, SFX, Sound, softClipCurve } from '../src/sonido.js';

const PARAMS = new Set(['gain', 'frequency', 'Q', 'detune', 'playbackRate', 'pan', 'threshold', 'knee', 'ratio', 'attack', 'release', 'offset', 'delayTime']);
const finitos = (what, args) => {
  for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), `${what}(${args.join(', ')}) con un número no finito`);
};

function fakeParam(ctx) {
  const p = { value: 0 };
  for (const m of ['setValueAtTime', 'linearRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues', 'cancelAndHoldAtTime', 'setValueCurveAtTime']) {
    p[m] = (...a) => {
      finitos(m, a);
      ctx.calls++;
      return p;
    };
  }
  p.exponentialRampToValueAtTime = (v, t) => {
    finitos('exponentialRampToValueAtTime', [v, t]);
    assert.ok(v > 0, `rampa exponencial hasta ${v} (tiene que ser > 0)`);
    ctx.calls++;
    return p;
  };
  return new Proxy(p, {
    set(o, k, v) {
      if (k === 'value') finitos('value =', [v]);
      o[k] = v;
      return true;
    },
  });
}

function fakeNode(ctx) {
  const base = {
    connect: (n) => n,
    disconnect() {},
    start(t = 0) {
      finitos('start', [t]);
    },
    stop(t = 0) {
      finitos('stop', [t]);
      if (t > ctx.lastStop) ctx.lastStop = t;
    },
  };
  return new Proxy(base, {
    get(o, k) {
      if (k in o) return o[k];
      if (PARAMS.has(k)) return (o[k] = fakeParam(ctx));
      return undefined;
    },
  });
}

function fakeCtx() {
  const ctx = {
    sampleRate: 22050,
    currentTime: 0,
    state: 'running',
    calls: 0,
    lastStop: 0,
    destination: null,
    createBuffer(ch, len, sr) {
      finitos('createBuffer', [ch, len, sr]);
      assert.ok(len > 0 && len < sr * 30, `búfer de ${len} muestras`);
      const data = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: (i) => data[i] };
    },
  };
  ctx.destination = fakeNode(ctx);
  return new Proxy(ctx, {
    get(o, k) {
      if (k in o) return o[k];
      if (typeof k === 'string' && k.startsWith('create')) return () => fakeNode(ctx);
      return undefined;
    },
  });
}

test('sonido: cada efecto suena sin números rotos, con rampas válidas y acaba en menos de 9 s', () => {
  const names = Object.keys(SFX);
  assert.ok(names.length >= 50, `solo ${names.length} efectos`);
  for (const name of names) {
    const ctx = fakeCtx();
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const ins = new Instrumentos(ctx, ctx.createGain(), noise);
    const t0 = 1;
    SFX[name](new Mesa(ins, ctx.createGain()), t0, 1);
    const end = Math.max(ins.end, ctx.lastStop);
    assert.ok(ctx.calls > 0, `${name}: no programa nada`);
    assert.ok(end > t0, `${name}: no se para nunca`);
    assert.ok(end - t0 < 9, `${name}: dura ${(end - t0).toFixed(2)} s`);
  }
});

test('sonido: el recorte suave final no pasa de 1 y deja intacto lo normal', () => {
  const c = softClipCurve();
  const n = c.length;
  let prev = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    assert.ok(Math.abs(c[i]) <= 1, `curva(${x}) = ${c[i]}`);
    assert.ok(c[i] >= prev, 'la curva tiene que subir siempre');
    prev = c[i];
    if (Math.abs(x) <= 0.85) assert.ok(Math.abs(c[i] - x) < 1e-6, `curva(${x}) = ${c[i]}: lo normal no se toca`);
  }
  assert.ok(c[n - 1] > 0.95 && c[0] < -0.95);
});

/** Música en un contexto de mentira, sin su reloj (se avanza a mano). */
function musica() {
  const ctx = fakeCtx();
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const m = new Musica(ctx, ctx.createGain(), new Instrumentos(ctx, ctx.createGain(), noise), { live: true });
  m.stop();
  return { m, ctx };
}

test('música: la guerra entra en el compás siguiente con gong; la calma espera al final de la frase', () => {
  const { m } = musica();
  m.want = 'calma';
  let b = m._planBar();
  assert.equal(b.mood, 'calma');
  assert.equal(b.bar, 0);
  b = m._planBar();
  m.want = 'guerra';
  b = m._planBar();
  assert.equal(b.mood, 'guerra');
  assert.equal(b.intro, 'gong');
  assert.equal(b.bar, 0);
  m.want = 'calma';
  const moods = [];
  for (let i = 0; i < 4; i++) {
    b = m._planBar();
    moods.push(b.mood);
  }
  // Compases 1, 2 y 3 aún de guerra; el 4 (frase nueva) ya en calma, con bombo
  assert.deepEqual(moods, ['guerra', 'guerra', 'guerra', 'calma']);
  assert.equal(b.intro, 'grande');
  assert.equal(b.phrase, 1, 'al volver a la calma, ya con melodía');
});

test('música: al cambiar de ambiente se rehacen solo los compases que no han empezado', () => {
  const { m } = musica();
  m.offline = true;
  m._render = () => {}; // sin renderizar de verdad
  m._schedule();
  assert.ok(m.bars.length >= 2, `${m.bars.length} compases preparados`);
  const [first, second] = m.bars;
  assert.equal(first.mood, 'menu');
  assert.equal(second.mood, 'menu');
  const start2 = second.start;
  m.setMood('guerra');
  assert.ok(second.cancelled, 'el compás que aún no había empezado se cancela');
  assert.equal(m.bars[0], first, 'el que ya está a punto de sonar se queda');
  assert.equal(m.bars[1].mood, 'guerra');
  assert.equal(m.bars[1].intro, 'gong');
  assert.equal(m.bars[1].start, start2, 'el nuevo entra en el mismo momento');
  // Cambiar al mismo ambiente no rehace nada
  const again = m.bars[1];
  m.setMood('guerra');
  assert.equal(m.bars[1], again);
});

test('voces: con el tope lleno se apaga la más vieja de lo menos importante; los avisos no se pisan', () => {
  const s = new Sound();
  s.ctx = { currentTime: 0 };
  const voz = (name, prio) => {
    const v = { name, prio, end: 10, stopped: false };
    v.stop = () => {
      v.stopped = true;
      v.end = 0;
    };
    s._voices.push(v);
    return v;
  };
  // El mismo efecto, como mucho N a la vez: el más viejo deja sitio
  const h = voz('hover', 2);
  assert.equal(s._admit('hover', 2), true);
  assert.ok(h.stopped);
  s._voices = [];
  // 22 voces de batalla: una fanfarria entra quitando la más vieja
  const fondo = Array.from({ length: 22 }, (_, i) => voz(`fondo${i}`, 1));
  assert.equal(s._admit('victory', 3), true);
  assert.ok(fondo[0].stopped);
  assert.ok(!fondo[1].stopped);
  // 22 avisos importantes: una explosión de fondo no entra (no quita ninguno)
  s._voices = [];
  const avisos = Array.from({ length: 22 }, (_, i) => voz(`aviso${i}`, 3));
  assert.equal(s._admit('boom', 1), false);
  assert.ok(avisos.every((v) => !v.stopped));
  // Las que ya acabaron no cuentan
  s._voices = [];
  for (let i = 0; i < 22; i++) voz(`viejo${i}`, 1).end = -1;
  assert.equal(s._admit('boom', 1), true);
  assert.equal(s._voices.length, 0);
});

test('al abrir la página, sin permiso para sonar, no se monta la mesa de sonido (se hace con el menú ya abierto)', async () => {
  const antes = globalThis.window;
  let contextos = 0;
  let nodos = 0;
  globalThis.window = {
    AudioContext: class {
      constructor() {
        contextos++;
        const ctx = fakeCtx();
        return new Proxy({}, {
          get: (o, k) => {
            if (k === 'state') return this.estado || 'suspended';
            if (k === 'resume') return () => Promise.resolve();
            if (typeof k === 'string' && k.startsWith('create')) nodos++;
            return ctx[k];
          },
        });
      }
    },
    addEventListener() {},
  };
  const doc = globalThis.document;
  globalThis.document = { hidden: false, addEventListener() {} };
  const s = new Sound({});
  try {
    assert.equal(await s.prime(), false);
    assert.equal(contextos, 1);
    assert.equal(nodos, 0, 'nada montado durante el arranque');
    assert.equal(s.canPlay(), false);
    s.prepara();
    assert.ok(nodos > 10, 'montada');
    assert.equal(contextos, 1, 'con el mismo contexto');
    s.prepara();
    assert.equal(contextos, 1);
  } finally {
    s.music?.stop(); // (su reloj no deja acabar a la prueba)
    globalThis.window = antes;
    globalThis.document = doc;
  }
});

test('todo sonido que pide el juego existe (al cancelar una búsqueda se pedía uno que nadie había hecho)', () => {
  const dir = new URL('../src/', import.meta.url);
  const piden = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    const texto = readFileSync(new URL(f, dir), 'utf8');
    for (const re of [/\bplay\??\.?\(\s*(?:[^'"()]*\?\s*)?'([A-Za-z]+)'/g, /\bsfx: (?:[^'",}]*\? )?'([A-Za-z]+)'/g]) for (const m of texto.matchAll(re)) piden.push([m[1], f]);
  }
  assert.ok(piden.length > 60, `se han encontrado ${piden.length}`);
  // («war» no es un efecto: onEvent lo convierte en el cuerno de «defensa»)
  assert.deepEqual(piden.filter(([n]) => n !== 'war' && !SFX[n]), []);
});

test('cada efecto tiene su volumen en la mezcla, y sonar lo aplica', () => {
  assert.deepEqual(Object.keys(SFX).filter((n) => !(MEZCLA[n] > 0)), [], 'sin volumen (node herramientas/sonidos.cjs --ajusta)');
  assert.deepEqual(Object.keys(MEZCLA).filter((n) => !SFX[n]), [], 'volumen de un efecto que ya no está');
  const s = new Sound();
  s.ctx = { state: 'running', currentTime: 0 };
  s._pick = () => ({ buf: { duration: 0.1 }, rev: 0 });
  const oido = [];
  s._playBuffer = (n, _b, _t, vol) => (oido.push([n, vol]), { end: 1, stop() {} });
  s.play('click', 0.5, 0);
  s.play('conquer', 1, 0);
  assert.deepEqual(oido, [['click', 0.5 * MEZCLA.click], ['conquer', MEZCLA.conquer]]);
  // Lo que se toca con el dedo se tiene que oír; las fanfarrias iban pasadas de volumen
  assert.ok(MEZCLA.click > 2 && MEZCLA.conquer < 0.8, `${MEZCLA.click} y ${MEZCLA.conquer}`);
});

test('el toque que despierta el audio también suena (antes, el primer botón se quedaba mudo)', async () => {
  const s = new Sound();
  let arranca;
  s.ctx = { state: 'suspended', currentTime: 0 };
  s._pick = () => ({ buf: { duration: 0.1 }, rev: 0 });
  const oido = [];
  s._playBuffer = (n) => (oido.push(n), { end: 1, stop() {} });
  s.play('click', 1, 0);
  s._despierta = { t: performance.now(), p: new Promise((r) => (arranca = r)) };
  s.play('elegir', 1, 0);
  assert.deepEqual(oido, []);
  s.ctx.state = 'running';
  arranca();
  await new Promise((r) => setTimeout(r));
  assert.deepEqual(oido, ['elegir'], 'el de antes de tocar nada, no; el del toque, sí');
});
