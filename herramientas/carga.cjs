// Cuánto se tarda en llegar a jugar (plan de lanzamiento, fase 1): la portada y
// la partida rápida, en ordenador y en un móvil simulado (procesador 4 veces
// más lento y red 4G), sobre la web empaquetada. Con --perfil, en qué se va el
// tiempo del hilo principal entre pulsar «Jugar» y poder elegir sitio.
//
//   npm run empaquetar && node herramientas/carga.cjs [url] [--pc|--movil] [--perfil] [--ya]
//
// --ya: pulsa «Jugar» en cuanto sale la portada (si no, 2,5 s después, lo que
// tarda alguien en mirarla). La red simulada solo se aplica con una url: en
// local no diría nada. El navegador solo sabe frenar el hilo principal: al
// trabajador en segundo plano (src/taller-fondo.js) se le hace esperar, tras
// cada trocito de trabajo, lo que habría tardado de más en ese procesador.
const http = require('node:http');
const { readFile } = require('node:fs/promises');
const { join, extname } = require('node:path');
const { gzipSync } = require('node:zlib');
const pw = (() => {
  try {
    return require('playwright');
  } catch {
    return require('/opt/node22/lib/node_modules/playwright');
  }
})();

const WEB = join(__dirname, '..', 'dist', 'web');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
/**
 * Sin sonido hasta el primer toque, como un navegador de verdad en la primera
 * visita: el de las pruebas deja sonar siempre, y preparar los sonidos contaría
 * como parte del arranque.
 */
function sinSonido() {
  let tocado = false;
  addEventListener('pointerdown', () => (tocado = true), { capture: true, once: true });
  const P = AudioContext.prototype;
  const estado = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'state');
  Object.defineProperty(P, 'state', { configurable: true, get() { return tocado ? estado.get.call(this) : 'suspended'; } });
  const { resume } = P;
  P.resume = function () { return tocado ? resume.call(this) : new Promise(() => {}); };
}
const EQUIPOS = {
  pc: { cpu: 1, ctx: { viewport: { width: 1440, height: 860 } } },
  movil: { cpu: 4, red: { latency: 60, downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 }, ctx: { ...pw.devices['Pixel 7'] } },
};

function sirve() {
  const cache = new Map();
  const s = http.createServer(async (req, res) => {
    const f = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html');
    try {
      if (f.includes('..')) throw new Error('no');
      if (!cache.has(f)) cache.set(f, gzipSync(await readFile(join(WEB, f))));
      res.writeHead(200, { 'content-type': TIPOS[extname(f)] || 'application/octet-stream', 'content-encoding': 'gzip', 'cache-control': 'no-store' });
      res.end(cache.get(f));
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(s)));
}

/** Milisegundos de cada función (lo suyo, sin lo que llama) de un perfil de V8. */
function reparto(perfil) {
  const nodos = new Map(perfil.nodes.map((n) => [n.id, n.callFrame]));
  const suyo = {};
  perfil.samples.forEach((id, i) => {
    const f = nodos.get(id);
    const k = f.functionName || `(anónima ${f.lineNumber}:${f.columnNumber})`;
    suyo[k] = (suyo[k] || 0) + perfil.timeDeltas[i] / 1000;
  });
  return Object.entries(suyo).filter(([k]) => k !== '(idle)').sort((a, b) => b[1] - a[1]);
}

async function mide(equipo, url, { perfil, ya, local }) {
  const P = EQUIPOS[equipo];
  const b = await pw.chromium.launch({ args: ['--enable-precise-memory-info'] });
  try {
    const ctx = await b.newContext({ ...P.ctx, serviceWorkers: 'block' });
    if (local) await ctx.route((u) => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname) && !/^(data|blob):/.test(u.protocol), (r) => r.abort());
    if (P.cpu > 1) {
      await ctx.route(/\/taller-[0-9a-f]+\.js$/, async (r) => {
        const res = await r.fetch();
        const antes = await res.text();
        const lento = antes.replace('trabaja(encargo, enviar);', `let fin = performance.now();
          trabaja(encargo, enviar, () => {
            const hasta = performance.now() + (performance.now() - fin) * ${P.cpu - 1};
            while (performance.now() < hasta);
            return (fin = performance.now());
          });`);
        if (lento === antes) throw new Error('carga.cjs: no se ha podido frenar al trabajador (¿ha cambiado taller-fondo.js?)');
        await r.fulfill({ response: res, body: lento });
      });
    }
    await ctx.addInitScript(sinSonido);
    await ctx.addInitScript(() => {
      const mira = () => {
        if (document.getElementById('arranque')?.classList.contains('abriendo')) window.__abre = performance.now();
        else requestAnimationFrame(mira);
      };
      requestAnimationFrame(mira);
    });
    const p = await ctx.newPage();
    const fallos = [];
    p.on('pageerror', (e) => fallos.push(e.message));
    const c = await ctx.newCDPSession(p);
    if (P.red && !local) {
      await c.send('Network.enable');
      await c.send('Network.emulateNetworkConditions', { offline: false, ...P.red });
    }
    if (P.cpu > 1) await c.send('Emulation.setCPUThrottlingRate', { rate: P.cpu });
    const t0 = Date.now();
    await p.goto(url, { waitUntil: 'commit', timeout: 100000 });
    await p.waitForFunction(() => window.__trinchera?.booted, null, { timeout: 100000, polling: 50 });
    const portada = Date.now() - t0;
    // (el menú ya se ve y se puede tocar mientras se abren las puertas)
    const abre = portada - (await p.evaluate(() => performance.now() - window.__abre));
    if (!ya) await p.waitForTimeout(2500);
    // Lo que se queda parado el hilo principal (la carga sin moverse) mientras se espera
    await p.evaluate(() => {
      window.__parones = [];
      let antes = performance.now();
      const mira = () => {
        const t = performance.now();
        if (t - antes > 100) window.__parones.push(Math.round(t - antes));
        antes = t;
        if (!window.__listo) setTimeout(mira, 0);
      };
      mira();
    });
    if (perfil) {
      await c.send('Profiler.enable');
      await c.send('Profiler.setSamplingInterval', { interval: 1000 });
      await c.send('Profiler.start');
    }
    const t1 = Date.now();
    await p.evaluate(() => document.getElementById('btn-jugar-ya').click());
    await p.waitForFunction(() => window.__trinchera.game && !window.__trinchera.loading && !window.__trinchera.demo && document.getElementById('carga').classList.contains('saliendo'), null, { timeout: 150000, polling: 50 });
    const jugar = Date.now() - t1;
    const { parones, mb, marcas } = await p.evaluate(() => {
      window.__listo = true;
      const marcas = performance.getEntriesByType('mark').filter((m) => m.name.startsWith('taller:')).map((m) => `${m.name.slice(7)} ${(m.startTime / 1000).toFixed(1)}`);
      return { parones: window.__parones.sort((a, b) => b - a), marcas: marcas.join(', '), mb: Math.round((performance.memory?.usedJSHeapSize || 0) / 1048576) };
    });
    // (lo que ocupa de verdad: sin lo que el navegador tiene pendiente de limpiar)
    if (!perfil) await c.send('HeapProfiler.collectGarbage');
    const limpia = await p.evaluate(() => Math.round((performance.memory?.usedJSHeapSize || 0) / 1048576));
    console.log(`${equipo.padEnd(6)} portada ${(portada / 1000).toFixed(1)} s (se ve a los ${(abre / 1000).toFixed(1)}) · jugar ${(jugar / 1000).toFixed(1)} s · parones de más de 0,1 s: ${parones.length} (el mayor, ${((parones[0] || 0) / 1000).toFixed(1)} s; en total, ${(parones.reduce((a, x) => a + x, 0) / 1000).toFixed(1)} s) · trabajador (s desde que se abre la página): ${marcas || 'no ha hecho falta'} · memoria de JS ${limpia} MB (${mb} antes de limpiar)${fallos.length ? ` · FALLOS: ${fallos.join(' | ')}` : ''}`);
    if (perfil) {
      const { profile } = await c.send('Profiler.stop');
      for (const [k, ms] of reparto(profile).slice(0, 28)) console.log(`${ms.toFixed(0).padStart(8)} ms  ${k}`);
    }
  } finally {
    await b.close();
  }
}

(async () => {
  const args = process.argv.slice(2);
  const pedida = args.find((a) => /^https?:/.test(a));
  const s = pedida ? null : await sirve();
  const url = pedida || `http://127.0.0.1:${s.address().port}/`;
  const op = { perfil: args.includes('--perfil'), ya: args.includes('--ya'), local: !pedida };
  const equipos = args.includes('--pc') ? ['pc'] : args.includes('--movil') ? ['movil'] : ['pc', 'movil'];
  for (const e of equipos) await mide(e, url, op); // de uno en uno: a la vez se estorban
  s?.close();
})().catch((e) => {
  console.error('FALLO', e.message.slice(0, 400));
  process.exit(1);
});
