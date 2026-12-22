// Ratón, táctil y teclado. Arrastrar = mover el mapa (con inercia al
// soltar); rueda/pellizco = zoom (la rueda, suave); clic sin arrastrar =
// acción sobre la casilla.

const DRAG_THRESHOLD = 6;
// Con el dedo, más margen: el dedo tiembla y muchos toques se volvían arrastres
const DRAG_THRESHOLD_TOUCH = 10;
const LONG_PRESS_MS = 500;
const HOLD_REPEAT_MS = 500; // clic mantenido sobre un objetivo: otra orden cada 0,5 s (F4)
const FLING_WINDOW_MS = 90; // la velocidad al soltar se mide con los últimos movimientos
/** Píxeles por unidad de `deltaY` según `deltaMode` (píxeles, líneas, páginas). */
const WHEEL_UNIT = [1, 16, 400];
/**
 * Pellizco en el panel táctil: el navegador lo manda como rueda con Ctrl y
 * pasos de 1 a 10 (una rueda de verdad con Ctrl da 100 o más). Con la misma
 * cuenta que la rueda, un pellizco entero apenas acercaba un 18 %.
 */
const PINCH_MAX_STEP = 50;
const PINCH_GAIN = 8;

export class Input {
  constructor(canvas, camera, handlers) {
    this.canvas = canvas;
    this.camera = camera;
    this.h = handlers;
    this.pointers = new Map();
    this.dragging = false;
    this.pinchDist = 0;
    this.keys = new Set();
    /** Entrada bloqueada (parte de guerra en pantalla): ni teclas ni desplazamiento. */
    this.locked = false;

    canvas.addEventListener('pointerdown', (e) => this._down(e));
    canvas.addEventListener('pointermove', (e) => this._move(e));
    canvas.addEventListener('pointerup', (e) => this._up(e));
    canvas.addEventListener('pointercancel', (e) => this._up(e, true));
    canvas.addEventListener('pointerleave', () => this.h.onHover?.(-1, -1));
    canvas.addEventListener('wheel', (e) => this._wheel(e), { passive: false });
    // Safari (Mac) avisa del pellizco en el panel táctil con sus propios gestos;
    // en el iPhone también, pero ahí ya lo llevan los dedos (_move)
    canvas.addEventListener('gesturestart', (e) => this._gesture(e, true));
    canvas.addEventListener('gesturechange', (e) => this._gesture(e));
    canvas.addEventListener('gestureend', (e) => e.preventDefault());
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this._key(e, true));
    window.addEventListener('keyup', (e) => this._key(e, false));
    // Al cambiar de ventana o de pestaña con una tecla o el dedo puestos, el
    // «soltar» no llega nunca: el mapa se quedaba deslizándose solo, o el
    // siguiente toque se tomaba por un pellizco
    window.addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.reset();
    });
    // La posición del lienzo solo cambia al girar o redimensionar: leerla en
    // cada movimiento del dedo obligaba al navegador a recalcular la página
    window.addEventListener('resize', () => {
      this._rect = null;
    });
  }

  /** Suelta todo lo que estuviera pulsado (teclas, dedos, clic mantenido) sin dar ninguna orden. */
  reset() {
    this.keys.clear();
    clearTimeout(this.longPressTimer);
    this._stopHold();
    this.pointers.clear();
    this.dragging = false;
    this.pinchMid = null;
    this.trail = null;
  }

  _pos(e) {
    const r = (this._rect ??= this.canvas.getBoundingClientRect());
    // En coordenadas de la cámara: si el lienzo se ve estirado (en el móvil,
    // con la barra del navegador, 100vh no es el alto visible), el toque
    // sigue cayendo donde se ve
    const kx = r.width > 0 ? this.camera.viewW / r.width : 1;
    const ky = r.height > 0 ? this.camera.viewH / r.height : 1;
    return [(e.clientX - r.left) * kx, (e.clientY - r.top) * ky];
  }

  _down(e) {
    // Al empezar un gesto se vuelve a leer dónde está el lienzo (la barra del
    // navegador del móvil aparece y desaparece sin que siempre llegue un resize)
    if (this.pointers.size === 0) this._rect = null;
    const [x, y] = this._pos(e);
    // (el puntero puede haberse ido ya: sin la captura el gesto sigue valiendo)
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* puntero que ya no existe */
    }
    const touch = e.pointerType !== 'mouse';
    this.pointers.set(e.pointerId, { x, y, sx: x, sy: y, button: e.button, shift: e.shiftKey, touch });
    if (this.pointers.size === 1) {
      this.dragging = false;
      this.longPressed = false;
      this.trail = [{ t: e.timeStamp, x, y }];
      // Tocar el mapa para la inercia o el vuelo en curso. Si iba deslizándose,
      // ese toque solo lo frena: no es una orden
      this.braked = !!(this.camera.vx || this.camera.vy);
      this.camera.stop();
      // Mantener pulsado (táctil) equivale al clic derecho
      clearTimeout(this.longPressTimer);
      this._stopHold();
      // Con el ratón, mantener el clic izquierdo sobre un objetivo repite la
      // orden cada 0,5 s (F4: «seguir atacando»); al soltar no se repite otra vez
      if (e.pointerType === 'mouse' && e.button === 0 && this.h.onHold) {
        this.holdTimer = setTimeout(() => {
          if (this.dragging || this.pointers.size !== 1) return;
          const p = this.pointers.get(e.pointerId);
          if (!p || !this.h.onHold(p.x, p.y)) return;
          this.held = true;
          this.holdTimer = setInterval(() => {
            const q = this.pointers.get(e.pointerId);
            if (!q || this.dragging || !this.h.onHold(q.x, q.y)) this._stopHold();
          }, HOLD_REPEAT_MS);
        }, HOLD_REPEAT_MS);
      }
      if (e.pointerType !== 'mouse') {
        this.longPressTimer = setTimeout(() => {
          if (!this.dragging && this.pointers.size === 1) {
            this.longPressed = true;
            this.h.onRightClick?.(x, y);
          }
        }, LONG_PRESS_MS);
      }
    } else {
      clearTimeout(this.longPressTimer);
    }
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      this.pinchMid = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      this.dragging = true; // un pellizco nunca es un clic
      this.trail = null; // tras un pellizco no hay inercia
    }
  }

  /** Deja de repetir la orden del clic mantenido. */
  _stopHold() {
    clearTimeout(this.holdTimer);
    clearInterval(this.holdTimer);
    this.holdTimer = 0;
    this.held = false;
  }

  _move(e) {
    const [x, y] = this._pos(e);
    const ptr = this.pointers.get(e.pointerId);
    if (!ptr) {
      this.h.onHover?.(x, y);
      return;
    }
    if (this.pointers.size === 1) {
      if (!this.dragging && Math.hypot(x - ptr.sx, y - ptr.sy) > (ptr.touch ? DRAG_THRESHOLD_TOUCH : DRAG_THRESHOLD)) {
        this.dragging = true;
        clearTimeout(this.longPressTimer);
        this._stopHold();
      }
      if (this.dragging) this.camera.pan(x - ptr.x, y - ptr.y);
      ptr.x = x;
      ptr.y = y;
      if (this.trail) {
        this.trail.push({ t: e.timeStamp, x, y });
        while (this.trail.length > 2 && e.timeStamp - this.trail[0].t > FLING_WINDOW_MS) this.trail.shift();
      }
      if (e.pointerType === 'mouse') this.h.onHover?.(x, y);
    } else if (this.pointers.size === 2) {
      ptr.x = x;
      ptr.y = y;
      const [a, b] = [...this.pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      // Con dos dedos también se desplaza el mapa (el punto medio arrastra)
      if (this.pinchMid) this.camera.pan(mid[0] - this.pinchMid[0], mid[1] - this.pinchMid[1]);
      if (this.pinchDist > 0) this.camera.zoomAt(mid[0], mid[1], dist / this.pinchDist);
      this.pinchDist = dist;
      this.pinchMid = mid;
    }
  }

  _up(e, cancelled = false) {
    const ptr = this.pointers.get(e.pointerId);
    if (!ptr) return;
    this.pointers.delete(e.pointerId);
    clearTimeout(this.longPressTimer);
    const held = this.held;
    this._stopHold();
    if (!cancelled && !held && !this.dragging && !this.longPressed && !this.braked && this.pointers.size === 0) {
      // Con el dedo cuenta donde se apoyó (al levantarlo suele rodar unos píxeles)
      const x = ptr.touch ? ptr.sx : ptr.x;
      const y = ptr.touch ? ptr.sy : ptr.y;
      if (ptr.button === 0) this.h.onClick?.(x, y, ptr.shift, ptr.touch);
      else if (ptr.button === 2) this.h.onRightClick?.(x, y);
    }
    // Inercia: si se soltó en pleno movimiento, el mapa sigue y frena
    if (!cancelled && this.dragging && this.pointers.size === 0 && this.trail && this.trail.length >= 2) {
      const first = this.trail[0];
      const last = this.trail[this.trail.length - 1];
      const dt = (last.t - first.t) / 1000;
      const idle = e.timeStamp - last.t;
      if (dt > 0.008 && idle < 60) this.camera.fling((last.x - first.x) / dt, (last.y - first.y) / dt);
    }
    if (this.pointers.size < 2) this.pinchMid = null;
    if (this.pointers.size === 0) {
      this.dragging = false;
      this.trail = null;
    }
  }

  _wheel(e) {
    e.preventDefault();
    const [x, y] = this._pos(e);
    if (e.shiftKey) {
      // (en Mac, con Mayús el desplazamiento llega de lado: deltaX)
      const d = e.deltaY || e.deltaX;
      if (d) this.h.onRatioStep?.(d > 0 ? -0.05 : 0.05);
      return;
    }
    // Zoom suave: cada golpe de rueda acumula sobre el objetivo. Trackpads y
    // ratones con «líneas» o «páginas» dan lo mismo por la misma distancia
    // Ajustes: sensibilidad (zoomSpeed) y sentido (invertWheel)
    const raw = e.deltaY * (WHEEL_UNIT[e.deltaMode] || 1);
    const pinch = e.ctrlKey && Math.abs(raw) < PINCH_MAX_STEP;
    const dy = pinch ? raw * PINCH_GAIN : raw * (this.invertWheel ? -1 : 1);
    this.camera.zoomToward(x, y, Math.exp(-Math.max(-300, Math.min(300, dy)) * 0.0018 * (this.zoomSpeed || 1)));
  }

  _gesture(e, start = false) {
    e.preventDefault();
    if (start) this._scale = 1;
    if (this.pointers.size || !(e.scale > 0)) return;
    const [x, y] = this._pos(e);
    this.camera.zoomToward(x, y, e.scale / (this._scale || 1));
    this._scale = e.scale;
  }

  _key(e, down) {
    // Soltar una tecla siempre cuenta (aunque el foco haya pasado a un campo)
    if (!down) {
      this.keys.delete(e.code);
      return;
    }
    // Con el parte de guerra en pantalla, el teclado no mueve el mapa ni da órdenes
    if (this.locked) return;
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;
    // Los atajos del navegador (Ctrl+C, Ctrl+D, Alt+←, ⌘+1…) no son órdenes del juego
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    this.keys.add(e.code);
    // Tecla mantenida: el desplazamiento ya va por `keys` y el zoom sí se
    // repite; lo demás (porcentaje, centrar, construir, Esc), una sola vez
    if (e.repeat && !/^(Equal|Minus|NumpadAdd|NumpadSubtract)$/.test(e.code)) return;
    if (/^Digit[0-9]$/.test(e.code)) {
      const d = Number(e.code.slice(5));
      this.h.onRatio?.(d === 0 ? 1 : d / 10);
    } else if (e.code === 'KeyC') {
      this.h.onCenter?.();
    } else if (e.code === 'Escape') {
      this.h.onEscape?.();
    } else if (this.h.buildKeys && this.h.buildKeys[e.code]) {
      this.h.onBuildKey?.(this.h.buildKeys[e.code]);
    } else if (e.code === 'Equal' || e.code === 'NumpadAdd') {
      this.camera.zoomToward(this.camera.viewW / 2, this.camera.viewH / 2, 1.3);
    } else if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
      this.camera.zoomToward(this.camera.viewW / 2, this.camera.viewH / 2, 1 / 1.3);
    }
  }

  /** Desplazamiento continuo con WASD / flechas; se llama cada frame. */
  update(dt) {
    if (this.locked) return;
    const speed = 0.8 * dt * (this.panSpeed || 1); // ajuste «Velocidad de la cámara»
    let dx = 0;
    let dy = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx += speed;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx -= speed;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy += speed;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy -= speed;
    if (dx || dy) this.camera.pan(dx, dy);
  }
}
