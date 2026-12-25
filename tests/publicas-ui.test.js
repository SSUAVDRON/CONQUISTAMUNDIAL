// La tarjeta de la partida pública de la portada (src/publicas-ui.js): pulsar
// en cualquier parte te apunta y, si ya estás dentro, te quita (sin botón
// «Salir»); y al estar dentro se enciende sin repintar nada en cada fotograma.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PublicasUI, TAP_GUARD_MS, tapAction, textoGente, textoRed } from '../src/publicas-ui.js';

test('pulsar la tarjeta: entra si se puede, sale si estás dentro, y un doble toque no deshace', () => {
  assert.equal(tapAction({ joined: false, canJoin: true }), 'entrar');
  assert.equal(tapAction({ joined: true, canJoin: false }), 'salir');
  assert.equal(tapAction({ joined: true, canJoin: true }), 'salir', 'dentro, siempre sale');
  assert.equal(tapAction({ joined: false, canJoin: false }), null, 'cerrada o sin red: nada');
  assert.equal(tapAction({ joined: true, sinceLast: TAP_GUARD_MS - 1 }), null, 'el segundo toque de un doble toque');
  assert.equal(tapAction({ joined: false, canJoin: true, sinceLast: TAP_GUARD_MS - 1 }), null);
  assert.equal(tapAction({ joined: true, sinceLast: TAP_GUARD_MS }), 'salir');
  assert.ok(TAP_GUARD_MS >= 300 && TAP_GUARD_MS <= 700, 'cubre un doble toque sin hacerse notar');
});

test('la tarjeta no parece vacía: sin nadie dentro (o sin saberlo) dice cuántos caben, no «0/16»', () => {
  assert.equal(textoGente({ n: 3, plazas: 16 }), '3/16');
  assert.equal(textoGente({ n: 0, plazas: 16 }), 'Hasta 16 jugadores');
  assert.equal(textoGente({ n: 0, plazas: 16, dentro: true }), '0/16', 'dentro, la cifra de tu sala');
  assert.equal(textoGente({ n: 3, plazas: 16, sinRed: true }), 'Sin conexión');
  assert.equal(textoGente({ n: 3, plazas: 16, sinRed: true, dentro: true }), '3/16');
});

test('«N en línea» solo cuando dice algo: con la conexión sin usar o cuatro gatos, «En directo»', () => {
  assert.equal(textoRed(null), 'En directo');
  assert.equal(textoRed(1), 'En directo');
  assert.equal(textoRed(4), 'En directo');
  assert.equal(textoRed(5), '5 en línea');
});

/** La tarjeta con una caja de mentira: solo lo que usa al pulsarla. */
function tarjeta() {
  const hechos = [];
  let alPulsar = null;
  const box = {
    querySelector: () => null,
    addEventListener: (ev, fn) => {
      if (ev === 'click') alPulsar = fn;
    },
  };
  const ui = new PublicasUI(box, { onJoin: (id) => hechos.push(`entrar:${id}`), onLeave: () => hechos.push('salir') });
  ui.lobby = { id: 'p1', startsAt: Date.now() + 40000 };
  const pulsa = (en = null) => alPulsar({ target: { closest: () => en } });
  return { ui, hechos, pulsa };
}

test('la tarjeta entera alterna: un toque te apunta y otro te quita', () => {
  const { ui, hechos } = tarjeta();
  ui._tap(1000);
  assert.deepEqual(hechos, ['entrar:p1']);
  ui.joined = { lobby: ui.lobby, estado: 'dentro' }; // (lo que hace setRoom al entrar)
  ui._tap(1000 + TAP_GUARD_MS - 50);
  assert.deepEqual(hechos, ['entrar:p1'], 'doble toque: sigues dentro');
  ui._tap(1000 + TAP_GUARD_MS + 50);
  assert.deepEqual(hechos, ['entrar:p1', 'salir']);
  ui.joined = null;
  ui._tap(1000 + 3 * TAP_GUARD_MS);
  assert.deepEqual(hechos, ['entrar:p1', 'salir', 'entrar:p1'], 'y se puede volver a entrar');
});

test('también se sale mientras se entra en la sala o en la cuenta atrás', () => {
  for (const estado of ['entrando', 'dentro', 'cuenta']) {
    const { ui, hechos } = tarjeta();
    ui.joined = { lobby: ui.lobby, estado };
    ui._tap(5000);
    assert.deepEqual(hechos, ['salir'], estado);
  }
});

test('sin haber conectado (o si falló), pulsar entra: la conexión se hace entonces', () => {
  for (const net of ['reposo', 'connecting', null]) {
    const { ui, hechos } = tarjeta();
    ui.net = net;
    ui._tap(1000);
    assert.deepEqual(hechos, ['entrar:p1'], String(net));
  }
});

test('mientras se conecta ya cuenta como dentro: otro toque lo deja', () => {
  const { ui, hechos } = tarjeta();
  ui.render = () => {};
  ui.setRoom(null, ui.lobby, { estado: 'conectando' });
  assert.equal(ui.joined?.estado, 'conectando');
  ui._tap(5000);
  assert.deepEqual(hechos, ['salir']);
  ui.setRoom(null, null);
  assert.equal(ui.joined, null);
});

test('con la partida ya empezando, pulsar no hace nada (si no estás dentro)', () => {
  const cerrada = tarjeta();
  cerrada.ui.lobby = { id: 'p2', startsAt: Date.now() + 500 };
  cerrada.ui._tap(1000);
  assert.deepEqual(cerrada.hechos, []);
});

test('lo que se pulsa dentro de un botón lo atiende el botón, no la tarjeta', () => {
  const { hechos, pulsa } = tarjeta();
  pulsa({}); // el clic viene de un <button>
  assert.deepEqual(hechos, []);
  pulsa(null);
  assert.deepEqual(hechos, ['entrar:p1']);
});

// --- El brillo de «Estás dentro» ---------------------------------------------
const css = readFileSync(new URL('../css/estilo.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const regla = (sel) => {
  const i = css.indexOf(`\n${sel} {`);
  assert.ok(i >= 0, `falta la regla «${sel}»`);
  return css.slice(i, css.indexOf('}', i));
};

test('ya no hay botón «Salir» a la vista: la tarjeta lo dice y el botón queda para el teclado', () => {
  assert.equal(/\.pub-salir\b/.test(css), false);
  const ui = readFileSync(new URL('../src/publicas-ui.js', import.meta.url), 'utf8');
  assert.equal(/pub-salir/.test(ui), false);
  assert.match(ui, /para salir/, 'la pista de que pulsando sales');
  assert.match(regla('.pub-unirse'), /clip:\s*rect\(0 0 0 0\)/, 'el botón del teclado no se ve');
  assert.match(css, /\.publicas\.se-puede, \.publicas\.dentro \{ cursor: pointer; \}/);
});

test('dentro, la tarjeta se enciende con capas que solo cambian de opacidad o de sitio', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<span class="pub-reflejo" aria-hidden="true"><\/span>/);
  // Fuera de la partida no existe (ni pinta ni ocupa memoria gráfica)
  assert.match(regla('.pub-reflejo'), /display:\s*none/);
  assert.match(regla('.publicas.dentro .pub-reflejo'), /display:\s*block/);
  // El marco late con opacidad y el reflejo cruza con una transformación
  assert.match(regla('.pub-reflejo::after'), /box-shadow:\s*inset[^;]+;[\s\S]*animation:\s*pubLate/);
  assert.match(regla('.pub-reflejo::before'), /animation:\s*pubBarrido/);
  for (const [nombre, cuerpo] of [...css.matchAll(/@keyframes\s+(pubLate|pubBarrido|pubEnciende)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)].map((m) => [m[1], m[2]])) {
    const props = [...cuerpo.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
    assert.ok(props.length && props.every((p) => p === 'opacity' || p === 'transform'), `${nombre} solo anima opacidad o transformación (${props})`);
  }
  // El halo del reloj ya no anima su sombra (se repintaba en cada fotograma)
  assert.equal(/@keyframes\s+pubDentro\b/.test(css), false);
  assert.match(regla('.publicas.dentro .pub-reloj'), /animation:\s*none/);
  assert.match(regla('.publicas.dentro .pub-reloj::after'), /animation:\s*pubLate/);
});
