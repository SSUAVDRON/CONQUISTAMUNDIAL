// Cliente de la cartera de la cuenta (src/cartera-remota.js) contra un
// servidor falso: la cola de reclamaciones se guarda y se vacía en orden, los
// 4xx se descartan, los 5xx (y sin conexión) se reintentan después, las
// compras no esperan en cola y el desfase con la hora del servidor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLAVE_COLA, CarteraError, CarteraRemota } from '../src/cartera-remota.js';

const TOKEN = 'a'.repeat(64);

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

const cuenta = (email = 'aurelia@ejemplo.com', token = TOKEN) => ({ session: { token, email, nombre: 'Aurelia' } });

/**
 * Servidor falso de api/progreso.php. `modo`: 'ok', 'offline' (fetch falla),
 * '500' o '429'. `desfase`: su reloj va tantos ms por delante.
 */
function servidorFalso({ desfase = 0, saldo = 0, lento = 0 } = {}) {
  const srv = { saldo, migrado: false, refs: new Set(), inventario: [], llamadas: [], modo: 'ok', rechazar: new Set(), topes: new Set(), cofreLleno: true };
  const precios = { 'marco:laurel': 100, 'impulso:xp2_1h': 300 };
  srv.reclamadas = () => srv.llamadas.filter((b) => b.accion === 'reclamar').map((b) => b.ref);
  srv.fetch = async (url, opts) => {
    assert.equal(url, 'api/progreso.php');
    const body = JSON.parse(opts.body);
    srv.llamadas.push(body);
    if (lento) await new Promise((r) => setTimeout(r, lento));
    if (srv.modo === 'offline') throw new TypeError('Failed to fetch');
    const ahora = Date.now() + desfase;
    const reply = (status, obj) => ({ ok: status < 400, status, json: async () => obj });
    if (srv.modo === '500') return reply(500, { error: 'Algo ha fallado en el servidor. Inténtalo de nuevo.' });
    if (srv.modo === '429') return reply(429, { error: 'Vas muy rápido: espera un poco.' });
    if (body.accion === 'hora') return reply(200, { ahora });
    if (body.token !== TOKEN) return reply(401, { error: 'Inicia sesión de nuevo.' });
    switch (body.accion) {
      case 'cartera':
        return reply(200, { saldo: srv.saldo, migrado: srv.migrado, movimientos: [], inventario: [...srv.inventario], cofre: { ultimo: 0, listo_en: 0, espera_ms: 0 }, ahora });
      case 'migrar':
        if (!srv.migrado) {
          srv.migrado = true;
          srv.saldo = body.saldo;
          srv.inventario.push(...body.objetos);
        }
        return reply(200, { saldo: srv.saldo, migrado: true, movimientos: [], inventario: [...srv.inventario], cofre: {}, ahora });
      case 'reclamar':
        if (srv.rechazar.has(body.ref)) return reply(400, { error: 'Esa recompensa no existe.' });
        if (srv.topes.has(body.ref.split(':')[0])) return reply(429, { error: 'Has recogido muchos premios de este tipo seguidos.', tope: true });
        if (srv.refs.has(body.ref)) return reply(200, { ok: true, repetida: true, saldo: srv.saldo, ahora });
        if (body.ref.startsWith('cofre:suministros:') && !srv.cofreLleno) return reply(409, { error: 'El cofre de suministros todavía no está lleno.', espera_ms: 5000, saldo: srv.saldo, ahora });
        srv.refs.add(body.ref);
        srv.saldo += body.importe;
        return reply(200, { ok: true, saldo: srv.saldo, ahora });
      case 'comprar': {
        if (srv.refs.has(body.ref)) return reply(200, { ok: true, repetida: true, saldo: srv.saldo, ahora });
        const precio = precios[body.objeto];
        if (!precio) return reply(400, { error: 'Eso no está a la venta.' });
        if (srv.inventario.includes(body.objeto)) return reply(409, { error: 'Ya tienes ese objeto.', saldo: srv.saldo });
        if (srv.saldo < precio) return reply(402, { error: 'No tienes monedas suficientes.', saldo: srv.saldo, precio });
        srv.refs.add(body.ref);
        srv.saldo -= precio;
        if (!body.objeto.startsWith('impulso:')) srv.inventario.push(body.objeto);
        return reply(200, { ok: true, saldo: srv.saldo, ahora });
      }
      default:
        return reply(400, { error: 'Acción desconocida.' });
    }
  };
  return srv;
}

test('sin conexión, las reclamaciones esperan en la cola guardada y salen en orden al volver', async () => {
  const srv = servidorFalso();
  const storage = memoryStorage();
  const c = new CarteraRemota(cuenta(), { fetchFn: srv.fetch, storage });
  srv.modo = 'offline';
  const r1 = await c.reclamar({ ref: 'partida:p1', importe: 70, motivo: 'Victoria' });
  assert.deepEqual([r1.ok, r1.pendiente], [false, true]);
  assert.ok(r1.error);
  assert.equal((await c.reclamar({ ref: 'diaria:2026-11-28:d_jugar2', importe: 50, motivo: 'Completa 2 partidas', objeto: 'marco:laurel' })).pendiente, true);
  // La misma ref otra vez no se apunta dos veces
  await c.reclamar({ ref: 'partida:p1', importe: 70 });
  assert.equal(c.pendientes, 2);
  const guardada = JSON.parse(storage.getItem(CLAVE_COLA));
  assert.deepEqual(guardada.map((x) => x.ref), ['partida:p1', 'diaria:2026-11-28:d_jugar2']);
  // Otra pestaña (o al volver a abrir el juego) ve la misma cola
  const otra = new CarteraRemota(cuenta(), { fetchFn: srv.fetch, storage });
  assert.equal(otra.pendientes, 2);
  srv.modo = 'ok';
  srv.llamadas.length = 0;
  assert.equal(await otra.vaciarCola(), 0);
  assert.deepEqual(srv.reclamadas(), ['partida:p1', 'diaria:2026-11-28:d_jugar2'], 'en orden');
  assert.equal(srv.llamadas[1].objeto, 'marco:laurel');
  assert.equal(srv.llamadas[1].motivo, 'Completa 2 partidas');
  assert.equal(srv.llamadas[0].token, TOKEN);
  assert.equal(srv.saldo, 120);
  assert.equal(storage.getItem(CLAVE_COLA), null, 'cola vacía');
  // Vaciar otra vez no manda nada; reclamar ya en línea va directo
  srv.llamadas.length = 0;
  await c.vaciarCola();
  assert.equal(srv.llamadas.length, 0);
  const r3 = await c.reclamar({ ref: 'nivel:2', importe: 50 });
  assert.deepEqual([r3.ok, r3.saldo], [true, 170]);
  // Y si el servidor ya la tenía (un reintento), lo dice sin sumar
  const r4 = await c.reclamar({ ref: 'nivel:2', importe: 50 });
  assert.deepEqual([r4.ok, r4.repetida, r4.saldo], [true, true, 170]);
});

test('lo que el servidor rechaza (4xx) se descarta; 5xx, 429 y sesión caducada se quedan para después', async () => {
  const srv = servidorFalso();
  const storage = memoryStorage();
  const acc = cuenta();
  const c = new CarteraRemota(acc, { fetchFn: srv.fetch, storage });
  srv.rechazar.add('gesta:falsa');
  const mala = await c.reclamar({ ref: 'gesta:falsa', importe: 99999 });
  assert.deepEqual([mala.ok, mala.rechazada, mala.status, mala.error], [false, true, 400, 'Esa recompensa no existe.']);
  assert.equal(c.pendientes, 0);
  // El cofre aún no lleno: 409 con lo que falta, y fuera de la cola
  srv.cofreLleno = false;
  const cofre = await c.reclamar({ ref: 'cofre:suministros:1', importe: 80 });
  assert.deepEqual([cofre.rechazada, cofre.status, cofre.espera_ms], [true, 409, 5000]);
  assert.equal(c.pendientes, 0);
  // El servidor falla: se queda, y lo que llega después espera detrás (en orden)
  srv.modo = '500';
  assert.equal((await c.reclamar({ ref: 'partida:a', importe: 10 })).pendiente, true);
  assert.equal((await c.reclamar({ ref: 'partida:b', importe: 20 })).pendiente, true);
  assert.equal(c.pendientes, 2);
  srv.modo = '429';
  assert.equal(await c.vaciarCola(), 2);
  // Sesión caducada (otro token): también se queda
  srv.modo = 'ok';
  acc.session.token = 'b'.repeat(64);
  assert.equal(await c.vaciarCola(), 2);
  acc.session.token = TOKEN;
  srv.llamadas.length = 0;
  assert.equal(await c.vaciarCola(), 0);
  assert.deepEqual(srv.reclamadas(), ['partida:a', 'partida:b']);
  assert.equal(srv.saldo, 30);
  // Una mala en medio no frena a las demás
  srv.modo = 'offline';
  for (const ref of ['partida:c', 'gesta:falsa', 'partida:d']) await c.reclamar({ ref, importe: 1 });
  srv.modo = 'ok';
  assert.equal(await c.vaciarCola(), 0);
  assert.equal(srv.saldo, 32);
});

test('tope de un tipo de premio (429 con `tope`): ese espera en la cola, los de otro tipo pasan', async () => {
  const srv = servidorFalso();
  const c = new CarteraRemota(cuenta(), { fetchFn: srv.fetch, storage: memoryStorage() });
  srv.topes.add('partida');
  const r = await c.reclamar({ ref: 'partida:a', importe: 10 });
  assert.deepEqual([r.ok, r.pendiente], [false, true], 'no se pierde: queda pendiente');
  assert.equal(c.pendientes, 1);
  // Detrás llega una gesta: entra aunque la partida siga esperando
  const g = await c.reclamar({ ref: 'gesta:primera_partida', importe: 100 });
  assert.equal(g.ok, true);
  assert.equal(srv.saldo, 100);
  assert.equal(c.pendientes, 1);
  // Y otra partida: también espera (dos en cola, en orden)
  await c.reclamar({ ref: 'partida:b', importe: 20 });
  assert.equal(c.pendientes, 2);
  // Cuando el tope pasa, entran las dos
  srv.topes.clear();
  srv.llamadas.length = 0;
  assert.equal(await c.vaciarCola(), 0);
  assert.deepEqual(srv.reclamadas(), ['partida:a', 'partida:b']);
  assert.equal(srv.saldo, 130);
});

test('la cola de una cuenta no se manda con otra', async () => {
  const srv = servidorFalso();
  const storage = memoryStorage();
  srv.modo = 'offline';
  await new CarteraRemota(cuenta('borgona@ejemplo.com'), { fetchFn: srv.fetch, storage }).reclamar({ ref: 'partida:de-borgona', importe: 70 });
  srv.modo = 'ok';
  const c = new CarteraRemota(cuenta(), { fetchFn: srv.fetch, storage });
  assert.equal(c.pendientes, 0);
  srv.llamadas.length = 0;
  await c.reclamar({ ref: 'partida:mia', importe: 10 });
  assert.deepEqual(srv.reclamadas(), ['partida:mia']);
  assert.deepEqual(JSON.parse(storage.getItem(CLAVE_COLA)).map((x) => x.ref), ['partida:de-borgona'], 'sigue esperando a su cuenta');
});

test('estado, migrar y el desfase con la hora del servidor', async () => {
  const srv = servidorFalso({ desfase: 60000, saldo: 0 });
  const c = new CarteraRemota(cuenta(), { fetchFn: srv.fetch, storage: memoryStorage() });
  assert.equal(c.disponible, false, 'la API aún no ha contestado');
  assert.equal(c.desfase, 0);
  assert.ok(Math.abs(c.ahoraServidor() - Date.now()) < 50, 'sin saber el desfase, la hora de aquí');
  const e = await c.estado();
  assert.equal(c.disponible, true);
  assert.equal(c.ultimo, e);
  assert.equal(e.migrado, false);
  assert.ok(Math.abs(c.desfase - 60000) < 1000, `desfase ${c.desfase}`);
  assert.ok(Math.abs(c.ahoraServidor() - (Date.now() + 60000)) < 1000);
  // Migrar una vez: trae saldo y objetos (de una lista o de un Set)
  const m = await c.migrar(250.7, new Set(['marco:laurel', 7]));
  assert.equal(m.saldo, 250);
  assert.deepEqual(m.inventario, ['marco:laurel']);
  assert.equal(c.ultimo, m);
  assert.deepEqual(srv.llamadas.at(-1).objetos, ['marco:laurel']);
  // Un reloj que va por detrás también vale
  const atrasado = servidorFalso({ desfase: -3600000 });
  const c2 = new CarteraRemota(cuenta(), { fetchFn: atrasado.fetch, storage: memoryStorage() });
  await c2.hora();
  assert.ok(Math.abs(c2.desfase + 3600000) < 1000);
  assert.equal(c2.disponible, true);
});

test('sin sesión no hay cartera remota (ni se llama al servidor)', async () => {
  const srv = servidorFalso();
  const c = new CarteraRemota({ session: null }, { fetchFn: srv.fetch, storage: memoryStorage() });
  assert.equal(c.disponible, false);
  await assert.rejects(c.estado(), (err) => err instanceof CarteraError && err.status === 401);
  const r = await c.reclamar({ ref: 'partida:1', importe: 10 });
  assert.deepEqual([r.ok, r.status], [false, 401]);
  assert.equal(c.pendientes, 0);
  assert.equal(srv.llamadas.length, 0);
});

test('comprar no pasa por la cola: necesita la respuesta (y antes manda lo pendiente)', async () => {
  const srv = servidorFalso({ saldo: 50 });
  const storage = memoryStorage();
  const c = new CarteraRemota(cuenta(), { fetchFn: srv.fetch, storage });
  await c.estado();
  // Sin monedas: 402 con el saldo
  await assert.rejects(c.comprar({ ref: 'compra:1', objeto: 'marco:laurel' }), (err) => err instanceof CarteraError && err.status === 402 && err.body.saldo === 50);
  // Sin conexión: falla al momento y no se apunta en ninguna cola
  srv.modo = 'offline';
  await assert.rejects(c.comprar({ ref: 'compra:2', objeto: 'marco:laurel' }), (err) => err instanceof CarteraError && err.status === 0);
  // Un premio que llega sin conexión…
  await c.reclamar({ ref: 'partida:x', importe: 70 });
  assert.equal(c.pendientes, 1);
  assert.equal(storage.getItem(CLAVE_COLA).includes('compra:'), false);
  // …se manda antes de la compra, y con él ya llega
  srv.modo = 'ok';
  const r = await c.comprar({ ref: 'compra:3', objeto: 'marco:laurel' });
  assert.deepEqual([r.ok, r.saldo], [true, 20]);
  assert.deepEqual(srv.llamadas.slice(-2).map((b) => b.accion), ['reclamar', 'comprar']);
  assert.equal(c.pendientes, 0);
  assert.equal(c.ultimo.saldo, 20);
  assert.deepEqual(c.ultimo.inventario, ['marco:laurel']);
  // Ya lo tienes: 409
  await assert.rejects(c.comprar({ ref: 'compra:4', objeto: 'marco:laurel' }), (err) => err.status === 409);
});

test('dos reclamaciones a la vez: cada una sale una sola vez y las dos reciben su respuesta', async () => {
  const srv = servidorFalso({ lento: 15 });
  const c = new CarteraRemota(cuenta(), { fetchFn: srv.fetch, storage: memoryStorage() });
  const [a, b] = await Promise.all([c.reclamar({ ref: 'partida:1', importe: 10 }), c.reclamar({ ref: 'partida:2', importe: 20 })]);
  assert.deepEqual([a.ok, b.ok], [true, true]);
  assert.deepEqual(srv.reclamadas(), ['partida:1', 'partida:2']);
  assert.equal(srv.saldo, 30);
});

test('sin localStorage, o si falla, la cola vive en memoria', async () => {
  const roto = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('lleno'); }, removeItem: () => { throw new Error('bloqueado'); } };
  const lleno = { ...memoryStorage(), setItem: () => { throw new Error('QuotaExceededError'); } };
  for (const storage of [null, roto, lleno]) {
    const srv = servidorFalso();
    const c = new CarteraRemota(cuenta(), { fetchFn: srv.fetch, storage });
    srv.modo = 'offline';
    assert.equal((await c.reclamar({ ref: 'partida:1', importe: 10 })).pendiente, true);
    assert.equal((await c.reclamar({ ref: 'partida:2', importe: 5 })).pendiente, true);
    assert.equal(c.pendientes, 2);
    srv.modo = 'ok';
    assert.equal(await c.vaciarCola(), 0);
    assert.equal(srv.saldo, 15);
    assert.deepEqual(srv.reclamadas().slice(-2), ['partida:1', 'partida:2']);
  }
});
