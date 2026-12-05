// Caracteres de las naciones de la IA (documento de gameplay, 05; doc-2.15).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AI_PROFILES, AI_PROFILE_IDS, BIG_SHARE, NEUTRAL, pickAiProfile, profileLabel, profileMods } from '../src/ia-perfiles.js';
import { Game } from '../src/game.js';
import { generateMap } from '../src/map.js';
import { DEFAULT_RULES, cleanRules } from '../src/config.js';
import { SPEC_IDS } from '../src/tecnologias.js';
import { RANKED_FIXED_RULES } from '../src/rangos.js';

function world(seed, rules = {}, bots = 12) {
  const map = generateMap(160, 110, 9);
  const game = new Game({ map, seed, rules: { ...DEFAULT_RULES, ...rules } });
  const yo = game.addPlayer('Tú', [40, 120, 255], true);
  game.human = yo;
  game.addBots(bots, 'normal', null);
  game.addColonies(4);
  game.start();
  game.spawnPlayer(yo, game.findSpawnTile());
  return game;
}

test('caracteres: son seis, con nombre, icono y una frase de qué esperar', () => {
  assert.deepEqual(AI_PROFILE_IDS, ['expansionista', 'industrial', 'comercial', 'defensivo', 'agresivo', 'diplomatico']);
  for (const id of AI_PROFILE_IDS) {
    const p = AI_PROFILES[id];
    assert.ok(p.name && p.icon && p.short.length > 20 && p.short.length < 90, id);
    assert.equal(profileLabel(id), `${p.icon} ${p.name}`);
  }
  assert.equal(profileLabel(''), '');
  assert.equal(profileLabel('nada'), '');
});

test('caracteres: solo mueven umbrales que existen, y con valores con sentido', () => {
  for (const id of AI_PROFILE_IDS) {
    const mods = AI_PROFILES[id].mods;
    for (const k of Object.keys(mods)) assert.ok(k in NEUTRAL, `${id}: «${k}» no es un umbral de BotBrain`);
    const m = profileMods(id);
    assert.ok(Object.isFrozen(m));
    for (const k of Object.keys(NEUTRAL)) {
      if (k === 'spec') assert.ok(m.spec === null || SPEC_IDS.includes(m.spec), `${id}: especialización`);
      else if (k === 'tech') assert.ok(m.tech === null || [...m.tech].sort().join() === 'def,eco,mil', `${id}: ramas`);
      else assert.ok(Number.isFinite(m[k]), `${id}.${k}`);
    }
    // Probabilidades dentro de 0-1 y divisores positivos
    for (const k of ['capUp', 'factory1', 'factory', 'port', 'sam', 'upgrade', 'help', 'sea', 'bankAt', 'bankShare']) assert.ok(m[k] > 0 && m[k] <= 1, `${id}.${k}`);
    for (const k of ['factoryPer', 'portPer', 'threat', 'points', 'boats']) assert.ok(m[k] >= 1, `${id}.${k}`);
  }
  // Y todos los umbrales los mueve algún carácter (si no, sobran)
  const used = new Set(AI_PROFILE_IDS.flatMap((id) => Object.keys(AI_PROFILES[id].mods)));
  assert.deepEqual(Object.keys(NEUTRAL).filter((k) => !used.has(k)), []);
  assert.equal(profileMods('nada'), NEUTRAL);
  assert.equal(profileMods(''), NEUTRAL);
});

test('equilibrio: lo que mueve la intensidad de la guerra suma (casi) cero entre los seis', () => {
  // Lo prudente de unos lo compensa lo lanzado de otros: así el mundo se
  // reparte al mismo ritmo y la partida no se alarga (docs/ia-perfiles.md)
  const sum = (k) => AI_PROFILE_IDS.reduce((a, id) => a + (profileMods(id)[k] - NEUTRAL[k]), 0);
  assert.ok(Math.abs(sum('aggression')) <= 0.05, `agresividad: ${sum('aggression')}`);
  assert.ok(Math.abs(sum('keep')) <= 0.03, `tropas en casa: ${sum('keep')}`);
  assert.ok(Math.abs(sum('odds')) <= 0.05, `ventaja pedida: ${sum('odds')}`);
  assert.equal(sum('wars'), 0);
});

test('equilibrio: una nación grande deja la prudencia de su carácter y remata como las de siempre', () => {
  // (una defensiva en cabeza que solo ataca «con ventaja clara» alargaba el final)
  assert.ok(BIG_SHARE >= 0.05 && BIG_SHARE <= 0.2);
  const g = world(31, { aiProfiles: true });
  while (g.phase === 'spawn') g.tick();
  const brain = [...g.brains.values()].find((b) => b.profile === 'defensivo' && b.player.alive);
  assert.ok(brain, 'hay una nación defensiva');
  const p = brain.player;
  const rival = g.players.find((x) => x && x.alive && !x.weak && !x.isHuman && x !== p);
  let called = false;
  g.launchAttack = () => (called = true);
  const max = p.maxTroops();
  p.troops = max * 0.9;
  const small = p.tiles;
  const attacks = (tiles, troops) => {
    p.tiles = tiles;
    rival.troops = troops;
    called = false;
    brain._attackTurn(new Map([[rival.id, 60]]), max);
    return called;
  };
  let soloGrande = 0;
  for (let troops = max * 0.1; troops <= max * 1.2; troops += max * 0.01) {
    const pequena = attacks(small, troops);
    const grande = attacks(Math.ceil(g.map.landCount * BIG_SHARE), troops);
    assert.ok(grande || !pequena, 'de grande no es más prudente que de pequeña');
    if (grande && !pequena) soloGrande++;
  }
  assert.ok(soloGrande > 0, 'hay rivales a los que solo se atreve a atacar cuando ya es grande');
  // Sin carácter (la regla apagada) no cambia nada con el tamaño
  const g2 = world(31, { aiProfiles: false });
  while (g2.phase === 'spawn') g2.tick();
  const b2 = g2.brains.get(p.id);
  assert.equal(b2.baseAggression, b2.aggression);
  assert.equal(b2.profile, '');
});

test('caracteres: ninguno usa las bombas más que la IA de antes', () => {
  for (const id of AI_PROFILE_IDS) {
    const m = profileMods(id);
    assert.ok(m.silo > 0 && m.silo <= 1, `${id}: silos`);
    assert.ok(m.missile > 0 && m.missile <= 1, `${id}: bombas`);
  }
  // Y la agresividad con la que se decide un silo o un lanzamiento nunca es
  // mayor que la que tendría esa misma nación sin carácter
  const con = world(31, { aiProfiles: true });
  const sin = world(31, { aiProfiles: false });
  let mas = 0;
  for (const p of con.players) {
    if (!p || p.isHuman || p.weak) continue;
    const a = con.brains.get(p.id);
    const b = sin.brains.get(p.id);
    assert.ok(a.bombAggression <= b.aggression + 1e-12, `${p.name}: ${a.bombAggression} > ${b.aggression}`);
    assert.equal(b.bombAggression, b.aggression);
    if (a.aggression > b.aggression) mas++;
  }
  assert.ok(mas > 0, 'algún carácter sí es más agresivo en sus guerras (si no, la prueba no dice nada)');
});

test('reparto: sale de la semilla y del número de la nación, toca a los seis y no cambia entre equipos', () => {
  for (const seed of [1, 77, 123456789]) {
    const count = Object.fromEntries(AI_PROFILE_IDS.map((id) => [id, 0]));
    for (let id = 1; id <= 90; id++) {
      const a = pickAiProfile(seed, id);
      assert.equal(a, pickAiProfile(seed, id));
      count[a]++;
    }
    for (const id of AI_PROFILE_IDS) assert.ok(count[id] >= 6 && count[id] <= 26, `semilla ${seed}: ${id} sale ${count[id]} veces de 90`);
  }
  let distintos = 0;
  for (let id = 1; id <= 90; id++) if (pickAiProfile(1, id) !== pickAiProfile(2, id)) distintos++;
  assert.ok(distintos > 45, 'otra semilla, otro reparto');
});

test('partida: las naciones de la IA tienen carácter; las colonias y los jugadores, no', () => {
  const g = world(5);
  assert.equal(g.rules.aiProfiles, true, 'de serie, con caracteres');
  const vistos = new Set();
  for (const p of g.players) {
    if (!p) continue;
    const brain = g.brains.get(p.id);
    if (p.isHuman || p.weak) {
      assert.equal(p.aiProfile, '', p.name);
      continue;
    }
    assert.ok(AI_PROFILE_IDS.includes(p.aiProfile), p.name);
    assert.equal(p.aiProfile, pickAiProfile(g.seed, p.id));
    assert.equal(brain.profile, p.aiProfile);
    assert.equal(brain.m, profileMods(p.aiProfile));
    vistos.add(p.aiProfile);
  }
  assert.ok(vistos.size >= 3, 'con doce naciones salen varios caracteres');
});

test('sin la regla: la IA de siempre (umbrales neutros) y el mismo azar gastado', () => {
  const con = world(9, { aiProfiles: true });
  const sin = world(9, { aiProfiles: false });
  for (const p of sin.players) {
    if (!p || p.isHuman) continue;
    assert.equal(p.aiProfile, '');
    const brain = sin.brains.get(p.id);
    if (!p.weak) assert.equal(brain.m, NEUTRAL);
  }
  // El carácter no gasta el azar de la partida: los nombres, colores y sitios
  // son los mismos, y la siguiente tirada también
  assert.deepEqual(con.players.filter(Boolean).map((p) => p.name), sin.players.filter(Boolean).map((p) => p.name));
  assert.equal(con.rng.float(), sin.rng.float());
});

test('reglas: `aiProfiles` va encendida de serie, se puede apagar y el competitivo la apaga', () => {
  assert.equal(DEFAULT_RULES.aiProfiles, true);
  assert.equal(cleanRules({}).aiProfiles, true);
  assert.equal(cleanRules({ aiProfiles: false }).aiProfiles, false);
  assert.equal(cleanRules({ aiProfiles: 'no' }).aiProfiles, true, 'solo `false` la apaga');
  assert.equal(RANKED_FIXED_RULES.aiProfiles, false);
  assert.equal(cleanRules({ ...DEFAULT_RULES, ...RANKED_FIXED_RULES }).aiProfiles, false);
});

test('determinismo: la misma semilla con caracteres da la misma partida', () => {
  const play = () => {
    const g = world(17, { aiProfiles: true, profile: 'clasico' });
    for (let i = 0; i < 900 && g.phase !== 'ended'; i++) g.tick();
    return g.players.filter(Boolean).map((p) => `${p.id}:${p.tiles}:${Math.round(p.troops)}:${Math.round(p.gold)}`).join(';');
  };
  assert.equal(play(), play());
});
