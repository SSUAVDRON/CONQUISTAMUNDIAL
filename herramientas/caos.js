// Cuánto caos hay en una partida completa contra la IA: cuántas veces cae cada
// ayuntamiento, en qué acaban las ofensivas, cuántos vecinos y frentes tiene el
// «jugador» (lo lleva la IA difícil) y cuántas bombas caen. Sin pantalla y
// determinista: la misma semilla da siempre lo mismo.
//
//   node herramientas/caos.js                        → semillas 1 a 12
//   node herramientas/caos.js --semillas 1-24 --procesos 3
//   node herramientas/caos.js --src ../otra/src      → mide otra copia del juego (para comparar antes y después)
//   node herramientas/caos.js --json salida.json     → guarda los datos de cada partida
//
// Cada semilla va en su propio proceso.
import { fork } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const AQUI = fileURLToPath(import.meta.url);
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};

const mediana = (xs) => cuantil(xs, 0.5);
function cuantil(xs, q) {
  const a = xs.filter((x) => x != null && Number.isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return null;
  const k = (a.length - 1) * q;
  const lo = Math.floor(k);
  return a[lo] + (a[Math.min(a.length - 1, lo + 1)] - a[lo]) * (k - lo);
}

async function juega(seed, src, maxMin) {
  const de = (f) => import(pathToFileURL(join(src, f)).href);
  const { loadRealMap } = await de('map.js');
  const { Game } = await de('game.js');
  const { DEFAULT_RULES, TICK_MS, CONFIG, colonyCount } = await de('config.js');
  const { BotBrain } = await de('bot.js');
  const { placement } = await de('resumen.js');
  const TPS = 1000 / TICK_MS;
  const { map, countries } = loadRealMap('mundo');
  const g = new Game({ map, seed, rules: { ...DEFAULT_RULES } });
  const h = g.addPlayer('Jugador', [40, 120, 255], true);
  g.human = h;
  g.addBots(90, 'normal', countries);
  g.addColonies(colonyCount(map.landCount, 90));
  g.start();
  const sp = g.recommendSpawn(h);
  g.spawnPlayer(h, sp && sp.tile != null ? sp.tile : sp);
  const cerebro = new BotBrain(g, h, 'dificil');
  g.bots.push(cerebro);
  g.brains.set(h.id, cerebro);

  const nacion = (p) => p && !p.weak;
  // Cuándo se ha perdido cada ayuntamiento
  const caidas = new Map();
  const cae = g._capitalFalls.bind(g);
  g._capitalFalls = (b, de_, a) => {
    if (nacion(g.players[de_])) (caidas.get(de_) || caidas.set(de_, []).get(de_)).push(g.ticks);
    return cae(b, de_, a);
  };
  let bombas = 0;
  const lanza = g._launchMissile.bind(g);
  g._launchMissile = (...a) => {
    bombas++;
    return lanza(...a);
  };
  // Cada ofensiva entre naciones, de principio a fin
  const nace = new Map();
  const ofensivas = [];
  const avanza = g._processAttack.bind(g);
  g._processAttack = (atk) => {
    const T = atk.targetId ? g.players[atk.targetId] : null;
    if (T && !nace.has(atk) && nacion(atk.attacker) && nacion(T)) nace.set(atk, { t: g.ticks, tierra: T.tiles });
    return avanza(atk);
  };
  const acaba = g._endAttack.bind(g);
  g._endAttack = (atk, r) => {
    const b = nace.get(atk);
    if (b && !atk.done) {
      ofensivas.push({ s: (g.ticks - b.t) / TPS, parte: atk.won / Math.max(1, b.tierra), agotada: atk.troops < 1 });
      nace.delete(atk);
    }
    return acaba(atk, r);
  };

  const nb = new Int32Array(8);
  const vecinas = () => {
    const s = new Set();
    for (const t of h.border) {
      const c = map.neighbors(t, nb);
      for (let i = 0; i < c; i++) {
        const o = g.owner[nb[i]];
        if (o && o !== h.id && nacion(g.players[o])) s.add(o);
      }
    }
    return s.size;
  };
  const lider = [];
  const vec = [];
  let recibe = 0;
  const fin = CONFIG.spawnTicks + maxMin * 60 * TPS;
  while (g.phase !== 'ended' && g.ticks < fin) {
    g.tick();
    const tk = g.ticks - CONFIG.spawnTicks;
    if (g.phase === 'spawn' || tk <= 0) continue;
    if (h.alive && tk % TPS === 0) recibe = Math.max(recibe, g.attacks.filter((a) => !a.done && a.targetId === h.id && nacion(a.attacker)).length);
    if (tk % (60 * TPS) === 0) {
      lider.push(+((100 * Math.max(...g.players.map((p) => (p ? p.tiles : 0)))) / map.landCount).toFixed(1));
      vec.push(h.alive ? vecinas() : null);
    }
  }
  const w = g.winner;
  const total = w ? Object.values(w.income).reduce((a, b) => a + b, 0) : 0;
  const nac = g.players.filter(nacion);
  const veces = nac.map((p) => (caidas.get(p.id) || []).length);
  return {
    seed,
    min: +((g.ticks - CONFIG.spawnTicks) / TPS / 60).toFixed(2),
    acaba: g.phase === 'ended',
    gana: w ? (w === h ? 'el jugador' : w.name) : null,
    puesto: placement(g, h).place,
    lider,
    vecinas: vec,
    recibe,
    bombas,
    bombasGana: w ? w.stats.missiles : null,
    caidas: veces.reduce((a, b) => a + b, 0),
    caidasMax: Math.max(...veces),
    caidasMediana: mediana(veces),
    rendidas: nac.filter((p) => p.capitulated).length,
    botin: total ? +(w.income.loot / total).toFixed(3) : null,
    ofensivas: ofensivas.length,
    ofensivaS: mediana(ofensivas.map((o) => o.s)),
    ofensivaParte: mediana(ofensivas.map((o) => o.parte)),
    agotadas: ofensivas.filter((o) => o.agotada).length / Math.max(1, ofensivas.length),
  };
}

if (process.env.CAOS_HIJO) {
  const [seed, src, maxMin] = JSON.parse(process.env.CAOS_HIJO);
  juega(seed, src, maxMin).then((r) => process.send(r, () => process.exit(0)));
} else {
  const seeds = opt('semillas', '1-12')
    .split(',')
    .flatMap((x) => {
      const [a, b] = x.split('-').map(Number);
      return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a];
    });
  const src = resolve(opt('src', join(dirname(AQUI), '..', 'src')));
  const maxMin = Number(opt('min', 25));
  const cola = [...seeds];
  const res = [];
  const uno = () => {
    const seed = cola.shift();
    if (seed === undefined) return null;
    return new Promise((ok, mal) => {
      const hijo = fork(AQUI, [], { env: { ...process.env, CAOS_HIJO: JSON.stringify([seed, src, maxMin]) } });
      hijo.on('message', (r) => {
        res.push(r);
        process.stderr.write(`semilla ${r.seed}: ${r.min} min, gana ${r.gana}\n`);
      });
      hijo.on('exit', (c) => (c ? mal(new Error(`la semilla ${seed} falló`)) : ok()));
    }).then(uno);
  };
  await Promise.all(Array.from({ length: Number(opt('procesos', 3)) }, uno));
  res.sort((a, b) => a.seed - b.seed);
  if (opt('json')) writeFileSync(opt('json'), JSON.stringify(res));
  const m = (f, q = 0.5, d = 2) => {
    const v = cuantil(res.map(f), q);
    return v == null ? '—' : v.toFixed(d);
  };
  console.log(`Partidas: ${res.length} (acaban ${res.filter((r) => r.acaba).length})`);
  console.log(`Duración (min): mediana ${m((r) => r.min)}, la de 9 de cada 10 ${m((r) => r.min, 0.9)}, máxima ${m((r) => r.min, 1)}`);
  console.log(`Líder en los minutos 5, 8 y 10 (% de la tierra): ${[4, 7, 9].map((i) => m((r) => r.lider[i], 0.5, 1)).join(', ')}`);
  console.log(`Puesto del jugador: mediana ${m((r) => r.puesto, 0.5, 0)}; gana ${res.filter((r) => r.gana === 'el jugador').length}`);
  console.log(`Ayuntamientos caídos por partida: ${m((r) => r.caidas, 0.5, 0)}; por nación, mediana ${m((r) => r.caidasMediana, 0.5, 1)} y máximo ${m((r) => r.caidasMax, 1, 0)}; se rinden ${m((r) => r.rendidas, 0.5, 0)}`);
  console.log(`Botín del ganador: ${m((r) => r.botin * 100, 0.5, 0)} % de su oro`);
  console.log(`Bombas por partida: mediana ${m((r) => r.bombas, 0.5, 0)}, máxima ${m((r) => r.bombas, 1, 0)}; del ganador ${m((r) => r.bombasGana, 0.5, 0)}`);
  console.log(`Ofensivas entre naciones: ${m((r) => r.ofensivas, 0.5, 0)} por partida, ${m((r) => r.ofensivaS, 0.5, 1)} s y ${m((r) => r.ofensivaParte * 100)} % de la tierra del rival de mediana; se agotan el ${m((r) => r.agotadas * 100, 0.5, 0)} %`);
  console.log(`Naciones vecinas del jugador en los minutos 5 y 10: ${[4, 9].map((i) => m((r) => r.vecinas[i], 0.5, 0)).join(' y ')}; le atacan a la vez hasta ${m((r) => r.recibe, 0.5, 0)}`);
}
