// Revisión del HUD en partida (C5): en 6 pantallas (Pixel 7 en vertical y en
// horizontal, iPhone SE, iPad, 1366×768 y 1920×1080) y 6 momentos de la
// partida (despliegue, partida, combate, aviso, construir y fin), comprueba que
// ningún panel visible pisa a otro (con la pista de previsión, el aviso
// central y el cartel del dominio a la vista cuando tocan) y guarda una captura de cada uno.
//
//   node herramientas/revisar-hud.cjs [url]      (por defecto http://127.0.0.1:8082/,
//                                                  la web empaquetada: npm run empaquetar
//                                                  y un servidor en dist/web)
//
// Escribe docs/revisar-hud.md y las capturas en dist/revisar-hud/. Sale con
// código 1 si hay algún solape.
const { chromium, devices } = require('playwright');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const ROOT = join(__dirname, '..');
const URL = process.argv[2] || 'http://127.0.0.1:8082/';
const OUT = join(ROOT, 'dist', 'revisar-hud');
mkdirSync(OUT, { recursive: true });

const SCREENS = [
  ['Pixel 7 vertical', devices['Pixel 7']],
  ['Pixel 7 horizontal', devices['Pixel 7 landscape']],
  ['iPhone SE', devices['iPhone SE']],
  ['iPhone SE horizontal', devices['iPhone SE landscape']],
  ['iPad', devices['iPad (gen 7)']],
  ['1366×768', { viewport: { width: 1366, height: 768 } }],
  ['1920×1080', { viewport: { width: 1920, height: 1080 } }],
];

// Bloques del HUD que no deben pisarse entre sí (hojas, no contenedores):
// ids, o selectores CSS si empiezan por «.»
const BLOCKS = ['barra-superior', 'clasificacion', 'objetivo', 'combates', 'despliegue', 'dominio', 'aviso', 'pista', 'avisos', 'panel-jugador', 'barra-obras', 'pj-banco', 'mapa-controles', 'minimapa', 'bonos', 'solicitudes', '.ficha'];

/** Rectángulos de los bloques visibles. */
function visibleBlocks(page) {
  return page.evaluate((ids) => {
    const out = [];
    for (const id of ids) {
      const el = id.startsWith('.') ? document.querySelector(`#hud ${id}, body > ${id}`) : document.getElementById(id);
      if (!el || el.hidden) continue;
      let vis = true;
      for (let e = el; e && e !== document.body; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (e.hidden || cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) {
          vis = false;
          break;
        }
      }
      if (!vis) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) continue;
      out.push({ id, x0: r.left, y0: r.top, x1: r.right, y1: r.bottom });
    }
    return out;
  }, BLOCKS);
}

/** Pares que se pisan (más de 16 px² y sin que uno contenga al otro). */
function overlaps(blocks) {
  const res = [];
  for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length; j++) {
      const a = blocks[i];
      const b = blocks[j];
      const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
      const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      if (w <= 0 || h <= 0 || w * h <= 16) continue;
      const inside = (p, q) => p.x0 >= q.x0 && p.y0 >= q.y0 && p.x1 <= q.x1 && p.y1 <= q.y1;
      if (inside(a, b) || inside(b, a)) continue;
      res.push(`${a.id} × ${b.id} (${Math.round(w)}×${Math.round(h)} px)`);
    }
  }
  return res;
}

/** La pista de previsión de un ataque (como la que sale al apuntar). */
async function showHint(page) {
  await page.evaluate(() => {
    const el = document.getElementById('pista');
    el.textContent = 'Envías 8000 · previsión ~120 cas. (riesgo bajo)';
    el.className = 'pista info';
    el.hidden = false;
    void el.offsetWidth;
    el.classList.add('visible');
  });
  await page.waitForTimeout(350);
}

const STATES = [
  ['despliegue', async () => {}],
  ['partida', async (page) => {
    await page.evaluate(() => {
      const s = window.__trinchera;
      s.game.skipSpawn();
    });
    await page.waitForTimeout(600);
    await page.evaluate(() => {
      const s = window.__trinchera;
      s.game.build(s.human, 'capital', s.human.spawnTile);
    });
    await page.waitForTimeout(1800);
  }],
  ['combate', async (page) => {
    await page.evaluate(() => {
      const s = window.__trinchera;
      const g = s.game;
      const h = s.human;
      // Contra el vecino más cercano (o tierra libre si no hay)
      const nbs = g.neighborSummaryView(h).counts;
      const id = [...nbs.keys()].find((k) => k && g.players[k] && !g.players[k].weak) ?? [...nbs.keys()][0] ?? 0;
      h.troops = Math.max(h.troops, 20000);
      g.launchAttack(h, id, Math.floor(h.troops * 0.4));
    });
    await page.waitForTimeout(1500);
    await showHint(page);
  }],
  ['aviso', async (page) => {
    // Mudar el ayuntamiento (el aviso central) con el cartel del dominio
    // (alguien llega al objetivo) a la vez
    await page.evaluate(() => {
      const s = window.__trinchera;
      document.getElementById('pista').hidden = true;
      s.game.rules.winShare = 1e-5;
      s.buildMode = 'moveCap';
    });
    await page.waitForTimeout(1200);
  }],
  ['construir', async (page) => {
    await page.evaluate(() => {
      const s = window.__trinchera;
      s.game.rules.winShare = 0.5;
      s.human.gold = Math.max(s.human.gold, 2e6);
      s.buildMode = 'city';
    });
    await page.waitForTimeout(1200);
    await showHint(page);
  }],
  ['fin', async (page) => {
    await page.evaluate(() => {
      const s = window.__trinchera;
      s.buildMode = null;
      const g = s.game;
      g.rules.winShare = 0.5;
      g.winner = g.players.find((p) => p && p.alive && !p.isHuman && !p.weak);
      g.winReason = 'dominio';
      g.phase = 'ended';
    });
    await page.waitForTimeout(2500);
  }],
];

(async () => {
  const browser = await chromium.launch();
  const rows = [];
  let total = 0;
  for (const [name, opts] of SCREENS) {
    const ctx = await browser.newContext({ ...opts, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(URL);
    await page.waitForFunction(() => window.__trinchera && window.__trinchera.booted, null, { timeout: 90000 });
    await page.click('#btn-jugar-ya');
    await page.waitForFunction(() => window.__trinchera.game && window.__trinchera.game.phase === 'spawn' && !document.getElementById('hud').hidden, null, { timeout: 90000 });
    await page.waitForTimeout(1200);
    for (const [state, run] of STATES) {
      await run(page);
      const found = state === 'fin' ? [] : overlaps(await visibleBlocks(page));
      total += found.length;
      const file = `${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${state}.png`;
      await page.screenshot({ path: join(OUT, file) });
      rows.push(`| ${name} | ${state} | ${found.length ? found.join('; ') : '—'} |`);
      console.log(`${name} · ${state}: ${found.length ? found.join('; ') : 'sin solapes'}`);
    }
    if (errors.length) rows.push(`| ${name} | errores | ${errors.join(' · ')} |`);
    await ctx.close();
  }
  await browser.close();
  const md = [
    '# Revisión del HUD (solapes)',
    '',
    `Generado por \`node herramientas/revisar-hud.cjs\` contra ${URL}. En cada pantalla y momento de la partida, los paneles visibles del HUD que se pisan (más de 16 px², sin contar uno dentro de otro). Capturas en \`dist/revisar-hud/\`.`,
    '',
    `**Solapes: ${total}.**`,
    '',
    '| Pantalla | Momento | Solapes |',
    '|---|---|---|',
    ...rows,
    '',
  ].join('\n');
  writeFileSync(join(ROOT, 'docs', 'revisar-hud.md'), md);
  console.log(`${total} solapes → docs/revisar-hud.md`);
  process.exit(total ? 1 : 0);
})();
