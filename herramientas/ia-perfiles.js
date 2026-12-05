// Caracteres de la IA, medidos (documento de gameplay, 05: «Pruebas de
// equilibrio»: frecuencia de conflictos, tiempo hasta la victoria, diversidad
// de estrategias y ventaja del líder).
//
// Juega la misma partida rápida —el mundo, 90 naciones de la IA, sus colonias
// y el perfil Clásico, como herramientas/duracion.js— dos veces por semilla:
// con la regla `aiProfiles` (cada nación con su carácter) y sin ella (la IA de
// antes). El «jugador» lo lleva una IA difícil sin carácter en las dos.
//
// Y compara lo que el proyecto no quiere que empeore:
//   · cuándo acaba la partida (no debe alargarse);
//   · las bombas: cuántas se lanzan y cuándo la primera (no deben pesar más);
//   · las guerras que se abren entre naciones y las alianzas;
//   · la ventaja del líder minuto a minuto.
// Y, con los caracteres, qué hace cada uno de verdad: sus edificios, sus
// guerras, sus alianzas, cuánto dura y cuánto territorio llega a tener. Si un
// carácter no se distingue o arrasa siempre, se ve aquí.
//
// Determinista: la misma semilla y las mismas reglas dan el mismo informe.
//
//   node herramientas/ia-perfiles.js                 → 6 semillas → docs/ia-perfiles.md
//   node herramientas/ia-perfiles.js --rapido        → 2 semillas, a la consola
//   node herramientas/ia-perfiles.js --semillas 1,2,3 --min 30 --salida /tmp/x
//   node herramientas/ia-perfiles.js --base herramientas/.cache/ia-perfiles.json   → no repite las partidas «sin» que ya tenga
//
// El informe va a docs/ia-perfiles.md; los datos de cada partida (1 MB), a
// herramientas/.cache/ia-perfiles.json, que no se sube al repositorio.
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
const KINDS = ['city', 'factory', 'port', 'fort', 'sam', 'silo', 'warship'];
const KIND_NAMES = { city: 'Ciudades', factory: 'Fábricas', port: 'Puertos', fort: 'Fuertes', sam: 'Antimisiles', silo: 'Silos', warship: 'Buques' };
/** Minuto en que se miran los edificios de cada nación (la partida mediana acaba hacia el 12). */
const BUILD_MIN = 8;
/** Minuto en que se mira la tierra de cada una: el final del reparto de la tierra libre. */
const EARLY_MIN = 4;

/** Una partida (en un proceso hijo): devuelve su resumen por `process.send`. */
async function playOne(seed, withProfiles, maxMin, profile) {
  const { loadRealMap } = await import('../src/map.js');
  const { Game } = await import('../src/game.js');
  const { DEFAULT_RULES, TICK_MS, CONFIG, colonyCount } = await import('../src/config.js');
  const { BotBrain } = await import('../src/bot.js');
  const TPS = 1000 / TICK_MS;
  const { map, countries } = loadRealMap('mundo');
  const game = new Game({ map, seed, rules: { ...DEFAULT_RULES, profile, aiProfiles: withProfiles } });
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
  const nations = game.players.filter((p) => p && !p.weak && !p.isHuman);
  const per = new Map(nations.map((p) => [p.id, { id: p.id, perfil: p.aiProfile || '', guerras: 0, peak: 0, muere: null, edificios: null, niveles: 0, ayuntamiento: 0, aliados: 0, tierra4: 0 }]));

  // Guerras que se abren entre naciones (no cuentan las colonias, la tierra
  // libre ni reforzar una guerra que ya estaba abierta)
  let wars = 0;
  const launch = game.launchAttack.bind(game);
  game.launchAttack = (p, targetId, troops, o) => {
    const t = targetId ? game.players[targetId] : null;
    const before = p.attacks.get(targetId);
    const open = !!t && !t.weak && !p.weak && !(before && !before.done);
    const ok = launch(p, targetId, troops, o);
    if (ok && open) {
      wars++;
      const rec = per.get(p.id);
      if (rec) rec.guerras++;
    }
    return ok;
  };

  const leader = []; // % del líder al final de cada minuto
  const alive = []; // naciones vivas al final de cada minuto
  let firstBomb = null;
  const bombs = () => game.players.reduce((a, p) => a + (p ? p.stats.missiles : 0), 0);
  const t0 = Date.now();
  while (game.phase !== 'ended' && game.ticks < CONFIG.spawnTicks + maxMin * 60 * TPS) {
    game.tick();
    if (game.phase === 'spawn') continue;
    const tk = game.ticks - CONFIG.spawnTicks;
    if (tk % (15 * TPS) !== 0) continue;
    const s = tk / TPS;
    if (firstBomb == null && bombs() > 0) firstBomb = s;
    for (const p of nations) {
      const rec = per.get(p.id);
      if (p.alive) rec.peak = Math.max(rec.peak, p.tiles / land);
      else if (rec.muere == null) rec.muere = s;
    }
    if (s % 60 !== 0) continue;
    leader.push(+(100 * Math.max(0, ...game.players.filter((p) => p && p.alive).map((p) => p.tiles)) / land).toFixed(1));
    alive.push(nations.filter((p) => p.alive).length);
    if (s === EARLY_MIN * 60) for (const p of nations) per.get(p.id).tierra4 = p.alive ? p.tiles / land : 0;
    if (s === BUILD_MIN * 60) {
      for (const p of nations) {
        if (!p.alive) continue;
        const rec = per.get(p.id);
        rec.edificios = Object.fromEntries(KINDS.map((k) => [k, p.buildings[k] || 0]));
        // Niveles sumados de sus edificios (mejorar en vez de levantar otro) y el del ayuntamiento
        for (const b of game.buildings) if (b.owner === p.id && b.kind !== 'capital') rec.niveles += b.level || 0;
        rec.ayuntamiento = p.capital ? p.capital.up || 0 : 0;
        rec.aliados = p.allies.size;
      }
    }
  }
  const s = (game.ticks - CONFIG.spawnTicks) / TPS;
  const w = game.winner;
  for (const p of nations) {
    const rec = per.get(p.id);
    rec.bombas = p.stats.missiles;
    rec.colonias = p.stats.colonies;
    rec.desembarcos = p.stats.landings;
    rec.alianzas = p.stats.alliances;
    rec.pactos = p.stats.pacts;
    rec.vive = rec.muere == null ? s : rec.muere;
  }
  return {
    seed,
    con: withProfiles,
    ended: game.phase === 'ended',
    s,
    winner: w ? (w === h ? 'el jugador' : w.name) : null,
    winnerProfile: w && w !== h ? w.aiProfile || '' : '',
    reason: game.winReason || null,
    leader,
    alive,
    wars,
    bombs: bombs(),
    firstBomb,
    alliances: game.players.reduce((a, p) => a + (p ? p.stats.alliances : 0), 0),
    naciones: [...per.values()],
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
export function report(results, { profiles, build = '', mechVersion = '', maxMin = 30 }) {
  const seeds = [...new Set(results.map((r) => r.seed))].sort((a, b) => a - b);
  const on = seeds.map((s) => results.find((r) => r.seed === s && r.con));
  const off = seeds.map((s) => results.find((r) => r.seed === s && !r.con));
  const end = (r) => (r && r.ended ? r.s : null);
  const lines = [];
  lines.push('# Caracteres de la IA: medición');
  lines.push('');
  lines.push(`Generado con \`node herramientas/ia-perfiles.js\`${build ? ` · compilación ${build}` : ''}${mechVersion ? ` · reglas ${mechVersion}` : ''}. El mundo, 90 naciones de la IA (normal), sus colonias y el perfil Clásico; el «jugador» lo lleva una IA difícil sin carácter. Cada semilla se juega dos veces: **con** caracteres (regla \`aiProfiles\`) y **sin** ellos (la IA de antes). Tope de ${maxMin} minutos.`);
  lines.push('');
  lines.push('## Lo que no debe empeorar');
  lines.push('');
  lines.push('| | Sin caracteres | Con caracteres |');
  lines.push('|---|---|---|');
  const row = (name, f, fmt) => lines.push(`| ${name} | ${fmt(f(off))} | ${fmt(f(on))} |`);
  row('Partidas que acaban', (rs) => rs.filter((r) => r && r.ended).length, (x) => `${x} de ${seeds.length}`);
  row('Fin de la partida (mediana)', (rs) => median(rs.map(end)), clock);
  row('Fin de la partida (media)', (rs) => mean(rs.map(end).filter((x) => x != null)), clock);
  {
    // Emparejada por semilla: la misma partida con y sin caracteres
    const d = seeds.map((s, i) => (end(on[i]) != null && end(off[i]) != null ? end(on[i]) - end(off[i]) : null)).filter((x) => x != null);
    const m = mean(d);
    const se = d.length > 1 ? Math.sqrt(d.reduce((a, x) => a + (x - m) ** 2, 0) / (d.length - 1) / d.length) : null;
    lines.push(`| Diferencia de duración, semilla a semilla (con − sin) | — | ${m == null ? '—' : `${m >= 0 ? '+' : '−'}${Math.abs(Math.round(m))} s de media, ± ${se == null ? '—' : Math.round(se)} s de error típico (${d.length} partidas)`} |`);
  }
  row('Fin más temprano y más tardío', (rs) => [Math.min(...rs.map(end).filter((x) => x != null)), Math.max(...rs.map(end).filter((x) => x != null))], ([a, b]) => `${clock(a)} – ${clock(b)}`);
  row('Bombas de todos, por partida (media)', (rs) => mean(rs.filter(Boolean).map((r) => r.bombs)), (x) => num(x));
  row('Bombas por minuto de partida', (rs) => mean(rs.filter(Boolean).map((r) => r.bombs / Math.max(1, r.s / 60))), (x) => num(x, 2));
  row('Primera bomba (mediana)', (rs) => median(rs.filter(Boolean).map((r) => r.firstBomb)), clock);
  row('Guerras abiertas entre naciones, por minuto', (rs) => mean(rs.filter(Boolean).map((r) => r.wars / Math.max(1, r.s / 60))), (x) => num(x));
  row('Alianzas firmadas, por partida', (rs) => mean(rs.filter(Boolean).map((r) => r.alliances / 2)), (x) => num(x));
  for (const m of [3, 6, 9]) {
    row(`Naciones vivas al minuto ${m} (media)`, (rs) => mean(rs.filter((r) => r && r.alive[m - 1] != null).map((r) => r.alive[m - 1])), (x) => num(x));
    row(`Tierra del líder al minuto ${m}`, (rs) => median(rs.filter(Boolean).map((r) => r.leader[m - 1])), (x) => (x == null ? '—' : `${num(x)} %`));
  }
  lines.push('');
  lines.push('## Partida a partida');
  lines.push('');
  lines.push('| Semilla | Sin: fin | Sin: gana | Sin: bombas (1.ª) | Con: fin | Con: gana | Con: bombas (1.ª) |');
  lines.push('|---|---|---|---|---|---|---|');
  seeds.forEach((s, i) => {
    const a = off[i];
    const b = on[i];
    const who = (r) => (r && r.winner ? `${r.winner}${r.winnerProfile && profiles[r.winnerProfile] ? ` (${profiles[r.winnerProfile].name.toLowerCase()})` : ''}` : '—');
    const cell = (r) => (r ? `${r.ended ? clock(r.s) : 'no acaba'} | ${who(r)} | ${r.bombs} (${clock(r.firstBomb)})` : '— | — | —');
    lines.push(`| ${s} | ${cell(a)} | ${cell(b)} |`);
  });
  lines.push('');
  lines.push('## Qué hace cada carácter');
  lines.push('');
  lines.push(`Medias por nación en las partidas con caracteres y, entre paréntesis, **las mismas naciones en la misma partida sin ellos**: así se ve lo que cambia el carácter y no dónde le ha tocado nacer. «Tierra al ${EARLY_MIN}»: la que tiene al acabar el reparto de la tierra libre (0 si ya ha caído). «Tope»: lo más que llega a tener. «Cae antes del 6»: eliminadas en los seis primeros minutos. «Guerras/min»: guerras que abre contra otras naciones por minuto que sigue viva.`);
  lines.push('');
  lines.push(`| Carácter | Naciones | Tierra al ${EARLY_MIN} | Tope | Cae antes del 6 | Guerras/min | Colonias que conquista | Desembarcos | Alianzas | Bombas | Gana |`);
  lines.push('|---|---|---|---|---|---|---|---|---|---|---|');
  // Cada nación con caracteres, emparejada con ella misma en la partida sin ellos
  const twin = new Map();
  for (const r of off.filter(Boolean)) for (const n of r.naciones) twin.set(`${r.seed}:${n.id}`, n);
  const pairs = on.filter(Boolean).flatMap((r) => r.naciones.map((n) => [n, twin.get(`${r.seed}:${n.id}`) || null]));
  const both = (ps, f, fmt) => {
    const a = fmt(mean(ps.map(([n]) => f(n))));
    const twins = ps.filter(([, t]) => t);
    return twins.length ? `${a} (${fmt(mean(twins.map(([, t]) => f(t))))})` : a;
  };
  const groups = Object.keys(profiles).map((id) => [id, `${profiles[id].icon} ${profiles[id].name}`, pairs.filter(([n]) => n.perfil === id)]);
  for (const [id, name, ps] of groups) {
    if (!ps.length) continue;
    const wins = on.filter((r) => r && r.winnerProfile === id && r.winner && r.winner !== 'el jugador').length;
    lines.push(
      `| ${name} | ${ps.length} | ${both(ps, (n) => n.tierra4, (x) => pct(x, 2))} | ${both(ps, (n) => n.peak, (x) => pct(x, 2))} | ${both(ps, (n) => (n.muere != null && n.muere < 360 ? 1 : 0), (x) => pct(x))} | ${both(ps, (n) => n.guerras / Math.max(1, n.vive / 60), (x) => num(x, 2))} | ${both(ps, (n) => n.colonias, (x) => num(x, 2))} | ${both(ps, (n) => n.desembarcos, (x) => num(x, 2))} | ${both(ps, (n) => n.alianzas, (x) => num(x, 2))} | ${both(ps, (n) => n.bombas, (x) => num(x, 2))} | ${wins} |`,
    );
  }
  lines.push('');
  lines.push(`Lo que tienen construido al minuto ${BUILD_MIN} las que siguen vivas con caracteres y sin ellos (medias por nación; entre paréntesis, las mismas sin carácter). «Niveles»: la suma de los niveles de sus edificios.`);
  lines.push('');
  lines.push(`| Carácter | Vivas en las dos | ${KINDS.map((k) => KIND_NAMES[k]).join(' | ')} | Niveles | Ayuntamiento | Aliados |`);
  lines.push(`|---|---|${KINDS.map(() => '---').join('|')}|---|---|---|`);
  for (const [, name, ps] of groups) {
    const built = ps.filter(([n, t]) => n.edificios && t && t.edificios);
    if (!built.length) continue;
    lines.push(`| ${name} | ${built.length} | ${KINDS.map((k) => both(built, (n) => n.edificios[k], (x) => num(x, 2))).join(' | ')} | ${both(built, (n) => n.niveles, (x) => num(x))} | ${both(built, (n) => n.ayuntamiento, (x) => num(x, 2))} | ${both(built, (n) => n.aliados, (x) => num(x, 2))} |`);
  }
  lines.push('');
  return lines.join('\n');
}

if (process.env.IA_PERFILES_HIJO) {
  const [seed, withProfiles, maxMin, profile] = JSON.parse(process.env.IA_PERFILES_HIJO);
  playOne(seed, withProfiles, maxMin, profile).then((r) => {
    process.send(r);
    process.exit(0);
  });
} else if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const quick = args.includes('--rapido');
  const seeds = opt('semillas', quick ? '1,2' : '1,2,3,4,5,6').split(',').map(Number);
  const maxMin = Number(opt('min', 30));
  const profile = opt('perfil', 'clasico');
  const salida = opt('salida', quick ? '' : join(ROOT, 'docs', 'ia-perfiles'));
  const { MECH_VERSION } = await import('../src/mecanicas.js');
  const { AI_PROFILES } = await import('../src/ia-perfiles.js');
  // --base <json>: las partidas «sin» de un informe anterior (son deterministas:
  // no cambian al afinar los caracteres) para no volver a jugarlas
  const basePath = opt('base', '');
  const cached = basePath && existsSync(basePath) ? JSON.parse(readFileSync(basePath, 'utf8')) : null;
  const reuse = cached && cached.mechVersion === MECH_VERSION && cached.maxMin === maxMin ? cached.results.filter((r) => !r.con && seeds.includes(r.seed) && r.naciones.every((n) => n.id)) : [];
  const jobs = seeds.flatMap((seed) => [...(reuse.some((r) => r.seed === seed) ? [] : [[seed, false]]), [seed, true]]);
  const results = [...reuse];
  if (reuse.length) console.error(`reutilizo ${reuse.length} partidas sin caracteres de ${basePath}`);
  const t0 = Date.now();
  const run = ([seed, con]) =>
    new Promise((resolve, reject) => {
      const child = fork(fileURLToPath(import.meta.url), [], { env: { ...process.env, IA_PERFILES_HIJO: JSON.stringify([seed, con, maxMin, profile]) } });
      child.on('message', (r) => {
        results.push(r);
        console.error(`semilla ${seed} ${con ? 'con' : 'sin'}: ${r.ended ? clock(r.s) : 'no acaba'} · ${r.bombs} bombas · ${r.wall} s`);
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
  const text = report(results, { profiles: AI_PROFILES, build, mechVersion: MECH_VERSION, maxMin });
  if (salida) {
    writeFileSync(`${salida}.md`, text);
    // Los datos, junto al informe si se pidió otro sitio; si no, a la caché (pesan 1 MB)
    const cache = join(ROOT, 'herramientas', '.cache');
    if (!opt('salida', '')) mkdirSync(cache, { recursive: true });
    writeFileSync(opt('salida', '') ? `${salida}.json` : join(cache, 'ia-perfiles.json'), JSON.stringify({ build, mechVersion: MECH_VERSION, maxMin, results }));
    console.error(`escrito ${salida}.md (${Math.round((Date.now() - t0) / 1000)} s)`);
  } else console.log(text);
}
