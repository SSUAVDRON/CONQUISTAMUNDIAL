// Partidas enteras con alguien que juega de una de estas maneras:
//   consejo: solo hace lo que propone el consejo, cada 2,5 s · novato: a su aire y despacio · bueno: atento a todo
//   node taller/humano.mjs <nivel 0-2> <consejo|novato|bueno|ia> <semillas a-b>
import { EDIFICIOS, Motor, R, TPS } from '../motor.js';
// (para probar ajustes sin tocar el motor: R='{"casaCada":90}' E='{"ciudad":{"oro":70}}')
Object.assign(R, JSON.parse(process.env.R || '{}'));
for (const [k, v] of Object.entries(JSON.parse(process.env.E || '{}'))) Object.assign(EDIFICIOS[k], v);
const nivel = +process.argv[2];
const tipo = process.argv[3];
const [a, b] = process.argv[4].split('-').map(Number);
const dur = [], mejor = [], tropas = [], puesto = [];
let gana = 0, n = 0, toques = 0, quien = {}, sin = 0;
for (let s = a; s <= b; s++) {
  const m = new Motor({ semilla: s * 77 + 5, jugador: s % 10, nivel });
  const p = m.paises[m.yo];
  if (tipo === 'ia') p.humano = false;
  p.fuerza = 0.5;
  let max = 0, vez = 0;
  const cada = { consejo: 25, novato: 45, bueno: 15 }[tipo];
  while (!m.fin && m.turno < TPS * 2400) {
    m.tic();
    m.sucesos.length = m.cambios.length = m.tocadas.length = 0;
    max = Math.max(max, m.tropas.length);
    if (process.env.V && m.turno % 600 === 0) console.log(m.turno / 600, m.paises.slice(1).map((q) => (q === p ? '*' : '') + (q.vivo ? `${Math.round((100 * q.casillas) / m.tierraTotal)}% ${q.soldados}/${q.cupo}s${q.defensores}d${q.tanques} t${q.trabajan}/${q.empleos} +${q.ganaba.toFixed(0)} o${q.oro | 0} n${q.ayto?.nivel || 0} f${q.banderas.map((x) => x.contra)}` : '--')).join(' | '), m.tropas.length);
    if (tipo === 'ia' || m.turno % cada || !p.vivo) continue;
    if (m.oferta) { m.propone(p, m.paises[m.oferta.de]); toques++; }
    const c = m.consejo(p);
    if (tipo === 'consejo' || (tipo === 'bueno' && c)) { if (c && !c.haz()) toques++; if (tipo === 'consejo') continue; }
    const ve = m.vecinos(p);
    if (tipo === 'novato') {
      if (!m.recluta(p, 'soldado', 3)) toques++;
      // Con oro de sobra prueba las otras tropas
      if (p.oro > 350 && !m.recluta(p, m.turno % 90 ? 'tanque' : 'defensor')) toques++;
      const libre = ve.get(0);
      if (libre && !p.banderas.some((x) => !x.contra)) { m.bandera(p, libre.t); toques++; }
      if (m.turno > 1200 && !p.banderas.some((x) => x.contra)) {
        let k = null, f = 1;
        for (const [id, e] of ve) if (id && m.poder(p) / m.poder(m.paises[id]) > f) { f = m.poder(p) / m.poder(m.paises[id]); k = e.t; }
        if (k != null) { m.bandera(p, k); toques++; }
      }
      const que = ['fabrica', 'ciudad', 'puerto', 'puesto'][vez % 4];
      if (p.oro > m.precio(p, que) * 1.4) { const t = m.mejorSitio(p, que); vez++; if (t >= 0) { m.construye(p, que, t); toques++; } }
      else if (p.ayto && p.oro > 200 && !m.mejora(p, p.ayto)) toques++;
    } else {
      // bueno: tregua con el vecino más fuerte mientras se come al más flojo; tanques en guerra; casi todos a luchar cuando ataca
      const guerra = p.banderas.filter((x) => x.contra);
      p.fuerza = guerra.length ? 0.65 : 0.45;
      if (guerra.length) for (const [id] of ve) if (id && !m.enTregua(p.id, id) && !guerra.some((x) => x.contra === id) && p.alarmas.has(id)) if (!m.propone(p, m.paises[id])) toques++;
      const huecos = m.edificios.reduce((s, e) => s + (e.dueno === p.id && e.tipo === 'puesto' && e.lista ? EDIFICIOS.puesto.cupo[e.nivel - 1] - e.vivos : 0), 0) - m.pedidos(p, 'defensor').n;
      if (huecos > 0 && !m.recluta(p, 'defensor')) toques++;
      if (guerra.length && p.tanques * 3 < p.cupo * 0.25 && !m.recluta(p, 'tanque')) toques++;
      if (p.cola.length < 6 && !m.recluta(p, 'soldado', 4)) toques++;
      for (const x of guerra) if (m.poder(m.paises[x.contra]) > m.poder(p) * 1.5) { m.quitaBandera(p, x.n); toques++; }
    }
  }
  n++;
  if (!m.fin) sin++;
  if (m.fin?.gana === m.yo) gana++;
  const g = m.fin ? m.paises[m.fin.gana].nombre : 'nadie';
  quien[g] = (quien[g] || 0) + 1;
  dur.push(m.turno / 600);
  mejor.push(Math.round((100 * p.mejor) / m.tierraTotal));
  tropas.push(max);
  puesto.push(m.paises.slice(1).sort((x, y) => y.casillas - x.casillas).indexOf(p) + 1);
}
const q = (l, f) => [...l].sort((x, y) => x - y)[Math.min(l.length - 1, Math.floor(l.length * f))];
console.log(`nivel ${nivel} ${tipo}: gana ${gana}/${n} · dura ${q(dur, 0.5).toFixed(1)} min (p10 ${q(dur, 0.1).toFixed(1)}, p90 ${q(dur, 0.9).toFixed(1)}, máx ${Math.max(...dur).toFixed(1)}${sin ? `, sin acabar ${sin}` : ''}) · mejor momento ${q(mejor, 0.5)} % · tropas a la vez ${q(tropas, 0.5)} (máx ${Math.max(...tropas)}) · órdenes ${(toques / n).toFixed(0)} · ${JSON.stringify(quien)}`);
