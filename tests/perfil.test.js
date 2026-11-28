// Tests del perfil: experiencia, niveles, logros, desbloqueos y fusión con la nube.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACHIEVEMENTS, PATTERNS, SYMBOLS, achievementProgress, defaultProfile, hasAchievement, isUnlocked,
  levelInfo, mergeProfiles, normalizeProfile, recordGame,
} from '../src/profile.js';

// recordGame guarda en localStorage si existe; en Node no hace falta
globalThis.localStorage = undefined;

function result(over = {}) {
  return {
    won: false, alliedWin: false, mapSize: 'mediano', seconds: 600, maxShare: 0.1, kills: 0, built: 0,
    landings: 0, alliances: 0, betrayals: 0, maxGold: 0, maxCities: 0, online: false, alive: false,
    survivedSeconds: 600, rivals: 25, ...over,
  };
}

test('los niveles crecen con la experiencia', () => {
  assert.equal(levelInfo(0).level, 1);
  assert.equal(levelInfo(59).level, 1);
  assert.equal(levelInfo(60).level, 2);
  assert.equal(levelInfo(240).level, 3);
  const mid = levelInfo(150);
  assert.ok(mid.progress > 0 && mid.progress < 1);
  // Hasta el 20, la curva de siempre (60·(n−1)²): nadie pierde nivel al cambiarla
  for (let n = 2; n <= 20; n++) assert.equal(levelInfo(60 * (n - 1) ** 2).level, n);
  // Después, más suave (nunca más cara que antes) y con tope en el 100
  for (let n = 21; n <= 60; n++) assert.ok(levelInfo(60 * (n - 1) ** 2).level >= n);
  assert.equal(levelInfo(1e9).level, 100);
  assert.equal(levelInfo(1e9).max, true);
});

test('una partida da experiencia, estadísticas, historial y logros', () => {
  const p = defaultProfile();
  const out = recordGame(p, result({ won: true, seconds: 500, kills: 6, built: 12, maxShare: 0.72, maxGold: 3000000 }));
  assert.ok(out.xp > 150);
  assert.equal(p.stats.partidas, 1);
  assert.equal(p.stats.victorias, 1);
  assert.equal(p.stats.mejorTiempo, 500);
  assert.equal(p.historial.length, 1);
  const ids = out.achievements.map((a) => a.id);
  for (const id of ['primera_partida', 'primera_victoria', 'relampago', 'verdugo', 'arquitecto', 'medio_mundo', 'tesoro']) {
    assert.ok(ids.includes(id), `falta el logro ${id}`);
  }
  // Un logro no se concede dos veces
  const again = recordGame(p, result({ won: true }));
  assert.equal(again.achievements.some((a) => a.id === 'primera_victoria'), false);
});

test('los ids de logro no chocan con propiedades del prototipo', () => {
  const p = defaultProfile();
  for (const a of ACHIEVEMENTS) assert.equal(hasAchievement(p, a.id), false, a.id);
  const torre = SYMBOLS.find((s) => s.id === 'torre');
  assert.equal(isUnlocked(p, torre), false, 'la torre no debe salir desbloqueada sin el logro');
  assert.equal(isUnlocked(normalizeProfile({ logros: { constructor: 1 } }), torre), false);
});

test('desbloqueos por logro y por nivel', () => {
  const p = defaultProfile();
  const rayas = PATTERNS.find((x) => x.id === 'rayas');
  const espiga = PATTERNS.find((x) => x.id === 'espiga');
  assert.equal(isUnlocked(p, rayas), false);
  p.logros.primera_victoria = Date.now();
  assert.equal(isUnlocked(p, rayas), true);
  assert.equal(isUnlocked(p, espiga), false);
  p.xp = 60 * 16; // nivel 5
  assert.equal(isUnlocked(p, espiga), true);
});

test('fusionar perfiles no pierde progreso', () => {
  const a = defaultProfile();
  const b = defaultProfile();
  a.xp = 500;
  a.stats.partidas = 4;
  a.stats.mejorTiempo = 900;
  a.logros.primera_partida = 1;
  a.actualizado = 10;
  b.xp = 300;
  b.stats.partidas = 7;
  b.stats.mejorTiempo = 600;
  b.logros.marino = 2;
  b.nombre = 'Desde el móvil';
  b.actualizado = 20;
  const m = mergeProfiles(a, b);
  assert.equal(m.xp, 500);
  assert.equal(m.stats.partidas, 7);
  assert.equal(m.stats.mejorTiempo, 600);
  assert.ok(hasAchievement(m, 'primera_partida') && hasAchievement(m, 'marino'));
  assert.equal(m.nombre, 'Desde el móvil', 'la identidad viene del perfil más reciente');
});

test('la tienda gasta del monedero: sin saldo no compra, no compra dos veces', async () => {
  const { BANNERS, buyItem, itemKey } = await import('../src/profile.js');
  const p = defaultProfile();
  // Una partida ya no da monedas por sí sola (las da economia.js al registrarla)
  const out = recordGame(p, result({ won: true, kills: 3 }));
  assert.equal(out.coins, undefined);
  assert.equal(p.monedas, 0);
  const galaxia = BANNERS.find((b) => b.id === 'galaxia');
  p.stats.monedasGanadas = 10;
  assert.equal(isUnlocked(p, galaxia), false);
  assert.equal(buyItem(p, galaxia), false);
  p.stats.monedasGanadas = galaxia.unlock.price + 5;
  assert.equal(buyItem(p, galaxia), true);
  assert.equal(p.monedas, 5);
  assert.ok(isUnlocked(p, galaxia));
  assert.ok(p.comprados[itemKey(galaxia)]);
  assert.deepEqual(p.cartera.refs[`compra:${itemKey(galaxia)}`][0], -galaxia.unlock.price);
  // No se compra dos veces ni se compra lo que no está a la venta
  assert.equal(buyItem(p, galaxia), false);
  assert.equal(buyItem(p, BANNERS.find((b) => b.id === 'real')), false);
});

test('compras y bandera del emblema sobreviven a la fusión y a la limpieza', () => {
  const a = defaultProfile();
  a.comprados = { 'estandarte:galaxia': 1 };
  a.actualizado = 1;
  const b = defaultProfile();
  b.comprados = { 'marco:diamante': 2 };
  b.actualizado = 2;
  b.emblema.flag = 'es';
  const m = mergeProfiles(a, b);
  assert.ok(m.comprados['estandarte:galaxia'] && m.comprados['marco:diamante']);
  assert.equal(m.emblema.flag, 'es');
  assert.equal(normalizeProfile({ emblema: { flag: '<script>' } }).emblema.flag, '');
  assert.equal(normalizeProfile({ monedas: -50 }).monedas, 0);
});

test('logros medibles: progreso «7/10» según la estadística, completo al conseguirlo', () => {
  const p = defaultProfile();
  const ach = (id) => ACHIEVEMENTS.find((a) => a.id === id);
  assert.equal(achievementProgress(p, ach('relampago')), null, 'los de una sola partida no tienen meta');
  p.stats.partidas = 7;
  assert.deepEqual(achievementProgress(p, ach('veterano')), { have: 7, need: 10 });
  p.stats.partidas = 25;
  assert.deepEqual(achievementProgress(p, ach('veterano')), { have: 10, need: 10 }, 'no pasa del objetivo');
  p.comprados = { 'marco:oro': 1, 'patron:rayas': 2 };
  assert.deepEqual(achievementProgress(p, ach('coleccionista')), { have: 2, need: 5 });
  assert.equal(achievementProgress(p, ach('nivel10')).have, levelInfo(p.xp).level);
  // Conseguido (p. ej. de la nube) aunque la estadística local sea menor: lleno
  p.logros.centurion = Date.now();
  assert.deepEqual(achievementProgress(p, ach('centurion')), { have: 100, need: 100 });
  // Todas las metas apuntan a una estadística que existe
  for (const a of ACHIEVEMENTS.filter((x) => x.meta)) {
    assert.ok(['nivel', 'comprados'].includes(a.meta.stat) || a.meta.stat in defaultProfile().stats, a.id);
  }
});

test('monedas al unir dos dispositivos: ganadas − gastadas (sin perder ni duplicar)', async () => {
  const { normalizeProfile: norm, mergeProfiles: merge, buyItem: buy, TITLES: T } = await import('../src/profile.js');
  // Perfil de antes (sin «gastadas»): lo gastado sale de lo comprado
  const viejo = norm({ monedas: 50, comprados: { 'titulo:temible': 1 }, stats: { monedasGanadas: 10 } });
  assert.equal(viejo.stats.monedasGastadas, 400);
  assert.equal(viejo.stats.monedasGanadas, 450);
  assert.equal(viejo.monedas, 50);
  // Dos dispositivos con 1000 ganadas; en B se compra algo, A es más nuevo
  const base = norm({ monedas: 1000, stats: { monedasGanadas: 1000, monedasGastadas: 0 } });
  const a = JSON.parse(JSON.stringify(base));
  const b = JSON.parse(JSON.stringify(base));
  const grande = T.find((t) => t.id === 'grande');
  assert.ok(buy(b, grande));
  assert.equal(b.monedas, 300);
  a.actualizado = b.actualizado + 1000;
  const m = merge(a, b);
  assert.equal(m.monedas, 300, 'la compra de B cuenta aunque A sea más nuevo');
  assert.ok(m.comprados['titulo:grande']);
  // Y al revés da lo mismo
  assert.equal(merge(b, a).monedas, 300);
});
