// Cómo va cada frente (documento de gameplay, P2: «identificar enemigo, zona,
// evolución y recursos asignados cuando estos datos sean reales»). Todo sale
// de datos del motor: las casillas que ha conquistado cada ataque (Attack.won)
// y dónde está su frente (Game.attackFront). Aquí solo se leen y se resumen
// para la tarjeta de combate; nada de esto toca la simulación.
import { formatNumber } from './format.js';

/** Ventana de la evolución: lo conquistado en los últimos 10 s de partida. */
export const TREND_TICKS = 100;
/** Hasta tener este rato de datos no se dice nada (un ataque recién lanzado no está «frenado»). */
export const TREND_MIN_TICKS = 50;

/**
 * Evolución de un ataque: se le apunta de vez en cuando (turno, casillas
 * conquistadas hasta entonces) y dice cuántas ha ganado en la ventana.
 */
export class FrontTrend {
  constructor() {
    this.log = [];
  }

  note(tick, won) {
    const log = this.log;
    const last = log[log.length - 1];
    // Un ataque nuevo contra el mismo rival empieza su cuenta de cero
    if (last && (won < last[1] || tick < last[0])) log.length = 0;
    if (last && last[0] === tick) last[1] = won;
    else log.push([tick, won]);
    // Se guarda una muestra justo antes de la ventana (para medirla entera) y nada más viejo
    while (log.length > 2 && log[1][0] <= tick - TREND_TICKS) log.shift();
  }

  /** { tiles, span }: casillas ganadas en la ventana y cuántos turnos de datos hay (como mucho, la ventana). */
  read(tick) {
    const log = this.log;
    if (!log.length) return { tiles: 0, span: 0 };
    const from = tick - TREND_TICKS;
    let base = log[0];
    for (const s of log) {
      if (s[0] > from) break;
      base = s;
    }
    const last = log[log.length - 1];
    return { tiles: Math.max(0, last[1] - base[1]), span: Math.min(TREND_TICKS, tick - log[0][0]) };
  }
}

/**
 * Lo que se dice del frente en su tarjeta. `incoming`: te atacan a ti.
 * Devuelve { kind, text, title } o null si aún no hay datos:
 *  - 'avanza' / 'frenado' (tu ataque);
 *  - 'pierdes' / 'contenido' (el ataque que recibes).
 */
export function frontStatus({ tiles, span }, { incoming = false, retreating = false } = {}) {
  if (retreating || span < TREND_MIN_TICKS) return null;
  const secs = Math.round(span / 10);
  if (incoming) {
    if (tiles > 0) return { kind: 'pierdes', text: `▼ Pierdes ${formatNumber(tiles)}`, title: `Te ha quitado ${formatNumber(tiles)} casillas en los últimos ${secs} s` };
    return { kind: 'contenido', text: '■ Lo contienes', title: `No te ha quitado ninguna casilla en los últimos ${secs} s` };
  }
  if (tiles > 0) return { kind: 'avanza', text: `▲ +${formatNumber(tiles)}`, title: `Has conquistado ${formatNumber(tiles)} casillas en los últimos ${secs} s` };
  return { kind: 'frenado', text: '■ Frenado', title: `Ninguna casilla conquistada en los últimos ${secs} s: refuerza, cambia de sitio o retírate` };
}

const RUMBOS = ['al este', 'al sureste', 'al sur', 'al suroeste', 'al oeste', 'al noroeste', 'al norte', 'al noreste'];

/** Rumbo de (dx, dy) en el mapa (la y crece hacia el sur): «al norte», «al sureste»… */
export function compass(dx, dy) {
  const a = Math.atan2(dy, dx); // 0 = este; π/2 = sur
  return RUMBOS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

/**
 * Dónde queda un frente respecto a tu ayuntamiento (o a donde empezaste):
 * «al norte», «junto a tu ayuntamiento»… `near`: a menos de esto (casillas)
 * es «junto a». En un mapa que da la vuelta por el este y el oeste no se
 * intenta acertar el camino corto: es una orientación, no una ruta.
 */
export function frontZone(map, homeTile, cx, cy, near = 0) {
  if (!(homeTile >= 0) || !Number.isFinite(cx) || !Number.isFinite(cy)) return '';
  const dx = cx - map.x(homeTile);
  const dy = cy - map.y(homeTile);
  if (dx * dx + dy * dy <= near * near) return 'junto a tu ayuntamiento';
  return compass(dx, dy);
}
