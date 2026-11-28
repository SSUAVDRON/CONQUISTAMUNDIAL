// Tests de la API social (api/social.php): amigos, invitaciones a sala y
// clanes, con `php -S` y SQLite. Si no hay PHP en la máquina, se saltan.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const hasPhp = spawnSync('php', ['-r', 'echo extension_loaded("pdo_sqlite") ? 1 : 0;']).stdout?.toString() === '1';
const PORT = 20000 + Math.floor(Math.random() * 1000);
const BASE = `http://127.0.0.1:${PORT}/api/`;
let server;
let dir;

before(async () => {
  if (!hasPhp) return;
  dir = mkdtempSync(join(tmpdir(), 'social-'));
  server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', ROOT], { env: { ...process.env, TRINCHERA_DSN: `sqlite:${join(dir, 's.db')}`, TRINCHERA_SAL: 'x', TRINCHERA_REGISTROS_HORA: '500', PHP_CLI_SERVER_WORKERS: '4' }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`${BASE}cuentas.php`, { method: 'POST', body: '{"accion":"proveedores"}' });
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

const post = async (file, accion, data = {}) => {
  const res = await fetch(`${BASE}${file}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accion, ...data }) });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text };
  }
  return { status: res.status, body, text };
};
let n = 0;
/** Una cuenta nueva con su ficha pública: { token, s(accion, datos), yo } */
async function jugador(nombre, nivel = 5) {
  const email = `social${Date.now()}${n++}@ejemplo.com`;
  const r = await post('cuentas.php', 'registro', { email, password: 'trinchera123', nombre });
  assert.equal(r.status, 200, r.text);
  const token = r.body.token;
  const s = (accion, data = {}) => post('social.php', accion, { token, ...data });
  const f = await s('ficha_guardar', { ficha: { nombre, nivel, titulo: 'Conquistador', emblema: { shape: 'escudo', symbol: 'aguila', bg: '#112233', fg: '#ffffff' }, victorias: nivel * 2, partidas: nivel * 5, email: 'no-se-guarda@x.com', monedas: 999 } });
  assert.equal(f.status, 200, f.text);
  assert.match(f.body.codigo, /^[A-Z2-9]{8}$/);
  const yo = (await s('social')).body.yo;
  return { token, s, yo, email };
}
const skip = !hasPhp && 'sin PHP';

test('amigos: código, solicitud, aceptar, en línea y búsqueda (sin datos privados)', { skip }, async () => {
  const a = await jugador('Aurelia');
  const b = await jugador('Borgoña');
  const c = await jugador('Aurora');
  // B pide a A con su código (con guion y en minúsculas también vale)
  const code = a.yo.codigo;
  const r = await b.s('amigo_solicitar', { codigo: `${code.slice(0, 4).toLowerCase()}-${code.slice(4)}` });
  assert.deepEqual(r.body, { ok: true, estado: 'enviada' });
  let sa = (await a.s('social')).body;
  assert.equal(sa.recibidas.length, 1);
  assert.equal(sa.recibidas[0].nombre, 'Borgoña');
  assert.equal((await b.s('social')).body.enviadas.length, 1);
  // A acepta: amigos los dos, en línea
  assert.equal((await a.s('amigo_responder', { id: sa.recibidas[0].id, aceptar: true })).status, 200);
  sa = (await a.s('social', { estado: 'sala' })).body;
  assert.equal(sa.amigos.length, 1);
  assert.equal(sa.amigos[0].ficha.titulo, 'Conquistador');
  assert.equal(sa.amigos[0].estado, 'menu', 'B en línea, en el menú');
  const sb = (await b.s('social')).body;
  assert.equal(sb.amigos[0].estado, 'sala', 'A, en una sala');
  // Nada privado en la ficha ni en las respuestas
  assert.ok(!JSON.stringify(sb).includes('@'), 'sin correos');
  assert.ok(!('monedas' in sb.amigos[0].ficha) && !('email' in sb.amigos[0].ficha));
  // Pedir otra vez: ya sois amigos
  assert.equal((await b.s('amigo_solicitar', { codigo: code })).body.estado, 'amigos');
  // Pedirse a la vez: amigos al momento
  assert.equal((await c.s('amigo_solicitar', { codigo: a.yo.codigo })).body.estado, 'enviada');
  assert.equal((await a.s('amigo_solicitar', { codigo: c.yo.codigo })).body.estado, 'amigos');
  // Errores claros
  assert.equal((await a.s('amigo_solicitar', { codigo: a.yo.codigo })).status, 400, 'tu propio código');
  assert.equal((await a.s('amigo_solicitar', { codigo: 'ZZZZ-ZZZZ' })).status, 404);
  assert.equal((await a.s('amigo_solicitar', { codigo: 'hola' })).status, 400);
  // Búsqueda por nombre (prefijo, sin distinguir mayúsculas) y por código
  const busq = (await b.s('buscar', { texto: 'au' })).body.jugadores;
  const nombres = busq.map((j) => j.nombre).sort();
  assert.deepEqual(nombres, ['Aurelia', 'Aurora']);
  assert.equal(busq.find((j) => j.nombre === 'Aurelia').relacion, 'amigos');
  assert.equal(busq.find((j) => j.nombre === 'Aurora').relacion, '');
  assert.equal((await b.s('buscar', { texto: c.yo.codigo })).body.jugadores[0].nombre, 'Aurora');
  assert.equal((await b.s('buscar', { texto: '%' })).body.jugadores.length, 0, 'los comodines no valen');
  // Quitar amigo
  assert.equal((await a.s('amigo_quitar', { id: c.yo.id })).status, 200);
  assert.equal((await c.s('social')).body.amigos.length, 0);
  // Sin sesión, nada
  assert.equal((await post('social.php', 'social', { token: 'f'.repeat(64) })).status, 401);
});

test('invitaciones: solo a amigos, a una sala, y caducan o se borran', { skip }, async () => {
  const a = await jugador('Castilla');
  const b = await jugador('Dalmacia');
  const c = await jugador('Etruria');
  await b.s('amigo_solicitar', { codigo: a.yo.codigo });
  await a.s('amigo_responder', { id: b.yo.id, aceptar: true });
  assert.equal((await a.s('invitar', { id: b.yo.id, sala: 'abc23', red: 'b=1' })).status, 200);
  assert.equal((await a.s('invitar', { id: c.yo.id, sala: 'abc23' })).status, 403, 'no es tu amigo');
  assert.equal((await a.s('invitar', { id: b.yo.id, sala: 'NO VALE' })).status, 400);
  const inv = (await b.s('social')).body.invitaciones;
  assert.equal(inv.length, 1);
  assert.equal(inv[0].sala, 'abc23');
  assert.equal(inv[0].red, 'b=1');
  assert.equal(inv[0].de.nombre, 'Castilla');
  // Invitar otra vez no la duplica; del servidor de salas solo viaja su número
  await a.s('invitar', { id: b.yo.id, sala: 'xyz45', red: 'broker=wss:otro.io' });
  assert.equal((await b.s('social')).body.invitaciones[0].red, '', 'nada de parámetros ajenos en el enlace');
  assert.equal((await b.s('social')).body.invitaciones.length, 1);
  assert.equal((await b.s('invitacion_borrar', { id: (await b.s('social')).body.invitaciones[0].id })).status, 200);
  assert.equal((await b.s('social')).body.invitaciones.length, 0);
});

test('clanes: crear, etiqueta única, unirse (abierto o con solicitud), rangos, expulsar, salir y disolver', { skip }, async () => {
  const lider = await jugador('Fenicia', 20);
  const b = await jugador('Galia', 8);
  const c = await jugador('Hispania', 3);
  const d = await jugador('Iliria', 4);
  const uniq = String(Date.now()).slice(-3);
  const tag = `L${uniq}`;
  const cr = await lider.s('clan_crear', { nombre: `Legión ${uniq}`, tag: tag.toLowerCase(), descripcion: 'Los del norte <b>', insignia: { shape: 'circulo', symbol: 'corona', bg: '#aa2200', fg: '#ffd700' }, abierto: false });
  assert.equal(cr.status, 200, cr.text);
  assert.equal(cr.body.clan.tag, tag, 'en mayúsculas');
  assert.equal(cr.body.clan.descripcion, 'Los del norte b');
  assert.equal(cr.body.clan.miembros, 1);
  const id = cr.body.clan.id;
  // Etiqueta y nombre únicos; un clan a la vez
  assert.equal((await c.s('clan_crear', { nombre: 'Otro', tag })).body.campo, 'tag');
  assert.equal((await c.s('clan_crear', { nombre: `legión ${uniq}`, tag: `Q${uniq}` })).body.campo, 'nombre');
  assert.equal((await lider.s('clan_crear', { nombre: 'Segundo', tag: `S${uniq}` })).status, 409);
  assert.equal((await c.s('clan_crear', { nombre: 'ab', tag: 'XY' })).status, 400, 'nombre corto');
  // Cerrado: B pide entrar; el líder ve la solicitud y acepta
  assert.equal((await b.s('clan_unirse', { id })).body.estado, 'pedido');
  assert.deepEqual((await b.s('social')).body.pedidos, [id]);
  const ver = (await lider.s('clan_ver', { id })).body;
  assert.equal(ver.rol, 'lider');
  assert.equal(ver.solicitudes.length, 1);
  assert.equal((await b.s('clan_responder', { cuenta: b.yo.id, aceptar: true })).status, 403, 'un aspirante no acepta');
  assert.equal((await lider.s('clan_responder', { cuenta: b.yo.id, aceptar: true })).status, 200);
  let sb = (await b.s('social')).body;
  assert.equal(sb.clan.tag, tag);
  assert.equal(sb.clan.rol, 'miembro');
  // El clan se ve en la ficha de sus miembros (la chapa con la etiqueta)
  await b.s('amigo_solicitar', { codigo: c.yo.codigo });
  assert.equal((await c.s('social')).body.recibidas[0].clan.tag, tag);
  // Abierto: C entra directamente
  assert.equal((await lider.s('clan_editar', { descripcion: 'Abierto a todos', abierto: true, insignia: { shape: 'rombo', symbol: 'corona', bg: '#000000', fg: '#ffffff' } })).status, 200);
  assert.equal((await c.s('clan_unirse', { id })).body.estado, 'dentro');
  // Rangos: B oficial; un oficial no expulsa al líder ni a otro oficial, sí a un miembro
  assert.equal((await lider.s('clan_rol', { cuenta: b.yo.id, rol: 'oficial' })).status, 200);
  assert.equal((await b.s('clan_expulsar', { cuenta: lider.yo.id })).status, 403);
  assert.equal((await b.s('clan_rol', { cuenta: c.yo.id, rol: 'oficial' })).status, 403, 'solo el líder cambia rangos');
  assert.equal((await b.s('clan_expulsar', { cuenta: c.yo.id })).status, 200);
  assert.equal((await c.s('social')).body.clan, null);
  // Listado y búsqueda de clanes
  const lista = (await d.s('clanes', { texto: `legión ${uniq}`.slice(0, 6) })).body.clanes;
  const mio = lista.find((x) => x.id === id);
  assert.ok(mio && mio.miembros === 2 && mio.victorias === 40 + 16, 'suma las victorias de sus miembros');
  assert.ok((await d.s('clanes', { texto: tag.toLowerCase() })).body.clanes.some((x) => x.id === id), 'por etiqueta');
  // El líder se va: el oficial hereda el clan
  assert.equal((await lider.s('clan_salir')).status, 200);
  const vb = (await b.s('clan_ver', { id })).body;
  assert.equal(vb.rol, 'lider');
  assert.equal(vb.miembros.length, 1);
  // Pasar el liderazgo
  await d.s('clan_unirse', { id });
  assert.equal((await b.s('clan_rol', { cuenta: d.yo.id, rol: 'lider' })).status, 200);
  assert.equal((await d.s('clan_ver', { id })).body.rol, 'lider');
  assert.equal((await b.s('clan_ver', { id })).body.rol, 'oficial');
  // Se van todos: el clan se disuelve
  await b.s('clan_salir');
  await d.s('clan_salir');
  assert.equal((await d.s('clan_ver', { id })).status, 404);
});

test('borrar la cuenta borra también sus amistades y su clan', { skip }, async () => {
  const a = await jugador('Jutlandia');
  const b = await jugador('Kartvelia');
  await b.s('amigo_solicitar', { codigo: a.yo.codigo });
  await a.s('amigo_responder', { id: b.yo.id, aceptar: true });
  const tag = `K${String(Date.now()).slice(-3)}`;
  const id = (await a.s('clan_crear', { nombre: `Kartos ${tag}`, tag, abierto: true })).body.clan.id;
  await b.s('clan_unirse', { id });
  const del = await post('cuentas.php', 'borrar_cuenta', { token: a.token, password: 'trinchera123' });
  assert.equal(del.status, 200, del.text);
  const sb = (await b.s('social')).body;
  assert.equal(sb.amigos.length, 0, 'sin el amigo borrado');
  assert.equal(sb.clan.rol, 'lider', 'el clan pasa a quien queda');
});

test('muchas peticiones a la vez con SQLite: ninguna falla por cerrojos', { skip }, async () => {
  const js = await Promise.all(Array.from({ length: 8 }, (_, i) => jugador(`Concurrente ${i}`)));
  const st = [];
  for (let round = 0; round < 4; round++) {
    const rs = await Promise.all(js.flatMap((j, i) => [j.s('social'), j.s('amigo_solicitar', { codigo: js[(i + 1) % js.length].yo.codigo })]));
    for (const r of rs) st.push(r.status);
  }
  assert.deepEqual([...new Set(st)], [200], `estados: ${st.join(',')}`);
});

test('búsqueda, nombre público y límite de clanes', { skip }, async () => {
  const a = await jugador('Templars');
  const b = await jugador('Buscador');
  // Un nombre de 8 letras que parece un código también se encuentra
  const r = await b.s('buscar', { texto: 'Templars' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.jugadores.map((j) => j.nombre), ['Templars']);
  // Sin ficha guardada, el nombre público es «Jugador» (nunca sale del correo)
  const email = `juan.perez.${Date.now()}@ejemplo.com`;
  const reg = await post('cuentas.php', 'registro', { email, password: 'trinchera123', nombre: '' });
  assert.equal(reg.status, 200, reg.text);
  const yo = (await post('social.php', 'social', { token: reg.body.token })).body.yo;
  assert.equal(yo.nombre, 'Jugador');
  assert.equal((await b.s('buscar', { texto: 'juan.p' })).body.jugadores.length, 0);
  // Nombres o etiquetas repetidos no gastan el límite diario de clanes
  const c = await jugador('Fundador');
  const tag = `T${(Date.now() % 1000).toString(36).toUpperCase()}`;
  assert.equal((await a.s('clan_crear', { nombre: `Orden ${tag}`, tag, abierto: true })).status, 200);
  for (let i = 0; i < 6; i++) assert.equal((await c.s('clan_crear', { nombre: `Otra ${i} ${tag}`, tag })).status, 409);
  assert.equal((await c.s('clan_crear', { nombre: `Legión ${tag}`, tag: `${tag}X`.slice(0, 5) })).status, 200);
});

test('perfil público: se publica con la ficha, se ve sin sesión por su código y se puede ocultar', { skip }, async () => {
  const a = await jugador('Numidia', 23);
  const b = await jugador('Ostrogodia');
  const perfil = {
    v: 1,
    nombre: 'Numidia',
    nivel: 23,
    rangoMilitar: 'teniente',
    titulo: 'el Conquistador',
    emblema: { shape: 'escudo', symbol: 'aguila', bg: '#1f5f8b', fg: '#ffe3a1', flag: 'es' },
    marco: 'laurel',
    estandarte: 'oro_negro',
    colorNombre: 'oro',
    color: '#2f9e6f',
    stats: { partidas: 87, victorias: 31, eliminaciones: 412, edificios: 1630, alianzas: 58, online: 22, clasificatorias: 24, mejorPct: 0.62, mejorTiempo: 642, tiempoJugado: 127020 },
    gestas: 25,
    medallas: ['primera_victoria', 'medio_mundo', 'tormenta', 'cuarta_de_mas', 'Mal <b>'],
    rango: { puntos: 1345, colocacion: 5, partidas: 18, victorias: 6, mejor: 1410, mmr: 1370, aplicadas: ['secreto'] },
    rangoOnline: { puntos: 905, colocacion: 5, partidas: 9, victorias: 2, mejor: 960 },
    estilo: { conquista: 0.74, economia: 0.66, diplomacia: 0.29, clave: 'conquista' },
    partidas: Array.from({ length: 14 }, (_, i) => ({ f: 1795878000000 - i * 1e7, r: i % 3 ? 'd' : 'v', p: 1 + i, de: 91, m: 'mundo', d: 600 + i, pct: 0.5, t: i % 2 ? 'ia' : 'clasif', pl: i % 2 ? undefined : 12, config: { secreto: 1 } })),
    // Nada de esto se guarda
    email: 'numidia@ejemplo.com',
    monedas: 9999,
    apiRango: { id: 'f'.repeat(32), secreto: 'e'.repeat(64) },
    ajustes: { musica: false },
  };
  const g = await a.s('ficha_guardar', { ficha: { nombre: 'Numidia', nivel: 23 }, perfil });
  assert.equal(g.status, 200, g.text);
  assert.equal(g.body.publico, true, 'público por defecto');
  // Su clan sale en el perfil (lo pone el servidor)
  const tag = `N${String(Date.now()).slice(-3)}`;
  assert.equal((await a.s('clan_crear', { nombre: `Numidas ${tag}`, tag, abierto: true })).status, 200);
  // Cualquiera lo ve con su código, sin sesión (y con guion o en minúsculas)
  const code = a.yo.codigo;
  const r = await post('social.php', 'ficha', { codigo: `${code.slice(0, 4).toLowerCase()}-${code.slice(4)}` });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.codigo, code);
  assert.deepEqual(r.body.clan, { tag, nombre: `Numidas ${tag}` });
  const p = r.body.perfil;
  assert.equal(p.nombre, 'Numidia');
  assert.equal(p.nivel, 23);
  assert.equal(p.estandarte, 'oro_negro');
  assert.equal(p.stats.victorias, 31);
  assert.deepEqual(p.medallas, ['primera_victoria', 'medio_mundo', 'tormenta'], 'tres como mucho y solo ids válidos');
  assert.equal(p.partidas.length, 10, 'las últimas 10 partidas');
  assert.equal(p.partidas[0].pl, 12);
  assert.ok(!('pl' in p.partidas[1]));
  assert.deepEqual(Object.keys(p.rango).sort(), ['colocacion', 'mejor', 'partidas', 'puntos', 'victorias']);
  // Nada privado
  const txt = JSON.stringify(r.body);
  for (const k of ['@', 'email', 'monedas', 'apiRango', 'secreto', 'ajustes', 'mmr', 'aplicadas', 'token', 'config']) assert.ok(!txt.includes(k), `sin «${k}»`);
  // Lo que ve otro jugador con sesión es lo mismo (el token no cambia nada)
  assert.deepEqual((await b.s('ficha', { codigo: code })).body, r.body);
  // Códigos que no existen o mal escritos: 404, igual que uno privado
  assert.equal((await post('social.php', 'ficha', { codigo: 'ZZZZ-ZZZZ' })).status, 404);
  assert.equal((await post('social.php', 'ficha', { codigo: '<script>' })).status, 404);
  // Sin perfil publicado todavía (solo la ficha corta): 404
  assert.equal((await post('social.php', 'ficha', { codigo: b.yo.codigo })).status, 404);
  // Lo oculta: 404 con el mismo mensaje; lo vuelve a enseñar
  assert.equal((await a.s('ficha_guardar', { ficha: { nombre: 'Numidia' }, publico: false })).body.publico, false);
  const off = await post('social.php', 'ficha', { codigo: code });
  assert.equal(off.status, 404);
  assert.equal(off.body.error, (await post('social.php', 'ficha', { codigo: 'ZZZZ-ZZZZ' })).body.error, 'no se distingue de uno que no existe');
  assert.equal((await a.s('ficha_guardar', { ficha: { nombre: 'Numidia' }, perfil, publico: true })).status, 200);
  assert.equal((await post('social.php', 'ficha', { codigo: code })).status, 200);
  // Tamaño: un perfil enorme no pasa (ni la petición)
  const big = await a.s('ficha_guardar', { ficha: { nombre: 'Numidia' }, perfil: { ...perfil, relleno: 'x'.repeat(40000) } });
  assert.equal(big.status, 413);
  // Al borrar la cuenta, su perfil público desaparece
  assert.equal((await post('cuentas.php', 'borrar_cuenta', { token: a.token, password: 'trinchera123' })).status, 200);
  assert.equal((await post('social.php', 'ficha', { codigo: code })).status, 404);
});

test('la API interna no se sirve sola', { skip }, async () => {
  // Con php -S no hay .htaccess, pero las piezas internas no responden nada útil
  for (const f of ['sesion.php', 'social-comun.php']) {
    const r = await fetch(`${BASE}${f}`, { method: 'POST', body: '{}' });
    const t = await r.text();
    assert.ok(!t.includes('"amigos"') && !t.includes('"token"'), f);
  }
});
