// Competitivo, la fórmula tal como es (C4, T06 de la especificación): se
// documenta y se prueba el Elo que ya existe, sin cambiarlo. Con rangos
// extremos, empates, de 2 a 8 personas y los redondeos:
//  · la parte entre personas del MMR es de suma cero (lo que uno gana lo
//    pierde otro: no hay inflación por ahí);
//  · quedar mejor nunca da menos (monotonía), contra la IA y en línea;
//  · el puesto entre naciones pesa poco y está acotado;
//  · los PL de una partida, el MMR y los puntos no se salen de sus límites;
//  · hacerlo mejor de lo esperado nunca resta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AI_RATING, MAX_POINTS, MMR_START, PLACEMENT_GAMES, applyAiResult, applyRoomResult, expectedPerf, newRank } from '../src/rangos.js';

const ranked = (puntos, mmr, modalidad = 'online') => ({ ...newRank(new Date(), modalidad), colocacion: PLACEMENT_GAMES, partidas: 12, puntos, mejor: puntos, mmr });
const perf = (place, of) => (of <= 1 ? 1 : 1 - (place - 1) / (of - 1));
/** Generador con semilla (mulberry32): las simulaciones son siempre las mismas. */
function azar(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** `n` puestos distintos entre `of` naciones, al azar. */
function puestos(rnd, n, of) {
  const all = Array.from({ length: of }, (_, i) => i + 1);
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all.slice(0, n);
}
/** Resuelve una sala entera: cada persona frente a las demás. Devuelve el resultado de cada una. */
function sala(jugadores, lugares, of, id) {
  const foto = jugadores.map((x) => x.mmr); // (el nivel con el que entran: el de antes de resolver a nadie)
  return jugadores.map((r, i) => {
    const rivales = jugadores.map((_, j) => ({ mmr: foto[j], place: lugares[j] })).filter((_, j) => j !== i);
    return applyRoomResult(r, { place: lugares[i], of }, rivales, { partida: `${id}.${i}` });
  });
}
/** La parte del MMR que sale de las personas (sin el puesto entre naciones, que suma 20 × (perf − 0,75)). */
const entrePersonas = (out, place, of) => out.mmrDelta - 20 * (perf(place, of) - 0.75);

test('T06: la parte entre personas del MMR es de suma cero, de 2 a 8 jugadores y con cualquier nivel', () => {
  const rnd = azar(20261206);
  let salas = 0;
  for (let n = 2; n <= 8; n++) {
    for (let k = 0; k < 40; k++) {
      const of = n + 40;
      // (todos fuera de colocación: con la misma K, lo que uno gana lo pierde otro)
      const antes = Array.from({ length: n }, () => Math.round(rnd() * 3600) + 100);
      const jugadores = antes.map((mmr) => ranked(Math.round(rnd() * 2900), mmr));
      const lugares = puestos(rnd, n, of);
      const outs = sala(jugadores, lugares, of, `s${n}.${k}`);
      const suma = outs.reduce((a, o, i) => a + entrePersonas(o, lugares[i], of), 0);
      assert.ok(Math.abs(suma) < 1e-6, `${n} jugadores: la suma entre personas es ${suma}`);
      salas++;
    }
  }
  assert.equal(salas, 280);
});

test('T06: una temporada simulada no infla el MMR: solo lo mueve, acotado, el puesto entre naciones', () => {
  const rnd = azar(7);
  const jugadores = Array.from({ length: 8 }, () => ranked(900, 1000));
  const inicio = jugadores.reduce((a, r) => a + r.mmr, 0);
  let entre = 0;
  let naciones = 0;
  const PARTIDAS = 60;
  for (let k = 0; k < PARTIDAS; k++) {
    const lugares = puestos(rnd, 8, 48);
    sala(jugadores, lugares, 48, `t.${k}`).forEach((out, i) => {
      entre += entrePersonas(out, lugares[i], 48);
      naciones += 20 * (perf(lugares[i], 48) - 0.75);
    });
  }
  assert.ok(Math.abs(entre) < 1e-6, `entre personas, en toda la temporada: ${entre}`);
  // Lo único que cambia la media es el puesto entre naciones: de −15 a +5 por partida y persona. Su centro está
  // en el cuarto de cabeza (0,75): con puestos al azar entre 48 naciones la media es 0,5 y el MMR BAJA unos 5
  // puntos por partida, juegue contra quien juegue. Es lo que hay hoy (se documenta, no se cambia).
  const media = naciones / (PARTIDAS * 8);
  assert.ok(media >= -15 && media <= 5, `media por partida ${media}`);
  assert.ok(media < -3 && media > -7, `con puestos al azar, la deriva ronda −5 por partida: ${media}`);
  const final = jugadores.reduce((a, r) => a + r.mmr, 0);
  assert.ok(Math.abs(final - inicio - naciones) < 1e-6, 'el MMR total cambia solo por esa parte');
  for (const r of jugadores) assert.ok(r.mmr >= 0 && r.mmr <= 4000 && r.puntos >= 0 && r.puntos <= MAX_POINTS);
});

test('T06: empates: mismo puesto y mismo nivel no mueven nada entre personas; con distinto nivel pierde el favorito', () => {
  // Dos personas en el mismo puesto (las dos sin puesto conocido cuentan como empatadas en el último)
  const a = ranked(900, 1200);
  const b = ranked(900, 1200);
  const [oa, ob] = [applyRoomResult(a, { place: 10, of: 42 }, [{ mmr: 1200, place: 10 }], { partida: 'e1' }), applyRoomResult(b, { place: 10, of: 42 }, [{ mmr: 1200, place: 10 }], { partida: 'e2' })];
  assert.ok(Math.abs(entrePersonas(oa, 10, 42)) < 1e-9);
  assert.equal(oa.mmrDelta, ob.mmrDelta);
  assert.deepEqual(oa.humanos, { place: 1, of: 2 }, 'empatados: nadie por delante');
  // Distinto nivel: el favorito esperaba ganar, así que el empate le resta (y al otro le suma lo mismo)
  const fuerte = ranked(1800, 2000);
  const flojo = ranked(400, 1000);
  const of = applyRoomResult(fuerte, { place: 10, of: 42 }, [{ mmr: 1000, place: 10 }], { partida: 'e3' });
  const od = applyRoomResult(flojo, { place: 10, of: 42 }, [{ mmr: 2000, place: 10 }], { partida: 'e4' });
  assert.ok(entrePersonas(of, 10, 42) < 0);
  assert.ok(entrePersonas(od, 10, 42) > 0);
  assert.ok(Math.abs(entrePersonas(of, 10, 42) + entrePersonas(od, 10, 42)) < 1e-9, 'suma cero también en el empate');
});

test('T06: contra la IA, quedar mejor nunca da menos (PL y MMR), en todos los rangos y dificultades', () => {
  for (const [puntos, mmr] of [[0, 300], [0, 1000], [850, 1125], [1500, 1900], [2400, 2300], [2950, 3800]]) {
    for (const difficulty of Object.keys(AI_RATING)) {
      let antPl = Infinity;
      let antMmr = Infinity;
      for (let place = 1; place <= 91; place++) {
        const r = ranked(puntos, mmr, 'ia');
        const out = applyAiResult(r, { place, of: 91 }, { difficulty, partida: `m.${place}` });
        assert.ok(out.delta <= antPl, `${puntos} pts, ${difficulty}: el puesto ${place} da más PL que el ${place - 1}`);
        assert.ok(out.mmrDelta < antMmr, 'el MMR baja con cada puesto');
        antPl = out.delta;
        antMmr = out.mmrDelta;
      }
    }
  }
});

test('T06: en línea, adelantar a alguien nunca da menos (con los rivales fijos)', () => {
  const rnd = azar(99);
  for (let k = 0; k < 60; k++) {
    const n = 1 + Math.floor(rnd() * 7);
    const of = n + 41;
    const rivales = puestos(rnd, n, of).map((place) => ({ mmr: Math.round(rnd() * 3000) + 300, place }));
    const [puntos, mmr] = [Math.round(rnd() * 2900), Math.round(rnd() * 3000) + 300];
    let antPl = Infinity;
    let antMmr = Infinity;
    let antHumano = 0;
    for (let place = 1; place <= of; place++) {
      const out = applyRoomResult(ranked(puntos, mmr), { place, of }, rivales, { partida: `l.${k}.${place}` });
      assert.ok(out.delta <= antPl, `sala ${k}: el puesto ${place} da más PL que el anterior`);
      assert.ok(out.mmrDelta <= antMmr, `sala ${k}: el puesto ${place} da más MMR que el anterior`);
      assert.ok(out.humanos.place >= antHumano, 'el puesto entre jugadores no mejora al quedar peor');
      antPl = out.delta;
      antMmr = out.mmrDelta;
      antHumano = out.humanos.place;
    }
  }
});

test('T06: extremos: nada se sale de sus límites ni da un número roto', () => {
  const extremos = [0, 1, 999, 1000, 3999, 4000];
  for (const mio of extremos) {
    for (const suyo of extremos) {
      for (const puntos of [0, 1, 2499, MAX_POINTS]) {
        for (const [place, theirs] of [[1, 42], [42, 1], [21, 21], [42, 0], [1, Infinity]]) {
          for (const n of [1, 7, 15]) {
            const r = ranked(puntos, mio);
            const out = applyRoomResult(r, { place, of: 42 }, Array.from({ length: n }, () => ({ mmr: suyo, place: theirs })), { partida: 'x' });
            for (const v of [out.delta, out.mmrDelta, r.mmr, r.puntos]) assert.ok(Number.isFinite(v), `${mio}/${suyo}/${puntos}: ${v}`);
            assert.ok(out.delta >= -35 && out.delta <= 50, `PL por partida: ${out.delta}`);
            assert.ok(r.mmr >= 0 && r.mmr <= 4000);
            assert.ok(r.puntos >= 0 && r.puntos <= MAX_POINTS);
            assert.ok(Math.abs(out.mmrDelta) <= 48 + 15 + 1e-9, 'el MMR de una partida, acotado por K y el puesto');
          }
        }
      }
    }
  }
  // Un rival con MMR 0 es un 0 (no «desconocido»): frente a él se espera ganar casi siempre
  const contraCero = applyRoomResult(ranked(900, 1000), { place: 5, of: 42 }, [{ mmr: 0, place: 9 }], { partida: 'c0' });
  const contraNadie = applyRoomResult(ranked(900, 1000), { place: 5, of: 42 }, [{ place: 9 }], { partida: 'c1' });
  assert.ok(contraCero.mmrDelta < contraNadie.mmrDelta, 'ganar a un 0 vale menos que ganar a alguien de nivel medio');
  // Sin puesto conocido cuenta como el último (no como un número roto)
  const sinPuesto = applyRoomResult(ranked(900, 1000), null, [{ mmr: 1000, place: 5 }], { partida: 'np' });
  assert.ok(Number.isFinite(sinPuesto.delta) && sinPuesto.delta < 0);
  const ia = applyAiResult(ranked(900, 1000, 'ia'), null, { partida: 'np2' });
  assert.ok(Number.isFinite(ia.delta) && ia.delta < 0);
});

test('T06: el puesto entre naciones pesa poco y está acotado (de −9 a +3 PL)', () => {
  for (let place = 1; place <= 42; place++) {
    const out = applyRoomResult(ranked(900, 1150), { place, of: 42 }, [{ mmr: 1150, place: place === 1 ? 2 : 1 }], { partida: `n.${place}` });
    const linea = out.desglose.find((l) => l.id === 'naciones');
    assert.ok(linea.pl >= -9 && linea.pl <= 3 + 1, `puesto ${place}: ${linea.pl}`);
  }
  // Lo que decide es quién queda por delante de quién: ganar a tu rival siendo penúltimo da más que perder siendo segundo
  const gana = applyRoomResult(ranked(900, 1150), { place: 41, of: 42 }, [{ mmr: 1150, place: 42 }], { partida: 'g' });
  const pierde = applyRoomResult(ranked(900, 1150), { place: 2, of: 42 }, [{ mmr: 1150, place: 1 }], { partida: 'p' });
  assert.ok(gana.delta > pierde.delta);
});

test('T06: hacerlo mejor de lo esperado nunca resta, y vencer a un favorito da más que vencer a alguien más flojo', () => {
  // Primero entre 4, contra tres mucho mejores, con el nivel oculto muy por detrás del rango (−10 de ajuste)
  const r = ranked(2400, 1200);
  const out = applyRoomResult(r, { place: 1, of: 44 }, [{ mmr: 2600, place: 2 }, { mmr: 2600, place: 3 }, { mmr: 2600, place: 4 }], { partida: 'm1' });
  assert.ok(out.delta >= 1);
  // Aun sin ganar: superar lo esperado da, como poco, +1
  const justo = applyAiResult(ranked(2400, 1200, 'ia'), { place: 2, of: 91 }, { difficulty: 'imposible', partida: 'm2' });
  assert.ok(justo.delta >= 1);
  const aFavorito = applyRoomResult(ranked(900, 1150), { place: 5, of: 42 }, [{ mmr: 1800, place: 9 }], { partida: 'f1' });
  const aFlojo = applyRoomResult(ranked(900, 1150), { place: 5, of: 42 }, [{ mmr: 600, place: 9 }], { partida: 'f2' });
  assert.ok(aFavorito.mmrDelta > aFlojo.mmrDelta);
  assert.ok(aFavorito.delta > aFlojo.delta);
  // Y al revés: perder contra alguien más flojo cuesta más
  const anteFlojo = applyRoomResult(ranked(900, 1150), { place: 9, of: 42 }, [{ mmr: 600, place: 5 }], { partida: 'f3' });
  const anteFavorito = applyRoomResult(ranked(900, 1150), { place: 9, of: 42 }, [{ mmr: 1800, place: 5 }], { partida: 'f4' });
  assert.ok(anteFlojo.mmrDelta < anteFavorito.mmrDelta);
});

test('T06: en colocación el MMR se mueve el doble (K 96 frente a 48 en línea; 120 frente a 60 contra la IA)', () => {
  const rivales = [{ mmr: MMR_START, place: 30 }];
  const nuevo = { ...newRank(new Date(), 'online'), mmr: MMR_START };
  const hecho = ranked(600, MMR_START);
  const a = applyRoomResult(nuevo, { place: 11.25, of: 42 }, rivales, { partida: 'k1' });
  const b = applyRoomResult(hecho, { place: 11.25, of: 42 }, rivales, { partida: 'k2' });
  // (en el puesto 11,25 de 42 el rendimiento es 0,75: la parte de naciones es 0 y queda solo la de personas)
  assert.ok(Math.abs(a.mmrDelta - 2 * b.mmrDelta) < 1e-9);
  assert.ok(Math.abs(b.mmrDelta - 24) < 1e-9, 'igualados: ganar vale K/2');
  const ia = newRank(new Date(), 'ia');
  const iaHecho = ranked(600, MMR_START, 'ia');
  const c = applyAiResult(ia, { place: 1, of: 91 }, { difficulty: 'normal', partida: 'k3' });
  const d = applyAiResult(iaHecho, { place: 1, of: 91 }, { difficulty: 'normal', partida: 'k4' });
  assert.ok(Math.abs(c.mmrDelta - 2 * d.mmrDelta) < 1e-9);
  assert.ok(Math.abs(d.mmrDelta - 60 * (1 - expectedPerf(MMR_START, AI_RATING.normal))) < 1e-9);
});

test('T06: contra la IA lo esperado crece con tu nivel y está acotado (entre 0,55 y 0,95)', () => {
  let ant = 0;
  for (let mmr = 0; mmr <= 4000; mmr += 100) {
    const e = expectedPerf(mmr, AI_RATING.normal);
    assert.ok(e > 0.55 - 1e-9 && e < 0.95 + 1e-9, `MMR ${mmr}: ${e}`);
    assert.ok(e >= ant);
    ant = e;
  }
  // A más dificultad, menos se espera de ti (y más vale el mismo puesto)
  assert.ok(expectedPerf(1200, AI_RATING.facil) > expectedPerf(1200, AI_RATING.imposible));
});
