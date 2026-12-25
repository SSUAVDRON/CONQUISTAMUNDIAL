// Trabajo de fondo a trocitos (ratos.js) y las reglas que evitan el parpadeo
// del menú al abrirse la pantalla de carga.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { apurar, colaDeFondo, compuerta } from '../src/ratos.js';

/** Un «rato libre» de mentira: se llama a mano con `rato()`. */
async function conRatos(fn) {
  const antes = globalThis.requestIdleCallback;
  const pend = [];
  globalThis.requestIdleCallback = (cb) => pend.push(cb);
  const rato = () => {
    const cb = pend.shift();
    if (cb) cb({ didTimeout: false, timeRemaining: () => 10 });
    return !!cb;
  };
  try {
    return await fn(rato, pend);
  } finally {
    globalThis.requestIdleCallback = antes;
  }
}

test('apurar lleva un iterador hasta el final (y aguanta lo que no lo es)', () => {
  const hechos = [];
  apurar((function* () {
    hechos.push(1);
    yield;
    hechos.push(2);
    yield;
    hechos.push(3);
  })());
  assert.deepEqual(hechos, [1, 2, 3]);
  apurar(undefined);
  apurar(42);
});

test('la cola reparte una tarea larga en varios ratos libres', () =>
  conRatos((rato) => {
    // tajo 0: un solo paso por rato libre (lo mínimo), sea cual sea el reloj
    const cola = colaDeFondo({ tajo: 0 });
    const hechos = [];
    cola.pon('larga', function* () {
      for (let i = 0; i < 5; i++) {
        hechos.push(i);
        yield;
      }
    });
    assert.deepEqual(hechos, [], 'nada se hace al apuntarla');
    assert.equal(cola.pendiente('larga'), true);
    let ratos = 0;
    while (rato()) ratos++;
    assert.deepEqual(hechos, [0, 1, 2, 3, 4]);
    assert.ok(ratos >= 5, `en varios ratos (${ratos}), no de un tirón`);
    assert.equal(cola.pendiente(), false);
  }));

test('las tareas van por orden y una función sin pasos también vale', () =>
  conRatos((rato) => {
    const cola = colaDeFondo({ tajo: 0 });
    const hechos = [];
    cola.pon('coleccion', () => void hechos.push('coleccion'), 5);
    cola.pon('progreso', () => void hechos.push('progreso'), 0);
    cola.pon('tienda', () => void hechos.push('tienda'), 1);
    while (rato());
    assert.deepEqual(hechos, ['progreso', 'tienda', 'coleccion']);
  }));

test('mientras se usa la página la cola espera, y parada no trabaja hasta «sigue»', () =>
  conRatos(async (rato, pend) => {
    let ocupado = true;
    let parado = false;
    const cola = colaDeFondo({ tajo: 0, espera: 5, ocupado: () => ocupado, parado: () => parado });
    const hechos = [];
    try {
      cola.pon('a', () => void hechos.push('a'));
      rato();
      assert.deepEqual(hechos, [], 'ocupada: no se hace');
      await new Promise((ok) => setTimeout(ok, 30)); // vuelve a mirar al rato
      assert.equal(pend.length, 1, 'ha vuelto a pedir un rato libre');
      ocupado = false;
      parado = true;
      rato();
      assert.deepEqual(hechos, [], 'parada: tampoco');
      assert.equal(pend.length, 0, 'y no insiste');
      parado = false;
      cola.sigue();
      while (rato());
      assert.deepEqual(hechos, ['a']);
    } finally {
      ocupado = false; // (si algo falla, que la cola no se quede mirando para siempre)
      cola.quita('a');
    }
  }));

test('«ya» termina en el momento una tarea, vaya a medias o sin empezar', () =>
  conRatos((rato) => {
    const cola = colaDeFondo({ tajo: 0 });
    const hechos = [];
    const pasos = (n, k) => function* () {
      for (let i = 0; i < k; i++) {
        hechos.push(`${n}${i}`);
        yield;
      }
    };
    cola.pon('a', pasos('a', 4));
    cola.pon('b', pasos('b', 2), 1);
    rato(); // empieza «a» y da su primer paso
    rato();
    assert.equal(cola.ya('b'), true, 'la que no había empezado');
    assert.equal(cola.ya('a'), true, 'y la que iba a medias');
    assert.deepEqual([...hechos].sort(), ['a0', 'a1', 'a2', 'a3', 'b0', 'b1']);
    assert.equal(hechos.filter((h) => h === 'a0').length, 1, 'sin repetir pasos');
    assert.equal(cola.ya('a'), false, 'no queda nada');
    assert.equal(cola.pendiente(), false);
  }));

test('volver a apuntar una tarea la empieza de nuevo: no se queda con datos viejos', () =>
  conRatos((rato) => {
    const cola = colaDeFondo({ tajo: 0 });
    const hechos = [];
    cola.pon('aspecto', function* () {
      hechos.push('vieja-1');
      yield;
      hechos.push('vieja-2');
    });
    rato();
    rato();
    cola.pon('aspecto', function* () {
      hechos.push('nueva-1');
      yield;
      hechos.push('nueva-2');
    });
    while (rato());
    assert.deepEqual(hechos, ['vieja-1', 'nueva-1', 'nueva-2']);
  }));

test('un fallo en una tarea no para la cola', () =>
  conRatos((rato) => {
    const cola = colaDeFondo({ tajo: 0 });
    const hechos = [];
    cola.pon('rota', () => {
      throw new Error('sin lienzo');
    });
    cola.pon('rota-a-medias', function* () {
      yield;
      throw new Error('a medias');
    }, 1);
    cola.pon('buena', () => void hechos.push('buena'), 2);
    while (rato());
    assert.deepEqual(hechos, ['buena']);
  }));

// --- El parpadeo del menú tras la pantalla de carga -------------------------
// Venía de dos cosas del CSS: (1) una clase «entrada» en #inicio que, al
// quitarse 1,7 s después, cambiaba el nombre de la animación de la portada y
// la hacía entrar otra vez; y (2) animaciones de entrada con relleno
// «both/forwards» cuyo final es el estado natural: dejaban su elemento en una
// capa de composición propia para siempre.
test('compuerta: lo de fondo espera a que se abra, y luego sale por orden, uno por rato libre', () => conRatos((rato, pend) => {
  const g = compuerta();
  const hechos = [];
  g.tras(() => hechos.push('a'));
  g.tras(() => {
    hechos.push('b');
    throw new Error('uno que falla');
  });
  g.tras(() => hechos.push('c'));
  assert.equal(g.abierta(), false);
  assert.equal(pend.length, 0, 'cerrada, ni siquiera se pide un rato libre');
  g.abre();
  g.abre();
  assert.equal(g.abierta(), true);
  assert.deepEqual(hechos, [], 'al abrirse no se hace nada de golpe');
  assert.equal(pend.length, 1);
  rato();
  assert.deepEqual(hechos, ['a']);
  rato();
  rato();
  assert.deepEqual(hechos, ['a', 'b', 'c'], 'uno que falla no corta a los demás');
  assert.equal(rato(), false);
  // Ya abierta: en el siguiente rato libre
  g.tras(() => hechos.push('d'));
  assert.deepEqual(hechos.length, 3);
  rato();
  assert.deepEqual(hechos, ['a', 'b', 'c', 'd']);
}));

const css = readFileSync(new URL('../css/estilo.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

test('el menú no entra con una clase que luego se quita (parpadeaba)', () => {
  assert.equal(/#inicio\.entrada/.test(css), false, 'no quedan reglas #inicio.entrada');
  const home = readFileSync(new URL('../src/home.js', import.meta.url), 'utf8');
  assert.equal(/classList\.(add|remove)\('entrada'\)/.test(home), false);
});

test('la página empaquetada arranca como la de desarrollo: <body> conserva «arrancando»', () => {
  // (el menú no se pinta hasta que la pantalla de carga lo pide; el empaquetador
  // escribía un <body> pelado y en la web publicada se pintaba desde el principio)
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<body[^>]*\sclass="[^"]*\barrancando\b/);
  assert.match(css, /body\.arrancando\s+#inicio\s*\{\s*visibility:\s*hidden/);
  const emp = readFileSync(new URL('../herramientas/empaquetar.js', import.meta.url), 'utf8');
  assert.equal(/^<body>$/m.test(emp), false, 'no escribe un <body> sin clases');
  assert.match(emp, /^\$\{bodyTag\}$/m, 'la página lleva la etiqueta con sus clases');
  assert.match(emp, /\$\{bodyScript\}\$\{content\}/, 'y el fragmento se las pone antes del contenido');
});

test('las entradas que acaban en el estado natural no se quedan aplicadas', () => {
  // Fotogramas clave con solo «from» (o 0 %): acaban en el estilo propio del elemento
  const soloDesde = new Set();
  for (const m of css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)) {
    const pasos = [...m[2].matchAll(/([^{}]+)\{[^{}]*\}/g)].map((p) => p[1].trim());
    if (pasos.length && pasos.every((p) => /^(from|0%)$/.test(p))) soloDesde.add(m[1]);
  }
  assert.ok(soloDesde.size > 10, `se reconocen las entradas (${soloDesde.size})`);
  const malas = [];
  for (const m of css.matchAll(/animation\s*:\s*([^;{}]+)[;}]/g)) {
    // (una declaración puede llevar varias animaciones separadas por comas, fuera de paréntesis)
    const partes = m[1].split(/,(?![^(]*\))/);
    for (const parte of partes) {
      const palabras = parte.trim().split(/\s+(?![^(]*\))/);
      const nombre = palabras.find((w) => soloDesde.has(w));
      if (nombre && palabras.some((w) => w === 'both' || w === 'forwards')) malas.push(parte.trim());
    }
  }
  assert.deepEqual(malas, [], 'con «backwards» basta: al acabar no dejan nada aplicado');
});
