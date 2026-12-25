// La conexión de cada jugador en una partida en línea: las barras de la tuya
// junto al reloj y, al tocarlas, la lista de todos (senal.js dice qué es cada una).
import { frase } from './idioma.js';
import { SENALES, barrasDe } from './senal.js';

const $ = (id) => document.getElementById(id);
const cambia = (el, texto) => el.textContent !== texto && (el.textContent = texto);

export class ConexionUI {
  constructor() {
    this.filas = new Map(); // par → fila
    $('btn-red').addEventListener('click', () => this.abre());
    document.addEventListener('pointerdown', (e) => {
      if (!$('red-panel').hidden && !e.target.closest?.('#red-panel, #btn-red')) this.abre(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || $('red-panel').hidden) return;
      e.stopPropagation();
      this.abre(false);
      $('btn-red').focus();
    }, true);
  }

  abre(open = $('red-panel').hidden) {
    $('red-panel').hidden = !open;
    $('btn-red').setAttribute('aria-expanded', String(open));
  }

  /** `lista`: lo de NetSync.conexiones() con el nombre (`nick`) y el color de cada uno; vacía, no se enseña nada. */
  pinta(lista) {
    // (donde no se puede medir ninguna, como entre pestañas de prueba, no se enseña)
    const hay = lista.some((c) => c.senal);
    if ($('btn-red').hidden === hay) $('btn-red').hidden = !hay;
    if (!hay) return this.abre(false);
    const yo = lista.find((c) => c.yo);
    this._boton(yo?.senal || '');
    if ($('red-panel').hidden) return;
    const orden = [yo, ...lista.filter((c) => c !== yo && c.senal !== 'fuera'), ...lista.filter((c) => c !== yo && c.senal === 'fuera')].filter(Boolean);
    const caja = $('red-lista');
    orden.forEach((c, i) => {
      const li = this._fila(c);
      if (caja.children[i] !== li) caja.insertBefore(li, caja.children[i] || null);
    });
    while (caja.children.length > orden.length) caja.lastChild.remove();
  }

  _boton(senal) {
    const b = $('btn-red');
    if (b.dataset.s === senal && b.firstChild) return;
    b.dataset.s = senal;
    b.innerHTML = barrasDe(senal || 'buena', { mudo: true });
    b.classList.toggle('sin-saber', !senal);
    const que = senal ? `${frase('senal.titulo')}: ${SENALES[senal].texto()}` : frase('senal.titulo');
    b.title = que;
    b.setAttribute('aria-label', que);
  }

  _fila(c) {
    let li = this.filas.get(c.peer);
    if (!li) {
      li = document.createElement('li');
      li.innerHTML = '<i class="red-color"></i><span class="red-quien"><strong></strong><small></small></span><span class="red-ms"></span><span class="red-barras"></span>';
      this.filas.set(c.peer, li);
    }
    const [color, quien, ms, barras] = li.children;
    color.style.background = c.color;
    cambia(quien.firstChild, c.yo ? frase('senal.tu', { nick: c.nick }) : c.nick);
    cambia(quien.lastChild, [c.manda && frase('senal.manda'), SENALES[c.senal]?.texto()].filter(Boolean).join(' · '));
    cambia(ms, c.ms != null ? frase('senal.ms', { ms: Math.round(c.ms) }) : '');
    if (li.dataset.s !== c.senal) {
      li.dataset.s = c.senal;
      barras.innerHTML = barrasDe(c.senal, { mudo: true });
    }
    return li;
  }

  /** Otra partida: nada de la anterior. */
  vacia() {
    this.filas.clear();
    $('red-lista').replaceChildren();
    this.pinta([]);
  }
}
