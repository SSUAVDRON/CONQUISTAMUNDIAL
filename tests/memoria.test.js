// Lo que ocupa una partida (plan de lanzamiento, 1.4): en el mundo son 8 millones
// de casillas, y en un móvil con poca memoria el navegador cierra la pestaña.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadRealMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { stateHash } from '../src/multiplayer.js';
import { DEFAULT_RULES } from '../src/config.js';

function partida(seed = 7, { bots = 14, colonias = 40 } = {}) {
  const { map, countries } = loadRealMap('caribe');
  const g = new Game({ map, seed, rules: { ...DEFAULT_RULES } });
  const h = g.addPlayer('Jugador', [40, 120, 255], true);
  g.human = h;
  g.addBots(bots, 'normal', countries);
  g.addColonies(colonias);
  g.start();
  const s = g.recommendSpawn(h);
  g.spawnPlayer(h, s && s.tile != null ? s.tile : s);
  return g;
}

test('las tablas del motor no pasan de 12 bytes por casilla', () => {
  const g = partida();
  const deMapa = new Set(Object.values(g.map));
  const tablas = Object.entries(g).filter(([, v]) => ArrayBuffer.isView(v) && !deMapa.has(v) && v.length >= g.map.size);
  const bytes = tablas.reduce((a, [, v]) => a + v.BYTES_PER_ELEMENT, 0);
  assert.ok(bytes <= 12, `${bytes} bytes por casilla: ${tablas.map(([k, v]) => `${k} ${v.BYTES_PER_ELEMENT}`).join(', ')}`);
});

test('las tablas del mapa no pasan de 8 bytes por casilla', () => {
  const { map } = loadRealMap('caribe');
  const tablas = Object.entries(map).filter(([, v]) => ArrayBuffer.isView(v) && v.length === map.size);
  const bytes = tablas.reduce((a, [, v]) => a + v.BYTES_PER_ELEMENT, 0);
  assert.ok(bytes <= 8, `${bytes} bytes por casilla: ${tablas.map(([k, v]) => `${k} ${v.BYTES_PER_ELEMENT}`).join(', ')}`);
});

test('cuando los sellos de las búsquedas y de los cercos dan la vuelta, la partida es la misma', () => {
  const a = partida();
  const b = partida();
  let cercos = 0;
  const prueba = a._tryAnnex.bind(a);
  a._tryAnnex = (...x) => prueba(...x) && !!++cercos;
  for (let t = 0; t < 900; t++) {
    // Justo antes de agotarse, una y otra vez, en momentos distintos
    if (t % 90 === 30) {
      b._stamp = (b._stampArr.BYTES_PER_ELEMENT === 2 ? 0xffef : 0xffffffef) - (t % 7);
      for (let i = 0; i < b._stampArr.length; i++) b._stampArr[i] = i % 3 ? b._stamp - (i % 4) : 1 + (i % 5);
    }
    if (t % 90 === 60) {
      b._annexCode = 250 + (t % 4);
      for (let i = 0; i < b._annexFail.length; i++) b._annexFail[i] = 1 + (i % 9);
    }
    a.tick();
    b.tick();
    if (t % 50 === 49) assert.equal(stateHash(b), stateHash(a), `turno ${t}`);
  }
  assert.ok(a.attacks.length > 10 && cercos > 20, `ha habido guerra (${a.attacks.length} ataques, ${cercos} cercos)`);
});
