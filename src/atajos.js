// Atajos de teclado (fase 6): con «?» (o desde Ajustes › Más) sale la lista
// de los que ya tiene el juego. Las teclas de los edificios salen de su tabla
// (BUILDINGS.key), así que no se desfasan.
import { BUILDINGS } from './config.js';
import { abrirDialogo, cerrarDialogo } from './movimiento.js';

const kbd = (k) => `<kbd>${k}</kbd>`;

/** Los grupos de atajos: [título, [[teclas, qué hace], …]]. */
export function shortcutGroups() {
  const builds = Object.entries(BUILDINGS)
    .filter(([, d]) => d.key)
    .map(([, d]) => [kbd(d.key.replace(/^Key/, '')), d.short || d.name]);
  return [
    ['Cámara', [[`${kbd('W')} ${kbd('A')} ${kbd('S')} ${kbd('D')} o flechas`, 'Mover el mapa'], [`Rueda o ${kbd('+')} ${kbd('−')}`, 'Acercar y alejar'], [kbd('C'), 'Centrar en tu país']]],
    ['Ataque', [[`${kbd('1')} … ${kbd('9')}`, 'Fuerza de ataque del 10 al 90 %'], [kbd('0'), 'Fuerza al 100 %'], ['Clic', 'Atacar o expandirte hacia ahí'], ['Mantener el clic', 'Otro envío cada 0,5 s (también el «＋» de cada combate)'], ['Clic derecho', 'Ficha de la nación']]],
    ['Construir', [...builds, [`${kbd('Mayús')} + clic`, 'Construir varios seguidos']]],
    ['Ayuntamiento', [[kbd('X'), 'Guardar tropas en la reserva'], [`${kbd('Mayús')} + ${kbd('X')}`, 'Sacar tropas de la reserva']]],
    ['Interfaz', [[kbd('V'), 'Plegar o desplegar el panel de abajo'], [kbd('I'), 'Desarrollo (tecnologías y especialización)'], [kbd('Y'), 'Emojis'], [kbd('N'), 'Silenciar'], [`Mantener ${kbd('Mayús')}`, 'Detalles avanzados en las fichas'], [kbd('Esc'), 'Cancelar o abrir el menú'], [kbd('?'), 'Esta lista']]],
  ];
}

let box = null;

function build() {
  box = document.createElement('div');
  box.id = 'dialogo-atajos';
  box.className = 'pantalla dialogo';
  box.setAttribute('aria-labelledby', 'da-titulo');
  box.hidden = true;
  const groups = shortcutGroups()
    .map(([t, rows]) => `<section class="da-grupo"><h3>${t}</h3><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></section>`)
    .join('');
  box.innerHTML = `<div class="dialogo-caja dialogo-atajos"><header class="dialogo-cab"><h2 id="da-titulo">⌨ Atajos de teclado</h2></header><div class="dialogo-cuerpo da-rejilla">${groups}</div><div class="dialogo-pie"><button type="button" class="principal" data-cerrar>Entendido</button></div></div>`;
  document.body.append(box);
}

/** Abre (o cierra, si ya está abierta) la lista de atajos. */
export function toggleShortcuts() {
  if (!box) build();
  if (!box.hidden) cerrarDialogo(box);
  else abrirDialogo(box);
}

/** «?» abre la lista (salvo escribiendo en un campo); y el botón de Ajustes › Más. */
export function initShortcuts() {
  document.addEventListener('keydown', (e) => {
    if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    e.preventDefault();
    toggleShortcuts();
  });
  document.getElementById('aj-atajos')?.addEventListener('click', () => toggleShortcuts());
}
