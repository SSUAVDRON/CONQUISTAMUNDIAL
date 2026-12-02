// Duración de una partida rápida completa contra la IA (el mundo, 90 naciones
// de la IA, sus colonias y el perfil Clásico), sin pantalla y determinista.
// Para cada semilla juega la partida entera hasta que alguien gana (o hasta
// el tope de minutos) y escribe docs/duracion.md: cuándo acaba, quién gana y
// cómo va el líder minuto a minuto. El «jugador» lo lleva una IA (difícil
// por defecto) con el techo y la regeneración de un humano.
//
//   node herramientas/duracion.js                 → 6 semillas, IA difícil
//   node herramientas/duracion.js --rapido        → 3 semillas
//   node herramientas/duracion.js --semillas 1,2 --cerebro normal --min 30
//   node herramientas/duracion.js --pvp 1.3     → prueba otro pacePvp del perfil (sin tocar el código)
//
// Cada semilla va en su propio proceso (en paralelo).
import { fork } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};

/** Una partida (en un proceso hijo): devuelve el resumen por `process.send`. */
async function playOne(seed, brainLevel, maxMin, profile, pvp) {
  const { loadRealMap } = await import('../src/map.js');
  if (pvp) (await import('../src/mecanicas.js')).PROFILES[profile].pacePvp = pvp;
  const { Game } = await import('../src/game.js');
  const { DEFAULT_RULES, TICK_MS, CONFIG, colonyCount } = await import('../src/config.js');
  const { BotBrain } = await import('../src/bot.js');
  const TPS = 1000 / TICK_MS;
  const { map, countries } = loadRealMap('mundo');
  const game = new Game({ map, seed, rules: { ...DEFAULT_RULES, profile } });
  const h = game.addPlayer('Jugador', [40, 120, 255], true);
  game.human = h;
  game.addBots(90, 'normal', countries);
  game.addColonies(colonyCount(map.landCount, 90));
  game.start();
  const spawn = game.recommendSpawn(h);
  game.spawnPlayer(h, spawn && spawn.tile != null ? spawn.tile : spawn);
  if (brainLevel !== 'ninguno') {
    const brain = new BotBrain(game, h, brainLevel);
    game.bots.push(brain);
    game.brains.set(h.id, brain);
  }
  const land = map.landCount;
  // Botín: el oro con el que cae cada colonia y cada nación (antes de repartirlo)
  const deaths = { colony: [], nation: [] };
  const check = game._checkEliminations.bind(game);
  game._checkEliminations = () => {
    const dying = game.players.filter((p) => p && p.alive && p.tiles === 0).map((p) => [p, p.gold]);
    check();
    for (const [p, g] of dying) if (!p.alive) (p.weak ? deaths.colony : deaths.nation).push(Math.round(g));
  };
  // De dónde sale el botín del «jugador»: eliminaciones, caída de ayuntamientos
  // y capitales estratégicas (lo que queda)
  const lootFrom = { eliminar: 0, ayuntamiento: 0 };
  const falls = game._capitalFalls.bind(game);
  game._capitalFalls = (b, oldId, newId) => {
    const before = h.income.loot;
    falls(b, oldId, newId);
    lootFrom.ayuntamiento += h.income.loot - before;
  };
  const elim = game._checkEliminations;
  game._checkEliminations = () => {
    const before = h.income.loot;
    elim();
    lootFrom.eliminar += h.income.loot - before;
  };
  const leader = []; // % del líder al final de cada minuto
  const marks = {};
  const t0 = Date.now();
  while (game.phase !== 'ended' && game.ticks < CONFIG.spawnTicks + maxMin * 60 * TPS) {
    game.tick();
    if (game.phase === 'spawn') continue;
    const tk = game.ticks - CONFIG.spawnTicks;
    if (tk % (15 * TPS) !== 0) continue;
    const s = tk / TPS;
    const alive = game.players.filter((p) => p && p.alive);
    const occupied = alive.reduce((a, p) => a + p.tiles, 0) / land;
    const colonies = alive.filter((p) => p.weak).length;
    const top = Math.max(0, ...alive.map((p) => p.tiles)) / land;
    if (occupied >= 0.5 && marks.land50 == null) marks.land50 = s;
    if (occupied >= 0.9 && marks.land90 == null) marks.land90 = s;
    if (colonies === 0 && marks.noColonies == null) marks.noColonies = s;
    if (!h.alive && marks.humanDead == null) marks.humanDead = s;
    if (s % 60 === 0) leader.push(+(100 * top).toFixed(1));
  }
  const s = (game.ticks - CONFIG.spawnTicks) / TPS;
  // Qué parte de todo el oro ingresado vino del botín (el «jugador» y el ganador)
  const lootShare = (p) => {
    if (!p) return null;
    const total = Object.values(p.income).reduce((a, b) => a + b, 0);
    return total > 0 ? +(p.income.loot / total).toFixed(3) : 0;
  };
  return {
    seed,
    ended: game.phase === 'ended',
    s,
    winner: game.winner ? (game.winner === h ? 'el jugador' : game.winner.name) : null,
    reason: game.winReason || null,
    leader,
    marks,
    loot: { jugador: lootShare(h), ganador: lootShare(game.winner), colonias: deaths.colony, naciones: deaths.nation, fuentes: { ...lootFrom, capitales: h.income.loot - lootFrom.eliminar - lootFrom.ayuntamiento, total: Object.values(h.income).reduce((a, b) => a + b, 0) } },
    wall: Math.round((Date.now() - t0) / 1000),
  };
}

const fmt = (s) => {
  if (s == null) return '—';
  const t = Math.round(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
const median = (xs) => {
  const a = xs.filter((x) => x != null).sort((x, y) => x - y);
  if (!a.length) return null;
  return a.length % 2 ? a[a.length >> 1] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2;
};

if (process.env.DURACION_HIJO) {
  const [seed, brain, maxMin, profile, pvp] = JSON.parse(process.env.DURACION_HIJO);
  playOne(seed, brain, maxMin, profile, pvp).then((r) => {
    process.send(r);
    process.exit(0);
  });
} else {
  const seeds = (opt('semillas', args.includes('--rapido') ? '1,2,3' : '1,2,3,4,5,6')).split(',').map(Number);
  const brain = opt('cerebro', 'dificil');
  const maxMin = Number(opt('min', 30));
  const profile = opt('perfil', 'clasico');
  const pvp = Number(opt('pvp', 0)) || 0;
  const { MECH_VERSION, PROFILES } = await import('../src/mecanicas.js');
  const t0 = Date.now();
  const results = await Promise.all(
    seeds.map(
      (seed) =>
        new Promise((resolve, reject) => {
          const child = fork(fileURLToPath(import.meta.url), [], { env: { ...process.env, DURACION_HIJO: JSON.stringify([seed, brain, maxMin, profile, pvp]) } });
          child.on('message', (r) => {
            console.log(`semilla ${r.seed}: ${r.ended ? `acaba a los ${fmt(r.s)} (${r.winner}, ${r.reason})` : `sin acabar a los ${maxMin} min`} · ${r.wall} s reales`);
            resolve(r);
          });
          child.on('error', reject);
          child.on('exit', (code) => code && reject(new Error(`semilla ${seed}: salida ${code}`)));
        }),
    ),
  );
  const ends = results.map((r) => (r.ended ? r.s : null));
  const lines = [];
  lines.push('# Duración de la partida rápida');
  lines.push('');
  lines.push(`Generado por \`node herramientas/duracion.js\` (motor ${MECH_VERSION}; perfil ${PROFILES[profile]?.id || profile}${pvp ? `, pacePvp ${pvp} de prueba` : ''}). El mundo con 90 naciones de la IA (normal), sus colonias y un «jugador» llevado por la IA ${brain}; semillas ${seeds.join(', ')}; tope ${maxMin} min. ${results.length} partidas en ${Math.round((Date.now() - t0) / 1000)} s.`);
  lines.push('');
  lines.push(`**Mediana de fin: ${fmt(median(ends))}** (de ${fmt(Math.min(...ends.filter((x) => x != null)))} a ${fmt(Math.max(...ends.filter((x) => x != null)))}).`);
  lines.push('');
  lines.push('| Semilla | Fin | Gana | Motivo | Tierra al 50 % | Al 90 % | Sin colonias | Jugador eliminado |');
  lines.push('|---|---|---|---|---|---|---|---|');
  for (const r of results) lines.push(`| ${r.seed} | ${r.ended ? fmt(r.s) : 'no acaba'} | ${r.winner || '—'} | ${r.reason || '—'} | ${fmt(r.marks.land50)} | ${fmt(r.marks.land90)} | ${fmt(r.marks.noColonies)} | ${fmt(r.marks.humanDead)} |`);
  lines.push('');
  // Botín: parte del oro que viene de eliminar a otros, y oro con el que caen
  const pctS = (x) => (x == null ? '—' : `${String(Math.round(x * 100))} %`);
  const all = (k) => results.flatMap((r) => r.loot[k]);
  const k = (x) => (x == null ? '—' : `${Math.round(x / 1000)}k`);
  lines.push(`**Botín.** Parte de todo el oro ingresado que viene de eliminar a otros: el «jugador», mediana ${pctS(median(results.map((r) => r.loot.jugador)))}; el ganador, mediana ${pctS(median(results.map((r) => r.loot.ganador)))}. Oro con el que cae una colonia: mediana ${k(median(all('colonias')))} (máximo ${k(Math.max(0, ...all('colonias')))}); una nación: mediana ${k(median(all('naciones')))} (máximo ${k(Math.max(0, ...all('naciones')))}).`);
  const src = (key) => pctS(median(results.map((r) => (r.loot.fuentes.total ? r.loot.fuentes[key] / r.loot.fuentes.total : null))));
  lines.push(`Del oro del «jugador» (mediana): eliminar a otros ${src('eliminar')}, tomar ayuntamientos ${src('ayuntamiento')}, capitales estratégicas ${src('capitales')}.`);
  lines.push('');
  lines.push('Tierra del líder (mediana de las semillas, en %) al final de cada minuto:');
  lines.push('');
  const mins = Math.max(...results.map((r) => r.leader.length));
  lines.push(`| Minuto | ${Array.from({ length: mins }, (_, i) => i + 1).join(' | ')} |`);
  lines.push(`|---|${Array.from({ length: mins }, () => '---').join('|')}|`);
  lines.push(`| Líder | ${Array.from({ length: mins }, (_, i) => {
    const m = median(results.map((r) => r.leader[i]));
    return m == null ? '—' : String(+m.toFixed(1)).replace('.', ',');
  }).join(' | ')} |`);
  lines.push('');
  // (una prueba con otro pacePvp no pisa el informe: va a la consola)
  if (pvp) console.log(lines.join('\n'));
  else writeFileSync(join(ROOT, 'docs', 'duracion.md'), lines.join('\n'));
  console.log(`mediana ${fmt(median(ends))} → docs/duracion.md`);
}
