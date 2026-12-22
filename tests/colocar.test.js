// Colocar a las naciones al empezar (plan 1.1): deprisa y exactamente donde
// siempre. Las huellas son de antes de acelerarlo: la misma semilla tiene que
// dar la misma partida (repeticiones, retos y salas en línea dependen de ello).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { DEFAULT_RULES, RES, colonyCount } from '../src/config.js';
import { generateMap, loadRealMap } from '../src/map.js';
import { Game } from '../src/game.js';

function partida(mapa, seed, bots) {
  const { map, countries } = mapa ? loadRealMap(mapa) : { map: generateMap(360 * RES, 210 * RES, seed), countries: null };
  const g = new Game({ map, seed, rules: { ...DEFAULT_RULES, profile: 'clasico' } });
  g.addPlayer('J', [40, 120, 255], true);
  g.addBots(bots, 'normal', countries);
  g.addColonies(colonyCount(map.landCount, bots));
  return g;
}
const huella = (g) => createHash('sha256').update(Buffer.from(g.owner.buffer, g.owner.byteOffset, g.owner.byteLength)).update(g.players.filter(Boolean).map((p) => p.spawnTile).join()).digest('hex').slice(0, 16);

for (const [mapa, seed, bots, esperada] of [['mundo', 7, 90, '4e4e1dc20039a0b5'], ['europa', 3, 40, '6c80bc00c180af59'], [null, 11, 20, '83c99bc980b0e316']]) {
  test(`${mapa || 'mapa generado'}, semilla ${seed}: cada nación donde siempre`, () => {
    const g = partida(mapa, seed, bots);
    g.start();
    assert.equal(huella(g), esperada);
  });
}

test('«cabe la zona entera» dice lo mismo que la zona, casilla a casilla', () => {
  const g = partida('europa', 3, 40);
  g.start();
  const { map } = g;
  const entera = Math.max(...map.landTiles.slice(0, 4000).map((t) => g._startZone(t).length));
  let si = 0;
  let no = 0;
  for (let k = 0; k < map.landTiles.length; k += 97) {
    const t = map.landTiles[k];
    const cabe = g._startZone(t).length === entera;
    assert.equal(g.startFits(t), cabe, `casilla ${t}`);
    if (cabe) si++;
    else no++;
  }
  assert.ok(si > 100 && no > 100, `${si} caben y ${no} no: la muestra vale`);
});
