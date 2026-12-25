// Reto diario (documento de gameplay, 07): la partida de cada día, la marca y la racha.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_MAPS, DAILY_TZ, applyDaily, betterDaily, cleanDaily, cleanKey, dailyChallenge, dailyDate, dailyKey, dailyRecord, dailyResultText, dailyShareText, dailySummary, dayIndex, liveStreak, previousKey, todayBest } from '../src/reto-diario.js';
import { DEFAULT_RULES, MAP_IDS, cleanRules } from '../src/config.js';
import { encodeChallenge, parseChallenge } from '../src/reto.js';

test('día: cambia a medianoche de la península, igual para todos', () => {
  // 5 de diciembre de 2026, 22:59 UTC = 23:59 en Madrid (invierno, UTC+1)
  assert.equal(dailyKey(Date.UTC(2026, 11, 5, 22, 59)), '2026-12-05');
  assert.equal(dailyKey(Date.UTC(2026, 11, 5, 23, 0)), '2026-12-06');
  // Verano (UTC+2): las 22:00 UTC ya son el día siguiente
  assert.equal(dailyKey(Date.UTC(2026, 6, 10, 21, 59)), '2026-07-10');
  assert.equal(dailyKey(Date.UTC(2026, 6, 10, 22, 0)), '2026-07-11');
  assert.equal(previousKey('2026-03-01'), '2026-02-28');
  assert.equal(previousKey('2028-03-01'), '2028-02-29');
  assert.equal(previousKey('2027-01-01'), '2026-12-31');
  assert.equal(dayIndex('2026-12-06') - dayIndex('2026-12-05'), 1);
  assert.equal(dailyDate('2026-12-05'), '5 de diciembre');
});

test('día: una fecha rara no vale', () => {
  for (const bad of ['', null, '2026-13-01', '2026-02-30', '26-12-05', '2026-12-5', '<b>', '1999-01-01', {}]) assert.equal(cleanKey(bad), '', String(bad));
  assert.equal(cleanKey('2026-12-05'), '2026-12-05');
  assert.equal(dailyChallenge('ayer'), null);
  assert.equal(previousKey('x'), '');
});

test('reto del día: el mismo para todos y distinto de un día a otro', () => {
  const a = dailyChallenge('2026-12-05');
  const b = dailyChallenge('2026-12-05');
  assert.deepEqual(a, b);
  assert.equal(a.title, 'Reto diario · 5 de diciembre');
  assert.ok(MAP_IDS.includes(a.mapSize));
  assert.ok(Number.isInteger(a.seed) && a.seed >= 0 && a.seed <= 0xffffffff);
  assert.equal(a.rules.profile, 'clasico');
  assert.deepEqual(cleanRules(a.rules), cleanRules({ ...a.rules }), 'reglas válidas');
  const c = dailyChallenge('2026-12-06');
  assert.notEqual(a.seed, c.seed);
  assert.match(dailySummary(a), new RegExp(`^${a.mapName} · ${a.bots} naciones · IA `));
});

test('reto del día: los mapas no se repiten hasta pasar por todos; difícil solo el fin de semana', () => {
  // Una vuelta entera de mapas, desde un día múltiplo del número de mapas
  const n = DAILY_MAPS.length;
  const start = Math.ceil(dayIndex('2026-12-01') / n) * n;
  const key = (i) => new Date(i * 86400000).toISOString().slice(0, 10);
  const maps = new Set();
  for (let i = start; i < start + n; i++) maps.add(dailyChallenge(key(i)).mapSize);
  assert.equal(maps.size, n);
  let variants = 0;
  const ids = new Set();
  for (let i = start; i < start + 120; i++) {
    const ch = dailyChallenge(key(i));
    const dow = new Date(i * 86400000).getUTCDay(); // 0 = domingo, 6 = sábado
    assert.equal(ch.difficulty, dow === 0 || dow === 6 ? 'dificil' : 'normal', key(i));
    assert.equal(ch.bots, DAILY_MAPS.find((m) => m[0] === ch.mapSize)[1]);
    if (ch.variant) {
      variants++;
      ids.add(ch.variant.id);
    } else assert.deepEqual(ch.rules, { ...DEFAULT_RULES, profile: 'clasico' });
  }
  assert.ok(variants > 35 && variants < 85, `añadidos en ${variants} de 120 días`);
  assert.ok(ids.size >= 5, 'salen añadidos variados');
});

test('reto del día: ningún añadido da más peso a las bombas ni alarga la partida', () => {
  for (let i = 0; i < 400; i++) {
    const ch = dailyChallenge(new Date((20800 + i) * 86400000).toISOString().slice(0, 10));
    // Los añadidos son los de las partidas públicas: el único que sube los
    // ingresos de oro quita las bombas, y el único límite de tiempo acorta
    if (ch.rules.goldMult > 1) assert.equal(ch.rules.missiles, false, ch.key);
    assert.ok(ch.rules.priceMult === 1 && ch.rules.goldMult >= 1);
    assert.ok(ch.rules.timeLimitMin === 0 || ch.rules.timeLimitMin === 10);
    assert.equal(ch.rules.winShare, DEFAULT_RULES.winShare);
  }
});

test('marca: ganar > no ganar; entre victorias la más rápida; entre derrotas, más territorio', () => {
  const win = dailyRecord({ won: true, seconds: 700, maxShare: 0.52, place: 1, of: 91 });
  const fast = dailyRecord({ won: true, seconds: 640, maxShare: 0.5, place: 1, of: 91 });
  const lose = dailyRecord({ won: false, seconds: 300, maxShare: 0.2, place: 9, of: 91 });
  const lose2 = dailyRecord({ won: false, seconds: 900, maxShare: 0.31, place: 3, of: 91 });
  assert.deepEqual(win, { g: 1, s: 700, p: 520, t: 1, o: 91 });
  assert.ok(betterDaily(win, lose) && !betterDaily(lose, win));
  assert.ok(betterDaily(fast, win) && !betterDaily(win, fast));
  assert.ok(betterDaily(lose2, lose) && !betterDaily(lose, lose2));
  assert.ok(betterDaily(lose, null) && !betterDaily(null, lose) && !betterDaily(win, win));
  assert.equal(dailyResultText(win), 'Victoria en 11:40');
  assert.equal(dailyResultText(lose2), 'Máximo 31 % (3.º de 91)');
  assert.deepEqual(dailyRecord({ won: 'sí', seconds: -5, maxShare: 9, place: 'x' }), { g: 0, s: 0, p: 1000, t: 0, o: 0 });
});

test('racha: días seguidos; repetir el mismo día no la sube; saltarse un día la corta', () => {
  let s = cleanDaily(null);
  assert.deepEqual(s, { ultimo: '', racha: 0, mejorRacha: 0, jugados: 0, ganados: 0, mejor: null });
  let r = applyDaily(s, '2026-12-05', { won: false, seconds: 400, maxShare: 0.2, place: 5, of: 91 });
  assert.ok(r.first && r.improved);
  s = r.store;
  assert.equal(s.racha, 1);
  // Repite el mismo día y gana: mejora la marca, no la racha
  r = applyDaily(s, '2026-12-05', { won: true, seconds: 800, maxShare: 0.5, place: 1, of: 91 });
  assert.ok(!r.first && r.improved);
  s = r.store;
  assert.deepEqual([s.racha, s.jugados, s.ganados, s.mejor.g], [1, 1, 1, 1]);
  // Otra victoria más lenta el mismo día: ni marca ni otro día ganado
  r = applyDaily(s, '2026-12-05', { won: true, seconds: 900, maxShare: 0.5, place: 1, of: 91 });
  assert.ok(!r.first && !r.improved);
  s = r.store;
  assert.deepEqual([s.ganados, s.mejor.s], [1, 800]);
  s = applyDaily(s, '2026-12-06', { won: false, seconds: 100, maxShare: 0.1 }).store;
  s = applyDaily(s, '2026-12-07', { won: true, seconds: 600, maxShare: 0.5 }).store;
  assert.deepEqual([s.racha, s.mejorRacha, s.jugados, s.ganados], [3, 3, 3, 2]);
  assert.equal(liveStreak(s, '2026-12-07'), 3);
  assert.equal(liveStreak(s, '2026-12-08'), 3, 'hoy aún no ha jugado: la racha sigue viva');
  assert.equal(liveStreak(s, '2026-12-09'), 0, 'se saltó un día');
  assert.equal(todayBest(s, '2026-12-07').s, 600);
  assert.equal(todayBest(s, '2026-12-08'), null);
  s = applyDaily(s, '2026-12-10', { won: false, seconds: 50, maxShare: 0.05 }).store;
  assert.deepEqual([s.racha, s.mejorRacha], [1, 3]);
  // Una partida de un día anterior (reloj cambiado) no toca nada
  const before = JSON.stringify(s);
  assert.equal(JSON.stringify(applyDaily(s, '2026-12-01', { won: true, seconds: 1, maxShare: 1 }).store), before);
});

test('guardado: lo que venga roto o tocado se sanea', () => {
  assert.deepEqual(cleanDaily('x'), cleanDaily(null));
  const s = cleanDaily({ ultimo: '2026-12-05', racha: -4, mejorRacha: 'mil', jugados: 1e9, ganados: 2.7, mejor: { key: '2026-12-04', g: 1, s: 10, p: 999 } });
  assert.deepEqual(s, { ultimo: '2026-12-05', racha: 1, mejorRacha: 1, jugados: 100000, ganados: 2, mejor: null });
  const ok = cleanDaily({ ultimo: '2026-12-05', racha: 4, mejorRacha: 9, jugados: 12, ganados: 3, mejor: { key: '2026-12-05', g: 1, s: 650, p: 510, t: 1, o: 91, otro: '<script>' } });
  assert.deepEqual(ok.mejor, { key: '2026-12-05', g: 1, s: 650, p: 510, t: 1, o: 91 });
});

test('compartir: el texto lleva el día, el mapa, la marca y la racha; y el enlace es un reto normal', () => {
  const ch = dailyChallenge('2026-12-05');
  const rec = dailyRecord({ won: true, seconds: 692, maxShare: 0.53, place: 1, of: 91 });
  const text = dailyShareText(ch, rec, 3);
  assert.match(text, /^Reto diario de Trinchera · 5 de diciembre · /);
  assert.match(text, /🏆 Victoria en 11:32/);
  assert.match(text, /🔥 3 días seguidos/);
  assert.doesNotMatch(dailyShareText(ch, rec, 1), /seguidos/);
  // El enlace para retar a alguien es el de «Supera mi partida»: la misma partida exacta
  const c = parseChallenge(encodeChallenge({ m: ch.mapSize, b: ch.bots, d: ch.difficulty, s: ch.seed, r: ch.rules, p: rec.p, n: 'Ana', t: 1, o: 91 }));
  assert.deepEqual([c.m, c.b, c.d, c.s, c.p], [ch.mapSize, ch.bots, ch.difficulty, ch.seed, 530]);
  assert.deepEqual(c.r, cleanRules(ch.rules));
});

test('el día del reto cambia a medianoche de la península, sin preguntar al navegador (que en un móvil tarda)', () => {
  // La cuenta propia, contra la del sistema, cada 7 h durante quince años y al segundo en los cambios de hora
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: DAILY_TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  const oficial = (t) => f.format(new Date(t));
  let n = 0;
  for (let t = Date.UTC(2024, 0, 1); t < Date.UTC(2039, 0, 1); t += 7 * 3600e3 + 61e3) {
    assert.equal(dailyKey(t), oficial(t), new Date(t).toISOString());
    n++;
  }
  assert.ok(n > 18000);
  for (let a = 2024; a < 2039; a++) {
    for (let d = 24; d <= 31; d++) for (const m of [2, 9]) for (const h of [0, 1, 21, 22, 23]) for (const s of [-1, 0, 1]) {
      const t = Date.UTC(a, m, d, h) + s * 1000;
      assert.equal(dailyKey(t), oficial(t), new Date(t).toISOString());
    }
  }
  const antes = Intl.DateTimeFormat;
  Intl.DateTimeFormat = function () {
    throw new Error('no hacía falta');
  };
  try {
    assert.equal(dailyKey(Date.UTC(2026, 6, 1, 22, 30)), '2026-07-02');
    assert.equal(dailyKey(Date.UTC(2026, 11, 1, 22, 30)), '2026-12-01');
  } finally {
    Intl.DateTimeFormat = antes;
  }
});
