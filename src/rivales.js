// Rivales en línea durante el despliegue: los otros jugadores humanos de la
// partida y dónde han elegido empezar, para verlos en el mapa, en el minimapa
// y en el panel del despliegue. Contra la IA no hay ninguno. (Tu compañero en
// el cooperativo no cuenta: comparte tu nación.)

/** Los otros jugadores humanos vivos. */
export function onlineRivals(game, me = game?.human) {
  const out = [];
  if (!game || !game.players) return out;
  for (const p of game.players) if (p && p.isHuman && p.alive && p !== me) out.push(p);
  return out;
}

/** ¿Ya tiene sitio? (puede cambiarlo mientras dure el despliegue) */
export const hasSpawn = (p) => !!(p && p.spawned && p.spawnTile >= 0);

/** Cuántos rivales tienen ya su salida y cuántos siguen eligiendo. */
export function rivalSpawnCount(game, me = game?.human) {
  let placed = 0;
  let choosing = 0;
  for (const p of onlineRivals(game, me)) {
    if (hasSpawn(p)) placed++;
    else choosing++;
  }
  return { placed, choosing, total: placed + choosing };
}

/** Línea del panel del despliegue ('' si juegas solo contra la IA). */
export function rivalSpawnText({ placed, choosing, total }) {
  if (!total) return '';
  if (!choosing) return total === 1 ? 'Tu rival ya ha elegido su sitio' : `Los ${total} rivales ya han elegido su sitio`;
  if (!placed) return total === 1 ? 'Tu rival aún está eligiendo' : `${total} rivales eligiendo sitio`;
  return `${placed} ${placed === 1 ? 'rival colocado' : 'rivales colocados'} · ${choosing} eligiendo`;
}

/** Nombre corto para la etiqueta del mapa (con «…» si es muy largo). */
export function shortName(name, max = 16) {
  const s = String(name ?? '').trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}
