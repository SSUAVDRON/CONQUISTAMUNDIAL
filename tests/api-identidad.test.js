// Tests de «Entrar con Google / Apple» (api/cuentas.php + api/identidad.php)
// con `php -S` y SQLite. Los tokens de identidad se firman aquí con claves RSA
// propias, servidas como si fueran las de Google y Apple (TRINCHERA_JWKS_*):
// así se prueba la comprobación entera (firma, emisor, destinatario,
// caducidad, nonce) sin salir a internet. Si no hay PHP, se saltan.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const hasPhp = spawnSync('php', ['-r', 'echo extension_loaded("pdo_sqlite") && extension_loaded("openssl") ? 1 : 0;']).stdout?.toString() === '1';
const PORT = 20000 + Math.floor(Math.random() * 1000);
const URL = `http://127.0.0.1:${PORT}/api/cuentas.php`;
const GOOGLE = '1234-prueba.apps.googleusercontent.com';
const APPLE = 'com.trinchera.web';
const skip = !hasPhp && 'sin PHP';

const k1 = generateKeyPairSync('rsa', { modulusLength: 2048 });
const k2 = generateKeyPairSync('rsa', { modulusLength: 2048 });
const ajena = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = (pair, kid) => ({ ...pair.publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' });

let server;
let dir;

before(async () => {
  if (!hasPhp) return;
  dir = mkdtempSync(join(tmpdir(), 'identidad-'));
  writeFileSync(join(dir, 'proveedores.json'), JSON.stringify({ google: GOOGLE, apple: APPLE }));
  writeFileSync(join(dir, 'google.json'), JSON.stringify({ keys: [jwk(k1, 'g1'), jwk(k2, 'g2')] }));
  writeFileSync(join(dir, 'apple.json'), JSON.stringify({ keys: [jwk(k1, 'a1')] }));
  server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', ROOT], {
    env: {
      ...process.env,
      TRINCHERA_DSN: `sqlite:${join(dir, 'c.db')}`,
      TRINCHERA_SAL: 'x',
      TRINCHERA_PROVEEDORES: join(dir, 'proveedores.json'),
      TRINCHERA_JWKS_GOOGLE: join(dir, 'google.json'),
      TRINCHERA_JWKS_APPLE: join(dir, 'apple.json'),
      TRINCHERA_CORREO_ARCHIVO: join(dir, 'correos.jsonl'),
      TRINCHERA_URL: `http://127.0.0.1:${PORT}/`,
      TRINCHERA_REGISTROS_HORA: '1000',
    },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(URL, { method: 'POST', body: '{"accion":"proveedores"}' });
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
});

after(() => {
  server?.kill();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

const call = async (accion, data = {}) => {
  const res = await fetch(URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accion, ...data }) });
  return { status: res.status, body: await res.json() };
};

const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
/** Un token de identidad firmado (RS256 por defecto). */
function jwt(payload, { key = k1.privateKey, kid = 'g1', alg = 'RS256' } = {}) {
  const h = b64({ alg, kid, typ: 'JWT' });
  const p = b64(payload);
  const sig = alg === 'none' ? 'AAAA' : sign('sha256', Buffer.from(`${h}.${p}`), key).toString('base64url');
  return `${h}.${p}.${sig}`;
}
const now = () => Math.floor(Date.now() / 1000);
let n = 0;
const uid = () => `${Date.now()}${n++}`;

async function nonce() {
  const r = await call('nonce');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.match(r.body.nonce, /^[0-9a-f]{48}$/);
  return r.body.nonce;
}

async function google(claims = {}, opts = {}) {
  const payload = { iss: 'https://accounts.google.com', aud: GOOGLE, iat: now(), exp: now() + 3600, nonce: await nonce(), ...claims };
  return call('proveedor', { proveedor: 'google', credencial: jwt(payload, opts), nombre: opts.nombre ?? 'Halcón' });
}

async function apple(claims = {}, opts = {}) {
  const payload = { iss: 'https://appleid.apple.com', aud: APPLE, iat: now(), exp: now() + 600, nonce: await nonce(), ...claims };
  return call('proveedor', { proveedor: 'apple', credencial: jwt(payload, { kid: 'a1', ...opts }), nombre: opts.nombre ?? 'Lince' });
}

test('proveedores activos con su identificador público', { skip }, async () => {
  const r = await call('proveedores');
  assert.deepEqual(r.body, { proveedores: [{ id: 'google', cliente: GOOGLE }, { id: 'apple', cliente: APPLE }] });
});

test('Google: crea la cuenta sin contraseña, y la segunda vez entra en la misma', { skip }, async () => {
  const sub = `g${uid()}`;
  const email = `halcon${uid()}@gmail.com`;
  const r = await google({ sub, email: email.toUpperCase(), email_verified: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.match(r.body.token, /^[0-9a-f]{64}$/);
  assert.deepEqual(r.body.cuenta, { email, nombre: 'Halcón' }, 'correo en minúsculas y el nombre del perfil (no el de Google)');
  assert.deepEqual(r.body.acceso, { clave: false, proveedores: ['google'] });
  assert.equal(r.body.nueva, true);
  assert.equal(r.body.vinculada, false);
  // La sesión vale como cualquier otra
  const yo = await call('yo', { token: r.body.token });
  assert.equal(yo.status, 200);
  assert.deepEqual(yo.body.acceso, { clave: false, proveedores: ['google'] });
  assert.equal((await call('perfil_guardar', { token: r.body.token, perfil: { nombre: 'Halcón', nivel: 7 }, version: 0 })).status, 200);
  // Otro dispositivo: misma cuenta y mismo perfil
  const otra = await google({ sub, email, email_verified: true }, { nombre: 'Otro' });
  assert.equal(otra.status, 200);
  assert.equal(otra.body.nueva, false);
  assert.equal(otra.body.cuenta.nombre, 'Halcón', 'el nombre no cambia al volver a entrar');
  const leido = await call('perfil_leer', { token: otra.body.token });
  assert.equal(leido.body.perfil.nivel, 7);
  // Con contraseña no entra: dice que use su botón
  const conClave = await call('entrar', { email, password: 'cualquiera1' });
  assert.equal(conClave.status, 401);
  assert.equal(conClave.body.codigo, 'sin_clave');
  // Y no se puede registrar otra cuenta con su correo
  const dup = await call('registro', { email, password: 'trinchera123' });
  assert.equal(dup.status, 409);
  assert.match(dup.body.error, /Google o Apple/);
});

test('tokens que no valen: nonce gastado, destinatario, emisor, caducado, firma, clave, algoritmo', { skip }, async () => {
  const sub = `g${uid()}`;
  const base = () => ({ iss: 'https://accounts.google.com', aud: GOOGLE, sub, iat: now(), exp: now() + 3600 });
  const probar = async (payload, opts, motivo, prov = 'google') => {
    const r = await call('proveedor', { proveedor: prov, credencial: typeof payload === 'string' ? payload : jwt(payload, opts) });
    assert.equal(r.status, 401, `${motivo}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.motivo, motivo);
  };
  // El mismo nonce solo vale una vez
  const nn = await nonce();
  const tok = jwt({ ...base(), nonce: nn });
  assert.equal((await call('proveedor', { proveedor: 'google', credencial: tok })).status, 200);
  const otraVez = await call('proveedor', { proveedor: 'google', credencial: tok });
  assert.equal(otraVez.status, 401);
  assert.equal(otraVez.body.motivo, 'nonce');
  await probar({ ...base() }, {}, 'nonce');
  await probar({ ...base(), nonce: 'f'.repeat(48) }, {}, 'nonce');
  await probar({ ...base(), aud: 'otra-web.apps.googleusercontent.com', nonce: await nonce() }, {}, 'destinatario');
  await probar({ ...base(), aud: APPLE, nonce: await nonce() }, {}, 'destinatario');
  await probar({ ...base(), iss: 'https://evil.example', nonce: await nonce() }, {}, 'emisor');
  // Un token de Google no vale como de Apple (otro emisor y otra clave)
  await probar({ ...base(), aud: APPLE, nonce: await nonce() }, { kid: 'g1' }, 'clave', 'apple');
  await probar({ ...base(), exp: now() - 120, nonce: await nonce() }, {}, 'caducado');
  await probar({ ...base(), iat: now() + 3600, nonce: await nonce() }, {}, 'fecha');
  await probar({ ...base(), nonce: await nonce() }, { key: ajena.privateKey }, 'firma');
  await probar({ ...base(), nonce: await nonce() }, { key: k1.privateKey, kid: 'g2' }, 'firma');
  await probar({ ...base(), nonce: await nonce() }, { kid: 'no-existe' }, 'clave');
  await probar({ ...base(), nonce: await nonce() }, { alg: 'none' }, 'algoritmo');
  await probar({ ...base(), nonce: await nonce() }, { alg: 'HS256' }, 'algoritmo');
  await probar({ ...base(), sub: '', nonce: await nonce() }, {}, 'sujeto');
  await probar('esto.no.es-un-token', {}, 'formato');
  await probar('a.b', {}, 'formato');
  // La clave g2 (la otra de Google) también vale
  assert.equal((await google({ sub }, { key: k2.privateKey, kid: 'g2' })).status, 200);
  // Proveedor que no existe o sin activar
  assert.equal((await call('proveedor', { proveedor: 'facebook', credencial: tok })).status, 400);
});

test('vincular: el correo verificado de Google entra en la cuenta que ya tenía; la contraseña de antes y sus sesiones dejan de valer', { skip }, async () => {
  const email = `aurelia${uid()}@ejemplo.com`;
  const reg = await call('registro', { email, password: 'trinchera123', nombre: 'Aurelia' });
  assert.equal(reg.status, 200);
  assert.equal((await call('perfil_guardar', { token: reg.body.token, perfil: { nombre: 'Aurelia', nivel: 3 }, version: 0 })).status, 200);
  const sub = `g${uid()}`;
  const r = await google({ sub, email, email_verified: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.vinculada, true);
  assert.equal(r.body.nueva, false);
  assert.equal(r.body.clave_retirada, true);
  assert.deepEqual(r.body.cuenta, { email, nombre: 'Aurelia' });
  assert.deepEqual(r.body.acceso, { clave: false, proveedores: ['google'] });
  assert.equal((await call('perfil_leer', { token: r.body.token })).body.perfil.nivel, 3);
  // Quien registró ese correo antes (quizá no era su dueño) se queda fuera:
  // ni su contraseña ni la sesión que tenía abierta
  const e = await call('entrar', { email, password: 'trinchera123' });
  assert.deepEqual([e.status, e.body.codigo], [401, 'sin_clave']);
  assert.equal((await call('yo', { token: reg.body.token })).status, 401, 'la sesión de antes está cerrada');
  // La segunda vez ya no hay nada que retirar
  const otra = await google({ sub, email, email_verified: true });
  assert.deepEqual([otra.status, otra.body.vinculada, otra.body.clave_retirada], [200, false, false]);
  assert.equal((await call('yo', { token: r.body.token })).status, 200, 'y la sesión de Google de antes sigue');
});

test('correo sin verificar: no se vincula a la cuenta de ese correo (cuenta aparte, sin correo)', { skip }, async () => {
  const email = `victima${uid()}@ejemplo.com`;
  assert.equal((await call('registro', { email, password: 'trinchera123' })).status, 200);
  const r = await google({ sub: `g${uid()}`, email, email_verified: false });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.vinculada, false);
  assert.equal(r.body.nueva, true);
  assert.match(r.body.cuenta.email, /^google\.[0-9a-f]{20}@sin-correo\.invalid$/);
});

test('Apple: sin correo (cuenta con correo de relleno) y con correo verificado como texto', { skip }, async () => {
  const sub = `001234.${uid()}`;
  const r = await apple({ sub });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.match(r.body.cuenta.email, /^apple\.[0-9a-f]{20}@sin-correo\.invalid$/);
  assert.deepEqual(r.body.acceso, { clave: false, proveedores: ['apple'] });
  const otra = await apple({ sub });
  assert.equal(otra.body.nueva, false);
  assert.equal(otra.body.cuenta.email, r.body.cuenta.email);
  // Apple manda email_verified como texto "true"; el correo privado de Apple vale igual
  const email = `x${uid()}@privaterelay.appleid.com`;
  const c = await apple({ sub: `002.${uid()}`, email, email_verified: 'true', is_private_email: 'true' });
  assert.equal(c.body.cuenta.email, email);
});

test('cuenta de Google: poner contraseña con «¿Olvidaste la contraseña?» y borrarla escribiendo BORRAR', { skip }, async () => {
  const sub = `g${uid()}`;
  const email = `ruy${uid()}@gmail.com`;
  const r = await google({ sub, email, email_verified: true });
  assert.equal(r.status, 200);
  // Recuperar: le llega el enlace y elige contraseña
  assert.equal((await call('recuperar', { email })).status, 200);
  const { readFileSync } = await import('node:fs');
  const correos = readFileSync(join(dir, 'correos.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const enlace = correos.filter((m) => m.para === email).pop();
  const token = enlace.texto.match(/#\/recuperar\/([0-9a-f]{64})/)[1];
  const res = await call('restablecer', { token, password: 'nueva-clave-9' });
  assert.equal(res.status, 200);
  assert.equal((await call('entrar', { email, password: 'nueva-clave-9' })).status, 200);
  assert.deepEqual((await call('yo', { token: res.body.token })).body.acceso, { clave: true, proveedores: ['google'] });

  // Otra cuenta solo de Apple: se borra escribiendo BORRAR (no tiene contraseña)
  const asub = `003.${uid()}`;
  const a = await apple({ sub: asub });
  const sin = await call('borrar_cuenta', { token: a.body.token });
  assert.equal(sin.status, 400);
  assert.equal(sin.body.campo, 'confirmar');
  assert.equal((await call('borrar_cuenta', { token: a.body.token, confirmar: 'otra cosa' })).status, 400);
  assert.equal((await call('borrar_cuenta', { token: a.body.token, confirmar: ' borrar ' })).status, 200);
  assert.equal((await call('yo', { token: a.body.token })).status, 401);
  // Al volver con Apple, cuenta nueva
  assert.equal((await apple({ sub: asub })).body.nueva, true);
  // La que tiene contraseña sigue pidiéndola para borrarse
  assert.equal((await call('borrar_cuenta', { token: res.body.token, confirmar: 'BORRAR' })).status, 400);
});
