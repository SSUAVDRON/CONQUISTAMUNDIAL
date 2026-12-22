// Un cajón de IndexedDB: una base de datos con un solo almacén. Todo con try/catch y sin promesas rechazadas: en un
// marco aislado, en modo privado o sin sitio, simplemente no se guarda (y el
// juego sigue igual). Lo que hay dentro no sale de este navegador.

function abre(db, almacen) {
  return new Promise((resolve) => {
    try {
      const idb = globalThis.indexedDB;
      if (!idb) return resolve(null);
      const req = idb.open(db, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(almacen)) req.result.createObjectStore(almacen, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * El cajón `almacen` de la base `db`: una función (modo, fn) que abre una
 * transacción ('readonly' o 'readwrite') y llama a fn(almacén, da). La promesa
 * se cumple con lo último que se pasó a `da`, o con null si algo falla.
 *
 * Se abre y se cierra cada vez; con `sigueAbierto`, solo la primera: así lo que
 * se guarda al cerrarse la página sale en el momento (abrirla tarda más de lo
 * que a la página le queda).
 */
export function cajon(db, almacen, { sigueAbierto = false } = {}) {
  let puesta = null;
  const dame = () => {
    if (!sigueAbierto) return abre(db, almacen);
    puesta ??= abre(db, almacen).then((abierta) => {
      const olvida = () => (puesta = null);
      if (!abierta) olvida();
      else {
        abierta.onclose = olvida;
        abierta.onversionchange = () => (abierta.close(), olvida());
      }
      return abierta;
    });
    return puesta;
  };
  return (modo, fn) =>
    dame().then(
      (abierta) =>
        new Promise((resolve) => {
          if (!abierta) return resolve(null);
          let out = null;
          const acaba = (v) => {
            try {
              if (!sigueAbierto) abierta.close();
            } catch {
              // ya cerrada
            }
            resolve(v);
          };
          try {
            const tx = abierta.transaction(almacen, modo);
            tx.oncomplete = () => acaba(out);
            tx.onerror = () => acaba(null);
            tx.onabort = () => acaba(null);
            fn(tx.objectStore(almacen), (v) => (out = v));
            // (sin esperar a que el navegador vea que no hay más que pedir: la página puede estar yéndose)
            if (modo === 'readwrite') tx.commit?.();
          } catch {
            puesta = null; // (la conexión puede haberse cerrado: la próxima vez, otra)
            acaba(null);
          }
        }),
    );
}
