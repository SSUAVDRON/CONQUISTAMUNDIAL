(function () {
'use strict';
const __f = {};
const __cache = {};
function __require(name) { return name in __cache ? __cache[name] : (__cache[name] = __f[name]()); }
__f['taller-fondo'] = function () {
const { SILENCIO_MS, bajar } = __require('descarga');
const { GameMap, generateMap, realMapSteps } = __require('map');
const { REAL_MAP_DATA } = __require('mapas-reales');
const { RIVERS } = __require('rios');
const { soilKinds } = __require('suelo');
const { terrainPixelSteps } = __require('terreno');
const LATIDO_MS = 200;
const PARTE_MAPA = 0.4;
const PARTE_MAPA_SI_PINTA = 0.15;
const SOLO_PARTIDA = ['shade', 'masas', 'waterOpen', 'landTiles', 'coastal', 'coastTiles'];
function trabaja(pedido, enviar, ahora = () => performance.now()) {
let ultimo = ahora();
const late = (f) => {
const t = ahora();
if (t - ultimo < LATIDO_MS) return;
ultimo = t;
enviar({ tipo: 'late', f });
};
const { parte } = pedido;
let map;
let desde = 0;
if (pedido.campos) map = GameMap.from(pedido.campos);
else {
let countries = null;
desde = parte === 'mapa' ? 1 : parte === 'dibujo' ? PARTE_MAPA_SI_PINTA : PARTE_MAPA;
if (pedido.real) {
REAL_MAP_DATA[pedido.real] = pedido.datos;
RIVERS[pedido.real] = pedido.rios;
const pasos = realMapSteps(pedido.real, { soloDibujo: parte === 'dibujo' });
let paso = pasos.next();
for (; !paso.done; paso = pasos.next()) late(paso.value * desde);
({ map, countries } = paso.value);
} else {
const { w, h, seed } = pedido.al_azar;
map = generateMap(w, h, seed, (f) => late(f * desde));
}
if (parte !== 'dibujo') {
const traspaso = parte === 'mapa' ? [...SOLO_PARTIDA, 'terrain', 'river'] : SOLO_PARTIDA;
enviar({ tipo: 'mapa', campos: { ...map }, countries }, traspaso.map((k) => map[k].buffer));
}
}
if (parte === 'mapa') return;
const pasos = terrainPixelSteps(map);
let paso = pasos.next();
let conSuelo = false;
for (let f = 0; !paso.done; paso = pasos.next()) {
if (paso.value > f) f = paso.value;
late(desde + f * (1 - desde));
if (map.soil && !conSuelo) {
conSuelo = true;
const soilKind = soilKinds(map);
enviar({ tipo: 'suelo', soil: map.soil, soilKind }, [soilKind.buffer]);
}
}
const { pixels, scale } = paso.value;
enviar({ tipo: 'dibujo', pixels, scale }, [pixels.buffer]);
}
async function atiende(pedido, enviar) {
const { url, pasa, espera, ...encargo } = pedido;
enviar({ tipo: 'late', f: 0 });
const pulso = setInterval(() => enviar({ tipo: 'late', f: 0 }), 1000);
try {
if (url || espera) {
const m = url
? await bajar(pedido.real, url).then(({ rivers, ...datos }) => ({ datos, rios: rivers }), (err) => ({ mal: String(err.message) }))
: await new Promise((ok) => {
const harto = setTimeout(ok, SILENCIO_MS * 5, { mal: 'companero-mudo' });
espera.onmessage = (e) => {
clearTimeout(harto);
ok(e.data);
};
});
pasa?.postMessage(m);
if (m.mal) return enviar({ tipo: 'fallo', motivo: m.mal, red: true });
Object.assign(encargo, m);
}
clearInterval(pulso);
trabaja(encargo, enviar);
} catch (err) {
enviar({ tipo: 'fallo', motivo: String((err && err.message) || err) });
} finally {
clearInterval(pulso);
}
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
self.onmessage = ({ data }) => atiende(data, (m, traspaso = []) => self.postMessage(m, traspaso));
}

return { trabaja, atiende };
};
__f['descarga'] = function () {
const SILENCIO_MS = 12000;
class FalloMapa extends Error {
constructor(motivo, id, causa = '') {
super(`mapa ${id}: ${causa || motivo}`);
this.motivo = motivo;
}
}
async function bajar(id, url, silencio = SILENCIO_MS) {
const corte = new AbortController();
let reloj;
let callada = false;
const oido = () => {
clearTimeout(reloj);
reloj = setTimeout(() => {
callada = true;
corte.abort();
}, silencio);
};
oido();
try {
const res = await fetch(url, { signal: corte.signal });
if (!res.ok) throw new FalloMapa(res.status === 404 || res.status === 410 ? 'version' : 'red', id, `HTTP ${res.status}`);
if (!res.body?.getReader) return await res.json();
const lector = res.body.getReader();
const texto = new TextDecoder();
let json = '';
for (;;) {
oido();
const { done, value } = await lector.read();
if (done) break;
json += texto.decode(value, { stream: true });
}
return JSON.parse(json + texto.decode());
} catch (err) {
if (callada) throw new FalloMapa('lento', id, `silencio ${silencio} ms`);
throw err instanceof FalloMapa ? err : new FalloMapa('red', id, String(err?.message || err));
} finally {
clearTimeout(reloj);
}
}

return { SILENCIO_MS, FalloMapa, bajar };
};
__f['map'] = function () {
const { AREA, RES, TERRAIN } = __require('config');
const { Rng, hashString } = __require('rng');
const { createNoise2D, fbm } = __require('noise');
const { REAL_MAP_DATA } = __require('mapas-reales');
const { RIVERS } = __require('rios');
const { WATER, PLAINS, HIGHLAND, MOUNTAIN } = TERRAIN;
const LAND_SHARE = 0.42;
const HIGHLAND_Q = 0.66;
const MOUNTAIN_Q = 0.9;
const MIN_ISLAND = 40 * AREA;
const MAX_LAKE = 15 * AREA;
class GameMap {
constructor(width, height, terrain, shade, river = null, derive = true) {
this.width = width;
this.height = height;
this.size = width * height;
this.terrain = terrain;
this.shade = shade;
this.river = river || new Uint8Array(width * height);
if (derive) this._computeDerived();
}
static from({ width, height, terrain, shade, river, ...rest }) {
return Object.assign(new GameMap(width, height, terrain, shade, river, false), rest);
}
isLand(i) {
return this.terrain[i] !== WATER;
}
navigable(i) {
const m = this.masas[i];
return m < 0 && this.waterOpen[~m] === 1;
}
masaTierra(i) {
const m = this.masas[i];
return m >= 0 ? m : -1;
}
masaAgua(i) {
const m = this.masas[i];
return m < 0 ? ~m : -1;
}
x(i) {
return i % this.width;
}
y(i) {
return (i / this.width) | 0;
}
index(x, y) {
return y * this.width + x;
}
inBounds(x, y) {
return x >= 0 && y >= 0 && x < this.width && y < this.height;
}
neighbors(i, out) {
const w = this.width;
const x = i % w;
let c = 0;
if (x > 0) out[c++] = i - 1;
if (x < w - 1) out[c++] = i + 1;
if (i >= w) out[c++] = i - w;
if (i < this.size - w) out[c++] = i + w;
return c;
}
_computeDerived() {
this._deriveLand();
this._deriveWater();
this._deriveCoast();
}
_deriveLand() {
this._ponTierra(labelComponents(this, true));
}
_deriveWater() {
this._ponAgua(labelComponents(this, false));
}
_ponTierra({ labels, sizes }) {
this.masas = sizes.length <= 0x7fff ? new Int16Array(labels) : labels;
this.landBodySizes = sizes;
}
_ponAgua({ labels, sizes }) {
if (sizes.length > 0x7fff && this.masas.BYTES_PER_ELEMENT < 4) this.masas = new Int32Array(this.masas);
const { masas } = this;
for (let i = 0; i < masas.length; i++) if (labels[i] >= 0) masas[i] = ~labels[i];
this.waterBodySizes = sizes;
}
_deriveCoast() {
const pasos = this._coastSteps(0x7fffffff);
while (!pasos.next().done);
}
*_coastSteps(tope) {
const { size, terrain, river, masas, width: w } = this;
const open = new Uint8Array(this.waterBodySizes.length);
let landCount = 0;
for (let a = 0; a < size; a += tope) {
const b = Math.min(size, a + tope);
for (let i = a; i < b; i++) {
if (terrain[i] !== WATER) landCount++;
else if (!river[i]) open[~masas[i]] = 1;
}
yield;
}
this.waterOpen = open;
const nav = (n) => masas[n] < 0 && open[~masas[n]] === 1;
const coastal = new Uint8Array(size);
const landTiles = new Int32Array(landCount);
let li = 0;
let coastCount = 0;
for (let a = 0; a < size; a += tope) {
const b = Math.min(size, a + tope);
for (let i = a; i < b; i++) {
if (terrain[i] === WATER) continue;
landTiles[li++] = i;
const x = i % w;
if ((x > 0 && nav(i - 1)) || (x < w - 1 && nav(i + 1)) || (i >= w && nav(i - w)) || (i < size - w && nav(i + w))) {
coastal[i] = 1;
coastCount++;
}
}
yield;
}
const coastTiles = new Int32Array(coastCount);
let c = 0;
for (let a = 0; a < landCount; a += tope) {
const b = Math.min(landCount, a + tope);
for (let k = a; k < b; k++) if (coastal[landTiles[k]]) coastTiles[c++] = landTiles[k];
yield;
}
this.landCount = landCount;
this.landTiles = landTiles;
this.coastal = coastal;
this.coastTiles = coastTiles;
}
}
function labelComponents(map, wantLand) {
const st = labelBegin(map, wantLand);
while (!labelSome(st, 0x7fffffff));
return { labels: st.labels, sizes: st.sizes };
}
function labelBegin(map, wantLand) {
const { size, terrain, width: w } = map;
return { size, w, terrain, want: wantLand, labels: new Int32Array(size), sizes: [], padre: [], final: null, i: 0, j: 0 };
}
function labelSome(st, tope) {
const { size, w, terrain, want, labels, sizes, padre } = st;
const raiz = (n) => {
while (padre[n] !== n) n = padre[n] = padre[padre[n]];
return n;
};
if (st.i < size) {
const end = Math.min(size, st.i + tope);
let x = st.i % w;
for (let i = st.i; i < end; i++) {
if ((terrain[i] !== WATER) !== want) labels[i] = -1;
else {
const izq = x > 0 ? labels[i - 1] : -1;
const arr = i >= w ? labels[i - w] : -1;
if (izq >= 0) {
labels[i] = izq;
if (arr >= 0 && arr !== izq) {
const a = raiz(izq);
const b = raiz(arr);
if (a < b) padre[b] = a;
else padre[a] = b;
}
} else if (arr >= 0) labels[i] = arr;
else {
labels[i] = padre.length;
padre.push(padre.length);
}
}
if (++x === w) x = 0;
}
st.i = end;
return false;
}
if (!st.final) {
st.final = new Int32Array(padre.length);
for (let n = 0; n < padre.length; n++) {
const r = raiz(n);
st.final[n] = r === n ? sizes.push(0) - 1 : st.final[r];
}
}
const { final } = st;
const end = Math.min(size, st.j + tope);
for (let i = st.j; i < end; i++) {
if (labels[i] < 0) continue;
const id = final[labels[i]];
labels[i] = id;
sizes[id]++;
}
st.j = end;
return end >= size;
}
function generateMap(width, height, seed, avisa = null) {
const rng = new Rng(seed >>> 0);
const base = createNoise2D(rng.int(0, 0x7fffffff));
const warp = createNoise2D(rng.int(0, 0x7fffffff));
const rough = createNoise2D(rng.int(0, 0x7fffffff));
const size = width * height;
const elev = new Float32Array(size);
const scale = Math.min(width, height) / 3.2;
for (let y = 0; y < height; y++) {
avisa?.((y / height) * 0.6);
for (let x = 0; x < width; x++) {
const nx = x / scale;
const ny = y / scale;
const wx = nx + (fbm(warp, nx * 0.7, ny * 0.7, 3) - 0.5) * 1.6;
const wy = ny + (fbm(warp, nx * 0.7 + 19.1, ny * 0.7 + 7.3, 3) - 0.5) * 1.6;
let e = fbm(base, wx, wy, 6);
const dx = Math.abs((x / (width - 1)) * 2 - 1);
const dy = Math.abs((y / (height - 1)) * 2 - 1);
const edge = Math.max(dx, dy);
e -= Math.max(0, edge - 0.72) * 1.8;
if (x < 2 || y < 2 || x >= width - 2 || y >= height - 2) e = -1;
elev[y * width + x] = e;
}
}
const sorted = Float32Array.from(elev).sort();
const sea = sorted[Math.floor(size * (1 - LAND_SHARE))];
const minElev = sorted[0] < -0.5 ? sorted[Math.floor(size * 0.02)] : sorted[0];
const landSorted = sorted.subarray(Math.floor(size * (1 - LAND_SHARE)));
const hi = landSorted[Math.floor(landSorted.length * HIGHLAND_Q)];
const mt = landSorted[Math.floor(landSorted.length * MOUNTAIN_Q)];
const top = landSorted[landSorted.length - 1];
const terrain = new Uint8Array(size);
const shade = new Uint8Array(size);
const band = (v, a, b) => Math.max(0, Math.min(255, Math.round(((v - a) / Math.max(1e-6, b - a)) * 255)));
for (let i = 0; i < size; i++) {
const e = elev[i];
const x = i % width;
const y = (i / width) | 0;
if (x === 0) avisa?.(0.65 + (y / height) * 0.2);
const grain = (fbm(rough, x / (5 * RES), y / (5 * RES), 2) - 0.5) * 50;
if (e < sea) {
terrain[i] = WATER;
shade[i] = band(sea - Math.max(e, minElev), 0, (sea - minElev) * 0.6);
} else if (e < hi) {
terrain[i] = PLAINS;
shade[i] = clampByte(band(e, sea, hi) + grain);
} else if (e < mt) {
terrain[i] = HIGHLAND;
shade[i] = clampByte(band(e, hi, mt) + grain);
} else {
terrain[i] = MOUNTAIN;
shade[i] = band(e, mt, top);
}
}
cleanup(width, height, terrain, shade);
const map = new GameMap(width, height, terrain, shade);
const step = 2;
const rw = Math.ceil(width / step) + 1;
const rh = Math.ceil(height / step) + 1;
const data = new Float32Array(rw * rh);
const lerp = (v, a, b, m0, m1) => m0 + ((v - a) / Math.max(1e-6, b - a)) * (m1 - m0);
for (let gy = 0; gy < rh; gy++) {
const y = Math.min(height - 1, gy * step);
for (let gx = 0; gx < rw; gx++) {
const x = Math.min(width - 1, gx * step);
const i = y * width + x;
const e = elev[i];
const t = terrain[i];
data[gy * rw + gx] =
t === WATER ? 0 : t === PLAINS ? Math.max(1, 420 * pow15(Math.max(0, lerp(e, sea, hi, 0, 1)))) : t === HIGHLAND ? lerp(e, hi, mt, 480, 1700) : lerp(e, mt, top, 1800, 4300);
}
}
map.relief = { w: rw, h: rh, step, data };
map.tileKm = 7;
traceRivers(map, elev, rng);
riversToWater(width, height, terrain, map.river, shade);
map._computeDerived();
return map;
}
const RIVER_LINK = 24;
const RIVER_SLIVER = 12;
function riversToWater(w, h, terrain, river, shade) {
const pasos = riversToWaterSteps(w, h, terrain, river, shade, 0x7fffffff);
for (;;) {
const r = pasos.next();
if (r.done) return r.value;
}
}
function* riversToWaterSteps(w, h, terrain, river, shade, tope) {
const size = w * h;
const tmp = { width: w, height: h, size, terrain, neighbors: GameMap.prototype.neighbors };
const nb = new Int32Array(4);
const lab = new Int32Array(size);
yield;
for (let a = 0; a < size; a += tope * 4) {
lab.fill(-1, a, Math.min(size, a + tope * 4));
yield;
}
const seen = new Uint8Array(size);
yield;
const list = [];
for (let a = 0; a < size; a += tope * 2) {
const b = Math.min(size, a + tope * 2);
for (let i = a; i < b; i++) if (river[i]) list.push(i);
yield;
}
let stranded = 0;
let hecho = 0;
const dry = new Map();
for (let round = 0; round < 16; round++) {
for (const t of list) lab[t] = -1;
const comps = [];
for (const s of list) {
if (lab[s] >= 0) continue;
const id = comps.length;
const tiles = [s];
lab[s] = id;
let touch = false;
for (let q = 0; q < tiles.length; q++) {
const c = tmp.neighbors(tiles[q], nb);
for (let k = 0; k < c; k++) {
const n = nb[k];
if (river[n]) {
if (lab[n] < 0) {
lab[n] = id;
tiles.push(n);
}
} else if (terrain[n] === WATER) touch = true;
}
}
comps.push({ tiles, touch });
if ((hecho += tiles.length) >= tope) {
hecho = 0;
yield;
}
}
const group = comps.map((_, i) => i);
const find = (i) => {
while (group[i] !== i) i = group[i] = group[group[i]];
return i;
};
const wet = comps.map((c) => c.touch);
let linked = 0;
stranded = 0;
for (let id = 0; id < comps.length; id++) {
if (hecho >= tope) {
hecho = 0;
yield;
}
if (wet[find(id)]) continue;
const me = find(id);
const tiles = comps[id].tiles;
if (dry.get(tiles[0]) === tiles.length) {
stranded++;
continue;
}
const visited = [];
let frontier = tiles;
let hit = -1;
let hitTarget = -1;
for (let d = 0; d < RIVER_LINK && hit < 0 && frontier.length; d++) {
const next = [];
for (const t of frontier) {
const c = tmp.neighbors(t, nb);
for (let k = 0; k < c; k++) {
const n = nb[k];
if (river[n]) {
if (d > 0 && find(lab[n]) !== me) {
hit = t;
hitTarget = find(lab[n]);
break;
}
continue;
}
if (terrain[n] === WATER) {
if (d > 0) {
hit = t;
hitTarget = -1;
break;
}
continue;
}
if (seen[n]) continue;
seen[n] = t === n + 1 ? 1 : t === n - 1 ? 2 : t === n + w ? 3 : 4;
visited.push(n);
next.push(n);
}
if (hit >= 0) break;
}
frontier = next;
if ((hecho += next.length * 4) >= tope) {
hecho = 0;
yield;
}
}
const path = [];
if (hit >= 0) {
for (let t = hit; !river[t]; ) {
path.push(t);
const dir = seen[t];
t = dir === 1 ? t + 1 : dir === 2 ? t - 1 : dir === 3 ? t + w : t - w;
}
}
for (const t of visited) seen[t] = 0;
hecho += tiles.length;
if (hit < 0) {
dry.set(tiles[0], tiles.length);
stranded++;
continue;
}
for (const t of path) {
river[t] = 1;
lab[t] = me;
list.push(t);
}
if (hitTarget >= 0) {
group[me] = hitTarget;
if (wet[me]) wet[hitTarget] = true;
} else wet[me] = true;
linked++;
}
yield;
if (!linked) break;
}
for (const i of list) {
terrain[i] = WATER;
if (shade) shade[i] = 0;
}
yield;
hecho = 0;
const region = [];
const nb2 = new Int32Array(4);
for (const r of list) {
if ((hecho += 4) >= tope) {
hecho = 0;
yield;
}
const c0 = tmp.neighbors(r, nb);
for (let k0 = 0; k0 < c0; k0++) {
const s = nb[k0];
if (terrain[s] === WATER || seen[s]) continue;
region.length = 0;
region.push(s);
seen[s] = 1;
let big = false;
for (let q = 0; q < region.length && !big; q++) {
const c = tmp.neighbors(region[q], nb2);
for (let k = 0; k < c; k++) {
const n = nb2[k];
if (terrain[n] === WATER) continue;
if (seen[n]) {
if (!region.includes(n)) big = true;
continue;
}
seen[n] = 1;
region.push(n);
if (region.length >= RIVER_SLIVER) big = true;
}
}
hecho += region.length * 4;
if (!big) {
for (const t of region) {
terrain[t] = WATER;
if (shade) shade[t] = 0;
river[t] = 1;
}
}
}
}
return stranded;
}
function traceRivers(map, elev, rng) {
const { width: W, height: H, size, terrain, river } = map;
const want = Math.max(4, Math.round(map.landCount / (2600 * AREA)));
const minLen = 14 * RES;
const spacing = 22 * RES;
const nb = new Int32Array(4);
const visit = new Int32Array(size);
const owner = new Int32Array(size).fill(-1);
const paths = [];
const sources = [];
const high = [];
for (let i = 0; i < size; i++) if (terrain[i] === HIGHLAND || terrain[i] === MOUNTAIN) high.push(i);
if (!high.length) return;
for (let attempt = 0; attempt < want * 12 && paths.length < want; attempt++) {
const s = high[rng.int(0, high.length - 1)];
const sx = s % W;
const sy = (s / W) | 0;
if (sources.some((t) => Math.abs((t % W) - sx) + Math.abs(((t / W) | 0) - sy) < spacing)) continue;
const stamp = attempt + 1;
const path = [s];
visit[s] = stamp;
let t = s;
let uphill = 0;
let end = -1;
for (let step = 0; step < 6000; step++) {
const c = map.neighbors(t, nb);
let best = -1;
let bestE = Infinity;
for (let k = 0; k < c; k++) {
const n = nb[k];
if (terrain[n] === WATER) {
best = n;
bestE = -Infinity;
break;
}
if (visit[n] === stamp) continue;
if (elev[n] < bestE) {
bestE = elev[n];
best = n;
}
}
if (best < 0) break;
if (bestE === -Infinity) {
end = -2;
break;
}
if (bestE > elev[t] && ++uphill > 30 * RES) break;
t = best;
visit[t] = stamp;
if (owner[t] >= 0) {
end = owner[t];
break;
}
path.push(t);
}
if (end === -1 || path.length < minLen) continue;
const id = paths.length;
for (const p of path) {
owner[p] = id;
riverBrush(W, H, terrain, river, p % W, (p / W) | 0, 1);
}
paths.push(path);
sources.push(s);
if (end >= 0) {
const other = paths[end];
const at = other.indexOf(t);
for (let k = Math.max(0, at); k < other.length; k++) riverBrush(W, H, terrain, river, other[k] % W, (other[k] / W) | 0, 2);
}
}
}
const RIVER_WIDTH = [0, Math.max(1, RES >> 2), Math.max(2, RES >> 1)];
function riverBrush(w, h, terrain, river, x, y, cls) {
const size = RIVER_WIDTH[cls];
const x0 = x - ((size - 1) >> 1);
const y0 = y - ((size - 1) >> 1);
for (let yy = y0; yy < y0 + size; yy++) {
if (yy < 0 || yy >= h) continue;
for (let xx = x0; xx < x0 + size; xx++) {
if (xx < 0 || xx >= w) continue;
const i = yy * w + xx;
if (terrain[i] !== WATER && river[i] < cls) river[i] = cls;
}
}
}
function markRivers(w, h, terrain, lines, river = new Uint8Array(w * h)) {
const mark = (x, y, cls) => riverBrush(w, h, terrain, river, x, y, cls);
for (const line of lines) {
const cls = line[0];
for (let k = 1; k + 3 < line.length; k += 2) {
let x = line[k];
let y = line[k + 1];
const x1 = line[k + 2];
const y1 = line[k + 3];
const dx = Math.abs(x1 - x);
const dy = Math.abs(y1 - y);
const sx = x < x1 ? 1 : -1;
const sy = y < y1 ? 1 : -1;
let ix = 0;
let iy = 0;
for (let n = 0; n <= dx + dy; n++) {
mark(x, y, cls);
if (n === dx + dy) break;
if ((1 + 2 * ix) * dy < (1 + 2 * iy) * dx) {
x += sx;
ix++;
} else {
y += sy;
iy++;
}
}
}
}
return river;
}
const pow15 = (x) => x * Math.sqrt(x);
function clampByte(v) {
return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}
function cleanup(width, height, terrain, shade) {
const tmp = { width, height, size: width * height, terrain };
tmp.neighbors = GameMap.prototype.neighbors;
const land = labelComponents(tmp, true);
for (let i = 0; i < tmp.size; i++) {
const id = land.labels[i];
if (id >= 0 && land.sizes[id] < MIN_ISLAND) {
terrain[i] = WATER;
shade[i] = 40;
}
}
const water = labelComponents(tmp, false);
const touchesEdge = new Uint8Array(water.sizes.length);
for (let x = 0; x < width; x++) {
markEdge(water.labels[x], touchesEdge);
markEdge(water.labels[(height - 1) * width + x], touchesEdge);
}
for (let y = 0; y < height; y++) {
markEdge(water.labels[y * width], touchesEdge);
markEdge(water.labels[y * width + width - 1], touchesEdge);
}
for (let i = 0; i < tmp.size; i++) {
const id = water.labels[i];
if (id >= 0 && !touchesEdge[id] && water.sizes[id] < MAX_LAKE) {
terrain[i] = PLAINS;
shade[i] = 30;
}
}
}
function markEdge(id, arr) {
if (id >= 0) arr[id] = 1;
}
let lastReal = null;
let enCurso = null;
function loadRealMap(id) {
if (lastReal && lastReal.id === id) return { map: lastReal.map, countries: lastReal.countries.map((c) => ({ ...c })) };
const medio = enCurso && enCurso.id === id ? enCurso : null;
if (medio) enCurso = null;
const plan = medio ? medio.plan : realMapPlan(id, 0x7fffffff);
for (let i = medio ? medio.i : 0; i < plan.pasos.length; i++) while (plan.pasos[i]() === false);
return plan.fin();
}
function realMapCached(id) {
return lastReal && lastReal.id === id ? loadRealMap(id) : null;
}
function adoptRealMap(id, map, countries) {
lastReal = { id, map, countries };
enCurso = null;
return loadRealMap(id);
}
function* realMapSteps(id, { trozo = 1 << 18, soloDibujo = false } = {}) {
const plan = realMapPlan(id, trozo, soloDibujo);
const n = plan.pasos.length;
for (let i = 0; i < n; i++) while (plan.pasos[i]() === false) yield i / n;
return plan.hecho();
}
async function prepareRealMap(id, pausa, ms = 6, trozo = TROZO) {
if (lastReal && lastReal.id === id) return;
const mio = { id, plan: realMapPlan(id, trozo), i: 0 };
const { pasos } = mio.plan;
enCurso = mio;
try {
while (mio.i < pasos.length) {
const libre = await pausa();
if (enCurso !== mio) return;
const tope = Number.isFinite(libre) ? libre : ms;
const t0 = performance.now();
do {
if (pasos[mio.i]() !== false) mio.i++;
} while (mio.i < pasos.length && performance.now() - t0 < tope);
}
enCurso = null;
mio.plan.fin();
} finally {
if (enCurso === mio) enCurso = null;
}
}
const TROZO = 1 << 13;
function realMapPlan(id, tope, soloDibujo = false) {
const data = REAL_MAP_DATA[id];
if (!data) throw new Error(`Mapa desconocido: ${id}`);
const { w, h } = data;
const size = w * h;
const c = { terrain: null, bin: null, k: 0, i: 0, st: null, shade: null, river: null, lineas: null, li: 0, rios: null, map: null, lab: null, costa: null, relieve: null, countries: null };
const sigue = (clave, crea, listo) => () => {
if (!c[clave]) {
c[clave] = crea();
return false;
}
const r = c[clave].next();
if (!r.done) return false;
c[clave] = null;
listo?.(r.value);
return true;
};
const paraJugar = (...ps) => (soloDibujo ? [] : ps);
const pasos = [
() => {
if (!c.terrain) {
c.terrain = new Uint8Array(size);
c.bin = atob(data.rle);
}
const { terrain, bin } = c;
let { k, i } = c;
for (const end = i + tope * 4; k < bin.length && i < end; k++) {
const b = bin.charCodeAt(k);
const n = (b & 63) + 1;
terrain.fill(b >> 6, i, i + n);
i += n;
}
c.k = k;
c.i = i;
if (k < bin.length) return false;
if (i !== size) throw new Error(`Mapa ${id} dañado`);
c.bin = null;
carveStraits(data, terrain);
return true;
},
...paraJugar(
() => {
if (!c.st) {
c.st = shadeBegin(w, h, c.terrain);
return false;
}
return shadeSeed(c.st, tope);
},
() => shadeSpread(c.st, tope),
() => {
if (!shadeFill(c.st, id, tope)) return false;
c.shade = c.st.shade;
c.st = null;
return true;
},
),
() => {
if (!c.lineas) {
c.lineas = [...(RIVERS[id] || []), ...mouthLines(data)];
c.river = new Uint8Array(size);
return false;
}
const hasta = Math.min(c.lineas.length, c.li + Math.max(1, tope >> 10));
markRivers(w, h, c.terrain, c.lineas.slice(c.li, hasta), c.river);
c.li = hasta;
if (hasta < c.lineas.length) return false;
c.lineas = null;
return true;
},
sigue('rios', () => riversToWaterSteps(w, h, c.terrain, c.river, c.shade, tope)),
() => {
c.map = new GameMap(w, h, c.terrain, c.shade, c.river, false);
},
...paraJugar(
() => {
if (!c.lab) {
c.lab = labelBegin(c.map, true);
return false;
}
if (!labelSome(c.lab, tope)) return false;
c.map._ponTierra(c.lab);
c.lab = null;
return true;
},
() => {
if (!c.lab) {
c.lab = labelBegin(c.map, false);
return false;
}
if (!labelSome(c.lab, tope)) return false;
c.map._ponAgua(c.lab);
c.lab = null;
return true;
},
sigue('costa', () => c.map._coastSteps(tope * 2)),
),
() => {
c.map.lat = data.lat || null;
c.map.relief = null;
c.map.depth = null;
},
...(data.relief ? [sigue('relieve', () => decodeReliefSteps(data.relief, RELIEF_MAX_M, tope * 4), (v) => (c.map.relief = v))] : []),
...(data.depth ? [sigue('relieve', () => decodeReliefSteps(data.depth, DEPTH_MAX_M, tope * 4), (v) => (c.map.depth = v))] : []),
() => {
const map = c.map;
if (data.lon && data.lat) {
const mid = (((data.lat[0] + data.lat[1]) / 2) * Math.PI) / 180;
map.tileKm = ((data.lon[1] - data.lon[0]) * 111 * Math.max(0.3, Math.cos(mid))) / w;
}
if (soloDibujo) return;
map.rowWeight = data.lat ? rowWeights(data.lat, h) : null;
c.countries = data.countries.map(([name, tile, area, iso]) => ({ name, tile: map.isLand(tile) ? tile : nearestLand(map, tile), area, iso: iso || '' }));
},
];
const hecho = () => ({ map: c.map, countries: c.countries });
const fin = () => {
lastReal = { id, map: c.map, countries: c.countries };
return { map: c.map, countries: c.countries.map((x) => ({ ...x })) };
};
return { pasos, fin, hecho };
}
function nearestLand(map, tile) {
const nb = new Int32Array(4);
const seen = new Set([tile]);
let frontier = [tile];
while (frontier.length) {
let best = -1;
for (const t of frontier) {
if (map.isLand(t) && (best < 0 || map.landBodySizes[map.masaTierra(t)] > map.landBodySizes[map.masaTierra(best)])) best = t;
}
if (best >= 0) return best;
const next = [];
for (const t of frontier) {
const c = map.neighbors(t, nb);
for (let k = 0; k < c; k++) {
if (seen.has(nb[k])) continue;
seen.add(nb[k]);
next.push(nb[k]);
}
}
frontier = next;
}
return tile;
}
const STRAITS = [
[
[29.2, 41.35],
[29.07, 41.15],
[28.99, 40.98],
[28.6, 40.85],
[27.6, 40.7],
[26.9, 40.45],
[26.55, 40.2],
[26.2, 40.02],
[25.9, 39.95],
],
];
const MOUTHS = [
[
[31.26, 29.18],
[31.26, 30.06],
[30.95, 30.55],
[30.6, 31.1],
[30.38, 31.45],
[30.3, 31.75],
],
[
[6.18, 51.81],
[5.1, 51.81],
[4.45, 51.9],
[4.05, 51.98],
[3.75, 52.02],
],
];
function mouthLines(data) {
if (!data.lon || !data.lat) return [];
const { w, h } = data;
const [lon0, lon1] = data.lon;
const [lat0, lat1] = data.lat;
const top = millerY(lat1);
const span = top - millerY(lat0);
const out = [];
for (const line of MOUTHS) {
if (!line.every(([lon, lat]) => lon >= lon0 && lon <= lon1 && lat >= lat0 && lat <= lat1)) continue;
const pts = [2];
for (const [lon, lat] of line) {
pts.push(Math.min(w - 1, Math.floor(((lon - lon0) / (lon1 - lon0)) * w)), Math.min(h - 1, Math.floor(((top - millerY(lat)) / span) * h)));
}
out.push(pts);
}
return out;
}
const millerY = (lat) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * ((lat * Math.PI) / 180)));
function rowWeights([lat0, lat1], h) {
const top = millerY(lat1);
const span = top - millerY(lat0);
const out = new Float32Array(h);
for (let y = 0; y < h; y++) {
const m = top - ((y + 0.5) / h) * span;
const lat = 2.5 * Math.atan(Math.exp(0.8 * m)) - (5 * Math.PI) / 8;
out[y] = Math.max(0, Math.cos(lat) * Math.cos(0.8 * lat));
}
return out;
}
function carveStraits(data, terrain) {
if (!data.lon || !data.lat) return;
const { w, h } = data;
const [lon0, lon1] = data.lon;
const [lat0, lat1] = data.lat;
const top = millerY(lat1);
const span = top - millerY(lat0);
const toXY = ([lon, lat]) => [((lon - lon0) / (lon1 - lon0)) * w, ((top - millerY(lat)) / span) * h];
for (const line of STRAITS) {
if (!line.every(([lon, lat]) => lon >= lon0 && lon <= lon1 && lat >= lat0 && lat <= lat1)) continue;
for (let k = 0; k + 1 < line.length; k++) {
const [ax, ay] = toXY(line[k]);
const [bx, by] = toXY(line[k + 1]);
const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 4));
for (let s = 0; s <= steps; s++) {
const x = Math.floor(ax + ((bx - ax) * s) / steps);
const y = Math.floor(ay + ((by - ay) * s) / steps);
for (let dy = 0; dy < 2; dy++) {
for (let dx = 0; dx < 2; dx++) {
const xx = x + dx;
const yy = y + dy;
if (xx >= 0 && yy >= 0 && xx < w && yy < h) terrain[yy * w + xx] = 0;
}
}
}
}
}
}
const RELIEF_MAX_M = 6500;
const DEPTH_MAX_M = 8000;
function decodeRelief(relief, maxM = RELIEF_MAX_M) {
const pasos = decodeReliefSteps(relief, maxM, 0x7fffffff);
for (;;) {
const r = pasos.next();
if (r.done) return r.value;
}
}
function* decodeReliefSteps({ w, h, step, d, data }, maxM, tope) {
const bin = atob(data);
const out = new Float32Array(w * h);
yield;
let o = 0;
let prev = 1;
for (let k = 0; k < bin.length; ) {
for (const end = k + tope; k < bin.length && k < end; k++) {
let b = bin.charCodeAt(k);
if (b === 0) {
o += bin.charCodeAt(++k);
continue;
}
if (d) prev = b = ((prev + b - 2) % 255) + 1;
const q = (b - 1) / 254;
out[o++] = q * q * maxM;
}
yield;
}
return { w, h, step, data: out };
}
function shadeBegin(w, h, terrain) {
const size = w * h;
return { w, size, terrain, dist: new Uint8Array(size), t: 0, shade: null, rough: null };
}
function shadeSeed(st, tope = 0x7fffffff) {
const { w, size, terrain, dist } = st;
const end = Math.min(size, st.t + tope);
let x = st.t % w;
for (let t = st.t; t < end; t++) {
const k = terrain[t];
let d = 255;
if (k === WATER || k === MOUNTAIN) {
if (x > 0) d = terrain[t - 1] === k ? dist[t - 1] + 1 : 1;
if (t >= w) {
const a = terrain[t - w] === k ? dist[t - w] + 1 : 1;
if (a < d) d = a;
}
}
dist[t] = d < 255 ? d : 255;
if (++x === w) x = 0;
}
st.t = end;
return end >= size;
}
function shadeSpread(st, tope = 0x7fffffff) {
const { w, size, terrain, dist } = st;
const end = Math.max(0, st.t - tope);
let x = (st.t - 1) % w;
for (let t = st.t - 1; t >= end; t--) {
const k = terrain[t];
if (k === WATER || k === MOUNTAIN) {
let d = dist[t];
if (x < w - 1) {
const a = terrain[t + 1] === k ? dist[t + 1] + 1 : 1;
if (a < d) d = a;
}
if (t + w < size) {
const a = terrain[t + w] === k ? dist[t + w] + 1 : 1;
if (a < d) d = a;
}
dist[t] = d;
}
if (--x < 0) x = w - 1;
}
st.t = end;
return end === 0;
}
function shadeFill(st, id, tope = 0x7fffffff) {
const { w, size, terrain, dist } = st;
if (!st.shade) {
st.shade = new Uint8Array(size);
st.rough = createNoise2D(hashString(id));
}
const { shade, rough } = st;
const end = Math.min(size, st.t + tope);
for (let t = st.t; t < end; t++) {
const d = dist[t] / RES;
if (terrain[t] === WATER) shade[t] = Math.min(255, d * 14);
else if (terrain[t] === MOUNTAIN) {
const grain = fbm(rough, (t % w) / (6 * RES), ((t / w) | 0) / (6 * RES), 3);
shade[t] = clampByte(Math.min(d, 8) * 26 + (grain - 0.5) * 60);
} else shade[t] = 128;
}
st.t = end;
return end >= size;
}

return { GameMap, generateMap, riversToWater, riversToWaterSteps, markRivers, loadRealMap, realMapCached, adoptRealMap, realMapSteps, prepareRealMap, decodeRelief };
};
__f['config'] = function () {
const TICK_MS = 100;
const RES = 4;
const AREA = RES * RES;
const CALIB_RES = 3;
const GRID = RES / CALIB_RES;
const GRID2 = GRID * GRID;
const TERRAIN = { WATER: 0, PLAINS: 1, HIGHLAND: 2, MOUNTAIN: 3 };
const TERRAIN_NAMES = ['Agua', 'Hierba', 'Tierra', 'Roca', 'Nieve'];
const CAP_WALL = [3, 4.25, 5.5, 6.75, 8, 9, 10, 10.5, 9, 9.25, 9.5, 9.75, 10];
const CONFIG = {
spawnTicks: 300,
minSpawnBodySize: 150 * AREA,
soldierShare: 0.7,
minSoldierShare: 0.05,
growRough: 1,
growGrain: RES,
growPace: 0.8,
growPaceColony: 0.88,
pvpRampFrom: 3600,
pvpRampTo: 6000,
pvpLateBoost: 0.35,
growPaceRampFrom: 900,
growPaceRampTo: 1500,
growLobes: 0.5,
growLobeCell: 8 * RES,
growTerrain: 2.4,
growCorner: 0.41,
frontMemory: 6,
growFocusStretch: 0.2,
growFocusPvp: 0.8,
growRoughPvp: 0.8,
growLobesPvp: 0.4,
maxBoats: 3,
boatSpeed: 0.33 * RES,
startGold: 0,
techBase: 150000,
techGrowth: 1.6,
techTicks: 300,
techTicksPer: 100,
specChangeCost: 300000,
pactTicks: 3000,
peaceTicks: 1200,
offerTicks: 150,
offerCooldownTicks: 600,
helpCooldownTicks: 300,
capitalShare: 0.4,
dominionHoldTicks: 300,
lootShare: 0.6,
colonyGoldPerArea: 40,
dominionWarnAt: [0.7, 0.9],
capitalHoldTicks: 600,
economyGoalPerMin: 900000,
economyHoldTicks: 1200,
survivalDefaultMin: 20,
colonyLandPer: 500 * AREA,
colonyMax: 300,
buildingMinDist: 3 * RES,
buildSnap: 3 * RES,
portSnap: 6 * RES,
fortRadius: 12 * RES,
capitalWallRadii: CAP_WALL.map((x) => Math.round(x * RES)),
capitalWallRadius: Math.round(CAP_WALL[0] * RES),
capitalWallRadiusMax: Math.round(CAP_WALL[12] * RES),
capitalOuterRadius: 17 * RES,
capitalSamRange: 26 * RES,
capitalSamHit: 0.8,
capitalSamShots: 2,
capitalMoveCooldown: 1800,
capitalClearance: 3,
fortDefenseMult: 3,
maxLevel: 5,
upgradeTimeMult: 0.8,
fortRadiusPerLevel: 2 * RES,
fortMultPerLevel: 0.4,
siloReloadPerLevel: 0.15,
samRangePerLevel: 4 * RES,
samHitPerLevel: 0.03,
samShotsPerLevel: 1,
warshipHp: 100,
warshipDamage: 1.5,
warshipRange: 9 * RES,
warshipSpeed: 0.3 * RES,
warshipPatrol: 22 * RES,
warshipGuard: 34 * RES,
warshipsPerPort: 3,
tradeSpeed: 0.252 * RES,
railRange: 24 * RES,
railRangePerLevel: 6 * RES,
railMaxPerFactory: 3,
railJoinDist: 1.5 * RES,
railMaxWater: 2 * RES,
railRefresh: 20,
trainEveryMin: 150,
trainEveryMax: 300,
trainFactoryBoost: 0.1,
trainLevelBoost: 0.25,
trainBoostMax: 2.5,
trainDiminish: 0.03,
trainEveryFloor: 40,
trainSpeed: 0.32 * RES,
trainPace: 0.8 * RES,
missileRadius: 8 * RES,
hbombRadius: 2.2,
mirvWarheads: 24,
mirvRadius: 0.55,
missileSpeed: 1.2 * RES,
interceptorSpeed: 3 * RES,
missileRange: 220 * RES,
siloReload: 150,
missileTroopLoss: 1.2,
samRange: 30 * RES,
samShots: 2,
samGap: 3,
samReload: 70,
samReloadPerLevel: 0.1,
samHitChance: 0.85,
samHitMax: 0.98,
maxAllies: 3,
allianceRequestTicks: 150,
rejectCooldownTicks: 600,
traitorTicks: 600,
emojiTicks: 40,
emojiCooldownTicks: 20,
breakEvery: 3000,
breakTruce: 300,
breakHoldMs: 30000,
botThinkMin: 5,
botThinkMax: 16,
botDiplomacyStartTicks: 600,
};
const DEFAULT_RULES = {
winShare: 0.5,
startGold: 0,
missiles: true,
warships: true,
colonies: null,
troopMult: 1,
goldMult: 1,
priceMult: 1,
truceMin: 0,
timeLimitMin: 0,
alliances: true,
boats: true,
factories: true,
victory: 'dominio',
coop: false,
coopRoles: false,
economy: 'fixed',
profile: 'clasico',
capitals: true,
taxes: true,
aiProfiles: true,
disputes: true,
breaks: true,
};
const PROFILE_IDS = ['clasico', 'trinchera'];
function migrateRules(r) {
if (!r || typeof r !== 'object') return r;
return r.profile === undefined ? { ...r, profile: 'trinchera' } : r;
}
const ECONOMY_MODES = ['fixed', 'workers'];
const DIFFICULTIES = ['facil', 'normal', 'dificil', 'imposible'];
const VICTORY_MODES = ['dominio', 'capitales', 'economia', 'supervivencia'];
const RULE_MULTS = [0.5, 1, 2];
const TRUCE_MINS = [0, 1, 3, 5];
const TIME_LIMITS = [0, 10, 20, 30];
const WIN_SHARES = [0.5, 0.7, 0.9];
const GOLD_STEPS = [0, 100000, 250000, 500000, 1000000, 2000000, 3000000, 5000000, 10000000];
function cleanRules(raw) {
const r = raw && typeof raw === 'object' ? raw : {};
return {
winShare: WIN_SHARES.includes(r.winShare) ? r.winShare : DEFAULT_RULES.winShare,
startGold: Number.isFinite(r.startGold) ? Math.max(0, Math.min(GOLD_STEPS[GOLD_STEPS.length - 1], Math.round(r.startGold))) : DEFAULT_RULES.startGold,
missiles: r.missiles !== false,
warships: r.warships !== false,
colonies: Number.isFinite(r.colonies) ? Math.max(0, Math.min(CONFIG.colonyMax, Math.round(r.colonies))) : null,
troopMult: RULE_MULTS.includes(r.troopMult) ? r.troopMult : 1,
goldMult: RULE_MULTS.includes(r.goldMult) ? r.goldMult : 1,
priceMult: RULE_MULTS.includes(r.priceMult) ? r.priceMult : 1,
truceMin: TRUCE_MINS.includes(r.truceMin) ? r.truceMin : 0,
timeLimitMin: TIME_LIMITS.includes(r.timeLimitMin) ? r.timeLimitMin : 0,
alliances: r.alliances !== false,
boats: r.boats !== false,
factories: r.factories !== false,
victory: VICTORY_MODES.includes(r.victory) && !(r.victory === 'capitales' && r.profile === 'clasico') ? r.victory : 'dominio',
coop: r.coop === true,
coopRoles: r.coop === true && r.coopRoles === true,
economy: ECONOMY_MODES.includes(r.economy) ? r.economy : 'fixed',
profile: PROFILE_IDS.includes(r.profile) ? r.profile : 'trinchera',
capitals: r.capitals !== false,
taxes: r.taxes !== false,
aiProfiles: r.aiProfiles !== false,
disputes: r.disputes !== false,
breaks: r.breaks !== false,
};
}
const EMOJIS = ['👍', '👎', '🤝', '😠', '😂', '😢', '🔥', '⚔️', '🏳️', '❤️'];
const FLAG_ID = /^[a-z]{2,3}(-[a-z0-9]{2,5})?$/;
function cleanFlag(v) {
return typeof v === 'string' && FLAG_ID.test(v) ? v : '';
}
const BUILDINGS = {
city: { name: 'Ciudad', fem: true, base: 125000, build: 50, key: 'KeyQ', desc: '+25.000 de techo de tropas por nivel' },
capital: { name: 'Capital', fem: true, base: 0, build: 0, key: '', unique: true, desc: 'Amurallada (defensa ×6 dentro y ×2,5 en las afueras), con escudo antimisiles y banco de tropas; las bombas no destruyen lo que hay dentro' },
capUp: { name: 'Mejorar la capital', short: 'Capital', fem: true, base: 150000, build: 0, key: 'KeyZ', unit: 'capital', track: 'up', desc: '+20 % de oro pasivo, +15 % de capacidad del banco de tropas y murallas más fuertes por nivel (cuesta oro y tropas)' },
port: { name: 'Puerto', fem: false, base: 125000, build: 60, key: 'KeyE', coastal: true, desc: 'Lanza mercantes a puertos de otros jugadores: los dos cobráis al llegar (comparte precio con las fábricas)' },
fort: { name: 'Puesto defensivo', short: 'Puesto', fem: false, base: 50000, build: 40, key: 'KeyR', desc: 'Defensa ×3 alrededor (tiempo y bajas del atacante)' },
factory: { name: 'Fábrica', fem: true, base: 125000, build: 60, key: 'KeyF', desc: 'Tiende vías a las estaciones cercanas; sus trenes dan oro al llegar (10k propia o neutral, 35k aliada). Comparte precio con los puertos' },
silo: { name: 'Silo', fem: false, base: 1000000, build: 90, key: 'KeyG', fixed: true, desc: 'Permite lanzar bombas' },
sam: { name: 'Antimisiles', fem: false, base: 1500000, build: 160, key: 'KeyH', desc: 'Derriba bombas enemigas cercanas: salvas de 2 interceptores (+1 por nivel) con un 85 % de acierto cada uno; recarga en 7 s' },
warship: { name: 'Buque', fem: false, base: 250000, build: 0, key: 'KeyT', unit: 'ship', desc: 'Clic en el mar: patrulla esa zona para siempre; hunde buques y transportes y captura mercantes' },
missile: { name: 'Bomba atómica', short: 'Atómica', fem: true, base: 750000, build: 0, key: 'KeyM', unit: 'missile', fixed: true, desc: 'Arrasa una zona enemiga' },
hbomb: { name: 'Bomba H', fem: true, base: 5000000, build: 0, key: 'KeyJ', unit: 'missile', fixed: true, desc: 'Bomba de hidrógeno: arrasa una zona mucho mayor' },
mirv: { name: 'MIRV', fem: false, base: 25000000, build: 0, key: 'KeyK', unit: 'missile', fixed: true, desc: 'Se divide en muchas cabezas que caen por todo el país enemigo' },
};
const STRUCTURE_KINDS = ['city', 'capital', 'port', 'fort', 'factory', 'silo', 'sam'];
const UNLOCK_LEVEL = { port: 2, warship: 2, factory: 4, sam: 5, silo: 6, missile: 6, hbomb: 8, mirv: 12 };
function unlockLevel(kind) {
return UNLOCK_LEVEL[kind] || 0;
}
const BUILDING_KINDS = Object.keys(BUILDINGS).filter((k) => !BUILDINGS[k].unique);
const BUILD_GROUPS = [
{ id: 'economia', name: 'Economía', icon: 'city', kinds: ['city', 'port', 'factory'] },
{ id: 'defensa', name: 'Defensa', icon: 'fort', kinds: ['fort', 'sam', 'warship'] },
{ id: 'ataque', name: 'Ataque', icon: 'missile', kinds: ['silo', 'missile', 'hbomb', 'mirv'] },
];
function colonyCount(landCount, bots) {
const n = Math.round((landCount / CONFIG.colonyLandPer) * Math.min(1, bots / 20));
return Math.max(3, Math.min(CONFIG.colonyMax, n));
}
const MAP_SIZES = {
pequeno: { w: 360 * RES, h: 210 * RES, label: 'Pequeño' },
mediano: { w: 520 * RES, h: 300 * RES, label: 'Mediano' },
grande: { w: 720 * RES, h: 420 * RES, label: 'Grande' },
};
const REAL_MAPS = {
mundo: 'Mundo',
europa: 'Europa',
norteamerica: 'Norteamérica',
sudamerica: 'Sudamérica',
africa: 'África',
asia: 'Asia',
mediterraneo: 'Mediterráneo',
orientemedio: 'Oriente Medio',
caribe: 'Centroamérica',
sudesteasiatico: 'Sudeste Asiático',
extremooriente: 'Extremo Oriente',
asiasur: 'Asia del Sur',
};
const REAL_MAP_BOUNDS = {
mundo: { lon: [-180, 180], lat: [-60, 82.72] },
europa: { lon: [-25, 45], lat: [34, 71] },
norteamerica: { lon: [-170, -50], lat: [7, 72] },
sudamerica: { lon: [-92, -30], lat: [-56, 14] },
africa: { lon: [-20, 55], lat: [-36, 38] },
asia: { lon: [25, 150], lat: [-11, 62] },
mediterraneo: { lon: [-10, 37], lat: [29, 47] },
orientemedio: { lon: [24, 64], lat: [11, 43] },
caribe: { lon: [-118, -58], lat: [5, 33] },
sudesteasiatico: { lon: [90, 142], lat: [-11, 28] },
extremooriente: { lon: [100, 150], lat: [18, 54] },
asiasur: { lon: [58, 100], lat: [5, 40] },
};
const MAP_IDS = [...Object.keys(REAL_MAPS), ...Object.keys(MAP_SIZES)];
function mapLabel(id) {
return REAL_MAPS[id] || (MAP_SIZES[id] && MAP_SIZES[id].label) || '—';
}

return { TICK_MS, RES, AREA, CALIB_RES, GRID, GRID2, TERRAIN, TERRAIN_NAMES, CONFIG, DEFAULT_RULES, PROFILE_IDS, migrateRules, ECONOMY_MODES, DIFFICULTIES, VICTORY_MODES, RULE_MULTS, TRUCE_MINS, TIME_LIMITS, WIN_SHARES, GOLD_STEPS, cleanRules, EMOJIS, FLAG_ID, cleanFlag, BUILDINGS, STRUCTURE_KINDS, UNLOCK_LEVEL, unlockLevel, BUILDING_KINDS, BUILD_GROUPS, colonyCount, MAP_SIZES, REAL_MAPS, REAL_MAP_BOUNDS, MAP_IDS, mapLabel };
};
__f['rng'] = function () {
function mulberry32(seed) {
let a = seed >>> 0;
return function () {
a = (a + 0x6d2b79f5) >>> 0;
let t = a;
t = Math.imul(t ^ (t >>> 15), t | 1);
t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
}
class Rng {
constructor(seed) {
let a = seed >>> 0;
this._next = () => {
a = (a + 0x6d2b79f5) >>> 0;
let t = a;
t = Math.imul(t ^ (t >>> 15), t | 1);
t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
this.peek = () => a;
}
float() {
return this._next();
}
int(min, max) {
return min + Math.floor(this._next() * (max - min + 1));
}
pick(arr) {
return arr[Math.floor(this._next() * arr.length)];
}
chance(p) {
return this._next() < p;
}
}
function hashString(str) {
let h = 2166136261 >>> 0;
for (let i = 0; i < str.length; i++) {
h ^= str.charCodeAt(i);
h = Math.imul(h, 16777619);
}
return h >>> 0;
}

return { mulberry32, Rng, hashString };
};
__f['noise'] = function () {
const { Rng } = __require('rng');
function createNoise2D(seed) {
const rng = new Rng(seed);
const perm = new Uint8Array(512);
const base = new Uint8Array(256);
for (let i = 0; i < 256; i++) base[i] = i;
for (let i = 255; i > 0; i--) {
const j = rng.int(0, i);
const tmp = base[i];
base[i] = base[j];
base[j] = tmp;
}
for (let i = 0; i < 512; i++) perm[i] = base[i & 255];
const values = new Float32Array(256);
for (let i = 0; i < 256; i++) values[i] = rng.float();
const lattice = (ix, iy) => values[perm[(ix & 255) + perm[iy & 255]]];
return function noise(x, y) {
const x0 = Math.floor(x);
const y0 = Math.floor(y);
const fx = x - x0;
const fy = y - y0;
const sx = fx * fx * (3 - 2 * fx);
const sy = fy * fy * (3 - 2 * fy);
const v00 = lattice(x0, y0);
const v10 = lattice(x0 + 1, y0);
const v01 = lattice(x0, y0 + 1);
const v11 = lattice(x0 + 1, y0 + 1);
const a = v00 + (v10 - v00) * sx;
const b = v01 + (v11 - v01) * sx;
return a + (b - a) * sy;
};
}
function fbm(noise, x, y, octaves, lacunarity = 2, gain = 0.5) {
let amp = 1;
let freq = 1;
let sum = 0;
let norm = 0;
for (let o = 0; o < octaves; o++) {
sum += noise(x * freq, y * freq) * amp;
norm += amp;
amp *= gain;
freq *= lacunarity;
}
return sum / norm;
}
function hash2(x, y, s) {
let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647)) | 0;
h = Math.imul(h ^ (h >>> 13), 1274126177);
return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function valueNoise(x, y, cell, seed) {
const fx = x / cell;
const fy = y / cell;
const x0 = Math.floor(fx);
const y0 = Math.floor(fy);
const tx = fx - x0;
const ty = fy - y0;
const sx = tx * tx * (3 - 2 * tx);
const sy = ty * ty * (3 - 2 * ty);
const a = hash2(x0, y0, seed);
const b = hash2(x0 + 1, y0, seed);
const c = hash2(x0, y0 + 1, seed);
const d = hash2(x0 + 1, y0 + 1, seed);
return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

return { createNoise2D, fbm, hash2, valueNoise };
};
__f['mapas-reales'] = function () {
const REAL_MAP_DATA = {};
return { REAL_MAP_DATA };
};
__f['rios'] = function () {
const RIVERS = {};
return { RIVERS };
};
__f['suelo'] = function () {
const { RES, TERRAIN } = __require('config');
const { hash2 } = __require('noise');
const { WATER } = TERRAIN;
const SOIL = { WATER: 0, GRASS: 1, DRY: 2, DESERT: 3, SAND: 4, ROCK: 5, SNOW: 6 };
const KIND_OF = [0, 1, 1, 2, 2, 3, 4];
const FALLBACK_M = [0, 150, 1200, 2600];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => {
const t = clamp((v - a) / (b - a), 0, 1);
return t * t * (3 - 2 * t);
};
function terrainSeed(map) {
return (map.width * 73856093) ^ (map.height * 19349663);
}
function latitudes(map) {
if (!map.lat) return null;
const H = map.height;
const miller = (d) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * ((d * Math.PI) / 180)));
const yTop = miller(map.lat[1]);
const yBottom = miller(map.lat[0]);
const lats = new Float64Array(H);
for (let y = 0; y < H; y++) {
const m = yTop - ((y + 0.5) / H) * (yTop - yBottom);
lats[y] = Math.round((2.5 * (Math.atan(Math.exp(0.8 * m)) - Math.PI / 4) * 180 * 1000) / Math.PI) / 1000;
}
return lats;
}
const SOIL_FROM = [0, 0, 300, 430, 430, 1450, 2700];
function soilClass(v, sandy = false) {
if (v < 300) return SOIL.GRASS;
if (v < 430) return SOIL.DRY;
if (v < 1450) return sandy ? SOIL.SAND : SOIL.DESERT;
if (v < 2700) return SOIL.ROCK;
return SOIL.SNOW;
}
const dryBand = (lat) => smooth(10, 17, lat) * (1 - smooth(31, 38, lat));
const coldBand = (lat) => smooth(56, 76, lat);
const chillAt = (cold, e) => cold * smooth(150, 1000, e);
const DRY_M = 650;
const COLD_M = 1100;
class RuidoPorFilas {
constructor(W, cell, seed) {
this.cell = cell;
this.seed = seed;
this.x0 = new Int32Array(W);
this.sx = new Float64Array(W);
for (let x = 0; x < W; x++) {
const fx = x / cell;
const x0 = Math.floor(fx);
const tx = fx - x0;
this.x0[x] = x0;
this.sx[x] = tx * tx * (3 - 2 * tx);
}
const n = this.x0[W - 1] + 2;
this.y0 = -9;
this.sy = 0;
this.arriba = new Float64Array(n);
this.abajo = new Float64Array(n);
}
fila(y) {
const fy = y / this.cell;
const y0 = Math.floor(fy);
const ty = fy - y0;
this.sy = ty * ty * (3 - 2 * ty);
if (y0 === this.y0) return;
const { arriba, abajo, seed } = this;
if (y0 === this.y0 + 1) {
this.arriba = abajo;
this.abajo = arriba;
} else for (let k = 0; k < arriba.length; k++) arriba[k] = hash2(k, y0, seed);
const nueva = this.abajo;
for (let k = 0; k < nueva.length; k++) nueva[k] = hash2(k, y0 + 1, seed);
this.y0 = y0;
}
en(x) {
const k = this.x0[x];
const sx = this.sx[x];
const { sy } = this;
const a = this.arriba[k];
const b = this.arriba[k + 1];
const c = this.abajo[k];
const d = this.abajo[k + 1];
return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
}
function soilScanner(map, sink = null) {
const { width: W, terrain } = map;
const seed = terrainSeed(map);
const latOf = latitudes(map);
const rel = map.relief;
const cresta1 = new RuidoPorFilas(W, 2.4 * RES, seed + 21);
const cresta2 = new RuidoPorFilas(W, 1 * RES, seed + 22);
const humedad1 = new RuidoPorFilas(W, 30 * RES, seed);
const humedad2 = new RuidoPorFilas(W, 6 * RES, seed + 3);
const manchas = new RuidoPorFilas(W, 1.5 * RES, seed + 5);
const cuencas = new RuidoPorFilas(W, 4 * RES, seed + 7);
const ruidos = [cresta1, cresta2, humedad1, humedad2, manchas, cuencas];
return (cls, yA, yB) => {
for (let y = yA; y < yB; y++) {
for (const r of ruidos) r.fila(y);
const lat = latOf ? Math.abs(latOf[y]) : -1;
const sub = lat >= 0 ? dryBand(lat) : 0;
const cold = lat >= 0 ? coldBand(lat) : 0;
const fy = rel ? y / rel.step : 0;
const y0 = rel ? Math.min(rel.h - 2, fy | 0) : 0;
const ty = fy - y0;
for (let x = 0; x < W; x++) {
const i = y * W + x;
const t = terrain[i];
if (t === WATER) continue;
let e;
let span = 0;
if (rel) {
const fx = x / rel.step;
const x0 = Math.min(rel.w - 2, fx | 0);
const tx = fx - x0;
const k = y0 * rel.w + x0;
const d = rel.data;
const a = d[k];
const b = d[k + 1];
const c = d[k + rel.w];
const dd = d[k + rel.w + 1];
e = a + (b - a) * tx + (c - a) * ty + (a - b - c + dd) * tx * ty;
span = Math.max(a, b, c, dd) - Math.min(a, b, c, dd);
} else e = FALLBACK_M[t];
const rough = Math.max(smooth(500, 2800, e) * 0.6, smooth(80, 650, span));
let ridge = 0;
if (rough > 0) {
const r1 = 1 - Math.abs(cresta1.en(x) * 2 - 1);
const r2 = 1 - Math.abs(cresta2.en(x) * 2 - 1);
ridge = (r1 * 0.65 + r2 * 0.35) * rough;
}
const moist = humedad1.en(x) * 0.72 + humedad2.en(x) * 0.28;
const dry = lat >= 0 ? clamp(sub * (1.3 - moist * 0.8), 0, 1) : smooth(0.34, 0.16, moist);
const speck = hash2(x, y, seed + 17);
const patch = manchas.en(x);
const chill = chillAt(cold, e);
const v = e + ridge * 300 + dry * DRY_M + chill * COLD_M + (patch - 0.5) * 110 + (speck - 0.5) * 70;
const sandy = dry > 0.4 && e + (cuencas.en(x) - 0.5) * 260 + (speck - 0.5) * 90 < 330;
const c = soilClass(v, sandy);
cls[i] = c;
if (sink) sink(i, c, e, v, dry, cold, chill, speck);
}
}
};
}
function soilOf(map) {
if (!map.soil) {
const cls = new Uint8Array(map.size);
soilScanner(map)(cls, 0, map.height);
map.soil = cls;
}
return map.soil;
}
function soilKinds(map) {
if (!map.soilKind) {
const cls = soilOf(map);
const k = new Uint8Array(cls.length);
for (let i = 0; i < cls.length; i++) k[i] = KIND_OF[cls[i]];
map.soilKind = k;
}
return map.soilKind;
}

return { SOIL, terrainSeed, SOIL_FROM, soilClass, dryBand, coldBand, chillAt, DRY_M, COLD_M, soilScanner, soilOf, soilKinds };
};
__f['terreno'] = function () {
const { RES, TERRAIN } = __require('config');
const { hash2 } = __require('noise');
const { landscape } = __require('paisaje');
const { COLD_M, DRY_M, SOIL, SOIL_FROM, chillAt, coldBand, dryBand, soilClass, soilScanner, terrainSeed } = __require('suelo');
const { WATER } = TERRAIN;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => {
const t = clamp((v - a) / (b - a), 0, 1);
return t * t * (3 - 2 * t);
};
function makeCanvas(w, h) {
const c = document.createElement('canvas');
c.width = w;
c.height = h;
return c;
}
function* boxBlurSteps(a, W, H, r, cada = 24) {
const line = new Float32Array(W);
const n = 2 * r + 1;
for (let y = 0; y < H; y++) {
if (y % cada === cada - 1) yield;
const o = y * W;
let sum = 0;
for (let x = -r; x <= r; x++) sum += a[o + clamp(x, 0, W - 1)];
const medio = Math.max(r, W - 1 - r);
let x = 0;
for (; x < W && x < r; x++) {
line[x] = sum / n;
sum += a[o + Math.min(W - 1, x + r + 1)] - a[o];
}
for (; x < medio; x++) {
line[x] = sum / n;
sum += a[o + x + r + 1] - a[o + x - r];
}
for (; x < W; x++) {
line[x] = sum / n;
sum += a[o + W - 1] - a[o + x - r];
}
a.set(line, o);
}
yield;
const sum = new Float64Array(W);
for (let y = -r; y <= r; y++) {
const o = clamp(y, 0, H - 1) * W;
for (let x = 0; x < W; x++) sum[x] += a[o + x];
}
const keep = r + 1;
const old = new Float32Array(keep * W);
for (let y = 0; y < H; y++) {
if (y % cada === cada - 1) yield;
const o = y * W;
const mine = (y % keep) * W;
old.set(a.subarray(o, o + W), mine);
const add = Math.min(H - 1, y + r + 1);
const de = add === y ? old : a;
const addO = add === y ? mine : add * W;
const sub = (Math.max(0, y - r) % keep) * W;
for (let x = 0; x < W; x++) {
const v = sum[x];
a[o + x] = v / n;
sum[x] = v + (de[addO + x] - old[sub + x]);
}
}
}
function boxBlur(a, W, H, r) {
const pasos = boxBlurSteps(a, W, H, r);
while (!pasos.next().done);
}
const RAMPS = [
null,
[[77, 139, 90], [137, 171, 96], 300],
[[158, 174, 100], [178, 174, 108], 130],
[[198, 169, 114], [160, 136, 99], 1020],
[[222, 194, 139], [204, 174, 116], 1020],
[[152, 138, 118], [140, 136, 132], 1250],
[[224, 226, 228], [248, 249, 252], 1800],
];
const BOREAL = [96, 132, 86];
const TUNDRA = [150, 152, 128];
const SEA_SHELF = [28, 91, 135];
const SEA_MID = [17, 54, 98];
const SEA_DEEP = [8, 28, 60];
const SEA = SEA_MID;
const RIVER = [52, 92, 146];
const RIVER_BIG = [40, 74, 126];
function soilColor(cls, v, cold, out) {
const ramp = RAMPS[cls];
const t = clamp((v - SOIL_FROM[cls]) / ramp[2], 0, 1);
let r = lerp(ramp[0][0], ramp[1][0], t);
let g = lerp(ramp[0][1], ramp[1][1], t);
let b = lerp(ramp[0][2], ramp[1][2], t);
if (cold > 0 && cls <= SOIL.SAND) {
const to = cls <= SOIL.DRY ? BOREAL : TUNDRA;
const k = cold * 0.85;
r = lerp(r, to[0], k);
g = lerp(g, to[1], k);
b = lerp(b, to[2], k);
}
out[0] = r;
out[1] = g;
out[2] = b;
return out;
}
function riverEdge(i, W, H, river) {
const x = i % W;
return (x > 0 && !river[i - 1]) || (x < W - 1 && !river[i + 1]) || (i >= W && !river[i - W]) || (i < W * (H - 1) && !river[i + W]);
}
function terrainScale(map) {
return clamp(Math.floor(Math.sqrt(3.2e6 / map.size)), 1, 4);
}
let lastPaint = null;
let enCurso = null;
let enPixeles = null;
function adoptPixels(map, hecho) {
enPixeles = { map, hecho };
}
function terrainReady(map) {
return lastPaint?.map === map || enPixeles?.map === map;
}
function paintTerrain(map) {
if (lastPaint && lastPaint.map === map) return lastPaint.result;
const pasos = enCurso && enCurso.map === map ? enCurso.pasos : paintTerrainSteps(map);
enCurso = null;
let paso = pasos.next();
while (!paso.done) paso = pasos.next();
const result = paso.value;
lastPaint = { map, result };
return result;
}
async function prepareTerrain(map, pausa, ms = 6) {
if (lastPaint && lastPaint.map === map) return;
const mio = { map, pasos: paintTerrainSteps(map) };
enCurso = mio;
for (;;) {
const libre = await pausa();
if (lastPaint && lastPaint.map === map) return;
if (enCurso !== mio) return;
const tope = Number.isFinite(libre) ? libre : ms;
const t0 = performance.now();
do {
const paso = mio.pasos.next();
if (paso.done) {
lastPaint = { map, result: paso.value };
enCurso = null;
return;
}
} while (performance.now() - t0 < tope);
}
}
function forgetTerrain() {
lastPaint = null;
enCurso = null;
}
function* paintTerrainSteps(map) {
const { pixels, scale } = enPixeles?.map === map ? enPixeles.hecho : yield* terrainPixelSteps(map);
const LW = map.width * scale;
const LH = map.height * scale;
const base = makeCanvas(LW, LH);
const ctx = base.getContext('2d');
yield;
for (let y = 0; y < LH; y += 64) {
const h = Math.min(64, LH - y);
ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer, pixels.byteOffset + y * LW * 4, h * LW * 4), LW, h), 0, y);
yield;
}
enPixeles = null;
return { base, scale };
}
function terrainPixels(map) {
const pasos = terrainPixelSteps(map);
for (;;) {
const paso = pasos.next();
if (paso.done) return paso.value;
}
}
const pixel = (r, g, b) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
function* terrainPixelSteps(map) {
const { width: W, height: H, size, terrain } = map;
const S = terrainScale(map);
const seed = terrainSeed(map);
const { land: atlas, sea: waves } = landscape(seed);
const kz = 30 / (Math.max(0.5, map.tileKm || 4) * 1000);
const relief = new Float32Array(size);
yield;
const color = new Uint8ClampedArray(size * 4);
yield;
const rgb = [0, 0, 0];
const alPintar = (i, c, e, v, dry, cold, chill, speck) => {
relief[i] = e * kz;
const fine = v - dry * DRY_M - chill * COLD_M - e;
soilColor(c, v, cold, rgb);
const b = 1 + (speck - 0.5) * 0.05 + clamp(fine / 300, -0.3, 1.1) * 0.09;
const o = i * 4;
color[o] = rgb[0] * b;
color[o + 1] = rgb[1] * b;
color[o + 2] = rgb[2] * b;
};
const soil = new Uint8Array(size);
const filas = soilScanner(map, alPintar);
for (let y = 0; y < H; y += 6) {
filas(soil, y, Math.min(H, y + 6));
yield (y / H) * 0.35;
}
if (!map.soil) map.soil = soil;
yield* boxBlurSteps(relief, W, H, 1);
yield;
const sombrea = (y) => {
for (let x = 1; x < W - 1; x++) {
const i = y * W + x;
if (terrain[i] === WATER) continue;
const h0 = relief[i];
const hl = terrain[i - 1] === WATER ? h0 : relief[i - 1];
const hr = terrain[i + 1] === WATER ? h0 : relief[i + 1];
const hu = terrain[i - W] === WATER ? h0 : relief[i - W];
const hd = terrain[i + W] === WATER ? h0 : relief[i + W];
const dx = (hr - hl) * 0.5;
const dy = (hd - hu) * 0.5;
const lit = (dx + dy + 1) / Math.sqrt(1 + dx * dx + dy * dy);
const m = clamp(1 + (lit - 1) * 0.5, 0.66, 1.21);
const reliefInk = atlas[soil[i]][((y & 255) << 8) | (x & 255)];
const trees = soil[i] === SOIL.GRASS;
const o = i * 4;
color[o] = color[o] * m + (m - 1) * 15 + reliefInk * (trees ? 1.24 : 1);
color[o + 1] = color[o + 1] * m + reliefInk * (trees ? .74 : 1);
color[o + 2] = color[o + 2] * m - (m - 1) * 26 + reliefInk * (trees ? .36 : .9);
}
};
for (let y = 1; y < H - 1; y++) {
if ((y & 15) === 0) yield 0.4 + (y / H) * 0.1;
sombrea(y);
}
const river = map.river && map.river.some((v) => v) ? map.river : null;
const isW = new Uint8Array(size);
for (let i = 0; i < size; i++) {
if ((i & 0x3ffff) === 0x3ffff) yield;
isW[i] = terrain[i] === WATER && !(river && river[i]) ? 1 : 0;
}
yield;
const reach = 60 * RES;
const sd = relief;
const ida = (y) => {
for (let x = 0, i = y * W; x < W; x++, i++) {
let d = 0;
if (isW[i]) {
d = reach;
if (x > 0 && sd[i - 1] + 1 < d) d = sd[i - 1] + 1;
if (y > 0 && sd[i - W] + 1 < d) d = sd[i - W] + 1;
}
sd[i] = d;
}
};
const vuelta = (y) => {
for (let x = W - 1, i = y * W + x; x >= 0; x--, i--) {
let d = sd[i];
if (x < W - 1 && sd[i + 1] + 1 < d) d = sd[i + 1] + 1;
if (y < H - 1 && sd[i + W] + 1 < d) d = sd[i + W] + 1;
sd[i] = d;
}
};
for (let y = 0; y < H; y++) {
if ((y & 31) === 31) yield;
ida(y);
}
for (let y = H - 1; y >= 0; y--) {
if ((y & 31) === 31) yield;
vuelta(y);
}
const sr = Math.max(2, 2 * RES);
yield;
yield* boxBlurSteps(sd, W, H, sr);
yield;
yield* boxBlurSteps(sd, W, H, sr);
yield;
const tile = new Uint32Array(color.buffer);
const pixels = S === 1 ? tile : new Uint32Array(size * S * S);
yield;
const orilla = (i, x, y) => {
const w = isW[i];
return (x > 0 && isW[i - 1] !== w ? 1 : 0) | (x < W - 1 && isW[i + 1] !== w ? 2 : 0) | (y > 0 && isW[i - W] !== w ? 4 : 0) | (y < H - 1 && isW[i + W] !== w ? 8 : 0);
};
const esquinas = (i, x, y) => {
const w = isW[i];
const [o, e, n, s] = [x > 0, x < W - 1, y > 0, y < H - 1];
return (n && o && isW[i - W - 1] !== w ? 16 : 0) | (n && e && isW[i - W + 1] !== w ? 32 : 0) | (s && o && isW[i + W - 1] !== w ? 64 : 0) | (s && e && isW[i + W + 1] !== w ? 128 : 0);
};
const edgeDist = (m, fx, fy) => {
let d = 9;
if (m & 1) d = Math.min(d, fx);
if (m & 2) d = Math.min(d, 1 - fx);
if (m & 4) d = Math.min(d, fy);
if (m & 8) d = Math.min(d, 1 - fy);
if (m & 16) d = Math.min(d, Math.hypot(fx, fy));
if (m & 32) d = Math.min(d, Math.hypot(1 - fx, fy));
if (m & 64) d = Math.min(d, Math.hypot(fx, 1 - fy));
if (m & 128) d = Math.min(d, Math.hypot(1 - fx, 1 - fy));
return d;
};
const far = 26 * RES;
const dep = map.depth;
const mar = new Uint8ClampedArray(4);
const marPx = new Uint32Array(mar.buffer);
mar[3] = 255;
const pinta = (y) => {
const gy = dep ? y / dep.step : 0;
const y0 = dep ? Math.min(dep.h - 2, gy | 0) : 0;
const ty = gy - y0;
for (let x = 0; x < W; x++) {
const i = y * W + x;
if (!isW[i]) {
const rv = river ? river[i] : 0;
if (rv) {
const c = rv === 2 ? RIVER_BIG : RIVER;
const orillaRio = riverEdge(i, W, H, river) ? 0.86 : 1;
for (let py = y * S; py < (y + 1) * S; py++) {
for (let px = x * S; px < (x + 1) * S; px++) {
const bank = orillaRio + (hash2(px, py, seed + 41) - 0.5) * 0.05;
pixels[py * W * S + px] = pixel(clamp(c[0] * bank, 0, 255) | 0, clamp(c[1] * bank, 0, 255) | 0, clamp(c[2] * bank, 0, 255) | 0);
}
}
continue;
}
const o = i * 4;
const r = color[o];
const g = color[o + 1];
const b = color[o + 2];
const m = orilla(i, x, y);
const claro = pixel(r, g, b);
if (S === 1) {
pixels[i] = m ? pixel((r * 0.56) | 0, (g * 0.58) | 0, (b * 0.6) | 0) : claro;
continue;
}
const oscuro = pixel((r * 0.56) | 0, (g * 0.58) | 0, (b * 0.6) | 0);
const todas = m ? m | esquinas(i, x, y) : 0;
for (let a = 0; a < S; a++) for (let k = 0; k < S; k++) pixels[(y * S + a) * W * S + x * S + k] = m && edgeDist(todas, (x * S + k + 0.5) / S - x, (y * S + a + 0.5) / S - y) < 0.5 ? oscuro : claro;
continue;
}
const near = 1 - smooth(0, far, sd[i]);
let deep;
if (dep) {
const gx = x / dep.step;
const x0 = Math.min(dep.w - 2, gx | 0);
const tx = gx - x0;
const k = y0 * dep.w + x0;
const d = dep.data;
const wa = d[k] > 0 ? (1 - tx) * (1 - ty) : 0;
const wb = d[k + 1] > 0 ? tx * (1 - ty) : 0;
const wc = d[k + dep.w] > 0 ? (1 - tx) * ty : 0;
const wdd = d[k + dep.w + 1] > 0 ? tx * ty : 0;
const ws = wa + wb + wc + wdd;
const m = ws > 0 ? (d[k] * wa + d[k + 1] * wb + d[k + dep.w] * wc + d[k + dep.w + 1] * wdd) / ws : d[k] || d[k + 1] || d[k + dep.w] || d[k + dep.w + 1] || 0;
deep = Math.sqrt(clamp(m / 5200, 0, 1));
} else deep = 1 - near;
const t = clamp(deep * (1 - near * 0.4) + (hash2(x, y, seed + 31) - 0.5) * 0.02, 0, 1);
const lo = t < 0.45 ? SEA_SHELF : SEA_MID;
const hi = t < 0.45 ? SEA_MID : SEA_DEEP;
const u = t < 0.45 ? t / 0.45 : (t - 0.45) / 0.55;
let r = lerp(lo[0], hi[0], u);
let g = lerp(lo[1], hi[1], u);
let b = lerp(lo[2], hi[2], u);
const shelf = Math.max(0, 1 - sd[i] / (9 * RES));
const wave = waves[((y & 255) << 8) | (x & 255)];
r += wave * .6;
g += 49 * shelf * shelf + wave;
b += 26 * shelf * shelf + wave;
if (orilla(i, x, y)) {
r += 66;
g += 39;
b += 31;
}
mar[0] = r;
mar[1] = g;
mar[2] = b;
if (S === 1) pixels[i] = marPx[0];
else for (let a = 0; a < S; a++) pixels.fill(marPx[0], (y * S + a) * W * S + x * S, (y * S + a) * W * S + (x + 1) * S);
}
};
for (let y = 0; y < H; y++) {
if ((y & 7) === 7) yield 0.7 + (y / H) * 0.3;
pinta(y);
}
return { pixels, scale: S };
}
function paintMapPreview(canvas, data, crop = null) {
const it = paintMapPreviewSteps(canvas, data, crop, 1 << 30);
while (!it.next().done);
}
function* paintMapPreviewSteps(canvas, data, crop = null, filas = 12) {
const { w, h, terrain, relief } = data;
const [x0, y0, x1, y1] = crop || [0, 0, w, h];
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
const img = ctx.createImageData(W, H);
const d = img.data;
const sx = (x1 - x0) / W;
const sy = (y1 - y0) / H;
const FALLBACK_M = [0, 150, 1200, 2600];
const elev = (tx, ty) => {
const xi = Math.max(0, Math.min(w - 1, tx | 0));
const yi = Math.max(0, Math.min(h - 1, ty | 0));
const t = terrain[yi * w + xi];
if (t === WATER) return -1;
if (!relief) return FALLBACK_M[t];
const fx = Math.max(0, tx) / relief.step;
const fy = Math.max(0, ty) / relief.step;
const gx = Math.max(0, Math.min(relief.w - 2, fx | 0));
const gy = Math.max(0, Math.min(relief.h - 2, fy | 0));
const ax = Math.min(1, fx - gx);
const ay = Math.min(1, fy - gy);
const k = gy * relief.w + gx;
const r = relief.data;
return r[k] + (r[k + 1] - r[k]) * ax + (r[k + relief.w] - r[k]) * ay + (r[k] - r[k + 1] - r[k + relief.w] + r[k + relief.w + 1]) * ax * ay;
};
if (data.lat && !data.latOf) {
const miller = (deg) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * ((deg * Math.PI) / 180)));
const yTop = miller(data.lat[1]);
const yBottom = miller(data.lat[0]);
data.latOf = (ty) => {
const m = yTop - (ty / h) * (yTop - yBottom);
return (2.5 * (Math.atan(Math.exp(0.8 * m)) - Math.PI / 4) * 180) / Math.PI;
};
}
const kz = 30 / (Math.max(0.5, data.tileKm || 4) * 1000);
const rgb = [0, 0, 0];
const sea = (k) => terrain[k] === WATER && !(data.river && data.river[k]);
for (let py = 0; py < H; py++) {
const ty = y0 + (py + 0.5) * sy;
const lat = data.latOf ? Math.abs(data.latOf(ty)) : -1;
const dry = lat >= 0 ? dryBand(lat) * 0.9 : 0;
const cold = lat >= 0 ? coldBand(lat) : 0;
for (let px = 0; px < W; px++) {
const tx = x0 + (px + 0.5) * sx;
const i = Math.min(h - 1, ty | 0) * w + Math.min(w - 1, tx | 0);
const o = (py * W + px) * 4;
d[o + 3] = 255;
if (data.river && data.river[i]) {
const c = data.river[i] === 2 ? RIVER_BIG : RIVER;
d[o] = c[0];
d[o + 1] = c[1];
d[o + 2] = c[2];
continue;
}
if (terrain[i] === WATER) {
d[o] = SEA[0];
d[o + 1] = SEA[1];
d[o + 2] = SEA[2];
continue;
}
const e = elev(tx, ty);
const speck = hash2(px, py, 17);
const v = e + dry * DRY_M + chillAt(cold, e) * COLD_M + (speck - 0.5) * 70;
soilColor(soilClass(v, dry > 0.4 && e < 330), v, cold, rgb);
const el = elev(tx - sx, ty);
const er = elev(tx + sx, ty);
const eu = elev(tx, ty - sy);
const ed = elev(tx, ty + sy);
const dx = ((er < 0 ? e : er) - (el < 0 ? e : el)) * 0.5 * kz;
const dy = ((ed < 0 ? e : ed) - (eu < 0 ? e : eu)) * 0.5 * kz;
let m = clamp(1 + ((dx + dy + 1) / Math.sqrt(1 + dx * dx + dy * dy) - 1) * 0.42, 0.72, 1.16) * (1 + (speck - 0.5) * 0.04);
if (sea(Math.min(h - 1, (ty + sy) | 0) * w + Math.min(w - 1, tx | 0)) || sea(Math.min(h - 1, ty | 0) * w + Math.min(w - 1, (tx + sx) | 0))) m *= 0.58;
d[o] = clamp(rgb[0] * m, 0, 255);
d[o + 1] = clamp(rgb[1] * m, 0, 255);
d[o + 2] = clamp(rgb[2] * m, 0, 255);
}
if ((py + 1) % filas === 0 && py + 1 < H) yield;
}
ctx.putImageData(img, 0, 0);
}

return { boxBlurSteps, boxBlur, SEA, terrainScale, adoptPixels, terrainReady, paintTerrain, prepareTerrain, forgetTerrain, terrainPixels, terrainPixelSteps, paintMapPreview, paintMapPreviewSteps };
};
__f['paisaje'] = function () {
const { SOIL } = __require('suelo');
function landscape(seed) {
const grove = new Int8Array(65536), rock = new Int8Array(65536);
const sand = new Int8Array(65536), sea = new Int8Array(65536);
let state = seed | 0;
const pick = (n) => {
state = (Math.imul(state, 1664525) + 1013904223) | 0;
return Math.floor((state >>> 0) * n / 4294967296);
};
const at = (x, y) => ((y & 255) << 8) | (x & 255);
for (let n = 0; n < 82; n++) {
const x = pick(256), y = pick(256);
for (let j = 0; j < 5 + n % 6; j++) {
const u = x + pick(18), v = y + pick(13), h = 3 + pick(4);
for (let a = 0; a < h; a++) {
const half = Math.floor(a * .45);
for (let k = -half; k <= half; k++) {
grove[at(u+k+2,v+a+2)] = -32;
grove[at(u+k,v+a)] = k < 0 ? -12 : -56;
}
}
grove[at(u,v)] = 25;
grove[at(u-1,v+2)] = 12;
}
}
for (let n = 0; n < 355; n++) {
const x = pick(256), y = pick(256), h = 3 + pick(7);
for (let a = 0; a < h; a++) {
for (let k = -a; k <= a; k++) rock[at(x+k,y+a)] = (k < 0 ? 34 : -41) * (1-a/h);
}
for (let a = -h; a <= h; a++) {
const v = y + Math.floor(a*a / (4*h));
sand[at(x+a,v)] = 15;
sand[at(x+a,v+1)] = -17;
}
}
for (let j = 0; j < 1120; j++) {
const x = pick(256), y = pick(256), w = 3+pick(10), light = 4+pick(11);
for (let i = 0; i < w; i++) {
const v = y + (i > w*.6 ? 1 : 0);
sea[at(x+i,v)] = light;
sea[at(x+i,v+1)] = -5;
}
}
const land = [];
land[SOIL.GRASS] = grove;
land[SOIL.DRY] = land[SOIL.SAND] = land[SOIL.DESERT] = sand;
land[SOIL.ROCK] = land[SOIL.SNOW] = rock;
return { land, sea };
}
function landmark(stone, variant) {
const c = document.createElement('canvas');
c.width = 120;
c.height = 80;
const g = c.getContext('2d');
function peak(x, y, h, width) {
g.fillStyle = 'rgba(25,34,32,.32)';
g.beginPath();
g.ellipse(x + width * .65, y, width * 1.4, width * .39, .14, 0, Math.PI * 2);
g.fill();
if (!stone) {
g.fillStyle = '#58432d';
g.fillRect(x-2, y-10, 4, 12);
y -= 4;
}
const side = (dx, color) => {
g.beginPath();
g.moveTo(x, y-h);
if (!stone) {
g.lineTo(x + dx*.79, y-h*.41);
g.lineTo(x + dx*.51, y-h*.48);
}
g.lineTo(x + dx, y);
g.lineTo(x, y-1);
g.fillStyle = color;
g.fill();
};
side(-width, stone ? '#dec6a2' : '#538358');
side(width, stone ? '#746351' : '#224e44');
if (stone) {
g.fillStyle = '#f9f8ed';
g.beginPath();
g.moveTo(x, y-h);
g.lineTo(x+width*.34, y-h*.66);
g.lineTo(x, y-h*.79);
g.lineTo(x-width*.43, y-h*.57);
g.fill();
}
}
peak(variant ? 40 : 67, 45, 37, stone ? 31 : 14);
peak(variant ? 75 : 34, 55, 30, stone ? 23 : 12);
if (!stone) {
peak(56, 67, 40, 16);
peak(variant ? 26 : 84, 64, 24, 10);
}
return c;
}
function crowd(camera, step, max) {
const cell = camera.zoom * step;
const n = (camera.viewW * camera.viewH) / (cell * cell);
return Math.max(0, Math.min(1, (1 - n / max) * 4));
}
function drawLandmarks(ctx, camera, map, cache) {
const z = camera.zoom;
const span = Math.min(64, z * 10);
if (span < 12 || !map.soil) return;
const step = 38;
const x0 = Math.floor(camera.x / step), y0 = Math.floor(camera.y / step);
const x1 = Math.ceil((camera.x + camera.viewW/z) / step);
const y1 = Math.ceil((camera.y + camera.viewH/z) / step);
const alpha = Math.min(.69, (span-12) * .065) * crowd(camera, step, 1024);
if (!alpha) return;
ctx.globalAlpha = alpha;
for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
const hash = Math.imul(Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801), 2654435761) >>> 0;
if (hash & 0x40000000) continue;
const x = i * step + (hash >> 11 & 31) + 3, y = j * step + (hash >> 19 & 31) + 3;
if (x < 5 || y < 5 || x >= map.width-5 || y >= map.height-5) continue;
const t = y * map.width + x, soil = map.soil[t];
const stone = soil === SOIL.ROCK || soil === SOIL.SNOW;
if (!stone && soil !== SOIL.GRASS) continue;
if (map.soil[t-4] !== soil || map.soil[t+4] !== soil || map.soil[t-3*map.width] !== soil || map.soil[t+3*map.width] !== soil) continue;
const k = (stone ? 2 : 0) + (hash >>> 31);
const img = cache[k] ??= landmark(stone, hash >>> 31);
const w = span * (.72 + (hash >> 7 & 7) * .05);
ctx.drawImage(img, (x-camera.x)*z - w/2, (y-camera.y)*z - w/3, w, w*2/3);
}
ctx.globalAlpha = 1;
}
function drawBreeze(ctx, camera, map, now) {
const z = camera.zoom;
const step = 96;
const x0 = Math.floor(camera.x / step), y0 = Math.floor(camera.y / step);
const x1 = Math.ceil((camera.x + camera.viewW/z) / step);
const y1 = Math.ceil((camera.y + camera.viewH/z) / step);
const alpha = crowd(camera, step, 72);
if (!alpha) return;
ctx.save();
ctx.globalAlpha = alpha;
ctx.beginPath();
for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
const hash = Math.imul(Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801), 2654435761) >>> 0;
const phase = now * .00125 + (hash & 255);
const a = Math.sin(phase);
if (a < .24) continue;
const x = i * step + (hash >> 10 & 63) + 12, y = j * step + (hash >> 18 & 63) + 12;
if (x < 0 || y < 0 || x >= map.width || y >= map.height) continue;
const t = y * map.width + x, u = (x-camera.x)*z, v = (y-camera.y)*z;
const len = (a-.24) * 9;
if (!map.isLand(t)) {
const left = u + Math.cos(phase)*5;
ctx.moveTo(left-len, v);
ctx.lineTo(left+len, v);
ctx.moveTo(left+2,v+3);
ctx.lineTo(left+2+len,v+3);
} else if (map.soil?.[t] === SOIL.GRASS) {
const sx = u + Math.cos(phase)*10, sy = v - a*6;
ctx.moveTo(sx, sy);
ctx.lineTo(sx+len*.35, sy-1);
}
}
ctx.strokeStyle = 'rgba(217,254,255,.44)';
ctx.lineWidth = 1.3;
ctx.stroke();
ctx.restore();
}

return { landscape, drawLandmarks, drawBreeze };
};
__require('taller-fondo');
})();
