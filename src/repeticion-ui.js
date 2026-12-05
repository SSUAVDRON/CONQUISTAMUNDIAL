// Reproductor de la repetición del mapa y «compartir como vídeo» (documento de
// gameplay, 07: «repeticiones»). Lo usan la pantalla final (fin.js), con la
// grabación recién hecha, y la ficha de una partida del historial (home.js),
// con la guardada (repeticion-guardada.js).
//
// El vídeo se hace en el propio navegador (lienzo + MediaRecorder): no se sube
// a ningún sitio; se comparte con la hoja de compartir del sistema o se
// descarga. Donde no se puede grabar vídeo, se comparte una imagen.
import { drawSnap, mmss } from './resumen.js';
import { formatPercent } from './format.js';
import { rodar, teclasGrupo } from './movimiento.js';
import { mapLabel } from './config.js';

const SPEEDS = [[1, '×1'], [2, '×2'], [4, '×4']];
/** Fotos por segundo de la repetición a ×1. */
const FPS = 3;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/** La muestra (tu territorio y tu puesto) más cercana al segundo `t`. */
function sampleAt(rec, t) {
  const list = rec.samples || [];
  let near = null;
  for (const s of list) if (!near || Math.abs(s.t - t) < Math.abs(near.t - t)) near = s;
  return near;
}

/** «Tú: 12,3 % · 4.º», «Tú: eliminado» o ''. */
export function youText(rec, t) {
  const s = sampleAt(rec, t);
  if (!s) return '';
  return s.me[3] > 0 ? `Tú: ${formatPercent(s.me[0])}${s.me[4] ? ` · ${s.me[4]}.º` : ''}` : 'Tú: eliminado';
}

/**
 * Reproductor sobre unos elementos ya puestos en la página:
 * { host, canvas, play, bar, marks, speed, time, data }.
 */
export class Reproductor {
  constructor(els) {
    this.els = els;
    this.rec = null;
    this.meId = 0;
    this.palette = null;
    this.speed = 1;
    this.frame = 0;
    this.playing = false;
    els.play.addEventListener('click', () => (this.playing ? this.pause() : this.play()));
    els.bar.addEventListener('input', () => {
      this.pause();
      this.frame = Number(els.bar.value);
      this.draw();
    });
    els.speed.replaceChildren(
      ...SPEEDS.map(([v, label]) => {
        const b = el('button', '', label);
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(v === this.speed));
        b.addEventListener('click', () => {
          this.speed = v;
          for (const x of els.speed.children) x.setAttribute('aria-checked', String(x === b));
          rodar(els.speed);
        });
        return b;
      }),
    );
    teclasGrupo(els.speed);
  }

  /**
   * Carga una grabación (la de resumen.js o una guardada); queda en la última
   * foto. Se queda con las fotos que hay en ese momento: si la partida sigue
   * de fondo (te has rendido y el mundo continúa), la grabadora añade más y
   * hasta las espacia, y la repetición que se está viendo no debe moverse.
   */
  load(source, meId) {
    this.pause();
    const e = this.els;
    this.rec = null;
    this.meId = meId;
    e.marks.replaceChildren();
    if (!source || !source.snaps || !source.snaps.length) return;
    const palette = source.palette();
    const rec = (this.rec = { sw: source.sw, sh: source.sh, snaps: source.snaps.slice(), samples: source.samples || [], moments: source.moments || [], palette: () => palette });
    e.canvas.width = rec.sw;
    e.canvas.height = rec.sh;
    e.canvas.style.aspectRatio = `${rec.sw} / ${rec.sh}`;
    if (e.host) e.host.style.setProperty('--ar', (rec.sw / rec.sh).toFixed(4));
    this.palette = palette;
    this.frame = rec.snaps.length - 1;
    e.bar.max = String(rec.snaps.length - 1);
    e.bar.value = String(this.frame);
    // Los momentos clave, marcados sobre la barra
    const total = rec.snaps[rec.snaps.length - 1].t || 1;
    e.marks.replaceChildren(
      ...rec.moments.slice(0, 40).map((m) => {
        const i = el('i', m.tone || '');
        i.style.left = `${(Math.max(0, Math.min(1, m.t / total)) * 100).toFixed(2)}%`;
        return i;
      }),
    );
  }

  /** ¿Hay algo que reproducir (al menos dos fotos)? */
  get ready() {
    return !!this.rec && this.rec.snaps.length > 1;
  }

  draw() {
    const rec = this.rec;
    if (!rec) return;
    const e = this.els;
    const snap = rec.snaps[Math.max(0, Math.min(rec.snaps.length - 1, this.frame))];
    drawSnap(e.canvas.getContext('2d'), rec, snap, this.palette, this.meId);
    const total = rec.snaps[rec.snaps.length - 1].t;
    e.time.textContent = `${mmss(snap.t)} / ${mmss(total)}`;
    e.bar.value = String(this.frame);
    e.bar.style.setProperty('--p', `${rec.snaps.length > 1 ? (this.frame / (rec.snaps.length - 1)) * 100 : 100}%`);
    e.data.textContent = youText(rec, snap.t);
  }

  /** Se coloca (en pausa) en la foto más cercana al segundo `t`. */
  seekTime(t) {
    const rec = this.rec;
    if (!this.ready) return false;
    let k = 0;
    for (let i = 1; i < rec.snaps.length; i++) if (Math.abs(rec.snaps[i].t - t) < Math.abs(rec.snaps[k].t - t)) k = i;
    this.pause();
    this.frame = k;
    return true;
  }

  play() {
    const rec = this.rec;
    if (!this.ready) return;
    if (this.frame >= rec.snaps.length - 1) this.frame = 0;
    this.playing = true;
    this.els.play.textContent = '❚❚';
    this.els.play.setAttribute('aria-label', 'Pausa');
    let last = performance.now();
    let acc = 0;
    const step = (now) => {
      if (!this.playing) return;
      acc += ((now - last) / 1000) * FPS * this.speed;
      last = now;
      if (acc >= 1) {
        this.frame = Math.min(rec.snaps.length - 1, this.frame + Math.floor(acc));
        acc %= 1;
        this.draw();
        if (this.frame >= rec.snaps.length - 1) {
          this.pause();
          return;
        }
      }
      this._raf = requestAnimationFrame(step);
    };
    this.draw();
    this._raf = requestAnimationFrame(step);
  }

  pause() {
    this.playing = false;
    cancelAnimationFrame(this._raf || 0);
    const b = this.els.play;
    if (b) {
      b.textContent = '▶';
      b.setAttribute('aria-label', 'Reproducir');
    }
  }
}

const VIDEO_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.8" y="3.8" width="8.6" height="8.4" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10.4 7 14.2 4.8v6.4L10.4 9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';

/** Botón «Vídeo» de un reproductor (lo lleva `VideoBoton`). */
export function videoButton() {
  const b = el('button', 'btn-sec repe-video');
  b.type = 'button';
  b.innerHTML = `${VIDEO_ICON}<span class="rv-txt"></span>`;
  return b;
}

/**
 * Un reproductor entero (para la ficha del historial): devuelve
 * { root, player, video } con el mismo aspecto que el de la pantalla final.
 */
export function crearReproductor() {
  const root = el('div', 'repe-suelto');
  const canvas = el('canvas', 'repe-lienzo');
  canvas.setAttribute('aria-label', 'Repetición del mapa');
  const time = el('span', 'repe-tiempo', '0:00');
  const data = el('span', 'repe-dato');
  const frame = el('div', 'repe-marco');
  frame.append(canvas, time, data);
  const play = el('button', 'btn-sec repe-play', '▶');
  play.type = 'button';
  play.setAttribute('aria-label', 'Reproducir');
  const bar = el('input', 'repe-barra');
  bar.type = 'range';
  bar.min = '0';
  bar.max = '0';
  bar.value = '0';
  bar.setAttribute('aria-label', 'Momento de la partida');
  const marks = el('div', 'repe-marcas');
  marks.setAttribute('aria-hidden', 'true');
  const track = el('div', 'repe-pista');
  track.append(bar, marks);
  const speed = el('span', 'segmentos repe-vel');
  speed.setAttribute('role', 'radiogroup');
  speed.setAttribute('aria-label', 'Velocidad');
  const video = videoButton();
  const controls = el('div', 'repe-controles');
  controls.append(play, track, speed, video);
  root.append(frame, controls);
  const player = new Reproductor({ host: root, canvas, play, bar, marks, speed, time, data });
  return { root, player, video };
}

// ------------------------------------------------------------------ vídeo

const VIDEO_TYPES = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

/** El formato de vídeo que este navegador sabe grabar ('' si ninguno): mejor mp4, que se comparte en todas partes. */
export function videoType() {
  try {
    const MR = globalThis.MediaRecorder;
    if (!MR || typeof MR.isTypeSupported !== 'function' || typeof HTMLCanvasElement === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return '';
    return VIDEO_TYPES.find((t) => MR.isTypeSupported(t)) || '';
  } catch {
    return '';
  }
}

/** Milisegundos por foto para que el vídeo dure unos 9 s (entre 60 y 160 ms cada una). */
export function videoStepMs(snaps) {
  return Math.max(60, Math.min(160, Math.round(9000 / Math.max(1, snaps))));
}

const RESULT_NAMES = { victoria: 'Victoria', 'victoria en alianza': 'Victoria en alianza', derrota: 'Derrota', abandonada: 'Abandonada', interrumpida: 'Interrumpida' };

/**
 * Lienzo del vídeo: cabecera (Trinchera, mapa y resultado), el mapa y un pie
 * con el tiempo, tu territorio y una barra de avance. `paint(k)` dibuja la
 * foto k. Lados pares, que es lo que piden los codificadores.
 */
export function videoCanvas(rec, meId, info = {}) {
  const W = 640;
  const HEAD = 56;
  const FOOT = 46;
  const mapH = Math.round((W * rec.sh) / rec.sw / 2) * 2;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = HEAD + mapH + FOOT;
  const ctx = canvas.getContext('2d');
  const small = document.createElement('canvas');
  small.width = rec.sw;
  small.height = rec.sh;
  const sctx = small.getContext('2d');
  const palette = rec.palette();
  const total = rec.snaps[rec.snaps.length - 1].t || 1;
  const sub = [info.mapaNombre || (info.mapa ? mapLabel(info.mapa) : ''), RESULT_NAMES[info.resultado] || ''].filter(Boolean).join(' · ');
  const font = (px, w = 700) => `${w} ${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  const paint = (k) => {
    const snap = rec.snaps[Math.max(0, Math.min(rec.snaps.length - 1, k))];
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Cabecera
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f2c14e';
    ctx.font = font(22, 800);
    ctx.fillText('TRINCHERA', 18, HEAD / 2 + 1);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#d9e2f2';
    ctx.font = font(15, 600);
    ctx.fillText(sub, W - 18, HEAD / 2 + 1, W - 200);
    // Mapa
    drawSnap(sctx, rec, snap, palette, meId);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, HEAD, W, mapH);
    // Pie
    const y = HEAD + mapH;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(0, y, W, 4);
    ctx.fillStyle = '#f2c14e';
    ctx.fillRect(0, y, Math.round(W * Math.max(0, Math.min(1, snap.t / total))), 4);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#d9e2f2';
    ctx.font = font(16, 700);
    ctx.fillText(`${mmss(snap.t)} / ${mmss(total)}`, 18, y + 4 + (FOOT - 4) / 2);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f6d98a';
    ctx.fillText(youText(rec, snap.t), W - 18, y + 4 + (FOOT - 4) / 2, W - 200);
  };
  return { canvas, paint };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Graba la repetición como vídeo. Tarda lo que dura (unos 10 s): `onProgress`
 * recibe de 0 a 1. Con `signal.aborted`, se deja a medias y devuelve null.
 * Devuelve { blob, ext } o null si el navegador no puede.
 */
export async function recordVideo(rec, meId, info, { onProgress, signal } = {}) {
  const type = videoType();
  if (!type || !rec || rec.snaps.length < 2) return null;
  const { canvas, paint } = videoCanvas(rec, meId, info);
  paint(0);
  let stream = null;
  try {
    stream = canvas.captureStream(30);
    const mr = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 2500000 });
    const chunks = [];
    mr.ondataavailable = (e) => {
      if (e.data && e.data.size) chunks.push(e.data);
    };
    const stopped = new Promise((resolve, reject) => {
      mr.onstop = resolve;
      mr.onerror = () => reject(new Error('grabación'));
    });
    mr.start(250);
    const n = rec.snaps.length;
    const step = videoStepMs(n);
    await wait(350);
    for (let k = 0; k < n && !(signal && signal.aborted); k++) {
      paint(k);
      onProgress?.((k + 1) / n);
      await wait(step);
    }
    // La última foto se queda un momento
    if (!(signal && signal.aborted)) await wait(1100);
    if (mr.state !== 'inactive') mr.stop();
    await stopped;
    if (signal && signal.aborted) return null;
    const mime = type.split(';')[0];
    const blob = new Blob(chunks, { type: mime });
    return blob.size > 1000 ? { blob, ext: mime === 'video/mp4' ? 'mp4' : 'webm' } : null;
  } catch {
    return null;
  } finally {
    try {
      for (const t of stream ? stream.getTracks() : []) t.stop();
    } catch {
      // ya parada
    }
  }
}

/** La última foto como imagen PNG (donde no se puede grabar vídeo). */
export function replayImage(rec, meId, info) {
  return new Promise((resolve) => {
    try {
      const { canvas, paint } = videoCanvas(rec, meId, info);
      paint(rec.snaps.length - 1);
      canvas.toBlob((blob) => resolve(blob ? { blob, ext: 'png' } : null), 'image/png');
    } catch {
      resolve(null);
    }
  });
}

/** Comparte el archivo con la hoja del sistema; si no se puede, lo descarga. Devuelve 'compartido', 'descargado' o 'cancelado'. */
export async function shareFile(file, text) {
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Trinchera', text });
      return 'compartido';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'cancelado';
    // sin permiso (o sin gesto): se descarga
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'descargado';
}

/**
 * ¿Hay forma de entregar el archivo? En la web, siempre (compartir o
 * descargar). Dentro del visor de Claude las descargas no hacen nada: allí
 * solo vale si el sistema deja compartir archivos; si no, no se ofrece.
 */
export function canDeliverFiles() {
  if (typeof window === 'undefined') return false;
  if (!(window.claude && typeof window.claude.use === 'function')) return true;
  try {
    return !!(navigator.canShare && navigator.canShare({ files: [new File(['x'], 'trinchera.mp4', { type: 'video/mp4' })] }));
  } catch {
    return false;
  }
}

/**
 * Lleva el botón «Vídeo» de un reproductor. Son dos pulsaciones: la primera
 * crea el vídeo (se ve el avance; otra pulsación lo cancela) y la segunda lo
 * comparte o lo descarga (el navegador solo deja compartir justo después de
 * una pulsación, y crear el vídeo tarda más que eso).
 * `get()` → { rec, meId, info, text } de lo que se está viendo, o null.
 */
export class VideoBoton {
  constructor(button, get) {
    this.b = button;
    this.get = get;
    this.state = 'nada';
    this.file = null;
    this.abort = null;
    this.video = !!videoType();
    button.addEventListener('click', () => this._click());
    this.reset();
  }

  _label(text, title) {
    const t = this.b.querySelector('.rv-txt') || this.b;
    t.textContent = text;
    this.b.title = title || '';
    this.b.setAttribute('aria-label', title || text);
  }

  /** Otra partida (o se cierra): se olvida el vídeo hecho y se corta el que esté a medias. */
  reset() {
    if (this.abort) this.abort.aborted = true;
    this.abort = null;
    this.file = null;
    this.state = 'nada';
    this.b.hidden = !canDeliverFiles();
    this.b.classList.remove('listo', 'grabando');
    this.b.style.removeProperty('--p');
    this._label(this.video ? 'Vídeo' : 'Imagen', this.video ? 'Crear un vídeo de la repetición para compartirlo' : 'Compartir una imagen del mapa final');
  }

  async _click() {
    if (this.state === 'grabando') return this.reset();
    const d = this.get();
    if (!d || !d.rec || d.rec.snaps.length < 2) return;
    if (this.state === 'listo' && this.file) {
      const how = await shareFile(this.file, d.text || '');
      if (how === 'descargado') {
        this._label('Descargado', 'Vídeo descargado');
        clearTimeout(this._t);
        this._t = setTimeout(() => this.state === 'listo' && this._ready(), 1800);
      }
      return;
    }
    if (!this.video) {
      const img = await replayImage(d.rec, d.meId, d.info);
      if (img) await shareFile(new File([img.blob], 'trinchera-partida.png', { type: 'image/png' }), d.text || '');
      return;
    }
    const abort = (this.abort = { aborted: false });
    this.state = 'grabando';
    this.b.classList.add('grabando');
    this._label('Creando… 0 %', 'Creando el vídeo (pulsa para cancelar)');
    const out = await recordVideo(d.rec, d.meId, d.info, {
      signal: abort,
      onProgress: (p) => {
        if (abort.aborted) return;
        this.b.style.setProperty('--p', `${Math.round(p * 100)}%`);
        this._label(`Creando… ${Math.round(p * 100)} %`, 'Creando el vídeo (pulsa para cancelar)');
      },
    });
    if (abort.aborted) return;
    this.abort = null;
    this.b.classList.remove('grabando');
    this.b.style.removeProperty('--p');
    if (!out) {
      this.state = 'nada';
      this._label('No se pudo', 'Este navegador no ha podido crear el vídeo');
      clearTimeout(this._t);
      this._t = setTimeout(() => this.state === 'nada' && this.reset(), 2200);
      return;
    }
    this.file = new File([out.blob], `trinchera-repeticion.${out.ext}`, { type: out.blob.type });
    this._ready();
  }

  _ready() {
    this.state = 'listo';
    this.b.classList.add('listo');
    let share = false;
    try {
      share = !!(navigator.canShare && navigator.canShare({ files: [this.file] }));
    } catch {
      share = false;
    }
    this._label(share ? 'Compartir vídeo' : 'Descargar vídeo', share ? 'Compartir el vídeo de la repetición' : 'Descargar el vídeo de la repetición');
  }
}
