// Tests de los mapas reales (Natural Earth) y de los bots-país.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeRelief, loadRealMap } from '../src/map.js';
import { REAL_MAP_DATA } from '../src/mapas-reales.js';
import { SOIL, soilOf } from '../src/suelo.js';
import { Game } from '../src/game.js';
import { AREA, REAL_MAPS, RES } from '../src/config.js';

test('todos los mapas reales se cargan con tierra, agua y países', () => {
  for (const id of Object.keys(REAL_MAPS)) {
    const { map, countries } = loadRealMap(id);
    const share = map.landCount / map.size;
    // (Oriente Medio es casi todo tierra: 75 %)
    assert.ok(share > 0.2 && share < 0.8, `${id}: proporción de tierra ${share}`);
    assert.ok(countries.length >= 12, `${id}: países ${countries.length}`);
    for (const c of countries) {
      assert.ok(map.isLand(c.tile), `${id}: ${c.name} empieza en el agua`);
      assert.ok(c.name.length > 1 && c.name.length <= 24);
    }
  }
});

test('el mapa de Europa tiene a sus países donde toca', () => {
  const { map, countries } = loadRealMap('europa');
  const at = (name) => {
    const c = countries.find((x) => x.name === name);
    assert.ok(c, `falta ${name}`);
    return { x: map.x(c.tile) / map.width, y: map.y(c.tile) / map.height };
  };
  const es = at('España');
  const fr = at('Francia');
  const fi = at('Finlandia');
  assert.ok(es.x < fr.x && es.y > fr.y, 'España queda al suroeste de Francia');
  assert.ok(fi.y < fr.y && fi.x > fr.x, 'Finlandia queda al noreste de Francia');
});

test('los bots de un mapa real son países y aparecen en su ubicación', () => {
  const { map, countries } = loadRealMap('sudamerica');
  const game = new Game({ map, seed: 3 });
  game.addBots(10, 'normal', countries);
  game.start();
  assert.equal(game.bots.length, 10);
  for (const bot of game.bots) {
    const p = bot.player;
    const c = countries.find((x) => x.name === p.name);
    assert.ok(c, `${p.name} debería ser un país`);
    assert.ok(p.spawned, `${p.name} debería haber aparecido`);
    const d = Math.hypot(map.x(p.spawnTile) - map.x(c.tile), map.y(p.spawnTile) - map.y(c.tile));
    assert.ok(d <= 15 * RES, `${p.name} aparece a ${d.toFixed(1)} casillas de su país`);
  }
  // Y la partida avanza con normalidad (la expansión inicial es gradual, al
  // ritmo del juego: en 2 min algún bot ya pasa de 200 casillas de la rejilla original)
  for (let i = 0; i < 1200; i++) game.tick();
  assert.ok(game.bots.some((b) => b.player.tiles > 200 * AREA));
});

test('pedir más bots que países añade naciones inventadas además de los países', () => {
  const { map, countries } = loadRealMap('norteamerica');
  const game = new Game({ map, seed: 1 });
  game.addBots(60, 'normal', countries);
  assert.equal(game.bots.length, 60);
  const players = game.bots.map((b) => b.player);
  // Primero todos los países reales (con bandera), luego las inventadas (sin bandera)
  players.slice(0, countries.length).forEach((p, i) => assert.equal(p.name, countries[i].name));
  assert.ok(players.slice(countries.length).every((p) => !p.flag && !countries.some((c) => c.name === p.name)));
  assert.equal(new Set(players.map((p) => p.name)).size, 60, 'sin nombres repetidos');
  game.start();
  assert.ok(players.every((p) => p.spawned), 'todas aparecen en el mapa');
});

test('ríos: trazos sin huecos en diagonal (un río no deja pasar entre dos casillas)', async () => {
  const { markRivers } = await import('../src/map.js');
  const w = 12;
  const h = 12;
  const terrain = new Uint8Array(w * h).fill(1);
  const r = markRivers(w, h, terrain, [[1, 1, 1, 9, 7]]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!r[y * w + x] || (x === 9 && y === 7)) continue;
      const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => r[(y + dy) * w + x + dx]).length;
      assert.ok(next >= 1, `casilla de río aislada en ${x},${y}`);
    }
  }
  // Los ríos de los mapas reales son agua (ver tests/rios.test.js)
  const { map } = loadRealMap('europa');
  assert.ok(map.river.some((v, i) => v && map.terrain[i] === 0));
});

/** Casilla del mapa `map` (con sus límites `data.lon`/`data.lat`, proyección de Miller) en (lon, lat). */
function tileAt(map, data, lon, lat) {
  const miller = (d) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * ((d * Math.PI) / 180)));
  const yTop = miller(data.lat[1]);
  const yBottom = miller(data.lat[0]);
  const x = Math.floor(((lon - data.lon[0]) / (data.lon[1] - data.lon[0])) * map.width);
  const y = Math.floor(((yTop - miller(lat)) / (yTop - yBottom)) * map.height);
  return map.index(x, y);
}

test('relieve y fondo del mar (doc-2.6): rejillas en diferencias, más finas que antes y con datos reales', () => {
  for (const id of Object.keys(REAL_MAPS)) {
    const data = REAL_MAP_DATA[id];
    const { map } = loadRealMap(id);
    // El mundo, una altura cada 2 casillas; los regionales, cada 3
    assert.equal(data.relief.step, id === 'mundo' ? 2 : 3, `${id}: paso del relieve`);
    assert.equal(data.relief.d, 1, `${id}: relieve en diferencias`);
    assert.equal(map.relief.data.length, data.relief.w * data.relief.h);
    assert.ok(map.relief.w >= Math.ceil(map.width / data.relief.step), `${id}: el relieve cubre el mapa`);
    assert.ok(map.depth && map.depth.data.length === data.depth.w * data.depth.h, `${id}: fondo del mar`);
    let top = 0;
    for (const e of map.relief.data) if (e > top) top = e;
    let deep = 0;
    for (const e of map.depth.data) if (e > deep) deep = e;
    assert.ok(top > 1500 && top <= 6500, `${id}: cumbre más alta ${Math.round(top)} m`);
    assert.ok(deep > 1000 && deep <= 8000, `${id}: fosa más honda ${Math.round(deep)} m`);
  }
  // Ida y vuelta del formato: valores, tramos de ceros y diferencias que dan la vuelta
  const bytes = [0, 3, 200, 60, 1, 0, 2, 10];
  const out = decodeRelief({ w: 9, h: 1, step: 1, d: 1, data: Buffer.from(bytes).toString('base64') });
  const q = (v) => Math.round(Math.sqrt(v / 6500) * 254) + 1;
  assert.deepEqual([...out.data].map((v) => (v ? q(v) : 0)), [0, 0, 0, 200, 4, 4, 0, 0, 13]);
});

test('el suelo sigue al relieve y al clima: los Alpes son roca, el Sáhara tierra, Groenlandia hielo y las llanuras hierba', () => {
  const { map } = loadRealMap('mundo');
  const data = REAL_MAP_DATA.mundo;
  const soil = soilOf(map);
  /** Reparto de suelos en un recuadro de ±r casillas alrededor de (lon, lat). */
  const around = (lon, lat, r = 4) => {
    const c = tileAt(map, data, lon, lat);
    const n = [0, 0, 0, 0, 0, 0, 0];
    let land = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const s = soil[c + dy * map.width + dx];
      if (s) (n[s]++, land++);
    }
    return { grass: (n[SOIL.GRASS] + n[SOIL.DRY]) / land, dirt: (n[SOIL.DESERT] + n[SOIL.SAND]) / land, rock: n[SOIL.ROCK] / land, snow: n[SOIL.SNOW] / land, land };
  };
  const alps = around(7.7, 46.0); // Alpes Peninos
  assert.ok(alps.rock + alps.snow > 0.5, `Alpes: roca y nieve ${(alps.rock + alps.snow).toFixed(2)}`);
  const sahara = around(25, 25); // desierto de Libia
  assert.ok(sahara.dirt > 0.9, `Sáhara: tierra ${sahara.dirt.toFixed(2)}`);
  const greenland = around(-40, 72);
  assert.ok(greenland.snow > 0.9, `Groenlandia: hielo ${greenland.snow.toFixed(2)}`);
  const ukraine = around(32, 49.5);
  assert.ok(ukraine.grass > 0.9, `Ucrania: hierba ${ukraine.grass.toFixed(2)}`);
  const tundra = around(70, 68.5); // llanura del Obi, al norte del círculo polar
  assert.ok(tundra.grass > 0.8, `la tundra llana sigue siendo hierba (${tundra.grass.toFixed(2)}): el frío solo cuenta con altura`);
  // El reparto del mundo, parecido al de antes (hierba ~40 %, tierra ~41 %, roca ~12 %, nieve ~7 %)
  const n = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < soil.length; i++) n[soil[i]]++;
  const share = (...k) => k.reduce((a, c) => a + n[c], 0) / map.landCount;
  assert.ok(share(SOIL.GRASS, SOIL.DRY) > 0.34 && share(SOIL.GRASS, SOIL.DRY) < 0.46, `hierba ${share(SOIL.GRASS, SOIL.DRY).toFixed(3)}`);
  assert.ok(share(SOIL.ROCK) > 0.08 && share(SOIL.ROCK) < 0.16, `roca ${share(SOIL.ROCK).toFixed(3)}`);
  assert.ok(share(SOIL.SNOW) > 0.04 && share(SOIL.SNOW) < 0.1, `nieve ${share(SOIL.SNOW).toFixed(3)}`);
});
