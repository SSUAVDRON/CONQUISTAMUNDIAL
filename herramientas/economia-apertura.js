// Pruebas de economía y apertura E01–E05 (plan de pulido P0-02).
//
//   node herramientas/economia-apertura.js            → escribe docs/economia-apertura.md
//   node herramientas/economia-apertura.js --rapido   → una semilla (para probar el script)
//
// Partida rápida de verdad (el mundo con 90 naciones de la IA y sus colonias),
// la misma semilla, la misma salida (la recomendada) y las mismas reglas en
// cada comparación; un registro cada 5 s de 0 a 120 s desde el final del
// despliegue. No se inventan objetivos: se comparan ejecuciones equivalentes.
//
//   E01 · Sin acciones: lo que da la partida sola (oro por fuente, tropas).
//   E02 · Expansión: un 25 % a tierra libre cada vez que no hay frente;
//         casillas, coste por casilla y oro (¿renta oculta por conquistar?).
//   E03 · Reparto: con trabajadores al 90/10, 70/30 y 50/50 frente a oro fijo.
//   E04 · Fundación y mejora: el ayuntamiento antes y después de su nivel 1
//         (coste, oro/s, murallas, capacidad de la reserva y desbloqueos).
//   E05 · Reserva: guardar a los 30 s, atacar a los 60 s, retirar a los 75 s
//         y atacar a los 90 s, frente a lo mismo sin reserva: envíos previstos
//         y reales, oro y suma de soldados.
//
// En todas, la cuenta del oro: lo que sube el oro tiene que ser lo ingresado
// por fuentes (p.income) menos lo gastado (p.spent). Lo que no cuadra sale en
// la columna «sin explicar»: una renta oculta aparecería ahí.
import { mkdir, writeFile } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRealMap } from '../src/map.js';
import { Game } from '../src/game.js';
import { DEFAULT_RULES, TICK_MS, UNLOCK_LEVEL, BUILDINGS, colonyCount } from '../src/config.js';
import { MECH_VERSION } from '../src/mecanicas.js';
import { TROOP_SCALE, hudSnapshot } from '../src/format.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const QUICK = process.argv.includes('--rapido');
const SEEDS = QUICK ? [1] : [1, 2];
const PROFILE = 'clasico';
const BOTS = 90;
const TPS = 1000 / TICK_MS;
const STEP_S = 5;
const END_S = 120;
let BUILD = 'desconocida';
try {
  BUILD = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim();
} catch {
  /* sin git */
}

const vis = (n) => n / TROOP_SCALE; // tropas como en el HUD
const fmt = (n, d = 0) => (Number.isFinite(n) ? n.toLocaleString('es-ES', { maximumFractionDigits: d, minimumFractionDigits: d }) : '—');
const tk = (n) => (Math.abs(vis(n)) >= 1000 ? `${fmt(vis(n) / 1000, 1)}k` : fmt(vis(n)));
const gk = (n) => (Math.abs(n) >= 1000 ? `${fmt(n / 1000, 1)}k` : fmt(n));
const out = [];
const md = (s = '') => out.push(s);
const table = (head, rows) => {
  md(`| ${head.join(' | ')} |`);
  md(`|${head.map(() => '---').join('|')}|`);
  for (const r of rows) md(`| ${r.join(' | ')} |`);
  md();
};

function newGame(seed, rules = {}) {
  const { map, countries } = loadRealMap('mundo');
  const game = new Game({ map, seed, rules: { ...DEFAULT_RULES, profile: PROFILE, ...rules } });
  const h = game.addPlayer('Yo', [40, 120, 255], true);
  game.human = h;
  game.addBots(BOTS, 'normal', countries);
  game.addColonies(colonyCount(map.landCount, BOTS));
  game.start();
  const tile = game.recommendSpawn(h).tile;
  game.spawnPlayer(h, tile);
  while (game.phase === 'spawn') game.tick();
  return { game, h };
}

const sumObj = (o) => Object.values(o).reduce((a, b) => a + b, 0);
function committed(game, h) {
  let s = h.troopsInAttacks();
  for (const b of game.boats) if (b.owner === h.id) s += b.troops;
  return s;
}

function snap(game, h, t0, base) {
  const gb = h.goldBreakdown();
  const cap = h.capital;
  const income = sumObj(h.income);
  const spent = sumObj(h.spent);
  return {
    s: Math.round((game.ticks - t0) / TPS),
    tiles: h.tiles,
    soldados: h.troops,
    trabajadores: h.workers || 0,
    comprometidas: committed(game, h),
    reserva: cap ? cap.bank || 0 : 0,
    capacidad: cap ? game.bankCap(h) : 0,
    techo: h.maxTroops(),
    oro: h.gold,
    base: gb.base * TPS,
    territorio: gb.tax * TPS,
    trab: gb.workers * TPS,
    bonos: gb.bonus * TPS,
    otros: base ? income - base.income - ((gb.base + gb.tax + gb.workers + gb.bonus) * 0) : 0,
    income,
    spent,
    conquista: h.income.conquest,
    sinExplicar: base ? h.gold - base.oro - (income - base.income) + (spent - base.spent) : 0,
    nivel: cap ? cap.up || 0 : -1,
    vivo: h.alive,
  };
}

/** Juega 120 s con `act(game, h, s)` llamado una vez por segundo; registra cada 5 s. */
function run(seed, rules, act = null, setup = null) {
  const { game, h } = newGame(seed, rules);
  if (setup) setup(game, h);
  const t0 = game.ticks;
  const rows = [];
  const base = snap(game, h, t0, null);
  rows.push(base);
  for (let s = 1; s <= END_S; s++) {
    if (act) act(game, h, s);
    for (let i = 0; i < TPS; i++) game.tick();
    if (s % STEP_S === 0) rows.push(snap(game, h, t0, base));
  }
  return { game, h, rows, base };
}

const found = (game, h) => {
  if (!h.capital && game.rules.capitals) game.build(h, 'capital', h.spawnTile);
};

function logTable(rows, extra = []) {
  table(['s', 'casillas', 'soldados', 'trab.', 'comprom.', 'reserva / cap.', 'oro', 'oro/s base', 'territorio', 'trab.', 'bonos', 'sin explicar', ...extra.map((e) => e[0])], rows.filter((r) => r.s % 15 === 0 || r.s === 5).map((r) => [r.s, fmt(r.tiles), tk(r.soldados), tk(r.trabajadores), tk(r.comprometidas), `${tk(r.reserva)} / ${tk(r.capacidad)}`, gk(r.oro), fmt(r.base), fmt(r.territorio), fmt(r.trab), fmt(r.bonos), fmt(r.sinExplicar, 1), ...extra.map((e) => e[1](r))]));
}

const raw = {};
md('# Economía y apertura: pruebas E01–E05');
md();
md(`Generado por \`node herramientas/economia-apertura.js\` · compilación \`${BUILD}\` · motor \`${MECH_VERSION}\` · perfil \`${PROFILE}\` · semillas ${SEEDS.join(', ')} · el mundo con ${BOTS} naciones de la IA (dificultad normal) y sus colonias · salida recomendada · registro cada ${STEP_S} s desde el final del despliegue (las tablas muestran 5, 15, 30… s; los datos enteros van en \`docs/economia-apertura.json\`). Tropas como en el HUD (÷${TROOP_SCALE}); oro/s por fuente, del desglose del motor (\`goldBreakdown\`).`);
md();
md('**«Sin explicar»** = lo que ha subido el oro − lo ingresado por fuentes (base, territorio, trabajadores, bonos, comercio, pesca, conquistas, botín, regalos) + lo gastado. Si una conquista diera oro por una vía no registrada, saldría aquí.');
md();

for (const seed of SEEDS) {
  md(`## Semilla ${seed}`);
  md();
  // E01
  const e01 = run(seed, {}, null, found);
  raw[`E01-${seed}`] = e01.rows;
  md('### E01 · Sin acciones (oro fijo, ayuntamiento fundado en la salida)');
  md();
  logTable(e01.rows);
  // E02
  let sent = 0;
  const e02 = run(seed, {}, (game, h) => {
    const front = h.attacks.get(0);
    if ((!front || front.done) && h.troops > 50) {
      const n = Math.floor(h.troops * 0.25);
      if (game.launchAttack(h, 0, n)) sent += n;
    }
  }, found);
  raw[`E02-${seed}`] = e02.rows;
  md('### E02 · Expansión (25 % a tierra libre cada vez que no hay frente)');
  md();
  logTable(e02.rows, [['oro por conquista', (r) => fmt(r.conquista)]]);
  const last2 = e02.rows[e02.rows.length - 1];
  const gained = last2.tiles - e02.rows[0].tiles;
  const spentTroops = sent - last2.comprometidas;
  md(`Casillas ganadas en 120 s: **${fmt(gained)}** (E01: ${fmt(e01.rows[e01.rows.length - 1].tiles - e01.rows[0].tiles)}). Tropas enviadas: ${tk(sent)}; aún en el frente: ${tk(last2.comprometidas)}; **coste medio por casilla ≈ ${fmt(vis(spentTroops / Math.max(1, gained)), 2)}** tropas del HUD. Oro por conquistar casillas: ${fmt(last2.conquista)} (no hay pago por casilla); el territorio solo sube su renta explícita («territorio», regla \`taxes\`: ${fmt(e01.rows[e01.rows.length - 1].territorio)} → ${fmt(last2.territorio)} oro/s).`);
  md();
  // E03
  md('### E03 · Reparto con trabajadores frente a oro fijo (sin acciones)');
  md();
  const variants = [['Oro fijo', {}, null], ['Trabajadores 90/10', { economy: 'workers' }, 0.9], ['Trabajadores 70/30', { economy: 'workers' }, 0.7], ['Trabajadores 50/50', { economy: 'workers' }, 0.5]];
  const rows3 = [];
  for (const [name, rules, share] of variants) {
    const r = run(seed, rules, null, (game, h) => {
      found(game, h);
      if (share != null) {
        game.setSoldierShare(h, share);
        const P = h.troops + h.workers;
        h.workers = Math.round(P * (1 - h.soldierShare));
        h.troops = P - h.workers;
      }
    });
    raw[`E03-${seed}-${name}`] = r.rows;
    const a = r.rows[0];
    const z = r.rows[r.rows.length - 1];
    rows3.push([name, tk(a.soldados), tk(z.soldados), tk(z.trabajadores), gk(z.oro - a.oro), fmt(z.base + z.territorio + z.trab + z.bonos), fmt(z.trab), fmt(z.sinExplicar, 1)]);
  }
  table(['Economía', 'soldados 0 s', 'soldados 120 s', 'trabajadores 120 s', 'oro ganado', 'oro/s a los 120 s', 'de ello trabajadores', 'sin explicar'], rows3);
  // E04
  md('### E04 · Fundación y mejora del ayuntamiento');
  md();
  const before = {};
  const after = {};
  const e04 = run(seed, {}, (game, h, s) => {
    if (s === 1) {
      before.found = { oro: h.gold, soldados: h.troops };
      found(game, h);
      before.fund = { cap: game.bankCap(h), muro: game.wallDefense(h), oroS: h.goldPerTick() * TPS, coste: 0 };
    }
    const cap = h.capital;
    if (cap && !cap.work && !before.up && game.canBuild(h, 'capUp').ok) {
      before.up = { s, coste: game.buildCost(h, 'capUp'), tropas: game.capitalTroopCost(h), oroS: h.goldPerTick() * TPS, muro: game.wallDefense(h), cap: game.bankCap(h) };
      game.build(h, 'capUp', -1);
    }
    if (cap && before.up && !cap.work && !after.up && cap.up >= 1) after.up = { s, oroS: h.goldPerTick() * TPS, muro: game.wallDefense(h), cap: game.bankCap(h) };
  });
  raw[`E04-${seed}`] = e04.rows;
  const unl = Object.entries(UNLOCK_LEVEL).filter(([, l]) => l === 1).map(([k]) => BUILDINGS[k].name).join(', ');
  if (before.up && after.up) {
    table(['', 'antes (s ' + before.up.s + ')', 'después (s ' + after.up.s + ')'], [
      ['Coste de la mejora', `${gk(before.up.coste)} oro + ${tk(before.up.tropas)} tropas`, '—'],
      ['Oro/s', fmt(before.up.oroS), fmt(after.up.oroS)],
      ['Murallas (defensa)', `×${fmt(before.up.muro, 1)}`, `×${fmt(after.up.muro, 1)}`],
      ['Capacidad de la reserva', tk(before.up.cap), tk(after.up.cap)],
      ['Desbloquea', '—', unl],
    ]);
  } else {
    md(`Fundado a 1 s (gratis): reserva para ${tk(before.fund?.cap || 0)}, murallas ×${fmt(before.fund?.muro || 0, 1)}, ${fmt(before.fund?.oroS || 0)} oro/s. **La mejora a nivel 1 no se pudo pagar en 120 s sin acciones** (${before.up ? `pagada a los ${before.up.s} s; termina después de los 120 s` : `cuesta ${gk(e04.game.buildCost(e04.h, 'capUp'))} oro + ${tk(e04.game.capitalTroopCost(e04.h))} tropas; oro a los 120 s: ${gk(e04.h.gold)}`}).`);
    md();
  }
  logTable(e04.rows, [['nivel', (r) => r.nivel]]);
  // E05
  md('### E05 · Reserva: guardar, atacar, retirar y atacar, frente a lo mismo sin reserva');
  md();
  const plan = (withBank) => {
    const sends = [];
    const res = run(seed, {}, (game, h, s) => {
      const attack = () => {
        const expected = hudSnapshot(h.troops, 0.2).envio;
        const before = h.troopsInAttacks();
        const ok = game.launchAttack(h, 0, expected);
        sends.push({ s, previsto: expected, real: h.troopsInAttacks() - before, ok: !!ok });
      };
      if (withBank && s === 30) game._bankOrder(h, { op: 'in', ratio: 0.25, seq: 1 });
      if (s === 60) attack();
      if (withBank && s === 75) game._bankOrder(h, { op: 'out', ratio: 1, seq: 2 });
      if (s === 90) attack();
    }, found);
    return { ...res, sends };
  };
  const conR = plan(true);
  const sinR = plan(false);
  raw[`E05-${seed}-con`] = conR.rows;
  raw[`E05-${seed}-sin`] = sinR.rows;
  const at = (rows, s) => rows.find((r) => r.s === s) || rows[rows.length - 1];
  const tot = (r) => r.soldados + r.reserva + r.comprometidas;
  const envio = (x) => (!x ? '—' : x.ok ? `${tk(x.previsto)} / ${tk(x.real)}` : `${tk(x.previsto)} / no salió (sin tierra libre al lado)`);
  table(['', 'con reserva', 'sin reserva'], [
    ['Envío a los 60 s (previsto / real)', envio(conR.sends[0]), envio(sinR.sends[0])],
    ['Envío a los 90 s (previsto / real)', envio(conR.sends[1]), envio(sinR.sends[1])],
    ['Reserva a los 60 s', tk(at(conR.rows, 60).reserva), tk(at(sinR.rows, 60).reserva)],
    ['Soldados + reserva + comprometidas a los 120 s', tk(tot(at(conR.rows, 120))), tk(tot(at(sinR.rows, 120)))],
    ['Oro a los 120 s', gk(at(conR.rows, 120).oro), gk(at(sinR.rows, 120).oro)],
    ['Sin explicar', fmt(at(conR.rows, 120).sinExplicar, 1), fmt(at(sinR.rows, 120).sinExplicar, 1)],
  ]);
}

md('Las dos ramas tienen reserva a los 60 s: con las tropas al tope, el ayuntamiento recluta solo hacia ella (a la mitad del ritmo máximo), se guarde o no a mano.');
md();
md('## Lectura');
md();
md('- La columna «sin explicar» mide si el oro sube por alguna vía que no figura en sus fuentes; con todo registrado, es 0 (salvo redondeos).');
md('- El territorio da renta solo por su regla explícita (`taxes`, «territorio» en el desglose y en la ficha del oro); conquistar casillas no paga nada por sí mismo.');
md('- Son mediciones de esta compilación, no objetivos de equilibrio: compara ejecuciones equivalentes (misma semilla, salida y reglas).');

await mkdir(join(ROOT, 'docs'), { recursive: true });
await writeFile(join(ROOT, 'docs', 'economia-apertura.md'), out.join('\n') + '\n');
await writeFile(join(ROOT, 'docs', 'economia-apertura.json'), JSON.stringify({ build: BUILD, motor: MECH_VERSION, perfil: PROFILE, semillas: SEEDS, cada_s: STEP_S, datos: raw }, null, 0) + '\n');
console.log(`docs/economia-apertura.md escrito (${out.length} líneas)`);
