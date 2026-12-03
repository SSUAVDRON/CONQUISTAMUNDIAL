// Estandartes pintados y lo que solo sale en cofres (dic-2026): cada
// estandarte tiene su escena, cada escena se pinta sobre un lienzo de mentira
// sin números rotos y cerrando sus save(); lo «solo en cofres» no se vende,
// sí puede salir en un cofre y el servidor lo acepta al reclamarlo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BANNER_SCENES, BH, BW, paintBanner } from '../src/arte-estandartes.js';
import { BANNERS, defaultProfile, isUnlocked, itemKey, unlockText } from '../src/profile.js';
import { catalogoCofres, catalogoTienda, cofresTexto, poolCofres, soloCofre } from '../src/tienda.js';
import { contenidoCofre } from '../src/economia.js';
import { COFRES } from '../src/catalogo.js';
import { estClass, estId } from '../src/estandartes.js';

globalThis.localStorage = undefined;

/** Lienzo de mentira: cualquier método vale, comprueba números y save/restore. */
function fakeCtx() {
  let depth = 0;
  let llamadas = 0;
  const finito = (name, args) => {
    for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), `${name}(${args.join(', ')}) con un número no finito`);
  };
  const degradado = (name, args) => {
    finito(name, args);
    return { addColorStop: (o) => assert.ok(o >= 0 && o <= 1, `parada fuera de 0-1: ${o}`) };
  };
  const base = {
    canvas: { width: BW, height: BH },
    save: () => depth++,
    restore: () => {
      depth--;
      assert.ok(depth >= 0, 'restore() sin su save()');
    },
    createLinearGradient: (...a) => degradado('createLinearGradient', a),
    createRadialGradient: (...a) => degradado('createRadialGradient', a),
    createPattern: () => ({}),
    measureText: (t) => ({ width: String(t).length * 8 }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(0, w * h * 4)), width: w, height: h }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
  };
  const ctx = new Proxy(base, {
    get(t, k) {
      if (k === 'depth') return depth;
      if (k === 'llamadas') return llamadas;
      if (k in t) {
        const v = t[k];
        if (typeof v === 'function') return (...a) => (llamadas++, v(...a));
        return v;
      }
      if (typeof k === 'string' && /^[a-z]/.test(k)) {
        return (...a) => {
          llamadas++;
          finito(k, a);
        };
      }
      return undefined;
    },
    set(t, k, v) {
      if (typeof v === 'number') assert.ok(Number.isFinite(v), `${String(k)} = ${v}`);
      t[k] = v;
      return true;
    },
  });
  return ctx;
}

test('estandartes: cada uno tiene su escena pintada y no sobra ninguna', () => {
  const ids = BANNERS.map((b) => b.id);
  assert.equal(new Set(ids).size, ids.length, 'ids repetidos');
  assert.deepEqual([...ids].sort(), [...BANNER_SCENES].sort());
  assert.ok(ids.length >= 28);
});

test('estandartes: cada escena se pinta sin números rotos y cierra sus save()', () => {
  for (const id of BANNER_SCENES) {
    const g = fakeCtx();
    paintBanner(g, id);
    assert.equal(g.depth, 0, `${id}: save() sin restore()`);
    assert.ok(g.llamadas > 50, `${id}: escena casi vacía (${g.llamadas} llamadas)`);
  }
  // Un id desconocido (de otra versión) pinta el de serie, no falla
  const g = fakeCtx();
  paintBanner(g, 'no-existe');
  assert.equal(g.depth, 0);
});

test('estandartes: el id desconocido usa el de serie y estClass funciona sin DOM', () => {
  assert.equal(estId('no-existe'), 'noche');
  assert.equal(estId(undefined), 'noche');
  assert.equal(estId('dragon'), 'dragon');
  assert.equal(estClass('fenix'), 'est-fenix');
  assert.equal(estClass('cruzada'), 'est-noche');
});

test('estandartes: todas las rarezas, de común a legendario, y precios por rareza', () => {
  const rarezas = new Set(BANNERS.map((b) => b.rarity));
  for (const r of ['comun', 'poco', 'raro', 'epico', 'legendario']) assert.ok(rarezas.has(r), `falta un estandarte ${r}`);
  for (const e of catalogoTienda().filter((x) => x.cat === 'estandarte')) assert.ok(e.precio > 0, `${e.key} sin precio`);
});

test('solo en cofres: no se vende, sí sale en los cofres, y se desbloquea al salir', () => {
  const cofre = catalogoCofres();
  assert.ok(cofre.length >= 5, 'pocos objetos de cofre');
  const venta = new Set(catalogoTienda().map((e) => e.key));
  const pool = new Set(poolCofres().map((e) => e.key));
  for (const e of cofre) {
    assert.ok(soloCofre(e.item));
    assert.ok(!venta.has(e.key), `${e.key} no debería venderse`);
    assert.ok(pool.has(e.key), `${e.key} no puede salir en ningún cofre`);
    assert.ok(e.rareza !== 'comun', `${e.key}: los cofres no dan comunes`);
    assert.match(unlockText(e.item), /cofres/);
  }
  const p = defaultProfile();
  const [dragon] = cofre.filter((e) => e.key === 'estandarte:dragon');
  assert.ok(dragon, 'el dragón sale en cofres');
  assert.equal(isUnlocked(p, dragon.item), false);
  p.comprados[itemKey(dragon.item)] = 1;
  assert.equal(isUnlocked(p, dragon.item), true);
});

test('solo en cofres: cada rareza que da un cofre tiene objetos, y alguno solo de cofre llega a salir', () => {
  for (const def of Object.values(COFRES)) {
    for (const [r, x] of Object.entries(def.probabilidades)) {
      if (x > 0) assert.ok(poolCofres().some((e) => e.rareza === r), `${def.nombre}: no hay nada ${r}`);
    }
  }
  const soloCofreKeys = new Set(catalogoCofres().map((e) => e.key));
  const p = defaultProfile();
  let visto = false;
  for (let i = 0; i < 600 && !visto; i++) {
    const c = contenidoCofre(p, 'temporada', `prueba:${i}`);
    if (c.objeto && soloCofreKeys.has(c.objeto)) visto = true;
  }
  assert.ok(visto, 'en 600 cofres de temporada no salió nada exclusivo');
});

test('solo en cofres: el texto dice en qué cofres sale', () => {
  assert.equal(cofresTexto('raro'), 'cualquier cofre');
  const leg = cofresTexto('legendario');
  assert.match(leg, /comandante/);
  assert.match(leg, /temporada/);
  assert.match(leg, / y /);
});

test('solo en cofres: el servidor los conoce (economia.json) pero no les pone precio', () => {
  const eco = JSON.parse(readFileSync(new URL('../api/economia.json', import.meta.url), 'utf8'));
  for (const e of catalogoCofres()) {
    assert.ok(eco.objetos.includes(e.key), `${e.key} falta en economia.json (no se podría reclamar)`);
    assert.ok(!Object.hasOwn(eco.precios, e.key), `${e.key} no debe tener precio en el servidor`);
  }
});
