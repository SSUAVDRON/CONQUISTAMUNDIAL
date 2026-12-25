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
import { compactaCss } from './compacta-css.js';
import { respaldoColor } from './respaldo-css.js';
import { RIVERS } from '../src/rios.js';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const DIST = join(ROOT, 'dist');
/** Ancho de las miniaturas de los mapas (el doble de 168, lo que ocupan en el menú) */
const MINI_WIDTH = 336;

/**
 * Arte que casi nunca cambia (insignias de rango, banderas, emblemas,
 * estandartes): en la web va en su propio archivo, con la huella de su
 * contenido en el nombre (arte-<huella>.js). El navegador lo guarda para
 * siempre y cada actualización del juego baja solo lo demás (antes, todo otra
 * vez). En los ficheros únicos (el del enlace de Claude) sigue dentro.
 */
const ART_MODULES = ['arte-emblemas', 'arte-estandartes', 'arte-progreso', 'arte-rangos', 'banderas', 'banderas-extra'];

/** El módulo de entrada del trabajador en segundo plano (va en su propio archivo, con lo que usa). */
const WORKER = 'taller-fondo';

const IMPORT_RE = /^import\s*\{([^}]*)\}\s*from\s*'\.\/([\w-]+)\.js';?[ \t]*$/gm;
// (también generadores: `export function* nombre`)
const EXPORT_RE = /^export\s+(async\s+function\*?|function\*?|class|const|let)\s+([A-Za-z_$][\w$]*)/gm;

/** Un módulo sin sus import/export: { code, exported, imports }. */
function unwrap(file, source) {
  const exported = [];
  const imports = [];
  const code = source
    .replace(IMPORT_RE, (_, names, mod) => {
      imports.push(mod);
      const list = names
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => s.replace(/\s+as\s+/, ': '));
      return `const { ${list.join(', ')} } = __require('${mod}');`;
    })
    .replace(EXPORT_RE, (_, kw, id) => {
      exported.push(id);
      return `${kw} ${id}`;
    });
  if (/^\s*(import|export)\b/m.test(code)) {
    throw new Error(`${file}: sintaxis de import/export no soportada por el empaquetador`);
  }
  return { code, exported, imports };
}

/**
 * El trabajador en segundo plano (src/taller-fondo.js) con los módulos que usa
 * y nada más. Los datos de los mapas no van dentro: le llegan con cada encargo.
 */
async function bundleWorker() {
  const vacios = { 'mapas-reales': 'export const REAL_MAP_DATA = {};', rios: 'export const RIVERS = {};' };
  const parts = new Map();
  const anade = async (name) => {
    if (parts.has(name)) return;
    parts.set(name, ''); // (los módulos pueden pedirse unos a otros)
    const { code, exported, imports } = unwrap(`${name}.js`, vacios[name] || compactJs(await readFile(join(SRC, `${name}.js`), 'utf8')));
    for (const mod of imports) await anade(mod);
    parts.set(name, `__f['${name}'] = function () {\n${code}\nreturn { ${exported.join(', ')} };\n};`);
  };
  await anade(WORKER);
  const js = `(function () {
'use strict';
const __f = {};
const __cache = {};
function __require(name) { return name in __cache ? __cache[name] : (__cache[name] = __f[name]()); }
${[...parts.values()].join('\n')}
__require('${WORKER}');
})();
`;
  new Function(js); // (que sea JavaScript válido)
  return { js, file: `taller-${createHash('sha256').update(js).digest('hex').slice(0, 12)}.js` };
}

/**
 * Los módulos de src/ en un solo script. Con `externalMaps`, en mapas-reales.js
 * se queda solo lo ligero de cada mapa (nombre, tamaño, países, casillas de
 * tierra y el nombre de su miniatura) y lo pesado (terreno, relieve, fondo
 * del mar y ríos, que salen de rios.js) se devuelve aparte en `maps`, mapa a
 * mapa, para descargarlo solo cuando haga falta (ver src/mapas-carga.js).
 */
async function bundleModules({ externalMaps = false, externalArt = false } = {}) {
  const files = (await readdir(SRC)).filter((f) => f.endsWith('.js') && f !== `${WORKER}.js`).sort();
  const parts = [];
  const artParts = [];
  const artNames = [];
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
        // (con lo ligero también: el trabajador que lo baja al abrirse la página no tiene otra cosa)
        const heavy = JSON.stringify({ ...rest, rle, relief, depth, rivers: RIVERS[id] || [] });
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
    let exported;
    ({ code, exported } = unwrap(file, code));
    if (externalArt && ART_MODULES.includes(name)) artNames.push(name);
    if (externalArt && ART_MODULES.includes(name)) artParts.push(`__arte['${name}'] = function (__require) {\n${code}\nreturn { ${exported.join(', ')} };\n};`);
    else parts.push(`__define('${name}', function () {\n${code}\nreturn { ${exported.join(', ')} };\n});`);
  }
  const art = artParts.length
    ? `(function () {
'use strict';
var __arte = (window.__TRINCHERA_ARTE = window.__TRINCHERA_ARTE || {});
${artParts.join('\n')}
})();
`
    : null;
  const artFile = art ? `arte-${createHash('sha256').update(art).digest('hex').slice(0, 12)}.js` : null;
  // Con el arte en su archivo (que se registra en window.__TRINCHERA_ARTE
  // antes de este script), el juego arranca cuando está; si ese archivo no
  // llegó (un corte de red en la primera visita), se pide otra vez y, si
  // tampoco, se dice en vez de dejar la pantalla de carga para siempre.
  const start = art
    ? `const __falta = () => ${JSON.stringify(artNames)}.some((n) => !__arte[n]);
if (!__falta()) __require('main');
else (function __pedir(n) {
  const s = document.createElement('script');
  s.src = ${JSON.stringify(artFile)};
  const otra = () => {
    s.remove();
    if (n < 2) return void setTimeout(() => __pedir(n + 1), 700 * (n + 1));
    const d = document.createElement('div');
    d.setAttribute('role', 'alert');
    d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:24px;background:#0c1118;color:#eadfc6;font:600 16px/1.5 system-ui,sans-serif;text-align:center';
    const p = document.createElement('p');
    p.textContent = 'No se ha podido descargar una parte del juego. Comprueba la conexión y vuelve a intentarlo.';
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Reintentar';
    b.style.cssText = 'margin-top:14px;padding:10px 22px;border:1px solid #c9a24a;border-radius:8px;background:#1a2230;color:#f0d48a;font:700 15px system-ui,sans-serif';
    b.onclick = () => location.reload();
    const caja = document.createElement('div');
    caja.append(p, b);
    d.append(caja);
    document.body.append(d);
  };
  s.onload = () => (__falta() ? otra() : __require('main'));
  s.onerror = otra;
  document.head.append(s);
})(0);`
    : `__require('main');`;
  const js = `(function () {
'use strict';
const __factories = {};
const __cache = {};
const __arte = typeof window !== 'undefined' ? (window.__TRINCHERA_ARTE = window.__TRINCHERA_ARTE || {}) : {};
function __define(name, factory) { __factories[name] = factory; }
function __require(name) {
  if (!(name in __cache)) {
    if (__factories[name]) __cache[name] = __factories[name]();
    else if (__arte[name]) __cache[name] = __arte[name](__require);
    else throw new Error('Módulo no encontrado: ' + name);
  }
  return __cache[name];
}
${parts.join('\n')}
${start}
})();`;
  // Que el paquete sea JavaScript válido (si el compactador se equivocara, aquí se para)
  new Function(js);
  if (art) new Function(art);
  return { js, maps, art, artFile };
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

/**
 * Va al principio del código de la web: el mapa del mundo (el de la partida
 * rápida) se baja y se calcula en segundo plano desde que ha llegado el juego,
 * mientras se prepara la portada. (Iba en la cabeza de la página, y en un
 * móvil le quitaba red a la propia portada.) Lo que vaya saliendo se guarda en `cola` hasta que
 * src/taller.js lo recoja. Aparte del juego y sin nada suyo: si aquí falla
 * algo, el juego lo hace como siempre.
 */
const adelanto = (worker, map) => `(function () {
  try {
    if (!window.Worker || !window.MessageChannel || !window.fetch) return;
    var a = { mapa: 'mundo', obreros: [], cola: [], mal: false };
    var url = ${JSON.stringify(map)};
    var pide = function (pedido, puertos) {
      var n = a.obreros.length, w = new Worker(${JSON.stringify(worker)});
      w.onmessage = function (e) { a.cola.push([n, e.data]); };
      w.onerror = function (e) { a.mal = true; e.preventDefault(); };
      w.postMessage(pedido, puertos);
      a.obreros.push(w);
    };
    if (navigator.hardwareConcurrency >= 4) {
      var c = new MessageChannel();
      pide({ real: 'mundo', parte: 'mapa', url: new URL(url, location.href).href, pasa: c.port1 }, [c.port1]);
      pide({ real: 'mundo', parte: 'dibujo', espera: c.port2 }, [c.port2]);
    } else pide({ real: 'mundo', url: new URL(url, location.href).href }, []);
    window.__TRINCHERA_ADELANTO = a;
  } catch (e) { /* lo hará el juego */ }
})();`;

/** Evita que el código cierre la etiqueta <script> antes de tiempo. */
const safeForScript = (js) => js.replace(/<\/script/gi, '<\\/script');

/**
 * La ilustración de la portada, lo primero que pide el código. Con <link
 * rel="preload"> sale en el momento; con `new Image()` esperaría a que acabase
 * todo el código de arranque.
 */
const escena = (file) => `(function (l) {
  l.rel = 'preload';
  l.as = 'image';
  l.href = ${JSON.stringify(file)};
  document.head.append(l);
})(document.createElement('link'));`;

/** La cabeza de la web: estilos, iconos y el aviso de que viene el arte. */
export function cabezaWeb({ base, apple, arte, fuente }) {
  return `<meta charset="utf-8">${fuente ? `\n<link rel="preload" href="${fuente}" as="font" type="font/woff2" crossorigin>` : ''}\n${base}\n${apple}\n<link rel="manifest" href="manifest.webmanifest">${arte ? `\n<link rel="preload" href="${arte}" as="script">` : ''}`;
}

/** El cuerpo de la web: la página, el arte y el juego. Lo que la portada no enseña se pide desde el juego. */
export function cuerpoWeb({ body, atlas, portada, sello, mapas, taller, arte, js }) {
  const pagina = body.replace('data-src="img/edificios.webp"', `data-src="${atlas}"`);
  return `${pagina}\n${sello}\n<script>window.__TRINCHERA_MAPAS = ${JSON.stringify(mapas)};window.__TRINCHERA_TALLER = ${JSON.stringify(taller)};</script>\n${arte ? `<script src="${arte}"></script>\n` : ''}<script>\n${escena(portada)}\n${adelanto(taller, mapas.mundo)}\n${safeForScript(js)}\n</script>`;
}

async function main() {
  const html = await readFile(join(ROOT, 'index.html'), 'utf8');
  const estilo = await readFile(join(ROOT, 'css', 'estilo.css'), 'utf8');
  const css = compactaCss(`${estilo}\n${respaldoColor(estilo)}`);
  const js = safeForScript((await bundleModules()).js);
  const web = await bundleModules({ externalMaps: true, externalArt: true });
  const artFile = web.artFile;
  const worker = await bundleWorker();
  const mapFiles = Object.fromEntries(Object.entries(web.maps).map(([id, m]) => [id, m.file]));

  const title = /<title>([\s\S]*?)<\/title>/.exec(html)[1].trim();
  const body = /<body[^>]*>([\s\S]*?)<\/body>/.exec(html)[1]
    .replace(/\s*<script type="module" src="(\.\/)?src\/main\.js(\?v=[0-9a-f]+)?"><\/script>\s*/, '\n')
    .trim();
  // Las clases de <body> (p. ej. «arrancando»: el menú no se pinta hasta que
  // la pantalla de carga lo pide) viajan con la página. El fragmento no tiene
  // <body> propio: se las pone él mismo antes de que se pinte nada.
  const bodyClass = ((/<body[^>]*\sclass="([^"]*)"/.exec(html) || [])[1] || '').trim().split(/\s+/).filter(Boolean);
  const bodyTag = bodyClass.length ? `<body class="${bodyClass.join(' ')}">` : '<body>';
  const bodyScript = bodyClass.length ? `<script>document.body && document.body.classList.add(${bodyClass.map((c) => JSON.stringify(c)).join(', ')});</script>\n` : '';
  const viewport = /<meta name="viewport"[^>]*>/.exec(html)[0];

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
  const baseHead = `<title>${title}</title>\n<meta name="trinchera-build" content="${build}">\n${favicon}\n<style>\n${css}\n</style>`;
  // El HTML autónomo incluye los fondos. La web los descarga por separado
  // con huella, y solo cuando se abre la pantalla correspondiente.
  let standalone = baseHead;
  let hosted = baseHead;
  const scenes = new Map();
  for (const name of ['fortaleza', 'puerto', 'victoria', 'derrota', 'edificios']) {
    const bytes = await readFile(join(ROOT, 'img', name + '.webp'));
    const file = `escena-${createHash('sha256').update(bytes).digest('hex').slice(0, 10)}.webp`;
    scenes.set(name, { file, bytes });
    if (name !== 'edificios') {
      standalone = standalone.replaceAll(`../img/${name}.webp`, 'data:image/webp;base64,' + bytes.toString('base64'));
      hosted = hosted.replaceAll(`../img/${name}.webp`, file);
    }
  }
  // La letra de los títulos y la de los iconos: dentro del HTML autónomo; en la web, aparte y con huella
  const letras = [];
  for (const name of ['cinzel', 'cinzel-ext', 'iconos']) {
    const bytes = await readFile(join(ROOT, 'fuentes', name + '.woff2'));
    const file = `fuente-${createHash('sha256').update(bytes).digest('hex').slice(0, 10)}.woff2`;
    letras.push({ file, bytes });
    standalone = standalone.replaceAll(`../fuentes/${name}.woff2`, 'data:font/woff2;base64,' + bytes.toString('base64'));
    hosted = hosted.replaceAll(`../fuentes/${name}.woff2`, file);
  }
  const atlas = scenes.get('edificios');
  const artBody = (url) => body.replace('data-src="img/edificios.webp"', `data-src="${url}"`);
  const head = `${standalone}\n${appleData}`;
  const stamp = `<script>window.__TRINCHERA_BUILD = ${JSON.stringify(build)};</script>`;
  const content = `${artBody('data:image/webp;base64,' + atlas.bytes.toString('base64'))}\n${stamp}\n<script type="text/plain" id="codigo-taller">\n${safeForScript(worker.js)}\n</script>\n<script>\n${js}\n</script>`;
  const fragment = `${head}\n${bodyScript}${content}\n`;
  const page = (headHtml, bodyHtml) => `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
${viewport}
${headHtml}
</head>
${bodyTag}
${bodyHtml}
</body>
</html>
`;
  const full = page(head, content);
  // La web: cada mapa aparte; el del mundo (portada y partida rápida) lo baja
  // el trabajador en cuanto ha llegado el juego (cuando la portada lo pide, ya
  // está en la caché o en camino)
  const webHead = cabezaWeb({ base: hosted, apple: appleFile, arte: artFile, fuente: letras[0].file });
  const webContent = cuerpoWeb({ body, atlas: atlas.file, portada: scenes.get('fortaleza').file, sello: stamp, mapas: mapFiles, taller: worker.file, arte: artFile, js: web.js });
  const webPage = page(webHead, webContent);

  await mkdir(DIST, { recursive: true });
  await writeFile(join(DIST, 'fragmento.html'), fragment);
  await writeFile(join(DIST, 'dominia.html'), full);
  await rm(join(DIST, 'web'), { recursive: true, force: true });
  await mkdir(join(DIST, 'web'), { recursive: true });
  await writeFile(join(DIST, 'web', 'index.html'), webPage);
  for (const { file, bytes } of [...scenes.values(), ...letras]) await writeFile(join(DIST, 'web', file), bytes);
  if (artFile) await writeFile(join(DIST, 'web', artFile), web.art);
  await writeFile(join(DIST, 'web', worker.file), worker.js);
  for (const ic of Object.values(icons)) await writeFile(join(DIST, 'web', ic.file), ic.png);
  // (fase 6) Web instalable: el manifiesto (nombre, colores e iconos) y el
  // trabajador de servicio (herramientas/sw.js, con esta compilación y lo que
  // guarda al instalarse: la página, los mapas del mundo y de la primera
  // partida guiada, los iconos y el manifiesto)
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
  const precache = ['./', mapFiles.mundo, mapFiles.mediterraneo, 'manifest.webmanifest', ...Object.values(icons).map((ic) => ic.file), ...(artFile ? [artFile] : []), worker.file, scenes.get('fortaleza').file, atlas.file, letras[0].file];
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
  console.log(`dist/dominia.html (${kb(full)}), dist/fragmento.html (${kb(fragment)}) y dist/web (${kb(webPage)}${artFile ? ` + arte ${kb(web.art)}` : ''} + taller ${kb(worker.js)} + ${n} mapas ${kb(mapBytes)} + ${n} miniaturas ${kb(miniBytes)}) generados · compilación ${build}`);
}

// (al importarlo desde las pruebas no empaqueta nada)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
