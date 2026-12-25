// Mide cada efecto de sonido en un navegador de verdad y calcula su volumen en
// la mezcla (tabla MEZCLA de src/sonido.js).
//
//   node herramientas/sonidos.cjs            → tabla: volumen, pico, cuánto tarda en oírse, duración
//   node herramientas/sonidos.cjs --ajusta   → además reescribe MEZCLA para que cada uno quede en su sitio
//
// El volumen es el percibido (ventana de 100 ms, con los graves profundos
// quitados y los agudos realzados). De referencia: con los volúmenes de
// fábrica, la música del menú ronda los −28 dB y la de guerra los −24, y los
// efectos salen 1 dB por debajo de lo que pone aquí.
const fs = require('fs');
const http = require('http');
const path = require('path');
const RAIZ = path.join(__dirname, '..');

/** A qué volumen (dB) tiene que quedar cada grupo. Lo que no esté, en −19. */
const GRUPOS = [
  // Los grandes momentos: por encima de todo, sin reventar el altavoz
  [-11.5, 'victory defeat apertura rango presentacion conquer portonAbre portonCierra parte start guerra'],
  [-13, 'nivel nivelSube cofreRaro betray descenso conquerColony alliance logro boomGrande land despliegue fall listo'],
  // Avisos de la partida
  [-15.5, 'alert defensa tregua campana retirada capture ataque boom elegir cofreAbre cofreCae compra equipar sink carga'],
  [-18, 'reclamar monedas coins chime ding cannon missile intercept built campanaPuerto yunque piedra mecanismo misionHecha cuenta tick error cancelar bloqueado portonCerrojo cofreCarga'],
  // Lo que suena a cada momento: se oye, pero no cansa
  [-20.5, 'click build boat expandir interruptorOn interruptorOff pagina abrir cerrar'],
  [-24, 'coin plSube plBaja'],
  [-37, 'hover'],
];
const OBJETIVO = Object.fromEntries(GRUPOS.flatMap(([db, ns]) => ns.split(' ').map((n) => [n, db])));

const tipos = { '.html': 'text/html', '.js': 'text/javascript' };
const srv = http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  if (u === '/') return r.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>x</title>');
  fs.readFile(path.join(RAIZ, path.normalize(u)), (e, b) => (e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': tipos[path.extname(u)] || 'application/octet-stream' }).end(b)));
});

/** Dentro de la página: sintetiza cada efecto y lo mide. */
async function medir() {
  const { Sound, SFX } = await import('/src/sonido.js');
  const S = new Sound();
  S._ensure();
  const sr = S.ctx.sampleRate;
  const out = [];
  for (const n of Object.keys(SFX)) {
    const k = await S._render(n);
    if (!k) {
      out.push({ n, mudo: true });
      continue;
    }
    const d = k.buf.getChannelData(0);
    let pico = 0;
    for (const x of d) pico = Math.max(pico, Math.abs(x));
    const off = new OfflineAudioContext(1, d.length + sr / 10, sr);
    const src = off.createBufferSource();
    src.buffer = k.buf;
    const hp = off.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 90;
    const hs = off.createBiquadFilter();
    hs.type = 'highshelf';
    hs.frequency.value = 1700;
    hs.gain.value = 4;
    src.connect(hp).connect(hs).connect(off.destination);
    src.start();
    const w = (await off.startRendering()).getChannelData(0);
    const L = Math.round(sr * 0.1);
    const ven = [];
    for (let i = 0; i < w.length; i += L >> 2) {
      let e = 0;
      for (let j = i, f = Math.min(w.length, i + L); j < f; j++) e += w[j] * w[j];
      ven.push(Math.sqrt(e / L));
    }
    const mx = Math.max(...ven);
    out.push({ n, db: 20 * Math.log10(mx), pico, oye: (d.findIndex((x) => Math.abs(x) > pico * 0.25) / sr) * 1000, dur: ven.findLastIndex((e) => e > mx * 0.03) * 0.025 + 0.1 });
  }
  return out;
}

srv.listen(0, '127.0.0.1', async () => {
  let pw;
  try {
    pw = require('playwright');
  } catch {
    pw = require('/opt/node22/lib/node_modules/playwright');
  }
  const nav = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await nav.newPage();
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  const r = await p.evaluate(medir);
  await nav.close();
  srv.close();
  const tabla = {};
  for (const x of r.sort((a, b) => b.db - a.db)) {
    if (x.mudo) {
      console.log(`${x.n.padEnd(16)} NO SUENA`);
      process.exitCode = 1;
      continue;
    }
    const meta = OBJETIVO[x.n] ?? -19;
    // (sin que el pico pase de 1: el recorte final lo afearía)
    tabla[x.n] = +Math.min(10 ** ((meta - x.db) / 20), 1 / x.pico).toFixed(2);
    console.log(`${x.n.padEnd(16)} ${x.db.toFixed(1).padStart(6)} dB  → ${(x.db + 20 * Math.log10(tabla[x.n])).toFixed(1).padStart(6)}  (×${tabla[x.n]})  pico ${x.pico.toFixed(2)}  se oye a los ${Math.round(x.oye)} ms  dura ${x.dur.toFixed(2)} s`);
  }
  if (!process.argv.includes('--ajusta')) return;
  const f = path.join(RAIZ, 'src', 'sonido.js');
  const s = fs.readFileSync(f, 'utf8');
  const filas = [];
  for (const [n, v] of Object.entries(tabla).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const t = `${n}: ${v},`;
    if (!filas.length || filas[filas.length - 1].length + t.length > 150) filas.push(`  ${t}`);
    else filas[filas.length - 1] += ` ${t}`;
  }
  const re = /export const MEZCLA = \{[^}]*\};/;
  if (!re.test(s)) throw new Error('no encuentro la tabla MEZCLA en src/sonido.js');
  fs.writeFileSync(f, s.replace(re, `export const MEZCLA = {\n${filas.join('\n')}\n};`));
  console.log('\nTabla MEZCLA actualizada en src/sonido.js');
});
