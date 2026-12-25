// El despliegue en Hostinger: producción sirve SU copia de la API (web/api/,
// la que se validó en prueba/), no la de desarrollo de la raíz; cada copia
// dice cuál es, y la de web/ usa los datos y las direcciones de la raíz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const hasPhp = spawnSync('php', ['-r', 'echo extension_loaded("pdo_sqlite") ? 1 : 0;']).stdout?.toString() === '1';
const skip = !hasPhp && 'sin PHP';

test('.htaccess: /api/ es la copia publicada (web/api/) si existe; y el script la publica con su versión', () => {
  const ht = readFileSync(join(ROOT, '.htaccess'), 'utf8');
  const i = ht.indexOf('RewriteCond %{DOCUMENT_ROOT}/web/api/$1 -f');
  const j = ht.indexOf('RewriteRule ^api/([a-z-]+\\.php)$ web/api/$1 [L]');
  assert.ok(i > 0 && j > i && j - i < 80, 'la condición va justo antes de la regla');
  // Antes de la regla que manda a la raíz a quien pide web/ a mano (si no, la API daría vueltas)
  assert.ok(j < ht.indexOf('RewriteCond %{THE_REQUEST}'));
  assert.match(ht, /Header always set X-Content-Type-Options "nosniff"/);
  assert.match(ht, /Strict-Transport-Security "max-age=\d+" env=HTTPS/);
  const sh = readFileSync(join(ROOT, 'herramientas', 'hostinger.sh'), 'utf8');
  assert.match(sh, /cp prueba\/api\/\*\.php prueba\/api\/\*\.json prueba\/api\/\.htaccess web\/api\//);
  assert.match(sh, /> "\$CARPETA\/api\/version\.txt"/);
  // Y nada de la API interna se sirve (ni la versión como archivo: va en la cabecera)
  assert.match(readFileSync(join(ROOT, 'api', '.htaccess'), 'utf8'), /\|txt\)\$/);
});

test('el arte con huella (arte-<huella>.js): la raíz lo sirve desde web/, se guarda un año y el script lo publica y comprueba', () => {
  const ht = readFileSync(join(ROOT, '.htaccess'), 'utf8');
  const regla = ht.split('\n').find((l) => l.includes('RewriteRule') && l.includes('mapas-') && l.includes('web/$1'));
  assert.ok(regla && regla.includes('(arte-[0-9a-f]+\\.js)'), regla);
  // La regla de «un año» va DESPUÉS de la de «comprobar siempre» de los .js: gana la última
  const siempre = ht.indexOf('<FilesMatch "\\.(html|js|css|webmanifest)$">');
  const anio = ht.indexOf('arte-[0-9a-f]+\\.js)$">');
  assert.ok(siempre > 0 && anio > siempre, 'orden de las reglas de caché');
  assert.match(ht.slice(anio, anio + 120), /max-age=31536000, immutable/);
  const sh = readFileSync(join(ROOT, 'herramientas', 'hostinger.sh'), 'utf8');
  assert.match(sh, /cp dist\/web\/index\.html [^\n]*dist\/web\/arte-\*\.js [^\n]*prueba\//);
  assert.match(sh, /cp prueba\/index\.html [^\n]*prueba\/arte-\*\.js [^\n]*web\//);
  assert.match(sh, /rm -f prueba\/index\.html [^\n]*prueba\/arte-\*\.js/);
  assert.match(sh, /rm -f web\/index\.html [^\n]*web\/arte-\*\.js/);
  // Y lo que la página pide tiene que estar: el script lo comprueba antes de subir
  assert.match(sh, /grep -oE '[^']*arte-\[0-9a-f\]\{12\}\\\.js[^']*' "\$CARPETA\/index\.html"/);
  // Lo mismo con el trabajador en segundo plano (taller-<huella>.js)
  assert.ok(regla.includes('(taller-[0-9a-f]+\\.js)'), regla);
  assert.ok(ht.indexOf('|taller-[0-9a-f]+\\.js|', siempre) > siempre);
  assert.match(sh, /cp dist\/web\/index\.html [^\n]*dist\/web\/taller-\*\.js [^\n]*prueba\//);
  assert.match(sh, /cp prueba\/index\.html [^\n]*prueba\/taller-\*\.js [^\n]*web\//);
  assert.match(sh, /rm -f prueba\/index\.html [^\n]*prueba\/taller-\*\.js/);
  assert.match(sh, /rm -f web\/index\.html [^\n]*web\/taller-\*\.js/);
});

test('la comprobación del script solo toma por archivo de arte el que lo es (en la página hay otros «arte-….js»)', () => {
  const sh = readFileSync(join(ROOT, 'herramientas', 'hostinger.sh'), 'utf8');
  const patron = sh.match(/grep -oE '([^']+)' "\$CARPETA\/index\.html"/)[1];
  const re = new RegExp(patron, 'g');
  const pagina = '<script src="arte-89a87bc9f600.js"></script> new Worker("taller-0123456789ab.js") // ver arte-grupos.js y arte-rangos.js · mapas-mundo-c9d36ef6b5f3.json icono-192-914a99a595.png';
  assert.deepEqual(pagina.match(re), ['arte-89a87bc9f600.js', 'taller-0123456789ab.js', 'mapas-mundo-c9d36ef6b5f3.json', 'icono-192-914a99a595.png']);
});

test('cada copia de la API dice cuál es, y la de web/ escribe enlaces a la raíz (la de prueba, a …/prueba/)', { skip }, async () => {
  const home = mkdtempSync(join(tmpdir(), 'despliegue-'));
  const web = join(home, 'public_html');
  for (const sub of ['api', 'prueba/api', 'web/api']) {
    mkdirSync(join(web, sub), { recursive: true });
    cpSync(join(ROOT, 'api'), join(web, sub), { recursive: true });
  }
  writeFileSync(join(web, 'prueba/api/version.txt'), 'prueba abc1234 2026-12-05\n');
  writeFileSync(join(web, 'web/api/version.txt'), 'produccion abc1234 <b>2026</b>\n');
  const port = 23000 + Math.floor(Math.random() * 1000);
  const correos = join(home, 'correos.jsonl');
  const env = { ...process.env, TRINCHERA_CORREO_ARCHIVO: correos, TRINCHERA_PROVEEDORES: join(home, 'sin.json') };
  delete env.TRINCHERA_DSN;
  delete env.TRINCHERA_URL;
  const srv = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', web], { env, stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}`;
  const post = async (ruta, body) => {
    const res = await fetch(`${base}${ruta}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json(), cabecera: res.headers.get('x-trinchera-api') };
  };
  try {
    let listo = null;
    for (let i = 0; i < 50 && !listo; i++) {
      try {
        listo = await post('/api/progreso.php', { accion: 'hora' });
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    assert.equal(listo.status, 200);
    assert.equal(listo.cabecera, null, 'la de desarrollo (la raíz) no lleva versión');
    assert.equal((await post('/prueba/api/progreso.php', { accion: 'hora' })).cabecera, 'prueba abc1234 2026-12-05');
    assert.equal((await post('/web/api/progreso.php', { accion: 'hora' })).cabecera, 'produccion abc1234 b2026b', 'sin caracteres raros');
    // Una cuenta creada por la API de producción (web/api) y el enlace de su correo
    const email = `despliegue${Date.now()}@ejemplo.com`;
    assert.equal((await post('/web/api/cuentas.php', { accion: 'registro', email, password: 'trinchera123' })).status, 200);
    assert.equal((await post('/web/api/cuentas.php', { accion: 'recuperar', email })).status, 200);
    // …que la API de la raíz ve (misma base de datos) y la de prueba no
    assert.equal((await post('/api/cuentas.php', { accion: 'entrar', email, password: 'trinchera123' })).status, 200);
    assert.equal((await post('/prueba/api/cuentas.php', { accion: 'entrar', email, password: 'trinchera123' })).status, 401);
    const emailP = `prueba${Date.now()}@ejemplo.com`;
    assert.equal((await post('/prueba/api/cuentas.php', { accion: 'registro', email: emailP, password: 'trinchera123' })).status, 200);
    assert.equal((await post('/prueba/api/cuentas.php', { accion: 'recuperar', email: emailP })).status, 200);
    const enviados = readFileSync(correos, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    const enlace = (para) => enviados.find((m) => m.para === para).texto.match(/https?:\/\/\S+/)[0];
    assert.match(enlace(email), /^https:\/\/blue-snake-656209\.hostingersite\.com\/#\/recuperar\/[0-9a-f]{64}$/, 'a la raíz, no a /web/');
    assert.match(enlace(emailP), /^https:\/\/blue-snake-656209\.hostingersite\.com\/prueba\/#\/recuperar\/[0-9a-f]{64}$/);
    assert.ok(existsSync(join(home, 'trinchera-rangos.sqlite')) && existsSync(join(home, 'trinchera-rangos-prueba.sqlite')));
    assert.ok(!existsSync(join(home, 'trinchera-rangos-web.sqlite')));
  } finally {
    srv.kill();
    rmSync(home, { recursive: true, force: true });
  }
});

test('.htaccess: la raíz entrega todos los archivos que se publican (25-dic-2026: la letra de los títulos daba 404)', () => {
  // La web real vive en web/ pero se pide desde la raíz: lo que no tenga regla no llega
  const reglas = [...readFileSync(join(ROOT, '.htaccess'), 'utf8').matchAll(/^\s*RewriteRule (\^\S+) web\/\S+ \[L\]/gm)].map((m) => new RegExp(m[1]));
  const sin = (dir) => readdirSync(join(ROOT, dir)).filter((f) => f !== 'index.html' && f !== 'api' && !reglas.some((r) => r.test(f)));
  assert.deepEqual(sin('web'), []);
  // …y lo que está en prueba, que es lo siguiente que se publica
  assert.deepEqual(sin('prueba'), []);
});
