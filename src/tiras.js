// Tiras que se deslizan de lado en el móvil (pestañas del perfil, de Progreso
// y de Ajustes, el camino de recompensas y el carrusel): sin pista, no se
// notaba que había más a un lado. Un fundido en el borde por el que sigue
// (data-desliza: izq, der o ambos) y, al tocar una pestaña, la tira la trae
// entera a la vista. Solo en el menú: en partida no mide nada.

const SEL = '#perfil-pestanas, .pz-pestanas, .aj-nav, .pz-camino, .pz-carrusel';

function marcar(el) {
  const max = el.scrollWidth - el.clientWidth;
  const izq = el.scrollLeft > 2;
  const der = el.scrollLeft < max - 2;
  const v = max <= 2 ? '' : izq && der ? 'ambos' : izq ? 'izq' : der ? 'der' : '';
  if ((el.dataset.desliza || '') === v) return;
  if (v) el.dataset.desliza = v;
  else delete el.dataset.desliza;
}

export function tirasDeslizables() {
  const inicio = document.getElementById('inicio');
  const enMenu = () => inicio && !inicio.hidden;
  // Una tira que aparece (su página estaba oculta) o cambia de ancho se
  // revisa sola; las nuevas se apuntan al revisar
  const vistas = new WeakSet();
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver((es) => es.forEach((e) => marcar(e.target))) : null;
  const todas = () => {
    if (!enMenu()) return;
    document.querySelectorAll(SEL).forEach((el) => {
      if (ro && !vistas.has(el)) {
        vistas.add(el);
        ro.observe(el);
      }
      marcar(el);
    });
  };
  document.addEventListener(
    'scroll',
    (e) => {
      const el = e.target;
      if (el instanceof Element && el.matches(SEL)) marcar(el);
    },
    { capture: true, passive: true },
  );
  addEventListener('resize', todas, { passive: true });
  addEventListener('popstate', () => setTimeout(todas, 450));
  // Al cambiar de página o de pestaña: revisar las tiras y, si se tocó una
  // pestaña de una tira, traerla entera a la vista
  document.addEventListener(
    'click',
    (e) => {
      if (!enMenu()) return;
      const tira = e.target instanceof Element ? e.target.closest(SEL) : null;
      const boton = tira ? e.target.closest('button, a, [role="tab"]') : null;
      // (las páginas que se pintan después del clic, un poco más tarde)
      setTimeout(todas, 450);
      requestAnimationFrame(() => {
        todas();
        if (boton && tira.scrollWidth > tira.clientWidth + 2) {
          const b = boton.getBoundingClientRect();
          const t = tira.getBoundingClientRect();
          const m = 24;
          if (b.left < t.left + m) tira.scrollBy({ left: b.left - t.left - m, behavior: 'smooth' });
          else if (b.right > t.right - m) tira.scrollBy({ left: b.right - t.right + m, behavior: 'smooth' });
        }
      });
    },
    { passive: true },
  );
  todas();
}
