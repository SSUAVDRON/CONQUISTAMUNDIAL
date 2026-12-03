// Escribe api/economia.json desde el catálogo del cliente (src/catalogo.js y
// src/tienda.js): lo máximo que da cada reclamación, el precio de cada cosa
// de la tienda, los objetos que existen, cada cuánto se recarga el cofre de
// suministros y de dónde salen las ofertas del día. Así api/progreso.php comprueba con los mismos números que el
// juego. Lo comprueba tests/economia-json.test.js y lo rehace también
// herramientas/versionar.js.
//
//   node herramientas/economia.js          → reescribe api/economia.json
//   node herramientas/economia.js --check  → falla si no está al día
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COFRES, LIMITES_RECLAMO } from '../src/catalogo.js';
import { objetosConocidos, preciosTienda, reglasTienda } from '../src/tienda.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const RUTA_ECONOMIA = join(ROOT, 'api', 'economia.json');

const hash = (texto) => createHash('sha256').update(texto).digest('hex').slice(0, 10);

/** Lo que tiene que haber en api/economia.json (con su huella). */
export function economia() {
  const datos = {
    limites: { ...LIMITES_RECLAMO },
    precios: preciosTienda(),
    objetos: [...new Set(objetosConocidos())],
    cofres: { suministros: { cadaMs: COFRES.suministros.cadaMs } },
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
