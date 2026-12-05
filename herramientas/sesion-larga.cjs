// Sesión larga en el navegador (documento de gameplay, plan de medición:
// «sesión de 30 min sin bloqueos, degradación progresiva ni fuga de memoria»).
//
//   node herramientas/sesion-larga.cjs [url] [--min 30] [--perfil movil|pc|todos] [--salida docs/sesion-larga.md]
//   node herramientas/sesion-larga.cjs --desde docs/sesion-larga.json   (rehace el informe con las medidas guardadas)
//
// Necesita Playwright con Chromium y el juego servido desde el código fuente
// (por defecto http://127.0.0.1:8081/?nocloud=1; vale `node servidor.js 8081`).
// Juega partidas rápidas una detrás de otra, a velocidad real, durante los
// minutos pedidos: al «jugador» lo lleva la IA difícil (para que haya frentes,
// edificios y barcos, como en una partida de verdad) y, cuando la partida
// acaba o lo eliminan, vuelve al menú y empieza otra. Cada minuto apunta:
// fps, tiempo por fotograma (p50, p95, p99), tareas largas, simulación y
// dibujo, el ritmo de la partida (si el equipo no da para más, el juego va
// más lento en vez de acumular retraso), memoria (tras forzar la recogida de
// basura) y nodos de la página.
//
// Al final compara el primer tercio de la sesión con el último y la memoria
// en el menú entre partida y partida: si algo se degrada o se queda memoria
// colgada, sale ahí. Son medidas de esta máquina (Chromium sin interfaz y sin
// GPU real), no de un teléfono: sirven para comparar antes y después y para
// cazar fugas, no para saber a cuántos fps va un Redmi. Las medidas de cada
// minuto se guardan también en un .json junto al informe.
const { chromium, devices } = require('playwright');
const { writeFileSync, mkdirSync, readFileSync } = require('node:fs');
const { join, dirname } = require('node:path');
const { execSync } = require('node:child_process');

const ROOT = join(__dirname, '..');
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const URL = args[0] && !args[0].startsWith('--') ? args[0] : 'http://127.0.0.1:8081/?nocloud=1';
const MINUTES = Math.max(1, Number(opt('min', 30)) || 30);
const WHICH = opt('perfil', 'todos');
const OUT = opt('salida', join(ROOT, 'docs', 'sesion-larga.md'));
const FROM = opt('desde', '');
let BUILD = 'desconocida';
try {
  BUILD = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim();
} catch {
  /* sin git */
}

/** Presupuestos del documento: 60 fps en el ordenador y 30 en un móvil de gama media. */
const PROFILES = {
  movil: { name: 'Móvil (Pixel 7, CPU ×4 más lenta)', ctx: { ...devices['Pixel 7'] }, throttle: 4, budget: 33.3, fps: 30 },
  pc: { name: 'Ordenador (1440×860)', ctx: { viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1 }, throttle: 1, budget: 16.7, fps: 60 },
};
/** Una tarea así de larga se nota como un tirón (el documento pide respuesta en menos de 100 ms). */
const STALL_MS = 200;
/** Margen al comparar el p95 con el presupuesto (un fotograma a tiempo mide 16,7 o 16,8 ms). */
const BUDGET_SLACK = 1.03;
const SAMPLE_MS = 50000;

/** Mide `ms` milisegundos seguidos: fotogramas, tareas largas, simulación y dibujo. */
function sample(page, ms) {
  return page.evaluate(async (ms) => {
    const frames = [];
    const long = [];
    const obs = new PerformanceObserver((l) => {
      for (const e of l.getEntries()) long.push(e.duration);
    });
    try {
      obs.observe({ type: 'longtask', buffered: false });
    } catch {
      /* sin tareas largas en este navegador */
    }
    const T = window.__trinchera;
    const g = T && T.game;
    const sims = [];
    const draws = [];
    const wrap = (obj, name, out) => {
      if (!obj || typeof obj[name] !== 'function') return null;
      const orig = obj[name];
      obj[name] = function (...a) {
        const t0 = performance.now();
        const r = orig.apply(this, a);
        out.push(performance.now() - t0);
        return r;
      };
      return () => (obj[name] = orig);
    };
    const undo = [];
    if (g && !T.demo) undo.push(wrap(g, 'tickPart', sims));
    if (T && T.renderer && !T.demo) undo.push(wrap(T.renderer, 'draw', draws));
    await new Promise((resolve) => {
      let last = performance.now();
      const end = last + ms;
      const step = (t) => {
        frames.push(t - last);
        last = t;
        if (t < end) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
    obs.disconnect();
    for (const u of undo) u?.();
    const q = (xs, p) => {
      if (!xs.length) return 0;
      const s = [...xs].sort((a, b) => a - b);
      return s[Math.min(s.length - 1, Math.floor(p * s.length))];
    };
    return {
      fps: Math.round((frames.length / ms) * 1000),
      p50: +q(frames, 0.5).toFixed(1),
      p95: +q(frames, 0.95).toFixed(1),
      p99: +q(frames, 0.99).toFixed(1),
      peor: Math.round(Math.max(0, ...frames)),
      largas: long.length,
      largasMax: Math.round(Math.max(0, ...long)),
      sim95: +q(sims, 0.95).toFixed(2),
      dib95: +q(draws, 0.95).toFixed(2),
    };
  }, ms);
}

/** Estado de la partida y de la página, con la memoria tras recoger la basura. */
function snapshot(page) {
  return page.evaluate(async () => {
    const T = window.__trinchera;
    const g = T && !T.demo ? T.game : null;
    if (typeof window.gc === 'function') {
      window.gc();
      await new Promise((r) => setTimeout(r, 60));
      window.gc();
    }
    const fin = document.getElementById('fin-tarjeta');
    return {
      fase: g ? g.phase : 'menú',
      minuto: g ? +(Math.max(0, g.ticks - (window.__sesionT0 ?? 300)) / 600).toFixed(1) : null,
      turnos: g ? g.ticks : null,
      vivos: g ? g.players.filter((p) => p && p.alive).length : null,
      edificios: g ? g.buildings.length : null,
      barcos: g ? g.boats.length + (g.warships ? g.warships.length : 0) : null,
      humano: g && T.human ? T.human.alive : null,
      fin: !!(fin && fin.offsetParent !== null),
      memoria: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      nodos: document.getElementsByTagName('*').length,
    };
  });
}

async function startGame(page) {
  await page.evaluate(() => {
    window.__trinchera.profile.tutorial = true;
    document.querySelector('#btn-jugar-ya').click();
  });
  await page.waitForFunction(() => window.__trinchera.game && !window.__trinchera.demo && !window.__trinchera.loading && window.__trinchera.human, null, { timeout: 180000 });
  await page.waitForTimeout(800);
  // Despliegue: «Elegir por mí» (o un clic en el centro del mapa)
  const auto = await page.evaluate(() => {
    const b = document.getElementById('aviso-auto');
    if (b && b.offsetParent !== null) {
      b.click();
      return true;
    }
    return false;
  });
  if (!auto) {
    const vp = page.viewportSize();
    await page.mouse.click(vp.width / 2, vp.height / 2);
  }
  await page.waitForFunction(() => window.__trinchera.game.phase === 'playing', null, { timeout: 90000 });
  // La IA difícil lleva al «jugador»: que la partida tenga lo que tiene una de verdad
  return page.evaluate(async () => {
    try {
      const T = window.__trinchera;
      window.__sesionT0 = T.game.ticks; // el turno en que empieza a jugarse esta partida
      const { BotBrain } = await import('./src/bot.js');
      const brain = new BotBrain(T.game, T.human, 'dificil');
      T.game.bots.push(brain);
      T.game.brains.set(T.human.id, brain);
      return true;
    } catch {
      return false;
    }
  });
}

/** De la partida al menú: por el botón del informe final; si no sale, recargando (se apunta). */
async function toMenu(page) {
  try {
    await page.waitForFunction(() => document.getElementById('fin-tarjeta')?.offsetParent !== null, null, { timeout: 20000 });
    await page.waitForTimeout(1500);
    await page.evaluate(() => document.getElementById('fin-menu').click());
    await page.waitForFunction(() => document.querySelector('#btn-jugar-ya')?.offsetParent !== null, null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    return 'menú';
  } catch {
    await page.reload();
    await page.waitForFunction(() => window.__trinchera && window.__trinchera.booted, null, { timeout: 180000 });
    await page.waitForTimeout(1500);
    return 'recarga';
  }
}

async function run(prof, minutes) {
  const browser = await chromium.launch({ args: ['--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  const ctx = await browser.newContext(prof.ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  if (prof.throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: prof.throttle });
  await page.goto(URL);
  await page.waitForFunction(() => window.__trinchera && window.__trinchera.booted, null, { timeout: 180000 });
  await page.waitForTimeout(2500);
  const menus = [{ partida: 0, como: 'arranque', ...(await snapshot(page)) }];
  const rows = [];
  let game = 1;
  let brain = await startGame(page);
  // Para el ritmo: turnos jugados entre una medida y la siguiente, frente a los que tocaban (10 por segundo)
  const mark = async () => ({ t: Date.now(), turnos: await page.evaluate(() => window.__trinchera.game.ticks) });
  let before = await mark();
  const t0 = Date.now();
  for (let m = 1; m <= minutes; m++) {
    const s = await sample(page, SAMPLE_MS);
    const st = await snapshot(page);
    const secs = (Date.now() - before.t) / 1000;
    const playing = st.fase === 'playing' && st.turnos != null && st.turnos >= before.turnos && secs > 5;
    const ritmo = playing ? Math.round(((st.turnos - before.turnos) / (secs * 10)) * 100) : null;
    before = { t: Date.now(), turnos: st.turnos ?? 0 };
    rows.push({ min: m, partida: game, ritmo, ...s, ...st });
    console.error(`${prof.name} · min ${m}/${minutes} · partida ${game} (min ${st.minuto ?? '—'}) · ${s.fps} fps · p95 ${s.p95} ms · ritmo ${ritmo ?? '—'} % · ${st.memoria ?? '—'} MB`);
    if (m < minutes && (st.fin || st.fase === 'ended' || st.humano === false)) {
      const how = await toMenu(page);
      menus.push({ partida: game, como: how, ...(await snapshot(page)) });
      game++;
      brain = (await startGame(page)) && brain;
      before = await mark();
    }
    // Cada vuelta dura un minuto de reloj
    const wait = t0 + m * 60000 - Date.now();
    if (wait > 0 && m < minutes) await page.waitForTimeout(wait);
  }
  await browser.close();
  return { prof, rows, menus, errors, brain, games: game };
}

const median = (xs) => {
  const a = xs.filter((x) => x != null && Number.isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return null;
  return a.length % 2 ? a[a.length >> 1] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2;
};
const n1 = (x) => (x == null ? '—' : String(+x.toFixed(1)).replace('.', ','));

/** Pendiente de una recta de mínimos cuadrados (y por unidad de x). */
function slope(points) {
  const n = points.length;
  if (n < 2) return 0;
  const mx = points.reduce((a, p) => a + p[0], 0) / n;
  const my = points.reduce((a, p) => a + p[1], 0) / n;
  let num = 0;
  let den = 0;
  for (const [x, y] of points) {
    num += (x - mx) * (y - my);
    den += (x - mx) ** 2;
  }
  return den ? num / den : 0;
}

function report(results, minutes, build = BUILD) {
  const out = [];
  out.push('# Sesión larga: rendimiento y memoria');
  out.push('');
  out.push(`Generado por \`node herramientas/sesion-larga.cjs\` · compilación \`${build}\` · ${minutes} min seguidos por perfil, a velocidad real, partida tras partida (el «jugador» lo lleva la IA difícil). Chromium sin interfaz en la máquina de desarrollo, sin GPU real: **no es un teléfono**. Sirve para ver si algo se degrada con el tiempo o se queda memoria colgada, y para comparar antes y después; los fps de un móvil de verdad hay que medirlos en el móvil (ajuste «Contador de fps», que también avisa si el juego va más lento que el reloj).`);
  out.push('');
  out.push('Presupuestos del documento: 60 fps en el ordenador (16,7 ms por fotograma) y 30 fps como mínimo en un móvil de gama media (33,3 ms); 30 minutos sin bloqueos, sin degradación progresiva y sin fuga de memoria.');
  out.push('');
  for (const r of results) {
    const { prof, rows, menus } = r;
    const third = Math.max(1, Math.floor(rows.length / 3));
    const first = rows.slice(0, third);
    const last = rows.slice(-third);
    // (un fotograma «a tiempo» mide 16,7 o 16,8 ms según caiga el redondeo: se da un 3 % de margen)
    const inBudget = rows.filter((x) => x.p95 <= prof.budget * BUDGET_SLACK).length;
    // El primer minuto medido de cada partida: si la tercera arranca como la primera, nada se arrastra
    const starts = rows.filter((x, i) => i === 0 || rows[i - 1].partida !== x.partida);
    const stalls = rows.filter((x) => x.largasMax >= STALL_MS).length;
    const mem = rows.filter((x) => x.memoria != null).map((x) => [x.min, x.memoria]);
    const menuMem = menus.filter((x) => x.memoria != null && x.como !== 'recarga');
    out.push(`## ${prof.name}`);
    out.push('');
    out.push(`- **Fotogramas:** ${n1(median(rows.map((x) => x.fps)))} fps de mediana (el peor minuto, ${Math.min(...rows.map((x) => x.fps))}); p95 del fotograma ${n1(median(rows.map((x) => x.p95)))} ms de mediana y ${n1(Math.max(...rows.map((x) => x.p95)))} ms en el peor minuto. Dentro del presupuesto de ${n1(prof.budget)} ms: ${inBudget} de ${rows.length} minutos.`);
    out.push(`- **Ritmo de la partida:** ${n1(median(rows.map((x) => x.ritmo)))} % del tiempo real de mediana (el peor minuto, ${Math.min(...rows.filter((x) => x.ritmo != null).map((x) => x.ritmo))} %). Por debajo de 100, el equipo no da para los 10 turnos por segundo y el juego va más lento en vez de acumular retraso.`);
    out.push(`- **Bloqueos:** ${stalls} de ${rows.length} minutos con alguna tarea de ${STALL_MS} ms o más (la más larga de la sesión, ${Math.max(...rows.map((x) => x.largasMax))} ms).`);
    out.push(`- **Degradación:** p95 del primer tercio ${n1(median(first.map((x) => x.p95)))} ms → último tercio ${n1(median(last.map((x) => x.p95)))} ms; fps ${n1(median(first.map((x) => x.fps)))} → ${n1(median(last.map((x) => x.fps)))}. (Cada partida pesa más según avanza; lo que importa es que una partida nueva vuelva a empezar ligera: se ve en la tabla.)`);
    out.push(`- **Memoria** (tras recoger la basura): de ${n1(mem[0]?.[1])} MB en el minuto 1 a ${n1(mem[mem.length - 1]?.[1])} MB en el ${rows.length}; máximo ${n1(Math.max(...mem.map((x) => x[1])))} MB; tendencia ${n1(slope(mem))} MB por minuto. En el menú, entre partidas: ${menuMem.map((x) => `${n1(x.memoria)} MB`).join(' → ') || '—'}${menus.some((x) => x.como === 'recarga') ? ' (alguna vuelta al menú fue recargando la página: no cuenta)' : ''}.`);
    if (starts.length > 1) out.push(`- **Arranque de cada partida** (su primer minuto medido): ${starts.map((x) => `${x.fps} fps`).join(' → ')}; p95 ${starts.map((x) => `${n1(x.p95)} ms`).join(' → ')}; memoria ${starts.map((x) => `${n1(x.memoria)} MB`).join(' → ')}; nodos de la página ${starts.map((x) => x.nodos).join(' → ')}.`);
    out.push(`- **Partidas jugadas:** ${r.games}${r.brain ? '' : ' (sin IA para el «jugador»: no se pudo cargar)'}. Errores de la página: ${r.errors.length ? r.errors.slice(0, 5).join(' · ') : 'ninguno'}.`);
    out.push('');
    out.push('| Min | Partida (su minuto) | fps | fotograma p50 / p95 / p99 (ms) | peor fotograma | tareas largas (máx.) | simulación p95 | dibujo p95 | ritmo | memoria (MB) | nodos | naciones vivas | edificios | barcos |');
    out.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    for (const x of rows) {
      out.push(`| ${x.min} | ${x.partida} (${x.minuto ?? '—'}) | ${x.fps} | ${n1(x.p50)} / ${n1(x.p95)} / ${n1(x.p99)} | ${x.peor} ms | ${x.largas} (${x.largasMax} ms) | ${n1(x.sim95)} ms | ${n1(x.dib95)} ms | ${x.ritmo == null ? '—' : `${x.ritmo} %`} | ${n1(x.memoria)} | ${x.nodos} | ${x.vivos ?? '—'} | ${x.edificios ?? '—'} | ${x.barcos ?? '—'} |`);
    }
    out.push('');
  }
  return out.join('\n') + '\n';
}

module.exports = { PROFILES, sample, snapshot, startGame, toMenu, report, pack, unpack };

/** Las medidas, tal cual, para rehacer el informe o compararlo con otra pasada. */
function pack(results, minutes, build) {
  const perfiles = results.map((r) => {
    const perfil = Object.keys(PROFILES).find((k) => PROFILES[k].name === r.prof.name) || r.prof.name;
    return { perfil, filas: r.rows, menus: r.menus, errores: r.errors, ia: !!r.brain, partidas: r.games };
  });
  return { compilacion: build, minutos: minutes, perfiles };
}
function unpack(data) {
  return data.perfiles.map((p) => ({ prof: PROFILES[p.perfil] || { name: p.perfil, budget: 33.3 }, rows: p.filas, menus: p.menus || [], errors: p.errores || [], brain: p.ia !== false, games: p.partidas }));
}

if (require.main === module && FROM) {
  const data = JSON.parse(readFileSync(FROM, 'utf8'));
  const text = report(unpack(data), data.minutos, data.compilacion);
  writeFileSync(OUT, text);
  console.log(text);
} else if (require.main === module) (async () => {
  const which = WHICH === 'todos' ? ['movil', 'pc'] : [WHICH];
  const results = [];
  for (const k of which) {
    if (!PROFILES[k]) throw new Error(`Perfil desconocido: ${k} (movil, pc o todos)`);
    results.push(await run(PROFILES[k], MINUTES));
  }
  const text = report(results, MINUTES);
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, text);
  writeFileSync(OUT.replace(/\.md$/, '') + '.json', JSON.stringify(pack(results, MINUTES, BUILD), null, 1) + '\n');
  console.log(text);
})().catch((e) => {
  console.error('FALLO', e);
  process.exit(1);
});
