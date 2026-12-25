// Los momentos de la partida (dic-2026): lo grande se celebra con una tira
// dorada, un golpe en el mapa y una vibración; lo demás no interrumpe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { juntaMomentos, momentoDe } from '../src/momentos.js';
import { GOLPES, Vibrador } from '../src/vibracion.js';
import { SFX } from '../src/sonido.js';
import { Fx } from '../src/fx.js';
import { normalizeSettingsExtra, sectionKeys } from '../src/ajustes.js';

// (Fx prepara sus dibujos en un lienzo: aquí, uno que no pinta)
const nada = new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : nada), apply: () => nada, set: () => true });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => nada }) };

const lee = (r) => readFileSync(new URL(`../${r}`, import.meta.url), 'utf8');

test('conquistar una nación es un momento: quién y cuánto oro', () => {
  const m = momentoDe({ momento: 'nacion', nombre: 'Francia', botin: 4200 }, { colonias: 3 });
  assert.equal(m.titulo, 'Has conquistado Francia');
  assert.equal(m.linea, '+4.2k de oro');
});

test('de las colonias solo se celebra la primera; las demás se ven en el mapa', () => {
  const evt = { momento: 'colonia', nombre: 'Aldea', botin: 300 };
  assert.equal(momentoDe(evt, { colonias: 1 }).titulo, 'Primera conquista');
  assert.equal(momentoDe(evt, { colonias: 2 }), null);
});

test('tomar una capital y ponerse en cabeza también; un aviso cualquiera, no', () => {
  assert.equal(momentoDe({ momento: 'capital', nombre: 'Italia', botin: 900 }, {}).titulo, 'Has tomado la capital de Italia');
  assert.equal(momentoDe({ momento: 'lider' }, {}).titulo, 'Vas en cabeza');
  assert.equal(momentoDe({ text: '⚓ Puerto terminado' }, {}), null);
});

test('varias naciones seguidas se cuentan juntas, sin hacer cola', () => {
  const a = momentoDe({ momento: 'nacion', nombre: 'Francia', botin: 4000 }, {});
  const b = momentoDe({ momento: 'nacion', nombre: 'Italia', botin: 2000 }, {});
  const dos = juntaMomentos(a, b);
  assert.equal(dos.titulo, 'Has conquistado 2 naciones');
  assert.equal(dos.linea, '+6k de oro');
  assert.equal(juntaMomentos(dos, b).titulo, 'Has conquistado 3 naciones');
  assert.equal(juntaMomentos(a, momentoDe({ momento: 'lider' }, {})), null, 'dos cosas distintas no se juntan');
});

test('la partida marca sus momentos en el aviso (los textos pueden cambiar de idioma)', () => {
  const js = lee('src/game.js');
  assert.match(js, /momento: p\.weak \? 'colonia' : 'nacion', nombre: p\.name, botin: loot/);
  assert.match(js, /momento: 'capital', nombre: victim\.name, botin: loot/);
});

test('en el mapa: dos ondas de tu color, chispas y un temblor corto', () => {
  const fx = new Fx();
  fx.celebra(10, 10, '#2563eb');
  assert.equal(fx.parts.filter((p) => p.ring && p.color === '#2563eb').length, 2);
  assert.ok(fx.parts.length > 10 && fx.parts.length < 40);
  assert.ok(fx.shake > 0 && fx.shake < 9, 'menos que una bomba');
  fx.keep = 0; // partículas al mínimo: las ondas salen igual
  fx.parts.length = 0;
  fx.celebra(10, 10, '#2563eb');
  assert.ok(fx.parts.filter((p) => p.ring).length === 2);
});

test('la vibración: golpes cortos, de sonidos que existen, y nunca seguidos', () => {
  for (const [k, p] of Object.entries(GOLPES)) {
    assert.ok(SFX[k], `${k} no es un sonido`);
    assert.ok([].concat(p).reduce((a, n) => a + n, 0) <= 420, `${k} dura demasiado`);
  }
  const dados = [];
  let t = 1000;
  const v = new Vibrador({ vibrate: (p) => dados.push(p) }, () => t);
  v.toca('conquer');
  v.toca('ataque'); // en el mismo instante: el golpe grande no se corta
  assert.equal(dados.length, 1);
  t += 600;
  v.toca('ataque');
  v.toca('hover'); // lo que no tiene golpe no vibra
  assert.equal(dados.length, 2);
  v.activa = false;
  t += 600;
  v.toca('conquer');
  assert.equal(dados.length, 2, 'apagada en Ajustes');
  assert.doesNotThrow(() => new Vibrador({}, () => 0).toca('conquer'), 'el iPhone no sabe vibrar desde la web');
});

test('se apaga en Ajustes, con el sonido', () => {
  assert.ok(sectionKeys('sonido').includes('vibracion'));
  assert.equal(normalizeSettingsExtra({}).vibracion, true);
  assert.equal(normalizeSettingsExtra({ vibracion: false }).vibracion, false);
});

test('el porcentaje es del mapa: en el Mediterráneo no conquistas «el mundo»', () => {
  for (const f of ['objetivos', 'fin', 'parte-ui', 'parte', 'game', 'ui', 'main']) {
    const js = lee(`src/${f}.js`).replace(/^\s*(\/\/|\*|\/\*).*$/gm, '');
    assert.doesNotMatch(js, /(%|\}|capitales|\.º) del mundo|domina el mundo/, f);
  }
});
