// La misma semilla y las mismas órdenes tienen que dar la misma partida, de un tirón o a trozos.
//   node taller/iguales.mjs
import { Motor } from '../motor.js';
const huella = (m) => {
  let h = 2166136261;
  const mete = (v) => { h = Math.imul(h ^ (v | 0), 16777619); };
  for (const d of m.dueno) mete(d);
  for (const u of m.tropas) { mete(u.x * 1000); mete(u.y * 1000); mete(u.vida * 100); }
  for (const p of m.paises) if (p) mete(p.oro * 1000);
  return (h >>> 0).toString(16);
};
let mal = 0;
for (const semilla of [3, 91]) {
  const uno = new Motor({ semilla, jugador: 2, nivel: 1 });
  const dos = new Motor({ semilla, jugador: 2, nivel: 1 });
  for (let i = 0; i < 2600; i++) {
    for (const m of [uno, dos]) if (i % 50 === 0) {
      const y = m.paises[m.yo];
      // (mirar consejos y vecinos de más no debe cambiar nada)
      if (m === dos) { m.consejo(y); m.vecinos(y); m.mejorSitio(y, 'ciudad'); }
      m.consejo(y)?.haz();
    }
    uno.tic();
    const g = dos.pasos();
    while (!g.next().done);
    uno.sucesos.length = dos.sucesos.length = 0;
  }
  const [a, b] = [huella(uno), huella(dos)];
  if (a !== b) mal++;
  console.log(semilla, a, b, a === b ? 'iguales' : 'DISTINTAS');
}
process.exit(mal ? 1 : 0);
