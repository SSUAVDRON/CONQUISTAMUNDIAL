// Competitivo, integridad en el cliente (C2). Lo que se cierra:
//  · T02: solo cuentan las partidas elegibles y el premio de la temporada
//    exige haber acabado la colocación;
//  · T03: una escuadra sin rivales no empieza como clasificatoria;
//  · T04: un resultado (o una anulación) no se aplica dos veces;
//  · T05: cerrar la página, perder la conexión o desincronizarse no sale más
//    barato que perder jugando.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DESYNC_VOIDS, PLACEMENT_GAMES, applyRoomResult, canVoidDesync, ensureSeason, inPlacement, newRank, normalizeRank,
  pendingRivals, rivalsAtWithdrawal, seasonReward, voidResult,
} from '../src/rangos.js';
import { EMPTY_GRACE_MS, MATCH_SEATS, lobbyDecision } from '../src/emparejamiento.js';
import { cleanRoomInfo } from '../src/multiplayer.js';
import { NO_RIVALS_TEXT, rewardStatus } from '../src/competitivo-datos.js';

const lee = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
const ranked = (puntos, mmr = puntos / 2 + 700) => ({ ...newRank(new Date(), 'online'), colocacion: PLACEMENT_GAMES, partidas: 12, puntos, mejor: puntos, mmr });
const of = 45;

// ------------------------------------------------------------------ T02

test('T02: el premio de la temporada exige haber acabado la colocación', () => {
  // Jugó, pero se quedó a medias de la colocación: ni premio ni liga en el resumen
  const medias = { ...newRank(new Date(2026, 8, 10)), temporada: '2026-5', colocacion: 3, partidas: 3, puntos: 900, mejor: 900 };
  assert.equal(ensureSeason(medias, new Date(2026, 10, 10)), null);
  assert.equal(medias.anteriores[0].liga, 'Sin clasificar');
  assert.equal(medias.anteriores[0].sinLiga, true);
  assert.equal(medias.temporada, '2026-6');
  // Acabó la colocación: premio según su mejor liga, como siempre
  const hecha = { ...ranked(1700, 1500), temporada: '2026-5', partidas: 30, mejor: 1800 };
  const premio = ensureSeason(hecha, new Date(2026, 10, 10));
  assert.deepEqual(premio, seasonReward(1800));
  assert.equal(hecha.anteriores[0].sinLiga, undefined);
  // Sin jugar: nada (ni resumen)
  const nada = { ...newRank(new Date(2026, 8, 10)), temporada: '2026-5' };
  assert.equal(ensureSeason(nada, new Date(2026, 10, 10)), null);
  assert.equal(nada.anteriores.length, 0);
  // Y lo que se dice en la página coincide con la regla
  assert.match(rewardStatus(newRank()).nota, /Sin acabar la colocación no hay recompensa/);
});

test('T02: una partida anulada no gasta colocación ni cuenta como jugada; un abandono, sí', () => {
  const r = newRank(new Date(), 'online');
  voidResult(r, { partida: 'a.1.1', motivo: 'Se perdió al anfitrión' });
  assert.equal(r.colocacion, 0);
  assert.equal(r.partidas, 0);
  assert.equal(r.historial[0].anulada, true);
  applyRoomResult(r, { place: 30, of }, [{ mmr: 1000, place: 2 }], { abandon: true, partida: 'a.2.2' });
  assert.equal(r.colocacion, 1, 'retirarte es una partida jugada');
  assert.equal(r.partidas, 1);
  assert.equal(r.victorias, 0);
  assert.equal(inPlacement(r), true);
});

// ------------------------------------------------------------------ T03

test('T03: una escuadra sin rivales no empieza como clasificatoria', () => {
  const t0 = 1_000_000;
  const sala = (o) => lobbyDecision({ seats: MATCH_SEATS, canStart: true, now: t0 + 31000, deadline: t0 + 30000, ...o });
  // Escuadra de 3 y nadie más, pasado el plazo: no empieza
  assert.equal(sala({ total: 3, squad: 3 }), 'sin-rivales');
  assert.equal(sala({ total: 5, squad: 5 }), 'sin-rivales');
  // Con un rival de la cola, empieza
  assert.equal(sala({ total: 4, squad: 3 }), 'empezar');
  // En plazo, se espera (salvo sala llena, que ya tiene rivales por fuerza)
  assert.equal(sala({ total: 4, squad: 3, now: t0 + 5000 }), 'esperar');
  assert.equal(sala({ total: MATCH_SEATS, squad: 5, now: t0 + 5000 }), 'empezar');
  // Alguien sin estar listo: se espera
  assert.equal(sala({ total: 4, squad: 3, canStart: false }), 'esperar');
  // Sin búsqueda en marcha (la escuadra aún no ha pulsado «Buscar partida»)
  assert.equal(sala({ total: 3, squad: 3, deadline: 0 }), 'esperar');
});

test('T03: una sala de la cola sin nadie más no empieza; con dos personas, sí', () => {
  const t0 = 1_000_000;
  const sala = (o) => lobbyDecision({ seats: MATCH_SEATS, canStart: true, squad: 1, deadline: t0 + 30000, ...o });
  assert.equal(sala({ total: 1, now: t0 + 30500 }), 'esperar', 'un margen por si alguien está entrando');
  assert.equal(sala({ total: 1, now: t0 + 30000 + EMPTY_GRACE_MS }), 'nadie');
  assert.equal(sala({ total: 2, now: t0 + 30500 }), 'empezar');
  assert.equal(sala({ total: 2, now: t0 + 1000 }), 'esperar');
  // Nunca empieza una clasificatoria con una sola persona, ni llena de asientos mínimos
  for (const now of [t0, t0 + 30000, t0 + 90000]) assert.notEqual(sala({ total: 1, seats: 1, now }), 'empezar');
});

test('T03: el anfitrión solo cuenta atrás con «empezar» y a la escuadra se le dice por qué no empieza', () => {
  const main = lee('src/main.js');
  const i = main.indexOf('\nfunction autoMatch(');
  const cuerpo = main.slice(i, main.indexOf('\n}\n', i));
  assert.match(cuerpo, /const what = lobbyDecision\(/);
  assert.equal((cuerpo.match(/beginCountdown\(\)/g) || []).length, 1);
  assert.match(cuerpo, /if \(what === 'empezar'\) \{\s*stopRecruiter\(\);\s*sala\.beginCountdown\(\);/);
  assert.match(cuerpo, /what === 'sin-rivales'[\s\S]*sinRivales: true[\s\S]*NO_RIVALS_TEXT/);
  // Quién es de la escuadra lo dice la sala (los que estaban al buscar)
  assert.match(cuerpo, /const mates = new Set\(sala\.roomInfo\(\)\.escuadra\);/);
  // El aviso viaja con la sala (lo ven también los invitados) y se quita al volver a buscar
  assert.equal(cleanRoomInfo({ sinRivales: true }).sinRivales, true);
  assert.equal(cleanRoomInfo({ sinRivales: 'sí' }).sinRivales, false);
  assert.equal(cleanRoomInfo({}).sinRivales, false);
  assert.match(main, /escuadra: sala\.status\(\)\.players\.map\(\(p\) => p\.peer\), sinRivales: false \}/);
  assert.match(NO_RIVALS_TEXT, /una escuadra sola no juega clasificatoria/);
  assert.equal((lee('src/home.js').match(/sala\.roomInfo\(\)\.sinRivales \? NO_RIVALS_TEXT/g) || []).length, 2, 'líder e invitados');
});

// ------------------------------------------------------------------ T04

test('T04: un resultado o una anulación repetidos no se aplican dos veces', () => {
  const r = ranked(1000);
  const uno = applyRoomResult(r, { place: 20, of }, [{ mmr: 1200, place: 3 }], { partida: 'x.1.7' });
  assert.ok(uno);
  const tras = { puntos: r.puntos, mmr: r.mmr, partidas: r.partidas };
  assert.equal(applyRoomResult(r, { place: 1, of }, [{ mmr: 1200, place: 3 }], { partida: 'x.1.7' }), null, 'el mismo final, otra vez');
  assert.equal(voidResult(r, { partida: 'x.1.7', motivo: 'tarde', desinc: true }), null, 'ni anularla después');
  assert.deepEqual({ puntos: r.puntos, mmr: r.mmr, partidas: r.partidas }, tras);
  assert.equal(r.desincs, 0, 'una anulación rechazada no gasta cupo');
  // Una anulación por desincronización cuenta una sola vez
  const a = voidResult(r, { partida: 'x.2.9', motivo: 'desinc', desinc: true });
  assert.deepEqual([a.desincs, a.desincMax], [1, DESYNC_VOIDS]);
  assert.equal(voidResult(r, { partida: 'x.2.9', motivo: 'desinc', desinc: true }), null);
  assert.equal(r.desincs, 1);
  assert.equal(applyRoomResult(r, { place: 1, of }, [], { partida: 'x.2.9' }), null, 'ni ganarla después de anulada');
});

// ------------------------------------------------------------------ T05

test('T05: al retirarte, los que siguen en pie quedan por delante y los eliminados, por detrás', () => {
  const rivales = [
    { mmr: 1100, place: 4, alive: true },
    { mmr: 1000, place: 12, alive: true }, // (iba el último de los vivos: antes empataba contigo)
    { mmr: 900, place: 30, alive: false },
    { mmr: 1000, place: Infinity, alive: false },
  ];
  assert.deepEqual(rivalsAtWithdrawal(rivales, 12), [
    { mmr: 1100, place: 4 },
    { mmr: 1000, place: 11 },
    { mmr: 900, place: 30 },
    { mmr: 1000, place: 0 },
  ]);
  assert.deepEqual(rivalsAtWithdrawal([], 5), []);
  assert.deepEqual(rivalsAtWithdrawal([{ mmr: 1000, place: 1, alive: true }], 1), [{ mmr: 1000, place: 1 }], 'sin sitio por delante, no baja de 1');
});

test('T05: cerrar la página no sale más barato que perder jugando (antes se resolvía sin rivales)', () => {
  const rivales = [{ mmr: 1000, place: 3 }, { mmr: 1000, place: 5 }, { mmr: 1000, place: 9 }];
  // Lo que cuesta perder jugando: 30.º de 45, con los tres rivales por delante
  const jugando = applyRoomResult(ranked(1000), { place: 30, of }, rivales, { partida: 'p.1.1' });
  // Lo mismo cerrando la página en ese puesto, con los rivales guardados
  const pendiente = { tipo: 'sala', partida: 'p.1.1', puesto: 30, de: of, rivales };
  const cerrando = applyRoomResult(ranked(1000), { place: 30, of }, pendingRivals(pendiente), { abandon: true, partida: 'p.1.1' });
  // Y cómo se resolvía antes: sin rivales (solo el puesto entre naciones)
  const antes = applyRoomResult(ranked(1000), { place: 30, of }, [], { abandon: true, partida: 'p.1.1' });
  assert.equal(cerrando.delta, jugando.delta, 'cuesta lo mismo que perder jugando');
  assert.equal(cerrando.mmrDelta, jugando.mmrDelta);
  assert.ok(cerrando.delta < antes.delta, `${cerrando.delta} frente a ${antes.delta} de antes`);
  assert.ok(cerrando.mmrDelta < antes.mmrDelta);
});

test('T05: sin ningún puesto guardado cuentas como el último frente a todos tus rivales', () => {
  const guardados = [{ mmr: 1000, place: 0 }, { mmr: 1300, place: 0 }];
  const lista = pendingRivals({ tipo: 'sala', partida: 'p.2.2', puesto: 0, de: 0, rivales: guardados });
  assert.deepEqual(lista, [{ mmr: 1000, place: 1 }, { mmr: 1300, place: 1 }]);
  const sin = applyRoomResult(ranked(1000), null, lista, { abandon: true, partida: 'p.2.2' });
  const ultimo = applyRoomResult(ranked(1000), { place: of, of }, [{ mmr: 1000, place: 1 }, { mmr: 1300, place: 2 }], { partida: 'p.2.2' });
  assert.equal(sin.delta, ultimo.delta);
  assert.ok(sin.delta < 0);
  // Con tu puesto guardado, un rival sin puesto conocido queda por detrás (no se inventa una derrota)
  assert.deepEqual(pendingRivals({ puesto: 7, de: of, rivales: [{ mmr: 1000, place: 0 }, { mmr: 1000, place: 2 }] }), [{ mmr: 1000, place: Infinity }, { mmr: 1000, place: 2 }]);
  assert.deepEqual(pendingRivals(null), []);
  assert.deepEqual(pendingRivals({ puesto: 3, de: 9 }), [], 'perfiles de antes: sin rivales guardados');
});

test('T05: los rivales de la partida a medias se guardan con el perfil (y se sanean)', () => {
  const r = normalizeRank({ ...newRank(new Date(), 'online'), pendiente: { tipo: 'sala', inicio: 5, partida: 'p.3.3', puesto: 4, de: 45, rivales: [{ mmr: 1234.6, place: 2 }, { mmr: 'x', place: -3 }, null, { mmr: 99999, place: 5000 }] } }, 'online');
  assert.deepEqual(r.pendiente.rivales, [{ mmr: 1235, place: 2 }, { mmr: 1000, place: 0 }, { mmr: 4000, place: 999 }]);
  assert.equal(normalizeRank({ ...newRank(), pendiente: { tipo: 'ia', partida: 'ia.1' } }).pendiente.rivales, undefined, 'contra la IA no hay rivales');
});

test('T05: desincronizarse anula hasta un tope por temporada; después cuenta como retirada', () => {
  const r = ranked(1000);
  assert.ok(DESYNC_VOIDS >= 2 && DESYNC_VOIDS <= 5);
  for (let i = 0; i < DESYNC_VOIDS; i++) {
    assert.equal(canVoidDesync(r), true, `anulación ${i + 1}`);
    voidResult(r, { partida: `d.${i}`, motivo: 'Tu partida se desincronizó', desinc: true });
  }
  assert.equal(canVoidDesync(r), false, 'agotadas');
  assert.equal(r.puntos, 1000, 'las anuladas no movieron nada');
  // Una anulación por otra causa (se perdió al anfitrión) no gasta el cupo
  const otro = ranked(1000);
  voidResult(otro, { partida: 'h.1', motivo: 'Se perdió al anfitrión' });
  assert.equal(otro.desincs, 0);
  // El cupo se guarda con el perfil y vuelve a empezar con la temporada
  assert.equal(normalizeRank({ ...r }, 'online').desincs, DESYNC_VOIDS);
  assert.equal(normalizeRank({ ...r, desincs: 'muchas' }, 'online').desincs, 0);
  const viejo = { ...r, temporada: '2026-5' };
  ensureSeason(viejo, new Date(2026, 10, 10));
  assert.equal(viejo.desincs, 0);
  assert.equal(canVoidDesync(viejo), true);
});

test('T05: en la partida, perder la conexión ya no anula y el abandono se resuelve con sus rivales', () => {
  const main = lee('src/main.js');
  const trozo = (desde, hasta) => {
    const i = main.indexOf(desde);
    assert.ok(i >= 0, desde);
    return main.slice(i, main.indexOf(hasta, i));
  };
  // Desconexión: retirada (no se marca como anulada)
  const caida = trozo('state.net.onDropped = (why) => {', '\n  };');
  assert.equal(/rankedVoid = true/.test(caida), false);
  assert.match(caida, /cuenta como retirada en el puesto en el que ibas/);
  // Desincronización: anulada solo si queda cupo, y desde ahí no se guardan más puestos
  const desinc = trozo('state.net.onDesync = (who) => {', '\n  };');
  assert.match(desinc, /canVoidDesync\(queueRank\(state\.ranked\)\)/);
  assert.match(desinc, /notePendingPlace\(\);[^\n]*\n\s*state\.rankedFrozen = true;/);
  assert.match(desinc, /if \(spare\) \{\s*state\.rankedVoid = true;\s*state\.rankedVoidDesync = true;/);
  // La partida a medias se resuelve frente a sus rivales guardados
  assert.match(main, /applyRoomResult\(r, place, pendingRivals\(r\.pendiente\), \{ abandon: true, partida \}\)/);
  assert.equal(/applyRoomResult\(r, place, \[\], \{ abandon: true/.test(main), false);
  // Y los rivales se guardan desde el principio y con cada puesto
  assert.match(main, /p\.rivales = payload\.players\.filter\(\(x\) => x\.peer !== myPeer\)/);
  const nota = trozo('function notePendingPlace() {', '\n}\n');
  assert.match(nota, /state\.rankedFrozen/);
  assert.match(nota, /rivalsAtWithdrawal\(state\.rankedRivals\(\), w\.place\)/);
  // Cada partida (en línea o contra la IA) empieza sin marcas de la anterior:
  // tras una clasificatoria en línea anulada, la siguiente contra la IA salía anulada también
  assert.equal((main.match(/state\.rankedVoid = false;\s*state\.rankedVoidDesync = false;\s*state\.rankedFrozen = false;/g) || []).length, 2);
});
