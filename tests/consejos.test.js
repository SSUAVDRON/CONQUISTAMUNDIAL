// Consejos de la partida (regresión del aviso «fuerte34»): el registro de
// consejos es independiente, acepta cualquier clave, respeta los intervalos y
// se vacía en cada partida.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AdviceLog, idleAdvice } from '../src/consejos.js';

test('consejos: claves de cualquier tipo, intervalos y varios seguidos sin excepciones', () => {
  const log = new AdviceLog();
  assert.equal(log.allow('fuerte34', 0, 120000), true);
  assert.equal(log.allow('fuerte34', 1000, 120000), false, 'no se repite antes de tiempo');
  assert.equal(log.allow('fuerte35', 1000, 120000), true, 'otro país, otro consejo');
  assert.equal(log.allow('fuerte34', 121000, 120000), true, 'pasado el intervalo, vuelve');
  // Muchos seguidos, con claves raras (números, cadenas con símbolos)
  for (let i = 0; i < 200; i++) assert.doesNotThrow(() => log.allow(i % 2 ? `punto${i}` : i, i, 0));
  assert.equal(log.allow('__proto__', 5, 0), true, 'una clave especial no rompe nada');
  assert.equal(log.allow('constructor', 5, 0), true);
  log.mark('p7', 10);
  assert.equal(log.seen('p7'), true);
  log.reset();
  assert.equal(log.seen('p7'), false, 'cada partida empieza de cero');
  assert.equal(log.allow('fuerte34', 0, 120000), true);
});

test('consejo de soldados sin usar: con oro fijo no habla del reparto (no existe)', () => {
  assert.match(idleAdvice('workers', true), /trabajadores/);
  assert.doesNotMatch(idleAdvice('fixed', true), /Reparto|trabajadores/);
  assert.match(idleAdvice('fixed', true), /reserva/);
  assert.match(idleAdvice('fixed', false), /ataque/); // (sin capital, raro desde doc-2.10: se funda sola)
  assert.doesNotMatch(idleAdvice('fixed', false), /reserva/);
});
