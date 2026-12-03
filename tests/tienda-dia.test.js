// La tienda del día (src/tienda.js, tiendaDelDia): cambia cada día a la misma
// hora, no repite nada, las ofertas tienen su descuento y se compran una vez,
// lo que no está hoy no se vende, y el servidor (api/progreso.php) elige
// exactamente las mismas ofertas con el mismo precio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COFRES_VENTA, TIENDA_DIA } from '../src/catalogo.js';
import { defaultProfile, isUnlocked } from '../src/profile.js';
import { saldo } from '../src/cartera.js';
import { comprar, cofresPendientes, ofertaComprada, precioClave } from '../src/economia.js';
import { catalogoTienda, diaTienda, inicioDiaTienda, objetoPorClave, ofertaDe, precioDe, rebaja, reglasTienda, semillaTienda, tiendaDelDia, ventaHoy } from '../src/tienda.js';
import { economia } from '../herramientas/economia.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const H = 3600000;
const DIA = 24 * H;
const T0 = Date.UTC(2026, 11, 3, 12, 0, 0);
const HOY = diaTienda(T0);

const conMonedas = (n) => {
  const p = defaultProfile();
  p.stats.monedasGanadas = n;
  p.monedas = n;
  return p;
};

test('el día cambia a la misma hora para todos (23:00 UTC) y dura 24 h', () => {
  const ini = inicioDiaTienda(HOY);
  assert.equal(new Date(ini).getUTCHours(), 24 - TIENDA_DIA.desfaseMs / H);
  assert.equal(diaTienda(ini), HOY);
  assert.equal(diaTienda(ini - 1), HOY - 1);
  assert.equal(diaTienda(ini + DIA - 1), HOY);
  assert.equal(tiendaDelDia(HOY).fin - tiendaDelDia(HOY).inicio, DIA);
});

test('cada día: 3 ofertas y 6 objetos a su precio, sin repetir, de la rareza de su hueco', () => {
  const cat = new Map(catalogoTienda().map((e) => [e.key, e]));
  const R = reglasTienda();
  for (let d = HOY; d < HOY + 120; d++) {
    const t = tiendaDelDia(d);
    assert.equal(t.ofertas.length, TIENDA_DIA.ofertas.length, `día ${d}`);
    assert.equal(t.enVenta.length, TIENDA_DIA.enVenta.length, `día ${d}`);
    const todo = [...t.ofertas.map((o) => o.objeto), ...t.enVenta];
    assert.equal(new Set(todo).size, todo.length, `día ${d}: nada repetido`);
    for (const o of t.ofertas) {
      assert.ok(R.ofertas[o.slot].lista.includes(o.objeto));
      assert.ok(TIENDA_DIA.ofertas[o.slot].descuentos.includes(o.descuento));
      assert.equal(o.precio, rebaja(o.base, o.descuento));
      assert.ok(o.precio > 0 && o.precio < o.base && o.precio % 10 === 0, `${o.objeto}: ${o.base} → ${o.precio}`);
      assert.equal(o.key, `oferta:${d}:${o.slot}`);
      assert.deepEqual(ofertaDe(o.key), o);
    }
    // La oferta de cofre es un cofre; las demás, objetos
    assert.ok(t.ofertas[2].objeto.startsWith('cofre:'));
    assert.equal(t.ofertas[2].base, COFRES_VENTA[t.ofertas[2].objeto.slice(6)]);
    t.enVenta.forEach((k, i) => assert.ok(TIENDA_DIA.enVenta[i].includes(cat.get(k).rareza), `${k} en el hueco ${i}`));
  }
  // Cambia de un día a otro y, en un mes, sale casi todo
  assert.notDeepEqual(tiendaDelDia(HOY).enVenta, tiendaDelDia(HOY + 1).enVenta);
  const visto = new Set();
  for (let d = HOY; d < HOY + 30; d++) for (const k of tiendaDelDia(d).enVenta) visto.add(k);
  assert.ok(visto.size >= catalogoTienda().length * 0.8, `en 30 días han salido ${visto.size} de ${catalogoTienda().length}`);
});

test('rebaja: entera, a la decena, y la semilla es de 32 bits', () => {
  assert.equal(rebaja(1500, 35), 980);
  assert.equal(rebaja(300, 30), 210);
  assert.equal(rebaja(450, 25), 340);
  for (const x of ['', 'tienda:1:o0', 'tienda:20790:v5']) {
    const h = semillaTienda(x);
    assert.ok(Number.isInteger(h) && h >= 0 && h < 2 ** 32);
  }
  assert.equal(semillaTienda('tienda:1:o0'), semillaTienda('tienda:1:o0'));
  assert.notEqual(semillaTienda('tienda:1:o0'), semillaTienda('tienda:1:o1'));
});

test('ventaHoy y precioClave: lo de hoy a su precio (o con su descuento), lo demás no se vende', () => {
  const hoy = tiendaDelDia(HOY);
  const k = hoy.enVenta[0];
  assert.deepEqual(ventaHoy(k, T0), { key: k, precio: precioDe(objetoPorClave(k)) });
  assert.equal(precioClave(k, T0), precioDe(objetoPorClave(k)));
  const o = hoy.ofertas[0];
  assert.equal(ventaHoy(o.objeto, T0).key, o.key);
  assert.equal(precioClave(o.objeto, T0), o.precio);
  assert.equal(precioClave(o.key, T0), o.precio);
  assert.equal(precioClave(o.key, T0 + DIA), 0, 'la oferta de ayer ya no vale');
  const fuera = catalogoTienda().find((e) => !hoy.enVenta.includes(e.key) && !hoy.ofertas.some((x) => x.objeto === e.key));
  assert.equal(ventaHoy(fuera.key, T0), null);
  assert.equal(precioClave(fuera.key, T0), 0);
  // Los cofres y los impulsos, siempre
  assert.equal(precioClave('cofre:campana', T0), COFRES_VENTA.campana);
  assert.ok(precioClave('impulso:xp2_1h', T0) > 0);
});

test('comprar: lo de hoy sí, lo que no está hoy no; cada oferta una sola vez y solo su día', async () => {
  const hoy = tiendaDelDia(HOY);
  const p = conMonedas(20000);
  const fuera = catalogoTienda().find((e) => !hoy.enVenta.includes(e.key) && !hoy.ofertas.some((x) => x.objeto === e.key));
  const no = await comprar(p, fuera.key, T0);
  assert.equal(no.ok, false);
  assert.match(no.motivo, /Hoy no está en la tienda/);
  // A su precio
  const k = hoy.enVenta.find((x) => !isUnlocked(p, objetoPorClave(x)));
  const r = await comprar(p, k, T0);
  assert.equal(r.ok, true, r.motivo);
  assert.equal(saldo(p), 20000 - precioDe(objetoPorClave(k)));
  // La oferta de un objeto: con su descuento, una vez
  const o = hoy.ofertas[0];
  const antes = saldo(p);
  const ro = await comprar(p, o.key, T0);
  assert.equal(ro.ok, true, ro.motivo);
  assert.equal(saldo(p), antes - o.precio);
  assert.ok(isUnlocked(p, objetoPorClave(o.objeto)));
  assert.ok(ofertaComprada(p, o.key));
  assert.equal((await comprar(p, o.key, T0)).ok, false);
  // La de cofre: da un cofre para abrir, y tampoco se repite
  const oc = hoy.ofertas[2];
  const n = cofresPendientes(p).length;
  assert.equal((await comprar(p, oc.key, T0)).ok, true);
  assert.equal(cofresPendientes(p).length, n + 1);
  assert.equal(cofresPendientes(p).at(-1).tipo, oc.objeto.slice(6));
  const otra = await comprar(p, oc.key, T0 + 1000);
  assert.equal(otra.ok, false);
  assert.match(otra.motivo, /Ya has comprado esta oferta/);
  // La oferta de ayer, no
  const q = conMonedas(20000);
  const ayer = await comprar(q, tiendaDelDia(HOY - 1).ofertas[1].key, T0);
  assert.equal(ayer.ok, false);
  assert.match(ayer.motivo, /ha terminado/);
  // Un objeto que hoy está de oferta se compra con la oferta (y su precio)
  const r2 = await comprar(q, hoy.ofertas[1].objeto, T0);
  assert.equal(r2.ok, true, r2.motivo);
  assert.equal(saldo(q), 20000 - hoy.ofertas[1].precio);
  assert.ok(ofertaComprada(q, hoy.ofertas[1].key));
});

test('economia.json lleva las reglas de las ofertas', () => {
  const e = economia();
  assert.equal(e.tienda.desfaseMs, TIENDA_DIA.desfaseMs);
  assert.deepEqual(e.tienda.ofertas, reglasTienda().ofertas);
  for (const o of e.tienda.ofertas) for (const k of o.lista) assert.ok(e.precios[k] > 0, k);
});

const hayPhp = spawnSync('php', ['-v']).status === 0;

test('el servidor elige las mismas ofertas con el mismo precio (400 días)', { skip: !hayPhp && 'sin PHP' }, () => {
  // Las funciones de api/progreso.php, sin arrancar la API
  const codigo = `
    $src = file_get_contents(${JSON.stringify(join(ROOT, 'api', 'progreso.php'))});
    $ini = strpos($src, 'function tienda_de(');
    $fin = strpos($src, '/** Límite de uso por cuenta');
    eval(substr($src, $ini, $fin - $ini));
    $d = json_decode(file_get_contents(${JSON.stringify(join(ROOT, 'api', 'economia.json'))}), true);
    $eco = ['precios' => array_map('intval', $d['precios']), 'tienda' => tienda_de($d['tienda'])];
    for ($dia = ${HOY - 100}; $dia < ${HOY + 300}; $dia++) foreach (ofertas_del_dia($eco, $dia) as $s => [$o, $p]) echo "$dia $s $o $p\\n";
  `;
  const r = spawnSync('php', ['-r', codigo], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const js = [];
  for (let d = HOY - 100; d < HOY + 300; d++) for (const o of tiendaDelDia(d).ofertas) js.push(`${d} ${o.slot} ${o.objeto} ${o.precio}`);
  assert.equal(r.stdout.trim(), js.join('\n'));
});
