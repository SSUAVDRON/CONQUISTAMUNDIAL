// Entrar con Google y Apple en el cliente: la cuenta (src/cuenta.js) con un
// servidor falso y los botones (src/acceso-externo.js) con un Google y un
// Apple de mentira: qué se le pasa a cada uno (identificador, nonce del
// servidor, dirección de vuelta), que cada intento lleva un nonce nuevo y que
// cerrar la ventana de Apple no es un error.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Account, accessText, accountLabel, realEmail } from '../src/cuenta.js';
import { AccesoExterno, appleCancelado } from '../src/acceso-externo.js';

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

function fakeServer({ proveedores = [{ id: 'google', cliente: 'g.apps.googleusercontent.com' }, { id: 'apple', cliente: 'com.trinchera.web' }, { id: 'facebook', cliente: 'x' }] } = {}) {
  const srv = { calls: [], nonces: 0 };
  srv.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body);
    srv.calls.push(body);
    const reply = (status, obj) => ({ ok: status < 400, status, json: async () => obj });
    if (body.accion === 'proveedores') return reply(200, { proveedores });
    if (body.accion === 'nonce') return reply(200, { nonce: (++srv.nonces).toString(16).padStart(48, '0') });
    if (body.accion === 'proveedor') {
      if (body.credencial === 'malo') return reply(401, { error: 'No se ha podido comprobar tu cuenta de Google. Vuelve a intentarlo.', motivo: 'firma' });
      return reply(200, { token: 'd'.repeat(64), cuenta: { email: 'apple.0123456789abcdef0123@sin-correo.invalid', nombre: body.nombre }, acceso: { clave: false, proveedores: [body.proveedor] }, nueva: true, vinculada: false });
    }
    if (body.accion === 'perfil_leer') return reply(200, { perfil: null, version: 0 });
    if (body.accion === 'perfil_guardar') return reply(200, { ok: true, version: 1 });
    if (body.accion === 'borrar_cuenta') return body.confirmar === 'BORRAR' && !('password' in body) ? reply(200, { ok: true }) : reply(400, { error: 'Escribe BORRAR para confirmar.', campo: 'confirmar' });
    return reply(400, { error: '?' });
  };
  return srv;
}

test('cuenta: proveedores del servidor, entrar con Apple sin correo y borrar escribiendo BORRAR', async () => {
  const srv = fakeServer();
  const acc = new Account({ fetchFn: srv.fetch, storage: memoryStorage() });
  assert.equal(await acc.probe(), true);
  assert.deepEqual(acc.providers.map((p) => p.id), ['google', 'apple'], 'solo los que el cliente sabe pintar');
  assert.match(await acc.nonce(), /^[0-9a-f]{48}$/);
  const st = await acc.signInWithProvider('apple', 'tok', { nombre: 'Lince' });
  const enviado = srv.calls.find((c) => c.accion === 'proveedor');
  assert.deepEqual(enviado, { accion: 'proveedor', proveedor: 'apple', credencial: 'tok', nombre: 'Lince' }, 'el nombre del perfil, no el de Apple');
  assert.equal(st.created, true);
  assert.equal(st.label, 'Lince · Apple', 'sin correo: el nombre y con qué entra');
  assert.equal(st.hasPassword, false);
  assert.deepEqual(st.access, { clave: false, proveedores: ['apple'] });
  await acc.deleteAccount('BORRAR');
  assert.equal(acc.signedIn, false);
  const borrar = srv.calls.find((c) => c.accion === 'borrar_cuenta');
  assert.equal(borrar.confirmar, 'BORRAR');
  // Un token que el servidor no acepta: error con su mensaje y sin sesión
  await assert.rejects(acc.signInWithProvider('google', 'malo', null), (e) => e.status === 401 && /Google/.test(e.message));
  assert.equal(acc.signedIn, false);
});

test('textos de la cuenta: correo de verdad, etiqueta y con qué se entra', () => {
  assert.equal(realEmail('a@b.es'), true);
  assert.equal(realEmail('apple.123@sin-correo.invalid'), false);
  assert.equal(accountLabel({ email: 'a@b.es', name: 'A' }), 'a@b.es');
  assert.equal(accountLabel({ email: 'google.1@sin-correo.invalid', name: 'Ruy', access: { clave: false, proveedores: ['google', 'apple'] } }), 'Ruy · Google y Apple');
  assert.equal(accessText({ clave: true, proveedores: [] }), 'correo y contraseña');
  assert.equal(accessText({ clave: true, proveedores: ['google'] }), 'Google y correo y contraseña');
  assert.equal(accessText({ clave: false, proveedores: ['google', 'apple'] }), 'Google y Apple');
  assert.equal(accessText(null), '');
});

/** Google y Apple de mentira, con lo que reciben. */
function fakeWindow() {
  const w = { location: { origin: 'https://juego.example', pathname: '/prueba/' }, log: [] };
  w.google = {
    accounts: {
      id: {
        initialize: (cfg) => {
          w.gis = cfg;
          w.log.push(['google.init', cfg.nonce]);
        },
        renderButton: (el, opts) => {
          w.log.push(['google.boton', opts.width, opts.locale]);
        },
      },
    },
  };
  w.AppleID = {
    auth: {
      init: (cfg) => {
        w.apple = cfg;
        w.log.push(['apple.init', cfg.nonce]);
      },
      signIn: () => w.appleRespuesta(),
    },
  };
  return w;
}
const el = () => ({ hidden: true, clientWidth: 360, setAttribute() {}, removeAttribute() {}, replaceChildren() {} });
const btn = () => ({ hidden: true, disabled: false, setAttribute() {}, removeAttribute() {} });

test('botones: Google y Apple con el identificador, el nonce del servidor y la dirección de vuelta', async () => {
  const srv = fakeServer();
  const acc = new Account({ fetchFn: srv.fetch, storage: memoryStorage() });
  await acc.probe();
  const win = fakeWindow();
  const recibidos = [];
  const cargados = [];
  const ext = new AccesoExterno(acc, { win, cargar: async (src) => cargados.push(src), onCredential: (p, t) => recibidos.push([p, t]) });
  const els = { google: el(), apple: btn() };
  await ext.preparar(els);
  assert.ok(cargados.some((s) => s.startsWith('https://accounts.google.com/')));
  assert.ok(cargados.some((s) => s.startsWith('https://appleid.cdn-apple.com/')));
  assert.equal(win.gis.client_id, 'g.apps.googleusercontent.com');
  assert.match(win.gis.nonce, /^[0-9a-f]{48}$/);
  assert.equal(win.gis.ux_mode, 'popup');
  assert.equal(win.gis.auto_select, false);
  assert.ok(win.log.some(([k, w, loc]) => k === 'google.boton' && w === 360 && loc === 'es'));
  assert.equal(els.google.hidden, false);
  assert.equal(win.apple.clientId, 'com.trinchera.web');
  assert.equal(win.apple.redirectURI, 'https://juego.example/prueba/', 'la página del juego, sin el #');
  assert.equal(win.apple.usePopup, true);
  assert.notEqual(win.apple.nonce, win.gis.nonce, 'un nonce para cada uno');
  assert.equal(els.apple.disabled, false);
  // Google da el token: llega a onCredential
  win.gis.callback({ credential: 'token-google' });
  assert.deepEqual(recibidos, [['google', 'token-google']]);
  // Preparar otra vez enseguida no pide nonces nuevos; renovar, sí
  const n0 = srv.nonces;
  await ext.preparar(els);
  assert.equal(srv.nonces, n0);
  await ext.renovar(els, 'google');
  assert.equal(srv.nonces, n0 + 1);
  // Apple: el token, con el mismo state que se le dio
  win.appleRespuesta = async () => ({ authorization: { id_token: 'token-apple', state: win.apple.state } });
  assert.equal(await ext.apple(), 'token-apple');
  // Tras un intento hay que volver a prepararlo (nonce gastado)
  assert.equal(await ext.apple(), null);
  await ext.renovar(els, 'apple');
  // Cerrar la ventana no es un error
  win.appleRespuesta = async () => {
    throw { error: 'popup_closed_by_user' };
  };
  assert.equal(await ext.apple(), null);
  // Un state distinto sí lo es
  await ext.renovar(els, 'apple');
  win.appleRespuesta = async () => ({ authorization: { id_token: 't', state: 'otro' } });
  await assert.rejects(ext.apple(), /no coincide/);
  assert.equal(appleCancelado({ error: 'user_cancelled_authorize' }), true);
  assert.equal(appleCancelado(new Error('invalid_client')), false);
});

test('botones: si un bloqueador impide cargar Google, se dice (y se puede reintentar)', async () => {
  const srv = fakeServer({ proveedores: [{ id: 'google', cliente: 'g' + '.apps.googleusercontent.com' }] });
  const acc = new Account({ fetchFn: srv.fetch, storage: memoryStorage() });
  await acc.probe();
  const errores = [];
  let falla = true;
  const ext = new AccesoExterno(acc, {
    win: fakeWindow(),
    cargar: async () => {
      if (falla) throw new Error('carga');
    },
    onError: (t) => errores.push(t),
  });
  const els = { google: el(), apple: btn() };
  await ext.preparar(els);
  assert.match(errores[0], /bloqueador/);
  assert.equal(els.google.hidden, true);
  falla = false;
  await ext.preparar(els);
  assert.equal(els.google.hidden, false, 'al volver a abrir el diálogo, se reintenta');
});
