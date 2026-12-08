// El oro de trenes, mercantes y pesqueros: lo que anuncia el mapa y lo que
// enseña la barra de arriba tienen que cuadrar con lo que entra (doc-2.18).
//  · Los «+oro» del mapa: cada pago, su rótulo con su cifra. Solo se suman los
//    que llegan a la vez al mismo sitio. Antes un rótulo absorbía todo lo que
//    llegara cerca mientras siguiera vivo (y cada pago lo alargaba): con varias
//    fábricas no se apagaba nunca y su cifra crecía sin parar.
//  · El «+X/s» de la barra: el oro pasivo más lo que traen trenes, mercantes y
//    pesqueros (media del último medio minuto). Antes, solo el pasivo.
//  · La moneda de un tren solo suena si el oro es tuyo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Fx } from '../src/fx.js';
import { UI } from '../src/ui.js';

const lee = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');

/** Los rótulos de oro sin lienzo: solo la lista y sus guiones. */
function rotulos() {
  const fx = { scripts: [] };
  const pon = (x, y, oro, opt) => Fx.prototype.goldLabel.call(fx, x, y, oro, opt);
  const pasa = (dt) => {
    fx.scripts = fx.scripts.filter((s) => s.update(dt));
  };
  return { fx, pon, pasa, lista: () => fx._golds || [] };
}

test('cada pago, su rótulo: la cifra del mapa es lo que paga un tren, no una suma que crece', () => {
  const { pon, pasa, lista } = rotulos();
  // Una estación que cobra un tren cada segundo durante dos minutos
  let mayor = 0;
  let vivos = 0;
  for (let s = 0; s < 120; s++) {
    pon(100, 50, 7000, { merge: 8 });
    for (const g of lista()) mayor = Math.max(mayor, g.gold);
    vivos = Math.max(vivos, lista().length);
    for (let k = 0; k < 10; k++) pasa(0.1);
  }
  assert.equal(mayor, 7000, 'ningún rótulo acumula pagos de otros momentos');
  assert.ok(vivos <= 2, `un rótulo por pago, y el anterior ya se va (${vivos} a la vez)`);
  for (let k = 0; k < 20; k++) pasa(0.1);
  assert.equal(lista().length, 0, 'se apagan');
});

test('dos pagos a la vez en el mismo sitio se dicen juntos («+7k ×2»); en otro sitio o más tarde, rótulo aparte', () => {
  const { pon, pasa, lista } = rotulos();
  pon(100, 50, 7000, { merge: 8 });
  assert.equal(lista()[0].text, '+7k');
  pon(101, 50, 7000, { merge: 8 });
  assert.equal(lista().length, 1);
  assert.equal(lista()[0].text, '+7k ×2', 'el mismo importe: lo que paga cada uno y cuántos');
  assert.equal(lista()[0].gold, 14000);
  // Otro importe (un pesquero en el mismo puerto): la suma, sin «×»
  pon(100, 51, 9600, { merge: 8 });
  assert.equal(lista()[0].text, '+23.6k');
  // Lejos: otro rótulo
  pon(160, 50, 7000, { merge: 8 });
  assert.equal(lista().length, 2);
  // Más tarde en el mismo sitio: otro rótulo, y el primero no cambia ni dura más
  for (let k = 0; k < 8; k++) pasa(0.1);
  const edad = lista()[0].age;
  pon(100, 50, 7000, { merge: 8 });
  assert.equal(lista().length, 3);
  assert.equal(lista()[0].gold, 23600);
  assert.equal(lista()[0].age, edad, 'un pago nuevo no alarga un rótulo viejo');
  assert.equal(lista()[2].text, '+7k');
});

test('como mucho ocho rótulos de oro a la vez: lo que no cabe no se pinta', () => {
  const { pon, lista } = rotulos();
  for (let i = 0; i < 30; i++) pon(i * 100, 0, 5000, { merge: 8 });
  assert.equal(lista().length, 8);
  assert.ok(lista().every((g) => g.gold === 5000), 'sin sumarse a rótulos lejanos');
});

/** La barra de arriba sin pantalla: solo las muestras de la economía. */
function barra() {
  const ui = { _ecoSnaps: [] };
  const game = { ticks: 0 };
  const human = { income: { base: 0, tax: 0, bonus: 0, workers: 0, trade: 0, fishing: 0, conquest: 0, loot: 0, gifts: 0 }, spent: { buildings: 0, research: 0 }, stats: { trainGold: 0 } };
  const segundo = (fn) => {
    game.ticks += 10;
    fn?.(human);
    UI.prototype._sampleEconomy.call(ui, game, human);
  };
  return { ui, game, human, segundo, ritmo: () => UI.prototype._eventRate.call(ui), porMinuto: () => UI.prototype._rates.call(ui) };
}

test('el «+X/s» de la barra cuenta trenes, mercantes y pesqueros (media de 30 s)', () => {
  const { segundo, ritmo, porMinuto } = barra();
  assert.deepEqual(ritmo(), { train: 0, merchant: 0, fishing: 0, total: 0 }, 'sin muestras, nada');
  // Un minuto: cada segundo, 1.000 de base; cada 2 s un tren de 7.000; cada 10 s un mercante de 30.000; cada 15 s un pesquero de 9.000
  segundo();
  for (let s = 1; s <= 60; s++) {
    segundo((h) => {
      h.income.base += 1000;
      if (s % 2 === 0) {
        h.income.trade += 7000;
        h.stats.trainGold += 7000;
      }
      if (s % 10 === 0) h.income.trade += 30000;
      if (s % 15 === 0) h.income.fishing += 9000;
    });
  }
  const r = ritmo();
  assert.equal(r.train, 3500, 'trenes: 7.000 cada 2 s');
  assert.equal(r.merchant, 3000, 'mercantes: 30.000 cada 10 s (lo de income.trade que no es de trenes)');
  assert.equal(r.fishing, 600, 'pesqueros: 9.000 cada 15 s');
  assert.equal(r.total, 7100);
  // El panel de Economía (por minuto) los separa igual, y el total no cuenta los trenes dos veces
  const m = porMinuto().income;
  assert.ok(Math.abs(m.train - 3500 * 60) < 1e-6 && Math.abs(m.merchant - 3000 * 60) < 1e-6 && !('trade' in m));
  const total = Object.values(m).reduce((x, y) => x + y, 0);
  assert.ok(Math.abs(total - (1000 + 7100) * 60) < 1e-6, `total por minuto: ${total}`);
  // Si dejan de llegar, a los 30 s la cifra vuelve a cero
  for (let s = 0; s < 31; s++) segundo((h) => { h.income.base += 1000; });
  assert.equal(ritmo().total, 0);
});

test('recién llegado el primer tren, el ritmo no se dispara (se reparte en al menos 10 s)', () => {
  const { segundo, ritmo } = barra();
  segundo();
  segundo((h) => {
    h.income.trade += 8000;
    h.stats.trainGold += 8000;
  });
  assert.equal(ritmo().train, 800);
});

test('la barra, el sonido y el mapa: el ritmo suma los viajes, la moneda solo si cobras tú y el mercante se anuncia', () => {
  const ui = lee('src/ui.js');
  assert.ok(ui.includes("txt('pj-oro-ritmo', playing ? `+${formatNumber(human.goldPerTick() * perSecond + ev.total)}/s` : '');"), 'pasivo + trenes, mercantes y pesqueros');
  assert.ok(ui.includes("['Trenes', inc.train]") && ui.includes("['Mercantes', inc.merchant]"), 'el panel de Economía los separa');
  const sonido = lee('src/sonido.js');
  assert.ok(sonido.includes("e.kind === 'train' && human && e.owner === human.id) at('coin'"), 'la moneda, solo con oro tuyo');
  assert.ok(!sonido.includes('e.other === human.id'), 'no por el tren de otro que para en tu estación');
  const render = lee('src/render.js');
  assert.ok(render.includes("if (e.kind === 'fish' || e.kind === 'trade') {"), 'el oro de un mercante sale en su puerto, como el de un pesquero');
});
