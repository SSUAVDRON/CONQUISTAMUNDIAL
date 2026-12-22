// El almacenamiento del navegador (localStorage), o null si no se puede usar.
//
// Con las cookies bloqueadas, en una ventana dentro de otra web o por una
// política de empresa, solo NOMBRAR `localStorage` lanza SecurityError. Puesto
// como valor por defecto de un parámetro, ese fallo no lo recogía nadie y el
// juego no arrancaba. Quien lo necesite lo pide aquí y cuenta con que sea null.

export function almacen() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}
