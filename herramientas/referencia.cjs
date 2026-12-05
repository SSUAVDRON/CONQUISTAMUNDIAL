// Medida de referencia, reproducible: siempre la misma partida.
//
//   node herramientas/referencia.cjs [url]   → escribe docs/rendimiento-referencia.md
//
// El perfilado (perfilado.cjs) mide una partida al azar y con el reloj de la
// máquina, así que dos pasadas no se pueden comparar al milisegundo. Aquí la
// partida es siempre la misma (?semilla=7, salida recomendada, sin tocar
// nada) y se mide en dos turnos fijos, el 300 y el 6000:
//
//  - Simulación: lo que tardan los 100 turnos siguientes, uno a uno.
//  - Dibujo: con la simulación parada (el mismo estado en cada fotograma),
//    lo que tarda Renderer.draw viendo el mapa entero y de cerca.
//
// En el ordenador y en un móvil con la CPU 4 veces más lenta. Solo cuenta el
// tiempo de JavaScript: lo que tarda luego el navegador en llevar el lienzo a
// la pantalla depende de la gráfica, y aquí no la hay.
// Necesita Playwright con Chromium y el juego servido (por defecto
// http://127.0.0.1:8093/, `node servidor.js 8093`).
const { chromium, devices } = require('playwright');
const { writeFileSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { execSync } = require('node:child_process');

const BASE = process.argv[2] || 'http://127.0.0.1:8093/';
const SEMILLA = 7;
const URL = `${BASE}${BASE.includes('?') ? '&' : '?'}nocloud=1&semilla=${SEMILLA}`;
const ROOT = join(__dirname, '..');
let BUILD = 'desconocida';
try {
  BUILD = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim();
} catch {
  /* sin git */
}

/** En la página: adelanta hasta el turno `hasta` y mide simulación y dibujo. */
async function medir(page, hasta) {
  return page.evaluate(async (hasta) => {
    const T = window.__trinchera;
    const g = T.game;
    T.holdSim = true; // la partida solo avanza a mano
    while (g.ticks < hasta && g.phase === 'playing') g.tick();
    // (si el jugador ya cayó, fuera la pantalla de derrota: tapa el mapa)
    const seguir = document.getElementById('fin-seguir');
    if (!document.getElementById('fin').hidden) seguir?.click();
    const pct = (a, q) => {
      if (!a.length) return 0;
      const s = [...a].sort((x, y) => x - y);
      return +s[Math.min(s.length - 1, Math.floor(s.length * q))].toFixed(2);
    };
    // Simulación: 100 turnos, uno a uno
    const sim = [];
    for (let i = 0; i < 100 && g.phase === 'playing'; i++) {
      const t0 = performance.now();
      g.tick();
      sim.push(performance.now() - t0);
    }
    // Dibujo: con la partida parada, 4 s en cada vista
    const cam = T.renderer.camera;
    const map = g.map;
    const draws = [];
    const orig = T.renderer.draw;
    T.renderer.draw = function (...a) {
      const t0 = performance.now();
      const r = orig.apply(this, a);
      draws.push(performance.now() - t0);
      return r;
    };
    const vista = async (zoom) => {
      cam.touched = true;
      cam.flyTo(map.width / 2, map.height / 2, zoom, 1);
      await new Promise((r) => setTimeout(r, 700));
      draws.length = 0;
      await new Promise((r) => setTimeout(r, 4000));
      return { p50: pct(draws, 0.5), p95: pct(draws, 0.95), n: draws.length };
    };
    const entero = await vista(Math.min(cam.viewW / map.width, cam.viewH / map.height) * 0.95);
    const cerca = await vista(cam.viewW / 320);
    T.renderer.draw = orig;
    let vivos = 0;
    for (const p of g.players) if (p && p.alive) vivos++;
    const edificios = g.buildings.length;
    return {
      turno: g.ticks,
      fase: g.phase,
      vivos,
      edificios,
      sim50: pct(sim, 0.5),
      sim95: pct(sim, 0.95),
      simMax: pct(sim, 1),
      entero,
      cerca,
      memoria: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
    };
  }, hasta);
}

async function run(name, ctxOpts, throttle) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  await page.goto(URL);
  await page.waitForFunction(() => window.__trinchera && window.__trinchera.booted, null, { timeout: 180000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    window.__trinchera.profile.tutorial = true;
    document.querySelector('#btn-jugar-ya').click();
  });
  await page.waitForFunction(() => window.__trinchera.game && !window.__trinchera.demo && window.__trinchera.human && !window.__trinchera.loading, null, { timeout: 180000 });
  await page.waitForTimeout(800);
  // La salida recomendada (la misma con la misma semilla)
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /elegir por m[ií]/i.test(x.textContent) && x.offsetParent !== null);
    b?.click();
  });
  await page.waitForFunction(() => window.__trinchera.human.spawned, null, { timeout: 30000 });
  // Hasta que empiece la conquista, a mano (no depende del reloj)
  const semilla = await page.evaluate(() => {
    const T = window.__trinchera;
    T.holdSim = true;
    while (T.game.phase === 'spawn') T.game.tick();
    return T.game.seed >>> 0;
  });
  if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  const pronto = await medir(page, 300);
  const tarde = await medir(page, 6000);
  await browser.close();
  return { name, semilla, pronto, tarde, errors };
}

(async () => {
  const results = [];
  results.push(await run('Ordenador (1440×860)', { viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1 }, 1));
  results.push(await run('Móvil (Pixel 7, CPU ×4 más lenta)', { ...devices['Pixel 7'] }, 4));
  const out = [];
  out.push('# Rendimiento: medida de referencia');
  out.push('');
  out.push(`Generado por \`node herramientas/referencia.cjs\` · compilación \`${BUILD}\` · partida rápida con la semilla ${SEMILLA}, salida recomendada y sin tocar nada. Chromium sin interfaz en la máquina de desarrollo (sin gráfica): vale para comparar una compilación con otra, no como medida de un equipo real.`);
  out.push('');
  out.push('Simulación: milisegundos por turno en los 100 turnos siguientes al indicado. Dibujo: milisegundos de `Renderer.draw` por fotograma con la partida parada (solo JavaScript; lo que tarda el navegador en llevar el lienzo a la pantalla no entra).');
  out.push('');
  for (const r of results) {
    out.push(`## ${r.name}`);
    out.push('');
    if (r.errors.length) out.push(`Errores en la página: ${r.errors.slice(0, 3).join(' · ')}`, '');
    out.push('| Momento | naciones vivas | edificios | simulación p50 / p95 / máx. (ms) | dibujo, mapa entero p50 / p95 (ms) | dibujo, de cerca p50 / p95 (ms) | memoria (MB) |');
    out.push('|---|---|---|---|---|---|---|');
    for (const [k, label] of [['pronto', 'Turno 300 (medio minuto)'], ['tarde', 'Turno 6000 (minuto 10)']]) {
      const s = r[k];
      out.push(`| ${label}${s.fase !== 'playing' ? ` · ${s.fase} en el turno ${s.turno}` : ''} | ${s.vivos} | ${s.edificios} | ${s.sim50} / ${s.sim95} / ${s.simMax} | ${s.entero.p50} / ${s.entero.p95} | ${s.cerca.p50} / ${s.cerca.p95} | ${s.memoria ?? '—'} |`);
    }
    out.push('');
  }
  mkdirSync(join(ROOT, 'docs'), { recursive: true });
  writeFileSync(join(ROOT, 'docs', 'rendimiento-referencia.md'), out.join('\n') + '\n');
  console.log(out.join('\n'));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
