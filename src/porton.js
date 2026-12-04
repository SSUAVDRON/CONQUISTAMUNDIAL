// Portón de Competitivo: al entrar en la página, dos hojas de puerta cierran la
// pantalla con un portazo (chispas en el canto, polvo y un temblor), tu
// insignia aparece en el sello del centro con su corona dentada y sus dos
// pasadores echados, el cerrojo gira, los pasadores se recogen y el portón se
// abre hacia dentro dejando pasar la luz. Mientras está cerrado se cambia de
// página por debajo (`alCerrar`), así que no se ve el cambio.
//
// Solo anima `transform` y `opacity` (Web Animations): no fuerza el cálculo de
// la página y, si el navegador va justo, se salta fotogramas sin descolocarse.
// Se puede saltar con un toque, un clic o una tecla; con «sin animaciones» no
// se enseña (se llama a `alCerrar` y ya). Solo interfaz: no toca la partida
// (por eso puede usar Math.random para las chispas y las motas).

import { sinMovimiento } from './movimiento.js';

/**
 * Duraciones (ms): cerrar, sello a la vista, abrir y fundido final; `cerrojo`
 * es el final de `sello` en el que gira la corona y se recogen los pasadores.
 * Los sonidos de sonido.js (`portonCierra`, `portonCerrojo`, `portonAbre`)
 * van medidos con estos tiempos.
 */
const T = { cierra: 340, sello: 700, cerrojo: 240, abre: 940, fin: 240 };

let activo = null; // el portón en curso: { saltar() }

const h = (tag, cls, ...kids) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids);
  return e;
};

const al = (a, b) => a + Math.random() * (b - a);

/**
 * Una hoja del portón: tablones, dos cuarteles rehundidos, dos bisagras de
 * pletina con su punta de rombo, la tranca del medio, el zócalo, el canto de
 * latón y la sombra que la oscurece al girar.
 */
function hoja(lado) {
  return h(
    'div',
    `pt-hoja pt-${lado}`,
    h('div', 'pt-tablas'),
    h('div', 'pt-cuartel pt-c1'),
    h('div', 'pt-cuartel pt-c2'),
    h('div', 'pt-herraje pt-h1'),
    h('div', 'pt-herraje pt-h2'),
    h('div', 'pt-herraje pt-h3'),
    h('div', 'pt-zocalo'),
    h('div', 'pt-canto'),
    h('div', 'pt-sombra'),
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
 *  - titulo y sub: la placa bajo el sello («Competitivo», «Plata II»);
 *  - alCerrar(): se llama una vez, con la pantalla tapada (cambiar de página);
 *  - alAbrir(): se llama una vez, cuando las hojas empiezan a abrirse;
 *  - sonar(nombre): efectos ('portonCierra', 'portonCerrojo', 'portonAbre').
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
  const rayos = h('span', 'pt-rayos');
  const corona = h('span', 'pt-corona');
  const pasI = h('span', 'pt-pasador pt-pi');
  const pasD = h('span', 'pt-pasador pt-pd');
  const aro = h('span', 'pt-aro');
  const aro2 = h('span', 'pt-aro');
  const destello = h('span', 'pt-destello');
  const sello = h('div', 'pt-sello', rayos, pasI, pasD, corona, aro, aro2, h('span', 'pt-disco'), lienzo, h('span', 'pt-clip', destello));
  const luz = h('div', 'pt-luz');
  const haces = h('div', 'pt-haces');
  const rendija = h('div', 'pt-rendija');
  const izq = hoja('izq');
  const der = hoja('der');
  const root = h('div', 'porton', luz, haces, izq, der, rendija, sello, rotulo);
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
  const centro = 'translate(-50%, -50%)';

  /** Chispas que saltan del canto al juntarse las hojas. */
  const chispas = (n) => {
    for (let i = 0; i < n; i++) {
      const c = h('i', 'pt-chispa');
      c.style.top = `${al(6, 94).toFixed(1)}%`;
      root.insertBefore(c, sello);
      const dx = (i % 2 ? 1 : -1) * al(26, 120);
      const dy = al(-34, 70);
      anim(
        c,
        [
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
          { opacity: 1, transform: `translate3d(${(dx * 0.72).toFixed(1)}px, ${(dy * 0.5 - 10).toFixed(1)}px, 0) scale(0.85)`, offset: 0.45 },
          { opacity: 0, transform: `translate3d(${dx.toFixed(1)}px, ${(dy + 46).toFixed(1)}px, 0) scale(0.3)` },
        ],
        { duration: al(360, 640), delay: al(0, 60), easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)' },
      );
    }
  };

  /** Polvo del portazo: dos bocanadas a ras de suelo y la que cae del dintel. */
  const polvo = () => {
    for (const lado of [-1, 1]) {
      const p = h('i', 'pt-polvo');
      root.insertBefore(p, sello);
      anim(
        p,
        [
          { opacity: 0, transform: `translate3d(${lado * 18}%, 10%, 0) scale(0.4)` },
          { opacity: 0.6, transform: `translate3d(${lado * 44}%, -6%, 0) scale(0.95)`, offset: 0.3 },
          { opacity: 0, transform: `translate3d(${lado * 78}%, -26%, 0) scale(1.45)` },
        ],
        { duration: 760, easing: 'cubic-bezier(0.1, 0.6, 0.3, 1)' },
      );
    }
    const alto = h('i', 'pt-polvo pt-polvo-alto');
    root.insertBefore(alto, sello);
    anim(
      alto,
      [
        { opacity: 0, transform: 'translate3d(0, -40%, 0) scale(0.7, 0.5)' },
        { opacity: 0.5, transform: 'translate3d(0, 0, 0) scale(0.9, 0.9)', offset: 0.3 },
        { opacity: 0, transform: 'translate3d(0, 55%, 0) scale(1.1, 1.3)' },
      ],
      { duration: 820, easing: 'ease-out' },
    );
  };

  /** Motas de polvo que flotan en la luz al abrirse (bajo las hojas). */
  const motas = (n) => {
    for (let i = 0; i < n; i++) {
      const m = h('i', 'pt-mota');
      m.style.left = `${al(34, 66).toFixed(1)}%`;
      m.style.top = `${al(22, 82).toFixed(1)}%`;
      root.insertBefore(m, izq);
      const dx = al(-36, 36);
      const dy = -al(40, 110);
      const s = al(0.6, 1.5).toFixed(2);
      anim(
        m,
        [
          { opacity: 0, transform: `translate3d(0, 0, 0) scale(${s})` },
          { opacity: 0.95, offset: 0.3 },
          { opacity: 0, transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${s})` },
        ],
        { duration: al(620, 900), delay: al(120, 420), easing: 'ease-out' },
      );
    }
  };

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
    // 1) Las hojas entran de los lados, cogiendo carrerilla, y cierran de golpe.
    // El portazo (y todo lo que viene detrás) se mide desde que las hojas se
    // juntan de verdad, no desde el clic: si el primer fotograma tarda (hay que
    // pintar las hojas), la página no se cambia con el portón aún entreabierto
    const golpe = 'cubic-bezier(0.5, 0, 0.9, 0.42)';
    const entra = anim(izq, [{ transform: 'translate3d(-101%, 0, 0)' }, { transform: 'translate3d(0, 0, 0)' }], { duration: T.cierra, easing: golpe });
    anim(der, [{ transform: 'translate3d(101%, 0, 0)' }, { transform: 'translate3d(0, 0, 0)' }], { duration: T.cierra, easing: golpe });
    const suena = once(() => sonar('portonCierra'));
    entra.ready.then(suena, suena);
    const portazo = once(() => !ended && fases());
    entra.finished.then(portazo, () => {});
    later(T.cierra + 450, portazo); // por si el navegador no avisa (pestaña en segundo plano)

    const fases = () => {
      // Un toque o una tecla lo saltan (pasado el portazo, para que no lo salte el propio clic de entrada)
      root.addEventListener('pointerdown', () => end(true));
      window.addEventListener('keydown', onKey, true);

      // Portazo: la sacudida (con un pelín de aumento, para no enseñar los bordes),
      // chispas en el canto, polvo, y la página se cambia por debajo
      anim(
        root,
        [
          { transform: 'scale(1) translate3d(0, 0, 0)' },
          { transform: 'scale(1.016) translate3d(0, 6px, 0)', offset: 0.16 },
          { transform: 'scale(1.011) translate3d(0, -3px, 0)', offset: 0.42 },
          { transform: 'scale(1.005) translate3d(0, 2px, 0)', offset: 0.7 },
          { transform: 'scale(1) translate3d(0, 0, 0)' },
        ],
        { duration: 300, easing: 'ease-out', fill: 'none' },
      );
      chispas(14);
      polvo();
      cerrar();

      // 2) El sello con tu insignia: cae sobre el canto, la corona dentada se
      // enrosca, los pasadores se echan, los rayos de tu liga giran detrás…
      anim(
        sello,
        [
          { opacity: 0, transform: `${centro} scale(0.5)` },
          { opacity: 1, transform: `${centro} scale(1.1)`, offset: 0.55 },
          { opacity: 1, transform: `${centro} scale(0.98)`, offset: 0.8 },
          { opacity: 1, transform: `${centro} scale(1)` },
        ],
        { duration: 400, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
      );
      anim(corona, [{ transform: 'rotate(-150deg)' }, { transform: 'rotate(7deg)', offset: 0.78 }, { transform: 'rotate(0deg)' }], { duration: 560, easing: 'cubic-bezier(0.2, 0.8, 0.25, 1)' });
      const echar = { duration: 190, delay: 230, easing: 'cubic-bezier(0.3, 1.5, 0.5, 1)' };
      anim(pasI, [{ transform: 'translateX(50%)' }, { transform: 'translateX(0)' }], echar);
      anim(pasD, [{ transform: 'translateX(-50%)' }, { transform: 'translateX(0)' }], echar);
      anim(rayos, [{ opacity: 0 }, { opacity: 0.85 }], { duration: 480, delay: 140, easing: 'ease-out' });
      anim(rayos, [{ transform: 'rotate(0deg) scale(0.8)' }, { transform: 'rotate(34deg) scale(1)' }], { duration: T.sello + T.abre, easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)' });
      // …el destello cruza la insignia y la placa sube a su sitio
      anim(destello, [{ transform: 'translateX(-130%) skewX(-18deg)' }, { transform: 'translateX(130%) skewX(-18deg)' }], { duration: 500, delay: 230, easing: 'ease-in-out' });
      anim(rotulo, [{ opacity: 0, transform: 'translate(-50%, 16px) scale(0.94)' }, { opacity: 1, transform: 'translate(-50%, -2px) scale(1.01)', offset: 0.75 }, { opacity: 1, transform: 'translate(-50%, 0) scale(1)' }], { duration: 340, delay: 170, easing: 'ease-out' });

      later(T.sello - T.cerrojo, cerrojo);
      later(T.sello, descorrer);
    };

    const cerrojo = () => {
      // 3) El cerrojo: la corona gira y los pasadores se recogen tras el sello
      sonar('portonCerrojo');
      anim(corona, [{ transform: 'rotate(0deg)' }, { transform: 'rotate(96deg)', offset: 0.82 }, { transform: 'rotate(90deg)' }], { duration: T.cerrojo, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' });
      const recoger = { duration: 150, delay: 70, easing: 'cubic-bezier(0.6, 0, 0.9, 0.5)' };
      anim(pasI, [{ transform: 'translateX(0)' }, { transform: 'translateX(50%)' }], recoger);
      anim(pasD, [{ transform: 'translateX(0)' }, { transform: 'translateX(-50%)' }], recoger);
      anim(sello, [{ transform: `${centro} scale(1)` }, { transform: `${centro} scale(0.965)`, offset: 0.55 }, { transform: `${centro} scale(1)` }], { duration: T.cerrojo, easing: 'ease-in-out' });
    };

    const descorrer = () => {
      // 4) Se descorre: dos ondas salen del sello, la rendija se enciende…
      abrir();
      sonar('portonAbre');
      anim(aro, [{ opacity: 0.9, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(2.5)' }], { duration: 600, easing: 'ease-out' });
      anim(aro2, [{ opacity: 0, transform: 'scale(1)' }, { opacity: 0.7, transform: 'scale(1.1)', offset: 0.08 }, { opacity: 0, transform: 'scale(3.1)' }], { duration: 720, delay: 130, easing: 'ease-out' });
      anim(rendija, [{ opacity: 0, transform: 'translateX(-50%) scaleX(0.2)' }, { opacity: 1, transform: 'translateX(-50%) scaleX(1)', offset: 0.32 }, { opacity: 0, transform: 'translateX(-50%) scaleX(14)' }], { duration: T.abre * 0.6, easing: 'ease-in' });
      // …la luz y sus haces asoman por detrás, con motas de polvo flotando…
      anim(luz, [{ opacity: 0 }, { opacity: 1, offset: 0.28 }, { opacity: 0 }], { duration: T.abre + T.fin, easing: 'ease-out' });
      anim(haces, [{ opacity: 0, transform: 'rotate(-7deg) scale(0.9)' }, { opacity: 0.9, offset: 0.3 }, { opacity: 0, transform: 'rotate(9deg) scale(1.22)' }], { duration: T.abre + T.fin, easing: 'ease-out' });
      motas(9);
      // …y las hojas ceden un dedo y giran hacia dentro sobre sus goznes, a contraluz
      const giro = (sentido) => [
        { transform: 'perspective(1500px) rotateY(0deg)', easing: 'cubic-bezier(0.3, 0, 0.4, 1)' },
        { transform: `perspective(1500px) rotateY(${sentido * 4}deg)`, offset: 0.2, easing: 'cubic-bezier(0.55, 0, 0.2, 1)' },
        { transform: `perspective(1500px) rotateY(${sentido * 93}deg)` },
      ];
      anim(izq, giro(1), { duration: T.abre });
      anim(der, giro(-1), { duration: T.abre });
      for (const hj of [izq, der]) anim(hj.querySelector('.pt-sombra'), [{ opacity: 0 }, { opacity: 0.25, offset: 0.2 }, { opacity: 1 }], { duration: T.abre, easing: 'ease-in' });
      anim(sello, [{ opacity: 1, transform: `${centro} scale(1)` }, { opacity: 0, transform: `${centro} scale(1.5)` }], { duration: 420, delay: 70, easing: 'ease-in' });
      anim(rotulo, [{ opacity: 1, transform: 'translate(-50%, 0) scale(1)' }, { opacity: 0, transform: 'translate(-50%, 10px) scale(0.97)' }], { duration: 240, easing: 'ease-in' });
      later(T.abre + T.fin, () => end(false));
    };
  });
}

/** Salta el portón en curso (si lo hay): p. ej. al empezar una partida. */
export function saltarPorton() {
  activo?.saltar();
}
