// Logotipo de Trinchera: genera los tres SVG del logo y los copia en index.html.
//
//   img/logo.svg         emblema completo (escudo, torre, espadas y estrella), 128×128
//   img/logo-mini.svg    solo el escudo, encuadrado: favicon y tamaños muy pequeños
//   img/logo-letras.svg  el rótulo «TRINCHERA» en oro con relieve (letras en trazos)
//
//   npm i --no-save opentype.js@1.3.4     (solo para regenerarlo)
//   node herramientas/logo.cjs            (luego: node herramientas/iconos.cjs)
//
// Las letras salen de Cinzel 900 (Google Fonts, licencia OFL; la misma fuente de
// los títulos), convertidas en trazos y arqueadas: se ven igual en cualquier
// navegador y no esperan a que cargue la fuente. La fuente se baja una vez a
// herramientas/.cache/.
const { readFileSync, writeFileSync, existsSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');

const ROOT = join(__dirname, '..');
const CACHE = join(__dirname, '.cache');
const FUENTE = join(CACHE, 'Cinzel-900.ttf');
const r = (n) => Math.round(n * 100) / 100;
const r1 = (n) => (Math.round(n * 10) / 10).toString();

async function fuente() {
  if (existsSync(FUENTE)) return FUENTE;
  mkdirSync(CACHE, { recursive: true });
  // Con un navegador antiguo, Google Fonts sirve la fuente estática en TTF
  const css = await (await fetch('https://fonts.googleapis.com/css2?family=Cinzel:wght@900', { headers: { 'user-agent': 'Mozilla/4.0' } })).text();
  const url = /url\((https:[^)]+\.ttf)\)/.exec(css)?.[1];
  if (!url) throw new Error('No encuentro Cinzel 900 en Google Fonts');
  writeFileSync(FUENTE, Buffer.from(await (await fetch(url)).arrayBuffer()));
  return FUENTE;
}

/** «TRINCHERA» como un solo trazo SVG: letras espaciadas y un arco suave (el centro sube `arch`). */
function trazoLetras(opentype, file, { size = 100, track = 6, arch = 12, widen = 0.06 } = {}) {
  const font = opentype.loadSync(file);
  const glyphs = font.stringToGlyphs('TRINCHERA');
  const parts = [];
  let x = 0;
  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i];
    parts.push(g.getPath(x, 0, size));
    let adv = (g.advanceWidth / font.unitsPerEm) * size;
    if (i < glyphs.length - 1) adv += (font.getKerningValue(g, glyphs[i + 1]) / font.unitsPerEm) * size;
    x += adv + track;
  }
  let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity;
  for (const p of parts) {
    const bb = p.getBoundingBox();
    minY = Math.min(minY, bb.y1); maxY = Math.max(maxY, bb.y2);
    minX = Math.min(minX, bb.x1); maxX = Math.max(maxX, bb.x2);
  }
  const cx = (minX + maxX) / 2;
  const hw = (maxX - minX) / 2;
  const h = maxY - minY;
  // Arco: sube el centro; las letras del centro, algo más altas (desde la base)
  const warp = (px, py) => {
    const u = (px - cx) / hw;
    const k = 1 - u * u;
    return [r1(px), r1(maxY - (maxY - py) * (1 + widen * k) - arch * k)];
  };
  let d = '';
  for (const p of parts) {
    for (const c of p.commands) {
      if (c.type === 'Z') { d += 'Z'; continue; }
      const pts = c.type === 'C' ? [[c.x1, c.y1], [c.x2, c.y2], [c.x, c.y]] : c.type === 'Q' ? [[c.x1, c.y1], [c.x, c.y]] : [[c.x, c.y]];
      d += c.type + pts.map(([a, b]) => warp(a, b).join(' ')).join(' ');
    }
  }
  return { d, box: { x: minX, y: minY - arch - h * widen, w: maxX - minX, h: h + arch + h * widen } };
}

/**
 * Rótulo con relieve: sombra, filo oscuro, canto de bronce, cara dorada con
 * bisel (copias desplazadas de la letra, recortadas: los trazos encima de las
 * letras de Cinzel pintaban sus contornos internos) y un brillo arriba.
 */
function rotulo(d, box, p = 'lr') {
  const pad = 14;
  const x0 = box.x - pad;
  const y0 = box.y - pad;
  const w = box.w + pad * 2;
  const h = box.h + pad * 2 + 6;
  const top = box.y;
  const bot = box.y + box.h;
  // La caja empieza en 0 0: un <use> de un <symbol> pone su ventana en el
  // origen, así que un viewBox desplazado se vería cortado
  const viewBox = `0 0 ${r(w)} ${r(h)}`;
  const inner = `<defs><path id="${p}-t" d="${d}"/><clipPath id="${p}-c"><use href="#${p}-t"/></clipPath><clipPath id="${p}-c2"><use href="#${p}-t" transform="translate(0 2.4)"/></clipPath>`
    + `<linearGradient id="${p}-cara" gradientUnits="userSpaceOnUse" x1="0" y1="${r(top)}" x2="0" y2="${r(bot)}"><stop offset="0" stop-color="#fffbe8"/><stop offset="0.3" stop-color="#ffe590"/><stop offset="0.52" stop-color="#f6b93b"/><stop offset="0.78" stop-color="#cf7e16"/><stop offset="1" stop-color="#8c4a06"/></linearGradient>`
    + `<linearGradient id="${p}-canto" gradientUnits="userSpaceOnUse" x1="0" y1="${r(top)}" x2="0" y2="${r(bot)}"><stop offset="0" stop-color="#d68f1c"/><stop offset="1" stop-color="#5c2f03"/></linearGradient></defs>`
    + `<g transform="translate(${r(-x0)} ${r(-y0)})">`
    + `<use href="#${p}-t" transform="translate(0 7)" fill="#000" fill-opacity="0.55" stroke="#000" stroke-opacity="0.55" stroke-width="15" stroke-linejoin="round"/>`
    + `<use href="#${p}-t" fill="#170b01" stroke="#170b01" stroke-width="15" stroke-linejoin="round"/>`
    + `<use href="#${p}-t" fill="url(#${p}-canto)" stroke="url(#${p}-canto)" stroke-width="8.5" stroke-linejoin="round"/>`
    + `<use href="#${p}-t" fill="none" stroke="#2a1402" stroke-width="2.4" stroke-linejoin="round"/>`
    + `<use href="#${p}-t" fill="url(#${p}-cara)"/>`
    + `<g clip-path="url(#${p}-c)"><use href="#${p}-t" fill="#fffbe6"/><use href="#${p}-t" fill="#8a4e07" transform="translate(0 2.4)"/>`
    + `<g clip-path="url(#${p}-c2)"><use href="#${p}-t" fill="url(#${p}-cara)" transform="translate(0 -2.4)"/></g>`
    + `<path d="M${r(x0)} ${r(top - 20)} H${r(x0 + w)} V${r(top + box.h * 0.42)} Q${r(x0 + w / 2)} ${r(top + box.h * 0.3)} ${r(x0)} ${r(top + box.h * 0.42)} Z" fill="#fff" fill-opacity="0.2"/></g></g>`;
  return { viewBox, inner };
}

/** Espada recta: la guarda en (x, y), la hoja hacia `ang` grados, de largo L. */
function espada(p, x, y, ang, L) {
  const hoja = `M0 -4.6 L${L - 14} -3.6 L${L} 0 L${L - 14} 3.6 L0 4.6 Z`;
  return `<g transform="translate(${x} ${y}) rotate(${ang})">`
    + `<path d="${hoja}" fill="#140a02" stroke="#140a02" stroke-width="4" stroke-linejoin="round"/>`
    + `<path d="${hoja}" fill="url(#${p}-acero)"/>`
    + `<path d="M2 0 L${L - 16} 0" stroke="#5d6880" stroke-width="1.4"/>`
    + `<path d="M2 -2.6 L${L - 16} -2" stroke="#fff" stroke-opacity="0.8" stroke-width="1.1"/>`
    + `<rect x="-17" y="-3.4" width="17" height="6.8" rx="2.4" fill="#4a2810" stroke="#140a02" stroke-width="2"/>`
    + `<path d="M-15 -3 L-13 3 M-10 -3 L-8 3 M-5 -3 L-3 3" stroke="#2b1405" stroke-width="1.2"/>`
    + `<rect x="-2.6" y="-12.5" width="6" height="25" rx="2.6" fill="url(#${p}-oro)" stroke="#140a02" stroke-width="2"/>`
    + `<circle cx="-21" cy="0" r="4.8" fill="url(#${p}-oro)" stroke="#140a02" stroke-width="2"/></g>`;
}

/** Estrella de cinco puntas centrada en (cx, cy). */
function estrella(cx, cy, R, ri) {
  let s = '';
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? ri : R;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    s += `${i ? 'L' : 'M'}${r(cx + Math.cos(a) * rr)} ${r(cy + Math.sin(a) * rr)}`;
  }
  return s + 'Z';
}

/**
 * Emblema (128×128): escudo con borde de oro y campo azul; dentro, una torre de
 * piedra con la bandera roja sobre sacos terreros (la trinchera). Detrás, dos
 * espadas cruzadas y, encima, una estrella. `mini`: solo el escudo.
 */
function emblema(p, { mini = false } = {}) {
  const escudo = 'M26 26 Q64 14 102 26 L102 62 C102 90 86 106 64 118 C42 106 26 90 26 62 Z';
  const campo = 'M33.5 32.5 Q64 22.5 94.5 32.5 L94.5 62 C94.5 85.5 81 99 64 109.5 C47 99 33.5 85.5 33.5 62 Z';
  const sacos = [[30, 92], [43, 92], [56, 92], [69, 92], [82, 92], [36.5, 84.5], [49.5, 84.5], [62.5, 84.5], [75.5, 84.5]]
    .map(([x, y]) => `<rect x="${x}" y="${y}" width="13.4" height="8.4" rx="4.2"/>`).join('');
  const almenas = [46.5, 55.3, 64.1, 72.9].map((x) => `<rect x="${x}" y="40" width="6.6" height="7"/>`).join('');
  const clavos = [[33, 29], [95, 29], [29.5, 62], [98.5, 62]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.2" fill="#ffefb0" stroke="#5c2f03" stroke-width="1"/>`).join('');
  return `<defs>`
    + `<linearGradient id="${p}-oro" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#fff6cf"/><stop offset="0.35" stop-color="#ffd055"/><stop offset="0.7" stop-color="#d98d1a"/><stop offset="1" stop-color="#8c4f08"/></linearGradient>`
    + (mini ? '' : `<linearGradient id="${p}-acero" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="0.45" stop-color="#c9d1de"/><stop offset="1" stop-color="#6b7589"/></linearGradient>`)
    + `<radialGradient id="${p}-campo" cx="0.42" cy="0.28" r="0.85"><stop offset="0" stop-color="#4a74c4"/><stop offset="0.45" stop-color="#1f3670"/><stop offset="1" stop-color="#0a1230"/></radialGradient>`
    + `<linearGradient id="${p}-piedra" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fbf2dc"/><stop offset="0.45" stop-color="#dcc6a0"/><stop offset="1" stop-color="#8f7652"/></linearGradient>`
    + `<linearGradient id="${p}-saco" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#efd9a6"/><stop offset="1" stop-color="#9a7038"/></linearGradient>`
    + `<linearGradient id="${p}-rojo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff6b52"/><stop offset="1" stop-color="#a3170f"/></linearGradient>`
    + `<clipPath id="${p}-cc"><path d="${campo}"/></clipPath><clipPath id="${p}-ce"><path d="${escudo}"/></clipPath></defs>`
    + (mini ? '' : espada(p, 21, 107, -45, 124) + espada(p, 107, 107, -135, 124))
    + `<path d="${escudo}" fill="#000" fill-opacity="0.45" transform="translate(0 4)"/>`
    + `<path d="${escudo}" fill="#140a02" stroke="#140a02" stroke-width="7" stroke-linejoin="round"/>`
    + `<path d="${escudo}" fill="url(#${p}-oro)"/>`
    + `<g clip-path="url(#${p}-ce)"><path d="${escudo}" fill="none" stroke="#fffbe6" stroke-opacity="0.75" stroke-width="3.4" transform="translate(0 2.2)"/><path d="${escudo}" fill="none" stroke="#5c2f03" stroke-opacity="0.6" stroke-width="4" transform="translate(0 -2.6)"/></g>`
    + `<path d="${campo}" fill="#140a02" stroke="#140a02" stroke-width="3" stroke-linejoin="round"/>`
    + `<path d="${campo}" fill="url(#${p}-campo)"/>`
    + `<g clip-path="url(#${p}-cc)">`
    + `<path d="M20 20 L60 20 L30 120 L20 120 Z" fill="#fff" fill-opacity="0.07"/>`
    + `<path d="M64 26 L64 46" stroke="#140a02" stroke-width="3.6" stroke-linecap="round"/><path d="M64 26 L64 46" stroke="#e9edf4" stroke-width="1.8" stroke-linecap="round"/>`
    + `<path d="M65.2 27 C70 24.4 74 29 79.5 27 C82 26.1 84 25.2 86 25 L86 36.5 C84 36.7 82 37.6 79.5 38.5 C74 40.5 70 35.9 65.2 38.5 Z" fill="url(#${p}-rojo)" stroke="#140a02" stroke-width="1.8" stroke-linejoin="round"/>`
    + `<path d="M66 32.6 C70.5 30.2 74 34.6 79.5 32.6 C82 31.7 84 30.8 85.6 30.6" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="1.4"/>`
    + `<circle cx="64" cy="25" r="2.3" fill="url(#${p}-oro)" stroke="#140a02" stroke-width="1.2"/>`
    + `<g fill="#e8d6ae" stroke="#140a02" stroke-width="1.8" stroke-linejoin="round">${almenas}</g>`
    + `<rect x="45" y="46.5" width="38" height="8" fill="url(#${p}-piedra)" stroke="#140a02" stroke-width="1.8"/>`
    + `<rect x="49" y="54" width="30" height="34" fill="url(#${p}-piedra)" stroke="#140a02" stroke-width="1.8"/>`
    + `<path d="M49 61 H79 M49 68 H79 M49 75 H79 M49 82 H79 M57 54 V61 M71 54 V61 M64 61 V68 M53 68 V75 M75 68 V75 M60 75 V82 M68 75 V82" stroke="#6e5634" stroke-opacity="0.45" stroke-width="1"/>`
    + `<path d="M58 88 V77 A6 6 0 0 1 70 77 V88 Z" fill="#2a1606" stroke="#140a02" stroke-width="1.6"/>`
    + `<path d="M62 64 h4 v6 h-4 Z" fill="#2a1606"/><rect x="62.8" y="65" width="2.4" height="3.6" fill="#ffc45a"/>`
    + `<g fill="url(#${p}-saco)" stroke="#140a02" stroke-width="1.6">${sacos}</g>`
    + `<path d="M28 100.5 H100" stroke="#3a2710" stroke-width="3" opacity="0.6"/></g>`
    + `<path d="${campo}" fill="none" stroke="#140a02" stroke-width="2" stroke-linejoin="round"/>`
    + clavos
    + (mini ? '' : `<path d="${estrella(64, 9.5, 8, 3.4)}" fill="url(#${p}-oro)" stroke="#140a02" stroke-width="2" stroke-linejoin="round"/>`);
}

const VB_EMBLEMA = '0 0 128 128';
// El escudo solo (con su borde y su sombra) va de x 22,5 a 105,5 y de y 10,5 a 125
const VB_MINI = '6 9 116 116';

const archivo = (vb, inner, nota) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"><!-- ${nota} (generado por herramientas/logo.cjs) -->${inner}</svg>\n`;

/** Sustituye (o añade tras `tras`) el <symbol id> en index.html. */
function simbolo(html, id, vb, inner, tras) {
  const nuevo = `<symbol id="${id}" viewBox="${vb}">${inner}</symbol>`;
  const re = new RegExp(`<symbol id="${id}" viewBox="[^"]*">[\\s\\S]*?</symbol>`);
  if (re.test(html)) return html.replace(re, () => nuevo);
  const i = html.indexOf(tras);
  if (i < 0) throw new Error(`No encuentro ${tras} en index.html`);
  const fin = i + tras.length;
  return `${html.slice(0, fin)}\n      ${nuevo}${html.slice(fin)}`;
}

(async () => {
  let opentype;
  try {
    opentype = require('opentype.js');
  } catch {
    console.error('Falta opentype.js: npm i --no-save opentype.js@1.3.4');
    process.exit(1);
  }
  const { d, box } = trazoLetras(opentype, await fuente());
  const letras = rotulo(d, box, 'lr');
  writeFileSync(join(ROOT, 'img', 'logo.svg'), archivo(VB_EMBLEMA, emblema('lt'), 'Trinchera: emblema'));
  writeFileSync(join(ROOT, 'img', 'logo-mini.svg'), archivo(VB_MINI, emblema('lm', { mini: true }), 'Trinchera: escudo para el favicon'));
  writeFileSync(join(ROOT, 'img', 'logo-letras.svg'), archivo(letras.viewBox, letras.inner, 'Trinchera: rótulo'));
  const file = join(ROOT, 'index.html');
  let html = readFileSync(file, 'utf8');
  html = simbolo(html, 'logo-trinchera', VB_EMBLEMA, emblema('lt'));
  html = simbolo(html, 'logo-letras', letras.viewBox, letras.inner, '</symbol>');
  // Los <svg class="logo-letras"> de la página llevan el mismo viewBox (su proporción)
  html = html.replace(/(<svg class="logo-letras[^"]*" viewBox=")[^"]*"/g, (_, a) => `${a}${letras.viewBox}"`);
  writeFileSync(file, html);
  console.log(`img/logo.svg, img/logo-mini.svg, img/logo-letras.svg (viewBox ${letras.viewBox}) e index.html`);
})();
