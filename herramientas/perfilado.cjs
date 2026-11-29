// Perfilado de rendimiento en el navegador (plan de pulido P1-04).
//
//   node herramientas/perfilado.cjs [url]   → escribe docs/rendimiento-perfil.md
//
// Necesita Playwright con Chromium (en el entorno de desarrollo ya está) y el
// juego servido (por defecto http://127.0.0.1:8081/, `python3 -m http.server`).
// Mide, en el ordenador (1440×860) y en un móvil (Pixel 7 con la CPU 4 veces
// más lenta): la portada al cargar (LCP, CLS) y 10 s en reposo; los primeros
// segundos de una partida rápida; y una partida avanzada (10 minutos de
// simulación adelantados). En cada tramo: tiempo por fotograma p50/p95/p99,
// tareas largas (>50 ms), tiempo de simulación y de dibujo y memoria.
// Son mediciones de esta máquina, no de dispositivos reales: sirven para
// comparar antes y después.
const { chromium, devices } = require('playwright');
const { writeFileSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { execSync } = require('node:child_process');

const URL = process.argv[2] || 'http://127.0.0.1:8081/?nocloud=1';
const ROOT = join(__dirname, '..');
let BUILD = 'desconocida';
try {
  BUILD = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim();
} catch {
  /* sin git */
}

/** Mide `ms` milisegundos: fotogramas, tareas largas, turnos y memoria. */
async function sample(page, ms) {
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
    // Simulación (trozos de turno por fotograma) y dibujo: se envuelven mientras dura la muestra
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
    const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
    return {
      fotogramas: frames.length,
      fps: Math.round((frames.length / ms) * 1000),
      p50: +q(frames, 0.5).toFixed(1),
      p95: +q(frames, 0.95).toFixed(1),
      p99: +q(frames, 0.99).toFixed(1),
      largas: long.length,
      largasMax: Math.round(Math.max(0, ...long)),
      sim50: +q(sims, 0.5).toFixed(2),
      sim95: +q(sims, 0.95).toFixed(2),
      dib50: +q(draws, 0.5).toFixed(2),
      dib95: +q(draws, 0.95).toFixed(2),
      memoria: mem,
      jugadores: g ? g.players.filter((p) => p && p.alive).length : null,
      edificios: g ? g.buildings.length : null,
    };
  }, ms);
}

async function run(name, ctxOpts, throttle) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  // LCP y CLS de la portada
  await page.addInitScript(() => {
    window.__vitals = { lcp: 0, cls: 0 };
    try {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) window.__vitals.lcp = e.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) if (!e.hadRecentInput) window.__vitals.cls += e.value;
      }).observe({ type: 'layout-shift', buffered: true });
    } catch {
      /* navegador sin estas métricas */
    }
  });
  const t0 = Date.now();
  await page.goto(URL);
  await page.waitForFunction(() => window.__trinchera && window.__trinchera.booted, null, { timeout: 180000 });
  const boot = Date.now() - t0;
  await page.waitForTimeout(1500);
  const vitals = await page.evaluate(() => ({ lcp: Math.round(window.__vitals.lcp), cls: +window.__vitals.cls.toFixed(3) }));
  // Respuesta a un toque en el menú (aproximación a INP: del clic al siguiente fotograma pintado)
  const inp = await page.evaluate(async () => {
    const b = document.querySelector('.ini-pestanas [data-vista="perfil"], .ini-pestanas button:nth-child(3)');
    if (!b) return null;
    const t = performance.now();
    b.click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const d = performance.now() - t;
    document.querySelector('.ini-pestanas button')?.click();
    return Math.round(d);
  });
  await page.waitForTimeout(800);
  const portada = await sample(page, 10000);
  // Partida rápida: los primeros segundos
  await page.evaluate(() => {
    window.__trinchera.profile.tutorial = true;
    document.querySelector('#btn-jugar-ya').click();
  });
  await page.waitForFunction(() => window.__trinchera.game && !window.__trinchera.demo && window.__trinchera.human, null, { timeout: 180000 });
  await page.waitForTimeout(800);
  const vp = page.viewportSize();
  await page.mouse.click(vp.width / 2, vp.height / 2);
  await page.waitForFunction(() => window.__trinchera.game.phase === 'playing', null, { timeout: 90000 });
  await page.waitForTimeout(1000);
  const inicio = await sample(page, 15000);
  // Partida avanzada: 10 minutos de simulación adelantados de golpe
  await page.evaluate(() => {
    const g = window.__trinchera.game;
    for (let i = 0; i < 6000 && g.phase === 'playing'; i++) g.tick();
  });
  await page.waitForTimeout(1500);
  const avanzada = await sample(page, 15000);
  await browser.close();
  return { name, boot, vitals, inp, portada, inicio, avanzada, errors };
}

(async () => {
  const results = [];
  results.push(await run('Ordenador (1440×860)', { viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1 }, 1));
  results.push(await run('Móvil (Pixel 7, CPU ×4 más lenta)', { ...devices['Pixel 7'] }, 4));
  const out = [];
  out.push('# Rendimiento: perfilado en el navegador');
  out.push('');
  out.push(`Generado por \`node herramientas/perfilado.cjs\` · compilación \`${BUILD}\` · Chromium sin interfaz en la máquina de desarrollo (sin GPU real). Sirve para comparar antes y después, no como medida de dispositivos reales.`);
  out.push('');
  out.push('Metas internas del plan (no son mediciones): p95 del fotograma ≤ 16,7 ms en el ordenador y ≤ 33,3 ms en el perfil móvil de 30 fps; en la web, LCP ≤ 2,5 s y CLS ≤ 0,1.');
  out.push('');
  for (const r of results) {
    out.push(`## ${r.name}`);
    out.push('');
    out.push(`Arranque hasta el menú: ${(r.boot / 1000).toFixed(1)} s · LCP ${(r.vitals.lcp / 1000).toFixed(2)} s · CLS ${r.vitals.cls} · respuesta a un toque en el menú ≈ ${r.inp ?? '—'} ms${r.errors.length ? ` · errores: ${r.errors.join('; ')}` : ' · sin errores'}`);
    out.push('');
    out.push('| Tramo | fps | fotograma p50 / p95 / p99 (ms) | tareas largas (máx.) | simulación por llamada p50 / p95 (ms) | dibujo por fotograma p50 / p95 (ms) | memoria (MB) | naciones vivas | edificios |');
    out.push('|---|---|---|---|---|---|---|---|---|');
    for (const [k, label] of [['portada', 'Portada (10 s)'], ['inicio', 'Partida: primeros segundos (15 s)'], ['avanzada', 'Partida avanzada, minuto ~10 (15 s)']]) {
      const s = r[k];
      out.push(`| ${label} | ${s.fps} | ${s.p50} / ${s.p95} / ${s.p99} | ${s.largas} (${s.largasMax} ms) | ${s.sim50} / ${s.sim95} | ${s.dib50} / ${s.dib95} | ${s.memoria ?? '—'} | ${s.jugadores ?? '—'} | ${s.edificios ?? '—'} |`);
    }
    out.push('');
  }
  mkdirSync(join(ROOT, 'docs'), { recursive: true });
  writeFileSync(join(ROOT, 'docs', 'rendimiento-perfil.md'), out.join('\n') + '\n');
  console.log(out.join('\n'));
})();
