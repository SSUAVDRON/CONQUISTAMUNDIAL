// Competitivo, estados claros (C1): lo que la página dice de cada cola
// (src/competitivo-datos.js). Cada cola enseña solo su tabla, los PL de una
// fila se rotulan igual en todas partes, en colocación no se promete ningún
// premio, se dice quién es persona y quién IA, la cola en línea va marcada
// como beta y, si no hay nadie más buscando, se avisa y se OFRECE la otra cola.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LONELY_AFTER_MS, LONELY_NOTICE, ONLINE_BETA, boardRows, queueBoard, queueGame, queueLabel, rankCell, rewardStatus, searchStatus } from '../src/competitivo-datos.js';
import { LEAGUES, PLACEMENT_GAMES, RANKED_AI, RANKED_ROOM, newRank, seasonReward } from '../src/rangos.js';
import { MATCH_SEATS } from '../src/emparejamiento.js';

const lee = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');

/** Una tabla de la temporada con `n` filas (la tuya, `mia`). */
function tabla(n, mia = -1) {
  return { available: true, myId: mia >= 0 ? `j${mia}` : '', rows: Array.from({ length: n }, (_, i) => ({ id: `j${i}`, nombre: `N${i}`, puntos: 2000 - i * 100, temporada: '2026-6' })) };
}

test('cada cola enseña solo su tabla: la de en línea es la oficial del servidor (no la de la IA)', () => {
  const ia = queueBoard('ia');
  const sala = queueBoard('sala');
  assert.equal(ia.publicada, true);
  assert.equal(sala.publicada, true, 'desde C5, con las partidas que confirma otro participante');
  assert.notEqual(ia.subtitulo, sala.subtitulo, 'el título dice de qué cola es');
  assert.match(ia.subtitulo, /contra la IA/);
  assert.match(sala.subtitulo, /en línea/);
  assert.match(sala.vacio.texto, /confirma otro participante/, 'se dice qué cuenta en ella');
  assert.match(sala.nota, /confirma otro participante/);
  assert.match(sala.fuera.texto, /se guarda/, 'sin servidor (el enlace de Claude), el rango en línea no se pierde');
  assert.equal(ia.fuera, null);
  // Cada cola lee SU tabla: con la de la IA cargada, la de en línea (aún sin llegar) no enseña ni una fila
  const home = lee('src/home.js');
  assert.match(home, /_ladderOf\(queue\) \{\s*return queue === 'sala' \? this\.ladderOnline : this\.ladder;/);
  assert.match(home, /_renderTop\(r\) \{\s*const box = \$\('cp-top'\);\s*const L = this\._ladderOf\(this\.queue\);/);
  assert.deepEqual(boardRows({ available: false, rows: [] }, 'sala', '2026-6'), []);
  assert.equal(boardRows(tabla(8), 'sala', '2026-6').length, 5, 'con su tabla, sus filas');
  assert.equal(boardRows(tabla(8), 'ia', '2026-6').length, 5);
});

test('la ficha de la tabla: los cinco primeros de la temporada y, si vas más abajo, tu fila', () => {
  const filas = boardRows(tabla(8, 6), 'ia', '2026-6');
  assert.deepEqual(filas.map(([row, i]) => [row.id, i]), [['j0', 0], ['j1', 1], ['j2', 2], ['j3', 3], ['j4', 4], ['j6', 6]]);
  assert.equal(boardRows(tabla(8, 2), 'ia', '2026-6').length, 5, 'entre los cinco, no se repite');
  assert.deepEqual(boardRows(tabla(8), 'ia', '2026-5'), [], 'solo las de esta temporada');
  assert.deepEqual(boardRows({ available: false, rows: tabla(3).rows }, 'ia', '2026-6'), [], 'sin tabla disponible');
  assert.deepEqual(boardRows(null, 'ia', '2026-6'), []);
});

test('el rango de una fila: liga, división y los PL de esa división (no los puntos totales)', () => {
  assert.deepEqual(rankCell(187), { liga: 'Hierro III', pl: 87, texto: 'Hierro III · 87 PL' });
  assert.equal(rankCell(0).texto, 'Hierro IV · 0 PL');
  assert.equal(rankCell(1210).texto, 'Oro IV · 10 PL');
  assert.equal(rankCell(2456).texto, 'Maestro · 56 PL', 'las ligas de élite no tienen división');
  // La ficha de Competitivo y la tabla completa dicen lo mismo de una fila
  const home = lee('src/home.js');
  assert.equal(/formatNumber\(row\.puntos\)\} PL/.test(home), false, 'ya no se rotulan como PL los puntos totales');
  assert.match(home, /const cell = rankCell\(row\.puntos\)/);
  assert.match(home, /el\('td', \{ class: 'num', text: String\(rk\.pl\) \}\)/, 'la tabla completa: PL de la división');
});

test('el premio de la temporada: en colocación no se promete ninguna cifra', () => {
  const r = newRank(new Date('2026-12-06T12:00:00Z'));
  const col = rewardStatus(r);
  assert.equal(col.estado, 'colocacion');
  assert.equal(col.coins, 0);
  assert.equal(col.best, -1, 'ninguna liga marcada como tuya');
  assert.equal(col.titulo, 'Completa tu colocación');
  for (const t of [col.titulo, col.texto, col.nota]) assert.equal(/🪙|\b150\b/.test(t), false, t);
  assert.match(col.texto, new RegExp(`faltan ${PLACEMENT_GAMES} partidas`));
  assert.match(col.nota, new RegExp(`0 de ${PLACEMENT_GAMES}`));
  r.colocacion = PLACEMENT_GAMES - 1;
  r.partidas = PLACEMENT_GAMES - 1;
  r.puntos = 900; // (aunque ya tenga puntos de la temporada pasada)
  assert.equal(rewardStatus(r).estado, 'colocacion');
  assert.match(rewardStatus(r).texto, /falta 1 partida/);
});

test('el premio de la temporada: con liga, lo de la mejor alcanzada y lo que da la siguiente', () => {
  const r = Object.assign(newRank(), { colocacion: PLACEMENT_GAMES, partidas: 9, puntos: 830, mejor: 1250 });
  const s = rewardStatus(r);
  assert.equal(s.estado, 'liga');
  assert.equal(s.best, 3, 'cuenta la mejor liga de la temporada (Oro), no la de ahora');
  assert.equal(s.coins, seasonReward(1250).coins);
  assert.match(s.texto, /Por llegar a Oro · en Platino, 🪙 /);
  assert.match(s.nota, /por haber llegado a Oro/);
  const cima = rewardStatus(Object.assign(newRank(), { colocacion: PLACEMENT_GAMES, partidas: 30, puntos: 2900, mejor: 2900 }));
  assert.equal(cima.best, LEAGUES.length - 1);
  assert.equal(cima.texto, 'Por llegar a Challenger', 'en la cima no hay liga siguiente');
});

test('la partida de cada cola dice quién es persona y quién IA', () => {
  const sala = queueGame('sala', { mapa: 'Mundo' });
  assert.equal(sala.corta, `🗺 Mundo · hasta ${MATCH_SEATS} jugadores · ${RANKED_ROOM.bots} naciones de la IA`);
  assert.match(sala.larga, new RegExp(`hasta ${MATCH_SEATS} jugadores y ${RANKED_ROOM.bots} naciones de la IA`));
  const ia = queueGame('ia', { mapa: 'Mundo', dificultad: 'Normal' });
  assert.equal(ia.corta, `🗺 Mundo · ${RANKED_AI.bots} naciones de la IA · dificultad Normal`);
  assert.match(ia.larga, new RegExp(`tú contra ${RANKED_AI.bots} naciones de la IA`));
  // Ninguna deja «N naciones» a secas (no se sabía si contaba a las personas)
  for (const t of [sala.corta, sala.larga, ia.corta, ia.larga]) assert.equal(/naciones(?! de la IA)/.test(t), false, t);
  assert.equal(/naciones · hasta 8 jugadores/.test(lee('src/home.js')), false);
});

test('la cola en línea va marcada como beta: en el selector, junto a su rango, en la guía y en el resultado', () => {
  assert.equal(queueLabel('ia'), 'contra la IA');
  assert.equal(queueLabel('sala'), 'en línea');
  assert.equal(queueLabel('sala', { beta: true }), 'en línea · beta');
  assert.equal(queueLabel('ia', { beta: true }), 'contra la IA', 'la cola contra la IA no está en pruebas');
  assert.match(ONLINE_BETA.texto, /en pruebas/);
  assert.match(ONLINE_BETA.texto, /se guarda/);
  assert.match(ONLINE_BETA.texto, /solo cuentan las partidas que confirma otro participante/);
  assert.match(ONLINE_BETA.texto, /todavía no repite la partida/, 'se dice lo que el servidor aún no hace');
  const home = lee('src/home.js');
  assert.match(home, /\$\('cp-colas'\)\.children\[1\]\.append\(el\('span', \{ class: 'cp-beta'/, 'en el selector de cola');
  assert.match(home, /\$\('cp-cola-rango'\)\.replaceChildren\([^;]*cp-beta/, 'junto a «Tu rango en línea»');
  assert.match(lee('src/competitivo-ui.js'), /rule\('ojo', 'En pruebas \(beta\)', ONLINE_BETA\.texto\)/, 'en la guía de los PL');
  assert.match(lee('src/rango-fin.js'), /queueLabel\(online \? 'sala' : 'ia', \{ beta: true \}\)/, 'en el resultado');
});

test('cola vacía: tras un rato sin nadie más se avisa; con alguien más, nunca', () => {
  assert.deepEqual(searchStatus(null), { gente: '', sola: false });
  assert.deepEqual(searchStatus({ waited: 2000, inQueue: 1 }), { gente: 'solo tú en cola', sola: false });
  assert.equal(searchStatus({ waited: LONELY_AFTER_MS - 1, inQueue: 1 }).sola, false);
  assert.equal(searchStatus({ waited: LONELY_AFTER_MS, inQueue: 1 }).sola, true);
  assert.deepEqual(searchStatus({ waited: 10 * LONELY_AFTER_MS, inQueue: 3 }), { gente: '3 en cola', sola: false });
  assert.ok(LONELY_AFTER_MS >= 30000 && LONELY_AFTER_MS <= 90000, 'ni al instante ni cuando ya te has ido');
  assert.match(LONELY_NOTICE.texto, /otra cola, con su propio rango/);
});

test('la cola contra la IA se OFRECE: solo se cambia al pulsar su botón (nunca sola)', () => {
  const home = lee('src/home.js');
  const html = lee('index.html');
  assert.match(html, /<div class="cp-sola" id="cp-sola" role="status" hidden>/);
  assert.match(html, /id="cp-sola-seguir"/);
  assert.match(html, /id="cp-sola-ia"/);
  // El cambio de cola está en el botón…
  assert.match(home, /\$\('cp-sola-ia'\)\.addEventListener\('click', \(\) => \{[^}]*this\._setQueue\('ia'\);/);
  // …y ni pintar la cola ni recibir el estado de la búsqueda cambian de cola
  const cuerpo = (nombre) => {
    const i = home.indexOf(`\n  ${nombre}(`);
    assert.ok(i >= 0, nombre);
    return home.slice(i, home.indexOf('\n  }\n', i));
  };
  for (const fn of ['renderQueue', 'setSearch']) assert.equal(/_setQueue\(|onRanked|onFindMatch/.test(cuerpo(fn)), false, fn);
  // «Seguir buscando» solo quita el aviso (la búsqueda sigue)
  assert.match(home, /\$\('cp-sola-seguir'\)\.addEventListener\('click', \(\) => \{\s*this\._solaVista = true;\s*this\.renderQueue\(\);\s*\}\);/);
});

test('la ficha de la tabla usa la de la cola elegida y dice su cola', () => {
  const home = lee('src/home.js');
  assert.match(home, /const board = queueBoard\(this\.queue\);/);
  assert.match(home, /const rows = boardRows\(L, this\.queue, r\.temporada\);/);
  assert.equal(/Tabla de la cola contra la IA: la de en línea/.test(home), false, 'ya no se enseña la tabla de la IA con una nota');
  assert.match(lee('index.html'), /<h2 id="cp-top-tit">Clasificación<small>Cola contra la IA<\/small><\/h2>/);
});
