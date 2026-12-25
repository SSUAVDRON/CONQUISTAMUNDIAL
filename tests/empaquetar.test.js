// Lo que decide cuánto tarda en salir la portada: la hoja de estilos va sin
// comentarios ni sangrías, y lo que la portada no enseña no se descarga antes
// que ella (herramientas/compacta-css.js y herramientas/empaquetar.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compactaCss } from '../herramientas/compacta-css.js';
import { cabezaWeb, cuerpoWeb } from '../herramientas/empaquetar.js';

test('compacta: quita comentarios, sangrías y espacios que sobran', () => {
  assert.equal(compactaCss('/* hola */\n.a ,\n.b  > .c {\n  color : red;\n  margin: 0  auto;\n}\n'), '.a,.b > .c{color :red;margin:0 auto}');
  assert.equal(compactaCss('@media (max-width: 40em) {\n  .a { top: 0 }\n}'), '@media (max-width:40em){.a{top:0}}');
});

test('compacta: no cambia lo que significa', () => {
  // Un espacio delante de «:» separa selectores; dentro de calc() es obligatorio
  assert.equal(compactaCss('.a :hover { width: calc(1px + 2px); }'), '.a :hover{width:calc(1px + 2px)}');
  // Un comentario entre dos palabras no las junta
  assert.equal(compactaCss('.a/**/.b{}.c /* x */ .d{}'), '.a.b{}.c .d{}');
  // Textos y direcciones, tal cual
  const dentro = `.a::before{content:"  /* no es */ ; } { 'x' ";background:url( data:image/svg+xml;utf8,<svg a='1  2'/> )}`;
  assert.equal(compactaCss(dentro), dentro);
  assert.equal(compactaCss(`.a{content:'it\\'s  ;  '}`), `.a{content:'it\\'s  ;  '}`);
  // Una variable vacía se queda con su espacio
  assert.equal(compactaCss('.a { --x: ; --y:  }'), '.a{--x: ;--y: }');
});

test('compacta: la hoja del juego conserva todas sus reglas y pesa bastante menos', () => {
  const css = readFileSync(new URL('../css/estilo.css', import.meta.url), 'utf8');
  const c = compactaCss(css);
  const sin = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const cuenta = (s, ch) => s.split(ch).length;
  assert.equal(cuenta(c, '{'), cuenta(sin, '{'));
  assert.equal(cuenta(c, '}'), cuenta(sin, '}'));
  assert.equal(/\/\*/.test(c), false);
  assert.ok(c.length < css.length * 0.87, `${css.length} → ${c.length}`);
});

test('la página: lo que la portada no enseña no compite con ella', () => {
  const cabeza = cabezaWeb({ base: '<style>.a{}</style>', apple: '', arte: 'arte-1.js' });
  const cuerpo = cuerpoWeb({ body: '<main>hola</main><img id="atlas-edificios" data-src="img/edificios.webp" hidden>', atlas: 'escena-9.webp', portada: 'escena-5.webp', sello: '<script>sello</script>', mapas: { mundo: 'mapa-7.json' }, taller: 'taller-3.js', arte: 'arte-1.js', js: 'EL_JUEGO();' });
  // En la cabeza, solo lo que hace falta para la pantalla de carga y el aviso de que viene el arte
  assert.equal(/mapa-7|taller-3|escena-9/.test(cabeza), false);
  assert.match(cabeza, /<link rel="preload" href="arte-1\.js" as="script">/);
  // Las ilustraciones de los edificios esperan a que las pida el juego
  assert.equal(/\ssrc="escena-9\.webp"/.test(cuerpo), false);
  assert.match(cuerpo, /<img id="atlas-edificios" data-src="escena-9\.webp" hidden>/);
  // El mapa del mundo se pide en el mismo <script> que el juego: un bloque
  // aparte se ejecutaría antes, con el juego todavía bajando
  const ultimo = cuerpo.slice(cuerpo.lastIndexOf('<script>'));
  assert.ok(ultimo.includes('EL_JUEGO();'));
  assert.ok(ultimo.indexOf('__TRINCHERA_ADELANTO') >= 0 && ultimo.indexOf('__TRINCHERA_ADELANTO') < ultimo.indexOf('EL_JUEGO();'));
  assert.equal(cuerpo.slice(0, cuerpo.lastIndexOf('<script>')).includes('__TRINCHERA_ADELANTO'), false);
  // La ilustración de la portada, en cuanto ha llegado la página y por delante del mapa
  assert.ok(ultimo.indexOf('"escena-5.webp"') > 0 && ultimo.indexOf('"escena-5.webp"') < ultimo.indexOf('__TRINCHERA_ADELANTO'));
  assert.equal(cuerpo.indexOf('escena-5'), cuerpo.length - ultimo.length + ultimo.indexOf('escena-5'), 'ni antes ni dos veces');
  // index.html no pide las de los edificios, y la hoja no pide la de la portada mientras se carga
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<img id="atlas-edificios" data-src="img\/edificios\.webp"/);
  assert.match(readFileSync(new URL('../css/estilo.css', import.meta.url), 'utf8'), /body\.arrancando \.heroe-escena \{ background-image: none; \}/);
});

test('la letra de los títulos va con el juego: ni se pide a otra web ni llega tarde', () => {
  const lee = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  for (const f of ['index.html', 'css/estilo.css', 'herramientas/sw.js']) assert.equal(/fonts\.(googleapis|gstatic)\.com/.test(lee(f)), false, f);
  assert.match(lee('css/estilo.css'), /@font-face \{[^}]*font-family: 'Cinzel';[^}]*url\("\.\.\/fuentes\/cinzel\.woff2"\)/);
  assert.match(lee('fuentes/OFL.txt'), /SIL Open Font License/, 'con su licencia');
  const cabeza = cabezaWeb({ base: '', apple: '', arte: '', fuente: 'fuente-0a1b2c3d4e.woff2' });
  assert.match(cabeza, /<link rel="preload" href="fuente-0a1b2c3d4e\.woff2" as="font" type="font\/woff2" crossorigin>/);
  // Con la huella en el nombre, el navegador, el servidor y la web instalada la guardan
  const guarda = /const HASHED = \/(.+)\/;/.exec(lee('herramientas/sw.js'))[1];
  assert.match('fuente-0a1b2c3d4e.woff2', new RegExp(guarda));
  const siempre = /FilesMatch "(\^\(mapas-[^"]+)"/.exec(lee('.htaccess'))[1];
  assert.match('fuente-0a1b2c3d4e.woff2', new RegExp(siempre));
  // y el guion de publicar la copia y comprueba que está
  assert.match(lee('herramientas/hostinger.sh'), /fuente-\[0-9a-f\]\{10\}\\\.woff2/);
});
