// Parte de guerra (regla `breaks`, doc-2.17): cada 5 min de partida, una marca
// (parón de 30 s de reloj, fuera de la simulación) y 30 s de alto el fuego.
// Lo que se comprueba:
//  · el calendario: cuándo hay marca y cuándo alto el fuego (y nunca con la regla apagada);
//  · con alto el fuego nadie ataca ni avanza (ni bots, ni barcos, ni misiles),
//    pero el oro sube, se construye y se proponen alianzas; al acabar, vuelve la guerra;
//  · las cuentas atrás de victoria esperan;
//  · da lo mismo jugarlo de un tirón que a trozos (tickPart): sigue siendo determinista;
//  · apagado en competitivo y en la partida guiada;
//  · los datos del parte (clasificación, amenazas, situación, objetivo de la
//    partida) salen de la partida sin tocarla, y el reloj del parón espera una
//    vez por marca;
//  · la pantalla: cada elemento que busca existe, no escribe HTML con nombres
//    de jugadores, no toca la partida, y el mapa se ve limpio mientras dura.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONFIG, DEFAULT_RULES, cleanRules } from '../src/config.js';
import { Game } from '../src/game.js';
import { generateMap } from '../src/map.js';
import { stateHash } from '../src/multiplayer.js';
import { RANKED_FIXED_RULES } from '../src/rangos.js';
import { placement } from '../src/resumen.js';
import { BreakHold, PREY_RATIO, REPORT_THREATS, REPORT_TOP, borderContacts, buildReport, deltaText, reportGoal, reportRanking, reportSituation, reportThreats } from '../src/parte.js';

const lee = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
const MARCA = CONFIG.spawnTicks + CONFIG.breakEvery;

function mundo(seed, rules = {}, bots = 8) {
  const map = generateMap(160, 110, 9);
  // (con el 90 % para ganar, la partida de prueba no se acaba antes de la marca)
  const game = new Game({ map, seed, rules: { ...DEFAULT_RULES, winShare: 0.9, ...rules } });
  const yo = game.addPlayer('Tú', [40, 120, 255], true);
  game.human = yo;
  game.addBots(bots, 'facil', null);
  game.addColonies(4);
  game.start();
  game.spawnPlayer(yo, game.findSpawnTile());
  return game;
}

/**
 * Un jugador de guion para que tu nación llegue viva y con vecinos a la marca:
 * cada 5 s manda un tercio de las tropas a por tierra libre.
 */
function guion(g) {
  const yo = g.human;
  if (g.phase === 'playing' && yo.alive && g.ticks % 50 === 0 && !g.inCeasefire()) g.launchAttack(yo, 0, Math.floor(yo.troops * 0.35));
}

/** Juega (con el guion) hasta el turno `hasta`. */
function jugar(g, hasta) {
  while (g.ticks < hasta && g.phase !== 'ended') {
    g.tick();
    guion(g);
  }
  return g;
}

/** Una partida jugada hasta la primera marca (se comparte entre tests). */
let enMarca = null;
function hastaLaMarca() {
  if (!enMarca) {
    const g = jugar(mundo(7), MARCA);
    assert.equal(g.phase, 'playing', 'la partida de prueba llega a la marca');
    assert.ok(g.human.alive, 'y tu nación sigue en pie');
    enMarca = g;
  }
  return enMarca;
}

test('calendario: una marca cada 5 min de partida y 30 s de alto el fuego después', () => {
  const g = new Game({ map: generateMap(40, 30, 3), seed: 1, rules: { ...DEFAULT_RULES } });
  assert.equal(CONFIG.breakEvery, 3000);
  assert.equal(CONFIG.breakTruce, 300);
  assert.equal(CONFIG.breakHoldMs, 30000);
  // Antes de la primera marca, nunca (tampoco al empezar: la tregua inicial es otra cosa)
  for (const t of [0, CONFIG.spawnTicks, CONFIG.spawnTicks + 1, CONFIG.spawnTicks + 300, MARCA - 1, MARCA]) assert.equal(g._ceasefireAt(t), false, `turno ${t}`);
  // Los 300 turnos que siguen a cada marca
  for (const k of [1, 2, 5]) {
    const m = CONFIG.spawnTicks + k * CONFIG.breakEvery;
    assert.equal(g._ceasefireAt(m), false);
    assert.equal(g._ceasefireAt(m + 1), true);
    assert.equal(g._ceasefireAt(m + CONFIG.breakTruce), true);
    assert.equal(g._ceasefireAt(m + CONFIG.breakTruce + 1), false);
  }
  const off = new Game({ map: generateMap(40, 30, 3), seed: 1, rules: { ...DEFAULT_RULES, breaks: false } });
  for (const t of [MARCA, MARCA + 1, MARCA + 150]) assert.equal(off._ceasefireAt(t), false);
  assert.equal(off.nextBreakTick(), Infinity);
  assert.equal(off.breakCount(), 0);
});

test('la regla viene encendida, se puede apagar y va apagada en competitivo y en la partida guiada', () => {
  assert.equal(DEFAULT_RULES.breaks, true);
  assert.equal(cleanRules({}).breaks, true);
  assert.equal(cleanRules({ breaks: false }).breaks, false);
  assert.equal(RANKED_FIXED_RULES.breaks, false);
  assert.match(lee('src/main.js'), /guided: true,[^\n]*breaks: false/);
  assert.match(lee('src/home.js'), /toggle\('Parte de guerra cada 5 min[^']*', 'breaks'\)/);
});

test('en la marca: la partida avisa de que toca parón y empieza el alto el fuego', () => {
  const g = hastaLaMarca();
  assert.equal(g.ticks, MARCA);
  assert.equal(g.atBreak(), true);
  assert.equal(g.inCeasefire(), true);
  assert.equal(g.ceasefireLeft(), CONFIG.breakTruce);
  assert.equal(g.breakCount(), 1);
  assert.equal(g.nextBreakTick(), MARCA + CONFIG.breakEvery);
});

test('alto el fuego: nadie ataca ni avanza; se construye, se cobra y se pacta; después vuelve la guerra', () => {
  // Una partida propia, con un frente abierto justo antes de la marca
  const g = jugar(mundo(7), MARCA - 40);
  const yo = g.human;
  assert.ok(yo.alive, 'el jugador de prueba sigue en pie');
  const rival = [...borderContacts(g, yo).keys()].map((id) => g.players[id]).find((p) => p && p.alive && !p.weak && !yo.allies.has(p.id) && !g.pactBetween(yo.id, p.id));
  assert.ok(rival, 'la partida de prueba tiene un vecino');
  assert.equal(g.launchAttack(yo, rival.id, Math.floor(yo.troops * 0.3)), true, 'antes de la marca se puede atacar');
  while (g.ticks < MARCA) g.tick();
  assert.equal(g.phase, 'playing');
  assert.ok(g.attacks.some((a) => !a.done && !a.retreatAt), 'hay un frente abierto al llegar a la marca');
  const eventos = [];
  g.onEvent = (e) => eventos.push(e);
  const owner0 = Uint16Array.from(g.owner);
  const oro0 = g.players.map((p) => (p ? p.gold : 0));
  const ataques0 = g.attacks.filter((a) => !a.retreatAt).map((a) => [a, a.troops]);
  const barcos0 = g.boats.map((b) => `${b.pos}:${b.progress}`).join();
  const misiles0 = g.missiles.length;
  // Un turno dentro: ya no es la marca (la partida sigue) y las órdenes de ataque se rechazan con aviso
  g.tick();
  assert.equal(g.atBreak(), false);
  const vecino = [...borderContacts(g, yo).keys()].map((id) => g.players[id]).find((p) => p && p.alive && !yo.allies.has(p.id));
  const libre = [...yo.border].flatMap((t) => [t - 1, t + 1, t - g.map.width, t + g.map.width]).find((n) => n >= 0 && n < g.map.size && g.map.isLand(n) && g.owner[n] === 0);
  const antes = eventos.length;
  const tropas = Math.max(1, Math.floor(yo.troops * 0.2));
  if (vecino) assert.equal(g.launchAttack(yo, vecino.id, tropas), false, 'atacar a una nación');
  if (libre !== undefined) assert.equal(g.launchAttack(yo, 0, tropas, { focus: libre }), false, 'tampoco la tierra libre');
  if (vecino || libre !== undefined) assert.ok(eventos.slice(antes).some((e) => /Alto el fuego/.test(e.text)), 'se dice por qué');
  const mis = g._canLaunchMissile(yo, [...yo.border][0], 'missile');
  assert.equal(mis.ok, false);
  // Proponer una alianza sí se puede
  const otro = g.players.find((p) => p && p !== yo && p.alive && !p.weak && g.canPropose(yo, p).ok);
  if (otro) assert.equal(g.proposeAlliance(yo, otro), true, 'se puede proponer una alianza');
  // Y construir: las obras siguen su curso
  const obras0 = g.buildings.length;
  for (let i = 1; i < CONFIG.breakTruce; i++) g.tick();
  assert.equal(g.ticks, MARCA + CONFIG.breakTruce);
  let cambios = 0;
  for (let i = 0; i < owner0.length; i++) if (owner0[i] !== g.owner[i]) cambios++;
  assert.equal(cambios, 0, 'ninguna casilla cambia de dueño');
  for (const [a, tropas] of ataques0) if (!a.done) assert.equal(a.troops, tropas, 'los frentes no gastan ni avanzan');
  assert.equal(g.boats.map((b) => `${b.pos}:${b.progress}`).join(), barcos0, 'los barcos esperan');
  assert.ok(g.missiles.length <= misiles0, 'no sale ningún misil nuevo');
  const vivos = g.players.filter((p) => p && p.alive && !p.weak);
  assert.ok(vivos.every((p) => p.gold !== oro0[p.id]), 'la economía sigue');
  assert.ok(g.buildings.length >= obras0, 'los edificios siguen ahí (y los bots pueden construir)');
  // El último turno del alto el fuego avisa de que vuelve la guerra
  const fin = eventos.find((e) => /Fin del alto el fuego/.test(e.text));
  assert.ok(fin, 'se avisa del final');
  assert.equal(fin.sfx, 'guerra');
  assert.equal(g.inCeasefire(), false);
  assert.equal(g.ceasefireLeft(), 0);
  // …y vuelve: en los 20 s siguientes cambian casillas
  const owner1 = Uint16Array.from(g.owner);
  for (let i = 0; i < 200 && g.phase === 'playing'; i++) g.tick();
  cambios = 0;
  for (let i = 0; i < owner1.length; i++) if (owner1[i] !== g.owner[i]) cambios++;
  assert.ok(cambios > 0, 'tras el alto el fuego el frente sigue avanzando');
});

test('con alto el fuego, las cuentas atrás de victoria esperan', () => {
  const g = mundo(11, {}, 4);
  while (g.ticks < CONFIG.spawnTicks + 5) g.tick();
  const p = g.players.find((x) => x && x.alive && !x.weak);
  g.dominion = { id: p.id, since: 100 };
  g.goalHolders.set(p.id, 50);
  g._ceasefire = true;
  g._checkVictory();
  assert.equal(g.dominion ? g.dominion.since : 101, 101, 'el dominio no cuenta ese turno');
  assert.equal(g.goalHolders.get(p.id) ?? 51, 51);
});

test('determinista: de un tirón o a trozos (tickPart), el mismo estado al cruzar la marca', () => {
  const a = mundo(21, {}, 6);
  const b = mundo(21, {}, 6);
  const hasta = MARCA + CONFIG.breakTruce + 40;
  jugar(a, hasta);
  assert.equal(a.phase, 'playing');
  let marcas = 0;
  while (b.ticks < hasta && b.phase !== 'ended') {
    // Plazo ya vencido: cada llamada hace el mínimo trozo de turno
    while (!b.tickPart(0));
    guion(b);
    if (b.atBreak()) marcas++;
  }
  assert.equal(marcas, 1, 'a trozos también se ve la marca (una vez)');
  assert.equal(stateHash(b, false), stateHash(a, false));
  // A mitad de turno nunca se dice que toca parón
  const c = jugar(mundo(21, {}, 6), MARCA - 1);
  let aMedias = false;
  while (!c.tickPart(0)) if (c.atBreak()) aMedias = true;
  assert.equal(aMedias, false);
  assert.equal(c.atBreak(), true);
});

test('con la regla apagada no hay ni marca ni alto el fuego', () => {
  const g = mundo(7, { breaks: false }, 6);
  let visto = false;
  while (g.ticks < MARCA + 60 && g.phase !== 'ended') {
    g.tick();
    guion(g);
    if (g.atBreak() || g.inCeasefire()) visto = true;
  }
  assert.equal(g.ticks, MARCA + 60, 'la partida de prueba pasa de la marca');
  assert.equal(visto, false);
});

test('el parte: clasificación por territorio con tu fila, sin colonias y con los puestos oficiales', () => {
  const g = hastaLaMarca();
  const yo = g.human;
  const r = reportRanking(g, yo);
  assert.ok(r.rows.length >= 2 && r.rows.length <= REPORT_TOP + 1);
  assert.equal(r.rows.filter((x) => x.me).length, 1, 'tu fila está siempre');
  assert.equal(r.cut, r.rows.length > REPORT_TOP);
  assert.ok(r.rows.every((x) => !g.players[x.id].weak), 'las colonias no cuentan');
  for (const x of r.rows) assert.equal(x.place, placement(g, g.players[x.id]).place);
  const top = r.rows.slice(0, REPORT_TOP);
  for (let i = 1; i < top.length; i++) assert.ok(top[i - 1].share >= top[i].share);
  assert.equal(r.alive, g.players.filter((p) => p && !p.weak && p.alive).length);
  // Flechas: respecto al parte anterior
  const lider = r.rows[0];
  const prev = new Map([[lider.id, lider.place + 2]]);
  const r2 = reportRanking(g, yo, prev);
  assert.equal(r2.rows[0].delta, 2);
  assert.equal(deltaText(2), '▲2');
  assert.equal(deltaText(-1), '▼1');
  assert.equal(deltaText(0), '');
});

test('el parte: vecinos peligrosos de más a menos, sin aliados ni colonias, y quien te ataca cuenta más', () => {
  const g = hastaLaMarca();
  const yo = g.human;
  const lista = reportThreats(g, yo);
  assert.ok(lista.length <= REPORT_THREATS);
  for (let i = 1; i < lista.length; i++) assert.ok(lista[i - 1].score >= lista[i].score);
  for (const t of lista) {
    const p = g.players[t.id];
    assert.ok(p.alive && !p.weak && !yo.allies.has(t.id));
    assert.ok(['alta', 'media', 'baja'].includes(t.level));
    assert.ok(t.why.length > 0);
    assert.ok(Number.isFinite(t.x) && Number.isFinite(t.y));
  }
  const todos = reportThreats(g, yo, 99);
  const contactos = borderContacts(g, yo);
  for (const t of todos) assert.ok(contactos.has(t.id) || t.attacking > 0, 'solo quien hace frontera o te ataca');
  if (todos.length) {
    // Un aliado deja de ser una amenaza
    const primero = todos[0];
    yo.allies.add(primero.id);
    assert.ok(!reportThreats(g, yo, 99).some((t) => t.id === primero.id));
    yo.allies.delete(primero.id);
    // Y si alguien te ataca, sube
    const ultimo = todos[todos.length - 1];
    const falso = { done: false, targetId: yo.id, retreatAt: 0, troops: yo.troops, attacker: g.players[ultimo.id] };
    g.attacks.push(falso);
    const con = reportThreats(g, yo, 99).find((t) => t.id === ultimo.id);
    g.attacks.pop();
    assert.ok(con.score > ultimo.score);
    assert.equal(con.attacking, yo.troops);
    assert.match(con.why, /^Te ataca con /);
  }
  assert.deepEqual(reportThreats(g, null), []);
});

test('el parte: tu situación, lo que cambia de un parte a otro y nada de ello toca la partida', () => {
  const g = hastaLaMarca();
  const yo = g.human;
  const antes = stateHash(g, false);
  const cache = yo._nbSummary;
  const parte = buildReport(g, yo);
  assert.equal(stateHash(g, false), antes, 'leer el parte no cambia la partida');
  assert.equal(yo._nbSummary, cache, 'ni la caché de vecinos que leen los bots');
  assert.equal(parte.n, 1);
  assert.equal(parte.secs, CONFIG.breakEvery / 10);
  const s = parte.situation;
  assert.equal(s.alive, true);
  assert.equal(s.place, placement(g, yo).place);
  assert.equal(s.placeDelta, 0);
  assert.ok(s.troopsFill > 0 && s.troopsFill <= 1);
  assert.ok(s.verdict.text.length > 0 && ['bien', 'ojo', 'mal'].includes(s.verdict.kind));
  assert.equal(parte.snapshot.me.place, s.place);
  assert.equal(parte.snapshot.places.get(yo.id), s.place);
  // Con el parte anterior delante: puestos ganados y territorio
  const s2 = reportSituation(g, yo, { place: s.place + 3, share: s.share - 0.01 }, parte.threats);
  assert.equal(s2.placeDelta, 3);
  assert.ok(Math.abs(s2.shareDelta - 0.01) < 1e-9);
  // Eliminado: sin situación
  assert.deepEqual(reportSituation(g, { alive: false }), { alive: false });
  // Es solo lectura: sin azar, sin reloj y sin la caché de vecinos
  const codigo = lee('src/parte.js');
  assert.ok(!/Math\.random|performance\.now|Date\.now/.test(codigo));
  assert.ok(!/\.neighborSummary\(/.test(codigo), 'no llama a neighborSummary (escribe una caché que leen los bots)');
  assert.ok(!/game\.rng|queueIntent/.test(codigo));
});

test('el parte: presas, puesto de cada vecino, edificios, aliados y a qué se juega', () => {
  const g = hastaLaMarca();
  const yo = g.human;
  const antes = stateHash(g, false);
  const parte = buildReport(g, yo, { places: new Map(), alive: 99, me: null });
  // Cada vecino lleva su puesto y si es una presa (más débil, sin pacto y sin atacarte)
  for (const t of reportThreats(g, yo, 99)) {
    assert.equal(t.place, placement(g, g.players[t.id]).place);
    assert.equal(t.prey, t.ratio <= PREY_RATIO && !t.attacking && !t.pact, t.name);
    if (t.ratio < 0.1) assert.equal(t.why, 'Mucho más débil que tú');
  }
  // Las filas de la clasificación que son vecinos llevan su número de la lista
  parte.threats.forEach((t, i) => {
    const fila = parte.ranking.rows.find((r) => r.id === t.id);
    if (fila) assert.deepEqual(fila.neighbor, { n: i + 1, level: t.level, prey: t.prey });
  });
  assert.ok(parte.ranking.rows.filter((r) => r.neighbor).every((r) => parte.threats.some((t) => t.id === r.id)));
  // Naciones caídas desde el parte anterior (había 99 en pie)
  assert.equal(parte.fallen, 99 - parte.ranking.alive);
  assert.equal(parte.snapshot.alive, parte.ranking.alive);
  assert.equal(buildReport(g, yo).fallen, 0, 'sin parte anterior no se cuenta');
  // Tu situación: casillas, edificios (sin el ayuntamiento ni los buques), aliados y naciones eliminadas
  const s = parte.situation;
  assert.equal(s.tiles, yo.tiles);
  const b = yo.buildings;
  assert.equal(s.buildings, b.city + b.port + b.factory + b.fort + b.silo + b.sam);
  assert.equal(s.kills, yo.stats.nations);
  assert.deepEqual(s.allyNames, []);
  const guardado = { ...yo.buildings };
  Object.assign(yo.buildings, { city: 3, port: 1, fort: 2, factory: 0, silo: 0, sam: 0 });
  const otro = g.players.find((p) => p && p.alive && p !== yo && !p.weak);
  yo.allies.add(otro.id);
  const s2 = reportSituation(g, yo);
  yo.allies.delete(otro.id);
  Object.assign(yo.buildings, guardado);
  assert.equal(s2.buildings, 6);
  assert.equal(s2.buildingsText, '3 ciudades · 2 puestos');
  assert.deepEqual(s2.allyNames, [otro.name]);
  assert.equal(s2.allies, 1);
  // A qué se juega: lo mismo que la barra de arriba, con lo que llevas tú
  const meta = reportGoal(g, yo);
  const st = g.victoryStatus();
  assert.equal(meta.mode, 'dominio');
  assert.equal(meta.title, `Dominar el ${Math.round(g.rules.winShare * 100)} % del mundo`);
  assert.ok(Math.abs(meta.fill - st.value / g.rules.winShare) < 1e-9);
  if (st.leader === yo) {
    assert.equal(meta.leader, 'Tú');
    assert.equal(meta.mine, null);
  } else {
    assert.equal(meta.leader, st.leader.name);
    assert.ok(meta.mine > 0 && meta.mine <= meta.fill);
    assert.ok(meta.mineText.endsWith('%'));
  }
  assert.equal(meta.timeLeft, 0, 'sin límite de tiempo');
  assert.equal(reportGoal(g, null).mine, null, 'de espectador no hay «lo tuyo»');
  assert.deepEqual(parte.goal, meta);
  assert.equal(stateHash(g, false), antes, 'nada de esto cambia la partida');
});

test('la pantalla del parte: sus elementos existen, no escribe HTML, no toca la partida y deja el mapa limpio', () => {
  const ui = lee('src/parte-ui.js');
  const html = lee('index.html');
  // Cada elemento que la pantalla busca por su id está en la página
  const ids = new Set([...ui.matchAll(/\$\('([a-z0-9-]+)'\)/g)].map((m) => m[1]));
  assert.ok(ids.size >= 20, 'se han encontrado los ids');
  for (const id of ids) assert.ok(html.includes(`id="${id}"`), `falta #${id} en index.html`);
  // Los nombres de los jugadores van siempre como texto, nunca como HTML
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(ui));
  // Solo lee: ni órdenes, ni la caché de vecinos, ni el azar de la partida
  assert.ok(!/\.neighborSummary\(|queueIntent|localIntent|launchAttack|launchBoat|proposeAlliance|\.rng\b/.test(ui));
  // El parón va fuera de la simulación: el bucle pregunta antes de dar un turno y el parte se abre con lo que queda
  const main = lee('src/main.js');
  assert.match(main, /else if \(soloBreak\(game, now\)\) \{/);
  assert.match(main, /const left = !on \? 0 : state\.net \? state\.net\.breakLeft\(\) : breakHold\.left\(game, now\);/);
  assert.match(main, /parte\.open\(game, human, \{ leftMs: left, onSkip: state\.net \? null : \(\) => breakHold\.skip\(game\), rec: state\.rec \}\);/);
  assert.match(main, /parte\.truce\(on && !parte\.isOpen && game\.inCeasefire\(\) \? game\.ceasefireLeft\(\) : 0\);/);
  // Mientras se ve el parte: el mapa, solo con el territorio (ni edificios, ni barcos, ni nombres), y sin mover la cámara a mano
  const r = lee('src/render.js');
  assert.match(r, /const clean = !!this\.reportView;/);
  assert.match(r, /if \(!clean\) this\._drawLabels\(\);/);
  assert.match(ui, /r\.reportView = true;/);
  assert.match(ui, /r\.reportView = false;/);
  assert.match(ui, /this\.input\.locked = true;/);
  assert.match(ui, /this\.input\.locked = false;/);
  assert.match(ui, /cam\.minZoom = c\.minZoom;/, 'al cerrar se devuelve el zoom mínimo de siempre');
  // Sin animaciones se ve todo desde el primer momento: las entradas no dejan nada oculto al acabar
  const css = lee('css/estilo.css');
  const entradas = css.match(/#parte\.entra [^{]+\{[^}]+\}/g) || [];
  assert.ok(entradas.length >= 15);
  for (const regla of entradas) assert.ok(/backwards|animation: none/.test(regla), `sin «backwards»: ${regla.slice(0, 70)}`);
});

test('reloj del parón: espera 30 s una vez por marca y se puede saltar', () => {
  const g = { ticks: 3300, marca: true, atBreak() { return this.marca; } };
  const h = new BreakHold(30000);
  assert.equal(h.holding(g, 1000), true);
  assert.equal(h.left(g, 1000), 30000);
  assert.equal(h.holding(g, 20000), true);
  assert.equal(h.left(g, 21000), 10000);
  assert.equal(h.holding(g, 31000), false, 'pasados los 30 s, se sigue');
  assert.equal(h.holding(g, 31001), false, 'y no se vuelve a esperar en la misma marca');
  assert.equal(h.left(g, 31001), 0);
  // Fuera de una marca no se espera
  g.ticks = 3301;
  g.marca = false;
  assert.equal(h.holding(g, 40000), false);
  // La siguiente marca se espera de nuevo; saltarla la da por esperada
  g.ticks = 6300;
  g.marca = true;
  assert.equal(h.holding(g, 50000), true);
  h.skip(g);
  assert.equal(h.holding(g, 50001), false);
  assert.equal(h.left(g, 50001), 0);
});
