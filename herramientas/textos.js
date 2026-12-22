// Cuántos textos en español siguen fijos en el código, archivo a archivo
// (plan 4.1 y 4.2). Los nuevos van a src/textos-es.js y src/textos-en.js y se
// piden con frase('clave'); los de antes se van pasando, y esta cuenta solo baja:
// tests/idioma.test.js no deja que suba.
//
//   node herramientas/textos.js            → la cuenta, de más a menos
//   node herramientas/textos.js --ver X    → los textos fijos de src/X (o index.html)
//   node herramientas/textos.js --apuntar  → la guarda en tests/textos-fijos.json (nunca más alta)
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CUENTA = join(ROOT, 'tests', 'textos-fijos.json');
// Los datos (mapas, arte) y las propias tablas no cuentan
const FUERA = /^(arte-|textos-|mapas-reales|rios|banderas)/;

const ESPANOL = /[áéíóúñ¿¡]|\b(el|la|los|las|una?|de|del|al|y|en|que|para|con|sin|tus?|por|más|se|es)\b/i;
/** ¿Es una frase en español? (una palabra suelta sin tilde puede ser un nombre interno) */
const esTexto = (s) => /[a-záéíóúñ]{2}/i.test(s) && (/[áéíóúñ¿¡]/i.test(s) || (/\s/.test(s.trim()) && ESPANOL.test(s)));

/** Las cadenas de un módulo, sin comentarios ni expresiones regulares (de una plantilla, sus trozos fijos). */
export function cadenas(js) {
  const salida = [];
  let i = 0;
  let antes = ''; // lo último que no es un espacio: distingue una división de una expresión regular
  const plantilla = () => {
    let s = '';
    for (; i < js.length && js[i] !== '`'; i++) {
      if (js[i] === '\\') s += js[++i];
      else if (js[i] === '$' && js[i + 1] === '{') {
        i += 2;
        codigo('}');
        s += '{}';
      } else s += js[i];
    }
    salida.push(s);
  };
  const codigo = (hasta) => {
    let nivel = 0;
    for (; i < js.length; i++) {
      const c = js[i];
      if (/\s/.test(c)) continue;
      if (c === '/' && js[i + 1] === '/') {
        while (i < js.length && js[i] !== '\n') i++;
        continue;
      }
      if (c === '/' && js[i + 1] === '*') {
        i = js.indexOf('*/', i + 2) + 1;
        continue;
      }
      if (c === '"' || c === "'") {
        let s = '';
        for (i++; js[i] !== c; i++) s += js[i] === '\\' ? js[++i] : js[i];
        salida.push(s);
      } else if (c === '`') {
        i++;
        plantilla();
      } else if (c === '/' && (/[(,=:[!&|?{};+\-*%~^<>]$/.test(antes) || antes === '' || /\b(return|typeof|case|in|of)$/.test(antes))) {
        let clase = false;
        for (i++; js[i] !== '/' || clase; i++) {
          if (js[i] === '\\') i++;
          else if (js[i] === '[') clase = true;
          else if (js[i] === ']') clase = false;
        }
      } else if (hasta && c === '{') nivel++;
      else if (hasta && c === hasta && nivel-- === 0) return;
      antes = (antes + c).slice(-8);
    }
  };
  codigo('');
  return salida;
}

/** Los textos de index.html sin marca de traducción (data-t…): contenido y atributos que se leen. */
export function textosHtml(html) {
  const salida = [];
  html = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|symbol|defs)\b[\s\S]*?<\/\1>/g, '');
  for (const m of html.matchAll(/<(\w+)([^>]*)>([^<]*)/g)) {
    if (!/\sdata-t="/.test(m[2]) && /[a-záéíóúñ]{3}/i.test(m[3])) salida.push(m[3].trim());
    for (const a of m[2].matchAll(/\s(aria-label|title|placeholder|alt)="([^"]+)"/g)) if (!m[2].includes(`data-t-${a[1]}="`) && /[a-záéíóúñ]{3}/i.test(a[2])) salida.push(a[2]);
  }
  return salida;
}

async function fijos() {
  const r = { 'index.html': textosHtml(await readFile(join(ROOT, 'index.html'), 'utf8')) };
  for (const f of (await readdir(join(ROOT, 'src'))).filter((x) => x.endsWith('.js') && !FUERA.test(x)).sort()) {
    const l = cadenas(await readFile(join(ROOT, 'src', f), 'utf8')).filter(esTexto);
    if (l.length) r[f] = l;
  }
  return r;
}

/** { archivo: cuántos textos fijos }. */
export async function contarFijos() {
  return Object.fromEntries(Object.entries(await fijos()).map(([f, l]) => [f, l.length]));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [, , que, cual] = process.argv;
  const todo = await fijos();
  if (que === '--ver') console.log((todo[cual] || []).join('\n'));
  else {
    const ahora = Object.fromEntries(Object.entries(todo).map(([f, l]) => [f, l.length]));
    for (const [f, n] of Object.entries(ahora).sort((a, b) => b[1] - a[1])) console.log(String(n).padStart(5), f);
    console.log(String(Object.values(ahora).reduce((a, b) => a + b, 0)).padStart(5), 'en total');
    if (que === '--apuntar') {
      const antes = JSON.parse(await readFile(CUENTA, 'utf8').catch(() => 'null'));
      if (antes && Object.entries(ahora).some(([f, n]) => n > (antes[f] || 0))) {
        console.error('Hay más textos fijos que antes: pásalos a las tablas de idiomas.');
        process.exit(1);
      }
      await writeFile(CUENTA, `${JSON.stringify(ahora, null, 1)}\n`);
    }
  }
}
