// Ventana del menú: lo que no cabe en una sección se abre aquí, encima, en
// vez de en una sub-pestaña (Perfil: estadísticas, historial, aspecto y
// amigos; Progreso: misiones, gestas, temporada y el camino de niveles).
// En el ordenador es una tarjeta centrada; en el móvil ocupa la pantalla.
// Cada contenido es un panel `.vn-panel[data-vn]` dentro de #vn-cuerpo: se
// ve el que se pide y los demás quedan ocultos.
import { abrirDialogo, cerrarDialogo } from './movimiento.js';

const $ = (id) => (typeof document === 'undefined' ? null : document.getElementById(id));

/** Lo que hay abierto: { panel, alCerrar } o null. */
let actual = null;

/** Panel que se ve en la ventana ('aspecto', 'historial'…), o null si está cerrada. */
export function ventanaAbierta() {
  return actual ? actual.panel : null;
}

/**
 * Abre la ventana con el panel `panel` (su `data-vn`).
 * `o`: { titulo, sub, extra (nodo a la derecha del título), ancha, alCerrar(motivo), foco }.
 * Si ya estaba abierta, cambia de panel sin cerrarse.
 */
export function abrirVentana(panel, o = {}) {
  const box = $('ventana');
  if (!box) return false;
  const on = box.querySelector(`.vn-panel[data-vn="${panel}"]`);
  if (!on) return false;
  const previa = actual;
  actual = { panel, alCerrar: o.alCerrar || null };
  for (const p of box.querySelectorAll('.vn-panel')) p.hidden = p !== on;
  $('vn-titulo').textContent = o.titulo || '';
  $('vn-sub').textContent = o.sub || '';
  $('vn-sub').hidden = !o.sub;
  $('vn-extra').replaceChildren(...(o.extra ? [o.extra] : []));
  box.dataset.panel = panel;
  box.classList.toggle('ancha', !!o.ancha);
  $('vn-cuerpo').scrollTop = 0;
  const ini = $('inicio');
  if (ini && !previa) {
    // El menú de detrás no se desplaza; lo que ocupaba su barra se compensa para que nada salte
    ini.style.setProperty('--vn-sb', `${Math.max(0, ini.offsetWidth - ini.clientWidth)}px`);
    ini.classList.add('con-ventana');
  }
  if (previa) {
    // Ya estaba abierta: el panel anterior se despide sin cerrar la ventana
    if (previa.panel !== panel) previa.alCerrar?.('cambio');
    return true;
  }
  abrirDialogo(box, {
    tarjeta: '.vn-tarjeta',
    foco: o.foco || '.vn-cerrar',
    alCerrar: (motivo) => {
      const a = actual;
      actual = null;
      $('inicio')?.classList.remove('con-ventana');
      a?.alCerrar?.(motivo);
    },
  });
  return true;
}

/** Cambia el título (y el subtítulo) de la ventana abierta. */
export function tituloVentana(titulo, sub = null) {
  if (!actual) return;
  $('vn-titulo').textContent = titulo;
  if (sub !== null) {
    $('vn-sub').textContent = sub;
    $('vn-sub').hidden = !sub;
  }
}

/** Cierra la ventana (si está abierta). */
export function cerrarVentana(motivo = 'cerrar') {
  if (!actual) return;
  cerrarDialogo($('ventana'), motivo);
}
