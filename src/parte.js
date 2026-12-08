// Parte de guerra (regla `breaks`, doc-2.17): cada 5 minutos de partida, un
// parón de 30 s de reloj en el que se ve el mundo entero, la clasificación,
// los vecinos más peligrosos y cómo vas; después, 30 s de alto el fuego (eso
// sí es de la simulación: ver Game._ceasefireAt).
//
// Aquí van los DATOS del parte y el reloj del parón. Solo se lee la partida:
// nada de esto escribe en ella ni usa su azar, así que no puede desincronizar
// una partida en línea. (Ojo: `Game.neighborSummary` guarda una caché que leen
// los bots; por eso aquí se recorre la frontera a mano.)
import { BUILDINGS, CONFIG } from './config.js';
import { formatNumber, formatPercent, fmtTroops } from './format.js';
import { compass } from './frentes.js';
import { placement } from './resumen.js';

/** Filas de la clasificación (más la tuya, si quedas fuera); en el móvil, las cuatro primeras. */
export const REPORT_TOP = 5;
export const REPORT_TOP_NARROW = 4;
/** …y en pantallas grandes, que hay sitio, las ocho primeras. */
export const REPORT_TOP_TALL = 8;
/** Vecinos peligrosos que se enseñan. */
export const REPORT_THREATS = 3;
/** A partir de aquí, la amenaza es alta / media. */
export const THREAT_HIGH = 70;
export const THREAT_MID = 40;
/** Un vecino con menos de esta parte de tus tropas (y que ni te ataca ni tiene pacto contigo) es una presa. */
export const PREY_RATIO = 0.6;
/** Edificios que cuentan en «tu situación» (el ayuntamiento va aparte y los buques no son edificios). */
const BUILT = ['city', 'port', 'factory', 'fort', 'silo', 'sam'];
const PLURAL = { city: 'ciudades', port: 'puertos', factory: 'fábricas', fort: 'puestos', silo: 'silos', sam: 'antimisiles' };

const BUF = new Int32Array(4);

/** Cuántas veces tus tropas: «×2.1» (con punto, como el resto de cifras del juego). */
function times(x) {
  return `×${(Math.round(x * 10) / 10).toFixed(1)}`;
}

/** Casilla de referencia de una nación: su ayuntamiento, o donde empezó. */
function homeOf(p) {
  if (p.capital && p.capital.tile >= 0) return p.capital.tile;
  if (p.homeTile >= 0) return p.homeTile;
  return p.spawnTile >= 0 ? p.spawnTile : -1;
}

/**
 * Con quién haces frontera: Map(id → { tiles, x, y }) con las casillas ajenas
 * que tocan tu frontera y su centro. Solo lee (no es `neighborSummary`).
 */
export function borderContacts(game, me) {
  const map = game.map;
  const out = new Map();
  for (const t of me.border) {
    const c = map.neighbors(t, BUF);
    for (let k = 0; k < c; k++) {
      const n = BUF[k];
      if (map.terrain[n] === 0) continue;
      const o = game.owner[n];
      if (!o || o === me.id) continue;
      let e = out.get(o);
      if (!e) out.set(o, (e = { tiles: 0, x: 0, y: 0 }));
      e.tiles++;
      e.x += map.x(n);
      e.y += map.y(n);
    }
  }
  for (const e of out.values()) {
    e.x /= e.tiles;
    e.y /= e.tiles;
  }
  return out;
}

/**
 * La clasificación del parte: naciones en pie (sin colonias), por territorio.
 * `prev`: Map(id → puesto) del parte anterior, para la flecha de subida o
 * bajada. Devuelve { rows, alive, of, cut } — `rows` son las `top` primeras
 * y, si no estás entre ellas, también la tuya (`cut`: hay un salto antes).
 */
export function reportRanking(game, me, prev = null, top = REPORT_TOP) {
  const land = Math.max(1, game.map.landCount);
  const nations = game.players.filter((p) => p && !p.weak);
  const alive = nations.filter((p) => p.alive).sort((a, b) => b.tiles - a.tiles || a.id - b.id);
  const row = (p) => {
    const place = placement(game, p).place;
    const before = prev ? prev.get(p.id) : undefined;
    return {
      id: p.id,
      name: p.name,
      color: p.color,
      flag: p.flag,
      human: !!p.isHuman,
      me: p === me,
      ally: !!me && me !== p && me.allies.has(p.id),
      place,
      share: p.tiles / land,
      troops: p.troops,
      // Puestos ganados (+) o perdidos (−) desde el parte anterior
      delta: before ? before - place : 0,
    };
  };
  const rows = alive.slice(0, top).map(row);
  let cut = false;
  if (me && me.alive && !me.weak && !rows.some((r) => r.me)) {
    rows.push(row(me));
    cut = true;
  }
  return { rows, alive: alive.length, of: nations.length, cut };
}

/**
 * Los vecinos más peligrosos: quien hace frontera contigo o te está atacando
 * (aunque venga por mar), sin tus aliados ni las colonias. De más a menos:
 * [{ id, name, color, flag, place (su puesto), score, level ('alta' | 'media'
 *    | 'baja'), prey (más débil que tú y sin pacto: una presa), ratio, troops,
 *    border, attacking (tropas que te atacan), pact (s que le quedan, 0 si no
 *    hay), traitor, dir («al norte»…), x, y (dónde os tocáis), why }]
 */
export function reportThreats(game, me, max = REPORT_THREATS) {
  if (!me || !me.alive) return [];
  const map = game.map;
  const contacts = borderContacts(game, me);
  // Tropas que te atacan ahora mismo, por nación
  const incoming = new Map();
  for (const atk of game.attacks) {
    if (atk.done || atk.targetId !== me.id || atk.retreatAt) continue;
    incoming.set(atk.attacker.id, (incoming.get(atk.attacker.id) || 0) + atk.troops);
  }
  let borderAll = 0;
  for (const [id, e] of contacts) if (!game.players[id]?.weak) borderAll += e.tiles;
  const home = homeOf(me);
  const hx = home >= 0 ? map.x(home) : 0;
  const hy = home >= 0 ? map.y(home) : 0;
  const mine = Math.max(1, me.troops);
  const list = [];
  for (const id of new Set([...contacts.keys(), ...incoming.keys()])) {
    const o = game.players[id];
    if (!o || !o.alive || o.weak || me.allies.has(id)) continue;
    const contact = contacts.get(id);
    const border = contact ? contact.tiles : 0;
    const attacking = incoming.get(id) || 0;
    const ratio = o.troops / mine;
    const pactInfo = game.pactBetween(me.id, id);
    const pact = pactInfo ? Math.max(1, Math.ceil((pactInfo.until - game.ticks) / 10)) : 0;
    const traitor = !!game.isTraitor(o);
    // Fuerza (hasta el cuádruple de tus tropas), frontera que compartís y si ya te ataca
    let score = Math.min(4, ratio) * 25;
    if (borderAll > 0) score += (border / borderAll) * 15;
    if (attacking > 0) score += 40 + Math.min(20, (attacking / mine) * 20);
    if (traitor) score += 8;
    // Con un pacto en vigor no puede atacarte hasta que acabe
    if (pact) score *= 0.35;
    score = Math.round(score);
    // Dónde queda: donde os tocáis o, si viene por mar, su ayuntamiento
    const oh = homeOf(o);
    const x = contact ? contact.x : oh >= 0 ? map.x(oh) : hx;
    const y = contact ? contact.y : oh >= 0 ? map.y(oh) : hy;
    let why;
    if (attacking > 0) why = `Te ataca con ${fmtTroops(attacking)} tropas`;
    else if (pact) why = `Pacto en vigor: le quedan ${pact} s`;
    else if (ratio >= 1.5) why = `Tiene ${times(ratio)} tus tropas`;
    else if (ratio >= 0.8) why = 'Fuerzas parejas a las tuyas';
    else why = ratio < 0.1 ? 'Mucho más débil que tú' : `Más débil que tú (${times(ratio)})`;
    list.push({
      id,
      name: o.name,
      color: o.color,
      flag: o.flag,
      place: placement(game, o).place,
      score,
      level: score >= THREAT_HIGH ? 'alta' : score >= THREAT_MID ? 'media' : 'baja',
      prey: ratio <= PREY_RATIO && !attacking && !pact,
      ratio,
      troops: o.troops,
      border,
      attacking,
      pact,
      traitor,
      dir: home >= 0 && (x !== hx || y !== hy) ? compass(x - hx, y - hy) : '',
      x,
      y,
      why,
    });
  }
  list.sort((a, b) => b.score - a.score || b.troops - a.troops || a.id - b.id);
  return list.slice(0, max);
}

/**
 * Cómo vas: puesto, territorio, tropas, oro, frentes, aliados, edificios y
 * naciones que has eliminado, con lo que ha cambiado desde el parte anterior
 * (`prev`: { place, share }) y una frase. Eliminado (o sin nación):
 * { alive: false }.
 */
export function reportSituation(game, me, prev = null, threats = []) {
  if (!me || !me.alive) return { alive: false };
  const land = Math.max(1, game.map.landCount);
  const { place, of } = placement(game, me);
  const share = me.tiles / land;
  const maxTroops = Math.max(1, me.maxTroops());
  let out = 0;
  for (const atk of me.attacks.values()) if (!atk.done && !atk.retreatAt) out++;
  let incoming = 0;
  let incomingTroops = 0;
  for (const atk of game.attacks) {
    if (atk.done || atk.targetId !== me.id || atk.retreatAt) continue;
    incoming++;
    incomingTroops += atk.troops;
  }
  const placeDelta = prev ? prev.place - place : 0;
  const shareDelta = prev ? share - prev.share : 0;
  const top = threats[0];
  const prey = threats.find((t) => t.prey);
  const preyText = prey ? `${prey.name} es más débil que tú${prey.dir ? ` (${prey.dir})` : ''}: buena presa cuando vuelva la guerra` : '';
  // Edificios: cuántos y de qué (los dos tipos que más tienes)
  let buildings = 0;
  const kinds = [];
  for (const k of BUILT) {
    const n = me.buildings[k] || 0;
    buildings += n;
    if (n) kinds.push({ k, n });
  }
  kinds.sort((a, b) => b.n - a.n);
  const buildingsText = kinds
    .slice(0, 2)
    .map(({ k, n }) => `${n} ${n === 1 ? (BUILDINGS[k].short || BUILDINGS[k].name).toLowerCase() : PLURAL[k]}`)
    .join(' · ');
  const allyNames = [];
  for (const id of me.allies) if (game.players[id]?.alive) allyNames.push(game.players[id].name);
  let verdict;
  if (incomingTroops > me.troops) verdict = { kind: 'mal', text: 'Te atacan con más tropas de las que tienes: refuerza la defensa o busca la paz' };
  else if (place === 1) verdict = { kind: 'bien', text: 'Vas en cabeza: los demás irán a por ti' };
  else if (placeDelta < 0) verdict = { kind: 'ojo', text: `Has bajado ${-placeDelta} ${placeDelta === -1 ? 'puesto' : 'puestos'} desde el último parte` };
  else if (top && top.level === 'alta') verdict = { kind: 'ojo', text: `${top.name} es tu mayor amenaza${top.dir ? ` (${top.dir})` : ''}` };
  else if (placeDelta > 0) verdict = { kind: 'bien', text: `Has subido ${placeDelta} ${placeDelta === 1 ? 'puesto' : 'puestos'} desde el último parte` };
  else if (shareDelta < -0.002) verdict = { kind: 'ojo', text: 'Pierdes territorio: cierra frentes o pide ayuda' };
  else if (me.troops >= maxTroops * 0.9) verdict = prey ? { kind: 'bien', text: `Tropas al máximo y ${preyText}` } : { kind: 'ojo', text: 'Tienes las tropas al máximo: úsalas o guárdalas en el banco' };
  else if (prey) verdict = { kind: 'bien', text: preyText };
  else verdict = { kind: 'bien', text: 'Aguantas el puesto: aprovecha el alto el fuego para construir y pactar' };
  return {
    alive: true,
    place,
    of,
    placeDelta,
    share,
    shareDelta,
    tiles: me.tiles,
    troops: me.troops,
    maxTroops,
    troopsFill: Math.min(1, me.troops / maxTroops),
    gold: me.gold,
    incomePerMin: game.incomePerMin(me),
    attacksOut: out,
    attacksIn: incoming,
    incomingTroops,
    allies: allyNames.length,
    allyNames,
    buildings,
    buildingsText,
    kills: me.stats.nations,
    verdict,
  };
}

/**
 * A qué se juega y cómo va: { mode, title («Dominar el 80 % del mundo»),
 * leader (nombre, o «Tú»), leaderMe, text (lo que lleva quien va delante),
 * fill (0–1: lo que lleva del objetivo), mine (0–1: lo tuyo, o null si no se
 * compara), mineText (lo tuyo en cifras), timeLeft (s que quedan si hay límite de tiempo, o 0) }. Sin
 * nadie en pie: null. Es lo mismo que enseña la barra de arriba (victoryStatus).
 */
export function reportGoal(game, me) {
  const st = game.victoryStatus();
  const leader = st.leader;
  if (!leader) return null;
  const land = Math.max(1, game.map.landCount);
  const mineAlive = !!me && me.alive;
  const leaderMe = leader === me;
  const who = leaderMe ? 'Tú' : leader.name;
  const limit = game._timeLimitMin();
  const timeLeft = limit > 0 ? Math.max(0, Math.round(limit * 60 - (game.ticks - CONFIG.spawnTicks) / 10)) : 0;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  let title;
  let text;
  let fill;
  let mine = null;
  let mineText = '';
  if (st.mode === 'capitales') {
    title = `Tener ${st.goal} ${st.goal === 1 ? 'capital' : 'capitales'}`;
    text = `${who}: ${st.value} de ${st.goal}`;
    fill = clamp(st.value / Math.max(1, st.goal));
  } else if (st.mode === 'economia') {
    title = `Ingresar ${formatNumber(st.goal)} de oro por minuto`;
    text = `${who}: ${formatNumber(Math.round(st.value))}/min`;
    fill = clamp(st.value / Math.max(1, st.goal));
    if (mineAlive) {
      const income = game.incomePerMin(me);
      mine = clamp(income / Math.max(1, st.goal));
      mineText = `${formatNumber(Math.round(income))}/min`;
    }
  } else if (st.mode === 'supervivencia') {
    title = 'Tener más puntos cuando se acabe el tiempo';
    text = `${who}: ${formatNumber(st.value)} puntos`;
    fill = limit > 0 ? clamp(1 - timeLeft / (limit * 60)) : 0;
  } else {
    const goal = Math.max(0.01, game.rules.winShare);
    title = `Dominar el ${Math.round(goal * 100)} % del mundo`;
    text = `${who}: ${formatPercent(st.value)}`;
    fill = clamp(st.value / goal);
    if (mineAlive) {
      mine = clamp(me.tiles / land / goal);
      mineText = formatPercent(me.tiles / land);
    }
  }
  return { mode: st.mode, title, leader: who, leaderMe, text, fill, mine: leaderMe ? null : mine, mineText: leaderMe ? '' : mineText, timeLeft };
}

/**
 * El parte entero. `prev` es `snapshot` del parte anterior (o null):
 * { n (número de parte), secs (segundo de partida), ranking, threats,
 *   situation, goal, fallen (naciones caídas desde el parte anterior),
 *   snapshot }. Las filas de la clasificación que son vecinos peligrosos
 * llevan `neighbor`: { n (su número en la lista), level, prey }.
 */
export function buildReport(game, me, prev = null, { top = REPORT_TOP } = {}) {
  const ranking = reportRanking(game, me, prev ? prev.places : null, top);
  const threats = reportThreats(game, me);
  const situation = reportSituation(game, me, prev && prev.me ? prev.me : null, threats);
  threats.forEach((t, i) => {
    const row = ranking.rows.find((r) => r.id === t.id);
    if (row) row.neighbor = { n: i + 1, level: t.level, prey: t.prey };
  });
  const places = new Map();
  for (const p of game.players) if (p && !p.weak && p.alive) places.set(p.id, placement(game, p).place);
  return {
    n: game.breakCount(),
    secs: Math.max(0, Math.round((game.ticks - CONFIG.spawnTicks) / 10)),
    ranking,
    threats,
    situation,
    goal: reportGoal(game, me),
    fallen: prev && prev.alive ? Math.max(0, prev.alive - ranking.alive) : 0,
    snapshot: { places, alive: ranking.alive, me: situation.alive ? { place: situation.place, share: situation.share } : null },
  };
}

/** Textos sueltos del parte (los comparten la pantalla y sus tests). */
export function deltaText(d) {
  return d > 0 ? `▲${d}` : d < 0 ? `▼${-d}` : '';
}

export function incomeText(perMin) {
  return `+${formatNumber(Math.round(perMin))}/min`;
}

/**
 * Reloj del parón: la partida llega a una marca (`game.atBreak()`) y espera
 * `holdMs` de reloj antes de seguir. Va FUERA de la simulación: quien la
 * mueve (el bucle en solitario, el anfitrión en línea) pregunta `holding`
 * antes de dar el siguiente turno. Cada marca se espera una sola vez.
 */
export class BreakHold {
  constructor(holdMs = CONFIG.breakHoldMs) {
    this.holdMs = holdMs;
    this.tick = -1; // marca en la que se está (o la última)
    this.at = 0; // cuándo se llegó (reloj de quien llama)
    this.over = false; // ya se esperó (o se saltó)
  }

  /** ¿Hay que esperar ahora? */
  holding(game, now) {
    if (!game.atBreak()) return false;
    if (this.tick !== game.ticks) {
      this.tick = game.ticks;
      this.at = now;
      this.over = false;
    }
    if (this.over) return false;
    if (now - this.at >= this.holdMs) {
      this.over = true;
      return false;
    }
    return true;
  }

  /** Milisegundos que quedan del parón en curso (0 si no hay). */
  left(game, now) {
    if (this.over || this.tick !== game.ticks || !game.atBreak()) return 0;
    return Math.max(0, this.holdMs - (now - this.at));
  }

  /** Seguir ya (en solitario: no hay a quién esperar). */
  skip(game) {
    if (this.tick === game.ticks) this.over = true;
  }
}
