// Empaqueta el juego en un único HTML autocontenido (sin dependencias).
//
//   node herramientas/empaquetar.js
//
// Genera en dist/:
//   - dominia.html   documento completo: se abre con doble clic, sin servidor
//   - fragmento.html el mismo contenido sin <html>/<head>/<body>, para
//                    plataformas que envuelven la página (artefactos de Claude)
//   - web/           para el hosting (herramientas/hostinger.sh): index.html
//                    sin el terreno de los mapas, un mapas-<id>-<huella>.json
//                    por mapa y una miniatura mini-<id>-<huella>.png por mapa
//                    para el menú. Se baja solo el mapa que se juega (el mundo,
//                    nada más empezar); el HTML cambia en cada versión, los
//                    mapas casi nunca, y con la huella en el nombre el
//                    navegador los guarda para siempre
//
// Cada módulo de src/ se compacta (sin comentarios ni sangría), se envuelve en
// una función y los import/export se sustituyen por un registro mínimo. Solo admite la sintaxis que usa este
// proyecto: `import { a, b as c } from './x.js'` y `export function|class|const`.
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { compactJs } from './compactar.js';
import { miniPng } from './miniaturas.js';
import { RIVERS } from '../src/rios.js';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const DIST = join(ROOT, 'dist');
/** Ancho de las miniaturas de los mapas (el doble de 168, lo que ocupan en el menú) */
const MINI_WIDTH = 336;

const IMPORT_RE = /^import\s*\{([^}]*)\}\s*from\s*'\.\/([\w-]+)\.js';?[ \t]*$/gm;
// (también generadores: `export function* nombre`)
const EXPORT_RE = /^export\s+(async\s+function\*?|function\*?|class|const|let)\s+([A-Za-z_$][\w$]*)/gm;

/**
 * Los módulos de src/ en un solo script. Con `externalMaps`, en mapas-reales.js
 * se queda solo lo ligero de cada mapa (nombre, tamaño, países, casillas de
 * tierra y el nombre de su miniatura) y lo pesado (terreno, relieve, fondo
 * del mar y ríos, que salen de rios.js) se devuelve aparte en `maps`, mapa a
 * mapa, para descargarlo solo cuando haga falta (ver src/mapas-carga.js).
 */
async function bundleModules({ externalMaps = false } = {}) {
  const files = (await readdir(SRC)).filter((f) => f.endsWith('.js')).sort();
  const parts = [];
  let maps = null;
  for (const file of files) {
    const name = file.slice(0, -3);
    // Sin comentarios ni sangría (~20 % menos de código; ver compactar.js)
    let code = compactJs(await readFile(join(SRC, file), 'utf8'));
    if (externalMaps && name === 'mapas-reales') {
      const m = /^export const REAL_MAP_DATA = (\{[\s\S]*\});\s*$/m.exec(code);
      if (!m) throw new Error('mapas-reales.js: no se encuentra REAL_MAP_DATA');
      const all = JSON.parse(m[1]);
      const light = {};
      maps = {};
      for (const [id, d] of Object.entries(all)) {
        const { rle, relief, depth, ...rest } = d;
        const heavy = JSON.stringify({ rle, relief, depth, rivers: RIVERS[id] || [] });
        const hash = createHash('sha256').update(heavy).digest('hex').slice(0, 12);
        const mini = miniPng(id, d, MINI_WIDTH);
        const miniHash = createHash('sha256').update(mini).digest('hex').slice(0, 12);
        maps[id] = { file: `mapas-${id}-${hash}.json`, json: heavy, mini: `mini-${id}-${miniHash}.png`, png: mini };
        // Las casillas de tierra (para las colonias automáticas antes de bajar el mapa)
        let land = 0;
        for (const b of Buffer.from(rle, 'base64')) if (b >> 6) land += (b & 63) + 1;
        light[id] = { ...rest, land, mini: maps[id].mini };
      }
      code = `export const REAL_MAP_DATA = ${JSON.stringify(light)};\n`;
    }
    // Los ríos de cada mapa van en su archivo (arriba)
    if (externalMaps && name === 'rios') code = 'export const RIVERS = {};\n';
    const exported = [];
    code = code.replace(IMPORT_RE, (_, names, mod) => {
      const list = names
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => s.replace(/\s+as\s+/, ': '));
      return `const { ${list.join(', ')} } = __require('${mod}');`;
    });
    code = code.replace(EXPORT_RE, (_, kw, id) => {
      exported.push(id);
      return `${kw} ${id}`;
    });
    if (/^\s*(import|export)\b/m.test(code)) {
      throw new Error(`${file}: sintaxis de import/export no soportada por el empaquetador`);
    }
    parts.push(`__define('${name}', function () {\n${code}\nreturn { ${exported.join(', ')} };\n});`);
  }
  const js = `(function () {
'use strict';
const __factories = {};
const __cache = {};
function __define(name, factory) { __factories[name] = factory; }
function __require(name) {
  if (!(name in __cache)) {
    if (!__factories[name]) throw new Error('Módulo no encontrado: ' + name);
    __cache[name] = __factories[name]();
  }
  return __cache[name];
}
${parts.join('\n')}
__require('main');
})();`;
  // Que el paquete sea JavaScript válido (si el compactador se equivocara, aquí se para)
  new Function(js);
  return { js, maps };
}

/**
 * Sello de compilación: commit (con «-dirty» si hay cambios sin guardar) y
 * fecha UTC. Va en <meta name="trinchera-build"> y en window.__TRINCHERA_BUILD;
 * el juego lo enseña en Ajustes, para saber qué versión sirve el hosting.
 */
function buildStamp() {
  let commit = 'sin-git';
  try {
    commit = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim();
    const dirty = execSync('git status --porcelain --untracked-files=no', { cwd: ROOT }).toString().trim();
    if (dirty) commit += '-dirty';
  } catch {
    /* fuera de un repositorio */
  }
  const fecha = new Date().toISOString().slice(0, 16).replace('T', ' ');
  return `${commit} ${fecha} UTC`;
}

/** Evita que el código cierre la etiqueta <script> antes de tiempo. */
const safeForScript = (js) => js.replace(/<\/script/gi, '<\\/script');

async function main() {
  const html = await readFile(join(ROOT, 'index.html'), 'utf8');
  const css = await readFile(join(ROOT, 'css', 'estilo.css'), 'utf8');
  const js = safeForScript((await bundleModules()).js);
  const web = await bundleModules({ externalMaps: true });
  const mapFiles = Object.fromEntries(Object.entries(web.maps).map(([id, m]) => [id, m.file]));

  const title = /<title>([\s\S]*?)<\/title>/.exec(html)[1].trim();
  const body = /<body[^>]*>([\s\S]*?)<\/body>/.exec(html)[1]
    .replace(/\s*<script type="module" src="(\.\/)?src\/main\.js(\?v=[0-9a-f]+)?"><\/script>\s*/, '\n')
    .trim();
  const viewport = /<meta name="viewport"[^>]*>/.exec(html)[0];
  // Hojas externas permitidas (la fuente del logotipo en Google Fonts)
  const fonts = (html.match(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/g) || []).join('\n');

  const build = buildStamp();
  // (fase 5) Logotipo: el favicon (el escudo solo, img/logo-mini.svg, ~5 KB) va dentro; los iconos PNG, en
  // la web como ficheros con su huella (icono-<tamaño>-<huella>.png) y en los
  // ficheros únicos, el de Apple dentro
  const logoSvg = await readFile(join(ROOT, 'img', 'logo-mini.svg'), 'utf8');
  const favicon = `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(logoSvg.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim())}">\n<meta name="theme-color" content="#0b1120">`;
  const icons = {};
  for (const f of (await readdir(join(ROOT, 'img'))).filter((n) => /^icono-[a-z0-9-]+\.png$/.test(n))) {
    const png = await readFile(join(ROOT, 'img', f));
    const hash = createHash('sha256').update(png).digest('hex').slice(0, 10);
    icons[f.replace(/\.png$/, '')] = { file: f.replace(/\.png$/, `-${hash}.png`), png };
  }
  const appleData = icons['icono-180'] ? `<link rel="apple-touch-icon" href="data:image/png;base64,${icons['icono-180'].png.toString('base64')}">` : '';
  const appleFile = icons['icono-180'] ? `<link rel="apple-touch-icon" href="${icons['icono-180'].file}">` : '';
  const baseHead = `<title>${title}</title>\n<meta name="trinchera-build" content="${build}">\n${favicon}\n${fonts}\n<style>\n${css}\n</style>`;
  const head = `${baseHead}\n${appleData}`;
  const stamp = `<script>window.__TRINCHERA_BUILD = ${JSON.stringify(build)};</script>`;
  const content = `${body}\n${stamp}\n<script>\n${js}\n</script>`;
  const fragment = `${head}\n${content}\n`;
  const page = (headHtml, bodyHtml) => `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
${viewport}
${headHtml}
</head>
<body>
${bodyHtml}
</body>
</html>
`;
  const full = page(head, content);
  // La web: cada mapa aparte; el del mundo (portada y partida rápida) se pide
  // en cuanto empieza a cargar, en paralelo con el resto
  const webHead = `${baseHead}\n${appleFile}\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="preload" href="${mapFiles.mundo}" as="fetch" crossorigin="anonymous">`;
  const webContent = `${body}\n${stamp}\n<script>window.__TRINCHERA_MAPAS = ${JSON.stringify(mapFiles)};</script>\n<script>\n${safeForScript(web.js)}\n</script>`;
  const webPage = page(webHead, webContent);

  await mkdir(DIST, { recursive: true });
  await writeFile(join(DIST, 'fragmento.html'), fragment);
  await writeFile(join(DIST, 'dominia.html'), full);
  await rm(join(DIST, 'web'), { recursive: true, force: true });
  await mkdir(join(DIST, 'web'), { recursive: true });
  await writeFile(join(DIST, 'web', 'index.html'), webPage);
  for (const ic of Object.values(icons)) await writeFile(join(DIST, 'web', ic.file), ic.png);
  // (fase 6) Web instalable: el manifiesto (nombre, colores e iconos) y el
  // trabajador de servicio (herramientas/sw.js, con esta compilación y lo que
  // guarda al instalarse: la página, el mapa del mundo, los iconos y el manifiesto)
  const icon = (k, sizes, purpose) => (icons[k] ? [{ src: icons[k].file, sizes, type: 'image/png', purpose }] : []);
  const manifest = {
    name: 'Trinchera',
    short_name: 'Trinchera',
    description: 'Juego de estrategia de conquista territorial: conquista el mundo, casilla a casilla.',
    lang: 'es',
    start_url: './',
    scope: './',
    display: 'standalone',
    orientation: 'any',
    background_color: '#0b1120',
    theme_color: '#0b1120',
    icons: [...icon('icono-192', '192x192', 'any'), ...icon('icono-512', '512x512', 'any'), ...icon('icono-512-adaptable', '512x512', 'maskable')],
  };
  await writeFile(join(DIST, 'web', 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));
  const precache = ['./', mapFiles.mundo, 'manifest.webmanifest', ...Object.values(icons).map((ic) => ic.file)];
  const sw = (await readFile(join(ROOT, 'herramientas', 'sw.js'), 'utf8')).replace('const BUILD = __BUILD__;', `const BUILD = ${JSON.stringify(build)};`).replace('const PRECACHE = __PRECACHE__;', `const PRECACHE = ${JSON.stringify(precache)};`);
  if (/= __(BUILD|PRECACHE)__;/.test(sw)) throw new Error('herramientas/sw.js: falta poner la compilación o la lista');
  await writeFile(join(DIST, 'web', 'sw.js'), sw);
  let mapBytes = 0;
  let miniBytes = 0;
  for (const m of Object.values(web.maps)) {
    await writeFile(join(DIST, 'web', m.file), m.json);
    await writeFile(join(DIST, 'web', m.mini), m.png);
    mapBytes += Buffer.byteLength(m.json);
    miniBytes += m.png.length;
  }
  const kb = (s) => `${Math.round((typeof s === 'number' ? s : Buffer.byteLength(s)) / 1024)} KB`;
  const n = Object.keys(web.maps).length;
  console.log(`dist/dominia.html (${kb(full)}), dist/fragmento.html (${kb(fragment)}) y dist/web (${kb(webPage)} + ${n} mapas ${kb(mapBytes)} + ${n} miniaturas ${kb(miniBytes)}) generados · compilación ${build}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
