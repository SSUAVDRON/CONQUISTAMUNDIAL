// Competitivo, resultado y partida (C3). Lo que se comprueba:
//  · el desglose de los PL de una partida suma EXACTAMENTE lo que cambió tu
//    rango (redondeos, límites por partida, suelo de 0 puntos y escudo);
//  · el resultado en línea dice tu puesto entre las personas, aparte del
//    puesto entre todas las naciones, y los dos quedan en el historial;
//  · en colocación no hay desglose (no hay PL que explicar);
//  · la pantalla final de una clasificatoria ofrece «Buscar otra partida» y
//    «Ver historial», y el menú de pausa dice qué partida es y quién juega.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLACEMENT_GAMES, SHIELD_GAMES, applyAiResult, applyRoomResult, breakdownLines, divisionFloor, newRank, normalizeRank } from '../src/rangos.js';
import { PL_LINES, breakdownRows, matchLabel, resultPlaces } from '../src/competitivo-datos.js';

const lee = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
const ranked = (puntos, mmr = puntos / 2 + 700, modalidad = 'ia') => ({ ...newRank(new Date(), modalidad), colocacion: PLACEMENT_GAMES, partidas: 12, puntos, mejor: puntos, mmr });
const suma = (lineas) => lineas.reduce((a, l) => a + l.pl, 0);

// ------------------------------------------------------------ el desglose

test('el desglose suma exactamente el cambio: el redondeo se lo lleva la parte mayor', () => {
  // 10,4 + 3,4 − 2,4 = 11,4 → 11; por partes redondeadas daría 10 + 3 − 2 = 11
  assert.deepEqual(breakdownLines([{ id: 'humanos', valor: 10.4 }, { id: 'naciones', valor: 3.4 }, { id: 'nivel', valor: -2.4 }], 11.4, 11), [
    { id: 'humanos', pl: 10 }, { id: 'naciones', pl: 3 }, { id: 'nivel', pl: -2 },
  ]);
  // 10,4 + 3,4 + 2,4 = 16,2 → 16 (por partes: 15): el punto que falta va a la mayor
  const a = breakdownLines([{ id: 'humanos', valor: 10.4 }, { id: 'naciones', valor: 3.4 }, { id: 'nivel', valor: 2.4 }], 16.2, 16);
  assert.deepEqual(a, [{ id: 'humanos', pl: 11 }, { id: 'naciones', pl: 3 }, { id: 'nivel', pl: 2 }]);
  // −10,6 − 3,6 = −14,2 → −14 (por partes: −15): sobra uno, también a la mayor (en valor absoluto)
  const b = breakdownLines([{ id: 'humanos', valor: -10.6 }, { id: 'naciones', valor: -3.6 }], -14.2, -14);
  assert.deepEqual(b, [{ id: 'humanos', pl: -10 }, { id: 'naciones', pl: -4 }]);
  for (const [lineas, delta] of [[a, 16], [b, -14]]) assert.equal(suma(lineas), delta);
});

test('el desglose dice cuándo un límite o el escudo cambiaron el total', () => {
  // El límite por partida (−35): la diferencia va en su propia línea
  const tope = breakdownLines([{ id: 'puesto', valor: -46.2 }, { id: 'nivel', valor: 0 }], -46.2, -35);
  assert.deepEqual(tope.at(-1), { id: 'limite', pl: 11 });
  assert.equal(suma(tope), -35);
  // El escudo de división: la misma diferencia, con su nombre
  const escudo = breakdownLines([{ id: 'puesto', valor: -20 }], -20, -4, { shield: true });
  assert.deepEqual(escudo, [{ id: 'puesto', pl: -20 }, { id: 'escudo', pl: 16 }]);
  // Sin diferencia no hay línea de más
  assert.deepEqual(breakdownLines([{ id: 'puesto', valor: 12 }], 12, 12), [{ id: 'puesto', pl: 12 }]);
});

test('contra la IA: el desglose del resultado suma el cambio, en todo el abanico de puestos y rangos', () => {
  let casos = 0;
  for (const puntos of [0, 20, 330, 850, 1210, 1990, 2460, 2950]) {
    for (const mmr of [300, 900, 1125, 1700, 2600]) {
      for (const place of [1, 2, 12, 45, 90, 91]) {
        const r = ranked(puntos, mmr);
        const antes = r.puntos;
        const out = applyAiResult(r, { place, of: 91 }, { partida: `ia.${puntos}.${mmr}.${place}` });
        assert.ok(Array.isArray(out.desglose) && out.desglose.length >= 2, 'hay desglose');
        assert.equal(suma(out.desglose), out.delta, `${puntos} pts, MMR ${mmr}, puesto ${place}`);
        assert.equal(r.puntos - antes, out.delta);
        assert.equal(out.desglose[0].id, 'puesto');
        assert.ok(out.desglose.every((l) => PL_LINES[l.id] && Number.isInteger(l.pl)), 'líneas conocidas y enteras');
        // En el historial queda igual, en pares [id, pl]
        assert.deepEqual(r.historial[0].desglose, out.desglose.map((l) => [l.id, l.pl]));
        casos++;
      }
    }
  }
  assert.equal(casos, 240);
});

test('contra la IA: ganar lleva su línea de victoria; quedar último topa en el límite', () => {
  const gana = applyAiResult(ranked(850, 1125), { place: 1, of: 91 }, { partida: 'g' });
  assert.ok(gana.desglose.some((l) => l.id === 'victoria' && l.pl === 8));
  assert.ok(gana.delta > 0);
  const ultimo = applyAiResult(ranked(850, 1125), { place: 91, of: 91 }, { abandon: true, partida: 'u' });
  assert.equal(ultimo.delta, -35);
  assert.ok(ultimo.desglose.some((l) => l.id === 'limite' && l.pl > 0), 'el límite por partida se dice');
  assert.equal(ultimo.desglose.some((l) => l.id === 'victoria'), false);
});

test('el suelo de 0 puntos y el escudo de división salen en el desglose', () => {
  // A 10 puntos de 0: no se puede bajar más; la diferencia va como límite
  const suelo = ranked(10, 705);
  const a = applyAiResult(suelo, { place: 91, of: 91 }, { partida: 's' });
  assert.equal(suelo.puntos, 0);
  assert.equal(a.delta, -10);
  assert.equal(suma(a.desglose), -10);
  assert.equal(a.desglose.at(-1).id, 'limite');
  // Recién ascendido (con escudo): no baja de división y se dice que fue el escudo
  const r = { ...ranked(905, 1150), escudo: SHIELD_GAMES };
  const b = applyAiResult(r, { place: 91, of: 91 }, { partida: 'e' });
  assert.equal(b.shieldUsed, true);
  assert.equal(r.puntos, divisionFloor(905));
  assert.equal(b.delta, divisionFloor(905) - 905);
  assert.deepEqual(b.desglose.at(-1), { id: 'escudo', pl: b.delta - suma(b.desglose.slice(0, -1)) });
  assert.equal(suma(b.desglose), b.delta);
});

test('en línea: puesto entre las personas, aparte del puesto entre naciones, y desglose con sus dos partes', () => {
  // Cuatro personas y 41 naciones de la IA: quedas 7.º; una persona por delante, dos por detrás
  const r = ranked(850, 1125, 'online');
  const out = applyRoomResult(r, { place: 7, of: 45 }, [{ mmr: 1100, place: 3 }, { mmr: 1150, place: 20 }, { mmr: 1000, place: 0 }], { partida: 'sala.1' });
  assert.deepEqual(out.humanos, { place: 2, of: 4 });
  assert.deepEqual(r.historial[0].entre, [2, 4]);
  assert.deepEqual([r.historial[0].puesto, r.historial[0].de], [7, 45]);
  assert.deepEqual(out.desglose.slice(0, 2).map((l) => l.id), ['humanos', 'naciones']);
  assert.equal(suma(out.desglose), out.delta);
  assert.ok(out.desglose[0].pl > 0, 'dos de tres rivales por detrás: se gana frente a los jugadores');
  // El historial pasa por normalizeRank (guardar y volver a abrir) sin perder nada
  const vuelto = normalizeRank(JSON.parse(JSON.stringify(r)), 'online');
  assert.deepEqual(vuelto.historial[0].entre, [2, 4]);
  assert.deepEqual(vuelto.historial[0].desglose, out.desglose.map((l) => [l.id, l.pl]));
});

test('en línea: el desglose suma el cambio con cualquier reparto de rivales', () => {
  const salas = [
    [{ mmr: 1000, place: 41 }],
    [{ mmr: 1600, place: 1 }],
    [{ mmr: 900, place: 2 }, { mmr: 2000, place: 30 }, { mmr: 1300, place: 0 }],
    Array.from({ length: 7 }, (_, i) => ({ mmr: 800 + i * 150, place: 3 + i * 5 })),
  ];
  for (const humans of salas) {
    for (const place of [1, 2, 10, 25, 42]) {
      for (const [puntos, mmr] of [[0, 400], [850, 1125], [1500, 1900], [2950, 2400]]) {
        const r = ranked(puntos, mmr, 'online');
        const out = applyRoomResult(r, { place, of: 42 }, humans, { partida: `s.${humans.length}.${place}.${puntos}` });
        assert.equal(suma(out.desglose), out.delta, `${humans.length} rivales, puesto ${place}, ${puntos} pts`);
        assert.equal(out.humanos.of, humans.length + 1);
        assert.ok(out.humanos.place >= 1 && out.humanos.place <= out.humanos.of);
      }
    }
  }
});

test('en colocación no hay desglose: esas partidas no dan PL', () => {
  const ia = newRank(new Date(), 'ia');
  const a = applyAiResult(ia, { place: 5, of: 91 }, { partida: 'c1' });
  assert.equal(a.placing, true);
  assert.equal(a.desglose, undefined);
  assert.equal(ia.historial[0].desglose, undefined);
  const linea = newRank(new Date(), 'online');
  const b = applyRoomResult(linea, { place: 5, of: 45 }, [{ mmr: 1000, place: 9 }], { partida: 'c2' });
  assert.equal(b.desglose, undefined);
  assert.deepEqual(b.humanos, { place: 1, of: 2 }, 'el puesto entre jugadores sí se dice');
  assert.deepEqual(linea.historial[0].entre, [1, 2]);
});

// ------------------------------------------------- lo que dice la pantalla

test('las filas del desglose: rótulos claros, signo y sin líneas que no movieron nada', () => {
  const filas = breakdownRows([['humanos', 23], ['naciones', -9], ['nivel', 0]]);
  assert.deepEqual(filas, [
    { id: 'humanos', label: 'Frente a los jugadores', pl: 23, texto: '+23' },
    { id: 'naciones', label: 'Puesto entre naciones', pl: -9, texto: '−9' },
  ]);
  // Acepta también las líneas tal como salen del resultado, y calla las desconocidas
  assert.deepEqual(breakdownRows([{ id: 'puesto', pl: 0 }, { id: 'victoria', pl: 8 }, { id: 'inventada', pl: 4 }]).map((f) => `${f.label}: ${f.texto}`), [
    'Puesto frente a lo esperado: 0', 'Victoria: +8',
  ]);
  assert.deepEqual(breakdownRows(undefined), []);
  assert.deepEqual(breakdownRows('nada'), []);
  assert.equal(PL_LINES.limite, 'Límite por partida');
  assert.equal(PL_LINES.escudo, 'Escudo de división');
});

test('tus puestos se dicen sin ambigüedad: entre jugadores y entre naciones', () => {
  assert.deepEqual(resultPlaces({ puesto: 7, de: 45, entre: [2, 4] }), [
    { id: 'jugadores', texto: '2.º de 4 jugadores' },
    { id: 'naciones', texto: '7.º de 45 naciones' },
  ]);
  // Contra la IA no hay más personas: solo el puesto entre naciones
  assert.deepEqual(resultPlaces({ puesto: 91, de: 91 }), [{ id: 'naciones', texto: '91.º de 91 naciones' }]);
  assert.deepEqual(resultPlaces({ puesto: 0, de: 0 }), []);
  assert.deepEqual(resultPlaces(null), []);
});

test('el menú de pausa dice qué partida es y quién juega (personas y naciones de la IA)', () => {
  assert.deepEqual(matchLabel({ modo: 'clasif-ia', humanos: 1, ia: 90, dificultad: 'Normal' }), { titulo: 'Clasificatoria contra la IA', detalle: 'Tú contra 90 naciones de la IA (Normal)' });
  assert.deepEqual(matchLabel({ modo: 'clasif-linea', humanos: 2, ia: 40 }), { titulo: 'Clasificatoria en línea · beta', detalle: '2 jugadores y 40 naciones de la IA' });
  assert.equal(matchLabel({ modo: 'publica', humanos: 6, ia: 1 }).detalle, '6 jugadores y 1 nación de la IA');
  assert.equal(matchLabel({ modo: 'linea', humanos: 3, ia: 0 }).detalle, '3 jugadores');
  assert.equal(matchLabel({ modo: 'normal', humanos: 1, ia: 30, dificultad: 'Difícil' }).titulo, 'Partida contra la IA');
  assert.equal(matchLabel().titulo, 'Partida contra la IA');
  const html = lee('index.html');
  assert.match(html, /<p class="mp-modo" id="mp-modo"><strong id="mp-modo-tit"><\/strong><span id="mp-modo-det"><\/span><\/p>/);
  const main = lee('src/main.js');
  assert.match(main, /modo: state\.ranked === 'sala' \? 'clasif-linea' : state\.ranked \? 'clasif-ia' : state\.pubPlaying \? 'publica' : state\.online \? 'linea' : 'normal'/);
  assert.match(main, /document\.getElementById\('mp-modo-tit'\)\.textContent = label\.titulo;/);
});

// ----------------------------------------------------- la pantalla final

test('la pantalla final enseña puestos y desglose debajo del rango', () => {
  const fin = lee('src/rango-fin.js');
  assert.match(fin, /const places = resultPlaces\(last\);/);
  assert.match(fin, /showDetail\(o\.placementDone \? \[\] : breakdownRows\(o\.desglose\)\);/);
  assert.match(fin, /if \(o\.abandon\) ul\.append\(el\('li', 'fr-puesto fr-p-retirada', 'Te retiraste'\)\);/);
  assert.match(fin, /el\('dt', 'fr-total', 'Total'\)/, 'el total a la vista');
  assert.match(fin, /Partida de colocación: no da PL/);
  const css = lee('css/estilo.css');
  for (const sel of ['.fr-detalle', '.fr-puestos', '.fr-desglose', '.mp-modo']) assert.ok(css.includes(`${sel} {`) || css.includes(`${sel},`), sel);
});

test('una clasificatoria acaba con «Buscar otra partida» y «Ver historial»', () => {
  const html = lee('index.html');
  assert.match(html, /<button type="button" id="fin-historial" hidden>Ver historial<\/button>/);
  const ui = lee('src/ui.js');
  assert.match(ui, /\$\('fin-historial'\)\.addEventListener\('click', \(\) => this\.handlers\.onRankedHistory\?\.\(\)\);/);
  assert.match(ui, /set\('fin-historial', a\.historial \|\| \{ hidden: true \}, 'Ver historial'\);/, 'fuera de una clasificatoria, oculto');
  const main = lee('src/main.js');
  const i = main.indexOf('function endActions(ended) {');
  assert.ok(i > 0);
  const cuerpo = main.slice(i, main.indexOf('\n}\n', i));
  assert.match(cuerpo, /if \(state\.ranked && !state\.pubPlaying\) \{/);
  assert.match(cuerpo, /a\.nueva = \{ label: 'Buscar otra partida'/);
  assert.match(cuerpo, /a\.historial = \{ label: 'Ver historial'/);
  // Las tres pantallas finales (fin de la partida, eliminado y el invitado que espera) usan esos botones
  assert.equal((main.match(/endActions\((true|false)\)/g) || []).length, 3);
  assert.equal(/extra\.actions = onlineEndActions\(/.test(main), false);
});

test('«Buscar otra partida» en línea vuelve a la cola (no hay revancha de sala en una clasificatoria)', () => {
  const main = lee('src/main.js');
  assert.match(main, /onRematch\(\) \{\s*\/\/[^\n]*\n\s*if \(state\.online && state\.ranked === 'sala'\) \{\s*rankedNext\('buscar'\);\s*return;\s*\}/);
  const i = main.indexOf('function rankedNext(what) {');
  const cuerpo = main.slice(i, main.indexOf('\n}\n', i));
  // Si sigues en pie, salir es retirarte (cuenta tu puesto); luego, a Competitivo en tu cola
  assert.match(cuerpo, /if \(wasOnline && stillPlaying\(\) && !state\.coop\) humanIntent\(\{ type: 'surrender' \}\);/);
  assert.match(cuerpo, /home\.showRanked\(queue, what === 'historial' \? 'historial' : ''\);/);
  assert.match(cuerpo, /if \(what === 'buscar' && queue === 'sala' && !state\.mm && !state\.sala\) toggleMatchmaking\(\);/);
  // Contra la IA, «Buscar otra partida» empieza otra clasificatoria (no repite la misma partida)
  assert.match(main, /if \(state\.lastOpts\.ranked === 'ia'\) startRanked\(\);/);
  // Y «Ver historial» abre el de la cola de la partida, sin portón
  const home = lee('src/home.js');
  assert.match(home, /showRanked\(queue, ventana = ''\) \{\s*this\.go\('competitivo', \{ replace: true, porton: false \}\);/);
  // La ventana espera al «atrás» del navegador que saca de la partida: abierta antes, ese «atrás» la cerraba al momento
  assert.match(home, /if \(cur\.n > 0\) \{[^}]*this\._backPending = true;\s*history\.back\(\);/);
  assert.match(home, /if \(ventana\) \{\s*this\.afterBack\(\(\) => \{/);
  assert.match(home, /window\.addEventListener\('popstate', \(e\) => \{\s*this\._onPop\(e\.state\);\s*this\._backArrived\(\);/);
  // (sin «atrás» pendiente se abre ya; con él, cuando llega o, si el navegador no avisa, al rato)
  const i2 = home.indexOf('  afterBack(fn) {');
  const espera = new Function('fn', `const o = { _backPending: this.p, afterBack(fn) {${home.slice(home.indexOf('{', i2) + 1, home.indexOf('\n  }\n', i2))}}, _backArrived() { this._backPending = false; const f = this._afterBack; this._afterBack = null; f?.(); } }; o.afterBack(fn); return o;`);
  let abiertas = 0;
  espera.call({ p: false }, () => abiertas++);
  assert.equal(abiertas, 1, 'sin «atrás» pendiente, al momento');
  const o = espera.call({ p: true }, () => abiertas++);
  assert.equal(abiertas, 1, 'con «atrás» pendiente, espera');
  o._backArrived();
  o._backArrived();
  assert.equal(abiertas, 2, 'y se abre una sola vez cuando llega');
  assert.match(main, /onRankedHistory\(\) \{\s*if \(state\.ranked\) rankedNext\('historial'\);\s*\}/);
});
