// Tests de la cartera de la cuenta (api/progreso.php) con `php -S` y SQLite:
// migrar una vez, reclamar sin repetir, comprar sin bajar nunca de 0 (ni con
// compras a la vez), el cofre con la hora del servidor y cada cuenta con lo
// suyo. Si no hay PHP en la máquina, se saltan.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COFRES, COMPENSACION_REPETIDO, LIMITES_RECLAMO, MIGRACION_OBJETOS, NIVEL_MAX, TEMPORADA, monedasGesta, premioNivel, premioTemporada, temporadaEn, xpParaNivel } from '../src/catalogo.js';
import { ACHIEVEMENTS, defaultProfile } from '../src/profile.js';
import { contenidoCofre, todasLasRecompensas } from '../src/economia.js';
import { diaTienda, inicioDiaTienda, objetosConocidos, poolCofres, preciosTienda, tiendaDelDia } from '../src/tienda.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const hasPhp = spawnSync('php', ['-r', 'echo extension_loaded("pdo_sqlite") ? 1 : 0;']).stdout?.toString() === '1';
const PORT = 22000 + Math.floor(Math.random() * 1000);
const BASE = `http://127.0.0.1:${PORT}/api/`;
let server;
let dir;

before(async () => {
  if (!hasPhp) return;
  dir = mkdtempSync(join(tmpdir(), 'progreso-'));
  server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', ROOT], { env: { ...process.env, TRINCHERA_DSN: `sqlite:${join(dir, 'p.db')}`, TRINCHERA_SAL: 'x', TRINCHERA_REGISTROS_HORA: '500', PHP_CLI_SERVER_WORKERS: '4' }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`${BASE}progreso.php`, { method: 'POST', body: '{"accion":"hora"}' });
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
/** Una cuenta nueva: { token, email, p(accion, datos) } contra progreso.php */
async function jugador() {
  const email = `cartera${Date.now()}${n++}@ejemplo.com`;
  const r = await post('cuentas.php', 'registro', { email, password: 'trinchera123' });
  assert.equal(r.status, 200, r.text);
  const token = r.body.token;
  return { token, email, p: (accion, data = {}) => post('progreso.php', accion, { token, ...data }) };
}
/** Una cuenta que ya ha traído `saldo` monedas de su dispositivo. */
async function conSaldo(saldo) {
  const j = await jugador();
  const m = await j.p('migrar', { saldo, objetos: [] });
  assert.equal(m.status, 200, m.text);
  assert.equal(m.body.saldo, saldo);
  return j;
}
/** Los movimientos suman exactamente el saldo. */
function cuadra(cartera) {
  assert.equal(cartera.movimientos.reduce((s, m) => s + m.importe, 0), cartera.saldo, 'los movimientos tienen que sumar el saldo');
}

/** Una consulta a la base de datos de las pruebas: la primera columna de la primera fila. */
const sql = (consulta) => spawnSync('php', ['-r', '$p = new PDO("sqlite:" . getenv("DB")); echo $p->query(getenv("Q"))->fetchColumn();'], { env: { ...process.env, DB: join(dir, 'p.db'), Q: consulta } }).stdout.toString();

const precios = preciosTienda();
// Objetos de un solo uso, del más barato al más caro (y el impulso más barato)
const objetosEnVenta = Object.keys(precios).filter((k) => !k.startsWith('impulso:')).sort((a, b) => precios[a] - precios[b] || a.localeCompare(b));
const impulso = Object.keys(precios).filter((k) => k.startsWith('impulso:')).sort((a, b) => precios[a] - precios[b])[0];
const skip = !hasPhp && 'sin PHP';
// Lo que puede salir en un cofre, por rareza (y lo que no sale en ninguno: lo de los niveles y las gestas)
const pool = poolCofres();
const deRareza = (...rs) => pool.filter((e) => rs.includes(e.rareza)).map((e) => e.key);
const fueraDelPool = objetosConocidos().filter((k) => !pool.some((e) => e.key === k));
const temporadaAhora = temporadaEn(Date.now()).id;

test('hora del servidor, sin sesión', { skip }, async () => {
  const antes = Date.now();
  const r = await post('progreso.php', 'hora');
  assert.equal(r.status, 200, r.text);
  assert.ok(Number.isInteger(r.body.ahora));
  assert.ok(Math.abs(r.body.ahora - antes) < 5000, 'en milisegundos y cerca de la hora de aquí');
});

test('la cartera empieza en 0 y migrar trae lo del dispositivo una sola vez', { skip }, async () => {
  const j = await jugador();
  const vacia = await j.p('cartera');
  assert.equal(vacia.status, 200, vacia.text);
  assert.equal(vacia.body.saldo, 0);
  assert.equal(vacia.body.migrado, false);
  assert.deepEqual(vacia.body.movimientos, []);
  assert.deepEqual(vacia.body.inventario, []);
  assert.deepEqual(vacia.body.cofre, { ultimo: 0, listo_en: 0, espera_ms: 0 });
  assert.match(vacia.body.economia, /^[0-9a-f]{10}$/);
  assert.ok(Number.isInteger(vacia.body.ahora));
  // Solo los objetos que existen, y de esos los que se compran o salen en
  // cofres (lo de los niveles y las gestas se gana jugando, no se «trae»)
  const [a, b] = pool.map((e) => e.key);
  const m = await j.p('migrar', { saldo: 1234, objetos: [a, b, a, fueraDelPool[0], 'marco:no-existe', 42, null] });
  assert.equal(m.status, 200, m.text);
  assert.equal(m.body.saldo, 1234);
  assert.equal(m.body.migrado, true);
  assert.deepEqual([...m.body.inventario].sort(), [a, b].sort());
  assert.equal(m.body.movimientos.length, 1);
  assert.equal(m.body.movimientos[0].ref, 'migracion:1');
  assert.equal(m.body.movimientos[0].importe, 1234);
  // Otra vez (desde otro dispositivo, con otras cifras): no cambia nada
  const otra = await j.p('migrar', { saldo: 999999, objetos: objetosConocidos() });
  assert.equal(otra.status, 200);
  assert.equal(otra.body.saldo, 1234);
  assert.equal(otra.body.inventario.length, 2);
  assert.equal(otra.body.movimientos.length, 1);
  // Y la migración no se puede reclamar a mano
  assert.equal((await j.p('reclamar', { ref: 'migracion:2', importe: 10 })).status, 400);
});

test('migrar recorta el saldo: nunca negativo ni por encima del límite', { skip }, async () => {
  const mucho = await jugador();
  assert.equal((await mucho.p('migrar', { saldo: 5e12 })).body.saldo, LIMITES_RECLAMO.migracion);
  const negativo = await jugador();
  assert.equal((await negativo.p('migrar', { saldo: -50 })).body.saldo, 0);
  // El tope es lo que da un mes jugando de verdad, no una fortuna: no se puede comprar media tienda sin jugar
  const tienda = Object.values(preciosTienda()).reduce((a, b) => a + b, 0);
  assert.ok(LIMITES_RECLAMO.migracion <= tienda / 2, `${LIMITES_RECLAMO.migracion} de ${tienda}`);
  const raro = await jugador();
  assert.equal((await raro.p('migrar', { saldo: 'mil' })).status, 400);
  assert.equal((await raro.p('migrar', { saldo: 10, objetos: 'marco:x' })).status, 400);
});

test('migrar no regala la tienda entera: los objetos caben hasta un valor, por su orden', { skip }, async () => {
  const precios = preciosTienda();
  const valor = (l) => l.reduce((n, k) => n + (precios[k] ?? 0), 0);
  const j = await jugador();
  const m = await j.p('migrar', { saldo: 0, objetos: pool.map((e) => e.key) });
  assert.equal(m.status, 200, m.text);
  const inv = m.body.inventario;
  assert.ok(inv.length > 5 && inv.length < pool.length, `${inv.length} de ${pool.length}`);
  assert.ok(valor(inv) <= MIGRACION_OBJETOS, `${valor(inv)}`);
  assert.equal(m.body.recortado, true, 'se dice que no ha entrado todo');
  // Los que solo salen en cofres también cuentan
  const soloCofre = pool.filter((e) => !precios[e.key]).map((e) => e.key);
  const caros = pool.filter((e) => precios[e.key]).sort((a, b) => b.precio - a.precio).map((e) => e.key);
  const k = await jugador();
  const todo = (await k.p('migrar', { saldo: 0, objetos: [...soloCofre, ...caros] })).body.inventario;
  assert.ok(valor(todo) < MIGRACION_OBJETOS - soloCofre.length * 500, 'lo que solo sale en cofres ocupa sitio');
  // Una colección normal entra entera, y no se dice nada
  const n = await jugador();
  const pocos = pool.slice(0, 12).map((e) => e.key);
  const normal = await n.p('migrar', { saldo: 3000, objetos: pocos });
  assert.equal(normal.body.inventario.length, 12);
  assert.equal(normal.body.saldo, 3000);
  assert.equal(normal.body.recortado, undefined);
});

test('reclamar suma una sola vez por ref (y lo apunta con su objeto)', { skip }, async () => {
  const j = await jugador();
  const objeto = deRareza('raro')[0];
  const r1 = await j.p('reclamar', { ref: 'partida:abc123', importe: 70, motivo: 'Victoria' });
  assert.equal(r1.status, 200, r1.text);
  assert.deepEqual([r1.body.ok, r1.body.saldo], [true, 70]);
  assert.ok(Number.isInteger(r1.body.ahora));
  // La misma ref otra vez (un reintento): no suma
  const r2 = await j.p('reclamar', { ref: 'partida:abc123', importe: 70, motivo: 'Victoria' });
  assert.equal(r2.status, 200);
  assert.deepEqual([r2.body.ok, r2.body.repetida, r2.body.saldo], [true, true, 70]);
  // Con objeto (un cofre que lo da) y con importe 0
  const r3 = await j.p('reclamar', { ref: 'cofre:nivel:5', importe: 250, motivo: 'Cofre de comandante', objeto });
  assert.equal(r3.body.saldo, 320, r3.text);
  assert.equal((await j.p('reclamar', { ref: 'gesta:primera_partida', importe: 0, motivo: '<b>Gesta</b>' })).body.saldo, 320);
  // El mismo objeto otra vez en otra reclamación: no pasa nada
  assert.equal((await j.p('reclamar', { ref: 'cofre:nivel:10', importe: 200, objeto })).body.saldo, 520);
  const c = (await j.p('cartera')).body;
  assert.equal(c.saldo, 520);
  assert.equal(c.movimientos.filter((m) => m.ref === 'partida:abc123').length, 1);
  assert.deepEqual(c.inventario, [objeto]);
  // El más nuevo primero, con su motivo limpio
  assert.deepEqual(c.movimientos.map((m) => m.ref), ['cofre:nivel:10', 'gesta:primera_partida', 'cofre:nivel:5', 'partida:abc123']);
  assert.equal(c.movimientos[1].motivo, 'bGesta/b');
  assert.equal(c.movimientos[2].objeto, objeto);
  assert.equal(c.movimientos[3].objeto, null);
  cuadra(c);
});

test('reclamar: por encima del límite se da el límite; tipo desconocido y datos raros → 400', { skip }, async () => {
  const j = await jugador();
  // Pedir de más no da más: se cobra lo que da ese premio (una pestaña de antes de un cambio de importes no pierde el premio)
  const r = await j.p('reclamar', { ref: 'partida:1', importe: LIMITES_RECLAMO.partida + 1000 });
  assert.deepEqual([r.status, r.body.saldo], [200, LIMITES_RECLAMO.partida]);
  const otra = await j.p('reclamar', { ref: 'partida:1', importe: LIMITES_RECLAMO.partida });
  assert.deepEqual([otra.status, otra.body.repetida, otra.body.saldo], [200, true, LIMITES_RECLAMO.partida], 'y esa ref ya está cobrada');
  const daGesta = monedasGesta(ACHIEVEMENTS.find((a) => a.id === 'primera_victoria'));
  const gesta = await j.p('reclamar', { ref: 'gesta:primera_victoria', importe: 300 });
  assert.ok(daGesta < 300);
  assert.equal(gesta.body.saldo, LIMITES_RECLAMO.partida + daGesta, 'una gesta con la cifra de antes: lo que da ahora');
  assert.equal((await j.p('reclamar', { ref: 'loteria:1', importe: 5 })).status, 400, 'tipo desconocido');
  assert.equal((await j.p('reclamar', { ref: 'partida:2', importe: -5 })).status, 400, 'negativo');
  assert.equal((await j.p('reclamar', { ref: 'partida:3', importe: 5.5 })).status, 400, 'con decimales');
  assert.equal((await j.p('reclamar', { ref: 'partida:4', importe: '50' })).status, 400, 'texto');
  assert.equal((await j.p('reclamar', { ref: 'partida:5' })).status, 400, 'sin importe');
  assert.equal((await j.p('reclamar', { ref: 'sin-tipo', importe: 5 })).status, 400, 'ref sin «tipo:»');
  assert.equal((await j.p('reclamar', { ref: 'partida:<script>', importe: 5 })).status, 400, 'ref con caracteres raros');
  assert.equal((await j.p('reclamar', { ref: `partida:${'x'.repeat(130)}`, importe: 5 })).status, 400, 'ref demasiado larga');
  assert.equal((await j.p('reclamar', { ref: 'partida:6', importe: 5, objeto: 'marco:no-existe' })).status, 400, 'objeto que no existe');
  assert.equal((await j.p('reclamar', { ref: 'partida:7', importe: 5, objeto: impulso })).status, 400, 'un impulso no es un objeto');
  assert.equal((await j.p('reclamar', { ref: 'partida:8', importe: 5, objeto: pool[0].key })).status, 400, 'una partida no da objetos');
  assert.equal((await j.p('desconocida')).status, 400);
  const c = (await j.p('cartera')).body;
  assert.equal(c.saldo, LIMITES_RECLAMO.partida + daGesta, 'nada de lo rechazado ha sumado');
  cuadra(c);
});

test('comprar: con monedas sí, el mismo objeto dos veces 409, sin monedas 402 y el saldo no cambia', { skip }, async () => {
  const [barato, caro] = [objetosEnVenta[0], objetosEnVenta[objetosEnVenta.length - 1]];
  const j = await conSaldo(precios[barato] + 10);
  const r = await j.p('comprar', { ref: 'compra:1', objeto: barato });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual([r.body.ok, r.body.saldo], [true, 10]);
  // Reintento de la misma compra: no cobra otra vez
  const rep = await j.p('comprar', { ref: 'compra:1', objeto: barato });
  assert.deepEqual([rep.status, rep.body.repetida, rep.body.saldo], [200, true, 10]);
  // El mismo objeto con otra ref: ya lo tienes
  const dos = await j.p('comprar', { ref: 'compra:2', objeto: barato });
  assert.equal(dos.status, 409);
  assert.equal(dos.body.saldo, 10);
  // Sin monedas
  const sin = await j.p('comprar', { ref: 'compra:3', objeto: caro });
  assert.equal(sin.status, 402);
  assert.equal(sin.body.error, 'No tienes monedas suficientes.');
  assert.equal(sin.body.saldo, 10);
  // Lo que no se vende, y refs que chocarían con las reclamaciones
  assert.equal((await j.p('comprar', { ref: 'compra:4', objeto: 'marco:no-existe' })).status, 400);
  assert.equal((await j.p('comprar', { ref: 'compra:5' })).status, 400);
  assert.equal((await j.p('comprar', { ref: 'partida:9', objeto: barato })).status, 400);
  assert.equal((await j.p('comprar', { ref: 'migracion:1', objeto: barato })).status, 400);
  const c = (await j.p('cartera')).body;
  assert.equal(c.saldo, 10);
  assert.deepEqual(c.inventario, [barato]);
  assert.deepEqual(c.movimientos[0], { importe: -precios[barato], motivo: 'Compra', ref: 'compra:1', objeto: barato, creado: c.movimientos[0].creado });
  cuadra(c);
});

test('los impulsos se pueden comprar más de una vez y no van al inventario', { skip }, async () => {
  const j = await conSaldo(precios[impulso] * 2 + 5);
  assert.equal((await j.p('comprar', { ref: 'compra:i1', objeto: impulso })).body.saldo, precios[impulso] + 5);
  assert.equal((await j.p('comprar', { ref: 'compra:i2', objeto: impulso })).body.saldo, 5);
  assert.equal((await j.p('comprar', { ref: 'compra:i3', objeto: impulso })).status, 402);
  const c = (await j.p('cartera')).body;
  assert.deepEqual(c.inventario, []);
  assert.equal(c.movimientos.filter((m) => m.objeto === impulso).length, 2);
  cuadra(c);
});

test('ofertas del día: precio del servidor, una vez por cuenta, solo hoy y con su ref', { skip }, async () => {
  // Si justo cambia el día durante la prueba, la de «hoy» sería la de ayer
  const ahora = Date.now();
  if (inicioDiaTienda(diaTienda(ahora) + 1) - ahora < 30000) return;
  const hoy = tiendaDelDia(diaTienda(ahora));
  const [obj, , cofre] = hoy.ofertas;
  const j = await conSaldo(obj.precio + cofre.precio + 3);
  const r = await j.p('comprar', { ref: obj.key, objeto: obj.key });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual([r.body.saldo, r.body.objeto], [cofre.precio + 3, obj.objeto], 'cobra el precio rebajado y dice qué se recibe');
  // Otra vez la misma: no cobra (repetida); con otra ref: no vale
  const rep = await j.p('comprar', { ref: obj.key, objeto: obj.key });
  assert.deepEqual([rep.status, rep.body.repetida, rep.body.saldo], [200, true, cofre.precio + 3]);
  assert.equal((await j.p('comprar', { ref: 'compra:otra', objeto: obj.key })).status, 400);
  // La de cofre (consumible): no va al inventario
  const rc = await j.p('comprar', { ref: cofre.key, objeto: cofre.key });
  assert.equal(rc.status, 200, rc.text);
  assert.deepEqual([rc.body.saldo, rc.body.objeto], [3, cofre.objeto]);
  // Ofertas de otro día o que no existen
  const ayer = tiendaDelDia(hoy.dia - 1).ofertas[1].key;
  assert.equal((await j.p('comprar', { ref: ayer, objeto: ayer })).status, 410);
  const manana = tiendaDelDia(hoy.dia + 1).ofertas[1].key;
  assert.equal((await j.p('comprar', { ref: manana, objeto: manana })).status, 410);
  assert.equal((await j.p('comprar', { ref: `oferta:${hoy.dia}:9`, objeto: `oferta:${hoy.dia}:9` })).status, 400);
  assert.equal((await j.p('comprar', { ref: 'oferta:x:1', objeto: 'oferta:x:1' })).status, 400);
  const c = (await j.p('cartera')).body;
  assert.equal(c.saldo, 3);
  assert.deepEqual(c.inventario, [obj.objeto]);
  const m = c.movimientos.find((x) => x.ref === obj.key);
  assert.deepEqual([m.importe, m.objeto, m.motivo], [-obj.precio, obj.objeto, 'Oferta del día']);
  cuadra(c);
  // Otra cuenta también la puede comprar
  const k = await conSaldo(obj.precio);
  assert.equal((await k.p('comprar', { ref: obj.key, objeto: obj.key })).body.saldo, 0);
});

test('compras a la vez: nunca se cobra dos veces el mismo objeto ni se baja de 0', { skip }, async () => {
  // El mismo objeto con dos refs a la vez: solo una cuenta
  const objeto = objetosEnVenta[0];
  const a = await conSaldo(precios[objeto] * 3);
  const dobles = await Promise.all([1, 2, 3, 4].map((i) => a.p('comprar', { ref: `compra:doble${i}`, objeto })));
  assert.deepEqual(dobles.map((r) => r.status).sort(), [200, 409, 409, 409], dobles.map((r) => r.text).join('\n'));
  const ca = (await a.p('cartera')).body;
  assert.equal(ca.saldo, precios[objeto] * 2);
  cuadra(ca);
  // Seis objetos distintos a la vez con monedas para dos: dos sí, cuatro 402
  const seis = objetosEnVenta.filter((k) => precios[k] === precios[objetosEnVenta[0]]).slice(0, 6);
  assert.equal(seis.length, 6, 'hacen falta seis objetos con el mismo precio');
  const p = precios[seis[0]];
  const b = await conSaldo(p * 2 + p - 1);
  const compras = await Promise.all(seis.map((o, i) => b.p('comprar', { ref: `compra:seis${i}`, objeto: o })));
  assert.deepEqual(compras.map((r) => r.status).sort(), [200, 200, 402, 402, 402, 402], compras.map((r) => r.text).join('\n'));
  for (const r of compras) assert.ok(r.body.saldo >= 0);
  const cb = (await b.p('cartera')).body;
  assert.equal(cb.saldo, p - 1);
  assert.equal(cb.inventario.length, 2);
  cuadra(cb);
  // Y el mismo impulso cinco veces a la vez con monedas para dos
  const c = await conSaldo(precios[impulso] * 2 + 1);
  const imp = await Promise.all([1, 2, 3, 4, 5].map((i) => c.p('comprar', { ref: `compra:imp${i}`, objeto: impulso })));
  assert.deepEqual(imp.map((r) => r.status).sort(), [200, 200, 402, 402, 402]);
  const cc = (await c.p('cartera')).body;
  assert.equal(cc.saldo, 1);
  cuadra(cc);
});

test('la misma reclamación a la vez solo suma una vez', { skip }, async () => {
  const j = await jugador();
  const da = premioNivel(7).monedas;
  const rs = await Promise.all([1, 2, 3, 4].map(() => j.p('reclamar', { ref: 'nivel:7', importe: da })));
  assert.ok(rs.every((r) => r.status === 200), rs.map((r) => r.text).join('\n'));
  assert.equal(rs.filter((r) => !r.body.repetida).length, 1);
  const c = (await j.p('cartera')).body;
  assert.equal(c.saldo, da);
  cuadra(c);
});

test('el cofre de suministros: una vez y después hay que esperar (con la hora del servidor)', { skip }, async () => {
  const j = await jugador();
  const r1 = await j.p('reclamar', { ref: 'cofre:suministros:a', importe: 80, motivo: 'Cofre de suministros' });
  assert.equal(r1.status, 200, r1.text);
  assert.equal(r1.body.saldo, 80);
  // Otra ref al momento: aún no se ha llenado
  const r2 = await j.p('reclamar', { ref: 'cofre:suministros:b', importe: 80 });
  assert.equal(r2.status, 409, r2.text);
  assert.ok(r2.body.espera_ms > COFRES.suministros.cadaMs - 60000 && r2.body.espera_ms <= COFRES.suministros.cadaMs, `espera ${r2.body.espera_ms}`);
  assert.ok(r2.body.error);
  // Reintentar la primera no es un 409: ya estaba
  const r3 = await j.p('reclamar', { ref: 'cofre:suministros:a', importe: 80 });
  assert.deepEqual([r3.status, r3.body.repetida, r3.body.saldo], [200, true, 80]);
  // Otros cofres no esperan
  assert.equal((await j.p('reclamar', { ref: 'cofre:semanal-bonus:2026-S49', importe: 150 })).status, 200);
  const c = (await j.p('cartera')).body;
  assert.equal(c.saldo, 230);
  assert.ok(c.cofre.ultimo > 0);
  assert.equal(c.cofre.listo_en, c.cofre.ultimo + COFRES.suministros.cadaMs);
  assert.ok(c.cofre.espera_ms > 0);
  cuadra(c);
});

test('cada premio da lo suyo: niveles, gestas y pasos de la temporada que existen, y no más de lo que dan', { skip }, async () => {
  const j = await jugador();
  const st = async (ref, importe) => (await j.p('reclamar', { ref, importe })).status;
  // Quien pide más de lo que da un premio cobra lo que da (y ya está cobrado)
  const deMas = async (ref, da) => {
    const antes = (await j.p('cartera')).body.saldo;
    const r = await j.p('reclamar', { ref, importe: da + 500 });
    assert.deepEqual([r.status, r.body.saldo - antes], [200, da], `${ref}: pedir de más da ${da}`);
    const otra = await j.p('reclamar', { ref, importe: da });
    assert.deepEqual([otra.status, otra.body.repetida], [200, true]);
  };
  // Niveles: del 2 al máximo, y cada uno con su premio (el 7 no da lo que un cambio de rango)
  assert.equal(await st('nivel:1', 10), 400, 'el nivel 1 no da premio');
  assert.equal(await st(`nivel:${NIVEL_MAX + 1}`, 10), 400, 'más allá del último nivel');
  assert.equal(await st('nivel:007', 10), 400);
  await deMas('nivel:7', premioNivel(7).monedas);
  // Gestas: las del juego, con sus monedas
  const gesta = ACHIEVEMENTS[0];
  assert.equal(await st('gesta:inventada', 10), 400);
  await deMas(`gesta:${gesta.id}`, monedasGesta(gesta));
  // Temporada: la de ahora (o la de al lado) y un paso que exista
  assert.equal(await st(`temporada:${temporadaAhora}:${TEMPORADA.pasos + 1}`, 60), 400, 'paso que no existe');
  assert.equal(await st('temporada:T999:1', 60), 400, 'una temporada que no toca');
  await deMas(`temporada:${temporadaAhora}:1`, premioTemporada(1).monedas);
  const c = (await j.p('cartera')).body;
  assert.equal(c.saldo, premioNivel(7).monedas + monedasGesta(gesta) + premioTemporada(1).monedas);
  cuadra(c);
});

test('cofres: solo los que da el juego, con su tope y con objetos que ese cofre puede sacar', { skip }, async () => {
  const j = await jugador();
  const r = (ref, importe, objeto) => j.p('reclamar', { ref, importe, ...(objeto ? { objeto } : {}) });
  // De dónde sale: un nivel con cofre, el bonus de la semana, un paso con cofre…
  assert.equal((await r('cofre:nivel:7', 100)).status, 400, 'el nivel 7 no da cofre');
  assert.equal((await r('cofre:inventado:1', 100)).status, 400);
  assert.equal((await r(`cofre:temporada:${temporadaAhora}:3`, 100)).status, 400, 'el paso 3 no da cofre');
  const deTemporada = COFRES.temporada.monedas[1];
  const deComandante = COFRES.comandante.monedas[1];
  assert.equal((await r(`cofre:temporada:${temporadaAhora}:10`, deTemporada)).status, 200);
  // …y lo más que da cada uno (el de suministros, mucho menos que el de comandante): pedir más no da más
  const maxSum = COFRES.suministros.monedas[1] + COMPENSACION_REPETIDO.epico;
  const mas = await r('cofre:suministros:x1', maxSum + 500);
  assert.deepEqual([mas.status, mas.body.saldo], [200, deTemporada + maxSum]);
  // El objeto: de la rareza que ese cofre saca (el de suministros no da legendarios)
  const legendario = deRareza('legendario')[0];
  const comun = deRareza('comun')[0];
  assert.ok(legendario, 'hace falta un legendario en el catálogo');
  assert.equal((await r('cofre:semanal-bonus:2026-S01', 50, legendario)).status, 400, 'el de campaña no saca legendarios');
  if (comun) assert.equal((await r('cofre:nivel:5', deComandante, comun)).status, 400, 'el de comandante no saca comunes');
  assert.equal((await r('cofre:nivel:5', deComandante, fueraDelPool[0])).status, 400, 'lo de los niveles y las gestas no sale en cofres');
  assert.equal((await r('cofre:nivel:5', deComandante, legendario)).status, 200);
  const c = (await j.p('cartera')).body;
  assert.deepEqual(c.inventario, [legendario]);
  assert.equal(c.saldo, deTemporada + maxSum + deComandante);
  cuadra(c);
});

test('lo que el juego reclama de verdad (niveles, gestas, temporada y sus cofres), el servidor lo acepta', { skip }, async () => {
  // Un perfil con todo ganado: el último nivel, todas las gestas y la temporada entera
  const p = defaultProfile();
  p.xp = xpParaNivel(NIVEL_MAX);
  for (const a of ACHIEVEMENTS) p.logros[a.id] = Date.now();
  const t = Date.now();
  p.temporada = { ...temporadaEn(t), xp: TEMPORADA.pasos * TEMPORADA.xpPorPaso, especiales: {} };
  const recs = todasLasRecompensas(p, t).filter((r) => r.estado === 'disponible');
  for (const g of ['nivel', 'gesta', 'temporada']) assert.ok(recs.some((r) => r.grupo === g), `hay premios de ${g}`);
  assert.equal(recs.filter((r) => r.grupo === 'nivel').length, NIVEL_MAX - 1);
  const j = await jugador();
  // (los topes por día se saltan aquí: se prueban aparte; esto mira que cada ref y cada cifra valgan)
  const reclamar = async (datos) => {
    let r = await j.p('reclamar', datos);
    if (r.status === 429) {
      sql("DELETE FROM limites WHERE clave LIKE 'tope:%' OR clave LIKE 'prog:%'");
      r = await j.p('reclamar', datos);
    }
    return r;
  };
  let total = 0;
  let cofres = 0;
  for (const r of recs) {
    const res = await reclamar({ ref: r.ref, importe: r.monedas, motivo: r.titulo });
    assert.equal(res.status, 200, `${r.ref} (${r.monedas}): ${res.text}`);
    total += r.monedas;
    if (!r.cofre) continue;
    // Su cofre, con lo que saca el juego (el objeto, si no es repetido)
    const ref = `cofre:${r.ref}`;
    const c = contenidoCofre(p, r.cofre, ref);
    const abierto = await reclamar({ ref, importe: c.total, motivo: 'Cofre', ...(c.objeto && !c.repetido ? { objeto: c.objeto } : {}) });
    assert.equal(abierto.status, 200, `${ref} (${c.total}, ${c.objeto}): ${abierto.text}`);
    if (c.objeto && !c.repetido) p.comprados[c.objeto] = t;
    total += c.total;
    cofres++;
  }
  assert.ok(cofres >= 20, `cofres abiertos: ${cofres}`);
  // Y el de suministros, con lo más que puede dar
  const s = contenidoCofre(p, 'suministros', `cofre:suministros:${t.toString(36)}`);
  assert.equal((await reclamar({ ref: `cofre:suministros:${t.toString(36)}`, importe: s.total, ...(s.objeto && !s.repetido ? { objeto: s.objeto } : {}) })).status, 200);
  assert.equal((await j.p('cartera')).body.saldo, total + s.total);
});

test('cofres de la tienda: se abren los comprados (y tres de antes de tener cuenta)', { skip }, async () => {
  const j = await conSaldo(precios['cofre:campana'] * 2);
  const abrir = async (i, tipo = 'campana') => (await j.p('reclamar', { ref: `cofre:tienda:${tipo}:t${i}`, importe: 150 })).status;
  assert.equal(await abrir(0, 'suministros'), 400, 'el de suministros no se vende');
  // Tres sin comprar (los de antes de tener cuenta) y ni uno más
  assert.deepEqual([await abrir(1), await abrir(2), await abrir(3), await abrir(4)], [200, 200, 200, 409]);
  // Comprar uno abre hueco para uno
  assert.equal((await j.p('comprar', { ref: 'compra:cofre:campana:a', objeto: 'cofre:campana' })).status, 200);
  assert.deepEqual([await abrir(4), await abrir(5)], [200, 409]);
  // Un cofre de otro tipo no sirve para abrir este
  const c = (await j.p('cartera')).body;
  assert.equal(c.saldo, precios['cofre:campana'] + 150 * 4);
  cuadra(c);
});

test('tope de premios por tipo: 429 con `tope`, sin apuntar nada, y los demás tipos siguen', { skip }, async () => {
  const j = await jugador();
  // El bonus de la semana: 3 por semana
  const st = [];
  for (let i = 1; i <= 4; i++) st.push(await j.p('reclamar', { ref: `semanal-bonus:2026-S${10 + i}`, importe: 100 }));
  assert.deepEqual(st.map((r) => r.status), [200, 200, 200, 429]);
  assert.equal(st[3].body.tope, true);
  // Repetir una que ya estaba no gasta tope ni da error
  assert.deepEqual([(await j.p('reclamar', { ref: 'semanal-bonus:2026-S11', importe: 100 })).body.repetida], [true]);
  // Otro tipo no se entera
  assert.equal((await j.p('reclamar', { ref: 'partida:tope1', importe: 10 })).status, 200);
  const c = (await j.p('cartera')).body;
  assert.equal(c.saldo, 310, 'la que no cupo no ha sumado');
  assert.ok(!c.movimientos.some((m) => m.ref === 'semanal-bonus:2026-S14'));
  // Pasada la semana (aquí, borrando la cuenta de tope), entra
  sql("DELETE FROM limites WHERE clave LIKE 'tope:semanal-bonus:%'");
  assert.equal((await j.p('reclamar', { ref: 'semanal-bonus:2026-S14', importe: 100 })).status, 200);
  cuadra((await j.p('cartera')).body);
});

test('los movimientos: los 50 últimos, el más nuevo primero', { skip }, async () => {
  const j = await jugador();
  for (let i = 1; i <= 55; i++) {
    // (como si cada tanda fuera de un día distinto: el tope de partidas es por día)
    if (i % 30 === 0) sql("DELETE FROM limites WHERE clave LIKE 'tope:%'");
    assert.equal((await j.p('reclamar', { ref: `partida:m${i}`, importe: 1 })).status, 200);
  }
  const c = (await j.p('cartera')).body;
  assert.equal(c.saldo, 55);
  assert.equal(c.movimientos.length, 50);
  assert.equal(c.movimientos[0].ref, 'partida:m55');
  assert.equal(c.movimientos[49].ref, 'partida:m6');
});

test('cada cuenta con lo suyo: otra no ve ni gasta tu cartera; sin sesión, 401', { skip }, async () => {
  const objeto = objetosEnVenta[0];
  const a = await conSaldo(precios[objeto] * 2);
  await a.p('reclamar', { ref: 'partida:compartida', importe: 30 });
  const b = await jugador();
  const cb = (await b.p('cartera')).body;
  assert.equal(cb.saldo, 0);
  assert.deepEqual(cb.movimientos, []);
  // B no puede comprar con las monedas de A
  assert.equal((await b.p('comprar', { ref: 'compra:1', objeto })).status, 402);
  // La misma ref en otra cuenta es otra reclamación
  const rb = await b.p('reclamar', { ref: 'partida:compartida', importe: 30 });
  assert.deepEqual([rb.status, rb.body.repetida, rb.body.saldo], [200, undefined, 30]);
  assert.equal((await a.p('cartera')).body.saldo, precios[objeto] * 2 + 30);
  // Sin sesión o con un token falso
  for (const accion of ['cartera', 'migrar', 'reclamar', 'comprar']) {
    assert.equal((await post('progreso.php', accion, { token: 'f'.repeat(64), ref: 'partida:x', importe: 1, objeto })).status, 401, accion);
    assert.equal((await post('progreso.php', accion, { ref: 'partida:x', importe: 1 })).status, 401, accion);
  }
  // Y nada de GET
  assert.equal((await fetch(`${BASE}progreso.php`)).status, 405);
});

test('borrar la cuenta se lleva su cartera', { skip }, async () => {
  const j = await conSaldo(500);
  assert.equal((await j.p('reclamar', { ref: 'cofre:nivel:5', importe: 10, objeto: deRareza('raro')[0] })).status, 200);
  const id = Number(sql(`SELECT id FROM cuentas WHERE email = '${j.email}'`));
  assert.ok(id > 0);
  const filas = () => ['carteras', 'movimientos', 'inventario'].map((t) => Number(sql(`SELECT COUNT(*) FROM ${t} WHERE cuenta_id = ${id}`)));
  assert.deepEqual(filas(), [1, 2, 1], 'cartera, dos movimientos y un objeto');
  assert.equal((await post('cuentas.php', 'borrar_cuenta', { token: j.token, password: 'trinchera123' })).status, 200);
  assert.deepEqual(filas(), [0, 0, 0]);
});
