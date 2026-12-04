// Portón de Competitivo: al entrar en la página, dos hojas de puerta cierran la
// pantalla de golpe, tu insignia aparece en el sello del centro y el portón se
// abre hacia dentro dejando pasar la luz. Mientras está cerrado se cambia de
// página por debajo (`alCerrar`), así que no se ve el cambio.
//
// Solo anima `transform` y `opacity` (Web Animations): no fuerza el cálculo de
// la página y, si el navegador va justo, se salta fotogramas sin descolocarse.
// Se puede saltar con un toque, un clic o una tecla; con «sin animaciones» no
// se enseña (se llama a `alCerrar` y ya). Solo interfaz: no toca la partida.

import { sinMovimiento } from './movimiento.js';

/** Duraciones (ms): cerrar, sello a la vista, abrir y fundido final. */
const T = { cierra: 280, sello: 440, abre: 760, fin: 200 };

let activo = null; // el portón en curso: { saltar() }

const h = (tag, cls, ...kids) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids);
  return e;
};

/** Una hoja del portón: tablones, tres herrajes con sus remaches y el canto de latón. */
function hoja(lado) {
  return h(
    'div',
    `pt-hoja pt-${lado}`,
    h('div', 'pt-tablas'),
    h('div', 'pt-herraje pt-h1'),
    h('div', 'pt-herraje pt-h2'),
    h('div', 'pt-herraje pt-h3'),
    h('div', 'pt-canto'),
  );
}

/** ¿Hay un portón abriéndose ahora mismo? */
export function portonActivo() {
  return !!activo;
}

/**
 * Cierra y abre el portón sobre `dentro` (o el cuerpo de la página).
 *  - pintar(lienzo): dibuja tu insignia en el sello;
 *  - color: [r, g, b] de tu liga (la luz y el filo del sello);
 *  - titulo y sub: el rótulo bajo el sello («Competitivo», «Plata II»);
 *  - alCerrar(): se llama una vez, con la pantalla tapada (cambiar de página);
 *  - alAbrir(): se llama una vez, cuando las hojas empiezan a abrirse;
 *  - sonar(nombre): efectos ('portonCierra', 'portonAbre').
 * Devuelve una promesa que se cumple al terminar (o al saltarlo).
 */
export function abrirPorton({ dentro = document.body, pintar = null, color = [233, 185, 85], titulo = 'Competitivo', sub = '', alCerrar = () => {}, alAbrir = () => {}, sonar = () => {} } = {}) {
  const once = (fn) => {
    let done = false;
    return () => {
      if (done) return;
      done = true;
      try {
        fn();
      } catch (err) {
        console.error('[Trinchera] fallo en el portón', err);
      }
    };
  };
  const cerrar = once(alCerrar);
  const abrir = once(alAbrir);
  // Sin animaciones, sin Web Animations o con otro portón en marcha: directo
  if (activo || sinMovimiento() || typeof Element === 'undefined' || !Element.prototype.animate) {
    cerrar();
    abrir();
    return Promise.resolve(false);
  }

  const lienzo = h('canvas', 'pt-insignia');
  lienzo.width = lienzo.height = 320;
  const rotulo = h('div', 'pt-rotulo', h('span', '', titulo), h('strong', '', sub));
  const sello = h('div', 'pt-sello', h('span', 'pt-aro'), h('span', 'pt-disco'), lienzo, h('span', 'pt-clip', h('span', 'pt-destello')));
  const luz = h('div', 'pt-luz');
  const rendija = h('div', 'pt-rendija');
  const izq = hoja('izq');
  const der = hoja('der');
  const root = h('div', 'porton', luz, izq, der, rendija, sello, rotulo);
  root.setAttribute('aria-hidden', 'true');
  root.style.setProperty('--liga', color.join(', '));
  try {
    pintar?.(lienzo);
  } catch {
    /* sin insignia: el sello va liso */
  }
  dentro.append(root);

  const anims = [];
  const timers = [];
  const anim = (node, frames, opts) => {
    const a = node.animate(frames, { fill: 'both', ...opts });
    anims.push(a);
    return a;
  };
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));

  return new Promise((resolve) => {
    let ended = false;
    const end = (skipped) => {
      if (ended) return;
      ended = true;
      for (const t of timers) clearTimeout(t);
      cerrar();
      abrir();
      window.removeEventListener('keydown', onKey, true);
      const quitar = () => {
        for (const a of anims) a.cancel();
        root.remove();
        if (activo === ctl) activo = null;
        resolve(!skipped);
      };
      if (!skipped) return quitar();
      // Saltado: lo que quede se funde deprisa
      const out = root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' });
      out.onfinish = out.oncancel = quitar;
    };
    const ctl = { saltar: () => end(true) };
    activo = ctl;
    const onKey = (e) => {
      if (e.key === 'Tab') return;
      e.preventDefault();
      e.stopPropagation();
      end(true);
    };
    // Un toque o una tecla lo saltan (pasado el portazo, para que no lo salte el propio clic de entrada)
    later(T.cierra, () => {
      root.addEventListener('pointerdown', () => end(true));
      window.addEventListener('keydown', onKey, true);
    });

    // 1) Las hojas entran de los lados y cierran de golpe
    const golpe = 'cubic-bezier(0.55, 0, 0.9, 0.4)';
    anim(izq, [{ transform: 'translate3d(-101%, 0, 0)' }, { transform: 'translate3d(0, 0, 0)' }], { duration: T.cierra, easing: golpe });
    anim(der, [{ transform: 'translate3d(101%, 0, 0)' }, { transform: 'translate3d(0, 0, 0)' }], { duration: T.cierra, easing: golpe });
    sonar('portonCierra');

    later(T.cierra, () => {
      // Portazo: un temblor corto y la página se cambia por debajo
      anim(root, [{ transform: 'translate3d(0, 0, 0)' }, { transform: 'translate3d(0, 5px, 0)' }, { transform: 'translate3d(0, -2px, 0)' }, { transform: 'translate3d(0, 0, 0)' }], { duration: 200, easing: 'ease-out', fill: 'none' });
      cerrar();
      // 2) El sello con tu insignia y el rótulo
      anim(sello, [{ opacity: 0, transform: 'translate(-50%, -50%) scale(0.55)' }, { opacity: 1, transform: 'translate(-50%, -50%) scale(1.08)', offset: 0.7 }, { opacity: 1, transform: 'translate(-50%, -50%) scale(1)' }], { duration: 300, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' });
      anim(rotulo, [{ opacity: 0, transform: 'translate(-50%, 10px)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], { duration: 260, delay: 120, easing: 'ease-out' });
      anim(sello.querySelector('.pt-destello'), [{ transform: 'translateX(-130%) skewX(-18deg)' }, { transform: 'translateX(130%) skewX(-18deg)' }], { duration: 420, delay: 160, easing: 'ease-in-out' });
    });

    later(T.cierra + T.sello, () => {
      // 3) Se descorre: el aro del sello se expande, la rendija se enciende…
      abrir();
      sonar('portonAbre');
      anim(sello.querySelector('.pt-aro'), [{ opacity: 0.9, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(2.4)' }], { duration: 520, easing: 'ease-out' });
      anim(rendija, [{ opacity: 0, transform: 'translateX(-50%) scaleX(0.2)' }, { opacity: 1, transform: 'translateX(-50%) scaleX(1)', offset: 0.3 }, { opacity: 0, transform: 'translateX(-50%) scaleX(12)' }], { duration: T.abre * 0.62, easing: 'ease-in' });
      // …y las hojas giran hacia dentro sobre sus goznes, con la luz detrás
      const giro = 'cubic-bezier(0.6, 0.02, 0.2, 1)';
      anim(luz, [{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: T.abre + T.fin, easing: 'ease-out' });
      anim(izq, [{ transform: 'perspective(1500px) rotateY(0deg)' }, { transform: 'perspective(1500px) rotateY(93deg)' }], { duration: T.abre, delay: 90, easing: giro });
      anim(der, [{ transform: 'perspective(1500px) rotateY(0deg)' }, { transform: 'perspective(1500px) rotateY(-93deg)' }], { duration: T.abre, delay: 90, easing: giro });
      anim(sello, [{ opacity: 1, transform: 'translate(-50%, -50%) scale(1)' }, { opacity: 0, transform: 'translate(-50%, -50%) scale(1.5)' }], { duration: 380, delay: 60, easing: 'ease-in' });
      anim(rotulo, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-in' });
      later(T.abre + 90 + T.fin, () => end(false));
    });
  });
}

/** Salta el portón en curso (si lo hay): p. ej. al empezar una partida. */
export function saltarPorton() {
  activo?.saltar();
}
