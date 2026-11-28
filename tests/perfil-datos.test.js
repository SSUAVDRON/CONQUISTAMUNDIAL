// Tests de las cuentas del perfil (src/perfil-datos.js): modo y resultado de
// cada partida, filtros del historial, PL de las clasificatorias, récords,
// estilo de juego y la ficha del perfil público (sin nada privado).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultProfile, normalizeProfile } from '../src/profile.js';
import {
  PUBLIC_GAMES, PUBLIC_MAX_BYTES, cleanPublic, durationText, filterHistory, gameMode, historyMaps, isWin, performanceStats,
  personalRecords, placeScore, playStyle, publicSummary, rankedDelta, resultText,
} from '../src/perfil-datos.js';

globalThis.localStorage = undefined;

const T0 = Date.UTC(2026, 10, 20, 12);
const H = 3600e3;
function game(i, over = {}) {
  return { fecha: T0 - i * H, resultado: 'derrota', pct: 0.1, duracion: 900, mapa: 'mundo', rivales: 40, online: false, puesto: 5, de: 41, elim: 1, edif: 10, curva: [0, 50, 100], ...over };
}
function profileWith(historial, over = {}) {
  const p = defaultProfile();
  p.historial = historial;
  return Object.assign(p, over);
}

test('modo, resultado y puesto relativo de una partida', () => {
  assert.equal(gameMode(game(0)), 'ia');
  assert.equal(gameMode(game(0, { online: true })), 'online');
  assert.equal(gameMode(game(0, { clasif: 'sala', online: true })), 'clasif');
  assert.ok(isWin(game(0, { resultado: 'victoria en alianza' })));
  assert.ok(!isWin(game(0, { resultado: 'abandonada' })));
  assert.equal(resultText(game(0, { resultado: 'victoria en alianza' })), 'Victoria en alianza');
  assert.equal(resultText(game(0, { resultado: 'interrumpida' })), 'Interrumpida');
  assert.equal(placeScore(game(0, { puesto: 1, de: 41 })), 1);
  assert.equal(placeScore(game(0, { puesto: 41, de: 41 })), 0);
  assert.equal(placeScore(game(0, { puesto: 0 })), null);
  assert.equal(durationText(0), '0 min');
  assert.equal(durationText(45 * 60), '45 min');
  assert.equal(durationText(3 * 3600 + 20 * 60), '3 h 20 min');
  assert.equal(durationText(35 * 3600 + 17 * 60), '35 h');
});

test('filtros del historial: resultado, modo y mapa', () => {
  const list = [
    game(0, { resultado: 'victoria', mapa: 'europa' }),
    game(1, { online: true }),
    game(2, { clasif: 'ia', resultado: 'victoria en alianza' }),
    game(3, { resultado: 'abandonada', mapa: 'europa' }),
  ];
  assert.equal(filterHistory(list).length, 4);
  assert.equal(filterHistory(list, { resultado: 'victorias' }).length, 2);
  assert.equal(filterHistory(list, { resultado: 'derrotas' }).length, 2, 'abandonar cuenta como derrota');
  assert.deepEqual(filterHistory(list, { modo: 'online' }), [list[1]]);
  assert.deepEqual(filterHistory(list, { modo: 'clasif' }), [list[2]]);
  assert.deepEqual(filterHistory(list, { mapa: 'europa', resultado: 'derrotas' }), [list[3]]);
  assert.deepEqual(historyMaps(list), ['europa', 'mundo']);
});

test('PL de una clasificatoria: la partida de su cola con la fecha más cercana', () => {
  const ia = game(0, { clasif: 'ia' });
  const sala = game(5, { clasif: 'sala', online: true });
  const vieja = game(30, { clasif: 'ia' });
  const p = profileWith([ia, sala, vieja]);
  p.rango.historial = [{ fecha: ia.fecha + 3000, puntos: 1300, delta: 24, tipo: 'ia' }, { fecha: ia.fecha - 2 * H, puntos: 1276, delta: -9, tipo: 'ia' }];
  p.rangoOnline.historial = [{ fecha: sala.fecha - 5000, puntos: 900, delta: -15, tipo: 'sala' }];
  assert.equal(rankedDelta(p, ia), 24);
  assert.equal(rankedDelta(p, sala), -15, 'la de en línea, de su propia cola');
  assert.equal(rankedDelta(p, vieja), null, 'sin partida del rango cerca (otra temporada)');
  assert.equal(rankedDelta(p, game(1)), null, 'no es clasificatoria');
  p.rango.historial[0].anulada = true;
  assert.equal(rankedDelta(p, ia), null, 'anulada: no cuenta');
});

test('rendimiento y récords personales salen de las estadísticas y del historial', () => {
  const hist = [
    game(0, { resultado: 'victoria', duracion: 700, pct: 0.55, puesto: 1, de: 91, elim: 12 }),
    game(1, { resultado: 'victoria', duracion: 1500, pct: 0.4, puesto: 1, de: 30 }),
    game(2, { online: true, duracion: 3000, edif: 44 }),
    game(3, { resultado: 'victoria', pct: 0.3, puesto: 1, de: 41 }),
  ];
  const p = profileWith(hist);
  Object.assign(p.stats, { partidas: 12, victorias: 5, mejorPct: 0.55, mejorTiempo: 700, eliminaciones: 30, edificios: 200 });
  const perf = performanceStats(p);
  assert.equal(perf.byMode.ia.n, 3);
  assert.equal(perf.byMode.ia.v, 3);
  assert.equal(perf.byMode.online.n, 1);
  assert.equal(perf.avgPlace, (1 + 1 + 5 + 1) / 4);
  const rec = Object.fromEntries(personalRecords(p, { time: (s) => `${s}s`, mapName: (m) => m }).map((r) => [r.id, r]));
  assert.equal(rec.territorio.value, '55 %');
  assert.equal(rec.territorio.game, hist[0]);
  assert.equal(rec.rapida.value, '700s');
  assert.equal(rec.eliminaciones.value, '12');
  assert.equal(rec.puesto.value, '1.º de 91', 'el primer puesto entre más naciones');
  assert.equal(rec.larga.game, hist[2]);
  assert.equal(rec.edificios.value, '44');
  assert.equal(rec.racha.value, '2 victorias seguidas');
  assert.ok(!rec.liga, 'sin colocación terminada no hay liga');
});

test('estilo de juego: conquistador, estratega, diplomático o equilibrado', () => {
  const base = (stats, logros = {}) => normalizeProfile({ stats: { partidas: 20, ...stats }, logros, historial: [game(0, { pct: 0.05 })] });
  assert.equal(playStyle(base({ eliminaciones: 200, edificios: 40, alianzas: 2 })).etiqueta, 'Conquistador');
  assert.equal(playStyle(base({ eliminaciones: 10, edificios: 600, alianzas: 2 })).etiqueta, 'Estratega');
  assert.equal(playStyle(base({ eliminaciones: 10, edificios: 40, alianzas: 60 })).etiqueta, 'Diplomático');
  assert.equal(playStyle(base({ eliminaciones: 50, edificios: 165, alianzas: 13 })).etiqueta, 'Equilibrado');
  const nuevo = playStyle(defaultProfile());
  assert.ok(nuevo.pocas);
  assert.equal(nuevo.etiqueta, 'Equilibrado');
  for (const k of ['conquista', 'economia', 'diplomacia']) assert.ok(nuevo[k] >= 0 && nuevo[k] <= 1);
});

test('perfil público: solo datos públicos, medallas que tienes y las últimas partidas', () => {
  const hist = Array.from({ length: 20 }, (_, i) => game(i, { clasif: i === 0 ? 'ia' : undefined, config: { semilla: 'x' }, reto: { de: 'Ana', meta: 100, superado: true } }));
  const p = normalizeProfile({
    nombre: 'Numidia', xp: 30000, titulo: 'conquistador', estandarte: 'oro_negro', historial: hist,
    logros: { primera_victoria: 1, tormenta: 2 }, medallas: ['primera_victoria', 'tormenta', 'medio_mundo'],
    monedas: 999, comprados: { 'marco:rubi': 1 }, apiRango: { id: 'a'.repeat(32), secreto: 'b'.repeat(64) },
  });
  p.rango.historial = [{ fecha: hist[0].fecha + 1000, puntos: 1200, delta: 17 }];
  const s = publicSummary(p);
  const json = JSON.stringify(s);
  assert.ok(json.length < PUBLIC_MAX_BYTES);
  for (const k of ['monedas', 'comprados', 'apiRango', 'secreto', 'ajustes', 'config', 'reto', 'logros', 'mmr', 'aplicadas', '@']) assert.ok(!json.includes(k), `sin «${k}»`);
  assert.equal(s.nombre, 'Numidia');
  assert.equal(s.nivel, 23);
  assert.equal(s.rangoMilitar, 'teniente');
  assert.equal(s.titulo, 'el Conquistador');
  assert.deepEqual(s.medallas, ['primera_victoria', 'tormenta'], 'solo las gestas que tiene');
  assert.equal(s.gestas, 2);
  assert.equal(s.partidas.length, PUBLIC_GAMES);
  assert.deepEqual(Object.keys(s.partidas[0]).sort(), ['d', 'de', 'f', 'm', 'p', 'pct', 'pl', 'r', 't']);
  assert.equal(s.partidas[0].pl, 17);
  assert.equal(s.partidas[0].t, 'clasif');
  assert.deepEqual(Object.keys(s.rango).sort(), ['colocacion', 'mejor', 'partidas', 'puntos', 'victorias']);
  // Y vuelve a la forma del historial al leerla
  const back = cleanPublic(JSON.parse(json));
  assert.equal(back.partidas[0].resultado, 'derrota');
  assert.equal(back.partidas[0].modo, 'clasif');
  assert.equal(back.partidas[0].pl, 17);
  assert.equal(back.estandarte, 'oro_negro');
  assert.equal(back.estilo.etiqueta, s.estilo.clave === 'equilibrado' ? 'Equilibrado' : back.estilo.etiqueta);
});

test('perfil público ajeno: lo que llega raro se limpia antes de pintarlo', () => {
  const d = cleanPublic({
    nombre: 'x'.repeat(80), nivel: 'mucho', emblema: { shape: '<img>', bg: 'red', flag: 'javascript:' }, estandarte: '../../etc', colorNombre: 5,
    stats: { partidas: -4, victorias: 'muchas', mejorPct: 7 }, medallas: ['primera_victoria', 'no_existe', 3, 'tormenta', 'verdugo', 'relampago'],
    rango: { puntos: 99999, colocacion: 9 }, estilo: { conquista: 4, clave: '<b>' },
    partidas: [{ f: 'ayer', r: 'zz', p: -1, m: 'mundo', pct: 3, t: 'hack', pl: 'muchos' }, null, ...Array.from({ length: 20 }, () => ({ r: 'v' }))],
  });
  assert.equal(d.nombre.length, 18);
  assert.equal(d.nivel, 1);
  assert.equal(d.emblema.shape, 'escudo');
  assert.equal(d.emblema.bg, '#2f7dff');
  assert.equal(d.emblema.flag, '');
  assert.equal(d.estandarte, 'noche');
  assert.equal(d.colorNombre, 'oro');
  assert.equal(d.stats.partidas, 0);
  assert.equal(d.stats.victorias, 0);
  assert.equal(d.stats.mejorPct, 1);
  assert.deepEqual(d.medallas, ['primera_victoria', 'tormenta', 'verdugo']);
  assert.equal(d.rango.puntos, 5000);
  assert.equal(d.rango.colocacion, 5);
  assert.equal(d.rangoOnline, null);
  assert.equal(d.estilo.conquista, 1);
  assert.equal(d.estilo.etiqueta, 'Equilibrado');
  assert.ok(d.partidas.length <= PUBLIC_GAMES);
  assert.equal(d.partidas[0].resultado, 'derrota');
  assert.equal(d.partidas[0].modo, 'ia');
  assert.equal(d.partidas[0].pct, 1);
  assert.equal(d.partidas[0].pl, null);
  assert.equal(cleanPublic(null).nombre, 'Jugador');
});
