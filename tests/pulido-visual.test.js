// Repaso visual tras Competitivo (C1–C5): lo que se arregló y no debe volver.
//  · en táctil, los controles pequeños de los menús y de la partida tienen una
//    zona de toque de al menos ~40 px (con un ::after invisible, sin mover nada);
//  · la barra de arriba del ordenador cabe entera: el rótulo solo sale con
//    sitio de sobra y los botones del final no se encogen hasta desaparecer;
//  · el pie de «Crear partida» y el panel de Desarrollo son opacos (no se
//    transparenta lo de debajo);
//  · el consejo de «mantén pulsada otra nación» sale una vez, no dos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lee = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
const css = lee('css/estilo.css');

test('táctil: los controles pequeños llevan zona de toque ampliada, sin cambiar de sitio', () => {
  // Menús
  assert.match(css, /#inicio \.segmentos button, #inicio \.na-jugar, #inicio \.pz-proximo, #form-unirse input, #form-unirse button, #aviso-auto, #in-bots \{ min-height: 44px; \}/);
  for (const regla of ['.btn-clan::after { inset: -4px; }', '.btn-cuenta::after { inset: -4px -2px; }', '.na-no::after { inset: -9px; }', '.ob-cerrar::after { inset: -13px; }', '.pz-enlace::after { inset: -6px 0; }']) assert.ok(css.includes(regla), regla);
  // Partida
  for (const regla of ['#lb-modo button::after { inset: -10px 0; }', '#pd-cerrar::after { inset: -9px -7px; }', '#conf-no, #conf-si { min-height: 44px; }']) assert.ok(css.includes(regla), regla);
  // La zona ampliada es un ::after absoluto: su botón tiene que ser su referencia
  assert.match(css, /:where\(\.btn-mini, \.btn-cuenta, \.pz-enlace, \.tp-color, \.novedades-puntos button\) \{ position: relative; \}/);
  // (sin esa referencia, la zona invisible cubriría el panel entero y cualquier toque lo plegaría)
  assert.match(css, /#hud \.cab-plegable, #lb-modo button, #hud \.lb-ver, #pd-cerrar, #hud \.ah-silenciar, \.pd-pestanas button \{ position: relative; \}/);
  // Todo ello solo con puntero grueso (el ratón no lo necesita)
  const ini = css.indexOf('.btn-clan::after { inset: -4px; }');
  const media = css.lastIndexOf('@media', ini);
  assert.match(css.slice(media, media + 40), /@media \(pointer: coarse\)/);
});

test('ordenador: la barra de arriba cabe entera', () => {
  assert.match(css, /@media \(max-width: 1799px\) \{\s*html body #hud\.hud3\.escritorio \.bs-letras \{ display: none; \}/);
  assert.match(css, /@media \(max-width: 1439px\) \{\s*html body #hud\.hud3\.escritorio \.bs-marca \{ display: none; \}/);
  assert.match(css, /html body #hud\.hud3\.escritorio #barra-superior > button, html body #hud\.hud3\.escritorio #barra-superior > \.btn-avisos \{ min-width: 30px; \}/);
  // El nombre sigue pudiendo encoger con puntos suspensivos (es lo único elástico)
  assert.match(css, /#hud\.hud3 #pj-nombre \{[^}]*text-overflow: ellipsis;/);
});

test('fondos opacos donde se transparentaba lo de debajo', () => {
  assert.ok(css.includes('.crear-pagina .crear-pie { background: #0a101e; }'));
  assert.match(css, /#panel-desarrollo \{ background: linear-gradient\(180deg, #121a2a, #090d16\); \}/);
});

test('el consejo de mantener pulsada otra nación sale una sola vez', () => {
  const ui = lee('src/ui.js');
  assert.equal(ui.split('Mantén pulsada otra nación').length - 1, 1);
  assert.match(ui, /say\('mirar', 'Mantén pulsada otra nación para ver su ficha y sus tropas sin atacarla', Infinity\)/);
});
