// Construir y mejorar en lote (documento de gameplay, P0): la cuenta de
// precios, el reparto de casillas y la orden del motor, con las pruebas de
// integridad de la auditoría (docs/auditoria-gameplay.md, apartado 2): oro
// que se acaba a mitad, lote repetido, casilla perdida antes de ejecutar, dos
// casillas al mismo hueco, nivel máximo y el mismo resultado en dos equipos.
// (La reconexión con un lote dado sin red está en reconexion.test.js.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { BUILDINGS, CONFIG, RES } from '../src/config.js';
import { MECH, priceFor } from '../src/mecanicas.js';
import { BATCH_KINDS, BATCH_MAX, BATCH_SIZES, LINE_SNAP, batchCount, batchable, lineSites, planBatch, spreadSites } from '../src/lote.js';
import { MANAGED_KINDS, buildingSummary, buildingsHtml, buildingsOf } from '../src/gestor.js';
import { cleanIntent, INTENT_TYPES, stateHash } from '../src/multiplayer.js';
import { terminarObras, DOC } from './ayuda.js';
import { FichaUI } from '../src/ficha-ui.js';

/** Partida con un humano que ya tiene un buen trozo de la mayor masa de tierra (con costa). */
function setup(seed = 21, rules = DOC) {
  const map = generateMap(220 * RES, 130 * RES, seed);
  const game = new Game({ map, seed, rules });
  const human = game.addPlayer('Yo', [0, 0, 255], true);
  const rival = game.addPlayer('Rival', [255, 0, 0], true);
  game.start();
  const body = map.landBodySizes.indexOf(Math.max(...map.landBodySizes));
  const inland = [...map.landTiles].filter((t) => map.masaTierra(t) === body && !map.coastal[t]);
  const home = inland[Math.floor(inland.length / 2)];
  assert.ok(game.spawnPlayer(human, home));
  const far = inland.find((t) => game.owner[t] === 0 && Math.hypot(map.x(t) - map.x(home), map.y(t) - map.y(home)) > 60 * RES && game.spawnCheck(rival, t).ok);
  assert.ok(far !== undefined && game.spawnPlayer(rival, far), 'el rival se despliega lejos');
  while (game.phase === 'spawn') game.tick();
  // Un territorio grande: la tierra libre a menos de 40·RES de la salida
  const R = 40 * RES;
  for (const t of map.landTiles) {
    if (game.owner[t] === 0 && Math.hypot(map.x(t) - map.x(home), map.y(t) - map.y(home)) < R) game.setOwner(t, human.id);
  }
  human.gold = 0;
  return { map, game, human, rival, home };
}

const order = (game, p, it) => {
  game.queueIntent({ ...it, playerId: p.id });
  game.tick();
};
const count = (game, p, kind) => game.buildings.filter((b) => b.owner === p.id && b.kind === kind).length;
const dist = (map, a, b) => Math.hypot(map.x(a) - map.x(b), map.y(a) - map.y(b));

test('lote: solo edificios (ni buques, ni bombas, ni silo) y cantidades de 1 a 25', () => {
  assert.deepEqual(BATCH_KINDS, ['city', 'port', 'factory', 'fort', 'sam']);
  for (const k of ['warship', 'missile', 'hbomb', 'mirv', 'silo', 'capital', 'capUp', 'nada']) assert.equal(batchable(k), false, k);
  for (const k of BATCH_KINDS) assert.ok(BUILDINGS[k] && !BUILDINGS[k].unit, `${k} es un edificio`);
  assert.deepEqual(BATCH_SIZES, [1, 5, 10, 25]);
  assert.equal(BATCH_MAX, 25);
  assert.equal(batchCount('max'), 25);
  assert.equal(batchCount(10), 10);
  assert.equal(batchCount(0), 1);
  assert.equal(batchCount(999), 25);
  assert.equal(batchCount('x'), 1);
});

test('plan del lote: recorre la escalera de precios sin tocar al jugador', () => {
  const owned = { city: 0, port: 1, factory: 1, fort: 2 };
  const price = (kind) => (n) => priceFor(kind, n);
  // Ciudades: 125k, 250k, 500k, 1M, 1M (tope)
  const c = planBatch({ kind: 'city', count: 5, gold: 10_000_000, owned, price: price('city') });
  assert.deepEqual(c.prices, [125_000, 250_000, 500_000, 1_000_000, 1_000_000]);
  assert.equal(c.total, 2_875_000);
  assert.equal(c.left, 10_000_000 - 2_875_000);
  assert.equal(c.units, 5);
  assert.equal(c.next, 1_000_000);
  assert.deepEqual(owned, { city: 0, port: 1, factory: 1, fort: 2 }, 'los contadores del jugador no se tocan');
  // El oro no llega: tantas como dé, y cuánto cuesta la siguiente
  const short = planBatch({ kind: 'city', count: 5, gold: 400_000, owned, price: price('city') });
  assert.equal(short.units, 2);
  assert.equal(short.total, 375_000);
  assert.equal(short.left, 25_000);
  assert.equal(short.next, 500_000);
  assert.equal(short.want, 5);
  // Puerto y fábrica comparten escalera (ya hay 1 + 1): 500k, 1M, 1M
  const f = planBatch({ kind: 'factory', count: 3, gold: 1e9, owned, price: price('factory') });
  assert.deepEqual(f.prices, [MECH.prices.portFactory.base * 4, MECH.prices.portFactory.cap, MECH.prices.portFactory.cap]);
  // Puestos: lineal con tope
  const fo = planBatch({ kind: 'fort', count: 4, gold: 1e9, owned, price: price('fort') });
  assert.deepEqual(fo.prices, [150_000, 200_000, 250_000, 250_000]);
  // «Máx» es el tope del lote, y sin oro no hay nada
  assert.equal(planBatch({ kind: 'fort', count: 'max', gold: 1e12, owned, price: price('fort') }).units, BATCH_MAX);
  assert.equal(planBatch({ kind: 'city', count: 5, gold: 0, owned, price: price('city') }).units, 0);
  assert.equal(planBatch({ kind: 'city', count: 5, gold: NaN, owned, price: price('city') }).units, 0);
});

test('reparto: casillas propias, separadas entre sí y de lo que ya hay; los puertos, en la costa', () => {
  const { map, game, human, home } = setup();
  const D = CONFIG.buildingMinDist;
  human.gold = 1e9;
  assert.ok(game.build(human, 'city', home), 'una ciudad ya construida en el centro');
  for (const kind of ['city', 'fort', 'port']) {
    const sites = spreadSites(game, human, kind, home, 25);
    assert.ok(sites.length >= (kind === 'port' ? 3 : 20), `${kind}: ${sites.length} sitios`);
    assert.equal(new Set(sites).size, sites.length, 'sin repetidos');
    for (const t of sites) {
      assert.equal(game.owner[t], human.id, 'en tu territorio');
      if (kind === 'port') assert.ok(map.coastal[t], 'el puerto, en la costa');
      for (const b of game.buildings) assert.ok(dist(map, t, b.tile) >= D, 'lejos de lo que ya hay');
    }
    for (let i = 0; i < sites.length; i++) for (let j = 0; j < i; j++) assert.ok(dist(map, sites[i], sites[j]) >= D, 'separadas entre sí');
    // Del más cercano al más lejano del punto tocado
    for (let i = 1; i < sites.length; i++) assert.ok(dist(map, sites[i], home) >= dist(map, sites[i - 1], home) - 1e-9);
    assert.deepEqual(spreadSites(game, human, kind, home, 25), sites, 'el mismo toque da la misma lista');
    assert.deepEqual(spreadSites(game, human, kind, home, 5), sites.slice(0, 5), 'pedir menos da las primeras');
  }
  // Fuera del mapa, sin jugador o algo que no es de lote: nada
  assert.deepEqual(spreadSites(game, human, 'city', -1, 5), []);
  assert.deepEqual(spreadSites(game, human, 'silo', home, 5), []);
  assert.deepEqual(spreadSites(game, human, 'missile', home, 5), []);
});

test('puestos en línea: repartidos a distancias iguales entre dos toques, nunca más juntos de lo que deja el juego', () => {
  const { map, game, human, home } = setup();
  const D = CONFIG.buildingMinDist;
  const x0 = map.x(home);
  const y0 = map.y(home);
  const a = map.index(x0 - 30, y0);
  const b = map.index(x0 + 30, y0);
  assert.equal(game.owner[a], human.id);
  assert.equal(game.owner[b], human.id);
  const sites = lineSites(game, human, 'fort', a, b, 4);
  assert.equal(sites.length, 4);
  // Sobre la línea (a LINE_SNAP como mucho), de un extremo al otro y a 20 casillas uno de otro
  sites.forEach((t, i) => {
    assert.equal(game.owner[t], human.id);
    assert.ok(Math.abs(map.y(t) - y0) <= LINE_SNAP, 'cerca de la línea');
    assert.ok(Math.abs(map.x(t) - (x0 - 30 + i * 20)) <= LINE_SNAP, `el ${i + 1}.º, en su punto`);
  });
  for (let i = 0; i < sites.length; i++) for (let j = 0; j < i; j++) assert.ok(dist(map, sites[i], sites[j]) >= D);
  // En una línea corta caben menos: 60 casillas dan para 5 a 13 de distancia, no para 25
  const many = lineSites(game, human, 'fort', a, b, 25);
  assert.equal(many.length, 5);
  for (let i = 0; i < many.length; i++) for (let j = 0; j < i; j++) assert.ok(dist(map, many[i], many[j]) >= D);
  // Los dos toques en el mismo sitio: uno
  assert.equal(lineSites(game, human, 'fort', a, a, 5).length, 1);
  // Lo que ya hay estorba igual: con un puesto en medio, ese punto se aparta o se salta
  human.gold = 1e9;
  assert.ok(game.build(human, 'fort', map.index(x0, y0)));
  const around = lineSites(game, human, 'fort', a, b, 5);
  for (const t of around) for (const bd of game.buildings) assert.ok(dist(map, t, bd.tile) >= D, 'lejos del que ya había');
  assert.ok(around.length >= 4 && around.length <= 5);
  // Y el motor los acepta todos, tal cual
  const before = game.buildings.length;
  order(game, human, { type: 'buildBatch', kind: 'fort', tiles: around, seq: 1 });
  assert.equal(game.buildings.length - before, around.length);
  // Fuera del mapa o algo que no es de lote: nada
  assert.deepEqual(lineSites(game, human, 'fort', -1, b, 5), []);
  assert.deepEqual(lineSites(game, human, 'silo', a, b, 5), []);
  assert.equal(lineSites(game, human, 'fort', a, b, 4).length <= 4, true);
});

test('gestor de edificios: por tipo, cantidad y nivel, con el coste real de mejorar varios', () => {
  const { game, human, home } = setup();
  human.gold = 1e9;
  const cities = spreadSites(game, human, 'city', home, 4);
  order(game, human, { type: 'buildBatch', kind: 'city', tiles: cities, seq: 1 });
  terminarObras(game);
  const list = cities.map((t) => game.buildingAt.get(t));
  list[0].level = CONFIG.maxLevel;
  list[1].level = 2;
  game._recount(human);
  const fort = spreadSites(game, human, 'fort', home, 1);
  order(game, human, { type: 'buildBatch', kind: 'fort', tiles: fort, seq: 2 }); // en obras
  human.gold = 2_500_000;
  const rows = buildingSummary(game, human, 5);
  assert.deepEqual(rows.map((r) => r.kind), MANAGED_KINDS.filter((k) => game.isAllowed(k)));
  const city = rows.find((r) => r.kind === 'city');
  assert.equal(city.count, 4);
  assert.deepEqual(city.levels, [[1, 2], [2, 1], [CONFIG.maxLevel, 1]]);
  assert.equal(city.maxed, 1);
  assert.equal(city.works, 0);
  assert.equal(city.upgradable, 3, 'el de nivel máximo no cuenta');
  assert.equal(city.ask, 3, 'se pide lo que hay, no cinco');
  // Con 2,5M y la escalera en el tope (1M cada mejora): da para dos
  assert.equal(city.next, 1_000_000);
  assert.equal(city.units, 2);
  assert.equal(city.total, 2_000_000);
  assert.equal(city.lot, true);
  const f = rows.find((r) => r.kind === 'fort');
  assert.equal(f.count, 1);
  assert.equal(f.works, 1);
  assert.deepEqual(f.levels, [], 'una obra nueva aún no tiene nivel');
  assert.equal(f.upgradable, 0);
  assert.equal(rows.find((r) => r.kind === 'port').count, 0);
  assert.equal(rows.find((r) => r.kind === 'silo').lot, false, 'el silo, de uno en uno');
  // Y lo que dice es lo que hace la orden
  const spent = human.spent.buildings;
  order(game, human, { type: 'upgradeBatch', kind: 'city', count: city.units, seq: 3 });
  assert.equal(human.spent.buildings - spent, city.total);
  assert.equal(human.batchLast.built, 2);
  assert.deepEqual([list[2].target, list[3].target, list[1].target], [2, 2, 0], 'los de nivel más bajo primero');
  // Recorrerlos en el mapa: del nivel más bajo al más alto; con nivel, solo esos
  assert.deepEqual(buildingsOf(game, human, 'city').map((b) => b.id), [list[2].id, list[3].id, list[1].id, list[0].id]);
  assert.deepEqual(buildingsOf(game, human, 'city', 2).map((b) => b.id), [list[1].id]);
  assert.deepEqual(buildingsOf(game, human, 'port'), []);
});

test('gestor de edificios: la pestaña enseña niveles, «Ver», «Mejorar ×N» y pide confirmar', () => {
  const base = { kind: 'city', name: 'Ciudades', count: 4, levels: [[1, 2], [2, 1], [5, 1]], works: 1, maxed: 1, upgradable: 3, ask: 3, units: 2, total: 2_000_000, next: 1_000_000, reason: '', effect: '+25k tropas', lot: true };
  const rows = [base, { ...base, kind: 'port', name: 'Puertos', count: 0, levels: [], works: 0, maxed: 0, upgradable: 0, ask: 0, units: 0, total: 0 }];
  const html = buildingsHtml(rows, { n: 5, gold: 2_500_000 });
  assert.match(html, /Ciudades <b>×4<\/b>/);
  assert.match(html, /data-pe-ver="city" data-nivel="1"[^>]*>Nv 1<b>×2<\/b>/);
  assert.match(html, /class="pe-nivel tope" data-pe-ver="city" data-nivel="5"/);
  assert.match(html, /1 en obras/);
  assert.match(html, /data-pe-mejorar="city" data-cuantos="2">Mejorar ×2<small>/);
  assert.match(html, /data-pe-n="5" aria-pressed="true"/);
  assert.match(html, /Aún no tienes: puertos\./);
  assert.equal((html.match(/class="pe-fila"/g) || []).length, 1, 'solo las filas de lo que tienes');
  // Tras el primer toque: «Confirmar»
  assert.match(buildingsHtml(rows, { n: 5, armed: 'city', gold: 2_500_000 }), /class="pe-mejorar armado"[^>]*>Confirmar</);
  // Sin oro para ninguna: apagado y cuánto falta
  const poor = buildingsHtml([{ ...base, units: 0, total: 0 }], { n: 5, gold: 400_000 });
  assert.match(poor, /data-pe-mejorar="city" data-cuantos="0" disabled>Mejorar ×3<small>faltan /);
  // Todo al máximo, bloqueado por el ayuntamiento o el silo (de uno en uno)
  assert.match(buildingsHtml([{ ...base, upgradable: 0, maxed: 4, works: 0 }], {}), /Todo al máximo/);
  assert.match(buildingsHtml([{ ...base, reason: 'Se desbloquea con el ayuntamiento a nivel 4' }], {}), /nivel 4/);
  assert.match(buildingsHtml([{ ...base, kind: 'silo', name: 'Silos', lot: false, units: 1, ask: 1 }], { gold: 1e7 }), />Mejorar<small>/);
  // Sin edificios: se explica cómo empezar
  assert.match(buildingsHtml([{ ...base, count: 0 }], {}), /Aún no tienes edificios/);
  // Terminada la partida no se puede mejorar
  assert.match(buildingsHtml(rows, { n: 5, gold: 1e9, playing: false }), /data-pe-mejorar="city" data-cuantos="2" disabled/);
});

test('lote: una orden construye varias, cobra lo que dice la vista previa y deja cada obra en su casilla', () => {
  const { game, human, home } = setup();
  human.gold = 5_000_000;
  const sites = spreadSites(game, human, 'city', home, 5);
  assert.equal(sites.length, 5);
  const plan = game.batchPlan(human, 'city', 5);
  assert.equal(plan.units, 5);
  assert.equal(plan.total, 2_875_000);
  const before = human.gold;
  order(game, human, { type: 'buildBatch', kind: 'city', tiles: sites, seq: 1 });
  assert.equal(count(game, human, 'city'), 5);
  for (const t of sites) assert.equal(game.buildingAt.get(t)?.kind, 'city', 'cada una en su casilla, sin moverse');
  assert.equal(human.batchLast.built, 5);
  assert.equal(human.batchLast.spent, plan.total);
  assert.equal(human.batchLast.skipped, 0);
  // (el turno también da su oro pasivo: se compara lo gastado)
  assert.equal(human.spent.buildings, plan.total, 'se cobra exactamente el total del plan');
  assert.ok(Math.abs(before - plan.total + human.goldPerTick() - human.gold) < 1e-6);
  assert.equal(human.stats.built, 5);
  // Y la siguiente ya cuesta lo que decía el plan
  assert.equal(game.buildCost(human, 'city'), plan.next);
});

test('lote: si el oro se acaba a mitad, construye las que da y no cobra de más', () => {
  const { game, human, home } = setup();
  human.gold = 900_000; // 125k + 250k + 500k = 875k: da para 3 de 5
  const sites = spreadSites(game, human, 'city', home, 5);
  const plan = game.batchPlan(human, 'city', 5);
  assert.equal(plan.units, 3);
  order(game, human, { type: 'buildBatch', kind: 'city', tiles: sites, seq: 7 });
  assert.equal(count(game, human, 'city'), 3);
  assert.deepEqual(sites.slice(0, 3).map((t) => !!game.buildingAt.get(t)), [true, true, true], 'las tres primeras');
  assert.equal(human.batchLast.built, 3);
  assert.equal(human.batchLast.skipped, 2);
  assert.match(human.batchLast.reason, /Te falta oro/);
  assert.equal(human.spent.buildings, 875_000);
  assert.ok(human.gold >= 0 && human.gold < 100_000, 'nunca queda en negativo');
});

test('lote repetido: el mismo número de orden (o uno anterior, o ninguno) no hace nada', () => {
  const { game, human, home } = setup();
  human.gold = 1e9;
  const sites = spreadSites(game, human, 'fort', home, 6);
  order(game, human, { type: 'buildBatch', kind: 'fort', tiles: sites.slice(0, 3), seq: 50 });
  assert.equal(count(game, human, 'fort'), 3);
  const spent = human.spent.buildings;
  // Repetida por la red o por un doble toque: nada
  order(game, human, { type: 'buildBatch', kind: 'fort', tiles: sites.slice(3), seq: 50 });
  order(game, human, { type: 'buildBatch', kind: 'fort', tiles: sites.slice(3), seq: 49 });
  order(game, human, { type: 'buildBatch', kind: 'fort', tiles: sites.slice(3) });
  order(game, human, { type: 'buildBatch', kind: 'fort', tiles: sites.slice(3), seq: 1.5 });
  order(game, human, { type: 'upgradeBatch', kind: 'fort', count: 3, seq: 50 });
  assert.equal(count(game, human, 'fort'), 3);
  assert.equal(human.spent.buildings, spent);
  assert.equal(human.batchLast.seq, 50);
  // Dos lotes en el mismo turno con el mismo número: solo el primero
  game.queueIntent({ type: 'buildBatch', kind: 'fort', tiles: [sites[3]], seq: 51, playerId: human.id });
  game.queueIntent({ type: 'buildBatch', kind: 'fort', tiles: [sites[4]], seq: 51, playerId: human.id });
  game.tick();
  assert.equal(count(game, human, 'fort'), 4);
  assert.ok(game.buildingAt.get(sites[3]) && !game.buildingAt.get(sites[4]));
  // En cooperativo cada puesto lleva su cuenta: el reloj adelantado de uno no anula al otro
  order(game, human, { type: 'buildBatch', kind: 'fort', tiles: [sites[4]], seq: 9_000, by: 0 });
  order(game, human, { type: 'buildBatch', kind: 'fort', tiles: [sites[5]], seq: 10, by: 1 });
  assert.equal(count(game, human, 'fort'), 6);
});

test('lote: una casilla perdida antes de ejecutarse se salta; las demás se construyen a su precio', () => {
  const { game, human, rival, home } = setup();
  human.gold = 1e9;
  const sites = spreadSites(game, human, 'city', home, 5);
  // Entre la vista previa y el turno de la orden, el rival conquista la segunda
  game.setOwner(sites[1], rival.id);
  order(game, human, { type: 'buildBatch', kind: 'city', tiles: sites, seq: 3 });
  assert.equal(count(game, human, 'city'), 4);
  assert.equal(game.buildingAt.get(sites[1]), undefined, 'en la casilla perdida no hay nada');
  assert.equal(count(game, rival, 'city'), 0);
  assert.equal(human.batchLast.built, 4);
  assert.equal(human.batchLast.skipped, 1);
  assert.match(human.batchLast.reason, /tu territorio/);
  // Se cobran las cuatro primeras de la escalera, no cinco
  assert.equal(human.spent.buildings, 125_000 + 250_000 + 500_000 + 1_000_000);
});

test('lote: dos casillas al mismo hueco dan un solo edificio (la segunda no se vuelve mejora)', () => {
  const { map, game, human, home } = setup();
  human.gold = 1e9;
  const [a] = spreadSites(game, human, 'city', home, 1);
  // La misma casilla repetida y otra pegada (a menos de la distancia mínima)
  const pegada = map.index(map.x(a) + 2, map.y(a));
  assert.equal(game.owner[pegada], human.id);
  order(game, human, { type: 'buildBatch', kind: 'city', tiles: [a, a, pegada], seq: 4 });
  assert.equal(count(game, human, 'city'), 1);
  const b = game.buildingAt.get(a);
  assert.equal(b.target, 1, 'sigue siendo la obra nueva (nivel 1), no una mejora');
  assert.equal(human.batchLast.built, 1);
  assert.equal(human.batchLast.skipped, 2);
  assert.equal(human.spent.buildings, 125_000, 'se cobra una');
  // Ya terminada, un lote sobre ella tampoco la mejora: para eso está «Mejorar ×N»
  terminarObras(game);
  order(game, human, { type: 'buildBatch', kind: 'city', tiles: [a], seq: 5 });
  assert.equal(b.level, 1);
  assert.equal(b.target, 0);
  assert.equal(human.batchLast.built, 0);
  assert.equal(human.spent.buildings, 125_000);
});

test('mejorar en lote: N edificios distintos, del nivel más bajo al más alto; ni en obras ni al máximo', () => {
  const { game, human, home } = setup();
  human.gold = 1e12;
  const sites = spreadSites(game, human, 'fort', home, 6);
  order(game, human, { type: 'buildBatch', kind: 'fort', tiles: sites, seq: 1 });
  terminarObras(game);
  const forts = sites.map((t) => game.buildingAt.get(t));
  // Niveles 5 (máximo), 3, 1, 1, 2 y uno en obras
  forts[0].level = CONFIG.maxLevel;
  forts[1].level = 3;
  forts[4].level = 2;
  game._recount(human);
  game.build(human, 'fort', forts[5].tile); // mejora suelta: en obras
  assert.equal(forts[5].target, 2);
  assert.deepEqual(game.upgradeCandidates(human, 'fort').map((b) => b.id), [forts[2].id, forts[3].id, forts[4].id, forts[1].id]);
  // Tres: los dos de nivel 1 y el de nivel 2
  const plan = game.batchPlan(human, 'fort', 3);
  const spent = human.spent.buildings;
  order(game, human, { type: 'upgradeBatch', kind: 'fort', count: 3, seq: 2 });
  assert.deepEqual(forts.map((b) => b.target), [0, 0, 2, 2, 3, 2]);
  assert.equal(human.batchLast.built, 3);
  assert.equal(human.spent.buildings - spent, plan.total, 'cada mejora, a su precio de la escalera');
  // Pedir más de los que hay: solo el que queda (uno por edificio, sin encadenar niveles)
  order(game, human, { type: 'upgradeBatch', kind: 'fort', count: 25, seq: 3 });
  assert.deepEqual(forts.map((b) => b.target), [0, 4, 2, 2, 3, 2]);
  assert.equal(human.batchLast.built, 1);
  // Ya no queda nada que mejorar: ni cobra ni toca el de nivel máximo
  const spent2 = human.spent.buildings;
  order(game, human, { type: 'upgradeBatch', kind: 'fort', count: 5, seq: 4 });
  assert.equal(human.batchLast.built, 0);
  assert.match(human.batchLast.reason, /nada que mejorar/);
  assert.equal(human.spent.buildings, spent2);
  assert.equal(forts[0].level, CONFIG.maxLevel);
  assert.equal(forts[0].target, 0);
  // Con el oro justo para una, mejora una
  terminarObras(game);
  human.gold = game.buildCost(human, 'fort');
  order(game, human, { type: 'upgradeBatch', kind: 'fort', count: 5, seq: 5 });
  assert.equal(human.batchLast.built, 1);
  assert.ok(human.batchLast.skipped >= 1);
  assert.match(human.batchLast.reason, /Te falta oro/);
});

test('lote: respeta desbloqueos, reglas y fase; lo que no es de lote no pasa', () => {
  const { game, human, home } = setup(21, { taxes: false });
  human.gold = 1e9;
  assert.ok(human.capital, 'con capitales, el jugador tiene la suya');
  const sites = spreadSites(game, human, 'factory', home, 3);
  assert.ok(sites.length === 3);
  // La fábrica pide el ayuntamiento a nivel 4
  assert.match(game.batchReason(human, 'factory'), /nivel 4/);
  order(game, human, { type: 'buildBatch', kind: 'factory', tiles: sites, seq: 1 });
  assert.equal(count(game, human, 'factory'), 0);
  assert.equal(human.batchLast.built, 0);
  assert.equal(human.spent.buildings, 0);
  // Las ciudades, desde el principio
  assert.equal(game.batchReason(human, 'city'), '');
  // Unidades y silo: ni con una orden hecha a mano
  for (const kind of ['silo', 'missile', 'warship', 'capital', 'capUp']) {
    const r = game.buildBatch(human, kind, sites);
    assert.equal(r.built, 0, kind);
    assert.equal(game.upgradeBatch(human, kind, 3).built, 0, kind);
  }
  assert.equal(human.spent.buildings, 0);
  // Más de 25 casillas: solo cuentan las 25 primeras (la red ni las deja pasar)
  const many = spreadSites(game, human, 'fort', home, 25);
  const r = game.buildBatch(human, 'fort', [...many, ...many]);
  assert.ok(r.built <= BATCH_MAX && r.built === many.length);
  // Casillas que no son números o están fuera del mapa: se saltan sin romper nada
  const bad = game.buildBatch(human, 'city', [-1, 1.5, 'x', null, game.map.size + 5]);
  assert.equal(bad.built, 0);
  assert.equal(bad.skipped, 5);
});

test('lote durante el despliegue: no se aplica', () => {
  const map = generateMap(120 * RES, 80 * RES, 5);
  const game = new Game({ map, seed: 5, rules: DOC });
  const human = game.addPlayer('Yo', [0, 0, 255], true);
  game.start();
  const t = map.landTiles.find((x) => game.spawnCheck(human, x).ok);
  assert.ok(game.spawnPlayer(human, t));
  assert.equal(game.phase, 'spawn');
  human.gold = 1e9;
  order(game, human, { type: 'buildBatch', kind: 'city', tiles: [t], seq: 1 });
  assert.equal(game.buildings.length, 0);
  assert.equal(human.batchLast, undefined);
});

test('lote: el mismo resultado en dos equipos (misma semilla, mismas órdenes)', () => {
  const A = setup(33);
  const B = setup(33);
  for (const env of [A, B]) {
    env.human.gold = 12_000_000;
    env.rival.gold = 12_000_000;
  }
  // Cada equipo calcula su reparto con su propia copia: sale el mismo
  const sitesA = spreadSites(A.game, A.human, 'city', A.home, 10);
  const sitesB = spreadSites(B.game, B.human, 'city', B.home, 10);
  assert.deepEqual(sitesA, sitesB);
  const orders = [
    { type: 'buildBatch', kind: 'city', tiles: sitesA, seq: 1 },
    { type: 'buildBatch', kind: 'fort', tiles: spreadSites(A.game, A.human, 'fort', A.home + 40, 5), seq: 2 },
    { type: 'upgradeBatch', kind: 'city', count: 5, seq: 3 },
    { type: 'buildBatch', kind: 'city', tiles: sitesA, seq: 3 }, // repetida
  ];
  for (let i = 0; i < 400; i++) {
    for (const env of [A, B]) {
      if (i % 90 === 10 && orders[(i - 10) / 90]) env.game.queueIntent({ ...orders[(i - 10) / 90], playerId: env.human.id });
      env.game.tick();
    }
    if (i % 50 === 0) assert.equal(stateHash(A.game), stateHash(B.game), `turno ${i}`);
  }
  assert.equal(stateHash(A.game), stateHash(B.game));
  assert.equal(A.human.gold, B.human.gold);
  assert.deepEqual(A.human.batchLast, B.human.batchLast);
  assert.ok(count(A.game, A.human, 'city') >= 5, 'y se ha construido de verdad');
  assert.ok(A.game.buildings.some((b) => b.owner === A.human.id && b.kind === 'city' && Math.max(b.level, b.target) === 2), 'y mejorado');
});

test('red: las órdenes de lote pasan el filtro solo bien formadas', () => {
  assert.ok(INTENT_TYPES.has('buildBatch') && INTENT_TYPES.has('upgradeBatch'));
  const ok = cleanIntent({ type: 'buildBatch', kind: 'city', tiles: [5, 9, 12], seq: 77, extra: 'x', playerId: 3 });
  assert.deepEqual(ok, { type: 'buildBatch', seq: 77, kind: 'city', tiles: [5, 9, 12] });
  const tiles25 = Array.from({ length: 25 }, (_, i) => 1000 + i * 50);
  assert.equal(cleanIntent({ type: 'buildBatch', kind: 'fort', tiles: tiles25, seq: 1 }).tiles.length, 25);
  // Cabe de sobra en un turno aunque las casillas sean números grandes
  assert.ok(JSON.stringify(cleanIntent({ type: 'buildBatch', kind: 'fort', tiles: tiles25.map((t) => 9_000_000 + t), seq: Date.now() })).length < 400);
  const bad = [
    { type: 'buildBatch', kind: 'city', tiles: [], seq: 1 },
    { type: 'buildBatch', kind: 'city', tiles: [...tiles25, 7], seq: 1 },
    { type: 'buildBatch', kind: 'city', tiles: [5, -1], seq: 1 },
    { type: 'buildBatch', kind: 'city', tiles: [5, 1.5], seq: 1 },
    { type: 'buildBatch', kind: 'city', tiles: [5, '9'], seq: 1 },
    { type: 'buildBatch', kind: 'city', tiles: [5, 1e9], seq: 1 },
    { type: 'buildBatch', kind: 'city', tiles: 'todas', seq: 1 },
    { type: 'buildBatch', kind: 'city', tiles: { length: 2, 0: 1, 1: 2 }, seq: 1 },
    { type: 'buildBatch', kind: 'city', tiles: [5] },
    { type: 'buildBatch', kind: 'city', tiles: [5], seq: 0 },
    { type: 'buildBatch', kind: 'city', tiles: [5], seq: 1.5 },
    { type: 'buildBatch', kind: 'silo', tiles: [5], seq: 1 },
    { type: 'buildBatch', kind: 'missile', tiles: [5], seq: 1 },
    { type: 'buildBatch', kind: 'warship', tiles: [5], seq: 1 },
    { type: 'buildBatch', kind: 'capital', tiles: [5], seq: 1 },
    { type: 'buildBatch', tiles: [5], seq: 1 },
    { type: 'upgradeBatch', kind: 'city', count: 0, seq: 1 },
    { type: 'upgradeBatch', kind: 'city', count: 26, seq: 1 },
    { type: 'upgradeBatch', kind: 'city', count: 2.5, seq: 1 },
    { type: 'upgradeBatch', kind: 'city', count: '3', seq: 1 },
    { type: 'upgradeBatch', kind: 'city', count: 3 },
    { type: 'upgradeBatch', kind: 'hbomb', count: 3, seq: 1 },
    { type: 'upgradeBatch', kind: 'city', tiles: [5], seq: 1 },
  ];
  for (const b of bad) assert.equal(cleanIntent(b), null, JSON.stringify(b));
  assert.deepEqual(cleanIntent({ type: 'upgradeBatch', kind: 'sam', count: 25, seq: 9 }), { type: 'upgradeBatch', seq: 9, kind: 'sam', count: 25 });
  // La lista es una copia (lo que llega de la red no se comparte con el motor)
  const raw = { type: 'buildBatch', kind: 'city', tiles: [1, 2], seq: 2 };
  assert.notEqual(cleanIntent(raw).tiles, raw.tiles);
  // Una orden normal no arrastra listas ni cantidades
  const single = cleanIntent({ type: 'build', kind: 'city', tile: 5, tiles: [1, 2, 3], count: 9 });
  assert.deepEqual(single, { type: 'build', tile: 5, kind: 'city' });
});

test('franja de colocar: cantidad, coste real del lote, «Mejorar ×N» y «Confirmar»', () => {
  const card = { kind: 'city', name: 'Ciudad', cost: 125_000 };
  const p = { gold: 6_000_000 };
  const html = (lote) => FichaUI.prototype._dockHtml.call({ lote: () => lote }, card, p, '');
  const base = { kind: 'city', sizes: BATCH_SIZES, names: ['ciudad', 'ciudades'], reason: '', missing: 0, upgradable: 0, upN: 0, proposal: null };
  // Lo que no es de lote (o sin datos): la franja de siempre, sin botones de cantidad
  assert.doesNotMatch(html(null), /data-lote/);
  assert.doesNotMatch(html({ ...base, kind: 'fort', n: 5, want: 5, units: 5, total: 1 }), /data-lote/);
  // ×1: los cinco botones, el de ×1 marcado, sin «Mejorar» ni «Confirmar»
  const one = html({ ...base, n: 1, want: 1, units: 1, total: 125_000 });
  assert.equal((one.match(/class="lote-n"/g) || []).length, 5);
  assert.match(one, /data-lote="1" aria-pressed="true"/);
  assert.match(one, /data-lote="max" aria-pressed="false"/);
  assert.doesNotMatch(one, /data-lote-ok|data-lote-mejorar/);
  assert.match(one, /Toca tu territorio/);
  // ×5 sin tocar todavía: cuántas da el oro y lo que cuestan en total
  const five = html({ ...base, n: 5, want: 5, units: 5, total: 2_875_000, upgradable: 3, upN: 3 });
  assert.match(five, /data-lote="5" aria-pressed="true"/);
  assert.match(five, /se reparten 5 alrededor/);
  assert.match(five, /×5 · /);
  assert.match(five, /data-lote-mejorar aria-pressed="false"[^>]*>Mejorar ×3</);
  assert.doesNotMatch(five, /data-lote-ok/);
  // El oro no llega a todas, o a ninguna
  assert.match(html({ ...base, n: 10, want: 10, units: 4, total: 1_875_000 }), /El oro da para 4 de 10/);
  const none = html({ ...base, n: 5, want: 5, units: 0, total: 0, missing: 25_000 });
  assert.match(none, /Te faltan .* de oro/);
  assert.match(none, /dock-precio caro/);
  // Bloqueado por el ayuntamiento: se dice, y «Mejorar» no sale
  assert.match(html({ ...base, n: 5, want: 5, units: 5, total: 1, reason: 'Fábrica: se desbloquea con el ayuntamiento a nivel 4' }), /nivel 4/);
  // Con la propuesta en el mapa: resumen, nota y «Confirmar» con el total
  const prop = html({ ...base, n: 5, want: 5, units: 5, total: 2_875_000, proposal: { mode: 'build', count: 3, total: 875_000, note: 'Cerca de ahí solo caben 3', ok: true } });
  assert.match(prop, /<strong>3 ciudades<\/strong>/);
  assert.match(prop, /Cerca de ahí solo caben 3/);
  assert.match(prop, /data-lote-ok>Confirmar · /);
  const uno = html({ ...base, n: 5, want: 5, units: 5, total: 1, proposal: { mode: 'upgrade', count: 1, total: 250_000, left: 5_750_000, note: '', ok: true } });
  assert.match(uno, /<strong>Mejorar 1 ciudad<\/strong>/);
  // El oro que te queda después, con y sin nota
  assert.match(uno, /Te quedan [\d.,]+M · suben un nivel/);
  const queda = html({ ...base, n: 5, want: 5, units: 5, total: 1, proposal: { mode: 'build', count: 3, total: 875_000, left: 5_125_000, note: 'Cerca de ahí solo caben 3', ok: true } });
  assert.match(queda, /Cerca de ahí solo caben 3 · te quedan [\d.,]+M/);
  // Puestos en línea: el botón solo si toca, y lo que hay que tocar
  assert.doesNotMatch(uno, /data-lote-linea/);
  const fortCard = { kind: 'fort', name: 'Puesto defensivo', cost: 50_000 };
  const fhtml = (lote) => FichaUI.prototype._dockHtml.call({ lote: () => lote }, fortCard, p, '');
  const fbase = { ...base, kind: 'fort', names: ['puesto', 'puestos'], n: 5, want: 5, units: 5, total: 750_000 };
  assert.match(fhtml({ ...fbase, line: { on: false, from: false } }), /data-lote-linea aria-pressed="false"/);
  assert.match(fhtml({ ...fbase, line: { on: true, from: false } }), /Toca un extremo de la línea/);
  assert.match(fhtml({ ...fbase, line: { on: true, from: true } }), /Ahora toca el otro extremo/);
  // Una propuesta que ya no vale: «Confirmar» apagado
  assert.match(html({ ...base, n: 5, want: 5, units: 0, total: 0, proposal: { mode: 'build', count: 0, total: 0, note: 'Te faltan 9 de oro', ok: false } }), /data-lote-ok disabled/);
});

test('cooperativo: el lote pasa por el mismo filtro de papeles que construir de uno en uno', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const fn = main.slice(main.indexOf('function roleAllows'), main.indexOf('/** Toda acción del jugador pasa por aquí'));
  assert.match(fn, /BUILD_TYPES\.has\(intent\.type\)/, 'los tres tipos de construir van juntos');
  assert.match(main, /const BUILD_TYPES = new Set\(\['build', 'buildBatch', 'upgradeBatch'\]\)/);
});
