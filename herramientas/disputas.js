// Puntos en disputa, medidos (documento de gameplay, 05: «Objetivos
// estratégicos dinámicos» y «Pruebas de equilibrio»).
//
// Juega la misma partida rápida —el mundo, 90 naciones de la IA con su
// carácter, sus colonias y el perfil Clásico, como herramientas/duracion.js—
// dos veces por semilla: con la regla `disputes` y sin ella. El «jugador» lo
// lleva una IA difícil en las dos.
//
// Compara lo que el proyecto no quiere que empeore:
//   · cuándo acaba la partida (no debe alargarse);
//   · las bombas: cuántas se lanzan y cuándo la primera (no deben pesar más);
//   · las guerras entre naciones y la ventaja del líder minuto a minuto.
// Y, con la regla, qué pasa de verdad en las rondas: cuántos puntos entran,
// cuántos cambian de manos mientras dura, quién cobra (¿siempre el líder?) y
// cuánto pesa el premio en el oro de la partida.
//
// Determinista: la misma semilla y las mismas reglas dan el mismo informe.
//
//   node herramientas/disputas.js                 → 6 semillas → docs/disputas.md
//   node herramientas/disputas.js --rapido        → 2 semillas, a la consola
//   node herramientas/disputas.js --semillas 1,2,3 --min 30 --salida /tmp/x
//   node herramientas/disputas.js --base herramientas/.cache/disputas.json   → no repite las partidas «sin» que ya tenga
//
// El informe va a docs/disputas.md; los datos de cada partida, a
// herramientas/.cache/disputas.json, que no se sube al repositorio.
//
// Cada partida va en su propio proceso (de cuatro en cuatro).
import { fork, execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};

/** Una partida (en un proceso hijo): devuelve su resumen por `process.send`. */
async function playOne(seed, withDisputes, maxMin, profile) {
  const { loadRealMap } = await import('../src/map.js');
  const { Game } = await import('../src/game.js');
  const { DEFAULT_RULES, TICK_MS, CONFIG, colonyCount } = await import('../src/config.js');
  const { BotBrain } = await import('../src/bot.js');
  const TPS = 1000 / TICK_MS;
  const { map, countries } = loadRealMap('mundo');
  const game = new Game({ map, seed, rules: { ...DEFAULT_RULES, profile, disputes: withDisputes } });
  const h = game.addPlayer('Jugador', [40, 120, 255], true);
  game.human = h;
  game.addBots(90, 'normal', countries);
  game.addColonies(colonyCount(map.landCount, 90));
  game.start();
  const spawn = game.recommendSpawn(h);
  game.spawnPlayer(h, spawn && spawn.tile != null ? spawn.tile : spawn);
  const brain = new BotBrain(game, h, 'dificil');
  game.bots.push(brain);
  game.brains.set(h.id, brain);
  const land = map.landCount;
  const nations = game.players.filter((p) => p && !p.weak);

  // Guerras que se abren entre naciones y ofensivas que la IA apunta a un punto en disputa
  let wars = 0;
  let aimed = 0;
  const launch = game.launchAttack.bind(game);
  game.launchAttack = (p, targetId, troops, o) => {
    const t = targetId ? game.players[targetId] : null;
    const before = p.attacks.get(targetId);
    const open = !!t && !t.weak && !p.weak && !(before && !before.done);
    const ok = launch(p, targetId, troops, o);
    if (ok && open) wars++;
    if (ok && o && o.focus >= 0) aimed++;
    return ok;
  };

  const leader = []; // % del líder al final de cada minuto
  const alive = []; // naciones vivas al final de cada minuto
  const rounds = [];
  let round = null;
  let firstBomb = null;
  const bombs = () => game.players.reduce((a, p) => a + (p ? p.stats.missiles : 0), 0);
  const rankOf = (p) => 1 + nations.filter((x) => x.alive && x.tiles > p.tiles).length;
  const t0 = Date.now();
  while (game.phase !== 'ended' && game.ticks < CONFIG.spawnTicks + maxMin * 60 * TPS) {
    const before = game.dispute;
    const paidBefore = before ? nations.map((p) => p.stats.disputes || 0) : null;
    game.tick();
    if (game.phase === 'spawn') continue;
    const tk = game.ticks - CONFIG.spawnTicks;
    const d = game.dispute;
    if (d && d !== before) {
      aimed = 0;
      round = { t: tk / TPS, n: d.ids.length, gold: d.gold, vivas: nations.filter((p) => p.alive).length, owners: game.disputedPoints().map((pt) => game.owner[pt.tile]), tiles: game.disputedPoints().map((pt) => pt.tile) };
    }
    if (before && !d && round) {
      // Resuelta en este turno: quién ha cobrado y con qué puesto
      const ranks = [];
      nations.forEach((p, i) => {
        for (let k = (p.stats.disputes || 0) - paidBefore[i]; k > 0; k--) ranks.push(rankOf(p));
      });
      const changed = round.tiles.filter((t, i) => game.owner[t] !== round.owners[i]).length;
      rounds.push({ t: round.t, n: round.n, gold: round.gold, vivas: round.vivas, cambian: changed, cobran: ranks.length, puestos: ranks, apuntadas: aimed });
      round = null;
    }
    if (tk % (15 * TPS) !== 0) continue;
    const s = tk / TPS;
    if (firstBomb == null && bombs() > 0) firstBomb = s;
    if (s % 60 !== 0) continue;
    leader.push(+(100 * Math.max(0, ...game.players.filter((p) => p && p.alive).map((p) => p.tiles)) / land).toFixed(1));
    alive.push(nations.filter((p) => p.alive && p !== h).length);
  }
  const s = (game.ticks - CONFIG.spawnTicks) / TPS;
  const w = game.winner;
  // Todo el oro ingresado en la partida por las naciones (para pesar el premio)
  let income = 0;
  for (const p of nations) for (const v of Object.values(p.income)) income += v;
  return {
    seed,
    con: withDisputes,
    ended: game.phase === 'ended',
    s,
    winner: w ? (w === h ? 'el jugador' : w.name) : null,
    reason: game.winReason || null,
    leader,
    alive,
    wars,
    bombs: bombs(),
    firstBomb,
    rounds,
    prize: rounds.reduce((a, r) => a + r.gold * r.cobran, 0),
    income: Math.round(income),
    wall: Math.round((Date.now() - t0) / 1000),
  };
}

const clock = (s) => {
  if (s == null) return '—';
  const t = Math.round(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
const median = (xs) => {
  const a = xs.filter((x) => x != null).sort((x, y) => x - y);
  if (!a.length) return null;
  return a.length % 2 ? a[a.length >> 1] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2;
};
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const num = (x, d = 1) => (x == null ? '—' : x.toFixed(d).replace('.', ','));
const pct = (x, d = 0) => (x == null ? '—' : `${(100 * x).toFixed(d).replace('.', ',')} %`);

/** El informe (también lo usan los tests: sin leer ni escribir nada). */
export function report(results, { build = '', mechVersion = '', maxMin = 30 } = {}) {
  const seeds = [...new Set(results.map((r) => r.seed))].sort((a, b) => a - b);
  const on = seeds.map((s) => results.find((r) => r.seed === s && r.con));
  const off = seeds.map((s) => results.find((r) => r.seed === s && !r.con));
  const end = (r) => (r && r.ended ? r.s : null);
  const lines = [];
  lines.push('# Puntos en disputa: medición');
  lines.push('');
  lines.push(`Generado con \`node herramientas/disputas.js\`${build ? ` · compilación ${build}` : ''}${mechVersion ? ` · reglas ${mechVersion}` : ''}. El mundo, 90 naciones de la IA (normal, con su carácter), sus colonias y el perfil Clásico; al jugador lo lleva una IA difícil. ${seeds.length} semillas (${seeds.join(', ')}), cada una jugada con la regla \`disputes\` y sin ella, hasta ${maxMin} min como mucho.`);
  lines.push('');
  lines.push('## Lo que no debe empeorar');
  lines.push('');
  lines.push('| | Sin disputas | Con disputas |');
  lines.push('|---|---|---|');
  const row = (name, f, fmt) => lines.push(`| ${name} | ${fmt(f(off))} | ${fmt(f(on))} |`);
  row('Partidas que acaban', (rs) => rs.filter((r) => r && r.ended).length, (x) => `${x} de ${seeds.length}`);
  row('Fin de la partida (mediana)', (rs) => median(rs.map(end)), clock);
  row('Fin de la partida (media)', (rs) => mean(rs.map(end).filter((x) => x != null)), clock);
  {
    // Emparejada por semilla: la misma partida con y sin la regla
    const d = seeds.map((s, i) => (end(on[i]) != null && end(off[i]) != null ? end(on[i]) - end(off[i]) : null)).filter((x) => x != null);
    const m = mean(d);
    const se = d.length > 1 ? Math.sqrt(d.reduce((a, x) => a + (x - m) ** 2, 0) / (d.length - 1) / d.length) : null;
    const shorter = d.filter((x) => x < 0).length;
    lines.push(`| Diferencia de duración, semilla a semilla (con − sin) | — | ${m == null ? '—' : `${m >= 0 ? '+' : '−'}${Math.abs(Math.round(m))} s de media, ± ${se == null ? '—' : Math.round(se)} s de error típico; ${shorter} de ${d.length} acaban antes`} |`);
  }
  row('Fin más temprano y más tardío', (rs) => [Math.min(...rs.map(end).filter((x) => x != null)), Math.max(...rs.map(end).filter((x) => x != null))], ([a, b]) => `${clock(a)} – ${clock(b)}`);
  row('Bombas de todos, por partida (media)', (rs) => mean(rs.filter(Boolean).map((r) => r.bombs)), (x) => num(x));
  row('Bombas por minuto de partida', (rs) => mean(rs.filter(Boolean).map((r) => r.bombs / Math.max(1, r.s / 60))), (x) => num(x, 2));
  row('Primera bomba (mediana)', (rs) => median(rs.filter(Boolean).map((r) => r.firstBomb)), clock);
  row('Guerras abiertas entre naciones, por minuto', (rs) => mean(rs.filter(Boolean).map((r) => r.wars / Math.max(1, r.s / 60))), (x) => num(x));
  for (const m of [3, 6, 9]) {
    row(`Naciones vivas al minuto ${m} (media)`, (rs) => mean(rs.filter((r) => r && r.alive[m - 1] != null).map((r) => r.alive[m - 1])), (x) => num(x));
    row(`Tierra del líder al minuto ${m}`, (rs) => median(rs.filter(Boolean).map((r) => r.leader[m - 1])), (x) => (x == null ? '—' : `${num(x)} %`));
  }
  lines.push('');
  lines.push('## Qué pasa en las rondas');
  lines.push('');
  const all = on.filter(Boolean).flatMap((r) => r.rounds);
  const pts = all.reduce((a, r) => a + r.n, 0);
  const paid = all.reduce((a, r) => a + r.cobran, 0);
  const ranks = all.flatMap((r) => r.puestos);
  lines.push('| | |');
  lines.push('|---|---|');
  lines.push(`| Rondas por partida (media) | ${num(mean(on.filter(Boolean).map((r) => r.rounds.length)))} |`);
  lines.push(`| Puntos por ronda (media) | ${num(all.length ? pts / all.length : null)} |`);
  lines.push(`| Puntos que cambian de manos mientras dura | ${pct(pts ? all.reduce((a, r) => a + r.cambian, 0) / pts : null)} |`);
  lines.push(`| Puntos por los que alguien cobra | ${pct(pts ? paid / pts : null)} |`);
  lines.push(`| Los cobra la nación más grande | ${pct(ranks.length ? ranks.filter((x) => x === 1).length / ranks.length : null)} |`);
  lines.push(`| Los cobra una de las tres más grandes | ${pct(ranks.length ? ranks.filter((x) => x <= 3).length / ranks.length : null)} |`);
  lines.push(`| Los cobra una nación de la mitad de abajo | ${pct(all.length ? all.reduce((a, r) => a + r.puestos.filter((x) => x > r.vivas / 2).length, 0) / Math.max(1, ranks.length) : null)} |`);
  lines.push(`| Ofensivas de la IA apuntadas a un punto, por ronda | ${num(mean(all.map((r) => r.apuntadas)))} |`);
  lines.push(`| El premio, sobre todo el oro ingresado en la partida | ${pct(mean(on.filter((r) => r && r.income).map((r) => r.prize / r.income)), 2)} |`);
  lines.push('');
  lines.push('## Partida a partida');
  lines.push('');
  lines.push('| Semilla | Sin: fin | Sin: gana | Sin: bombas (1.ª) | Con: fin | Con: gana | Con: bombas (1.ª) | Rondas (puntos; cambian) |');
  lines.push('|---|---|---|---|---|---|---|---|');
  seeds.forEach((s, i) => {
    const cell = (r) => (r ? `${r.ended ? clock(r.s) : 'no acaba'} | ${r.winner || '—'} | ${r.bombs} (${clock(r.firstBomb)})` : '— | — | —');
    const b = on[i];
    lines.push(`| ${s} | ${cell(off[i])} | ${cell(b)} | ${b ? `${b.rounds.length} (${b.rounds.reduce((a, r) => a + r.n, 0)}; ${b.rounds.reduce((a, r) => a + r.cambian, 0)})` : '—'} |`);
  });
  lines.push('');
  return lines.join('\n');
}

if (process.env.DISPUTAS_HIJO) {
  const [seed, con, maxMin, profile] = JSON.parse(process.env.DISPUTAS_HIJO);
  playOne(seed, con, maxMin, profile).then((r) => {
    process.send(r);
    process.exit(0);
  });
} else if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const quick = args.includes('--rapido');
  const seeds = opt('semillas', quick ? '1,2' : '1,2,3,4,5,6').split(',').map(Number);
  const maxMin = Number(opt('min', 30));
  const profile = opt('perfil', 'clasico');
  const salida = opt('salida', quick ? '' : join(ROOT, 'docs', 'disputas'));
  const { MECH_VERSION } = await import('../src/mecanicas.js');
  // --base <json>: las partidas «sin» de una medición anterior (son deterministas
  // y no cambian al afinar la regla) para no volver a jugarlas
  const basePath = opt('base', '');
  const cached = basePath && existsSync(basePath) ? JSON.parse(readFileSync(basePath, 'utf8')) : null;
  const reuse = cached && cached.maxMin === maxMin ? cached.results.filter((r) => !r.con && seeds.includes(r.seed)) : [];
  const jobs = seeds.flatMap((seed) => [...(reuse.some((r) => r.seed === seed) ? [] : [[seed, false]]), [seed, true]]);
  const results = [...reuse];
  if (reuse.length) console.error(`reutilizo ${reuse.length} partidas sin disputas de ${basePath}`);
  const t0 = Date.now();
  const run = ([seed, con]) =>
    new Promise((resolve, reject) => {
      const child = fork(fileURLToPath(import.meta.url), [], { env: { ...process.env, DISPUTAS_HIJO: JSON.stringify([seed, con, maxMin, profile]) } });
      child.on('message', (r) => {
        results.push(r);
        console.error(`semilla ${seed} ${con ? 'con' : 'sin'}: ${r.ended ? clock(r.s) : 'no acaba'} · ${r.bombs} bombas · ${r.rounds.length} rondas · ${r.wall} s`);
        resolve();
      });
      child.on('error', reject);
      child.on('exit', (code) => (code ? reject(new Error(`semilla ${seed}: salió con ${code}`)) : resolve()));
    });
  const queue = [...jobs];
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
    while (queue.length) await run(queue.shift());
  }));
  let build = '';
  try {
    build = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim();
  } catch {
    // sin git: el informe sale sin la compilación
  }
  const text = report(results, { build, mechVersion: MECH_VERSION, maxMin });
  if (salida) {
    writeFileSync(`${salida}.md`, text);
    // Los datos, junto al informe si se pidió otro sitio; si no, a la caché
    const cache = join(ROOT, 'herramientas', '.cache');
    if (!opt('salida', '')) mkdirSync(cache, { recursive: true });
    writeFileSync(opt('salida', '') ? `${salida}.json` : join(cache, 'disputas.json'), JSON.stringify({ build, mechVersion: MECH_VERSION, maxMin, results }));
    console.error(`escrito ${salida}.md (${Math.round((Date.now() - t0) / 1000)} s)`);
  } else console.log(text);
}
