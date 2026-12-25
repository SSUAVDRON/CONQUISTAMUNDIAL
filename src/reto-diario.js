// Reto diario (documento de gameplay, 07: «retos diarios con semilla y
// condiciones comunes»). Cada día, una partida contra la IA que es la misma
// para todo el mundo: el mismo mapa, las mismas naciones, la misma dificultad,
// las mismas reglas y el mismo reparto (la semilla sale de la fecha).
//
// Aquí solo está la lógica, sin pantalla ni almacenamiento: qué partida toca
// cada día, cómo se compara un resultado con otro y cómo se lleva la racha.
// Lo guarda src/main.js en este navegador; no se envía a ningún servidor.
import { DEFAULT_RULES, mapLabel } from './config.js';
import { VARIANTS } from './publicas.js';
import { Rng, hashString } from './rng.js';

/** El día cambia a medianoche en la península: el mismo reto para todos a la vez. */
export const DAILY_TZ = 'Europe/Madrid';
const DAY_MS = 86400000;

/** Mapas del reto y naciones de la IA en cada uno (el mundo, como la partida rápida). */
export const DAILY_MAPS = [
  ['mundo', 90],
  ['europa', 30],
  ['mediterraneo', 14],
  ['africa', 30],
  ['asia', 30],
  ['sudamerica', 14],
  ['orientemedio', 20],
  ['norteamerica', 12],
  ['caribe', 10],
  ['sudesteasiatico', 10],
  ['extremooriente', 9],
  ['asiasur', 10],
];

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIFF_NAMES = { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil', imposible: 'Imposible' };

const pad = (n) => String(n).padStart(2, '0');

/** Fecha «AAAA-MM-DD» válida, o ''. */
export function cleanKey(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
  if (!m) return '';
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(t);
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] && +m[1] >= 2024 && +m[1] <= 2200 ? m[0] : '';
}

/** El último domingo del mes `m` (0-11) del año `a`, a la 01:00 UTC: cuando cambia la hora en Europa. */
function cambioDeHora(a, m) {
  const fin = new Date(Date.UTC(a, m + 1, 0));
  return Date.UTC(a, m, fin.getUTCDate() - fin.getUTCDay(), 1);
}

/**
 * El día del reto en este instante: «AAAA-MM-DD» en la hora de la península.
 * Se calcula aquí (una hora más que la universal, dos en verano): preguntárselo
 * al navegador le costaba a un móvil lento 50 ms al abrir la portada.
 */
export function dailyKey(now = Date.now()) {
  const a = new Date(now).getUTCFullYear();
  const verano = now >= cambioDeHora(a, 2) && now < cambioDeHora(a, 9);
  const d = new Date(now + (verano ? 2 : 1) * 3600e3);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Número del día (días desde 1970): para el orden de los mapas y la racha. */
export function dayIndex(key) {
  const k = cleanKey(key);
  if (!k) return NaN;
  const [y, m, d] = k.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

/** El día anterior a `key`. */
export function previousKey(key) {
  const i = dayIndex(key);
  if (!Number.isFinite(i)) return '';
  const d = new Date((i - 1) * DAY_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** «5 de diciembre». */
export function dailyDate(key) {
  const k = cleanKey(key);
  if (!k) return '';
  const [, m, d] = k.split('-').map(Number);
  return `${d} de ${MONTHS[m - 1]}`;
}

function shuffled(list, rng) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * La partida del día `key`, la misma para todos: mapa (en orden barajado por
 * vueltas: no se repite hasta pasar por todos), naciones, dificultad (normal
 * entre semana, difícil el fin de semana), reglas (Clásico y, la mitad de los
 * días, un añadido de los de las partidas públicas) y semilla.
 */
export function dailyChallenge(key) {
  const k = cleanKey(key);
  if (!k) return null;
  const index = dayIndex(k);
  const n = DAILY_MAPS.length;
  const turn = Math.floor(index / n);
  const order = shuffled(DAILY_MAPS, new Rng(hashString(`diario-mapas|${turn}`)));
  const [mapSize, bots] = order[((index % n) + n) % n];
  const rng = new Rng(hashString(`diario|${k}`));
  const variant = rng.chance(0.5) ? rng.pick(VARIANTS) : null;
  // 1970-01-01 fue jueves: 0 = jueves … 2 = sábado, 3 = domingo
  const weekday = ((index % 7) + 7) % 7;
  const difficulty = weekday === 2 || weekday === 3 ? 'dificil' : 'normal';
  const rules = { ...DEFAULT_RULES, profile: 'clasico', ...(variant ? variant.reglas : {}) };
  return {
    key: k,
    index,
    seed: hashString(`reto-diario|${k}`) >>> 0,
    mapSize,
    mapName: mapLabel(mapSize),
    bots,
    difficulty,
    difficultyName: DIFF_NAMES[difficulty],
    rules,
    variant: variant ? { id: variant.id, corto: variant.corto, largo: variant.largo } : null,
    title: `Reto diario · ${dailyDate(k)}`,
  };
}

/** «Mundo · 90 naciones · IA Normal · Sin bombas». */
export function dailySummary(ch) {
  if (!ch) return '';
  return [ch.mapName, `${ch.bots} naciones`, `IA ${ch.difficultyName}`, ch.variant ? ch.variant.corto : 'Clásico'].join(' · ');
}

/** Resultado de una partida del reto, normalizado: { g: ganó, s: segundos, p: máximo de territorio (‰), t: puesto, o: de cuántas }. */
export function dailyRecord(r) {
  const src = r && typeof r === 'object' ? r : {};
  const int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
  return { g: src.won === true || src.g === 1 ? 1 : 0, s: int(src.seconds ?? src.s, 0, 86400), p: int(src.maxShare != null ? src.maxShare * 1000 : src.p, 0, 1000), t: int(src.place ?? src.t, 0, 999), o: int(src.of ?? src.o, 0, 999) };
}

/**
 * ¿`a` es mejor que `b`? Ganar es mejor que no ganar; entre victorias, la más
 * rápida; entre derrotas, la que llegó a tener más territorio.
 */
export function betterDaily(a, b) {
  if (!a) return false;
  if (!b) return true;
  if (a.g !== b.g) return a.g > b.g;
  if (a.g) return a.s < b.s;
  return a.p > b.p;
}

/** Lo guardado en el navegador, saneado (viene de localStorage: puede estar roto o tocado). */
export function cleanDaily(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const n = (v) => Math.max(0, Math.min(100000, Math.floor(Number(v) || 0)));
  const ultimo = cleanKey(src.ultimo);
  const mejor = src.mejor && typeof src.mejor === 'object' && cleanKey(src.mejor.key) === ultimo && ultimo ? { key: ultimo, ...dailyRecord(src.mejor) } : null;
  return { ultimo, racha: ultimo ? Math.max(1, n(src.racha)) : 0, mejorRacha: Math.max(n(src.mejorRacha), ultimo ? Math.max(1, n(src.racha)) : 0), jugados: n(src.jugados), ganados: n(src.ganados), mejor };
}

/** Racha viva hoy: la guardada si jugó hoy o ayer; si no, se ha roto. */
export function liveStreak(store, today) {
  const s = cleanDaily(store);
  if (!s.ultimo) return 0;
  return s.ultimo === today || s.ultimo === previousKey(today) ? s.racha : 0;
}

/** Su mejor resultado de hoy, o null. */
export function todayBest(store, today) {
  const s = cleanDaily(store);
  return s.mejor && s.ultimo === today ? s.mejor : null;
}

/**
 * Apunta una partida terminada del reto del día `key`. Devuelve lo nuevo a
 * guardar y qué ha pasado: `first` (la primera de hoy: cuenta para la racha)
 * e `improved` (mejora su marca de hoy). Un día anterior al último apuntado
 * (reloj cambiado, partida vieja) no toca nada.
 */
export function applyDaily(store, key, result) {
  const s = cleanDaily(store);
  const k = cleanKey(key);
  const rec = dailyRecord(result);
  if (!k || (s.ultimo && dayIndex(k) < dayIndex(s.ultimo))) return { store: s, first: false, improved: false, record: rec };
  const first = s.ultimo !== k;
  const racha = first ? (s.ultimo === previousKey(k) ? s.racha + 1 : 1) : s.racha;
  const improved = first || betterDaily(rec, s.mejor);
  const next = {
    ultimo: k,
    racha,
    mejorRacha: Math.max(s.mejorRacha, racha),
    jugados: s.jugados + (first ? 1 : 0),
    // Cuenta un día ganado una sola vez, aunque repita y vuelva a ganar
    ganados: s.ganados + (rec.g && (first || !(s.mejor && s.mejor.g)) ? 1 : 0),
    mejor: improved ? { key: k, ...rec } : s.mejor,
  };
  return { store: next, first, improved, record: rec };
}

const clock = (s) => `${Math.floor(s / 60)}:${pad(s % 60)}`;
const pct = (p) => (p < 1 ? '<0,1 %' : `${(p / 10).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %`);

/** «Victoria en 11:32» o «Máximo 23,5 % (4.º de 91)». */
export function dailyResultText(rec) {
  if (!rec) return '';
  if (rec.g) return `Victoria en ${clock(rec.s)}`;
  return `Máximo ${pct(rec.p)}${rec.t && rec.o ? ` (${rec.t}.º de ${rec.o})` : ''}`;
}

/** Texto para compartir el reto de hoy con tu marca. */
export function dailyShareText(ch, rec, streak = 0) {
  if (!ch) return '';
  const parts = [`Reto diario de Trinchera · ${dailyDate(ch.key)} · ${ch.mapName}${ch.variant ? ` (${ch.variant.corto})` : ''}`];
  if (rec) parts.push(`${rec.g ? '🏆' : '🎯'} ${dailyResultText(rec)}`);
  if (streak > 1) parts.push(`🔥 ${streak} días seguidos`);
  return parts.join('\n');
}
