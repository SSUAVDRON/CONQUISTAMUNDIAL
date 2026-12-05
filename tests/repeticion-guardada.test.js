// Repeticiones guardadas (documento de gameplay, 07): la repetición del mapa,
// comprimida, para verla después desde el historial.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REPLAY_KEEP, REPLAY_VERSION, clearReplays, decodeSnap, encodeSnap, loadReplay, packReplay, replayBytes, replayIds, replaysToDrop, saveReplay, unpackReplay } from '../src/repeticion-guardada.js';
import { Grabador, WATER } from '../src/resumen.js';
import { canDeliverFiles, videoStepMs, videoType, youText } from '../src/repeticion-ui.js';
import { Game } from '../src/game.js';
import { generateMap } from '../src/map.js';
import { DEFAULT_RULES } from '../src/config.js';

/** Una partida corta de verdad, grabada. */
function recorded(ticks = 1500) {
  const map = generateMap(160, 110, 9);
  const game = new Game({ map, seed: 11, rules: { ...DEFAULT_RULES } });
  const yo = game.addPlayer('Ana', [40, 120, 255], true);
  game.human = yo;
  game.addBots(10, 'normal', null);
  game.addColonies(3);
  game.start();
  game.spawnPlayer(yo, game.findSpawnTile());
  const rec = new Grabador(game, yo);
  game.onEvent = (e) => rec.onEvent(e);
  for (let i = 0; i < ticks && game.phase !== 'ended'; i++) {
    game.tick();
    rec.update();
  }
  rec.finish();
  return { game, yo, rec };
}

test('fotos: por tramos, y las siguientes solo con lo que cambia', () => {
  const a = Uint16Array.from([WATER, WATER, WATER, 0, 0, 3, 3, 3, 3, 7]);
  const code = encodeSnap(a);
  assert.deepEqual([...code], [WATER, 3, 0, 2, 3, 4, 7, 1]);
  assert.deepEqual([...decodeSnap(code, a.length)], [...a]);
  // Cambian dos casillas: el resto es «igual que antes»
  const b = Uint16Array.from(a);
  b[3] = 3;
  b[9] = 3;
  const delta = encodeSnap(b, a);
  assert.deepEqual([...delta], [0xfffe, 3, 3, 1, 0xfffe, 5, 3, 1], 'igual ×3, un 3, igual ×5, un 3');
  assert.deepEqual([...decodeSnap(delta, b.length, a)], [...b]);
  // Sin cambios, un solo tramo
  assert.equal(encodeSnap(a, a).length, 2);
  // Un tramo de más de 65535 casillas se parte
  const big = new Uint16Array(140000).fill(5);
  const bc = encodeSnap(big);
  assert.equal(bc.length, 6);
  assert.deepEqual(decodeSnap(bc, big.length).every((v) => v === 5), true);
});

test('fotos: lo que no cuadra no se dibuja', () => {
  assert.equal(decodeSnap(Uint16Array.from([1, 5]), 4), null, 'faltan casillas');
  assert.equal(decodeSnap(Uint16Array.from([1, 5]), 3), null, 'sobran');
  assert.equal(decodeSnap(Uint16Array.from([1, 0, 1, 4]), 4), null, 'tramo vacío');
  assert.equal(decodeSnap(Uint16Array.from([1, 2, 3]), 2), null, 'a medias');
  assert.equal(decodeSnap(Uint16Array.from([0xfffe, 4]), 4), null, '«igual que antes» sin foto anterior');
  assert.equal(decodeSnap(null, 4), null);
});

test('una partida de verdad: se guarda en poco sitio y vuelve idéntica', () => {
  const { yo, rec } = recorded();
  assert.ok(rec.snaps.length >= 10, `fotos: ${rec.snaps.length}`);
  const pack = packReplay(rec, { id: 1765000000000, info: { mapa: 'mundo', resultado: 'derrota', duracion: 120, nombre: 'Ana' } });
  assert.equal(pack.v, REPLAY_VERSION);
  assert.equal(pack.yo, yo.id);
  const raw = rec.snaps.length * rec.sw * rec.sh * 2;
  assert.ok(replayBytes(pack) < raw / 8, `${replayBytes(pack)} de ${raw} bytes`);
  // Pasa por el almacén (copia estructurada) y vuelve
  const back = unpackReplay(structuredClone(pack));
  assert.equal(back.snaps.length, rec.snaps.length);
  assert.deepEqual([back.sw, back.sh, back.meId, back.id], [rec.sw, rec.sh, yo.id, 1765000000000]);
  for (let i = 0; i < rec.snaps.length; i++) {
    assert.equal(back.snaps[i].t, Math.round(rec.snaps[i].t));
    assert.deepEqual(back.snaps[i].data, rec.snaps[i].data, `foto ${i}`);
  }
  // Los colores de quien sale en las fotos, y tu territorio y puesto en cada una
  const pal = back.palette();
  assert.deepEqual(pal.get(yo.id), yo.color);
  const seen = new Set(rec.snaps.flatMap((s) => [...new Set(s.data)]).filter((v) => v && v !== WATER));
  for (const id of seen) assert.ok(pal.has(id), `color del dueño ${id}`);
  assert.equal(back.samples.length, back.snaps.length);
  const last = back.samples[back.samples.length - 1];
  const real = rec.samples[rec.samples.length - 1];
  assert.ok(Math.abs(last.me[0] - real.me[0]) < 0.0002);
  assert.equal(last.me[4], real.me[4]);
  assert.match(youText(back, last.t), /^Tú: /);
  assert.deepEqual(back.info, { mapa: 'mundo', resultado: 'derrota', duracion: 120, nombre: 'Ana' });
  assert.ok(back.moments.every((m) => typeof m.text === 'string' && m.text.length <= 140));
  // También si el almacén la devuelve con listas normales (JSON)
  const json = JSON.parse(JSON.stringify({ ...pack, d: pack.d.map((c) => [...c]), me: [...pack.me], pal: [...pack.pal] }));
  const back2 = unpackReplay(json);
  assert.deepEqual(back2.snaps[5].data, rec.snaps[5].data);
});

test('guardado: sin nada que ver no se guarda; roto o tocado, no se abre', () => {
  const { rec } = recorded(700);
  assert.equal(packReplay(null, { id: 1 }), null);
  assert.equal(packReplay({ ...rec, snaps: rec.snaps.slice(0, 1) }, { id: 1 }), null, 'una sola foto');
  assert.equal(packReplay(rec, {}), null, 'sin fecha');
  const pack = packReplay(rec, { id: 5, info: { mapa: '<img src=x>'.repeat(9), resultado: 7 } });
  assert.ok(pack.info.mapa.length <= 24);
  for (const bad of [null, 'x', {}, { ...pack, v: 99 }, { ...pack, sw: 5 }, { ...pack, sw: 9000 }, { ...pack, t: pack.t.slice(1) }, { ...pack, d: pack.d.slice(0, 1), t: pack.t.slice(0, 1) }, { ...pack, d: [pack.d[1], ...pack.d.slice(1)] }, { ...pack, d: pack.d.map(() => Uint16Array.from([1, 2])) }]) {
    assert.equal(unpackReplay(bad), null);
  }
  // Tiempos hacia atrás: tampoco
  assert.equal(unpackReplay({ ...pack, t: [...pack.t].reverse() }), null);
  // Sin tus cifras (formato a medias) se ve igual, sin el dato
  const sinMe = unpackReplay({ ...pack, me: null });
  assert.equal(sinMe.snaps.length, pack.d.length);
  assert.equal(youText(sinMe, 0), 'Tú: eliminado');
});

test('guardado: solo las últimas partidas', () => {
  assert.equal(REPLAY_KEEP, 5);
  assert.deepEqual(replaysToDrop([5, 1, 9, 3, 7, 2, 8]), [2, 1]);
  assert.deepEqual(replaysToDrop([5, 1, 9]), []);
  assert.deepEqual(replaysToDrop([3, 3, 2, NaN, 1], 2), [1]);
  assert.deepEqual(replaysToDrop([4, 2], 0), [4, 2]);
});

test('guardado: sin base de datos (modo privado, marco aislado) no falla; simplemente no guarda', async () => {
  assert.equal(globalThis.indexedDB, undefined);
  const { rec } = recorded(700);
  const pack = packReplay(rec, { id: 77 });
  assert.deepEqual(await replayIds(), []);
  assert.deepEqual(await saveReplay(pack), []);
  assert.equal(await loadReplay(77), null);
  assert.equal(await loadReplay('x'), null);
  assert.equal(await clearReplays(), false);
  // Y si la base de datos revienta al abrirse, igual
  globalThis.indexedDB = { open() { throw new Error('bloqueada'); } };
  try {
    assert.deepEqual(await saveReplay(pack), []);
    assert.equal(await loadReplay(77), null);
  } finally {
    delete globalThis.indexedDB;
  }
});

test('guardado: con base de datos, guarda, lista, abre, poda y borra', async () => {
  // Una base de datos de mentira, lo justo de IndexedDB que usa el módulo
  const rows = new Map();
  const request = (fill) => {
    const req = {};
    queueMicrotask(() => {
      req.result = fill();
      req.onsuccess?.();
    });
    return req;
  };
  globalThis.indexedDB = {
    open() {
      const req = {};
      queueMicrotask(() => {
        req.result = {
          objectStoreNames: { contains: () => true },
          close() {},
          transaction() {
            const tx = {
              objectStore: () => ({
                put: (v) => request(() => rows.set(v.id, structuredClone(v))),
                delete: (k) => request(() => rows.delete(k)),
                clear: () => request(() => rows.clear()),
                get: (k) => request(() => rows.get(k)),
                getAllKeys: () => request(() => [...rows.keys()]),
              }),
            };
            setTimeout(() => tx.oncomplete?.(), 0);
            return tx;
          },
        };
        req.onsuccess?.();
      });
      return req;
    },
  };
  try {
    const { rec } = recorded(700);
    for (let id = 1; id <= 7; id++) {
      const ids = await saveReplay(packReplay(rec, { id: 1000 + id, info: { mapa: 'europa' } }));
      assert.equal(ids[0], 1000 + id, 'la más reciente, la primera');
      assert.ok(ids.length <= REPLAY_KEEP);
    }
    assert.deepEqual(await replayIds(), [1007, 1006, 1005, 1004, 1003]);
    const back = await loadReplay(1006);
    assert.equal(back.info.mapa, 'europa');
    assert.deepEqual(back.snaps[3].data, rec.snaps[3].data);
    assert.equal(await loadReplay(1001), null, 'las antiguas se han borrado');
    // Una más antigua que todas las guardadas no entra (ni echa a otra)
    assert.deepEqual(await saveReplay(packReplay(rec, { id: 500 })), [1007, 1006, 1005, 1004, 1003]);
    assert.equal(await clearReplays(), true);
    assert.deepEqual(await replayIds(), []);
  } finally {
    delete globalThis.indexedDB;
  }
});

test('vídeo: dura unos 9 s sea corta o larga la partida; sin grabadora, no hay formato', () => {
  assert.equal(videoType(), '', 'en Node no hay MediaRecorder');
  // Entregar el archivo: en la web siempre (compartir o descargar); en el visor
  // de Claude, donde las descargas no hacen nada, solo si se puede compartir
  assert.equal(canDeliverFiles(), false, 'sin ventana, no');
  globalThis.window = {};
  try {
    assert.equal(canDeliverFiles(), true, 'en la web');
    globalThis.window.claude = { use() {} };
    assert.equal(canDeliverFiles(), false, 'en el visor, sin hoja de compartir');
  } finally {
    delete globalThis.window;
  }
  assert.equal(videoStepMs(150), 60);
  assert.equal(videoStepMs(90), 100);
  assert.equal(videoStepMs(20), 160);
  for (const n of [30, 60, 98, 150]) assert.ok(n * videoStepMs(n) <= 9100 && n * videoStepMs(n) >= 4500, `${n} fotos`);
});
