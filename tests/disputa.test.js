// Puntos en disputa (documento de gameplay, 05: «Objetivos estratégicos
// dinámicos»; doc-2.16): rondas, premio único y nada que se pueda exprimir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { generateMap } from '../src/map.js';
import { CONFIG, DEFAULT_RULES, cleanRules } from '../src/config.js';
import { DISPUTA, DISPUTE_DIRS, POI, disputeCount, disputeGold } from '../src/estrategia.js';
import { RANKED_FIXED_RULES } from '../src/rangos.js';
import { settingsDiff } from '../src/configurador.js';
import { report } from '../herramientas/disputas.js';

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

/** Juega hasta que se abre la primera ronda (o hasta `max` turnos). */
function untilRound(game, max = 6000) {
  while (!game.dispute && game.phase !== 'ended' && game.ticks < max) game.tick();
  return game.dispute;
}

const nations = (g) => g.players.filter((p) => p && p.alive && !p.weak);

test('cuántos y cuánto: un punto cada ocho naciones (de 1 a 6) y el premio de un minuto de la nación media', () => {
  assert.equal(disputeCount(90, 20), 6);
  assert.equal(disputeCount(24, 20), 3);
  assert.equal(disputeCount(5, 20), 1);
  assert.equal(disputeCount(2, 20), 1);
  assert.equal(disputeCount(40, 2), 2, 'no más que los disputables');
  assert.equal(disputeCount(40, 0), 0);
  // 2.300 de oro por segundo de media → 138.000; nunca por debajo del mínimo
  assert.equal(disputeGold(230), 138000);
  assert.equal(disputeGold(0), DISPUTA.goldMin);
  assert.equal(disputeGold(10, 2), DISPUTA.goldMin * 2, 'el mínimo sigue al precio de las reglas');
  assert.equal(disputeGold(NaN), DISPUTA.goldMin);
  // Las direcciones en que se mira alrededor: dieciséis, enteras y sin repetir
  assert.equal(DISPUTE_DIRS.length, 16);
  assert.equal(new Set(DISPUTE_DIRS.map(([x, y]) => `${x},${y}`)).size, 16);
  for (const [x, y] of DISPUTE_DIRS) assert.ok(Number.isInteger(x) && Number.isInteger(y) && Math.max(Math.abs(x), Math.abs(y)) === 2);
  // Una ronda es corta y deja descanso: no hay disputa todo el rato
  assert.ok(DISPUTA.hold <= 1200 && DISPUTA.rest >= DISPUTA.hold);
  assert.ok(DISPUTA.aliveStop > 0 && DISPUTA.aliveStop < 1 && DISPUTA.leaderStop > 0 && DISPUTA.leaderStop < 1);
});

test('reglas: `disputes` va encendida de serie, se puede apagar y el competitivo la apaga', () => {
  assert.equal(DEFAULT_RULES.disputes, true);
  assert.equal(cleanRules({}).disputes, true);
  assert.equal(cleanRules({ disputes: false }).disputes, false);
  assert.equal(cleanRules({ disputes: 0 }).disputes, true, 'solo `false` la apaga');
  assert.equal(RANKED_FIXED_RULES.disputes, false);
  assert.equal(cleanRules({ ...DEFAULT_RULES, ...RANKED_FIXED_RULES }).disputes, false);
  // Y el anfitrión que la quita lo dice a los invitados
  const diff = settingsDiff({ rules: { ...DEFAULT_RULES } }, { rules: { ...DEFAULT_RULES, disputes: false } });
  assert.ok(diff.some((t) => /puntos en disputa/.test(t)), diff.join(' · '));
});

test('sin la regla no hay rondas ni se gasta el azar de la partida', () => {
  const g = world(7, { disputes: false });
  for (let i = 0; i < CONFIG.spawnTicks + DISPUTA.first + 50; i++) g.tick();
  assert.equal(g.dispute, null);
  assert.equal(g._disputeAt, 0);
  assert.equal(g.disputeLeft(), null);
  assert.deepEqual(g.disputedPoints(), []);
  // La misma partida con la regla, justo antes de la primera ronda, va idéntica
  const a = world(7, { disputes: false });
  const b = world(7, { disputes: true });
  for (let i = 0; i < CONFIG.spawnTicks + DISPUTA.first - 1; i++) {
    a.tick();
    b.tick();
  }
  assert.equal(a.rng.peek(), b.rng.peek());
  assert.deepEqual(Array.from(a.owner), Array.from(b.owner));
});

test('la primera ronda: a los 2 min de empezar, con puntos estratégicos entre dos naciones y sin guarnición', () => {
  const g = world(7);
  const d = untilRound(g);
  assert.ok(d, 'se abre una ronda');
  assert.equal(d.since, CONFIG.spawnTicks + DISPUTA.first);
  assert.equal(d.until, d.since + DISPUTA.hold);
  assert.equal(g.disputeLeft(), DISPUTA.hold / 10);
  const pts = g.disputedPoints();
  assert.equal(pts.length, d.ids.length);
  assert.ok(pts.length <= disputeCount(nations(g).length, 99), 'uno por cada ocho naciones como mucho');
  assert.ok(pts.length >= 1 && pts.length <= DISPUTA.max);
  const W = g.map.width;
  for (const pt of pts) {
    assert.notEqual(pt.kind, 'capital', 'las capitales no entran');
    assert.ok(g.isDisputed(pt));
    // Dos naciones en pie alrededor (la dueña cuenta)
    const around = new Set();
    const own = g.players[g.owner[pt.tile]];
    if (own && own.alive && !own.weak) around.add(own.id);
    for (const r of DISPUTA.near) {
      for (const [dx, dy] of DISPUTE_DIRS) {
        const x = pt.x + ((dx * r) >> 1);
        const y = pt.y + ((dy * r) >> 1);
        if (x < 0 || y < 0 || x >= W || y >= g.map.height) continue;
        const p = g.players[g.owner[y * W + x]];
        if (p && p.alive && !p.weak) around.add(p.id);
      }
    }
    assert.ok(around.size >= 2, `${pt.name}: ${around.size} naciones alrededor`);
    // Sin guarnición mientras dura (salvo que la pise la de un lugar de interés)
    if (!g.lugarNear(pt.tile, POI.garrisonRadius * 2)) assert.equal(g.garrison[pt.tile], 0, `${pt.name}: guarnición`);
  }
  // El premio es el de la tabla: un minuto de la nación media en ese turno (redondeado)
  assert.ok(d.gold >= DISPUTA.goldMin && d.gold % 1000 === 0);
  // Y a quien juega se le avisa
  assert.ok(g.eventLog.some((e) => /^🎯/.test(e.text) && /disputa/.test(e.text)), 'aviso de la ronda');
});

test('al acabar: cobra una vez quien lo tiene, el mismo premio para cualquiera, y vuelve la guarnición', () => {
  const g = world(7);
  const d = untilRound(g);
  const pts = g.disputedPoints();
  const ns = nations(g).sort((a, b) => b.tiles - a.tiles);
  const big = ns[0];
  const small = ns[ns.length - 1];
  const colony = g.players.find((p) => p && p.alive && p.weak);
  // Por el camino cambia de manos varias veces: no paga nada hasta el final
  const pt = pts[0];
  const goldOf = () => g.players.map((p) => (p ? p.gold : 0));
  const before = goldOf();
  for (const id of [big.id, small.id, big.id, small.id]) g.owner[pt.tile] = id;
  assert.deepEqual(goldOf(), before, 'tomarlo y perderlo no da nada');
  assert.equal(big.stats.disputes || 0, 0);
  // Resolvemos: el primero es de la nación más pequeña; el resto, de la mayor, de una colonia o de nadie
  g.owner[pt.tile] = small.id;
  const others = pts.slice(1);
  others.forEach((x, i) => (g.owner[x.tile] = i === 0 ? big.id : i === 1 && colony ? colony.id : 0));
  g._resolveDispute();
  const after = goldOf();
  assert.equal(after[small.id] - before[small.id], d.gold, 'la pequeña cobra el premio entero');
  if (others.length) assert.equal(after[big.id] - before[big.id], d.gold, 'la mayor cobra exactamente lo mismo');
  if (colony) assert.equal(after[colony.id], before[colony.id], 'las colonias no cobran');
  const paid = after.reduce((a, v, i) => a + (v - before[i]), 0);
  assert.equal(paid, d.gold * (1 + (others.length ? 1 : 0)), 'una paga por punto con dueña, ni una más');
  assert.equal(small.stats.disputes, 1);
  assert.equal(g.dispute, null);
  for (const x of pts) assert.ok(g.garrison[x.tile] >= 1, `${x.name}: recupera la guarnición`);
  // Resolver otra vez no existe: sin ronda no hay nada que pagar
  assert.equal(g.disputeLeft(), null);
  // Efecto en el mapa y aviso
  assert.ok(g.effects.some((e) => e.kind === 'disputa' && e.owner === small.id && e.gold === d.gold));
  assert.ok(g.eventLog.some((e) => /^🎯 Disputa resuelta|^🎯 .*al acabar la disputa|^🎯 Te llevas/.test(e.text)));
});

test('el premio no depende de quién va en cabeza: lo fija la ronda al abrirse', () => {
  const g = world(11);
  const d = untilRound(g);
  const gold = d.gold;
  const leader = nations(g).sort((a, b) => b.tiles - a.tiles)[0];
  leader.gold += 5e6; // el líder se hace riquísimo a mitad de la ronda
  leader.tiles += 1000;
  assert.equal(g.dispute.gold, gold, 'el premio anunciado no se mueve');
  // Y sale de la media de las naciones, no del que más ingresa
  let sum = 0;
  const ns = nations(g);
  for (const p of ns) sum += p.goldPerTick();
  assert.ok(gold <= Math.max(DISPUTA.goldMin, disputeGold(Math.max(...ns.map((p) => p.goldPerTick())))), 'no pasa de un minuto del que más ingresa');
  assert.ok(sum > 0);
});

test('rondas: la siguiente llega tras el descanso, sin repetir puntos, y no se abre con alguien a punto de ganar', () => {
  const g = world(7);
  const d = untilRound(g);
  const first = [...d.ids];
  // Mientras dura nadie cobra, pase lo que pase con los puntos
  while (g.dispute && g.ticks < d.until - 1) g.tick();
  for (const p of g.players) if (p) assert.equal(p.stats.disputes || 0, 0, `${p.name} cobra antes de tiempo`);
  while (g.dispute && g.phase !== 'ended') g.tick();
  assert.equal(g.ticks, d.until, 'se resuelve al acabar la cuenta');
  assert.deepEqual(g._disputeLast, first);
  assert.equal(g._disputeAt, d.until + DISPUTA.rest);
  // Con el dominio en marcha se espera (y no gasta azar)
  const rngBefore = g.rng.peek();
  g.dominion = { id: nations(g)[0].id, since: g.ticks };
  g._tickDispute();
  assert.equal(g.dispute, null);
  assert.equal(g._disputeAt, g.ticks + DISPUTA.retry);
  assert.equal(g.rng.peek(), rngBefore);
  g.dominion = null;
  // Con alguien cerca de ganar (el 70 % de lo que hace falta: el 35 % del mundo), tampoco
  const top = g.leader();
  const tiles = top.tiles;
  const near = Math.ceil(g.map.landCount * g.rules.winShare * DISPUTA.leaderStop);
  top.tiles = near;
  assert.equal(g._disputesOver(), true);
  g._tickDispute();
  assert.equal(g.dispute, null, 'con el 35 % no se abre');
  assert.equal(g.rng.peek(), rngBefore);
  top.tiles = Math.min(tiles, near - 1);
  // Ni cuando queda en pie menos del 40 % de las naciones que empezaron
  const started = g._disputeNations;
  assert.ok(started >= nations(g).length && started <= 13, `empezaron ${started}`);
  if (!g._disputesOver()) {
    g._disputeNations = Math.floor(nations(g).length / DISPUTA.aliveStop) + 1;
    assert.equal(g._disputesOver(), true, 'con pocas naciones en pie, se acabaron las rondas');
    g._disputeNations = started;
    assert.equal(g._disputesOver(), false);
  }
  top.tiles = tiles;
  // La siguiente no repite ninguno de la anterior
  for (let i = 0; i < 20; i++) {
    const picks = g._pickDisputes();
    for (const pt of picks) assert.ok(!first.includes(pt.id), `${pt.name} repite`);
  }
});

test('la IA los tiene en cuenta: su dueño vale más como objetivo y la ofensiva apunta al punto', () => {
  const g = world(7);
  untilRound(g);
  const pts = g.disputedPoints().filter((pt) => {
    const o = g.players[g.owner[pt.tile]];
    return o && o.alive && !o.weak;
  });
  assert.ok(pts.length, 'algún punto en disputa tiene dueña');
  const pt = pts[0];
  const holder = g.players[g.owner[pt.tile]];
  const brain = [...g.brains.values()].find((b) => b.player.alive && !b.player.weak && b.player !== holder && !b.player.isHuman);
  const con = brain._pointValue(holder);
  assert.equal(brain._disputeTile(holder), pt.tile);
  const saved = g.dispute;
  g.dispute = null;
  const sin = brain._pointValue(holder);
  assert.equal(brain._disputeTile(holder), -1);
  g.dispute = saved;
  assert.ok(con > sin, `con disputa ${con} > sin ${sin}`);
  // Quien no tiene ninguno no cambia
  const other = nations(g).find((p) => p !== holder && p !== brain.player && !g.disputedPoints().some((x) => g.owner[x.tile] === p.id));
  if (other) {
    const a = brain._pointValue(other);
    g.dispute = null;
    assert.equal(brain._pointValue(other), a);
    g.dispute = saved;
  }
  // La ofensiva contra el dueño lleva el punto como foco
  const p = brain.player;
  let opts = null;
  g.launchAttack = (who, id, troops, o) => {
    opts = { id, o };
    return true;
  };
  const max = p.maxTroops();
  p.troops = max * 0.95;
  holder.troops = 10;
  brain._attackTurn(new Map([[holder.id, 60]]), max);
  assert.ok(opts, 'ataca');
  assert.equal(opts.id, holder.id);
  assert.deepEqual(opts.o, { focus: pt.tile });
  // Sin ronda, la misma llamada de siempre (sin foco)
  g.dispute = null;
  opts = null;
  p.troops = max * 0.95;
  brain._attackTurn(new Map([[holder.id, 60]]), max);
  assert.ok(opts);
  assert.equal(opts.o, undefined);
});

test('determinismo: la misma semilla da las mismas rondas y la misma partida', () => {
  const play = () => {
    const g = world(17);
    const log = [];
    let prev = null;
    for (let i = 0; i < CONFIG.spawnTicks + DISPUTA.first + DISPUTA.hold + 60 && g.phase !== 'ended'; i++) {
      g.tick();
      if (g.dispute && g.dispute !== prev) log.push(`${g.ticks}:${g.dispute.ids.join(',')}:${g.dispute.gold}`);
      prev = g.dispute;
    }
    return `${log.join('|')}#${g.players.filter(Boolean).map((p) => `${p.id}:${p.tiles}:${Math.round(p.troops)}:${Math.round(p.gold)}`).join(';')}#${g.rng.peek()}`;
  };
  const a = play();
  assert.ok(/^\d+:\d/.test(a), 'hubo una ronda');
  assert.equal(a, play());
});

test('no toca cómo se gana: las condiciones de victoria son las de siempre', () => {
  const con = world(3, { disputes: true });
  const sin = world(3, { disputes: false });
  assert.equal(con.rules.winShare, sin.rules.winShare);
  assert.equal(con.rules.victory, sin.rules.victory);
  // Una ronda abierta no hace ganar a nadie ni cambia el objetivo de la partida
  untilRound(con);
  assert.equal(con.winner, null);
  assert.deepEqual(Object.keys(con.victoryStatus()).sort(), Object.keys(sin.victoryStatus()).sort());
});

test('informe de la medición: sale entero con partidas con y sin rondas', () => {
  const base = { ended: true, winner: 'Gabón', reason: 'dominio', leader: [1, 2, 3, 4, 5, 6, 7, 8, 9], alive: [90, 85, 80, 70, 60, 50, 40, 30, 20], wars: 100, firstBomb: 500, income: 1e8, wall: 1 };
  const text = report([
    { ...base, seed: 1, con: false, s: 760, bombs: 4, rounds: [], prize: 0 },
    { ...base, seed: 1, con: true, s: 730, bombs: 3, rounds: [{ t: 150, n: 6, gold: 139000, vivas: 80, cambian: 3, cobran: 6, puestos: [1, 5, 9, 30, 44, 70], apuntadas: 12 }], prize: 834000 },
  ], { build: 'abc', mechVersion: 'doc-x' });
  assert.match(text, /# Puntos en disputa: medición/);
  assert.match(text, /\| Fin de la partida \(mediana\) \| 12:40 \| 12:10 \|/);
  assert.match(text, /−30 s de media/);
  assert.match(text, /\| Puntos que cambian de manos mientras dura \| 50 % \|/);
  assert.match(text, /\| Los cobra la nación más grande \| 17 % \|/);
  assert.match(text, /\| El premio, sobre todo el oro ingresado en la partida \| 0,83 % \|/);
  // Sin datos no revienta
  assert.match(report([]), /Puntos en disputa/);
});
