// Fichas de lo que da cada cosa (doc-1.7): qué te da un edificio, una mejora
// de la capital o una bomba, con las cifras de tu partida (tu oro, tu techo,
// tus tecnologías…), qué tienes ya, qué cambia al subir de nivel y cómo se
// usa. Solo lee el estado: no toca la simulación.
//
// Las tropas van a la escala de la pantalla (fmtTroops: ÷10) y el oro por
// segundo (10 turnos), igual que el resto del panel.

import { BUILDINGS, CONFIG, RES, TICK_MS, BUILD_GROUPS } from './config.js';
import { MECH, bankShare, capitalPerks, regenPerTick, tradeGold } from './mecanicas.js';
import { CAPITAL_TIERS, capitalTier } from './capital-tier.js';
import { fmtTroops, formatNumber } from './format.js';
import { LUGARES } from './lugares.js';
import { POI, POI_TYPES } from './estrategia.js';

const PER_SEC = 1000 / TICK_MS;
const pct = (x) => `${Math.round(x * 100)} %`;
const dec = (x) => {
  const s = (Math.round(x * 10) / 10).toFixed(1).replace('.', ',');
  return s.endsWith(',0') ? s.slice(0, -2) : s;
};
const secs = (ticks) => `${dec((ticks * TICK_MS) / 1000)} s`;
const dist = (tiles) => `${Math.round(tiles / RES)}`;

/** Grupo de la barra al que pertenece `kind` (para el color de la ficha). */
export function groupOf(kind) {
  const g = BUILD_GROUPS.find((x) => x.kinds.includes(kind));
  return g ? g.id : 'economia';
}

/** Tiempo de obra de un edificio nuevo (o de su siguiente nivel) en turnos. */
function buildTicks(p, kind, upgrade = false) {
  const def = BUILDINGS[kind];
  if (!def.build) return 0;
  return Math.max(1, Math.round(def.build * (upgrade ? CONFIG.upgradeTimeMult : 1) * (1 - (p.mods.buildSpeed || 0))));
}

const capFactor = (p) => p.capMult * (1 + p.mods.cap);
const goldFactor = (p) => p.goldMult * (1 + p.mods.gold);

/** Tropas por segundo de más que daría subir el techo en `extra` (con las tropas de ahora). */
function regenGain(p, extra) {
  const cap = p.maxTroops();
  const P = p.economy === 'workers' ? p.troops + p.workers : p.troops;
  const k = p.paceRegen * p.regenMult * p.troopMult * Math.max(0.1, 1 + p.mods.growth) * PER_SEC;
  return Math.max(0, (regenPerTick(P, cap + extra) - regenPerTick(P, cap)) * k);
}

/**
 * Ficha de `kind` para el jugador `p`:
 * { kind, name, group, tag, cost, time, summary, gives: [{icon, label, value, note}],
 *   have, next: {title, rows: [{label, from, to}]} | null, how, key, maxed }
 * Iconos: oro, tropas, techo, escudo, alcance, reloj, barco, tren, bomba, banco, muralla, diana.
 */
export function buildingCard(game, p, kind) {
  const def = BUILDINGS[kind];
  const key = def.key ? def.key.slice(3) : '';
  const cost = game.buildCost(p, kind);
  const count = p.buildings[kind] || 0;
  const levels = p.levels[kind] || 0;
  const card = { kind, name: def.name, group: groupOf(kind), tag: 'Edificio', cost, time: 0, summary: '', gives: [], have: '', next: null, how: '', key, maxed: false };
  const where = def.coastal ? 'en tu costa' : 'en tu territorio';
  const upHow = `Sobre ${def.fem ? 'una tuya' : 'uno tuyo'}: sube de nivel (hasta ${CONFIG.maxLevel}).`;
  card.time = buildTicks(p, kind);

  switch (kind) {
    case 'capital': {
      // Fundar la capital: el primer edificio de cada jugador
      const C = MECH.capital;
      card.tag = 'Tu primer edificio';
      card.cost = 0;
      card.time = 0;
      card.summary = 'Elige dónde fundarla, dentro de tu territorio. Hasta que la tengas no puedes construir nada más.';
      card.gives.push(
        { icon: 'muralla', label: 'Murallas', value: `×${dec(C.wallMult)}`, note: 'defensa dentro; también refuerza las afueras' },
        { icon: 'banco', label: 'Banco de tropas', value: '', note: 'guarnición: hay que vaciarlo antes de entrar en su zona' },
        { icon: 'escudo', label: 'Escudo antimisiles', value: '', note: 'derriba bombas que vengan a por ella' },
        { icon: 'oro', label: 'Mejoras', value: '', note: '«Mejorar la capital»: más oro, banco y murallas' },
      );
      card.how = 'Gratis y al momento. Lejos de la frontera es más difícil de tomar; si cae, la corte se traslada.';
      break;
    }
    case 'capUp': {
      const C = MECH.capital;
      const cap = p.capital;
      const up = cap ? cap.up || 0 : 0;
      const tier = CAPITAL_TIERS[capitalTier(up)];
      card.tag = `Capital de ${tier.name.toLowerCase()}`;
      card.tagFull = true;
      card.name = 'Mejorar la capital';
      card.time = cap ? Math.max(1, Math.round((C.buildTicks + C.buildTicksPerLevel * up) * (1 - (p.mods.buildSpeed || 0)))) : 0;
      card.troops = cap && up < C.maxLevel ? game.capitalTroopCost(p) : 0;
      card.summary = 'La clave de tu nación: más oro, más banco de tropas y murallas más duras. Cada nivel cuesta más oro y más tropas; el 12 es muy difícil.';
      const b = p.goldBreakdown();
      const passive = (b.base + b.tax + b.villages + b.workers) * PER_SEC;
      const bank = (lvl) => p.maxTroops() * bankShare(lvl);
      const wall = (lvl) => (C.wallMult + C.wallMultPerLevel * lvl) * capitalPerks(lvl).wallX;
      const outer = (lvl) => C.outerMult + C.outerMultPerLevel * lvl;
      const shots = (lvl) => CONFIG.capitalSamShots + capitalPerks(lvl).shield;
      const next = Math.min(C.maxLevel, up + 1);
      card.givesTitle = `El nivel ${next} te da`;
      card.gives = [
        { icon: 'oro', label: 'Oro pasivo', value: `+${pct(C.gold)}`, note: `≈ +${formatNumber(passive * C.gold)}/s más` },
        { icon: 'banco', label: 'Banco de tropas', value: `+${fmtTroops(bank(next) - bank(up))}`, note: `cabrán ${fmtTroops(bank(next))} (el ${pct(bankShare(next))} de tu techo)` },
        { icon: 'muralla', label: 'Murallas', value: `×${dec(wall(next))}`, note: 'una vez vaciado el banco' },
      ];
      const perk = C.perks.find((x) => x.level === next);
      if (perk && up < C.maxLevel) card.gives.push({ icon: 'estrella', label: 'Premio', value: '', note: perk.text });
      card.perks = C.perks.map((pk) => ({ level: pk.level, text: pk.text, state: pk.level <= up ? 'hecho' : pk.level === up + 1 ? 'siguiente' : 'futuro' }));
      // Lo que gana en oro cada segundo (para la amortización): el +20 % de tu oro pasivo de ahora
      card.goldPerSec = cap && up < C.maxLevel ? passive * C.gold : 0;
      card.paybackNote = 'solo el oro: el banco y las murallas son aparte';
      card.level = up;
      if (!cap) {
        card.have = 'No tienes capital.';
        card.haveWarn = true;
        card.maxed = true;
      } else if (up >= C.maxLevel) {
        card.maxed = true;
        card.gives = [];
        card.givesTitle = '';
        card.have = `Nivel ${up}, el máximo: +${pct(C.gold * up + capitalPerks(up).gold)} de oro, banco de ${fmtTroops(bank(up))} y murallas ×${dec(wall(up))}.`;
      } else {
        card.have = `Nivel ${up} de ${C.maxLevel} (${tier.name}) · banco ${fmtTroops(cap.bank || 0)} / ${fmtTroops(bank(up))}.`;
        if (p.troops < card.troops) {
          card.have += ` Te faltan ${fmtTroops(card.troops - p.troops)} tropas.`;
          card.haveWarn = true;
        }
        card.next = {
          title: `Nivel ${up} → ${next}`,
          rows: [
            { label: 'Oro pasivo', from: `+${pct(C.gold * up + capitalPerks(up).gold)}`, to: `+${pct(C.gold * next + capitalPerks(next).gold)}` },
            { label: 'Banco de tropas', from: fmtTroops(bank(up)), to: fmtTroops(bank(next)) },
            { label: 'Murallas', from: `×${dec(wall(up))}`, to: `×${dec(wall(next))}` },
            { label: 'Afueras', from: `×${dec(outer(up))}`, to: `×${dec(outer(next))}` },
            { label: 'Escudo antimisiles', from: `${shots(up)} por salva`, to: `${shots(next)} por salva` },
          ].filter((r) => r.from !== r.to),
        };
      }
      card.how = cap && cap.work ? 'Ya tiene una obra en marcha: espera a que acabe.' : `Clic y empieza la obra (se pagan el oro y las tropas). Una obra a la vez, hasta el nivel ${C.maxLevel}.`;
      break;
    }
    case 'village': {
      const gold = MECH.village.gold * goldFactor(p) * PER_SEC;
      const capT = MECH.village.cap * capFactor(p);
      card.summary = 'Pequeño y barato: da oro y tropas sin ocupar casi sitio.';
      card.gives = [
        { icon: 'oro', label: 'Oro', value: `+${formatNumber(gold)}/s` },
        { icon: 'techo', label: 'Techo de tropas', value: `+${fmtTroops(capT)}` },
      ];
      card.have = count ? `${count} ${count === 1 ? 'pueblo' : 'pueblos'}${levels > count ? ` (${levels} niveles)` : ''}: +${formatNumber(gold * levels)}/s de oro y +${fmtTroops(capT * levels)} de techo.` : 'Ningún pueblo todavía.';
      card.givesTitle = 'Qué te da (y otra vez cada nivel)';
      card.how = `Clic ${where}. ${upHow}`;
      card.goldPerSec = gold;
      break;
    }
    case 'city': {
      const extra = MECH.cityCapBonus * capFactor(p);
      card.summary = 'Sube tu techo de tropas: cabe más ejército y se regenera más rápido.';
      card.gives = [
        { icon: 'techo', label: 'Techo de tropas', value: `+${fmtTroops(extra)}` },
        { icon: 'tropas', label: 'Regeneración', value: `≈ +${fmtTroops(regenGain(p, extra))}/s`, note: 'con tus tropas de ahora' },
      ];
      card.have = count ? `${count} ${count === 1 ? 'ciudad' : 'ciudades'}${levels > count ? ` (${levels} niveles)` : ''}: +${fmtTroops(extra * levels)} de techo.` : 'Ninguna ciudad todavía.';
      card.givesTitle = 'Qué te da (y otra vez cada nivel)';
      card.how = `Clic ${where}. ${upHow}`;
      break;
    }
    case 'port': {
      const F = MECH.fishing;
      card.summary = 'Abre el mar: mercantes que comercian, pesqueros y barcos para desembarcar.';
      card.gives = [
        { icon: 'oro', label: 'Mercantes', value: `${formatNumber(tradeGold(100))}–${formatNumber(tradeGold(300))}`, note: 'por viaje; también cobra el puerto de destino' },
        { icon: 'barco', label: 'Pesqueros', value: `hasta ${F.maxPerPort}`, note: `≈ ${formatNumber(F.base * 1.4)} de oro por viaje (una barca por nivel)` },
        { icon: 'barco', label: 'Desembarcos y buques', value: 'Permite', note: 'sin puerto no salen barcos' },
      ];
      card.have = count ? `${count} ${count === 1 ? 'puerto' : 'puertos'}${levels > count ? ` (${levels} niveles)` : ''}.` : 'Ningún puerto todavía.';
      card.next = { title: 'Cada nivel', rows: [
        { label: 'Mercantes', from: '', to: 'salen más a menudo' },
        { label: 'Pesca', from: '', to: `+1 barca y +${pct(F.levelBonus)} por viaje` },
      ] };
      card.how = `Clic en tu costa (se pone en la orilla más cercana). ${upHow} Comparte precio con las fábricas.`;
      break;
    }
    case 'factory': {
      card.summary = `Tiende vías a las ${CONFIG.railMaxPerFactory} estaciones más cercanas a su alcance (ciudades, puertos, fábricas, pueblos y capitales). Puesta encima de una vía, se engancha a ella (cuenta como conexión).`;
      // Más fábricas, más trenes en todas tus vías
      const active = p.active.factory || 0;
      const boost = (n, lvl = 1) => Math.min(CONFIG.trainBoostMax, 1 + CONFIG.trainFactoryBoost * Math.max(0, n - 1) + CONFIG.trainLevelBoost * (lvl - 1));
      card.gives = [
        { icon: 'tren', label: 'Cada tren', value: `+${formatNumber(MECH.trainRewards.self)}`, note: `de oro al llegar (${formatNumber(MECH.trainRewards.ally)} en una estación aliada)` },
        { icon: 'alcance', label: 'Alcance de las vías', value: `${dist(game.railRange(1))} casillas` },
        { icon: 'tren', label: 'Trenes', value: `×${dec(boost(active + 1))}`, note: active ? `con esta, ${active + 1} fábricas: ×${dec(boost(active + 1))} trenes en todas tus vías (ahora ×${dec(boost(active))})` : `cada fábrica más: +${pct(CONFIG.trainFactoryBoost)} de trenes en todas tus vías (hasta ×${dec(CONFIG.trainBoostMax)})` },
        { icon: 'oro', label: 'Rendimiento', value: pct(1 / (1 + CONFIG.trainDiminish * active)), note: 'del oro de cada tren: con muchas fábricas, cada una rinde un poco menos' },
      ];
      card.have = count ? `${count} ${count === 1 ? 'fábrica' : 'fábricas'}${levels > count ? ` (${levels} niveles)` : ''}.` : 'Ninguna fábrica todavía: ponla cerca de ciudades, pueblos o puertos, o encima de una vía.';
      card.next = { title: 'Cada nivel', rows: [{ label: 'Alcance de las vías', from: '', to: `+${dist(CONFIG.railRangePerLevel)} casillas` }, { label: 'Trenes en sus vías', from: '', to: `+${Math.round(CONFIG.trainLevelBoost * 100)} %` }] };
      card.how = `Clic ${where}, cerca de tus ciudades, pueblos y puertos (o sobre una vía). ${upHow} Comparte precio con los puertos.`;
      break;
    }
    case 'fort': {
      const r = game.fortRadius(1) * (1 + (p.mods.fortRadius || 0));
      card.summary = 'Protege una zona: quien te ataque ahí tarda y pierde mucho más.';
      card.gives = [
        { icon: 'escudo', label: 'Defensa', value: `×${dec(CONFIG.fortDefenseMult)}`, note: 'tiempo y bajas del atacante' },
        { icon: 'alcance', label: 'Radio', value: `${dist(r)} casillas` },
      ];
      card.have = count ? `${count} ${count === 1 ? 'puesto' : 'puestos'}${levels > count ? ` (${levels} niveles)` : ''}.` : 'Ningún puesto todavía.';
      card.next = { title: 'Cada nivel', rows: [
        { label: 'Defensa', from: '', to: `+${dec(CONFIG.fortMultPerLevel)}` },
        { label: 'Radio', from: '', to: `+${dist(CONFIG.fortRadiusPerLevel)} casillas` },
      ] };
      card.how = `Clic ${where}, en la frontera que quieras guardar. ${upHow}`;
      break;
    }
    case 'sam': {
      const hit = (lvl) => Math.min(CONFIG.samHitMax, CONFIG.samHitChance + CONFIG.samHitPerLevel * (lvl - 1) + (p.mods.samHit || 0));
      const shots = (lvl) => CONFIG.samShots + CONFIG.samShotsPerLevel * (lvl - 1);
      const reload = (lvl) => Math.round(CONFIG.samReload * (1 - CONFIG.samReloadPerLevel * (lvl - 1)));
      card.summary = 'Derriba las bombas enemigas que pasan cerca, también las que van a por tus vecinos.';
      card.gives = [
        { icon: 'alcance', label: 'Alcance', value: `${dist(game.samRange(1))} casillas` },
        { icon: 'diana', label: 'Salva', value: `${shots(1)} disparos`, note: `${pct(hit(1))} de acierto cada uno: si el primero falla, el segundo lo intenta` },
        { icon: 'reloj', label: 'Recarga', value: secs(reload(1)) },
      ];
      card.have = count ? `${count} ${count === 1 ? 'batería' : 'baterías'}${levels > count ? ` (${levels} niveles)` : ''}.` : 'Ninguna batería todavía.';
      card.next = { title: 'Nivel 1 → 2', rows: [
        { label: 'Alcance', from: dist(game.samRange(1)), to: dist(game.samRange(2)) },
        { label: 'Disparos por salva', from: `${shots(1)}`, to: `${shots(2)}` },
        { label: 'Acierto', from: pct(hit(1)), to: pct(hit(2)) },
        { label: 'Recarga', from: secs(reload(1)), to: secs(reload(2)) },
      ] };
      card.how = `Clic ${where}, cerca de lo que quieras proteger. ${upHow}`;
      break;
    }
    case 'warship': {
      card.tag = 'Unidad';
      card.summary = 'Un buque de guerra que vigila una zona del mar para siempre.';
      card.gives = [
        { icon: 'barco', label: 'Hunde', value: 'barcos y buques', note: 'enemigos que entren en su zona' },
        { icon: 'oro', label: 'Captura', value: 'mercantes', note: 'enemigos: su oro es tuyo' },
        { icon: 'escudo', label: 'Vida', value: `${CONFIG.warshipHp}` },
      ];
      card.have = !p.active.port ? 'Necesitas un puerto terminado.' : count ? `${count} ${count === 1 ? 'buque' : 'buques'} (hasta ${CONFIG.warshipsPerPort} por puerto).` : `Ningún buque todavía (hasta ${CONFIG.warshipsPerPort} por puerto).`;
      card.haveWarn = !p.active.port;
      card.how = 'Necesita un puerto. Clic en el mar donde patrullará: la zona ya no se puede cambiar.';
      break;
    }
    case 'silo': {
      card.summary = 'La lanzadera de las bombas.';
      card.gives = [
        { icon: 'bomba', label: 'Permite lanzar', value: 'bombas', note: 'atómicas, H y MIRV' },
        { icon: 'reloj', label: 'Recarga', value: secs(CONFIG.siloReload) },
      ];
      card.have = count ? `${count} ${count === 1 ? 'silo' : 'silos'}.` : 'Ningún silo todavía.';
      card.next = { title: 'Cada nivel', rows: [{ label: 'Recarga', from: '', to: `−${pct(CONFIG.siloReloadPerLevel)}` }] };
      card.how = `Clic ${where}. ${upHow}`;
      break;
    }
    case 'missile':
    case 'hbomb':
    case 'mirv': {
      card.tag = 'Bomba';
      const R = CONFIG.missileRadius;
      const silos = game.buildings.filter((b) => b.owner === p.id && b.kind === 'silo' && b.level > 0);
      const ready = silos.filter((b) => b.readyAt <= game.ticks).length;
      if (kind === 'missile') {
        card.summary = 'Arrasa una zona enemiga: las casillas quedan libres y el defensor pierde tropas.';
        card.gives = [{ icon: 'bomba', label: 'Radio', value: `${dist(R)} casillas` }];
      } else if (kind === 'hbomb') {
        card.summary = 'Como la atómica, pero arrasa una zona mucho mayor.';
        card.gives = [{ icon: 'bomba', label: 'Radio', value: `${dist(R * CONFIG.hbombRadius)} casillas`, note: `${dec(CONFIG.hbombRadius)} veces la atómica` }];
      } else {
        card.summary = 'Se divide en muchas cabezas que caen por todo el país enemigo.';
        card.gives = [{ icon: 'bomba', label: 'Cabezas', value: `${CONFIG.mirvWarheads}`, note: `de radio ${dist(R * CONFIG.mirvRadius)} cada una` }];
      }
      card.gives.push({ icon: 'tropas', label: 'Tropas del defensor', value: 'mueren', note: 'según las que tenga por casilla' });
      card.gives.push({ icon: 'escudo', label: 'Pueden derribarla', value: '', note: 'los antimisiles y el escudo de las capitales; dentro de las murallas de una capital no arrasa' });
      card.have = silos.length ? `${ready} de ${silos.length} ${silos.length === 1 ? 'silo listo' : 'silos listos'}.` : 'Necesitas un silo (Ataque · tecla G).';
      card.haveWarn = !ready;
      card.how = 'Clic en el objetivo enemigo, al alcance de un silo listo.';
      break;
    }
    default:
      card.summary = def.desc || '';
      card.how = `Clic ${where}.`;
  }
  // Amortización orientativa (DEV09): lo que tarda en devolver su oro, si da
  // un ingreso fijo (el pueblo; la mejora de la capital). Con la obra, aparte
  if (card.goldPerSec > 0 && card.cost > 0) {
    const pay = card.cost / card.goldPerSec;
    const build = (card.time * TICK_MS) / 1000;
    card.payback = { seconds: pay, withBuild: pay + build, note: card.paybackNote || '' };
  }
  return card;
}

/** «2 min 13 s» (amortizaciones y plazos largos). */
export function minSec(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  return m ? `${m} min${s % 60 ? ` ${s % 60} s` : ''}` : `${s} s`;
}

/** Una línea corta con lo principal (la bandeja del móvil). */
export function shortEffect(game, p, kind) {
  switch (kind) {
    case 'capUp': {
      const cap = p.capital;
      if (cap && cap.up >= MECH.capital.maxLevel) return 'Nivel máximo';
      return `Nivel ${(cap ? cap.up : 0) + 1}: +${pct(MECH.capital.gold)} oro`;
    }
    case 'village':
      return `+${formatNumber(MECH.village.gold * goldFactor(p) * PER_SEC)}/s · +${fmtTroops(MECH.village.cap * capFactor(p))}`;
    case 'city':
      return `+${fmtTroops(MECH.cityCapBonus * capFactor(p))} tropas`;
    case 'port':
      return 'Comercio';
    case 'factory':
      return `Trenes +${formatNumber(MECH.trainRewards.self)}`;
    case 'fort':
      return `Defensa ×${dec(CONFIG.fortDefenseMult)}`;
    case 'sam':
      return `Derriba bombas`;
    case 'warship':
      return 'Patrulla el mar';
    case 'silo':
      return 'Lanza bombas';
    case 'missile':
      return `Radio ${dist(CONFIG.missileRadius)}`;
    case 'hbomb':
      return `Radio ${dist(CONFIG.missileRadius * CONFIG.hbombRadius)}`;
    case 'mirv':
      return `${CONFIG.mirvWarheads} cabezas`;
    default:
      return '';
  }
}

/**
 * Bonos que tiene `p` ahora: los de los lugares de interés (los de un rato,
 * con lo que les queda, y los de para siempre, sumados) y los de su capital.
 * [{ id, icon, title, value, text, left }] (left: segundos, o null).
 */
/**
 * Ficha de un edificio tuyo ya construido (doc-2.4): su nivel, lo que gana
 * con el siguiente y si se puede mejorar ahora. Sale al tocarlo en el mapa.
 */
export function ownedCard(game, p, b) {
  const def = BUILDINGS[b.kind];
  const L = b.level || 0;
  const max = CONFIG.maxLevel;
  const next = Math.min(max, L + 1);
  // (doc-2.4) Desde el nivel 2 sube solo en cuanto tienes el oro (se puede pausar)
  const card = { kind: b.kind, name: def.name, level: L, max, upgrading: !!b.target, progress: b.target ? game.buildProgress(b) : 1, rows: [], cost: 0, ok: false, reason: '', time: 0, auto: L >= 2 && L < max, autoOn: !b.autoOff };
  if (b.kind === 'sam') {
    const hit = (lvl) => Math.min(CONFIG.samHitMax, CONFIG.samHitChance + CONFIG.samHitPerLevel * (lvl - 1) + (p.mods.samHit || 0));
    const shots = (lvl) => CONFIG.samShots + CONFIG.samShotsPerLevel * (lvl - 1);
    const reload = (lvl) => Math.round(CONFIG.samReload * (1 - CONFIG.samReloadPerLevel * (lvl - 1)));
    card.rows = [
      { label: 'Alcance', from: `${dist(game.samRange(L || 1))} cas.`, to: `${dist(game.samRange(next))} cas.` },
      { label: 'Disparos por salva', from: `${shots(L || 1)}`, to: `${shots(next)}` },
      { label: 'Acierto', from: pct(hit(L || 1)), to: pct(hit(next)) },
      { label: 'Recarga', from: secs(reload(L || 1)), to: secs(reload(next)) },
    ];
  } else if (b.kind === 'fort') {
    const mult = (lvl) => CONFIG.fortDefenseMult + CONFIG.fortMultPerLevel * (lvl - 1);
    card.rows = [
      { label: 'Defensa', from: `×${dec(mult(L || 1))}`, to: `×${dec(mult(next))}` },
      { label: 'Radio', from: `${dist(game.fortRadius(L || 1))} cas.`, to: `${dist(game.fortRadius(next))} cas.` },
    ];
  } else if (b.kind === 'factory') {
    card.rows = [
      { label: 'Alcance de las vías', from: `${dist(game.railRange(L || 1))} cas.`, to: `${dist(game.railRange(next))} cas.` },
      { label: 'Trenes en sus vías', from: `+${pct(CONFIG.trainLevelBoost * ((L || 1) - 1))}`, to: `+${pct(CONFIG.trainLevelBoost * (next - 1))}` },
    ];
  } else if (b.kind === 'silo') {
    const r = (lvl) => Math.round(CONFIG.siloReload * (1 - CONFIG.siloReloadPerLevel * (lvl - 1)));
    card.rows = [{ label: 'Recarga', from: secs(r(L || 1)), to: secs(r(next)) }];
  } else {
    const c = buildingCard(game, p, b.kind);
    card.rows = c.next ? c.next.rows.map((r) => ({ label: r.label, from: '', to: r.to })) : [];
  }
  if (L >= max) {
    card.reason = 'Nivel máximo';
    return card;
  }
  if (b.target) {
    card.reason = 'En obras';
    return card;
  }
  const check = game.canBuild(p, b.kind, b.tile);
  card.cost = check.cost ?? game.upgradeCost(p, b);
  card.ok = !!check.ok && check.upgrade === b;
  card.reason = check.ok ? '' : check.reason;
  card.time = buildTicks(p, b.kind, true);
  return card;
}

export function activeBonuses(game, p) {
  const out = [];
  const cap = p.capital;
  if (cap && cap.up > 0 && game.buildingAt.get(cap.tile) === cap) {
    const pk = capitalPerks(cap.up);
    const gold = MECH.capital.gold * cap.up + pk.gold;
    const perks = MECH.capital.perks.filter((x) => x.level <= cap.up).map((x) => x.text);
    out.push({ id: 'capital', icon: '🏰', title: `Capital nivel ${cap.up}`, value: `+${pct(gold)} oro`, text: `Tu capital a nivel ${cap.up}: +${pct(gold)} de oro pasivo y banco de tropas del ${pct(bankShare(cap.up))} de tu techo.${perks.length ? ` Premios: ${perks.join('; ')}.` : ''}`, left: null });
  }
  for (const b of p.buffs || []) {
    const left = Math.max(0, Math.ceil(((b.until - game.ticks) * TICK_MS) / 1000));
    if (left <= 0) continue;
    const def = LUGARES[b.kind];
    out.push({ id: `buff-${b.kind}-${b.until}`, icon: def.icon, title: def.name, value: def.short || '', text: `${def.desc}.`, left, total: Math.round(((def.ticks || 0) * TICK_MS) / 1000) });
  }
  // (doc-2.3) Puntos estratégicos activos: su efecto mientras los tengas
  const POI_ICON = { industria: '⚙️', puerto: '⚓', paso: '⛰️' };
  const POI_SHORT = { industria: '+15 % oro', puerto: '+1 barco', paso: 'Def. ×1,6' };
  for (const pt of game.points || []) {
    if (pt.kind === 'capital' || game.owner[pt.tile] !== p.id) continue;
    const T = POI_TYPES[pt.kind];
    if (pt.active === p.id) out.push({ id: `pt-${pt.id}`, icon: POI_ICON[pt.kind] || '⭐', title: pt.name, value: POI_SHORT[pt.kind] || T.short, text: `${T.desc}. Guarnición ×${POI.garrisonMult} a su alrededor.`, left: null });
  }
  const perm = p.permMods || {};
  const permNames = { gold: 'de oro', cap: 'de techo de tropas', growth: 'de crecimiento' };
  const permShort = { gold: 'oro', cap: 'techo', growth: 'crecim.' };
  for (const [k, v] of Object.entries(perm)) {
    if (!v) continue;
    const src = Object.values(LUGARES).filter((d) => d.perm && d.perm[k]);
    const icon = src[0] ? src[0].icon : '⭐';
    out.push({ id: `perm-${k}`, icon, title: 'Para siempre', value: `+${pct(v)} ${permShort[k] || k}`, text: `Lugares de interés tomados: +${pct(v)} ${permNames[k] || k} para el resto de la partida.`, left: null });
  }
  return out;
}
