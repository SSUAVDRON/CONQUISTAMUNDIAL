// Un IndexedDB de mentira para las pruebas: un almacén en memoria con lo justo
// (y con la regla que importa: tras commit() ya no se puede pedir nada más).
export function ponIdb() {
  const rows = new Map();
  let bien = true;
  globalThis.indexedDB = {
    open() {
      const req = {};
      queueMicrotask(() => {
        const db = { objectStoreNames: { contains: () => true }, close() {} };
        db.transaction = (_, modo) => {
          const tx = {};
          let cerrada = false;
          let esperan = 0;
          const acaba = () => !esperan && setTimeout(() => esperan || tx.oncomplete?.(), 0);
          const pide = (fn) => {
            if (cerrada) throw new Error('la transacción ya se ha cerrado');
            const r = {};
            esperan++;
            queueMicrotask(() => {
              esperan--;
              r.result = fn();
              r.onsuccess?.({ target: r });
              acaba();
            });
            return r;
          };
          tx.commit = () => (cerrada = true);
          const escribe = (fn) => {
            if (modo !== 'readwrite') throw new Error('solo lectura');
            return pide(fn);
          };
          tx.objectStore = () => ({
            put: (v) => (bien ? escribe(() => rows.set(v.id, structuredClone(v))) : (() => { throw new Error('sin sitio'); })()),
            delete: (k) => escribe(() => rows.delete(k)),
            clear: () => escribe(() => rows.clear()),
            get: (k) => pide(() => structuredClone(rows.get(k))),
            getAllKeys: () => pide(() => [...rows.keys()]),
          });
          acaba();
          return tx;
        };
        req.result = db;
        req.onsuccess?.();
      });
      return req;
    },
  };
  return { rows, llena: () => (bien = false), quita: () => delete globalThis.indexedDB };
}
