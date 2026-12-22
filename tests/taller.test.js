// El mapa preparado en segundo plano (plan 1.2): lo hace un trabajador del
// navegador (src/taller-fondo.js) y lo recoge la página (src/taller.js). Tiene
// que llegar idéntico al calculado en la página, y si el navegador no puede, la
// página tiene que enterarse para hacerlo ella.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { MAP_SIZES } from '../src/config.js';
import { GameMap, adoptRealMap, generateMap, loadRealMap, realMapCached } from '../src/map.js';
import { REAL_MAP_DATA } from '../src/mapas-reales.js';
import { RIVERS } from '../src/rios.js';
import { soilKinds } from '../src/suelo.js';
import { terrainPixels, terrainReady } from '../src/terreno.js';
import { atiende, trabaja } from '../src/taller-fondo.js';
import { encargaMapa, olvidaEncargos } from '../src/taller.js';

const huella = (v) => {
  const h = createHash('sha256');
  const mete = (x) => {
    if (ArrayBuffer.isView(x)) h.update(`${x.constructor.name}:${x.length}:`).update(Buffer.from(x.buffer, x.byteOffset, x.byteLength));
    else if (x && typeof x === 'object') for (const k of Object.keys(x).sort()) (h.update(`${k}:`), mete(x[k]));
    else h.update(String(JSON.stringify(x)));
  };
  mete(v);
  return h.digest('hex');
};

/**
 * Trabajadores de mentira: hacen el trabajo de verdad (`atiende`), con los
 * mensajes copiados o traspasados como en el navegador. `estropea`: 'mudo' (no
 * contestan), 'error' (no arrancan) o 'medias' (el que pinta se rompe).
 */
function taller({ estropea = null, dos = true } = {}) {
  const t = { obreros: [], pedidos: [], dos };
  t.crea = () => {
    const w = {
      parado: false,
      postMessage(pedido) {
        t.pedidos.push(structuredClone(pedido));
        const mio = t.pedidos.at(-1);
        if (estropea === 'mudo') return;
        setImmediate(() => {
          if (estropea === 'error') return w.onerror?.({ message: 'no se puede', preventDefault() {} });
          atiende(mio, (m, traspaso = []) => {
            const copia = estropea === 'medias' && m.tipo === 'suelo' ? { tipo: 'fallo', motivo: 'sin memoria' } : structuredClone(m, { transfer: traspaso });
            setImmediate(() => !w.parado && w.onmessage?.({ data: copia }));
          });
        });
      },
      terminate() {
        w.parado = true;
      },
    };
    t.obreros.push(w);
    return w;
  };
  return t;
}
/** Que la página no tenga ya hecho el mapa real que se va a pedir (solo guarda el último). */
const chico = generateMap(120, 80, 1);
const olvidaMapa = () => adoptRealMap('ninguno', chico, []);
const con = (t, mas = {}) => ({ crea: t.crea, dos: t.dos, ...mas });
const prohibido = (por) => ({ crea: () => assert.fail(por) });

beforeEach(() => olvidaEncargos());

for (const dos of [true, false]) {
  test(`un mapa real llega idéntico, con su suelo y su dibujo, y queda guardado para la partida (${dos ? 'entre dos' : 'uno solo'})`, async () => {
    const { map, countries } = loadRealMap('caribe');
    const dibujo = huella(terrainPixels(map));
    soilKinds(map);
    const esperado = huella([{ ...map }, countries]);
    olvidaMapa();
    const t = taller({ dos });
    const { mapa, suelo, listo } = encargaMapa('caribe', 0, con(t));
    const hecho = await mapa;
    assert.ok(hecho.map instanceof GameMap);
    assert.equal(await suelo, true);
    assert.ok(hecho.map.soilKind.length, 'con el suelo ya se puede crear la partida');
    assert.equal(await listo, true);
    assert.equal(huella([{ ...hecho.map }, hecho.countries]), esperado);
    assert.equal(loadRealMap('caribe').map, hecho.map, 'loadRealMap ya no lo calcula: es el mismo');
    assert.equal(terrainReady(hecho.map), true);
    assert.equal(huella(terrainPixels(hecho.map)), dibujo, 'los píxeles, los mismos');
    assert.equal(t.obreros.length, dos ? 2 : 1);
    assert.ok(t.obreros.every((w) => w.parado), 'al acabar se sueltan (y su memoria)');
  });
}

test('un mapa al azar llega idéntico al de su semilla', async () => {
  const { w, h } = MAP_SIZES.pequeno;
  const bueno = generateMap(w, h, 77);
  terrainPixels(bueno);
  soilKinds(bueno);
  const { mapa, listo } = encargaMapa('pequeno', 77, con(taller()));
  const hecho = await mapa;
  assert.equal(await listo, true);
  assert.equal(hecho.countries, null);
  assert.equal(huella({ ...hecho.map }), huella({ ...bueno }));
});

test('pedir otra vez el mismo mapa mientras se hace no lo empieza de nuevo; pedir otro suelta el de antes', async () => {
  olvidaMapa();
  const t = taller();
  const uno = encargaMapa('caribe', 0, con(t));
  const dos = encargaMapa('caribe', 0, prohibido('no hace falta otro'));
  assert.equal(uno.mapa, dos.mapa);
  const tres = encargaMapa('mediterraneo', 0, con(taller()));
  assert.ok(t.obreros.every((w) => w.parado));
  assert.equal(await uno.mapa, null, 'quien esperaba el de antes se entera');
  assert.equal(await uno.suelo, false);
  assert.equal(await uno.listo, false);
  assert.ok((await tres.mapa).map);
  assert.equal(await tres.listo, true);
  // Y ya hecho, no se vuelve a encargar
  const cuatro = encargaMapa('mediterraneo', 0, prohibido('ya está hecho'));
  assert.equal((await cuatro.mapa).map, (await tres.mapa).map);
  assert.equal(await cuatro.suelo, true);
  assert.equal(await cuatro.listo, true);
});

test('si el mapa está pero no su dibujo, solo se encarga el dibujo', async () => {
  const { map } = loadRealMap('caribe');
  const t = taller();
  const { mapa, listo } = encargaMapa('caribe', 0, con(t));
  assert.equal((await mapa).map, map, 'el mapa se tiene ya');
  assert.equal(await listo, true);
  assert.equal(t.pedidos.length, 1);
  assert.equal(t.pedidos[0].datos, undefined);
  assert.equal(terrainReady(map), true);
  assert.ok(map.terrain.length > 0 && map.soil.length > 0, 'los datos del mapa siguen en la página');
});

for (const [nombre, opciones] of [
  ['no tiene trabajadores', { crea: () => null }],
  ['no deja crearlos', { crea: () => { throw new Error('SecurityError'); } }],
  ['no llega a arrancarlos', con(taller({ estropea: 'error' }))],
  ['los tiene pero no contestan', con(taller({ estropea: 'mudo' }), { silencio: 40 })],
]) {
  test(`si el navegador ${nombre}, se dice y lo hace la página`, async () => {
    olvidaMapa();
    const { mapa, suelo, listo } = encargaMapa('caribe', 0, opciones);
    assert.equal(await mapa, null);
    assert.equal(await suelo, false);
    assert.equal(await listo, false);
    assert.equal(realMapCached('caribe'), null);
    // y se sigue como siempre
    assert.ok(loadRealMap('caribe').map.landCount > 0);
  });
}

test('si se estropea el que pinta, el mapa sirve igual y solo falta el dibujo', async () => {
  // (uno detrás de otro: el mapa llega antes de que falle el dibujo)
  olvidaMapa();
  const { mapa, suelo, listo } = encargaMapa('caribe', 0, con(taller({ estropea: 'medias', dos: false })));
  const hecho = await mapa;
  assert.ok(hecho.map.landCount > 0);
  assert.equal(await suelo, false);
  assert.equal(await listo, false);
  assert.equal(terrainReady(hecho.map), false);
  assert.ok(terrainPixels(hecho.map).pixels.length > 0, 'la página puede pintarlo');
});

/** Lo que hace la página nada más abrirse (ver `adelanto` en taller.js), con trabajadores de mentira. */
function abrePagina(t, fetchFn) {
  globalThis.fetch = fetchFn;
  const a = { mapa: 'caribe', obreros: [], cola: [], mal: false };
  const canal = new MessageChannel();
  ['mapa', 'dibujo'].forEach((parte, i) => {
    const w = t.crea();
    w.onmessage = (e) => a.cola.push([i, e.data]);
    w.onerror = () => (a.mal = true);
    a.obreros.push(w);
    // (structuredClone no traspasa puertos entre mensajes de mentira: se ponen después)
    w.postMessage({ real: 'caribe', parte, ...(i ? {} : { url: 'mapas-caribe.json' }) });
    t.pedidos.at(-1)[i ? 'espera' : 'pasa'] = i ? canal.port2 : canal.port1;
  });
  globalThis.window = { __TRINCHERA_ADELANTO: a };
  return () => {
    canal.port1.close();
    canal.port2.close();
    delete globalThis.window;
  };
}
const deLaWeb = () => JSON.stringify({ ...REAL_MAP_DATA.caribe, rivers: RIVERS.caribe });

test('lo que se adelantó al abrir la página se recoge (también lo que llegó antes de cargar el juego), con una sola descarga', async () => {
  const { map } = loadRealMap('caribe');
  const dibujo = huella(terrainPixels(map));
  olvidaMapa();
  const antes = globalThis.fetch;
  let bajadas = 0;
  const t = taller();
  const cierra = abrePagina(t, async (url) => (bajadas++, assert.equal(url, 'mapas-caribe.json'), new Response(deLaWeb())));
  try {
    await new Promise((ok) => setTimeout(ok, 1500)); // el juego tarda en cargar: parte ya ha llegado
    assert.ok(window.__TRINCHERA_ADELANTO.cola.length > 0);
    const { mapa, listo } = encargaMapa('caribe', 0, prohibido('ya estaba en marcha'));
    const hecho = await mapa;
    assert.equal(await listo, true);
    assert.equal(huella(terrainPixels(hecho.map)), dibujo);
    assert.equal(bajadas, 1);
    assert.ok(t.obreros.every((w) => w.parado));
  } finally {
    cierra();
    globalThis.fetch = antes;
  }
});

test('si al abrir la página no se pudo bajar el mapa, se dice (y la página lo baja y pregunta como siempre)', async () => {
  olvidaMapa();
  const antes = globalThis.fetch;
  const cierra = abrePagina(taller(), async () => new Response('', { status: 503 }));
  try {
    const { mapa, listo } = encargaMapa('caribe', 0, prohibido('ya estaba en marcha'));
    assert.equal(await mapa, null);
    assert.equal(await listo, false);
    // La vez siguiente se encarga de nuevo, ya con sus datos
    const otra = encargaMapa('caribe', 0, con(taller()));
    assert.ok((await otra.mapa).map.landCount > 0);
    assert.equal(await otra.listo, true);
  } finally {
    cierra();
    globalThis.fetch = antes;
  }
});

test('si lo primero que se juega es otro mapa, lo adelantado se suelta', async () => {
  olvidaMapa();
  const antes = globalThis.fetch;
  const t = taller();
  const cierra = abrePagina(t, async () => new Response(deLaWeb()));
  try {
    const { listo } = encargaMapa('mediterraneo', 0, con(taller()));
    assert.ok(t.obreros.every((w) => w.parado));
    assert.equal(window.__TRINCHERA_ADELANTO, null);
    assert.equal(await listo, true);
  } finally {
    cierra();
    globalThis.fetch = antes;
  }
});

test('mientras trabaja va dando señales de vida y diciendo cuánto lleva', () => {
  const f = [];
  let t = 0;
  trabaja({ al_azar: { w: 360, h: 210, seed: 3 } }, (m) => m.tipo === 'late' && f.push(m.f), () => (t += 60));
  assert.ok(f.length > 20);
  assert.ok(f.every((v, i) => v >= 0 && v <= 1 && (i === 0 || v >= f[i - 1])), 'nunca hacia atrás');
  assert.ok(f.at(-1) > 0.9);
});

test('avisa a quien espera de cuánto lleva', async () => {
  olvidaMapa();
  const f = [];
  const e = encargaMapa('caribe', 0, con(taller()));
  e.alAvanzar((v) => f.push(v));
  await e.listo;
  assert.equal(f.at(-1), 1);
});
