// El ritmo de las monedas (10-dic-2026): un jugador nuevo, partida a partida,
// con el código real de la economía (partidas, misiones, gestas, niveles,
// cofres y temporada). Antes juntaba 3.840 monedas en sus tres primeras
// partidas y, en un mes de tres al día, más de lo que cuesta toda la tienda.
// Estas pruebas fijan el ritmo de ahora para que no vuelva a dispararse (ni
// se quede en nada) al tocar el catálogo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENTS, defaultProfile } from '../src/profile.js';
import { saldo } from '../src/cartera.js';
import { abrirCofre, abrirSuministros, cofresPendientes, reclamarTodo, registrarPartida } from '../src/economia.js';
import {
  BONUS_DIARIO, BONUS_SEMANAL, COFRES, COMPENSACION_REPETIDO, ECONOMIA, GESTA_MAX, LIMITES_RECLAMO, MISIONES_DIARIAS, MISIONES_SEMANALES, PRECIOS, TEMPORADA,
  monedasGesta, monedasPartida, premioNivel, premioTemporada,
} from '../src/catalogo.js';
import { catalogoTienda } from '../src/tienda.js';

globalThis.localStorage = undefined;

const TIENDA = catalogoTienda().reduce((a, e) => a + e.precio, 0);
const DIA = 86400000;

// Lo que deja una partida corriente (el resumen que anota el juego)
const victoria = (i) => ({
  won: true, alliedWin: false, place: 1, of: 30, seconds: 900 + (i % 5) * 120, survivedSeconds: 900 + (i % 5) * 120, maxShare: 0.55 + (i % 4) * 0.05,
  kills: 6 + (i % 6), built: 12 + (i % 9), citiesBuilt: 4, alliances: i % 3 === 0 ? 1 : 0, mapSize: i % 4 === 0 ? 'mundo' : 'mediano', capitalsTaken: 1 + (i % 3),
  landings: 1 + (i % 4), pointsTaken: 2 + (i % 3), missiles: i % 3, maxCities: 4 + (i % 3), maxFactories: 2 + (i % 3), maxGold: 1500000 + (i % 5) * 600000, techs: 3,
  pacts: i % 2, loot: 150000, sunk: i % 3, online: i % 6 === 5, alive: true, ended: true, rivals: 29, curve: [], victory: 'conquista', betrayals: 0,
});
const derrota = (i) => ({
  won: false, alliedWin: false, place: 6 + (i % 9), of: 30, seconds: 500 + (i % 4) * 100, survivedSeconds: 500 + (i % 4) * 100, maxShare: 0.06 + (i % 4) * 0.03,
  kills: i % 3, built: 5 + (i % 5), citiesBuilt: 2, alliances: i % 2, mapSize: 'mediano', capitalsTaken: 0, landings: i % 2, pointsTaken: i % 2, missiles: 0, maxCities: 2,
  maxFactories: 1, maxGold: 300000, techs: 1, pacts: 0, loot: 0, sunk: 0, online: false, alive: false, ended: true, rivals: 29, curve: [], betrayals: 0,
});

/**
 * Un jugador nuevo que juega `alDia` partidas durante `dias` días, gana las
 * que diga `gana(i)`, recoge todo lo que puede, abre sus cofres y el de
 * suministros dos veces al día. → monedas tras cada partida y de dónde salen.
 */
function jugar(alDia, dias, gana) {
  const p = defaultProfile();
  const t0 = new Date(2026, 11, 14, 18, 0, 0).getTime(); // un lunes por la tarde
  const tras = [];
  let n = 0;
  for (let d = 0; d < dias; d++) {
    for (let j = 0; j < alDia; j++) {
      const t = t0 + d * DIA + j * 1800000;
      registrarPartida(p, gana(n) ? victoria(n) : derrota(n), t);
      n++;
      reclamarTodo(p, t + 1000);
      for (const c of cofresPendientes(p)) abrirCofre(p, c.ref, t + 2000);
      if (j === 0 || j === alDia - 1) abrirSuministros(p, t + 3000 + j * 4 * 3600000);
      tras.push(saldo(p));
    }
  }
  const fuentes = {};
  for (const [ref, v] of Object.entries(p.cartera.refs)) {
    if (!(v[0] > 0)) continue;
    const k = ref.split(':')[0];
    fuentes[k] = (fuentes[k] || 0) + v[0];
  }
  return { p, tras, fuentes, total: saldo(p) };
}

const mitad = (i) => i % 2 === 1;

test('la partida paga lo de siempre: 10 por jugarla y, aparte, el puesto', () => {
  assert.deepEqual(ECONOMIA.partida, { valida: 10, top10: 15, top3: 30, victoria: 60 });
  assert.equal(monedasPartida(victoria(0)).total, 70);
  assert.equal(monedasPartida(derrota(0)).total, 25, 'sexto de 30: entre los 10 primeros');
});

test('las tres primeras partidas no dan para un objeto épico', () => {
  const { tras } = jugar(3, 1, mitad);
  const epicoBarato = Math.min(...catalogoTienda().filter((e) => e.rareza === 'epico').map((e) => e.precio));
  assert.ok(tras[2] < 1000, `tras 3 partidas: ${tras[2]} (antes, 3.840)`);
  assert.ok(tras[2] < epicoBarato * 2, 'ni para dos épicos baratos');
  assert.ok(tras[2] >= 300, `y tampoco se queda en nada: ${tras[2]}`);
});

test('un mes de tres partidas al día da para un tercio largo de la tienda, no para toda', () => {
  const { total, tras, fuentes } = jugar(3, 30, mitad);
  assert.ok(total > TIENDA * 0.25 && total < TIENDA * 0.45, `un mes: ${total} de ${TIENDA} (antes, 45.940)`);
  // La primera semana (21 partidas) no llega para dos legendarios
  const legendario = Math.max(...catalogoTienda().map((e) => e.precio));
  assert.ok(tras[20] < legendario * 1.5, `primera semana: ${tras[20]}`);
  // Lo que más da es jugar: la partida, por delante de cualquier otra fuente
  const partida = fuentes.partida;
  for (const [k, v] of Object.entries(fuentes)) if (k !== 'partida') assert.ok(v < partida, `${k} (${v}) da más que las partidas (${partida})`);
});

test('con una partida al día, un objeto legendario es cosa de semanas', () => {
  const { total } = jugar(1, 30, (i) => i % 4 === 3);
  const legendario = Math.max(...catalogoTienda().map((e) => e.precio));
  assert.ok(total > legendario * 0.8 && total < legendario * 1.6, `un mes a una partida al día: ${total}`);
});

test('las gestas son un extra, no el grueso: todas juntas, menos del 15 % de la tienda', () => {
  const todas = ACHIEVEMENTS.reduce((a, g) => a + monedasGesta(g), 0);
  assert.ok(todas < TIENDA * 0.15, `todas las gestas: ${todas}`);
  for (const g of ACHIEVEMENTS) {
    const m = monedasGesta(g);
    assert.ok(m >= 10 && m <= GESTA_MAX && m % 5 === 0, `${g.id}: ${m}`);
  }
  assert.equal(LIMITES_RECLAMO.gesta, GESTA_MAX);
  // Ninguna gesta sola paga un objeto de la tienda de los caros
  assert.ok(GESTA_MAX < PRECIOS.barcos.poco);
});

test('misiones, niveles, cofres y temporada: cada premio, pequeño frente a lo que cuesta un objeto', () => {
  const barato = Math.min(...catalogoTienda().map((e) => e.precio));
  // Un día entero de misiones no paga ni el objeto más barato; una semana entera, sí
  const dia = Math.max(...MISIONES_DIARIAS.map((m) => m.coins)) * 3 + BONUS_DIARIO;
  assert.ok(dia < barato, `un día de misiones como mucho: ${dia}`);
  const semana = MISIONES_SEMANALES.reduce((a, m) => a + m.coins, 0) + BONUS_SEMANAL;
  assert.ok(semana > barato && semana < 800, `la semana: ${semana}`);
  // Subir de nivel: poco, y el rango, un extra
  assert.equal(premioNivel(2).monedas, ECONOMIA.nivel);
  assert.ok(ECONOMIA.nivel <= 20);
  assert.ok(premioNivel(100).monedas <= 400);
  // El camino entero de la temporada, menos que un objeto raro del mapa
  let camino = 0;
  for (let k = 1; k <= TEMPORADA.pasos; k++) camino += premioTemporada(k).monedas;
  assert.ok(camino < PRECIOS.barcos.raro, `camino de la temporada: ${camino}`);
  assert.equal(LIMITES_RECLAMO.temporada, Math.max(...Array.from({ length: TEMPORADA.pasos }, (_, i) => premioTemporada(i + 1).monedas)));
  // Cofres: el gratis de cada 4 horas da calderilla y rara vez un objeto
  assert.ok(COFRES.suministros.monedas[1] <= 30 && COFRES.suministros.probObjeto <= 0.05);
  for (const c of Object.values(COFRES)) assert.ok(c.monedas[1] <= 150, `${c.id}: ${c.monedas}`);
  // Un repetido no devuelve más de una pequeña parte de lo que vale
  for (const [r, m] of Object.entries(COMPENSACION_REPETIDO)) assert.ok(m <= PRECIOS.emoji[r] / 2, `repetido ${r}: ${m}`);
});
