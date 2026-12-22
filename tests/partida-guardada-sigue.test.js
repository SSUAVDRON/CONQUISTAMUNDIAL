// Seguir la partida tras recargar (plan de lanzamiento, 0.2): la foto de una
// partida en marcha, revivida, sigue EXACTAMENTE igual que si no se hubiera
// interrumpido: se compara todo su estado. (Lo demás, en partida-guardada.test.js:
// en dos ficheros van a la vez.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMap, loadRealMap } from '../src/map.js';
import { stateHash } from '../src/multiplayer.js';
import { fotografia, revive } from '../src/partida-guardada.js';
import { avanza, guardada, partida } from './ayuda-foto.js';

const { map, countries } = loadRealMap('mediterraneo');

for (const [nombre, antes, despues, opciones] of [
  ['mientras se elige sitio', 40, 700, {}],
  ['en plena guerra', 1500, 700, {}],
  ['con la partida avanzada (barcos, trenes, silos, misiles)', 5200, 700, { seed: 21 }],
  ['con economía de trabajadores y rondas de puntos', 1800, 500, { seed: 3, reglas: { economy: 'workers', disputes: true } }],
]) {
  test(`una partida guardada ${nombre} sigue igual que otra sin interrumpir`, () => {
    const seguida = partida(map, countries, opciones);
    avanza(seguida, antes);
    const foto = guardada(seguida);
    const retomada = revive(foto, map);
    assert.notEqual(retomada, seguida);
    assert.equal(stateHash(retomada), stateHash(seguida), 'nada más volver');
    assert.equal(retomada.human, retomada.players[1]);
    assert.ok(retomada.human instanceof seguida.human.constructor);
    // Sin compartir nada: lo que haga una no lo ve la otra
    avanza(seguida, despues);
    assert.notEqual(retomada.ticks, seguida.ticks);
    avanza(retomada, despues);
    assert.equal(retomada.ticks, seguida.ticks);
    assert.equal(stateHash(retomada), stateHash(seguida), 'después de seguir');
    assert.deepEqual(fotografia(retomada), fotografia(seguida), 'todo su estado, no solo la huella');
  });
}

test('en un mapa al azar, también', () => {
  const nuevo = () => generateMap(360, 210, 5);
  const seguida = partida(nuevo(), null, { bots: 8, colonias: 20 });
  avanza(seguida, 1200);
  const retomada = revive(guardada(seguida), nuevo());
  avanza(seguida, 600);
  avanza(retomada, 600);
  assert.deepEqual(fotografia(retomada), fotografia(seguida));
});
