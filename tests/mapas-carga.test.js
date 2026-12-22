// La descarga del mapa de la partida: ni esperas eternas ni volver al menú sin
// decir nada. Si la red no contesta, se corta, se reintenta y se pregunta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avisoFallo, insistir, loadMapData, mapReady, motivoFallo } from '../src/mapas-carga.js';
import { REAL_MAP_DATA } from '../src/mapas-reales.js';

/** Un navegador con los mapas aparte y `fetchFn` como red. `id`: un mapa sin descargar. */
async function web(id, fetchFn, fn) {
  const { rle } = REAL_MAP_DATA[id];
  const fetchAntes = globalThis.fetch;
  globalThis.window = { __TRINCHERA_MAPAS: { [id]: `mapas-${id}.json` } };
  globalThis.fetch = fetchFn;
  delete REAL_MAP_DATA[id].rle;
  try {
    return await fn();
  } finally {
    globalThis.fetch = fetchAntes;
    delete globalThis.window;
    REAL_MAP_DATA[id].rle = rle;
  }
}

/** Una red que nunca contesta (pero que se puede cortar, como la de verdad). */
const muda = (url, { signal } = {}) => new Promise((_, no) => signal?.addEventListener('abort', () => no(signal.reason ?? new Error('cortada'))));

/** Una respuesta con el cuerpo a trozos, uno cada `ms`. */
function aTrozos(texto, partes, ms) {
  const bytes = new TextEncoder().encode(texto);
  const paso = Math.ceil(bytes.length / partes);
  let i = 0;
  return new Response(new ReadableStream({
    async pull(c) {
      await new Promise((r) => setTimeout(r, ms));
      if (i >= bytes.length) return c.close();
      c.enqueue(bytes.slice(i, i + paso));
      i += paso;
    },
  }));
}

test('mapa: si la red no contesta, la descarga se corta con un fallo claro', async () => {
  await web('caribe', muda, async () => {
    await assert.rejects(loadMapData('caribe', { silencio: 40 }), (err) => motivoFallo(err) === 'lento');
    assert.equal(mapReady('caribe'), false);
  });
});

test('mapa: una red lenta pero viva no se corta (el límite es de silencio, no de duración)', async () => {
  await web('caribe', async () => aTrozos(JSON.stringify({ rle: 'ñ'.repeat(200) }), 8, 25), async () => {
    await loadMapData('caribe', { silencio: 120 }); // 8 trozos × 25 ms = 200 ms > 120
    assert.equal(REAL_MAP_DATA.caribe.rle, 'ñ'.repeat(200));
  });
});

test('mapa: se corta si la descarga se queda a medias', async () => {
  const aMedias = async (url, { signal }) => new Response(new ReadableStream({
    start(c) {
      c.enqueue(new TextEncoder().encode('{"rle":"'));
      signal.addEventListener('abort', () => c.error(signal.reason));
    },
  }));
  await web('caribe', aMedias, async () => {
    await assert.rejects(loadMapData('caribe', { silencio: 40 }), (err) => motivoFallo(err) === 'lento');
  });
});

test('mapa: tras un fallo se puede volver a pedir', async () => {
  let veces = 0;
  const red = async (url, opts) => (++veces === 1 ? muda(url, opts) : new Response('{"rle":"bien"}'));
  await web('caribe', red, async () => {
    await assert.rejects(loadMapData('caribe', { silencio: 30 }));
    await loadMapData('caribe', { silencio: 30 });
    assert.equal(REAL_MAP_DATA.caribe.rle, 'bien');
    assert.equal(veces, 2);
  });
});

test('mapa: el fallo dice qué ha pasado (versión nueva, sin red u otra cosa)', async () => {
  // Tras publicar una versión, una pestaña antigua puede pedir un archivo que ya no está
  await web('caribe', async () => new Response('no', { status: 404 }), async () => {
    await assert.rejects(loadMapData('caribe'), (err) => motivoFallo(err) === 'version');
  });
  // Una wifi de hotel contesta con su página de entrada en vez del mapa
  await web('caribe', async () => new Response('<html>Bienvenido</html>'), async () => {
    await assert.rejects(loadMapData('caribe'), (err) => motivoFallo(err) === 'red');
  });
  await web('caribe', async () => { throw new TypeError('Failed to fetch'); }, async () => {
    await assert.rejects(loadMapData('caribe'), (err) => motivoFallo(err) === 'red');
  });
  assert.equal(motivoFallo(new Error('cualquier otra cosa')), '');
});

test('mapa: ante un corte breve se insiste solo, diciéndolo', async () => {
  let veces = 0;
  const red = async () => {
    if (++veces < 3) throw new TypeError('Failed to fetch');
    return new Response('{"rle":"bien"}');
  };
  await web('caribe', red, async () => {
    const dicho = [];
    await insistir('caribe', { pausa: 1, avisar: (t) => dicho.push(t) });
    assert.equal(REAL_MAP_DATA.caribe.rle, 'bien');
    assert.equal(dicho.length, 2);
  });
});

test('mapa: no se insiste para siempre, y si no contesta se pregunta antes', async () => {
  let veces = 0;
  await web('caribe', async () => { veces++; throw new TypeError('Failed to fetch'); }, async () => {
    await assert.rejects(insistir('caribe', { pausa: 1 }), (err) => motivoFallo(err) === 'red');
    assert.equal(veces, 3);
  });
  veces = 0;
  await web('caribe', (url, o) => { veces++; return muda(url, o); }, async () => {
    await assert.rejects(insistir('caribe', { pausa: 1, silencio: 20 }), (err) => motivoFallo(err) === 'lento');
    assert.equal(veces, 2); // (cada silencio son 12 s: a los 25 s ya se pregunta)
  });
});

test('mapa: si el archivo ya no está, no se insiste: hay que recargar', async () => {
  let veces = 0;
  await web('caribe', async () => { veces++; return new Response('', { status: 404 }); }, async () => {
    await assert.rejects(insistir('caribe', { pausa: 1 }));
    assert.equal(veces, 1);
  });
});

test('mapa: cada fallo tiene su aviso; uno que no es de la descarga, ninguno', async () => {
  const de = async (res) => {
    let aviso;
    await web('caribe', res, () => loadMapData('caribe', { silencio: 20 }).catch((err) => (aviso = avisoFallo(err))));
    return aviso;
  };
  const lento = await de(muda);
  const version = await de(async () => new Response('', { status: 404 }));
  const red = await de(async () => { throw new TypeError('x'); });
  assert.equal(new Set([lento.texto, version.texto, red.texto]).size, 3);
  assert.deepEqual([lento.recargar, version.recargar, red.recargar], [false, true, false]);
  assert.equal(avisoFallo(new Error('otra cosa')), null);
});
