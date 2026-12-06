// Competitivo, historial y tabla (C4; T01, T09 y T10 de la especificación):
//  · el historial no se borra al cambiar de temporada: pasa al archivo, con
//    su temporada, y el premio se da una sola vez (T10);
//  · cada cola tiene su historial, filtrable por temporada y resultado (T01);
//  · cada partida dice su estado sin ambigüedad: PL, colocación n/5 o
//    anulada con su motivo, y los puestos entre jugadores y naciones (T09);
//  · la tabla completa es la de UNA cola, con buscador y tu puesto;
//  · en pantallas táctiles, lo que se pulsa mide 44 × 44 px.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ARCHIVE, HISTORY_DETAIL, PLACEMENT_GAMES, applyAiResult, applyRoomResult, archiveEntry, ensureSeason, newRank, normalizeRank, seasonReward, voidResult } from '../src/rangos.js';
import { HISTORY_RESULTS, LADDER_ROWS, VALIDATION_TEXT, filterHistory, historyMatches, historyRow, historySeasons, ladderView, officialLine, onlinePosition, ownPosition, rankedGames } from '../src/competitivo-datos.js';

const lee = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
const SEP = new Date(2026, 8, 10); // temporada 2026-5
const NOV = new Date(2026, 10, 10); // temporada 2026-6
const ENE = new Date(2027, 0, 10); // temporada 2027-1
const ranked = (puntos, mmr, modalidad = 'ia', date = SEP) => ({ ...newRank(date, modalidad), colocacion: PLACEMENT_GAMES, partidas: 12, puntos, mejor: puntos, mmr });

/** Un rango en línea con siete partidas en septiembre (dos de ellas de colocación) y una anulada. */
function conPartidas() {
  const r = { ...newRank(SEP, 'online'), colocacion: PLACEMENT_GAMES - 2 };
  for (let i = 0; i < 7; i++) applyRoomResult(r, { place: i === 3 ? 1 : 3 + i * 5, of: 42 }, [{ mmr: 1000, place: 10 }], { partida: `p${i}`, abandon: i === 5, dur: 700 + i * 60, terr: 12.34 + i });
  voidResult(r, { partida: 'v', motivo: 'Se perdió al anfitrión' });
  return r;
}

// ------------------------------------------------------------------ T10

test('T10: al cambiar de temporada el historial no se borra: pasa al archivo, con su temporada', () => {
  const r = conPartidas();
  assert.equal(r.historial.length, 8);
  const ids = r.historial.map((h) => h.partida);
  const premio = ensureSeason(r, NOV);
  assert.deepEqual(premio, seasonReward(r.anteriores[0].mejor), 'el premio de la temporada que acaba');
  assert.equal(r.temporada, '2026-6');
  assert.deepEqual(r.historial, [], 'las cifras de la temporada nueva empiezan de cero');
  assert.deepEqual(r.archivo.map((h) => h.partida), ids, 'las mismas partidas, en el mismo orden');
  assert.ok(r.archivo.every((h) => h.temporada === '2026-5'));
  // El premio, una sola vez: volver a abrir en la misma temporada no da nada ni toca el archivo
  assert.equal(ensureSeason(r, NOV), null);
  assert.equal(ensureSeason(r, new Date(2026, 11, 30)), null);
  assert.equal(r.archivo.length, 8);
  assert.equal(r.anteriores.length, 1);
});

test('T10: el archivo acumula temporadas (las nuevas primero), con tope, y sobrevive a guardar y abrir', () => {
  const r = conPartidas();
  ensureSeason(r, NOV);
  for (let i = 0; i < 3; i++) applyRoomResult(r, { place: 4, of: 42 }, [{ mmr: 1000, place: 10 }], { partida: `n${i}` });
  ensureSeason(r, ENE);
  assert.deepEqual(r.archivo.slice(0, 3).map((h) => h.temporada), ['2026-6', '2026-6', '2026-6']);
  assert.equal(r.archivo.length, 11);
  assert.deepEqual(r.anteriores.map((a) => a.temporada), ['2026-6', '2026-5']);
  // Guardar y abrir: se conserva; lo que no es una partida con temporada, fuera
  const copia = JSON.parse(JSON.stringify(r));
  copia.archivo.push(null, { puntos: 'x', temporada: '2026-5' }, { puntos: 100 }, { puntos: 100, temporada: 'ayer' });
  const vuelto = normalizeRank(copia, 'online');
  assert.equal(vuelto.archivo.length, 11);
  assert.deepEqual(vuelto.archivo[0], JSON.parse(JSON.stringify(r.archivo[0])));
  // Tope: nunca más de ARCHIVE (se van las más antiguas)
  const lleno = { ...newRank(SEP, 'ia'), partidas: 5, colocacion: 5, historial: Array.from({ length: 10 }, (_, i) => ({ fecha: 1000 - i, puntos: 500, delta: 1, partida: `a${i}` })), archivo: Array.from({ length: 30 }, (_, i) => ({ fecha: i, puntos: 400, delta: 1, temporada: '2026-4', partida: `v${i}` })) };
  ensureSeason(lleno, NOV);
  assert.equal(lleno.archivo.length, ARCHIVE);
  assert.equal(lleno.archivo[0].partida, 'a0');
  assert.equal(lleno.archivo[0].temporada, '2026-5', 'las partidas antiguas sin temporada apuntada reciben la suya');
  assert.equal(lleno.archivo.at(-1).partida, `v${ARCHIVE - 11}`);
  // Un rango de antes (sin archivo) se abre con el archivo vacío
  assert.deepEqual(normalizeRank({ temporada: '2026-6', puntos: 100 }, 'ia').archivo, []);
  assert.deepEqual(newRank().archivo, []);
});

test('T10: cada cola cierra su temporada por su cuenta, con su rango y su archivo', () => {
  const ia = ranked(1300, 1500, 'ia');
  applyAiResult(ia, { place: 3, of: 91 }, { partida: 'ia.1' });
  const linea = conPartidas();
  const [pIa, pLinea] = [ensureSeason(ia, NOV), ensureSeason(linea, NOV)];
  assert.notDeepEqual(pIa, pLinea, 'cada cola, el premio de SU liga');
  assert.deepEqual(ia.archivo.map((h) => h.tipo), ['ia']);
  assert.ok(linea.archivo.every((h) => h.tipo === 'sala'));
  assert.equal(ia.modalidad, 'ia');
  assert.equal(linea.modalidad, 'online');
});

test('T10: el archivo va resumido y el rango lleno cabe de sobra en el perfil de la cuenta', () => {
  // Lo que se enseña de una partida se conserva; el desglose de los PL y la versión, no
  const r = conPartidas();
  const [anulada, valida] = [archiveEntry(r.historial[0], '2026-5'), archiveEntry(r.historial[1], '2026-5')];
  assert.deepEqual(Object.keys(valida).sort(), ['de', 'delta', 'dur', 'entre', 'fecha', 'partida', 'puesto', 'puntos', 'rivales', 'temporada', 'terr', 'tipo']);
  assert.deepEqual([anulada.anulada, anulada.motivo, anulada.delta], [true, 'Se perdió al anfitrión', 0]);
  assert.equal(historyRow(valida).delta, historyRow(r.historial[1]).delta, 'se rotula igual que antes de archivarla');
  assert.deepEqual(historyRow(valida).puestos, historyRow(r.historial[1]).puestos);
  assert.equal(historyRow(archiveEntry(r.historial[7], '2026-5')).delta, 'Colocación 4/5');
  // Con liga y 0 PL: sigue siendo «0 PL», no «Colocación»
  assert.equal(historyRow(archiveEntry({ fecha: 1, puntos: 0, delta: 0, tipo: 'ia', puesto: 91, de: 91, desglose: [['puesto', -30], ['limite', 30]] }, '2026-5')).delta, '0 PL');
  // El peor caso: las dos colas con el historial y el archivo llenos, con identificadores y motivos largos
  const lleno = (modalidad) => {
    const x = { ...newRank(SEP, modalidad), colocacion: PLACEMENT_GAMES };
    const juega = (k) => { for (let i = 0; i < 40; i++) applyRoomResult(x, { place: 30 + (i % 9), of: 48 }, Array.from({ length: 7 }, (_, j) => ({ mmr: 1000 + j, place: 3 + j })), { partida: `abcde.${k}.${513125247 + i}`, dur: 3599 + i, terr: 12.3, abandon: i % 2 === 0 }); };
    juega(1);
    ensureSeason(x, NOV);
    juega(2);
    return x;
  };
  const [a, b] = [lleno('ia'), lleno('online')];
  const peso = JSON.stringify(a).length + JSON.stringify(b).length;
  // (unos 29 KB; el resto del perfil lleno ronda los 25 KB: historial de 20 partidas, ajustes, logros y compras)
  assert.ok(peso < 30000, `los dos rangos llenos pesan ${peso} bytes`);
  // En la temporada: las más recientes, con su desglose; las más antiguas, resumidas (y se siguen viendo igual)
  assert.equal(a.historial.length, 40);
  assert.ok(a.historial.slice(0, HISTORY_DETAIL).every((h) => Array.isArray(h.desglose) && h.desglose.length > 0 && h.version));
  assert.ok(a.historial.slice(HISTORY_DETAIL).every((h) => !(h.desglose && h.desglose.length) && !h.version && h.partida && h.temporada === '2026-6'));
  assert.deepEqual(historyRow(a.historial[HISTORY_DETAIL]).puestos, ['8.º de 8 jugadores', `${a.historial[HISTORY_DETAIL].puesto}.º de 48 naciones`]);
  assert.match(historyRow(a.historial[30]).delta, /^([+−]\d+|0) PL$/, 'resumida, sigue rotulada con sus PL (no como de colocación)');
  // (las dos primeras de la temporada nueva son de colocación, y resumidas lo siguen diciendo)
  assert.equal(historyRow(a.historial[39]).delta, 'Colocación 4/5');
  assert.equal(a.archivo.length, ARCHIVE);
  // (el tope del perfil entero en el servidor: los rangos no pasan de la mitad)
  assert.match(lee('api/cuentas.php'), /const PERFIL_MAX = 65536;/);
});

// ------------------------------------------------------------ T01 y T09

test('T01: el historial es el de UNA cola, de la más reciente a la más antigua, con archivo incluido', () => {
  const linea = conPartidas();
  ensureSeason(linea, NOV);
  applyRoomResult(linea, { place: 2, of: 42 }, [{ mmr: 1000, place: 10 }], { partida: 'nueva' });
  const todas = rankedGames(linea);
  assert.equal(todas.length, 9);
  assert.equal(todas[0].partida, 'nueva');
  assert.equal(todas[0].temporada, '2026-6');
  assert.ok(todas.every((h) => h.tipo === 'sala'), 'ni una partida de la otra cola');
  assert.deepEqual(rankedGames(null), []);
  // Las temporadas que se pueden elegir: la de ahora, las anteriores con partidas y «Todas»
  assert.deepEqual(historySeasons(linea).map((s) => [s.id, s.n, s.actual]), [['2026-6', 1, true], ['2026-5', 8, false], ['todas', 9, false]]);
  assert.equal(historySeasons(linea)[0].label, 'Esta temporada');
  assert.match(historySeasons(linea)[1].label, /^Temporada 5 · septiembre y octubre de 2026$/);
  // Sin archivo: solo la de ahora (aunque no haya jugado), y no se ofrece «Todas»
  assert.deepEqual(historySeasons(newRank(NOV)).map((s) => [s.id, s.n]), [['2026-6', 0]]);
});

test('T01: filtros por temporada y por resultado', () => {
  const r = conPartidas();
  ensureSeason(r, NOV);
  applyRoomResult(r, { place: 2, of: 42 }, [{ mmr: 1000, place: 10 }], { partida: 'nueva' });
  assert.deepEqual(filterHistory(r).map((h) => h.partida), ['nueva'], 'por defecto, esta temporada');
  assert.equal(filterHistory(r, { temporada: '2026-5' }).length, 8);
  assert.equal(filterHistory(r, { temporada: 'todas' }).length, 9);
  assert.deepEqual(filterHistory(r, { temporada: 'todas', resultado: 'anuladas' }).map((h) => h.partida), ['v']);
  assert.deepEqual(filterHistory(r, { temporada: '2026-5', resultado: 'victorias' }).map((h) => h.partida), ['p3']);
  const suben = filterHistory(r, { temporada: 'todas', resultado: 'suben' });
  const bajan = filterHistory(r, { temporada: 'todas', resultado: 'bajan' });
  assert.ok(suben.length > 0 && suben.every((h) => h.delta > 0 && !h.anulada));
  assert.ok(bajan.length > 0 && bajan.every((h) => h.delta < 0 && !h.anulada));
  assert.equal(filterHistory(r, { temporada: '2026-6', resultado: 'anuladas' }).length, 0);
  // Una retirada en el primer puesto no es una victoria; una anulada no sube ni baja
  assert.equal(historyMatches({ puesto: 1, abandono: true, delta: 5 }, 'victorias'), false);
  assert.equal(historyMatches({ anulada: true, delta: 0 }, 'suben'), false);
  assert.deepEqual(HISTORY_RESULTS.map((f) => f.id), ['todas', 'victorias', 'suben', 'bajan', 'anuladas']);
});

test('T09: cada partida dice su estado: PL, colocación n/5 o anulada con su motivo', () => {
  const r = conPartidas();
  const filas = r.historial.map(historyRow);
  // La anulada (la última): no cuenta, con su motivo y sin puestos
  assert.deepEqual([filas[0].estado, filas[0].titulo, filas[0].delta, filas[0].motivo], ['anulada', 'Anulada', 'No cuenta', 'Se perdió al anfitrión']);
  assert.deepEqual(filas[0].puestos, []);
  assert.equal(filas[0].clase, 'neutra');
  // Las dos primeras jugadas eran de colocación (4/5 y 5/5): no se rotulan con PL
  const [c1, c2] = [filas[7], filas[6]];
  assert.deepEqual([c1.estado, c1.delta], ['colocacion', 'Colocación 4/5']);
  assert.deepEqual([c2.estado, c2.delta], ['colocacion', 'Colocación 5/5']);
  assert.deepEqual(c1.lineas, [], 'sin desglose: no hay PL que explicar');
  // Con liga: los PL con su signo y su desglose
  const valida = filas[1];
  assert.equal(valida.estado, 'valida');
  assert.match(valida.delta, /^[+−]\d+ PL$|^0 PL$/);
  assert.ok(valida.lineas.some((l) => l.id === 'humanos'));
  assert.deepEqual(valida.puestos, ['2.º de 2 jugadores', '33.º de 42 naciones']);
  assert.deepEqual(valida.datos, ['18 min', '18,3 % del mapa']);
  assert.equal(valida.id, 'p6');
  assert.equal(valida.regla, 'Perfil Clásico');
  assert.equal(valida.cola, 'En línea · 1 rival');
  // La victoria y la retirada
  const victoria = filas[4];
  assert.deepEqual([victoria.titulo, victoria.clase, victoria.retirada], ['Victoria', 'victoria', false]);
  const retirada = filas[2];
  assert.equal(retirada.retirada, true);
  assert.match(retirada.titulo, /^🏳️ 28\.º de 42$/);
});

test('T09: partidas de antes (sin los datos nuevos) y casos límite se rotulan igual de claro', () => {
  // Guardada antes de C4: sin desglose ni marca de colocación y sin PL → colocación
  assert.deepEqual([historyRow({ puntos: 0, delta: 0, tipo: 'ia', puesto: 9, de: 91 }).estado, historyRow({ puntos: 0, delta: 0, tipo: 'ia', puesto: 9, de: 91 }).delta], ['colocacion', 'Colocación']);
  // Con liga y 0 PL de verdad (en el suelo de 0 puntos): «0 PL», no «Colocación»
  const cero = historyRow({ puntos: 0, delta: 0, tipo: 'ia', puesto: 91, de: 91, desglose: [['puesto', -30], ['limite', 30]] });
  assert.deepEqual([cero.estado, cero.delta, cero.clase], ['valida', '0 PL', 'neutra']);
  // Contra la IA no hay puesto entre jugadores; sin duración ni territorio no se inventan
  const ia = historyRow({ puntos: 500, delta: 12, tipo: 'ia', puesto: 4, de: 91, desglose: [['puesto', 12]] });
  assert.deepEqual(ia.puestos, ['4.º de 91 naciones']);
  assert.deepEqual(ia.datos, []);
  assert.equal(ia.cola, 'Contra la IA');
  assert.equal(ia.delta, '+12 PL');
  assert.equal(historyRow({ puntos: 500, delta: -7, tipo: 'sala', rivales: 3, puesto: 0, de: 0 }).titulo, '—');
  assert.equal(historyRow({ puntos: 500, delta: -7, tipo: 'sala', rivales: 3 }).cola, 'En línea · 3 rivales');
  assert.equal(historyRow({ puntos: 500, delta: 3, tipo: 'ia', previa: true, puesto: 2, de: 9 }).cola, 'Contra la IA · rango mixto');
  assert.deepEqual(historyRow({ puntos: 1, delta: 1, dur: 45, terr: 0.4, desglose: [] }).datos, ['45 s', '0,4 % del mapa']);
  assert.deepEqual(historyRow({ puntos: 1, delta: 1, dur: 3900, desglose: [] }).datos, ['1 h 5 min']);
});

test('la duración y el territorio se guardan con la partida, saneados', () => {
  const r = ranked(850, 1125);
  applyAiResult(r, { place: 4, of: 91 }, { partida: 'd1', dur: 754.6, terr: 12.3456 });
  assert.deepEqual([r.historial[0].dur, r.historial[0].terr], [755, 12.3]);
  applyAiResult(r, { place: 4, of: 91 }, { partida: 'd2' });
  assert.equal('dur' in r.historial[0], false, 'sin dato no se apunta nada');
  applyAiResult(r, { place: 4, of: 91 }, { partida: 'd3', dur: 1e9, terr: 400 });
  assert.deepEqual([r.historial[0].dur, r.historial[0].terr], [86400, 100]);
  applyAiResult(r, { place: 4, of: 91 }, { partida: 'd4', dur: NaN, terr: -3 });
  assert.equal('dur' in r.historial[0] || 'terr' in r.historial[0], false);
  // El final de la partida los pasa (lo que duró y el territorio máximo)
  assert.match(lee('src/main.js'), /const facts = result \? \{ dur: result\.seconds, terr: \(result\.maxShare \|\| 0\) \* 100 \} : \{\};/);
});

// -------------------------------------------------------------- la tabla

const fila = (id, nombre, puntos) => ({ id, nombre, puntos, temporada: '2026-6', partidas: 9 });
const TABLA = { available: true, myId: 'yo', rows: [fila('a', 'Aldara', 2900), fila('b', 'Bórea', 2400), fila('c', 'Boreal', 1900), fila('yo', 'Mía', 900), fila('z', 'Otra época', 800)].map((x, i) => (i === 4 ? { ...x, temporada: '2026-5' } : x)) };

test('la tabla completa es la de UNA cola: la de en línea es la oficial del servidor (nunca la otra en su lugar)', () => {
  // Sin servidor (o aún sin llegar), la de en línea no enseña filas, tenga lo que tenga la de la IA
  const sinServidor = ladderView({ available: false, rows: [] }, { cola: 'sala', temporada: '2026-6' });
  assert.equal(sinServidor.estado, 'no-disponible');
  assert.deepEqual(sinServidor.filas, []);
  const linea = ladderView(TABLA, { cola: 'sala', temporada: '2026-6' });
  assert.equal(linea.estado, 'ok', 'con su tabla, sus filas');
  assert.match(linea.vacio.titulo, /Nadie tiene rango en línea/);
  assert.equal(ladderView({ available: true, rows: [] }, { cola: 'sala', temporada: '2026-6' }).estado, 'vacia');
  const home = lee('src/home.js');
  const t = home.indexOf('  _ranksTable() {');
  assert.match(home.slice(t, t + 600), /const L = this\._ladderOf\(cola\);/, 'la tabla de ESA cola');
  const ia = ladderView(TABLA, { cola: 'ia', temporada: '2026-6' });
  assert.equal(ia.estado, 'ok');
  assert.deepEqual(ia.filas.map((f) => [f.puesto, f.row.id]), [[1, 'a'], [2, 'b'], [3, 'c'], [4, 'yo']], 'solo las de esta temporada');
  assert.deepEqual(ia.mio, { puesto: 4, de: 4 });
  assert.equal(ladderView({ available: false, rows: [] }, { cola: 'ia', temporada: '2026-6' }).estado, 'no-disponible');
  assert.equal(ladderView(null, { cola: 'ia', temporada: '2026-6' }).estado, 'no-disponible');
  assert.equal(ladderView(TABLA, { cola: 'ia', temporada: '2027-1' }).estado, 'vacia');
});

test('buscar en la tabla: sin tildes ni mayúsculas, y el puesto de cada uno no cambia', () => {
  const v = ladderView(TABLA, { cola: 'ia', temporada: '2026-6', busca: '  BORE ' });
  assert.deepEqual(v.filas.map((f) => [f.puesto, f.row.nombre]), [[2, 'Bórea'], [3, 'Boreal']]);
  assert.equal(v.total, 4);
  assert.deepEqual(v.mio, { puesto: 4, de: 4 }, 'tu puesto es el de la tabla entera, busques lo que busques');
  assert.deepEqual(ladderView(TABLA, { cola: 'ia', temporada: '2026-6', busca: 'mia' }).filas.map((f) => f.row.id), ['yo']);
  const nada = ladderView(TABLA, { cola: 'ia', temporada: '2026-6', busca: 'zzz' });
  assert.deepEqual([nada.estado, nada.filas.length, nada.total], ['ok', 0, 4]);
});

test('tu posición en la tabla, o por qué no sales', () => {
  const ia = ladderView(TABLA, { cola: 'ia', temporada: '2026-6' });
  const conLiga = ranked(900, 1100, 'ia', NOV);
  assert.equal(ownPosition(ia, conLiga), 'Tu puesto: 4.º de 4');
  assert.equal(ownPosition(ia, newRank(NOV)), 'Acaba la colocación para entrar en la tabla.');
  const sinMi = ladderView({ ...TABLA, myId: 'nadie' }, { cola: 'ia', temporada: '2026-6' });
  assert.match(ownPosition(sinMi, conLiga), /^Aún no apareces en la tabla/);
  const llena = ladderView({ available: true, myId: 'nadie', rows: Array.from({ length: LADDER_ROWS }, (_, i) => fila(`f${i}`, `N${i}`, 3000 - i)) }, { cola: 'ia', temporada: '2026-6' });
  assert.equal(ownPosition(llena, conLiga), `Fuera de los ${LADDER_ROWS} primeros`);
  // En línea cuenta lo que el servidor tiene confirmado, no el rango de este dispositivo
  const linea = ladderView(TABLA, { cola: 'sala', temporada: '2026-6' });
  assert.equal(onlinePosition(linea, { colocacion: 5, colocado: true, partidas: 9, puntos: 900 }), 'Tu puesto: 4.º de 4');
  const sinFila = ladderView({ ...TABLA, myId: 'nadie' }, { cola: 'sala', temporada: '2026-6' });
  assert.match(onlinePosition(sinFila, null), /aún no tienes ninguna/);
  assert.equal(onlinePosition(sinFila, { colocacion: 2, colocado: false, partidas: 2 }), `Colocación en la tabla: 2 de ${PLACEMENT_GAMES} partidas confirmadas.`);
  assert.match(onlinePosition(sinFila, { colocacion: 5, colocado: true, partidas: 7, puntos: 900 }), /aparecerá al actualizarse/);
  assert.equal(onlinePosition(ladderView({ available: false, rows: [] }, { cola: 'sala', temporada: '2026-6' }), null), '', 'sin servidor no hay puesto que decir');
  // Tu fila oficial solo se dice aparte si no coincide con tu rango
  const mio = ranked(900, 1100, 'online', NOV);
  assert.equal(officialLine({ temporada: mio.temporada, colocado: true, puntos: 900 }, mio), '');
  assert.equal(officialLine({ temporada: mio.temporada, colocado: true, puntos: 864 }, mio), 'En la tabla (partidas confirmadas): Plata IV · 64 PL');
  assert.equal(officialLine({ temporada: mio.temporada, colocado: false, puntos: 0 }, mio), '');
  assert.equal(officialLine({ temporada: '2026-5', colocado: true, puntos: 864 }, mio), '', 'de otra temporada no se compara');
  assert.equal(officialLine(null, mio), '');
  assert.equal(ownPosition(ladderView(null, { cola: 'ia', temporada: '2026-6' }), conLiga), '');
  // (el tope de filas es el del servidor)
  assert.match(lee('api/rangos.php'), new RegExp(`const MAX_FILAS = ${LADDER_ROWS};`));
});

// ------------------------------------------------------------ la página

test('la ventana del historial hereda la cola de la página, con su selector, la temporada y el resultado', () => {
  const html = lee('index.html');
  assert.match(html, /<div class="segmentos cp-hist-colas" id="cp-hist-colas" role="radiogroup" aria-label="Cola del historial"><\/div>/);
  assert.match(html, /<select id="cp-hist-temporada"><\/select>/);
  assert.match(html, /id="cp-hist-res" role="radiogroup" aria-label="Resultado"/);
  assert.match(html, /<p class="cp-hist-cuenta" id="cp-hist-cuenta" role="status"><\/p>/);
  assert.match(html, /id="cp-hist-mas" hidden>Ver más<\/button>/);
  const home = lee('src/home.js');
  // Al abrirla: la cola de la página y esta temporada, sin filtros
  assert.match(home, /Object\.assign\(this\._hist, \{ cola: this\.queue, temporada: '', resultado: 'todas', n: HISTORY_PAGE \}\);/);
  // Su selector cambia la cola de la VENTANA, no la de la página
  const i = home.indexOf("segmented($('cp-hist-colas')");
  assert.ok(i > 0);
  assert.equal(/_setQueue/.test(home.slice(i, home.indexOf('\n', i))), false);
  const j = home.indexOf('  _renderHistoryWindow() {');
  const cuerpo = home.slice(j, home.indexOf('\n  }\n', j));
  assert.match(cuerpo, /const r = H\.cola === 'sala' \? this\.profile\.rangoOnline : this\.profile\.rango;/);
  assert.match(cuerpo, /const all = filterHistory\(r, \{ temporada: H\.temporada, resultado: H\.resultado \}\);/);
  assert.match(cuerpo, /const row = historyRow\(h\);/);
  assert.equal(/_setQueue|this\.queue = /.test(cuerpo), false);
  // Con una temporada anterior, cómo acabó (no las cifras de la de ahora)
  assert.match(cuerpo, /\$\('cp-grafica'\)\.hidden = !current;/);
  assert.match(cuerpo, /card\('Acabaste en'/);
});

test('la tabla completa: selector de cola, tu puesto, buscador y cabeceras rotuladas', () => {
  const home = lee('src/home.js');
  const i = home.indexOf('  _ranksTable() {');
  const cuerpo = home.slice(i, home.indexOf('\n  // ------------------------------------------------------------- cabecera', i));
  assert.match(cuerpo, /const r = cola === 'sala' \? this\.profile\.rangoOnline : this\.profile\.rango;/, 'tu rango, el de esa cola');
  assert.match(cuerpo, /const view = ladderView\(L, \{ cola, temporada: r\.temporada, busca: this\._rankSearch \}\);/);
  assert.match(cuerpo, /const pos = cola === 'sala' \? onlinePosition\(view, L\.oficial\) : ownPosition\(view, r\);/);
  assert.match(cuerpo, /officialLine\(L\.oficial, r\)/, 'en línea, tu fila oficial si va por detrás de tu rango');
  assert.match(cuerpo, /segmented\(selector, \[\['ia', 'Contra la IA'\], \['sala', 'En línea'\]\], cola,/);
  assert.match(cuerpo, /type: 'search', id: 'tabla-buscar'/);
  assert.match(cuerpo, /text: 'Ir a mi fila'/);
  assert.match(cuerpo, /title: 'Puntos de liga dentro de su división \(de 0 a 100\)' \}, 'PL', el\('small', \{ text: ' de división' \}\)\)/);
  assert.match(cuerpo, /el\('td', \{ class: 'num', text: String\(puesto\) \}\)/, 'el puesto de la tabla entera, no el de la búsqueda');
  assert.match(cuerpo, /PL: puntos de liga dentro de su división/, 'en el móvil, la leyenda de las cabeceras abreviadas');
  // «Ver completa» abre la de la cola que estás mirando
  assert.match(home, /\$\('cp-top-ver'\)\?\.addEventListener\('click', \(\) => \{\s*this\.rankQueue = this\.queue;/);
  // Si llega la tabla mientras escribes, el buscador no pierde el cursor
  assert.match(home, /document\.activeElement\.id === 'tabla-buscar' \? \[document\.activeElement\.selectionStart, document\.activeElement\.selectionEnd\] : null;/);
});

test('T07: en pantallas táctiles, lo que se pulsa mide al menos 44 × 44 px', () => {
  const css = lee('css/estilo.css');
  const i = css.indexOf('/* Controles táctiles (C4).');
  assert.ok(i > 0);
  const bloque = css.slice(i);
  assert.match(bloque, /@media \(pointer: coarse\) \{/);
  // Los que crecen
  const crecen = bloque.match(/#inicio \.cp-colas button,[^{]*\{ min-height: 44px; \}/);
  assert.ok(crecen, 'los botones sueltos crecen a 44 px');
  for (const sel of ['.cp-colas button', '.cp-atajo', '.cp-am-pestanas button', '.cp-am-enlace', '.sub-pestanas button', '.celda-boton']) assert.ok(crecen[0].includes(sel), sel);
  // Los que amplían solo la zona que se toca: 2 × margen + su tamaño ≥ 44
  for (const [sel, margen, lado] of [['.volver', 3, 38], ['.vn-cerrar', 2, 40], ['.cp-info', 12, 20], ['.cp-ficha-ver', 9, 26], ['.cp-presumir', 7, 30]]) {
    assert.match(bloque, new RegExp(`#inicio \\${sel}::after \\{ inset: -${margen}px`), sel);
    assert.ok(lado + 2 * margen >= 44, `${sel}: ${lado + 2 * margen}px`);
  }
  assert.match(bloque, /#fin \.fin-botones > button \{ min-width: 44px; min-height: 44px; \}/);
  // Los filtros del historial y el buscador de la tabla, también
  assert.match(css, /\.cp-hist-colas button, \.tabla-colas button, \.cp-hist-temp select, \.cp-hist-res button \{ min-height: 44px; \}/);
  assert.match(css, /\.tabla-buscar \{[^}]*min-height: 44px;/);
  // El final de una clasificatoria, con un botón más: en el móvil, en dos filas (a 320 px no cabían en una)
  assert.match(bloque, /@media \(max-width: 480px\) \{\s*#fin \.fin-botones\.con-historial \{ flex-wrap: wrap; \}/);
  assert.match(lee('src/ui.js'), /classList\.toggle\('con-historial', !!a\.historial\);/);
});
