// Economía de una partida rápida completa, minuto a minuto (documento de
// gameplay, especificación 04: medir antes de tocar el equilibrio).
//
// Juega la partida entera sin pantalla —el mundo, 90 naciones de la IA, sus
// colonias y el perfil Clásico, como herramientas/duracion.js— y apunta, al
// final de cada minuto, para el «jugador» (una IA difícil con el techo y la
// regeneración de un humano) y para quien va primero en ese momento:
//
//   · el oro que entra, por fuente (pasivo, comercio y pesca, conquista y
//     botín, regalos), el que se gasta (edificios, investigación) y el que
//     sale por otras vías (tributos, regalos, saqueos sufridos);
//   · el oro parado: lo que tiene sin gastar, en minutos de su propio ingreso;
//   · tropas, techo, edificios por tipo, nivel del ayuntamiento y bombas
//     lanzadas (el oro no debe hacerlas más decisivas: hay que verlo);
//   · cambios de frontera: casillas ganadas y perdidas en el minuto.
//
// Y para el mundo: naciones vivas, tierra ocupada y casillas que cambian de
// dueño (de tierra libre a una nación, o de una nación a otra).
//
// Determinista: la misma semilla y las mismas reglas dan el mismo informe.
// Para un «antes y después» de un cambio de equilibrio, se pasa el .json del
// informe anterior con --comparar. No lee nada de partidas de jugadores: es
// una simulación local.
//
//   node herramientas/economia-partida.js                → 6 semillas → docs/economia-partida.md y .json
//   node herramientas/economia-partida.js --rapido       → 2 semillas, a la consola (no pisa el informe)
//   node herramientas/economia-partida.js --semillas 1,2,3 --cerebro normal --min 30 --perfil clasico
//   node herramientas/economia-partida.js --comparar docs/economia-partida.json --salida /tmp/despues
//
// Cada semilla va en su propio proceso (en paralelo).
import { fork, execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};

const KINDS = ['city', 'port', 'factory', 'fort', 'sam', 'silo'];
const PASSIVE = ['base', 'tax', 'workers', 'bonus'];
const TRADE = ['trade', 'fishing'];
const WAR = ['conquest', 'loot'];

/** Una partida (en un proceso hijo): devuelve sus minutos por `process.send`. */
async function playOne(seed, brainLevel, maxMin, profile) {
  const { loadRealMap } = await import('../src/map.js');
  const { Game } = await import('../src/game.js');
  const { DEFAULT_RULES, TICK_MS, CONFIG, colonyCount } = await import('../src/config.js');
  const { BotBrain } = await import('../src/bot.js');
  const { TROOP_SCALE } = await import('../src/format.js');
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
  const sum = (o, keys) => keys.reduce((a, k) => a + (o[k] || 0), 0);
  const all = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  /** Lo acumulado de cada jugador al cerrar un minuto. */
  const snapshot = () => game.players.map((p) => (p ? { income: { ...p.income }, spent: { ...p.spent }, gold: p.gold, missiles: p.stats.missiles } : null));
  const committed = (p) => {
    let s = p.troopsInAttacks();
    for (const b of game.boats) if (b.owner === p.id) s += b.troops;
    return s;
  };
  let prev = null; // acumulados al cerrar el minuto anterior
  let owners = null; // dueño de cada casilla entonces
  const minutes = [];
  let firstBomb = null; // segundo de partida en que vuela la primera bomba
  const t0 = Date.now();

  const row = (p, before, gained, lost) => {
    if (!p || !p.alive || !before) return null;
    const d = (k) => p.income[k] - before.income[k];
    const inc = { pasivo: PASSIVE.reduce((a, k) => a + d(k), 0), comercio: TRADE.reduce((a, k) => a + d(k), 0), guerra: WAR.reduce((a, k) => a + d(k), 0), regalos: d('gifts') };
    const total = inc.pasivo + inc.comercio + inc.guerra + inc.regalos;
    const spent = { edificios: p.spent.buildings - before.spent.buildings, investigacion: p.spent.research - before.spent.research };
    const gasto = spent.edificios + spent.investigacion;
    // Lo que no explican ni los ingresos ni los gastos: tributos y regalos
    // dados, oro que se llevan al tomarle el ayuntamiento, tope de una colonia
    const otros = total - gasto - (p.gold - before.gold);
    const count = Object.fromEntries(KINDS.map((k) => [k, 0]));
    let niveles = 0;
    for (const b of game.buildings) {
      if (b.owner !== p.id || !(b.kind in count)) continue;
      count[b.kind]++;
      niveles += b.level || 0;
    }
    return {
      id: p.id,
      tierra: p.tiles / land,
      ingreso: total,
      ...inc,
      gasto,
      ...spent,
      otros,
      oro: p.gold,
      parado: total > 0 ? p.gold / total : null,
      tropas: (p.troops + committed(p)) / TROOP_SCALE,
      techo: p.maxTroops() / TROOP_SCALE,
      edificios: KINDS.reduce((a, k) => a + count[k], 0),
      niveles,
      ...count,
      ayuntamiento: p.capital ? p.capital.up || 0 : 0,
      bombas: p.stats.missiles - before.missiles,
      ganadas: gained[p.id] || 0,
      perdidas: lost[p.id] || 0,
    };
  };

  while (game.phase !== 'ended' && game.ticks < CONFIG.spawnTicks + maxMin * 60 * TPS) {
    game.tick();
    if (game.phase === 'spawn') continue;
    if (firstBomb == null && game.missiles.length) firstBomb = (game.ticks - CONFIG.spawnTicks) / TPS;
    if (!prev) {
      prev = snapshot();
      owners = Uint16Array.from(game.owner);
      continue;
    }
    const tk = game.ticks - CONFIG.spawnTicks;
    if (tk <= 0 || (tk % (60 * TPS) !== 0 && game.phase !== 'ended')) continue;
    // Cambios de frontera del minuto: quién gana y quién pierde cada casilla
    const gained = new Uint32Array(game.players.length);
    const lost = new Uint32Array(game.players.length);
    let fromFree = 0;
    let between = 0;
    let freed = 0;
    const now = game.owner;
    for (let i = 0; i < now.length; i++) {
      const a = owners[i];
      const b = now[i];
      if (a === b) continue;
      if (b) gained[b]++;
      if (a) lost[a]++;
      if (!a) fromFree++;
      else if (!b) freed++;
      else between++;
    }
    owners.set(now);
    const alive = game.players.filter((p) => p && p.alive);
    const nations = alive.filter((p) => !p.weak);
    const leader = alive.reduce((a, p) => (!a || p.tiles > a.tiles ? p : a), null);
    let gold = 0;
    let income = 0;
    let bombs = 0;
    for (const p of nations) {
      gold += p.gold;
      income += all(p.income) - all(prev[p.id].income);
      bombs += p.stats.missiles - prev[p.id].missiles;
    }
    minutes.push({
      // (el último tramo de una partida que acaba a mitad de minuto dura menos)
      s: tk / TPS,
      jugador: row(h, prev[h.id], gained, lost),
      lider: leader ? row(leader, prev[leader.id], gained, lost) : null,
      mundo: {
        naciones: nations.length,
        colonias: alive.length - nations.length,
        ocupada: alive.reduce((a, p) => a + p.tiles, 0) / land,
        lider: leader ? leader.tiles / land : 0,
        deLibre: fromFree / land,
        entreNaciones: between / land,
        liberadas: freed / land,
        parado: income > 0 ? gold / income : null,
        bombas: bombs,
      },
    });
    prev = snapshot();
  }
  const w = game.winner;
  const part = (p, keys) => {
    const t = all(p.income);
    return t > 0 ? sum(p.income, keys) / t : 0;
  };
  return {
    seed,
    ended: game.phase === 'ended',
    s: (game.ticks - CONFIG.spawnTicks) / TPS,
    winner: w ? (w === h ? 'el jugador' : w.name) : null,
    reason: game.winReason || null,
    ganador: w ? { ingresado: all(w.income), pasivo: part(w, PASSIVE), comercio: part(w, TRADE), guerra: part(w, WAR), regalos: part(w, ['gifts']), gastado: all(w.spent), oro: w.gold, bombas: w.stats.missiles } : null,
    // Bombas lanzadas por todos en toda la partida, y cuándo la primera
    bombas: game.players.reduce((a, p) => a + (p ? p.stats.missiles : 0), 0),
    primeraBomba: firstBomb,
    minutes,
    wall: Math.round((Date.now() - t0) / 1000),
  };
}

// —— Informe ——

const clock = (s) => {
  if (s == null) return '—';
  const t = Math.round(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
const median = (xs) => {
  const a = xs.filter((x) => x != null && Number.isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return null;
  return a.length % 2 ? a[a.length >> 1] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2;
};
const num = (x, d = 0) => (x == null || !Number.isFinite(x) ? '—' : x.toLocaleString('es-ES', { maximumFractionDigits: d, minimumFractionDigits: d }));
/** Oro y tropas, abreviados: 950, 12,5k, 3,2M. */
const k = (x) => {
  if (x == null || !Number.isFinite(x)) return '—';
  const a = Math.abs(x);
  if (a >= 1e6) return `${num(x / 1e6, a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e3) return `${num(x / 1e3, a >= 1e5 ? 0 : 1)}k`;
  return num(x);
};
const pct = (x, d = 0) => (x == null || !Number.isFinite(x) ? '—' : `${num(x * 100, d)} %`);

/** Campos numéricos de un jugador en un minuto (los que se resumen con la mediana). */
const FIELDS = ['tierra', 'ingreso', 'pasivo', 'comercio', 'guerra', 'regalos', 'gasto', 'edificios', 'investigacion', 'otros', 'oro', 'parado', 'tropas', 'techo', 'niveles', ...KINDS, 'ayuntamiento', 'bombas', 'ganadas', 'perdidas'];
const WORLD = ['naciones', 'colonias', 'ocupada', 'lider', 'deLibre', 'entreNaciones', 'liberadas', 'parado', 'bombas'];

/** Mediana por minuto de las semillas que siguen en juego (solo minutos completos). */
function summarize(results) {
  const mins = Math.max(0, ...results.map((r) => r.minutes.filter((m) => m.s % 60 === 0).length));
  const out = { jugador: [], lider: [], mundo: [] };
  for (let i = 0; i < mins; i++) {
    const at = results.map((r) => r.minutes[i]).filter((m) => m && m.s === (i + 1) * 60);
    for (const who of ['jugador', 'lider']) {
      const rows = at.map((m) => m[who]).filter(Boolean);
      const o = { min: i + 1, n: rows.length };
      for (const f of FIELDS) o[f] = median(rows.map((r) => r[f]));
      out[who].push(o);
    }
    const o = { min: i + 1, n: at.length };
    for (const f of WORLD) o[f] = median(at.map((m) => m.mundo[f]));
    out.mundo.push(o);
  }
  return out;
}

function playerTable(lines, rows) {
  lines.push('| Min | Partidas | Tierra | Entra/min | Pasivo | Comercio y pesca | Conquista y botín | Gasta/min | Otras salidas | Oro al cierre | Oro parado | Tropas / techo | Edificios (niveles) | Silos | Bombas | Ayto. | Casillas + / − |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) {
    if (!r.n) continue;
    const share = (x) => (r.ingreso > 0 && x != null ? pct(x / r.ingreso) : '—');
    lines.push(
      `| ${r.min} | ${r.n} | ${pct(r.tierra, 1)} | ${k(r.ingreso)} | ${share(r.pasivo)} | ${share(r.comercio)} | ${share(r.guerra)} | ${k(r.gasto)} | ${k(Math.max(0, r.otros))} | ${k(r.oro)} | ${r.parado == null ? '—' : `${num(r.parado, 1)} min`} | ${k(r.tropas)} / ${k(r.techo)} | ${num(r.edificios)} (${num(r.niveles)}) | ${num(r.silo)} | ${num(r.bombas)} | ${num(r.ayuntamiento)} | +${k(r.ganadas)} / −${k(r.perdidas)} |`,
    );
  }
  lines.push('');
}

function report(results, meta, before) {
  const sm = summarize(results);
  const ends = results.map((r) => (r.ended ? r.s : null));
  const lines = [];
  lines.push('# Economía de la partida rápida, minuto a minuto');
  lines.push('');
  lines.push(
    `Generado por \`node herramientas/economia-partida.js\` (compilación ${meta.build}; motor ${meta.mech}; perfil ${meta.perfil}). El mundo con 90 naciones de la IA (normal), sus colonias y un «jugador» llevado por la IA (${meta.cerebro}) con el techo y la regeneración de un humano; semillas ${meta.semillas.join(', ')}; tope de ${meta.maxMin} min. Es una simulación local y determinista: sirve para comparar reglas con las mismas semillas, no para saber cómo juega una persona.`,
  );
  lines.push('');
  lines.push(`**Mediana de fin: ${clock(median(ends))}**${ends.some((x) => x != null) ? ` (de ${clock(Math.min(...ends.filter((x) => x != null)))} a ${clock(Math.max(...ends.filter((x) => x != null)))})` : ''}.`);
  lines.push('');
  lines.push('## Por partida: el ganador');
  lines.push('');
  lines.push('| Semilla | Fin | Gana | Motivo | Oro ingresado | Pasivo | Comercio y pesca | Conquista y botín | Gastado | Sin gastar al final | Bombas de todos (la primera) | Bombas del ganador |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of results) {
    const g = r.ganador;
    lines.push(`| ${r.seed} | ${r.ended ? clock(r.s) : 'no acaba'} | ${r.winner || '—'} | ${r.reason || '—'} | ${g ? k(g.ingresado) : '—'} | ${g ? pct(g.pasivo) : '—'} | ${g ? pct(g.comercio) : '—'} | ${g ? pct(g.guerra) : '—'} | ${g ? `${k(g.gastado)} (${pct(g.ingresado > 0 ? g.gastado / g.ingresado : 0)})` : '—'} | ${g ? k(g.oro) : '—'} | ${num(r.bombas)}${r.primeraBomba != null ? ` (${clock(r.primeraBomba)})` : ''} | ${g ? num(g.bombas) : '—'} |`);
  }
  lines.push('');
  lines.push('Cómo leer las tablas de abajo. Cada fila es la mediana, entre las partidas que siguen en juego, de lo ocurrido **durante ese minuto**. «Entra/min» es todo el oro ingresado en el minuto y las tres columnas siguientes, su reparto. «Otras salidas» es el oro que se va sin ser un gasto (tributos y regalos dados, lo que se llevan al tomarle el ayuntamiento). «Oro parado» es el oro que tiene al cerrar el minuto dividido por lo que ingresó en él: cuántos minutos de su propio ingreso guarda sin gastar. «Tropas» cuenta también las que tiene en ataques y barcos (por eso puede pasar del techo). «Edificios» no incluye el ayuntamiento; entre paréntesis, la suma de sus niveles. «Bombas» son las lanzadas en el minuto. «Casillas + / −» son las que gana y pierde en el minuto. El gasto junta edificios, mejoras, buques y bombas (el motor los apunta juntos) y, aparte, la investigación.');
  lines.push('');
  lines.push(`## El «jugador» (IA ${meta.cerebro})`);
  lines.push('');
  playerTable(lines, sm.jugador);
  lines.push('## Quien va primero en cada minuto');
  lines.push('');
  playerTable(lines, sm.lider);
  lines.push('## El mundo');
  lines.push('');
  lines.push('«Cambian de dueño» es la parte de la tierra que pasa de estar libre a ser de alguien, y la que pasa de una nación a otra, en ese minuto. «Oro parado» es el de todas las naciones vivas, en minutos de su ingreso conjunto.');
  lines.push('');
  lines.push('| Min | Partidas | Naciones vivas | Colonias | Tierra ocupada | Tierra del líder | De libre a nación | De nación a nación | Oro parado | Bombas lanzadas |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const r of sm.mundo) {
    if (!r.n) continue;
    lines.push(`| ${r.min} | ${r.n} | ${num(r.naciones)} | ${num(r.colonias)} | ${pct(r.ocupada, 1)} | ${pct(r.lider, 1)} | ${pct(r.deLibre, 2)} | ${pct(r.entreNaciones, 2)} | ${r.parado == null ? '—' : `${num(r.parado, 1)} min`} | ${num(r.bombas)} |`);
  }
  lines.push('');
  if (before) {
    lines.push('## Antes y después');
    lines.push('');
    lines.push(`Frente al informe de la compilación ${before.meta.build} (motor ${before.meta.mech}, perfil ${before.meta.perfil}, semillas ${before.meta.semillas.join(', ')})${before.meta.semillas.join() === meta.semillas.join() ? '' : ' — **ojo: no son las mismas semillas**'}.`);
    lines.push('');
    const delta = (a, b, f) => (a == null || b == null ? '—' : `${f(a)} → ${f(b)}`);
    lines.push('| Qué | Antes → después |');
    lines.push('|---|---|');
    lines.push(`| Mediana de fin | ${delta(before.finMediana, median(ends), clock)} |`);
    for (const m of [5, 10, 15]) {
      const a = before.resumen.lider[m - 1];
      const b = sm.lider[m - 1];
      if (!a || !b || !a.n || !b.n) continue;
      lines.push(`| Min ${m} · tierra del líder | ${delta(a.tierra, b.tierra, (x) => pct(x, 1))} |`);
      lines.push(`| Min ${m} · oro que le entra por minuto | ${delta(a.ingreso, b.ingreso, k)} |`);
      lines.push(`| Min ${m} · oro que gasta por minuto | ${delta(a.gasto, b.gasto, k)} |`);
      lines.push(`| Min ${m} · oro parado (min de ingreso) | ${delta(a.parado, b.parado, (x) => num(x, 1))} |`);
      lines.push(`| Min ${m} · bombas que lanza en el minuto | ${delta(a.bombas, b.bombas, (x) => num(x))} |`);
      const wa = before.resumen.mundo[m - 1];
      const wb = sm.mundo[m - 1];
      if (wa && wb) lines.push(`| Min ${m} · tierra que pasa de nación a nación | ${delta(wa.entreNaciones, wb.entreNaciones, (x) => pct(x, 2))} |`);
    }
    lines.push('');
  }
  return { text: lines.join('\n'), data: { meta, finMediana: median(ends), partidas: results.map(({ minutes, wall, ...r }) => r), resumen: sm } };
}

if (process.env.ECONOMIA_HIJO) {
  const [seed, brain, maxMin, profile] = JSON.parse(process.env.ECONOMIA_HIJO);
  playOne(seed, brain, maxMin, profile).then((r) => {
    process.send(r);
    process.exit(0);
  });
} else {
  const quick = args.includes('--rapido');
  const seeds = opt('semillas', quick ? '1,2' : '1,2,3,4,5,6').split(',').map(Number);
  const brain = opt('cerebro', 'dificil');
  const maxMin = Number(opt('min', 30));
  const profile = opt('perfil', 'clasico');
  const salida = opt('salida', quick ? '' : join(ROOT, 'docs', 'economia-partida'));
  const cmp = opt('comparar', '');
  const { MECH_VERSION, PROFILES } = await import('../src/mecanicas.js');
  let build = 'desconocida';
  try {
    build = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim();
  } catch {
    /* sin git */
  }
  // (el informe anterior se lee antes de jugar: puede ser el mismo archivo que se va a escribir)
  const before = cmp && existsSync(cmp) ? JSON.parse(readFileSync(cmp, 'utf8')) : null;
  if (cmp && !before) console.error(`No encuentro ${cmp}: sigo sin comparar`);
  const t0 = Date.now();
  const results = await Promise.all(
    seeds.map(
      (seed) =>
        new Promise((resolve, reject) => {
          const child = fork(fileURLToPath(import.meta.url), [], { env: { ...process.env, ECONOMIA_HIJO: JSON.stringify([seed, brain, maxMin, profile]) } });
          child.on('message', (r) => {
            console.error(`semilla ${r.seed}: ${r.ended ? `acaba a los ${clock(r.s)} (${r.winner}, ${r.reason})` : `sin acabar a los ${maxMin} min`} · ${r.wall} s reales`);
            resolve(r);
          });
          child.on('error', reject);
          child.on('exit', (code) => code && reject(new Error(`semilla ${seed}: salida ${code}`)));
        }),
    ),
  );
  const meta = { build, mech: MECH_VERSION, perfil: PROFILES[profile]?.id || profile, cerebro: brain, semillas: seeds, maxMin };
  const { text, data } = report(results, meta, before);
  if (salida) {
    writeFileSync(`${salida}.md`, `${text}\n`);
    writeFileSync(`${salida}.json`, `${JSON.stringify(data)}\n`);
    console.error(`→ ${salida}.md y ${salida}.json (${Math.round((Date.now() - t0) / 1000)} s)`);
  } else console.log(text);
}
