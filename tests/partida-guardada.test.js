// La foto de una partida para seguirla tras recargar (plan de lanzamiento, 0.2).
// Que revivida siga exactamente igual, en partida-guardada-sigue.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMap, loadRealMap } from '../src/map.js';
import { stateHash } from '../src/multiplayer.js';
import { NO_SE_GUARDA, abreFicha, fotografia, guardaGrabacion, hazGuardada, revive, reviveGrabacion } from '../src/partida-guardada.js';
import { Grabador, placement } from '../src/resumen.js';
import { avanza, partida } from './ayuda-foto.js';

const { map, countries } = loadRealMap('mediterraneo');

test('hacer la foto no cambia la partida', () => {
  const a = partida(map, countries);
  const b = partida(map, countries);
  for (let i = 0; i < 6; i++) {
    avanza(a, 150);
    avanza(b, 150);
    fotografia(a);
  }
  assert.equal(stateHash(a), stateHash(b));
  assert.deepEqual(fotografia(a), fotografia(b));
});

test('todo lo que tiene la partida se guarda o está apuntado como que no hace falta', () => {
  const game = partida(map, countries);
  avanza(game, 1500);
  const foto = fotografia(game);
  const faltan = Object.keys(game).filter((k) => !(k in foto.juego) && !NO_SE_GUARDA.has(k));
  assert.deepEqual(faltan, []);
  // Algo que no se sabe guardar no se pierde en silencio
  game.invento = new (class Invento {})();
  assert.throws(() => fotografia(game), /Invento/);
  game.invento = () => 1;
  assert.throws(() => fotografia(game), /invento/);
});

test('ocupa poco y se hace deprisa', () => {
  const game = partida(map, countries);
  avanza(game, 1500);
  const t = performance.now();
  const foto = fotografia(game);
  assert.ok(performance.now() - t < 400, 'tarda demasiado');
  let bytes = 0;
  const vistos = new Set();
  const mira = (o) => {
    if (!o || typeof o !== 'object' || vistos.has(o)) return;
    vistos.add(o);
    if (ArrayBuffer.isView(o)) bytes += o.byteLength;
    else if (o instanceof Map) for (const [k, v] of o) mira(k), mira(v);
    else for (const v of Object.values(o)) mira(v), (bytes += 8);
  };
  mira(foto);
  assert.ok(bytes < 4e6, `${bytes} bytes`);
});

test('a mitad de un turno (la página lo reparte entre fotogramas), se acaba el turno antes', () => {
  const seguida = partida(map, countries);
  avanza(seguida, 1300);
  let vueltas = 0;
  while (seguida.tickPart(0) && vueltas++ < 500);
  assert.ok(seguida.midTick, 'hay un turno a medias');
  assert.throws(() => fotografia(seguida), /turno/);
  const { foto } = structuredClone(hazGuardada(seguida, { mapa: 'mediterraneo', semilla: 7 }, { reglas: 'r1' }));
  assert.ok(!seguida.midTick);
  const retomada = revive(foto, map);
  avanza(seguida, 300);
  avanza(retomada, 300);
  assert.deepEqual(fotografia(retomada), fotografia(seguida));
});

test('lo guardado solo se ofrece si es de estas reglas, reciente y está entero', () => {
  const game = partida(map, countries);
  avanza(game, 900);
  const ahora = Date.now();
  const { ficha, foto } = structuredClone(hazGuardada(game, { mapa: 'mediterraneo', semilla: 7, extra: { titulo: 'x' } }, { reglas: 'r1', ahora }));
  const bien = abreFicha(ficha, { reglas: 'r1', ahora: ahora + 1000 });
  assert.equal(bien.mapa, 'mediterraneo');
  assert.equal(bien.semilla, 7);
  assert.equal(bien.segundos, 60, 'lo jugado, sin contar el elegir sitio');
  assert.deepEqual(bien.puesto, placement(game, game.human));
  assert.deepEqual(bien.extra, { titulo: 'x' });
  assert.equal(ficha.en, foto.en, 'la ficha y la foto son la misma');
  assert.equal(stateHash(revive(foto, map)), stateHash(game));
  assert.equal(abreFicha(ficha, { reglas: 'r2', ahora }), null, 'otras reglas');
  assert.equal(abreFicha(ficha, { reglas: 'r1', ahora: ahora + 8 * 24 * 3600e3 }), null, 'de hace una semana');
  assert.equal(abreFicha(ficha, { reglas: 'r1', ahora: ahora - 3600e3 }), null, 'del futuro');
  for (const malo of [null, undefined, 3, 'x', {}, { ...ficha, mapa: 'no-existe' }, { ...ficha, extra: null }]) assert.equal(abreFicha(malo, { reglas: 'r1', ahora }), null);
  // Un mapa que no es el suyo, o las casillas a medias: se dice, no se juega algo roto
  assert.throws(() => revive(foto, generateMap(360, 210, 5)));
  assert.throws(() => revive(null, map));
  const rota = structuredClone(foto);
  rota.casillas.owner = rota.casillas.owner.slice(0, 40);
  assert.throws(() => revive(rota, map));
});

test('la grabación para la pantalla final también sigue: gráficas, fotos y momentos', () => {
  const game = partida(map, countries);
  const rec = new Grabador(game, game.human);
  game.onEvent = (e) => rec.onEvent(e);
  const graba = (g, r, n) => {
    for (let i = 0; i < n; i++) {
      g.tick();
      r.update();
    }
  };
  graba(game, rec, 1500);
  const foto = structuredClone(fotografia(game));
  const guardado = structuredClone(guardaGrabacion(rec));
  const otra = revive(foto, map);
  const rec2 = reviveGrabacion(guardado, otra);
  otra.onEvent = (e) => rec2.onEvent(e);
  graba(game, rec, 900);
  graba(otra, rec2, 900);
  assert.ok(rec.snaps.length > 5 && rec.samples.length > 50);
  for (const k of ['samples', 'snaps', 'moments', 'names', 'snapEvery', 'nextSample', 'nextSnap', '_keys']) assert.deepEqual(rec2[k], rec[k], k);
  assert.equal(rec2.human, otra.human);
  // Sin grabación guardada (o rota) se sigue igual, grabando desde aquí
  assert.equal(reviveGrabacion(null, otra).samples.length, 0);
  assert.equal(reviveGrabacion({ snaps: [{ t: 1, c: new Uint16Array([1, 2]) }] }, otra).snaps.length, 0);
});
