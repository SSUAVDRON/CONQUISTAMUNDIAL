// Escribe api/economia.json desde el catálogo del cliente (src/catalogo.js y
// src/tienda.js): lo máximo que da cada reclamación, el precio de cada cosa
// de la tienda, los objetos que existen, lo que da cada nivel, cada gesta y
// cada paso de la temporada, los cofres (cuánto dan como mucho, qué rarezas
// sacan, de dónde sale cada uno y cada cuánto se recarga el de suministros),
// lo que puede salir en un cofre y de dónde salen las ofertas del día. Así
// api/progreso.php comprueba con los mismos números que el juego. Lo comprueba tests/economia-json.test.js y lo rehace también
// herramientas/versionar.js.
//
//   node herramientas/economia.js          → reescribe api/economia.json
//   node herramientas/economia.js --check  → falla si no está al día
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COFRES, COFRE_SEMANAL, COMPENSACION_REPETIDO, LIMITES_RECLAMO, MIGRACION_OBJETOS, NIVEL_MAX, TEMPORADA, monedasGesta, premioNivel, premioTemporada } from '../src/catalogo.js';
import { ACHIEVEMENTS } from '../src/profile.js';
import { objetosConocidos, poolCofres, preciosTienda, reglasTienda } from '../src/tienda.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const RUTA_ECONOMIA = join(ROOT, 'api', 'economia.json');

const hash = (texto) => createHash('sha256').update(texto).digest('hex').slice(0, 10);

const serie = (desde, hasta) => Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i);

/**
 * Cada cofre para el servidor: lo más que da (sus monedas y, si el objeto
 * sale repetido, la compensación de la rareza más alta que saca), las
 * rarezas que puede sacar y, el de suministros, cada cuánto se llena.
 */
function cofres() {
  const out = {};
  for (const [tipo, c] of Object.entries(COFRES)) {
    const rarezas = Object.keys(c.probabilidades).filter((r) => c.probabilidades[r] > 0);
    out[tipo] = { max: c.monedas[1] + (c.probObjeto > 0 ? Math.max(0, ...rarezas.map((r) => COMPENSACION_REPETIDO[r] || 0)) : 0), rarezas };
    if (c.cadaMs) out[tipo].cadaMs = c.cadaMs;
  }
  return out;
}

/** De qué premio sale cada cofre: el nivel (o el paso de la temporada) → su tipo. */
function origenCofres() {
  const con = (lista, premio) => Object.fromEntries(lista.map((n) => [n, premio(n).cofre]).filter(([, c]) => c));
  return { nivel: con(serie(2, NIVEL_MAX), premioNivel), temporada: con(serie(1, TEMPORADA.pasos), premioTemporada), 'semanal-bonus': COFRE_SEMANAL };
}

/**
 * Lo que cabe traer de un dispositivo al crear la cuenta: el valor de los
 * objetos y lo que vale cada uno de los que no se venden (solo salen en
 * cofres): como el más caro de su rareza.
 */
function traer(precios) {
  const pool = poolCofres();
  const caro = {};
  for (const e of pool) caro[e.rareza] = Math.max(caro[e.rareza] || 0, precios[e.key] || 0);
  const tope = Math.max(...Object.values(caro));
  return { objetos: MIGRACION_OBJETOS, valor: Object.fromEntries(pool.filter((e) => !precios[e.key]).map((e) => [e.key, caro[e.rareza] || tope])) };
}

/** Lo que tiene que haber en api/economia.json (con su huella). */
export function economia() {
  const datos = {
    limites: { ...LIMITES_RECLAMO },
    precios: preciosTienda(),
    objetos: [...new Set(objetosConocidos())],
    // Lo que da cada premio que se reclama una sola vez
    premios: {
      nivel: Object.fromEntries(serie(2, NIVEL_MAX).map((n) => [n, premioNivel(n).monedas])),
      gesta: Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, monedasGesta(a)])),
      temporada: serie(1, TEMPORADA.pasos).map((k) => premioTemporada(k).monedas),
    },
    temporada: { inicio: TEMPORADA.inicio, dias: TEMPORADA.dias },
    cofres: cofres(),
    origenCofres: origenCofres(),
    // Lo que puede salir en un cofre, con su rareza
    pool: Object.fromEntries(poolCofres().map((e) => [e.key, e.rareza])),
    traer: traer(preciosTienda()),
    // Las ofertas del día (el servidor elige lo mismo que src/tienda.js)
    tienda: { desfaseMs: reglasTienda().desfaseMs, ofertas: reglasTienda().ofertas },
  };
  return { version: hash(JSON.stringify(datos)), ...datos };
}

/** api/economia.json tal como está (`actual`, '' si no existe) y como debería estar (`nuevo`). */
export async function economiaJson() {
  let actual = '';
  try {
    actual = await readFile(RUTA_ECONOMIA, 'utf8');
  } catch {
    /* todavía no existe */
  }
  return { actual, nuevo: `${JSON.stringify(economia(), null, 2)}\n` };
}

/**
 * Lo pone al día (o, con `check`, solo lo comprueba). Devuelve false si con
 * `check` no estaba al día.
 */
export async function sincronizarEconomia(check = false) {
  const { actual, nuevo } = await economiaJson();
  if (check) {
    if (actual !== nuevo) {
      console.error('api/economia.json no está al día: node herramientas/economia.js');
      return false;
    }
    console.log('api/economia.json al día');
  } else if (actual !== nuevo) {
    await writeFile(RUTA_ECONOMIA, nuevo);
    console.log('api/economia.json actualizado');
  } else console.log('api/economia.json ya estaba al día');
  return true;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (!(await sincronizarEconomia(process.argv.includes('--check')))) process.exit(1);
}
