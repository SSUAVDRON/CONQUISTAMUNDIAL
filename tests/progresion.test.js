// Progresión y economía de la cuenta (doc-2.5): monedero con referencias,
// reclamaciones sin duplicados, misiones con plazo, cofres, temporada,
// impulsos, compras, migración de perfiles de antes y unión de dispositivos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultProfile, levelInfo, mergeProfiles, normalizeProfile } from '../src/profile.js';
import { gastar, ingresar, movimientos, saldo, unirCarteras } from '../src/cartera.js';
import {
  abrirCofre, abrirSuministros, comprar, contenidoCofre, cofresPendientes, diaDe, disponibles, estadoSuministros, gestasCercanas, impulsoActivo,
  reclamar, reclamarTodo, recompensasDiarias, recompensasNivel, recompensasSemanales, recompensasTemporada, registrarPartida, semanaDe, temporadaDe, usarCarteraRemota,
} from '../src/economia.js';
import {
  BONUS_DIARIO, BONUS_SEMANAL, COFRES, ECONOMIA, LIMITES_RECLAMO, MISIONES_DIARIAS, MISIONES_SEMANALES, TEMPORADA, monedasGesta, partidaValida, premioNivel, rangoDe, temporadaEn, xpParaNivel,
} from '../src/catalogo.js';
import { catalogoTienda, diaTienda, tiendaDelDia } from '../src/tienda.js';

globalThis.localStorage = undefined;
const H = 3600000;
const T0 = new Date(2026, 10, 18, 12, 0, 0).getTime(); // miércoles a mediodía (hora local)

function partida(over = {}) {
  return {
    won: false, alliedWin: false, mapSize: 'mediano', seconds: 600, maxShare: 0.1, kills: 0, built: 2, landings: 0, alliances: 0,
    betrayals: 0, maxGold: 0, maxCities: 0, online: false, alive: false, ended: true, survivedSeconds: 600, rivals: 25, place: 12, of: 40, ...over,
  };
}

const conMonedas = (n) => {
  const p = defaultProfile();
  p.stats.monedasGanadas = n;
  p.monedas = n;
  return p;
};

test('monedero: una referencia se cobra una vez; los gastos nunca dejan saldo negativo', () => {
  const p = defaultProfile();
  assert.equal(ingresar(p, 'nivel:2', 50, T0), 50);
  assert.equal(ingresar(p, 'nivel:2', 50, T0), 0, 'la misma referencia no vuelve a cobrarse');
  assert.equal(saldo(p), 50);
  assert.equal(gastar(p, 'compra:x', 80, T0), false, 'sin saldo no se gasta');
  assert.equal(saldo(p), 50);
  assert.equal(gastar(p, 'compra:x', 30, T0), true);
  assert.equal(gastar(p, 'compra:x', 10, T0), false, 'la misma compra no se cobra dos veces');
  assert.equal(saldo(p), 20);
  // Las que crecen (las partidas del día en un dispositivo) acumulan
  ingresar(p, 'partida:2026-11-18:aa', 10, T0, { acumular: true });
  ingresar(p, 'partida:2026-11-18:aa', 70, T0, { acumular: true });
  assert.deepEqual(p.cartera.refs['partida:2026-11-18:aa'], [80, T0]);
  assert.equal(saldo(p), 100);
  const mov = movimientos(p);
  assert.ok(mov.some((m) => m.ref === 'compra:x' && m.importe === -30));
});

test('unir dos dispositivos suma lo de cada uno sin perder ni duplicar', () => {
  const base = defaultProfile();
  ingresar(base, 'nivel:2', 50, T0);
  const a = structuredClone(base);
  const b = structuredClone(base);
  // Cada uno reclama algo distinto, los dos reclaman lo mismo, y cada uno juega partidas
  ingresar(a, 'gesta:veterano', 380, T0 + H);
  ingresar(b, 'diaria:2026-11-18:d_jugar2', 50, T0 + H);
  ingresar(a, 'nivel:3', 50, T0 + 2 * H);
  ingresar(b, 'nivel:3', 50, T0 + 3 * H);
  ingresar(a, 'partida:2026-11-18:aa', 30, T0, { acumular: true });
  ingresar(b, 'partida:2026-11-18:bb', 70, T0, { acumular: true });
  gastar(b, 'compra:titulo:grande', 100, T0 + 4 * H);
  const w = unirCarteras(a, b, T0 + 5 * H);
  const esperado = 50 + 380 + 50 + 50 + 30 + 70;
  assert.equal(w.ganadas, esperado);
  assert.equal(w.gastadas, 100);
  assert.deepEqual(unirCarteras(b, a, T0 + 5 * H).ganadas, esperado, 'da igual el orden');
  // Unir otra vez con el resultado no cambia nada
  const m = structuredClone(a);
  m.cartera = w.cartera;
  m.stats.monedasGanadas = w.ganadas;
  m.stats.monedasGastadas = w.gastadas;
  assert.equal(unirCarteras(m, b, T0 + 5 * H).ganadas, esperado);
  assert.equal(unirCarteras(m, a, T0 + 5 * H).ganadas, esperado);
  // Lo de fuera de la ventana no se cuenta otra vez (una copia pudo haberlo borrado ya)
  const viejo = structuredClone(a);
  delete viejo.cartera.refs['gesta:veterano'];
  assert.equal(unirCarteras(viejo, a, T0 + 60 * 24 * H).ganadas, a.stats.monedasGanadas);
});

test('perfil de antes: conserva nivel, monedas, gestas y objetos; lo ya cobrado no se repite', () => {
  const viejo = { xp: 60 * 8 ** 2 + 10, monedas: 420, stats: { monedasGanadas: 900, monedasGastadas: 480, partidas: 12 }, logros: { primera_partida: 5, veterano: 9 }, comprados: { 'titulo:temible': 3 } };
  const p = normalizeProfile(viejo);
  assert.equal(levelInfo(p.xp).level, 9);
  assert.equal(p.monedas, 420);
  assert.ok(p.comprados['titulo:temible']);
  assert.equal(p.economia, 2);
  // Ni premios de nivel ni de gestas pendientes: ya se dieron con el sistema de antes
  const disp = disponibles(p, T0);
  assert.equal(disp.filter((x) => x.grupo === 'nivel' || x.grupo === 'gesta').length, 0);
  // Pero el siguiente nivel sí se reclama
  p.xp = xpParaNivel(10);
  const n10 = disponibles(p, T0).find((x) => x.ref === 'nivel:10');
  assert.ok(n10);
  assert.equal(n10.monedas, premioNivel(10).monedas);
  assert.equal(n10.cofre, 'comandante');
  // Migrar dos veces no cambia nada
  assert.deepEqual(normalizeProfile(p).cartera, p.cartera);
});

test('partida válida: 10 monedas + la mejor bonificación; abandonos, cortas e inactivas no dan', () => {
  assert.equal(partidaValida(partida()), true);
  assert.equal(partidaValida(partida({ interrupted: true })), false);
  assert.equal(partidaValida(partida({ seconds: 120 })), false);
  assert.equal(partidaValida(partida({ seconds: 120, won: true })), true, 'una victoria rápida sí cuenta');
  assert.equal(partidaValida(partida({ alive: true, ended: false })), false, 'abandonar en pie');
  assert.equal(partidaValida(partida({ built: 0, maxShare: 0.001 })), false, 'sin hacer nada');
  const p = defaultProfile();
  const r1 = registrarPartida(p, partida(), T0);
  assert.equal(r1.coins, 10);
  const r2 = registrarPartida(p, partida({ won: true }), T0 + 1);
  assert.equal(r2.coins, 10 + ECONOMIA.partida.victoria);
  const r3 = registrarPartida(p, partida({ place: 2, of: 30 }), T0 + 2);
  assert.equal(r3.coins, 10 + ECONOMIA.partida.top3);
  const r4 = registrarPartida(p, partida({ interrupted: true }), T0 + 3);
  assert.equal(r4.coins, 0);
  assert.equal(saldo(p), 10 + 70 + 40);
  // Ninguna partida pasa del límite que acepta el servidor
  assert.ok(10 + ECONOMIA.partida.victoria <= LIMITES_RECLAMO.partida);
});

test('tope diario de partidas con monedas (contra el «farmeo»)', () => {
  const p = defaultProfile();
  let total = 0;
  for (let i = 0; i < ECONOMIA.partidasDiaMax + 3; i++) total += registrarPartida(p, partida(), T0 + i).coins;
  assert.equal(total, 10 * ECONOMIA.partidasDiaMax);
  assert.equal(registrarPartida(p, partida(), T0 + 99).topeDiario, true);
  // Al día siguiente vuelve a dar
  assert.equal(registrarPartida(p, partida(), T0 + 24 * H).coins, 10);
});

test('misiones del día: tres, las mismas todo el día; se reclaman una vez y dan su bonus', () => {
  const p = defaultProfile();
  p.xp = xpParaNivel(6);
  const d = diaDe(p, T0);
  assert.equal(d.retos.length, 3);
  assert.equal(new Set(d.retos).size, 3);
  assert.deepEqual(diaDe(p, T0 + H).retos, d.retos);
  // Una partida que lo cumple todo
  const r = registrarPartida(p, partida({
    won: true, kills: 9, built: 12, maxShare: 0.4, capitalsTaken: 2, alliances: 1, landings: 3, missiles: 2, pointsTaken: 3, survivedSeconds: 900, online: true, place: 1, of: 40,
  }), T0);
  assert.equal(r.misiones.filter((m) => m.tipo === 'diaria').length, 3);
  const dia = recompensasDiarias(p, T0);
  const listas = dia.filter((x) => x.estado === 'disponible');
  assert.equal(listas.length, 4, 'las tres y el bonus');
  const antes = saldo(p);
  for (const x of listas) assert.ok(reclamar(p, x.ref, T0));
  const suma = listas.reduce((s, x) => s + x.monedas, 0);
  assert.equal(saldo(p), antes + suma);
  assert.ok(listas.some((x) => x.bonus && x.monedas === BONUS_DIARIO));
  // Otra vez: nada
  for (const x of listas) assert.equal(reclamar(p, x.ref, T0), null);
  assert.equal(saldo(p), antes + suma);
  for (const x of listas) assert.ok(x.monedas <= LIMITES_RECLAMO[x.ref.split(':')[0]]);
});

test('plazo de gracia: lo hecho se reclama hasta 3 días después; luego desaparece', () => {
  const p = defaultProfile();
  const d = diaDe(p, T0);
  d.ref.p[d.retos[0]] = 99;
  const ref = `diaria:${d.key}:${d.retos[0]}`;
  const dos = T0 + 2 * 24 * H;
  assert.ok(recompensasDiarias(p, dos).some((x) => x.ref === ref && x.estado === 'disponible'), 'dos días después sigue');
  // Las no hechas de días pasados no se enseñan
  assert.equal(recompensasDiarias(p, dos).filter((x) => x.dia === d.key && x.estado === 'bloqueada').length, 0);
  const cinco = T0 + 5 * 24 * H;
  registrarPartida(p, partida(), cinco); // limpia lo caducado
  assert.equal(recompensasDiarias(p, cinco).some((x) => x.ref === ref), false);
  assert.equal(reclamar(p, ref, cinco), null);
});

test('misiones de la semana: las cinco, su bonus con cofre de campaña y «12 misiones diarias»', () => {
  const p = defaultProfile();
  const s = semanaDe(p, T0);
  for (const m of MISIONES_SEMANALES) s.ref.p[m.id] = m.need;
  const sem = recompensasSemanales(p, T0).filter((x) => x.estado === 'disponible');
  assert.equal(sem.length, MISIONES_SEMANALES.length + 1);
  const bonus = sem.find((x) => x.bonus);
  assert.equal(bonus.monedas, BONUS_SEMANAL);
  assert.equal(bonus.cofre, 'campana');
  const got = reclamarTodo(p, T0);
  assert.ok(got.monedas >= BONUS_SEMANAL);
  assert.equal(cofresPendientes(p).length, 1);
  // Las diarias cuentan para la semanal
  const q = defaultProfile();
  const sq = semanaDe(q, T0);
  sq.ref.p.s_diarias12 = 11;
  const dq = diaDe(q, T0);
  for (const id of dq.retos) dq.ref.p[id] = MISIONES_DIARIAS.find((m) => m.id === id).need - 1;
  registrarPartida(q, partida({ won: true, kills: 9, built: 12, maxShare: 0.4, capitalsTaken: 2, alliances: 1, landings: 3, missiles: 2, pointsTaken: 3, survivedSeconds: 900, online: true, place: 1, of: 40 }), T0);
  assert.equal(semanaDe(q, T0).p.s_diarias12, 12);
});

test('niveles: cada uno da su premio; el rango nuevo, el suyo; los redondos, un cofre', () => {
  const p = defaultProfile();
  p.xp = xpParaNivel(5) + 1;
  const niv = recompensasNivel(p);
  assert.deepEqual(niv.map((x) => x.nivel), [2, 3, 4, 5]);
  const n5 = niv.find((x) => x.nivel === 5);
  assert.equal(n5.rango.id, 'soldado');
  assert.equal(n5.monedas, ECONOMIA.nivel + rangoDe(5).premio);
  assert.equal(n5.cofre, 'comandante');
  const r = reclamarTodo(p, T0);
  assert.equal(r.recogidas.filter((x) => x.grupo === 'nivel').length, 4);
  assert.equal(cofresPendientes(p).length, 1);
  // Al subir de rango en una partida, se avisa
  const q = defaultProfile();
  q.xp = xpParaNivel(5) - 5;
  assert.equal(registrarPartida(q, partida(), T0).rango.id, 'soldado');
});

test('gestas: se consiguen jugando y se reclaman con su premio (de 10 a 250)', () => {
  const p = defaultProfile();
  const r = registrarPartida(p, partida({ won: true }), T0);
  assert.ok(r.achievements.some((a) => a.id === 'primera_victoria'));
  const g = disponibles(p, T0).find((x) => x.ref === 'gesta:primera_victoria');
  assert.ok(g);
  assert.equal(g.monedas, monedasGesta(r.achievements.find((a) => a.id === 'primera_victoria')));
  assert.ok(g.monedas >= 10 && g.monedas <= 250);
  // Las tres más cercanas empiezan por las que se pueden recoger
  assert.equal(gestasCercanas(p)[0].estado, 'disponible');
  assert.ok(reclamar(p, g.ref, T0));
  assert.equal(reclamar(p, g.ref, T0), null);
});

test('cofres: contenido con las probabilidades del catálogo; repetidos, a monedas; se anota antes de verlo', () => {
  const p = defaultProfile();
  // El mismo cofre da lo mismo en cualquier dispositivo
  assert.deepEqual(contenidoCofre(p, 'comandante', 'x'), contenidoCofre(p, 'comandante', 'x'));
  // Un cofre de comandante siempre trae objeto; si ya lo tienes, monedas según su rareza
  const c = contenidoCofre(p, 'comandante', 'nivel:10');
  assert.ok(c.objeto && c.rareza);
  p.comprados[c.objeto] = 1;
  const rep = contenidoCofre(p, 'comandante', 'nivel:10');
  assert.equal(rep.repetido, true);
  assert.ok(rep.compensacion > 0);
  assert.equal(rep.total, rep.monedas + rep.compensacion);
  // Las rarezas que pueden salir existen en la tienda (o se compensan)
  const rarezas = new Set(catalogoTienda().map((e) => e.rareza));
  for (const def of Object.values(COFRES)) for (const r of Object.keys(def.probabilidades)) assert.ok(rarezas.has(r), `${def.id}: no hay objetos ${r}`);
  for (const def of Object.values(COFRES)) assert.ok(Math.abs(Object.values(def.probabilidades).reduce((s, x) => s + x, 0) - 1) < 1e-9);
  // Abrir uno pendiente: monedas y objeto quedan anotados; no se abre dos veces
  const q = defaultProfile();
  q.xp = xpParaNivel(5);
  reclamarTodo(q, T0);
  const [cof] = cofresPendientes(q);
  const res = abrirCofre(q, cof.ref, T0);
  assert.ok(res.total > 0);
  assert.ok(q.cartera.refs[`cofre:${cof.ref}`]);
  if (res.objeto && !res.repetido) assert.ok(q.comprados[res.objeto]);
  assert.equal(abrirCofre(q, cof.ref, T0), null);
  assert.equal(cofresPendientes(q).length, 0);
});

test('cofre de suministros: lleno al empezar, cada 4 horas, y un reloj adelantado no lo llena antes', () => {
  const p = defaultProfile();
  assert.equal(estadoSuministros(p, T0).full, true);
  const a = abrirSuministros(p, T0);
  assert.ok(a.total >= COFRES.suministros.monedas[0]);
  assert.equal(abrirSuministros(p, T0 + H), null);
  assert.equal(estadoSuministros(p, T0 + 2 * H).full, false);
  assert.ok(Math.abs(estadoSuministros(p, T0 + 2 * H).msLeft - 2 * H) < 5);
  assert.ok(abrirSuministros(p, T0 + 4 * H));
  // Fecha del futuro: cuenta desde ahora
  p.cofre = T0 + 100 * H;
  assert.equal(estadoSuministros(p, T0 + 5 * H).full, false);
});

test('temporada: la experiencia avanza el camino; al cambiar, lo pendiente se reclama 3 días más', () => {
  const p = defaultProfile();
  const t1 = temporadaEn(T0);
  const tp = temporadaDe(p, T0);
  assert.equal(tp.id, t1.id);
  tp.xp = TEMPORADA.xpPorPaso * 3 + 10;
  const pasos = recompensasTemporada(p, T0).filter((x) => x.grupo === 'temporada' && x.estado === 'disponible');
  assert.deepEqual(pasos.map((x) => x.paso), [1, 2, 3]);
  const despues = t1.fin + 24 * H;
  const nueva = temporadaDe(p, despues);
  assert.notEqual(nueva.id, t1.id);
  assert.equal(nueva.xp, 0, 'solo se reinicia el progreso de la temporada');
  assert.ok(recompensasTemporada(p, despues).some((x) => x.ref === `temporada:${t1.id}:3` && x.estado === 'disponible'));
  assert.equal(recompensasTemporada(p, t1.fin + 5 * 24 * H).some((x) => x.ref.startsWith(`temporada:${t1.id}:`)), false);
});

/** Lo que hoy (en `t`) se vende a su precio, como en catalogoTienda(). */
const enVentaHoy = (t) => tiendaDelDia(diaTienda(t)).enVenta.map((key) => catalogoTienda().find((e) => e.key === key));

test('tienda: compra con el precio del catálogo, nunca en negativo; los impulsos suben la experiencia', async () => {
  const [e] = enVentaHoy(T0).filter((x) => x.precio > 0);
  const p = conMonedas(e.precio - 1);
  assert.equal((await comprar(p, e.key, T0)).ok, false);
  p.stats.monedasGanadas = e.precio + 7;
  const ok = await comprar(p, e.key, T0);
  assert.equal(ok.ok, true);
  assert.equal(saldo(p), 7);
  assert.ok(p.comprados[e.key]);
  assert.equal((await comprar(p, e.key, T0)).ok, false, 'no se compra dos veces');
  // Impulso: dos compras alargan el tiempo; la partida da más experiencia
  const q = conMonedas(2000);
  assert.ok((await comprar(q, 'impulso:xp2_1h', T0)).ok);
  assert.ok((await comprar(q, 'impulso:xp2_1h', T0 + 1)).ok);
  assert.equal(impulsoActivo(q, T0 + 90 * 60000).mult, 2);
  assert.equal(impulsoActivo(q, T0 + 3 * H), null);
  const sin = defaultProfile();
  const x1 = registrarPartida(sin, partida(), T0).xp;
  const x2 = registrarPartida(q, partida(), T0).xp;
  assert.equal(x2, x1 * 2);
});

test('con cuenta: el servidor cobra primero y se le avisa de cada reclamación', async () => {
  const llamadas = [];
  const remota = {
    disponible: true,
    ultimo: { saldo: 500 },
    reclamar: (x) => (llamadas.push(['reclamar', x]), Promise.resolve({ ok: true })),
    comprar: async (x) => {
      llamadas.push(['comprar', x]);
      if (x.objeto === 'nada') throw new Error('No tienes monedas suficientes.');
      return { ok: true, saldo: 0 };
    },
  };
  usarCarteraRemota(remota);
  try {
    const p = defaultProfile();
    registrarPartida(p, partida({ won: true }), T0);
    assert.ok(llamadas.some(([k, x]) => k === 'reclamar' && x.ref.startsWith('partida:') && x.importe === 70));
    reclamar(p, 'gesta:primera_victoria', T0);
    assert.ok(llamadas.some(([k, x]) => k === 'reclamar' && x.ref === 'gesta:primera_victoria'));
    // La compra la decide el servidor (aunque la copia local tenga menos)
    const [e] = enVentaHoy(T0).filter((x) => x.precio > 0 && x.precio <= 500);
    const r = await comprar(p, e.key, T0);
    assert.equal(r.ok, true);
    assert.ok(p.comprados[e.key]);
    assert.ok(llamadas.some(([k, x]) => k === 'comprar' && x.objeto === e.key));
    assert.ok(saldo(p) >= 0, 'la copia local nunca queda en negativo');
  } finally {
    usarCarteraRemota(null);
  }
});

test('unir perfiles: misiones, cofres, temporada y monedas de los dos dispositivos', (t) => {
  // (solo se unen los movimientos de las últimas semanas: con la fecha de verdad, esta prueba caducaba)
  t.mock.timers.enable({ apis: ['Date'], now: T0 });
  const base = defaultProfile();
  base.xp = xpParaNivel(5);
  const a = structuredClone(base);
  const b = structuredClone(base);
  a.actualizado = 2;
  b.actualizado = 1;
  reclamar(a, 'nivel:2', T0);
  reclamar(b, 'nivel:3', T0);
  reclamar(b, 'nivel:5', T0); // trae cofre
  diaDe(a, T0).ref.p.d_jugar2 = 1;
  diaDe(b, T0).ref.p.d_jugar2 = 2;
  temporadaDe(a, T0).xp = 900;
  temporadaDe(b, T0).xp = 400;
  const m = mergeProfiles(a, b);
  assert.equal(m.monedas, premioNivel(2).monedas + premioNivel(3).monedas + premioNivel(5).monedas);
  assert.equal(cofresPendientes(m).length, 1);
  assert.equal(diaDe(m, T0).p.d_jugar2, 2);
  assert.equal(temporadaDe(m, T0).xp, 900);
  // Abierto en uno, ya no está pendiente al unir
  abrirCofre(b, 'nivel:5', T0);
  assert.equal(cofresPendientes(mergeProfiles(a, b)).length, 0);
});
