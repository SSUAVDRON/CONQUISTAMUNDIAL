// La descarga del archivo de un mapa, sin esperas eternas. La usan la página
// (mapas-carga.js) y el trabajador en segundo plano (taller-fondo.js).

/** Lo más que se espera sin que llegue NADA (una descarga lenta pero viva sigue hasta acabar). */
export const SILENCIO_MS = 12000;

/** Fallo al bajar un mapa, con su motivo: 'lento' (no contesta), 'version' (ese archivo ya no está) o 'red'. */
export class FalloMapa extends Error {
  constructor(motivo, id, causa = '') {
    super(`mapa ${id}: ${causa || motivo}`);
    this.motivo = motivo;
  }
}

/** Baja el JSON de un mapa. Si pasan `silencio` ms sin recibir nada, se corta (`fetch` esperaría para siempre). */
export async function bajar(id, url, silencio = SILENCIO_MS) {
  const corte = new AbortController();
  let reloj;
  let callada = false;
  const oido = () => {
    clearTimeout(reloj);
    reloj = setTimeout(() => {
      callada = true;
      corte.abort();
    }, silencio);
  };
  oido();
  try {
    const res = await fetch(url, { signal: corte.signal });
    // (tras publicar una versión, a una pestaña antigua puede faltarle su archivo: reintentar no sirve)
    if (!res.ok) throw new FalloMapa(res.status === 404 || res.status === 410 ? 'version' : 'red', id, `HTTP ${res.status}`);
    if (!res.body?.getReader) return await res.json();
    const lector = res.body.getReader();
    const texto = new TextDecoder();
    let json = '';
    for (;;) {
      oido();
      const { done, value } = await lector.read();
      if (done) break;
      json += texto.decode(value, { stream: true });
    }
    return JSON.parse(json + texto.decode());
  } catch (err) {
    if (callada) throw new FalloMapa('lento', id, `silencio ${silencio} ms`);
    throw err instanceof FalloMapa ? err : new FalloMapa('red', id, String(err?.message || err));
  } finally {
    clearTimeout(reloj);
  }
}
