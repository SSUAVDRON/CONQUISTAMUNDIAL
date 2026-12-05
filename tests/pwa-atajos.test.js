// Fase 6: web instalable (manifiesto y trabajador de servicio) y atajos de teclado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUILDINGS } from '../src/config.js';
import { shortcutGroups } from '../src/atajos.js';
import { isInstalled, isIos } from '../src/pwa.js';

test('atajos: están las teclas de todos los edificios y las de cámara, ataque, reserva e interfaz', () => {
  const all = shortcutGroups().flatMap(([, rows]) => rows.map(([k, v]) => `${k} ${v}`)).join('\n');
  for (const d of Object.values(BUILDINGS)) if (d.key) assert.ok(all.includes(`<kbd>${d.key.replace(/^Key/, '')}</kbd>`), `${d.name} (${d.key})`);
  for (const k of ['C', 'X', 'V', 'I', 'Y', 'N', 'Esc', '?', '0']) assert.ok(all.includes(`<kbd>${k}</kbd>`), k);
  assert.match(all, /Mantener el clic/);
});

test('web instalable: detecta iPhone/iPad y si ya está instalada', () => {
  assert.equal(isIos({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }), true);
  assert.equal(isIos({ userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 5 }), true, 'iPad que se hace pasar por Mac');
  assert.equal(isIos({ userAgent: 'Mozilla/5.0 (Linux; Android 14)' }), false);
  assert.equal(isInstalled({ matchMedia: (q) => ({ matches: q.includes('standalone') }), navigator: {} }), true);
  assert.equal(isInstalled({ matchMedia: () => ({ matches: false }), navigator: {} }), false);
  assert.equal(isInstalled(null), false);
});

test('trabajador de servicio: compilación y lista por plantilla, sin tocar la API ni la web de prueba', () => {
  const sw = readFileSync('herramientas/sw.js', 'utf8');
  assert.match(sw, /const BUILD = __BUILD__;/);
  assert.match(sw, /const PRECACHE = __PRECACHE__;/);
  assert.match(sw, /rel\.startsWith\('api\/'\) \|\| rel\.startsWith\('prueba\/'\)/);
  assert.match(sw, /req\.mode === 'navigate'/);
  assert.match(sw, /k\.startsWith\(PREFIX\) && k !== CACHE/, 'borra las cachés viejas de este sitio');
});

test('la raíz sirve sw.js y el manifiesto desde web/ (alcance «/») y el despliegue los copia', () => {
  const ht = readFileSync('.htaccess', 'utf8');
  assert.match(ht, /RewriteRule \^\(sw\\\.js\|manifest\\\.webmanifest\)\$ web\/\$1 \[L\]/);
  assert.match(ht, /AddType application\/manifest\+json \.webmanifest/);
  const sh = readFileSync('herramientas/hostinger.sh', 'utf8');
  assert.match(sh, /dist\/web\/sw\.js dist\/web\/manifest\.webmanifest prueba\//);
  assert.match(sh, /prueba\/sw\.js prueba\/manifest\.webmanifest web\//);
  const emp = readFileSync('herramientas/empaquetar.js', 'utf8');
  assert.match(emp, /<link rel="manifest" href="manifest\.webmanifest">/);
});
