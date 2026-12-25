// Cuándo se guarda la partida para poder seguirla, y cuándo se olvida
// (src/seguir.js). La foto en sí se prueba en partida-guardada.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Guardian } from '../src/seguir.js';

const espera = (ms = 0) => new Promise((r) => setTimeout(r, ms));
// (si una prueba falla a medias, que su reloj no deje el proceso abierto)
const todos = [];
test.after(() => todos.forEach((g) => g._para()));
/** Un guardián con cajón, cerrojos y fotos de mentira. */
function banco({ cerrojos = null, haz = (g) => ({ ficha: { en: g.ticks }, foto: {} }), ...mas } = {}) {
  const hechos = [];
  const fallos = [];
  const m = new Map();
  const g = new Guardian({
    reglas: 'r', cada: 15, descanso: 0, reloj: Date.now, cerrojos, haz, ...mas,
    almacen: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) },
    guarda: async (x) => (hechos.push(`guarda ${x.ficha.en}`), true),
    olvida: async () => (hechos.push('olvida'), true),
    alFallar: (e) => fallos.push(e.message),
  });
  todos.push(g);
  return { g, hechos, fallos };
}
/** Como navigator.locks: un nombre, un dueño; se suelta al cumplirse su promesa y pasa al siguiente que espera. */
function losCerrojos() {
  const colas = new Map();
  const pide = async (n, o, fn) => {
    if (typeof o === 'function') [o, fn] = [{}, o];
    const antes = colas.get(n);
    if (antes && o.ifAvailable) return fn(null);
    let suelta;
    const mio = new Promise((r) => (suelta = r));
    colas.set(n, mio);
    await antes;
    try {
      return await fn({ name: n });
    } finally {
      if (colas.get(n) === mio) colas.delete(n);
      suelta();
    }
  };
  return { request: pide, query: async () => ({ held: [...colas.keys()].map((name) => ({ name })) }) };
}
const partida = (mas = {}) => ({ ticks: 1, phase: 'playing', human: { alive: true }, ...mas });
const datos = () => ({ mapa: 'mundo', semilla: 1, extra: { id: 'p1' } });

test('guarda cada poco mientras la partida avanza, y al acabar la olvida y no guarda más', async () => {
  const { g, hechos } = banco();
  const p = partida();
  await g.empieza(p, 'p1', datos);
  await espera(90);
  assert.deepEqual(hechos, ['guarda 1'], 'parada, una sola vez');
  p.ticks = 2;
  await espera(90);
  assert.deepEqual(hechos, ['guarda 1', 'guarda 2']);
  assert.ok(!g.acabada('p1'));
  g.acaba();
  p.ticks = 3;
  await espera(90);
  assert.deepEqual(hechos, ['guarda 1', 'guarda 2', 'olvida']);
  assert.ok(g.acabada('p1'), 'aunque el cajón no llegue a borrarla, no se ofrece otra vez');
  g.acaba();
  assert.equal(hechos.length, 3);
});

test('no guarda una partida terminada ni a quien ya ha caído', () => {
  const { g, hechos } = banco();
  g.empieza(partida({ phase: 'ended' }), 'a', datos);
  assert.equal(g.guarda(), false);
  g.empieza(partida({ human: { alive: false } }), 'b', datos);
  assert.equal(g.guarda(), false);
  g.empieza(partida({ human: null }), 'c', datos);
  assert.equal(g.guarda(), false);
  assert.deepEqual(hechos, []);
  g.acaba();
});

test('si la foto falla, se dice una vez y se deja de intentar: la partida sigue', () => {
  const { g, fallos } = banco({ haz: () => { throw new Error('no sé guardar x'); } });
  const p = partida();
  g.empieza(p, 'p1', datos);
  g.guarda();
  p.ticks = 5;
  g.guarda();
  assert.deepEqual(fallos, ['no sé guardar x']);
  g.acaba();
});

test('espera a que no se esté tocando la pantalla (sin esperar siempre), y en un equipo lento guarda más de tarde en tarde', () => {
  let ahora = 0;
  let quieto = false;
  let cuesta = 40;
  const { g, hechos } = banco({ cada: 30e3, descanso: 600, reloj: () => ahora, quieto: () => quieto, haz: (p) => ((ahora += cuesta), { ficha: { en: p.ticks }, foto: {} }) });
  const p = partida();
  g.empieza(p, 'p1', datos);
  const pasa = (ms) => ((ahora += ms), p.ticks++, g.mira());
  pasa(29e3);
  pasa(5e3);
  assert.equal(hechos.length, 0, 'tocaba, pero se está jugando con el dedo puesto');
  quieto = true;
  pasa(100);
  assert.equal(hechos.length, 1);
  quieto = false;
  pasa(31e3);
  assert.equal(hechos.length, 1);
  pasa(16e3);
  assert.equal(hechos.length, 2, 'no espera para siempre');
  quieto = true;
  cuesta = 200;
  pasa(31e3);
  assert.equal(hechos.length, 3);
  pasa(60e3);
  assert.equal(hechos.length, 3, 'guardar le cuesta: la siguiente, más tarde');
  pasa(61e3);
  assert.equal(hechos.length, 4);
  g.acaba();
});

test('dos pestañas: solo guarda la primera, y la otra sabe que se está jugando', async () => {
  const cerrojos = losCerrojos();
  const a = banco({ cerrojos });
  const b = banco({ cerrojos });
  assert.equal(await b.g.enOtraPestana(), false);
  await a.g.empieza(partida(), 'p1', datos);
  assert.equal(await b.g.enOtraPestana(), true);
  await b.g.empieza(partida(), 'p2', datos);
  assert.equal(b.g.guarda(), false);
  b.g.acaba();
  assert.deepEqual(b.hechos, [], 'ni guarda ni borra la de la otra');
  a.g.acaba();
  await espera();
  assert.equal(await b.g.enOtraPestana(), false);
});

test('al abrir la página: encuentra la que se puede seguir, y ninguna si ya se acabó o es de otras reglas', async () => {
  const ficha = { id: 'ficha', reglas: 'r', en: Date.now(), mapa: 'mundo', semilla: 1, extra: { id: 'p1' } };
  assert.equal(await banco({ lee: async () => ficha }).g.encuentra(), ficha);
  assert.equal(await banco({ lee: async () => null }).g.encuentra(), null);
  assert.equal(await banco({ lee: async () => ({ ...ficha, reglas: 'otras' }) }).g.encuentra(), null);
  const { g } = banco({ lee: async () => ficha });
  await g.empieza(partida(), 'p1', datos);
  g.acaba();
  assert.equal(await g.encuentra(), null);
});

test('mientras se juega en otra pestaña no se sabe si se podrá seguir: se espera a que la deje', async () => {
  const cerrojos = losCerrojos();
  const ficha = { id: 'ficha', reglas: 'r', en: Date.now(), mapa: 'mundo', semilla: 1, extra: { id: 'p1' } };
  let guardada = null;
  const otra = banco({ cerrojos });
  await otra.g.empieza(partida(), 'p1', datos);
  let hallada = 'sin saber';
  const espera1 = banco({ cerrojos, lee: async () => guardada }).g.encuentra().then((f) => (hallada = f));
  await espera(20);
  assert.equal(hallada, 'sin saber', 'ni se ofrece ni se da por abandonada');
  guardada = ficha;
  otra.g._para(); // (la otra se cierra sin acabarla)
  await espera1;
  assert.equal(hallada, ficha);
});

test('la página: guarda también al ocultarse o cerrarse, y solo contra la IA', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /if \(!state\.net && !state\.guided && game\.human\) guardian\.empieza\(/);
  assert.match(main, /const guardaYa = \(\) => \(guardian\.guarda\(\), guardianRed\.guarda\(\)\);/);
  assert.match(main, /addEventListener\('beforeunload', guardaYa\)/);
  assert.match(main, /if \(document\.hidden\) guardaYa\(\)/);
  const seguir = readFileSync(new URL('../src/seguir.js', import.meta.url), 'utf8');
  assert.match(seguir, /this\.game\.phase === 'ended'/);
  // Sin saber aún si la clasificatoria a medias se puede seguir, no se da por abandonada
  assert.match(main, /buscando && profile\.rango\.pendiente\?\.partida/);
});

test('si ahora no hay nada fiable que guardar (en línea, poniéndose al día), lo intenta más tarde', async () => {
  let lista = false;
  const { g, hechos } = banco({ haz: (p) => (lista ? { ficha: { en: p.ticks }, foto: {} } : null) });
  await g.empieza(partida(), 'p1', datos);
  assert.equal(g.guarda(), false);
  await espera(60);
  assert.deepEqual(hechos, []);
  lista = true;
  await espera(60);
  assert.deepEqual(hechos, ['guarda 1']);
  g.acaba();
});

test('al olvidar dice qué partida es (en línea, cada una tiene su foto)', async () => {
  const { g } = banco();
  const ids = [];
  g._olvida = (id) => ids.push(id);
  await g.empieza(partida(), 'p7', datos);
  g.acaba();
  assert.deepEqual(ids, ['p7']);
});
