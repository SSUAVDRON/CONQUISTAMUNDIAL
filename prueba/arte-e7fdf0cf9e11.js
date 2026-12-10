(function () {
'use strict';
var __arte = (window.__TRINCHERA_ARTE = window.__TRINCHERA_ARTE || {});
__arte['arte-emblemas'] = function (__require) {
const TAU = Math.PI * 2;
const _rgb = new Map();
function rgbOf(c) {
let v = _rgb.get(c);
if (v) return v;
const s = String(c || '').trim();
if (s[0] === '#') {
let h = s.slice(1);
if (h.length === 3) h = h.replace(/./g, '$&$&');
const n = parseInt(h.slice(0, 6), 16);
v = Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [128, 128, 128];
} else {
const m = s.match(/(\d+(?:\.\d+)?)[^\d]+(\d+(?:\.\d+)?)[^\d]+(\d+(?:\.\d+)?)/);
v = m ? [+m[1], +m[2], +m[3]].map((x) => Math.max(0, Math.min(255, Math.round(x)))) : [128, 128, 128];
}
if (_rgb.size > 400) _rgb.clear();
_rgb.set(c, v);
return v;
}
const hexOf = ([r, g, b]) => `#${[r, g, b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')}`;
function mix(a, b, k) {
const x = rgbOf(a);
const y = rgbOf(b);
return hexOf(x.map((v, i) => v + (y[i] - v) * k));
}
function rgba(c, a) {
const [r, g, b] = rgbOf(c);
return `rgba(${r}, ${g}, ${b}, ${a})`;
}
function lum(c) {
const [r, g, b] = rgbOf(c);
return (0.3 * r + 0.59 * g + 0.11 * b) / 255;
}
function hueSat(c) {
const [r, g, b] = rgbOf(c).map((x) => x / 255);
const mx = Math.max(r, g, b);
const mn = Math.min(r, g, b);
const d = mx - mn;
const s = mx === 0 ? 0 : d / mx;
let h = 0;
if (d > 0) {
if (mx === r) h = ((g - b) / d) % 6;
else if (mx === g) h = (b - r) / d + 2;
else h = (r - g) / d + 4;
h *= 60;
if (h < 0) h += 360;
}
return [h, s];
}
function lin(ctx, x0, y0, x1, y1, stops) {
const g = ctx.createLinearGradient(x0, y0, x1, y1);
for (const [o, c, a = 1] of stops) g.addColorStop(o, a >= 1 ? rgba(c, 1) : rgba(c, a));
return g;
}
function rad(ctx, x0, y0, r0, x1, y1, r1, stops) {
const g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
for (const [o, c, a = 1] of stops) g.addColorStop(o, rgba(c, a));
return g;
}
const ORO = ['#fff3c4', '#ffd87a', '#d9982b', '#8a5d14'];
const PLATA = ['#ffffff', '#dde6f2', '#97a6bd', '#4a566d'];
const BRONCE = ['#ffdcae', '#e39d5a', '#a6622b', '#5a300f'];
const HIERRO = ['#c9d2e0', '#7d8aa0', '#434d60', '#1a2030'];
const TINTA = '#1c1106';
const NOCHE = '#0a1022';
function metal(ctx, m, x0, y0, x1, y1) {
return lin(ctx, x0, y0, x1, y1, [[0, m[0]], [0.3, m[1]], [0.68, m[2]], [1, m[3]]]);
}
function rimMetal(fg) {
const [h, s] = hueSat(fg);
const l = lum(fg);
if (s > 0.35 && h >= 30 && h <= 62 && l > 0.45) return ORO;
if (s > 0.35 && h >= 15 && h < 30 && l > 0.35) return BRONCE;
if (s < 0.18 && l > 0.55) return PLATA;
if (l < 0.22) return HIERRO;
return [mix(fg, '#ffffff', 0.72), mix(fg, '#ffffff', 0.32), mix(fg, '#000000', 0.12), mix(fg, '#000000', 0.62)];
}
function circ(ctx, x, y, r) {
ctx.moveTo(x + r, y);
ctx.arc(x, y, r, 0, TAU);
}
function poly(ctx, pts) {
ctx.moveTo(pts[0], pts[1]);
for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
ctx.closePath();
}
function mirrorPoly(ctx, half) {
const pts = [...half];
for (let i = half.length - 2; i >= 0; i -= 2) pts.push(-half[i], half[i + 1]);
poly(ctx, pts);
}
function rrect(ctx, x, y, w, h, r) {
r = Math.min(r, w / 2, h / 2);
ctx.moveTo(x + r, y);
ctx.arcTo(x + w, y, x + w, y + h, r);
ctx.arcTo(x + w, y + h, x, y + h, r);
ctx.arcTo(x, y + h, x, y, r);
ctx.arcTo(x, y, x + w, y, r);
ctx.closePath();
}
function starTo(ctx, x, y, R, r, n = 5, rot = -Math.PI / 2) {
for (let i = 0; i < n * 2; i++) {
const a = rot + (i * Math.PI) / n;
const d = i % 2 ? r : R;
if (i) ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
else ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
}
ctx.closePath();
}
function crenel(ctx, x0, x1, y, h, n) {
const w = (x1 - x0) / (n * 2 - 1);
ctx.lineTo(x0, y - h);
for (let i = 0; i < n; i++) {
const a = x0 + i * 2 * w;
ctx.lineTo(a + w, y - h);
if (i < n - 1) {
ctx.lineTo(a + w, y);
ctx.lineTo(a + 2 * w, y);
ctx.lineTo(a + 2 * w, y - h);
}
}
}
function sparkle(ctx, x, y, r, a = 1) {
ctx.save();
ctx.globalAlpha *= a;
ctx.fillStyle = rad(ctx, x, y, 0, x, y, r * 1.4, [[0, '#fffbe8', 0.8], [1, '#ffe7a0', 0]]);
ctx.fillRect(x - r * 1.4, y - r * 1.4, r * 2.8, r * 2.8);
ctx.beginPath();
ctx.moveTo(x, y - r);
ctx.quadraticCurveTo(x + r * 0.13, y - r * 0.13, x + r, y);
ctx.quadraticCurveTo(x + r * 0.13, y + r * 0.13, x, y + r);
ctx.quadraticCurveTo(x - r * 0.13, y + r * 0.13, x - r, y);
ctx.quadraticCurveTo(x - r * 0.13, y - r * 0.13, x, y - r);
ctx.fillStyle = '#ffffff';
ctx.fill();
ctx.restore();
}
const SHAPES = {
escudo: {
sym: [0.74, -4],
spark: [-34, -40],
path(ctx) {
ctx.moveTo(-43, -42);
ctx.quadraticCurveTo(0, -50, 43, -42);
ctx.lineTo(43, 2);
ctx.quadraticCurveTo(41, 33, 0, 48);
ctx.quadraticCurveTo(-41, 33, -43, 2);
ctx.closePath();
},
},
circulo: {
sym: [0.76, 0],
spark: [-30, -34],
path(ctx) {
circ(ctx, 0, 0, 47);
},
},
rombo: {
sym: [0.6, 0],
spark: [-20, -24],
path(ctx) {
ctx.moveTo(0, -48);
ctx.quadraticCurveTo(3, -48, 5, -45);
ctx.lineTo(45, -5);
ctx.quadraticCurveTo(48, 0, 45, 5);
ctx.lineTo(5, 45);
ctx.quadraticCurveTo(0, 49, -5, 45);
ctx.lineTo(-45, 5);
ctx.quadraticCurveTo(-48, 0, -45, -5);
ctx.lineTo(-5, -45);
ctx.quadraticCurveTo(-3, -48, 0, -48);
ctx.closePath();
},
},
hexagono: {
sym: [0.72, 0],
spark: [-38, -20],
path(ctx) {
for (let i = 0; i < 6; i++) {
const a = (Math.PI / 3) * i - Math.PI / 2;
ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 48, Math.sin(a) * 48);
}
ctx.closePath();
},
},
estandarte: {
sym: [0.66, -7],
spark: [-34, -36],
path(ctx) {
ctx.moveTo(-38, -42);
ctx.lineTo(38, -42);
ctx.lineTo(38, 46);
ctx.lineTo(0, 28);
ctx.lineTo(-38, 46);
ctx.closePath();
},
extra(ctx) {
ctx.beginPath();
rrect(ctx, -46, -49, 92, 7, 3.5);
ctx.fillStyle = metal(ctx, ORO, -46, -49, -40, -40);
ctx.fill();
ctx.lineWidth = 1.8;
ctx.strokeStyle = TINTA;
ctx.stroke();
for (const s of [-1, 1]) {
ctx.beginPath();
circ(ctx, s * 46, -45.5, 4.6);
ctx.fillStyle = rad(ctx, s * 46 - 1.6, -47, 0.5, s * 46, -45.5, 4.6, [[0, ORO[0]], [0.5, ORO[1]], [1, ORO[3]]]);
ctx.fill();
ctx.stroke();
}
},
},
octogono: {
sym: [0.76, 0],
spark: [-34, -32],
path(ctx) {
for (let i = 0; i < 8; i++) {
const a = (Math.PI / 4) * i + Math.PI / 8;
ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 49, Math.sin(a) * 49);
}
ctx.closePath();
},
},
cruzado: {
sym: [0.6, 0],
spark: [-17, -41],
path(ctx) {
const arm = (rot) => {
const c = Math.cos(rot);
const s = Math.sin(rot);
const P = (x, y) => [x * c - y * s, x * s + y * c];
return [P(-11, -11), P(-21, -47), P(0, -44), P(21, -47), P(11, -11)];
};
const pts = [];
for (let i = 0; i < 4; i++) pts.push(...arm((i * Math.PI) / 2));
ctx.moveTo(pts[0][0], pts[0][1]);
for (let i = 0; i < pts.length; i += 5) {
const [a, b, m, d, e] = pts.slice(i, i + 5);
if (i) ctx.lineTo(a[0], a[1]);
ctx.quadraticCurveTo((a[0] + b[0]) / 2 + (a[0] - b[0]) * 0.0, (a[1] + b[1]) / 2, b[0], b[1]);
ctx.quadraticCurveTo(m[0], m[1], d[0], d[1]);
ctx.quadraticCurveTo((d[0] + e[0]) / 2, (d[1] + e[1]) / 2, e[0], e[1]);
}
ctx.closePath();
},
},
insignia: {
sym: [0.68, -2],
spark: [-32, -32],
path(ctx) {
ctx.moveTo(0, -49);
ctx.lineTo(44, -28);
ctx.lineTo(44, 14);
ctx.quadraticCurveTo(40, 28, 0, 49);
ctx.quadraticCurveTo(-40, 28, -44, 14);
ctx.lineTo(-44, -28);
ctx.closePath();
},
},
sello: {
sym: [0.68, 0],
wax: true,
path(ctx) {
for (let i = 0; i <= 72; i++) {
const a = (i / 72) * TAU;
const r = 44.5 + Math.sin(a * 11) * 2.6 + Math.sin(a * 5 + 1) * 1.2;
ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
}
ctx.closePath();
},
},
};
function swordAt(ctx, rot) {
ctx.save();
ctx.rotate(rot);
ctx.beginPath();
poly(ctx, [0, -47, 5, -39, 5, 12, -5, 12, -5, -39]);
ctx.fill();
ctx.beginPath();
rrect(ctx, -15, 11, 30, 6.5, 3);
ctx.fill();
ctx.beginPath();
rrect(ctx, -3, 17, 6, 13, 2);
ctx.fill();
ctx.beginPath();
circ(ctx, 0, 34, 5.2);
ctx.fill();
ctx.restore();
}
function heartTo(ctx, s = 1, dx = 0, dy = 0) {
ctx.moveTo(dx, dy + 36 * s);
ctx.bezierCurveTo(dx - 46 * s, dy + 6 * s, dx - 34 * s, dy - 40 * s, dx, dy - 18 * s);
ctx.bezierCurveTo(dx + 34 * s, dy - 40 * s, dx + 46 * s, dy + 6 * s, dx, dy + 36 * s);
ctx.closePath();
}
function boneAt(ctx, rot) {
ctx.save();
ctx.rotate(rot);
ctx.beginPath();
rrect(ctx, -36, -3.6, 72, 7.2, 3);
for (const x of [-36, 36]) {
circ(ctx, x, -4.2, 5.4);
circ(ctx, x, 4.2, 5.4);
}
ctx.fill();
ctx.restore();
}
function flameTo(ctx, s, dy) {
ctx.moveTo(0, dy - 40 * s);
ctx.bezierCurveTo(10 * s, dy - 24 * s, 30 * s, dy - 14 * s, 28 * s, dy + 8 * s);
ctx.bezierCurveTo(27 * s, dy + 28 * s, 14 * s, dy + 38 * s, 0, dy + 38 * s);
ctx.bezierCurveTo(-16 * s, dy + 38 * s, -28 * s, dy + 26 * s, -27 * s, dy + 8 * s);
ctx.bezierCurveTo(-26 * s, dy - 6 * s, -16 * s, dy - 12 * s, -14 * s, dy - 25 * s);
ctx.bezierCurveTo(-8 * s, dy - 15 * s, -5 * s, dy - 9 * s, -2 * s, dy - 7 * s);
ctx.bezierCurveTo(4 * s, dy - 16 * s, 4 * s, dy - 28 * s, 0, dy - 40 * s);
ctx.closePath();
}
const SYMBOLS = {
estrella: {
draw(ctx) {
ctx.beginPath();
starTo(ctx, 0, 2, 42, 17.5);
ctx.fill();
},
detail(ctx, D) {
for (let i = 0; i < 5; i++) {
const a = -Math.PI / 2 + (i * TAU) / 5;
const b = a - Math.PI / 5;
const c = a + Math.PI / 5;
ctx.beginPath();
ctx.moveTo(0, 2);
ctx.lineTo(Math.cos(a) * 42, 2 + Math.sin(a) * 42);
ctx.lineTo(Math.cos(b) * 17.5, 2 + Math.sin(b) * 17.5);
ctx.closePath();
ctx.fillStyle = D.light;
ctx.fill();
ctx.beginPath();
ctx.moveTo(0, 2);
ctx.lineTo(Math.cos(a) * 42, 2 + Math.sin(a) * 42);
ctx.lineTo(Math.cos(c) * 17.5, 2 + Math.sin(c) * 17.5);
ctx.closePath();
ctx.fillStyle = D.shade;
ctx.fill();
}
},
},
aguila: {
draw(ctx, H) {
ctx.beginPath();
for (const s of [1, -1]) {
ctx.moveTo(s * 6, -10);
ctx.quadraticCurveTo(s * 12, -26, s * 21, -36);
ctx.lineTo(s * 24, -27);
ctx.lineTo(s * 30, -38);
ctx.lineTo(s * 31, -26);
ctx.lineTo(s * 37, -33);
ctx.lineTo(s * 36, -20);
ctx.lineTo(s * 42, -21);
ctx.lineTo(s * 37, -10);
ctx.lineTo(s * 41, -7);
ctx.lineTo(s * 33, -1);
ctx.quadraticCurveTo(s * 20, 3, s * 6, 4);
ctx.closePath();
}
ctx.fill();
ctx.beginPath();
ctx.ellipse(0, 2, 10, 17, 0, 0, TAU);
ctx.fill();
ctx.beginPath();
poly(ctx, [-6, -18, 6, -18, 9, -6, -9, -6]);
ctx.fill();
ctx.beginPath();
circ(ctx, -1, -23, 7.6);
ctx.fill();
ctx.beginPath();
ctx.moveTo(-6, -27);
ctx.quadraticCurveTo(-15, -28, -18, -22);
ctx.quadraticCurveTo(-13, -23, -11, -19);
ctx.lineTo(-6, -19);
ctx.closePath();
ctx.fill();
ctx.beginPath();
poly(ctx, [-7, 13, -15, 33, -8, 29.5, 0, 37, 8, 29.5, 15, 33, 7, 13]);
ctx.fill();
ctx.beginPath();
for (const s of [1, -1]) poly(ctx, [s * 4, 11, s * 13, 18, s * 19, 16.5, s * 16.5, 21, s * 21, 23.5, s * 14, 24, s * 3, 17]);
ctx.fill();
H.hole(() => {
ctx.beginPath();
circ(ctx, -2.5, -24.5, 1.9);
ctx.fill();
});
},
detail(ctx, D) {
ctx.strokeStyle = D.line;
ctx.lineWidth = 1.6;
ctx.beginPath();
for (const s of [1, -1]) {
ctx.moveTo(s * 10, -6);
ctx.quadraticCurveTo(s * 18, -16, s * 25, -27);
ctx.moveTo(s * 13, -3);
ctx.quadraticCurveTo(s * 22, -12, s * 31, -25);
ctx.moveTo(s * 17, -1);
ctx.quadraticCurveTo(s * 27, -8, s * 35, -19);
ctx.moveTo(s * 21, 0);
ctx.quadraticCurveTo(s * 30, -3, s * 37, -9);
}
for (const y of [-2, 5, 12]) {
ctx.moveTo(-5, y);
ctx.lineTo(0, y + 3.5);
ctx.lineTo(5, y);
}
ctx.stroke();
ctx.beginPath();
ctx.ellipse(-4, -4, 4, 10, 0.2, 0, TAU);
ctx.fillStyle = D.light;
ctx.fill();
},
},
castillo: {
draw(ctx, H) {
ctx.beginPath();
ctx.moveTo(-37, 36);
crenel(ctx, -37, -21, -12, 6.5, 3);
ctx.lineTo(-21, -1);
crenel(ctx, -21, -10, -1, 5, 2);
ctx.lineTo(-10, -22);
crenel(ctx, -10, 10, -22, 6.5, 3);
ctx.lineTo(10, -1);
crenel(ctx, 10, 21, -1, 5, 2);
ctx.lineTo(21, -12);
crenel(ctx, 21, 37, -12, 6.5, 3);
ctx.lineTo(37, 36);
ctx.closePath();
ctx.fill();
ctx.beginPath();
ctx.rect(-1.2, -44, 2.4, 16);
ctx.fill();
ctx.beginPath();
poly(ctx, [1.2, -44, 13, -40, 1.2, -35.5]);
ctx.fill();
H.hole(() => {
ctx.beginPath();
ctx.moveTo(-7, 36);
ctx.lineTo(-7, 22);
ctx.arc(0, 22, 7, Math.PI, 0);
ctx.lineTo(7, 36);
ctx.closePath();
rrect(ctx, -30.5, 2, 3.4, 10, 1.7);
rrect(ctx, 27.1, 2, 3.4, 10, 1.7);
rrect(ctx, -2.3, -12, 4.6, 9, 2.3);
ctx.fill();
});
},
detail(ctx, D) {
ctx.strokeStyle = D.line;
ctx.lineWidth = 1.3;
ctx.beginPath();
for (const y of [20, 28]) {
ctx.moveTo(-37, y);
ctx.lineTo(37, y);
}
for (const y of [-2, 10]) {
ctx.moveTo(-37, y);
ctx.lineTo(-21, y);
ctx.moveTo(21, y);
ctx.lineTo(37, y);
}
ctx.moveTo(-10, 8);
ctx.lineTo(10, 8);
ctx.stroke();
ctx.fillStyle = D.light;
ctx.fillRect(-37, -12, 5, 48);
ctx.fillRect(-10, -22, 4, 26);
},
},
copo: {
draw(ctx) {
ctx.lineCap = 'round';
ctx.lineWidth = 6.5;
ctx.beginPath();
for (let i = 0; i < 6; i++) {
const a = (Math.PI / 3) * i - Math.PI / 2;
const c = Math.cos(a);
const s = Math.sin(a);
ctx.moveTo(c * 8, s * 8);
ctx.lineTo(c * 38, s * 38);
for (const [d, l] of [[17, 10], [28, 8]]) {
const bx = c * d;
const by = s * d;
ctx.moveTo(bx, by);
ctx.lineTo(bx + Math.cos(a + 0.75) * l, by + Math.sin(a + 0.75) * l);
ctx.moveTo(bx, by);
ctx.lineTo(bx + Math.cos(a - 0.75) * l, by + Math.sin(a - 0.75) * l);
}
}
ctx.stroke();
ctx.beginPath();
for (let i = 0; i < 6; i++) {
const a = (Math.PI / 3) * i - Math.PI / 2;
ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 11, Math.sin(a) * 11);
}
ctx.closePath();
ctx.fill();
},
},
ojo: {
draw(ctx, H) {
ctx.beginPath();
ctx.moveTo(-40, 4);
ctx.quadraticCurveTo(0, -34, 40, 4);
ctx.quadraticCurveTo(0, 40, -40, 4);
ctx.closePath();
ctx.fill();
ctx.lineCap = 'round';
ctx.lineWidth = 4.5;
ctx.beginPath();
for (const a of [-2.35, -1.95, -1.57, -1.19, -0.79]) {
ctx.moveTo(Math.cos(a) * 26, 4 + Math.sin(a) * 26);
ctx.lineTo(Math.cos(a) * 38, 4 + Math.sin(a) * 38);
}
ctx.stroke();
H.hole(() => {
ctx.beginPath();
circ(ctx, 0, 4, 16.5);
ctx.fill();
});
ctx.beginPath();
circ(ctx, 0, 4, 12.5);
ctx.fill();
H.hole(() => {
ctx.beginPath();
circ(ctx, 0, 4, 5.5);
ctx.fill();
});
ctx.beginPath();
circ(ctx, 3, 1, 2.2);
ctx.fill();
},
},
lis: {
draw(ctx) {
ctx.beginPath();
ctx.moveTo(0, -41);
ctx.bezierCurveTo(13, -29, 12, -8, 4.5, 5);
ctx.lineTo(-4.5, 5);
ctx.bezierCurveTo(-12, -8, -13, -29, 0, -41);
ctx.closePath();
ctx.fill();
for (const s of [1, -1]) {
ctx.beginPath();
ctx.moveTo(s * 3, 7);
ctx.bezierCurveTo(s * 2, -12, s * 18, -27, s * 31, -21);
ctx.bezierCurveTo(s * 42, -15, s * 41, 0, s * 31, 4);
ctx.bezierCurveTo(s * 34, -4, s * 31, -11, s * 25, -10);
ctx.bezierCurveTo(s * 17, -9, s * 13, -2, s * 14, 7);
ctx.closePath();
ctx.fill();
}
ctx.beginPath();
rrect(ctx, -21, 5, 42, 8, 3);
ctx.fill();
ctx.beginPath();
poly(ctx, [-4.5, 13, 4.5, 13, 3.5, 27, 0, 34, -3.5, 27]);
ctx.fill();
for (const s of [1, -1]) {
ctx.beginPath();
ctx.moveTo(s * 5, 13);
ctx.bezierCurveTo(s * 11, 18, s * 21, 17, s * 26, 28);
ctx.bezierCurveTo(s * 17, 26, s * 10, 23, s * 4, 21);
ctx.closePath();
ctx.fill();
}
},
detail(ctx, D) {
ctx.strokeStyle = D.line;
ctx.lineWidth = 1.4;
ctx.beginPath();
ctx.moveTo(0, -35);
ctx.lineTo(0, 3);
for (const s of [1, -1]) {
ctx.moveTo(s * 7, 4);
ctx.bezierCurveTo(s * 8, -10, s * 18, -20, s * 30, -16);
}
ctx.stroke();
ctx.beginPath();
ctx.moveTo(0, -38);
ctx.bezierCurveTo(-10, -27, -9, -10, -3, 3);
ctx.lineTo(0, 3);
ctx.lineTo(0, -38);
ctx.fillStyle = D.light;
ctx.fill();
},
},
brujula: {
draw(ctx, H) {
ctx.beginPath();
circ(ctx, 0, 0, 39);
ctx.fill();
H.hole(() => {
ctx.beginPath();
circ(ctx, 0, 0, 33);
ctx.fill();
});
ctx.beginPath();
starTo(ctx, 0, 0, 22, 6.5, 4, -Math.PI / 4);
ctx.fill();
ctx.beginPath();
starTo(ctx, 0, 0, 37, 7.5, 4, -Math.PI / 2);
ctx.fill();
H.hole(() => {
ctx.beginPath();
circ(ctx, 0, 0, 3);
ctx.fill();
});
},
detail(ctx, D) {
ctx.fillStyle = D.shade;
for (let i = 0; i < 4; i++) {
const a = -Math.PI / 2 + (i * Math.PI) / 2;
ctx.beginPath();
ctx.moveTo(0, 0);
ctx.lineTo(Math.cos(a) * 37, Math.sin(a) * 37);
ctx.lineTo(Math.cos(a + Math.PI / 4) * 7.5, Math.sin(a + Math.PI / 4) * 7.5);
ctx.closePath();
ctx.fill();
}
},
},
engranaje: {
draw(ctx, H) {
ctx.beginPath();
const n = 10;
for (let i = 0; i < n; i++) {
const a = (i / n) * TAU;
const w = TAU / n;
const pts = [[a - w * 0.5, 30], [a - w * 0.26, 30], [a - w * 0.17, 39], [a + w * 0.17, 39], [a + w * 0.26, 30]];
for (const [b, r] of pts) ctx[i || b !== pts[0][0] ? 'lineTo' : 'moveTo'](Math.cos(b) * r, Math.sin(b) * r);
}
ctx.closePath();
ctx.fill();
H.hole(() => {
ctx.beginPath();
circ(ctx, 0, 0, 11);
ctx.fill();
});
},
detail(ctx, D) {
ctx.strokeStyle = D.line;
ctx.lineWidth = 1.6;
ctx.beginPath();
circ(ctx, 0, 0, 22);
ctx.stroke();
},
},
montana: {
draw(ctx) {
ctx.beginPath();
poly(ctx, [-42, 32, -17, -12, -8, 2, 8, -32, 42, 32]);
ctx.fill();
},
detail(ctx, D) {
ctx.fillStyle = D.snow;
ctx.beginPath();
poly(ctx, [8, -32, -1, -15, 4, -18, 8, -11, 12, -18, 18, -13]);
poly(ctx, [-17, -12, -23, -1, -19, -3, -16, 1, -12, -3]);
ctx.fill();
ctx.fillStyle = D.shade;
ctx.beginPath();
poly(ctx, [8, -32, 42, 32, 14, 32, 12, 4]);
ctx.fill();
},
},
ola: {
draw(ctx, H) {
ctx.beginPath();
ctx.moveTo(-42, 34);
ctx.lineTo(-42, 8);
ctx.bezierCurveTo(-42, -22, -14, -40, 10, -32);
ctx.bezierCurveTo(28, -26, 30, -6, 16, -3);
ctx.bezierCurveTo(6, -1, 1, -10, 8, -15);
ctx.bezierCurveTo(-6, -20, -20, -6, -16, 8);
ctx.bezierCurveTo(-12, 21, 8, 22, 22, 15);
ctx.bezierCurveTo(31, 11, 37, 12, 42, 16);
ctx.lineTo(42, 34);
ctx.closePath();
ctx.fill();
H.hole(() => {
ctx.lineWidth = 3.5;
ctx.lineCap = 'round';
ctx.beginPath();
ctx.moveTo(-36, 27);
ctx.bezierCurveTo(-20, 32, 0, 32, 14, 26);
ctx.bezierCurveTo(24, 22, 32, 23, 38, 27);
ctx.stroke();
});
},
detail(ctx, D) {
ctx.fillStyle = D.snow;
ctx.beginPath();
ctx.moveTo(-36, 0);
ctx.bezierCurveTo(-34, -20, -14, -34, 8, -29);
ctx.bezierCurveTo(-10, -28, -26, -16, -30, 2);
ctx.closePath();
ctx.fill();
},
},
arbol: {
draw(ctx) {
ctx.beginPath();
mirrorPoly(ctx, [0, -42, 14, -21, 7, -21, 21, -2, 12, -2, 28, 19]);
ctx.fill();
ctx.beginPath();
rrect(ctx, -5.5, 16, 11, 20, 2);
ctx.fill();
},
detail(ctx, D) {
ctx.fillStyle = D.light;
ctx.beginPath();
poly(ctx, [0, -42, -14, -21, -7, -21, -21, -2, -12, -2, -28, 19, 0, 19]);
ctx.fill();
ctx.strokeStyle = D.line;
ctx.lineWidth = 1.4;
ctx.beginPath();
ctx.moveTo(-7, -21);
ctx.lineTo(7, -21);
ctx.moveTo(-12, -2);
ctx.lineTo(12, -2);
ctx.stroke();
},
},
corona: {
draw(ctx, H) {
ctx.beginPath();
poly(ctx, [-31, 14, -36, -15, -17, 1, 0, -24, 17, 1, 36, -15, 31, 14]);
ctx.fill();
ctx.beginPath();
rrect(ctx, -33, 12, 66, 14, 3);
ctx.fill();
ctx.beginPath();
circ(ctx, -36, -20, 5.5);
circ(ctx, 0, -30, 6);
circ(ctx, 36, -20, 5.5);
ctx.fill();
H.hole(() => {
ctx.beginPath();
for (const x of [-17, 0, 17]) circ(ctx, x, 19, 3.6);
ctx.fill();
});
},
detail(ctx, D) {
ctx.strokeStyle = D.line;
ctx.lineWidth = 1.5;
ctx.beginPath();
ctx.moveTo(-33, 12);
ctx.lineTo(33, 12);
ctx.stroke();
ctx.fillStyle = D.light;
ctx.beginPath();
poly(ctx, [-36, -15, -31, 12, -26, 12, -30, -6]);
poly(ctx, [0, -24, -6, 4, 0, 4]);
ctx.fill();
},
},
torre: {
draw(ctx, H) {
ctx.beginPath();
ctx.moveTo(-21, 37);
ctx.lineTo(-16, -18);
ctx.lineTo(-23, -18);
crenel(ctx, -23, 23, -28, 8, 4);
ctx.lineTo(23, -18);
ctx.lineTo(16, -18);
ctx.lineTo(21, 37);
ctx.closePath();
ctx.fill();
H.hole(() => {
ctx.beginPath();
ctx.moveTo(-7.5, 37);
ctx.lineTo(-7.5, 24);
ctx.arc(0, 24, 7.5, Math.PI, 0);
ctx.lineTo(7.5, 37);
ctx.closePath();
rrect(ctx, -2.6, -8, 5.2, 13, 2.6);
ctx.fill();
});
},
detail(ctx, D) {
ctx.strokeStyle = D.line;
ctx.lineWidth = 1.4;
ctx.beginPath();
ctx.moveTo(-23, -18);
ctx.lineTo(23, -18);
for (const y of [-2, 12]) {
ctx.moveTo(-20, y);
ctx.lineTo(20, y);
}
ctx.stroke();
ctx.fillStyle = D.light;
ctx.beginPath();
poly(ctx, [-16, -18, -21, 37, -14, 37, -10, -18]);
ctx.fill();
},
},
ancla: {
draw(ctx, H) {
ctx.beginPath();
circ(ctx, 0, -31, 7.5);
ctx.fill();
H.hole(() => {
ctx.beginPath();
circ(ctx, 0, -31, 3.6);
ctx.fill();
});
ctx.beginPath();
rrect(ctx, -4, -24, 8, 58, 2);
rrect(ctx, -17, -18, 34, 7, 3.5);
ctx.fill();
ctx.lineWidth = 7.5;
ctx.lineCap = 'butt';
ctx.beginPath();
ctx.arc(0, 6, 28, 0.17 * Math.PI, 0.83 * Math.PI);
ctx.stroke();
ctx.beginPath();
for (const s of [1, -1]) poly(ctx, [s * 17, 21, s * 38, 6, s * 30, 30]);
poly(ctx, [-6, 31, 0, 40, 6, 31]);
ctx.fill();
},
detail(ctx, D) {
ctx.fillStyle = D.light;
ctx.fillRect(-4, -24, 3, 58);
},
},
espadas: {
draw(ctx) {
swordAt(ctx, Math.PI / 4.2);
swordAt(ctx, -Math.PI / 4.2);
},
detail(ctx, D) {
for (const r of [Math.PI / 4.2, -Math.PI / 4.2]) {
ctx.save();
ctx.rotate(r);
ctx.fillStyle = D.light;
ctx.beginPath();
poly(ctx, [0, -47, -5, -39, -5, 12, 0, 12]);
ctx.fill();
ctx.strokeStyle = D.line;
ctx.lineWidth = 1.2;
ctx.beginPath();
ctx.moveTo(0, -36);
ctx.lineTo(0, 9);
ctx.stroke();
ctx.restore();
}
},
},
luna: {
draw(ctx, H) {
ctx.beginPath();
circ(ctx, -3, 2, 36);
ctx.fill();
H.hole(() => {
ctx.beginPath();
circ(ctx, 12, -8, 30);
ctx.fill();
});
ctx.beginPath();
starTo(ctx, 18, -2, 11, 4.6);
ctx.fill();
},
},
sol: {
draw(ctx) {
ctx.beginPath();
circ(ctx, 0, 0, 19);
ctx.fill();
ctx.beginPath();
for (let i = 0; i < 12; i++) {
const a = (i / 12) * TAU - Math.PI / 2;
const R = i % 2 ? 31 : 41;
const w = i % 2 ? 0.17 : 0.15;
ctx.moveTo(Math.cos(a - w) * 23, Math.sin(a - w) * 23);
ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
ctx.lineTo(Math.cos(a + w) * 23, Math.sin(a + w) * 23);
ctx.closePath();
}
ctx.fill();
},
detail(ctx, D) {
ctx.fillStyle = D.light;
ctx.beginPath();
circ(ctx, -5, -5, 10);
ctx.fill();
},
},
rayo: {
draw(ctx) {
ctx.beginPath();
poly(ctx, [6, -42, -20, 4, -3, 4, -13, 42, 23, -7, 5, -7, 19, -42]);
ctx.fill();
},
detail(ctx, D) {
ctx.fillStyle = D.light;
ctx.beginPath();
poly(ctx, [6, -42, -20, 4, -13, 4, 11, -42]);
ctx.fill();
},
},
cruz: {
draw(ctx) {
ctx.beginPath();
const pts = [];
for (let i = 0; i < 4; i++) {
const r = (i * Math.PI) / 2;
const c = Math.cos(r);
const s = Math.sin(r);
for (const [x, y] of [[-6, -6], [-17, -40], [17, -40], [6, -6]]) pts.push([x * c - y * s, x * s + y * c]);
}
ctx.moveTo(pts[0][0], pts[0][1]);
for (let i = 0; i < pts.length; i += 4) {
const [a, b, d, e] = pts.slice(i, i + 4);
if (i) ctx.lineTo(a[0], a[1]);
ctx.quadraticCurveTo(a[0] * 0.9 + b[0] * 0.1 + (a[0] + b[0]) * 0, (a[1] + b[1]) * 0.62, b[0], b[1]);
ctx.lineTo(d[0], d[1]);
ctx.quadraticCurveTo(e[0] * 0.9 + d[0] * 0.1, (d[1] + e[1]) * 0.62, e[0], e[1]);
}
ctx.closePath();
ctx.fill();
},
detail(ctx, D) {
ctx.strokeStyle = D.line;
ctx.lineWidth = 1.4;
ctx.beginPath();
for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
ctx.moveTo(0, 0);
ctx.lineTo(x * 6, y * 6);
}
ctx.stroke();
ctx.fillStyle = D.light;
ctx.beginPath();
poly(ctx, [0, 0, -6, -6, -17, -40, 0, -40]);
poly(ctx, [0, 0, -6, -6, -40, -17, -40, 0]);
ctx.fill();
},
},
diana: {
draw(ctx, H) {
ctx.beginPath();
circ(ctx, -3, 3, 36);
ctx.fill();
H.hole(() => {
ctx.beginPath();
circ(ctx, -3, 3, 29);
ctx.fill();
});
ctx.beginPath();
circ(ctx, -3, 3, 22);
ctx.fill();
H.hole(() => {
ctx.beginPath();
circ(ctx, -3, 3, 15);
ctx.fill();
ctx.lineCap = 'round';
ctx.lineWidth = 10;
ctx.beginPath();
ctx.moveTo(-1, 1);
ctx.lineTo(30, -30);
ctx.stroke();
});
ctx.beginPath();
circ(ctx, -3, 3, 8);
ctx.fill();
ctx.lineCap = 'round';
ctx.lineWidth = 4.5;
ctx.beginPath();
ctx.moveTo(-3, 3);
ctx.lineTo(30, -30);
ctx.stroke();
ctx.beginPath();
poly(ctx, [26, -26, 26, -40, 32, -34, 40, -34, 34, -28, 40, -26]);
ctx.fill();
},
},
corazon: {
draw(ctx) {
ctx.beginPath();
heartTo(ctx, 1.02, 0, 2);
ctx.fill();
},
detail(ctx, D) {
ctx.fillStyle = D.light;
ctx.beginPath();
ctx.ellipse(-16, -12, 7, 10, -0.6, 0, TAU);
ctx.fill();
ctx.fillStyle = D.shade;
ctx.beginPath();
ctx.moveTo(0, 39);
ctx.bezierCurveTo(28, 22, 44, 2, 38, -14);
ctx.bezierCurveTo(34, 6, 18, 24, 0, 39);
ctx.fill();
},
},
trebol: {
draw(ctx) {
for (const a of [-Math.PI / 2, Math.PI / 6 - 0.05, (5 * Math.PI) / 6 + 0.05]) {
ctx.save();
ctx.translate(Math.cos(a) * 3, -4 + Math.sin(a) * 3);
ctx.rotate(a - Math.PI / 2);
ctx.beginPath();
ctx.moveTo(0, 0);
ctx.bezierCurveTo(-24, 8, -18, 32, 0, 24);
ctx.bezierCurveTo(18, 32, 24, 8, 0, 0);
ctx.closePath();
ctx.fill();
ctx.restore();
}
ctx.lineWidth = 5.5;
ctx.lineCap = 'round';
ctx.beginPath();
ctx.moveTo(0, -2);
ctx.quadraticCurveTo(4, 22, 14, 38);
ctx.stroke();
},
detail(ctx, D) {
ctx.strokeStyle = D.line;
ctx.lineWidth = 1.3;
ctx.beginPath();
for (const a of [-Math.PI / 2, Math.PI / 6 - 0.05, (5 * Math.PI) / 6 + 0.05]) {
ctx.moveTo(Math.cos(a) * 3, -4 + Math.sin(a) * 3);
ctx.lineTo(Math.cos(a) * 24, -4 + Math.sin(a) * 24);
}
ctx.stroke();
},
},
flecha: {
draw(ctx) {
ctx.beginPath();
mirrorPoly(ctx, [0, -42, 18, -14, 5, -17, 5, 36]);
ctx.fill();
ctx.beginPath();
for (const s of [1, -1]) poly(ctx, [s * 4, 12, s * 17, 24, s * 17, 40, s * 4, 30]);
ctx.fill();
},
detail(ctx, D) {
ctx.fillStyle = D.light;
ctx.beginPath();
poly(ctx, [0, -42, -18, -14, -5, -17, -5, 36, 0, 36]);
ctx.fill();
ctx.strokeStyle = D.line;
ctx.lineWidth = 1.3;
ctx.beginPath();
for (const s of [1, -1]) {
ctx.moveTo(s * 6, 20);
ctx.lineTo(s * 15, 28);
ctx.moveTo(s * 6, 27);
ctx.lineTo(s * 15, 35);
}
ctx.stroke();
},
},
casco: {
draw(ctx, H) {
ctx.beginPath();
ctx.moveTo(26, 30);
ctx.bezierCurveTo(34, 10, 32, -18, 8, -22);
ctx.bezierCurveTo(-16, -25, -31, -9, -31, 7);
ctx.lineTo(-25, 9);
ctx.lineTo(-27, 34);
ctx.lineTo(-15, 34);
ctx.lineTo(-13, 20);
ctx.bezierCurveTo(-6, 26, 0, 37, 10, 37);
ctx.lineTo(16, 28);
ctx.closePath();
ctx.fill();
H.hole(() => {
ctx.beginPath();
poly(ctx, [-25, 11, -9, 9, -6, 18, -13, 18, -14, 14, -24, 15]);
ctx.fill();
ctx.lineWidth = 4;
ctx.beginPath();
ctx.moveTo(-28, -10);
ctx.bezierCurveTo(-20, -26, 16, -30, 30, -8);
ctx.stroke();
});
ctx.beginPath();
ctx.moveTo(-26, -14);
ctx.bezierCurveTo(-24, -42, 22, -48, 38, -14);
ctx.bezierCurveTo(30, -26, 14, -33, -2, -29);
ctx.bezierCurveTo(-14, -26, -22, -20, -26, -14);
ctx.closePath();
ctx.fill();
},
detail(ctx, D) {
ctx.strokeStyle = D.line;
ctx.lineWidth = 1.3;
ctx.beginPath();
for (let i = 0; i < 7; i++) {
const x = -18 + i * 7.5;
ctx.moveTo(x, -37 + Math.abs(x - 6) * 0.25);
ctx.lineTo(x + 3, -29 + Math.abs(x - 6) * 0.25);
}
ctx.moveTo(18, -14);
ctx.bezierCurveTo(22, 4, 20, 20, 14, 30);
ctx.stroke();
ctx.fillStyle = D.light;
ctx.beginPath();
ctx.ellipse(-8, -12, 12, 5, -0.25, 0, TAU);
ctx.fill();
},
},
avion: {
draw(ctx) {
ctx.beginPath();
mirrorPoly(ctx, [0, -42, 4, -36, 5.5, -22, 6, -10, 40, 9, 40, 16, 6, 9, 5, 26, 16, 34, 16, 39, 2, 36]);
ctx.fill();
},
detail(ctx, D) {
ctx.fillStyle = D.light;
ctx.beginPath();
mirrorPoly(ctx, [0, -36, 2.6, -31, 3, -22]);
ctx.fill();
ctx.fillStyle = D.shade;
ctx.beginPath();
poly(ctx, [6, -10, 40, 9, 40, 16, 6, 9]);
ctx.fill();
},
},
calavera: {
draw(ctx, H) {
boneAt(ctx, Math.PI / 4);
boneAt(ctx, -Math.PI / 4);
H.hole(() => {
ctx.lineWidth = 7;
ctx.beginPath();
circ(ctx, 0, -6, 24);
ctx.stroke();
ctx.beginPath();
rrect(ctx, -16.5, 8, 33, 23, 6);
ctx.stroke();
});
ctx.beginPath();
circ(ctx, 0, -6, 24);
ctx.fill();
ctx.beginPath();
rrect(ctx, -14, 8, 28, 20, 5);
ctx.fill();
H.hole(() => {
ctx.beginPath();
ctx.ellipse(-9.5, -5, 7, 8, 0.15, 0, TAU);
ctx.ellipse(9.5, -5, 7, 8, -0.15, 0, TAU);
poly(ctx, [0, 5, -3.6, 12, 3.6, 12]);
ctx.fill();
ctx.lineWidth = 2.2;
ctx.beginPath();
for (const x of [-7, 0, 7]) {
ctx.moveTo(x, 18);
ctx.lineTo(x, 28);
}
ctx.stroke();
});
},
detail(ctx, D) {
ctx.fillStyle = D.light;
ctx.beginPath();
ctx.ellipse(-10, -20, 8, 5, -0.5, 0, TAU);
ctx.fill();
},
},
llama: {
draw(ctx, H) {
ctx.beginPath();
flameTo(ctx, 1.05, -1);
ctx.fill();
H.hole(() => {
ctx.beginPath();
flameTo(ctx, 0.58, 14);
ctx.fill();
});
ctx.beginPath();
flameTo(ctx, 0.3, 25);
ctx.fill();
},
},
};
function makeCanvas(w, h) {
w = Math.max(1, Math.ceil(w));
h = Math.max(1, Math.ceil(h));
if (typeof document !== 'undefined' && document.createElement) {
const c = document.createElement('canvas');
c.width = w;
c.height = h;
return c;
}
if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
return null;
}
const _tmp = [];
function scratch(i, w, h) {
let c = _tmp[i];
if (!c) c = _tmp[i] = makeCanvas(w, h);
if (!c) return null;
if (c.width !== w || c.height !== h) {
c.width = w;
c.height = h;
}
const g = c.getContext('2d');
g.setTransform(1, 0, 0, 1, 0, 0);
g.globalAlpha = 1;
g.globalCompositeOperation = 'source-over';
g.clearRect(0, 0, w, h);
return c;
}
function tint(i, m, style) {
const c = scratch(i, m.width, m.height);
const g = c.getContext('2d');
g.drawImage(m, 0, 0);
g.globalCompositeOperation = 'source-in';
g.fillStyle = style;
g.fillRect(0, 0, c.width, c.height);
return c;
}
function edge(i, m, dx, dy, color) {
const c = scratch(i, m.width, m.height);
const g = c.getContext('2d');
g.drawImage(m, 0, 0);
g.globalCompositeOperation = 'destination-out';
g.drawImage(m, dx, dy);
g.globalCompositeOperation = 'source-in';
g.fillStyle = color;
g.fillRect(0, 0, c.width, c.height);
return c;
}
function symbolColors(fg, bg) {
const l = lum(fg);
return {
top: mix(fg, '#ffffff', l > 0.8 ? 0.2 : 0.5),
mid: fg,
bot: mix(fg, '#000000', l > 0.8 ? 0.28 : 0.38),
outline: l < 0.3 ? mix(bg, '#ffffff', 0.62) : mix(mix(bg, '#000000', 0.78), TINTA, 0.4),
detail: {
line: rgba(mix(fg, '#000000', 0.6), 0.5),
light: rgba('#ffffff', 0.22),
shade: rgba(mix(fg, '#000000', 0.5), 0.28),
snow: rgba('#ffffff', l > 0.8 ? 0.55 : 0.75),
},
};
}
function symbolLayer(e, px, shape) {
const n = Math.max(8, Math.ceil(px));
const S = SYMBOLS[e.symbol] || SYMBOLS.estrella;
const [k0, dy] = shape.sym;
const k = px < 30 ? k0 * 1.12 : k0;
const m = makeCanvas(n, n);
if (!m) return null;
const u = n / 100;
const g = m.getContext('2d');
const place = (ctx) => {
ctx.setTransform(u, 0, 0, u, n / 2, n / 2);
ctx.translate(0, dy);
ctx.scale(k, k);
};
place(g);
g.fillStyle = g.strokeStyle = '#ffffff';
g.lineJoin = 'round';
const H = {
hole(fn) {
g.save();
g.globalCompositeOperation = 'destination-out';
fn();
g.restore();
},
};
S.draw(g, H);
const C = symbolColors(e.fg, e.bg);
const out = makeCanvas(n, n);
const o = out.getContext('2d');
const ow = Math.max(1, px * 0.024);
const dark = tint(0, m, C.outline);
o.globalAlpha = 0.45;
o.drawImage(dark, 0, Math.max(1, px * 0.035));
o.globalAlpha = 1;
const steps = px < 40 ? 8 : 16;
for (let i = 0; i < steps; i++) {
const a = (i / steps) * TAU;
o.drawImage(dark, Math.cos(a) * ow, Math.sin(a) * ow);
}
const yTop = n / 2 + (dy - 42 * k) * u;
const yBot = n / 2 + (dy + 42 * k) * u;
const body = tint(0, m, lin(o, 0, yTop, 0, yBot, [[0, C.top], [0.5, C.mid], [1, C.bot]]));
o.drawImage(body, 0, 0);
if (S.detail && px >= 30) {
const d = scratch(1, n, n);
const dg = d.getContext('2d');
place(dg);
dg.lineJoin = 'round';
dg.lineCap = 'round';
S.detail(dg, C.detail);
dg.setTransform(1, 0, 0, 1, 0, 0);
dg.globalCompositeOperation = 'destination-in';
dg.drawImage(m, 0, 0);
o.drawImage(d, 0, 0);
}
const d1 = Math.max(1, px * 0.014);
o.globalAlpha = 0.75;
o.drawImage(edge(0, m, d1, d1, '#ffffff'), 0, 0);
o.globalAlpha = 0.4;
o.drawImage(edge(0, m, -d1, -d1, C.bot), 0, 0);
o.globalAlpha = 1;
return out;
}
function symbolDirect(ctx, e, shape, px) {
const S = SYMBOLS[e.symbol] || SYMBOLS.estrella;
const [k0, dy] = shape.sym;
const k = px < 30 ? k0 * 1.12 : k0;
ctx.save();
ctx.translate(0, dy);
ctx.scale(k, k);
const C = symbolColors(e.fg, e.bg);
const body = lin(ctx, 0, -42, 0, 42, [[0, C.top], [0.5, C.mid], [1, C.bot]]);
ctx.fillStyle = ctx.strokeStyle = body;
ctx.lineJoin = 'round';
const H = {
hole(fn) {
ctx.save();
ctx.fillStyle = ctx.strokeStyle = e.bg;
fn();
ctx.restore();
},
};
S.draw(ctx, H);
ctx.restore();
}
function paintField(ctx, e, shape, inner, flagCell) {
const bg = e.bg || '#2f7dff';
ctx.save();
inner();
ctx.clip();
if (flagCell) {
const h = 98;
const w = (h * 4) / 3;
ctx.drawImage(flagCell.img, flagCell.sx, flagCell.sy, flagCell.sw, flagCell.sh, -w / 2, -h / 2, w, h);
} else {
ctx.fillStyle = rad(ctx, -12, -22, 4, 0, 0, 62, [[0, mix(bg, '#ffffff', 0.3)], [0.45, bg], [1, mix(bg, '#000000', 0.5)]]);
ctx.fillRect(-50, -50, 100, 100);
ctx.save();
ctx.globalAlpha = lum(bg) > 0.6 ? 0.1 : 0.13;
ctx.fillStyle = mix(bg, '#ffffff', 0.6);
ctx.beginPath();
const cy = shape.sym[1];
for (let i = 0; i < 16; i++) {
const b = (i * TAU) / 16;
ctx.moveTo(0, cy);
ctx.arc(0, cy, 70, b - 0.09, b + 0.09);
ctx.closePath();
}
ctx.fill();
ctx.restore();
}
ctx.save();
inner();
ctx.lineWidth = 9;
ctx.strokeStyle = lin(ctx, 0, -48, 0, 48, [[0, '#000000', 0.42], [0.5, '#000000', 0.16], [1, '#000000', 0.28]]);
ctx.stroke();
ctx.restore();
ctx.restore();
}
function paintGloss(ctx, inner) {
ctx.save();
inner();
ctx.clip();
ctx.beginPath();
ctx.ellipse(-6, -40, 62, 36, -0.12, 0, TAU);
ctx.fillStyle = lin(ctx, 0, -50, 0, -4, [[0, '#ffffff', 0.3], [1, '#ffffff', 0.03]]);
ctx.fill();
ctx.restore();
}
function paintEmblem(ctx, e, size, px = size, flagCell = null) {
if (!e) return;
const shape = SHAPES[e.shape] || SHAPES.escudo;
const fg = e.fg || '#ffffff';
const bg = e.bg || '#2f7dff';
const small = px < 30;
const rim = shape.wax ? 0 : small ? 5 : 7;
const f = (48 - rim) / 48;
const outer = () => {
ctx.beginPath();
shape.path(ctx);
};
const inner = () => {
ctx.beginPath();
ctx.save();
ctx.scale(f, f);
shape.path(ctx);
ctx.restore();
};
ctx.save();
ctx.scale(size / 100, size / 100);
ctx.lineJoin = 'round';
if (!small) {
ctx.save();
ctx.translate(0, 3);
outer();
ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
ctx.fill();
ctx.restore();
}
outer();
ctx.lineWidth = small ? 4.5 : 3.6;
ctx.strokeStyle = TINTA;
ctx.stroke();
if (shape.wax) {
ctx.fillStyle = rad(ctx, -14, -18, 4, 0, 0, 56, [[0, mix(bg, '#ffffff', 0.35)], [0.5, bg], [1, mix(bg, '#000000', 0.55)]]);
ctx.fill();
} else {
const M = rimMetal(fg);
ctx.fillStyle = metal(ctx, M, -40, -48, 36, 48);
ctx.fill();
ctx.save();
outer();
ctx.clip();
outer();
ctx.lineWidth = 3.2;
ctx.strokeStyle = lin(ctx, -40, -48, 30, 40, [[0, '#ffffff', 0.85], [0.45, '#ffffff', 0.15], [1, '#ffffff', 0]]);
ctx.stroke();
ctx.restore();
}
paintField(ctx, e, shape, inner, flagCell);
if (shape.wax) {
ctx.beginPath();
circ(ctx, 0, 0, 38);
ctx.lineWidth = 2.4;
ctx.strokeStyle = rgba(mix(bg, '#000000', 0.6), 0.7);
ctx.stroke();
ctx.beginPath();
circ(ctx, 0.8, 1.2, 38);
ctx.lineWidth = 1.2;
ctx.strokeStyle = rgba('#ffffff', 0.3);
ctx.stroke();
} else {
inner();
ctx.lineWidth = small ? 1.6 : 1.8;
ctx.strokeStyle = rgba(TINTA, 0.85);
ctx.stroke();
}
if (!flagCell) {
const layer = typeof ctx.drawImage === 'function' ? symbolLayer({ ...e, fg, bg }, px, shape) : null;
if (layer) ctx.drawImage(layer, -50, -50, 100, 100);
else symbolDirect(ctx, { ...e, fg, bg }, shape, px);
}
paintGloss(ctx, inner);
if (shape.extra) shape.extra(ctx);
if (px >= 56 && shape.spark) sparkle(ctx, shape.spark[0], shape.spark[1], 6, 0.85);
ctx.restore();
}
const FRAME_EXTENT = {
ninguno: 50, bronce: 72, plata: 80, oro: 96, laurel: 88, esmeralda: 78, rubi: 78, zafiro: 78, hielo: 86, llamas: 98, corona: 100, diamante: 92,
};
const RING = 62;
function annulus(ctx, r0, r1) {
ctx.beginPath();
circ(ctx, 0, 0, r1);
ctx.moveTo(r0, 0);
ctx.arc(0, 0, r0, 0, TAU, true);
}
function ringBand(ctx, R, w, M, ink = TINTA) {
annulus(ctx, R - w / 2 - 1.8, R + w / 2 + 1.8);
ctx.fillStyle = ink;
ctx.fill();
annulus(ctx, R - w / 2, R + w / 2);
ctx.fillStyle = metal(ctx, M, -R, -R, R * 0.8, R);
ctx.fill();
ctx.beginPath();
circ(ctx, 0, 0, R + w / 2 - 1.2);
ctx.lineWidth = 1.8;
ctx.strokeStyle = lin(ctx, -R, -R, R, R, [[0, '#ffffff', 0.9], [0.5, '#ffffff', 0.15], [1, '#ffffff', 0]]);
ctx.stroke();
ctx.beginPath();
circ(ctx, 0, 0, R - w / 2 + 1.1);
ctx.lineWidth = 1.6;
ctx.strokeStyle = lin(ctx, -R, -R, R, R, [[0, '#000000', 0.45], [0.6, '#000000', 0.1], [1, '#ffffff', 0.35]]);
ctx.stroke();
}
function rivet(ctx, x, y, r, M, ink = TINTA) {
ctx.beginPath();
circ(ctx, x, y, r);
ctx.fillStyle = rad(ctx, x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r, [[0, M[0]], [0.45, M[1]], [1, M[3]]]);
ctx.fill();
ctx.lineWidth = 1;
ctx.strokeStyle = ink;
ctx.stroke();
}
function gem(ctx, x, y, rx, ry, G, M, ink = TINTA) {
ctx.beginPath();
ctx.ellipse(x, y, rx + 2.4, ry + 2.4, 0, 0, TAU);
ctx.fillStyle = metal(ctx, M, x - rx, y - ry, x + rx, y + ry);
ctx.fill();
ctx.lineWidth = 1.2;
ctx.strokeStyle = ink;
ctx.stroke();
ctx.beginPath();
ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
ctx.fillStyle = rad(ctx, x - rx * 0.35, y - ry * 0.4, 0.3, x, y, Math.max(rx, ry) * 1.1, [[0, G[0]], [0.35, G[1]], [0.8, G[2]], [1, G[3]]]);
ctx.fill();
ctx.lineWidth = 0.9;
ctx.strokeStyle = rgba(G[3], 0.9);
ctx.stroke();
ctx.save();
ctx.beginPath();
ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
ctx.clip();
ctx.beginPath();
ctx.moveTo(x - rx, y);
ctx.lineTo(x, y - ry * 0.45);
ctx.lineTo(x + rx, y);
ctx.lineTo(x, y + ry * 0.45);
ctx.closePath();
ctx.lineWidth = 0.7;
ctx.strokeStyle = rgba('#ffffff', 0.35);
ctx.stroke();
ctx.restore();
ctx.beginPath();
ctx.ellipse(x - rx * 0.35, y - ry * 0.4, rx * 0.3, ry * 0.22, -0.5, 0, TAU);
ctx.fillStyle = rgba('#ffffff', 0.85);
ctx.fill();
}
function brilliant(ctx, x, y, r, ink = NOCHE) {
ctx.save();
ctx.translate(x, y);
const pts = [];
for (let i = 0; i < 8; i++) {
const a = (i / 8) * TAU + Math.PI / 8;
pts.push([Math.cos(a) * r, Math.sin(a) * r]);
}
ctx.beginPath();
pts.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px, py));
ctx.closePath();
ctx.fillStyle = rad(ctx, -r * 0.3, -r * 0.35, 0.2, 0, 0, r * 1.1, [[0, '#ffffff'], [0.45, '#dff4ff'], [0.8, '#8ec8f0'], [1, '#5a86c0']]);
ctx.fill();
ctx.lineWidth = Math.max(0.8, r * 0.14);
ctx.strokeStyle = ink;
ctx.stroke();
ctx.beginPath();
for (let i = 0; i < 8; i++) {
const [px, py] = pts[i];
ctx.moveTo(px, py);
ctx.lineTo(px * 0.45, py * 0.45);
}
pts.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px * 0.45, py * 0.45));
ctx.closePath();
ctx.lineWidth = Math.max(0.5, r * 0.08);
ctx.strokeStyle = rgba('#3a6fa8', 0.55);
ctx.stroke();
ctx.fillStyle = rgba('#ffffff', 0.55);
ctx.beginPath();
poly(ctx, [pts[4][0], pts[4][1], pts[5][0], pts[5][1], pts[5][0] * 0.45, pts[5][1] * 0.45, pts[4][0] * 0.45, pts[4][1] * 0.45]);
ctx.fill();
ctx.restore();
}
function leaf(ctx, x, y, ang, len, G, ink = '#15300a') {
ctx.save();
ctx.translate(x, y);
ctx.rotate(ang);
const w = len * 0.36;
ctx.beginPath();
ctx.moveTo(0, 0);
ctx.quadraticCurveTo(w, -len * 0.45, 0, -len);
ctx.quadraticCurveTo(-w, -len * 0.45, 0, 0);
ctx.closePath();
ctx.fillStyle = lin(ctx, -w, -len, w, 0, [[0, G[0]], [0.4, G[1]], [1, G[2]]]);
ctx.fill();
ctx.lineWidth = 1.1;
ctx.strokeStyle = ink;
ctx.stroke();
ctx.beginPath();
ctx.moveTo(0, -len * 0.08);
ctx.lineTo(0, -len * 0.85);
ctx.lineWidth = 0.8;
ctx.strokeStyle = rgba(G[0], 0.8);
ctx.stroke();
ctx.restore();
}
function laurelBranch(ctx, s, R, G, n = 9, a0 = 0.62, a1 = 3.0) {
ctx.beginPath();
for (let i = 0; i <= 20; i++) {
const a = Math.PI / 2 + s * (a0 + ((a1 - a0) * i) / 20);
ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * R, Math.sin(a) * R);
}
ctx.lineWidth = 3.4;
ctx.strokeStyle = '#15300a';
ctx.stroke();
ctx.lineWidth = 1.8;
ctx.strokeStyle = G[1];
ctx.stroke();
for (let i = n - 1; i >= 0; i--) {
const t = i / (n - 1);
const a = Math.PI / 2 + s * (a0 + (a1 - a0) * t);
const x = Math.cos(a) * R;
const y = Math.sin(a) * R;
const len = 19 - t * 6;
const dIn = a + s * (Math.PI / 2 + 0.75);
const dOut = a + s * (Math.PI / 2 - 0.85);
leaf(ctx, x, y, dIn + Math.PI / 2, len * 0.78, G);
leaf(ctx, x, y, dOut + Math.PI / 2, len, G);
}
}
function bow(ctx, y, C = ['#ff9a8a', '#d9352b', '#7a1010']) {
ctx.save();
ctx.translate(0, y);
for (const s of [1, -1]) {
ctx.beginPath();
ctx.moveTo(s * 3, 2);
ctx.lineTo(s * 13, 18);
ctx.lineTo(s * 9, 15);
ctx.lineTo(s * 7, 21);
ctx.lineTo(s * -1, 4);
ctx.closePath();
ctx.fillStyle = lin(ctx, 0, 0, 0, 20, [[0, C[1]], [1, C[2]]]);
ctx.fill();
ctx.lineWidth = 1.2;
ctx.strokeStyle = TINTA;
ctx.stroke();
ctx.beginPath();
ctx.moveTo(0, 0);
ctx.bezierCurveTo(s * 6, -9, s * 15, -7, s * 13, 0);
ctx.bezierCurveTo(s * 12, 6, s * 5, 4, 0, 0);
ctx.fillStyle = lin(ctx, 0, -8, 0, 6, [[0, C[0]], [0.5, C[1]], [1, C[2]]]);
ctx.fill();
ctx.stroke();
}
ctx.beginPath();
rrect(ctx, -3.4, -3.6, 6.8, 7.2, 2.4);
ctx.fillStyle = C[1];
ctx.fill();
ctx.stroke();
ctx.restore();
}
function wing(ctx, s, M) {
ctx.save();
ctx.scale(s, 1);
const feathers = [
[64, -6, 94, -34, 9],
[64, 2, 96, -16, 8.5],
[64, 10, 93, 2, 8],
[62, 18, 86, 18, 7],
];
for (let i = feathers.length - 1; i >= 0; i--) {
const [x0, y0, x1, y1, w] = feathers[i];
ctx.beginPath();
ctx.moveTo(x0, y0 - w);
ctx.quadraticCurveTo((x0 + x1) / 2, y1 - w * 0.6, x1, y1);
ctx.quadraticCurveTo((x0 + x1) / 2 + 2, y1 + w * 1.1, x0, y0 + w);
ctx.closePath();
ctx.fillStyle = metal(ctx, M, x0, y1 - 10, x1, y0 + 10);
ctx.fill();
ctx.lineWidth = 1.5;
ctx.strokeStyle = TINTA;
ctx.stroke();
ctx.beginPath();
ctx.moveTo(x0 + 3, y0);
ctx.quadraticCurveTo((x0 + x1) / 2, y1 + 1, x1 - 4, y1 + 1);
ctx.lineWidth = 0.9;
ctx.strokeStyle = rgba('#ffffff', 0.55);
ctx.stroke();
}
ctx.restore();
}
function outerGlow(ctx, r0, r1, c, a) {
ctx.save();
ctx.globalCompositeOperation = 'lighter';
annulus(ctx, r0, r1);
ctx.fillStyle = rad(ctx, 0, 0, r0, 0, 0, r1, [[0, c, a], [0.5, c, a * 0.4], [1, c, 0]]);
ctx.fill();
ctx.restore();
}
function outerRays(ctx, r0, r1, c, a, n = 16, rot = 0) {
ctx.save();
ctx.globalCompositeOperation = 'lighter';
ctx.beginPath();
for (let i = 0; i < n; i++) {
const b = rot + (i * TAU) / n;
ctx.moveTo(Math.cos(b - 0.05) * r0, Math.sin(b - 0.05) * r0);
ctx.arc(0, 0, r1, b - 0.08, b + 0.08);
ctx.lineTo(Math.cos(b + 0.05) * r0, Math.sin(b + 0.05) * r0);
ctx.closePath();
}
ctx.fillStyle = rad(ctx, 0, 0, r0, 0, 0, r1, [[0, c, a], [1, c, 0]]);
ctx.fill();
ctx.restore();
}
function flameTongue(ctx, a, r, len, w, C) {
ctx.save();
ctx.rotate(a + Math.PI / 2);
ctx.translate(0, -r);
ctx.beginPath();
ctx.moveTo(-w, 2);
ctx.bezierCurveTo(-w * 1.1, -len * 0.4, w * 0.2, -len * 0.55, -w * 0.15, -len);
ctx.bezierCurveTo(w * 0.9, -len * 0.6, w * 1.2, -len * 0.3, w, 2);
ctx.closePath();
ctx.fillStyle = lin(ctx, 0, 2, 0, -len, [[0, C[0]], [0.55, C[1]], [1, C[2], 0.85]]);
ctx.fill();
ctx.restore();
}
function royalCrown(ctx, y) {
ctx.save();
ctx.translate(0, y);
ctx.beginPath();
ctx.moveTo(-24, 0);
ctx.bezierCurveTo(-24, -26, 24, -26, 24, 0);
ctx.closePath();
ctx.fillStyle = rad(ctx, -6, -16, 1, 0, -8, 26, [[0, '#ff6a7a'], [0.5, '#b3122e'], [1, '#4a0612']]);
ctx.fill();
ctx.lineWidth = 1.4;
ctx.strokeStyle = TINTA;
ctx.stroke();
ctx.beginPath();
ctx.moveTo(-30, 2);
ctx.lineTo(-33, -20);
ctx.lineTo(-19, -8);
ctx.lineTo(-11, -27);
ctx.lineTo(0, -12);
ctx.lineTo(11, -27);
ctx.lineTo(19, -8);
ctx.lineTo(33, -20);
ctx.lineTo(30, 2);
ctx.closePath();
ctx.fillStyle = metal(ctx, ORO, -30, -27, 24, 4);
ctx.fill();
ctx.lineWidth = 1.8;
ctx.stroke();
ctx.beginPath();
circ(ctx, 0, -27, 4.2);
ctx.fillStyle = metal(ctx, ORO, -4, -31, 4, -23);
ctx.fill();
ctx.lineWidth = 1.2;
ctx.stroke();
ctx.beginPath();
rrect(ctx, -1.4, -38, 2.8, 9, 1);
rrect(ctx, -4.2, -35.4, 8.4, 2.8, 1);
ctx.fillStyle = ORO[1];
ctx.fill();
ctx.stroke();
for (const [x, yy] of [[-33, -20], [-11, -27], [11, -27], [33, -20]]) {
ctx.beginPath();
circ(ctx, x, yy - 2, 3.4);
ctx.fillStyle = rad(ctx, x - 1.2, yy - 3.4, 0.2, x, yy - 2, 3.4, [[0, '#ffffff'], [0.6, '#f1e9dc'], [1, '#a89b86']]);
ctx.fill();
ctx.lineWidth = 1;
ctx.stroke();
}
ctx.beginPath();
rrect(ctx, -31, -3, 62, 10, 3);
ctx.fillStyle = metal(ctx, ORO, -31, -3, 20, 9);
ctx.fill();
ctx.lineWidth = 1.6;
ctx.stroke();
gem(ctx, 0, 2, 3.6, 3.6, ['#ffd0d6', '#ff3355', '#9c0f2e', '#4a0612'], ORO);
gem(ctx, -17, 2, 2.6, 2.6, ['#d6f0ff', '#3d9cff', '#1641a8', '#0a1a4a'], ORO);
gem(ctx, 17, 2, 2.6, 2.6, ['#d6ffe6', '#2fd07a', '#0c7a45', '#05361e'], ORO);
ctx.restore();
}
const GEMS = {
esmeralda: ['#e2ffef', '#3ee08a', '#0c7a45', '#03301a'],
rubi: ['#ffe0e6', '#ff3a5c', '#9c0f2e', '#3e0410'],
zafiro: ['#e0efff', '#4c8dff', '#1641a8', '#071a52'],
};
const ENAMEL = {
esmeralda: ['#46d68c', '#0b5e34'],
rubi: ['#e23a55', '#5e0818'],
zafiro: ['#3f78e6', '#0c2366'],
};
function enamelRing(ctx, R, w, M, E) {
ringBand(ctx, R, w, M);
annulus(ctx, R - w / 2 + 2.6, R + w / 2 - 2.6);
ctx.fillStyle = lin(ctx, -R, -R, R, R, [[0, E[0]], [1, E[1]]]);
ctx.fill();
ctx.lineWidth = 0.9;
ctx.strokeStyle = rgba(TINTA, 0.8);
ctx.stroke();
ctx.save();
annulus(ctx, R - w / 2 + 2.6, R + w / 2 - 2.6);
ctx.clip();
ctx.fillStyle = lin(ctx, 0, -R - w, 0, -R * 0.2, [[0, '#ffffff', 0.45], [1, '#ffffff', 0]]);
ctx.fillRect(-R - w, -R - w, (R + w) * 2, R + w);
ctx.restore();
}
const BACK = {
bronce: '#5a300f', plata: '#3d4a62', oro: '#7a4f10', laurel: '#2c4a1a', esmeralda: '#0c4a2c', rubi: '#5e0818',
zafiro: '#0c2366', hielo: '#1f5f99', llamas: '#5a1a06', corona: '#5e0818', diamante: '#3d4a62',
};
function paintFrameBack(ctx, kind, size) {
const tone = BACK[kind];
if (!tone) return;
ctx.save();
ctx.scale(size / 100, size / 100);
ctx.beginPath();
circ(ctx, 0, 0, RING - 3);
ctx.fillStyle = rad(ctx, -10, -18, 4, 0, 0, RING, [[0, mix(tone, '#ffffff', 0.12)], [0.55, mix(tone, '#000000', 0.45)], [1, mix(tone, '#000000', 0.78)]]);
ctx.fill();
ctx.save();
ctx.clip();
ctx.globalAlpha = 0.14;
ctx.fillStyle = mix(tone, '#ffffff', 0.7);
ctx.beginPath();
for (let i = 0; i < 20; i++) {
const b = (i * TAU) / 20;
ctx.moveTo(0, 0);
ctx.arc(0, 0, RING, b - 0.07, b + 0.07);
ctx.closePath();
}
ctx.fill();
ctx.restore();
ctx.beginPath();
circ(ctx, 0, 0, RING - 8);
ctx.lineWidth = 1;
ctx.strokeStyle = rgba(mix(tone, '#ffffff', 0.5), 0.35);
ctx.stroke();
ctx.restore();
}
function paintFrame(ctx, kind, size) {
if (!kind || kind === 'ninguno' || !(kind in FRAME_EXTENT)) return;
ctx.save();
ctx.scale(size / 100, size / 100);
ctx.lineJoin = 'round';
ctx.lineCap = 'round';
const R = RING;
switch (kind) {
case 'bronce': {
ringBand(ctx, R, 10, BRONCE);
for (let i = 0; i < 8; i++) {
const a = (i / 8) * TAU + Math.PI / 8;
rivet(ctx, Math.cos(a) * R, Math.sin(a) * R, 2.8, BRONCE);
}
break;
}
case 'plata': {
for (let i = 0; i < 4; i++) {
const a = (i / 4) * TAU - Math.PI / 2;
ctx.save();
ctx.rotate(a + Math.PI / 2);
ctx.beginPath();
poly(ctx, [0, -80, 7, -66, 0, -62, -7, -66]);
ctx.fillStyle = metal(ctx, PLATA, -7, -80, 7, -62);
ctx.fill();
ctx.lineWidth = 1.6;
ctx.strokeStyle = NOCHE;
ctx.stroke();
ctx.beginPath();
poly(ctx, [0, -80, 0, -62, -7, -66]);
ctx.fillStyle = rgba('#ffffff', 0.4);
ctx.fill();
ctx.restore();
}
ringBand(ctx, R, 10, PLATA, NOCHE);
ctx.beginPath();
circ(ctx, 0, 0, R);
ctx.lineWidth = 1;
ctx.strokeStyle = rgba('#4a566d', 0.8);
ctx.stroke();
for (let i = 0; i < 4; i++) {
const a = (i / 4) * TAU - Math.PI / 4;
rivet(ctx, Math.cos(a) * R, Math.sin(a) * R, 2.6, PLATA, NOCHE);
}
break;
}
case 'oro': {
outerGlow(ctx, R, R + 30, '#ffcf6a', 0.35);
wing(ctx, 1, ORO);
wing(ctx, -1, ORO);
ringBand(ctx, R, 11, ORO);
for (let i = 0; i < 12; i++) {
const a = (i / 12) * TAU;
rivet(ctx, Math.cos(a) * R, Math.sin(a) * R, 2.3, ORO);
}
for (const [x, y, r] of [[0, -82, 10], [-21, -76, 6.5], [21, -76, 6.5]]) {
ctx.beginPath();
starTo(ctx, x + 0.8, y + 1.4, r, r * 0.46);
ctx.fillStyle = rgba(ORO[3], 0.8);
ctx.fill();
ctx.beginPath();
starTo(ctx, x, y, r, r * 0.46);
ctx.fillStyle = lin(ctx, x - r, y - r, x + r, y + r, [[0, ORO[0]], [0.45, ORO[1]], [1, ORO[2]]]);
ctx.fill();
ctx.lineWidth = 1.4;
ctx.strokeStyle = TINTA;
ctx.stroke();
}
sparkle(ctx, -44, -52, 7);
break;
}
case 'laurel': {
const G = ['#e4f7b0', '#8cc84b', '#3f7a24'];
ringBand(ctx, R, 6, ORO);
laurelBranch(ctx, 1, R + 8, G, 8);
laurelBranch(ctx, -1, R + 8, G, 8);
for (const s of [1, -1]) {
for (const t of [0.3, 0.62]) {
const a = Math.PI / 2 + s * (0.62 + 2.38 * t);
rivet(ctx, Math.cos(a) * (R + 4), Math.sin(a) * (R + 4), 2.6, ORO);
}
}
bow(ctx, R + 10);
break;
}
case 'esmeralda':
case 'rubi':
case 'zafiro': {
const M = kind === 'zafiro' ? PLATA : ORO;
const G = GEMS[kind];
outerGlow(ctx, R, R + 22, G[1], 0.3);
enamelRing(ctx, R, 12, M, ENAMEL[kind]);
const n = kind === 'esmeralda' ? 6 : 4;
for (let i = 0; i < n; i++) {
const a = (i / n) * TAU - Math.PI / 2;
const x = Math.cos(a) * R;
const y = Math.sin(a) * R;
if (kind === 'rubi') gem(ctx, x, y, 6.2, 6.2, G, M);
else if (kind === 'zafiro') gem(ctx, x, y, 5.2, 7, G, M, NOCHE);
else {
ctx.save();
ctx.translate(x, y);
ctx.rotate(a + Math.PI / 2);
gem(ctx, 0, 0, 5, 6.6, G, M);
ctx.restore();
}
}
for (let i = 0; i < n; i++) {
const a = ((i + 0.5) / n) * TAU - Math.PI / 2;
if (kind === 'zafiro') {
ctx.beginPath();
starTo(ctx, Math.cos(a) * R, Math.sin(a) * R, 4.6, 2);
ctx.fillStyle = PLATA[0];
ctx.fill();
ctx.lineWidth = 0.9;
ctx.strokeStyle = NOCHE;
ctx.stroke();
} else rivet(ctx, Math.cos(a) * R, Math.sin(a) * R, 2.3, M);
}
sparkle(ctx, -42, -50, 6);
break;
}
case 'hielo': {
outerGlow(ctx, R, R + 26, '#7fd3ff', 0.35);
for (let i = 0; i < 12; i++) {
const a = (i / 12) * TAU - Math.PI / 2;
const len = i % 2 ? 13 : 22;
const w = i % 2 ? 4.2 : 5.6;
ctx.save();
ctx.rotate(a + Math.PI / 2);
ctx.beginPath();
poly(ctx, [0, -R - 4 - len, w, -R - 4 - len * 0.55, w * 0.8, -R + 2, -w * 0.8, -R + 2, -w, -R - 4 - len * 0.55]);
ctx.fillStyle = lin(ctx, -w, -R - len, w, -R, [[0, '#ffffff'], [0.45, '#bdeeff'], [1, '#3f9ad6']]);
ctx.fill();
ctx.lineWidth = 1.4;
ctx.strokeStyle = NOCHE;
ctx.stroke();
ctx.beginPath();
poly(ctx, [0, -R - 4 - len, -w, -R - 4 - len * 0.55, -w * 0.8, -R + 2, 0, -R + 2]);
ctx.fillStyle = rgba('#ffffff', 0.5);
ctx.fill();
ctx.restore();
}
ringBand(ctx, R, 10, ['#ffffff', '#c9f0ff', '#6cc0ee', '#1f5f99'], NOCHE);
ctx.strokeStyle = rgba('#ffffff', 0.85);
ctx.lineWidth = 1;
ctx.beginPath();
for (let i = 0; i < 10; i++) {
const a = (i / 10) * TAU + 0.3;
const x = Math.cos(a) * R;
const y = Math.sin(a) * R;
ctx.moveTo(x - 2.6, y);
ctx.lineTo(x + 2.6, y);
ctx.moveTo(x, y - 2.6);
ctx.lineTo(x, y + 2.6);
}
ctx.stroke();
sparkle(ctx, -46, -48, 6);
sparkle(ctx, 52, 30, 4.5, 0.8);
break;
}
case 'llamas': {
outerGlow(ctx, R, R + 34, '#ff7a1c', 0.45);
const n = 18;
for (const [k, C] of [[1, ['#b3160a', '#ff4a1c', '#ff9a3c']], [0.72, ['#ff5a14', '#ff9d2e', '#ffd36a']], [0.45, ['#ffb03a', '#ffe27a', '#fffbe0']]]) {
for (let i = 0; i < n; i++) {
const a = (i / n) * TAU - Math.PI / 2;
const up = Math.max(0, -Math.sin(a));
const len = (12 + up * 24 + (i % 2) * 5) * k;
flameTongue(ctx, a, R + 3, len, 5.6 * (0.6 + 0.4 * k), C);
}
}
ringBand(ctx, R, 10, HIERRO, '#120804');
ctx.strokeStyle = '#ffb347';
ctx.lineWidth = 1.2;
ctx.beginPath();
for (let i = 0; i < 9; i++) {
const a = (i / 9) * TAU + 0.2;
ctx.moveTo(Math.cos(a) * (R - 4), Math.sin(a) * (R - 4));
ctx.lineTo(Math.cos(a + 0.05) * R, Math.sin(a + 0.05) * R);
ctx.lineTo(Math.cos(a - 0.02) * (R + 4), Math.sin(a - 0.02) * (R + 4));
}
ctx.stroke();
break;
}
case 'corona': {
outerGlow(ctx, R, R + 26, '#ffd36a', 0.3);
enamelRing(ctx, R, 11, ORO, ['#c8243e', '#4a0612']);
for (let i = 0; i < 10; i++) {
const a = (i / 10) * TAU + Math.PI / 10;
rivet(ctx, Math.cos(a) * R, Math.sin(a) * R, 2.3, ORO);
}
royalCrown(ctx, -R - 6);
sparkle(ctx, 38, -84, 6);
break;
}
case 'diamante': {
outerRays(ctx, R, R + 32, '#cfeaff', 0.5, 16, 0.1);
outerGlow(ctx, R, R + 24, '#bfe6ff', 0.35);
ringBand(ctx, R, 12, PLATA, NOCHE);
for (let i = 0; i < 16; i++) {
const a = (i / 16) * TAU;
if (Math.abs(a - (3 * Math.PI) / 2) < 0.2) continue;
brilliant(ctx, Math.cos(a) * R, Math.sin(a) * R, 4.3);
}
ctx.save();
ctx.translate(0, -R - 6);
ctx.beginPath();
poly(ctx, [-15, -8, -8, -16, 8, -16, 15, -8, 0, 12]);
ctx.fillStyle = lin(ctx, -15, -16, 15, 12, [[0, '#ffffff'], [0.4, '#d8f1ff'], [0.75, '#8ec8f0'], [1, '#4b78b8']]);
ctx.fill();
ctx.lineWidth = 1.8;
ctx.strokeStyle = NOCHE;
ctx.stroke();
ctx.beginPath();
ctx.moveTo(-15, -8);
ctx.lineTo(15, -8);
ctx.moveTo(-8, -16);
ctx.lineTo(-5, -8);
ctx.lineTo(0, 12);
ctx.lineTo(5, -8);
ctx.lineTo(8, -16);
ctx.moveTo(-5, -8);
ctx.lineTo(0, -16);
ctx.lineTo(5, -8);
ctx.lineWidth = 0.9;
ctx.strokeStyle = rgba('#2c5a94', 0.7);
ctx.stroke();
ctx.beginPath();
poly(ctx, [-15, -8, -8, -16, -5, -8, 0, 12]);
ctx.fillStyle = rgba('#ffffff', 0.45);
ctx.fill();
ctx.restore();
sparkle(ctx, -48, -50, 7);
sparkle(ctx, 54, 34, 5, 0.85);
sparkle(ctx, 22, -88, 4.5, 0.8);
break;
}
default:
break;
}
ctx.restore();
}

return { rgbOf, mix, ORO, PLATA, BRONCE, rimMetal, SHAPES, SYMBOLS, makeCanvas, paintEmblem, FRAME_EXTENT, paintFrameBack, paintFrame };
};
__arte['arte-estandartes'] = function (__require) {
const BW = 720;
const BH = 450;
const TAU = Math.PI * 2;
function hash(s) {
let h = 2166136261;
for (let i = 0; i < s.length; i++) {
h ^= s.charCodeAt(i);
h = Math.imul(h, 16777619);
}
return h >>> 0;
}
function rng(seed) {
let s = seed || 1;
return () => {
s = (s + 0x6d2b79f5) | 0;
let t = Math.imul(s ^ (s >>> 15), 1 | s);
t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
}
function lg(g, x0, y0, x1, y1, stops) {
const gr = g.createLinearGradient(x0, y0, x1, y1);
for (const [o, c] of stops) gr.addColorStop(o, c);
return gr;
}
function sky(g, stops) {
g.fillStyle = lg(g, 0, 0, 0, BH, stops);
g.fillRect(0, 0, BW, BH);
}
function glow(g, x, y, r, rgb, a = 1, add = false) {
g.save();
if (add) g.globalCompositeOperation = 'lighter';
const gr = g.createRadialGradient(x, y, 0, x, y, r);
gr.addColorStop(0, `rgba(${rgb},${a})`);
gr.addColorStop(0.4, `rgba(${rgb},${a * 0.38})`);
gr.addColorStop(1, `rgba(${rgb},0)`);
g.fillStyle = gr;
g.fillRect(x - r, y - r, r * 2, r * 2);
g.restore();
}
function rays(g, x, y, n, len, rgb, a, width = 0.45, rot = 0) {
g.save();
g.globalCompositeOperation = 'lighter';
const gr = g.createRadialGradient(x, y, 0, x, y, len);
gr.addColorStop(0, `rgba(${rgb},${a})`);
gr.addColorStop(1, `rgba(${rgb},0)`);
g.fillStyle = gr;
for (let i = 0; i < n; i++) {
const ang = rot + (i * TAU) / n;
const w = (width * TAU) / n / 2;
g.beginPath();
g.moveTo(x, y);
g.arc(x, y, len, ang - w, ang + w);
g.closePath();
g.fill();
}
g.restore();
}
function stars(g, R, n, maxY, a = 1) {
g.save();
for (let i = 0; i < n; i++) {
const x = R() * BW;
const y = R() * maxY;
const big = R() < 0.06;
g.globalAlpha = a * (0.35 + R() * 0.65);
g.fillStyle = R() < 0.15 ? '#ffe9c4' : '#ffffff';
g.beginPath();
g.arc(x, y, big ? 1.6 : 0.5 + R() * 0.9, 0, TAU);
g.fill();
if (big) {
g.fillRect(x - 5, y - 0.4, 10, 0.8);
g.fillRect(x - 0.4, y - 5, 0.8, 10);
}
}
g.restore();
}
function moon(g, x, y, r, tint = '255,244,214') {
glow(g, x, y, r * 5, tint, 0.26);
glow(g, x, y, r * 2.2, tint, 0.35);
g.fillStyle = lg(g, x - r, y - r, x + r, y + r, [[0, '#fffaf0'], [1, '#d6ccb0']]);
g.beginPath();
g.arc(x, y, r, 0, TAU);
g.fill();
g.fillStyle = 'rgba(140, 130, 110, 0.22)';
for (const [dx, dy, rr] of [[-0.3, -0.2, 0.22], [0.25, 0.1, 0.16], [-0.05, 0.4, 0.12], [0.36, -0.36, 0.09], [-0.42, 0.22, 0.08]]) {
g.beginPath();
g.arc(x + dx * r, y + dy * r, rr * r, 0, TAU);
g.fill();
}
}
function sun(g, x, y, r, core = '255,238,190', halo = '255,160,70', disc = ['#fff6d6', '#ffc062']) {
glow(g, x, y, r * 7, halo, 0.5);
glow(g, x, y, r * 2.6, core, 0.7);
g.fillStyle = lg(g, x, y - r, x, y + r, [[0, disc[0]], [1, disc[1]]]);
g.beginPath();
g.arc(x, y, r, 0, TAU);
g.fill();
}
function hills(g, R, base, amp, color, step = 8) {
const p1 = R() * TAU;
const p2 = R() * TAU;
const f1 = 0.004 + R() * 0.004;
const f2 = 0.012 + R() * 0.01;
const y = (x) => base - amp * (0.55 + 0.3 * Math.sin(x * f1 + p1) + 0.15 * Math.sin(x * f2 + p2));
g.beginPath();
g.moveTo(0, BH);
for (let x = 0; x <= BW + step; x += step) g.lineTo(x, y(x));
g.lineTo(BW, BH);
g.closePath();
g.fillStyle = color;
g.fill();
return y;
}
function mountains(g, R, base, peaks, color, snow = null, shade = 0.24) {
const step = 4;
let j = 0;
g.save();
g.beginPath();
g.moveTo(-step, BH);
for (let x = -step; x <= BW + step; x += step) {
let h = 0;
for (const [px, ph, pw] of peaks) h = Math.max(h, ph * (1 - Math.abs(x - px) / pw));
j = j * 0.7 + (R() - 0.5) * 5;
g.lineTo(x, base - Math.max(0, h + (h > 2 ? j : 0)));
}
g.lineTo(BW + step, BH);
g.closePath();
g.fillStyle = color;
g.fill();
g.clip();
g.fillStyle = `rgba(0, 0, 0, ${shade})`;
for (const [px, ph, pw] of peaks) {
g.beginPath();
g.moveTo(px, base - ph - 6);
g.lineTo(px + pw, base);
g.lineTo(px + pw * 0.1, base);
g.closePath();
g.fill();
}
if (snow) {
for (const [px, ph, pw] of peaks) {
if (ph < 50) continue;
const y0 = base - ph;
const k = 0.34;
g.fillStyle = snow;
g.beginPath();
g.moveTo(px, y0 - 8);
g.lineTo(px - pw * k, y0 + ph * k);
for (let i = 1; i <= 6; i++) g.lineTo(px - pw * k + (2 * pw * k * i) / 6, y0 + ph * k * (i % 2 ? 0.7 : 1.05));
g.closePath();
g.fill();
g.fillStyle = 'rgba(60, 80, 120, 0.25)';
g.beginPath();
g.moveTo(px, y0 - 8);
g.lineTo(px + pw * k, y0 + ph * k);
g.lineTo(px + pw * 0.06, y0 + ph * k);
g.closePath();
g.fill();
}
}
g.restore();
}
function crenRect(g, x, y, w, h, m = 8) {
const n = Math.max(3, Math.round(w / (m * 1.3))) | 1;
const sw = w / n;
g.moveTo(x, y + h);
for (let i = 0; i < n; i++) {
const top = i % 2 === 0 ? y - m : y;
g.lineTo(x + i * sw, top);
g.lineTo(x + (i + 1) * sw, top);
}
g.lineTo(x + w, y + h);
g.closePath();
}
function pennant(g, x, y, pole, len, color, { wave = 1, pole: poleColor = null, phase = 0 } = {}) {
const top = y - pole;
if (pole > 0) {
g.strokeStyle = poleColor || 'rgba(20, 14, 8, 0.9)';
g.lineWidth = Math.max(1.2, len * 0.05);
g.beginPath();
g.moveTo(x, y);
g.lineTo(x, top - 3);
g.stroke();
}
const h = len * 0.42;
const wv = (t) => Math.sin(t * Math.PI * 1.6 * wave + phase) * len * 0.07 * t;
g.beginPath();
g.moveTo(x, top);
for (let i = 1; i <= 10; i++) {
const t = i / 10;
g.lineTo(x + len * t, top + wv(t) + h * 0.1 * t);
}
g.lineTo(x + len * 0.78, top + h * 0.5 + wv(0.78));
for (let i = 10; i >= 0; i--) {
const t = i / 10;
g.lineTo(x + len * t, top + h * (1 - 0.3 * t) + wv(t));
}
g.closePath();
g.fillStyle = color;
g.fill();
}
function castle(g, x, base, s, color, o = {}) {
g.save();
g.translate(x, base);
g.scale(s, s);
g.fillStyle = color;
g.beginPath();
crenRect(g, -80, -70, 160, 70, 8);
crenRect(g, -114, -120, 38, 120, 7);
crenRect(g, 76, -120, 38, 120, 7);
crenRect(g, -34, -172, 68, 172, 8);
crenRect(g, -12, -204, 24, 34, 5);
g.fill();
if (o.spires) {
g.beginPath();
for (const tx of [-95, 95]) {
g.moveTo(tx - 24, -126);
g.lineTo(tx, -176);
g.lineTo(tx + 24, -126);
}
g.moveTo(-16, -210);
g.lineTo(0, -246);
g.lineTo(16, -210);
g.fill();
}
if (o.lit) {
for (const [wx, wy] of [[-8, -140], [8, -140], [0, -110], [-96, -90], [96, -90], [-50, -40], [50, -40]]) {
glow(g, wx, wy, 14, o.litRgb || '255,180,90', 0.5);
g.fillStyle = o.lit;
g.beginPath();
g.rect(wx - 2.6, wy - 5, 5.2, 9);
g.arc(wx, wy - 5, 2.6, Math.PI, 0);
g.fill();
}
g.fillStyle = o.lit;
g.globalAlpha = 0.8;
g.beginPath();
g.rect(-12, -26, 24, 26);
g.arc(0, -26, 12, Math.PI, 0);
g.fill();
g.globalAlpha = 1;
}
if (o.flag) {
pennant(g, 0, o.spires ? -244 : -212, 34, 44, o.flag, { pole: color });
pennant(g, -95, o.spires ? -174 : -128, 24, 30, o.flag, { pole: color, phase: 1 });
pennant(g, 95, o.spires ? -174 : -128, 24, 30, o.flag, { pole: color, phase: 2 });
}
g.restore();
}
function army(g, R, base, x0, x1, color, o = {}) {
const s = o.scale || 1;
const men = [];
g.save();
g.fillStyle = color;
g.beginPath();
for (let x = x0; x < x1; x += (o.gap || 10) * s * (0.7 + R() * 0.6)) {
const h = (15 + R() * 5) * s;
const y = base + (R() - 0.5) * 3 * s;
men.push([x, y, h]);
g.rect(x - 3.6 * s, y - h, 7.2 * s, h + 2);
g.moveTo(x + 4.2 * s, y - h - 3.6 * s);
g.arc(x, y - h - 3.6 * s, 4.2 * s, 0, TAU);
if (R() < 0.4) {
g.moveTo(x + 5 * s, y - h * 0.5);
g.arc(x - 1 * s, y - h * 0.5, 6.2 * s, 0, TAU);
}
}
g.fill();
g.strokeStyle = color;
g.lineWidth = 1.5 * s;
g.beginPath();
const tips = [];
for (const [x, y, h] of men) {
if (R() < (o.spears ?? 0.7)) {
const len = (34 + R() * 26) * s;
const tilt = (o.tilt ?? 0.08) * len + (R() - 0.5) * 4 * s;
g.moveTo(x + 5 * s, y - h * 0.3);
g.lineTo(x + 5 * s + tilt, y - h - len);
tips.push([x + 5 * s + tilt, y - h - len]);
}
}
g.stroke();
g.beginPath();
for (const [tx, ty] of tips) {
g.moveTo(tx, ty - 6 * s);
g.lineTo(tx - 2 * s, ty + 1 * s);
g.lineTo(tx + 2 * s, ty + 1 * s);
g.closePath();
}
g.fill();
if (o.flags) {
for (let i = 0; i < tips.length; i++) {
if (R() > (o.flagRate || 0.12)) continue;
const [tx, ty] = tips[i];
pennant(g, tx, ty + 18 * s, 0, 22 * s, o.flags[i % o.flags.length], { phase: i });
}
}
g.restore();
}
function tent(g, x, base, w, h, color, door) {
g.fillStyle = color;
g.beginPath();
g.moveTo(x - w / 2, base);
g.lineTo(x, base - h);
g.lineTo(x + w / 2, base);
g.closePath();
g.fill();
g.strokeStyle = color;
g.lineWidth = 1.4;
g.beginPath();
g.moveTo(x, base - h);
g.lineTo(x, base - h - 10);
g.stroke();
if (door) {
glow(g, x, base - h * 0.2, h * 0.9, '255,160,70', 0.35);
g.fillStyle = door;
g.beginPath();
g.moveTo(x - w * 0.12, base);
g.lineTo(x, base - h * 0.5);
g.lineTo(x + w * 0.12, base);
g.closePath();
g.fill();
}
}
function fire(g, R, x, y, s, a = 1) {
glow(g, x, y - s * 0.6, s * 4.5, '255,130,40', 0.5 * a, true);
g.save();
g.globalCompositeOperation = 'lighter';
for (let i = 0; i < 7; i++) {
const w = s * (0.3 + R() * 0.35);
const hh = s * (1 + R() * 1.3);
const dx = (R() - 0.5) * s * 0.9;
g.fillStyle = lg(g, 0, y, 0, y - hh, [[0, `rgba(255,240,180,${0.9 * a})`], [0.4, `rgba(255,140,40,${0.8 * a})`], [1, 'rgba(200,40,10,0)']]);
g.beginPath();
g.moveTo(x + dx - w, y);
g.quadraticCurveTo(x + dx - w * 0.7, y - hh * 0.6, x + dx + (R() - 0.5) * w, y - hh);
g.quadraticCurveTo(x + dx + w * 0.7, y - hh * 0.6, x + dx + w, y);
g.closePath();
g.fill();
}
g.restore();
}
function embers(g, R, n, x0, x1, y0, y1, rgb = '255,170,60') {
g.save();
g.globalCompositeOperation = 'lighter';
for (let i = 0; i < n; i++) {
const x = x0 + R() * (x1 - x0);
const y = y0 + R() * (y1 - y0);
const r = 0.6 + R() * 1.8;
g.fillStyle = `rgba(${rgb},${0.35 + R() * 0.65})`;
g.beginPath();
g.arc(x, y, r, 0, TAU);
g.fill();
if (r > 2) glow(g, x, y, r * 5, rgb, 0.25, true);
}
g.restore();
}
function smoke(g, R, x, y, w, n, rgb = '30,24,24', a = 0.5) {
for (let i = 0; i < n; i++) {
const t = i / n;
glow(g, x + (R() - 0.3) * w * t, y - t * w * 1.2, w * (0.35 + t * 0.5), rgb, a * (1 - t * 0.5));
}
}
function lightning(g, R, x, y0, y1, w = 2.6) {
const pts = [[x, y0]];
let cx = x;
for (let y = y0; y < y1; y += 14 + R() * 16) {
cx += (R() - 0.5) * 38;
pts.push([cx, y]);
}
const branches = [];
for (let k = 0; k < 3; k++) {
const [bx, by] = pts[2 + Math.floor(R() * (pts.length - 3))];
const b = [[bx, by]];
let xx = bx;
for (let y = by; y < by + 60 + R() * 60; y += 12 + R() * 10) {
xx += (R() - 0.3) * 30;
b.push([xx, y]);
}
branches.push(b);
}
glow(g, x, y0 + (y1 - y0) * 0.3, 200, '170,190,255', 0.35, true);
g.save();
g.globalCompositeOperation = 'lighter';
g.lineJoin = 'round';
for (const [lw, a] of [[w * 7, 0.08], [w * 3.2, 0.25], [w, 1]]) {
g.strokeStyle = `rgba(215, 228, 255, ${a})`;
for (const line of [pts, ...branches]) {
g.lineWidth = line === pts ? lw : lw * 0.5;
g.beginPath();
line.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
g.stroke();
}
}
g.restore();
}
function rain(g, R, n, a = 0.25, ang = 0.25) {
g.save();
g.strokeStyle = `rgba(200, 215, 240, ${a})`;
g.lineWidth = 1;
g.beginPath();
for (let i = 0; i < n; i++) {
const x = R() * (BW + 100) - 50;
const y = R() * BH;
const l = 12 + R() * 14;
g.moveTo(x, y);
g.lineTo(x - l * ang, y + l);
}
g.stroke();
g.restore();
}
function snow(g, R, n, a = 0.8) {
g.save();
g.fillStyle = '#ffffff';
for (let i = 0; i < n; i++) {
g.globalAlpha = a * (0.3 + R() * 0.7);
g.beginPath();
g.arc(R() * BW, R() * BH, 0.6 + R() * 2, 0, TAU);
g.fill();
}
g.restore();
}
function fog(g, y, h, rgb, a = 0.5) {
g.fillStyle = lg(g, 0, y - h, 0, y + h, [[0, `rgba(${rgb},0)`], [0.5, `rgba(${rgb},${a})`], [1, `rgba(${rgb},0)`]]);
g.fillRect(0, y - h, BW, h * 2);
}
function sea(g, R, top, stops, wave = '255,255,255', n = 160) {
g.fillStyle = lg(g, 0, top, 0, BH, stops);
g.fillRect(0, top, BW, BH - top);
g.save();
g.lineCap = 'round';
for (let i = 0; i < n; i++) {
const t = R() ** 1.6;
const y = top + 4 + t * (BH - top);
const x = R() * BW;
const l = 6 + t * 40;
g.strokeStyle = `rgba(${wave},${0.08 + R() * 0.18})`;
g.lineWidth = 0.8 + t * 1.6;
g.beginPath();
g.moveTo(x - l / 2, y);
g.quadraticCurveTo(x, y - 2 - t * 3, x + l / 2, y);
g.stroke();
}
g.restore();
}
function galleon(g, x, y, s, hull, sail, flag) {
g.save();
g.translate(x, y);
g.scale(s, s);
g.fillStyle = hull;
g.beginPath();
g.moveTo(-74, -16);
g.lineTo(-44, -12);
g.lineTo(78, -16);
g.lineTo(60, 8);
g.quadraticCurveTo(0, 22, -58, 8);
g.closePath();
g.rect(-74, -34, 30, 20);
g.moveTo(78, -16);
g.lineTo(112, -30);
g.lineTo(80, -12);
g.fill();
g.strokeStyle = hull;
g.lineWidth = 3;
const masts = [[-34, 104, 44, 74], [10, 128, 54, 92], [50, 90, 40, 64]];
g.beginPath();
for (const [mx, mh] of masts) {
g.moveTo(mx, -12);
g.lineTo(mx, -12 - mh);
}
g.stroke();
for (const [mx, mh, w, h] of masts) {
for (const [top, hh, ww] of [[-12 - mh + 8, h * 0.48, w], [-12 - mh + 12 + h * 0.5, h * 0.46, w * 1.12]]) {
g.fillStyle = sail;
g.beginPath();
g.moveTo(mx - ww / 2, top);
g.quadraticCurveTo(mx, top + 6, mx + ww / 2, top);
g.lineTo(mx + ww / 2 + 5, top + hh);
g.quadraticCurveTo(mx, top + hh + 10, mx - ww / 2 - 5, top + hh);
g.closePath();
g.fill();
}
}
if (flag) {
for (const [mx, mh] of masts) pennant(g, mx, -12 - mh + 2, 0, 26, flag, { phase: mx });
}
g.restore();
}
function longship(g, x, y, s, hull, sail, shields) {
g.save();
g.translate(x, y);
g.scale(s, s);
g.fillStyle = hull;
g.beginPath();
g.moveTo(-96, -30);
g.quadraticCurveTo(-104, -44, -92, -50);
g.quadraticCurveTo(-82, -52, -84, -42);
g.quadraticCurveTo(-88, -34, -80, -14);
g.lineTo(80, -14);
g.quadraticCurveTo(88, -34, 84, -42);
g.quadraticCurveTo(82, -52, 92, -50);
g.quadraticCurveTo(104, -44, 96, -30);
g.quadraticCurveTo(92, 2, 60, 6);
g.lineTo(-60, 6);
g.quadraticCurveTo(-92, 2, -96, -30);
g.closePath();
g.fill();
g.strokeStyle = hull;
g.lineWidth = 3;
g.beginPath();
g.moveTo(0, -14);
g.lineTo(0, -120);
g.moveTo(-40, -110);
g.lineTo(40, -110);
g.stroke();
const n = 6;
for (let i = 0; i < n; i++) {
g.fillStyle = sail[i % sail.length];
g.beginPath();
const x0 = -38 + (76 * i) / n;
const x1 = -38 + (76 * (i + 1)) / n;
g.moveTo(x0, -108);
g.lineTo(x1, -108);
g.quadraticCurveTo(x1 + 4, -70, x1 + 2, -34);
g.lineTo(x0 + 2, -34);
g.quadraticCurveTo(x0 + 4, -70, x0, -108);
g.fill();
}
for (let i = 0; i < 9; i++) {
const sx = -64 + i * 16;
g.fillStyle = shields[i % shields.length];
g.beginPath();
g.arc(sx, -14, 7, 0, TAU);
g.fill();
g.fillStyle = 'rgba(0,0,0,0.5)';
g.beginPath();
g.arc(sx, -14, 2, 0, TAU);
g.fill();
}
g.restore();
}
function pines(g, R, base, x0, x1, color, hMin, hMax, gap = 14) {
g.fillStyle = color;
g.beginPath();
for (let x = x0; x < x1; x += gap * (0.6 + R() * 0.8)) {
const h = hMin + R() * (hMax - hMin);
const w = h * 0.38;
const y = base + R() * 6;
for (let k = 0; k < 3; k++) {
const ty = y - h + k * h * 0.22;
const ww = w * (0.55 + k * 0.25);
g.moveTo(x, ty);
g.lineTo(x - ww, ty + h * 0.42);
g.lineTo(x + ww, ty + h * 0.42);
g.closePath();
}
g.rect(x - h * 0.03, y - h * 0.12, h * 0.06, h * 0.14);
}
g.fill();
}
function dragon(g, x, y, s, color, bone = null) {
g.save();
g.translate(x, y);
g.scale(s, s);
g.fillStyle = color;
g.beginPath();
g.ellipse(0, 0, 50, 19, -0.12, 0, TAU);
g.moveTo(30, -12);
g.quadraticCurveTo(64, -46, 96, -26);
g.lineTo(126, -16);
g.lineTo(106, -8);
g.lineTo(122, 2);
g.lineTo(98, 0);
g.quadraticCurveTo(70, 2, 36, 10);
g.closePath();
g.moveTo(96, -27);
g.lineTo(84, -46);
g.lineTo(102, -26);
g.closePath();
g.moveTo(-42, 2);
g.quadraticCurveTo(-110, 34, -176, 14);
g.lineTo(-196, 2);
g.lineTo(-182, 24);
g.quadraticCurveTo(-112, 48, -40, 14);
g.closePath();
g.moveTo(-18, 12);
g.lineTo(-26, 36);
g.lineTo(-16, 38);
g.lineTo(-8, 14);
g.moveTo(18, 10);
g.lineTo(14, 34);
g.lineTo(24, 36);
g.lineTo(28, 10);
const wing = (S, E, tips) => {
g.moveTo(S[0], S[1]);
g.lineTo(E[0], E[1]);
g.lineTo(tips[0][0], tips[0][1]);
for (let i = 1; i < tips.length; i++) {
const [px, py] = tips[i - 1];
const [qx, qy] = tips[i];
g.quadraticCurveTo((px + qx) / 2 + (E[0] - (px + qx) / 2) * 0.28, (py + qy) / 2 + (E[1] - (py + qy) / 2) * 0.28, qx, qy);
}
const [lx, ly] = tips[tips.length - 1];
g.quadraticCurveTo((lx + S[0]) / 2, (ly + S[1]) / 2 - 12, S[0], S[1]);
g.closePath();
};
const L = [[-6, -14], [-72, -100], [[-176, -150], [-206, -74], [-160, -26], [-100, -6]]];
const Rw = [[14, -16], [84, -116], [[196, -160], [216, -84], [172, -32], [104, -10]]];
wing(L[0], L[1], L[2]);
wing(Rw[0], Rw[1], Rw[2]);
g.fill();
if (bone) {
g.strokeStyle = bone;
g.lineWidth = 2;
g.beginPath();
for (const [, E, tips] of [L, Rw]) {
for (const t of tips) {
g.moveTo(E[0], E[1]);
g.lineTo(t[0], t[1]);
}
}
g.stroke();
}
g.restore();
}
function rider(g, x, base, s, color, flag = null, phase = 0) {
g.save();
g.translate(x, base);
g.scale(s, s);
g.fillStyle = color;
g.strokeStyle = color;
g.lineCap = 'round';
g.beginPath();
g.ellipse(0, -36, 27, 11, -0.05, 0, TAU);
g.moveTo(16, -42);
g.quadraticCurveTo(28, -62, 36, -66);
g.lineTo(50, -58);
g.lineTo(48, -52);
g.lineTo(36, -54);
g.quadraticCurveTo(30, -44, 24, -32);
g.closePath();
g.moveTo(-24, -40);
g.quadraticCurveTo(-42, -40, -48, -24);
g.quadraticCurveTo(-36, -32, -24, -32);
g.closePath();
g.moveTo(-8, -44);
g.lineTo(-6, -72);
g.lineTo(6, -72);
g.lineTo(8, -44);
g.closePath();
g.moveTo(6, -80);
g.arc(0, -80, 6, 0, TAU);
g.moveTo(-2, -86);
g.lineTo(-10, -96);
g.lineTo(2, -88);
g.fill();
g.beginPath();
g.ellipse(-8, -56, 7, 9, 0, 0, TAU);
g.fill();
g.lineWidth = 4;
g.beginPath();
for (const [hx, kx, fx] of [[18, 30, 38], [10, 4, 14], [-14, -26, -34], [-20, -12, -20]]) {
g.moveTo(hx, -30);
g.lineTo(kx, -16);
g.lineTo(fx, -2);
}
g.stroke();
g.lineWidth = 2.2;
g.beginPath();
g.moveTo(-14, -60);
g.lineTo(96, -96);
g.stroke();
if (flag) pennant(g, 74, -82, 0, 26, flag, { phase });
g.restore();
}
function eagle(g, x, y, s, fill) {
g.save();
g.translate(x, y);
g.scale(s, s);
g.fillStyle = fill;
g.beginPath();
g.ellipse(0, 8, 13, 24, 0, 0, TAU);
g.moveTo(5, -18);
g.arc(-4, -18, 9, 0, TAU);
g.moveTo(-11, -22);
g.lineTo(-24, -14);
g.lineTo(-10, -12);
g.closePath();
for (const side of [-1, 1]) {
g.moveTo(side * 8, -6);
g.quadraticCurveTo(side * 30, -50, side * 74, -66);
for (let i = 0; i < 6; i++) {
const tx = side * (78 - i * 9);
const ty = -58 + i * 13;
g.lineTo(tx, ty);
g.lineTo(side * (70 - i * 9), ty + 4);
}
g.quadraticCurveTo(side * 30, 10, side * 10, 14);
g.closePath();
}
g.moveTo(-10, 28);
g.lineTo(0, 52);
g.lineTo(10, 28);
g.closePath();
g.fill();
g.restore();
}
function aquila(g, x, base, s, gold, cloth) {
g.save();
g.translate(x, base);
g.scale(s, s);
g.strokeStyle = gold;
g.lineWidth = 3;
g.beginPath();
g.moveTo(0, 0);
g.lineTo(0, -190);
g.moveTo(-26, -140);
g.lineTo(26, -140);
g.stroke();
g.fillStyle = cloth;
g.fillRect(-24, -140, 48, 46);
g.fillStyle = gold;
for (let i = 0; i < 9; i++) g.fillRect(-24 + i * 6, -94, 2.4, 7);
g.fillRect(-24, -138, 48, 3);
g.beginPath();
g.arc(0, -160, 6, 0, TAU);
g.fill();
eagle(g, 0, -192, 0.34, gold);
g.restore();
}
function wreath(g, x, y, r, fill, stem) {
g.save();
g.translate(x, y);
for (const side of [-1, 1]) {
g.strokeStyle = stem;
g.lineWidth = 3;
g.beginPath();
g.arc(0, 0, r, Math.PI / 2 - side * 0.12, Math.PI / 2 - side * 2.6, side > 0);
g.stroke();
for (let i = 0; i < 12; i++) {
const a = Math.PI / 2 - side * (0.25 + i * 0.2);
const px = Math.cos(a) * r;
const py = Math.sin(a) * r;
const t = a - (side * Math.PI) / 2;
for (const off of [-0.55, 0.55]) {
g.save();
g.translate(px, py);
g.rotate(t + off);
g.fillStyle = fill;
g.beginPath();
const len = 24 - i * 0.8;
g.moveTo(0, 0);
g.quadraticCurveTo(len * 0.45, -len * 0.3, len, 0);
g.quadraticCurveTo(len * 0.45, len * 0.3, 0, 0);
g.fill();
g.restore();
}
}
}
g.restore();
}
function sword(g, x, y, len, ang, steel = ['#f4f7fb', '#8b95a3'], hilt = '#c9a24a') {
g.save();
g.translate(x, y);
g.rotate(ang);
const w = len * 0.06;
g.fillStyle = lg(g, -w, 0, w, 0, [[0, steel[1]], [0.5, steel[0]], [1, steel[1]]]);
g.beginPath();
g.moveTo(-w, 0);
g.lineTo(-w, -len * 0.82);
g.lineTo(0, -len);
g.lineTo(w, -len * 0.82);
g.lineTo(w, 0);
g.closePath();
g.fill();
g.fillStyle = hilt;
g.fillRect(-w * 2.6, -2, w * 5.2, w * 1.1);
g.fillStyle = '#3a2412';
g.fillRect(-w * 0.7, w * 1.2 - 2, w * 1.4, len * 0.16);
g.fillStyle = hilt;
g.beginPath();
g.arc(0, len * 0.16 + w * 1.6, w * 1.1, 0, TAU);
g.fill();
g.restore();
}
function crown(g, x, y, s, metal = ['#fff1b0', '#e0a92e', '#8a5a0c'], gems = ['#e0283e', '#2a7fff', '#21b06a']) {
g.save();
g.translate(x, y);
g.scale(s, s);
g.fillStyle = lg(g, 0, -60, 0, 10, [[0, metal[0]], [0.55, metal[1]], [1, metal[2]]]);
g.beginPath();
g.moveTo(-60, 10);
g.lineTo(-66, -40);
g.lineTo(-36, -14);
g.lineTo(-18, -54);
g.lineTo(0, -20);
g.lineTo(18, -54);
g.lineTo(36, -14);
g.lineTo(66, -40);
g.lineTo(60, 10);
g.closePath();
g.fill();
g.strokeStyle = 'rgba(60, 30, 0, 0.6)';
g.lineWidth = 2;
g.stroke();
g.fillStyle = metal[2];
g.fillRect(-60, -2, 120, 12);
for (const [px, py, k] of [[-66, -44, 0], [-18, -58, 1], [18, -58, 2], [66, -44, 0], [0, 4, 0], [-34, 4, 1], [34, 4, 2]]) {
g.fillStyle = gems[k];
g.beginPath();
g.arc(px, py, 5.5, 0, TAU);
g.fill();
g.fillStyle = 'rgba(255,255,255,0.7)';
g.beginPath();
g.arc(px - 1.6, py - 1.6, 1.6, 0, TAU);
g.fill();
}
g.restore();
}
function sparkle(g, x, y, r, color = '#fffbe6') {
g.save();
g.globalCompositeOperation = 'lighter';
glow(g, x, y, r * 2.4, '255,236,170', 0.45, true);
g.fillStyle = color;
g.beginPath();
g.moveTo(x, y - r);
g.lineTo(x + r * 0.16, y - r * 0.16);
g.lineTo(x + r, y);
g.lineTo(x + r * 0.16, y + r * 0.16);
g.lineTo(x, y + r);
g.lineTo(x - r * 0.16, y + r * 0.16);
g.lineTo(x - r, y);
g.lineTo(x - r * 0.16, y - r * 0.16);
g.closePath();
g.fill();
g.restore();
}
function folds(g, n = 8, a = 0.28) {
for (let i = 0; i < n; i++) {
const x0 = (i * BW) / n;
const w = BW / n;
g.fillStyle = lg(g, x0, 0, x0 + w, 0, [[0, `rgba(0,0,0,${a})`], [0.45, 'rgba(255,255,255,0.06)'], [0.6, 'rgba(255,255,255,0.1)'], [1, `rgba(0,0,0,${a})`]]);
g.fillRect(x0, 0, w, BH);
}
}
function goldTrim(g, inset = 14, fringe = true) {
g.save();
const gold = lg(g, 0, 0, BW, BH, [[0, '#fff0b0'], [0.3, '#d9a234'], [0.6, '#ffe08a'], [1, '#a2701c']]);
g.strokeStyle = gold;
g.lineWidth = 6;
g.strokeRect(inset, inset, BW - inset * 2, BH - inset * 2);
g.lineWidth = 2;
g.strokeRect(inset + 9, inset + 9, BW - (inset + 9) * 2, BH - (inset + 9) * 2);
if (fringe) {
g.fillStyle = gold;
for (let x = inset; x < BW - inset; x += 7) g.fillRect(x, BH - inset - 2, 3, 12);
}
g.restore();
}
function finish(g, R, vig = 0.55) {
for (let i = 0; i < 2400; i++) {
g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
g.fillRect(R() * BW, R() * BH, 1.6, 1.6);
}
const v = g.createRadialGradient(BW / 2, BH * 0.46, BH * 0.32, BW / 2, BH * 0.5, BW * 0.64);
v.addColorStop(0, 'rgba(0,0,0,0)');
v.addColorStop(1, `rgba(0,0,0,${vig})`);
g.fillStyle = v;
g.fillRect(0, 0, BW, BH);
}
const SCENES = {
noche(g, R) {
sky(g, [[0, '#050a1c'], [0.55, '#14254f'], [1, '#2a3b6a']]);
stars(g, R, 160, 280);
moon(g, 360, 150, 46);
mountains(g, R, 330, [[90, 110, 170], [250, 70, 150], [520, 95, 170], [680, 120, 160]], '#18244a', null, 0.18);
const h = hills(g, R, 360, 60, '#101a36');
castle(g, 130, h(130) + 6, 0.62, '#0b1228', { lit: '#ffcf7a', flag: '#a3202e' });
hills(g, R, 410, 40, '#0a1024');
for (const [x, w, hh] of [[430, 70, 56], [520, 86, 66], [610, 64, 50], [690, 80, 60], [250, 60, 46]]) tent(g, x, 418, w, hh, '#070b1a', '#ffb45e');
fire(g, R, 470, 430, 16);
fire(g, R, 300, 436, 12);
embers(g, R, 50, 260, 520, 300, 430);
army(g, R, 446, 0, 210, '#04070f', { gap: 12, scale: 0.9, flags: ['#a3202e'] });
finish(g, R);
},
oceano(g, R) {
sky(g, [[0, '#0b2140'], [0.45, '#3d5f86'], [0.72, '#e39a5a'], [0.78, '#ffd28a']]);
sun(g, 360, 336, 40);
for (let i = 0; i < 5; i++) {
g.fillStyle = `rgba(255, 200, 150, ${0.12 + i * 0.03})`;
g.beginPath();
g.ellipse(120 + i * 130, 90 + (i % 2) * 40, 120, 10, 0, 0, TAU);
g.fill();
}
sea(g, R, 340, [[0, '#2b4a66'], [1, '#081a2b']], '255,220,170', 200);
g.save();
g.globalCompositeOperation = 'lighter';
g.fillStyle = lg(g, 0, 340, 0, BH, [[0, 'rgba(255,200,120,0.55)'], [1, 'rgba(255,200,120,0)']]);
g.fillRect(330, 340, 60, BH - 340);
g.restore();
galleon(g, 140, 372, 0.95, '#120c0a', '#2a1c16', '#b3202e');
galleon(g, 590, 360, 0.7, '#1a120e', '#33241a', '#b3202e');
galleon(g, 470, 348, 0.38, '#2a1d17', '#3a2a20', null);
galleon(g, 260, 346, 0.32, '#2a1d17', '#3a2a20', null);
g.strokeStyle = 'rgba(20, 16, 20, 0.6)';
g.lineWidth = 2;
for (const [bx, by] of [[230, 120], [260, 104], [520, 150]]) {
g.beginPath();
g.moveTo(bx - 8, by);
g.quadraticCurveTo(bx - 4, by - 5, bx, by);
g.quadraticCurveTo(bx + 4, by - 5, bx + 8, by);
g.stroke();
}
finish(g, R);
},
selva(g, R) {
sky(g, [[0, '#0c2418'], [0.5, '#1f4a2c'], [1, '#08160d']]);
rays(g, 360, -40, 9, 520, '220,255,200', 0.12, 0.35, 1.2);
glow(g, 360, 170, 220, '200,255,190', 0.28);
pines(g, R, 330, 0, BW, '#163a24', 120, 190, 22);
fog(g, 320, 50, '170,220,180', 0.35);
pines(g, R, 380, 0, 260, '#0d2717', 150, 240, 26);
pines(g, R, 380, 470, BW, '#0d2717', 150, 240, 26);
fog(g, 380, 40, '160,210,170', 0.3);
pines(g, R, 450, 0, 170, '#06140b', 220, 320, 30);
pines(g, R, 450, 560, BW, '#06140b', 220, 320, 30);
pennant(g, 210, 430, 130, 54, '#1f6b3a', { pole: '#06140b' });
pennant(g, 520, 430, 150, 60, '#c9a227', { pole: '#06140b', phase: 1 });
army(g, R, 448, 200, 540, '#04100a', { gap: 14, scale: 0.85, spears: 0.9 });
embers(g, R, 40, 0, BW, 120, 420, '210,255,140');
finish(g, R);
},
desierto(g, R) {
sky(g, [[0, '#f2a64a'], [0.5, '#ffd38a'], [1, '#e08a48']]);
sun(g, 360, 200, 70, '255,245,210', '255,190,110', ['#fffbe8', '#ffd98a']);
g.fillStyle = 'rgba(255, 240, 210, 0.25)';
for (let i = 0; i < 4; i++) g.fillRect(0, 150 + i * 30, BW, 2);
hills(g, R, 330, 50, '#d7904c');
castle(g, 560, 330, 0.85, '#8a4b24', { flag: '#b3202e' });
castle(g, 140, 336, 0.42, '#a5602e', { flag: '#b3202e' });
hills(g, R, 390, 60, '#c27536');
hills(g, R, 440, 50, '#a35b28');
army(g, R, 438, 240, 470, '#5a2c12', { gap: 13, scale: 0.75, flags: ['#b3202e', '#f2d27a'], flagRate: 0.25 });
embers(g, R, 60, 0, BW, 200, 450, '255,230,180');
finish(g, R, 0.45);
},
atardecer(g, R) {
sky(g, [[0, '#2a1440'], [0.4, '#8c2c45'], [0.7, '#e8643a'], [0.85, '#ffb455']]);
sun(g, 360, 300, 60, '255,230,170', '255,120,60', ['#fff2c8', '#ff9a3e']);
for (let i = 0; i < 6; i++) {
g.fillStyle = `rgba(60, 20, 40, ${0.35 + i * 0.05})`;
g.beginPath();
g.ellipse(60 + i * 130, 120 + (i % 3) * 36, 140, 9, 0, 0, TAU);
g.fill();
}
mountains(g, R, 330, [[120, 70, 200], [600, 90, 220]], '#4a1b2c', null, 0.15);
const h = hills(g, R, 380, 70, '#2b0f1c');
army(g, R, h(120) + 4, 0, 290, '#1a0810', { gap: 9, scale: 1.1, flags: ['#b3202e', '#e9b955'], flagRate: 0.18 });
army(g, R, h(560) + 4, 440, BW, '#1a0810', { gap: 9, scale: 1.1, flags: ['#1b4f9c', '#f2f4f8'], flagRate: 0.18, tilt: -0.1 });
hills(g, R, 440, 40, '#16060e');
embers(g, R, 40, 0, BW, 200, 420, '255,190,120');
finish(g, R);
},
artico(g, R) {
sky(g, [[0, '#0f2a44'], [0.5, '#4f86ad'], [1, '#bcdcef']]);
g.save();
g.globalCompositeOperation = 'lighter';
for (let i = 0; i < 3; i++) {
g.fillStyle = `rgba(120, 255, 210, ${0.08 + i * 0.03})`;
g.beginPath();
g.ellipse(360 + (i - 1) * 140, 70 + i * 16, 260, 26, -0.15 + i * 0.1, 0, TAU);
g.fill();
}
g.restore();
moon(g, 360, 140, 30, '220,240,255');
mountains(g, R, 330, [[70, 180, 160], [230, 130, 150], [500, 160, 170], [670, 200, 150]], '#5d7f9e', '#f4f9ff', 0.22);
hills(g, R, 380, 50, '#a7c6db');
castle(g, 520, 386, 0.8, '#5d8bb0', { spires: true, lit: '#d6f4ff', litRgb: '180,230,255', flag: '#2f7dff' });
hills(g, R, 430, 40, '#d6e9f5');
army(g, R, 440, 40, 300, '#2a3e55', { gap: 12, scale: 0.85, flags: ['#2f7dff'] });
snow(g, R, 240);
finish(g, R, 0.42);
},
volcan(g, R) {
sky(g, [[0, '#0d0405'], [0.5, '#3a0b08'], [1, '#7a1d0a']]);
smoke(g, R, 360, 140, 240, 8, '40,20,18', 0.6);
glow(g, 360, 210, 260, '255,90,30', 0.55);
g.fillStyle = '#1a0806';
g.beginPath();
g.moveTo(130, BH);
g.lineTo(310, 220);
g.lineTo(410, 220);
g.lineTo(600, BH);
g.closePath();
g.fill();
g.save();
g.globalCompositeOperation = 'lighter';
for (const [x0, x1] of [[330, 260], [360, 380], [390, 470]]) {
g.strokeStyle = 'rgba(255, 120, 30, 0.85)';
g.lineWidth = 5;
g.beginPath();
g.moveTo(x0, 224);
g.bezierCurveTo(x0 + (x1 - x0) * 0.3, 300, x1 - 20, 340, x1, BH);
g.stroke();
g.strokeStyle = 'rgba(255, 230, 150, 0.8)';
g.lineWidth = 1.6;
g.stroke();
}
g.restore();
fire(g, R, 360, 226, 40);
embers(g, R, 140, 200, 520, 40, 260, '255,150,50');
castle(g, 110, 420, 0.75, '#0a0303', { lit: '#ff7a2e', litRgb: '255,110,40', flag: '#7a0d0d' });
hills(g, R, 450, 30, '#0b0303');
embers(g, R, 60, 0, BW, 260, 450);
finish(g, R);
},
real(g, R) {
g.fillStyle = lg(g, 0, 0, 0, BH, [[0, '#6a0d1c'], [0.5, '#9b1528'], [1, '#4a0812']]);
g.fillRect(0, 0, BW, BH);
glow(g, 360, 220, 300, '255,120,120', 0.25);
g.save();
g.strokeStyle = 'rgba(240, 196, 90, 0.35)';
g.lineWidth = 1.4;
g.beginPath();
for (let k = -BH; k < BW + BH; k += 52) {
g.moveTo(k, 0);
g.lineTo(k + BH, BH);
g.moveTo(k + BH, 0);
g.lineTo(k, BH);
}
g.stroke();
g.fillStyle = 'rgba(240, 196, 90, 0.55)';
for (let k = -BH; k < BW + BH; k += 52) {
for (let y = 26; y < BH; y += 52) {
const x = k + y + 26;
if (x < 0 || x > BW) continue;
g.beginPath();
g.moveTo(x, y - 7);
g.quadraticCurveTo(x + 6, y - 2, x, y + 6);
g.quadraticCurveTo(x - 6, y - 2, x, y - 7);
g.fill();
g.fillRect(x - 5, y + 1, 10, 1.6);
}
}
g.restore();
folds(g, 9, 0.3);
rays(g, 360, 210, 24, 300, '255,215,130', 0.12, 0.5);
crown(g, 360, 76, 0.75);
goldTrim(g, 16);
finish(g, R, 0.4);
},
aurora(g, R) {
sky(g, [[0, '#040b1e'], [0.6, '#0b2238'], [1, '#0a1a24']]);
stars(g, R, 180, 300);
g.save();
g.globalCompositeOperation = 'lighter';
for (let k = 0; k < 4; k++) {
const col = k % 2 ? '150,110,255' : '80,255,170';
const y0 = 40 + k * 22;
for (let x = 0; x < BW; x += 6) {
const y = y0 + Math.sin(x * 0.012 + k) * 30 + Math.sin(x * 0.031 + k * 2) * 10;
g.fillStyle = lg(g, 0, y, 0, y + 170, [[0, `rgba(${col},0)`], [0.15, `rgba(${col},0.16)`], [1, `rgba(${col},0)`]]);
g.fillRect(x, y, 6, 170);
}
}
g.restore();
mountains(g, R, 320, [[60, 150, 150], [210, 90, 120], [520, 130, 150], [690, 170, 140]], '#0a1626', '#c9e6ff', 0.25);
sea(g, R, 320, [[0, '#0e2a32'], [1, '#040b10']], '140,255,200', 120);
g.save();
g.globalAlpha = 0.25;
g.scale(1, -0.5);
g.translate(0, -320 * 3);
g.restore();
longship(g, 170, 386, 1.05, '#050a0f', ['#a3202e', '#e8e0d0'], ['#c9a227', '#a3202e', '#1b4f9c']);
longship(g, 560, 372, 0.75, '#050a0f', ['#1b4f9c', '#e8e0d0'], ['#a3202e', '#c9a227']);
finish(g, R);
},
tormenta(g, R) {
sky(g, [[0, '#0b0f18'], [0.5, '#262f42'], [1, '#141a26']]);
for (let i = 0; i < 14; i++) glow(g, R() * BW, 40 + R() * 160, 120 + R() * 80, '70,80,100', 0.5);
lightning(g, R, 470, 0, 330);
g.fillStyle = '#0a0d14';
g.beginPath();
g.moveTo(0, BH);
g.lineTo(0, 250);
g.lineTo(120, 236);
g.lineTo(230, 270);
g.lineTo(260, 340);
g.lineTo(330, BH);
g.closePath();
g.fill();
castle(g, 120, 246, 0.72, '#0a0d14', { lit: '#ffcf7a', flag: '#3a5a8a' });
sea(g, R, 380, [[0, '#1a2638'], [1, '#05080e']], '200,215,240', 120);
galleon(g, 560, 400, 0.6, '#06080c', '#121822', '#3a5a8a');
rain(g, R, 520, 0.22);
finish(g, R);
},
imperial(g, R) {
g.fillStyle = lg(g, 0, 0, 0, BH, [[0, '#3a0610'], [0.5, '#7a1020'], [1, '#2a040b']]);
g.fillRect(0, 0, BW, BH);
glow(g, 360, 215, 300, '255,180,90', 0.35);
rays(g, 360, 215, 28, 420, '255,215,130', 0.16, 0.55);
const goldG = lg(g, 0, 60, 0, 380, [[0, '#fff2b8'], [0.5, '#e2a634'], [1, '#9a6614']]);
wreath(g, 360, 215, 150, goldG, '#a8741c');
for (const [x, s] of [[70, 1], [150, 0.82], [570, 0.82], [650, 1]]) aquila(g, x, BH - 6, s, goldG, '#8e1426');
goldTrim(g, 14, false);
finish(g, R, 0.45);
},
abismo(g, R) {
sky(g, [[0, '#1a8aa6'], [0.35, '#0a4a66'], [1, '#02101a']]);
rays(g, 360, -60, 11, 560, '170,245,255', 0.16, 0.35, 1.3);
glow(g, 360, 110, 280, '140,230,255', 0.38);
for (let i = 0; i < 8; i++) glow(g, R() * BW, 140 + R() * 200, 60 + R() * 60, '60,170,200', 0.12);
g.save();
g.translate(170, 404);
g.rotate(-0.22);
glow(g, 0, -40, 160, '60,200,220', 0.25);
galleon(g, 0, 0, 0.95, '#0a3444', '#0f4658', null);
g.restore();
g.fillStyle = '#04141e';
g.beginPath();
g.moveTo(0, BH);
for (let x = 0; x <= BW; x += 20) g.lineTo(x, 418 + Math.sin(x * 0.03) * 10);
g.lineTo(BW, BH);
g.fill();
const arm = (x0, y0, c1x, c1y, c2x, c2y, x1, y1, w) => {
g.fillStyle = lg(g, x0, y0, x1, y1, [[0, '#0b3d4c'], [1, '#1d7a86']]);
g.beginPath();
g.moveTo(x0 - w, y0);
g.bezierCurveTo(c1x - w, c1y, c2x - w * 0.4, c2y, x1, y1);
g.bezierCurveTo(c2x + w * 0.4, c2y, c1x + w, c1y, x0 + w, y0);
g.closePath();
g.fill();
for (let t = 0.12; t < 0.86; t += 0.08) {
const u = 1 - t;
const bx = u ** 3 * x0 + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t ** 3 * x1;
const by = u ** 3 * y0 + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t ** 3 * y1;
g.fillStyle = 'rgba(190, 255, 240, 0.55)';
g.beginPath();
g.arc(bx - w * 0.35 * u, by, w * u * 0.32, 0, TAU);
g.fill();
}
};
arm(560, BH, 640, 330, 470, 250, 560, 186, 24);
arm(680, BH, 730, 290, 640, 170, 700, 104, 19);
arm(470, BH, 440, 380, 396, 330, 428, 290, 13);
arm(40, BH, 0, 380, 60, 320, 30, 286, 12);
glow(g, 610, 400, 40, '255,220,120', 0.7, true);
g.fillStyle = '#fff0b0';
g.beginPath();
g.ellipse(610, 400, 10, 6, 0, 0, TAU);
g.fill();
g.fillStyle = '#05141c';
g.fillRect(608.5, 395, 3, 10);
g.save();
g.strokeStyle = 'rgba(210, 255, 255, 0.5)';
g.lineWidth = 1.2;
for (let i = 0; i < 40; i++) {
g.beginPath();
g.arc(R() * BW, R() * 420, 1.5 + R() * 4, 0, TAU);
g.stroke();
}
g.restore();
embers(g, R, 70, 0, BW, 0, BH, '150,255,240');
finish(g, R, 0.5);
},
brasas(g, R) {
sky(g, [[0, '#0d0506'], [0.55, '#4a1208'], [1, '#a33a10']]);
smoke(g, R, 200, 230, 200, 7, '35,22,20', 0.6);
smoke(g, R, 540, 220, 220, 7, '35,22,20', 0.6);
glow(g, 360, 330, 340, '255,110,30', 0.5);
g.fillStyle = '#1a0805';
g.beginPath();
crenRect(g, 0, 330, BW, 120, 9);
for (const tx of [90, 300, 520, 660]) crenRect(g, tx - 26, 270, 52, 180, 8);
g.fill();
for (const tx of [90, 300, 520, 660]) fire(g, R, tx, 268, 28);
for (let x = 30; x < BW; x += 90) fire(g, R, x + R() * 40, 326, 18);
embers(g, R, 220, 0, BW, 20, 420);
g.fillStyle = '#060202';
g.save();
g.translate(150, 446);
g.beginPath();
g.moveTo(-60, 0);
g.lineTo(-30, -70);
g.lineTo(-24, -70);
g.lineTo(10, 0);
g.closePath();
g.rect(-80, -10, 110, 10);
g.fill();
g.strokeStyle = '#060202';
g.lineWidth = 6;
g.beginPath();
g.moveTo(-60, -40);
g.lineTo(60, -120);
g.stroke();
g.beginPath();
g.arc(64, -124, 10, 0, TAU);
g.fill();
g.restore();
finish(g, R);
},
galaxia(g, R) {
sky(g, [[0, '#05031a'], [0.5, '#170a35'], [1, '#07031a']]);
glow(g, 230, 180, 260, '120,110,255', 0.45);
glow(g, 500, 250, 240, '255,110,200', 0.35);
glow(g, 360, 215, 140, '255,220,160', 0.35);
stars(g, R, 320, BH);
g.save();
g.strokeStyle = 'rgba(200, 220, 255, 0.45)';
g.lineWidth = 1;
for (const pts of [[[60, 80], [110, 120], [160, 100], [200, 150]], [[540, 70], [600, 110], [650, 90], [620, 170]], [[520, 360], [580, 330], [640, 380]]]) {
g.beginPath();
pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
g.stroke();
for (const [x, y] of pts) sparkle(g, x, y, 5);
}
g.restore();
g.save();
g.translate(360, 215);
const gold = 'rgba(240, 200, 110, 0.85)';
g.strokeStyle = gold;
for (const [r, w] of [[190, 3], [172, 1.4], [132, 2]]) {
g.lineWidth = w;
g.beginPath();
g.arc(0, 0, r, 0, TAU);
g.stroke();
}
g.lineWidth = 1.2;
g.beginPath();
for (let i = 0; i < 72; i++) {
const a = (i * TAU) / 72;
const r0 = i % 6 ? 176 : 166;
g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
g.lineTo(Math.cos(a) * 188, Math.sin(a) * 188);
}
g.stroke();
g.rotate(0.3);
g.beginPath();
g.ellipse(0, 0, 190, 70, 0, 0, TAU);
g.stroke();
g.restore();
finish(g, R);
},
topografico(g, R) {
g.fillStyle = '#d8c091';
g.fillRect(0, 0, BW, BH);
for (let i = 0; i < 40; i++) glow(g, R() * BW, R() * BH, 40 + R() * 90, R() < 0.5 ? '160,120,60' : '255,240,200', 0.12);
g.save();
g.strokeStyle = 'rgba(110, 80, 40, 0.45)';
g.lineWidth = 1.2;
for (const [cx, cy, k] of [[160, 140, 7], [560, 300, 8], [600, 90, 5], [140, 360, 5]]) {
for (let i = 1; i <= k; i++) {
g.beginPath();
for (let a = 0; a <= TAU + 0.01; a += 0.15) {
const r = i * 14 * (1 + 0.18 * Math.sin(a * 3 + i) + 0.1 * Math.sin(a * 5 + cx));
const x = cx + Math.cos(a) * r * 1.3;
const y = cy + Math.sin(a) * r;
a ? g.lineTo(x, y) : g.moveTo(x, y);
}
g.stroke();
}
}
g.strokeStyle = 'rgba(50, 100, 150, 0.7)';
g.lineWidth = 5;
g.beginPath();
g.moveTo(0, 250);
g.bezierCurveTo(180, 200, 260, 330, 400, 290);
g.bezierCurveTo(520, 250, 600, 420, BW, 400);
g.stroke();
const arrow = (pts, col) => {
g.strokeStyle = col;
g.fillStyle = col;
g.lineWidth = 8;
g.lineCap = 'round';
g.beginPath();
g.moveTo(pts[0][0], pts[0][1]);
g.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
g.stroke();
const [ax, ay] = pts[2];
const ang = Math.atan2(ay - pts[1][1], ax - pts[1][0]);
g.beginPath();
g.moveTo(ax + Math.cos(ang) * 18, ay + Math.sin(ang) * 18);
g.lineTo(ax + Math.cos(ang + 2.4) * 18, ay + Math.sin(ang + 2.4) * 18);
g.lineTo(ax + Math.cos(ang - 2.4) * 18, ay + Math.sin(ang - 2.4) * 18);
g.closePath();
g.fill();
};
arrow([[60, 400], [140, 280], [250, 250]], 'rgba(170, 30, 40, 0.85)');
arrow([[660, 60], [600, 170], [480, 190]], 'rgba(30, 70, 150, 0.85)');
arrow([[680, 420], [560, 380], [470, 330]], 'rgba(30, 70, 150, 0.85)');
for (const [x, y, c] of [[110, 100, '#5a1a10'], [620, 240, '#122a55'], [300, 380, '#5a1a10']]) castle(g, x, y, 0.14, c, {});
g.translate(640, 380);
g.fillStyle = 'rgba(90, 60, 30, 0.8)';
for (let i = 0; i < 4; i++) {
g.rotate(Math.PI / 2);
g.beginPath();
g.moveTo(0, -46);
g.lineTo(8, 0);
g.lineTo(-8, 0);
g.closePath();
g.fill();
}
g.restore();
g.save();
const burn = g.createRadialGradient(BW / 2, BH / 2, BH * 0.4, BW / 2, BH / 2, BW * 0.6);
burn.addColorStop(0, 'rgba(60,30,10,0)');
burn.addColorStop(1, 'rgba(60,30,10,0.75)');
g.fillStyle = burn;
g.fillRect(0, 0, BW, BH);
g.restore();
finish(g, R, 0.3);
},
neon(g, R) {
g.fillStyle = '#0c0a14';
g.fillRect(0, 0, BW, BH);
for (let i = 0; i < 60; i++) glow(g, R() * BW, R() * BH, 30 + R() * 70, R() < 0.5 ? '40,34,60' : '0,0,0', 0.5);
g.save();
g.strokeStyle = 'rgba(0,0,0,0.5)';
g.lineWidth = 2;
g.beginPath();
for (let y = 0; y < BH; y += 60) {
g.moveTo(0, y);
g.lineTo(BW, y);
for (let x = (y / 60) % 2 ? 0 : 50; x < BW; x += 100) {
g.moveTo(x, y);
g.lineTo(x, y + 60);
}
}
g.stroke();
g.restore();
glow(g, 360, 215, 270, '170,70,255', 0.45, true);
g.save();
g.translate(360, 215);
g.globalCompositeOperation = 'lighter';
for (const [lw, a] of [[10, 0.12], [4, 0.35], [1.6, 1]]) {
g.lineWidth = lw;
g.strokeStyle = `rgba(255, 120, 255, ${a})`;
for (const r of [198, 170, 70]) {
g.beginPath();
g.arc(0, 0, r, 0, TAU);
g.stroke();
}
g.strokeStyle = `rgba(90, 230, 255, ${a})`;
g.beginPath();
for (let i = 0; i <= 3; i++) {
const a0 = -Math.PI / 2 + (i * TAU) / 3;
i ? g.lineTo(Math.cos(a0) * 162, Math.sin(a0) * 162) : g.moveTo(Math.cos(a0) * 162, Math.sin(a0) * 162);
}
for (let i = 0; i < 3; i++) {
const a0 = -Math.PI / 2 + (i * TAU) / 3;
g.moveTo(Math.cos(a0) * 162 + 22, Math.sin(a0) * 162);
g.arc(Math.cos(a0) * 162, Math.sin(a0) * 162, 22, 0, TAU);
}
g.moveTo(112, 0);
g.arc(0, 0, 112, 0, TAU);
g.stroke();
g.beginPath();
for (let i = 0; i < 12; i++) {
const a0 = (i * TAU) / 12;
g.moveTo(Math.cos(a0) * 70, Math.sin(a0) * 70);
g.lineTo(Math.cos(a0) * 162, Math.sin(a0) * 162);
}
g.stroke();
}
for (let i = 0; i < 12; i++) {
const a0 = (i * TAU) / 12;
g.fillStyle = i % 2 ? 'rgba(90, 230, 255, 0.95)' : 'rgba(255, 140, 255, 0.95)';
g.beginPath();
g.arc(Math.cos(a0) * 170, Math.sin(a0) * 170, 4.5, 0, TAU);
g.fill();
}
g.strokeStyle = 'rgba(255, 210, 255, 0.95)';
g.lineWidth = 2;
for (let i = 0; i < 24; i++) {
g.save();
g.rotate((i * TAU) / 24 + 0.13);
g.translate(0, -184);
g.beginPath();
const k = i % 5;
if (k === 0) {
g.moveTo(0, -7);
g.lineTo(0, 7);
g.moveTo(0, -7);
g.lineTo(5, -2);
} else if (k === 1) {
g.moveTo(-5, 7);
g.lineTo(0, -7);
g.lineTo(5, 7);
} else if (k === 2) {
g.moveTo(-4, -6);
g.lineTo(4, 0);
g.lineTo(-4, 6);
} else if (k === 3) {
g.moveTo(0, -7);
g.lineTo(0, 7);
g.moveTo(-5, -4);
g.lineTo(5, 4);
} else {
g.moveTo(-4, -7);
g.lineTo(-4, 7);
g.moveTo(-4, -2);
g.lineTo(4, -7);
g.moveTo(-4, 2);
g.lineTo(4, 7);
}
g.stroke();
g.restore();
}
g.restore();
glow(g, 360, 215, 80, '255,230,255', 0.5, true);
embers(g, R, 120, 0, BW, 0, BH, '220,140,255');
finish(g, R);
},
camuflaje(g, R) {
g.fillStyle = '#4a5a2c';
g.fillRect(0, 0, BW, BH);
for (const [col, n, s] of [['#6b6a3a', 26, 70], ['#2f3b1e', 30, 60], ['#1d2414', 22, 50], ['#7d7a48', 12, 40]]) {
g.fillStyle = col;
for (let i = 0; i < n; i++) {
const x = R() * BW;
const y = R() * BH;
g.beginPath();
for (let a = 0; a < TAU; a += 0.6) {
const r = s * (0.5 + R() * 0.6);
const px = x + Math.cos(a) * r;
const py = y + Math.sin(a) * r * 0.6;
a ? g.lineTo(px, py) : g.moveTo(px, py);
}
g.closePath();
g.fill();
}
}
glow(g, 360, 200, 220, '255,240,200', 0.18);
for (let row = 0; row < 3; row++) {
for (let x = -20 + (row % 2) * 30; x < BW + 40; x += 60) {
const y = BH - 20 - row * 26;
g.fillStyle = lg(g, 0, y - 14, 0, y + 14, [[0, '#c9b07a'], [1, '#7a6538']]);
g.beginPath();
g.ellipse(x, y, 32, 15, 0, 0, TAU);
g.fill();
g.strokeStyle = 'rgba(60, 45, 20, 0.6)';
g.lineWidth = 1.5;
g.stroke();
}
}
g.strokeStyle = '#2a2a2a';
g.lineWidth = 2;
for (const by of [330, 345]) {
g.beginPath();
for (let x = 0; x <= BW; x += 30) {
g.lineTo(x, by + Math.sin(x * 0.05) * 6);
g.moveTo(x - 5, by - 5);
g.lineTo(x + 5, by + 5);
g.moveTo(x + 5, by - 5);
g.lineTo(x - 5, by + 5);
g.moveTo(x, by + Math.sin(x * 0.05) * 6);
}
g.stroke();
}
finish(g, R, 0.5);
},
cerezo(g, R) {
sky(g, [[0, '#3a1530'], [0.5, '#c25476'], [1, '#f6c1c8']]);
sun(g, 360, 210, 72, '255,220,220', '255,120,140', ['#ff6a6a', '#d42c45']);
mountains(g, R, 360, [[150, 90, 200], [560, 120, 220]], '#7a2e4c', null, 0.15);
g.save();
g.translate(560, 380);
g.fillStyle = '#2a0f1c';
g.beginPath();
g.moveTo(-90, 0);
g.lineTo(-70, -40);
g.lineTo(70, -40);
g.lineTo(90, 0);
g.closePath();
g.fill();
for (let i = 0; i < 4; i++) {
const w = 64 - i * 12;
const y = -40 - i * 44;
g.fillRect(-w * 0.7, y - 30, w * 1.4, 30);
g.beginPath();
g.moveTo(-w - 18, y - 22);
g.quadraticCurveTo(-w * 0.6, y - 34, 0, y - 50);
g.quadraticCurveTo(w * 0.6, y - 34, w + 18, y - 22);
g.quadraticCurveTo(w, y - 30, 0, y - 36);
g.quadraticCurveTo(-w, y - 30, -w - 18, y - 22);
g.fill();
}
g.restore();
hills(g, R, 420, 40, '#3a1428');
const branch = (x0, y0, pts) => {
g.strokeStyle = '#2a1014';
g.lineCap = 'round';
let w = 14;
let [px, py] = [x0, y0];
for (const [x, y] of pts) {
g.lineWidth = w;
g.beginPath();
g.moveTo(px, py);
g.lineTo(x, y);
g.stroke();
for (let k = 0; k < 7; k++) {
g.fillStyle = R() < 0.5 ? 'rgba(255, 190, 215, 0.95)' : 'rgba(255, 228, 238, 0.9)';
g.beginPath();
g.arc(x + (R() - 0.5) * 50, y + (R() - 0.5) * 34, 5 + R() * 8, 0, TAU);
g.fill();
}
[px, py] = [x, y];
w *= 0.7;
}
};
branch(-10, 20, [[80, 50], [170, 40], [240, 80], [300, 70]]);
branch(-10, 120, [[60, 110], [120, 140]]);
g.fillStyle = 'rgba(255, 205, 225, 0.9)';
for (let i = 0; i < 60; i++) {
g.beginPath();
g.ellipse(R() * BW, R() * BH, 3, 1.6, R() * TAU, 0, TAU);
g.fill();
}
finish(g, R, 0.45);
},
oro_negro(g, R) {
g.fillStyle = '#050403';
g.fillRect(0, 0, BW, BH);
glow(g, 360, 230, 330, '255,190,80', 0.35);
rays(g, 360, 230, 20, 380, '255,210,120', 0.1, 0.5);
g.save();
g.strokeStyle = 'rgba(255, 210, 110, 0.25)';
g.lineWidth = 1;
for (let i = 0; i < 10; i++) {
g.beginPath();
g.arc(360, 230, 60 + i * 26, 0, TAU);
g.stroke();
}
g.restore();
const pile = (cx, base, w, h) => {
for (let i = 0; i < 220; i++) {
const t = R();
const x = cx + (R() - 0.5) * w * (1 - t * 0.85);
const y = base - t * h + R() * 8;
g.fillStyle = lg(g, x - 9, y - 4, x + 9, y + 4, [[0, '#fff3b8'], [0.5, '#e2a634'], [1, '#8a5a0c']]);
g.beginPath();
g.ellipse(x, y, 9, 4, (R() - 0.5) * 0.5, 0, TAU);
g.fill();
g.strokeStyle = 'rgba(80, 50, 0, 0.6)';
g.lineWidth = 0.8;
g.stroke();
}
};
pile(110, 470, 300, 140);
pile(610, 470, 300, 160);
pile(360, 480, 420, 70);
crown(g, 600, 300, 0.4);
for (let i = 0; i < 14; i++) sparkle(g, R() * BW, 280 + R() * 160, 6 + R() * 10);
goldTrim(g, 14, false);
finish(g, R, 0.45);
},
trinchera(g, R) {
sky(g, [[0, '#1a1712'], [0.6, '#4a3e2a'], [1, '#2a2116']]);
smoke(g, R, 150, 300, 200, 6, '60,52,40', 0.5);
smoke(g, R, 600, 290, 200, 6, '60,52,40', 0.5);
glow(g, 360, 120, 320, '255,240,200', 0.38);
glow(g, 360, 120, 40, '255,255,240', 0.9, true);
g.strokeStyle = 'rgba(255, 230, 180, 0.45)';
g.lineWidth = 2;
g.beginPath();
g.moveTo(360, 130);
g.quadraticCurveTo(330, 260, 250, 400);
g.stroke();
hills(g, R, 330, 30, '#2a2218');
g.strokeStyle = '#141008';
g.lineWidth = 3;
for (let x = 20; x < BW; x += 80) {
g.beginPath();
g.moveTo(x, 330);
g.lineTo(x + 6, 290);
g.stroke();
}
g.lineWidth = 1.4;
g.beginPath();
for (let x = 0; x < BW; x += 4) g.lineTo(x, 305 + Math.sin(x * 0.2) * 5 + Math.sin(x * 0.05) * 6);
g.stroke();
const soldier = (x, y, s, dir) => {
g.save();
g.translate(x, y);
g.scale(s * dir, s);
g.fillStyle = '#0d0a06';
g.strokeStyle = '#0d0a06';
g.beginPath();
g.ellipse(0, -30, 20, 5, 0, 0, TAU);
g.moveTo(-11, -30);
g.quadraticCurveTo(0, -48, 11, -30);
g.moveTo(-7, -30);
g.lineTo(-7, -16);
g.lineTo(7, -16);
g.lineTo(7, -30);
g.moveTo(-26, 30);
g.quadraticCurveTo(-24, -12, 0, -14);
g.quadraticCurveTo(24, -12, 26, 30);
g.closePath();
g.fill();
g.lineWidth = 3.4;
g.beginPath();
g.moveTo(-6, 18);
g.lineTo(48, -34);
g.stroke();
g.lineWidth = 1.6;
g.beginPath();
g.moveTo(48, -34);
g.lineTo(62, -48);
g.stroke();
g.restore();
};
for (const [x, s, d] of [[60, 1.45, 1], [190, 1.3, 1], [470, 1.3, -1], [600, 1.45, -1]]) soldier(x, 366, s, d);
for (let row = 0; row < 3; row++) {
for (let x = -20 + (row % 2) * 30; x < BW + 40; x += 60) {
const y = BH - 18 - row * 24;
g.fillStyle = lg(g, 0, y - 14, 0, y + 14, [[0, '#8a7650'], [1, '#3a3020']]);
g.beginPath();
g.ellipse(x, y, 32, 14, 0, 0, TAU);
g.fill();
g.strokeStyle = 'rgba(30, 22, 10, 0.6)';
g.lineWidth = 1.4;
g.stroke();
}
}
finish(g, R);
},
dragon(g, R) {
sky(g, [[0, '#120406'], [0.55, '#5a0e0a'], [1, '#c2410f']]);
smoke(g, R, 360, 300, 300, 8, '30,10,10', 0.55);
glow(g, 360, 250, 300, '255,120,40', 0.5);
castle(g, 380, 450, 0.95, '#120403', { lit: '#ff8a30', litRgb: '255,120,40', flag: '#7a0d0d' });
for (const [x, y] of [[270, 386], [490, 386], [380, 290], [320, 412], [450, 412]]) fire(g, R, x, y, 26);
g.save();
g.globalCompositeOperation = 'lighter';
g.fillStyle = lg(g, 452, 150, 400, 300, [[0, 'rgba(255,240,170,0.95)'], [0.5, 'rgba(255,140,40,0.75)'], [1, 'rgba(255,80,20,0)']]);
g.beginPath();
g.moveTo(446, 150);
g.quadraticCurveTo(470, 230, 392, 300);
g.quadraticCurveTo(452, 240, 462, 152);
g.closePath();
g.fill();
glow(g, 452, 156, 30, '255,220,140', 0.8, true);
g.restore();
dragon(g, 330, 170, 0.92, '#0b0203', 'rgba(255, 90, 40, 0.4)');
embers(g, R, 200, 0, BW, 60, 450);
finish(g, R);
},
caballeria(g, R) {
sky(g, [[0, '#3a2430'], [0.45, '#c26a3a'], [0.75, '#ffc46a'], [1, '#a35a2a']]);
sun(g, 360, 250, 54, '255,240,200', '255,170,80', ['#fff6d8', '#ffc260']);
mountains(g, R, 320, [[100, 60, 180], [620, 80, 200]], '#7a3a2a', null, 0.12);
hills(g, R, 360, 30, '#6a3020');
for (let i = 0; i < 12; i++) glow(g, R() * BW, 360 + R() * 70, 80 + R() * 60, '230,170,110', 0.35);
for (let i = 0; i < 9; i++) {
const x = 20 + i * 82 + (R() - 0.5) * 20;
const back = i % 2;
rider(g, x, back ? 400 : 446, back ? 0.85 : 1.15, back ? '#3a1a12' : '#160806', ['#b3202e', '#e9b955', '#1b4f9c'][i % 3], i);
}
hills(g, R, 460, 14, '#160806');
embers(g, R, 80, 0, BW, 300, 450, '255,220,160');
finish(g, R);
},
legion(g, R) {
sky(g, [[0, '#121822'], [0.6, '#3a4658'], [1, '#1a1f2a']]);
glow(g, 360, 150, 280, '255,230,180', 0.34);
rays(g, 360, 60, 10, 320, '255,240,200', 0.12, 0.35, 1.2);
const pats = [['#a3202e', '#e8dcc0'], ['#1b4f9c', '#e8dcc0'], ['#c9a227', '#3a1a10'], ['#2a6b3a', '#e8dcc0']];
const shield = (x, y, r, k) => {
const [a, b] = pats[k % pats.length];
g.save();
g.translate(x, y);
g.fillStyle = a;
g.beginPath();
g.arc(0, 0, r, 0, TAU);
g.fill();
g.fillStyle = b;
g.beginPath();
if (k % 3 === 0) {
g.rect(-r * 0.18, -r, r * 0.36, r * 2);
g.rect(-r, -r * 0.18, r * 2, r * 0.36);
} else if (k % 3 === 1) {
g.moveTo(0, 0);
g.arc(0, 0, r, 0, Math.PI / 2);
g.moveTo(0, 0);
g.arc(0, 0, r, Math.PI, Math.PI * 1.5);
} else {
g.arc(0, 0, r * 0.66, 0, TAU);
g.arc(0, 0, r * 0.4, 0, TAU, true);
}
g.fill();
g.strokeStyle = '#2a2a2a';
g.lineWidth = r * 0.1;
g.beginPath();
g.arc(0, 0, r * 0.96, 0, TAU);
g.stroke();
g.fillStyle = lg(g, -r * 0.2, -r * 0.2, r * 0.2, r * 0.2, [[0, '#e6e6e6'], [1, '#5a5a5a']]);
g.beginPath();
g.arc(0, 0, r * 0.2, 0, TAU);
g.fill();
g.fillStyle = 'rgba(255, 255, 255, 0.12)';
g.beginPath();
g.ellipse(-r * 0.3, -r * 0.35, r * 0.45, r * 0.25, -0.6, 0, TAU);
g.fill();
g.restore();
};
g.strokeStyle = '#1a1a1a';
for (const [row, y, r] of [[0, 300, 22], [1, 350, 30], [2, 412, 40]]) {
g.lineWidth = 2 + row;
g.beginPath();
for (let x = -10 + row * 12; x < BW + 40; x += r * 1.55) {
g.moveTo(x + r * 0.4, y - r * 0.4);
g.lineTo(x + r * 0.4 + (row - 1) * 6, y - r * 3.4);
}
g.stroke();
let k = row;
for (let x = -10 + row * 12; x < BW + 40; x += r * 1.55) shield(x, y, r, k++);
if (row < 2) fog(g, y + r * 0.6, 26, '40,48,62', 0.55);
}
finish(g, R, 0.6);
},
asedio(g, R) {
sky(g, [[0, '#1c2440'], [0.5, '#7a5a6a'], [0.8, '#f2b27a'], [1, '#c27a4a']]);
sun(g, 360, 300, 44, '255,236,200', '255,170,110', ['#fff4dc', '#ffc58a']);
g.strokeStyle = 'rgba(20, 16, 20, 0.6)';
g.lineWidth = 1.4;
g.beginPath();
for (let i = 0; i < 40; i++) {
const x = 80 + R() * 560;
const y = 40 + R() * 160;
g.moveTo(x, y);
g.lineTo(x + 18, y - 6);
}
g.stroke();
g.fillStyle = '#1a1214';
g.beginPath();
crenRect(g, 470, 260, 260, 190, 9);
crenRect(g, 560, 200, 60, 250, 8);
g.fill();
fire(g, R, 590, 198, 22);
g.fillStyle = '#120c0c';
g.beginPath();
g.moveTo(330, 440);
g.lineTo(350, 210);
g.lineTo(430, 210);
g.lineTo(450, 440);
g.closePath();
g.fill();
g.strokeStyle = 'rgba(120, 80, 60, 0.4)';
g.lineWidth = 1.5;
g.beginPath();
for (let y = 230; y < 440; y += 22) {
g.moveTo(340, y);
g.lineTo(440, y);
}
g.stroke();
g.fillStyle = '#120c0c';
g.beginPath();
crenRect(g, 346, 196, 88, 18, 6);
g.moveTo(430, 214);
g.lineTo(480, 262);
g.lineTo(474, 268);
g.lineTo(426, 224);
g.fill();
g.save();
g.translate(150, 440);
g.fillStyle = '#120c0c';
g.beginPath();
g.moveTo(-70, 0);
g.lineTo(0, -120);
g.lineTo(70, 0);
g.lineTo(56, 0);
g.lineTo(0, -100);
g.lineTo(-56, 0);
g.closePath();
g.rect(-90, -8, 180, 8);
g.fill();
g.strokeStyle = '#120c0c';
g.lineWidth = 7;
g.beginPath();
g.moveTo(-60, -40);
g.lineTo(110, -230);
g.stroke();
g.fillRect(-80, -62, 40, 36);
g.lineWidth = 1.5;
g.beginPath();
g.moveTo(110, -230);
g.lineTo(130, -190);
g.stroke();
g.restore();
army(g, R, 446, 0, 330, '#0a0606', { gap: 11, scale: 0.9, flags: ['#b3202e', '#e9b955'] });
finish(g, R);
},
corona_hierro(g, R) {
g.fillStyle = lg(g, 0, 0, 0, BH, [[0, '#14171c'], [0.5, '#262a32'], [1, '#08090c']]);
g.fillRect(0, 0, BW, BH);
for (let y = 0; y < BH; y += 90) {
for (let x = (y / 90) % 2 ? -60 : 0; x < BW; x += 120) {
g.fillStyle = lg(g, x, y, x + 120, y + 90, [[0, 'rgba(255,255,255,0.06)'], [1, 'rgba(0,0,0,0.25)']]);
g.fillRect(x + 2, y + 2, 116, 86);
g.fillStyle = 'rgba(160, 170, 185, 0.35)';
for (const [rx, ry] of [[10, 10], [110, 10], [10, 80], [110, 80]]) {
g.beginPath();
g.arc(x + rx, y + ry, 3, 0, TAU);
g.fill();
}
}
}
glow(g, 360, 300, 330, '255,70,30', 0.55);
rays(g, 360, 230, 32, 420, '255,120,70', 0.12, 0.5);
const axe = (ang) => {
g.save();
g.translate(360, 240);
g.rotate(ang);
g.fillStyle = lg(g, -5, 0, 5, 0, [[0, '#3a2412'], [0.5, '#7a5432'], [1, '#2a180a']]);
g.fillRect(-5, -200, 10, 400);
g.fillStyle = '#7a2a1a';
for (let i = 0; i < 6; i++) g.fillRect(-6, 120 + i * 12, 12, 5);
g.fillStyle = lg(g, -70, 0, 70, 0, [[0, '#59606c'], [0.3, '#d8dee8'], [0.5, '#8a929e'], [0.7, '#d8dee8'], [1, '#59606c']]);
g.beginPath();
g.moveTo(-8, -190);
g.quadraticCurveTo(-40, -200, -72, -236);
g.quadraticCurveTo(-90, -180, -72, -124);
g.quadraticCurveTo(-40, -160, -8, -150);
g.closePath();
g.moveTo(8, -190);
g.quadraticCurveTo(40, -200, 72, -236);
g.quadraticCurveTo(90, -180, 72, -124);
g.quadraticCurveTo(40, -160, 8, -150);
g.closePath();
g.fill();
g.strokeStyle = 'rgba(20, 20, 24, 0.7)';
g.lineWidth = 2;
g.stroke();
g.restore();
};
axe(-0.62);
axe(0.62);
glow(g, 360, 210, 120, '255,90,50', 0.45, true);
crown(g, 360, 226, 1.25, ['#d0d4dc', '#6a7080', '#22262e'], ['#ff3a30', '#ff7a30', '#ff3a30']);
embers(g, R, 200, 0, BW, 0, BH, '255,110,60');
finish(g, R, 0.5);
},
fenix(g, R) {
sky(g, [[0, '#1a0608'], [0.5, '#5a140a'], [1, '#2a0806']]);
glow(g, 360, 210, 340, '255,140,40', 0.55);
rays(g, 360, 210, 30, 420, '255,200,110', 0.14, 0.5);
g.save();
g.translate(360, 200);
g.globalCompositeOperation = 'lighter';
const feather = (ang, len, wid, a) => {
g.save();
g.rotate(ang);
g.fillStyle = lg(g, 0, 0, len, 0, [[0, `rgba(255,250,200,${a})`], [0.35, `rgba(255,170,40,${a})`], [1, 'rgba(220,40,10,0)']]);
g.beginPath();
g.moveTo(0, 0);
g.quadraticCurveTo(len * 0.5, -wid, len, -wid * 0.2);
g.quadraticCurveTo(len * 0.55, wid * 0.4, 0, 0);
g.fill();
g.restore();
};
for (const side of [-1, 1]) {
for (let i = 0; i < 11; i++) {
const ang = side > 0 ? -0.3 - i * 0.09 : Math.PI + 0.3 + i * 0.09;
feather(ang, 300 - i * 14, 34 - i, 0.85);
}
for (let i = 0; i < 8; i++) {
const ang = side > 0 ? -0.02 - i * 0.12 : Math.PI + 0.02 + i * 0.12;
feather(ang, 170 - i * 8, 26, 0.7);
}
}
for (let i = 0; i < 7; i++) feather(Math.PI / 2 + (i - 3) * 0.1, 200 + (3 - Math.abs(i - 3)) * 24, 20, 0.75);
g.restore();
g.save();
g.translate(360, 200);
g.fillStyle = lg(g, 0, -80, 0, 60, [[0, '#fffbe0'], [0.5, '#ffd060'], [1, '#ff7a20']]);
g.beginPath();
g.ellipse(0, 6, 18, 46, 0, 0, TAU);
g.moveTo(12, -40);
g.arc(0, -52, 14, 0, TAU);
g.moveTo(-8, -54);
g.lineTo(-30, -46);
g.lineTo(-10, -44);
g.closePath();
g.fill();
for (let i = 0; i < 3; i++) {
g.beginPath();
g.moveTo(4, -62);
g.quadraticCurveTo(14 + i * 6, -86 - i * 6, 26 + i * 10, -84 - i * 4);
g.quadraticCurveTo(14 + i * 4, -74, 8, -58);
g.fill();
}
g.fillStyle = '#5a0e04';
g.beginPath();
g.arc(-4, -55, 2.6, 0, TAU);
g.fill();
g.restore();
glow(g, 360, 190, 110, '255,250,220', 0.45, true);
army(g, R, 446, 0, BW, '#120403', { gap: 10, scale: 1, flags: ['#e9b955'] });
embers(g, R, 200, 0, BW, 0, BH);
finish(g, R);
},
lobo(g, R) {
sky(g, [[0, '#040814'], [0.6, '#122040'], [1, '#1a2c4a']]);
stars(g, R, 160, 300);
moon(g, 330, 170, 92, '220,235,255');
pines(g, R, 360, 0, BW, '#0d1830', 90, 150, 20);
fog(g, 350, 40, '150,180,230', 0.3);
g.fillStyle = '#05080f';
g.beginPath();
g.moveTo(400, BH);
g.lineTo(450, 356);
g.lineTo(520, 334);
g.lineTo(640, 330);
g.lineTo(700, 360);
g.lineTo(730, BH);
g.closePath();
g.fill();
g.save();
g.translate(570, 336);
g.scale(1.15, 1.15);
g.lineJoin = 'round';
g.beginPath();
const W = [[-30, 0], [-31, -36], [-36, -64], [-40, -92], [-48, -112], [-64, -138], [-76, -150], [-72, -156], [-60, -146], [-74, -166], [-68, -170], [-52, -160], [-40, -166], [-34, -170], [-26, -192], [-18, -168], [-12, -158], [-6, -132], [14, -106], [40, -90], [58, -68], [64, -40], [62, -16], [80, -14], [102, -22], [110, -14], [96, -4], [70, 0], [10, 0], [6, -26], [-6, -30], [-12, 0]];
W.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
g.closePath();
g.fill();
g.restore();
pines(g, R, 450, 0, 380, '#050a16', 140, 220, 26);
pennant(g, 110, 430, 160, 64, '#e8eef8', { pole: '#050a16' });
pennant(g, 180, 440, 120, 50, '#7a1a20', { pole: '#050a16', phase: 1.5 });
snow(g, R, 120, 0.6);
finish(g, R);
},
orden(g, R) {
g.fillStyle = lg(g, 0, 0, 0, BH, [[0, '#7a1020'], [1, '#3a0610']]);
g.fillRect(0, 0, BW / 2, BH);
g.fillStyle = lg(g, 0, 0, 0, BH, [[0, '#14306a'], [1, '#081638']]);
g.fillRect(BW / 2, 0, BW / 2, BH);
g.save();
g.fillStyle = 'rgba(240, 196, 90, 0.16)';
for (let y = 30; y < BH; y += 60) {
for (let x = 30 + ((y / 60) % 2) * 30; x < BW; x += 60) {
g.beginPath();
g.moveTo(x, y - 10);
g.lineTo(x + 7, y);
g.lineTo(x, y + 10);
g.lineTo(x - 7, y);
g.closePath();
g.fill();
}
}
g.restore();
folds(g, 10, 0.26);
glow(g, 360, 215, 260, '255,215,130', 0.32);
rays(g, 360, 215, 24, 360, '255,225,150', 0.14, 0.5);
sword(g, 268, 352, 300, 0.6, ['#f4f7fb', '#7d8794'], '#d9a234');
sword(g, 452, 352, 300, -0.6, ['#f4f7fb', '#7d8794'], '#d9a234');
g.save();
g.translate(360, 210);
g.fillStyle = lg(g, 0, -90, 0, 20, [[0, '#ff4a4a'], [1, '#8e0f1f']]);
g.beginPath();
g.moveTo(0, -78);
g.bezierCurveTo(30, -130, 90, -120, 110, -70);
g.bezierCurveTo(80, -100, 40, -96, 18, -70);
g.closePath();
g.fill();
g.fillStyle = lg(g, -46, 0, 46, 0, [[0, '#5a626e'], [0.35, '#e6ebf2'], [0.6, '#aab3bf'], [1, '#4a525e']]);
g.beginPath();
g.moveTo(-46, 64);
g.lineTo(-48, -40);
g.quadraticCurveTo(-46, -78, 0, -82);
g.quadraticCurveTo(46, -78, 48, -40);
g.lineTo(46, 64);
g.quadraticCurveTo(0, 74, -46, 64);
g.closePath();
g.fill();
g.strokeStyle = 'rgba(30, 34, 40, 0.8)';
g.lineWidth = 3;
g.stroke();
g.fillStyle = '#d9a234';
g.fillRect(-5, -80, 10, 144);
g.fillRect(-48, -12, 96, 9);
g.fillStyle = '#0a0c10';
g.fillRect(-40, -26, 32, 8);
g.fillRect(8, -26, 32, 8);
for (let i = 0; i < 4; i++) {
for (let j = 0; j < 3; j++) {
g.beginPath();
g.arc(-30 + j * 9, 16 + i * 10, 2.2, 0, TAU);
g.arc(12 + j * 9, 16 + i * 10, 2.2, 0, TAU);
g.fill();
}
}
g.restore();
wreath(g, 360, 215, 165, lg(g, 0, 60, 0, 380, [[0, '#fff2b8'], [0.5, '#e2a634'], [1, '#9a6614']]), '#a8741c');
for (const [x, ph, col] of [[60, 0, '#b3202e'], [660, 2, '#1b4f9c']]) {
g.strokeStyle = '#2a1a0a';
g.lineWidth = 5;
g.beginPath();
g.moveTo(x, BH);
g.lineTo(x, 30);
g.stroke();
pennant(g, x, 150, 0, 70, col, { phase: ph });
}
goldTrim(g, 16);
finish(g, R, 0.45);
},
};
const BANNER_SCENES = Object.keys(SCENES);
function paintBanner(g, id) {
const R = rng(hash(`est-${id}`));
g.save();
(SCENES[id] || SCENES.noche)(g, R);
g.restore();
}

return { BW, BH, BANNER_SCENES, paintBanner };
};
__arte['arte-progreso'] = function (__require) {
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ARTE_KINDS = [
'monedas', 'moneda',
'cofre-suministros', 'cofre-campana', 'cofre-comandante', 'cofre-temporada', 'cofre-cerrado-gris',
'marco', 'destello', 'cohete', 'ticket', 'corona', 'diana', 'laurel', 'espadas', 'equipo', 'carrito',
'trofeo', 'insignia', 'mapa', 'ciudad', 'martillo', 'calavera', 'pacto', 'ancla', 'escudo',
];
let GRIS = false;
const _colores = new Map();
function rgbOf(h) {
let s = h.slice(1);
if (s.length === 3) s = s.replace(/./g, '$&$&');
const n = parseInt(s, 16);
return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function col(h, a = 1) {
const key = `${h}|${a}|${GRIS}`;
let v = _colores.get(key);
if (v) return v;
let [r, g, b] = rgbOf(h);
if (GRIS) {
const y = 0.3 * r + 0.59 * g + 0.11 * b;
[r, g, b] = [y * 0.52 + 20, y * 0.54 + 23, y * 0.58 + 31];
}
v = a >= 1 ? `rgb(${r | 0}, ${g | 0}, ${b | 0})` : `rgba(${r | 0}, ${g | 0}, ${b | 0}, ${a})`;
_colores.set(key, v);
return v;
}
function mix(a, b, k) {
const x = rgbOf(a);
const y = rgbOf(b);
return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
}
function lin(ctx, x0, y0, x1, y1, stops) {
const g = ctx.createLinearGradient(x0, y0, x1, y1);
for (const [o, c, a = 1] of stops) g.addColorStop(o, col(c, a));
return g;
}
function rad(ctx, x0, y0, r0, x1, y1, r1, stops) {
const g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
for (const [o, c, a = 1] of stops) g.addColorStop(o, col(c, a));
return g;
}
const ORO = ['#fff3c4', '#ffd87a', '#d9982b', '#8a5d14'];
const PLATA = ['#ffffff', '#dde6f2', '#97a6bd', '#4a566d'];
const BRONCE = ['#ffdcae', '#e39d5a', '#a6622b', '#5a300f'];
const ACERO = ['#f2f7ff', '#bccbe3', '#6c81a8', '#27365a'];
const TINTA = '#1c1106';
const NOCHE = '#0a1022';
function metal(ctx, m, x0, y0, x1, y1) {
return lin(ctx, x0, y0, x1, y1, [[0, m[0]], [0.28, m[1]], [0.7, m[2]], [1, m[3]]]);
}
function rr(ctx, x, y, w, h, r) {
r = Math.min(r, w / 2, h / 2);
ctx.beginPath();
ctx.moveTo(x + r, y);
ctx.arcTo(x + w, y, x + w, y + h, r);
ctx.arcTo(x + w, y + h, x, y + h, r);
ctx.arcTo(x, y + h, x, y, r);
ctx.arcTo(x, y, x + w, y, r);
ctx.closePath();
}
function circle(ctx, x, y, r) {
ctx.beginPath();
ctx.arc(x, y, r, 0, TAU);
}
function oval(ctx, x, y, rx, ry) {
ctx.beginPath();
ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
}
function starPath(ctx, x, y, R, r = R * 0.47, n = 5, rot = -Math.PI / 2) {
ctx.beginPath();
for (let i = 0; i < n * 2; i++) {
const a = rot + (i * Math.PI) / n;
const d = i % 2 ? r : R;
if (i) ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
else ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
}
ctx.closePath();
}
function shieldPath(ctx, w, h, y = 0) {
ctx.beginPath();
ctx.moveTo(-w, y - h);
ctx.quadraticCurveTo(0, y - h * 1.18, w, y - h);
ctx.lineTo(w, y + h * 0.05);
ctx.quadraticCurveTo(w * 0.94, y + h * 0.72, 0, y + h);
ctx.quadraticCurveTo(-w * 0.94, y + h * 0.72, -w, y + h * 0.05);
ctx.closePath();
}
function ink(ctx, w = 2.6, c = TINTA) {
ctx.lineWidth = w;
ctx.lineJoin = 'round';
ctx.lineCap = 'round';
ctx.strokeStyle = col(c);
ctx.stroke();
}
function gloss(ctx, x0, y0, x1, y1, a = 0.55) {
ctx.save();
ctx.clip();
ctx.fillStyle = lin(ctx, 0, y0, 0, y1, [[0, '#ffffff', a], [1, '#ffffff', 0]]);
ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
ctx.restore();
}
function solid(ctx, fill, box, w = 2.6, c = TINTA, a = 0.5) {
ctx.fillStyle = fill;
ctx.fill();
if (box && a > 0) gloss(ctx, box[0], box[1], box[2], box[1] + (box[3] - box[1]) * 0.5, a);
if (w > 0) ink(ctx, w, c);
}
function tube(ctx, path, w, fill, o = 2.4, c = TINTA) {
ctx.lineCap = 'round';
ctx.lineJoin = 'round';
path();
ctx.lineWidth = w + o * 2;
ctx.strokeStyle = col(c);
ctx.stroke();
path();
ctx.lineWidth = w;
ctx.strokeStyle = fill;
ctx.stroke();
}
function shadow(ctx, y = 42, w = 36, h = 6) {
ctx.save();
ctx.translate(0, y);
ctx.scale(1, h / w);
ctx.fillStyle = rad(ctx, 0, 0, 0, 0, 0, w, [[0, '#000000', 0.45], [0.55, '#000000', 0.2], [1, '#000000', 0]]);
circle(ctx, 0, 0, w);
ctx.fill();
ctx.restore();
}
function halo(ctx, x, y, r, c, a) {
if (GRIS || a <= 0.01) return;
ctx.save();
ctx.globalCompositeOperation = 'lighter';
ctx.fillStyle = rad(ctx, x, y, 0, x, y, r, [[0, c, a], [0.45, c, a * 0.35], [1, c, 0]]);
ctx.fillRect(x - r, y - r, r * 2, r * 2);
ctx.restore();
}
function rays(ctx, x, y, r, c, a, rot, n = 12) {
if (GRIS || a <= 0.01) return;
ctx.save();
ctx.globalCompositeOperation = 'lighter';
ctx.fillStyle = rad(ctx, x, y, 0, x, y, r, [[0, c, a], [0.6, c, a * 0.4], [1, c, 0]]);
ctx.beginPath();
for (let i = 0; i < n; i++) {
const b = rot + (i * TAU) / n;
ctx.moveTo(x, y);
ctx.arc(x, y, r, b - 0.1, b + 0.1);
ctx.closePath();
}
ctx.fill();
ctx.restore();
}
function sparkle(ctx, x, y, r, a = 1) {
if (GRIS || a <= 0.03) return;
ctx.save();
ctx.globalAlpha *= a;
ctx.fillStyle = rad(ctx, x, y, 0, x, y, r * 1.3, [[0, '#fffbe8', 0.75], [1, '#ffe7a0', 0]]);
ctx.fillRect(x - r * 1.3, y - r * 1.3, r * 2.6, r * 2.6);
ctx.beginPath();
ctx.moveTo(x, y - r);
ctx.quadraticCurveTo(x + r * 0.13, y - r * 0.13, x + r, y);
ctx.quadraticCurveTo(x + r * 0.13, y + r * 0.13, x, y + r);
ctx.quadraticCurveTo(x - r * 0.13, y + r * 0.13, x - r, y);
ctx.quadraticCurveTo(x - r * 0.13, y - r * 0.13, x, y - r);
ctx.fillStyle = col('#ffffff');
ctx.fill();
ctx.restore();
}
const twinkle = (t, ph) => 0.55 + 0.45 * Math.sin(t * 3.3 + ph);
function embossStar(ctx, x, y, R, m = ORO, w = 1.6, c = TINTA) {
starPath(ctx, x + R * 0.08, y + R * 0.12, R);
ctx.fillStyle = col(m[3], 0.75);
ctx.fill();
starPath(ctx, x, y, R);
ctx.fillStyle = lin(ctx, x - R, y - R, x + R * 0.8, y + R, [[0, m[0]], [0.45, m[1]], [1, m[2]]]);
ctx.fill();
if (w > 0) ink(ctx, w, c);
ctx.save();
ctx.globalAlpha *= 0.45;
ctx.fillStyle = col('#ffffff');
for (let i = 0; i < 5; i++) {
const a = -Math.PI / 2 + (i * TAU) / 5;
const b = a - Math.PI / 5;
if (Math.cos(a - 0.6) < -0.2 && Math.sin(a) > 0.5) continue;
ctx.beginPath();
ctx.moveTo(x, y);
ctx.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
ctx.lineTo(x + Math.cos(b) * R * 0.47, y + Math.sin(b) * R * 0.47);
ctx.closePath();
ctx.fill();
}
ctx.restore();
}
function coinFace(ctx, x, y, r) {
circle(ctx, x + r * 0.13, y + r * 0.08, r);
ctx.fillStyle = lin(ctx, x, y - r, x, y + r, [[0, '#c4851f'], [1, '#6e480e']]);
ctx.fill();
ink(ctx, Math.max(1.2, r * 0.09));
circle(ctx, x, y, r);
ctx.fillStyle = metal(ctx, ORO, x - r, y - r, x + r, y + r);
ctx.fill();
ink(ctx, Math.max(1.2, r * 0.09));
circle(ctx, x, y, r * 0.76);
ctx.fillStyle = lin(ctx, x - r, y - r, x + r, y + r, [[0, '#d39324'], [0.55, '#f0bb4f'], [1, '#ffe6a0']]);
ctx.fill();
ctx.lineWidth = r * 0.07;
ctx.strokeStyle = col('#8a5d14', 0.75);
ctx.stroke();
embossStar(ctx, x, y + r * 0.02, r * 0.5, ORO, Math.max(0.8, r * 0.05), '#6b440b');
circle(ctx, x, y, r);
ctx.save();
ctx.clip();
ctx.globalAlpha *= 0.4;
ctx.fillStyle = col('#ffffff');
ctx.beginPath();
ctx.moveTo(x - r * 0.9, y - r * 0.1);
ctx.lineTo(x - r * 0.1, y - r * 0.9);
ctx.lineTo(x + r * 0.15, y - r * 0.75);
ctx.lineTo(x - r * 0.75, y + r * 0.15);
ctx.closePath();
ctx.fill();
ctx.restore();
}
function flatCoin(ctx, x, y, r) {
const ry = r * 0.42;
const th = r * 0.26;
const w = Math.max(1.1, r * 0.1);
ctx.beginPath();
ctx.moveTo(x - r, y);
ctx.lineTo(x - r, y + th);
ctx.ellipse(x, y + th, r, ry, 0, Math.PI, 0, true);
ctx.lineTo(x + r, y);
ctx.ellipse(x, y, r, ry, 0, 0, Math.PI, false);
ctx.closePath();
ctx.fillStyle = lin(ctx, x - r, 0, x + r, 0, [[0, '#f5c560'], [0.3, '#d9982b'], [1, '#6e470d']]);
ctx.fill();
ink(ctx, w);
ctx.save();
ctx.clip();
ctx.strokeStyle = col('#6b440b', 0.5);
ctx.lineWidth = r * 0.05;
ctx.beginPath();
for (let a = 0.25; a < Math.PI; a += 0.28) {
const px = x + Math.cos(a) * r;
const py = y + Math.sin(a) * ry;
ctx.moveTo(px, py);
ctx.lineTo(px, py + th);
}
ctx.stroke();
ctx.restore();
oval(ctx, x, y, r, ry);
ctx.fillStyle = lin(ctx, x - r, y - ry, x + r * 0.6, y + ry, [[0, '#fff3c4'], [0.4, '#ffd87a'], [1, '#c98a22']]);
ctx.fill();
ink(ctx, w);
ctx.save();
ctx.translate(x, y);
ctx.scale(1, 0.42);
circle(ctx, 0, 0, r * 0.74);
ctx.lineWidth = r * 0.08;
ctx.strokeStyle = col('#b07a1c', 0.7);
ctx.stroke();
starPath(ctx, 0, 0, r * 0.45);
ctx.fillStyle = col('#c78b25');
ctx.fill();
starPath(ctx, -r * 0.03, -r * 0.05, r * 0.4);
ctx.fillStyle = col('#ffeaa6');
ctx.fill();
ctx.restore();
}
function coinStack(ctx, x, y, r, n) {
for (let i = 0; i < n; i++) flatCoin(ctx, x + ((i * 7) % 3 - 1) * r * 0.05, y - i * r * 0.27, r);
}
function monedas(ctx, o) {
shadow(ctx, 40, 44, 8);
coinStack(ctx, 15, 30, 21, 6);
coinFace(ctx, -12, 2, 24);
coinStack(ctx, -20, 36, 17, 2);
flatCoin(ctx, 8, 38, 13);
sparkle(ctx, -27, -15, 7, twinkle(o.t, 0));
sparkle(ctx, 30, -6, 5, twinkle(o.t, 2.1));
}
function moneda(ctx, o) {
shadow(ctx, 44, 30, 5);
coinFace(ctx, -2, -2, 38);
sparkle(ctx, -24, -26, 7, twinkle(o.t, 0.4));
sparkle(ctx, 28, 20, 5, twinkle(o.t, 2.6));
}
const COFRES = {
'cofre-suministros': { cuerpo: ['#dd9f5e', '#9d5e2b', '#4e2a10'], tabla: '#3a1d08', metal: BRONCE, cierre: ORO, adorno: 'clavos' },
'cofre-campana': { cuerpo: ['#86c6ff', '#3374cc', '#14306a'], tabla: '#0c2252', metal: PLATA, cierre: ORO, tinta: NOCHE, adorno: 'alas', gema: ['#d6f2ff', '#3aa0ff', '#0c3a8c'] },
'cofre-comandante': { cuerpo: ['#cf9bff', '#7c37d6', '#33106c'], tabla: '#22084a', metal: ORO, cierre: ORO, adorno: 'corona', gema: ['#f3dcff', '#b46bff', '#4a1496'] },
'cofre-temporada': { cuerpo: ['#575d78', '#2a2e40', '#10121b'], tabla: '#06070c', metal: ORO, cierre: ORO, brasa: '#ff9d2e', adorno: 'llama', gema: ['#fff0c2', '#ff9d2e', '#a8400a'] },
'cofre-cerrado-gris': { cuerpo: ['#a0a6b1', '#646a75', '#30343c'], tabla: '#23262c', metal: PLATA, cierre: PLATA, candado: true },
};
function strap(ctx, m, x, y, w, h, rivets = true) {
rr(ctx, x, y, w, h, Math.min(w, h) * 0.3);
solid(ctx, metal(ctx, m, x, y, x + w, y + h), [x, y, x + w, y + h], 2, TINTA, 0.45);
if (!rivets) return;
const r = Math.min(w, h) * 0.16;
const pts = w > h ? [[x + r * 2.4, y + h / 2], [x + w - r * 2.4, y + h / 2]] : [[x + w / 2, y + r * 2.4], [x + w / 2, y + h - r * 2.4]];
for (const [px, py] of pts) {
circle(ctx, px, py, r);
ctx.fillStyle = rad(ctx, px - r * 0.4, py - r * 0.4, 0, px, py, r, [[0, m[0]], [1, m[3]]]);
ctx.fill();
}
}
function lidClosedPath(ctx) {
ctx.beginPath();
ctx.moveTo(-42, -6);
ctx.lineTo(-42, -18);
ctx.bezierCurveTo(-42, -40, 42, -40, 42, -18);
ctx.lineTo(42, -6);
ctx.closePath();
}
function lidOpenPath(ctx) {
ctx.beginPath();
ctx.moveTo(-42, -10);
ctx.lineTo(-37, -38);
ctx.quadraticCurveTo(0, -48, 37, -38);
ctx.lineTo(42, -10);
ctx.closePath();
}
function chestLid(ctx, pal, abierto) {
const [c0, c1, c2] = pal.cuerpo;
const tinta = pal.tinta || TINTA;
if (abierto) {
lidOpenPath(ctx);
ctx.fillStyle = lin(ctx, 0, -46, 0, -10, [[0, mix(c2, '#000000', 0.2)], [0.6, mix(c1, '#000000', 0.2)], [1, mix(c1, '#ffd87a', 0.35)]]);
ctx.fill();
ctx.save();
ctx.clip();
ctx.strokeStyle = col(pal.tabla, 0.6);
ctx.lineWidth = 1.5;
ctx.beginPath();
for (const y of [-35, -25]) {
ctx.moveTo(-44, y + 4);
ctx.quadraticCurveTo(0, y - 5, 44, y + 4);
}
ctx.stroke();
lidOpenPath(ctx);
ctx.lineWidth = 10;
ctx.strokeStyle = metal(ctx, pal.metal, -42, -46, 42, -10);
ctx.stroke();
ctx.restore();
lidOpenPath(ctx);
ink(ctx, 2.6, tinta);
return;
}
lidClosedPath(ctx);
ctx.fillStyle = lin(ctx, -42, -34, 30, -4, [[0, mix(c0, '#ffffff', 0.12)], [0.45, c1], [1, c2]]);
ctx.fill();
ctx.save();
ctx.clip();
ctx.strokeStyle = col(pal.tabla, 0.55);
ctx.lineWidth = 1.5;
ctx.beginPath();
for (const k of [0.4, 0.72]) {
ctx.moveTo(-42, -6 - 12 * k - 2);
ctx.bezierCurveTo(-42, -6 - 34 * k, 42, -6 - 34 * k, 42, -6 - 12 * k - 2);
}
ctx.stroke();
for (const x of [-33, 23]) {
ctx.fillStyle = metal(ctx, pal.metal, x, -40, x + 10, -6);
ctx.fillRect(x, -40, 10, 34);
ctx.strokeStyle = col(TINTA, 0.85);
ctx.lineWidth = 1.6;
ctx.strokeRect(x, -44, 10, 40);
}
ctx.restore();
lidClosedPath(ctx);
gloss(ctx, -42, -36, 42, -20, 0.38);
ink(ctx, 2.6, tinta);
ctx.save();
ctx.lineCap = 'round';
ctx.lineWidth = 2.2;
ctx.strokeStyle = col('#ffffff', 0.5);
ctx.beginPath();
ctx.moveTo(-36, -21);
ctx.bezierCurveTo(-34, -31, -20, -34.5, -6, -35.5);
ctx.stroke();
ctx.restore();
strap(ctx, pal.metal, -44, -12, 88, 8, false);
chestCrest(ctx, pal);
}
function gem(ctx, x, y, r, g, m) {
ctx.beginPath();
ctx.moveTo(x, y - r * 1.25);
ctx.lineTo(x + r, y);
ctx.lineTo(x, y + r * 1.25);
ctx.lineTo(x - r, y);
ctx.closePath();
if (m) {
ctx.lineJoin = 'round';
ctx.lineWidth = r * 0.9;
ctx.strokeStyle = col(TINTA);
ctx.stroke();
ctx.lineWidth = r * 0.5;
ctx.strokeStyle = metal(ctx, m, x - r, y - r, x + r, y + r);
ctx.stroke();
}
ctx.fillStyle = lin(ctx, x - r, y - r, x + r, y + r, [[0, g[0]], [0.45, g[1]], [1, g[2]]]);
ctx.fill();
ctx.beginPath();
ctx.moveTo(x, y - r * 1.25);
ctx.lineTo(x - r, y);
ctx.lineTo(x, y - r * 0.15);
ctx.closePath();
ctx.fillStyle = col('#ffffff', 0.45);
ctx.fill();
}
function chestCrest(ctx, pal) {
const a = pal.adorno;
if (!a) return;
if (a === 'clavos') {
for (const x of [-14, 0, 14]) {
circle(ctx, x, -29 + Math.abs(x) * 0.09, 2);
ctx.fillStyle = rad(ctx, x - 0.7, -29.7, 0, x, -29, 2, [[0, pal.metal[0]], [1, pal.metal[3]]]);
ctx.fill();
ink(ctx, 0.9);
}
return;
}
if (a === 'alas') {
for (const s of [-1, 1]) {
ctx.beginPath();
ctx.moveTo(s * 5, -30);
ctx.quadraticCurveTo(s * 15, -41, s * 29, -40);
ctx.quadraticCurveTo(s * 25, -36.5, s * 23, -35.5);
ctx.lineTo(s * 26, -33.5);
ctx.quadraticCurveTo(s * 21, -31, s * 19, -30.5);
ctx.lineTo(s * 21, -28);
ctx.quadraticCurveTo(s * 13, -24.5, s * 5, -25.5);
ctx.closePath();
solid(ctx, metal(ctx, PLATA, s * 5, -41, s * 29, -24), s > 0 ? [5, -41, 29, -24] : [-29, -41, -5, -24], 1.8, NOCHE, 0.4);
ctx.strokeStyle = col(PLATA[3], 0.7);
ctx.lineWidth = 1;
ctx.beginPath();
ctx.moveTo(s * 9, -30);
ctx.quadraticCurveTo(s * 15, -35, s * 22, -36);
ctx.moveTo(s * 9, -27.5);
ctx.quadraticCurveTo(s * 14, -30, s * 18.5, -31);
ctx.stroke();
}
circle(ctx, 0, -29, 7.6);
solid(ctx, metal(ctx, PLATA, -7.6, -36.6, 7.6, -21.4), [-7.6, -36.6, 7.6, -21.4], 1.8, NOCHE, 0.4);
circle(ctx, 0, -29, 5);
ctx.fillStyle = rad(ctx, -1.6, -30.8, 0, 0, -29, 5, [[0, pal.gema[0]], [0.45, pal.gema[1]], [1, pal.gema[2]]]);
ctx.fill();
ink(ctx, 1.1, NOCHE);
sparkle(ctx, -2, -31, 3.2, 0.9);
return;
}
if (a === 'corona') {
ctx.beginPath();
ctx.moveTo(-15, -31);
ctx.lineTo(-18, -44);
ctx.lineTo(-10, -38.5);
ctx.lineTo(-7, -47);
ctx.lineTo(-2.5, -40);
ctx.lineTo(0, -50);
ctx.lineTo(2.5, -40);
ctx.lineTo(7, -47);
ctx.lineTo(10, -38.5);
ctx.lineTo(18, -44);
ctx.lineTo(15, -31);
ctx.quadraticCurveTo(0, -34.5, -15, -31);
ctx.closePath();
solid(ctx, metal(ctx, ORO, -18, -50, 18, -31), [-18, -50, 18, -31], 2, TINTA, 0.45);
ctx.beginPath();
ctx.moveTo(-15.5, -33.5);
ctx.quadraticCurveTo(0, -37, 15.5, -33.5);
ctx.lineWidth = 1.2;
ctx.strokeStyle = col(ORO[3], 0.8);
ctx.stroke();
for (const [x, y] of [[-18, -44.5], [-7, -47.5], [0, -50.5], [7, -47.5], [18, -44.5]]) {
circle(ctx, x, y + 0.6, 1.9);
ctx.fillStyle = rad(ctx, x - 0.6, y, 0, x, y + 0.6, 1.9, [[0, '#ffffff'], [1, '#e9c9ff']]);
ctx.fill();
ink(ctx, 0.8);
}
gem(ctx, 0, -36.5, 2.6, pal.gema);
gem(ctx, -8.5, -34.6, 1.9, ['#ffd0d6', '#e2283f', '#7a0a1c']);
gem(ctx, 8.5, -34.6, 1.9, ['#ffd0d6', '#e2283f', '#7a0a1c']);
return;
}
if (a === 'llama') {
halo(ctx, 0, -38, 20, pal.brasa, 0.5);
ctx.beginPath();
ctx.moveTo(-9, -30.5);
ctx.bezierCurveTo(-15, -37, -8, -41, -7, -46);
ctx.bezierCurveTo(-3.5, -44, -2.5, -42, -1.5, -39.5);
ctx.bezierCurveTo(-1.5, -44, 1, -47.5, 4, -50);
ctx.bezierCurveTo(4, -45, 11, -42, 9.5, -35);
ctx.bezierCurveTo(9, -33, 8, -31.5, 6.5, -30.5);
ctx.closePath();
solid(ctx, lin(ctx, 0, -50, 0, -30, [[0, '#ffd36b'], [0.5, '#ff8a1e'], [1, '#d6400c']]), null, 1.8, TINTA, 0);
ctx.beginPath();
ctx.moveTo(-4, -31);
ctx.bezierCurveTo(-7.5, -35, -3, -37.5, -2, -41);
ctx.bezierCurveTo(1.5, -39, 5.5, -36.5, 3.5, -31);
ctx.closePath();
ctx.fillStyle = lin(ctx, 0, -41, 0, -31, [[0, '#fff6d6'], [1, '#ffc24a']]);
ctx.fill();
}
}
function chestBody(ctx, pal) {
const [c0, c1, c2] = pal.cuerpo;
const tinta = pal.tinta || TINTA;
rr(ctx, -42, -8, 84, 44, 4);
ctx.fillStyle = lin(ctx, -42, -8, 34, 40, [[0, c0], [0.5, c1], [1, c2]]);
ctx.fill();
ctx.save();
ctx.clip();
for (const y of [7, 21]) {
ctx.fillStyle = col(pal.tabla, 0.55);
ctx.fillRect(-42, y, 84, 1.6);
ctx.fillStyle = col('#ffffff', 0.14);
ctx.fillRect(-42, y + 1.6, 84, 1.4);
}
ctx.fillStyle = lin(ctx, 0, -8, 0, 6, [[0, '#000000', 0.38], [1, '#000000', 0]]);
ctx.fillRect(-42, -8, 84, 14);
ctx.restore();
rr(ctx, -42, -8, 84, 44, 4);
ink(ctx, 2.6, tinta);
strap(ctx, pal.metal, -33, -8, 10, 44);
strap(ctx, pal.metal, 23, -8, 10, 44);
strap(ctx, pal.metal, -44, 29, 88, 8, false);
for (const x of [-38, 38]) {
circle(ctx, x, 33, 1.8);
ctx.fillStyle = col(pal.metal[3]);
ctx.fill();
}
for (const x of [-28, 28]) {
if (pal.gema) gem(ctx, x, 11, 2.7, pal.gema, pal.metal);
else {
circle(ctx, x, 11, 1.6);
ctx.fillStyle = rad(ctx, x - 0.6, 10.4, 0, x, 11, 1.6, [[0, pal.metal[0]], [1, pal.metal[3]]]);
ctx.fill();
}
}
}
function chestFittings(ctx, pal) {
for (const s of [-1, 1]) {
const a0 = s > 0 ? -Math.PI / 2 : Math.PI / 2;
tube(ctx, () => {
ctx.beginPath();
ctx.arc(s * 42.5, 12, 4.6, a0, a0 + Math.PI);
}, 2.4, metal(ctx, pal.metal, s * 40, 6, s * 49, 18), 1.3);
}
for (const x of [-37, 27]) {
rr(ctx, x, 34, 10, 7, 2);
solid(ctx, metal(ctx, pal.metal, x, 34, x + 10, 41), [x, 34, x + 10, 41], 2, TINTA, 0.25);
}
}
function chestLock(ctx, pal, abierto) {
if (pal.candado) {
ctx.beginPath();
ctx.arc(0, -4, 7.5, Math.PI, 0);
ctx.lineWidth = 7;
ctx.strokeStyle = col(TINTA);
ctx.stroke();
ctx.lineWidth = 3.6;
ctx.strokeStyle = metal(ctx, PLATA, -8, -12, 8, -2);
ctx.stroke();
rr(ctx, -12, -4, 24, 20, 4);
solid(ctx, metal(ctx, PLATA, -12, -4, 12, 16), [-12, -4, 12, 16]);
circle(ctx, 0, 4, 2.6);
ctx.fillStyle = col(TINTA);
ctx.fill();
ctx.fillRect(-1.1, 4, 2.2, 6);
return;
}
const y = abierto ? 0 : -13;
ctx.beginPath();
ctx.moveTo(-12, y);
ctx.lineTo(12, y);
ctx.lineTo(12, y + 16);
ctx.quadraticCurveTo(12, y + 24, 0, y + 29);
ctx.quadraticCurveTo(-12, y + 24, -12, y + 16);
ctx.closePath();
solid(ctx, metal(ctx, pal.cierre, -12, y, 12, y + 29), [-12, y, 12, y + 29], 2.4, TINTA, 0.4);
embossStar(ctx, 0, y + 12, 8.5, ORO, 1.4);
circle(ctx, 0, y + 23.5, 1.5);
ctx.fillStyle = col(TINTA);
ctx.fill();
}
function chestTreasure(ctx, t) {
for (const [x, y, r] of [[-25, -12, 10], [-8, -13, 11], [10, -13, 11], [27, -12, 9], [-17, -18, 10], [18, -19, 10]]) flatCoin(ctx, x, y, r);
coinFace(ctx, 1, -24, 10);
ctx.save();
ctx.translate(-26, -21);
ctx.rotate(-0.3);
ctx.beginPath();
ctx.moveTo(0, -6);
ctx.lineTo(5, -1);
ctx.lineTo(0, 6);
ctx.lineTo(-5, -1);
ctx.closePath();
solid(ctx, lin(ctx, -5, -6, 5, 6, [[0, '#ff9aa6'], [0.5, '#e2283f'], [1, '#7a0a1c']]), [-5, -6, 5, 6], 1.4);
ctx.restore();
circle(ctx, 28, -21, 4.2);
solid(ctx, rad(ctx, 26.5, -22.5, 0, 28, -21, 4.2, [[0, '#d6f2ff'], [0.4, '#3aa0ff'], [1, '#0c3a8c']]), null, 1.4);
sparkle(ctx, -14, -30, 6, twinkle(t, 0.3));
sparkle(ctx, 20, -32, 5, twinkle(t, 1.9));
sparkle(ctx, 33, -16, 3.5, twinkle(t, 3.7));
}
function chestBeams(ctx, t, c) {
if (GRIS) return;
ctx.save();
ctx.globalCompositeOperation = 'lighter';
ctx.fillStyle = rad(ctx, 0, -10, 0, 0, -10, 46, [[0, '#fff6d6', 0.8], [0.45, c, 0.32], [1, c, 0]]);
ctx.beginPath();
for (let i = 0; i < 7; i++) {
const a = -Math.PI / 2 + (i - 3) * 0.3 + Math.sin(t * 0.9 + i * 1.7) * 0.04;
const w = i % 2 ? 0.07 : 0.11;
const len = 46 - Math.abs(i - 3) * 2;
ctx.moveTo(0, -10);
ctx.lineTo(Math.cos(a - w) * len, -10 + Math.sin(a - w) * len);
ctx.lineTo(Math.cos(a + w) * len, -10 + Math.sin(a + w) * len);
ctx.closePath();
}
ctx.fill();
ctx.restore();
}
function chest(ctx, o, pal) {
const { abierto, t } = o;
ctx.translate(0, 3);
ctx.scale(0.93, 0.93);
const alto = Math.max(0, o.alto || 0);
shadow(ctx, 39, 48 * (1 - Math.min(0.55, alto / 140)), 7);
if (alto) ctx.translate(0, -alto);
const tapa = abierto || GRIS ? 0 : clamp(+o.tapa || 0, 0, 1);
const luz = o.luz || '#ffd87a';
const levanta = () => {
ctx.translate(Math.sin(t * 27) * tapa * 1.5, -tapa * 13);
ctx.rotate(Math.sin(t * 31) * tapa * 0.05);
};
if (tapa) {
rr(ctx, -41, -24, 82, 18, 3);
ctx.fillStyle = lin(ctx, 0, -24, 0, -6, [[0, luz], [0.55, '#fff6d6'], [1, '#ffffff']]);
ctx.fill();
}
if (pal.brasa) {
halo(ctx, 0, 0, 56, pal.brasa, 0.5 + 0.12 * Math.sin(t * 2.4));
ctx.save();
ctx.beginPath();
ctx.rect(-60, -60, 120, 62);
ctx.clip();
rays(ctx, 0, 0, 54, '#ffb347', 0.3, t * 0.25, 10);
ctx.restore();
}
if (abierto) {
halo(ctx, 0, -14, 46, '#ffd87a', 0.55);
chestLid(ctx, pal, true);
chestBeams(ctx, t, pal.brasa || '#ffd87a');
rr(ctx, -40, -13, 80, 9, 3);
ctx.fillStyle = col('#170b03');
ctx.fill();
halo(ctx, 0, -10, 30, '#ffe7a0', 0.5);
chestTreasure(ctx, t);
} else if (tapa) {
ctx.save();
levanta();
chestLid(ctx, pal, false);
ctx.restore();
} else {
chestLid(ctx, pal, false);
}
chestFittings(ctx, pal);
chestBody(ctx, pal);
if (pal.brasa && !GRIS) {
ctx.save();
ctx.globalCompositeOperation = 'lighter';
const k = 0.75 + 0.25 * Math.sin(t * 2.4 + 1);
if (!abierto) {
ctx.beginPath();
ctx.moveTo(-39, -14);
ctx.bezierCurveTo(-39, -36, 39, -36, 39, -14);
ctx.lineWidth = 2.2;
ctx.strokeStyle = lin(ctx, -40, 0, 40, 0, [[0, '#ffb347', 0.9 * k], [0.5, '#ffb347', 0.25], [1, '#ffb347', 0.6 * k]]);
ctx.stroke();
}
halo(ctx, 0, abierto ? 12 : -1, 18, '#ffb347', 0.55 * k);
for (const y of [7.8, 21.8]) {
ctx.fillStyle = lin(ctx, -42, 0, 42, 0, [[0, '#ff9d2e', 0], [0.25, '#ffb347', 0.85 * k], [0.75, '#ffb347', 0.85 * k], [1, '#ff9d2e', 0]]);
ctx.fillRect(-22, y - 0.9, 44, 1.8);
}
ctx.restore();
}
if (tapa) {
ctx.save();
ctx.globalCompositeOperation = 'lighter';
ctx.globalAlpha = Math.min(1, tapa * 1.3);
ctx.fillStyle = lin(ctx, 0, -10, 0, -70, [[0, '#fff6d6', 0.9], [0.35, luz, 0.45], [1, luz, 0]]);
ctx.beginPath();
for (let i = 0; i < 6; i++) {
const x = -34 + i * 13.6 + Math.sin(t * 3 + i * 2.1) * 2;
const w = i % 2 ? 2.2 : 3.6;
ctx.moveTo(x - w, -9);
ctx.lineTo(x + w, -9);
ctx.lineTo(x + w * 2.6 + (x / 40) * 10, -66);
ctx.lineTo(x - w * 2.6 + (x / 40) * 10, -66);
ctx.closePath();
}
ctx.fill();
ctx.restore();
halo(ctx, 0, -12, 56, luz, 0.6 * tapa);
ctx.save();
levanta();
chestLock(ctx, pal, false);
ctx.restore();
} else chestLock(ctx, pal, abierto);
if (!abierto && !pal.candado) {
sparkle(ctx, -30, -26, 5.5, twinkle(t, 0.8));
sparkle(ctx, 36, -6, 4, twinkle(t, 2.9));
}
}
function leaf(ctx, x, y, ang, len, m, c = TINTA) {
ctx.save();
ctx.translate(x, y);
ctx.rotate(ang);
ctx.beginPath();
ctx.moveTo(0, 0);
ctx.quadraticCurveTo(len * 0.45, -len * 0.42, len, 0);
ctx.quadraticCurveTo(len * 0.45, len * 0.42, 0, 0);
ctx.fillStyle = lin(ctx, 0, -len * 0.3, 0, len * 0.3, [[0, m[0]], [0.45, m[1]], [1, m[3]]]);
ctx.fill();
ink(ctx, Math.max(0.9, len * 0.09), c);
ctx.beginPath();
ctx.moveTo(len * 0.12, 0);
ctx.lineTo(len * 0.8, 0);
ctx.lineWidth = len * 0.06;
ctx.strokeStyle = col(m[3], 0.8);
ctx.stroke();
ctx.restore();
}
function wreath(ctx, cy, r, n, len, m = ORO, a0 = 14, a1 = 150) {
for (const s of [-1, 1]) {
ctx.save();
ctx.translate(0, cy);
ctx.scale(s, 1);
ctx.beginPath();
ctx.arc(0, 0, r, Math.PI / 2 + (a0 * Math.PI) / 180, Math.PI / 2 + (a1 * Math.PI) / 180);
ctx.lineWidth = len * 0.32;
ctx.strokeStyle = col(TINTA);
ctx.stroke();
ctx.lineWidth = len * 0.14;
ctx.strokeStyle = col(m[2]);
ctx.stroke();
for (let i = 0; i < n; i++) {
const a = Math.PI / 2 + ((a0 + ((i + 0.6) * (a1 - a0)) / n) * Math.PI) / 180;
const x = Math.cos(a) * r;
const y = Math.sin(a) * r;
const tan = a + Math.PI / 2;
const l = len * (1 - (i / n) * 0.3);
leaf(ctx, x, y, tan + 0.62, l, m);
leaf(ctx, x, y, tan - 0.5, l * 0.92, m);
}
const af = Math.PI / 2 + (a1 * Math.PI) / 180;
leaf(ctx, Math.cos(af) * r, Math.sin(af) * r, af + Math.PI / 2, len * 0.75, m);
ctx.restore();
}
}
function ribbon(ctx, x, y, w, c = ['#ff8a7a', '#d9352b', '#7a1010']) {
for (const s of [-1, 1]) {
ctx.beginPath();
ctx.moveTo(x + s * w * 0.1, y);
ctx.lineTo(x + s * w * 0.55, y + w * 0.7);
ctx.lineTo(x + s * w * 0.38, y + w * 0.62);
ctx.lineTo(x + s * w * 0.32, y + w * 0.82);
ctx.lineTo(x - s * w * 0.06, y + w * 0.1);
ctx.closePath();
solid(ctx, lin(ctx, x - w, y, x + w, y + w, [[0, c[1]], [1, c[2]]]), null, 2);
}
for (const s of [-1, 1]) {
ctx.beginPath();
ctx.moveTo(x, y);
ctx.quadraticCurveTo(x + s * w * 0.55, y - w * 0.45, x + s * w * 0.6, y - w * 0.05);
ctx.quadraticCurveTo(x + s * w * 0.5, y + w * 0.3, x, y);
ctx.closePath();
solid(ctx, lin(ctx, x, y - w * 0.4, x, y + w * 0.3, [[0, c[0]], [0.5, c[1]], [1, c[2]]]), null, 2);
}
oval(ctx, x, y, w * 0.14, w * 0.16);
solid(ctx, col(c[1]), null, 1.8);
}
function laurel(ctx, o) {
shadow(ctx, 44, 30, 5);
wreath(ctx, -2, 34, 7, 15);
ribbon(ctx, 0, 33, 22);
sparkle(ctx, 0, -36, 6, twinkle(o.t, 1.2));
}
function marco(ctx, o) {
shadow(ctx, 45, 32, 5);
wreath(ctx, 2, 38, 6, 15, ORO, 20, 140);
circle(ctx, 0, -2, 33);
solid(ctx, metal(ctx, ORO, -33, -35, 33, 31), [-33, -35, 33, 31], 2.8, TINTA, 0.45);
circle(ctx, 0, -2, 27.5);
ctx.fillStyle = lin(ctx, -28, -30, 28, 26, [[0, '#8a5d14'], [0.5, '#d9982b'], [1, '#ffe7a6']]);
ctx.fill();
ink(ctx, 1.6);
circle(ctx, 0, -2, 24.5);
ctx.fillStyle = rad(ctx, -6, -12, 2, 0, -2, 26, [[0, '#33456e'], [1, '#0e1424']]);
ctx.fill();
ctx.save();
ctx.clip();
const sil = lin(ctx, -10, -18, 10, 22, [[0, '#4a6496'], [1, '#1c2946']]);
ctx.fillStyle = sil;
ctx.beginPath();
ctx.ellipse(0, 26, 22, 17, 0, Math.PI, 0);
ctx.closePath();
ctx.fill();
circle(ctx, 0, -4, 10);
ctx.fill();
ctx.beginPath();
ctx.ellipse(0, -8, 14, 9, 0, Math.PI, 0);
ctx.closePath();
ctx.fillStyle = lin(ctx, 0, -17, 0, -8, [[0, '#6d86b8'], [1, '#2c3d63']]);
ctx.fill();
ctx.fillRect(-16, -9, 32, 3);
ctx.restore();
circle(ctx, 0, -2, 24.5);
ink(ctx, 2);
for (const [x, y, c] of [[-30.5, -2, '#3aa0ff'], [30.5, -2, '#3aa0ff']]) {
oval(ctx, x, y, 3.4, 4.4);
solid(ctx, rad(ctx, x - 1, y - 1.6, 0, x, y, 4.4, [[0, '#ffffff'], [0.35, c], [1, '#0c2d6e']]), null, 1.4);
}
embossStar(ctx, 0, -38, 10, ORO, 2);
ctx.beginPath();
ctx.moveTo(-30, 24);
ctx.quadraticCurveTo(0, 33, 30, 24);
ctx.lineTo(32, 33);
ctx.quadraticCurveTo(0, 42, -32, 33);
ctx.closePath();
solid(ctx, lin(ctx, 0, 24, 0, 40, [[0, '#ff7a6a'], [0.5, '#d9352b'], [1, '#7a1010']]), [-32, 24, 32, 42], 2.2, TINTA, 0.35);
sparkle(ctx, 26, -28, 5, twinkle(o.t, 2.2));
}
function escudo(ctx, o) {
shadow(ctx, 44, 30, 5);
shieldPath(ctx, 34, 40, 0);
solid(ctx, metal(ctx, ORO, -34, -40, 34, 40), [-34, -46, 34, 40], 2.8, TINTA, 0.4);
ctx.save();
ctx.translate(0, -1);
ctx.scale(0.8, 0.8);
shieldPath(ctx, 34, 40, 0);
ctx.restore();
ctx.fillStyle = lin(ctx, -26, -32, 26, 32, [[0, '#6fb2ff'], [0.45, '#2f6fd0'], [1, '#13306b']]);
ctx.fill();
gloss(ctx, -30, -36, 30, -2, 0.35);
ink(ctx, 2, TINTA);
ctx.save();
ctx.clip();
ctx.rotate(-0.62);
ctx.fillStyle = col('#ffffff', 0.12);
ctx.fillRect(-60, -6, 120, 12);
ctx.restore();
embossStar(ctx, 0, 0, 15, ORO, 2);
for (const [x, y] of [[-27, -30], [27, -30], [-26, 6], [26, 6]]) {
circle(ctx, x, y, 2);
ctx.fillStyle = col('#8a5d14');
ctx.fill();
}
sparkle(ctx, -22, -24, 5, twinkle(o.t, 0.5));
}
function swooshPath(ctx, wMax, p0, p1, p2) {
const N = 26;
const L = [];
const R = [];
let nx = 0;
let ny = 0;
for (let i = 0; i <= N; i++) {
const u = i / N;
const x = (1 - u) ** 2 * p0[0] + 2 * (1 - u) * u * p1[0] + u * u * p2[0];
const y = (1 - u) ** 2 * p0[1] + 2 * (1 - u) * u * p1[1] + u * u * p2[1];
const dx = 2 * (1 - u) * (p1[0] - p0[0]) + 2 * u * (p2[0] - p1[0]);
const dy = 2 * (1 - u) * (p1[1] - p0[1]) + 2 * u * (p2[1] - p1[1]);
const d = Math.hypot(dx, dy) || 1;
nx = -dy / d;
ny = dx / d;
const w = (wMax / 2) * u ** 1.3;
L.push([x + nx * w, y + ny * w]);
R.push([x - nx * w, y - ny * w]);
}
ctx.beginPath();
ctx.moveTo(L[0][0], L[0][1]);
for (const [x, y] of L) ctx.lineTo(x, y);
const a = Math.atan2(ny, nx);
ctx.arc(p2[0], p2[1], wMax / 2, a, a - Math.PI, true);
for (let i = R.length - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
ctx.closePath();
}
function destello(ctx, o) {
const { t } = o;
halo(ctx, 6, -6, 50, '#a24dff', 0.45);
const a = [[-42, 36], [-30, -26], [30, -24]];
const b = [[-30, 40], [6, 6], [34, -2]];
swooshPath(ctx, 26, ...a);
solid(ctx, lin(ctx, -40, 30, 34, -26, [[0, '#5a1aa8', 0], [0.35, '#7b2cdc'], [0.75, '#b46bff'], [1, '#f1d6ff']]), null, 2.6, '#1c0838');
swooshPath(ctx, 12, [-36, 30], [-24, -18], [28, -22]);
ctx.fillStyle = lin(ctx, -36, 30, 30, -22, [[0, '#ffffff', 0], [0.6, '#f0c8ff', 0.7], [1, '#ffffff']]);
ctx.fill();
swooshPath(ctx, 16, ...b);
solid(ctx, lin(ctx, -30, 40, 34, -2, [[0, '#3b0f80', 0], [0.4, '#6d24c8'], [1, '#e2b4ff']]), null, 2.2, '#1c0838');
halo(ctx, 30, -24, 18, '#ffe9ff', 0.8);
sparkle(ctx, 30, -24, 13, 0.9 + 0.1 * Math.sin(t * 4));
sparkle(ctx, -14, -26, 7, twinkle(t, 0.7));
sparkle(ctx, 14, 22, 6, twinkle(t, 2.2));
sparkle(ctx, 38, 14, 4.5, twinkle(t, 4.1));
sparkle(ctx, -32, 4, 4, twinkle(t, 5.3));
for (const [x, y, r] of [[-4, -36, 1.6], [22, 34, 1.3], [-38, -12, 1.2], [40, -40, 1.4]]) {
circle(ctx, x, y, r);
ctx.fillStyle = col('#f4ddff', GRIS ? 0 : 0.9);
ctx.fill();
}
}
function cohete(ctx, o) {
const { t } = o;
shadow(ctx, 44, 24, 4);
ctx.save();
ctx.translate(-2, 4);
ctx.rotate(Math.PI / 4);
if (!GRIS) {
for (const [y, r, a] of [[52, 8, 0.35], [44, 10, 0.45]]) {
circle(ctx, Math.sin(t * 3 + y) * 1.5, y, r);
ctx.fillStyle = rad(ctx, 0, y, 0, 0, y, r, [[0, '#ffffff', a], [1, '#c9d4ea', 0]]);
ctx.fill();
}
}
const f = 1 + 0.07 * Math.sin(t * 22) + 0.04 * Math.sin(t * 37);
const flame = (w, l, stops) => {
ctx.beginPath();
ctx.moveTo(-w, 24);
ctx.quadraticCurveTo(-w, 24 + l * 0.55, 0, 24 + l * f);
ctx.quadraticCurveTo(w, 24 + l * 0.55, w, 24);
ctx.closePath();
ctx.fillStyle = lin(ctx, 0, 24, 0, 24 + l, stops);
ctx.fill();
};
flame(10, 26, [[0, '#ffd34d'], [0.6, '#ff7a1a'], [1, '#ff3d00', 0]]);
flame(6.5, 18, [[0, '#ffffff'], [0.5, '#ffe27a'], [1, '#ffb000', 0]]);
for (const s of [-1, 1]) {
ctx.beginPath();
ctx.moveTo(s * 11, 2);
ctx.quadraticCurveTo(s * 24, 10, s * 24, 26);
ctx.lineTo(s * 9, 18);
ctx.closePath();
solid(ctx, lin(ctx, -24, 0, 24, 0, [[0, '#ff6a5c'], [0.5, '#c81e22'], [1, '#5e070b']]), null, 2.4);
}
rr(ctx, -8, 18, 16, 8, 2);
solid(ctx, metal(ctx, ACERO, -8, 18, 8, 26), null, 2.2, NOCHE);
ctx.beginPath();
ctx.moveTo(0, -44);
ctx.quadraticCurveTo(15, -32, 14, -8);
ctx.lineTo(12, 20);
ctx.lineTo(-12, 20);
ctx.lineTo(-14, -8);
ctx.quadraticCurveTo(-15, -32, 0, -44);
ctx.closePath();
ctx.fillStyle = lin(ctx, -14, 0, 14, 0, [[0, '#ff8a78'], [0.3, '#ef3a2e'], [0.75, '#b5161c'], [1, '#5e070b']]);
ctx.fill();
ctx.save();
ctx.clip();
ctx.fillStyle = lin(ctx, -14, 0, 14, 0, [[0, '#ffffff'], [0.45, '#e3e9f4'], [1, '#7b88a3']]);
ctx.fillRect(-16, -46, 32, 16);
ctx.fillRect(-16, 8, 32, 5);
ctx.fillStyle = col('#ffffff', 0.4);
ctx.fillRect(-10, -40, 4, 56);
ctx.restore();
ink(ctx, 2.6);
ctx.beginPath();
ctx.moveTo(-14, -30);
ctx.lineTo(14, -30);
ctx.lineWidth = 1.4;
ctx.strokeStyle = col(TINTA, 0.7);
ctx.stroke();
circle(ctx, 0, -12, 8);
solid(ctx, metal(ctx, ORO, -8, -20, 8, -4), null, 2);
circle(ctx, 0, -12, 5.2);
ctx.fillStyle = rad(ctx, -2, -14.5, 0.5, 0, -12, 5.2, [[0, '#e6f6ff'], [0.35, '#59b5ff'], [1, '#123c8c']]);
ctx.fill();
ctx.restore();
sparkle(ctx, 26, -30, 5, twinkle(t, 1.1));
sparkle(ctx, -32, -18, 4, twinkle(t, 3.1));
}
function ticket(ctx, o) {
shadow(ctx, 40, 38, 6);
ctx.save();
ctx.rotate(-0.2);
const path = () => {
const r = 5;
ctx.beginPath();
ctx.moveTo(-42 + r, -24);
ctx.lineTo(42 - r, -24);
ctx.arcTo(42, -24, 42, -24 + r, r);
ctx.lineTo(42, -7);
ctx.arc(42, 0, 7, -Math.PI / 2, Math.PI / 2, true);
ctx.lineTo(42, 24 - r);
ctx.arcTo(42, 24, 42 - r, 24, r);
ctx.lineTo(-42 + r, 24);
ctx.arcTo(-42, 24, -42, 24 - r, r);
ctx.lineTo(-42, 7);
ctx.arc(-42, 0, 7, Math.PI / 2, -Math.PI / 2, true);
ctx.lineTo(-42, -24 + r);
ctx.arcTo(-42, -24, -42 + r, -24, r);
ctx.closePath();
};
ctx.save();
ctx.translate(1.6, 2.4);
path();
ctx.fillStyle = col('#7a500f');
ctx.fill();
ink(ctx, 2.6);
ctx.restore();
path();
solid(ctx, metal(ctx, ORO, -42, -24, 42, 24), [-42, -24, 42, 24], 2.6, TINTA, 0.45);
ctx.save();
ctx.setLineDash([3, 2.5]);
ctx.lineWidth = 1.4;
ctx.strokeStyle = col('#8a5d14', 0.85);
rr(ctx, -35, -18, 70, 36, 3);
ctx.stroke();
ctx.beginPath();
ctx.moveTo(-18, -22);
ctx.lineTo(-18, 22);
ctx.stroke();
ctx.restore();
ctx.fillStyle = col('#a8721a', 0.85);
for (const y of [-8, -1, 6]) ctx.fillRect(-31, y, 8, 2.6);
embossStar(ctx, 10, 0, 14, ['#fffbe8', '#fff0b8', '#e9b045', '#8a5d14'], 2);
ctx.restore();
sparkle(ctx, 30, -26, 6, twinkle(o.t, 0.9));
sparkle(ctx, -34, 22, 4, twinkle(o.t, 2.8));
}
function corona(ctx, o) {
shadow(ctx, 40, 38, 6);
oval(ctx, 0, -2, 30, 18);
ctx.fillStyle = lin(ctx, 0, -20, 0, 14, [[0, '#d9353b'], [1, '#5c0a14']]);
ctx.fill();
ink(ctx, 2.2);
const crown = () => {
ctx.beginPath();
ctx.moveTo(-34, 14);
ctx.lineTo(-42, -20);
ctx.lineTo(-19, -1);
ctx.lineTo(0, -30);
ctx.lineTo(19, -1);
ctx.lineTo(42, -20);
ctx.lineTo(34, 14);
ctx.closePath();
};
crown();
solid(ctx, metal(ctx, ORO, -40, -30, 30, 20), [-42, -30, 42, 14], 2.8, TINTA, 0.35);
ctx.beginPath();
ctx.moveTo(-36, 8);
ctx.quadraticCurveTo(0, 15, 36, 8);
ctx.lineTo(36, 22);
ctx.quadraticCurveTo(0, 30, -36, 22);
ctx.closePath();
solid(ctx, metal(ctx, ORO, -36, 6, 30, 30), [-36, 8, 36, 28], 2.8, TINTA, 0.5);
for (const [x, y, r] of [[-42, -21, 5], [0, -32, 6], [42, -21, 5]]) {
circle(ctx, x, y, r);
solid(ctx, rad(ctx, x - r * 0.4, y - r * 0.4, 0, x, y, r, [[0, '#ffffff'], [0.5, '#ffe9b0'], [1, '#c98a22']]), null, 2);
}
ctx.beginPath();
ctx.moveTo(0, -16);
ctx.lineTo(6, -7);
ctx.lineTo(0, 1);
ctx.lineTo(-6, -7);
ctx.closePath();
solid(ctx, lin(ctx, -6, -16, 6, 1, [[0, '#ffb3bd'], [0.5, '#e2283f'], [1, '#6e0817']]), null, 1.8);
oval(ctx, 0, 18, 7, 5.4);
solid(ctx, rad(ctx, -2, 16, 0, 0, 18, 7, [[0, '#ffc2ca'], [0.4, '#e2283f'], [1, '#6e0817']]), null, 1.8);
for (const x of [-21, 21]) {
circle(ctx, x, 16.5, 4);
solid(ctx, rad(ctx, x - 1.4, 15, 0, x, 16.5, 4, [[0, '#d6f2ff'], [0.4, '#3aa0ff'], [1, '#0c3a8c']]), null, 1.6);
}
sparkle(ctx, -24, -30, 6, twinkle(o.t, 0.2));
sparkle(ctx, 30, 2, 4, twinkle(o.t, 2.4));
}
function diana(ctx, o) {
shadow(ctx, 44, 34, 6);
const cx = -5;
const cy = 4;
circle(ctx, cx + 3, cy + 3, 37);
ctx.fillStyle = col('#5e0c12');
ctx.fill();
ink(ctx, 2.6);
const rings = [[37, '#ff6b5e', '#c41e25'], [29, '#ffffff', '#cfd6e4'], [21, '#ff6b5e', '#c41e25'], [13, '#ffffff', '#cfd6e4'], [6, '#ff6b5e', '#c41e25']];
for (const [r, c0, c1] of rings) {
circle(ctx, cx, cy, r);
ctx.fillStyle = rad(ctx, cx - r * 0.5, cy - r * 0.5, 0, cx, cy, r * 1.2, [[0, c0], [1, c1]]);
ctx.fill();
}
circle(ctx, cx, cy, 37);
gloss(ctx, cx - 37, cy - 37, cx + 37, cy, 0.3);
ink(ctx, 2.6);
const ang = Math.atan2(-34, 38);
const tip = [cx + 1, cy - 1];
const end = [tip[0] + Math.cos(ang) * 50, tip[1] + Math.sin(ang) * 50];
circle(ctx, tip[0], tip[1], 2.6);
ctx.fillStyle = col('#2a0508', 0.8);
ctx.fill();
tube(ctx, () => {
ctx.beginPath();
ctx.moveTo(tip[0], tip[1]);
ctx.lineTo(end[0], end[1]);
}, 4, lin(ctx, tip[0], tip[1] - 3, tip[0], tip[1] + 3, [[0, '#f0c27a'], [1, '#8a5520']]), 2);
ctx.save();
ctx.translate(end[0], end[1]);
ctx.rotate(ang);
for (const s of [-1, 1]) {
ctx.beginPath();
ctx.moveTo(-14, 0);
ctx.lineTo(-6, s * 9);
ctx.lineTo(3, s * 9);
ctx.lineTo(-3, 0);
ctx.closePath();
solid(ctx, lin(ctx, -14, 0, 3, s * 9, [[0, '#ffe08a'], [1, '#e9a21b']]), null, 2);
}
ctx.restore();
sparkle(ctx, -30, -26, 5, twinkle(o.t, 1.5));
}
function sword(ctx) {
ctx.beginPath();
ctx.moveTo(0, -49);
ctx.lineTo(6, -40);
ctx.lineTo(6, 12);
ctx.lineTo(-6, 12);
ctx.lineTo(-6, -40);
ctx.closePath();
ctx.fillStyle = lin(ctx, -6, 0, 6, 0, [[0, '#ffffff'], [0.48, '#cfdcf0'], [0.52, '#8193b3'], [1, '#56678a']]);
ctx.fill();
ink(ctx, 2.4, NOCHE);
ctx.beginPath();
ctx.moveTo(0, -42);
ctx.lineTo(0, 10);
ctx.lineWidth = 1;
ctx.strokeStyle = col('#ffffff', 0.7);
ctx.stroke();
rr(ctx, -16, 11, 32, 6, 3);
solid(ctx, metal(ctx, ORO, -16, 11, 16, 17), null, 2.2);
rr(ctx, -3.6, 17, 7.2, 17, 2);
solid(ctx, lin(ctx, -4, 0, 4, 0, [[0, '#d24a3a'], [1, '#5e0d0d']]), null, 2.2);
ctx.strokeStyle = col('#3a0606', 0.7);
ctx.lineWidth = 1.1;
ctx.beginPath();
for (const y of [21, 25, 29]) {
ctx.moveTo(-3.6, y);
ctx.lineTo(3.6, y + 2.4);
}
ctx.stroke();
circle(ctx, 0, 37, 4.6);
solid(ctx, rad(ctx, -1.6, 35.4, 0, 0, 37, 4.6, [[0, ORO[0]], [0.5, ORO[2]], [1, ORO[3]]]), null, 2.2);
}
function espadas(ctx, o) {
shadow(ctx, 44, 34, 6);
for (const a of [-0.74, 0.74]) {
ctx.save();
ctx.translate(0, -8);
ctx.rotate(a);
ctx.scale(0.9, 0.9);
ctx.translate(0, 16);
sword(ctx);
ctx.restore();
}
sparkle(ctx, -22, -30, 5.5, twinkle(o.t, 0.6));
sparkle(ctx, 24, -32, 4, twinkle(o.t, 2.7));
}
function person(ctx, x, y, s, m) {
ctx.beginPath();
ctx.moveTo(x - 21 * s, y);
ctx.bezierCurveTo(x - 21 * s, y - 22 * s, x - 12 * s, y - 25 * s, x, y - 25 * s);
ctx.bezierCurveTo(x + 12 * s, y - 25 * s, x + 21 * s, y - 22 * s, x + 21 * s, y);
ctx.closePath();
solid(ctx, lin(ctx, x - 20 * s, y - 25 * s, x + 18 * s, y, [[0, m[0]], [0.5, m[1]], [1, m[2]]]), [x - 21 * s, y - 25 * s, x + 21 * s, y], 2.4, NOCHE, 0.3);
circle(ctx, x, y - 37 * s, 11 * s);
solid(ctx, rad(ctx, x - 4 * s, y - 41 * s, 1, x, y - 37 * s, 12 * s, [[0, m[0]], [0.6, m[1]], [1, m[2]]]), null, 2.4, NOCHE);
}
function equipo(ctx, o) {
shadow(ctx, 42, 42, 6);
const atras = ['#6d8fd0', '#33508f', '#17264d'];
person(ctx, -19, 34, 0.82, atras);
person(ctx, 19, 34, 0.82, atras);
person(ctx, 0, 40, 1, ['#a9d3ff', '#3f86e8', '#183f8f']);
embossStar(ctx, 0, 27, 6, ORO, 1.4);
sparkle(ctx, 30, -26, 4.5, twinkle(o.t, 1.3));
}
function carrito(ctx, o) {
shadow(ctx, 44, 38, 5);
tube(ctx, () => {
ctx.beginPath();
ctx.moveTo(-44, -30);
ctx.lineTo(-36, -30);
ctx.lineTo(-24, 16);
ctx.lineTo(32, 16);
}, 4.4, lin(ctx, 0, -30, 0, 16, [[0, '#dfe7f2'], [1, '#6c7a94']]), 2.2, NOCHE);
rr(ctx, -48, -34, 12, 8, 3);
solid(ctx, lin(ctx, 0, -34, 0, -26, [[0, '#ff7a6a'], [1, '#a3141a']]), null, 2.2);
coinFace(ctx, -6, -22, 11);
rr(ctx, 8, -30, 20, 18, 2);
solid(ctx, lin(ctx, 8, -30, 28, -12, [[0, '#9fd0ff'], [1, '#2a5fb8']]), null, 2.2, NOCHE);
ctx.fillStyle = col('#ffd87a');
ctx.fillRect(16, -30, 4, 18);
ribbon(ctx, 18, -31, 12, ['#fff3c4', '#ffd87a', '#b5781c']);
ctx.beginPath();
ctx.moveTo(-32, -14);
ctx.lineTo(42, -14);
ctx.lineTo(34, 10);
ctx.lineTo(-25, 10);
ctx.closePath();
ctx.fillStyle = lin(ctx, -30, -14, 36, 10, [[0, '#7cc0ff'], [0.5, '#3374cc'], [1, '#14306a']]);
ctx.fill();
ctx.save();
ctx.clip();
ctx.strokeStyle = col('#0a1a40', 0.55);
ctx.lineWidth = 1.6;
ctx.beginPath();
for (let x = -24; x < 42; x += 10) {
ctx.moveTo(x, -14);
ctx.lineTo(x - 2, 10);
}
ctx.moveTo(-32, -2);
ctx.lineTo(42, -2);
ctx.stroke();
ctx.restore();
ink(ctx, 2.6, NOCHE);
rr(ctx, -34, -18, 78, 6, 3);
solid(ctx, metal(ctx, PLATA, -34, -18, 44, -12), null, 2.2, NOCHE);
for (const x of [-16, 26]) {
circle(ctx, x, 30, 7.5);
solid(ctx, rad(ctx, x - 2, 28, 0, x, 30, 7.5, [[0, '#4c5875'], [1, '#121a2e']]), null, 2.2, NOCHE);
circle(ctx, x, 30, 2.8);
ctx.fillStyle = metal(ctx, ORO, x - 3, 27, x + 3, 33);
ctx.fill();
}
ctx.beginPath();
ctx.moveTo(-20, 16);
ctx.lineTo(-16, 24);
ctx.moveTo(30, 16);
ctx.lineTo(26, 24);
ink(ctx, 3, NOCHE);
sparkle(ctx, 32, -36, 5, twinkle(o.t, 0.4));
}
function trofeo(ctx, o) {
shadow(ctx, 44, 30, 5);
for (const s of [-1, 1]) {
tube(ctx, () => {
ctx.beginPath();
ctx.moveTo(s * 24, -30);
ctx.bezierCurveTo(s * 44, -32, s * 42, -6, s * 14, -4);
}, 5, metal(ctx, ORO, -40, -32, 40, 0), 2.2);
}
ctx.beginPath();
ctx.moveTo(-28, -36);
ctx.lineTo(28, -36);
ctx.bezierCurveTo(28, -10, 14, 2, 5, 4);
ctx.lineTo(-5, 4);
ctx.bezierCurveTo(-14, 2, -28, -10, -28, -36);
ctx.closePath();
solid(ctx, metal(ctx, ORO, -28, -36, 28, 4), [-28, -36, 28, 4], 2.8, TINTA, 0.4);
oval(ctx, 0, -36, 28, 5.5);
solid(ctx, metal(ctx, ORO, -28, -42, 28, -30), null, 2.4);
oval(ctx, 0, -35.5, 23, 3.6);
ctx.fillStyle = lin(ctx, 0, -39, 0, -32, [[0, '#6e470d'], [1, '#c98a22']]);
ctx.fill();
embossStar(ctx, 0, -16, 10, ORO, 1.8);
rr(ctx, -5, 3, 10, 11, 2);
solid(ctx, metal(ctx, ORO, -5, 3, 5, 14), null, 2.2);
oval(ctx, 0, 7, 8, 3);
solid(ctx, metal(ctx, ORO, -8, 4, 8, 10), null, 1.8);
ctx.beginPath();
ctx.moveTo(-12, 14);
ctx.lineTo(12, 14);
ctx.lineTo(17, 22);
ctx.lineTo(-17, 22);
ctx.closePath();
solid(ctx, metal(ctx, ORO, -17, 14, 17, 22), null, 2.4);
rr(ctx, -24, 22, 48, 15, 3);
solid(ctx, lin(ctx, -24, 22, 20, 37, [[0, '#3b4a6e'], [1, '#121a30']]), [-24, 22, 24, 37], 2.6, NOCHE, 0.25);
rr(ctx, -11, 26.5, 22, 6, 1.5);
solid(ctx, metal(ctx, ORO, -11, 26.5, 11, 32.5), null, 1.4);
sparkle(ctx, -18, -28, 6, twinkle(o.t, 0.1));
sparkle(ctx, 22, -10, 4, twinkle(o.t, 2.3));
}
function mapa(ctx, o) {
shadow(ctx, 42, 42, 6);
const P = [
[[-42, -28], [-14, -34], [-14, 30], [-42, 36]],
[[-14, -34], [14, -28], [14, 36], [-14, 30]],
[[14, -28], [42, -34], [42, 30], [14, 36]],
];
const panel = (p) => {
ctx.beginPath();
p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
ctx.closePath();
};
P.forEach((p, i) => {
panel(p);
ctx.fillStyle = i === 1 ? lin(ctx, -14, 0, 14, 0, [[0, '#cdb47e'], [1, '#e8d3a2']]) : lin(ctx, p[0][0], -30, p[2][0], 30, [[0, '#fbefcf'], [1, '#e2c98f']]);
ctx.fill();
});
ctx.save();
ctx.beginPath();
for (const p of P) p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
ctx.clip();
ctx.fillStyle = col('#6fb4d6', 0.55);
ctx.beginPath();
ctx.ellipse(-30, 22, 20, 16, 0, 0, TAU);
ctx.ellipse(36, -22, 16, 14, 0, 0, TAU);
ctx.fill();
ctx.fillStyle = col('#7fae5a', 0.75);
ctx.beginPath();
ctx.ellipse(-24, -12, 14, 10, 0.4, 0, TAU);
ctx.ellipse(8, 14, 16, 9, -0.3, 0, TAU);
ctx.ellipse(26, 0, 10, 7, 0.2, 0, TAU);
ctx.fill();
ctx.setLineDash([4, 3]);
ctx.lineWidth = 2.4;
ctx.strokeStyle = col('#c8282e');
ctx.beginPath();
ctx.moveTo(-32, 18);
ctx.bezierCurveTo(-18, -14, 6, 30, 24, -10);
ctx.stroke();
ctx.setLineDash([]);
ctx.fillStyle = col('#5a3a10', 0.18);
panel(P[1]);
ctx.fill();
ctx.restore();
for (const p of P) {
panel(p);
ink(ctx, 2.4);
}
ctx.beginPath();
ctx.moveTo(19, -16);
ctx.lineTo(29, -6);
ctx.moveTo(29, -16);
ctx.lineTo(19, -6);
ctx.lineWidth = 6;
ctx.strokeStyle = col(TINTA);
ctx.stroke();
ctx.lineWidth = 3.4;
ctx.strokeStyle = col('#e23038');
ctx.stroke();
sparkle(ctx, 24, -11, 8, twinkle(o.t, 1.6) * 0.8);
}
function ciudad(ctx, o) {
shadow(ctx, 40, 46, 6);
const pared = (x, y, w, h) => {
rr(ctx, x, y, w, h, 1.5);
solid(ctx, lin(ctx, x, y, x + w, y + h, [[0, '#f4e7c6'], [0.55, '#cdb58a'], [1, '#8a7250']]), null, 2.4);
};
const tejado = (pts, c = ['#ff7a5c', '#c8382a', '#6e1610']) => {
ctx.beginPath();
pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
ctx.closePath();
solid(ctx, lin(ctx, pts[0][0], pts[1][1], pts[2][0], pts[0][1], [[0, c[0]], [0.5, c[1]], [1, c[2]]]), null, 2.4);
};
const ventanas = (list) => {
for (const [x, y, w, h] of list) {
rr(ctx, x, y, w, h, 1);
ctx.fillStyle = GRIS ? col('#3a3f4a') : lin(ctx, x, y, x, y + h, [[0, '#fff3b0'], [1, '#ffb43a']]);
ctx.fill();
ctx.lineWidth = 1;
ctx.strokeStyle = col(TINTA, 0.8);
ctx.stroke();
}
};
ctx.beginPath();
ctx.moveTo(-4, -34);
ctx.lineTo(-4, -48);
ink(ctx, 1.8);
ctx.beginPath();
ctx.moveTo(-4, -48);
ctx.lineTo(10, -44);
ctx.lineTo(-4, -40);
ctx.closePath();
solid(ctx, col('#e23038'), null, 1.4);
pared(-14, -20, 20, 56);
tejado([[-17, -20], [-4, -36], [9, -20]]);
ventanas([[-8, -12, 7, 9], [-8, 4, 7, 9]]);
ctx.beginPath();
ctx.arc(22, -2, 13, Math.PI, 0);
ctx.closePath();
solid(ctx, metal(ctx, ORO, 9, -15, 35, -2), [9, -15, 35, -2], 2.4, TINTA, 0.4);
pared(6, -2, 32, 38);
ventanas([[11, 6, 6, 8], [20, 6, 6, 8], [29, 6, 6, 8], [11, 20, 6, 8], [29, 20, 6, 8]]);
rr(ctx, 19, 21, 8, 15, 4);
ctx.fillStyle = col('#4a2c12');
ctx.fill();
pared(-40, 8, 28, 28);
tejado([[-44, 9], [-26, -8], [-8, 9]]);
ventanas([[-35, 15, 7, 8], [-22, 15, 7, 8]]);
rr(ctx, -31, 26, 8, 10, 3);
ctx.fillStyle = col('#4a2c12');
ctx.fill();
rr(ctx, -46, 35, 92, 6, 3);
solid(ctx, lin(ctx, 0, 35, 0, 41, [[0, '#8fb35e'], [1, '#3f5e22']]), null, 2.2);
sparkle(ctx, 34, -26, 4.5, twinkle(o.t, 2));
}
function martillo(ctx, o) {
shadow(ctx, 44, 30, 5);
ctx.save();
ctx.rotate(-0.62);
rr(ctx, -4.5, -14, 9, 60, 4);
solid(ctx, lin(ctx, -4.5, 0, 4.5, 0, [[0, '#f0b878'], [0.5, '#b06a30'], [1, '#5a2e10']]), null, 2.4);
rr(ctx, -5.5, 26, 11, 18, 3);
solid(ctx, lin(ctx, -5.5, 0, 5.5, 0, [[0, '#d24a3a'], [1, '#5e0d0d']]), null, 2.2);
ctx.strokeStyle = col('#3a0606', 0.7);
ctx.lineWidth = 1.2;
ctx.beginPath();
for (const y of [30, 35, 40]) {
ctx.moveTo(-5.5, y);
ctx.lineTo(5.5, y + 2.6);
}
ctx.stroke();
ctx.beginPath();
ctx.moveTo(-30, -26);
ctx.lineTo(16, -30);
ctx.lineTo(16, -8);
ctx.lineTo(-30, -12);
ctx.closePath();
solid(ctx, metal(ctx, ACERO, -30, -30, 16, -8), [-30, -30, 16, -8], 2.6, NOCHE, 0.45);
rr(ctx, 14, -34, 16, 30, 3);
solid(ctx, metal(ctx, ACERO, 14, -34, 30, -4), [14, -34, 30, -4], 2.6, NOCHE, 0.45);
rr(ctx, -6.5, -32, 13, 26, 2);
solid(ctx, metal(ctx, ORO, -6.5, -32, 6.5, -6), null, 2.2);
ctx.restore();
sparkle(ctx, 26, -34, 5.5, twinkle(o.t, 1));
}
function calavera(ctx, o) {
shadow(ctx, 44, 30, 5);
const shape = () => {
ctx.beginPath();
ctx.arc(0, -8, 31, 0, TAU);
rrSub(ctx, -17, 6, 34, 28, 8);
};
shape();
ctx.lineWidth = 5.6;
ctx.lineJoin = 'round';
ctx.strokeStyle = col(TINTA);
ctx.stroke();
shape();
ctx.fillStyle = rad(ctx, -12, -22, 2, 0, -4, 44, [[0, '#ffffff'], [0.45, '#efe8d6'], [1, '#a89a7c']]);
ctx.fill('nonzero');
ctx.fillStyle = col('#8c8068', 0.35);
oval(ctx, 0, 8, 22, 5);
ctx.fill();
for (const s of [-1, 1]) {
ctx.save();
ctx.translate(s * 12, -4);
ctx.rotate(s * -0.18);
oval(ctx, 0, 0, 9, 10);
ctx.fillStyle = rad(ctx, 0, 2, 1, 0, 0, 10, [[0, '#3a1e2a'], [1, '#120a14']]);
ctx.fill();
ink(ctx, 1.4);
ctx.restore();
}
ctx.beginPath();
ctx.moveTo(0, 6);
ctx.lineTo(4, 13);
ctx.lineTo(-4, 13);
ctx.closePath();
ctx.fillStyle = col('#24141c');
ctx.fill();
ctx.strokeStyle = col('#5a4a36');
ctx.lineWidth = 1.6;
ctx.beginPath();
ctx.moveTo(-13, 22);
ctx.lineTo(13, 22);
for (const x of [-9, -3, 3, 9]) {
ctx.moveTo(x, 17);
ctx.lineTo(x, 31);
}
ctx.stroke();
sparkle(ctx, -24, -32, 5, twinkle(o.t, 0.9));
}
function rrSub(ctx, x, y, w, h, r) {
ctx.moveTo(x + r, y);
ctx.arcTo(x + w, y, x + w, y + h, r);
ctx.arcTo(x + w, y + h, x, y + h, r);
ctx.arcTo(x, y + h, x, y, r);
ctx.arcTo(x, y, x + w, y, r);
ctx.closePath();
}
function pacto(ctx, o) {
shadow(ctx, 44, 34, 5);
rr(ctx, -27, -32, 54, 62, 3);
solid(ctx, lin(ctx, -27, -32, 27, 30, [[0, '#fff6dc'], [0.6, '#efd9a6'], [1, '#c9a868']]), null, 2.4);
ctx.fillStyle = col('#8a6a3a', 0.6);
for (const [y, w] of [[-20, 38], [-12, 32], [-4, 38], [4, 26], [12, 18]]) ctx.fillRect(-19, y, w, 2.6);
for (const y of [-34, 30]) {
rr(ctx, -31, y - 5, 62, 10, 5);
solid(ctx, lin(ctx, 0, y - 5, 0, y + 5, [[0, '#f3c78a'], [0.5, '#b06a30'], [1, '#5a2e10']]), null, 2.2);
for (const s of [-1, 1]) {
circle(ctx, s * 33, y, 4.6);
solid(ctx, rad(ctx, s * 33 - 1.6, y - 1.6, 0, s * 33, y, 4.6, [[0, ORO[0]], [0.5, ORO[2]], [1, ORO[3]]]), null, 2);
}
}
for (const s of [-1, 1]) {
ctx.beginPath();
ctx.moveTo(16 + s * 2, 18);
ctx.lineTo(16 + s * 9, 42);
ctx.lineTo(16 + s * 4.5, 39);
ctx.lineTo(16 + s * 1, 43);
ctx.lineTo(16 - s * 3, 20);
ctx.closePath();
solid(ctx, lin(ctx, 10, 18, 22, 42, [[0, '#3f86e8'], [1, '#14306a']]), null, 2);
}
ctx.beginPath();
for (let i = 0; i < 20; i++) {
const a = (i * TAU) / 20;
const r = i % 2 ? 11 : 12.4;
if (i) ctx.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r);
else ctx.moveTo(16 + r, 16);
}
ctx.closePath();
solid(ctx, rad(ctx, 12, 12, 1, 16, 16, 13, [[0, '#ff7a6a'], [0.6, '#c81e22'], [1, '#6e0a0e']]), null, 2.2);
circle(ctx, 16, 16, 7.5);
ctx.lineWidth = 1.4;
ctx.strokeStyle = col('#6e0a0e', 0.8);
ctx.stroke();
starPath(ctx, 16, 16.5, 5.4);
ctx.fillStyle = col('#ff9a8a');
ctx.fill();
sparkle(ctx, -26, -42, 4.5, twinkle(o.t, 2.5));
}
function ancla(ctx, o) {
shadow(ctx, 44, 30, 5);
const m = metal(ctx, ACERO, -30, -44, 30, 40);
tube(ctx, () => {
ctx.beginPath();
ctx.arc(0, 4, 30, 0.32, Math.PI - 0.32);
}, 7, m, 2.4, NOCHE);
for (const s of [-1, 1]) {
const a = s < 0 ? Math.PI - 0.32 : 0.32;
const x = Math.cos(a) * 30;
const y = 4 + Math.sin(a) * 30;
ctx.beginPath();
ctx.moveTo(x + s * 2, y - 14);
ctx.lineTo(x + s * 9, y + 3);
ctx.lineTo(x - s * 7, y + 4);
ctx.closePath();
solid(ctx, m, null, 2.4, NOCHE);
}
tube(ctx, () => {
ctx.beginPath();
ctx.moveTo(0, -27);
ctx.lineTo(0, 33);
}, 8, m, 2.4, NOCHE);
tube(ctx, () => {
ctx.beginPath();
ctx.moveTo(-19, -22);
ctx.lineTo(19, -22);
}, 6, m, 2.4, NOCHE);
for (const s of [-1, 1]) {
circle(ctx, s * 21, -22, 4.4);
solid(ctx, m, null, 2.2, NOCHE);
}
tube(ctx, () => {
circle(ctx, 0, -35, 7.5);
}, 4.6, metal(ctx, ORO, -8, -43, 8, -27), 2.2, TINTA);
circle(ctx, 0, 34, 5);
solid(ctx, metal(ctx, ORO, -5, 29, 5, 39), null, 2.2);
ctx.beginPath();
ctx.moveTo(-1.8, -24);
ctx.lineTo(-1.8, 26);
ctx.lineWidth = 1.6;
ctx.strokeStyle = col('#ffffff', 0.6);
ctx.stroke();
sparkle(ctx, 22, -36, 5, twinkle(o.t, 1.7));
}
function chevron(ctx, y, w = 22, h = 13, d = 7) {
ctx.beginPath();
ctx.moveTo(-w, y + h);
ctx.lineTo(0, y);
ctx.lineTo(w, y + h);
ctx.lineTo(w, y + h + d);
ctx.lineTo(0, y + d);
ctx.lineTo(-w, y + h + d);
ctx.closePath();
}
function rankBadge(ctx, i, color, t = 0) {
const luz = mix(color, '#ffffff', 0.6);
const sombra = mix(color, '#000000', 0.55);
const ins = [luz, mix(color, '#ffffff', 0.2), color, sombra];
const borde = i >= 6 ? ORO : i >= 4 ? PLATA : null;
if (i >= 9) {
halo(ctx, 0, 0, 52, i === 10 ? '#ffd87a' : color, 0.4);
if (i === 10) rays(ctx, 0, 0, 50, '#ffe7a0', 0.32, t * 0.2, 14);
wreath(ctx, 4, 38, 6, 14, ORO, 24, 140);
} else if (i >= 6) {
halo(ctx, 0, 0, 46, color, 0.22);
}
ctx.save();
const k = i >= 9 ? 0.8 : 1;
ctx.scale(k, k);
shieldPath(ctx, 30, 38, 2);
if (borde) {
solid(ctx, metal(ctx, borde, -30, -40, 30, 40), [-30, -42, 30, 40], 2.8, TINTA, 0.4);
ctx.save();
ctx.translate(0, 1.5);
ctx.scale(0.82, 0.84);
shieldPath(ctx, 30, 38, 2);
ctx.restore();
} else {
shieldPath(ctx, 30, 38, 2);
}
ctx.fillStyle = lin(ctx, -28, -36, 26, 40, [[0, mix('#26324f', color, 0.32)], [0.55, mix('#141c30', color, 0.18)], [1, mix('#0a0f1c', color, 0.08)]]);
ctx.fill();
gloss(ctx, -30, -40, 30, 0, 0.16);
if (borde) ink(ctx, 2, TINTA);
else {
ink(ctx, 3.4, NOCHE);
ctx.save();
ctx.translate(0, 1);
ctx.scale(0.88, 0.89);
shieldPath(ctx, 30, 38, 2);
ctx.restore();
ctx.setLineDash([3, 2.6]);
ctx.lineWidth = 1.6;
ctx.strokeStyle = col(luz, 0.75);
ctx.stroke();
ctx.setLineDash([]);
}
const fill = (x0, y0, x1, y1) => lin(ctx, x0, y0, x1, y1, [[0, ins[0]], [0.4, ins[1]], [1, ins[3]]]);
if (i <= 3) {
const n = Math.min(3, i + 1);
const step = 12;
const y0 = -6 - ((n - 1) * step) / 2 - (i === 3 ? 6 : 0);
for (let j = 0; j < n; j++) {
chevron(ctx, y0 + j * step);
solid(ctx, fill(-22, y0 + j * step, 22, y0 + j * step + 20), null, 2, NOCHE);
}
if (i === 3) {
ctx.beginPath();
ctx.moveTo(-20, y0 + 3 * step + 2);
ctx.quadraticCurveTo(0, y0 + 3 * step + 14, 20, y0 + 3 * step + 2);
ctx.lineTo(20, y0 + 3 * step + 8);
ctx.quadraticCurveTo(0, y0 + 3 * step + 20, -20, y0 + 3 * step + 8);
ctx.closePath();
solid(ctx, fill(-20, 0, 20, 30), null, 2, NOCHE);
}
} else if (i <= 5) {
const n = i - 3;
for (let j = 0; j < n; j++) {
const y = n === 1 ? -5 : -14 + j * 17;
rr(ctx, -18, y, 36, 11, 2.5);
solid(ctx, metal(ctx, [ins[0], ins[1], ins[2], ins[3]], -18, y, 18, y + 11), [-18, y, 18, y + 11], 2, NOCHE, 0.45);
}
} else {
const n = i - 5;
const rows = { 1: [[0, -2, 14]], 2: [[-11, -2, 10], [11, -2, 10]], 3: [[0, -15, 10], [-12, 5, 10], [12, 5, 10]], 4: [[-11, -13, 9], [11, -13, 9], [-11, 9, 9], [11, 9, 9]], 5: [[0, -17, 9], [-14, -2, 8.5], [14, -2, 8.5], [-8, 15, 8], [8, 15, 8]] }[n];
for (const [x, y, r] of rows) embossStar(ctx, x, y, r, ins, 1.8, NOCHE);
}
ctx.restore();
if (i === 10) {
ctx.save();
ctx.translate(0, -38);
ctx.scale(0.36, 0.36);
corona(ctx, { t });
ctx.restore();
}
if (i >= 6) sparkle(ctx, -20, -28, 4 + (i - 6), twinkle(t, i));
}
function insignia(ctx, o) {
shadow(ctx, 44, 30, 5);
rankBadge(ctx, 3, '#ffd87a', o.t);
}
const DIBUJOS = {
monedas,
moneda,
marco,
destello,
cohete,
ticket,
corona,
diana,
laurel,
espadas,
equipo,
carrito,
trofeo,
insignia,
mapa,
ciudad,
martillo,
calavera,
pacto,
ancla,
escudo,
};
for (const [k, pal] of Object.entries(COFRES)) DIBUJOS[k] = (ctx, o) => chest(ctx, o, pal);
const BRILLO = { destello: '#b46bff', 'cofre-campana': '#7cc0ff', 'cofre-comandante': '#c48cff', 'cofre-temporada': '#ff9d2e', cohete: '#ff8a5c', equipo: '#7cc0ff', ancla: '#7cc0ff' };
function drawReward(ctx, kind, cx, cy, size, opts = {}) {
const fn = DIBUJOS[kind];
if (!fn || !(size > 0)) return false;
const prev = GRIS;
GRIS = !!opts.gris || kind === 'cofre-cerrado-gris';
const o = { abierto: !!opts.abierto, brillo: GRIS ? 0 : clamp(+opts.brillo || 0, 0, 1), t: +opts.t || 0, tapa: +opts.tapa || 0, alto: +opts.alto || 0, luz: opts.luz };
ctx.save();
try {
ctx.translate(cx, cy);
ctx.scale(size / 100, size / 100);
if (o.brillo > 0) {
const c = o.luz || BRILLO[kind] || '#ffd87a';
rays(ctx, 0, 0, 50, c, 0.3 * o.brillo, o.t * 0.3, 12);
halo(ctx, 0, 0, 50, c, 0.55 * o.brillo);
}
fn(ctx, o);
} finally {
ctx.restore();
GRIS = prev;
}
return true;
}
const _imagenes = new Map();
function claveImagen(kind, size, dpr, opts) {
return [kind, size, dpr, opts.abierto ? 1 : 0, opts.gris ? 1 : 0, (+opts.brillo || 0).toFixed(2), (+opts.t || 0).toFixed(2)].join('|');
}
function rewardImageReady(kind, size, opts = {}) {
if (typeof document === 'undefined' || !DIBUJOS[kind] || !(size > 0)) return true;
const dpr = Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
return _imagenes.has(claveImagen(kind, size, dpr, opts));
}
function rewardImage(kind, size, opts = {}) {
if (typeof document === 'undefined' || !DIBUJOS[kind] || !(size > 0)) return '';
const dpr = Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
const key = claveImagen(kind, size, dpr, opts);
let url = _imagenes.get(key);
if (url) return url;
const c = document.createElement('canvas');
c.width = c.height = Math.ceil(size * dpr);
const ctx = c.getContext('2d');
ctx.scale(dpr, dpr);
drawReward(ctx, kind, size / 2, size / 2, size, opts);
url = c.toDataURL('image/png');
if (_imagenes.size > 400) _imagenes.delete(_imagenes.keys().next().value);
_imagenes.set(key, url);
return url;
}
function drawRankBadge(ctx, cx, cy, size, rankIndex, color = '#ffd87a') {
if (!(size > 0)) return;
const i = clamp(Math.round(+rankIndex || 0), 0, 10);
const c = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(color) ? color : '#ffd87a';
const prev = GRIS;
GRIS = false;
ctx.save();
try {
ctx.translate(cx, cy);
ctx.scale(size / 100, size / 100);
rankBadge(ctx, i, c);
} finally {
ctx.restore();
GRIS = prev;
}
}
function rand(seed) {
let s = seed >>> 0 || 1;
return () => {
s = (s * 1664525 + 1013904223) >>> 0;
return s / 4294967296;
};
}
const SILUETA = '#070a14';
const _capas = new Map();
function scaleOf(ctx) {
const m = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
const k = m ? Math.hypot(m.a, m.b) : 1;
return Number.isFinite(k) && k > 0 ? Math.min(4, k) : 1;
}
function layer(ctx, name, W, H, paint) {
if (typeof document === 'undefined') {
paint(ctx, W, H);
return;
}
const k = scaleOf(ctx);
const key = `${name}|${W}|${H}|${k}`;
let c = _capas.get(key);
if (!c) {
c = document.createElement('canvas');
c.width = Math.max(1, Math.ceil(W * k));
c.height = Math.max(1, Math.ceil(H * k));
const g = c.getContext('2d');
g.scale(k, k);
paint(g, W, H);
if (_capas.size >= 8) _capas.delete(_capas.keys().next().value);
_capas.set(key, c);
}
ctx.drawImage(c, 0, 0, W, H);
}
function geo(W, H) {
const s = H / 220;
return { s, hy: H * 0.78, L: Math.min(W * 0.36, 430 * s) };
}
function paintSky(ctx, W, H) {
const { s, hy } = geo(W, H);
ctx.fillStyle = lin(ctx, 0, 0, 0, H, [[0, '#0b1020'], [0.42, '#111a2e'], [0.66, '#231f33'], [0.8, '#4a2c2c'], [1, '#160f14']]);
ctx.fillRect(0, 0, W, H);
const R = Math.max(W * 0.55, 300 * s);
ctx.save();
ctx.translate(W / 2, hy);
ctx.scale(1, 0.3);
ctx.fillStyle = rad(ctx, 0, 0, 0, 0, 0, R, [[0, '#ffb35c', 0.6], [0.22, '#ff8a3d', 0.32], [0.55, '#b4462a', 0.12], [1, '#b4462a', 0]]);
ctx.fillRect(-R, -R, R * 2, R * 2);
ctx.restore();
const rnd = rand(7);
ctx.fillStyle = col('#dfe8ff', 0.5);
for (let i = 0; i < Math.round(W / 22); i++) {
const x = rnd() * W;
const y = rnd() * H * 0.45;
const r = (0.4 + rnd() * 0.7) * Math.max(0.7, s);
ctx.globalAlpha = 0.25 + rnd() * 0.5;
ctx.fillRect(x, y, r, r);
}
ctx.globalAlpha = 1;
const rim = (a) => lin(ctx, 0, 0, W, 0, [[0, '#ffb35c', 0], [0.3, '#ffc070', a * 0.6], [0.5, '#ffd08a', a], [0.7, '#ffc070', a * 0.6], [1, '#ffb35c', 0]]);
const hills = [
[3, hy - 9 * s, 10 * s, '#1d1a2a', 0.55],
[9, hy + 1 * s, 5 * s, lin(ctx, 0, hy - 4 * s, 0, H, [[0, '#211922'], [0.45, '#15111c'], [1, '#0b0a12']]), 0],
];
for (const [seed, y0, amp, fill, a] of hills) {
const r = rand(seed);
const ph = [r() * TAU, r() * TAU];
const yAt = (x) => y0 - amp * (0.5 + 0.5 * Math.sin(x / (90 * s) + ph[0]) * Math.sin(x / (37 * s) + ph[1]));
ctx.beginPath();
ctx.moveTo(0, H);
for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, yAt(x));
ctx.lineTo(W, H);
ctx.closePath();
ctx.fillStyle = typeof fill === 'string' ? col(fill) : fill;
ctx.fill();
if (!a) continue;
ctx.beginPath();
for (let x = 0; x <= W + 8; x += 8) (x ? ctx.lineTo(x, yAt(x)) : ctx.moveTo(x, yAt(x)));
ctx.strokeStyle = rim(a);
ctx.lineWidth = 1.1 * s;
ctx.stroke();
}
}
function sandbag(ctx, x, y, w, h) {
rr(ctx, x - w / 2, y - h, w, h, h * 0.45);
ctx.fillStyle = col(SILUETA);
ctx.fill();
ctx.beginPath();
ctx.moveTo(x - w * 0.38, y - h + 0.6);
ctx.quadraticCurveTo(x, y - h - h * 0.12, x + w * 0.38, y - h + 0.6);
ctx.strokeStyle = col('#ff9d5c', 0.32);
ctx.lineWidth = Math.max(0.8, h * 0.13);
ctx.stroke();
}
function wire(ctx, x0, x1, gy, s, rnd) {
ctx.strokeStyle = col(SILUETA);
ctx.lineCap = 'round';
const posts = [x0, (x0 + x1) / 2, x1];
ctx.lineWidth = 2.4 * s;
ctx.beginPath();
for (const x of posts) {
const h = (24 + rnd() * 8) * s;
ctx.moveTo(x - 7 * s, gy(x));
ctx.lineTo(x + 6 * s, gy(x) - h);
ctx.moveTo(x + 7 * s, gy(x));
ctx.lineTo(x - 6 * s, gy(x) - h);
}
ctx.stroke();
ctx.lineWidth = 0.9 * s;
for (const k of [0.45, 0.75]) {
ctx.beginPath();
for (let i = 0; i < posts.length - 1; i++) {
const a = posts[i];
const b = posts[i + 1];
const ya = gy(a) - 26 * s * k;
const yb = gy(b) - 26 * s * k;
ctx.moveTo(a, ya);
ctx.quadraticCurveTo((a + b) / 2, (ya + yb) / 2 + 6 * s, b, yb);
for (let u = 0.15; u < 1; u += 0.2) {
const x = a + (b - a) * u;
const y = ya + (yb - ya) * u + 6 * s * 2 * u * (1 - u);
ctx.moveTo(x - 2 * s, y - 2 * s);
ctx.lineTo(x + 2 * s, y + 2 * s);
}
}
ctx.stroke();
}
}
function paintSide(ctx, W, H, left) {
const { s, hy, L } = geo(W, H);
const rnd = rand(left ? 11 : 23);
ctx.save();
if (!left) {
ctx.translate(W, 0);
ctx.scale(-1, 1);
}
const top = hy - (left ? 22 : 14) * s;
const gy = (x) => {
const u = clamp(x / (L * 1.25), 0, 1);
const e = u * u * (3 - 2 * u);
return top + (H * 0.97 - top) * e + Math.sin(x / (23 * s)) * 1.6 * s;
};
ctx.beginPath();
ctx.moveTo(0, H);
for (let x = 0; x <= L * 1.3; x += 4) ctx.lineTo(x, gy(x));
ctx.lineTo(L * 1.3, H);
ctx.closePath();
ctx.fillStyle = col(SILUETA);
ctx.fill();
ctx.beginPath();
for (let x = 0; x <= L * 1.1; x += 4) (x ? ctx.lineTo(x, gy(x)) : ctx.moveTo(x, gy(x)));
ctx.strokeStyle = lin(ctx, 0, 0, L * 1.1, 0, [[0, '#ff9d5c', 0.28], [1, '#ff9d5c', 0]]);
ctx.lineWidth = 1.2 * s;
ctx.stroke();
const bw = 21 * s;
const bh = 8.5 * s;
const x0 = L * (left ? 0.3 : 0.1);
const x1 = L * (left ? 0.74 : 0.62);
for (const u of left ? [0.46, 0.6] : [0.31]) {
const x = L * u;
const y = gy(x) - 2 * s - bh * 2.64;
ctx.fillStyle = col(SILUETA);
ctx.beginPath();
ctx.ellipse(x, y, 7 * s, 6 * s, 0, Math.PI, 0);
ctx.closePath();
ctx.ellipse(x, y, 10.5 * s, 1.8 * s, 0, 0, TAU);
ctx.fill();
ctx.beginPath();
ctx.ellipse(x, y, 7 * s, 6 * s, 0, Math.PI * 1.4, Math.PI * 1.92);
ctx.strokeStyle = col('#ff9d5c', 0.4);
ctx.lineWidth = 1 * s;
ctx.stroke();
ctx.beginPath();
ctx.moveTo(x + 6 * s, y + 8 * s);
ctx.lineTo(x + 17 * s, y - 15 * s);
ctx.strokeStyle = col(SILUETA);
ctx.lineWidth = 1.8 * s;
ctx.stroke();
}
for (let row = 0; row < 3; row++) {
for (let x = x0 + (row % 2) * bw * 0.5 + row * bw * 0.4; x < x1 - row * bw * 0.4; x += bw * 0.92) {
sandbag(ctx, x, gy(x) + 2 * s - row * bh * 0.82, bw * (0.9 + rnd() * 0.15), bh);
}
}
wire(ctx, L * 0.82, L * 1.12, gy, s, rnd);
if (left) {
const px = L * 0.16;
ctx.fillStyle = col(SILUETA);
ctx.fillRect(px - 1.6 * s, gy(px) - 118 * s, 3.2 * s, 120 * s);
circle(ctx, px, gy(px) - 119 * s, 3 * s);
ctx.fill();
ctx.fillStyle = col('#ff9d5c', 0.3);
ctx.fillRect(px - 1.6 * s, gy(px) - 116 * s, 0.9 * s, 112 * s);
} else {
const tx = L * 0.2;
ctx.strokeStyle = col(SILUETA);
ctx.lineCap = 'round';
ctx.lineWidth = 6 * s;
ctx.beginPath();
ctx.moveTo(tx, gy(tx) + 2 * s);
ctx.lineTo(tx + 3 * s, gy(tx) - 64 * s);
ctx.stroke();
ctx.lineWidth = 3 * s;
ctx.beginPath();
ctx.moveTo(tx + 1.5 * s, gy(tx) - 34 * s);
ctx.lineTo(tx + 20 * s, gy(tx) - 54 * s);
ctx.moveTo(tx + 2.5 * s, gy(tx) - 50 * s);
ctx.lineTo(tx - 13 * s, gy(tx) - 68 * s);
ctx.moveTo(tx + 3 * s, gy(tx) - 62 * s);
ctx.lineTo(tx + 8 * s, gy(tx) - 78 * s);
ctx.stroke();
ctx.lineWidth = 2.4 * s;
ctx.beginPath();
for (const [u, h, a] of [[0.68, 20, 0.2], [0.74, 15, -0.15]]) {
const x = L * u;
ctx.moveTo(x, gy(x));
ctx.lineTo(x + Math.sin(a) * h * s, gy(x) - h * s);
}
ctx.stroke();
}
ctx.restore();
}
function paintFront(ctx, W, H) {
const { s } = geo(W, H);
paintSide(ctx, W, H, true);
paintSide(ctx, W, H, false);
const r = rand(5);
ctx.beginPath();
ctx.moveTo(0, H);
for (let x = 0; x <= W + 10; x += 10) ctx.lineTo(x, H * 0.965 - (0.5 + 0.5 * Math.sin(x / (40 * s) + r() * 0.3)) * 3 * s);
ctx.lineTo(W, H);
ctx.closePath();
ctx.fillStyle = col(SILUETA);
ctx.fill();
ctx.fillStyle = lin(ctx, 0, 0, 0, H * 0.5, [[0, '#0e1424', 0.55], [1, '#0e1424', 0]]);
ctx.fillRect(0, 0, W, H * 0.5);
ctx.fillStyle = lin(ctx, 0, H * 0.9, 0, H, [[0, '#0e1424', 0], [1, '#0e1424', 0.9]]);
ctx.fillRect(0, H * 0.9, W, H * 0.1);
}
function smoke(ctx, W, H, t) {
const { s, hy } = geo(W, H);
const rnd = rand(31);
for (let i = 0; i < 7; i++) {
const r = (50 + rnd() * 60) * s;
const span = W + r * 4;
const x = ((rnd() * span + t * (5 + rnd() * 7) * s) % span) - r * 2;
const y = hy - (8 + rnd() * 50) * s;
const a = 0.07 + rnd() * 0.07;
ctx.save();
ctx.translate(x, y);
ctx.scale(2.2, 1);
ctx.fillStyle = rad(ctx, 0, 0, 0, 0, 0, r, [[0, '#b9a5a3', a], [0.6, '#8a7a82', a * 0.45], [1, '#8a7a82', 0]]);
ctx.fillRect(-r, -r, r * 2, r * 2);
ctx.restore();
}
ctx.fillStyle = col('#ffc27a');
for (let i = 0; i < 9; i++) {
const x = (rnd() * W + Math.sin(t * 0.7 + i) * 6 * s) % W;
const rise = (t * (4 + rnd() * 5) * s + rnd() * 90 * s) % (90 * s);
ctx.globalAlpha = 0.5 * (1 - rise / (90 * s));
ctx.fillRect(x, hy - rise, 1.4 * s, 1.4 * s);
}
ctx.globalAlpha = 1;
}
function flag(ctx, W, H, t) {
const { s, hy, L } = geo(W, H);
const px = L * 0.16;
const top = hy - 22 * s;
const u = clamp(px / (L * 1.25), 0, 1);
const gy = top + (H * 0.97 - top) * u * u * (3 - 2 * u) + Math.sin(px / (23 * s)) * 1.6 * s;
const y = gy - 116 * s;
const fw = 38 * s;
const fh = 22 * s;
const wave = (k) => Math.sin(k * 5 - t * 4) * 2.6 * s * k;
ctx.beginPath();
ctx.moveTo(px, y);
for (let k = 0.1; k <= 1.001; k += 0.1) ctx.lineTo(px + fw * k, y + wave(k) + k * 2 * s);
for (let k = 1; k >= -0.001; k -= 0.1) ctx.lineTo(px + fw * k, y + fh + wave(k) + k * 2 * s);
ctx.closePath();
ctx.fillStyle = lin(ctx, px, y, px + fw, y + fh, [[0, '#3a1418'], [1, '#14080c']]);
ctx.fill();
ctx.strokeStyle = col('#ff9d5c', 0.28);
ctx.lineWidth = 0.9 * s;
ctx.stroke();
}
function drawTrincheraBackdrop(ctx, W, H, t = 0) {
if (!(W > 0 && H > 0)) return;
const prev = GRIS;
GRIS = false;
try {
layer(ctx, 'cielo', W, H, paintSky);
smoke(ctx, W, H, +t || 0);
layer(ctx, 'frente', W, H, paintFront);
flag(ctx, W, H, +t || 0);
} finally {
GRIS = prev;
}
}

return { ARTE_KINDS, drawReward, rewardImageReady, rewardImage, drawRankBadge, drawTrincheraBackdrop };
};
__arte['arte-rangos'] = function (__require) {
const RANK_TILE = 208;
const RANK_SPRITE = "data:image/webp;base64,UklGRlQWAgBXRUJQVlA4WAoAAAAQAAAAfwYAzwAAQUxQSLYrAQARfyUgSVEWEZFtm22ePbO98ezx7PHmmb2NPY/nbTZvNnu8ebN5s22zzSgQ2kYSJCUp/qh3rl/PICImgG/FseJYcY1znOPcH/mdUL+ErkBH/jG6FNdtr8WzxhbPtUY8LRg96dW0R0RoT1QnAfu6L+NnSfJb4jiYDw8yH+s9K9OcBpvPmZwjLtFRSAHmw4BKIH4K6cpNY8OxNYDewLoyvFRzH2ZFH6pb27THLAaMDcSfjx0aeK2NV8Dk4We/fOmvPn1i8TNvZBz3FMjK7SXnYJtL3dSNdyOO0pmOBNsMerWg+vjLapulDmjzs1UdOhvE23hMKgEilXdvvttWuSrmBptA9iRgxbcA8sIP+6nWgwnah81PfKcAjm9CxXfZl8eb92bGMfldxM8W8W5bTn7HOc5xjnOc49x5i6+3bbtlW2m2rbcx1lxrrgoWLgoRRYKIRjSIJqiEkCgh1iYXsYgXehmiibWJscAClSiJIiJBERFRirXmmmuO0VtrP3KUc4wxx31/bGdE/yfA27Ztu5tk25Y0LZRaEUVERBFREUVEfEFFDhQVXw4UOZADReRAFBFrLdRSS6GUthTaNKRp2jRNRkYy3sc+xj72lx+ZtHig8nlbI/o/Ad6ubdfkJNu2Obu6k04TQiCEAFFEREAREV9QkQPlQEVEPRAVDw4ODkSRAxFRDkREERFBREQIhBCSTjrV9TKr5uuP7JckTVK53+9tj+j/BHj8/39/0f//9tiRmZkxs9aQo6QcU5KkJEl6SpKSJCVJIokZMzNjZmbGzMyYmRnb43G//5HUM8/v6/Q9+B3ebhH9nwD3/2s5m2tysP+Tk7P/05Kz/4dCPtfgbM7JMWf4P0lzhfwcgxfavTkFZyiAzzH+L7Q5msPwuYLX9cjL7+xct8Bj4HMADgbqXrdz79blBQY+N+BgXc+8t+eFhZxxzBkKT2+ZN4fgrLjt7aWMzyl4z8qOOcI1b63NzVl4O+YC3Fuw9r1T14dun/9w3TyPI/Nxhva+5/eduTF49Ytty/KMI/txsMLqD6+MjF7794YSA58rvHRz4GnG5xA7Qvl5O+NzB856jp9Z580ByE09FVA343OVeV7m48iVVr/33WA1tToZPbf7sSIHMh0Hy/f97b+/DlWlkRM3/rul12McGY+D+rafGYo0ksqv761o58AcgLOlF5w9wOcMnD1y09Hd1XMK7JT+R92MZz+75TN3aR3mKl53PuNxxtv7Xzt5O0i1JYIS90699nCRA5mNA/nelw9fq0TSEpFOK1cPberiADIcz6H7pS//mkiNJaPk6Pc7lrVxIPt5HwTa/bKE8bkBR/6YhpUHcnMHzh6+7OQPq3nmI7fywILx93cwPjcpLC9mO478oucOX/cTbetDRQMntvQVcxyZjAPeok0HL49G0jZU8cjPH6zrzHEgq3EU1h64NiG0rQvIoa+39eQ5Mh5nj9+wRMEbHJgbsBcqlsgNr2F8jsBZ8V+JpdG3ioxnPAtv/49oeWMNn5vw0uruTMe9zrV7z48IbZs0oOj6kc09eQ5kLs64N3/dhxeGY2Vsk0YGQz+8v2ZejgNZjKPw8O6f7kfKNmm0uHN08yKObIe2w9ISuR972ZyAo3TOGUvGHfc45gpP33JG49uHecYjt+aZy2Iisb9zzsHBwL15K7qR3XiuuPKNk7erStvmDVT16oENCzwOZCsOWrBu18lbgbKTNTIaPPvumnk5jgxWWPLqmaFA2kkaLW4dWj+fZznONgzZGn8nnxuwLbGtGzzN5gacdR+TlgyNvNHBMn54+6fCtiquP9c2x+BeR4Hlim2fruO5jMZR6H356LXx1NjJG1KVy3tXd3o5nqE4vO6n3jv5+1hq7BQaGdw+896azhzjGcvrfvbz635i7OSNDn5/f0WRZzYOOipriH5axnj2I1a64EyNcWcLHHMCvDTkLJGS51Z5mY7c2icXBAbV6MtHcnML5Du6SvlOb3QXK/BWxr3ONXsv3I+0nVpDavTczodKuczE4S1Y++6pP8rCTrWR1cGz7z7emePIULxz/T8vjQpjp1ajcvb1vjzPauypAVt/7HU+J3g5sfUNXmJzAc4WnVSWiCTK73RlOuvc9pGwmKASD+3unlvwts5FPd2dL+hPc8VMliv0bTtxK1DGTr2WQyf/3t/hcWQgAnU/8c6Xv5cTY6dTBbe/27Ou2+OMtyHO0P7oez8NR9rZKYcaPvbSEo+BZy9ixU/TBvpsH+Ntj6xw2pkG7mKJo/2BbxmmGi3VT2vzGY7c2sd/UBbtj0+Is08V5hT5YteS5cuWfu/0+lLBqG3x/IL1H1+qSDvNWtw5/sqyYi77ULhg3bunr40kxk63qg6eP/BSX1sG4mCF/p1nBwNpp1VDDPz3xb4CA7WvDbds47E3OGt97gnfNim3slzrI9bzrbEN/D3dvL1Z5+eHBUhUouF/9M4leFtxQd+KR1dFzh4tzO9OUKuicN7KXWfuRNpOu0H01+FNPQXebihcuXX313+MJdbZFpRh+foXr62cCloOAX2vfzsUCGOn2WgSt7/Y3JMns1ZFruNT0YT5YRmjdkc29qUzjYz7oZ1b68P2iqunpP5lfbG1kVt/4KIKYPyJKsXfPdPO+JyhUJy/8KF1S/db6a48vGR2PGxRhNlNr35xY0LaltQILn+0fmGH2gt15rb9/h/XRoRtWS2Cwe8e2LIibDFkrvT8ibtRqm0LGlDy5+GNK0Iya1VP3LRNuvGdOdfy3K2BbTp6jrU9ckt+tPWNkhT8qy9oaeS6d/xLBVDjTwSVaPij5WzOyNs7F/Y99uzqX5yxbuOKDTMhtaQ0Ye1zH/509PwyS0WNxvj5PU92FzgySVvnY7u+GMibfdHqEGmI+z99uG6+x7MJB2tf/eSJhYGXiprx4tF9GxZ4HJmJ3MSBpTzw717pqN2Nv62ch/XQeOvL7bukWRb5k3vmZzU8+rFfR/vVwK+IC38rzR1EspTMwspSikhoz9VCjYzP/J+hNLU/8sInvdnqopcKG8jyD++tW1jwOLJGW9dTe48PzJhMVV5Dln/cu6E7z7MHB8s/9PaFixGkwt7Mv/LP9V0eB7LSthOSWy/cG5K1OHK/7EtB+7mjVsfZ8g8k21scDd58spDJOOva/puz9UIK/Kh8bB2fO8QnqSvzvhOOcnTl2v3raqHg//ykCWtfOHwpZwZCKg7Ike93P76omM/xjEAtO586cPZavs6kvveItBLli/s29bVzxmuzAgcK/btO3xUxS7U9Gf/yP9d2FXI8E9nUX5bzAUeucS2ObPZj5XxeP+yStTkU3l3QLPYW27l9S3kWQ279f1NbV/thTFGQ/PFBL+NzBrkyL2eDcBS5k/YndzISBPz/88JrM2jv2vJhb84MhLr3DZAOfrNrTU+pzaMcB0aeEaXbH917ZnzRjpVWf1GNtHzl0At9JY8zgGcCnvNKj719dihSRqpvrPEvfbxhQSGXgcjdekqK9h7ttjm3L5bC/l7X5jhbfVUlp49tgMt/68xgnC3dPeBqjDWRSIhI+N9tLTA+JxDESeRqVRNlEZFQ3aP6q6kiIcOH/3PC4a1e073usW1v/5g1g0T9NY1GPHDijScf7l3Q2dGWD2ik0Vi3a+36nV8Nlxyu/tIasnL5yGurervnt3PMaryO196z4YPzI0LbB9YElz96uqctl3XIzbwUFdLj2xy1NbL5Y8qF9PQGR62Ns9IBIbl9NIB/fG2eZy3O2rec0rY+QkmxSCN557NVnM0FBZIEeXKmyk3wnMOW9qosmVDAAOL/CeE0/+Gde/cf/OLcuBly9aezB4ZCBIXg2hcf7HrtxY1rls2ENMJo+qa9B+nYQNGJ1V/eaFn988QBfLjtkXaOWQy5Qnupu3/z53+UhbYPNPzfPt60YuH8zo72PM8wu89KseVnphy1MzL3kJfirH8Jydrb0zddoWV56/1lOZ65Vv1r1DWgiLRMiBD/uqeL8cwnkoBMkaZNe8wCPcvht7b26uyUhFSFRPp/PrjX+9qhvuHRiRkj4FL96d6MDcMhMpCVwb+u/vTd1wf3XDk2umj2zlePTU3kLC7V36HRyh+hO1eOPlOavbi3/JkNG7f+4+vBONX2QTeoXDn21vY3d+98bhHPKOTWveeLQb/cRm3NrTuhXAz48QbX1jhbcFTZ/OwHfRmf29LJkak463rjorONZRRrBROl5VPPey1E7YTBeJAq1ZrcNCvlziHU/6r/6cPaxy+zJcL/08HR/eaFu3XHD1gi1Z/N8KlSRag0CvzhT/avD2hE0dQd71/sBw6k+ts0GioZO72xnc9S3Ft//PLFH2lYGG1nQoPw1h93hu5e/XBJRrHO/gUpc3BwxlEbI7OnvZTJ+uoYWUvLvTTiJgEfR6kePvh4PlNxFF74XNjGeiKUQluIQPy+fzlrWXLhWAtBoVihBPXlrMzblNDzCZ3s6x0YxuZLEtH/+Sht+zWQQv1f2ZKAVNZA9o7fMz2iqHPLWwssgvD36qzxv3miwGcljtVnqgIRlLYzpLFQkkjc+UdXJiG3/aSUqqd2UDtz285pKcDSLtfSsOQ7O2mOo1TSxTcWs8kGYathq3YPugaaMHKnohJtVUiVU9tLrbPl1sn2wUgS5ZrL2sycG9lGyv0Off1mnH1/70piHCOA/1PBCxt/rBr7/2WfhFS8//rmsZFEY9e9cN5LI5vxY6sLsxFnfUd9bWHIzqTGElHy+8uFDEJu7ZtxOYhenHfUvsim3hAuh+XTtY5aGGeFD6LJgWOZovLVs228ORrrUIugEJYPnc+fcaaZseHBipYwqR/fPLCaWyXItv1rX+CoZTAoTZXn5uTfKMdagvT3hP6w4uSn5vwUqZiPzP+J4N6Ko2PSTi8D3iBVZz1774qARtDYtc+ciaShzQhWtfFZh7OufSOpnZlNcPpRjsxhnUcXpGQ9e0/HtTB375KUzdGBoJ09dsPpyUUAgPLHCzmaC+Fa5NgVK4MCq78UtlldDaJyVRskwQR+2truqki25dNj1zpy7ZIBUYIm81ppWVVDuZn+2da4day/pSBVJspIZsAZmdUgQONw6tkzIO30QeoYv751gmzkjG/58+llaWw9dGh1B8fswlnnrsFUz1CkRvYvZDxjkLvlKy4L/shWR22L3IYTymXBf7XFUQvDC4OpkJqR7/J5imRl+J89XnNG1iamrpmnPMRK/xauxtRxOhKSkGhDEEl1d6kK5H7y7+ipiYaisDYYJxJL819mVdc2PW+jhJ5LzuDJmFnX11KZniKt0vAYZ51xG6OqBRPjTcO9BX//LbLTywCknvrto9d0AxoxU9teODOQBld3P3t6YWFW4Vjw7u1E25naJDf+XuLIFOQ6z0bloX+g66h1/TqSIS78to3lCusuiDCWXnLr4ByJqx9uW97mcWQVGp/puHzLvktJA7a+MyJV2gA2FVC3t7RTASqD3No39b+3O3JNTJ2ZSapKQDkYFIjipBJIvtF+raSmq8X9O0RCkdDlEXN/+4PSK2qQiwTkVqyZ6XaCalF3fqZhuLdw+8VAT1OdB0fvv3YmJBshNHfnP89F0uhy+PTbj5f47MGx7MA9qe3MbeJLW+dxZIv5w1qe10MrW9iNZ4RL4li/upnykbUhni89fHC44sdRPmBBXHtjWTvPUYYJYfnyi1448P2wTsOkDtWBNeUh8i+90OWlUAalUS5yq56P4rfWNlV35VxQEQrNkTkzBlAEcVKZPFmhrXzTVP3oZR+H9FzWR5GjSLheQ397b3dBTv7lJEmINZvWrsIEVaozt2muYfJ9O69Exs7cCx/v/+nceDAyCPP73vshkoaXlev/fbbEZ43cqq8mpLYzOYJfXu32soTR9MM/KpfkDU91yLVeMstl5HafU5Tj9ZtdYUCWg8yRtR1O+c4lj/79+5FK6IvY0NHnl85ray94HEATgVWMrMHQsTBX0F6ct2zje5fiakXoGkollKGhP+9Vf3myzcsRAJiZMyN0jMzMGZlZGrkrDlwW+32HXLXJGVUimF01E1Zl3aTrjpOZQCSRKZJS07SXNTfqP7xvfdkYoeQMoaeNrwOUIFJP33CXcai4sLxAk3XVCmy86safrZoKK4Sp1TesaRTeserjP2NjZ3B/+cTzd22YCmk0EOZ/968LkTS+FiOnn2nnswJnxed+jLSd4VX12nvLCxwZIpx75IKWpcc2ufZDzozyUGDhr/8dl8NHbh+jwFw2uc7mjZ0RQFYfzrjXsfix59/413dD1USKauX8/ndef2XDyp5SoZmwg2qRM2osmrlm/SRlkYWFtvZSz2Nv/CGjQJgaSUrbymB57MtHigWPbBywMEGYXDtDZuHMdTfNZZDDo98JTm5xlQusGjRz1XyHKkF2593B7Nx4B1KZXHlJm34lN+Pqw/YRHTQbKUd/01T1aJIicnRyVL889LSpvrqy8c5Ne57ZtePma9ZMBlSZqdXX3rnSUVOQja2+68XTyyy1ZwyBdDT804frF7bl+CxA4fy9H1/yMhLDP/IEDGY+whUPnYxYGj/xF86+3N2WbgEaCRxeobjsUzlFbvClYo4D2YazNR+uZbwBAzwAWUG3nf4NXTy0PkWUJqIWnHUdHTjWw/hMxxl4K/Cp4Axe15qt+45/e3lw3I9NMVFbWJqfHOr57we7N3Zm0kSUIup4YPUKODBdHIy6Cnym6tj59UcbM01pSlEaax5c++iTe46cH3cEo7gpIYHY8tj4O08+vvnpLRpVSpJMIhLwUay436gQYO2OE9lfHksTUYrSqa6HvhaPl6fIVX18rlMNgSYnUcj8hrkQQUKJKumSUgEqtQbTs1sq8wrKWr8uuY0fJlIDChpKnz0GWA6jFNEW2Fuf/dLd1gwvbv2wP666dVWTJPrPCDR5tfV8+F/JMbV1/5EfBtKAnCyNdBoM/u/NFR0en/E45u892mMZkf7edAHHg8UgYMPh1r3u2fOxjELBrJGPNq3mmBaey493qPE4wDBvzav/OhO4qTGXtj3R287AkWE46zrnrj/BeA0DPJBVdOsd/hD5q87clbP71mdSRGmiVJrN/5+ju2tnvtLaVXnGpw/gRciB9zy378zVYT+U1hmyJXKhIZlbmZv47dirG1a3pSlFq7c+kaZWnIFjejjDmgMfrWAzczq1/r+Xz2xvShO6Ht60/e3PTvSOllzmOokSMVcAEcBCYc9W8v2/9Zyov11WnJ+eKhNLL7f4P6bEb3ynL3D3dbRI06qPv2SJe3td9Tqrp6rBU9y/Jo3jn8NcjCherob0K9mZeVdzEDM/3i24VfduyupvmdISuqXSCzNFh3Xv231Bb5Cc+MzjQx2Go4/T+kf1hQVwSa34bzA8rMaPlcD8j+CFNXe9cHIhlmbwZgBKIoKYuH5443yPz3A8d8Xv/tNjGZWs+7Um92AxisLbN89NBFQetV95z+EFL6NRclY892ZvgWOKOHKF+X1P3HHjdMNxBmDhc4d+vx8pO8U6+uv88fef7s4x8AzzamTltfWMM4bPA2nthC9KKOJfkRpAmP95/xMdKaJ0atHXUtnxrd4Mx9nm37A1z/g0FZf3eshL5syCvi1Hr44EqXVEdqqlAjSUiJzS5IX9G9vTlOo6+kEmTU1pVnpiddu0cEbbbojBLYy3EG+pp878fOTp1W1A5xOvHKbe0Wwl1M2KQwFctKA44TbTAIRl1X3rf/24suDKtacbdFCb+9EQiw6vSVOKKE2Zg/lIo8HnG0rimA6amRyCkIHfgaS7XZ0oYs5I0gUXIlNhdmGe5hYUl5YXX0e4Xdcy7vRsNPRwDaGaAK4SwR2HWG/fMkEu7DH//OIhFt33rrvt9Q9vtubz+P+N4o5eS/rvGKsVR8eq3394PhJuBDC8mQEoiUhGI2dfXdKW4zMZp+69R3teRmd0vb3X4w+SqHLi2JuP/2rLirGArBgHiktffPHbgZeRSdyf2r+pp5DjmBSnfKlvzXO7vrj4xWubm4yDAcWHd/xvSGhLbqrIWZkEN0/sWFlg4MgmyJ1whvSlfpYDiLszE+JYRPJ3KZEKUmnw+cF/P9We2nBKw7pkf2nG22fUwLsdLDcdnG04dfz5kqMMCmHB+n2nB6uJtq3KmVf67Z11banHBo8/kGlLp9IpeviTm9/0Mz51OZT2VywNbWipVk63Pfrqro1dq9s7Nx34ZbzQCKQGVEspFAAuFUmVEAUQkgClkUT21kwDbS0dixyZqOgqqcrXa9vSKaI0dbyfiwUX+8+MkSvXa5sGm5ouTYAQJxYw5yF2TlxLi+fzgOFl2nKBuYCE1KzK0peTDS8fNWF9bd39hrYfu5Sw+33HP8jrZZVWiISpzUDPsgHn3MRWwDY7+Lk83Fbb+lAhEvL/AyB4PBIYT/zd/7F5bv6mz08semlMhsHMDGUR0uDax2vmeRwzFsf8bf9a9DJCuZPV95Z4/AGKf+Fb7l/65tDD26+e6QRkeTjjVFy2+cDVhcjLCJXEKxf3ru9p83gDDgbk2rofWv/3z87fGJOEr+9oMM5QWPrSgQuj0thpdpZ0MvbrR+tKDBxZgcyyOOv93VmidDcgqfxxwCH5+4lAs4TSCO+c+vC3xNae6Ga8CTKz5nlV2WTkUA/j5XFgXxJd3bU6zAjGwtV7D50V2jrbslpJYsXvt61+7caXj6zuyKTb1uz+Trgbz+WmjrDoSNWQO7eklfIdHuPTlW4jatHe+QDWdHU/deDCHZMlauUtSCqpQMR8LhQASYAUSdS3NK6PEGr5dOj98NKDHU3p1OrPZpnSi+e/u9mVwlnP1sf5NEzMlkRCieyZQh4vYngAQrFIUD1erk0U8IDPpJrrhfC3GBBIEsseFv6iNZND40NdL7Fj1HlAz+VHth7TQjUBigWxp6LpR4TlkB67bYvebeecrq2bTJe3FSXKpGIRc4aBP2L+jBFcHnDRd3Le+YLc6Rrx/KKXTo9GjOYAwPCG8oiUGD754qICxwzFc/O3nL/sZaRykevv9XkPDMOTdJ2IZ4nOf/rivpvWznRCMsZRh9p7Nx++eF94GbFk5Mj5vU8sbPc4wDjjuXxH9/L1u47+NBgZZzX09C+ag2MSHGzemne+Hagq26JGRzc/2TCPgWcEMyPLWjlU444uWDO0zwK5SJItmqXSvOy4GvfNQt6InI11GmjtqNNp8M0KRuWx4jFt08HntnUT5Gjlrje+i9i2vBTO0Kdnh4892dWZwYOfzKbGDrxcmCoOtvp8rC2lh7tah7Nlu7d2MD5N697ZuyHTomNV1yNbD/XOekJpdbdSLSsVBTHxREi1PCUBJMenwV3PyWe7V3e0t6Up1fn5rC/1pc+XX50hVyJn/adub2O8vHCqLJFE429Nu5QgEjAQJ5VgxminSibgMyiMzy1RS/jMHzFCAcNjAFAEIMm6XVc6S9r6bUu6saEfKyxFJIioS5++nTmql5EmfSvJSZIP07NsMBzBA6+pJ0wPrreVpCkhRcJneMBI+PAHIsEfMUJFizFM3iXzzzC8y2SPo3pwoG35znPjWpqWk0MgSP+X91a05zhmIu4t2PJj1cuIhfjG3mUef2CE7REBGIKl0+8e2LP5iqmOl+MAqG3Jcx9fvB9II6NXGzl8Zveano68R2grLXpo0+5DZwcjbQ1AFvrZVkdNAYA3wYGOJw9cGRXatrS4fWTjPAbeFNmouulP25yR1XtspIbOfXT5lHDkTykquTIJdZeJoDonunP1uDn6yf2/m2+elcPOWBlffIoCK637rDVWX/7wJmdGrvuLv38XSU3Z0tzkL28++kBH5p2SIuNGthVyfEo42MabCpZ0dKDIW+i5O7+/WWJ8WtL/KuTOv/ZAKt3WsXrdjs/6SrHSaqUaUIIjpmWAYMn0WSKVSAR3DocUyUkwdGI9vKWrE6vaM+kHj8z6UsUfn7/w87EyOFvylbv//HRQpyyxVBOwZhapEyUiISaIRbImc4NMKAKhWK7OaciKEzJ/wIjjQSQEEEkQpckF1Q+qLZR091nnLOsujhKkiEiMc5+9snH1jFatfGeCWgPKqi/W5XvfjikSSk7MLCWx5tpKrVqjkjI8RgRxIEDkn4PJEuYPGIG41eUku7XycxAe0/tqk+9cu+9KoE3jgAEZLsSdIxu6CjmOGYfnl7z+U1XLyEV8c9+KwgPDNIbVC8AQRBeOv/rwrVcvLLUX8h29z+6/MBSk2s7KBogGTr65rr93Sf+6l97857e3JqQl0sYSEfiNNc3RvXIems0/tOe3qjS25dPBI2vbGHgD7szIRhC5ztt69pE5l8rZ2kqNu39Xk99TRC4a9peDFUkNJbGiZd3Rbq8ebPbBT3s/3uaoaXquOW0JuHlnQFbWiqvOEql/KCRzVz15ciC11eBO8fzex9d0HvMUkav8vc2bEg72alkqSzqJ9nCw1lk/nF59o8AxdelU1zktvJEXO9o7H331+OWFSEOtUEMwp2FWFmsuEy2kovlr/b2XbhWriQaHLBJEBOAIHu66z+xY10Wd6Nh0KucpYPqkvr1mzBXnrPtgZP5cNy1BWXHyTO/J3bICdZJUDDJJnCyrc82oTsAzab0PEuIFv+ELRPFyRWK8FCBBpUzOqmjsbt+gSFYM5j3fzjGhiJzfvdzz5d7tD2U2eQpNQtVJc64V3siUyi7l3njtJBSRo0hY2n/1pkatkiYIBZI4SbJSGgfInBHIpSKGB8AAXwRCps27w5KxAilzRiDU0b314F6p/+X/DsTaztyM0sio8XM7lpfyOT6zcBRXvPdboO0INmLg4Op2xh8MqPGlAGBB3Pvu8DPb161Y3r/xX5fuh9LY2VtL/9rRPW/v/vjkz9eHA2mssY2XD0y7ZuSstO/iviW8Hs8tfOlMWRo77WYKiJIbHz3kMQ4GDoZgzS2bwpG04rj4/oe7O/WeFjVNU+QgsLX4vfPDnhXVlhyhoUjeFfZ1Ferwrh2vXfB6fEPz5E+7VFsCfX9/h6ykjcN1ev8zE0zsePuil3qz6uBHWzb/19CWnP9G+5RwlttZUdqSScTEyyzXQiv/dJUrL03P07e1kJVDTzz5ypeXF5mGWl4rHjQW58uoVGuW47NWunFt4NKZUz/9OmpMFXxhghwSDglijIsGrn/67KMPPUjPnc0FSurZyaj3m3EqxlnXvrLVV1dMh1FZElnONp0tLNYqZXEJoEhSZTe4TyvzVfEJyeqkvg8SmUhwDl8IcYnaS0oFJifJC65mVrZ09v8giBSJGVe3gpEYOfUszk2c/WLfzk1rUnO6SUHczaqovd/YdC8/p+Bm3T9jrv11gpSw6Mq5rlKnSGWSOEkCJl+CTLWQ4QETr0IpCHgAfIFEFs/voB9+UW/HNSmfB8BAQYg+WAeeK/Rs3PfTiLQzOHtDaUQmunFww+JSngOYKTjynWv+fSPSdnZOh49t6MzxBwCAqXJrnJZkiS5d/2rv7o/PjQpl7Oyu46FfL10bCkQqjW3W2IU/TDhqiP5rZvyrNR4DOIprDw0k2k4eSkI3JVMzFUTilx3dDByMF/v3vPbVo2Mjafbf4ln7T7VzMI7npW2eksje5uJ4b2td9c7XFrVspa2hsydwdSHWgMSKnDy+ss3LeVTY/O1pz7DHyVzDcvaJS6UlMrLw9EoXlPM3vwaDP2/BgydjlrqTPXHq8yGhiFy4s5ifAg/FjwNlLBECcX9tSy266HT42zOMTx0dChS8ieOH/tub85RWy2qIwCwvVYy667nk2Ba5sQKkknf6e3p/6rtdW/z5vX217RM+SlhARISTUzaa+vz5TVv2XsgHWurSdQeHVpMrzFn3vhGrxJUHQiTO8xH6VHM5NSleptZoM0saVzjzswLNpcta5UuuWypieAwfQCRTxhcO5l1KA1ShJqOwrqXzg4ESSljcGVn3HOxgEHbXHSuDZ09+vHtzV7kFBN4WdfcO6n71N92uKr3z4HHbSJ2fIEXEZqU6TaVIkslBoUxonOqpihMwfEHtY3WijOEBI8jTJomf0rUuK7W2XUsQMDwGeUMU91ePwys99PrXNyM7o/tkeWRk+cyb6/rmt3s5DgD/GQb+Hs93LHv5y8HUztpy7PtX+9o9jpZjeOXrGnOOpI5vXxkItLGzvpFVJMYaO0njLuwLXTNytvKmk9F3a3Ic3qKdl3xtJ2uIIJNUCtPIqVGhzZQQjX25vp3xro17T33V12eDkTT1ibKw9rcxznLYZZulyIU2F359+fj6YfWt8l07T6nl589/+c72rTs/6pljGisiM3Kgr5CH9+TvigUa/dY10HsuCpwlYj94ba0LysAuUUdPHHz7vEoDyqBwy9VN0c5igddtgoP1nYyVJSITVfS1XsZbqHjKaZNeXsf4FKVTawd0otitSwNTDaHVsloRcy04nh/4INsCGiBHKkAHI32Xh2fqwfSp997cVYDF9QOuKBdDgshFT6AWj71x+Pcy1wK1EVP98IuwGGeL9g1biiqXHpqWskkgyvVRsp2XoUlRXNJi1rWqxzaKU7XX87Jz1C+ISy7gC0RiBGFiZmrJ+7sFl9K1lzTajOLax8+bPJRQJLT3p8FmR+fBaTSIx1NDv50/+vIhQRpIFPRWp9sVJKFFXX9z3b2Wt+9eFEyGV+la2wd3euaVLCXApcyC8rIAGa6UxccJpP/kpTdKeAzwE+oKNFqd98eQmxof5iQIAeJEWSFCn64Yw+Neaelz/7w4Ju0swCiNCPGNYzuffqhnXrtIwAD8NxgUIfIZ+AvcKy156v0fytLO4jq6tu/p3mI+NxUcII8wZUV2iXwBIiWkzYja2MnDndvljBqi/4bTkCd7C8XH/zsitW3aoC5ZR+lo0MTNi9KR1TAETIbk9ffXrP/3zYoQj5cCR2VxwBpr8oiygPVIjnts1c0mKJ7uuYxfP/R0vmiurSgp2L77jVu6lSxd7f9274au9ZtfPfxzSWmJ5cj5BxfnC3hHOhbW5d80Tw4v6uT3yFkCPB/5iQuoELy92ta1C8sqzZhwrZrit0qFXB2gDieG564r2Fo5UrEn2zlrIX5QSwt5YSXjU/W6qYRU9rxFWi2rVcIChBwscBpmHTXTcux6wwwUADNXtGMR3jjy9u6XqaKstDi/5qMrxgJBhGgcKefGtbLUAs5VQ6jnZihBloOzJR8NGI2h8XPLHgSRWOOhMRxTFeYh5KRfLb3Z7KYYeFFemJ+XYXBaHgriJFIZSOLjFJc0OY/wem5GVm1lTsG9l+39FAkl1FEx+H38p34jxlGOJYWr166c2zWrlVZ6kmlFJ3YpYngjGLD0vNZ9enpDnewhfVlQPXursrQ8Lyv7Wnnn6DD195ar5AmClFZ1YT2PDyhSVFbnFNU2vhiM0OGbmRKMkyrgO43hwWow5/IFKJR09b/wwdnByM70KWZWHhEmfj++Z+uTD6mSEsQCZIDHwAUxsoz8LFWiRMhnzv8Np2Lvk28d/2NcmtmMdDp85s3He0oFj/kXDBTm9Ty0orcwZdetZWRb405td+QaYtk1p60b3NL73HeRtk0bQAHkiIKB85/sv6waxP/effS3inVkNABFzZGp/EyBIwuvL5K5kjkDD62pJj5IO1HkbM2froGjmM8yMfSx+/Xz+vLC/Kv52VteePWY1wqRD9cY+vr1jY9v2/7+hUWllVyGnL+3u9i5ddgJWJd2NQ9nKyvu/LU68Pj8lhBUKP9+Uk8BaUgN1SLc2VXMezki8ohyROSxwj/GtbJ1/cFYf8haCJztlVVjSX67jPGpSKfaf9RSAVJoJVtpxaOQIUHkLM3NFkqG2bDhelZlcZ5pJbjSoKR84s2dzz6/s7QYywGwUXfExQhyLE8odm2lpQ5GykIXbyBzicAyOFux/w8NGw5MnH0gxHHJLko48vxWfe29svzSm+W9lCU4WHgtP7s69rOPtkrTVIjKVLyUVVj+caj9QdmNJ3UV7UuW8f7xE4osjrcOfZ8wr8YooQSxcu3sJzuOaKWhtHFbC+JuGg9FDkORaHhyKfSiUJUqnKOPX86Paeo7W17gg9r6vv2IP7zcdTdfI4+vuYeqeBAJBXEZpr4rxWVVzYvU97g0RyaVp0J9jHD0yaExAAKhKE4iTUhUqC5nFf/94Pd/TSg703NKbOaHQCQrt34+eailuihbnSKPFwkYAPh7DE9Y2DU82Fp1TSOXxomEAkQ+AwCI+a7Vb3x+aTi2s72RwfUj29b1d8UJGTiHAYEoXn7piVc/OvrZ9m7GpyjfIlHs29VnN1RKIIunIfT95rSliU/ePBcZ26wGlCZH4t6Ffz338MLO+a8OuRrjzj++YH7/c/vOjxhHRkMmZF0T5GRsa2N91pXEwTpffOfmiaYaO6SSuLSMrb5qTT1nfftE/8f3Lx/fKcq5glmZaXDozB8ThmilW1vXDr+87bUDR34vK72ccXd3rtr86f06l25vou6b7tLJiquB52/2TYVBoZ2Bq1N7ieWWdXhrYam9gLyHQntHAfkCX/hFLLWtK++PKLG9xXarirRkxFdLGZ+SDdMtAIGWGjzwEHEKzPyNsak78xWzbtmOZ1Urdii0AkCS1O339ry8/bmXyosLi66XlN2sfefiWCCQsHol1ErqYGRRgv2369LMLIWz1Z9dklZTeaj67QMRJ01dpQRpsLGzHepuVt+v7Y2wQB2V+dezPlG41efKSs/JxKy88pIbRa/m142Dne1trW999GjX+a1mmLDU3GGzrPtZeu5J7YfB4pxQ0IDS06YmdG+2e9pj24mi44T0lOeok1zEvf1YXrJkHv452v/6wyFFNmzqvFdRfq3hnjpdmQSyOGn8S/r9Snntq+kYmXhw65palZZxxUkJ0keHRKFImqRKzykoKrt1535zR+/4b0MTQttZI/I8HWSQRhMey88PrQ9qirMuJcskIj5jpUnbnf6Aa+572+3rGWpFokwiFgGgRLZs84EfB3xlM6BORy/+d88LWamJ8XEiAElCkjK7srH33B93y2Mnl09ZjkniyHOr+nBThRie7PGjdWNkpV122jpc/zV0tkmjILWz5Yufb3+8K8cAjs7/CGfJ2PBvBQ4Gb+H6jy75jrSRIkqbITJ1vD5dEmf80SND0durHTWRkR3klPKuv1/Wtr6TwxcnBt91NlXmZ2VmAGrUTXPVeiDUyiVpRLdOfLD/wHv/6ckLU4+Ibp7+PTAWiPX7bU3U8au7ue+sdAkwLj69JqR8PL/DnyH+RBfs6u2aV+ootlFh4Zqetvb8ijOSbH1dHa7Y8U0ttj31A0tk8GU/m5LH81o0SdWswQM/ZIR6cer64JXJfLFcMxuOXTcoEBqqpYSiwf1vvEq7dldAMRYClNdWP/p1QtlTp0ZSK6m9kUUlMPyCI5eLjG366hdhtRPl4epXi1uPQqk81UQ5SuhSx9jA68dN/7wCE+UIN1h6s8gQ6moq071Pz8/NKagsra4d+rQb9DiWzHM/F8PRowBLbe0xSqjNHjg4oeefcr1icTWhhCLisdNjcmx6WMfHBrDTKB1PfdmuD60axwdfWyihJGS4nVFa13ZfeblQpUiSY/Klr4cv7z3pd0Ypu9DWVH29ICejjxJK6CPDCbprcoprml59GPz+y2BaWFz1BCJpZ0NGwiLEvnbKiMgAoiHfht00/qmzsaogU62YoNL6jmIQxfCW8WtHQ3l+XpZGlarOyC3e/b/rZWFsJjQqGrn+7Zv6imvZ6Zcht7Tmcc+U3S8gtTq9dMrSp71FZtyeyPxzXaUUY54DW2eCsnp/ddqSSyLbpNFQ2tkb/1rfnWcABxg4Vv1siYw73cU442CA17flZMVZQzIibV2j+qyPlsNZ6bVLgXJvzzaV27MgANQM3FG2oRj57cxwd+PNgryszIx01Bb8CJ8yofRdAJBKs9unP3n73UOfj9kmdaycJfhIz2xtIOCUG961+w/HCbDv//26TkD5tlVmrOru5Yu7u+Z3llBY99kzpfbHLkiyDUV5JHA3H22xl0XkS0tkqidXMCpE1HFKAgpSNWsROIi4V82ODg8ODI1nixWzYdlWpewIBZAEFIikigcOvr33nbf33a4oLynGG4U1DTWVXVuREBMaEtoYqOgE80ceKkBmW85cSp0lqo7fD4918RajIOzI1KpXlFDkqGXYMtj5cnB4wEiRYLi/4Y410NP+YNzXWFWYk//a0Fd9PLZMw6Gj8LHfE9jz+NhD5yollKOGrcC2laWEnlUtWyiYQ1FyliKyYJ81G3/V9lI2Gpu92w29PX1DH18ORAhSNvS647b20b0s7Z1GrUZ9OTP9sUP37tOYi6WE+rpfNjfU330a4c7c44JhJJa0Pff39/9z6sy5Hy4t9JaAfiyjMcMigFJJMFNHBKKEIwrsauHm5XNfH9raLauw17dE2oDVFyd7vz1x7JODH3x8+OsLR8/3WVqjj/oXCtd7vzv6yaF/H/9paKrkRAkLdPmZ2dJ6v445Ms9oT7G/zlVKOkrqg5882ZGmP6XnUg0529gQAGcHPlrGGcABsNpc4e9lZ5z/IgcDwAEwPv+Fc8KRNTIIhb6r+8vgYMs+G0m1DfY6cg117TcqABzZxsnE4KUTX+197plntz61+cktm/dMSZaolB31znTcgSfvLL0ctBJNsZ68piSyGgEf2unR85qeHVeHjE5+2lT0eDPtr9yfsYItVzSq1BRFkiyudnL/uleus0QtS87IuHDne1psbxA6UACEe2lbbnLp1PYFLSRUyyRATKwyNfLH4NAfdGNmfqRCNFEeqUpLGkoTICkRCtHAhwfxwYcf3b9zs6KsMP9aedW9pn9MHNFQUmO2p6wTeL2vpSm1kjRlPvrmYuqMdenE+Kj4vLO1GL44TpKYllPQTM8SOvZjord76Mo5KA0es7Fzjtd75uRFc+CX77fi1M0Tr47y3lAraKjGrZuTI2PDEyWttEL+aG/OU/rPVLpiaKUBBWgAwdLJx/MEjyO2a23tg1/r777oWtJKKz11Tv/ywsf7gd4Pn9u84YVXdo+4eHhgRDpS2jr37emvccjQSkPpO8mGwOQPrnx7/nJvOUJs5s1MRiUDKXEESlIipacDgCQQQEnklqeeXFsOOLaOOGOJpCCKrMVidvT6xOTETHnBS5tUsdit5MaGcSNbMr0okQqAnt83RmXNP7wssW9RHD1+YqpSooGowMJPu9dm0n/Gwgt1iEwdQwQ4+9feZQwcYE3m+JKvDblvF9Wr5WDo2XUpcpZE4EVKr4QFvy6Bs9zT5wNprLu+uQGorKn3lCW/jKq3T7z63GZsffoJPLX16dezSai0DBEcbyvvNFwMVgCpAPamR1aWQ86oVuWnpLf0/pisR6Tltdfm53gTnbvGZqzD1pxMtSpVmZqUWN+3/9MsS9SyIqiP+tIeLbbYm17o2LFWgKT+1RyYXEELkgpSEWdQwspdG746PEQj47lyowofY0idNaSVJlLUDBnfOvrZkU8/++ReddXt2rqaB43Px9bDFIngUrPBn00tJI180Z1qkW7Zluo4PHJZOktEwcT4WPpJR0sxAnGiMk1ztaS64fgcjHzSff8ydKP3vKuVvHNl0tdJZTabW5wv87ETezc+u8/U4W1TaaWDm32n/334+/7LM1ppIMzhbpOGUE1Q2iYNBd2soFsfs/aM+qcf+5sqH9u00gAvaOX99D86d3F437vv0b7j95xxZB0RKVG48PMP5767qpVuurUTDkFYazta9gzIyM2yCKlAIhLS09NagpLIfWVDWeyJ687Wl4DggW05BC+SFpowzzIbXsSFaq0nbyZzJRU/WGhbwQfGqgS89jATiX39k8c70n9C1/fNKWg4Gty3nIGDNc1zXvsrgy7YWfQ4GDjAAHCgsHzHhdQJGXkhV3ol8R3FOJu/80aiLIF+WdcAZZN7UiW/TjF8cE332kc2bMLjm7c9u+e64Or/S2F38FbVZ7+VouWaGdBXO6WQu3JjUCOGp9mm43kVXcONSKs7uxZ6vB7PrfpW2pkq0n09M02lTFWjtvXrpTITalkK7DoinezlYC31usNsy1HNwvlmzaSo60wim4WiiAsZLoxdHRkFEW7NVpxAgPxAWaOhoAEiTrKZnKFTJ49/dRS7eoaNttXNgxhFJMiSxuIPfZ4WhOmvnkylU5RuW7UmkyZqo7XHp8rWWSInq35lQuxraylMkqdqM/NKa5paLZRQREJD/TOTU9mRAUMrLI4MFZUGRICEdNB7+puD/9VKJ5V5Vyezo0NnPvnfpYHB6RaAwl14U3q52WtQeoVKsoRibN9z7W7Dq9YH1R+jSgOKa4CXcsVpGtz/n4MHjt13lpx19UoXz+J4r1YaULq8YbIzBMEDDxnRWXGENBEAYlJm+lqGf15T2opzukGzBCUcJFRLlYkgtUL9eJMrzXv9vHozlvbk+xVZdYDhNQS8mMds9uSO7rb0XXWcalArSVk3+skqj3GA1eVgHAC1dS5d+4kdfHHZgjxvknGAef17bgiZMNdoxGIZaG8HFeDMW3nkvtCWSLozK6h2nRlyVEZgd/U1l5bu+sudhfau7rXrH9/8zPaXe2Kh/v/h8Qf7Pv9h0hMrEzzuyBUnt+2zt+Yc1SjeQi3Xih9eEI3I6OGPlxdynAEc3Z9Eduaeq8lOU4JKran4am0woZaPXNuaEHbib6zFXm3E5JqRVgCEf/bJHEdTqw6YSkglE8FZIsjKjWJ8YoxujE8VDY9xiqvCOmskKa20aaDIq1WyV8fzpcOTU0LPJRwiUjl1+tiYgoQuHn82lU6libr3vbsmlaa29ScLlrZ10zDwg3h3PtdKInVOcXlxSU1Ta6+BchQRCQ0OWwtGMV/RAF+4XRJaQRMpTdn56uCJc1pBQ8yb4WLp9kDfwLXcRKmFgl6pAqCXVXB/qEvheMsty0belHb0Qg/6aROgpJ6cC2oLevo/n/6XfhaWXJN0+2LfkUA1CYxOT4blMVC5QXg0gQEkfCxTEogoFlKbVqD6/8yWtuRL0dR9tco/15UGbP66bbluc9WqDzgeCyO2eOng4x3puykcaUZJuPjUhjbGwRpyBu61d/Y+8tT2fx7AzTvHDn344pKCV5sjIg7GgeL6nys89KvFUqSX+257Ac46XzlfTYwl0tKdmKod3fnX3eOOSiC38axyDqPc7yuZR4VVnV3rHt/ywotfVKS6F0/N3+w78NVwTSwnzXRxVxnkrj+h322sEQAMUU9Vae3himpEZMa+eKKY4wAVd0+4GSw8VKhWpKgw/739kEu1PPcdG9XU3d3QajB43bWgWurqj88VGG/A2epXbkqhIBMKICSv35m6NXlzYmwcUyXTi3gcBtISaSWhQYBBIgiIPQdKC6WbCYcAAEgRievMoXNlJSEU++nA5kyaiDr23z7ekWpLrzu+GGpVX0ZhEGG7R62EyvKWjqf1ja2vBvqPKaGISOjRlBc69VgDCEqW0gCkgOYLkZw88rWWSisdFOqV+dzEtdHbI2cCpf9ctZy+YmpAEKRCqwBQROTIt+Yh87iHEug5X0NpcSHvVBfc6ePHvro0JrVr2qt8b2ilAUhF1DUXlAVwZZ6OKjAAb2YRpZSIOCISqTTTJ1G9p1PawkPVzOb/uqI89sRnyh5tynaDI1elOzueXfd8Rk729M7uTHpFKH7uTBOgodc7GQerz8FyCx/d8Mpb+45889OfQ8OD8Kt+ZeDk1hVLFi4otVMh73EGcOQ3vHfV8oxiTa3g4sHNY5Qnt2zfQCxtrdH2aLdm5Kbf82ceDMjKmPkkj9Hu4nLm8ZzXvnrNQ5uf23HwZqLuzWi557XXP79YTlZ0ZnMJ5Db8W/DJXJ0YXjM5ai5r3DeY6iYI4YW/debIoxeHnJnBMNCVmYzKnMH9CKtWSKFrwQmkvbqi1V4uJ5bt12LdRCa8vK3IeD3QriuJUEAiLJDidiGL6anJifGxyWLDj3nkRdpZA0BJEDQgExI89COlFQCpEDlEllBEhKCt9/kPOaakkhDunXMHnulMt9G6/57fmm6jhz4vcLWsTiMKRWWLl2sp1a2Wphft/7Q+fwNb5yGhwVkF6JaJQEsFHUwOY+jYBQ0ISD06NjUzfhVnjp0y9d2pkCWVhlYtlF4YgbKONoJENyto5deH6LkRw0czQap0KRQRkJwduTU5Y9YunL2unYFtRmFoQSsNQGk8H05Q4MpXDpPRnRZHRDWIwohEqsy0ieJtZGV1flTOIgxUYfnRCXIlc7byAwFLe+ao8dqKFTt9t1wjP4zi2tWPn1yVpgYcufXXrG7CDL3AcwCrzxnmP7v3i/PXB0cmhNSWXH3cOvnvj3Zvebx3QamQ4wwAzzywsyefa6gVLxy+vUNpZIWnTpRTbWsNIP85Tq5msx9o/5udLihmhJdUMjXcmcUsxwHKrOpc98xbx2+G8h5BZl7b++InvSXRisz0k7li5FYf8qYvTNSrNEwGyxv3XBRJM2TS23t6CsWN1+yMzuJOswYLB4KnLFlp5DkWKFL6255W27kgPDu0HNXaxDd2zedgAGelF0e5kApEdYNLwaqzBZq5OXFjdGKu7kVJ5EWWyEilQZRKUjU8YpBaQSoAEpFQRDaA7qmh3u5fzorHpZJKVIpWbfDI7u505sFN6zKUWnd0hqnlVRLFoaxs9qiVQFr87GF1+z+PGxqf9VHuHCQ08JW+e8lH+3qvf2NIZ+oqaTX4Q9/A8KWPTpsaSgNcrEBxo2xXerYXFZqgKkLqb1NvD9yZyToR11CgLKHR8I6BcNTj4AhVsEXYiJTu6c1PlTUq97WzzromlS4vaqlbLXR3JsfDvfOOSpL3xrQdII4opIiE1NM2vbW84jv3M4mvxMK94RD6Xmdp12NWsbwl36nON5wAjIeFn95cl+Go4aztuYupNvVgbPmdopfjrC5n6Fh/8NeB0VhZcrZJA6mj0YHrV7997+n+7o58jtdm1jx/9IbmELScyuc/H6MUm91+OZDGNvLf7NRu4nX19um1jkpwD0Q53A+LGGd1Uu0vnrzRYIm6V3Xk3Nq380ifIZdhfb5TiNz8W5FAX+rWS+uhjvqa3efjSDdDRo4cXLP1dzOzIUudDXd++MIc+dPEc8h2KdbiP/N4i71YVJ4TwOS6BVFyd18PB8AWvfarIKlA0lxkEggqRLcv/tI7MDJb98I48iJFZBQ0IFMiSTAUMa60ahakASRHG0vGXzj2bVy37D/0WVwqqaSVHZ9cqI9/t68r3ZEB2jZ8cTtUy2uZxiLSI8/kcy0lzGp6ZnvUXH+/5mmtl+A5SLQI1V0JJRdmitdvajHcc+1mogdOXBg5e+CWhoKG0iFvoSCVhjdx/tWu1DbdClLBXN+1fvvBY4N+KW8zDSRIY+zYIwoxPH8p0Ch9Xwp6iy6LlZu00gG00i0F/tc2s6KzfWlHaQkd4REX56IwQBSnerr+WF8aCjsGMwk8MLzzu2kIXc9G2qbo6Ye5il2a8az6/KLlBmAcjfFj2zo4GDjm7RzQaACl3bVnijlewxngrdp/1U+NIztJnQqpDciZ4bN7Nq3qaecMSLd1PLTtZF1yRFgGLJ/dNk7JdY/fjpWtb6zG0EvjNTMKXlLPOLzWUQlbz2qapqHHWA4A9xhtPjJuhUyoe1dzP/fBO99MRC3A2r/bkctPbv61vsDr6zWTGml4uOGTu0EsmiKjR7/5TduZ37Wwc0z+WASORa5HiRl/u52z1tpRUKFHoe2o5eXY0YdznJZ/eEMTKUhlFX2SoKB++8yhve+d6puue2HEgliBtAQARQlSmco0ZEIBkArQiI1bE5Pfe77oVzzb/v29wLbLH0toKKc8MzJME+Xs+YPd6Uz7qq0nsqFaXktVYwfWFbzWUtXW7WzWdT6811Q3RH+DgIzV3SitIsfLa9/AzcJMSWUPf/fJWVMLpVeooJuNU28+05aiTLpXixaQ+uTulzc+2tW5ducnPcO3rhcPKSKh4SNK8PTohEZ4MCeVDofHbNNwtKDJAQSlWyrEb6xbc+Xcu/rT0iRPAqMLeSgRiBFRAISRkNrQNPBzc+RK5t6Wv7IIfCVO3z6Mjj8uKrcnjh61T1Us5WuDqJI3LDcAizhburitL8/hLfpwzEptbC0k4EbeXpDPccYZp45H3/ppQltnJ29sYyeHz3/x8RuvPLu2t7Nj9dpHtx6uqISzSLQCy6c7pwIav+Hlc4l2DcgAVzd262b2N/UCe2OVo2KTr2co8WGOGDgYug9PmV4k1D2tEzbx8SfnLN3C64mNRcjNvbbEghhvTtYJGOijrEf/+4QvotQ1Q6SDhGbDyAn9Ixl4ruV4fiDtwJZCq23Pa+Z7COpML0M6+npt55qj9w1BQSq74AipEmH8/MaWTdjz1RXTDxmFXDUZApRMSURhADAhm0hqmNfOfntueHJ5J3gMoeCBe9FidR8L0t6pH6ylmdtjVwavloqDh9au6n7pVI6rlQAyErH7Y1Uh11IoL67+Sj/Vdj3veP2Q/RMowl00K2THh07k6yXXFzrfP6ChdLOCBoTSCKzZ/tP7P/7ufwdffKwz/bArVQuwG1buysWv3t6yKkUP7vz0bM+II0bPEvYk7IvEaiOGVpEx++2vN4s1rUBTsEKpr3WvtxX75fK1pQnve0cY2JvFJonSBAIxIiIKwkgkUukpQ/DVdHnYdFVnEE4d2mc/HUb7vvNtCul+U7dSwMhai5ZZK6LueH7AooTs3w+t72xbfjiwGsbWIlUawM/rOzwOlB5+fs+5EWVbMA0qZRr58+QHW9YBeOx0wgWBQWkCwGd7r8KvDl+KbLOG1A9P1I7c0ynxS11HBYzc3gVNkddWMQ4wdO+47BIT6p6X9uCxr6bUss9MFyA39XyPBVjmQ1P14j095UJ+8oM4hXZNzZqU/HFsOR4cLwiV+XV9yz2f01HgI/QctdLk/J7TE7auDhbsRArQnc82r3/k4SfeOLMYsIgYVwA0DACZiiisBkRJIkgqELTR+59Tv0/lN/0B37Z707Vq1hnWfEdRjfK/2tcct4t3sqNDdG2p3vvmU3vP3IqUXE4DUAJwl1e0eVNHQQkgvlLZRdm25rGR7816yv3Bn6x4iUYu+KUwVtCAgm5WGjArGpNXL/VcHBxZ8FyzOH394o9Hf9SySekC181JebT3uw8++XB38Y1GP1JEQpGNbC87SAN+ceFYnx67psT/SeG1dGe45Uc9f0VpzE3HSEMWkQBiRAAFIJGkUpupkap+qDuEdRfSDIJK4P1rh5HffUalTXnvdaoF0jvXrZpRyS85rucHYZwIMfLjG89/GTtj62upQAQrdhU9Tj1bj1y6n9rWdHXVwqmXNj7YvWav3TAkeBhJpp5+Hl8seWlsrIEVp9Y0wOMaCcDR06Ertutiih75uJgjhu4dv/gyUVoBku4toHbpa7gt9IdfzpDLS278qR4LNLrEH8zU7KafhpHCiISEmY3+XDgVJyDXZ6Tltyu9VtuW1TwMAM+JV0LRnYqtn5huIkg5/a8/+tBaeviFz3JhwGMGJRWEIQAyERFBagWCkCDS/PqxUyP54gLQaTFbzCbjrMXlDx2ztHJ2WzrTtuaoYeYnblyjq8X5Y5+dGWVKqmW1NABSkbgL/cXpGO+UIEwraYxQMji9ZZ7oPqTkggRns3+cMRZYoqEgdbPSCCYH5tgfJy+X9N2e+R1KQ2m7pgEoAd0yujnU+YuON09GKUEa9J84z12OWW7y2kcTenzBCyJupkHqyfaO9Irjiu865V2bbwWUUgKI2jikSACp1GaK5t/qDOGR0yKjxa+tKw/c+/kp5fbEUReMkau0pLTHrBuYL9RdPwBCDk3B7xcDa2x9mWolSSvnb/Y4Fr11YVw7ahEiMiqWeu7bXWu7OnZbpcEKl0nYRxpw6UIkeesEJx5vgEe0F6uAB/vJrMDMP5WFyFU+e9jj+d6tP/mpsgAkiSQgreS9hFIv8qIJF57cMEY5yE0+teAF0IXzcnRlzXKdNBJOBACtMMvJoFq2mUcBIx0f7Wu5rVOaswBwyIpXQqmuJwM/ETLJHXnm0Ye7gSf3D0RemERMQkG0lgKJSADSRBKArv98ajBXnKP8pGnetGg1W+yb++HjGA1P7F6TbiPKdB+cqU/NEDDHcj+NMiXV8lIbQEGSO7u06HEryzplYMqNWi8laPAEl40WclEyCWaHevPMURC+VhpQGnH/+0eM2/s+LGtAQgFSEBGn0s+f7w0VtFQne3uKTqgBSEGkdDOhSw9rZhDZ4K/vU4U/8s718fPvzek/AsMKhJ0GhX3tnfhYY3zoyJWtneCRBm8plFJSVyCKBYAklUpjKvStl8bKY33HwixSRe3/eZUbQu6WY+1quSisWFzhyWLDQCVfcoNmFkulw4owttZYCaUVaesqb7TleGn7lcjZljVahP5oxRj99YP1Xe27HGtksiYoWTafYDOD5DWWDMg/sWoiqN0+vbikAmDxXpebzD3kJWlO9LcVV+w8dVdqWysBnhthWgrcS1SenHJa4NzDV4SUQW72mQWW5A/fyrErapZqoJEwklSSNkSzG2uUYbHAD4iMv68r12pP327hNexKTbgmyNSLQo7EHnh942Pr13Y/8Mju7xrcjcCEAqi1pAQpIEgq3aTLvYMzBSrO56du22HVAeD2h6Ic7htbMzs7Mmkiau96cdAs1Ry3lK3eCZTA8koaIq004P7XOy1BWAIjv1rmoByJLgTDHmOAkosBEqc4X0lMSdRQ0Aqam737Tsx89+ZlpRU0FKTSzaL80bpt75zVQuqLKaKO1RvfPNZT1M2CCCKN7YxVays81Od2fv48Z1Ymyhc+K+uSQgS4qZfq6hNb111Vz/qMC0pTfY10dCEFEkREaW0CkYh6JEnBTE79sSUoD93/8bMNo7SLj84O5cZ/SZumhtyqifIPT9QNYH7G9IKQhWBJqrQUSY0mSBhI65IfN3DGvfXnhbMtrEUwfuuPwTMnP9n6wKoNl2NjjpxEWNQHe4MUNLYGY18+Ml6/Xfz9eUnqpbvJLIf76ffKAuMGnswv2HrmvtC2Vmp4t088s9PQUtC9pKWRqyQt9MyDq0NKITf7l8tektHpU3JiTc0kn9nTsEikhp3lNXeNRTLDOABF9t7fOzhrsacmW9imXSk17BSK0PVLp17csvmxdd1d2PrZlGJBDK4AQQnVSUCUClIaEiRV+Xq+smQAVFqYcznXcSsUOdxdM/TX5ymlHZl0y47O56a5P/frDz+NxILUCqUyRKTJpvTV4hory6gEfuKNEiNBpFGLK+r5cUTwghQgDe54SnCllYZbr/T3nf7PNaGhAB4rDcyPXL3w6a4NHZ3r3nqvopXz7Po1q9pTzet27PtqxNRAjiB3MHSztuVSBw1hdPzkNC84R043dCKU/n8q8H27n72iPVgfHYK8e3HUmQIgiSiVad2kPpEk0jCT4eceKw+8tLdsstm3v5siVx42H+IWRdmR9Mpd+ehKzahUy7l51w9CAAJJqkHSEgwkLODU+Vc6GQf6Pg+cbWlntagsTg7+sH9j1+ot5yuhBZaYj5YWY5aSysf6G2D74NvjUYLl/N2BozRy8x8rC0B6X+fSvTciY2uNg/v7gY2ZFC420V1xCof4F4DErrotWL56fMtEghyeXmRJ8uLxr/XUupoJnoa440Sq2Q++WSmj6nEWENe/rC/kWu2JCZ1EQWjV7Fq5VHWTg4jY1OcvPbf50bVda9bt6QsVCzikEpwSkDaQKUlFIiFSICHJmKnalkNEMCvlDfeOf98w2NlQU5GlkseLMmgD0shgVdeH45e/PvbdTzUlsKxWMq1D1twePtZqDMqL63sooYTG5o1k+ie9KEDB8WLBIq6kVlOh9+vX13IaSmqlITVqp1/uTrXEww/sPkOJPrntybXdXR1t7R2UQSdlnnp/jJ4l4ZnlyIfUVpaesPK+fjm6/wLTgML/Q+qftj03oAXAev8QuvefG2XwyQxgEGUuDwADIsTeuCnjgr1d5Mor7BjKNuW7Gy+1T8vyr5TLUOz7x6qW79/3W6VqVKiYbzgeIwoDIsYlEq4guFSk8sXvZpyR2coHv2GpvALZkHv8kUYqktdOe4PhmCQiaNyNbvR5XwPsCEqXa00Aap+1M17DWfGEM5bI6KdbNzxxnlUAsGjvjZ2zziy033qJrRgAg4Y0GWMprSpnicjYypnNbXV2B1K1TOpTC3pu018KwAv3nBpE3njUJY5RLS8uNUJGUfLjgXUhVW3DDZ3EYWDCMqpLZabvjmOjh/bumznKhHipZuctp+MoVRZSK4I2UDKVWiWClAYgqVE0PZ8oINcxKvVg+PiEOF7evVl4I+9SkjROLBSBUICIkuTcx5+6mo7N8li20ioOE96koO2Jct/G1Zm21kqubHkcpIQioq1/e8hCyUUBbpF64DR6Sl1t/tU83iBF8Sp9vfzhEw/f2XUWApEvYPIypcWGD45QeVuh+lJekkAULxEJ+QAC3nV3+pp0dcMrbzzzh0N730tLpKuHINILFT1z/VUvqwcE/W2OSgt3nZQRzkhYygCI0j0GiDBABKDYyI4ONwTvhRs6k9HlpwvTsvhwkqXc4w9Xbtnr58oGqlQqVByPxU2MuJAqEUQA9Pmn1jsjczSz5+iy1JIiF1p9qRYLhOrbXT8tDYU4cLhemTZ1CGOfL2mAF/y5czdEK1n/sp1xBg68r22t6x24+bELKgBYdPDBrhlnZC6wLWcljuDLULI+jKamCIrI2Ib60oYcJ7Zx2C7LFrMlXdj81+LssWvOsjeT0WfWquWK6YQsij/fPV29dVe04HFgWI1qzaiQUFJBrwhiALA7XJ4sjU/M+yK1WsRCIdWQBFNDhFSQAjQkeUt1j8gPA99auFM0wydRvyMSHm8sgsIsjVIuS0ApyBTqK5k5+SW3b1VP8FiQhAI0ORRwJFIBOixOlce2dvxfSmQE0rzauiXKUUSOWnvtQ9sELyq+6bucodgOncpwGXjSDj8XVRzT87tXkTMzCswBAEJVlqJyeefQote15GXUaPhitZLP8AAETHlU6ux+6rQjo2z18gerr1LX9MKA8XQcL0j4h19tfFM9ANEz00Ogmz7xIwyMhKVEAAYRzBsGUWZc7MbzbcPAk5dUJtPnHvemZcG+MEs1Dq8Nqta360zJqBmVxWLZ8oMoZkQRJYKkIoJUcmR7x5E5s87t71+WGvs7VCIhI0jMLP2ot2pVqMr1SkwT45/3dur3nJc702PqFoC1t41xxtlLgatDnx3EDyoAi/pj9807I3Nm5CZf03hgQ0hJaqA5EpC2obH61DLOHrqsG5BXzFd0YctfbfE5ZwHGyBNOnYwKLHiM06GtndBVratPCw7PsE00YJRMrSAFb6YmOBul3vsKaTzWDDijBZIUGpBoABIJKQJFCTMbruf6AWDP3s7mCuubO0fueS+Bya77t8qKC/Lz8FpJ8+f50eIcjTIp7cmV6YobCQVobnkxEiIlFUQpj7nSa+2ZNFgL84Wp5fWfKKGISGhoyhqi3MUoWO6cfd3vo5OVwf64FgehiGcemnzmFmcWhAG5dAE+zoG7TopseK3/Tm5NDhNfmic8w4c7F1gOwBM/S0d2/PrpZxep56CrbSIaohekf7nvY2UFwPIWmSub3MY3Ix19FicjDNJiwCxLmrMX1uZpGCvPySzm0hP9uWmZ924lSxkfPVA1r3fnqQUDqMyDao7POCjmSITkXiSFDs6sd2TOjNz6V3tSZ3rQfy1eKAKh5IF1+6bDoGFxpZcxGgSyRISJz3oaYKszeeKnW2IZWdlXYjk8fs+ZGhcdO/y9CtgrTj1+bejIXGpg90YSsZSoVZOGiJpxMopTXQMY2PC9eUtOStswNmcLhqZtfy2g+KnTLC2Q3IZVN6lheUHkPTMfUhpVhQhnlOCRa1gmLNSqZZ6EAYtiLiQUEAA4iLGBgTxZvFTdJ7RFAgipoWqgoJVMBFEqUYWw4HrkBwjr+duTmMqu4rLzCD1BQiMe449xHAGYcoZptDtVKo5DVfV312fyZcvxhHQCjigRiQK0k5/LTZsfZO4xBhOyiuoClFBEJJSbW4hQgmFA6eJtt2ftxDTMthU4KWJQ92i2EzoLyFxOBiRtWTca7ARp1Dv1vKwyR6QovCLmMzwQMHUf8BzgMb5x910X37x6sXaGWseNQwuEXijrX/60oKxJ0d0uKM1s7fNLoww5fGzRIEpLxjAA8FwAJx/yhsGWfCWyGEUHezibjuLro9lJ6vK7ndXbdWreAMq5+XrD9ljEm+PQs+o+i4qfrkkHLknhXWe1Vkg5+4vseJEA29Gxe1Jwz2FQuoUGDIFq/E+6G+Bp58a/T/5i6VYwEwc6We8lp23dyn+hAq+48PK2jjNyqeSsu+1DZSnTaAVIIhBpYycZV8NIyFql4QbePDRhG4qwUpyt6cL2vxjP7YhsK5CeBTRMsl0vqu2bClLIqpNOHfSYF9pLjm1atlk3AtuLuSCpWnKEA4iu/5MpT5BKrlmNshApEg0lSUORBqWJIEmEAFHFpKClMXNrYnxsfAzQtrbpPQyfRlmK5CxFjrprEgUMXyROunb0WjZfLMNIBItiHnMpFCDNQm5sdOGzVW0r4K2AAnFqVvE45c4goej5MkWHLCw75GUd6+HSJorsbpWIBxYYyBVEQWkuPjCHKUa8+je1FdcUqgyNQizg8xjep80sB3AqdbfPey8Sly72JLbFnH630x25CMGRVxSiScGF9WRDmP3TBWkFFmVmWGxmhQzF/+7hQwCff6CayUZ3d05P27bh7AQ9u6ejcj27v18wquXc5FzDcshnFEfMt2qmE4Sx+9+utgylYuLBXs0QadT6WCESoL2ja8+o4KFHYSIVSCttiKDIkg7+vaABnrTGP/zk+JRchoy/u++EM7auqvRUGLp46JdzzsilkrPwyj1PHpFyayQRQARtmnOmOuFTECciCiG1unrLNk688mLB1HMv/dWw4oKTVsislg75Zs+mDjkzIwur9ERW2L5d8ZjVcGBaXqXmJStABDg1VavkIJPGP9jTsFIkguoRKUoFINNEirBKQdkKWAigMjU5fmPk+sgwGudtG74DDJ3GgAXgKDkKUmexSMhjQCCU5Xw1kc0VigsVN4kZByCkAqi+mB0a+O3trrY0q88BTJ8IIEVb2BgmeAaR0JPRwUhlGFAIsyHw5PRSFvAhjwGBuRIZXmZuxs0xD0f9c4OvWrAyKzMrHxVSSTyvYOdRDlbLO4qs96wZnhvUPKEREgsfXwQGFxSiqawvuMCGOPG7b7QFWBmGMlx5Vyd3w2h/ayST3dzSPj35LUNZampHe+Aqtui1C/OVcv7WzXnbcj0niJhrGhXTYzH5Ue+mNqRgbHzv5dpxhMJbjSgD6ly7+6oUPApAQpHSdSQsGXGgc6x+mxvZTz88etlfjtzNs9I2VFLAis/vXxc6I5c5tvm+Zz/4ToYAQNZqmKaIpD9W8SOhFVEs0wnpGsVWeXGuoQsv/8XAizvK2gq4Y8GGZbvmmW1dcinhsHgOjSid+TLwHNuwmG3ZlulZ86WyL6GW5djodGmKIlmRmCDvjCijU4FEA5CUSkUCQCqJojAg8isei1jIqjcxNnr92jCu4LROb7C4A8cnx+EoJVz4IBwdzxABw+MzApSVXZnN5QulhWKV8ZgDsVBSgdxKbvi7dzd1LscLbd60MTyZVqK6VlGlo79BQnHj35EOVyHiSs0UReSe8gQM7+8ykJqlyutdilHLQF9bh6Gp9EbFzdKsJKV8KLKygAM1ADxgW0TD+zUtBOmFChSs6aL+BhpK+PNjMtKQZrElzIAMlHPr5eL0eJtvmgxmLjzhTYcRbb6TpW5szVDVuvcOlqiYm54se45HrhPa5YrpMB5HyM4s7m3LBEkaC7efUa4Xh8iSSJesg9o71jy0e0onxGNGiQaMJTJSGWvkgVIDPF6b+vDgZxeWVkAa1Ng4hvZe3tp12eTs2kdeP37BK0oiA6UVgJQkYTIk/UoQSUskRQJlGwtWW1qcd3X+r8MbeP0nfCsgr0XdHXhmdZBChiFx6uzgjYg2DvhOo1YPPddqmEGtRIWlQKzEWKlSpihTkhJTP7EwEIDUgKIkVZSIGEISBdUojQIfiGLGzQngxsgwgCs6AJwBw8LKuu8wtL1q80Ss9xIEyAAKEUTq3vJ8gWihhAWPR0CMRAGSB5VC9pPNXe1tadTpWLN4+gDEMlSX3m3s/AMkSHtnLgmGAUID790k6tcX8gTwtxmQp8vzumZPCQy87+gcaKi9BQ9qcpVZeorNK1bzNq8eOLE+K+Vo+zdKLkIiUdFM1sNdDIVu/Mi3AouTPo4sI1kI7vJThenBmksygyVf9uemB8/czFC4/Pi913VwqrxQyGdvGZ7ruJ5jL9TcMOaAKH2y96tXOtpCICCEwYYjtWMBgOoud1Fnx6quh44nIhGUBNAwRJYIUMbqA8WQarfRmD508POeObGCZo0lxcnfzQWOMsiFu946cZkVUr7RgJKUJpJIG2qOlI86JAXZJhNmVBYXXJV7OZ2qZ77A68ArvXJGW4BEYDmwzUb1wzUZSlDqcAr96xY0kc4cNPy6YbLAdUyLLZUWcvmiI2QLLrZcd1mlhFRlMqaPUW2QCEjSIJHKlJIwIkgRINFBBVWEPII5Nj4xOnLlj6ERujw9PzNnMlts677txV8/fq1sdmkFQmSAL4qTJMiLFsyF4iwtlAEr4UDMIZSkOOw7euPCox2ZdAuO7Yd6vdz0MYKktPz6tkYXwd8gEpWe12EqDP3aJUcTFVIeH/6eQJ6pKf2oj0Sto12tLU31xdfx4Zs7DVbKHVXfOMG72j1eB7zNUywQln7wU/L3hDWv+PiuyZlwCOQ2vRm1A4vNm1kUM8oz9sxKb5r6TiUZrLJvIZ+mNb9lKPHzQ/cap/lHF5dKxUJuuu45rkOBMRvwmAvFJt5e+wA92JFJMcPUQZWaszEOZus0D63t7ly9putYIogo8m2pUWMAqTT2tzdBdfrQ4VODc+xPIeMWXryh43KSW7H/+AWvMuQ6AklKUsM0R4hCITUoaUqKyESl5Orcrr9Ke1e+Hi/0vy5tQISWY1sGTT6baSNnRqluSI/t3VzgjNdLPXXLb9TqAdxGzfHnF2gue7PMEkEKHNl6efWyElJBmQIlq1RplYhEp5ISQSlJhBQlIoiljkYqgR+wmFtjN6dGh4eIrlzF2KbVtGC2rLrWpod+TBstoQPLt/qsJHlyqkqbmVdQ2vbb1bFscb6MxVqccMSIuBRczuxcu2fsQLoJjLMVN47M83gLiOSagruNTW/pn6DokBXuRVmnuUaDcqGA+Vt8UVLxtbph41HYvTTS9fwxjlnt+zRMkcP6B+5wfmFbT4lxBu7l56241srRUDBM6F8XaG7WI3Nrp0Mqz+zK53stIT2BrNgKkPy8Lzc9bP6BqmlbUt18rcSmlbDspHYZSWr/aFdb1ajrdL28MEd5OL5Hrh0uFFjErOL141tWdVB7piWl7u5pzTg20F+Qpnzk4XVrux/YeFUnXHhGaAYaxtaBJPpHoQkqUx9/cylnBH+KscEf5sgsi9yal84NVIavIRMRiySFVNo0R0jiSMRJKrRrRIkI6tWyp2d2ZdL1yHe2Nch3PbKobSCyHWpUnN6HWxCA4XmPHjvUW4BXjzrO+mat4TqBZQR2sbQwP3al6EdcSAW425STrkpFZYpC1R3hlJaJSCVRIlKFhOKIEIRJSnFl3Ec1YORNTRbQ9MfgSN7ZMlrMJjSM/5i0oNniPzmlyG7PjfT2fOz/8vFeft6Lr+87PDC/uFSp+SLhUcyIy4R9vqa76+jQunTrziPDr7W1hvRSfvnte3etlPxBFbmot6UmR6OUxYmYv8OIJMlVNR1TdnJs/dD5fNhLz3KUxKhO0uN28s4S5RjAC+2d3S8M2I4CPooXUFBwacsVK7rBUFY+/qNye4jND8G4YF83nxaguHPYti5c2NA2XfPfHc1KOujfsSrtKubN+3S+Nl+Ymy15PgWOh2yJRd6dC6+u6WjPACAAAZkzcteeVK4X0o2GdLXqiU1Ej679OBCI+R+DUb2iYcgS1US/bipQE+T/83PWsAL5Z2j3zQyZyya36rWeV6miUSmJCAlEIkk3R4Q0kZpS2yQRyaBactTUzr9KrqOdA2DgXscvvh59EoJ7NgxYJzrb28gMIQIzNyQ8dPLME929xTqUTr1pWFW4dgAnNoqLlBvop2rMEyGB+B9mZqhVmJIsq/SwoGQCgkhEKpVOwhgREaVJGPkVTFSDMPDLU4uFm6NXLg9em6qxJZNlad68uOT07rgczq3QyWlozx+hyLEAocGSDO1Gwpbd5wrlas3iImEUEcUi+2TnmlVbJ95LtaXh5br+OXp5faEl+OLkzBsl1yurjyn5LxGkwf7SgkKNUiZi/gZfJFdoHrwacgTNX01BCFMkyCGhhCJ2xHvdU6ytwADwQtfCniePuB36I0rof5X1sYmV0+OBG+bkb78ZbShgsbc8ZgCaGnmzMzc9PP/STd22EJ142OPTYryw4Yc0E0ldP729K5OqOi888uHV0kKxUPEDDw6zJs2QudX8N5tWtWeIOggByJwZjW36UKXu3Hr3nYq9u7bRUy9PqZBFg9vfWfLup9oQ1Yn+t2m+1wizJwYrlh0IfnegaLMLLJvcitciL1VVaRIRiUQAiTLN1eoUTVAiSMJZdNTkS38VXuzw6iDXtuWQtIEkcKyKaXzQQZl0qkD359dfWbm61Oiha17Zdh0vjli5hMXRwZ79Z6ykhbVEm65WpSYr5H0kylKaSAIESGkKEFEYpSQQ+RNVH9UgQqOI6szN0WsTs5XQnrsNdosR5y1LVrvTvReKxiLIhcKnURboaX9RuiIZ6x5e//iOH4pVs+EJziiKyadT3V2deOj8Hw+kCV7ngYnwwmMtASCSqHNvXC8s6SSI/yFEQtH7+mFtvkYmYIoxcVJVRn7DgGHukzVEEZEjFJFQRO8k7W4nbg/Ls1qve9kj6/99AW1RSuh/lfVod8XM1IQLgyGM/fyYjDDkiVPMDJZPmrr5cpFPE9b9IluX968ePl1YtPsvnYGkNr/c1NmWvtc4gM7tv80XiqYfAC4vTTnMLViR8cPWrlUd6FxNAZkzsvHN+0/Wj+Kxfa7/0Ouv7r0sEiv33eaOR3vZSKhRY6C+X1P0uLnaPVouni94jssSJu7GwB0rkGWRjf1FqqxkEgUkgBiJNHUM1TGkJWyTPBGApJqjxnf8ZdpKhRwHGEfb1c8s6KgDBA+9WqVRej2zGt3J8RA0PPD290Y+fObpBpSmY57h2A3H49FSeSk/NPHtpq2/skQQBwNXLl9SoTJFrp2nUVYlpClNIDWUCASiWKaIKJjwg6qPAGSWq6XcVLbUcGJrJncHrXN6NOLsvHUFVu2e4+i6m55GKKKn61a+XCIlou51m/dfLNdN4oiaQ+fgmq5O0Ft3DqXaKL/dj8IzfR5nLSgUaTJUhaWVd28N0P8WEo6yxsf15ep4AeUiZ4Zxcm1eWVt37zpFJJQgPXcn4vjlJvthQrtYgTMgV+xb9fSHR0/76EVKEeHL2+awctrdffQKR6UFNxz20gbiHLkByWV/fbptmoBlJ0XLksrY2Tld4PlHj4y47KOdYxvXtKX/CpTpeGNirmR5fgDwmbzH7xy5FjGnb1vn6s4udATkjKy7/a+nY6k/R1l37+GDh/qj2uUjO7oyq9d81PArGsbWVN7o8DjMarc275VCH0HEiSUr09LdWMzI5XB7l4UrRCoRYURALFJSuoYM1ZAB2cYyIkER4ypw5ejz6b8I8h1FjwPI5Uu3vHB+1EkoGTPPgF14uX1N97oNKyfCAGRmwyFva+Xc31/sbJR6peo6VsMxWVCuGrcm6O1uvHg9IUECzRq1ChGV8mIPF2WJoCglCQ2KkYhEJTGCagAgnBivBm7dWJqbN9yg3nBy+SItWUzTMyYwmm2LM7rZBesOax9fX7X87KouzpHFiUUgdK7d/sXhK1aj4iURi4gFjX91dgHYcC67NZ3rv2wnomOduZYQw+utO+lVj1s6Glco+59CJBRdvbX5SZIgl3XCQAAydUZRzUCAEkR6PoktT+376FlS7S22eRzU1rX8qe1vX7OUXEThGPtXbVw/P7OfT3SHYBtfj9oDhoQzqwvT1vXxeMsSOv9yibPpQmnzd1H24T9u7c6kKXXPc1Bb+3MDxYrleIEf+1MVFp55Yl8hCtjRLqI1ne2UmN797gVFAyCi9d8HP/2xnPvvtq526ujs2p6V5cTU6HTg2cLM0HFVM06BxyIWQ6wEkRIvspxlk7v+nLJU2cgkjogE4iSVpI2tNZbIAGikfDuUggUUC05DT/1lcsVSm0dEhbaHXji9OPqgeOSZ8Gd3djyw6fY7b5wzsxAB2TA4eU/fu/nh9h6+3BO3A8euW2bUKBMmS/2bOvHA3rxM6EqFWpWSrEwFZf0hG2MVoGUqlQapVJCkREQVP4zCIIr9cb/qNIyKFcAyrEYxPz+XtZjnjbOG6ZlZq90yZ0ALGMMr7W9uZ2guK0QAAmFHO61+5OSlPV8ZdqXBo5gRkXOws2sN0LV9/NJD7W+JdCL6Z95rCYanDbNv8xsGB/Cdh5L/FiJHybfbVxTdkLJWrpq7qiNAkKse+ygS+qfRPUIRCSUsPdjRXWrPF4oL+5985oUBZ5H+dz3+Of+T9bPXHVL5gyNXfu/hYDZDDm8Gs3go0aF0If+iCtv+0iZTcZGfP+0ODbyw+M1rqck2xv3+yhKPgz0YnXsGC4bteEEozLzDYmmS6tluJPY9VRofJ+KTI1tx77Elacrl0ca2sdlXxSppvESamKQdk5avpJIiiW690ArAAwW2342MyzhMBUimxpIhIk029N1hjyOL3Nx/lKXafrC81CMQUSKJtKkhUw/1ZOiPC6dFHAmp4897H5ScV+ws5gulrp5VRy4tLsnIs6SSYLwib2/oWL5zaOxrrSY5KVEWL+JfDOav+b4+z+Evt3GCeZbZcBIDTqlQ/mxNR/vq7gNZFh5d0dM9v2thz9IVx63SqlYCGglpSjTFCMpjQUggEVTIDwgIIjgN3y7kF0p3ppYsaJoxTE/qjHaP27Fid5nHAmsPCzUKiQCFCCIQisS31roz6laDPoyeYsSCEJ93UefqTtC+uWMPnXEiqLzKWsNgz1J0vWibNBk+T1CC/y0I9L+7r1cmiJlzGF4WCiTYsXD+rVi9aFGCFJFDb85ltVKGSWm51TVv9ihHKywwuOqhtbT3kspg41Dm7bpnzSzm88dRjjhF8nIk3KsSXBTH6u+FzjKMIvTI0LBurAK59kf+fVtkG8LXL5Q42IPR/ui/B/M1y3Y9liwhivYrE+WXXvmITisWgYAxC1Y+cCrWxtCDgeZ3H5oKLqUmK5SpKs1b7lpCApTwie3dqzJ/PePs6fvDA0EMKZCkkFYDxjqSY8HPixlnmWT2rLJUnONB3yKKQSKRpDRqyBBBQWpjySHwJyrS6gRCaXn9tc7cg8G9Qtfy1es2bH7jg9Oh7w3aAGK/MqFGNvftvXN0EnENtT2owpu5cuZi8lYPZ8afS9LLPFNivmU2An/Rssvm9Wc6MmjveODNX794bUnnPOrqWbrijftWAZCaiKBEqk0qKY7CcfgBiKKwMjbhB64TeOS7gVe4M7+4kJu2WpZW1jZXDZN6WNx0bzgde357OPS9WhUnAgBxnBjiUodtt1SFhqB/OxIFogDx6e6m1Z3rzlRP3ncCA6tbpRNsjbIUXcN9n0dquynB/xbg8d3duWpFnIDhAfBFqUpITZqZmj6qAk0VAM8h9NwYa8kszsrUXLpS2NDymSKh/10l9MjqVGb/tCLGB2Pkhpjf+LPMArGl+GRsZj4pBQIvkwXMBYEv+OC+NBkGhUIzzTlTwfDAvXkbTo7pbFM5s97j7AFkgJ/pfulk/6xZbzgej8qO8NfJEmRyTeu+I1+AyGcsnHvglJcGpb73DS1PSrWaNLUWVNBgs1rSRMnky89sWZMhevAWn63cuF8Rup5OlTbJ6I1fb/yyhnHWhLu1J9XlNPho0EcUC8QikaQAbWsNQSZEGhT5FYJ0OpWACj9b2f5g8K41W948+NNVuj4cacuGEWfqRD6qabjjxduOI0jJ4faqDSdKBReBmGONOHf1l9rSrfZ5AfMaVmzOeU7dOLq2I9PcufnxlV3tVOzZvG3rZd1QaaQJaQNJIkZ1IghRpcAfL1f8AK4Ds1ZdsBr5UnGxVCDc2gn4XHaTbloPsOD0+nbhyL0RPZz5J08ukQIiJNVvjWclqvr2/J5gLBIT+dGldZ0A1nTvGg6Ftil+6s1Ra4TdiTHKEoreD3eqLr2mSP5jYP2mOkejkIoZHl8gz8zJzby8fu5x9aI56O8JUiTUnFWRdxVzi+8+a6Ic0v+u0hhOp3Zd1WDx/a1uKHzp/iE1iyGfmcXe4pIAXQ1JwgtDft3pQGcYlvw0ZGq/Lu+QqwDyPW/dzDZIzvXzB4DhC8SSdVv2fX1pvm7WLF94RqhMebKzKa3Waj4iA2NrHzzppVHp9vOqhluZapUmE5Sq4mxSYUqQJJp+48Tv/1rf5lGOAw8Q+Lwz4q87w7FJRJpAIVEa/9v1+p4DWzzOGpONv6tcFZZs9tGyQCwSEUHW1TVEBiqBRFCdqFCQWCO1FbL8+oICfwA4K7525srARKqsI7IZsI4RAaqR3r830gAEkZ49/kdyIXFXTexR1P14TZpanEoCRrYlygUvoKm3Hu7syLSlCZn2YsHLt2+48dMZ0cAAMiYNIykRiIKQIvjVoEIT1QCAaZRhuFF50SgtVQz7OBJ0LcwZZw0wpZsYQ5Nr9zAc3V93h6OOvtuZaar04tblgw65JP623e/xRTEGd7yJx1at7uxa9+ZYFJAhTSd6Cy1C453sMEFEits91UxTkP7nPVwFl1NkEgEjRvXVvMKrOVc/7Fk0W/T3hBKOcMSQVZyZD1cLmxvdBOlvBVAIhoLo/Lr9U0orKOt+F9hQSpvP+rMZp8Rp8RC4WGD8VpKQz2Ca+PzXriRZBvlO1/qrUsVhFcCp4+lfrMk07tse1jxHCzAgiFfl3f5g74Evf1ts1M2ak9jg6FHKE2VSAEVlgZiPKFjzh1NempWj9rqbt68oQXtFpYDMX0XVUxIQOvvejWjul5d623LkEceDg+KP6ubAUGzSBICWqXLXNq5as+Wlbt6Uu21ZKsvINUggkECA6ihTh4xOBGRcnSA/TK1WmkJ5b/O8PIfVoOeC09bZrMh1KIliInf6YKRYjiAih1HcbpZdhCixwkFZiG1/vDpNqXSqeyzxAuY5PF8OI2/8y5fWd2bSy1PXv/XwLdnIyoS0NUgE4jAAohCokojCiALfJi+IeLhYdMzS4pLhBj0247wJzAA2s3F6HH5OTlu9UTbghhDZ03d3jSz50VIaJ8K0wT2fN3wKHjTs/NMdnWvWvj7JiBKjlR14tafQGhZ2mWbKEUo4irjQXrMUkYqB6aBKLhUzfLFcm19UVpq3Z1mgZRIaIRQJfazNTs+9VvzwnoVy9LeSpsNUxncnCxqQGoJPuwENBYWH9t4yGSFOjwxmhaI+Q3tBoug/4C37YEBnJO7Q0KCVioJqUP6xs1ZnmzMLJ+G1F/g0McCXqMrahxYuH3j/s/Nlq0GmE9mBqtbIE1EmlcSJxAlxfBRI9p1maVqW6isLs1IU6ZlKBar+E9Sp1Z3DEzWLj367c13fvIKXe2A4eUftzYFhYWQiQCaVRr7XtbD/qZXtzZDrvKlcHZ/GACyiNBFAUpMmJJU2ZIkgRRSnMvQRRNKSNhTK8rb5BY+bWeW6v1PS2KyhlVapvflloMn5cLo3Xiln/p4gQdsXJhxh0Tmyuml3g3lBSMy7aXGWvzHwzf7NmXSK0ikAPP/iLRUMp42UJG1JJRBxFCCkmjiJgjCKSfCEKLIX512vUsjdKZY27YsWkxEWFpfNU0Y0AYJhfMrs8EdCe8Eo4TC6MTo/phULMf7hpt8XOEXgWKi80rGme+coC5xQaaOkHfpHF0dLWEcqn6EsoUgQKUbs2yrDkWIgtEoiFvAApamZ+SXVBceVtUyOzt3pt4Q595VLKk3OtfLGHsLR3wqgAugQVTh/m2lIBQ0F3ujIDddb8NwZ4TJClAbArEDUa+qt1iaIBHyO6QFvX/fFeFbyvr4iE/OpGvAeOalNtvm2uyne3reqz5sehi9Ou9k57XJvXz34/ifnq47VoIB5XI1myjBBChKxSAggQL76bZUGZj/laRTJGZlKOaS8u+jXZIvi0ct5RzqKB88ffHV1b/HBIAfOtkajA6OJkSmgNEl3/aG2eT0rkG9u66LUJIZMRCwSpBIQCSldS2kiIoJOa7QlMjZKxeH1i9u8oHLg2HRdA9nBkiGytYB/NbDncjE4NLReuwhRZtc+ORuVwaeZNNEp7vkAROV6oIwPj01PXjnYnk615Kzrf5J0QBowIIJU2pBKBIA4IoDCIBKBTyRAIPI9q1K2nKX81NjNXB7BZrXMGw2gn5yaASOidQWXF426sVlXMEoOLP0NL1xfk0QCoTh7as9/cBq45NjBoY6ux3ti5lqB0koabc8saZWxeKnKQAlSROQI/Y9KPo4aFfEiPgMCiVKTqx1QDymBUHemQpV7szLrEqiU6vQbVcv0dwIoBDrUJNZQ0M1SH3eBDZlKqw6MznqWiDMsg3NAYPlrU4EqQSRADkwPcl1bL8lMxKG5XBYnYEpLE9HK+o9Ja7LNwqYKqz48+kqR8alj+FJNZc/Stn/X7cmfPvTJL6ZjW4gCCH5KkYAohXhJnEgoQMCsT5SbhVlAJMFmpSIt80zyjtHIEC3MU73FSBntiGz12skN/AGgwFHP6m0fXoiHRqXVklLIFPbj9mJHd998jwNo9JSyVJ1TPSSlSSwSEAlAEimtQJTEUSg0Aj9KbF0BNXLl0+eWTHUCqhh4YfMVY3VGYFjTiCADUcPFoidHtt4HubK/xvDw7QELZziuzV2p9LoJEcBzPVmYTPRg97qj2cl96RWs+EtLI+uQJQUNlQCxQIyIRExhREQCMVIEPrlWacGol3K3b94YuzUDNkQ7WowT4zMA0waApdVF45Jr0/Sx6WnX67qywtKBULtEyPCFia98B8ETz/UcS55b0/2xlbCAYgXrxPi1XV2tYoK4BMUHSpCeS7ASECggaQRjd1NkErEIJXK15lpIAGVfiCPv8hua7t3Kyc5JT1OlKHNqo4T+CQDNlHIApVtLfWKMbFi8uGzndTvrWWx5DIB5k5wRn7GrJlcpFQsFuWnjhRUHx7IQR6JDGRKhgDFXMrof7kqvaOlnic2y2p3ubsZ7+N8jtLdzGhi43PrTsR8K+r2bW7U7Pcd+bzi2RXHAVHVvgixB+geIKW+WwrFHbQAx4Fi6fkt9JS8jJVEm33whrnElAcX6fqkIaYkMYF3lWcZbjpzN3X38L+n/NFIZ1zXKSrLlte2l4vzuYh0kyM0er4t4KJkmAkggUwFIIgUiojQOI2lEIFQdpxNJOh08sn1+MqSq5fIbLxlrKCMQkUY9MoQaOA0HHV/bqzMuInV4P8axgARBemxDarfJWeC5obg1p/ihVLrzhe1ILcvZyptKGg2AyBoASgokKZEAYgFEREiIYqJUJQHsUm6uPJ+fyU5TYZEcK3Z0rqN1Xq8bG0GdAeYtHqteZ3V5h7VSCcjhUmNvtpABEIiqnIfBE+b5bkNMrH/hNo9YDLLOHxgcObYiz1mL8sUokvZQguf8pzOQ0Gm1MlEKMlBcShukwNunzywVITRY/bzlYU1Fbs7VK2rVJbg8Tn9DoAIoRAEBoNlSYFklg02O3NDael76SWYBS0HCAJ+Hi0UChvbqXGWCRCT0OIBpAXW/+rvJQCwNv1GKBczvyCxXOvXA7s/2dKdXkFv8r8CZTPNVZxN8yXuDrvyPedPBv+MInxwFD/Z9W66yXb404lhoeJHH9fAT8QkokwJI4kQCPiLCo5EU9CyAmXFtOIixBGILlVfytMkyaeKGb4I6lBREanLA06qu04NvlThrcXI2dccb57QjGroThNpCSWNTuP+V0DWPOtu8XDO3LKvUwBuEAZmIGkGKBFJJiogIRCJOjURqG0pKRKzo34/8dPVEQJUCuLfhvHY2S1C9WkAuFtm3Db9/UqxN+GsAsqo+W5AFiLEKhGNtR3jEAng8HjN0ZVsqnVoxZ8uuqaQOiABISkUCSSIWABIRQwARpYkgRZ6Rz83OlxaKc4uVRsB9tx1gbXNrw+lYs45/HdMbzJPWHcfKt7FZ/0SmTCwQiqTxQoYHDPAzjYfBCPfId0LnjW9YHHEIHVy7eLv63Sovx1qURHGAktQPFMl/QnJBMjBcpFTIEuSKFJXWS5cPrFv1mPp8hKOD5a1Nj4uy8ooL8zO02XkF3j8BoKkCQPMkCymhP3OBDS/ftf6rKCNYwseGhGRyEMWw8VllllImEYu8HK87Od6Il546nbrsw9H9J/IzLpXGJjqU7/Gz+cHXO5cBz3XvGc84n5ca8a4dl5S9tb19OgRZg25/CAJ7Po9roeou5C3HrvvMk/xYV7w0IVGWABKRUMAA8MV3nBbOFcELwAap0Un4KAhshybrUpJMius/NB1bSQjS9QXZwplwdN881urkOtvf+CFSayyF9yNpiYy2SK3cztq7FnSW2vIe5TjMmcHuU6khw0MASEoEgAREKaQigAgaIJFqSDRSMk1IGr3w4WM3zQRUMdCqk9KZDMBJDaWbMAQhum8b639dU6CWXoBQW9endwZOWEgE6dzmXhUzCpn0JkiPrk2lU2milXT+TwaCiHStgUwgSBEhQQ1SiChOE1AMf7QyP5OdnV+sNTzGhUyYz7lita26d/w+P7qnxiaMlsWP63Ou0Gj/2/W5ArlYwEdkgAfAYNLgYTAsPAKR6hvgUSx0kD33e7VyZBnjrFUDYZxUEgfqPkLJfyGvJFOQox3xcpk0SZ2ZlT5i3r1p89xOjfIQpCx2ljbU35/suVJSfC0r52pu9TH5FwIFIJpTklpc4L+p0MomywKVHjlQyRLJAjFgIzOPS7NSE+PPEIodVOCT4DmgUdvKw9UMhHSjJuF3FHTXbFobOsrzzIhy+ne2r2D+G3czjXEHG/Hiiz8Gzlx/MT8NwBfdtGxtBw72/Z6tCplOw3Idk3mkl17pkEhl8kSZVCLiMwAoUv/235HkjZejmAUsdebYk4NdzlWq1IBcCrKHX58NTKkgAR4pwDiqDo5dXMnRYuRW7T8dsSSdrES6hqwkN9DPvVLPglIBoHyuDk2+plwLpKhmIBIiUqghSkkZbRtDEhlLrLJ4ZO9KskqBg/V9EjmTDTRBKtOIENmgQzf8oeVmtkJ8AYw0/f7nCdOa/1gQl+GZWc0ZRbFu5Lg+n0lTauUc74TVIBapJNKAIkpJ10pKEwIgKBGhX42CsVHYbmOpXLWYkAqSKPC57LBqXXbu+PaDh9v6sWmjzTC43b9y2PuiZXnlziUBc/YMiv/ZCwFnAeBHTjZMVFwavnE/vbGjk3HWqmTlt+MTU9WQ3RGm3H9EUoAcLHnDl8ZJVFmFpbf/qfnNvb+86QGVPIjI0Q8NrY/rf3gzSvPzMtOzMp5QFv+ssCS1uCJ9ItVBjqycsDNGGbytd/dgRojMADNDsfBEfVGWSn6G2hc99vT6pYXmeLGntzPXIN/3wbDNQgulcslvgqktDz91Vzff85NKVM8/maZ6XufW65mG9EcljhpeWPd1xTj7x+bpYECg6PR4cWc/sOM1TFgeketFCPTw+pUwACC+2nHkEueKBhG81JxDCIccNdLEFIVcGi9b98JoYjAFSEAoqZx/85Y/tJFx1tpkqw9eYMmWZOsaqd3XRY8K3T2dxfYC2rwcOSN342mV2hqtZJpAAEQEQCqiGpVKSqW2zcLYWjOWM9tdUC2AswX7AmdmO07VkISmwk7D+Ne3DTc0UuFFiORXGocMVsdmLUwEt5hMWBhzXVtU+DyVTqXvgj16Mx4PIopFqupJWNJKkkhSAiSlFFXDKAziJOYJxVxIAETELK/buea0Ly6AfdMNXsv4hAFWf056RjbcHc8aHSu16jO8M3xBxfrRYcSJUcSEB2FM3ZwP1E9rPQ7WsoH10/FSzfXCspsPfZQlf0UKQVRQAF/yJEKp9npZ5QND50OPPLD7iRKGut53tDWUF2BejjpFmVwYJXgO+TvsBdDiSuObVHsb4MoN122a71BGfsErv2kzayEfzJDuOQdEITR2v/DKOSgu2/rpma+3z2O8qVVv793Sk6vnLXrzT5NRctPYr6KUeOE5wdQNz37z7dMr8r2U1ypaPP5Qijd49lebYYyL3+nwchyMeysOD2tLdPXZaRKlf9zxez3o89fqlu14oR9TI1LfrOoASaJcJpWIBAyAtHpyJ1bJ62NvLHXlLIAodknjE+RJiWe2/SosR0JBKkE6+eviXSne4GCt1tm/qFLcaWnN33neo46+no5iOxp0noqlZpQAAomoB6qfJlCmGWMbev2hBuBe195xZzIBaZk2dbJpnBjp76jKTokT8C4Qpcl57bpF22ph0YoFJ0UsIK6Mhg7fTrWlie6i+D85UgniRCRSg2pgCAqpACUxEAnyq0EsKJEJCZIEECXEPNv0bbtda0smPc471uywrJ+cntWvWMxeX9TxsrHVN1Eq/x0IMmdCwVAK4knMdFwplA2XfdvPOFjrkkvfoyfm9sbKu7XVixSRlABBESQkB8FIESMWxWcUV1XXdTf94fEn7n+uEKE/Pw30vHlSW1F8LUstBUmS8zf4R5IhjDKU1N6XHV2ZlNnWv/3EURFyk3ux54qQ0qjz6XPKznZmsZlFOfPFYHeo7oxEjMX+3T8NiZGPu5rhLP/a5YGL7/bmeJ2uVy6mLvuER8tSpSI+Y2aTWw+el/7BmXy7S1ohuvOv1Rx1SuvP6UxT2VEqeDkO9HwwkFoiurzB42yqGeALRJKcIf/etsvpsRyQF6AB3xF4t60DJDKUSkQCBkDdvnZKIY3JPg05iNHpVIk0QYbxIH1o6ykWOaGSSgqQO3O1Yux+j7OWm3lXfQmk4IYe5l7Oyy9c2llsL7YXcuTIXXNSuT5ktKQaQESxSFKtJBoINFfXCUf45pFpssoh53W/PeRMO1Cp1I1i3vnJkcG+5sLLiUL+RTBiqbzos9mGuWLZDHmsBGeRIIvppefvDpztScpjYSJ1SglJRUSUSiISQBIR+eMVH9WIgjCVQMwinhAh9kyjWoEt14rVbNBP6BfsjlWb2YiI+gXT93lXcP1tbf/eiytxf5DcfxAMRCIokcpeMq1Kze/rzxFraeK9oYRi1DreVJtc7aAopQBFICrJNPorXiTB+EvFtffuP2z549PP/t/bhTg61tvT8aLtUW15YX6yRCziN1AWEQlSTBGoQIepNFB47dHOVNfmHW8sXlpbxtxzlz76xUyQRsW1J6KsYTk4hOiJ40PdjUyVTILxy/5x1U/swI725rzXB9Pqtfd6ORh4bt6m01H2weBIpTpBeKZ73YHTXi48MpHvTUNLJdnVHV6Dx78RNrtqN/RKZ7Gt4OXmvXoptLVXN+SmQyCMi5ddG/L5fVvrJdNxHcyXAtdT5R0tEiQgYPiYMxwk/1s5A9kYd9okiUeUxiOufeqYlzCPKUjAL1Wktl90sNYLugf6MZeh3em2HAd5xSU9xfYieTyxK5I660YkIgJSDalAqaQ0EZCGmnOko74/f++MI1d97rV177rvfEugRiZg0Y8PD3bV5CglAuZChHESRb3O7qCZwpLpCVLEExl7XN/akG4jSjWnaRl8IMYrcSIViQg1AKBJRADSpDpCYxN+hSYCISmOWBCyGOTbZmWBaN1pW1qYm9HrJqdNSza0LljM82hamu16p3P6vjUu2Mvl/DMMgFD2wh/0hCTS0VzeMktlb3hLwWMthspNyhKKiFF9R3XzmqBYbsmAKDII+rMF8TJpauGdxqf/tHb9+dkXXivjezu04ovnD8qLM1OkAgb4Xyn5E0AByDAgJj5Zt3bHyTNTGsBuR67Y+j4e9rywJt1q9TPfm/I+w+cAiEX9htc1N9KTE+Kl6revBamNv1vHm2OqN9joob01VcAA1PHEsXGbfQPDVRqZSIDo/uSJ4wPWr3eP5bvrexUAFw5uTFMqTZmurWctJe9bpM6/sbaL1qzu3NVf1pbI2GtP8WngC+PipbKUwmHvjtezvrF36HGt7URCEbpwSSCemJrpdkIEdvOhnjYMOIM7OaK2HIk4Ll4SJ+nsf78qUwpia6SOAhXpR/OOXPUEhc5YlOX+DRH0711AZhauWLNyZrJDCdsv9dZKUpoAEBHFIuJSUMJBAogjLjU1hSSOZPDIVEC1QFGcsjMknkedAnFALhPYDZM/hgfaSi/LhPyLEQhFcdpOq3N2JjtnmJ4goliyQOhLXa3SqTQRNXGs+C2uhEi1FAjjJkFJzIgIRPCsulkzTDJMPwYQMT8IAd+1zOpiqehYsaFlzjCt1+GscWF5Zcm2bMHFFYe5b+C9zrf0c9eQK2J4wPABRNJ6T4i4EtoenzHnqWiX9nR4vMWMsFVpS4YcEdmhquYXoEBOSWoKfShIUgBmFtc+edHV0/fF6VO/nJuCn09e/tPe0lpfdj1TIxMyAKl7lFAkv9Vh29ETe94fGBOOiDzeIStj41WpzJNbVzdRW+eWE6XkH4rh8+YyllQmbPTkyPG99faNy4pE+eUnv4epdROH+jhYkwwv30K42NHa8zRhjnsdj/9nyGQebmeoRpsoFuHM9U8e6wtw/PYw351nlQXwJw+tbUsTtXdtOb6k72cm31i/Dmu7t343n9g6V9ZPi0gqk0OKumrEteXZ3PAGA5uOQPgoSkcSheLu1PRECEze9tGSNHfUF6A9ijiRBOMkpaUfhjKVwteUGAGlp29w5KrPCKRNu+xJDFi5okTq6NY0rLhyxVQ3IDNzU69qzSRRSokAIgIixhVEwgVRgphL0tQEhDTin+yS1UQYJ7nyU7yNLgYgTQkXqjUvGvU/R4c+PMpPiRMwFwJ8AQrji8c2MJejuYoZCEYkiYQ+3Z6mFq0ZeK73RFQJo1hLkQiKAXBELIo5iEVxYDWIaqiWax6LecQo9BEAvudYtUq5tG5fWV4yGw3T+hkzmgAX7bYFixXWAsvvelo/rQV80fHLfAYECCiKv+UMObEGjc542eGpqnOiK8NZyxfY/5xx1hEZ7VpRAAUgKppkapFIFShHTV5Rc2f3p/5jX5++cH9ShHqbup63d7ber71VmJUax2cEvOeE+1eST/LReOhqNSzxhQ2OXAmPj2qhSkc3ZprSqzcfyfN/Kl+SpTFA2JOj3YXPTVUFmlRV5lNrJI11lX0LJ6MePiXIHjtb1W1evmPF3hs684B76F6GPB7kWw580RdAj93syOW549sU9P7YtSbTlulc+/SxBXU/O/rutufwxOZD456tf3ndtIhlKamqNE1W7fCyw+X27B4FnAehYxY640Ti7hQ6Y+Pr7vusL02+YwzulEslGA9Y6vsokqmKAi2UiRPbu4esDsAIEp8H2AicUCw0WkkoXd5AabPzYx2jlKtPKtdL1ZAAECEJQbFQEiAiHsXCAg0MYMnYU10yM1cPsVRefVoiHlngZJOQraR5c+bXj9EvHdVXZCL+RSGiUH5/rjRfuJPLVywmGJdRLMXn6bYWRC2A/MJ/BxNVEWsVC0QhiyPiQCISAHHk2y3KCxUrjDgQs4j5AUJiRLCM8qZ92bpoMU3P6NGyjBajyYbWBfO8yx8Z73j5vGdiL0jGZIxAiIii+LKVQ4dF1tSkW/19bNEf2dSWBmp4C1GRem85S+SIyBKVIIU0VaCpQpt5Uhliojoz/+6XwVfdhw8e+cedKQg/6Hn/YeD14+b75YXqeBEjFKtDlFAkqFmiuaUIkSFL5Mhq3eUCK+OxISWFKn64LpMmos4nP8/G9wFxaprPMIRwYNvU13S74ErWteaFsDSWXOWDruaASfrHRwmyx/anS4rtpWVvXE5dxqEn9k93spRyxdXHj/Uk8Z8tJcE4tWXN6q61jz//n1lx/6L5tX9/+N3hV9/9bSlp8Mvj0wCMSJ6mzcjErIL6L2a70+31hfcODsNcuE4khonuhE1u+b/TXpqUUej4x3Bo4rIkPkGGCx7aH2uJINXSIpb2hS65WjLAlz5yHQUOyXaYWkZJvXilCywxgyDrpssq9ZJElFKCWMSJZAFAsVDQUNBJK1MDIjLu+SmqAQM8BvhCkViSoH6y740No0pSJEG1ZoVR3diPkfeNZZelIqGAfzEC5AtEqc0T5UI+h5LpCM5UzFX4Xrp1U2ZVZ3ux++3x0E+F0gJJHITEwBNCHAHgoWc7BMs0KoumH/FEEGIWcUAQkQQPbbd9EawIhsnpKfOKHZZMlvU128KMeS8Q7O1+/WXN2Dc+rOWLUQQQF19oObAa+WyuzKdGlxzzQFu6FSdqHa/YWdpgnXXTKMgHySca0vAk8dJ4qUKbV9zlHHi+Bx/s+GVSSHDgzfDocNez1oZS0MokApTKN/5EASkghSy5+ppecYGVsmFAKKkw/mp3Jk1tnU99Nsn+oXzeOIeZN0kxg5Pgvsf08end0uKbz02hqLE1ezongzUrhCMYDVn+tnDe/L6Xvo9s1gnPdtwpyNLkvzhygQVgPXxVgZ1nMvjkexsf2fTcK68enYruY8Lr/xsw+/79v2yg6pvzq6ZHoc3OywcoqHjybWnF5fPiUeggTAIVArHIJsZndrxxSRrWA+DYZ3HU3ja83xwvS1LlbNh0WGiksQYMYje4xdUGIL7G4PZUKyWy5TKAeGYuJDMXTCMcC9K2XaqZUZKI0kTEEJAIPQoQMk6hihbKnjXaNgn3w+oAZK7izLkCEYglMvm2j8WzGUYVUqBaS2tqaGz0x+DzO9dUMilIhBfBiCViAaLo0meTi/lcYdGwmIwEh7bfTLch09Yis+aJXct7n/tLhZJgEiGTACxqQhQG8FxyPPLJaZjVJcMJYi6IErCAhFQApCLmbDusZrQ61ub1hgU7AFgtqxuwZDZ6wbfR078Q7CrOSZPHoRhFKIkvMB+YpVv5ou9lq1Z0eV061arQ28VbBovR1fmOM3YakoIcmYI0XzwjiJNIEyAlvfRxf2873n0LE3ZydKtnfGKop+3F455n2mSpGGSiIcr9LlWTkqllazpHZuWs700UpGYXnnsgk0bn5o9G/X+8uADnCB8E3Ib+1oba+tfzwRhrayZ2FydVrjshiBgNfLOhlx5+7vh45jkYe9V4q7zsqe7MQJL6+nyBW08rI4HG2Ze3vf2f459i1L+PCW70l/XwycGqXEafWTEdgnjllWtFxVhSWlHbPmtz7PjcGA6EyV6JIE5kmNzxUaSNY4At9QZZGP1aPdyTrMyuGzxz+HRidKIBCZXqj8cCl01VQ5G84tty7g5R0WvR+q3rxshZOGVAxs2Xa0a6AWIRCx75rkdA6JKa7P8975ow1riBNWFA5qrN8BIL1IyALxCJ4zAhae1jC+KBUQVArZjMsf7Rse/d9eVXtZiZD4oL0RRflolFgBveH5rKFitV0+UyIdKVnW0ZdLSjqePRL0aeXndOJxpASpJCH4wo5nHEPD/wyfUQkNUwjZpBPuOJIAJi32OJVIDgvmlsO5fnDUbL2pbZZLOvIixbLU6H3bLoDDr3lse29OXpKrk0XnJWCtfnA+bCTL6WVEwvqL2ebkulwcC9TZ+vZq1KbNWz3X20x5GZFtEys+IY4IukOZlqvNXY8vLDp/ThGWfdpAntHdFPDne3twzfu6SQSlAu6j0vVSGandCyNf3R6ciVs+58rACpja82d7VT5+YPhl35T8QoEsGQ8Gmc5l/Tf3nd2tZrCkQ5Umf89TxnzclLe/2UIHLHAwefWbNxyydDOuvsjPR2tb/oGF5dklR+fkWBbSdV0sTYx2//OHvt3Nnhxn2MNzEWqMkeeHoZdbJ/GhiJMj3nRmlF5c1bt2sfjzjQ7d1yHwXCxF/EF4uAK1/qS/NGArAt9tKQxe263Ksp2kczB8HVX2MjNYBEK3frEUdmGdVmQCCSJqWV9g6PjE5kl9hK9PDW0FEwZUiDu63XFDFEDCDwyHU8CrXRPzQ4bZshG77WFlINauyjeQJEEcRJpPK527/QBEYSCvHKSP/I908v6qrKSuu69KNlzEWUTjTlpkhQtOqht86OlkyjZnuCeKKL2zNAe0d7OkVtXVsGxO7DkohgUhJJ6E8EISMescBzwQgh8z3bNLBkWE4QcSRNYL7thRELPQeW6XWtLM4bDfN2l3VlDRyryzbrqtOx6rB7DzdD7qXu6xlqRZI8QRovxUQsNAeM+Ry4ZzGPn+9sS7f0+n8beZyjRQxeV083eTtGnLbTUFBUFIIcPEYoQs3VG+WVdzs/j5z76VBgpwK3+vUTI+9fPCrMVsslKEpQ2CihiL8DJAMozWp3pZeRK+nBM0xLBeD2/vVrVnVt/nCwLv6JYMUAmJk3SU2EAr7FyS+93QMm/ylLzhvdlpsEKIpbVjmCiOz4z/vf2vPx5zdFxuHcP0aMKzMT1gNJ1ejpyQJbPlMBJ3TtzJc3ZWno0tWqvH9xp2e5Lo/Oi2Vcenz5NIgyikuhvOLm7Wq8W9/wftW16d7eCgWBBIoZEYxj0wex58YxA8CDxSWhZzBKdJfiEq6890eCgeuBlgaAIE0H2wIys5TulbPVEklTLmVklp3svXh5bM7hcjn4QzcEZN3JMMj4eTMkQEQxiBER4AdI2GT/AKaMNfUMkTs0vxBUD+AtCRvzRcLzbOM7LYKVhi4OD3Q/b7z/qHvaT7cqecxFrBiq8+Wy+NUd6145dcexzLodiJj07PZVGbQB6RS1r/+0ov4c0RKwEKEf+NUgCkHMI9tyAsBzaov5qQnkFqsNN2A8EUSEmAWODSLLJrLM7Q3HstViNMGq0+4EWEO0IzqcrnXcD3sPnW/v5GemqZRyGWJiirJsab86d8fnHqNkcXu6Za7Qvc/+sqSFgLYSFVj/VUfaTpUUQS5ECnkiiSwxObOo7u6dt0PjF64ejNwUIKHWb1/7e1ofFKSnJcSJJagJn4MJhQB5ACnFkrtQYtyV1fV1qIUCNPv1+e6uBzYfvFhJ/oEYeeIMS+ZBNBjYME4Mfftu2I6w5DdDL05KXvzg19EZjG58Rxd/Pn8ryjY06pww7bHe5V0uhbW/v1Pgmo9UABYAYujsvHYmhq4vivsWeEVT6WDW1GqZ8NNlU8bw5K09j+tqqm5DbR08anxp2fagFw+DAQ7KGRF0Mf9CL/LcNJwAbLnPncNCpEkszRgIn8Yj132tjCVJxv21NkdmMGdk0w89f72jCvHj5JqcG8Ww7/jpn4ZzRsTlchq9sTUMJrohkPaLhSZIE4iIKCZiRASAhDl5+SImpG1o4C49VCyEAZlVi+G1sBAx5QlEIJZIZZh/kYVlVDNkxYLNXe4d6O182fLPiD1A6KzqQq4bQm8rs+SJXas7H9l1fsF3bPKTmOv8i10dbemWq98pCmlTWKJkgirlqL7nWACRbVaKucmJ0eFBXM9X6o7PYg6RADHzPddpmJZDDbOy5XZal60mo9nqWHUCuGDNuWZ3oHPL6wuEIqGRpzevai+pkxNlcoX6UsWsa3baSBgH0LsxkyZqyxe7ttxzX3S1EvcKxIm1751wZI2UAgGQIQA0B5gaxAmK5FRN+rXamgevP49eOXnMkps8wVBbZ3dPV/v9fK1aIYmXKt4Qjp6nAETzixa32pE9VWSclbb6iKulAqDLHz/20LpnDv06z+4HLItTGGaRoH/FoNeZbO4Qy/3u5jOTkhU39GzGCCKVNy/cC0YGKdbZJrRkWD/BQ88xzVi4L6B8a94SgFN0vt/QLDs8Nh/dt0jPCJWWhreCsX19nE2ZotfS11J/t6a2vuFR89Pnxh0fIvq3A2yoihFjF1P7v+9HnmGNgjQgOoUzXIxatBJtfzhK/u9jGrAmhVX7Sh5ZEAbmwu6+hc9/UiGGL5KlZZXcvnfn9YNHT/ROLLI4WQ7af241jefZcaFBCBQxikJQnJgTl37FiHD1jLbVLfM6CmMWBuSMKnU7RGPs1JU4kTg+QYYVf+yJH11SIMhf7u1709nx+qcryBHsEV4Aw8sZi2w8qkpLxANdax9941fDd1wv4tC5nY91LrO+V8TcWCITjY2MD1MkYgoIjgUiqpdyM9O3b01gZOiP0WzJdDwWxbw5ZgF81zJh2Wa1srWBTrvNMo9W55rTtb65Dui0O9acG969wGGUdfY+LNRextQkeVJqZlbRexPdDjiE5Oc+35tJU1um1LPmktP7S5y1usdZz4ERRxCgpHQVqCgkmQChz5I0am1WTl5hVVP7u29Hv4ynBAl2Pf7Q3fu2SpupTgLQlO1T8pv0DAFQxBKRcUQXn2fgbOo6DtWX4f07Nz35ytGLee8fCIysOJ/PFQ56zdMGizt4HOXI735/gk9GUvj42USQI0jNwMUJG1WqItugf27Bz9FIkP3dD79y5HLN/M2rIM28YWk+NzKe9+9bhG9xrcD4Cgbf6ctNnbTTae5rqX9Q39jc0vr8xS/vLu54XFsBNlJ7Dh47vxzBx8Z1Y5+DkQUO8AyQSFO85l3gJL5x+r6WsBJwwxsK+RCwgDC740t9abZKErkmr7Sm/uH9t/d+fOzMtYUYEIqgm6Dn9gQdy7Ht+6aII0LKo5iIBcRFfaL3pwsDfj1D2p3q6yoVxztjASWrVBSgHBv9lR0fJ5Ulrpjec049j6qiiXer/8L7d909k1uHHEH2CY/hXaD2k4/q6yrlD63Dw+ufP3LTcx2PNb24+/n2tjQRaNsUD1kIbaPR8hj5QSQoDEDkkOuYs7cnJgnA2PDA5bE75YbjhQHjCcWMQmIRAw8dq15d8mzg5rrdhtZlFzo3XJsI4Fxzrm9sefaCocOjqLWjKufyJaVCnqTJh8LX5rG8ICI9tWXHkXWptkxX/6ojGsnb7S3G4RWpBKx7++IlBViQS3JqpqSn4Xb25Sxten5uTvn9xy19/7rvrJsSetLb/qarOe+SJl0L+aVOSuifaaqka04Budr4zIYOluNsGvDuUivo0uc7d390buSOLe4/YGzh4OacwbQWZIEjf3DxsdxkRHmPmt44TglSunc1djKIkmwDXtPqMUE2Ss43PXNrAes81ksg4ec9raoTkznnvkUGJLSChGrt7NUdfd5UAYiaHdvzfc8eNz1pbX/5qmNoy+9xOR07fva0nonDLvB0n32E2KR+yIMsRA4IIgD9pUxt8wSv7DswrCWgjHbn+9oKZjYWBjPbX+fB/rBCoqxbldX3Gpoe1v1r3/5PT/xRiDgSZdeETgCH1oRjlrXxVJPIBIiIEUG4N3t+utAzXE+Dgh1Lujs7JsbHQsKKG9ZVKWuLcgQjPwvlALByevtx5XYgE+v6hXMDAPqtEEeQhm9djKbLFQp/qC/oXv/oI5sPnrrq+F6Lwgvbj+zOtDXtnGdeVB6NZHlkrOyLOBQRhQh8z7aMwu2pW2Oj45M3R/+4ODBdrFiOz0IWc4DCADFnRIFnm0bV497YhDX7KqxtbLpwY2sT3K5196bHi75gIHwIJ4ZHxVqVIgmSs0oK8zutY7NSgPTpTnzwagarNm94N1C6/Le2Vsu1d/cs6l256tEndv7vl17ThQEBFBCFaG5RCIAEEuq8lnIpXXs5o7iipr73cGKn5qy3o7W2MEObW3q93EwJRSQUCQBFFgABtKDwx6/ufIi3dRTYdKZTe+aWC3reO9w7NlVo8H88H1tkaZJkGOKjffvsvHX7lPyx+fZhb1LZ9560DO+yBN3YgHKIwkRlGQqbJjdL/pT12GYX5DGy33yfgy2RhpOdzlvyfkUEUCt36dktS/NTJ2hw+tDU29rS2tb5pgv7nZ5VB6z4fVF8JJAgMPFYn4Uj+NohDxjIgcCds12YWLuAu1/cN6JTANbYz7qKbZjohJi6+eBF7f3Wkasow0vumvz8pLEZ6+veo3ff+eL3WSZ4Io38XKgJ7T0YjIVp5tYcVa4OQ7i8KIzCVBAliIgSFYyfBy4MNHKXnnpocVepOzEWhGuf/Px2R9VJXaYc4fB46vZlpQKzm9/yYu2AV65c+HUYpjePOIJI3VkXo2pf3PXstDRsW79xw/7eodGq71GQcF16ftWLp3ZlkG7LvLrgG1Z5eDwqE1XCmCKImOB7loHc5BRwc+TGzclrgz2j88Wa45FPTRGjwCHXIbJhNcyqZ2vDuelatTs2XRtuF3i33J5N2HKjd9cfBIgEDmCwKi9VkYSp18tzs17aJgtKENihVelnP3509fpXtg+4RP+ysb3FCqXFj63Bk5vf2LXH/njfXX/6+FICAmjJAgUgSCCh8FIp02jzym7dbnl501k3xQQNb9pry8tK83PubFCOnvnjLIjmlPj8e+882j2vwNu7ix4wPS9MaiVkU3L18/MLxuxCnf2TxRnpHimAIQr5Fo3gPGD/yKVH+yYlzrv3+J9O8zFBF43qOjrTnKyad8mf6+G1jnIFtu2kCuBZKx1biQIr5osNcb8iWXQ3lSPPL/Wmjnm06T/wGXvbOjq73vV2905ZnS6w+3dOoo9F8RKz8J6LDPGNEOfwLNkcEuQQAaIvZflvW5985sMxLYwGWfFuqdjeHQ/RveWprwQLe6qUbg8ufW560fyw/j16d8+B3/OeFAnMwviVSwng5I0UBmGQMn+kQgxAiitJlNRQGAhBJCmOkGj/Zs/5n3rvNjKfPL6yb+H86e5YsOZ/et/dWCWpnrKEQwwb7menzV+x4dl+W2CzgxcxYvCEOILIUVPqxSS/0IVs7sWH7z+7efu50WsDec/1AhGryo5U+0vHnsm0IbNnwVtYGhkqBzRW8aMYIgYBbqO6lB8dGR8bx/Wxm+NDfeeLC6W645HjhiyKiZhXr5oOWbAtmFXvlsu56Vlfdbk33bDp3vZ4d3AL3BvgOwqGQ4i+o0Br0eUUBWrKi9MzX9lvF5UUynh3VebB3c9ueGH/RSdF/N81hRZbsebJ7etfeHHrO2/QTtzzhyffOyeJIYoCkAwkFDfbNMmZhbdrS0addVNGv9e9eFBecKVymKWEnvtHUEBUgFwQu3D8wL71naWiR0VM05MDQpGEgla3TlwJvcWyGYh/IqRZbOYtjlCAgeWQxwS27Qj5s2D/onxzDC/hZntr2+vvnhihNNA2jUKRbUJWDP4LvDJbgNyVhzlFAdxLFER1btFK7lcE43dBNz54Znl+Gu5vBPeDO/ruznfdPR+63w2bXO7NNb/vOPaPBHHKxrYcFxbEDcCDOItzcMgiEg4gRvXKlIKcfuypKmE0kau8Uupox1gQbnnmcy+4sLNKl2zENt/d/k89vn/gnVfwW9lMpIAxOXL0jQVO+Hc3UIgAZnBXfFwdBqRMJVNKBBCFFESJIAlKuFDeRN+F85eG6xhtq2+vfqy/t3umG66697geubJKgq+UI4jIHejvZ66/auNjl4TbgXXzyuXfjVshjpylQ7KLwY5xv8/oGzvw9vaD1673997xXD8QkTJ3pTIdO9/obkNmZ4EV5kdHRitj5AdJShCIyGtUSoXpG9eIro7cGLs5cvGH/tId0/J8IAgZhUTkOw3DrDeIqA7D695wunxu56YHccu97QUfAnjcLicGjsMhPA76TudKtckpkHe7QJPVvT5T0hJi4c2O1Q88se3ZPReU9YOB/au8FivMW/Pce7oyNjJE+O6SlivIIUhIDiRI0T/2sDoz6x1n3dQT/FB6vabNGqVI6FnyJwpAwFIoXY3cvXHt1rD/GstNxyOnPS1bYObs7YTVKqbH/3nAQJqZxRYlvMVesmwp5JwzO/ai/6K8u2tSKe36kT78Oh8kJGNjkzgSKstgYNH2L3T58XEq0n2ypwIGFESQKCnshQruW2RMK3Pxdzuf7i9MGcOrXgsghrZ+9sKH9709fV9nNzw7rm0IcV1SCdpkZ+ZgnwXgIppaLcRLcQZ8DgCInrAEAb03hHIF9e6JZGK0hRt+rrNU7IRY/finS8Jy/rYqJc3S4PxMV3tj/fsH3n7lhXMOMaFkZXRi721vRQwBLz2/isLAzGCzh6oDlhKNbhBHAZFIhASIEpG4432//DwwWk+5oVfXPL5iac/M+Nxv3o3l7RUVAl4HR86N+UYqN910++PnxLcCqt4cuTq+FYySc9kOEe9Cxa2jtgha1799962T4wPnMe05gS9iab+Wakuv2bS2PdO2bZLP5kbLVJnwA6FkKhAHsCrF2RxNXr02jJEb4zeHfvlpPF92KADjRCExogAh92sVWCYaMLxbm+tOL2ygZ9uz5Uavz+9DAM/mussdiITCJ0eB4P4jTarqUtWdHA182MyXtQLL7850rtv03EsflZ0cGz/y8WrWYsDydRvOuYbsBSUAkq0AJDdFJEAR0e6iF725hojI0d8SRFQIoOlShhgNV//WI4xPHTAJDZuUQxYtuVsnbmrp3y9Xk9kJGbGPI1gCzajYyY3dnvfkXQxsm++xSaj6XE7D2Oi489Sq1JokojjT+LOffLlYYHirx1nzadpXUcsJRVoF90Z8mVV8ZAU2PzcUZ4p5zF8rte4HAY6cI5/6+z7gIExteHxuz26QfJRLUApxogrHX6BsaNvl9EZ+J+8NXur5YqQ0pPArQhv5vtfe0b3ueMwgEil0cc9DD6zKo2PbpcBqmEpLdV7WKN/oO/rvD+sfVBdf7Y7AaYzDrQXzDUn2IEuBIB52iPkCPmMWdg6q1FlLSikRiCMKSCSJaJkQ+WMD578faLSA0HfeemH71s0bZub3vXJZ8cK4qy65XUsqLACik3/6+f+88Mppbgdq5Prv1+4tRpKqC3vIhiKo+zEe2l6y6R7eHzAP93UbD4PhUCzKhu7w+IxAJBELUDXObtjLRsPxAsYTikIKPNfvdm04nJZpIyKaLEu/jn99bWiiGsQiAQSAiBERl7FTN6lBMKql+WJhoVKeLy+hXFqsGLUmKi+Wiot2HLEYGwm/z7ykvvbkVvblvAH3mpcSNmQr4EuU6QUVw6yyvEsHT917TGa+UvuaoyxHEOnfztIMzdBUAYtChiQKYYFmSrbmLKGWIALQGTWP4V2EpHiaJRyCJTf03V0tozL5wsxuZpGl2cZGCnNyLLvE1Iqd+eX5rknJmxd9Hot+3Og3WlojIopllom++ezMcj768bHJpbYMcQW0SGEgo5H72YXjfDRi6K4vvRJ3AXmzvmAoGD5cHPrS/2ng29C4axu9nj0gQynniJVdoX8X3jBPjo+OmHyyFeQ9gajX9xmcAxoQQ9eHE3O+J9e+Zu1ZGfBESNLTu9d1rS60rT7lW9KAv6mVOi5oobJXvz30UT3WlF9tj0RZDsm2zXqDL5I8DlKWIN25yRPwkSx0+/p5uHJaUkqUoIZIJBxJCwE21ffTmT+85UZ373jhua0b7Xf/+E49Do5RlTZ/p5Jk6R169KPzn5713ApkeXhiLIgl49tb3HCg9Ee/7QSt5pePRhagr3N8/xw4rmMEfIEoTiIWSt9FvM7FquUGjCcEFoTkWF6X2+Oymw3GOUSzdf7nlz8OjvnVUCS1AilHTBSyKHAaZKFuVsrzd4owaKFcQRUVo1Y1gEq1vIgSLdkcIZd1tqvkSk5ja1GONn/Y7dwjGD00X2HiVVkFDS4amrnX/nVm872nxkRl/gsnRUL/tqRqtkAlXfOy6LAFmjsHcrmpQCQU+xPFAt6FxGV2750h6+6fHzZSVMb8WM8+KMc0gTReGr+Zb4i7ECef6vJ4UwCY0+s83LGZ9I7EKqPrmAxjZ8714lyu8kFPfjKU7vzCUFLBWFKpNkrGo/crIqt441y4PthWX34hl3WewPFREL3jg5+/fB3GH45tz7bH7yX6S5L4BJlUIivQsxzGoiwAdw4crVvmJidGh2CsopcR9wQPlvs+hSHgFEgYS+Lmb6Py7jpWoIf7dSA4SVJXd63v6mxbsGfYWFOzoZXazyip2MTlwx811NdWFTSFWY4g9dnXSnlCAa/ARTmCOJrEF5yxG7/WHNXkAmmNiKNaiKhFApBw+s98Pxwug4GXX9hOzz255/UzKqx/DitkNv2hClgA6H9f/iz+vjVMxEakkvWfDcNheLlfPn4Nusz4sXVicexj17edQAhiED1pOideGieCWl/QXa6YDuMJCcQs9OuG1w1bDptp1miC+eXVhYn/3ZzwEQgkKYFkChZ4jkeu4zoWUG8qzBXnq5VShZYMUM2swTSqtITFhTJgCe/ceF/7w0roqi2+pr0x7naFCI3CtJqfoMkv/XhCLOPY44fOPXTPgUQuYjLKy77sUuTI3xAAKqx5BdAUAFlVl3QVFSADQm7yhKW4cVcSJ2IuBETqOnOUcCzIjl4atTLxK4jk7IQcqZOJChO3ir66i7EDa7pyk2BAWjzojfhd1uUxQxlo8cdIOBdd3DTfY5Oi5373FUDG6kRDSTE2glBnIXo08eZpQ9WFKMfcu2EMBtA4+HV4BEZ/WD3bHrdv63S1IF4qkyfKILXOSY7DpyzhABARI1vWef3oMA59+zLs3VMwiyNOIAdpQ2Rp4uKlaGgdy2eeuK3CJvDeXRsf6Opcdza1pEnI8TWtlDmlldTuZO+hJqy7U1R7QM8EnJ5qnoAv5GnXKIfUUSwQ8smAuTcqxoUSQMQREYURiSjmiSA0U/b0ietRKyl+eXkHsG3PC6dVAD1AVSJ7WgXgRO/wF77/YzSyuIAwVqocf18xrNQPA20zeyb43KW3/Bro6XcGDsNs9ASfCxBFIJGKRUyu5dRbJtOLOEQSMc91bMvrQdfKsskIc/MWh2tRf7XsVwMhKRFIUhGHnkPkkWMTLLtRN1FdLBWxWKpWqgZQMypmA6hVjUq1RItlghcwjX3qev5PT2NZeWFmqX4LwhyJRYblQkVe8T0TjdT/eGbDN992pO55RgK8lKzrhTBIKJKzZwhFSKbCS5akKpBQARRSNUlX0VRBigCObB3bkEOKpFcpkkn4vAtKLf7sYwkHsuN/VKxMg4lqmJrZB7kiM8MkJE1kJ7PlaGXOXN+9ej5nk2QE8qqR3ZPgztpgausgy/heX/K7sY8e7pwcpbv3TzHVUmqjpKiMln2VhWD1U/uzxupMEe9vM7zEL5vuwxAEDmxDMDr+c3zE5N4Cl3cz5L8rlcmTFJisynxpcYdiUS8cho5ZIBGncXp8ZAi+fR3ETNICQt4jbJaVCRhLhG/+dmjvIualX1oSrEXw/Z5t69c9svuGsURUVUMrWil9TCtIbY2cb2p5VFuOa+eEXPuNPD4DQl5VlKPEXS8TCQKyEA8s6hC4GEOKUCIQEcUURqhDBAiSKhg+ck2q1vHZXS/t2P7csRNeANPHXKXcPskAnzwtWBpZLPmVJlI6K3q0Myxx2/Drng3bzHAfmCd1Iz2W4GGEix1Hu0QCvlAsQZFQkPQhHDJMy4844tB3jFrAzA0XrtmsZhPOL9k23ItL9yoTQZykEiKOKABcr9l1bMuG1aibFVqcmy8tVgyYdRCVDaqZBlBFubRYoopxbPvW39PV/bwab5bkVJm3fFGOBeiJE6lq7jeuEv/sv9Y81f9+Kn3PnZWpNYUgLZk5pmc5JPRcYYEmxXNSUhVZgAKSWgVBkWzJVCJLRK7po1+lSXJFkoS5IKEyu37uiOUAWx3wjUwivxoIPQuBgbQIZkjYxpDp6PStO2ZyF8HZHas7c3wSwAiVVUOBaNg36FvSSZht4p4vgLObeqcEj3+ZYy20IUnJxFjFTzMKe8lJD2aH3nc0V10SXIDkzcZ64CAUDLhHvk9OTP4a0bvcsO5x74dbk+RJimSlWptV1G46ImHdu09fp/wcPXFMTf4cHgKEQRqstIKge4EBmKUgyxDIwv3c3znP46ADAY8EiFTjv6+/umff7mP3nSVSE+7Pxa1D6dQhoQDohctvW57WVZdOnhPZDLbzGAA+XA75Fqnv9eU4UZjYemwIXIEEEIgjIhCJhEUcCRFJHZTDoPeaWjb4bucOPL9vZFlTHqrYzZfgBSwALvwo8JGNqIKGLBFMGuu5O8jcUBleyVh/5xe37mfPxJzR5+mdDB3FODYMXyV8gShehhIRQOkK65AbcgAsDOyqF1XWHeBcXrIsWNDu2HLatspjfhQnkuKIqggaO2Q1mzCAYmmeKmSgXjMbNQN1IlRrBiqLpeJCpRaEXwN9PZ1PG+7fvXm1zu4JsBzC8UOhRPN54PnOsfuH9R3vjT75F1FmplY+SWFE1/+Z8h4SishFY6wJoOkCsBmEIVBAoFK4GoACkkPSkKap1tjqUEUAUWXI0pybqLqiUSukFyWQa3JaVyMxbWx0r6plGgVArGYjMJBiURLaNJUMzUzlHbEy3Dz22soSZ5MCsbLs53E0OHRfNrDZNbIC7vauFYungtKdW78tJjVkCEiqlYkgMe0EnEOjG2bdQPerm3LmrwEIGl2O3QAG9326UYt+ZnLkl8MNzo0tX7QvTYGYrM7MLSx/OOQnkdnG8tK6mQgBu25iZAgAviH6JsLl5L1ggEUm+Q0BllxlI/M4gK9UxBMI0vP/PvBJX+67c5WaJHQXO1vqnVAJAHJipL2l8d6tTwQRaXQr3Cs8w0s/XW4wr36pTIgbIwvGVz8XlcA5i3ARIxOIGCIKgygOo5RHBECQ4rkrE0FjQegW2j6+cxdeO2uqAJ7jfRWb+yzDsHhBwO2gbiPox9e4IQGjeD/6+plh+cu38WknQdNg4IQFCHMGBSMQy5XJMolYlNQZ5IHXFDQML/JYWHHanWBbsiDaXbhpX9+lShgJgAJUgwYukWNbQMOEUakulcpEtQrqZtkkANQgGDUTRnWxQGVz78Q1PPDh7cvHj+qr855sboc5RAo5Elm6Ht+H3TOvrnp46HSaUn/J7JtXb34q1VySpF6W5dx9OzYxOu05Ec0rAENUoABEBYDWIr9C8iGFyIrTG1esf/KxZQviJXJ1XqFWqUoWXhBfqlQX9Hmj2th0PFAyqSNnN0to2GZUOJibmvPVysvnP3l1RfsU8EXxiqqFWPj+ncDqJKJUZxdeHnAuF362vr+3MzcF6Fj7ak/N1NNIgoofpbqdcB4+cNktuqHesjje32egctm2GfAHA37ziM2kn/45ZvVsrdndEB3LSIFkZfrV0tv1T99YT6PmpsKskn4fG3Xq4Me378Nfv41e+n1oSckmKUBAFRChABlIY4k+4jkAnT2aJUSC1NjBwz8viSu/BM6SjhN3wmOtm069butEAdrXD7a1PLzbFaUEKes7/SrlIyPgXWV1dxrefWrRSsYCCqdW7ftRuTwpzFJIII5qKI5IxAmPOYRU1VsjQ5MVd7nqf/a+s++r2zwR68Id1TI7KAAD4jG4zALPrcE0smemhye4PdbZ1modH5qZ8hPc6rcfsxyJxBzpjECsylQrEiTiuJwJzvyIJ1FljgzHI6dstznt1kVYsnm2NlzOnb2RahSLmAhUBVDPIbIt22rUW6CMimlUTVQA1NGwQDWYqKFSLKDqOwjph/p7O54+eVSd37nji3CEpYMJckXm6K+R0NKbTZ0fzmxN3WsMnGEK71b/M/Ko+FpmRTUPQFw15ggSWlDAotnCUlgrpWlQSA7Nba+8yFDqW5YOWs21/KQEpTqez8BFMBJ5svrmr5DSVlZDSaKGUjPCLI4A2CTk+MCdqflwRTq6durgq/2FKRBKZKhq342ODZa1SSNSNrv65Sifubxj3cplnXxy6fbO7qcPjwfGEpHRSIMKFDJK7qXdbc+mEwaz+MwF8HKnbejzBw78y+MOm252cnR+y+20broixrwUUCizS6ruN7V1fXfv6x6V5he0rUVOXNOTo0PfhwZgdOCP4XyspAIgWrLwsMwi43xESWqNu9TNc8CGMc0ET4SMf/3wxJUguX5FOGPTWNs9jLfSy2XNFQDtMfa2tz3rPjpDAtHxFCEIRLyb7GD14843baXyTgibXX3H6SFINnukFDVSABHFCAPEIiLiAgCpZOHW5b6ekUC1lDp/5NDJ82SqpNdzN1TKyO24JJ5NANiCB1hap57bGZIbFiT3Dzx/0rMyNKnbJ7j3TRfikERxt4gnEF8qyFbKZdJ4efVUEnAIVryTRWEWM7AsOZbNi/bVLb9nY3074C0HEREJSIr8oBqEAJFDrmPDasCsVYkMk4xaxQABqJNpAQ3TQM1ErUTzizsQdox87X/zT8vjqutf/fsxwpFgeZxSlfNhQB8Yr3nixZvH02332vnMteICC/u8tLiwrjqt+JX1hP5N8QpJCIylMZCAAMhFRN+/tmpFd5JMkZmllUpk6VoRw2NEwRCSlKmZT+1CGh2RpKROoluAacJQOjJQyJbYivi9y2cO7+jzJidMUmtUinLjcTQ6LKyMSGeYOMrnxo5ue27j6qloe2jztl0f/nRX1pCG8CciY03biRf86MNw4JmU4V1Ecv+aze0/QP+SzrlugKlRo3vTubyxHnSUKEGhKb5b19jyT1vX8Ojr2uLrBfcXDndXpydGBocGvnwfH7pyddpfThKZQSoARoE0tOSCZ5iXo+eKrVTjm8PnsoLu/CmdJSGdv6G1nslq0eLEuzLW0/dpjxJEDEXNmeI4cRyvOfbm5r0nz5prL3U7NjW39pbDKmVJtjeWcpWIERFRGER1Yi6ISPHiWN/P565EugXkxH9OT9UrgRaAvZ64pmoz76h4YwF42UubNI3+uZbc0Bkon3zZ8ezr8viEn5IADAcIYiwCjYxAlJx3PS0J5ImKS4dmIxbJuDh1a5yGLw9CZ7KZjcsu3PO7nW7chbFqEEaxSKUW1aAaUuDDc8lzbKtBJlCDUSegWjENqppYiVlrWizvYCA4PfzlXduzxnKcC4QIx9JphSQ1veCfDw78p3D3lauPtqfvLYaXnsFjgAfK1LRp2n6joOz1sDtKEQniv+IIniFsMDPRWiBNJamiqZKp+S05Gv3r9Kuup5ocdWKCuPKNgJeoFVN58ar0K1j2dTiWOhUypThARGI24ow4AmCmbVPR8J3CncqKhHf36g/Hd/XyyTA8afGT9vob+Z3epDoCq2NhsgvHZnlU/Lr/nffwfBfjk+rY9c35H749c6mq6yVBmNjsM1g8DIajp+NXBBcBDNY6XOgLBvzzOufmwjT+RJcbl52w7a1NU6sKnj5vetrW2vzPS7hfWViQf2vycMsyPTEyMPhleMqM8dFJq4UURADMhsEwCMMiM+Ncakw66/Z7lMfbtow5RKIKn/+3r6bEyB1pSadwvy5qrQ3DWsgmOIq6R4cGd87Q49hmSTxIkNd33FRc0/CorjZ3ujs9t2rNDW8NjwEpWYuofhgBMbEo5oKUVOZYz490navW8dBJsng9bgF9d65aRm7PIsMbBBy3i/qmZ3ZNVQCYuFcz3R/bx5bGt0nUP/Zxk3KIR+wnkSBOnpGlUigBU5RPHRpzvZAvTo6PXvm9t4e+G21GXHe5fX6fy3ew6S77CGIhiUgFQFRLruc6FmDWzGYLDQMwgVrdpEbdAtCCzNJCqYLbcLQ+Oviho+1R4T1XIEKQI+0SqSqvvO3XzqcK/HX+5Q7KIH1vaUclAMCIJSk99GP25QcUkbCI9F/b8oAhYG8GCLRWSRWoFIBCiBqQNdbV2vOqijLSkpZMsqKuq7whJuRU3LpZ3XZhuCpVQkQipChO1AhClkUw86YZwsS9oWLBiFbCndE7Ny7s7JqChKZZh/X7swadH1agdCRsdvVmMfIMnz115sIPO0pTsPrjvGVMX788Ko0lMkpEscw+HAE5ytpqpbyLZVIGfG7YC+4aplyb9pnpiUnHlsvucK0G2tIzr9RPDHe0tb9obcZHNZUl1/JKh8Nei2Fy+MvXb5MONy3cproSkGgighlKYxM2AQNmKGDKoTPul25eKP034Wgxdvj0UKBEZVgaq2Hshxyslbp7tWp9wganR0c850SiezUJUhkIfgYaSqru3a+uuj43PTd/hW05rDwsMIByjIzrAKI2IiIOoYDCz9//OCVakLbP9+Yj7giVqs9Okas2zb3D3gwQtAbTlC7tXzfhhs/wUTU2PdjfYZxfYyPe8U82ynIkDOZkgSQxVa1CSEtNgUef2Hup7CSlq0ODFy/Q+XM4Z9Nbtzc82/6D3cDm2s6YH4oklZRKFQVhPWpq1E2AyHIC16wSUG8Q1Rs2WlQMoIEKLcLv3Yb9mcFPb9sbbrT7g1GCFCriEpQl91/bXS233y591rGKVt9bACBV5GgYnjTl2hu6lgOZTbYoxT8SKOCX+5GmCgMqCoiWItWBigoABdJU4kjJEjUggiNfT1Zp/ZO7BQ/p4oCxXsJYedLKrp7X7c8+vTQYqrROBKQZIx0fRomseEWej/DPLe2TA1HNSvTEbxsZHvAnkKg4w3DkY5/HBn+9OSauPZefgvYPykkU2BVf2lotIiibhSnhIkNa5qKg0Opd3zr0Tc64N10G/eS4zb2+avdYAwP5UNzusn562fHqxbOWpprK0oLcwt7g/tLUj5FhHFsL7dm1LEgJSQCakijLOAsGWJaxRGVyxpXXs/be33WUcAhC/7Gfx7igalka0nB3HmWtlTnClWwRZdEy+ct9TvTk+IlCjjI0e+pLq+7cv1NRsGbl/Or5VdcNj+EBKUmJOkhqJYhYBCRCBVfOIq+WKf0w4SgRLBPf36lcuOf7DGshuvzs9XPh8FCEYrw2pf/6fsBiPQl7JgcWCYckAr5CgUSWdiUrQ6tWKQHYtPPoRHHgzE89v/54FtRvRv22z+P3evbDW5YNfyWMUkkpkULSwCcix6qbNcNsWJ7rkGmgBgu2ZTYcsslqmEYVtbqxaDZq6PdtBY2DA73t98uHgmGWcNSZIU1MqWz5vKtvfm0/u3ZVR/fa9nuM4THZ796XXil/NkEDpTkqbXblSJj+y2ixH4lmAJourLlUFBCtjgKikJwKyJdv3HdEVgMwjoiC/6RL04tbPnQ122nEWCNgwJXNgKjGaDON9x/639WRRNZEsSTSPIIAcIp5M9hmEY2NjJrw+ApEEhPMuUc42GQZnnYiwuHxnnvYx0QkRZJdvBXolyuJk4cXcbDJpunliUAKAqiOSSOhMxECd9AguihgJB27G3a/7+f8tnvTOAUT1k3n6sr24s5sRemtp6v+qe6O14jtzXVV5dfzCjq8IatufHR41BoO7XnGVM5toVZgZTHEDABY2Aq4yrAlkm/y4pqcigRPhPR+OtmbVQmFvrIahj7OcdbK6dTOkm7FcsRrnHCRM2yE/aBKUiamu1fvlVZU11SVFaybX4PVq274RKUsIM2blUVI4ogoFEkKEHHEzTwMdPbU+aJukkLPnJ/jClw2sZ65Jaya0Zq/LScg3BJMU4NXbr9qkoYnLr+jSFZWj//83DtiDIW9hsF5lkMSDZ20iOITNDeqb+dcVqfBJqLHn9qzf9/Bo19/h5OnfxhcNNkCez7/1kYoaJl37weRkCkRSYW0GkQxAT6aYNZrpuV4QWhXDROwHbIasC2HUDdrBkyqLRnM9u/7DoKGbwOfuu7BfOiUIEfHUhKTVdVthp2BPtPXzWs6t76/pSNN9xQwIKow+sffjLho9IFapkzjZb2yBThynlz+5r/n+qKZwgIoIABLPkAFWh0VKHIpILq4/5H3LmpXP720d1OHJOVyYfsUOOjpeHkiA7zyGSg2hwJb1u/xy61KUgcayBYyGJ8IGBGXy0kFotHdJTZ5BsTN2zGOYDSBCKpRA5NFWDifGUfm6uY8mxzRw+ecRK0UIitFqVHDuzh+lmnPtrH/Y87rdplmDDrTunPVurW07qgrr2meDblGeroQO1oe3qkszi9s2zxxGPTjYDo43d0Pl6YWucTKYDYMllQzzhfe1RbucHHe3yzJBRJSpVM/9BdVIuJAE+BuLGOt9vCgVC05pCGzzsESROTCdDpLnpLQeKi/W1ZRVVlcdHX9Gqxdc8W2z4bmLfYoXYo4IiIhiVLZMqKYC1Xv7Sm3EFKP9VoKEGipr6ztVM7Gtx/xxsIQ43aAZt7ac+OaqWBojLjJ3Xc1O7dh4F3X5wlvxG8eNsYIhxiGEblUlnmz7evjLK0GNwNPgbY89+aHn372Cb75YXxl0RcM+L1uX8RpsG4fCMgGFPlBDCIAvuvYDQtm3XHJqlUIDQuO69hWA7AtgKhWNWuVcsmMDvDwdMcwPDDYV/9i84jlkHDtcqVKW/fObhnUDxQ8vOFAtu/pVfcagDDpXh9ZDwLS7jyNMpm5+nTYtGRfMM19YO+8dvAfZ6I4y7NwHAnAAFQAnwfQyigggALI0KQov8sKq3ec/N83//1486oeRutUmsxrnZ5DykXuauJ5F8nw1J8C7Gno3p/Xb4+EaU1iycxaSLEiaeCHqRQ8WUFzfHatxycHDGi/RziC6IxOwyCql1V9LrVE/mc9HGzyaXpnnouVmCTNRjE20irkXTjDj2/Y3FrZH5/a3nBZ5oy66bV1x9LGqsXbfrO+Ve/bt3x+3/uu83ljbfWtipsdzqjbtGBb8ceOfWFr6o4vxd0hH2cJOEecR1uXDKYmdeeX9hxIiAsgETe+/mWwrARFgSFFeIt5aO00jjlKtiDIukxrp2fwGB2lyfIC1/G36vIyLMrPu3JVYtWOk+V4y8FmQ4CIiGIikUgFkQAQREpClYbNVkiGR5gCZBPrD7tXjFcvnLv7i9gLALZWQDCNPt17y+b101SB7MHI4pPiokfP21/3rUYObGP6I8IhOUVXnjQpt/7VKLZWZOLTW599/jmA9hz48N29B06PLq25D0Ow5/UcHsybnbvHkohSSUQqqSIUIGryXNtyqAEHRsV0AIuIXKdOaIBMsgATqBnVxRILB/YPfYbvX4YHW77vHnEsIGmRX75S0Di4/OvntwcFb/c27uxf33HvAf9y5rR3k8bQcLMoK11Y2TNmXzEPdrY98vv9f3zlnAo0nUUF/YHnhChgnKWojiYg+VMgSp+UWN2u3kUP9+3fmpMNeR1hSthwlVrCXAR4+7a/pLHx4sULF5eygBEF9mYWm4fktf6CLXmAaGV29n9WujI5CtsGNGytkSKMdZYx1AwB9uXOkFypi4+FGs1IMlnIRHpii6uCSNO57vSafrk3XdZZo37K4XIsOzdmvSN1jz5YN3Zdw7192P2isQ4OfvTJd3lemZx3g0R4rn/j6oTRtUQWCvBmxkXApcS6EQDCaGykvb9t7Tkd8QSxCH4+1XelJqGC0GrpfujiQIulni/K5ahyYyCsk5hAkybtFw321lSWFt/Iy8lavqS3D4u33Z8CFIpRnpE1IEBIXd+ayI/N/YtBjRTKG5hO1PL68oY6tHU+ctRIhBTAuBXI5W5+sHHdo31FNn3tXetPG//0s/q29jYYDx86deAjyBEuEm5MSMn/p7Nv7Gdf+dVrBUWlxTcK8otq6qoqH3521g038D1zyfRnR7NFm5OuUZog/KAmIqIAPiZAFZqowPVh1x2PXMesNcy6ZVvNZgOoAYtu4lYNNtX3y2+9p27bgZLRGG1Jyc6/1TY+O/L9bWvvN2fe/sOmmQ656peK+6unEkPCDXkFObLSgR+rTutAW+uTp72WCP1zpb1AKjRBK/aSf3iSXYQSPAeRUEc6T4B81OSoET7e2/Dwkt4jlqS7unLFAm968PC3QlsAFiHGYLnXZxnh7FPzxf0eBqwgoVYq40NbwlLAc0uPBBo1RIhDmaX+OkMleZtvGUWNSKtMpA0Hp6ogEMpye+xup27VvWGbNs1PLrsdK+g2OC3PXsw6He71kZ7evu7nDbWP/vPjxcEirxesGIL7QeX6hG5orJGpjFOsAiOBNQ2UNtaPjEzlyTdv60hwxKraO3B5whIqqSRWuqGneG1LUTrzsxYKMLBE0eAdv46SbLei4ZRuv6iuKC68np+TsXRJb99S7A2mBglJtdhjiEhrACJIpQFLFFfKleDKxbhGJDB682IZ1q/uWL1yonrpVWu2XgoEccuQ+vY/X3n2qcd6C3z62uYtee2idYG5Ty/a2jtcJx7TLxclyOIpN6JSXn/z9uf3Zqy+VVleUVleXFhQXFNbWTtkdSUhBXBMg6wJFMq+UFpJImhQOB7EIhYxEIV+hWisPO4HIQXkOw3XI8uomHUQWQBsCzCNKmAGDQdWWB7oudh/vuRzqU5j3lva/KJHvb90I0PD5th3d//+ziunwjrkabeLrkaEuvOUGmlm38S6e3Wsu/PlJy9F8gcEGlSWSipACiIIoKiIJJCFDIpIKEGK5DwE3L3PAwZSVPIU5UjV3zb1vzphidyfq3oKbHp56Z1RI1mgAsQJGemMhOTlaMn6sQBYkcB3e7pUDnjhpZsaqEMqEibL2KZZz+5w5Epe9IXSaMIgCxmpZ3/maGgMCMUyVfFn84bNuuG2GnBFP7exZge32ero/ubcdLqWhz7Ax+62htrmC3dqFTNyykwwwUOrQFoqrRolKaLYG6MUlgQa3B8Str6pCclIQdeO+yImjkQUipVreTdRrKIlKq959ACknjG0UDCJJRKjwxVdA0nHC5fp6cyjO+UlhQV5V7TLenuW0COf26nk9EqQEnHdiAjSkCVVrQz70aXfVI0ktdA7vxyiRzeum+vWYPXaRz8qKmEMMW4NUtWOvPH3rS+sX+ax6SuUulZ9+EtEMWR48bR1wB+wjS1wBDnCxtylyqK+SVtfVeXNOrh9q7K8tLiw5M7d0hfewK7gYeA7ge2Wr9+aq3qJrgE04ko5EEAsgCjwJ8bHyuMT1QABC5nbcHwyKrDQAIEAh9AwK0sGzMVsbt7j1lBPPwZqTEKxkQ+ZWdduvfo8NmlYC1D3r2+8F1d0Q7LqodBx38VDlKNr6nhpUqN+3b2GfT1D25Qg/S3hKJAdYlo1S0FQCalHJkVEQsMuikDOQUJxTMuDZKU0QT18c/vujyvOOut2dnI2Xd66SzqFSaoNen0eaQADktsP+gZOrFQieW6eXFlYfCLVQB0nI2SYSbL+Y5Zc2fzZAdcMGWQgQJ+bqoJYlpiSmVfXN+ey2V0Wg81p1jlcdnA6zI6hGdfGpts09Kmnr+t5Q90/gw3JnMAzI0WcvGpDK62g6xAkEQaIPQP5wBmcpzx4L9L1AKI40jKkgatplAgOCmfccKzgJyog6Il32r0ccWoxSqc+E1KBImVN6o9X0hpS1DMWxchkDVRWFBfkZmqXLVnU2/fMBfeAkRSIo9qwGsRJauTE6FA1uHLT1gii8pTBW7EevvHq9VfUgPDkzgO9DeWN0RJUk/n7vj3v4T+0PtcCXnFez+ajZ3wcSxwdDa0/t9YnxsKUIOIp9qSVje+Znz2ogwaoq71zs7ysuLQaiz8ee32C7LpDPPRyo9mS6XGliQgA+eOVmtoo9CtEhACIGVHgNCxUqg3Y1rI2LBPVSrVWKeSyt2b9YKT3974bAVdSUEe15mrxg96hSXuQpVP1m3fevWlFJ6gFMOSsQ2RxLkEhqZpa3VybGfjipwQpQUSOpYhIyj8fWdBKA0oqgT9RAUFZ6UU0nXB9dasUkWORcgCEHj1RDCuTZBmT9z78pOKss05vzeemC7z7P5EeRJaCeGkZ7TIeAJEUFfrOLWFp4LmX71ltqIZIpFkJS7+h8jBvv7CmiUys3VfbHLnhp9y5XVhaVdv2xepYRdOMw7Wqn9ty2Ved1rWp+Q33lmt8sL+nr+tF08OOK47gfuDZXMUROZZQWkHXrwfAWEpl4Vx+mSqRMo3SWMmoentIBiIhEk7BZxOFIBFM6vLeBe2FfHHxolaj9KqzWkgXR9bI0CdZhzDqOYlGBquqb0JJQW5W+vIlPYtXvl+ZKp+DDUOKKBZxHR+BMGGlPBL4V0edBaSg2HNqUQup3+7ZfM2Va7qu+h27zg1dGA3YG9AKmsn849uDx775aeTaKsanL+e1lZa9c+LzVuyU+vqbWsadMwOec2Lhtet1Tsf71scPAR7dr6u5VYmlUHWr8E3Q7zIjD47rs/okClbAuIYiaKhozA8gknoB/AkgJJGCyLXQoJphOUS2BbIBC3UTtQqVa9XiXCGfKwQ3ey5iigmJhE7mq8rvt/Sb9mKE/dFWOf/7X145GZC5Wl63zlJEFtvSNFW/rE7H3JceW4D+IdnXt+56/UKiAShoqe6WBYAKgGFIUrNUgOdQV3xKd4AiIqGIyJJhTYdcnVJu6fn+VGTJEZWfLHjTR88N2DgyTsFgmVsFxxHgC8H/eiUNAYtOGGqkE52NjB690g0BK89nLOOSP3RoeAwv8YtjuLu95fk73arDZtC70GmZcOzgqmvNMbfgQe/yIAz0QndH86OuEUcQi3gQK85CJxJKE2oVAUSAj81KYoGxGEwdFVaDiITUxlKNEkpG/uCECAQnQn0pjG/lQp7E8uY/+rrmda56/+hjjLdWui2ztl9LK8cNyTggq+thMBT1NlfeKi8rKsjLSl/W20MvXbRTWsCGhCSiGFRDVZ+08CfKVI1uBnUgIu4thbpJ25M33bDpqvU1SNPu+dg0GAtGE5cirMn+y3+M+qqyO89akOe8fGndkS/vN7kIAX1rv2N+yBSlBJEG9jo7dn91vXjS8Ki+uqK4sKjyZnlZJebfc0S2C4seI49odmKq5EeU1GogDSp+ENaLowAAkYAkhOaSYVoAPCJybGplAkaFygZmC0XK54LZX3qHakpITpG+3OyW1g5blKXHb1o7JTcfuGW+Q+bqmMPuKHCEIkHv7aIC08IqeoZfPmwf+Dk9b0Grzfy+qVKbtufslFZNWgF6ZbrskdDhFtPzAV/wQFH2cdJGLSPf28q1PEF8Rm5Wt3P41zvGkdVjZ0rzpg984X91Ms0iaxkWGReRanRHh1z5PPf8gDO2ocpItPxw6MrnoG0jzmQoo+2peUeugky1M7hp+t77bnDeYZ2Z3ti0O6Z/etC5Dg6Lecuzrfs42N/X2/2qpbHzqicojjiLFGd+IBKtNAApkJKsk2SUwBA24RxRSCKRRNrUgSQSlaEoiBNw+KbFRe4WE6Ab7zy+bOnK7T9Fh9pbLN2+qrPjievaUjW1SsA04EhkP2K6U4llRYU38rLSl/ctXndcTFkyjYdkZBwREWoCkipAhcgX99MGXDnlUAHQ7NV7dtx0x97rx6h6qQ03tFQSAmAkoQQRLBbM2JIrv7+AtwSQ83reHHkLdhKOUq8RZ4Z1wXMi29Yx9/fO1paG5kflN65B0U2orCgvzccJXyggwPFQmsB0JYx4AiJoUICqXw0FgETERBESEqAUVaNcNS3bIdeH5xDZlg0LDbOOaoXKVbO4UC4WckH5Yl9OEEmmPM03Hrwb8pIo3b9/9XO68IlHNs0G5GryxN1DjlBCETtvX523rC4fQM/dwuLb9Y2P7lcVZGVcUmsq+8cD1QRIpe/m/PcqQJYMA4AKVBQQSs4QPMhngAcgLZLwAEAAhaVF5QVzHqtvHVl3+9r7rMBawHvujrIwUtA2zGIvBaVe+nRd4Iba+XFgdQMymci4I1e7YXLW/ZmyGVq7a6sduQoyvPjn24fHaJn89t2yMq3fhBXH6tdZv8eFTptpc2flS//g5/6+ns5nTW2/2UpQIogg44BLqiNjCCSpJKXLYpggZmGvdL04JJFKolRbAIYkqbQyJsIkihF6lh8nhRuBSIyvdj5He74ddd90M85aa9OBf2174s1x7QSsSqQlUwfZmHfn8+2K8tKi4sK8K9rltGJvxbUAhkRIQhJAFEZhILQIJir+BOKqqSOItF1oNEUjD//2zv1H37rK1YDoSybVP3cpPAyEhjXJmTUeaxHkvMcHxl68XIiFgHIBu27YRVmOcHTf69zWdbS3Nj1tuVdaCEUVNwEqi/NKR232QpHu5Iu4dWPijhHEAEkiTf5EACASQCKAGCKJCQFCv1yzLZBH5IeB7zpk2QSrYQIwKlQmq0xmMZ8N7ItDvmRImDbX1g2usgSovVjc/pBX+Lc714+TqydnpR/+8QUlyCJ+qCv+suBY2rYNNVy/UVJRVlJ8LScTEYs6JlwNQGkFqe/uJGuesnNANCdBytEVKU8IAobHiCXSBBA019bcu23cijgi6+THZzYw3gpYcKgvObldwMy4iGY9z60ZDmePnJGmUSY2buK3naGAY80Vl52Mu/8SN1dJhnfdthuIhnaWf+GcbsK1aXN6J3tdu5uuDYfe7v716fPgwKf+3jetT9p+KAoJBUgoYoISDag4CGMB1CBNinIy9hDjekaKIBKJrNUKGlAEqsaR4IQodC1GvHjVFfbEif98eqlq3cWVrMXT9GGlNHTi4JHLMomtFMo2Bty1dN0qLSsthjMPrVj/qzNTgyIYtoxqw4hCicivABOIhK0robR1a0mohJlXDz720vfL95O56qdTm67rFfCo4TKkgoaC0WNvFFlrcgC5jjqDvqNVFzqCGGGDM7ooGyMA0VAYbe/fvGh52vG8qqy4qLzqFlYWZ10fsc6PjN7AGBGuj8w2AhaxBFKrsBJUEVINktqURAARjZUrrueS4wUAg29bDmBby6G8ZDUq+Wx+fElOFHUsJJes78HYEQGOjGQwt4cU0jd//tlc4OpKODD8rpcgJXSg9FGvadW66dY1F5eU34JKLL6anQWFrUtcKwA6EVAaCtry9D+8NDTxeXISjiKhHNUrePFSAAmKE2Si5P6q+so75jA12llzdM+xjpYAvCc+jHO0TW+GwpP/Wt9BQwHyL1y3JksRHV9LwwFv3zHiTEYyrrqrkKsIQELPgXc/jME1g+4Xrm7YXD5bz6xva8O1YdQbBj8PfBnoh77u9pbW70aWQo5EUAIWqxZhxY/qkFQ6DShmFnvAAFWjZRqEDRQI0CBQTJGMIxA5dsR4YcRj+YFzN3xj1b2ded5qqb2eDuaHfjw1kEZapboJwND0i8riMijFG/nZWY89vvGCs63AZZlGpGUiIooBLUMfgT8RCNVAQdcnFyPlkTX78TdeX5t1daB05n1TLwfPo0ZKlqT0sU7GWwhpHY7JV+0D7tNQhKWn62HCIoSiLOyN9/W+aWvuHHhUebuqGrGqsvBK3pDTPEJjo1dHRq8BRS8IQUg0RMUPKQAiikWSEkiSiMIoqJTHfT/wiCgkECyzCQ3UTRCqZFSW6k4pi/zIpApjQZK4zrdORNhTut+mkGgMt8WF/fes75DVhbOeYNRKCSXcfO2ziakVmz2w8LEMKm5CZXlJPhTX9nsoJDQwswABKA0r0hyDQ98Mb1kF0ExJIfTgxylFlqPuy/HJKqUiTq5J5FWaapruP9ogVFYc3Tl67D2WQ0vyzr0nuK1wIamNE9u6M8PiXe8MWZOdjLu8vjM0tvhQ6DKSiz6cx+GqKig3H/j8wQO/wzjx3ba5vObdHP66tb3pcltHYOhz/8CXgc+fel63tZ64cN1qkkScFBEgxuCHkQCSlKTKkPws4Ni8GQDAEhlJSTUUSEmSAiWkNJSmVCaKxRFzGkHMeHbCzQ9NBYZUUr62kbVe10WuRFC+/mcQp0o2g1zU+KSipLyytLAgPzdv/Ua8ecNNhwxHA03UKhEj1TIKEMKPpG1SNyZnOTyyHa/44RZHrha07jxfAfuRwqVJHrsbqxhnrQMI8odWB3pfvZwOHUVY4GIEEYMBws51ff707nXL859D2HK//kFtdWVh1pXureUJjI1eGRwZnbhVcvzA84XUVClXAwBhHSAlII6CSpn8oMYlMIJjmQ3bgYU6qGYCRnUJlUatmJvJTVzzFROSOPTvo6cxAoY7aeqET98U6XVN13bJ1TeH3S6wSwmN/PQ0LY0tr1r8Tksl4i2oKC3KL+jc5CjRgJg7fiwSpJVWg7ckrz/1qYoONyoAE4AiYStyZ6MUOerSyFVaVWpfblbCR+O79239R5SQdtULX51cxlsE3pX7Tyu3FeSTOux/c2NnmxuW13+wbLOzG3htfuCGzfOPn0pcJnLxgQUcrKoML/PTysF+APxe688h86bN7sG5fqvX7XI6xocG+/o/D8JAf2/3q/aTZwfqHEKqlkRQ1bFKMxQnLB8LGLFPZiFRohrFSGq0SiWgASJSFBFzanYcMbo1eedmKbFIabTydQdvNUqn9peFhkr8ICXZHFDbo/KykvLiG9ev5eOGJ9e9ck5NEZCrXEhtJkGQqYQSYUQhJbopY7TEfXCl4fH3CaoHpTM7p3UW2LcASkjEbxc4axkGcJBUzOi+Db95Mrh9imwUgCCGtk/JxKsB7O1+/vTz6vzAsyeP6+9WFV/NvL/mnsyOD4/0D96Zypu25zqekOSPjgchqAkBJIGPKhHFITF4LkLPqjdgw7GazRpMGJXSQqlcyM3cQXbEUEwkMlLeyD7S7a7i/KvqOmtBxtU7RavCOnHCGRoIUhL5RPt/DVrWrIGNrUflVVhZXlSQX66niJjc6vtg09YpLaA0ffeupZwDX/8XCkBKE/3svEAzBHrhEwWhHDXy+OVDAYLcdb5MI/lkybuTu2M0j4xOUUKJbHLhyFusnbcIx0/+dNpzG0KSPbr9kdXpYYHTms9HdFZyQ+/2tdHwMG/zxTQLuejg4hxnLSTrnFgJ7cMBbBgHh5029KB9dGrTs+5wzQ7gp77+Afjc/6G7qxPnhixBkrCcnKiQH0RxDWiK2CwBwKQ5EpNRQMpjh8KAM/Kuj5UjJWSC8TFsYpy1HK0dqEVaOatTkqlsBuluW0VJ8dmSwmsr1+y9JVM9VRiKQe2k6kMgCmNpm1qcsEKutALgf+3I1TTdedjUrNHKkFIlFPSpXrRMQ77soXXEMPGxs8dOOEQWCY0GkTpeff7a39Pxondp/efLf1oe1d0pL8yDr/4ZujlKt4amDdN2yLIDIaPyWCWIQiCiGAJAkiKqhhHFIJHw0CNyLLPuNNsWYFt1E7Wm+SLy2Zk8CIGCIJB0LBozt96trbpevtyck5VbnjVFrs68szRDPV4aHCdbw6ax3Y0jb+x16e2bzVUFeVj+sOPt6yevbOhes/G6lkpqfuyRH7QAYE1o9I+zkUpCSjvwGlhTe5EKsO8ZpiwB2iOQCDIKS66I+ZK4rEjbg5rKyMb2nGOFnFIibc9/1ttZaBWEM1v/99SA2wg4n07K/Z9uW9uRGp7X+dTRYZWRhv75SKfnhs/zy/ZcjbKPG9nfX/RaCICpmfnlCPp30Ldp7DPZrN4tp+HXgnPN7rJ+G+j/0PupHz596HnbhfOjnhJEJJskKJkYr/jVIIpFAoEGkt9yM5QlIwlJEMUQkkiDBJGugZGUxNVAsChMlgYrQvIQwi/rUwX2ALbRnsp0rC05K0UqTTMY/VpZWgyVWHI9H14+k7o0EnrKpHSXBFIDxk41ZALdFPJTntBQgOmxufpQesP5no6kIer5Zwqs1RlR0oe1aYNuoLvXzrFRoOTc6LeBH1/7XrQP2NyW/raW5kf3qyuLb9w3VoulfKE0l3O8hkW2H4hkvFyZCCKEEcU1SUokENXGCWQSuk3kei45BMCGhbpp1OCgWi7mcwBgSyiImJPSkemOlsaGmqqFoUJQXbuRMlYv5OdJxuhs+MhBcMI9GTylx/6h8uoiW18mXMvSpqmUSV304OarWigN6+OOlzwFaO98yuC5m072VZBAKaILGzf9qAKF6NLLi+rxf519QYpIju9mXdWkJEploIg3eZpac/s3LXbrpiu6T60KBi9vWtDFW4Ym5rc/8/kl3ya4HGpM/vLF9gcz/z/wwsLNXw9Lk32cvv/FC32lVkCh76WjfwY62zjcPbBu0bw2r4UYnubHgs6579nY9nnGh+aWve61Jd3UvB2coPsMvT19Ax8R3nW/+fbnUb8FNUGSqIzRhF8NazA1VgSWIEmJIIopqSOitI4yWkI5RZZwRtHYHUEJCzAxFkebGX8A0tQ+VpoQzhKRFKSbovM1pSXlt0rzChrHJpxVkR/EeorKdxMDvpoWIjK2aZ41VUsZy8OOXH0y2w/7NiG1f6Q713rCOM2X1dmJXwNfRrY4PInRMxzd7B8dGnjVMeT2Bh1fX/zz5FH93eoq/GfarJamc2WgZpi2HzJUyj4QEkUUQyCRRASIKIzCQKQSnuN6LV2PXMcGLNiw6mTaQWWxXCrMUqFY5YkEOFRge4t93a9am+smTIXFqZqiKxJyNZ8nxaFIKDJJ0efyWCgHQd+dWyXfdotud0BqsjwJ1z6woUcDcH/b3tF5SUvRwcHPlNXj9RX25bKKSgJAGWcn3d2RRN94Udl1X6R84fo1pWOhKKEjhXduFl7NupKhbKPf37RkOzyWhaWVwPoRtUH5+s6lK0qctUxn7bZ9zx9bZLSHklkle/n4K93pe8ErrXr7zIjKPrr84ydvPbOkNdbuPX5pKDIZhWt0cufoW9v/9tyaHq91gBG2rFvNLp/L6fatDH427rjXwDQFC3bHxtJw/4ee3k/9fb3db7vp3FVHJSQSQSQVYOIyjU9QAyA28zEji316bD72FnuBIq0kaigWqVQacTWVShuAAFAhLxJifOk2SziB+ZXAnS3yB4Ha6JDOFrWzRM6kqrndxoLS4uvljWNBStrIsEJVoVvJ4faFP2MNGDvlBrZ5HTi6VaKn1lCNqG317tNtAsm5Jwus5YVSmUL1xOqYHvupc3k9LETPIKBp4Cu+7xg72DCvb+i725qeNDXAw0ff9A9dHR3P5otlmF4Ad3hozK8GUY1AkkpSlFISIyIKReyX644XgMgnApHrENkEwAKYuzBfRAELi+VQcAlFXnGqnP/a3QudrRPWEq1KU1yZwriac2g1Of1R2uWhEbvP7I9FTyJvK8pr6dD14dEUpQJTHl734m2jcPv07nWdqyiQUHnqtvOiC/89dQNNHV9WydYyDlEYHNToybfUy4vTD/YVb65PVeZVPeq+VXfvQUlBUUl+aQgMg233aTDi03ntH8IkPP7bKwse5oXWQeHxPUfOXCunOttATNz/64sNRdaKvGP1W1/8KTKPigYv/oj/rOBV8F65cO3WvQmVSQyRt2j50pfvHHzurQ//9eJPxxxVh5dp2HbYnG4Xeram3gxv45pj0TBtXLG7nFOfP/b09n380NMNgB8nvGyMjQEL0RhHOGFVDMsh8gIWxS187PPE9ZQEoBVpkDKAVrqG6kWVQCoNGAKkeWNOCR6zoi0YB3nWi3/c5sjVkWz6uJwdkc7WNgf/f9tuvG73m4sKb2waBRMVP0pM62g2+fu1EhdE6s9lQBgFEKkkWVgecuRqTGHP4ThD6D9vmKHKMZKCUq1SXjrj21rSOb2G+WNyHhce6//84cWv6Fr/u58ua197axs8b21p7f7602CyrG66PYGjsN91a3jcD0IAFCORpDSIBBARhYgmRsf8MIoRBhFRCMCHDddxHfLj0FhcKKIEHm+QjQLBqHfNse7W7TtyFPvPDmzr7Vuz6+gLhQfOLD4/p6pxYgMJRndC1iiVOvv2K6/dUV+/1vj3g+vXUao6r6q2KFejSJTE9VNEX0vCM5aGep/eTRBIrDECqEAFWiLroy60BCPtyHBTQjuEdxb9tgxVmlqFytKaO9XlJQWZVR913Kj+OKK5Nhb0kVGln7pxg5ua2LHCGVXFe/638kQlkCbjqCRS3z3CWwIdzx+/OpJkHaPTyIc4soDR8DjbPCQCRDqLGCLE0dLCj2dOnb7QW/avrw/IVZcRPN7wbKzY3VvgsfZ223ddYDPPGSxLjg0Y/fzxA/QC9CC+7/9hPWBj0dPQcRRZAt4CVZtcP6IYQBQbvGRxVKOImlAEQAMijIgSSUqryAcpDUMA/OJIVQseuxaPgMAPB5ADAdXDyN0eIShH1lki0s2wHt3x08e+UwgLaREHE+SHQraM9iZ+G7huCiL557AhWSSb9ZNVVCujwoarJjt8dNu6jqsev8418U/Vjcr3EzhsCDh+THnDHCWIp3Srv+9982d28VNX59Dmcm9X55sueAH4eXTauGB3ub2BkNdiaxSFsZBEGqAkjkACFAfjlWoYxVQ3DICqDyKPyPUC1KuVEi2WdyAQZU+BRHc2PS6nZRCnPzv4yTd7nnnto2/LFx9iDxq56USlNru55ckIJUjZ3S0C6F8PHMtq9ctlb+sjtD5NfUmDapVSkShR/Yp6B8tk0mF60Jp+RSkRxNkogQICaDn7XEi8rM1mQbExHCJDPGWmWgV4KT2roKSq5kF1QX5na7fSMhkIFMKqrk/bOje/9ZXbZz/75IqVc5NVwaoflTZks66BG3u71BKcte+4FUmddYgcWbq+kaMSS44F2pDNoAAgYwOMRUV7b9wYkqsST/nNg+4Vq2PTszXRPub3rDmsZhPi0ppD/3VwoP9j34degA+fhydtwWhka8F+GDk88BeyVLEccj1iUcyBQYRYWDjNTAOyVhFAqNG1JKIYkESkKKgGSLWxANJKfixQggdulFDsBxEf6OE5R64m5v6sQoaBcpOBXtp/cKAsSQ0lAiCKE2laQgtz+srv/TcDKUj9qZZkKX9hpyNXb2/BnnJGUH9499XTVANI7Tsgh/bpnwP9ADa/4afe6QpQgtEYWe59+7CLOPo/vOvR7ep7ut9i16v2V33fJmYtK84Nb3DbvOAYuF/xA0QURiKVpAFVIwBQ1UcQhxBRDNSp+lWfvCbynIZpVGip6g+ccmyUQGBrG1x23dgvX77/zy+OHr88kprzqzl70EO7++CqNDXrZbN2m3AU931EK106eummp1FAz7qNpEG4pNWolJCSlFHTWJGukuOgo/WySp0iFcAKJTqUO103ZCAlUSKAvJy7XfJkRZomPTPrauHNuqbnrWV3/fNd37TSblEr7UUgLmofHFqOD18+M7nxxk0TlaFXrmvYDDz4QV+OtSTPP3vVaJuBjbi0tYO1prfiZKhsBtVSQUPS2Zb+tqlDrtpM4dSG22U3zy2517+9c/rdrhWrbdVqWF5fGB8b+T400P+xDz9+GR4dt2yuzoxPLNmtZhy7la9YdlMQL+Ml2waxrK8noyiOIJKaNAoQklDWaECNTeSlIFZzRRIGiHmsxzc5cnUlmzrqpJOhsESkmwG++F5NsiFFBCCRphXC0u2rg/0XF4SC/BNYLMlSOuszU+RqztsePWMygS6/e/fmuY6rIxNfP+2JUjz1mvvBtTGvB9+CLUpOowTtnTU9bHisp3/wu317+F3v+3dvXnW87/86YbTaXQGv2eJ03R2p+EFIcURCKg2ABGJEIUTgg0RMojaOiMIAVb/Sgsh10KibVaNxcMJCNMYd+bc8Lufy1MThfccuDvqSdPXfPezBMxobIINXFfndVZ00Rqj9E9FK6r4LI0WV5Ir8pQ2b1JgOVzK1l9QAqAEVKhWaW+W5GhUmS4XKpQsRYOfsXFfA8BhEEQCfSVaqLmVADhSUVvZ963+U7fv4aMSvFWwFjZAFsXJ68t+eXNAza9ZvWD3uqtv1Xtnq7DP88YoCa9Fc986/DFHm0en1Hd25FuHepuuSTObQUhnbpOc3rhkLXNUk5T8c6ETzjMnl/Kbzbbsdy3b32qxpzT7zc3T818iXfoCBodGfI2Mz07qJcdSBHkdu5iqWQx5RwKKYN0u2X04BiDSRohpK65CIBUkiQhQAYSQMaQvg1kgDiawuJrHlspgn+rOtjlx9A7u2bJWzqbREUrtGrIMlya9EAoFUmklJ3IUWjfzY0OWBnmFP/ZnszZCU0k0/XBe62lPp7SAT4NRzj+y8KqgHyKp6R43uQxYOV3HHNv66a3PFFI6dsECXW2YI3fn0+df4jM/V3/uh++2b1z39X4bGzTbvusm8ur45NDruB0AYR0JqQ5BpHAkgBAJAICKKgZowogBVnzyHPCLHtggNE07kNMoidxzAnbVls24Kr9yNVBKE6Y3tJQ42AzhopmFLT3WRzE0jeDLiBg+U99vYDRZ9+Z68+NjTNeXpOXm52VcyM9Ivq0GVBpCenaVVoVIhFZYe/gFQDKJ/vnbLqng+I0CUSGUpqSmQptVk4pX87I6Fzr67DzZe/lynyypt/SGNUz9+dzQS3D0z3yFXYb70v8LqrMAoCfLc+iJvFXg9u27azKPN2L7FHm8V1vHGoJZZQ0ltm4302A0hucoz8Te+WJYduDxv3rRNrnrQaV0GsMxaV0z6XxP6iW+DAEMjPyd0k1MzMAU6AP3U9cl8kx/4QcgijkHk0xhxfzlKKqTQpGRaJ6mTxCJRIBJRfWk0CFS9mOVCeXcoqNoxh8CVTY5cnQPbHBvtrAFZVLVrAEZcwMhUUppAGqxIUEJyRTouZ8cu9/f9eiEvV8Yp7E3K5SzT/17fpfpxtvKa0xkgOnf8ixfWOaoDMCAqaGntwXcfZgI0Gt781VRtdLtOIMrGiMFMCV0YNMwYrH5b3/vu12+63/cPDv0yucFgXHFueoZHxyp+EBHFUhtAySQWqYyqgogIiEUMQfXDgDDhkkeu5xCI3MCxwmgEWYj5/Lt2s9UdOI46LfzxqHx0VZvH2UxIfN4nioi23ur5KMX9JSgken5s2tDDb1/mrz8zG8y/VnijID8nKxMztJCJgJiuUaUqFfEpE5TQHMghWT/cfuvVcrFQJImTyJSpSkhVp2dn5kBe1oGhpaf5+cjAry2qlsGledH3x3Sioq9PrnIVzz15yWlkAy7L2IHtpVzrcFq4a9BmXGPFf5fmOGvdebvuWZ0djCUysE3H+vUvAnI1QEneO4t12b5qsbqWLM7tdSuu2FcX5hfnjXqdAce/D38bGf81oTfMGhHRoMcZw41bc1XLcT0/AFgUwzLYomWkKhBpShXVSRNVR4AUpIghgDgSRsMa4M6vphI0v+QbDk+kKJ9c7wKrN7DLkiYiAxeWrWsAcAGCrENKrEBSwgGSK9De7K0bly/99vPZPkuvKPYJFjBKYUln0RM3TnVcA/L8m+POzH4MiR50VA9geIy29vXnB1qsn/F53dshXe3gxt5hhLK4bYwSGtLNW0xGu3ey5wO+6+n7PPBtcmVnyWhddbq3hkdqYkRCGtJKkogoQBgLxBCxAGKgURT6cIMInuvY5BJLAi85PY5F2Ign4Fnf3t91rW6NVybw54kXugseZzMjA2l2H0XE0PtBQoObUFpBllxPsYFfdN+r1brnN8pLb+Th1ewsRMgBvJKhPSMX36GE/p1sL49u3ayUxWOSVKlBtSoFUJORd60w/xP9Nj72dUiHeucf6Iu8VFYajEvXzHQqxlF8fcRlGuPG9sznYK3Lcz0fjFqTaUidWcnBWph3vn3fmexAdrIep38ZkqsjI5Rkd5ntVgfaHGhbdq2bl+zgWDaZYWZBj8ap8REYm9TBlMFoMs/PGab1M8ax6XnDdjwKEBKLiKJYAPaIo0FkZiAiTUonikRCCkiF0gZSJBAJBJCkMhVQWhmrKbw5HEvdmPcoTAQ3+t9Ykw6sZgTsFU5bIkPOH7cuC1yAdB0AiVyGOCMKI7GMhjU1fv2P/r6e8z+OxmqlccQC9gKWcjNY5c1Nc5PUCKzrYGJ0U4ZmJentn3D1ZXiKG+36N5lSVX6OFhrnfJ2tlqDrgGLYeUoJwoJt0WR2zA0M9vd97AMYMnjWzFYHuLY8wyPlSjWKRSyUBmQCEfqRSCUAJIIQJyKOKKwhCqoBsRiBY5Pn+AkPouQoHA1h5DDg27LMGhdszvLw93vXdXe05fhMAQzv/q4uRlnEbaBkk+lmBQ0IhsZ7xfn1deVlpd1PsiEHIA8xOytTe0mlTJbD278lWaxvbb0tPSVJmaK8mpuhVianqlXX6nNvfaVbtnW7ZcVhWz2grZWuD1uBhtKsT7guVQwcCw8lTmcBBqRUFx1enOOslTn1/WfCZRmnf1zncdbanbtHnc4IBk0YIgEMZ37dcfVkRFJFVrPevuZcsVkXl1edi6YVRLt5bsGyYtXPTOt+jU9OzYDeYJxfMM8ZZsBomsiVTMf1EQCtfALxcgSfpXRCOmkktaG0BrEAyVoNpQ0RxiCEYnONOFHRYt/+DZ3onqqbcXg77jmyRIbsRNBMkvMYJSkRCVgE0YJiFvge2DKaV26PXh0c6L9wHr/OqRWq78cC9lI+I8F6dv/89Iox14icLf1KKjJNkMYsZHiyQzUCAEHyneHRciGPAR5ImtfeNRkPNvwxuh+mhIatK8sWE8xN/Rga+PSx/8t325YVVxwu9zbeH4MfxEmKOkqmIgCRABIigCKRJnEYNQzqMnIsz3W4iJEEGA1HotvOFTDNOLbAu3fp9f7uUnshx2cQhJHg4BpFjiLiYQKlm5VWGlL9WFBy/fa9knLd3tK9jDzMzcm6gtrLagAtFq7+DgnNFM0p/lc/y09PUauulBZezdBq0jSqyZaC+hANBnyBg9Api+QPFq8BSkPpt9NdctXDqjPamtnPynLplw97rQZvxXHhsosz59d7nLV66e0RlxE0qL4hWAJMz+0bd1STuJzKsqr2sRkAA4AF7WsmXLUvm+cWbbhi0uPUrAGmZ41gQJN5YW4WjCa4NVtuOB4FIcBWYBYNIrPYACJoUKJSAakASgVpIKmDOqnUAKwhK/xUSRTnfOaUBr/cuWnjjk9PbnW1517b02cCZzSBKEg1Bye4EWklEwFQEEaiKQl9lxyPkiYNr3DzxvDApd97z/10vt/WK8DygIW9lM8CgEU/3TU/Oz0VNAOA/i/jVEhtGhAw65i+MOlqBiBIuT/2RssIRIC8a++bm/RHBztBsEUooX6bfXnRbELDz28Dn758ndhYt8Pqhmd7xzdWoWoUC5mShgFEjEgAiBMIICECBAUkQBRTSFEY+J7TXGciiTgLYqEI51i0oQM3fF50vn10wbw2L0d8BgEGcCbU93WHIkH6L1WizcobpdeqGu/m3zFFOzQ5cCVDU3hDlZl3rfDqLCX09wKgFP1ya2GmNjM9r6aqsqoS8c7H+Wp8eIqHeMwSjv5rpYEEdwXjroa88MSZxGUAK8eJE6sKOdbinNrWfy9dVnHy7FqPs1bnKG2/YV0mkA0AY4kYenZf15GriaDCtDg9MzWJOoNx1qAz2Bbm7bCyZDLg4tLyrH7GbDEZEQARzQhGADBn5wzb9fwAfhOLYwF87COYWQwDgTRSSAGoGhIgTQIJUEMpSUMa1hCRgCS9eG0mO9z3/amzvw4M3o4m1ziqX2nRk4eGHFki0hHngMEMpoGxRqUCMQXwmVBA7DlWo042V4DmlamRYVzuu4ieny78OiZWMliOPUMyrYSkRT++/tubf7pp45xrSo6+T+NUAEqbOgTMMqbvzjlyNWd4DC+jV9euFTAgEmsq7j4Z2j4KBsx7lCDnXbVbF81L60ujg/1fhoyeDadj3bPj2/VXJvxApJBEShslApECQCwSgTCIKE5EXCcmEIlYhPAcy6ZGIIhHLEKYReP8umvDvY1gHaiUUVeBAzMLMDym397ePBSgSM6RqoUUWunJ0ttV9c1d9yuL39o78jNAq85pyLtaUp7TQln8F0gIgBwQvTkzK6ekGO8/evaif6it+93dusbP5OCIsPTfK41IODjsOq4WKKz+InJmduOklOgqRx9rz7GW59Tx7A8ioziceCzPWw8c7c9ekK4FyMSS0bVkyRD0q7snyFxdmaQWWzB04N92OcG+ZNAZ56aXnKv2xSmDxWRb0OmtiJZ507wR0WSGOZg3WfIl0/HID/yV+Nh8FCfMAJAmokSA6qQCpChukMhUagCmBgngFs/9NnJjMl+2uAawsMeRqx2WvLxt5/4LobFEpKI8YIk8YOrBQooYAeA5fqxkYNeNpTIMJhW8wvi1wcsDfT29uHC+5/KSVsuzhd6yl3Q2QznWP//m/sf+9OJHT085aggA3f+sagEkQuoaMphVTD9c58jVnxHw40oHp9sL01OTUZ1TfH9w9eDU5aUEMepZs5nnF737puHBgW82/5YL3T4/7u1XJqpRImuVJhERkjpJitBHEAvEkQhrACQyFaHnWLZrhSIRPOYJ43wjvxzrnh33XH/TDaVEijaP57wZBhjgNf8a7W3THVOuSa0ACn90fHtVN2750P3h7bKpNDs/O70KS8vKM14T7k+QIQVET27Iyrt+9wH+837s8w51/OruH3UEKQv4N5U2nTBYmp0A1QEc3kNHI6tnM05KcbV3D6wqebz1wDFv8/dhJnHVzx/Jc7AHkKOw7oQ/8rQMEy2TVJIGDMHap3dNkLn68ESFk25/cN/nQbdrfdVs0E3ZXM6VKTDPW5YMMG+22ZfM8yYjwrxp3mSeXy5WLMf3AKKQRYzimGHmYzNvsZmPlAalNYlqlFAcIakViaxVNZZkHOnhs30lL1EaUoCS6V1tTcBeuD/wy6lvBxNtLJnIxDgD4IigdA0ZkBIRAb5n1+E5ZmVxvgiUGsyrTI2PXrvcf6n3Qg/oAiaiZbS0GwsDSVUfxcZSLvveD9//2BP+jSPXmByl3WUjNaUJJCljifTswaJvrXHkmoAvEEFSVf/4h7qCzHRNZtGjkbUAbnKUID3ZsC2YLcvrWzNDAz+39j1u8PpxP4A+qnEiVQ0JIEoJiCFkGvmohgJRDEEUCwCpJILnOuRZJBPBGRDz1WGd2bbu0j3KSpLGSeLj8jnuFdryHuVmEmC6inMevOt//cJDldTLK2goSlwLI102ejRv/NUf/FHT9LCktKa8pDBvnJI/EUDLFD19Q15h5f3m9t7phRUSpe6x5TD92wqmkajq0915dFAHcHgrjvvWlMKjgZNSYv/qnkfnFzh7EHmu86XvKjpzaDt8cEUbB3sgea6w8t+no9GmeYWCCT+IhCRSAFX+eXOHzNWZEVVN2Zye7U2HfdXpglXLr9HlrTX9r7kFROMswuKKfdlinjchziMiri6atusj8L2AUcQiimIf+zgV8BZrUJJKSqE0oCATAcSASCDSBDIlSaRhichE1WDofDbSCglxEnFkH0iTqz9na8qOiGx9v9yP4gKgxFgiMqTTiHzPdcislBYK+Vx2Glmanc+OjWJkaKC/9/yFnl/7ei+VtGot7HokKgCrDHoDsC/ClgJo8vLvQ2oQcLRvu20VkCYCgNTWYLYwledmHLkmFKFCDgDqvLK6hnvVt8vzr+R1uoOuMCXIkeimBa1mg906NGAM+D2IPn8A8aAaIJaKUpKUJiJKUpEgihPQRCWIYkExQEGdVJJKA8cj33W4IEIUJ2z068TYz9m5nmKlQi4FiBPwtu4+UKng8ZmEgeqApa0Vn1eoOjXUcsvv2yYchAamZsyB7Xcj4+0tTQ9ulbTEuH+h5Yq+lVdQ+Ki1S+8zHVmmnDt+lhL8S6BARmObOq5as/r2rbUAuPfo4ZEpYfiRIUUZ0fl3d63uKXkPBjh1b/l6WGYMGf7xwaMlj7MHlOfaH3ni8wU/wjRbunlncOhe2Y8EUB25ceYfG0IyVy+Q/2M0WWwrDqfNurTs2l4eRtuWcdhoXkCTcdlqNC+tgNWCuGBGxIV1w3K8APCxokyYNwMlqSRKSdfKVCARUSyQICVISjWU1KYm9StDt6pKJoInFEcsEOc6/xbA2aprVjqqB+5hwFnop1oZmWpbCyUieA5RfamQm5maHB8FxsZvTtwYuXrl8m89P5//6WzPwO/XveVirrQAiOEvX+rBR9B8DMlpuLRvzDUrR/6Fq1IJIBapTAFpaJbQxf0dR64RVW2dDbVVZeWV9zo+j/yYw/d1OZpGmx/JudzOitVitjuHB9cCPu82+ANBOAyFEcWJVJSkkgSQiFQCQOgjiEQikIg4oBgQqdJIAp88ctxESUERT9zJi2NDgLofbTWl13Izs6/m5218dcsza5bPz+c4m0kZnuYHxZDf2ZF94IaGugtCd6wuwp4OH1KMmqzeqY/9nU9gm7JIfielQXTsamHdq8mQZzZqMMYoIqF/nfE7p1alHr5q+83XdmsCnn94768XYkYhbxgBbFaC9U//8+FnHl5cyrEHlApLXj09LHSW4Ob13au7C5w9sDxX2v63Y5f9qNKoz0z8ePnPm7fu3Bu6O3j9231bVnaGAbmaM6BsM5rRZLEuLNlt6PaZvw6v2Qd1FrMJ55dWFuZmLfZVmxUXLbgwb9k0nRYhEBERo0GEGGYGwFJSWd8QIEkgQRwhQSoplYq0hYSxZIBg+G5Z2oSIeBQghBhal0qnGpGzdSNppBsAUW8pSyM/1bCQqDGQMfmuQ3ZtIXuLJsauj9Do9TEaGf5j4OLPP545deLHwaHholpWKq2alyJc+PHypb71JK9HfjZ5hFzjcu/Jb4bDwK8gEkAYCD0bsOI/P3dGrgkZnmae9a4sWR1b/n2v54Al0T3z++o640HoDAs05DTNbbiHJnYDvp1tCARDR+EIEkFIJIGIIBKRpCARR0EYxYlIRAJBYQQAiQIFADkWJUokxFm8dH1wAMwOl9MOywbdz/Hvg6OG3/auW9YzL8/BZlZRPK89QKMhQrM/DYT6rmK+A5bQvU0kuO872piZHOtwUILI/Q6ipYEuNbyd3Ila7KxjlSNI/7LSavrozo0p2vjWgzeOu/ryfN/WC9lKkMiVkQZmPjYzk6JIxy59tmvndau7VBdgpFdfnLsndGZAOnrxXzs3TIWuxoSVBy4MCzM7aV4aHho8TufP0XfffnP80DtP9xbzXkCu/kxqm9lmNZv0BuuqdXXXYxyacBnGLGgyG+cXbHbjzOKqfWV5yYI4v+huOK4XIGQhozhiLQCkeTMjUilJIm0IkkQs0hqRyrraEG+SgDdHDpRQkiioRhTb832Msxkyh41VJbRp4FQlakBOjFa1IQsYS0RIA991XM+pL0yONd8YHSG6MtjfRxe+O3bkzOjEtTFLL9PaRX5cGfcpElXtmjCTMX1xjKxxjIL1D+jXPP5gACF0FMYTlsO/OePohyeucGSuGalz83vLFBEJYixywgJHkWz3N89vBwkixpCeumZoqO+O06hVlgzbCRhxSgkASQWkIiIkkAQRhRElAmlCAlEs6oAoRmg1bK4kZ4JFlesTC0uBdmRVRMZqEfgBvbqmE5C5xkWZOH+4/5D6Qxo014BaEQDFYUXevFZa9H3/8rEXTiqrsFQAYP3u7TO9wVnxC6e9lkuQIgQmlDyoazOM7wgd1Qe80PevM8PzTiRkK0mWyACgWSkpXz196N6bV43VSJTRdOJGkCFE+fKRfRvGqFb28OFr49LOyjrIXRvL3rpw6fLF898e+/jvz6/tLbV7OdeEDCqbZ+3LSyYD6McNdjdYxozmafOyBY36RbvTZjIuLNvOQ3fDJS8IWcQoirECJLyZgRQlRJTWSQWIgChOalSqDYiTBCm2NDXjKZnwWJBfCSOS5/oYZzNmDptjpzTqkVOVqAE5MTQorSYDskQGzIfjEcgqjo/Q6A2MXr12ZfD3S/09xw993lcsT43n4hVp5cRIEJXHqSoC5Wxjo6k51jdmHLkGpmBFybNew6Z327O5FQhHTtn/cY7k+e2BI3ONSVfdq9sIcNHjGEdYRI5QRPRZHc4gQWSRI+AZ6Z+o2bWlMkzXCyPGNaUkU0FKIokjkQhIRUkURiIFQBJNRhSL2LfCRCruxYzqeYNLTVpJbZ01IKLIfreezDUxE6dIbGvJGz6gEhqWp+8+rAhHaUABeuH9iyoqABSClKGKRue8KCTuafn729RcWmOnaMvquFpzb+GbJ/qmKh4XEqCWRASlMcOxxeZRTIblgYuPb+mSq6/g8qvLI6nJDGTS6s3fzweuVm7597Gys7KMzIrN4kgkJKJg5OrJA++8vGZxG28EYPjy2gmbddlimhrX6Q2Lq+Zp3ahhedFi1i06wbGyMAtWOy6YLeZFT93xKAijeJlwOcVbbObNYgCUStSRlIpEpiKGqANlaiQIbnZykSsJ8EgGY2EUi5OLGWczaA6bJpy2jZ2qRA3I2eE/pdHWAJYMEQvgej4FtHBjeGT0xvWRq8NDg/1nPnrrP5MOLWXHKmqlWig1XI4nxkZIxNLZJjU1bWrPTjlyjUyhLL+25f230R9T8yt2i9UVFvLvy5G49o9lnZBcg5JD3tvuXmsoihAIn5DI4Y7DbN102cET4yIs5Qh6+TnPNUoLZStg1KSINCghRSKiJBaAVkkcQgBIZArUiyMCqEpxIiSFceBR1UtYmEBSqi0ZCxmMiJ/7yVwzJeTcKuxrr3o3I3QQazefqLtRelnB4n/7KgovUEAUgAwHokiUT+zOtZUNp8VDEddLBK7mub7D/ZNFK5IKgBQJka6VpPTMZhZZCWRIqjt3ryBXYyb1/Zi2GdLA/vazDtXKrOtgYA3NQoLHidLLWiKdBCM3z24szBAAgoSbX42mBQsYYFoHU0az4csALJoXdEabY93lsOhMq1bzPKJ127Q98lkUUxOxIMuyqL42qCGZCMQCqSSQIdI8EUT1yWlHCY44ghaVIE6jI12Msxk1h6fLTltDdYikLxoQuaGriYYhgCzJhFHgAYgwP3oNYxih61d/P33o4z4jcKzy5O1IL6dVyOCPVP1ypRyl2k65af9BcuQamgQ5LZ1dvR++jOvhl8Xl8VqR+JtyNrr+r00rFnYD16jkIO1RXdGDT/NW07euT72tdTeyM6439Q9PLodOohxBhPAdr7ZI5MQccQSlFUmtiCilSCBIBKVailhEcSISSSkgkEDEYURBmGoeS0p44Pge44Hnh0F1GEaSEpWR+8HP/YxcQ1+ue/Hljb7t3eyd2JmCJq6Ala1UIoUo2CtEpRJDVnR1wrl/eHQSJS0fn+XJGLN68SdGXZYItTwRoCQoJalnMjaLPaREZ0YPrQ9rBdLKE8PaUEYwgLj48hS5elO+f9+QJTPrCKkACbVSQyR+WpubMRhBwvW2L5OGWTDMzhln9KaF8b4B/RJM6MzW1XUnWoyLSyaYN9u2TcujIGxCC4sQwye8mQEKTaQkU6kSURtHJG0dUFTJFgMe+AFCn4QfCDm4p8Q4m2E9rB5wShJZ0sYSQchG5P78K9AwFjAWkkcsDAiMB4UxolGMXOs/c/KnXBg4nnX7ypKWy2hWI0WjPsrjVSG1nWpjvbjbkbnG4l0zOxFNVuf2fjjGsSETxLj8+zFKjP96dPfmx7tC17AEvLjK+owkVVaORp490qrWXFKmXK5sHxg07rMkxhHBEh6YpQWyooTHEUmjZd1UkkAUpCKKpSaKSCBJCTKFSEQiYkSB0EoKkioJPCDiFMAPKIy0qIaBHySjn/cx7hpacq3l46TREWgrP3xqZPLE28M1/X8VhbAoWDJQCUEpCvSUnksW6h4nq6SMqznfMM4SsRKADCApTSDNzGaQEl187tXeDrlaM7LV716RLhtooPLVhhK5unNv/gsnR7Qzs0yzhELCdR0Di4FDG0qcNQYIpOlV7V8ndAbjnBFNsDDz83PvuHV2zLhkXbGtri0YjKYFtKx4TNujgMUcFIPHoOUoNkskYxiIiEBkSNaC6oSBkMaSIRlwb2HOZOQHRFHMwjDR/qn1nHE24+bQ/4vTaaycIbJEBiBr6qW370xoGEsGUJIzRIwIib+QnZ4cG7nS88toLfAI9dz1yVi11sosMiVq49Vx+LE2tknTFEjl422OzDXYZTtlT6MxgtEQIIciYmGUiL8bIA1Gbvz0+fb+AjWNAcODrHsFSSK+ABKajW2F+ZlXciuf9g0MDi+GCYtgoZCxXS7Vo4QjBrRRkkCUIBVRIGQUUCx1GsYRiTQBkUACAcRCGiU1KckCwGNcgBFRFAJBlECFPz5fZJw1tCir+N47qzvoc/U/vnPP1j0H3jp+7qal1Z8GCKCAcIbWV4Ei4QhlzYe9TQ3pqQn8a1Y6qtXCt3+rJsTFSogMZCIAmsHAkBKdGdi3opgjV3Om0LXhyJB2WcAkNz56pI3XDxxezyuny8aZBhLA351UIhFSSYoZKUOkydLE6S297ZzNICCQKHNut/WN6XVomJmaGPnS9bR1wDQzu7Rst6LDOq0zmBcWHR7DclrEETgAQpyIAUsBgHpaktKqThwJpY0lA+s37Irhei6FcSIkJVE0fGZbJ+NgM3AOC4/GTgqytYY0AFvfiaFbEwraEpFUFHFJLEbCncW5OznKTxaCOABKtyZztm6h4S2WEwlrNqxQNda2SYMmDFlHXz8y48g1urBkaH1/17d3FMWToHd9JptbMEMhFeTfiCEgDe5d/WZbN3cNzABPVliRKY+XoKLB+PPTP9XlNU8+Do8AmPwsVcQTIRX3rCDhAiBltUxJUpogDiIZVwIg1lJEIZAASONEEuJEGdKApMTzeeT5kSAORF41jGKRalx9ezHjYDMzI0y9XlEzFAv59x144IehwZwGlFVi/weJOcGidVO6Jedth+6cW1WZ6Ur5L+bqhVznli9muEhIrIQIUiAWagYr09H4yWdLHKwBeaHvtbMV62Y7p8e+fWVRnrNG5PD6dpzzHRlqhL83qQRPBBCzkCKpNCxVL761rM3LsRmUARDEq65WPe4ZHsHvIzD67evHzuctfZP6OesKWNBmMeiNaHJsG/UmjhjgCSGOzJvFGCxH3mLA6oE0lAag0kREsTRakTXWlW8uVU3AACpUXcxPDP7w7oZOBs5mZs463vwjMpa0IbKGAIDqEMWDA4EGjAUlUsREDAkXsWfO54vlOotBwdzNfKGStNBUXvK0SDC5GJUnYm2bhGpgLBGJP/dtckau4Rl55eC8YeLXrGV6oKPhwMHDp3rGzEhIwt8HERkl/Oql9YUZCYDhMWlX8zLSUhTK0vb+d08fNja19gz/nNLNuyNacqGkAogRxSIBtFGpkCqlOICg8RH4AYRMoxgiEUgJkihJtQFAEnBDAY8YBBGiABBJqlA++liBcTZjC0RS7cMZt7EFZw+ZBqAADSj9Z7MtDUQBgUJU6qSkBnIHno3x2Y83WxvL1VVaxtW+LfPAGwMGlwmJlZCRIhaJnsEY+Yx14tq7fR4HmxE5da7Z+2vVutnMGVz+cFWRg82QHCg8vOdS1ZEh1VJCEAF/U5J4DObZjucHLEqlikcufvBY0eNgMwxIcp90f/yqNwGYrcu2FfuycWjg289pk2XBPLdgt84ZDXrzZtW0vSDiAFYExEixLGjAEAFpFJA2UETW6TvXhoqVBln1WqWUu9F7/O1t6zwGDjZTcxTX7Dp5YyIWUkFDERFpU4dkMFLVUFqBEggmeJAIksQDs4Ig4iKwl0wseVo1J/MNqTl0fSL0UU1sk7q+IbIE/+q+xwqOzDUej1HVfTF+e3Kzoqa2Eu9+eup8/62yl8i/GUfR+efzbKZmeMBPysrOVClStHkFlXfvVdc1veibmjfiiiOISwUJgCcsFnWlgKYkCuLUH6uUK2FEqUpEBACSUi2JDGolUg+KO1bQhIiFDBH5d06/urjA2QwvvfnoqlaSvXa6z9AtFfSfLf1LFikgXpMCraLkUzqQWgESimQsaHdZ3YPVHU13L4ukfB5Z3ShNq7ceGXe4IGoydcgoEQs5czEkr7FODx7d1OnlOJshOdp7njl4zVfW0WzkyGr/6sFnFnocbObkOepY/f6FinVKQkFQIkgCREqbRxKPI8eslis122dhVPnr5O51XXmPs5mWAVGlzra+AuubGw4brtptq06HcQpg0mCeM5qs9jmT2aBfWqhZywCJAAZmZrFnsyg2mFcgEDQAQ9aQqPpCyxQGcMFvf1Suji75IQtcxzJL05f2P5zhAJvBea5zxTM7jw+GqSSliUglMek6RKpMUiuhQIQkAgtEc0IcIIXII8eoq1aWo1UUSjFTCSZGI9NIyzSBJEWpqI6N3Ll84p1lXuBGIMMDUDTpxp7UPHne/PXvY1M3RsYmS24iJP42jHXif5s62EzO8IAvkUnjJdKUS5k5ecV1D+Fpx3f9xOztpYQLSaSIABlzAygtRZxKRJQE96vkTwQRCUkRJSKRmlIAUNBQktKIS+4YTQmYZxnFy+fPHNm5dmExx2Z4hidVJYjjJFWlgTdPT1hhJPSySkPdBdDvKYBY0jSvlJdfad/TKwx6Hd8NWNMC1TkC3v/INOGh176/5QjZEiACAVIkIDMrOKqee/OhNg6wmZPniv1/O/zzoJ9aIkNE1mjQLAFZvfvzoS3L2jnAZlKOHEqr3z17L+QJMd8jFsUAOHzzEPOcRnkexYVy1agUfjz82qPdbR5xNvMyQvXt1nHHigWtNrRaFuaMpgUzLqFhyoJmi9WJkybrAkzkKk7AOBICCQJgbLEBHnHkY29QgAZgiCwhmIiVTmJtJbmRCwPjPx79YykkRr4XIHT6ns2k2QzP6YXfbo/E2lgyUNBAEgqpa2CsPzyhJRSIwKEYNXEkEgoAs2wj0hIKEAwQjQRe3q6PTBjbMAkjqbQBAZCJiCNdfpLRKABggAdZ3Qb9+PRSqTJ7exJTEzfyZiz+KnRXBo4uvdTOwGcyAIYHwAhE8fK0rMLK2if/tLc+bev9rhudMhIvEhxISJJIpNFS6TRORCyS8P5ILBBUwyiGhEBCCoK0AhGQpFrGJBB6FEQccehUi7d/P7j7tU2PdLdxNuMzIgQQgOTdoP7JD4XbhSrjHkuk0iCBuxVTAMsDLSJaOJaSAC4sZkyNXOwb6vnmeU3xLzoMdbcK5QIG/jcQpds6N+/vyTssEQQoQAMGMklJG6IZCWwQRoqp/vbvJ7sKOc5mVI78/JUv7Tl6YWCkUo1EKpU2dlaEDO6cP7h1ZVchx9lMywGva/XuyzML5dLCIgDT8QNGA980kjizq6W5W+NT2bGBs59u7O8qtuVznM3EDIBY2za7aESwocWMaJyaNDvWl8yLuORYwQ3DuGnJPjV2u2QFMRctE/iEB8wsguU2FmGlKo2MSFop3MhPV34/tOfw0LzHImIU88b5J9Opv33ONoWOyBIZojoQfhCl1ljSxokhChWkEoREgHFBlEBQC+nXQ62kAhAlkMWA69xtG6mz9XU0VhFKw9iGjvwD8/mIAGCAJywY86E3f2OEaLj/wvmeP+Z88ZeQMekVGbKOBt/tYuBgMz4DYrn2RnXzhxH9nHF+wWQYHsLLY3fsoOrGggNEkErXTQVAGBkOUkGIAhKATKB0KpTVkkjpJBBpIjUlQioAkgfW4vTw+T0vrevv8jibDRlEkUz71k2tBvPcYw55ll9ecmxdKAFqRUnp/+gzkAF8dUklj/jlkhSZQ2OT/f87cfTjt/bsu/14k6K16mZBroLh/e9MU/va7Z/9cmO2YgURUZxIbQgyJZLATGXCZnHUG710cPPyjhwHm2E5qK17xfPvHzv/x2C5GiXK2IYMNJoYufTpy/3z8jnOZmCOfNfaw+cHx25nZ0vVRhBzQcQQMJqBU5qTmHnlycHes1/u3drTVWoveHxmAgZ4EJf3YmJh0Wwygnlh3qifsa0v2yy6KbPTveOYmJ415Wezt6eKViyIJIjIgNjDLDK2QWQMgEAEi3C0IrQSEUmrpR08ffLIwU+++pZ6xoqL5apRHvlwbfofADy38YzvyBKRIQ1AJkHFryaGrLHkrD9f4woSChLgEEAioVoKrloTSV0uKc+cC4RytqE/dNcXCVJd1zryv3yqwGZThgeysrsPvz575pv/fHnk6BcffHRyqMh09ZJQgKChSAIE5cgOHXqYgYPNhoyytnvIsHF4EmNjwMaifqfp4qXRgmNVEHCRQBBZSAKgBIDK8ISQCaUiIiQilaRSoYyWRIooojiRGlItT6GZHb7w+iPdHR5ns6IIxAJZ1reBgi7+UKqYS7XiHz9/95+Tf7DKbKw9S6sV+bPn0iRH7+ylI55zac+KCTTcWsnXzUF+8NyQjyKLUd3AcKOq4Mr/DkpTW+djL394smfo1xt3hstBqi0ZQCYiSZWZoSyOli+d/vjzrY8sKOQ4m4E5CgvW7z5y9updXyhjm2Wg0cZ/2/f4/EKOs5nZW7jpRO9ItlBuhEJptUIG6mexzwENJYPy1NAPh/c9+dDCYj7H2YzN8EBa8GJwXKc3wPSMyTw1MT0OEzA2aljdxvmpOdPNfLlSmJyuxVIAABnMAIsS8XLsQWTJWOPfGQqslgIgo7S8euLCxSvD1ShYHO09dfTw55/t3dyRptQ/Icfi3TcSY4nIkFYioqDqVyCMJWPJUWIarlDNUkmOhIRUd0sEcIt7jqcB1VCHI3fv3PeDWMQRCW3l0IlNRcZnFQCGB8B0P7Zlx57XX925dcP6jS/8e8CoHA847Fr2Wkm3Tm6dfHsFAwebFRneVas/cEoRCSIXRZbEjpemJnNFx244IReIScIigVapACbKlYhkqogSkQhKtEyloTqk4kCQ0obUipN6ZXRTZ5vH2azISOIVdxo/NLSC0JNvfXP6zIHt27a88NyLu4/WLMPTFlPACrB8QQFBDtHzF/WHMyo54Je+ZSkgiiiMuQYgzKEzB158bvMWYSkintheZVZp/ocQpdtWrXtu/5HvT/14eWBcaFvXQIowoETPPGCLsNw7+8lLbz7S2eZxNiNzdG/57+XB8VjbybI0WuXKrr52j7MZOrf6WNEMolgoAHIlDcgR8gHQADGnMvX1G8vaPM5mcAaAn6ApqHr47FV3T+8gDI2hadFs/PVzXL9iN+rN0zNzlZpRKppxC5jFgB/0EXuzGN4aa6wT926VpdWSKBEKqbh9eTBUjqwjqGC259CLG7vXdKRT/4w5r+eDP8pRqgGllYQGKKqOh9qSsUQaSRDyJkCKhATU3UpSUlPkxUqr5Y2MJirjYxgZvPnXzTtDt38/+c6TC9oK3mwDDACPKN3RuWZVJk2Uwoa9IxWTPGhUar7x4cbnj48WDRQuvt/fzsDBZkmGl+WgSM6lJHoaCe4GAjRK84uG6TAuKIEwZI2ATBP4FQqJZKokUSoSkqS0IYICtAz9OE2EtpPVuNifz3E2OwrkORUNbw22BpTUU3u3bCRs3bx1x4t73/j4phgfUxqAQhZYwUhoTtFvFgQ5xBZFc4vi7Pv5shv40otZrXLzvzu2nWcJJbu2hR+vbytFvP+t6cwD2/51/Ncffx/0pW1Wx9UKRVKZmQZgHy2ePfrSjv6ix9lM3fO5L7WxblL1ZwxDit+3dnqczVjb7itotVLZxKhf1MMgKrIsjR3s8zib4RngSxSZZXWNra+HjGte/4F/273ptEyOGSygQ3GBymbgmzWfCwnAzCzqLUeIPSMawJJL790YTq2G0lCJ1EoEkXFWy1RZI6ABe/Kno+/teCj9zwCvsPHnwYrQsPUdWYIIhDa2roaiRLZoVncrEqnhmSS1WqFRkNo4siQGL579+tjep3s653cW85zNxmlKtU4TZR54q6RetEIIclMV5n29OkXp7iefw4ZMCuAAmz1F5SMBwnKEC+95HIhW23qlVl2YL96ZLZpRIogSbckoqRUFFT+IQDJVWipKBJGChrFKakTjlSCc8KVtXgqYva/O42y25ItS0hXJ2v19pgYEqH9nOrXqiYPvDy9ULa2swYsFpxFqsEKggLBKzJrTswAYfKx57QJrP4ew+k+Pfa2bFXNOn/pk18ufzWtEPJr//LbJfJNRSHjM/xKjqZueeOfUhFB2kiLyPddj4u+HiCDGLu+bD8k1tuKVMyiNppnFgKxUeqqMpR9f2NIh19je6gMXy9pCAoAhKF2X6AEzohqMlwOpJ8Ew0cXPn9s+FTQeMHGaqpZ3X6dsLu9e8DAY8CPugXdrRY9G/R+50mKl5sWRY1oBFxIgqFgoCYI2JJkgp0SegmjJySQVEioRqaRYaAsDiwL9S2fucSOS3PqTyl7yq8TLg4hTAKgwBABLcRUL5cwWPK1W6lkAlaQi7p357PUn7r5l9WQncKOeY95ha2wYuBa6sf/Vdw7e2nFk5lLJ3GilsSW7b2uZkCjfuzuEO7cG3OhE98aaY3HBE4mywAEAkdJJNSIRkxhEg9hbHKV6sRRGjI340fCV36umOQZOPbF1NnSjNZdPKnjcb4lQjlDU/9Jb6bmEIv5qam97NclSgnh4Qs8SNoZ/YBwRWXe3ALUCprR3HuEo4nbPJ0KhNBQ0gDt9FQ2psA/+/L93r9s05cg1LE3tOtrzdgopDgMPcfJ3RKRv3DlBrrlFl269OjfmaHISwF9Gg9T9v+6FakqMTQdOPXDdVOCam7cvWrfz9N1Yy0QkpKEAIoKuYx4YFVVHLnx+/OKQaIYBiMZfH9yxphuQa3oG1D1mx9ZuMBTc8wcOAl7XmnXeaFhyrc1PW4av3ylXDY9RHHo2RVwbUgIKUoNgiLhfr3pSSUEAEfdF5SaGo1QqaFAqaRAz4KNYo+PbHY0Go/D2V89r5HOxmEWIfcYwJfOM+ZrSCpAtVFjyKwAfnX9odiyg0ccWX7FGf/L2sDMtYtyXq6+dIWfkzMgsMHMjF15p45mqjOJUijjwx8s+D3p96HGtzBo9x6csR4A1gAzCOCUBwCz2DFgU+2QiwrFypO6d+Phb3xqqx8nFN3eu6wZu5GLC5ZyygQOKh5t4LkGKiMRpnDf13a1oNVMk7EHwDCLHYqP61g3VoVoozVXiaEQkiBRx61td02wgCgVoKI2coSEV9Pun92y/suOamKZ3vXlq0ZLRRJNIWOhREHHxVzGgqXKm/MNba6jJgBHJH33jzH3pqIGxEHHguR5LlFYQdM8lwwM3vv/kXydvhnoKHIXntq+YCck1Oc8Xir2bjwwISUmqNJSs1TAAoIgeBCMDDBzYsPbZNz+9GhuyYHgzE+XF//51x4pOQG4EMtmDJvuG2+PFzVVct82Mj33t/9QLw3PmmbmpCRSq5DIKWUy+x63RqVASRCDShhQLoZUgCVCC2sLg1Ws3/xwSRgNKplIMYh+bl+jovvWhG6HBLUfFR5bCsGygAKME4j7TgFpeR7EUZS968W/XhORGP2c915w51Fl8bdiZltBu5CnPmZEb5UREi147MyS0jCMiCkPBw6DP491eM+nNWwdRjmytjgIhKU0EoqXl2JuxxZFnmJikGiV67NDWZ7efDR1Z1nRefOEnkyHZ6AEmTn172LbwNK9oLHx84F8g9CQCgCeIiCsdD2ratyhGIwQpACJhYRxZVHUD8sZ4Kyjd6A0VJRQRwzOvaytf9B5T4Inl0B3TyM77QkMB7/9m00pyZNY81lm9Zefj5wdDbQEDS4ZqJHEWuJbtBVz8NSCVBgxNypEpn3njkXkhuYbn7cu2HLpc0c6SIQvpmUsLc4U7uaIRJHGIe80MfvHB689vfPbVf18o6+YckalcfH/VPI/MNTzPIb/opc9+LQullSRKiSRpGCvKo4k21HKIfVx7Y9GCpSvWvbjvZ99qMwbi/uXT7z1+6xyZuZHIxKtyHvZ9H8MJvW7858g3GP329XPXs5bO3vfvzt/Oj08bXsAI8INYGJIx1VdEhhSkklCASESyNJm/+stPJz7+6FvfKsha86Lyw6G9a8jRCCFnqw58y+rNWABOgaEQSoGGapYK0FDWAhdgKOL3b+86cq2g8MHABx2Ml3aVXStoJ7ayHJkb7UQExhds/PiH4SACEgmRoOVrH8wtGqaNls0Qa6yxRFKkWkmkJLE8iGJvwhaBhQ2QhPDYxkf7ep744NyQ1v4PFy6eOf7Fmfe2d0Nyo5gRKfPL8qU8fnLpOMW9b92zmyvWOf3YEt2asBs72mor+/w0hIQL66KEojXOuiRyDa12F6GWuZDXAhF925YC3qXy7ocLUX+AwVu8NYepJB4++4fSYvDhnqu75JqZLBybXv7c/ksVaes7awSPAsdcKubv5CvhX8FomYgAQjfliMgGfx7dsqTo5Vzjc4b8/NU7TtyNBKr3b129ceVy34Xvj39x7NRPg5PFOm8tJ75++fH+XlrS9+jLh/5MrTYg64jIIhw4+caqeTkO1/wcgNf1xHsn/4y0TFIIkNQmvnXm0NGbUkG3mvDL518stXctXbFy9dOvH78tBr1zJ4688dz+OzdOBQRzozMuo7S+tbN/ZHzSsGDSG3XvHt2rrSgqyNv68cjt0YmiHbAQlickIUmVJJFK0iBloERCAIRMvJnh6eHDH27f+Ogj6/YOahGF0A62cOLg9mlnZG6UUuBs4xMnBireWMAQAGYGFc41TAKgg0qhwsIeKWwQBZaO3D3tjFw75J19BcaBrn+Gbto0uco2xuFGPKUzeN0bPzi478NT5eODycaqW9WPXg38mJpd3okYS4ZIpZAkkAjywHJ/EPvYW8QGISMrg2e2rVg0v6PYufzpfx1+bu+uX9y0Zcf9O2YCcqMJeWcZlGa27XAUw5/ufTQv6o0W13Ddgya4d79Enf9pZYIiazykhBJZNzrobANSOteAagImPI3o8lDXTUbctkoRI6Gd/bJZQaPsqtwnz2x69JirF97/47Wha2oyc6D5a9755npFpDKNfcC1jYXs2OAvZ0+dODPmaVk1raSYuHP1+r0g1ZbI1TXJ+I1T76zr9jjYrFlY/OLHn36yb/f2rfvefuOVF57Z9NiGTU/vOHhm3Het5X/48MKueR1thfb5j7x+5l418CtEdP/mz8f/sXFJkQNsluRgnJY+f/h6kEoiSuPy5UNbVi3DvhEpQK2lJspn17flC52LexYu6lm2evuJw6/9YefWDXMT5MjMjU4GeCCQp5c09Q6NG5aMZmN76fWCXHWiBFc99NlMYXoiV3aY68RCQhKIBBIipUFKQgkWJoKCuesjuQt71qxet35V77zOjeciQXL0xxce37k+dEbmRi2Zo/V7Xzq1rPCZABYvmnI1AOjZb0713zyxqMLeYi8KyMWjz94x64xci+Rg4IXHL0ybFMH5Jxhnsz4ZWC0HQ67Q1vHoifWR6myAnKulTX3D47POkLZEhkgSKBVAHPtoqQ9vDBM2YdDgmROfvbGis5j3CIXi6pUIyNCZmSBzI5sBAB4w8gozxcMI2lqfj7s8hm8/hz45dpqzvn2ozNQoWp004kPKGutGTqbWNQE+onRLRfrOz/UN9x7XdukHmjumnWuB8Hqx59h/Bphx5d9Pd3dQ5pkLf3/w/+5triQHUOzb9N7hE/Tfg/86dKwX50//55P9e3Zs20pv99Q1V8ooSdGdc5/96+Bnx0//9OvV67fuDN6+cenUwdef6it5HGCzJgejUldnqaOILsKqjvYM2jK0au3zh2dMa1X39HR2FDwOUKHr8beOnDh6aP+eXa9ueqy35HE2q3Iw5BY9t+/E+V8vfn/y4JtPdrd5lH/42DDu+sq0jLGojN/YUshxKrTDIwClZddfPTNGzozM3GhlgAeMWHW96sHj/mV7qypFkSARCRjs2PDNnYpRKs4uGA4XJKE0ZFqjCBpESoIbcPPXrkyMn3zmkd6VL+14pitHfPG7F298vWlBx5kZmRvFZM46m+55/mvNvHzkyXvuPvC9gquhC0e/OHNsx9a7X/5yQVR874t3X3ro5isCZ2SuPXIwADz/yEVnpseJS9s7GWdZkoMBvP25pgKlIjlFpc558G7IsL4dTC0RGU2SQCnJGH4Z8AwxYzMzO3LgvSO/ndlUKuT4ZN3IZ/Bau3m+vWfqlNo7m1veT2y6fYbuu8rsbS5QJ+YpCupD3xyUyJ4cc80AcGakglZannvjuY/65zfM9m91uSpF5g2oKZ24tmv3W6Z/9uM3H8ukKJ2iLZvxDBw1GMAB5Nrn96C7i3r7t2zFk48/+lB3Zwet6n7q6IIyKmNkksrK+b0vb1i3euWKVevWP/38lq3YvPHxvs5CjnGAzcYcRKk0EaUoTYTOTYfvONNK0YfdxYLHGcCRy89b8lB/78L5HQUvx4FZBuBgoFLvI4+vemjJ/AJnHEBhzZ5/f3oxkrpFHE3cuBVdWc3BOAAGgIORM0q6kczwgBHGiQt1HTKGzwMGALDj4J0sTAtYqjIpkEBDJgJIQEQagATx6uy1vqGxi/vWrenufvRvLy3zGAfjix/uYDAjMzeqyZwZrr7/tY8/P/6v1x+/bc3UzPSKHf/oqefhSV05dWGYdnaEYys27Xzk6bf/fXBTN3RmRubaJ8eGUaelmQZjq9sZOMugPC+JEwGgVJbx8vuknwYNP4s6FkJDQabRIPKxZ4mNvZnB/nf9c+9eC/Z3eryWkWuRqJLGqa4UvrCwFAPfRia6Bj72leXWfVmLsnQ6gwcyfcPgzy8SR5eqzjblXxFKk9K5Xe+PVOl209DCmmts+F3V0zsFI1RxqTH07rb1mRQRpVNz64LpFa7xOVgtZ+BtmeY2apl58MCnAl8NY1MB3P5kY9+Czo62AvIACoQ8ZwCvZbMvB9gk00Qdj+4eMFa3irHyn11tHqvPGzJey2ZlzprlDAAvdPWt2n4xSHRLuPiXA18M6auPMs4mSeZGOMNjeCBIieP9loGu3mrPkQHTcR2PxYngBJWKOgBJIko81zPzY7cnf9m1OoP2Yu9D8zkDwBkADjfiycyc0dTKFV1yFnYmp2Ym5+48puyHRdr89uvr2bFX2y0EyKy7suOMzMy1Us42htYFPk2dcneWsxyyKXOuIL5wwYPsakvBUz9aYw1pkikgiZbhY89ikYANJvc39y1b83n1u24vxwGWLeMSgC9Mzmt2E5aeBdDfWqHsis1td1DSl8IM1Gx0vPefshv5XTehEA4ypS9f0Oj7ssa1KTknSM+6B/tDMUSpoeiLTd3pVMu0I3MjkU861TJNHdveicVXwVj/rwH67o2+YsHL8SlkWTFNmQXbLsZWm+kzlojcyPZSnjcAUAdgszoH6tTnyOXnbz4zFiW6BQb2rV19ZEJfXjG50c8AD5jf8dYOZ9964qXvS47LwihOiDQkEaWJTEmSFhEzAzKzZcP87eE0pdI5j8DqcgAsC5KZOTOj5Fh3anrcrXvJqw2HkvLhnQd6S/NvpwMzg5kzIzPXVjl6Lzk7ejyaOhftznGWaTHx5QlHgvdFYm+rb401RFpIo2UawYzFIhYYi+m3vZ2lrmd/Pt3LePaIBwZ4As1jD8U9Q9+L1jYTLW8YUYuT6wdbav3U3+7zLPf98BukS6VrtifgeuS5t11Zrms1ob0/NKLfCUDUH6HuymcRLYUub+tKp1ZKNgqmPE3hNX9dVF8B53/2+o6tqzo4wDhYkxwsY6ZzxSeOjkhtpss4Fcn0r92LPM6yLkf7mqN3xgM1bZc3z29bciiMjixkGZTh/SHT2Xv7pXXdGw6NGQGjGDxNNCSlRFIRaRXFViBZ7o5rT72ZptR9K5mZS1LYnQjhxvaeVR6C0Li8c+1D63b3/bgpReaSZObaLMcLZXdy2f+cmSJ3ckOBZRsG1AYSpUMJjIB1n3ZSGwJJoaEI8Az0YwFDoMc2tBXQvujF5zprWCaV3vTR/uICvFGUnENbeDJpWpfBOL94zFJAzO67fzkKXLNWT44IWd6+cfOCBpQ2XBTJ67p0A0UW7ZnKqmkNNfVY+8pGe9rsit+fVc9DMs7f29fZUeCMs8zL4S3bfWlc6OmBC079++j+DUXGWfbl8Pr/cerqsJoW4/542st5pe2XvlnnZZE/Ztpe+2bH2s5VD+z4vhL4LIxknNYkJBVgojTwpCr0L3lDO1L3yQHMyNnmD5W1LKmDvo3pDNCxtjOdasvc2/bJcv7UiDOl6P8UGWfZluFlrVJc0ALD47lNt02iiDSlwmiVEvVZ2EPtpWtyHicqFNtzLKsyWOaq5zGi+AS5Ut1VKFAo1X30XILRztqi8+J+EjZD3nmt6K0tL359qW9SQQNZEh25n/zK0vXZN6KR8B44Oqdzz61vu28gA03u+lQYQzE2eqed12VZmKNz0+Ffxw1Ng6Zg/9IFC4uMg2Xj3PxVrx26rqfBuJFXPA7QwtUPt7Gsm+54+JHODNrpkW9NJwBkGkoiSklpaUQsfa4rR36a79mSStP9UXpgW37wZ7kcqW/sakulm1P30xwE8j60U6o/9hhnWZdRPhobzOExPAAvbf1p2FdGE4Q0KjKG70UMmPb2TzneOLvA1wc8hgcMr7CdJ0lg4hJlcbpjH0eQ4ipGnW9ctOOVYUv1rJttAL3Hzhy/Zi1ZWmlF8fRncZZWnSxV35YJGEjRuvOVt155NH3/YGRjP31jSXgIxqoP8owzcJaROSv0v3J4wE69pmBfJwPAwTIyh1fqf/2aM1OlKXq/yMHAGQcyD6WpDUSUoUe+GVoIPJJxpCURKWgKkXIV/XvjewceTqVT99VknSMX9h7WMoS+9ECK0qnmNN1HgQNgPVcdF9LuG49xln35IomAx/DO8o61//xTw4Ck0ADYlnqxZ5P+w2MBMYCDcZZhUQPMOTmFEhWfJ1InKSuevAnQcwkNtn9tUFbO1iFNUMXr+cHfhW5Weuf7P/nx4jgRw1Np4Gx7R9fNt17ZlrmPMDKsf/J7Lc9Y+k+BcZalOcuV+t+8PmWaon92MA6AZWeOXL7r1UGnp8ZAHV3AOAPAAZaB05RKE1EbHtz6RdVDoqJE1WhEEkT6p04gnUqn7rPJbds5fstZLab1jTWpDN2vc7Y1kaLshpayHLIwwwOGdz4v9O8PTG0C8rFfvhx5Y9iBiYBctq6vAj6IJZiQfNvDnVIkFIkLt113VrvGCqxIIxe1AjSUdjpzL0t4AMBAuoYBHlC6I7Wx69GnOu4nzMit2Htcy3PHS4yzrM29+VtuuKkxNv3PPMZZ1ubwOt+pOD0loLPLGWdZO93ctva068dKClIE6EQYrfT4I6k2SlPqfpzCR+JirvJYqo3u33npa+UC0NsZZ9mYAd7vedsjpzUMEYSCjxeWvJnpaysCcq2Y+Q0DEgEPABhARVVNZfkHLrTujTiKv6y65gWqY1DQUJF2p+5fvZ/AY3h/nk5R27qu9vsKIzex/aOyWF+ddeTaN1n3V6e1DFb/3IwLrIWTrXxyUfwUmB7d6qh9WcKC9e9E1VTLVGmlVaKh3LdbHLl2TmZu/iM1zRkrd7jA2pzbNuxMU9r9MyTXwoPxnx1Tz5A4siaNoAF3aTnPsawukCIP4jP09POrj6YIhWkg+AfW+aPOOoPBs+PVUyduuXJ96AqTuRXz49QqzCjc9FqsJRjRN1Y6cm2cbOLe81qCyksrHblWTjb/3EDMpLye2E7mWjiZOQto20AYKS0JAAFkxG4XWHsnd9eCbV67D1xI7a6zT9lmjRte71oZ2dSeM+qFJTJWkiG4oQ05YlmeESRerlzX1TV3ThzQk/U/osqEsy69dmz/jupvh99aF7pyO+ZaJ7nVz/W1kCa8vNKRa+dkM3/q6aQcvzznyLV0svWveDtZo6d3Bu0sHdg5URUaShsAUrmDFFiLM5t62TWl3XkvINfqyfVddKYZvc2Ra+c0e+8FZQFrgjWw8Vt5j2V7RpSoLv4HyxuaP6xTdg/JeYSGrzvrxi58sOPlD6NP314ZkpXTSsnN/e+CTkI7HOw6cm2dbPULkWvOOPO3FY5caye75q3JGHd2V0jm2jtZx5GoKjVgQEq4S11krs2Tu+muM400jfUzci2f8PK4Mw2MO8ED19bCuf+NGAJDtuaLTo6MB4xAHCdP02TnF9QOHDi3KTkH1TU4un5g+9NrVu3at/mxomvT5KYePO9MM9ol/5qgwLV3chveMk0Zp47MOnItnoKN3zVn3P3dAZlr88SW/ByS0QBsYirrGbmW39kTuUaGtrKctf/iYW3rGzuyjFFbMwrXv6Fe2BJBuWsrGGdzQIYnUKZJZcna+0tGch5JHYnzf1/R04X5K19fDd6qjGzsN/ecbmRc9Z0cwbV5si3nmzEuOTTPkWv1ZKsuOGsaGDe+LSDX8jl7ejCQRoOQYg/jrvX3fKUbwH3Gcmj/nK244kwd7XaxnLV36mz9VD2TJYnyyxxsTsjwlBkMiJIyG76MUHKOccHZ15YXvVyBPXV6aTFjGZltGXS6nnEj21kO1u4Jay8Ya+oY5+8vMXItn7wnfrFk6hgX7cpR+4O3pxJpQ6TcNyWe/YitvubqaPdHiWMuAGwpuxrtzndwtDgLxnedE08EGX7YztlcUSBheIw0s7Kvy0Y5ShDl7WNbHyrmOONs3iIvx9o2AS/fddoSGXIDm1mOrO0TPXlRWxCRcffeLjLuWj8vrP3RkLZEcGp/GyPX+jkWnoylhnLXlzLO2j9nWys1hqInwNlckKPtQ2GJjBtdxThr82QzTw68sVIc72Zzh3OZxNyGPtglSNesx7b3Lyxwlt0Jub+NOGXJuCtPMI+z9s9p/Q/CGtLu1tY84+z/Abm36jtjjdNGHpnPuPt/QI7HftWAndjEOJsLoLA/tUTafcg4mxtytuCkM6TtTsZZtqfg6ndZI/3lUcbZHJOfkHW7qZVjzd1PN/TkOWvIs5hxeG+MGA06u5LlOJsTemuPDim4m89xgM0Juffo/1KjlX9kIePs/wm5t+m21WIX42xOyNmC08Zq932BzxXA2cprTrqv2zjL+hRu+9ypoS0cbM7JxKkqrozQnLr8xXmW9Tnyr404+mEZy3E2N+Re75u33MgWDrA5IveWHZe2cqCHcTZH5G07I/ffwlwBnK28JN2fixlnc0aOLb77ZRHLfkbjv6naT+exOQiASAlFn7KzkvMs+3Pk3vYvP8o4mzNyVtp9dbfHweaMnPV/7x/uYZzNGdB99soyxtlckbMNN6LN4GwOwYrHRh9nnM0Baer4zTWMszmpKD5VnSbls7kgZ8XNqxhnc0jOFqwsMc7mEMDq15YBbO7Ic4+t4mBzR46nns3zuQSAvsfznM0JrH9tO5urMtJUEcObG3I2J+VsTskZZ5zNMTn7v8YSA5+z/L95crC5Jcecg2OuYODs/+UdVlA4IHjqAACwyAKdASqABtAAPpU8mEgloyKhLtnLgLASiWRu/Da03iZGNf5Nlvh7PDPqWAPxAibPNa/ABcqXDfM6+mQ/eP9n/KekXyX3k/OfxX+a9cXax255mHVnnm/8P7Ue8b+t/832DP6R/ivPo9a37veoz9xPWF/837je9n/AeoN/Z/93/5vbR9WH95///7jX7fesl/8/3k+GL+5f9v96fgL/aX//+wB/9Paw/gH/x4mv/Efk77jfjv73/p/zF83/yP6l/Xf3r/Nf+P/L+6dkf9b/y/Nf+Y/lv+t/mPaf/ad8vz31C/zP+s/7/1Qvxe2AuJ6B3u79//7n+Y9TT77/4ejX7Z/tvYB/qH+J/7nsj/w/Cu/Nf9n9yvgE/oP+P/+P+X/Lf6cv8v/9f8X0Gfpn+3/+3+4+Ar+ef3//y/5j27P/p7v/3D//3/W+Gz9rP+r+f7hUYyv4V//4xwlYNcvpxoNk4DmuLE//zRFOZpBbFTMle+bhLxt+RcRpoDVqnjX/n2tn1Uy2mqJFOZC1xKvt/CRvHf6X4ROA4PJYNgWqH2inM29+G5UOe3tgTCrgFRjMcChNbukqsZGN0d1BzLGqH2inM1hEev0SmvQOeL6okU5m4FB3ey1cvMJ2/9aEI6JLGqH2inMhZfQa0CcZEzFGtjGY4EvLh9yf6FUTjNJWaYdJqv/ZNtJkhkPsXV7xeWVl1ykj9GAMxwJhcyubIX9m/6CwRH2xxW//+O3PMqzUgtsYLcvHU+gYW0gQdigfDbNO2d2nln/sZXZgW+eqFZd/5/5DvHNzLS8P20EJI3HmzJJKrwwBeinM2/X4HdHqqm42xKGWtN6Mu04r09RjMcCh4qf473dK4fwqBAamzJDnnGhXtFOZuBPqaESExZbzvvIi9OK/ssZRwKIpxVPHqG5K9kxKX3zRXz4RbsNUlBBCuKhmHnpoFqmNjbVLqT0GwWV0gzPvfwt6h8EU+jxUA/Q3IOVVhqdzGXy7pwmp3m2NqF7R4PzFWub/6l12FV4f/X4FXfb2wpTy87nQEacHxeTZltpXss2DdsGnSo/w2ZjTssKqgwlmBtHdsrW/2ru2omunfN/nf/30Rrx/2y1CiCVdynXOe4Kxxcm8DdAR15vZQc1ECcp7TBRQhokqWme9WZrmDAhf6tBbbbWCaTN2nTf/rb3/5UXkqlG5X29f2+9fT/7xM6llu5pcbTO1pS5hbVMyi2Vm6cGmw2oyJN7ur+3qBoQo6pq1T5w9sCbvzY3uc7xqrtDchXRjZfN0gl5l+ebhbPnXs7FDnx/2RzbQaxO2ejfOzPVJ97s+bvLD/87QblfPSTxdU4sDFZjJ9Nfwz2nvaWGLShUjUbRJV+PFbVPkJCZzo1uEjjUX/tv1HVsuGzm1DliUmbDUr85+Ov4wIWr5YeiQnDQtm0rkD4iE6MVQXDLsCKrurjFRv0fZa3PnNU75e8Yz/2oLQbVw5XOJlKtreJ8zqPXPBheRATGQuHnJhKKYIAWmUk+eC+Yus5IcsKGeYiNTkaenRyDHqvBGbL7wlYepS46fyEKwARQyv/nOZzPPQLs994/xat29HztIhYk9HgDRbZU3qksyAYwGnKjiUUWhoz2wShOGvZZ7q2dK47cshMck7/TmZPQF+6qjoSHWxZzTHOpS49tIYllDt8c+VsS1J4kzxW60o0OfJ5kws0Gm2gT63Yy/FRGVpLC2Dd7Kf94B02VUIVAGeIx13is9IJm8zU4ptZiAf664mMzNdE3CkQvkXBIoWQOiTjx0AcPm+7NVkWuCqhgkQqSZD1MIAMZnjQDc+N6Uk6P8jzZOxZVsmylSU/Am7opyxknzd05th7qqfwrKd/UJ2WCM/qu6YHddJUpdnt5aj2+PcQbAQjBrD/tUTBCJxUC8xOOo/vaMc4jE9dgQD6b3U/3u3Ecgng+VpwKtQyAMDd7kgjd7DUIyb+5jWswc1O7eNJenWorqV8JHRAS95E07dDvkqXHqKiE5nSNxt3sTb8GhrzIOUeOXCOGv+OhEIVBlCqPL5MVCp7+M+5aVKmGhrkpprK1rjHkVUqLoFmshB7sNfHdnCqAwY6cQjIAp1NvG0znJwAbKqneph6ZdMVnlKH3AIkDeJPYpxTZFfFjGdsevaw6nr3d0ZVcnhkiSKlbBIEOZRbJZ3aWguYjVOGTje9G6HQWf6nJuCQLjPzQiG3ajdEpnQmg6FNFWgFKIEX4eT67lMF28Kok6thVLjUIauot/8BD4Lgy2kfn2Ci07PMZgqvS1Z9R202nlANSA3iKtlshEpzgrZTFsR8GcjfoFu0oJSswABr/ZrCN8HMk2VKJh9G+AkWrtcBsYkuVShalDKUVtIeIWMT0o8Tf+1GU+FJmHV4+uAa3dlDJ5BxXdTN2i1YYPoo1keNPfsccCVg0qNbViRRNUGQnK25SDYEdIJrTwI3M/d2cZ729PBtVezS0pCMq/TBXkq+CMH11u6uMWaS7i6FaS9uqnN4URcJwtrHhQ6WDJ3337StE6Gcp8P/MK6uEV7B59OD1gH16LbIWGBYAPkxFt9d7OZMiyb/MYw+RmCqqGiqWNvPgsyUldReKXcVUFNioJy0lV/27du907rSsAnuQ0UzphkFhF6Ybi5S2CErwrdfRzjFDFFMxNgBSMGHLRrvsHHqNLviibczzJ3ysc3hsyxKBTzVWPNvv01pHESXKEwW9rFVNwXmlR8JW8DCLTrnZXrqck9kLYRYJl4dSSBrwlgd1KvMFDh8aM2WtPEGz4IGipJWDCaF9IEEjNqbq8CuIfhyHs/WY6jGcV0OYCJ1OhFdpy2QzMmN9l0jV3AwOTKB2J2wFGHI+rKQqBI0CbAaCq71NaOKkoH4b//ub6FW9K0BHQPm/qQ/Mt2LsHkyM2spBaKhv8BXfLuFjwdUcbTKnyVQsVwH40nTUb/xRcTts7N2kS0CSD+a09jdSHNq777tpkesonbFn3OjZd8ItHvKO/2qZ8dbwaRr1mIMw/QkEYHmG9j0wloHp9g2z74AWNTbcK/wipjPumEeEJA1SNTq3riXGb/xImUPIcKA4xhLnr86DJ82xXmIvWorR4UBPvsNOrcoeg/T1XlpJRsYMeA6EcyfYwog1rO5PM/tfosK1RZxvGxgmRHIp+Jtr1hCqrgUuxKcJH3IeEE2hN8XTElwo2J1ey4lLwib6KC3IS51jSpblfzwXycN8DZTPzjsaNwShJX7QNVCME1inNS70Qw+c3yG2XCVdj281HZuv5Kz+dJ7PEh8OjexIpNc0I+pvIc0vcaChwGIDtrfzIGyV2wYOI4PUPTP22dRHKKzhN/wyQMYRmcD66JZvvPgLFDsC0iyQmzZXS+Z3s6mnqFjuOhss/2aGcuzNRdisI/vgqOZmS5E1HQgYcPznogt/WksG+E37/s2WfSp1NHAnul3xbpsiMSaceKA24C2VHB+p2/ehTPwVHDpfkngLfJMVL2S5dS0rwIDWW5phO27EHQ4ZBAsu6XWmLdvuYS399wKr6vsMxE16Biy+1spG/zc69eLjVKg8TxBfK9JnIhQGig8SwyVmzQZtZY3gqk+zOwjkRr0zomWZwfcUeIHR9zmGDlVGJQQmN1hrArLrLh+yeXms5Y91TCVXQa9e99uIX4oDzR06Rcg1wDReGOwPFoxdXkkVOeW0kimmbq4fwJFqRhOJJ700sZ6NkTy/E5GruBgFg+oiRCb6vHNfsk8kjNPeicIZ6ZVzMrjBt/v/aaCeJnQltLFIhw3sczA4t/PIc+4WYF/C+h9TtvJ3qPtXYa8zESXfuVMhWzmnnm5sO/G1W0MdGGz7cD51E4NByQehZYlM5i3vTEtheJ2Mwj5t12tmr7cNXX51e0lYQH+2OJtKnIj1gkPmRUwayc+zZnv0xBykN6GVKFNvkmtrw5Y3bQf7UcC3xkCir+7aqhUkf3d9sHCDnj79LUE/VFpPQMZW1o+pnBm1MA6RCPfchSundlqOBwE10h1/U0C1tlS2g6RN8LPCVwWMgaOWiLOl4w4lsR4l4/w67FH/Rfo66Bs2Q+t1Wz5esRkBcMBE5YpaMZRXsU/VCDyxKoYgh8yWmQChgisvDncfhsUnhgFuHKi3H0d+69YuRfg4fkoYPe1fVKjwTRMPSdIzZBDLeubEGc2ZjE3kEy35lCMv33ML36mkLQ/SfmTUMz5fGdi20ii/j+TwTeqGHu5fEiMD6s5D3A2KBQDgQECpepQNsMwk//RgfTmYxxfz7DT37cPy73xOBr5oo01sbWI9xGf6YLycjxSsCbuyWrkHrX1wODXkJjRQRSxc+5+3iQHW6J/KHug6gF848JqDwON6y8TZrJuL4mbw1B7bBqe6F8bU54wMSYDlHCjQE4nnkIcigm+avBY2N7ycLcnZgp4up2vSd/88ESsEvDZz0dTgF087DeAdKtwB1verf0ZC0EBNsobzHEu9N3xBwOonRDrpNSrJJ1htcsZD7SPX7DcLREgSdF2J4TWLU55IEHp9WtnJmZcavkJfzJRyE3X5n5+/MKrXuxotVgjn1TDz4S/+roo24kMPaCHtR9D6uJ1lc69x3Gw63aW3ZhImjwO7qg5+HXT3upk92BDw0ZfeSO/l/6m8H84Yl091HwkTtMcEtBRzuM+Pv1mfLdpOwgv9+XFZGE3Y0/C0QKVl2x96vNvA9bLB/AzjoYbPHqAdKj3RKdcFkZUhhy+DDAZ6JtKJYdj+y0ayadWw4JOGtJI3l5xDvDjkcm6meuBL1riHdWqIY18WbHgB142IAOMW7YhUOmygYiUoGf0TSjbAARa9DWHaXig2pyVIDVZv2SrNG+Cxc/Qf9/MhbHe6+uuYU85cgEN0fB5wPBh3rTv5cBUFE1uya/km9/2Zoai+YyBm/lGaQRInwTfVNLsMdusjz6V2CYy5re/NVoCJul+Mhi5bVlBVFnE/BQ68byzrXt1YME8ZDWRhjAxptMgklroErYACA/UtO7SuI/L9lapEcsiyK5w6lh4uiJWCyRKQuBLIEygJXNS3tJ057Z3ZIjnvYiiqXNwe2W68JRRe01tlmOuWWwcshJouP5L9Cqe+9j5RNdxI4AGPC1DYHDiISeFvwmfpoILYwBneDgTptmDLxbIou9/leKAgeS/bAYFBkm80Zg5IYs8hwmyBjv43IJPqVwlfB2+FdXU4b6V2VZULTbUfnLSQmSdlgrr631Q68RvGI6hUuc9Zrhd3OnSFWPPj3ClDDFseK+6eTwwzMlcoP15TXZ8JSmFPjLy2si7Gsmhw+w17V7QMpIAs/SMvR9tKbIcXEeRAvxlveyhgl6opTLY5FmtWhdaK5yEdaxDHUijNICP6H7f9PEGpx50hp5wdb/9QNknmIRjU80gw1rVVGblMUvYnsC377/a3wdGnR/hYI7R8dWR7K+qxmKNrDq795I49tqB9oSEq37GhhoWrloprXQCsEQzWL2h4zakVI5wMT3kK0nMZu7PHyIuB+gwlfzTGRsj+QKHuY6H1bIecm4drzE6oGp61r1VFGUu9ff18Oaf8ui+k9mzh49dJhlWKNNwj551Gt5JzcF4Gv/yhL6YvELz2iXlJCV8rYJJCvevp8xM1SNcuXF9B4HMs5xNNC8mvQfoolTABxLfw/I1byHLyaOAoEwkuLcHWYJY9QRMFzy4PJ8297iiFc/ks2RNZz7XISukGQDN3TwkfgizjAszh/xKSAnWn2Wew73Si3dONhqBlVJQqHBNuLXCzgY3OfwLd68KbUs0CIbwcGwZzFXblBUXgT5faxFFIX1RvNuEzJ18xZo7IUanlFjqlyCMZnBnuyMDCewWwJ/oDPxwDcls/OeoJYWJtn5tYlfJwpxkCpnmrNXjUom3ZQSHVc9N2q6Hjm3ZNF3aFXG+JkgU3dztH5dRzLjURlfJrIfq5qgBu0VI7T1qYVGqyrBHVC73l1HbNNLhz5HnEs2KObDPgUqef71opPg/b0KxG1CUkRhzwPmn88mdxBuO6QxRN7LcrIAAicucLWN7uoNRhVn+WMKNWQ8NXlkC2xUTd2zgXreW65+21cScKJKO6yyQT6ugx+mknXEY4yOudfs9qmnBd1EMWDHlK0lSE3dMIqwbzrCYi2FPHJCSaP7/fofUmhZXy74aEubSM2fHkHcJiJip4UUtfud6vgRwJdyhCf5N41+0cZZ6vaUM/tkdI3hUU7nZTKN+CAxxJv/qbD4dgO/Z0rizEmmYaiUsh3jYzflqA0zMs8o/gWlc+92Jwvz8NzupOyNmp92Lbrip6ulcCo6vlDYIh7/+75jcInJ1Opi/aj9jbJRf64j4CDLlXC1ShLB5VYipiZlvcmKqseNfLSt9Uj5/3w1RqbEnlR0cKKt2e3EAM4jEWxkPCsY9A4cXDTUyeIAYxR19yLVdNpULfZ6qwYZksDl3uOSFGJtakOJieJ/Xu6PS+S88wlSGUb5kP1sj3xh2W1fPY/PysD1V/w/3PYiUDHfIcbx1ZT+lNjQ2FGO5zwJ4L8wnwfOhYKKAWjbpReboZ+bgitoA/uoBxnz//jX3nbGgKuRAgdAgYuGfInAtO0NheZKErijdwxYpIOPrbv2/YftGTSM29MGKYzhYqgSHaXXZtrRwOqljIvwfRyu8KI91cbSiazKcT9y00medhvaTYbVnSZJdwsQv94emens0TtQVa6ejXBWxh1RPN9nC37AOc2S5EkeDxSwBbBKBdOXLj37WKzcDIxq9Hj7lkTBet9Fi3Zt7ju6w24vlfcTkG7mIovMnhpjNQIOIa+yMNrDF0/9hxcI6/t73KBbGbTs3wfqRZ+997QW1aJ3jsB3+6K65Mt6bvBVkeBOHUcOfBagTM7Kz/cWzzFX3Mozh/23RMhIcfugSzQeO9PY4LUcuQRNFgJRMR9oNW9n+rtfwVMKPRUnL/bCBftIwD4GzL78hSlijLzBUS2DKt3bjJcmVcyV/kZWuAM8CKkc8yJUKh8TXNgF7VBERvhoUpPNHzmF+fLqFB3U7FPVm3+lyv8dllLLua2DLWTKDt7nOkudvcDU0T2voCTMxYljLarLfazZrRVdSZxUHFmheJ5+y9Bm6gQk88jnlCDLhOpUscW5svtFN7oNU19p6+Rr/SbKNkMYPWXx4RT5yZzeoNPzBldXpz96HL96Hc/d07aADSzY6w00L9L5YbHnZ3SXqUsT7YJXwFAag3fIdo07Ezp20cKeBj48cM2PdVLXh2jRh/v5ayxGP6Aw185L/kvAE3nf4ubrntxH+aIn0/RbpeOMkjxDaP+JBih+AEZOK7ytqNZLegBzr8BcJoxWiG+7DNwZjgdbxLzhzQjfYuZM1n/NK/c5/xVeIhFcja2H2injsAny2F1Yy08gyh4gzAizjbDiWM+X00ghfJtO2MRZ1q2tpxjShCdFX8hT17cu4itdqYbpmRloYK8iaDHcIaSA8kcwY5YSMFTz7tElPhzVTUp5wsaoaCjRcZWL2+5IaiSxqh9ninaABff6r3Siw/qdtFOZuRAgSpU6VWqz1XpchDIcL2Wl1OZuRIUocUOVJsLL6dmKQUZdlZjgURTfpI+bRaybtiwDni1+8pwVEinESoTbeqadL5BhyjGY4FEUTY/H4lzixqRePktoksaofaNg2MtsNv2+KhzRUWD8UuZluDdZ6ttt8pMjcf1DNmAAP6y0OI2eotVth6+i1208J1qVw2ql8MD+Oae2w+R5Y9PLdIiFJAqmWQOHEsNfIEP2BrtugtIDKOgEJdG6TEjf+/7QxnLFiUs2ngIDICs49NcLuUPziSW1FuuBoIWOVRlB21qttopmwR3jmz09hABZBMn3wgZ5966KyWjdkC+dgtJ9OC7KRrmwiyCj9p+HL2fzmFbRPImyjkuNKC8+gJH3gAGxD3AQ7Onlojv/tNw/dEe6fplpuSccs8zjtGyFTmmkxRcsnDGJWCP2rUYiQTDHpEzi3vTBlNXwPARJs8VrPngVb4gvosRNJuTib99Ips2zCgA4DI5gy4BOHNPfhk3/mIJ+GyejU4dcsldMmVll1JRjM2oSG/gMqngaNyifpnt0lXYXgVtQpKjy+eVhtF6Y4yL7g4FJ3EEHZlfl8IRJBdpNa23+RwD4AjrTIR/FzO/cfVlkEDjFWMcBDX9E9Jwf6b98FhFtNWAsWje0qKgg8gFgAG/4B0RVynDbaxcCkGsWVr0uL9e8ZEt/amzUPsFId/jbmxdIwBgiUxFzAjrygoPWOjbOqc9V3jFkS3/OIMq7V1tW69KSgMp/MRWNgPvyAi1HQzsm1bN3zS0IX2BGOOG/UzgMqPU6LPg+sKiI1QZSGOq/QpmWHIvDRHxxZRNtD3ETcJ/gkpnATUZ8w799HckIKfQqsvjuRNWDoUVhtocpFMr3kzeQt/NaeCAAZJulWD6Aqs9GBmV9otzZIWgteLI/VPUxxfmRTea++kxZkyjteu7iLgOjHJM4XebukSU531mIDsGWZxtmC2lsCTkaTZtq+4sKEILst7L+tPJU8Nr7vI1AsTD3r+9PsA0BZMxKAAEiS5osapk2ErA3XZu12L07G1rFtvb0usftEk0U/p8QI1lBq0T4Lc6/LqaGRfa3F9+unQCBcPDKwt2aBtADkti0TzvjX/zjvJH3DCreaxeqBs/Pjmzb+tbQxYfLTVHN+NSwAIh/Y62+MgDvbtuqj8GU6NZUOjQjCwa42LYJxXv1aWm8fXYJlLNl2nl06H9nY9b0Mu8EaScpSC+z/4PYW6SaAJTINJgfp45osJ2lVa967z9FHt5fxhCoewkPeScad31IvICFwx0WZq/8GPtx/+jCfouCKobdn2gT7eAAZTxxNi4r4+aG2V+Z/aPxJ99LGMe6vK925RRF7gGPVqgdqJn9ll+LMkeKF1U3CFVNFuXiPZmD318Sh2NLaF/DUv5N+xhyfVMg9M+mf2HXi0c2+SeI3sKHsepWTDyDNZY+cbdjtEWt6xk6B50PQu2Eg6dRgKQAkfHYI5vRJp8gE/jcvsFf/xjHtFioCnudZE06jbyf6Gj+Ks2iAn9ky49ng9HqiiOTKttahHwEziRBfdXuTi7LiG2e7l5+qYF/lZj9hkXCS9QFP/zLv/+aCv818wuRzIFIaAhmLwAAD2iQXXl0j74Z11rN0pr7T9GPrp7MNpc0HXVAY7s+tl5QXnyZ6msPsTRxVBRspfMjSHnZw76WO8MiqdH/huYOC2nxD1yAaX8Z/FpvUrNm2iiMXASshlHHJQUTOJ27pdE/J5qEzUorcAhJhZ1SiS91DLPyceHpGCTe3e22YHrLepRjQKtTC/AS7OPcSLc19Mz6LTYoZcNlr/eBNav95aDCrnTQ7G9YDLWmNjE/y9ku4ThJR+igM0lX5MbZdrJ3xQs2pGlO6mtLf2kjvBNCPCMCfmhFYy8l6KXiI4jgdkPCU6EimrYOk9sb5wRuZz3BY6p8ca+9roqxMjBw1QuPDB2idQ2VaBE2nt7syhH0qxFORNIfJ85BpaynV2ej6pRUY1rJWSVIm2BVxOC7Qi43Z8tIZDNF58yF7XLXIiA+ihdWcyGkHFi333CghieM27bgotx4wGj9jB3gu/Hw1jyrnQhOYPgsG3NOvKSzQOOakhVYqvkfz4lpl53vqPjBOW9xeB061lMjNjpLqLvJ0HOzMW0nkyfvlM7kGvD5PVDim580qCh8fUbPrUh+Isn04sYUzBlDE96KUQVkr9iWGMwDLxQQM4apHdTdnDbtv/lXa8QI+0d6pvXUpQylKefn2zX2d8dI6O7qUPzZaMwm4O4FwwAn3j+KY/RN8zJBEGfwQsTdrXCAQ2qPG924hCWaOzArWk7GEilt+takppeT0FMNRu5k0Kl9UQb/RwNpaUZCiRG9GhBVLrMjsmL+VL4UYPwDz3rQ/VpfusB2q1pxwORPXxeQqf6KhedroW2hSBhEkWuuXete/rGg4tfIenAz9I5AkwR9hDBuNNem1ebbGvNcl3yxXqdudktXFOzuaSW5cU5RHZYaAI8SyJCxC3I1jhhJIKnnOsNVGSTeAFir79CxQUXxeRLH7C28UffTYgPgt0nTAToZlncTRIr8YHyZ6ga0AcJA1bPv5Ku7CsIee2KwGdxPD7ncz6tSvGPdr0nS+e4IpWiPCgMc3vRV5J4qdF6SmNWcLwv8Ch5PIfG/lRDfs7DZH3K37quBY620BfkRoCFSKzMtU1dmd7KPwAFcZd6E4pthw5X+U7qDVufjPOIboDjoDuk30ql6R9CLQtYGbxq6uVOJgVFNfAU/bw6wQ3s7tmRZ0cwrKGFSXz1qM6tRTN+ziSxVgWgyaAmgjXwrAqquvNNK/gEqE/TKILzsv/GI80RGkRkspBmHKebklfAnioiPtAoCj0ZqBiA++gBxvBwDU0sFt5h+ajBJN24TIDzcHAGQP6mGpRBzYbIigm0jHhXodREsgRmI6c9r73aN9ZB6yFQMSzhTdi8A1caDCB5bTeJklIpnoHs597/3cFiHDIxERuxphPGMsSEwBlks6WcDmCnKu5sAktrsZeThsIBpvJy/nT+qAiM3iSsnwDKHQTcO71LNf4QLQpr8H6zQQAA36qCNqS2U3Z/7iLbeX/nvRhPVtQ6CELZBqmdK18ysHlePwzeadr//x+6d/dFFddWy29WlKXQyiZg0NELK2eDAxG7gcDFP/aXVGdlqOYAnlF8SohkvQE8y2E2tXAQhvcVs6RgPPEmLpg98cEyR1JHHf12q+AZu/6z6m6fNOyE/jSQMSRSmrMk0et/yTbrcbI4auulBrBHnVW9aYn4pdhlcJTMskuiKsBw8OAI2ltdTM2vr0sgAQNWloUdeLvG6ydIL8sp6e2BAMYvN3KnUmgIMMiohqcFvOsBROdBfLOH0LbJFJyGaIsOBS4xD7uWubPG2wYGW9edcD77nqrmeZPBTztG5/OlDWVfhr0pMnohc5kAMCPSYPIpxLau2MUuVGDK7OKx9FNs73jTpu40GafklykWpw1XJwRby7q/Uwu87iIdJLBPjRnkuA2lEs3WcFGGzcgf2Y8YLExRbCA7srtdoxawaSfq3+yL6oUmuuTD8UVDl8KFJ+HwWn2AysnB8YFQBnKMVfEb71D8EeRR3hf2eT+XnjJsJ3JkYjyt16ZP80b8qrjTe33k/2Ra27pUuIA5jMBhcqPV0HNaKAI0hdWvLgwhCpoAssxwJoJwai29wofckDzzsvXsbTpxAQBlyRk8k/W6QGF0op9mhys1q01dfIbu6gLJ+yHkOanOMfkp+WLm6F7K5+iSzAAGL8Uh9DrbWdPgubC+MKXdd3YqEMeSv7cc1xAAAS9qbAC8m8yy2rgu9munk05KsZTn+EVC+EjkYdOrZg/dT9U8ASDz21q+e6GLd5f6/RvD8HYEaajAeQhdC4TFle1BJNM90Jg8EtfImbqhHkoDlePCCwNSrtqrUq6TXiXEizjkZKm3hTqyaoVY+TCX0Y2ZbVaUN731QCghh3GThIC22mKxBW0m/uhqvL6W9JSUiqkgtb3n4BSeFzfhztOCvX/DAwQrvDkF/jiYGk7jxNnvE+lH8GvF+TMZ6hqdf+Sn1/aE91Lej8ysqAUP6ISA6qO83cRt+HWabXnuuT8O5pCydxtpp2MF6AZ1XvNfuxS0LlZ9/Xn297Vm3a9FBGbAkoMTE2SQ8KHgY3uV5PbfB9jXVP2a+FkAXx/5BZj0Kvkdn9P1gsV1x7vhuop3cDwh30sv5pzSsavz7hcUSt5mEIArcVAQ/+as8sbr1Ej+KKc3gb2kPZF7zcwtTwa9g1nP6tTuc9abgBxYcs7mykZv0IDqjvGJEe8pOsdY1mI+eP5a3wTSXX/3i0JHLarunu5/+3v2wWlkihlJQhZSS2a/YnuDiwC3XXCkDyHz267svE7/flqYMRplGnANTgmygTTQMNN0tC7xGK3VhzdNLLJILCZYveF1fuNNBLB+eQ4QoC9pAQE+PptcQG1pCF7CCM2YMK6aXfU7CQozFNVbkdaKI81c2BXcfs9OzM7ReRzomQRmeUCG7ep53gt3pwgTkkkRs/eCKMgfBEteocjZIItEIwvVRF+fIj/r2L14sTT4V//hryBF/GbWIEJ2+KLq3+A7NPLA9mnVdWGae2a9sQTvToKPRV/AcRL41m6if5wMFOthkkyTnLIPNiXL0VI/3BV1RB8IT7WHEo70W2F5mBwoZe3PtenF6FQsquRgiFB0KLLQyt6U1wPG0p71SqiqsSvzOTA/1Lig+XvrZHnSGinCarteyxM6k4G162R9788O+72y8YrzNc6PgCypk3WoCyfrGAmM6/hkguzvNz+AnTXCvRV5P53i9tqdEj1USBy9tFqJlO+7Lvh5iIyP7Wg3LlS/lDZEncnuQgGz/grYWUGsLpB8pSQmSbFzS9/A0FZVrvi1myZh1FQGXr9TBms8kFB6RnnfwaTgycVT5njY2SXT+1DelFz8rpqKmKU0CagO0831S61ZvxNPalBj4K3m/t8itLJ2NQkNgAAztrVtr9zskqXMR5iTh9/wordwOkpHWvHW4AArblwPz1LfQupbEcKTPREEDUmXn+G8Rl39Tb+G+Mg/OF27qc8ccIkG0BtWwCxhTnNviD1PGC+EIb/sBmUai6mDKtyHayHi5ckU0mi6Ns/ngsxm57MmYFP+kyQWSSifZf+kLcyaRatKV+EYLAAo02+FKNzWZdiLsX5f7rkmChb+VLbq0z1RxaFJ5xL7ltpwUGVbWVRQAebnQU4+EhW8G0kRv0ivYvxdVWP8+MRqp9JR80NoGqf/uv4eQ31/b8fWwssjhhLJC07TPBVXW6yxZU/aoLkKq9d/P17Htqe/zBfp8xstJCGF9aVhnnL67wapWqgcPBmzok9qrM1yeYosOIARkDkR1tirSnECYkNmL6in7FM4+WSX/mhjH/oPl8Yczb23JXjQuaAryr7f1Y2bPG2VqMdRvSfIWzEZ4l+8CN4xq+PIRFH8MplVQ3XGBjx2ucXT4x89lQSB/zaQ31bvghbgoYn0glEGZCp/Xx85SG/JMyACKG10/S2aEpkQLriCsLAkqcZknd41gBHH6S/K3m+XNMc0XXFxzyfwr+9fgPSiZ+iyi5+NfJOpe55tHDYwcHCPH6Tad220655YoPJ1n8x6H3KKnqkN3oTh2QVSwPGMipXEpP49TeMUMikAwf7nwLWqa6xHpzK6hAgdn3GCeJ+gaYQTRChI3sGBEsOLHJDNIbdRS7n2M4TFIto66+ElFC9X23A3YbpHL1eCZspf2SvzO3y6aFurjTeIOAFSPkPynRqUzSmf93RMc1gyFs1oVl/E/GMDuDIVltrTo1Mi3NPfwwuZ6R+H9mk188KqvRjclhdJ+vx5w6vninBmMMQ/K4AEHNUth6mD3aIAm8vDAifMeTgLl3141MXbYYGxA9afFVcLzMOrTfobLbA9VIHDF9IBOycsefydy3Opm3CllM3SioJVYTQ1+fT9K3GGh6TONoef69UZxLjYhoszvnw/3sinp8bLhw8ZBnCKKfzfpEccm+cJEFkqD6qXKoXYNTCiJ6r+BJFGP6yAwPNbtlg8EpRcR4DuVKRs7K4Npb0pBFviu5OVCMlOD7bR8KCCcavjrBOeyQWYc1uFJ8+H6WepdPskcIuE4s6I+HXPYygj3fcl0gm2T9bpAYflwvJOO2SzDkT8cMc6ti5GI0IdABfZn4ftX1JCrWWiDjTeQy0WgZrtegEho9xJ61usDRtW/4AQ+/+FGnIp2mwHGK071GKnlrafH9l5DO3Xbnozud/gf//dNbESyXzAYiYmr40BSRWbUjNgeH0FJNvinn5qqfQDv2qU/VlQxXhF/x/4NOeCXBaDo5dE6lsHJbx5u0dt34K3AA/M9Dw1iuxwePy1QJ8La/wW278Z150zBzLpn83uQVgmw2XoFziC1gnAb/OzdESCArh4FA41Jyw33bkoWY+Qal9Esls1crHJxDBU6QiIlKesuwWfz7ap174+pkmdjSk0Fr8Jr1NUubRnzOu7c2gn0Ndf1QMIOnwUAsVmFCP5hJ2q25khJfPulanXCxRaV8dsm9rcGVTPUTk9sdDI6ocMHtJTc95qI+4Buw0kCYNZFWZcOUBy7Ga14T80he3Qzjj+ci901Eb2tP9aMj94PoPUUFnvAPDe1k7QrZpveMsyfNtLCFrFkzhAASfyND1L97sdSRm4qjS9DFfoFBkie4Hb6rLIYGVLUCDmNNlsmATZyvfxsHaNqt+ufcCCGuVOfDBHF002tTm/i6yTFInkO1jWw8ggQoo/NXLk+z/QtNejNjGDJtu4YWrzAdxcLvF/LrPAkLrYM6joZGseOttP+2Dd5QoTv/Ji0YlqhSiaY1G4QnL6UempTZcJY1QftWqn2kzDVsid7axFsREJIjudl/28W3bGNTL8KILhqZYQS9LHseH1t1HV+sr6ExBDxzadKlgv7FfIpOOxn0Gk4VtnAuuLVoe24NoTbXh/WOA2qDWNvJi0kR9cAyphvhw+U7fOulFL+ISWf+9+n3eHh2OcHwWfSBC9KDGVzpY9aB4n7/026QcGnBujpvXGIJJgw4O2SrsFgng/eY7Hf2CnnzVkFDohcdyZEZC7LzI2dYC8+TcufZ1gQGMqkuN8UGYPAhoeBTByFC6Sqna5QgJNe1f3Wyg5jyJAUUc26RhqUsEC9CozP2LNhgVc2lJYNP4BXz6YwMoB6gOskoLgK9ESIGe4kGSPNakH7n0upFp7J44T/11tp95toakeoFxljBtwImn3R8/Cfi/z+Jo0EjuxliItvCY+/rPnkc5ghnfy7v7CIlGza6XiLfEa2p/RXBSKO5cXEoox4TxiT4QJgjwd3CEXewdsbzjv5x30hGufe9fbrdr1hxauDILfnlNLKiKp3Mfs4kNbHvLHZnvE3q+lt7ZZ+6uytGPzp9wg58PaI7x2G63wjIqUfHQpWGnG9M0iho1MLaq8EElqRQwan1QfOj2+necCOnuNO1ZZOnu1HitBWPNeeOHru7RxA0w/Si0A/Kr3Z/K64RzaocCHnEhQj5j91+4JH6u/ZhRblJx/Pvpq88uQl3nQe9igZAX4Q9MlfOdHVdTOrld1/dBeFyKkvYyhb68yBqXlSYd9sRXsgIroHiT0QCFbHbYPP/uCFpPf+C8Uj1TalcxiNvfZkqXo/yR7qZhzW6F5nDquPBjN9mwLAy8RDHsmJpCat1hBY8qyDv4Men37njVrTCHPC9gz00fuBgDdyPqRBw7QNz2cSs0CfbxNISqlaFbDVbciGCyBuKjOXsi9NRliNgHMD0SPmzobs+xFtT92LI0jib7azxICyq1EZNSkG1b0SDfViJkvbalHsfEex6st9DLtt90j3aq54jgrangRG925ST5pT+Er7LB4Kbef3G2+4ZNhwW3868Gz99jtLjs8K4Y5uJjtU4x3TSttgIwtZRMeEhTphraQqZP1STvFOyeOaWTnjdGhIvjtkGr6iZhneIvIMziATZUU48B+PEAIxChSvnYmZZuDSYqO5j072YtSdKRl8t9lFjaf1bfCLS64rFPi1HVUttHSPvmMrwfV5J2mb48mJOiETCPMoI/jKpL2DmFsGCXTTxMgA16YGgpKkf1lZslIbBLr/FeEEXKMm4MCzJtT16iBj3e7UL2IWCr0APwUSW+si7RETkB0EnTHgkzagaEKibTE8KkeZgn2v9l8qrVuclTbBlQe/SdOAaulbKc3I2dBLdYUSm+HIokDXRTdBDR4XY05kyD0U4/dP27cevTQzCHdRiDElnh3ZMCrwhTDxbq6fu7COLRLIGusyM23a0RbsCOtxEFS98yDU9iTfam9xTOpMD0GeFFaHFjpbJTi1wvESry2ygh0NFI17DkE3ummsLhACGk86UPdzV3IzrYvOCjD2dbn4sl/yy32c+mPf2OF3uZjRuWw69RsPtdEizR+TgIfA/EIDxh0ODWjPmf/0Y0B3CrmMfYnHQYXMz8l0VJKC1Ryc2YxLnEhCiW0jFzB/L1njr0O4e7YWBq+0CgAzEtTZtzVGGKzNfIeuWF2YTZY3zfvJkhnq6TosebAJqz75LpAi4hNfWEvMAeFeJs95z11VAdZym5R3syDO1s9sVaZ/U2LmpgKpDlDl3ZReSBch07BhNSuwYYHyKRZODWW3BV/htqSmG/MAkOT8XXJMkMiXdqBZPBv/oxSRUblcwprW9wjXRQBV2aK5oAGi7yPUOp6YFEZgHwsm3qwNUx7PsGsQw8q6SvTGp5ry8IR/kWj3Wjiu7H8E1sz8rrH+oqfD03T3AXJo/o3mcaEiOA1Ck4rPIEYFoc/2a9W2fuaRt6NGZsYSYfmhDnE3WVRz3PRJjjMJ4mM1t7M2ubErc4qAhR+RHaO2Z3RRT094V8IJdihkUNEFDyq+t0UiHBI3BQN28oPr4CXrZ1EeH2Rm86YWO96Y3zX74CJLA+5czkq7fpZO7VSim/b22N4iiiWLXqOOL5d+0Ladzz1T+m3EB/vhHosakBmADBsTJKCu7xXM0jREj8k8uhUg9B5cvlBv9gfG0L+VrX1q2AVxjnK87DyvtnR18r1aeb75GTNBALyQ0LiKNx+V7+t50YdoGmBfhF/1h8R7SKUr3hCCX0OTifTmIqtrs/LAHXMJCgv3bQ8ak94q2CBgBDVU9gcTgspcgqBtNDJZR8C7Zjj8slLCD7a/8QAFnaH7MAtihYo83oV1XtTwun+3z5iQjkdpwLY88fNGAQj+ffXpeuRsS4LTTvStYOgymP3i4qWIzzkb6Rjt0eCR7G9V1SrQuuzKBF2niRpcVRS7fqVu5AZs5hp0lKywNxVXJh6pLlEk9Ki4I/0n/wK6mpyZ83gkujHwUb5SdQXBXOCdb0510pPbLL0S1PN327YeV8T0peUarRYyn2mkY2Nf0F6CfFXJatLPFQ7xl0zVMtbGvdUFR52R5/RF4AW5UDlaKU56NmlAjSVUWDjEKE4/7z3l+fxMacjSrsKvnBNtYaes1oo69n5HJiUfnE7n020mybm/jikv8ABZlnCIZlpS90kTA9z5ffPzc9U896wQMJOAZl1QgClzQ+B5U6Ibq/IwQHnVHJYCnKNu7bMAzLxb2jk4m0K6DPaci0DGgnGHp4LBtjOQIroW6FXVZGj+3BkgpfHow26AbfYLzSxYl3YoGTsf+GXwhbSw2bRQ2mEG/Tp8BSzq+3NrW5tsonK3wMO+YxDtxOdEtwc4WP1WGsbICDjNnXSkXwiwQBAVC2ZFIf+QxLB8906f2gp+WddxWtbFvP0eY2wJXGv62pfmcuZOavC8reQjAmvLRIy2IU+vxu0YpgS9FqNpAbGW0hzwD0D3SeBcrEfgi5FRcgKfwMd++TwZa4AtQ4C2Z1OWAJ4Ozhj3SrG9IOgPCPpeQSc9h9Afvrlm/3jFv2MhNtbfAA/89JlUv0CBZ0cKfcg4II9bYt9j97HC1QhwNu3+0FYby7FkP6dZB/gtJeh2OZLSRixEpXEX8OD+Qk21vOcYldpW35wgbw1HKkCAXbDBKq6/i+NKdpPec3cpeAue/Op5tx0P/R+2SYH4GP3Wt4vlUDxSI9eM/gopaqQ6pfeZj8Iympc6CrKKjCVhPXsSdcZpb3j16DDoExn4CWPvGAm9ekL+Ui1z8p/OghIaK+WWG+KOzwu+Hio0btMiizqCoQdIIuS9one2aJg3xrscczzU+USSEZTcWOkUY8YqzqtPHMnWY61pb36WF2dQiw7f/xapAMoJ8/SMGLQAU6LK0FKKcRE2vIrmERIphRAQKRmb4Lk3j3QUD/VFGBgDnyOYCFWkgGnt9fjU35MFZiun2MxTgVGqG7YvDslY6C3EN549z8ch7RBgXRm9sWMAQtemaS6LJhIXvxnAtqVvJSQI2ieNk+/HQdmJCaFIcZ3ttj64STL+Qk6A0YTkCAjPDx9DQoZxfNQcxKPbJ3DDEft7obBp2qnVSRGeE4zP2maQGTAr+OYlNsS0BoHC4F3FSopFKD13PHZtEPI4pDY2k20v2PV5T+Vqfkd1JD3wnQA2kJBH4mmsnWpz5lumzPg2O9BYbzr00bSeKPiS22jA4ifHBKIOU02vJj4fB00ijacWzNVZJJ7/oT9SwkpdI/S+OQ4eZ47jQiCywia8EXZ506qesPSH0up34AMFieK7RGGm3HssqZEhreC1eyqxlNVFzig43Z+X8YIxrgPU1zxm6abEKpU1Gh+O1CjKgjWr05GBAunGaJmTU9cSdHeT8wOuE7y4bPQYe9h2oXxV3Z8iN2kHiUmAa1fdYLy9bgx4wyDf94UzSgWqXliGe3nLZwwJzzmrKdvOYQeV6iiB3eBIwuZZbrs+R50iuLPddy/0yY7aAkJMlQRAB7mB34BMnrT46LOfUK6lX3Y2h4sLhOtVUd+853CjIeFFH5SXgC0zRYlvAAHqhLoV3g+UzW/PHRVEt2ydkXSMCJDYLoaP/okhovwvmPbYFq+5fyjG5Ut+9GhxNVTxB4M1B+OPY9+mo9XBJWrFW5ZQx1QzidJr5LyclnKs1c7LgQli32+9BgohscvGrIL50wXI3BEIL5uy/froL9/hvw4jJjaUGICIdX+FzZapjRRvkNU2I7y1JaKD7gzLUbwlJ7VpZNFfWRHy4E42MpexTzaefVWV1RdwCe2UjrpGDHBRcfNDB5m4xSjpi7LADeFC/GJbxPR/o/4ZobmkjUydTtbpDAf93xxaqYWkHC9Zb53YZWiDRpwjDTjpNqtSipcogBUrMDUzTL9ivtnmibuqetvb1fV2CCSI0/JwRQdnamsYVZZMS6tiNhV3HcVWlYAm1N9Ta46R2/E0A6hRqs+bVsGrGl/SzIJwbJBShNVOSVDOA37lsczAcV4yctG4zbeCgaBcl2hNQKAHIlj3Sb+pq73eAQhoyWyQs+AWSQ/GVPqpKbguIutGcCYyTxH8T7oPgF8I5roQ4KSEznauWd6ANBMYZtg7Kx8KXUTbOBp6UWOfngzygKPxqsfyQnV1GMdRjYPglLM9XmVwdOciQi0IEV5RDzedEZ41K0qZZyKLgWNcIsOIlU2oib3Wege281F3VolZS/uQrVwVtGZQEJngVmhzTb/XJdnN5JcARIHjfJI/pggLkua0cYK7Nu52r/CV2fcokZgJwIwhhnt84E2SMp006VRCB4nqwFjOsg2Tv7SJUY4zL1ZsZVyMDl8hXDYXTTJSzllMaz7bdKBHghVXJ9GpLbMNlltOAEkVodXQP7xPOfr0nNj2c95o2EbZcxuRMvocq9cS3kr+qIxlVGUaN0zsOrfu6/drsLXRfdrV8LzHVoQ1utrmRU0rESWN78CaqCpYCq+2dDVJh6D6YLZ+aeVIxHjCgAOUhzz9zcUDFUQsAUrQOV6H30kiVb/YQ7hFgzq/fY6Ybl5N5hceZOUbiOX/u4jfeDxtfOfr91Ks9nGULeICs7vI9eWau/+cFrjqkdBxZ1FhsxcJbLycEBFiwBnF7X8VhYCRsz2Gr8w1FGruDNCoWHm+0BJB9p2WVjmNcbIe6K/o71ND6ccrb2s2ZV6+USC7BwQj2K3vS/2P5I8nXgsCUM1wn9v8GQ+Vl5XsO6Tg8Enyg5SGaJXpdekmDh8560rDyM+t3ArwTt0qBTsNZVB+ZQZAnN7wPE7atffI9CcF4JTx8BbAMW1f9JbN7RD1j1gyqoFKSTqhKHXSqhw1GJhckxTdgYvdDHd3PetK/s1XKyzakFOyBBTzh40EEZM/UORd4xnUZoNgjYE9YOdYUiYjfGoZNinzQsdLhRawM9bKR2LdY206hH9Ac8t4hHFEljgdMk2LXGmbTnqDxfC35jmE5GY9sFhAKgIZsPYUf6/5g5x1SwvNbfcTAGf8MZAbshBfiJrhG/jLrnHI1q98d3fGzaDQ974c/awurcMlddkmvBRX+ARCkrlVWMH1RoKGxYzi4/niATqKV2uUEzAJE4CUBc1G7zBfFdFZk3j2Zg6DrORiMuk/0XEpRWkDbezDW1LI3C70vUgOVc16xXrXmvNStvZnJqL/mHnKK3k7njb5HgYY8jCF0uUxxHUcqmreV+ObEU+T4mR/SGwKo3VWsz0o19SVnoyPJayULcQUx7J9R/dIcP0NcQc+YySMn6zROIWXupSjO/3dU4TUnx+j/5eD3KZUzestm+mlzJ/uyQP6cbs6Dq7t1ZAd0ZRWghMPyIDwehB0koTHcb47N+mDvmVzYE0uOusHB2PNCsBjgzSaywNdj+7P68NBpYrPrgXSi6j+WQneioUOaq0pIBvBhaM26fZY4LAEncBLf5mu3kZWuxAx+iBneMOvr28PvyPMcCO/MHEyjne+PbVfbDStED/59ciKBewEmiMadVtBMI73qwHZWiGtnR+v1j+343hebXvIm9aGYq3kSQdwHzTDrDhZwGzuMFANAHHhy7IRegJ/EGbFSu9xXSK0YsbcZ8A9m84CK7z8j95c6ZXY6JCLo32POB9wHQUUMHRh1vTG+zTdvDGtnRkWsuj3vmFkn+KRVws1BbRoimRXtD2FJE4nUmQKza0mtefsyOhdzYZ3rUH48iWxlM6Dzt/0M7F5ObYOzRiJEuo2qVgLYykXnQG51LQvWNc8PwBzRaSBNXXRzq6S76wzTYoBDXLbeIrA8LBEnyzNQ2kzke3UvPzq4MIbeLfy0Mv1ZK6VeMWj7p1IhVQ35vzRvIL4GRVLJANylq8d1bHQCSWLO1FvaBztMRel/gFyJH83HRrPlbn/TM+Wmlof9g8CWQBxtI4M8yGxp93Hk1uquxTqt5Scx1fDhQ11KrdoZxUHSHBvVFYjB4dbNqUjTbydV98Mykc7Bw11t/havM4pvmAe8bLpOA5115lilWrIPbES6hyRjXJdp7nEcvFPuh/OuWnwd0JklYP84xHCXVQIHLTtEOpBCqVIsCQLR86u/SHqbR2d9PZMohaA608+MgRhGBecdPaRa65UD+YORmgEYZI4OxYNID3jUo81e9UtnnGpjVf4Mr/TXulFtFh4tXAKw5CCwLI5uwT6HqFCSsOLG1aDa5jn8wxSBez4YNz2fRvJwzTmwnGHXcGITgOAwE8nm18su7jXuiG4KebxbWSBXIi9Q7Wg51s4W/kQNXF2GzET2rXg4gY1Et+FYiNpX3JButPJGQMjCNxjGSj5TZbhU1h5G6Y1C8mS2u35NHtr7iWfnBfsRBw5tOM+Acvl5gAoIi1166KeQ/1CFjURIbYFOtU4w6DgYIei06WD70BtpTjwbx31U+367I9+EBH6CU9gqH0uxukSCydDN78pSxthwFTmJeI0cfXfcLlvhgbDozIRA15r7uviVluy8o7Fs4l62nD5KwWLKhFu455Ltk4vfkk5TW1A7BaMulMvYlsN/AwhJZBBzw+PhY86GGnSZmbbmykKYzc2wuCYrd1za0bovG2w9WrUiG2WacbkveovDw5dP5D2xThilupuga5TVIZ2YQH6dJ5ZWGTbtcclwxJKN/cLmrxXXr/ak1X7/GqhlI7lHAsT1qoCbx+iAH1LGKpIZFuJ1kzsj406zczcn8FJWT0EvBC4o0xWb3UVvJu/r0uLeelEj7+nBmpBKyUt1nk4ZGG4VFSQPP9KeLtxY3djduR5xeeh2tqq2S0C2S4+p/3WdpOSLDI9hrCDL+KuSUuk+k3Crb7G8rcgF1pz3V/PMTK5915Hx87h5dUzcftXb3Ts9qj4l//YwZkJQpsvLZ0uHf+/6o3yxb/5Wz/Lz9Mnq0qo36gv2YMiLIY8AfIG7ejcCUfXOzrEZqLDAwllXgt7Tc2jA14aNBJo6jyUQjes1UHnpMUhg/WQekknI06VXFmwwDkxKXfwz34dBPgQ8WlFnklD+wmY4O5jK9LC1FVO1Dk1BLbWLIqHvwxt+zN20n9bt+7gJid5KR6D/O3DUIWZ6ac0iW1tYuf4buWpwaD97FRVlOmh0uP0iYgqnWrVBEHQev8KKJ8hmd46qKI4ecIr+ypTnshiejzypseAMhWqVDKaC+ZrEDbNicDSkaFV/bMVWXdf4A8cmI0X7CiRPCBseE4PYVxccHW3Ek18lVZ+bqhiX7RszWH5oksUJpPJAGbbFDUQl+dTbZhxm4exy0s168yiXBCEOgyGwedy5mPVzrrJ+98oYQZZpk8kHP1iBIXd9hvGLrsCSNw1ssWH050KmU0CsKINlbhrqn1pjOUXmb1GW/4fyVo88O/BQzMzofvBb27ONIRdTHcrWsOeA+uqegyr/XB1ymM0GLLt5Zy0Nr6Zf8uo52KbTdbsjtd+oAn/caWZ2jni1TlB2xWfFIKoWy+1be99epoZhQ9qyOP6Ub+XJmnvHg9WHxR6Qlovo9pEwMUqnqE4aLSZYWkmEiiNIqJCfTatbguB8giLpvqrjgDHf6buw5vtY4g7fPY8HZ0FtUIEaiO2WNFO9Uu6vNkshQS/kbEcLQHGReJgOnrvq2tr/oG20jWkTMqV1FMaVGmuzBw4vs+K30oHwH0LvMQxJbRxKmQKvjUZvAEKVlakCrY1hghdzDrSC9i5osrXHNpjbenhMnYbyXRqohI4CV+yN8qOdndK4yac/pQOJY6+FfqrQs8e7Yc+dYlu++qWn9/6wEFu/53fSfC2ivV/FCI0OlIBfaiqZurvOcA/w2SSnKTLqyJyfWtEFWYqOCrXMqfN1RUZ/Heyb1nNtmLBG5W9mvqqACPbh6IkyoKXpOB+KUkhBKzMlwb8gxH282dkXum/iabwZrTLUJc6GncJl2MiW4AC16MvUEEtwx+aQgyNMx6xTPbj7dDdHL61TgApO9pknNFUfKAAIfec5yrUvDreTbmmnh5miNECWv7f/ijvCu+ANyQvBBig0HaWxDPh1G7YrieAFV+Bb3cd+py+cw+PYkMC2GOXv9jgf0FHf3uuZ2TsnTvJIUievOGAQrB3lUZOhi8ewi309pFlnob9Ne8IVHUcKEGVUQ1N4sZtN1YzaZvyrwY0nVkhA32jBxDqISw92bfo+JabN+ijjp5DcK8ogwvdM+cw2PGScR8yz95VThwcjd/F4CQ/LP8W39qlSPnUAhPvh173zMwLwCIIlNlWzQWMur0l7kBZ2tsrmlsp3EWrMh9UEH3ylyjm3TBh0T5V/hUPYsm1GFAMdnZlrGOHrVv/QYpG9A4SXsXF7UOAp9ZRFlN55iwa8gXPFxKHl+rOCkm6PSVYiDnFOhew9ynIDLs4sbN3h+eCLR9OWUuOezYoHPfrpGPye7dD06qaFGb65GX9LfSbzCN9bzWXJQfzraX46iYVGK9/ZvmMSH9f3p58zx3mUZxPjsjIu1OhqAcE3A5ZTzAZXtMyN8l2MxYWsocB4bxxXh14qjSdzVU7S6YrayRfwu75R+YNHo/w/RxUV1j9tHfYGxZcxHHdzqDRqhnXGAZqD9AvhBSuOCapaoCOilpWu6LmJVgaVk37vIvtV/q/uuWNLqLscqRwwssXx6d8k8w7L6/+ttenQbDwQ3Um4bKlxztrctl1W3W4/WPm1p5lsChBNxWtEC2wFUzF9u0g2NHxmCQLLgwot5eDxl3qmcUYTSZxpDCOVIJk171r4Y4KEr/d94bXaJx3tVCeZNiCSZZkFaK1M7HI/uc0oXwA7SJyLqdWiTJl+BZ2YFRtpgP6K+XvWRJ82/Sacm/xbrcWLdql82MPh1/yWA7ce9QCn8rS78LQ+T2M6DL8HoTit+bDvY0mkf1TknfOCL1U7+pA9xccgp4RorJJAHNLHfL0o0D8lXpOcFySNUTQrcVbaXFiMJHG6K0sQlarx8YFnxw0KYyzVeWGL42UAcggnZg0ElmhSYQmmvO66iI3DExAyCPmA+aEy5AGta4F39FeN4uJVCETZzAi3U9Qd2RjKDuu8xEstmRfa0K9+0dDi/0llTNn4D73ruI0VVtzJCqAIrw35zV1PZZbWey/OdDViISO7fngrLOiWQ7eSQf7Thher4S1EfzoQF53lcse8MBarMk+HqWuvxLiH1dXIEKoBmIgbZiDYmMSVtTKJXtXIDIF0ia0yd0JPgWydCnZP6Xoa8FDwLaHAxt1+9eudWrN2rE+pOUwPnqe6x2iN2aVgmSNzABUXL0geXIJ4WF50XO+QtzJv5oGNN1nxua+5OdMD1+zGwrpIllpaIz7nMo2Gw8/nAcMAegSLhnpAlnTASjA6b4Bd0fWjvmOrRR2dMmwQrkUpjE03UTgzrhKbTd+tK/lazkn313SqE7sKx8bqDAan4etMtsAeR/c+anSwuCcANVdCZy0DURCUvBYz+r4JQwTR9PH0nImFcGXj1EXghbAwskt3sb24g3MygPtlwNSHp2mzVXBWreNaBxsf9k+KyWAWsCd8KFaJnu1p23CKQDfcC7qAwbTHdo27ns76eL4YMpZKluwpSeoFqCQx/LJUXLW5++6GF+js9R02QpY+W94gkXqFRGXO65YMSQP2O8g7OVfq13os2Gr1jWx81Uyk11JIWcVxtYCCSHm/pUac10L0S6J1Nhpv6JPyNrVtVWjv8G4/d5dHD9l0F2IuxYrcaNU+ofRvA9U1CbFNkJsnq6beu7GuUUDi/HYHPLYLndLamDKRDUU2OLb359qpLwdmlv8BZdIZ9tdqYC8nlK19hiO1LTSkdFRids5zVqCUPhBQbLOW2cn2IXNWS7Zrn3uhL/WJ8VO0EfgkJEo/z+mTK/yzFNukGF1djwqJ6gBwldM3dzKVCKMwCFSdMiU08+RsdfSh/aWdRH1ZBMu2qt5o1nGJ6387+02KhqnqhoU8V1D67O9Gj4NU5UTkVmxzuOoNGMzzWUzdM5AVC+3XfNNcy87k//fJHScIK/TMsrBgUnL0i5uH/ugadvpofncJnJkHCJJnY1H85Xj+/J5Up+IEB1RrtjnWQhb1o0VZVoI8eeh7mfZQyFiXnRHEa+drGera80x9BaYCLt6iqtavWKHgj5pkCGT3VVwIGoBHfCjgO/QWQvumN4DCWlFFYH7BHeSWvbbqT7pGm3NTDujqo16knn4lI8ZNWAyvhDZc6spHGCD0TUI4JmuW4PS9oKvWt4NpBVJnSbL/zqa6jopBjYgkG4Y4wyGfWzyVrknoLVxDTy7pchzXeREuSegqDlOUqu/F/kSqkwnKIU+XxHQACeoG72943V8RYCncH+ODC0SSExMst8amZik1JsOqD51WxIz8xcUUYDedIPc7ptZBfduyILUTueBGEUCqP3b/gWatooFMXxatyN117l+5+yNQzDbhSZ/GTHnJfu4ic9lV5s7JKnFh/cPY1Vldn5aw9961BR9GT+p2C4no4dcnGaH4omZed32wdSLBSu3uInDWsyA9GkXgO2Pa1X+XCkzr+PS/QUieZJM07cfspY3RC3QtYzyGjcy0TkiD2MQA0FRjLuRXb2gdRDiq3aPw/fynUeh2NJ3FYZx04ZRAtxnYPcstXYZxFH0ky02bw+wqcpXy0vZ3r8MFEKL45u8IoIIXZLzw/eCNrgrWz9v2gubOpME7751S982PHypaLNIB6cuEaeyhdkMMYAgg/CTqHCGXGjNcacbCaKP64onDYyLtTuIX332DRfZitHonORfTB92UUB7zed5iJBNQagidQvC3vwieq3IeUo1r+e9wgBQn6yVvZaZcuFE1xkjYSl6w9cnhTHPPIWGWBraSynBdBdVfgKTxRf7+tvQNHHG2iv/8WLpbtqI22iN0lgWc3Lm5KGXn+3hIwnMztqcnEjX8rFn6pk2Z3UUvbg4snUX477dZG1rS2m0Dx/nCOi4hzukiGE4QgF6Q+YN1NocUD3/pQoeaxvUTtodczf2G+L+57xp5Y5XwFpLBSdwcjf6Wesfjn/g/UiHJ5RQzw8JBbuB6UlHhmosiFbx7tz08zJEV11UeszSR9IytYGUKgshN3aCZVZuyR9HbbrGuo8LN7jj0BLOycUXEAEoSAkY4i5U/M75ZSqiJhWp8Hzk+mV4sSQiKn7MNTXDnh3HG+IVyb08b4jmBHfGfl3TV3dQi2hkk/3sbNdupjzv3wwVNVoEj874Nva+JbGRnwONnWcFOAHnH3VXkTUP6Pv2TVG8/Ih3bXu5/dliA++Kt5QKYQ7J2bfrJmdYNi2HLfQuy+lGPVQKgRf/wD9/8rpnSghbrzSiVHBmth1EHz4NjTOnV6WUOziXw9pCmS8gcQbNMUj1304eknO+L5dhQg/NYVpfSLlnXILs84H3HzYTLZVYdgtVOlgjKr0pyoxQRzFYZjy+hYdTsJGcEX/48zk9hfiVYKJgyLUVGozCin5pZ0w4+sTFcEqlBiFeEiy5SXFBzOwOWbCNRDBLHqTliGd0lMk63FKfhGVOoR+pD0oQGpv6X5jeL+l+IzyYtYzKblGbQrhPcEu436WSAyneJU7NWSVunRLLIxjrnSUGNg1K/5ITwiTZE9UQuI0FL/mCc+YUIC+M0noLTJ+5sqZktqUX4xw+PHfSBnBavj/G7XBWljvev8qoRvm3UesF/HIxz6HRzjg1U5EU8YU5W8dVvuKumT02YinYQ/MzGezdbYRimQDosawr1/gZk41Puvnn/18K2q0mPJzfQzQC/RHiUPArZfB5ZIzxgMD5fOEeYzhw0z0+tG2HXfGHANiKaFpNZWkLZxor29GxxppCDMPPcjSIP0DMACnBvui8Bc0CE65Zu/UX5lYyZlo+wn2I0GIn0ORtLnSIHLFxMsi3bV3bw/OuM7Yf3AxSaSZoqojvmZEW6gJar699PZagaou8pAP/o9bo5Y3p2neTYKvX8eA8eacq41S8+aw/wKHpwgigq8NDZdlmrVBtGEMLXpl/LiQacpU/3yIVus34iU58h9P56XG9Vtl0+58ICH8iTq/HJTwX7ST09ihZh2EPxCqDSgTurUJltbN4p5tP8cuGhrwWenMlxsER7qM0JWRFhuvHzpujaFrGCVJV1Ap8qSTYT3Eo3DOhoUBugPKlluLH6e7/Qrs2p4msqrumqS6xPE2n3RFvVa8JYg69Tye9VbgqzRxgJ5Z7pTbRHC1e2YBAwuiRbbgjyCVu2wy6D4QFiBuR/lgeJ2hf1CpEbCOcbcIcLxjFQBNEuP63pGJVppbkXwSUCJeFPfbSThDa8ZG+jMIK5Nsxa0wnJYjz/T0EFosuzZ0KOAztvQ0UIyQOiH2E4PhRhdm6hOp5MaqaWj45PTsAVToV0j0mrLrDtbG1KjCWpO6wJBlKFFtyaGpftEzOMhiiz13anJO7NvF4nSQ8+JGZwYqPwgtk0cyFwgBeybyO1ot9tgrQ6ZthgaWrNfbUPh1kVikBVefqr62nFQg9O+FhtfYRXD6oXeAg1GNi/TDPkzQ2vsTCEggKv4DQZMDFYjo3INO1fVHkQzWH1G9bE4y5vyVxBLqpcUJfTqoxmPYteHl7MKjTO5azoHPlEy/5oDb0de4FWew+EueQdxxGP1mzfzX0N7sc0wV+dwXhp/0V8auNL9fzUgKX2pkHHaY0CQ3q/0uUu2ihc/Fwonho58ObhEMQGP1Ee5RLJ5KwLPNh+giyMTT1O4E91vFeYOWyiii9GhPMyHL/fdx6tJc6CvPfVhSqLtUYSZIslStPDLLstneHQtmVj5qH0dN2ctxa+qcFTco6kQdGX1I7jXEH6CeE8TiuzPNCvxklhirkwTQ6dREUitPYZJge48QADNsSeOuA171H9IDH66XpheV1ra4yAvVjxtEjyCEs2kk17x7XXhqNCTkAPsRfZeutYxNhag0JiMhCdDqs11luTmEyNstPEn4XW+8IIhV/56b4UiC8pXDlmx5Cod0YWHXDn5SFiNAfH3cCI+28QFjMjCSCMpWZeTzyE9nSZZu/qQa6s/Le1ikRvre9febEEjYheNrEkgt5bjLpaXGtvo/LqZRkZClMg7NQOy2YxNYVIpxceEDeGyeMOWTgzKAts30qT/3SZA6W45jCMOhB2vrdrVU2y6wbMW0PalZPtKrozC2c4Rmag/rBbH15boqmW9DXICNtmTIw7UnCabQCZIcSVx/76rmn4tOFKKMa6Hqqa9oXC1K4ehuv9YUQCdQTXRkm1dlAu5qlNGfXBRBgYmAEyrsHTGBJqQWpMLLKi1DWdpHG890zj9wmD5692IJ6PNx7+LLIWsggrsfPbmXsNa/vqoAsnDnLcUjHiyM/vU606rAIENgtKS8416syULJVhCj4ZPzLxAx6dmwkwFylSREz1ZN6LdyDf9WpddxJ4c76BZIsn1inkx3f7KOPeVw5hPafmJDoqxb5Qe/A8wbZvkUYLDviwgMYxYgZuU/9nPIQj3b+9bL0lbxZ0sV41BNTs9UBoHR+2GNJqHLXaN7fKD8DOrMmYed1BJaMJSHQfkQsWQHs3VcLbaX3Epsr92HoCRMgc4Qibfb1VUi1ufneA4qQ302IbR5j1AtzVvRxjVA8xDP7zn9mghDAKoHnonlHJIw0xoWUe/J1X36R8Bvrs4Ri8X6iBgBE3dTcmDPiShtmG0amBLBScwEx/5mMhUhAczrNCxyoxaGwLguLCFbikKPLEwCj5Nb06G6AMReWfHeWp2v9ekHsQaJiQzzR/3UB3sMrSr0XwLNjbu8diQdIjVV7HKAi9Eho+VGmmReSpu7Lpqz4ZkLmlLP+DmRPgnfOBH0HF8Y+4k4eZZdi1/vwMnqJXIwSWXqZzBGGBbLfCBKPIZoEeMO1GSEf5Z43vcJGUKRA+DRajs7qK9Qia3sGK2O1DuKbkjKn5zX5b0OKPEogqf7e7zuTZd+98CFWY7csQpR5CMjvXja4PRvLh7KN3iVnexzlR8XtGsBFgLYr95p1F51ZmhdkR+EfHK9QlA42Jpi23t0CIVU1y/iBBP5GcfGZHmcv4oXMFdFTDU4cK+W6cK7QYIRSNNAkOaQxF80TKrgevU8ptLsLKMqeBf/ZhtHV/kHnApSIN2wrfQQjaNFlAKKvO6IHEkogUL22IBMzVZHucqpFq6tOiF/mXVGZ1k/xP4IUFa9cHXkT9pm1nM13pmLADSpo+YHYpC39W6W/Xq/zULu2/dsJeaHGS4n1XYHLeaw0xfxaM2cMmOcy0jssQ6ioRBpe004y/rJIp5xC3fRT8D4fmsFy9HLqBMd7WQXcz7sNYGhNqYl1dUuO8dVza56CiuJE8Xqs9mEJJbs9GHLuC7eTIWhWJpXHue2q4p7bpBSutNoLvLjLMAw1DsYqto8UInGkZV0zVH7wEkYA+3ddb8KlocQie0KSbjSIvaW8kxYqYX15wFGlBh5JVxjlk9xfeCwFeaa82y8yP9NH5PctuYHaHmcmwTK4FCh7wy/FUoVupO2JoFGN1/O43JTJJW8mHBLA0/ZAwz9FMEDbnavIno3OywNx2f/hUhxaeaWbJjUhIHmO/mFfU215R9iIRjE1lBMOWbCkuv0h7OXHL4cHstVd3d6/QSA4tlZ5Gii+s2V/77L2RYkF8ULkVxufEijlqziKFTBD76U5D3SoUtqxKjxOgDK18XGKQRJE5LHjmkQP88/VOXpW++XjFTWlT90kLZqg+2ofgJjqTJW6tX3bLm6ouTipG2J4p4IgOhwRP1chWZCDMrXOGSLbvPDcuFHjXF0HWqIEb2T485JELBH1dkIgi4k4ASvn3LKLfTOGNk2luCQbaeLYOI3eb8P51YIgA9SDZfx5Xdbp3hNyyRjfrxaVc9tcYyJVSDFmImf3oAfaCneTNvzuaCN/pa7qdGlm2DwovtxDSJMpgmeqPqAA6mOyXS6MnbQFY06WCrZYRYRD7EDQznWaYCdZmZokmcOGhjkdLzDoCaPwFpSP4Mt1VgGxyQdRo2qGZ0avaFjkJUnypX4FWHG/IdQ0p4wyLnjvNFCZGaeKGSWQ6L972WuvNsPQrFvZUPV5Vy/bqILKHN1eNPBuVuMLvUusf81zvqDUTVPyVIEgBl5InzJ7U40OfCnuar9MqXOA3N0avstRxG9iy1EDuEik78LxzpRteg6T2JTkfEQ3cxDXRyztyOQ2zS0TNxSbnP/SxTrU4U4qCEXE4VWkTRBIDtOyxugC8tYBmf8s9XPYu4KkjNp7oaS3Rn/Xa5wR02FqcGf40FmLoVr6M44TB4M3/vHw24nba8q9aNcX8XqtLQhI6pSq3EUwiv4egjOg93SGbyAerZU2VKcgJ1eDWwtIlgsejmRaIIi6wkgE4seNyiP8EF4wZn5bLtzoLy6y3EzYyi0pBmFagDgKaYDHE12ZlJWFd9BxxzbBR5MemyoIPEMetsy2/THWWkjPxeYtlecYMy8An+V2iGGpOTm397ZDe4LmiDpSk1OsTntI5LtaSftandFmaARq7qq60kGhO2eDxbp1xWlKsmNTU/svVefgkqGx2EDRL0wuSIN9famIBgwb/P7/JrTtJudHxLpGobxPhl6NtBrxWs1c5MaaW+sPxmJgN+ooObFUVnjGqon30L73cu8w7CUnquEuwwqW/cpAY6r3JfMNvKGtuW/H/r8W/ijR9Hb8/mdQSDPdICS0owrieEQgb52DwWcfuuLkUsJPP27ZvwgZJwHPdQHqDyQ4SH3y7vFB65VNjnmTq8z4JFyv7BjfsqgCZdhjesvt4sM+Yn0Ng9slggFkrZSMEZBm7XclWbtGN/1zVULW/9lnZOGCD+l68WId4VfeKVg+pL3LW2fjc7crD4ELNbAFuBbY97CA5dmfMnOrgZnPUlcCXYUu3/VCKssLhv5MiXsR8cP1iF/zbh8rdrl/JXa8SvC9i4452+uTtjD4c1otWnXhLUEM6Eyv7XxMhz52uzDNSWOe+G7bfFhPcJ+PW5a0hMVFshVtNmM+H77Pt2qLqTlGX8K+5RIecDcu9KdLAE/iVnqH3LZ+cD6GssmzwjFn6qEUELD/+iT9suSPwiEXZyCUmStLh4NqAL56ojz4pzHNMzlXnu1rReqL/7IhCxqqSVUwkov5w0kLVjEgkdF6WdkvygpDDDl0YPii/s6bBvBhNsy+6NetndYRKVRjKCtLV3058HkUqkdQqUC61fHFwoA/3hpJQ9T+ThuJYL1bS1kMeVOCN9TwpQ0BC2VEoWs6TveRzNlmEHfnIm2RAnCCYj5EMbJYBnVPZQaajbU+UNdKtGiPRZT/RT2lguFPm3S0NhjROgjY4x3GwjvxDQT5fJ3QMgoWg41vQPnPiBoLr6GxLQySNuV4C2DQOC0KLr+Hizq6eJ5YxLHGSA5IpS9UYcNPZFo0mA80ln2MJ1FSgdj866EyooldzgGUNswxQw9ShJ8YtYbwX5COfqvVFHu3tJDQMzY2itRMCdUF4B06ZMORyjNywVlMD2wS1oMKXD6MDg5spyIQ89EuBiGNzCyWsp15WWpcU+h6/rSbMtMrsvJyNhfX9hS1RC3NrDLtskpQwYSJHqIgFrztNHLZGctXt0RTLR5AshnvCc4xtjvaA1eHA+MeKYmu2cli4E+1aA5uIaamj+Klr74Ai16+cXb6q966SUAK9yDaqhvg2sGZpm5xd9TkmlxDRXM80kefWgM7uNOAU4ARkoAe+6XEvVw/ms0NWpT27Uy3KzZz2n5yXFSpMOhiY9MzuCxMlDg+F8BbFMEVTsiueZEeeSshdEzT5loCSIr7czJLrXVRFh0YcRCI9kkC6QpfujBJpuuN+24E1FtsLopk3R0I3QQWEx5Q64j31xG58L4T40Ct08OO2dwcebNYnGK54DUM0QXM2exMinyHP4YDklM6smaBQ4h3rWmU2azxP7JemW9h79LqhgZcUAVQV2CH5Z68PsNfkYllnLK4v+rdoFCR05fo9JKllVJKG/uVFPfv/T6Zg9yhOx4qkRPjZwPv3lVCBD5l8Sn8T1manwFozaN3f+okdiwScSn5z272uR5aS97Gow0raJWx9+Qt0CY8ejVWK8Sa5och91ZhcC+NYVKRGaWbuxPYL1pRY/X1yNoRgBKafOceDYEkJoCqraAzFwCSc2NpMWvAecrUrV8SI02/f6gjvxyan7fO9a+h+uDZy+PhdbM1J/y953lL8ZGInpNE7m6Y+KTHuwoWZKByCfxNdrcPxSbIJedYKBLZsjsH91x7gvYkyGOidWmFMGx4gnBwXUR0DMVm4efUHuqnGVxjweXv4MTbJpl7eOlBW10Qt5kKILkOmQsNK4odU3qw4cXa8oznJhQf0BhB+QlMBQbL903/Jedzkk7tRy15blT2glyGbRtTNhNJ/cZgFmDzjHtInByciPjGhyT5Bq5I83REh6uA5RSDBgOboSi0eFnHpFKfd2mr20eJOWMjWcMR94fWJvKekZ48cQauHu4Os6vdDYuuwQyDtYv4dAEOsr4sZpAdEfcx3CB8KTK9qTRvbwXZAP5RZA0X0G5opAk3O11IuX2o3p9ibxp53IV2MarPZrSSrI71qiO4MPTT425U5l59Rc4kWHdhF7NLpUMGWft8youMM5gpq/JCt56epuJlnP6PgJlVJgtCPQBzDd/RCmET4Ucj4ZvwpRtjzhwKVeN+hA1I8dp5W8hzOzbeW5SEnXLuP6MdCxUJLe+F/ZP9aeY6rSMObPfDE8sMjpSI43cJcPvnaitblf73bwl2QJOG1YfdR5RnvThKck6B6KqMPyfAYkGhON7hyR8XaKfDybNXNVUd1BMpSsDbPw86mAyMLthmCdNGiTo8AqWW5/E4Cn6poRLrE9lxtlaDbG87pTBG8tcwAFxsAkn2XeZbYrIIC04wQPwwgKncXIQgJrNyofqy/wb/nl8eWosue8Qpod5+s4Hf5t29eu0Q+4Kn0xUJVevzeGhdUkB2+zFAA/OtdjPNQksyd1oNy6spyYRSdxXAj1YrHigSRfFDPruKiLK3oOcO0tAb1bCs0Pn6AkbQZqqC62xFbXa+i2ghoEXwU3B5KDKEuNL3TnokyJxhcV7kVTyvHW8TNmJlA2KxUZWR+FNVdrVwV/HXXpjXh1GK8zqQFm73545o0r+ciHE5qiBM2ukm0mCCeJNvuBlr8z8REQERREqDNGkCF8B7Yw5ZVeIHXHvZ4AjAe+XtWMDVBhegaMc0nMQTjzqLhwt+O33GhogBwoiIdffx4+7qJTBm8l4F0QZHUnB3Hfn1k0XsDvAoKneLbDgDwYIkwo5LsOVzQsAP4prHyBNfS+xId7BXnl+SJipX0qe4vU3yJq28wbGt3Pe5p2iQKWYR8n/zlRI71KAwU6IOlKdrhT2qGtWyUkCRlpLJQBUi81mvN/FG3ZS01/9uYInDW6TWRXJQx+lQvle75dGaEPTf84JGc9CZCMDbxFhwDaaHWpaPvT4ox1gh3ju+CProl/K4xTCekKW/lZyhuu8TwhW4e00XP1KfsnSn6LRhOPtXvwL7cp9GbINqsDelCj1HboXwJDJA1mdTNA6ChDDK3HsZzfGplHk5kW42Vt9ve9/FaIU+VrHD818LrXobVRIk7GxC8bz3KN/nGjPDU61O5ubkH4XecIe9qtzOAvkt+TWqVUvG+L4CX5f8e/xM4SZXGKUpYiaPD6Fa/VgzLskx8ZzlCLcufh9mfUM6xU+nfSG9hLtKetG00YHWzt01N8tltezLCBvvQtwzwC9UOglW+FXw0LZOROSFU/5/rn4bfMUlAL3u+1ahs+1jAtWNjvh+Wfz5WStYCQDqzeBDCbMQySSsAs7gSufuPo/rOQ74XcRD2f/3tSTsHSG90QrnaY7qAJ+yICF47sITSSKvclfmOUVQpsv5Xx39EtlMtXwQYMovJeIGuG9PuFxsYpU4owsu0riJ4vE1OJo4qptS0keleA1mtq7ERawkjC0nGuynY2Ur0y8Cf/tQNZpijNMNWJZT5FHL0oET9u+0ZRUGF69eqFs8SIzcMw5JUKIKVKmkQEVeC+cXQZ4TuLVUIqzV+7jSZd6YrDe2+6paJIbvEPTbnsgQmQ+RVu/49CdyTq0HPuiGdZ/Y3NwPlqEEw5uWHA5ng7idzcWCJb8uqzuVRpFXrYf+1+8hut4j6mx1QLrqMCVvFh0n+0bLPlVKvOq7rf4+3SsCjEWWLRlZb68QdUofpHODnVXuRiKXsT4d4QiMtzqSl8vAFU73Uq247uD912pyCTfjs1rRORT9ZKgsw8JA2Tchh97Zer3tAXcgRmk7GZpAHtOU4WEA9k/t9HjSMBv30TiQbJMhpVs6Nu+tH+vBeH8n2prsAjQmjFnpqhg8g8xBBvgK7pgmq1JN4ZivDTxesdHT6a+vkTpi7LC3F6rKLzpjt57Q7IjHHpDM4XjOx5tHjMds3kTv3knqwb6qrhbWdBS3QYTluy759CeK66fcb546oy0kReCwCQzKyxjB/GULHEBuevX96k7L31lAIRYEPzmiQCF/FyKo2bmexQRV3J02voHCo8OzzqlS/kES/DM1ErF9HYVWV5SeC6ytkJEbY0UvNGX8sJuB/Uyfu2pGl0pO1MUbLviq6LxwKVn8o70SuvQNg5jwpJ3Q+uODLcsXANLiENRKXByR146rS/ytpbxdt1PhgEDKBGLym3sg47PiE8g9/kVDKPtzy3i71A1Y5Irr/DV/CAWUhIhC2UyDNkeTkTwuKbTbAQChz6UErzzbnK5Dw0qdcGd0m/Sac2VHTXP7IRczPQeZlBiP1uuQuGkd2I6j2qnVLwxz/OoB0cBvgF8ktccKQszRl8MRsrC6zI+9dpZha+Rn0KJMoMcU78nLv/lm/Pnz4lX2wPnR+tWNZcmGzHTUh5EKEzzyOkXmXhERaav6d5Lv5p7UbP98kher5+3GdO9wSuNEqKoB89BdJwrWpcikqfY0BMV7MxUrk+DoqcE3GbGb7lQi3YV1rKFRLJTYzmvsr206EFh8dkX48Hn6BJgVdN/guCM/U6ISO5uCHlo9KWRpJSAE0CPAyZQIYmeSe6gjvDmWRNc7d+0xxPpMEGqy9s74/SM0erSFh5wy2DvDQ8udDBR930tX2Sw4w3ezHiv8VXT8K4Jz+CBN5q8dUCS85VlDIYEAFeLJmP9lnLzo50Z7yekYOoB66g8tDyWyI0dMtsPqbeHjbRmMbLqfBQ2nMNYKI7SIpIe0U/yDdGgU1G4dYOIzKgtH1bnU3lPi59BTid3Ja+YuPya91MnUH0QufA3SCmJGsHOYi9SM9lpMKKa5P4rZAMNR38oOyY4x0U9vE9j9dcIUEV4iVbhWt6MDp37UEUPFucJDcBiM6NBsaczmeWSyAT+mL2BM27uWkVrlQ7NlJVRPkEkTYawm0ML7Do7Uo/jsuFZGxj9HFJYsfpBZewztymjZ56xJBknp5NwV4oO/d9gXwja8bO4BShbT9X0iS+FXwqAGRb182ELpecEigT8f5qNpE7dDfT/tImNzF3j+nJqvbA1UXSrGeg4KHQU9OzASb4uTOhluiVvJ7J9fRUp9joTeZRB9rkDtRjsPQxmIaHIzZ4+K6ll3ed/ixUaMSgffBMAUtIAFe9KVkJoeBLQmU2dlwKGE+JyEYFf9rDPpYDrdovga8Sd4IzcWdUgwqwEBuAI9LVC2/uVi6K2lCMxipbpOKMiVIuD3lR22LGKrd+HxHp6SWni90U0gXbvT/TfDImC+TB/xX0ajGV+w8WrNq5PNVch6z13XFny2QsBjqxMD6lXZp5aFNxJJLf5t7yVPtCYk4fZFMl3W05UmJXJDE1F9AYGJngJUzmmmk6ZGWS99FRWrlL8z8hkbGNbt7mVZ4UJnat6DJKSBAXJTFvsWUl7K8JdRypCBBzlnNBYj5osArg6N70ibH875IcorKxo2lnRXqUGsJnu7IRpDNrWTEAGfOJW1L6hPCtPcILnx7nccvVSuXg4PnWzKkfEnU7nJ4vGGK9DuuNtUqtBANlyRw5/6Onyc9KvdSYDvOykdD4AirKuiLsmIwjr9u304B6q2Tz9LK7BHLDvI5+R8gkucz7Zz6Ta3PqNw4f1Z98A4Rw/s7LBu6CuhBhbnO5f5sdiTB/I88neqOmO4o25KmvO4ZSpadgx1rW3gEWAcC0XNrn4XbZsRCOR1ls/RZl2kxgBQEAgSI8aaFSw+S1klYjemv4nIwUhT/8PKOAMcc8DG80BhEK/WmtgvgVPgz40Yav5My9KdnE4q4ZbM3d5CwEBdQmbHLShZVYbExCbbEWJaJ4CNjZv04zEeugllw/SCuOuoYl8UQumT61VB5K7TVhtNwmLye0KIHzuBtklzxnntGDX2RLC5dzR7STCKUnqCNpi6Cjp6+mGxxJZwgnBzo9XQqs1GUAOqNuBoxvLb0rJZv28kGx8c4PTwAJgPH3BI//ylyL5t6EXOqss4AZ5zDhf3XXqiC5fjyBxK60iZkIYIMxa78mgyQw59wQeJezXgsHm2moA17j/wSyILH/yjFRlW1+L36r8YOd/7+xxIJ/WpF7B5XukQoJ4baHmw9c6vULbIADkp7z7NVir+WPvB4DzwpKQuv5bihWONV3NBQByHwnW9mMxF/88JzVPo4Vt3kYVJcLxt3UNpwU6D2YXqUZoKGkUc3qNYDQz02O8/wRT8mTJn7ZeheqnWB4MiMB6qGQ46ienjry9h7PlEPEn+UUdIpVy5NwrbZ31pZBu4VArZu572PoNMvXTHoBeWvEzJqYMWEBiMihpxXrHGiwihMvV6qnCtcj6LKingqMfEw9++nXbt0QoPD64tY036a2LTYPvUniwKO23S24LWDZOJlhOMfayONhxBIqugci1YCGCubqNCh4QcG0bwmSWF5CxiIHmHNkpBgIr3vg7QqsZ5UieSCVQSd4ydIR0qqiGYrkRzSAP43dREIHIk9O7riEKZ+uAvmcsZ0hu0a3Jli/MvfTEfDbmBJlLI5INwAhmLF+wn72VIowhAtxE0uTTyUvGWnH/lSbSUWdgiSzDp0XNC9rhlW/3cUlooTNAD2RsKFGNcN5TCrPWAb8tOzvf0jLIrcNLS/TiuGtwAo2YZdXI+3Wex2Dx+8Brj6Wiwk7FEuzDdFuPtlWtdrkeN9UMimurKBpxd6frEn7ZXCeroywHfDKuW3g/MMovh/B5jaUQ40dXfdOFbnIbqCO/YbDrOR6hHONRxGMh9klmPOHe8D3HKEvVyqvz+sGbCufTzebxjTHUNp/+lLVBnMLAAcLLm0x4hjDoGmpmsVGtdhv3QNFEoG6VM4AO7G4uVPpsDWPrcm6oUenAtSbsCPfVFMdHp5opMCsk3JRx795K9cml0OsFi4IXjfgJPerCznt80xyJONFApJJ8Q9mvjMwzbCYg89ihZ67oi3e1/YI95/IvWte+AAr0V2HJhi0fcbegtCytEMTV4XKlHouzY0eOYy3DWbatjXr/1USRcld1D9zOKrkV4pPLhpp6nIecDFbnKRcB1qXyN1oBsUeOXQsOcQSYVFQJ9BBpicRjNV1UEulKsv/X79Y+3QJsamkD6ZBPedRrajnQGDQWI34qrFTm0SVR2iYdGmj/gafPVSfiUq6z1boZgsBmJLcMFOVM0VevYbAXWKUmS4I5UyMfk1LuJZNjtP5vKmZJxeSErT3Gqckv7JwALwMLzO+UjyVUiWIQOYzbizyQT2gDapUck1orrXOEcN4nMpRBFCTKpgLC58ujwG4ZFIh0Wdpoi7J/ogCbfGs3Xb6P0Z7XBMA08tYQChE4SYZxvKxbmN2SPUjFZFuxYQi707AHBxJH75KbA9M/JLVFr4iLDSck9jYOsPFDsMGeCgtjSbahKq8xMnkC7fhhIvmCid2VAUc5b5UzDjUPhHfqXTRBFe1aB2Ky4DdyObO7SDgKeNJKTyrnHW6kRxJ9kFLDno9fNeR41C+E3fqYx3z8J4+zHbq5cXd9NrKSdWTJ9aKGPKtNJCpEcjriTs/1sVyJmTQ8jPEnCTwcslMBsLzHuIUezLIrUMBBD1X4+HNBerhEj7hnnCkZg+UuV4gCloIgnY6OaAHLhKabB6GGdogWzX2yFtpA8Is1L8tpzTk3+/8c5kcEKUL0V7F/0g996MI+1r0yobSSVGpnQZM2BMeaOsqtQuOE8lWZwN3G5kisSihnJNEYqpRMeBxB0YUzUE/1XEwRweWt68sF2tSgbmFI2lP537O241AL66dzSKHFoiGznSrwtdQIiFoEzwepK2XlccSNyu6ztPoBiWFGTtJcoX0U6OjYhliUWiWFckqhoV+1h9x6BWeOoGxH6RZEACvJDD0DrjoF8/h0pK+fNG4jAYwdKJhzQTAwq8VrN237sKbTdEcYV/mojbw2H4OFU5oUnGf9C/lYnMJ71CXDkEFs/Io5/kcZ9eFcRto6foIdOc4u1/jLYR7VQpn6Gl5R0yFPHXTrmsPVA1H7tTIb/zZfWzN/zaoomCH9CXMjnHx3Ad5z2PrLS/0i/s1hYe0ZiF4pF1qf4Hk3LFvbgJWDf5bf6UR2JGTl/HlL8FlCPOMn++HqWpNXrjAabzNL2lInhtzOLvb+fnQgPf5M/e2VUR1YqOwGFwZF/LAxkNCchu5nlPmbFCkJ/waliYEOOYPBIEG4Wb+2bIFy9fcDy6z0RdfYEhGd08v8bYaGT5cGUyvzKj5iope9m1plUmfuEQWf8INqr/qFoBpBj6ML1VW7fLEG7bGqiS5zv4EDT4N1HR305FQgRihrMMLllnpY/v2nQ4G9un/IBeAXSN9fiadls/SSBVq+bEiPtn+rdkcXCaeISADsyPloCUj148fRMtuGuEby9gx/bS6g6qcQa0BHVqWo82F5i+Th96vIKpXgBIm3uj0hpAGAxP0HiB5jQndkoBLOScMyGRU5docwubmpule436Yy7wXD42IqgMeCQYlkjYYMJjxX5JPLdo9eAMn4u9wASJ8kyklQP+RUKonyGOMgc4tq/ukUogEf5MpOAwUCEgIG8bmMUbOiKnVMlYa3mAbq9uEMreFsutpe6LiqxRJPxfcnDGvacP8xmNL7aKHWj69+tjtqOZTXz+javGJ+WKnV7JEJxg9FBQ4Pa0o62okIvRbU4pPyvCucZ45Ow+9kvcidwSTq3Bvgo0G2QXrcLn+ImmFzGn4u8VrQxV3uDUvAOkUmFIQbyRVeFUV0lHlWI7O3S5AVpYiDGpq/2sLfHGMi3CLuKsSJSBZCZ5e7oY0ZPhFGl6vXO1/XcCxazL2lzs/12sQuMNueGo+F6CppvsVP+AofCHflQ/62F9a+DM+doCeAuQh3n9dKwL+KrJhLkapUMnrW2RDAIxZTX83fLN4DpNZmJqZgt4pJxMZgCd+vvT5IxiwMesjbG1RyAScPMT3GasfT6nM2OJ64ihSOKQ6uepxJ3IpwBzPWLFueFfBlebf3t4UoWAaEI9mnb/LwEU9G6s4Ie3S6roz8ErJowgFXQKtSbGlgiY3plsCPEQ0VT8hDP/GcvcpzmgheQxEWh77ViMg+8/UYEe8ZyOX/hD5M6gSNs3jJop/OrARmpmHKdu5T/Wsc3qApukCYtrXbWUNajAeIC1l/UhRT/UmTQe8q8ZgroF1JRDEHy7PxSoRI9r1cBcyw9STdPplsb/sDzLnAk5SOIA1i01qKp+LGMxsKZE/XvCfXDPKivzpf2WllPnv6CDGVSt/mgwv9IbwqEfVht6qccDydlXgYHycAnCyvFKqa6xNre8nFw4fhA5j7PV0+1mAAsN9i7kE9vwmMq1ovwLK9EMGWQX9EeSqV0GtX0KrfTqj0ukIp4WhBW8CGxiDxDq9mroTKii5ax/7kjp48GGFtBuuCA6jhF9An4cEHvk76RR2eYQ2MEjIZNcRNU1R+F0Ku653WVi+NUkL3CxlaH/48Amwpe+awgTE42ZPHRp27VUt3WK7FlxoPyE7FH3USwoHuZcYJt8TMWktuCfvUr7axOM7qI0pt3tE2CXV5Wm8E5VnWozC4ZjTJrZSVCBLSWiacs4HyiZjHRwOTR9dD0fa5p35y39yfjZQXqVTgUrgx2PFr89vOUpMidcasYOCadPRLFcHiry1pZ55NUh9VG/06Ie//tYITzxUr0kbjspvyf30Pcts2Wbzg+Fwlqmht/couzmD1nRxoCACGqWthJDykeTeNO0B+AiW+DiDcIiprVVX9OBkQBow5Bu+nFHzr+inNdyOudhG1zHpilIfjgC4q38aHjw6RpX+Ay2VevGptWF9OgNU93neNekHPFJOqeRsiIzEvQZ1fJ0e8ts0EBMrln23eXCh3M/oDK7qgPSjaIONBvW56Q5g2TQVxs9xEnOaEfXGd2GhR7AJZebHUv73QJ10J5u0VdicRbbx8n1bqX2JS85rteYIdwSsCA6EMUUAbiPfkTFDj/UWsjM/2kY1oS1oEbo3D9N9erP1V2EjQSwQGSba77SZ6xelFOq7IbhkAgV2eBowsYGOvSnPfcNhsfnSbHUEONkTi2Lp9OVfkw34A9mqG2KH93fTAMDSvdToUN8i5yTw3ss7vfLTVanOjC76ReB7MtxHEKszCAzGEfnPjXOw8h1g9KTUCFIa8Px16lxnudL5MHVR9pbiBEWC1JPiHUPzP/+M8l/x+JJK2sprNYIYi4RaBopDwM3XGcoVvqR/vaHQesipN+iSXVrCskh3t9zKIQcOSUiqT/8KD9p1SHbr5eWTS+sUVwdidrw9XqhJZxgLKv0j3VRkzIy/eYfERflAqEVGG7ajw3DImkU50WaMEDIREaO68+CntZ3lXHBtaNNWIYFqCcxiu0TH2RPLWSPzXvUJjscyfEVx13JBKIaLVT30R59flYRAHRqixxpMwx8NpaStNkM3Zx+Zt5nO43HVFVfmJQmgGANCcpLVISs617p+J+gAVZaNe+Idx4y/cYRj1VoqMX/M6r0FhW9lnB8CKbVtNMSYJ2THmgLj03CdrkMqk77V/mQqbsFF+pLZoPoC3+rZGYijtzD6+9DHhiO9A9lSa/0J3I+7OrEczxeKoymkIQp92vCIXZrFa+yrZCuYTOu/78UV7+L0fAzcINiwCsJQrVntGJjxQsSnwsL7eINmXNwYPqDZkBCFVaypl/pnXoY9OeEiIX03F84XYw21FZLE41GRQHL0SVM/TGd/c3ObPNlnmBWwr/23fa+9tMUgNZoj+7pRQiX/CHMORvTO0DvA0B2TgNpGey6xWqLAnVJoLZoS4DkWioTde6czgt/VvDMzy5cj4EyHOBw8PmVefliV87CP74P084KDt/IObj3j3KYhSEL3bMX2BIwSl3r4regQhw0RWhT8zGY2bHPHm0YaFF/mJdfW2yDCBceFh6S4CXHsAx/L3YL+5YhdORDpVLlbdTxHgOgrvxqAECYlUQmzPmckxiFujFVKf8fECHD6uOcBRA4bwHvJt4SPh+Stf5juvM4P5PtKi5OPqYLX/UBl+AaOfku4kDT1LwhlWjGykLNCotfC2B/IXOnUiXf6Drqqv3Wj4LPzW4H/0Zw6tdXVl6y706maAHFlMVV+Y8bf+QdswssassKzAAwwm6C/uhbMWN2OUHSEaINIYMSThLlZjAXe5eqPbGoRqYet1lTqlyuwsDyIZuZfh+5gPVJ4MWKCkA0F7NvZDPPJIx1+4oG+Xc/SegKauOk3NPXngLf3KsBaLDFImp7NEzf7ORsO0qpo+EazlgyGPLrHoi2wbxVHfNdCuZkl0BC4E/vEC9pvE/o+K6vlKfb0f6dKdNevcdKlD3asvhpiZ5vZuaKFX+XxgMDByevdjRNwRxDLbmS4133DaOdsj8H9eFew2AHbOYpTpKDdT4qkAkAHY4+HT0j424elOgiXWpzt+m9WjLNg04+a7IneWdh279U+ojjWheVZNkHUXanJpnvA6RsTavDRb4vir7+HH7w9ywNl4eqFH1sl86LC8afQR0RfCHoUJur4baXYxs2c798WHcH/8TSuKcxWSu87uKQWe9D5WGuX7DhjbIVFHJqEBx2xlC1xfSyt/SpModVPbXG+d0mak1xD1CtHAF/ak/aqCJaOtdFPbMO6dTV1FgYcOjsD4rOzSHX9Ps2CfHyecGVCgl1+resJol0969kg1+IgpyB1CTMK/LVXlEknxNIDP3u4YMHzwHnRRvuYf7aExeY1cWBXcxsg8R/gSwbxV4jBl4BGa0MCO+5jYJMgb3exnOLOv3bzi1M9LO7vdPzHWmEnqnNme4KZLEw9EOowqySJxRFKK1z1AwpAs1gjS0cOhWDV6AOtrM+4XLf3nQsCejE18f+QDLKujkj9jgLCWOOBxRwZJq0R6UKVgDaHCnqFlG+GjwObc9/7qmwF7zEuV9ztf1L/xhB/qGqn64bkq+uaEJWQv+JQENstyhP+b0gICRF0SKSplP3OR+z9gRSiqdyYuuDoC/t+abRGkNIV2Ju7H47srcQIF6ZHUNjxDyb2wKXr83JApmqkiiOTX6tU0BNnZ5anHrQuE/d3JEy2yON93KY7YuwF1KGYYLrwjC5f51nlS51iNadccazKjuROCkHMktlQAKEDxhofUggaacQZeu9De4OvE41uoqyz+L97E7Tn/5uIYeFV/DiUUzLtpDzFMZdY91tBYnVkQcIe4N5D656eDatxI7vez8qVGJgcY0utJdWJ03RCFuPdPC64JN3CLHTc//aY071fDOKxTJjNSQpvNn/o4OOxEmDwhvyI7eNwPEIS5OokGo8DqVM5Rrz8r3+Vz1sAfHw2HPDHtxioNZHRr1JzqXKNg1CoHVijVOFCnYHsVCWzBmFKIuLQbELTbhv0rgfh1fLU45ZPuVKL1fvKC541YC11TRo8kV1kMdTg0pBkg5B36tfRQOcBVomJ7gGS4X43xvX6bVqwlgvqpDzHfjM1O7EsAfOCRAeFTapCOsgVLh6rWfacuSLXYYIsUREr+1ntMbpoaXvxXkObyGbu75PYShUcr2F7Jik+aKmARy3CGaNa89sOL/KLA9crIr+41dYOBbr3O11uTSIWv6olDztQgtNzyFFlv9xTCPGHlkxo5aNnTAyKIg0adsbcxCNVVQ6vAfMk0gCEbFd+WtcXuwMVNhmWBfmvVcUHnrAnkiOSdNLvrM/tL4IfgiBeoxVT32czSXqISywjOoQtUw+++IbkJ3e/Fz03zsbLZLJbyDCVUj8GI52nqTKzOsVNasPGVUPc3G4Z1bxTxGqLFGPBySVEPHjWAdDDcjJIAx4A6jxw0mzHLu3dKzBnNh4NVWP4VEvVGIAEvfsemY5JtynbYpPNHql/nihEEpH18zIK3z/2ixHUhXK5AehqPuYt+qtOkT47SCjoFyCJ+msQN10dIy7+b5nxr3eaksRZOkRfJN7vBTLlfIpcYiGmog8pYS5SlLU5qa717yqkopdtjh8vHyuWqqn5M1BrNPqiU3zcat2un98AMY2cx9MWMWuuUAfhkkQyiAMnptp0sn3zfTZnmf5SoSYaq3qnk0v1HO3KxNfGyrRMjzNja/961U/RHmKcQq2uIKvGDPEOvBPinIAZMsd87pLyFKfllEN7a9XcthK7MhEV/Ox9DSv0xYHb+TZPCsDXUYFMBqDIj574olVVBnCG9ba8UVKywCf9QQLBCUKcExi68dRpQ2f5DLvc4bMFsyXmXuHmLZdKnGDzc8it/S1S6rCt3W1jxDpZD9Z6Lw+5NGG3SNCKC4eJEVrw7qNxiWSzrMWhM6Bve0NJ6QIe6GXFLRjVF4BO2aNznTSv2GxHWLZ5O8yJ4hENVYQ9vEm5ySqmWawN0IP1xkPGyDEAH5r89oXHccy8YiNuOEJx+cpTzicCi67o5MUUzu42FXMf5qW0byC4ipjE2EtzQCZ0b3vjECRd9X3spocv6FfawES5e1qqWu1/mzr8CvktPti/fPAUwK7XjaNvQqE9twP8643Ia3qfQK0YSZP1iQuV56rXfXpt2vlhmggeZkXp025m3S0kXlO4GiaMm3kDC93OY9XmguVH+CAoO8gkjF2uRVDFBaDmL93fObx/v9nqIYYR2fkfhfqAPJWs6Y4jCt3eeNvGgReovN34sQOkfH3RpujBq4tvKqjA7Q5QaJ9hJ+WRacxeuoIA3JnyHEuA1/90wKkMFZxF0uAyD1Dh8KJjdD5vBgT+DpZeeP8OwvW1X62GehbGBpz6VGgcXPYJX8AunpNNNhzViBfGMKNh8pJNrva3hjYVThp98nYKkd5tTrh0rOds3nFGlUT1B4V4C/ISVIb4bNi0XyHHSXXoXo4ubhGHL3m0Q6UAyjol1ptVpTejJZFW6m9rktIh/6egfIdcodjxVyDmCRR/sCq5IqFzIBY4OErBXcVjMGIHro0LsK18bnp9825wFwWTIfgO+52l8ZA5Q2YAu43t+EB+pppaASIGsydybiczdIUzempnxOlevsBfFI3LJr4MmKNqr1a736TtYEqRw2Vv972VYp+vyc393F46JozMYpTg/L6c73tc/Za7ZnRoDVnSKL1JhZ/2xBdTtWnT7matlIIGm4WmBGNmqFS85JlQxrdyT4ZbukfHi7ptd/BYTIYm3ZzP6QtNsFVm6hrm/MqvZX8SqrPpuKVMOCHdmc3+TZwIOA0Xvi8m2vPSp3YZE8KJtGmlbftcaH76MtHHyXe4XaJVguteBf8qsPXZiLmPhp1u3tyVhW362tSjFy66DEDz0fG07CIC0ltr5xlHBd1upSTTn4hJN/yj56E1a60N+vmKhkPDjp128pciKM/rzT9axwRXGbb21DYQ8kksVBOYa4Mx2IyUKTX4Xmi5ypAdE3qzwVtfqEYcxHqH6vVpQDCBZR2qNI6I1XUAN8fpb/ZBE4eSyhUPvcG/VlB86OzmtaON8TBZZol3EvFL3865H7LoI8X3VOoObeWGGQX+AmzdV/5HVZtcrmR3nfaqIHyLGNJ3q0YxKxi7mDDwTuZmxlavmxw493wBTm3If3HTc9E5b92XSECrOlJcGv/l0CHZPqirlmhSRPnlXtLU8bIajU3Hfl4CsDSQPAOU2arsnvr9Lj1evfXxxYGlJrVGmqKz6Xl7iZkqQw+n39FJ0pj68TUAYPh+m0PWGfzIyU+A0w6Nvl5Jj+5UUtZDcRopgb0BOvVgfECveJSAU6MhddFZTPZ+8AhmvqJpQD+FD0eKH+r5GtQDTJQOYCvorz9MX6+4Top0u6FmD1r9DNztlSOEGB77zyBsush3KCxvmRo1NUTKahdxhCZhhmKSMUHS9dhhzl8kA/HpSuGp+Nlqjg2LBxOgFFeBqH+NxD5q4+mroMavZJsiuX/O+tiQk9lJvP/uwx4wwbA8S8xx4H1DrZtFz9wzTSrx7paSlceSoXEtpI04eWV0YKovsSoDwl3nnL7iubhomqblkcXuZuBFnr5lWTx7Yq+BSTsh5SS8gowERDmX4E8fObbafs/GKCFJfgXJWRHP8iCthTv+x9CfZXlEzRRnxbM7Kq3y0aWPI4hZkZzvtswVMqL6qRWUGzWqg2C/sFebb2Srmb336NqAlhd8z6isKrtPomVs7kLrfROWm7yZXuG3XwT314mNbxUGTEYiVpeBDqmBGqw/afQxG+3eow9E3+voez+G/zVhMzj8svqmKt/JNF7kAoZ6eAf9WtRsBSsncstujeePetgQa55Z2gn+/RbM9vZgFehJZH/REzSEwQRUzp8b1R/nWv5g5WHZzRmrJf4NJC3xU5Tyr1sqCnzc56fih+LnnQx2SHapZNr0zaDjBR5kN1Q1NpYzSS9+gP+Fsp8+cgRyJRXMZ227HTeeFA1cz3vWU9h4B/uGP844tU9DnfT5Cz3P1O3wlWCy/PHVvs+V7M7zmYvnjQFShplnPmX+G3ga0maCEYny9cKffto5rczHvxmCXHDbzEyqWq76r803VZr1crgsH7O9tiQK46gaiI8TAlxPsQmZsmXnRy+s+bNQNnZ0jNbgee7/uNut0q5t/KfIm4NfPP5k44s/Ec6hA9YvNvI8jAAvgs0XUOlHjAWPb+ZAY9SMQR1/VgJE3tNmt8xMXB//uGxj1kMXNO5tkbTX6F5jdlheRFNj/d1CMxr3K+qe4/5EE6H/I89Tftdlw8XzVlC5lmlepuksLT4JseqGvbNw783BtBd1X+sC7d/1/OFrpJlPgHzr+fwjrNb8SodyDvR/m5FjLyf0h60JI4BMUIlZkABp1w5atTAl+POlc7NyHYt8SfcGLUPlofAUFGcKnuoNe1LM8jA+7mX4nvTE2FIIFTLzji4Hf+/GJg4oPheT9ubRdBHHE0e5iQgvGf8FKPpWUHKNjNvyH9O+8PyAVIUluQynXOS6Dm285vUZDVAtBJARq4fLoxz35+eQP5aEGA0fUQIvOhiI5kmy1xbIav/YehNFkbF17dmf2AS5eAmdQIjnfoe3EeV9iFh7AWYVR+XL52pQxHsp9UKGodKc9XXd0+JJEQwyXLF46LeFcJ0UbM6eaWYlDHxpbJ5u8ZpSmMLqcm9EQa6X02+9GT5d+yCx8baIY7eHq/+yG9pBRPxWZLmGmlxfO4xApdqzxxiCwaXFC4oyydwMis8qThAA/Cgdy2/zvjQtpJE791lOToktKSv2mj7EsOJgF/5rz/jjWoQGRREX/miMsrzP1prPsHb3lI9Fz6olbfcutD/+5L/Q9esF8ElAHD1/YAYcJQ8CB5G4Hbokqt0U583xZbJTfo08vNzMGcLr5fyGetUj9eUHKCGFj5fMtM+Ou/4O1zLOKx1d471J45+4eD09t0NHH6nk/71jnGEPe+EygWQVBhMGHcCahojmevS1arIFpI2XgPK7m+xBqM9Uy2X71tZeKeckDkH+Az1cY74c44hsOs5+nA90gHVpOIUezuSCVKCt8lkQawF8VOP/mbX+WH9L/aL38QDaAq/I2Xf5ZXTQVGVuHbGW+sVSjNv9cZbH2x9K6w+TzTnjz54e2Bh+NpWSUs2bMBeifXVzZHRpocoQ/wnkcHKzkfQu6Bs95EyAuI/wEc7x8ocpXTVYfqMGxEya1LD6ihsxcTYotijn7Pe7cbRf9VOSF9Mb0Gg9NKGnk094daRS9RzcJ3KjZT/GIeTFEVl8sIppUjb1rF4/pvFryp6+CBCVrZDTIYoQHiHW5SQFq8kNUFQpZ7lqWy1spSZQv6G5QNoojPMk72ntT8ngrYKrpz7aHVONBwc+bLD9UUZkPKf4UJPaEHAorPtavkjWmpEf/UZKVpzD6KYcG6wYAbKzXZGKP/ReOZJEedPj3Pny68YpIXKCaE8LqU2io2RSENCIg+4eU7w6TslCuE5zH6LWU/J9P7VXmYyAVbVDxQSCbvhxY9rvGkXR1c289sUL0HibgiUeGxOcPPbgA/W0N2vnA01bZ9MbZliwoCQSDsv1tUoUa/i02b7sEUCZawTYJi2o9qhdFLhinEgMjp+jjnVrEuY4rnyy+wyyMfXTLu05Sasn9cVHxRD6tVLe2eL3mLU7zshRucUrxZtPyvWiskdZy40B6/xOLhD5h/6q1WHGKrLiHl1JWdrq7mMLtkgA1slO46P70CHASdtRPLuxU5UQuHTuKbVo3tD6Nvywa35NkKhDnedLDFgKVIz6OelSqM1YsjVgvg0mWgxRo8KbIPJIliH/WvzH+MwT8PPyaxfn/Ns2OGVGi6xv0KblRnlgNiHUTQmsRn8JtuXjk7KW1sf2AQ4+kc1CVV+1L7B7dHoYCdIgNGtdSlOmKEtaOeFz5wJMwjzw5OfHlLAfkgu0XXjBt6k/iSdMZvJ73ns0AkB7edyYAACi+JPJ9aVEJlPqTfZ3+rmujEZG8KhUuvPnIobSha8z3ZhZj3knLVoEiFgSUlO3tb9m9IcDPew93otVWI+4J3Tza8C9pRtSx7yuUD/T068MxohgF9mEi0+ympdoIVlUUrsZovSza2VjoEuSwJLFTSyJ2c4/erz4r5gBIrh6aVrEwUg7LJQIjhAhSeLDMKqHR3zyNIvtGmWECLW+yKT40yj4UCvQk/LBVRaJNfsEGBJbzTLd7WDfurDxQ/WkoxUzbe6yKyHTSfPKHtIJhtodX10Aw2Xac3KgbYV5R+CCoBNZoCHiUTk4IKNulZl9gEq7LLOfCeVQHhN6f4y88rXstahiLptFYAuu8CKzBaDgF3uHbSgSCAEN7BG8rY77hvKwZbh+uAem0ZZvvauQMJZ9GJ5ciXfQu5uMJTE8NPF9RSGLTAeKzOrNNzBdDZKKXiLKQCbMx1xNh22Wpjn+cKmD8MwDRvX+91riHAbuEJBGT+yGPO5GC4Gs1RmcXaCBDoOm0f8ADiOkFXsc2nq8JT7KofUna4+OYmjHRDa0w+c8iEu0posCY3dQ2NiL4tZPcmVkglhYEezIBzbbIQH1khs0h7CTMaEX9RS6ViHTHGtq+jOcuF+HQkGSUq7pfg+oNuHETK/onAYqH1qvBV7NmJURWT6/LjpKw6h5Tcdhx+uN34X5Ji8AIcv3F4PK2iEsVHOnWFQZwif9vI8Njjc4zxgg5eXpB+sN3eh6X4Xx+1RvnsNL/eq9riRu4188GTKVtCjuTkUkhciWVny8NbBRSXoQkWi6gpliZmKzLfJeHqe0oBT5gZdc9RTIJptatXVT+jMc5Hs57bjvsFkIEmspR03/n4JPD06a9zA3zsRttSfZ8xjEfvXNOo2PvW4zFyjGndv9tScqp9EpKGvw7YEdM7YqK+CqmipoKEPEOiaS3/LSOThePDSOXqGIdQajmod9p1rXOKyv2T1QXwb+idD/HYCm94fOW6zMSylrtPx2ZGescRGQXfzISfy6klli3LXpzboOtds/dCcH1f4YM1D73EJf/GLd3u6xn/ITY11Rwm3q4G8rD5aYaE5i+GPIaJKWbSUhz1cP5p8i6+ZROXMGgTNvBbp1W9txtSy0Y0WR3VTgS57AQUxaeGGHdq1P6JpYFwXbBxemgYjwseyD5gXBVWz3YKe724F3m9To6scAlPn6vz+AWzANn1f5x54FcqGTeMVzIYYdUO7wwjC2OIGKyH04jRXnHKSkk+JuoUWjduESD56bGX23yAOc3ejmIRBmiEN+OdRs4AOR2MUeSXAzir01aoqYsHLU4Q1eZOcSBNumJIwaYhQh3NGqn/8Rmb9Mk7uR1RJnmBdnSHFx41vaWZC7N4jrgNKsfCBUOxpZ40zQoO1evT88gwzZ0QPH5H65j/L3BNzXf/3n3JdVLZ0TglBhjDYs+RnWMN2mwl0s7MQxRFMc6idTL1rPrtT0eiDCCiD6+TjRRipDfoRNG6xsupQJAVj6YsDDJI/rsDPVb9aXnj0eNmT6CxG8UiJgIalr7sm/0VcxZ92dNO1q3XSc3DnxqCjwUado7eZ3mq9rZ/R58i7wF+dOLRzEUjvM3+s+2jQIF3JQzZ0mo5rG1TlAYEGnFyj1ZAJyOPzuM5LewevU+tAbP4rWw5UmL917BNbfiNvK5ExrOQqRVTzSQcn5t+ef2bqtkG8EKHBe4aStTZQi2qF7oqsmhSfoWFYVaJDuF7IiiTa/zdbxm6j1tQckQXCLhf1G0k0xzj9rEImZDFSaEGaErFzzAFIDspN/yVTExEn1ZY/VWdowTPtmGWqFR6kYXNHJ7BkIyw9ss8LSPChpQYBXoNFTAK2g1Qc8B/CahlUVTfuyxvoXPCuYInha4c4b0jFAw0M0rco1KKWr797QhHtTdOE04UHntDqycNeMjUNyzDrSA9s00h2P3C5jqdDmiJ0n3ir7QLXUQGPZig5gAjwfRuzkQFl689VDyrRyMu/895T9W/AM3NNStvOc9MtAODwIh1sbTlyv044RuWvbwiygaikKXTBYy/gbAo+A+cBnr4yUDvXCx2fTWhXN4qm7EKqOFmw0K9HSYw+pqFO7Rl7Mzdm6sbD/uoSlLXCK9bxFUylIkpVG6cXOT4o2u2CW4NDe9hnjBfQXhYw6qoUZm0vVh23QQgZGlrVDOuTMcRnEqXvNlGNAXeUiVN3vTgsWaMlM4NhJoYdNDV362tJ22Ac3W5Gzp7DEHjn7b4ACAXn5UQ8yMYteSMqTepfmyESUXq6TlgIDVaXVipUmBuXS0oj2gkS559tyYVs/o/FWwnAqM6rAiC0kWcGDFqcHWFYBDe3qQKfSzqRhLeEGt1f4IIPLBua6rehn8DGQle9He37E1q2mM2KAXhIv1lXBqDGPDwl7gm+fwal/iy4QWrfd48q777XMauFX1TlsLx6F4WHHRdscqu0vQUH6ZcTTF1j3PutimNaQAf//rTWBsO1e75TcXj3ZdO8TvrddkLpc40r7vEyQw/isFy9ahgoOXMucviie5zS2+NPdRdOX9lKUzV1qnIBTVjI94e1RY75wJ86f8b0j+TfyWFoWASe8pIhCEII7Ze+4h2AE1O5SwHLlAOKcDLFkwI3Zhb+kgayo0P0Z7+FLDZczwFa6GEbAcPo796Ew6rvlRuGQ7yHF5bNg/C4dGOU8Fsnx49lF1DydEyoS8mj3LJTlXyft1oJ9Ixh1SR5zoQmFJUkvZxZx0y1gIo0zVFCENUp/mG9j5m/OEWQ+w4RUWaaIV/y9Ka0av5BLY2qC8HrNrRUl+rruzE8lOpV8hSIdvuqwmiVul8CgT6OTOiZtRkj8pIEFhRjQk6jVzAQJcfNCRlAhDMB10VllpcLVbDwjii4rMbgHI11AXOMxIkict61UYslWzL6Ts+HFTqihvGNSI1LNxUy3srgp7p7XySF99WYZDKBllqs1hOmhxaH52U4HPtqTmit6/ZX8Y2j9WmQKgeBYDrY1OnlpyGq9bPkZoMVRWIYGFqHiCssHlYL9+yFiUgO44pL5K6q47v7kYJS2dYAgl5M2XZJiH2JvbAQCeFOv37Jc2y9OCMH161JitjO6SqqxlQ6aFF1qvULGENX+O+9Da9B9RIwE1yAPE/6V8sX+dYXsX2IAFx6IxxDsdca0eXoWyzIspQw4P4ubsS8vWK3+/cpzvBx3IY6zgJhztJhFFrBWi9nI5/4FSWIPaYIPwZP6zs608mJ1nAnaR509GCmXaJ7VnXQ04oAS0Sd1b7fXsRYVbuk9XQLEIY9WAYA84yQ+nUSkHdL7DsyH1drqWyCVnLQDpeLb/0s7p1J9OLOhwX1GTd9cJHuCe7LjzJHqX4prBilQW4c7LOyhLXOQGmFN0e1It2Z+RirBdgg19XKHjeIao+U6wPQX+MdYb2lXXqAd/ipZx1nHecmsHtZ4fZZzRl2oB/3LBRWAfxwyGhlZzvl/JjDfq6kwUSIphDlJ/+ia2FG6ND8XOt/uwkaQJouSM96XsVrIMQWRBAxo8F3phDIrCqA7YH6kdiBRip9hm0WkFspRjp5H8CbHwm7ajN5K7/wfq1iWosfg1K4YQbFP10921l45QNkZiqt3PdRsLqGEhqY/BMJ2WQVuDL+vt/3eTM0xwh9SLFf6Qx/g6Z8cEoDL5N8+TK5Y+G7sfXg0+alAEAs9yymSxL6/K4zR0P2og2SgkT1rLIQ6gXoCEwRHizc96Izs3Nr3pPVfwnlUyxUfw54I7W7OTyunj8FIaa+eQWgryEy1VXw1LThTQ7jCzke+ebhvq2NZl6Ufj1Y7RQBOvT30z9B9c4hlw1c61h5lbPicS3ZmdZ1btb/nc/d8fYbwIKwWlzhb+1SmZY8nc7MgsZ4MCRs3p5Rtq8Am42YYsY4LDmP/BdmBwJUtkxvr5eHuhqZwtDbpmorprcRTBCGhHYoLZaGOUeqGDyZ6ubBifmCHpYe3PbcJGsgp1LBtjNXMmR8AyVJUPxcWReksjDnvXpU2uPxguN4O900TIYZdon43Lxv1xXFqYa9cZ67AHwb84YwIs7YgiCGOWPKqZNl6I5FdsLzAI1WPBXACQQrV/H5xx4FDnizEjjzCegTckgvmiie41hXW/16dyhIgDNulXJqlUNInuVpb79qb0FzBeXVjHDtVINMrdCwwikEv4ceWpHgQx4VxgJo2LAt4tvHhhzf3JWH1WZlvFtGd/eVrj8tYv9We3iL7T5YhcHRgKGFmvkpNRL2dbJtm5Lx2En17Jw3p3Wavjdoszen3JyEzYPt4CWHh3IN5/jIVToVlSUd2rkLAaZniiQMxGLcKcx4jHG9EbFxj+QNXywJA/2oZQjh+lnd1O1syo3/Q4trHROWX1X/8IBY1Q4XCMKBjwkZkk56c/taT2kHDXS5kdUqRTinl+UAOnu3uDBiIZtzZlrsRBbztbYsgQUK2rmP8I1QTr1RlC/jPnqgo5UzrSFCqRoT4zGTJ2WBQcI2eSyMZD2TW7y94z8pYudzFc/FGnpGWu3Vkgih2iVisETEK60Fd+EcTLP8UIzYO/8TDVJR8bJ2ulsaQMDAyCN6cmymj4mIDrZ5Q4RscqApv6IV/9O1+RyxpLbgDTmJxsfFWJuSNbhUxl/Nq5mgFvtcjfB8IUh0WZ9GOLzhC6S+NsHcsZQuejRGahiFOkelMWXylvxPMI7Zi3w9m1MByJ5che4Kxjf2cfXh+Lr9YSmn1cxYFAAhbMpLjtuXLfS+L/8hVB44oMhEmeVY/PJ7CUcY6WXZy8bD8qTUz8osfz9QvkQjrwG6JS4pLa+0OqlZTE/oPaVZ4MU0fQ1jsW9/SA8PhAK638TrEq9YsU+KQyTU9BVmRvHjddigf0zUirJer1eucNsiLnUU0murgpL9Bn8/BeFJI1Ufsum4MNVi9ZXOplf3hG069gOsUSDDWteDBvOc+mQOkSOqv7b9wmoUA2sEUe/hV7NmQLLtivmhYhfP7aB1nLtTmO98X+TqrXI/sg+waGBuoSyERhhcnwt7curIwBrG9UPSoUaLhqAQS2TefkQGnbfVXa9a3s/DLH6AZQYfj7PyRtZ01Disd48QonM+GU81dlJ6c2g2TdzPwg+FX4m/amEkSwSfZfMvpZyAqDMpUn2RJBTddWwgg3jnTTGvsW+R3SLH8FXpzAftN6NQyeNrmRFeLlPti3iU07UQAI0KtqrSOGLwfIFlWZ1zpcE0CG8bePsJy+EJWIudLQx8bhDsnlNDvdsO4wTaag6DUFnIPUmFR33Xb4sGGvp1gZf9SjF8mBSbo8j4A1xYUU6Ea27S3PVtaDsn/qTkF3nFYBq0WhJxoyDNJeIzWfoQHPmOBF1kHulifiNA5fTEl6dbRkZ1XV3upXhk5sY5LI7IeO4YFcmg43N6ue8Z/K8WXvZeBy6CKvNcMx5RFuDYXgOmo1VfNnC+tApUN09D6adm/KyXb7qo2BauHejFPMTik7R3s2AxDz58RgxNX5KuS8FqnvfRzv3lANuf5/shm8y9BQ+qtR1YEy3VYBDxkb7Ntu/O2x9eQ5m9a4ag/SgMal3+QfA4ED7AseIRH2MIDS5BsJBJTRI0yDflIdji3JD80yVBlqpENby3ZgESQb2e8mHQ4oGLKkTuXnLLBtqyFElG24gsxjg1fnrFdatLvPItK+hzXDp+eIXvEI0BvJ6WCdfdYmqE0UeiHJFt3PJHrNlFOtNgxIQOlJW8c9wbvNOvKH2jbp8NNg70a90lHHv5wTdGp0WfWz+mVVdyskB5ezXpGq2utz0CdabvfUsZUM2HS4Mbopdqjrbwgw3nGPGrJi07iIU8uQVRUnRXILpcdteUgtzYxPhIndFuGXHWoX9el5JG1syV9QI2wgj3efGueKdENVjTjtBoi0lyyzK/HS5F19+nLtrxUqWdYCUzIaKk1zmW8nYQSHqQ46UPwRICqkaphSLiag8DR3FWoEkCZKMNCytfAeGebSGqV4EvLyFuIjBh5otctqc8vNTjl8s7QWdO1igLcTMcJC+C1PJDV7Pn7UtceIjOKzPaBm4kFRX4BG2AAvaeP6zIF2xJah6wupzH51YzQCPw1dvvGYzZEHsc8L3PY4k/sgDOxbGNNgwBM2WJ2scC5C/iVmreLL0O+jBlxVcLj9NRMm6whGnVbTAIFFBLk8m7VjFeFq4we51ph+Z2TgetIY34WihbnW8I7s000XvEcSXPZ1rZ7yz6KW7bA/CNX2IwVHlDlw9je0cw1YecAdoYSFFB6jCqNkBvAbg7/2kuEtT5l3tR3J/TqZrBOGW1/pHAqktArrZvZqQDjlyl4A/guZ3oJwh/hJxgyaDSd+QMg6viOQAEO5VNmRjD0DY+g89A/E/wV4crxJ5t+t5UTKA8qe4kh8YI1orkT9ohC+1O9ykpEAPwiAizNPRY2J+ykPZSDwesUinyu+K+k+wdnWFZzr9ZixL7i+qbEL3/EpJFUnqc8gD+OQLIjZzQxQBXmNB/A7BGuloJMFipLTKF6UuvmvSJhGPod3q2iHR1C+YwraYd3e9K4Y9zC8iBDUaWrDoDD5XetG6avAyKMUwKCJHi+/tvnZro7W4UupT9GvTscmB94m847uWcswAJcX7rFqXov/mOrt5Nz3CfEk03pRQsi1SeBWEM8n2ne9h/Q7Y8iRzpmyFRuhh5mstuoXhNdKlT93smuUFd+YVp8/bIy6GsqL4kREgbfbfy+93Fg5T93WEy3uknICkMHtUERD64mNSspt9gDjakqx0ZLZYG/c2HgByDHt78mWB1Cd8TF4yvgCk01pnteaD8sGXGmqfgvbWKjOoIL4uTE2IWle4lSu1Ybq49UaRPDN3GMlw3crdHlyYnGi43T60SuIfVbsNd8k1jkIU9ZPT72bm833ODY0aAPZ9yBGP9q3BXBT8+zV9NwNa/l6lCBXjHkTj33BchUSWPjW7VIeIpJYOn8SgnC9Mwtk5VxPDEKOXen3xtam8HjREF9S6agxZaNx/+yxRNvMMIGjH+DAiSjnu8zFp9OWNUj4BEjC+9yUUdHVL19MmlrFIU328zwlN7OOVcZlCSV556WbGJ1dvwUwaQF+nijeXMlxhilhlHNEllFSrfwT1oinadg5cVkWvUnnLulbNu1hH6G+dqW2L5ezaFILVAvfzJlR8PrvNTo5gnNZ8RIe5V2PImYmLP5GcqHvyYzukZIEKT9yNlLJ61OVWhFv6rSaPfatJVBuemiX/RK5bBpAfX9XY+DMM1VPr+DA89fTKdoCAzp9XwJJV2i9wqEQqOgWoQLH5Qf+jXVQtwG/5JKfkzNIYlQuEbS3uV0mrkBfONDFhIoVoniwVu+PYLAJ5PcTZ6jAw6ACJzuU44eb07I29r4egbfA3b7331Nux4YRrCCujJVwBQUE35VwwcNtxZkTVm4hxEbmosYC9tkDPwktrput/+lhknWhmRok/y4AtvdJRKKBY8BQn9zSIVJWwZGta9hlVg64KIYVjTOZBSLg5FH6UQKfy2aqubziWTzjDwipePwjxO3VivgRdI6Dml5glUgQXH858I4Sd5CENliTdVNRjqAYagLqrYWgJSXIFk9P0wFsncKUEYyhZyIrYcAvtCiAS51qj/tRAw1xS+kYUuwjPfFOmtp8Wgt5OmWu++DWCLAEHLKVBExBJVBru518ilUhn7LZIDLE9mmnGMR5nhwW0qTWg+1yvC2yNrbD2uO4ZIWB1z98uWzt9uQipHBy+iJvTGJEqCzwJuX5WxTJkpWB+1UCC+W2d7cCA/rkcwalHnau+eNfuOR9+F4R4lb1bhvgNO+DWsZojgvriDmg27A2fxAo4VTzTRqXYcZEZxnDExD7LzPNV+ncAJ9f0xCW55hizPpkXQbaju6SDZ0gZgB9bUJ1nYl0DH+rr0KsL7lxUVfirTvDSotlrMug2aUhIUJLfdHWLNgBPzjJLOdiA0J55ZH9ioX1VM9T2+vShSKZn5HHe9btCZ7sFoT/z2ZbAuCr+QXbYEUQrY/bwGQgro/va77Fs6U+aA+AoeJnJ/HLA5ukXw55krxi8a87qp0w7ciXugHvjZ58MQU8SDMH5rykkoF543XdnIU7Jj6nrTRioCCe9jcS9e6C4unZpiU91BZDxsXvhN0AkMSwsxbOesM+fecfV6MVIVaqhVZQmdSIpFoFmmgQM3LE+NaYmMNYZhKvtrz9FvsZLZvfjtY6owl2TRm1x75DuNAkzxwzOn2L41EIFvFyJPw0mQTt4677CQrzabyroZvjbl8s9Orec82ypetjQEJqablX9jFlqQ8g7U6F87rbFUBk92sMAuWPU1A8Yun8dhad8IwePF0/bsyu1LcBRDyvSjKYCvz/dnDYvCCiZwG/beCUDQJiAT5S8c7ci/ogwvHJS1x0/oPuNNxZTNcsYcPZnD2fXItJvKTK9HXqprqxr019wl6QKCHNuhkXzetyY5DuIIbSIWXVjtf/TnL+G0ddwSBj4S3IwiPzzZDcDpbPUwNOV/AUhRDECJA/bm5p1OnV3BmFNYCkUosEtx1WjAZ8a98Ein9fjLLbD9S5Sg2ouaKmiXfZ7FOcRiWJpx/LVGcObUrwIKyXjQF2igRP5jM4nMpufHJK21WLoMASkSY8AndkE3O2uIAXYGigLqvSy6izTt2Bw4LpzhfIS1wS5DzKs+tOnfayDvl1WawDvZ13UQ9kCnFRQMXftbMS0X8UvfVyY63kO7/+tkDvWo3k7k8/NlaLqOziB/AJM/wXo4xy21DGzwXQc0/ShWRms2qCvgiYE+YJbX2jk9BPeWA0J4eu9uV0Hri4cGDIKJvyXWFIgD9g1glRz6hC3VI4CgsPICdi4yLl/944zzIdIzw8//IrGbKma4MM0jJ4WpU2IYd+uOsZZO6YEvW/xFxV6EhbMKnON3qmYbQ1L+PvdZ9Ua0UcD18jqK2PrO8F6FVUIdBuJAT416LjtBYPLKsH8QrZwnQn/qVPAbtuUKw20bEQ4F+WwJQ+GE9N8kPcFauZmM6fAAmVKh8w1LEjNwdqmfwnlwE6D+cipfMoDp0NeMS74qE9GECBovS2t9LMnbVgk/YkjFVFPs8fCyl6y9X5VK7qoOfsj1y+fiN2fGFZn3/InCUcVLTmuaM34HhQwYO/gU6sGAVtLbJg/bdFlZxaYHhn8is5/u2K0MoOOWdNAx+OS04AMD2AjwWNTq6tWeJTXHa0FvC1Jpf2nwycHpR1aA7WO9FL6NE8j6atBFq0DVwvPxDNiytg8a6yHC4LzMkF1MB572Iqoe43xpNWCVuftVeVUUFkr3Cc4k5gyTlGksufbof5gCL5Yz+KKOf951mGLw0aQmnLH0beZjY5xwwMY5ppJO/fXWET3mIB64bK8xccxm8He3y3v5T0pUFAOz4YauFfJP+4gKiZaGaOVMWx98uRZwXFlfXYJ94kfm8+yazjv5W7Gn7Om+AS1itqcHfPMGUewBYdJUkuQzSu8d/Xmkw265qEUIrSOz9rtb0SwHniN6Q2EmGBP/IUP+Zm0mSRn71OAZzaWz1rQTiJgo2vOyt92BW/8ZUYoRTMUne510Aweyqk9iYBvJDBIgviUD3b0WOGlkdsY7NyXndX2Id8MxC8RjZpwXJAcHEeJZnHS98y3CS7qJIRmQ28hQknn+tToIXqtrvvFcmvNvPPkiaCPnqFQ4tp2H8Gl3rI1WmTqeRrHeA16MS484NgFQLvo7oeP3WZ7xQQAzDMdfRB2p/Y0vE+iXHUJ0p78CCqpgf4kf/UgV41TQ1jA+wK+pzjWZlWmxlh/1Hrvv+XVYhjdx/aKIGKYiBLBNqZ/EPMu902nWeFldfmlMC1k3gA7akMir98widM9QxU6G/x0dDJodDmY+t4zSlMaWj+VXjawiZistFZOpI+NRuT6uSZx5t268nlsIIcWcd6HpU6zjLHqcnOArSl5ASoza/m79UNpZ2XU/FOSCRGVKs5Vcdm/YIKslDFCGsw/Qamk7/PLhlBSNNPrz+feep8+aO4zv9IkCP4Dv6QBDvShw1G3TZw525kAvHgH50khXoXBxA6JQtZ7/rbyiVoeALq76i2smUaBI5kGyqAycsiyYU2ah4co+bEhvfhPtzFTiKd1ivUpcj0EsgA9Q46CA/zJvYIz3X2Z1yU92Phf73ZvRXN/j/Nh+pupVoP8ZN/HRYr30uXQt0IJQ/VMHfyvoYmzv0fSLpmxtFMZc9eU69VhVHpKvZpjaiW8ZV2MY2BNBoaxhPTmifhIDYyRkrir05qXlqJnpNabAf9WMiUQVZromrdMg3r+ZPvgY/DXiUcKTHaVPQTKjPfZKmfSxT5upqmOoZFoAdzhjLH116ywgGhrY/PJ97DxeHTABLBxLDuTCW+p4ynNbmJbpYEN7/CxGLsjt/TWvYeZkhXxhdgkOlHBYWbWKXd4d2JxZS0WR6CVLpbRsf63EncUcP7dpeFAI2VXEYSCL317V17zCwCJCUjTWxA49Kh9eh9S7GSRINhO00dbnWktCIkcPdzEyuSJ6q8Uj5pLL6hQzG+Sz8VLQwj0HH3JRaHB+Qp1hf8ZlMIRYgKR+abiIAVLTwN/WmU4QVyBG3ZPIpPGsAnfn1c6KHFkneRUj2JDdcr5v57T7cmDKf00JDl0N57azB2jLq+8aQ1M3nVpD1heaN06by1zBpOYMNGRlEKflf+RisYqhIUuo+CAzcTijUucI+UTw96Drt598HQkToN/A2GHV5Q2vQ30iPMKUhdGyDxhd/NekG6x0HVhz/F+jLjdLHyW3rOmEHtbfKZpCvR+Jf7RywNmTGpH23Ku3ny/Wt3fpjE1wpP7OCHc23CUfl8D4mtv1IfItRSijAhZYeCRsryjEszcJrBefuucua7xOdHg7Jn7Ww6ueVWjOD9OTvlxd9PZv8YoXqH6tXelwrFEm5PkEnMdHIBVV1FNlMFgWNc/xsaFBlT/AUYycroCpNrQg6its2ZrPNs/RPU1Oh2MohKCztdo47GOZ+nnO5gr1C1MlI2WoRAioI9cfK6Aoq3lEl1q3rOHl4pKSfH1ws0P9ohLp1UY21pVMTxlsk4kwTJ5ixiXm/f/pvT5gICQUkwUSr28T2/w94KzI03Ayhb1EByNMpak4niXTo2Gyeq2q9WKSYdW/QYmnlx/6SedsQi0pND1OAXTzFUuRAKQiGsHGK+SJxZIemXYddUnjGxx/f83lDKWaAQDnY5F1m0WFXSRZ3KP1HB/T1IrCHizvPt8zYEA62BMjmDeGNG7qfzqgY8eWfFAy5UyapNBqCX8n3ox5UooRkPGflkhZcgwcvFCwXooNG4JtAYWj+I3f05iNNOIgWpqvzBkaeJbIeQlcbhXSMYcmA65+6GJL48UiBMfBZ7RKIspOM0LfYmji74XfHxn3zNAIVQC6ntyY8GuNU4L0H9CttcM9N23ebjmAQ8GdwqolE28UhE23h1WZuDAShp1TMjPP61zKTqFgKY2CmFjUHYnD4HOLJsAfn5lxYOpEUIX5salC2G1HAYmTyFufjtdjTutfIcNdbck0mDbjumIOj/vjsVbbXN0nBVF1EvP302u8UVUAktvz90vPTS2wQGUu3iXlQvx9ish45zpQsydNRnHqO71UerOaGRfSg9o8SRfxBc6/5uFbdtTBCQkhKbeU9jzkjGYZ8DSbJZyPgSEBBwBVwrwzAAIU3JATdJy1gU/AaZqFEQT/ihxThnwH1J9xIAw0Wrlkej80jKkn7vS28HIbkEjTPpd6vQtsj9zU5U0I7ww79GVbW17qk3hCDDPFuwOJJUKgCe733hwGtz4L2LoUFbyALaR2LShxM3apD4ZxvrDVce27osQReq2I3tKwHBtleamaD50qZ9Og3Yg19mFoPn9cW88wJxfkg4VrDg0puBBAdn1VXRjv4o7yXsdszA13plOhvEFW4WpiD1AJnXWZiVWsIYhxxroP+IYZiXcC5RMv5kyUao37s56yJurIaWDLPPb/a4luGkcoshXEFccf9z+H9HGDP4CVR+LWyvhE9lMDMGCkyMGMES3lvPsnEyv4mhO0QDZ8aCB6d1UUc5wnH1M5GEVoHQf9GGsj2vitcqjxtqDKpznJmGeJUNYcVhch3L58EctBgiRyzCDfBZCTzMwHLPV3GUyghnc6mEckK4gd7MKT28ocPkeYvzFqK453jBWKz4jL/1cNMfZv7elRz0ZEyZ7tOwXwpSBSCbLesavT83M+CZJOKOg6FWrTemnuonC3m0vQ6twomkh8O/PPDZ5+0eooKvC9htaSIL9NUZeaqZo0nHGOzxpcEnzoZAHAnnjKb0G5a8kNHgMoRa5uvQMCA3XQEdCEyCaaQqcWeUFgcD/ahtDh+dDwd9vZdAJuYiBdmOMUz0wYkjpSsnp9cBWXEU6R8/rE/YXLBeYKORsQv7XjeCS60OHlYtoOpdWbGRXEOyzd0ZwFiCv3ejPhY0xIowuqUn+pZvv2q6YCk46zAh+R665bRyAgB/UXKsJEohySu8ay2PZMFs3kQLtKKxJCyFjYlE2uVOcMZ60XwwsZMkmvNoEl17jHR2KxF6TpiFrJH6xax+pLPhPJsjde64er7seVZlHG+VdQ+JYqCjcsByQt6DawkuDdT2WUPRlbSJVic+Nb6wC4zQr0xnjFK5/EszpK8/H/2OD0H2C3jRz5wX+jgzsUi3s/LT76UUUuLVQD8I3IZ0Sy2Hm/NoWDXr2q4bcZr2DjgwCsJHr7Q9yax2LhN2sOrqwXE+K+1xpOr+Mp49+iveG7dBgjAKL3V5tVGpt0p45vnBfGmGnjObYXbofVLeokLcvaoR8WuCKl/nDybiq59kFt7aFUCeyUlSpr2W+WSTJSw0RPK1HRONN89vTpfbAYmcFWJfQdom6iqV61cPPqz/784j+eg3sfkYeolp/73shDHw/es/bqyOa3RmqDr3qwaE0UIawyGb1dfAq6UBBDH6wWKGNJHWDYRw097BotM1XtbJG9A6axU3C7IqGwj9sRYfaK0Rljk8K3+0VXQgG9wAMv+Qzt3eWsr5Nhji2r5rWL4JLsbB8J7v0ZzdHvSKOPwFJEYfmbii31piZsWWSgZ+f7H3CUwRv0mHUhVlqzlI3oOciT+O4Cbr0Io4j5psnfjbWXymHnweHke03tTpX02xEgD7s3oX8MdOi6+sE65+DsosFy8eDccm0gRW6beR5WJIwL1W2LtkmRTaDiwV3rh3ImM5BM32YYjk/I3y/emTT07HI3PvgHThu93UrfrRc0s2RQJJTSxVVokC7uxfUDyJOZDQUSGBMiimvltECDUu3oBNBj0pOfXnlg4lhIytCkk+2mlR+6iJXR70prLVcm5RskhTvJ/6vuBGC6XLWySAtbOKqYovYjyqi6g0gi8lUvNDEFi6BXuxrkH7p5VgebhIbk7Hazbtn77PAL+eOz4ndSzxBxcIsSeFPfQ/OAKafj5KGuCuLiKmYGFJ2c3s1qRZszksYq+v9+e+tmC5S+7oMdQN/UZrJtlcXeZrNwxDW8RAhW79VZ8dhZL1FmpVarsj05c1FeJ2jL3zeYqTSuw9lR1oxGKYRlhyTM+WZOqOYebtr9WHZQ2NFFRCDcETy6Kj++J8Yucch13Sc1kDaGOZnuG6/AcpcRZzJ/QbqUd1dkS8vVv6UMSRUOAzxeqQXldTqf0PHjAFB2osMSuumLA8EmxCKFqnb1Vw/lcZhvBQP3dq3xrqBylJ8OywM58NdpnyEAi4EU0ZcKcMLFxrJsVDO6r3vbkWIq2kHZQtt+tGfoIB9kmZzcQuBtH6KkHd0Q8lX+2RgeoB/F1AjhsoaomuRUv4aFZvqI8HnwQGEnTWhgLGFsyHaEGJhB9/hqRiovll8H5MY6Mhb1S6uc7IwkgM/hyyeikw9BihnqEsYl8AtboLwrdW0iG4bYXy9vkNgt/2LhBhNYNakbePlUdpvg59OQoBiaNYmhYKYUPxU0bOwqZaqGS5kkwLrna7iGf5cb6Ew7h2/8vc619tFKidpYXI812Y64Pds7azgtGCrRmo5aYWtRsNQ+xLp50NOZKvceLt5RbXYVWB2HQBfbWHY7XOskFuQygnRBoAS1E3Sy3Ng7zk97uKD9XxgnxqjmRx10cJCJbfjMOZp6WhEOlV6I+QRWWKQs8A6RTiiX+As2TANmtZIZo8n9bIGoYbmEhMySlovZshk3biFhWJwTfqAKtRi1qbEQ0iRmqGHF1LNBHsJad+n4ATy4vY4fQKzyGVQpTtNbXvr8QGlbKTgS2D5lE0++hunJdALjA6jqeFMOw8ZVs5ybzKRPqLHWSt8DMm2803RdkkecCtqLxfMHFZplHoGVDTmhvhV0zX1lFhJe4EzYE+qNNwH1YPPKcTXUK1W5dPG62GtVLKqgJ39HfZSCY46vGRg5EKxJ15eJh+rtwjdqC/AUy60LzK0VsXCejdaOdc/OhiwAVtAmiPu6dXc2O4fNeerw5w4uRymPfxBb1rpn8C2JbEeg53lSAeM6a7qcTZX5TXzI6YunFZam4Qqr3yRf8QcW8r2os71odTZTBcISNCS+VoDMQSNRBtdl1k1TNSrLJKMf/ccvWlq7VdN97mGZeBkCqJDSSZ6jP+wV1QJf0JjE9EOLMzW6Iys8kibVdTros88635y3sfMxRDi917YHTBLDRi0f6asvbqNe0A3J7Yffl81z3O0c05BEu9D2Ph5bNR93nzV4HEosaO95XPFBdC4EhAMTeACZ7qXzTfPPOpU4svQO89Fc7WtKH1U2XzE9QyHTUbj6QJQMxF/G68WWTjm5nVUPbv1AgEsWHPXymm2DcVKtmYocKrQY7PCnK4jATPk8N6qF8rfO2mDYwl6Y/vvdYNS/BooM0d0SQtvCGPGzarfc00DggUh9t1OiexCTNWnuoqyMa23ItUZgHJ8bVGGFMuEWlDCSE4+YpS+nt5Zilve94K8R4QT+5aFtZe7D9QAi3YHQO2Oc6MZQnBO20cCNIk2SX2CllPRuTN4t6HK//iMpM098prVee2CDu0WTW+Y8iEVgKHQgT7DyauJEHun/DzjX2Vof4181LE7GvIGMHgppHRSsLFtG8z8ElrO7cjHvz3fAWzuQREmPwpNTnotSMtCaNICj3kYhQntrto/88+LtNgxE6vdQ4NEkEOt02Km+RExwVQYmV9ReDv5kZhnr4gRY4EUj0L52xf/QtEW/XhoCq+pdx2sGrjLmL/mYAKn3MW97XNo6Rxy4OJ25GrV/aa/Gy7lgSddN5pZdkmnXQQSJcGAaMVeljKccOzTPmXxmYH+DNlGNyRmrxMSrEJ4L9aK5eQODo0KsBLHgF2Jl0RbLVafUsSEF/izTiUqKilQyUXZX7T/JfEgpkEI7APM2ngKfuNVYS4kbJJmLORlqLyKpAMYnfwex+R4+QLUjyeh5vecZEetqECS1ac9EihttP/bBsotLjswWdx3F5ffj7kx7M4VSO+5LP15lYB5dnxjvFbGkw/wckYwyqbNqgoFpPYGia9zUy86OObZ1WryHV+3UY8DteLTSY2G1UsgB/1IbhusfSPDOU2OdgOTbgq01koFwVMegS4qM2q7r9yBCaEC1WKGAMJ8PkoRK0cF+Bk65C3gEy3d+PXDbRYKWa5giSjPWVTl06FAsjdw+mp+u4fZH8ndh3yyy7X24XSz5aHk5BqumSlJki7bKlYzxfMUsDqtfSYB1WO5SARaEEJfVRQoYnJvw6zo7zTKfk5WCb/nsquMg8BqMU0mgAbRiRHvdEzw4M3qFUqltftZIos0Yft9gDlrQIKYf45pe+bd5o/d+Vn8cTMERIaZgJ5BKys0znJBNQx2wYoajkyBgHxfJmlBBKMGxkYbBxPwSJj1a9OydDC65qzXWdb1e0cdxWZ+E8fl8QqijG6ap0SNtwv7fBvEnKJLhdmQgY6szDdx4aSCSnbnYjOhUeSPDn244+YMS18XX/C+GaCTZskADxpBijBalqrubr263/b274E+k65HPt4jvwcdMbmFmKh22/H6Gg2YLRpf0hxaiZMTfbmqTwFL1HFEB0o6m5d/YuvZa8wVXaiepflmSshV85DOR4PJfZLq1S1pyIh3EMdQnuTZmdltMOBJiBpAupZXf2KXdTiHK05vhTPNkCbcc1RmtyNTDTCpCXasrWYZLvSzPDSVW9Slzlm3qJTN4kEGlz4yG5b4PNzJoHWfclxqPyVux14XUE0niSL6Df2F4RM/wXzY2bYntkgm5vlHuz2+nMZSVaaatd+Qh4BBnN8/KR1camPDemYcy3jb7VN8nAkH1B4I7H+ZO2esFSxPIClqWgmFymkfPbRfZm+IXy9B/NHLJko216kuFQZdzJ1HSW5eHrBuKCz4aUUnE95UD6YFqWKUgiWRcWWmU9CXT8vd66SSzSUKTxpaYzjkR1CWNZPtshe9N2DkOnw+YDpwYpw/bN6udvcHZ0qjG9N+uLJ1TIc6d7Fkhyvv51LyTdSqKbKOL8I1VMKjzbZVmGX09Jegg1gQjr4WzCqdd4kqZXYGf20045pJuSHgv5+2bZ4/rKK1V+BlAclTVPOiYLwK66/F+KVSqPMNC2g6mUcYQArA1IbS3Ik55dvs4mIrZvFYDeLBE1+k8bOYOECKpp7jNlkC8c37jaTTChJvHS1R3GWKUh8Sp3oBVTx5w/TdFrb9bm31qXUjO5ZPYuprlgbsXyUAbITmwQdd/sn3j1uDWdUL7G95E2WqjzjND5wd7T044K6dUCrreA4mcCrz7rJ/XDkC7rL0s8Tj7qMC9qVUUuohM220S3JOXED/6gUZUJWunkmIaF6FISphu0v1VHA9vN4NFXm2/FgcTixuV7jpQ2xKYxM6xHuQnZBKxIVYRX3AFN9VBZwYDq/iL1XHKGGNJuG/jkyD5RhdDfuPaHwxZtpHWqiDxMA/ILB3zNOF+e6wWMReiI1BVa/kOWuDeBNwCUyEuVvBCVFQYjveAgkvylhnX+HevLncA6ZFxMrbumpodH0kYrWq6Nafs/HCnIe+HAwXCLmT+gPDgBhnF6YTU1/k8zzGVSuyAtm1aigLyz1dL8m+9+eGsNJIYrw3N1iQ/PWHa3RArHI+lx4UP8x0i+UHgjuYF5wGOy2k3/6H39lCFR5WteLPlPcwVmHHSalXVqF5s6VOrOklL5UWlzMvIsXsA7lVwFX8mN2OS5U7wv5jKh3tVVxwxxIDrYglHn3g4shHg6KnM0W62sUqltMXLrMD+B9FSqd0YBDJkyvwxOgCAYl8FkgH0HYZQyWIsZcoFw1+4gr87R6c2t8laNQxvjMNZGolcc6DzUMv0U3dC57JjC6xsetC1V/5lSHSzNIaEOoalFAxyjhERlR3GN9WEv5/SOK9HdLn+vBK0/LTdchWtN29SYVJj0WLkySJfm7mbWMUWWIwFuQRqgHDo+bsvABZ8WmjVxif4ljDqGhOynrS/R5Dv0RWX1elCRdBDg+hvHrWtaLABkJ8rWeue9dQUbNXopA0C3ZGKNH+pUSBXlnaMuW2cq6jFDWpGOL+J5nAAqaA6vdwJdJJ4GQl3WdQJYMBXja/54px2pncAXlWxFqhbQN+0WKtqg9+XF+ap5RIblG7sa9FTKvmmI+1Kgis6KavBYKo6Fc4w488M5runY6MjOP644XzEbwxvVtd63Fk1+hWX/LdVKrJ+urggol9ElGxUMOT3+/f9pW+YckgJpZYDjTn5ErCkueUoFFj4NzfXN+g0LJe8aTAlHNRdZySJVq3c6JtqOQbpu9z/pFuWEvmRsQyUZu2l067J8qkQNbCCaHKePZg/VcIlT1kPmJ4mISXTGwCYIxgHWFl5ypaLBmizL/W9oBsg3RrsJf5w+OeewY51X8Yo4uDTE/nm1WxcFEIDvzMvNAEOb2pZ4Y8ZxSKvZ2VUkEK3S40OLkhR7zplL/FyRjxp8dngr9/aJ1UUj2fdo6eHbllc1LtXjbM4oO/HLwJRx24bBAvmAp9shL//kFRHrDs67b474gcHDu2t9az8oZLJ2gZsRKul4zfpPbf53/kv1vuCxIfLPy68JzC5kVTYb3EepGECSq4gVZtjOf3Ukwt04QiOsOWU2PWD3upfB+K7gwiXlaX22DOeRhGoVYb82BYhm0xW0AatSlZDqBQEOo27SXR3feHetRcoUdUqacgCuqtVjc0V38Gsi1z1WjiNcbb6XZXzmkj7lq1nUNxNknfCvNfq8VrNFFCRpzPDA+n0saxcuWsc9LPBVsSH0ckObjl2h1vMrkxdhr3BSd5bnKQMvhIkRt2OWZEoY7sFFeO+mOEA2HrfOIj8yacsuRnc41MLfiRj+QTG35sYyItWJEPMTrEnjyWYUH2usTyscM8Waf/rNKU33l3UctR7NWheylNfJuSSWmxnyOC9e/FYqgjEx8xBPVtblN/lGta+HTAScsDI52nsv1ILZmlCSaLlNVJ0IPL6fBvWL1xdc90LwiBPEfoaSTW48Zgrmpzlh9YVUpO5xIwaI2B8057dfGI4d0UXWYC27ZdozzKlXfWDyHaV8UDL7oSkWO1JukyWziibAIYtp3yHww054MSNxAqg4Z9d0YVnYLJgDJeMm93VpMO6RB9wF/aHBrjv3eYy7hth7LdraTMTljO3ML5HJycZqvAauLPm8ehzj3i/c2kjQ1Og9FQpik/iTAFFGjeSeL+2qEipgLzLUBAU3YFsf5DPdQDmgkD35/c8AyBXBK+u/yS92Lp8qXTiFbATZjTXHP1B9GhhJFTo9VMzlFAl9upS4M1Rt7tsAqIelan1m5mhBDppS2StUHM2mNLFtEuxNCLJot5dABdKnZNMgbeguajAdwsRf+GRPA6PxlECXKEBA+ChdBgSjJSJbvtyd6/pQwNPxYikHdiwx5E1ZQjXn+SWD4aIpUGOGOF4S1Z0DYdKNW56bf+wdePQqH42eb/JJKJaAMb20bdqCzu7AAZk2IisT8mphcEzK7Pvzu2MJr132SnTrR2Xwvz4+Zx0uvPM/XhVzUgvWkpYI40BZ1drAY7zXvEc/hbBlvlYJkzKmzcbBzG6aL2sTG6c0QqcCScnGcAbE4ysXZXada9MTa8K7kED6NTx84zZj6JuclHHMNZI1me7wUTx3lHki8dAsaBlgQuw0piHEoECjkGgMBbbD9xAAqeVhuMMGVirAUHcWYwQAVLT6iorLi0dHWaOIbNCU/l7Y09qa2lbQZwT5oN5T1WQNfwPHb7rnbq3XGjxo5eNTc8nIpLmQiKRgKyGWdjGPobb+4EZUXMJIoWXE6DuAunAJr+o4+4TJ02+9J1i5lRQs4Vnk+ukWicEdoXsymj8toYfNWiExrtzu3Q7FGgwdWdKSQjWk89HzmQ+4J+4tB6LgeEKBNr3K7P3HWH190+b+ebdjRl0Y7kgRFSco67JdaS91dhnyBu2KRDriLwGBGJM6P+vg0YExe1LOkFZTI1osENwXRUvw96/xE88vjqVVCgE2flw1yGV9YIPATCV82sTsPJJAkmGnR3yms1oK1RukPl47Xx3YwkSlWP45L6ICbNglk2cnp3FZs1Xo+NGfeTV43lwI7bqtlbpmaMckAOekSIhLGoB8U/J2d7iY9RXEMgc34N5o3XuWG12CmjV/3aGG65AYMvY4wduNQR9kzqWuG6vPq88xtsbDfYh0spnB9dKEFEtpkG5lKFJnn3W3lJihCYtnCm0rIUDBxCSLI5iH7gSWjOoao3aigOmo95XYIskKZjP8jXgi/KiA3sOjzyR/kRH2VugSHIzV6oIn6FUptKt60ZFpB48Ux+eY3u120DL2CmZ4tNiUScVXk8hktbcMX9GbLNsd8MkqDr4k1vn5DN4ZDrRKEBj23BHP0L1JcXz9ggUrI8GvnPmsay5GsKW6+c0ko9q5r1CSoD+G6A5KasE4UA/q7W7u90Cx/oIYF2+zrVtc1uXDqea5xq59x1cjco4UgovV2H+yDJItOknx2G4dYNR2IR2fpMQ+MC2DcMPhbdoA+O7LJcKdi8uLJRfrGjtrwbn64HFJi5d8a/d6avE4qyqWKnz+xO/yfRP2Ev2/gT0erhxnaml/R+MPX4+yfpRmy68cAoGrNakcyVT4PBO/3yP+gZoYY8F5bkvVp503jKG3n0ItsxxSfiJ1WRtCz5BaRmqVALFVOjCY+XApk51HZahrXCbxFW/aBMoiBAu+gfYCri97PAKmhibtaqmONA78lDcFATc+j3ouR9/vC5Vr3svRVlhcKBu7Hk+JiZwXw3CunXYDa/t8YEQXmxbN6OkgFVMzdHVyXZ0XtqZnSc4KKA+WRHgVYgjEt8oloLtyON6Zmqi/JWjOXkoi4E12BT0waHZ0uliNG0d1K8XUsS+htvfkHq3YKjNY0RlTSy80/8mYcbxZrPBxSa9BlMdWjlUz0mpX1tceXCXg5lGWaEtDGODnTwGShOmkd95Jpbc0AwrDFRHEhCI1roHbRRrmXl2k5UuYaRTOZhgSmLSkrGW+W0OdP0WW9LXAwAPnvJvXbJ207xA6BZf7JpVPhedSjUM0V/kBZ3LjCXRkpc3FndVNpte/zGg9u76YnmbDqrOxyYDI/tffq3x6c9VyD/cVAdup60SkkZQNdbzT5gJj4JOCjwvhh0DjosTT/dvJpZWXVrpP7E8EhZyVemD3D6PagUNvZ1aVYaxjScxOWjsjTUwfn4O+3/p/pJm7VQK+eNokIopXlDRy5V1jEM9dynbih7ZKhuHF57yPoOmGZWFE/fCPSpJC0rKvWakF1nE3E5RDjvfumfT6qcvpOlsZoH0sryC4zGTp5H0U6FpRPtQFRHIP29o7nrPIb93LgR7UyOWril5L0mRNgb0Krc5A1r5eGxJjS1YGObsr/hLJN2YWc8X3f6Kg9Ws85J57pphG8U/SQj1dYPorDIrh6Xqe/HhqMtGnXFeZzdrW4REWOZp+uKA3gpdSULDJOVGGd34Q/pxFjqvQ0zZLLAz+03kuDWtryNLX17/nRAVSc2uHGVbxcPTII90f66NhT+WgA/ONwJtrezbU5aim5/itc6chtHSIE7xdyp69EMxN/E2GXtoAOiiZ7OR9FJ2rQWJDyDt73O1lxagqeKrjxaHYCiQZJeMKUl8wL9RsOPDMDQtLv6wCzn9dR6FkbRSzGcivMHc4ZE5/pV7HHcuS4JY8OzkN+2vKUTbJ008Zp1h8bxwK3FJgW+5T1wJ7rZjAlWCfjfjODaruArb5tzqSMJlTtwJmm2h9YzqIFv1VG93855qGUNf/8pDuClwRpwOVgo5PFU5lxEmtJvO5zR7nEXUh3E76Ax++yGOQI/9V1YWk6la4Ri2pALQxtxtw4vZ50jwD/YPvHPsZNVjHZ9XKEP5pEfiY2kR9GTkRsX1lKV88opY7fvY+8AE883YTa+3AHfuHQfi/sgdaV746n6anL232khYVqDEvFNnvZhety6bucIe74gJ0mfjNWABjdfEVJxXLMz5/Zlo3iMTB+Vhqab6rKZnYFU7TP2gFhutIAvVmzPA7EnWIJkllVoAPnQ4TmhK0b0qjNzAs5lD9C7m4zZ8RjG/jB2jl3xeGTFpGrUf6JjuxX6yMzJFZbjIUaEiXX5nf3teq3N6tGe/h/AF3R9rrBnjLbaM0UqPTkwKgLRHxvqQgPD+Fv16DkScht+br4+b0HwHlFX8lRlilSFxvwcAjhg3UpHbjFG9E59FKegPTpg8BjG9fwUi3CyF8QjHDg0MFnz0R8JqUEZlao7fv27ebMKBSY0nuU2j0O3VQkVbhendnMGbQxvlCG4d9Uhnvnkfz3TmjQnVCgwTEQH7o3qgaBSr/oT9BTjuXieeeSRV95R4h8xPpvmUDsW7oW8cfFT6stYXaPyNly8A6OGJi8z6q48mlYjRtxcv+N6yFE6nBa2vqOGaH9K08AEufdElW5yhCfDHkfRaYsjBZadXr5xt548FBTcETp1ul/Mj0oOPjTfNeHeMAU+cxu1e4QYZGg93wlz3bdYxkiYT7e81TZY8SABRI7LuFBspmnGNDRFdlAMWWUse+UKTcAnT/3C+PMF8VO4C8Qo+SPLM6q8eBi8n7hZzjCzmVLG4lunaLij0x/3ISvivburERAnTfkVrfdsJTo/dsUyjT5Rl4pluxNT+QR1fDyyJJxkJ030F00L7C896D/AsBbUSQR1yzWtEZkDWfIf3zRjCYWOqqHoxAVQY2pLn6rcxnpymujNKBcAflkluWMHFeVaZBsr+qYTnNLrRDp4lJPASxl0Jg9TrgZE7v36ASinaVESfiEpJurTw7y4NBCR37OrCaTH6V1EdyTdFpqEWRJLrCEfAexg/0VPLKeMYzXwSKbo8dAgsHU878DDfy02JhKmUIs6zu4URIcOsw4f6SSSBaknEeTuZiXiQWXKo3q5yqYO8HJ5eIegCVi0tgQumiQYej8DhDq92PUYRgbamowAtsWhJ8QKP9ZLT2/vJVdbLJDYBgvm2e3UVYmeO/ITnenJ813LBmU4Jrp0yC36oN8cPpYobzmZYFNNmhHBVMUtRE7Lt96WbiMYwrvJjLnrE3dxD9knbnFHy3SbHFrboBlucdftsLDhgtJtu6KbsmcWpIRbiwSyE8wYFM9QKxkIWaGEpwaYGXySCJoySaLf7MtbDFqauuMXZSylPCGqupysExRUtde2B4Z3fyMBZkXZ4mRf+Vc0aq4ZK+PAQ/otnqfX9MaVni/Z6UVdyOgnm8Y5LuYM53vzNtmDhF2PBgZ+6PFeCqUlt4jSK7dw3B2vVi+2UclMHjSZRQozqE7avktz+9/DvZHHwLatAMkS9X0OcuEGGhbjVblsryzolK3aPeW/6lsrY3OeQ3ZNF0YUj5pyxjQOKBS2JkDX/MJfa2iXE85nhIYq+loXbOe6BJypbSnDsZ9OGf07weUjXRCTgfMbJ8qjgYrVH+u+8Cl4tFsFZW0mhGLN0h0Pzck06vaGL9U+9F+lfFlyh34zfbVjkyg7SHGBxoa3uPQ5CmJcr0t3+V3zWP557gq+/f/EdpUtMgotCVodiuXJBbmRjDVLur/6B7BbH8+5FpY3grJjk0SZxwYmqp36k/7B77mr3GePYkzvgQ4PVjtKpkmgedwSYGPCzmZ6jGVoPago4c9JF09+F3Wi6NJhE+UwhXSpuTiefKhod76lvC3NLukGloMVyFhLTGi6e0p8LfENSzz+WAYvQ33T/YbpjqFPkNR5iMOUz0gDnPlN0p7Fv7DY3w+KJcFbFWGM8nbKXJbnt+jABTfKEwbMNNE3vZqfxQb2ATI3YH8ZQZ6s/UOw7KXpJW2jf8tOQ3Q8lO/qLexBYpuXJQJq7cMxeMYzcsZYZGMokXKUSeD7vr/eOhO77W0MZW1WgGmgfgEf5/bZ6A5co8gt65SQoDhFhYhN9bpPMEklKtNXMXXWiDU+wLCJh8lstAS3HslDjrGCsTxy4rfoYf1FPpmYjc0lDA6N1LLFDiwoiZHZRUCKQg0ZugnpTpbMSqGmB9by7yCpDe6brirdHyUBLT89RSlErvH6UXjsSBRhZdGDHphqA8n+XgGyMfMpub5Np1eKPjusQaC8s/osS1jEEr9iOoGnZbLQF0bXzzHq/bQSWi3tWvsY6yTO8zim4RCoMKMIS5g8mBHn5V4SP9SiiZUfBIYmXx7UM+POe4W/d2TDpxGPHhrrcedqANr0UoXDm1fTKM8nuxMQFM/Y/jLmeUdTxF8AAZ2PF76nj58SUnWg0K238vlye/vqj2kAfFB/2nNCZ+ZUPmQFgTai/eO4HIer/e4vBFY37/K5aKOqF1ZduOTxJxl6nPljoviHHBhLjBzDWNnBBZzZxOhLqd5bRYmYGsuhPR5tZ/ThZritUohLDNE1H0Mu8Z6d8vYzS+pv5ymY1xLzH7Km4B4KROk2LzUIwRVtf8z4KUvmKsPfJaStn+3D0qaW1PZvfOlIrUXoq5s3WHiDYDX3KEpuT5jbqv57YMI4DM2I1w9MBvBZiHzIh2TAkcfZn1MpSdincxP0BYKeORsERSn1eu3Z8cCwcFchY3grpXzlKFigM9u1/2NNhvWYEO/2F6EgRLbW83hkupohMVccbs6j8b6qTF1JFVBbY52DcjnbfM9ZBrbOqVgNJaunHe//JfhXacmDa6MFGNJU+wWX5XR/D3N6Ql5FeYc+l5hKysw/2I3DUtZsepMQyoGWAjAFOJJbYXVQ7YepSuC/nFdmq6RZkBb2eH9BeLUBCoKEgAaeemYdG4rQpSgflwVxftT5LHSeDQ5ElobQc4KECV30OoUMkjzfItm4LwI0UY0hqw+ZAZysHQwqCqHssPx6Klyrf76V7YvCyLojJpdLZfpTqEPwRmDqY0ir8tyE+uEG8SpVLKwdYpxIyDvHicdjQHhm3BGH5gt2pi/Bya1VQdPkxSA+Ahxf1ogK25Q8+9kwWs5tdI3fWV1WbpCVzA1oK6G/348FDppe+3VmQ1v5GTtX2kni/rrWCjCddFr9BkD9Pg2yz/i+HiUKp/7LVrRFT+/7i8Vh+tftL2VEHVa0DRcrrb5h89jJO7NzHqBb1EGW4UnLm77iCqow9xyAvwWVUi2eBoKfk7Atgghr4KwqMGdks9FCuuv9ve/PlLQ1YecNVkRGB4irVmmhjUeyWT18BarY+wTY7RuZKeThFSmjGdDukiWlvvYdcmvP7Q4hPzQzXE9+lVsioaJpI4c84yKlv571lndFKAKkSGO4Js7RSH4l94llj4g7lBmRBWFdZ9mSQVX3H4fI/E73h5aQmP1quytTL+H/MiwG4TApFvoAAARSkW3TOyK0V5PWiCpN59ilvL4dHWtCmqVVlJNQeofuup6HdcgUSZjT4sYk3/ZhQ9vgd+w+HqU7V3CuVaNAkbC0B66jKow1aiNbZKmQEBx9GBMTgUr7vutFCn0KfrdMvJNSy7evTwfVzQYIjvazqFWTc/Hv/zT6uv0G9mNg6wPxIem+0zyMQpeIUcz+pIg/RbAq3MHS2pafByWME0sAqC9bbth8b7y9O6h+AZ03xgoTHV5IuP15fWoQX1HrDnG+S6nftd94XFxszPtQFtGXQSozXdSc+U+TLRxyNJ3hCCPJ80Crlq7np/0STXUVQzBHYjHiQvivcX5QYUu26WfHFX77t0wSF6zi/cGHOKqVtPY0DEE4+jaIxUrm/WG6ishcNv1uZG3KqLznPLF1ZSusd11Sh6KUqmfgrvEcR2C9aFMaRin8S9UlrRj6JsI3RTtEdylLu7fCTecfQgnJGLLnyJj1kREgzdckMJFILkBQPD3DlD/Eofz1q5s+72Cbm7mwH4Gylo394Hox6N/UIpDtl+p+EmZLmPSK1fU3D6LYvct2WtZqbLnNxljAGsKVk/DXWY9ITIl0tET3HWoiIgtwPvVaioyHZcIiyjex6fwxRIQgnizHowcRLYnJ3Yga7Ol47+twRo4PYcFt3yomR3anynvADofKZ8AEyJpna+BixSS1oQAdx+yc3Pliw714Dtf/005C1Y7/zB/D2M11BavIuMNpbGv4ZVZbIj0R+e+c9rjEF87urG238GDxRHUy9AtPk6g2jrE7xigd6c/v/uRCfyX7cSJTcT7CiTX6+u5A2ud1oWKhGuyIYSKxT4fcocWlzZWFjSNtnDqt/sQxeM9u5KA4g5jWsiCxcIRfvlwIDa3ikgqsJwe1oBh+hJMtcp1FPmQs63qqWUwBSValb0KPFnW02VzyonrYKddKB50R6CdrRAo8bnFbYD7XrQYmEGYJ/NddGW5BDR4mHeHLmd8Is1g8d1V8BTqOEerycIUoQ5oUe3M2cWKnsnf8DLnSwqxI5nQE7w0kpBWKVD1+4GLgG4IFfgeYCeIQJdmEbsEqebTWJo35YDu2SwbJ/rFVWeNutyw82JqI03guj0i+0j1J8oY/upFDCLqUdJyjlrXSPlmzUynbBsMua0tFcoWxDcxvOflIQYLA8/0bsalV+XQr4/fJDE0k/m2QywsaoHEcVX3z5NvlyrGdG45Qw+Esjvza78JGj3JhbmwWcVa6Suzb0MyVrhbgfrK4FJR/NBO9QtEneuT4j6T8dpsLngxTwr6quSNSMIO0DnavG3Q9NB4scIIfhiDzA/hwfm8N9xIT6HHvquUZq8z1eBSaKYdUBSVbALYyh2JeLYDBpQ1rk5QbOpa8NVcewxb2Jyna99pBlHs85emHjv8Kjf/vNF2rCmQQIYBFuRLUVdivs8eG6ABWFX08BC4FlOvCpSWU2ET2Xggzk9aVfqTI+gAWldY35Er/i3XbXYBguz2veS9kNUL1pKdOoAv8zTUgVv2OkdxmB6iMooR3LLPi033ZByhgNQJi1ct6l9tprL2OPRCY3QX6V8fsuzzhK6Cm8IW8sd3j6jb2EXuW4fYgxn/9BPG8ycQtOZMXD0RmTo4kglHRTgGXZOJv6+jx/OPkaFPi4XxbCiBOUfpLgfjxHPLd45qKWfWcuVvaiLUwyNWCAoGD5KQHl+uqd9Uu5yA6YnuiZfXKPZCXa/VJMOtGJtQzykGDiq1AeuGrSbUlcpCcWshm1N70ptfrYGgi8Qj9YmSLC4MmxQoKVbEtu6ga+QYvdClN2/+QcPDUdrvi/JM0KMxfizfmr+vkTA2xqZvJL3FTBfk58Xp+Oa0a5DeN1qRgOmHEws94AgP9VrzK7QUhfzE2YlQH7RKU8uZzzM2WyBkrcWpVFfQIzHIHCLrU8k3vj/UEPhVGdNBn0j9x6oW8g/zi21Jf65o68r2whryBJOrQEWjMtmUECqVV0ELt5H1n4Z2woQjhUl9USSRwOLdaKd1CVBerj80qXuaTEdyWblyeu5JjfMa4p+ULUC1rGss52w8fHzXwghseRaqjmMbn5JGG9Uw9YHXMjdZhMXJI7EXYIA4xw6w66tMrAjpl9qNfxI2CyRK8+hv4ucsAdJrjzvIAcIySD1ENY2sdaQ9kH8VYLdOHME6UE3b68YhTYSij5UJZs6eJ/u5deojnTV5GuO6MJNCKjxOCpgwn82MI827M5m3cIr3uVmdtOiC8fI+jd++By4s+1Qh/XBg8G7BYhA0AJVt98KtNyWj7Q+BW+OH2iCGCGJQVY5WPmcljif9IFxr3a3uEt3xZRWFOJhljbDEB1b+hyHIHC+gWU4zXgK5945ntzhRiOFKpWSQVN8p5lT3Eo4F8z/bbgOdRn/7BL8hvjTjWE6W/AV/jS+Mc6DMK+RxHWA7fZa+VIf71aERO9dCNI8/3ZXNVHLEnhiUTe0U2qMtXScVvecXAC1fOwcmJLmrn1jTZ4Cj/Ocl9LLDzwsYdP2rReDbo3/yHPgDX7UpFt1Faq2LNLYmA2ScGuZEtuuznUXRql3PL3L9gz2zbS609Ot2JBWQ/fLobgoPJpALl3UiyL5XC9Xy2xUiXggW6DbQRAx70nqNvJAhygImdJq/V59p1C0cjz2oLHIuDJNNK+tNOcp24WbIT6PCZlCE//DFrCuSlH0YHpsXvzXAKG5eWZ2+8dYPgXUc0j1vV0FfilwQrEBw2z0UbyUJbNIrz8LiPjvXXAR7BlpGG64pOjX1tKqkHbB3WVvzh39RRfw4SyxPTdn8XbQQByz0+tBhXSfmpj1sTmt3UXqOfrSMJzlaUJW7Q/YD39kPYLCJjuwndjv7C/njWvzQMZ+S7cSJKRvuTUkpj5Htr9VhH5kADu6QcGJhny+eDsawUzw+GpZ1lTpUStFOlZniDlKl35CcJQw2lpbugFteyI5bi+ZBLjJKSg+2Y/AvZwBllcspl04hSFvA/dpCAXm/R2YSj/MKarpDxgWwxr7YljFhjFoG1eEQ/EwhcKsA9xa1IrTxmpk1MVTOYG/ICpTCLEKq9R3d2gzdtwFvYRBHx99TG4B2oMfH7SdngVtRryGEoa6bdSL17aMnrvboNG1AB1hz9vDrQv+YLw2WtamrUsRTEo45rBrQP1Y1KpRDk6OBCwHDJKw3rZpzgB1Xx33yjufubipnHdV/kN+bK6zbbuqrJQTKV4ZAOEe49WG0onM0/4mfBmcfYjQ3nu4mQwFKZ1V1iP0FOB+9CRpXuABL//60AOq+nEyVDt+48U6P/9wTHTm2uX5ANX846cajKiyPwr+O6oluhNEgtrsx7rdxhvBgmrbdNF/ODDx6tKI2rTAVJuVnnoUW/CPTMTr97jFsEK3aNUGZrMLlZMs+x4ezeR5LHiQVcrXPcdNLQ4lZZvR69smX83WRlaFBrb4a45K6VuuYgnbQ7mKEE6yRYl9jxKtYeFfbfLpGAjS5EtW5v6ssvN7ki0teRn2uSasg5AitfHX+sirUhASRxwLWEbAg/zVuQc7A+KmIHsBmaZfseV008CJAvEJGMZKBXEPBxOTuZuZhU5zk6Y6JVFCZrFfaA7N8AH3bRGVtBMwymBZ0n3WkPb4k6AhjgB/3/2ZIqzF3kVi8MhmmjVoK1lEMRSEi8xRUsyUqJr38YRjd6h029KfjIo0Wd1Bxe5FDCyiwuohXUeotoB6k/3sOiwwOJaFOsdSDLRNlvqasbFW5df/2OTgxq75g8/uZ0nWvkRSGH8qT7ai4Ct2rmSRxxyG3dtaRLRpXPfhza/HTkzE7Mt5UEEwE2HuE7WhrSDgQgzVvwy3ePn8dZ6icBATXsJvXjnE0/G2RxYBCIBJBKTMhLGoKElkyZBhPLBVq//k1OI+4Q0pTPU45b1wzpHt8lecbWzhL1Bh5Dl79+ICr6TKZVKpDsTWsqgWOV8oFBxkQN+pCEfcHFu15WoYkSZNjyWxdzKN4xR+79KAcIuDqJVc5pOGb7ocCtbxnHgL6+3YvmkzUBX/A+YRCwOF0THdpJbO5TYrJ3CGye7K7E7HYxeD8QtF57oe/RU8sFOg//CyRDcVK7tGuj+PdVNF1HZYBDnr4sQhC9QjRNfCqwgLAMAO0XKkLw2l/3ntNn27VFQ89gA3UPOhjxrGoxGWve/fQUbnzARZbW6gaxLjQnbjP2BKqWBJ3ZH4mWKu5MeaQ0xcJv/djO9pE3efRiypwH9B24OXnrWYuoLitsCxeVW0JTnKa1GmSCuCBxqsiTJrGB8a+A2m2OuMLksYXJYlh9TYxw6eYh2dTxFwgK8s9vnKNoxs35uEPeWidRr8y04s4+/JwllAKoQ7hiDdnV2B7bPiR186FlRINM5G2+X/xE6LmxWZ2h1QGZVCBJc2v5aXayuG6qhfuXYH0uj86aXhVy8Vegfn8707ahAufFHJDBNOtRGR4MplF4KiW7m881jeL5Mlb5XGS+HNk/IdACO1+EE/PpowH402szBN33+SNjHKXjETJ1iT3lZugITvM2l+UdrxC3aVn2wx4gmfoRylgjrcgQJI1n9QLwxWsc342wvLxGj/bIPp03wCPJNdl2wx+yPBu4B0qjGpgS1iQaWR1xCg1NbvrzfPlfnbnCfIRLKGcTgpEkMXUcsCWWAAUMs2iE/D30VTnLQAGx0Tw4Gcul76LWLOVkz04xkvrWT+TCqTbuHnMHUZNSrfekDi2xq0dxcL1d1C/c1e+Gi+XBMMKU4TT/++2+MhMkRTpmTGF/EqOAkfujAYcDW98b4ldwx/aM+IVbvaCI/++KWpLVGaceJOG/mp8KfWZwbh3Szo5WMSRNMWAqtTHwc5U2yUj3ziRDaQG2GKB5yPyLOcqu1waXPOFktNlcbk7T8hVr/zPUP8aTeM6UkHz33XtAUe741zC3GaLZlB3a0n+bVdgWViPYBMIFkimRq8NPGmCXiCk/7w++PXJlyKgEcsinexWfQmo1Lmd9CA2qXXjEdd4sPqpKScEc+KtebQEOeFz2kSqOaTQAAEYRoTiK2D//M4qTrFYMQH+/0jUaRnwyTvANf3XZbSMTcKMm+n/2+enPBok+/ihcFIMc7NSbxbY04VnMwRczQLNPxZFeiSJmjLu0V94tf7jQpk5lainZ07T14BXM4vYStC2PY1PH8VHwiib9GyvjwOVyVKk3Ny/0eMGeYfkr1GqQz4Pkkq4sO+oOb9ANYNX6+/acXIa7hCINoE9hhiPq7uTqwreI6LDeFF/7odws0HNRmqAAe3qtJUeVxjqwB2swbDXRdJuWB4oeCBqQsLR3xbfMOBdXEsa8MEEVeXomzcQCoFT0vmX6tZVbfkrLZqlAFDT3ZOEd6oKNpvLEuHggwW6Kykoz2zIP4Sm85ham8YJeC2JZ3kEctcNVRJLZKyfDGmE9VacoA63QSv4PytOil7Blg9v8k7s/KsOMWfbDKYQjphlYpbcocYtaaEAAGF8QMYaGFIsLxwgoj+NyvTt5RajqPd/exgrX6xojRiaKr4eDXk4v6ecGI7Vp3zi6nKdT4MmbdIrFchyMMpfEpkTMHGLoUhDVRiF4yP+PwOPM5QucrkqPZpODI7RD02RKB0qvc6J14c6ijpYv+mwFPY9rv9lWw5KYn94mf8TPE1/xnX4JyOC6HAZ24Lsakh2VUhqAEXBGmwdgNLDTR46y2RYgQMGg+qFbqMw4i3b+r2eHdSsDkleSdqaq2sRo2+OWz+8OvV+IHGoXvEG/k3Xw92OYhG7KiJOmH42s4buCG321oOB9Wp0dk8JO7C1Ejt4b4Pq7tH+f+IruEjc4icTfBIxBWlsEaiJbQ2yEre+eQXtKwWDrTw6Pp6RYwMGm2kreItQphM6uefJZdzLZIecEnaYWMHRl8alJ5CyNzLPH0rVu/RbVdMsTD6h11gJotfmAstb++JMhvKaYVaQXqp4nbDCZnVGFBVaa6yatAxry8q/BCl16dzECmtz2myb3Z1odxb/lepaYfJugrRWb06jFniwjfJte7rdsC2W2ciHUo1j2Ei3+zIkmx7j9SjBe8bd7Hn6cvSHVuxMN66O1YEsePpTekrcdNt5LMwzRF+b+NSpJr1UtT9LjbZfkT7TJNN74Lc7oxgUAmp/Q3a3mdJhruH0t1s9csFpxxReko+8tWwDOwYqPS4ATUwZLTFDoJ9nPRTbyZxaEFZ84SUUTEdpm9sASgPZak8+9MZbVl92VqCaRScExH/5K1bqmnYoFFr8lRTcWw5mm7MWGKXcA/leDJ/sVcHa7NMqamNpBqXXnvJzuXabSsBnwxKfU0q6yanPCsY3ITU3aBjv6PNtuo1lKJKqkyXjOYG6K4+j2QATd77RM/Bg8z9cg/REUfMDt/Za8m7HnL0LT5TDXjQAdZzR/Sx/GXGrcFpMB2LpM2Oy2sF2QYXEYv6nTju1I1oLK5PHfwqxeVmBOyJyoxl5Ya02tb3X+rVIoYE+JMHxcvLzK83R7+lvfwhUFzIpIU70wVU7QvFJDVSvNNyzTJiXxZdz5BF+c17M9eqj6SEmDsahVLhBxf8Svysrhoj0mVijb3DPjhx6AtuLW8cXEOdawT/Vu22+eu/xtqdHlerBcWhTrVaUw7aZp7ut03JvddbMgU18quoCH8A34cFbDyJNuOd8MZXQpzL38LjvMkuRD/5GI7GV9z2pOgCDo7KGAPViIVV0NZ93SPbRekC42jxacLlpYYANd+2eFiLXnSnXzjiSphmpLNS0sCnXsQxLO7vBptDbMHaX+ZS269CR0WXmA++5lhQxAtWCFllUAAbnZz4VCedCY6wEiHAWB/6uS9wONzCyFC88LF1xKsYRNHev8B4vNZl9HZ9Q80l9CczzQjQnY+HAuQOyRsiXz01M+6nnBgEu7oxS3AAAANugHcsRG9+3OSpg82UTxSfxSMNUf3qGAvg3p/qD+SGAkIrNlEQV+BvZSU4Ul3h5Xg0PxEGzAhaL78N0XmfbyWJ4iOjIA+VDfQG2rp1zQVuICcQ2Cn3vHi2VW1T8xuTSHf5QPCjaRvDqvFFL22LPK45F9KjG2HenFIOYAAAiY0E2B6ITxupzJCGKxscsNjGtbWTRhsYKbY1fdU9catL4/I8ZmvzEz21sFoC7fxpsJMzfa7uCZKD7Yypbldt9Iw7kMEQqZH/pT3zmiJXsA5GPukHCdjo59cSlmXWpZ+UKERramU4ixDI9wH/KCK7R2BeXomF0EVOho/YfdjIvQ+E+cAglH8zzEOAABSh9f5dV7anIAXLaKpZI5nysmMHANGf5NNpHlSSXlKZoSZ4zk9zYvTffPcZmeXhx8Jpcdwei1i3KGSb89i39zpLbOGdQJFkh187VhYVjYWxM2t+Q0GaVUvbDinpXvb+3E5TzCXz6C7aL1s/iWRNPk0c+tsDNASFJ44FrA4AAAAWOS9TQdiMjdmllQAdrBTnhvFK9JzJ7ou2JzNSWH9G4fyiDMpzoqO7Brn4q75abxTZFB7jROr79HcJYB0Yl7V8WR7YARU3mqjYP/gBbIIT2iCcSd+I8MyxtxDYLnPA2DGKr0pJCBH4HK/tl1rwuTbZC2DcqLraGYgZJc6ZNUs9PKU69WaQ7xVMToidrUG+nJoCUmXfqVPtFVAAAAGAzSZ6eC7GLXnu2s84D6E5URi3OPcTGY7sTVZQE/keUmLOBMxeIQCFcJdrvfYThm2oJzpFnIyaYzUaUKJTNlCqeepeSQksdKR9QOHfAROfarnrYkxo+crExoiOxj0WNMN4lZCRaFksSqY7I5cJNqI10rwZl0ORl6NtzOS8zL97UNiSAAAABRjyRNiE8zHcfT8bgJc3qGB425bNHxSB8m0y5/ANU1id2rDoatvruOU8RlM7fyf7hJ6dK0S8eLTHyeDltMrS+EmLrRt65t3CkAzsEEY0PXqFZNkn8aIqSsCkOt/QRxs4kjuufigB61wHD4Sn03zoe2IMgcGgch3Dls2mao/Vq1zeU5+Nk1rBiIxYAvEgLgKExOPfOkkXNTZ+WL4a0UjAAdaE1VAO+WphsfgziOqqBLtLskqeD97RL+PfMb/FKjPsVhfIf17f+Fn2Ot+4zRMDGse0np97nUHTDy9tVHgrrewqnvQphi13Nyj8W56nDvONBQuG+Us0/aqxgaJnflR+TgwHBsKZQifERRVz48LbeTxlCuKMaPfvjTXbJihGQWysA0IpDETpx2VVlRuFT5Crs9gUsCQrU8R4sLhkG5CAAAAA=";

return { RANK_TILE, RANK_SPRITE };
};
__arte['banderas-extra'] = function (__require) {
const EXTRA_W = 80;
const EXTRA_H = 60;
const EXTRA_COLS = 16;
const EXTRA_INDEX = {"ad":0,"ag":1,"ai":2,"aq":3,"as":4,"aw":5,"ax":6,"bb":7,"bh":8,"bl":9,"bm":10,"bn":11,"bq":12,"bs":13,"cc":14,"ck":15,"cv":16,"cw":17,"cx":18,"dm":19,"fj":20,"fm":21,"fo":22,"gd":23,"gf":24,"gg":25,"gi":26,"gp":27,"gu":28,"hk":29,"im":30,"je":31,"jm":32,"ki":33,"km":34,"kn":35,"ky":36,"lc":37,"li":38,"lu":39,"mc":40,"mf":41,"mh":42,"mo":43,"mp":44,"mq":45,"ms":46,"mt":47,"mu":48,"mv":49,"nc":50,"nf":51,"nr":52,"nu":53,"pf":54,"pm":55,"pn":56,"pr":57,"ps":58,"pw":59,"re":60,"sb":61,"sc":62,"sg":63,"sh":64,"sm":65,"st":66,"sx":67,"tc":68,"tk":69,"tl":70,"to":71,"tt":72,"tv":73,"va":74,"vc":75,"vg":76,"vi":77,"vu":78,"wf":79,"ws":80,"yt":81,"es-an":82,"es-ar":83,"es-as":84,"es-ib":85,"es-cn":86,"es-cb":87,"es-cm":88,"es-cl":89,"es-ct":90,"es-vc":91,"es-ex":92,"es-ga":93,"es-md":94,"es-mc":95,"es-nc":96,"es-pv":97,"es-ri":98,"es-ce":99,"es-ml":100,"eus":101,"eus-bi":102,"eus-gi":103,"eus-zub":104,"his-rep2":105,"his-borg":106,"his-cast":107,"his-leon":108,"his-arag":109,"his-nav":110,"his-roma":111,"his-oto":112,"his-ahu":113,"his-pru":114,"his-urss":115,"his-yug":116,"gb-eng":117,"gb-sct":118,"gb-wls":119,"gb-nir":120,"reg-bre":121,"reg-cor":122,"reg-occ":123,"reg-sar":124,"reg-sic":125,"reg-bav":126,"reg-baq":127,"reg-fla":128,"reg-wal":129,"reg-que":130,"reg-cal":131,"reg-tex":132,"reg-kur":133,"reg-tib":134,"eu":135,"un":136};
const FLAG_CATALOG = [["es-an","Andalucía","es"],["es-ar","Aragón","es"],["es-as","Asturias","es"],["es-ib","Illes Balears","es"],["es-cn","Canarias","es"],["es-cb","Cantabria","es"],["es-cm","Castilla-La Mancha","es"],["es-cl","Castilla y León","es"],["es-ct","Cataluña","es"],["es-vc","Comunitat Valenciana","es"],["es-ex","Extremadura","es"],["es-ga","Galicia","es"],["es-md","Comunidad de Madrid","es"],["es-mc","Región de Murcia","es"],["es-nc","Navarra","es"],["es-pv","País Vasco (Euskadi)","es"],["es-ri","La Rioja","es"],["es-ce","Ceuta","es"],["es-ml","Melilla","es"],["eus","Euskal Herria (ikurriña)","eus"],["eus-bi","Bizkaia","eus"],["eus-gi","Gipuzkoa","eus"],["eus-zub","Zuberoa","eus"],["his-rep2","II República Española","his"],["his-borg","Cruz de Borgoña (Imperio español)","his"],["his-cast","Corona de Castilla","his"],["his-leon","Reino de León","his"],["his-arag","Corona de Aragón","his"],["his-nav","Reino de Navarra","his"],["his-roma","Imperio romano","his"],["his-oto","Imperio otomano","his"],["his-ahu","Austria-Hungría","his"],["his-pru","Reino de Prusia","his"],["his-urss","Unión Soviética","his"],["his-yug","Yugoslavia","his"],["gb-eng","Inglaterra","reg"],["gb-sct","Escocia","reg"],["gb-wls","Gales","reg"],["gb-nir","Irlanda del Norte","reg"],["reg-bre","Bretaña","reg"],["reg-cor","Córcega","reg"],["reg-occ","Occitania","reg"],["reg-sar","Cerdeña","reg"],["reg-sic","Sicilia","reg"],["reg-bav","Baviera","reg"],["reg-baq","Baviera (franjas)","reg"],["reg-fla","Flandes","reg"],["reg-wal","Valonia","reg"],["reg-que","Quebec","reg"],["reg-cal","California","reg"],["reg-tex","Texas","reg"],["reg-kur","Kurdistán","reg"],["reg-tib","Tíbet","reg"],["af","Afganistán","pais"],["ax","Åland","pais"],["al","Albania","pais"],["de","Alemania","pais"],["ad","Andorra","pais"],["ao","Angola","pais"],["ai","Anguila","pais"],["aq","Antártida","pais"],["ag","Antigua y Barbuda","pais"],["sa","Arabia Saudí","pais"],["dz","Argelia","pais"],["ar","Argentina","pais"],["am","Armenia","pais"],["aw","Aruba","pais"],["au","Australia","pais"],["at","Austria","pais"],["az","Azerbaiyán","pais"],["bs","Bahamas","pais"],["bd","Bangladés","pais"],["bb","Barbados","pais"],["bh","Baréin","pais"],["be","Bélgica","pais"],["bz","Belice","pais"],["bj","Benín","pais"],["bm","Bermudas","pais"],["by","Bielorrusia","pais"],["bo","Bolivia","pais"],["ba","Bosnia y Herzegovina","pais"],["bw","Botsuana","pais"],["br","Brasil","pais"],["bn","Brunéi","pais"],["bg","Bulgaria","pais"],["bf","Burkina Faso","pais"],["bi","Burundi","pais"],["bt","Bután","pais"],["cv","Cabo Verde","pais"],["kh","Camboya","pais"],["cm","Camerún","pais"],["ca","Canadá","pais"],["bq","Caribe neerlandés","pais"],["qa","Catar","pais"],["td","Chad","pais"],["cz","Chequia","pais"],["cl","Chile","pais"],["cn","China","pais"],["cy","Chipre","pais"],["co","Colombia","pais"],["km","Comoras","pais"],["cg","Congo","pais"],["kp","Corea del Norte","pais"],["kr","Corea del Sur","pais"],["ci","Costa de Marfil","pais"],["cr","Costa Rica","pais"],["hr","Croacia","pais"],["cu","Cuba","pais"],["cw","Curazao","pais"],["dk","Dinamarca","pais"],["dm","Dominica","pais"],["ec","Ecuador","pais"],["eg","Egipto","pais"],["sv","El Salvador","pais"],["ae","Emiratos Árabes Unidos","pais"],["er","Eritrea","pais"],["sk","Eslovaquia","pais"],["si","Eslovenia","pais"],["es","España","pais"],["us","Estados Unidos","pais"],["ee","Estonia","pais"],["sz","Esuatini","pais"],["et","Etiopía","pais"],["ph","Filipinas","pais"],["fi","Finlandia","pais"],["fj","Fiyi","pais"],["fr","Francia","pais"],["ga","Gabón","pais"],["gm","Gambia","pais"],["ge","Georgia","pais"],["gh","Ghana","pais"],["gi","Gibraltar","pais"],["gd","Granada","pais"],["gr","Grecia","pais"],["gl","Groenlandia","pais"],["gp","Guadalupe","pais"],["gu","Guam","pais"],["gt","Guatemala","pais"],["gf","Guayana Francesa","pais"],["gg","Guernesey","pais"],["gn","Guinea","pais"],["gq","Guinea Ecuatorial","pais"],["gw","Guinea-Bisáu","pais"],["gy","Guyana","pais"],["ht","Haití","pais"],["hn","Honduras","pais"],["hk","Hong Kong","pais"],["hu","Hungría","pais"],["in","India","pais"],["id","Indonesia","pais"],["iq","Irak","pais"],["ir","Irán","pais"],["ie","Irlanda","pais"],["im","Isla de Man","pais"],["cx","Isla de Navidad","pais"],["nf","Isla Norfolk","pais"],["is","Islandia","pais"],["ky","Islas Caimán","pais"],["cc","Islas Cocos","pais"],["ck","Islas Cook","pais"],["fo","Islas Feroe","pais"],["gs","Islas Georgia del Sur y Sandwich del Sur","pais"],["fk","Islas Malvinas","pais"],["mp","Islas Marianas del Norte","pais"],["mh","Islas Marshall","pais"],["pn","Islas Pitcairn","pais"],["sb","Islas Salomón","pais"],["tc","Islas Turcas y Caicos","pais"],["vg","Islas Vírgenes Británicas","pais"],["vi","Islas Vírgenes de EE. UU.","pais"],["il","Israel","pais"],["it","Italia","pais"],["jm","Jamaica","pais"],["jp","Japón","pais"],["je","Jersey","pais"],["jo","Jordania","pais"],["kz","Kazajistán","pais"],["ke","Kenia","pais"],["kg","Kirguistán","pais"],["ki","Kiribati","pais"],["xk","Kosovo","pais"],["kw","Kuwait","pais"],["la","Laos","pais"],["ls","Lesoto","pais"],["lv","Letonia","pais"],["lb","Líbano","pais"],["lr","Liberia","pais"],["ly","Libia","pais"],["li","Liechtenstein","pais"],["lt","Lituania","pais"],["lu","Luxemburgo","pais"],["mo","Macao","pais"],["mk","Macedonia del Norte","pais"],["mg","Madagascar","pais"],["my","Malasia","pais"],["mw","Malaui","pais"],["mv","Maldivas","pais"],["ml","Mali","pais"],["mt","Malta","pais"],["ma","Marruecos","pais"],["mq","Martinica","pais"],["mu","Mauricio","pais"],["mr","Mauritania","pais"],["yt","Mayotte","pais"],["mx","México","pais"],["fm","Micronesia","pais"],["md","Moldavia","pais"],["mc","Mónaco","pais"],["mn","Mongolia","pais"],["me","Montenegro","pais"],["ms","Montserrat","pais"],["mz","Mozambique","pais"],["mm","Myanmar (Birmania)","pais"],["na","Namibia","pais"],["nr","Nauru","pais"],["np","Nepal","pais"],["ni","Nicaragua","pais"],["ne","Níger","pais"],["ng","Nigeria","pais"],["nu","Niue","pais"],["no","Noruega","pais"],["nc","Nueva Caledonia","pais"],["nz","Nueva Zelanda","pais"],["om","Omán","pais"],["nl","Países Bajos","pais"],["pk","Pakistán","pais"],["pw","Palaos","pais"],["ps","Palestina","pais"],["pa","Panamá","pais"],["pg","Papúa Nueva Guinea","pais"],["py","Paraguay","pais"],["pe","Perú","pais"],["pf","Polinesia Francesa","pais"],["pl","Polonia","pais"],["pt","Portugal","pais"],["pr","Puerto Rico","pais"],["cd","R. D. del Congo","pais"],["gb","Reino Unido","pais"],["cf","República Centroafricana","pais"],["do","República Dominicana","pais"],["re","Reunión","pais"],["rw","Ruanda","pais"],["ro","Rumanía","pais"],["ru","Rusia","pais"],["eh","Sáhara Occidental","pais"],["ws","Samoa","pais"],["as","Samoa Americana","pais"],["bl","San Bartolomé","pais"],["kn","San Cristóbal y Nieves","pais"],["sm","San Marino","pais"],["mf","San Martín","pais"],["pm","San Pedro y Miquelón","pais"],["vc","San Vicente y las Granadinas","pais"],["sh","Santa Elena","pais"],["lc","Santa Lucía","pais"],["st","Santo Tomé y Príncipe","pais"],["sn","Senegal","pais"],["rs","Serbia","pais"],["sc","Seychelles","pais"],["sl","Sierra Leona","pais"],["sg","Singapur","pais"],["sx","Sint Maarten","pais"],["sy","Siria","pais"],["so","Somalia","pais"],["lk","Sri Lanka","pais"],["za","Sudáfrica","pais"],["sd","Sudán","pais"],["ss","Sudán del Sur","pais"],["se","Suecia","pais"],["ch","Suiza","pais"],["sr","Surinam","pais"],["th","Tailandia","pais"],["tw","Taiwán","pais"],["tz","Tanzania","pais"],["tj","Tayikistán","pais"],["tl","Timor Oriental","pais"],["tg","Togo","pais"],["tk","Tokelau","pais"],["to","Tonga","pais"],["tt","Trinidad y Tobago","pais"],["tn","Túnez","pais"],["tm","Turkmenistán","pais"],["tr","Turquía","pais"],["tv","Tuvalu","pais"],["ua","Ucrania","pais"],["ug","Uganda","pais"],["uy","Uruguay","pais"],["uz","Uzbekistán","pais"],["vu","Vanuatu","pais"],["va","Vaticano","pais"],["ve","Venezuela","pais"],["vn","Vietnam","pais"],["wf","Wallis y Futuna","pais"],["ye","Yemen","pais"],["dj","Yibuti","pais"],["zm","Zambia","pais"],["zw","Zimbabue","pais"],["eu","Unión Europea","org"],["un","Naciones Unidas","org"]];
const EXTRA_SPRITE = "data:image/webp;base64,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";

return { EXTRA_W, EXTRA_H, EXTRA_COLS, EXTRA_INDEX, FLAG_CATALOG, EXTRA_SPRITE };
};
__arte['banderas'] = function (__require) {
const FLAG_W = 48;
const FLAG_H = 36;
const FLAG_COLS = 16;
const FLAG_INDEX = {"ae":0,"af":1,"al":2,"am":3,"ao":4,"ar":5,"at":6,"au":7,"az":8,"ba":9,"bd":10,"be":11,"bf":12,"bg":13,"bi":14,"bj":15,"bo":16,"br":17,"bt":18,"bw":19,"by":20,"bz":21,"ca":22,"cd":23,"cf":24,"cg":25,"ch":26,"ci":27,"cl":28,"cm":29,"cn":30,"co":31,"cr":32,"cu":33,"cy":34,"cz":35,"de":36,"dj":37,"dk":38,"do":39,"dz":40,"ec":41,"ee":42,"eg":43,"eh":44,"er":45,"es":46,"et":47,"fi":48,"fk":49,"fr":50,"ga":51,"gb":52,"ge":53,"gh":54,"gl":55,"gm":56,"gn":57,"gq":58,"gr":59,"gs":60,"gt":61,"gw":62,"gy":63,"hn":64,"hr":65,"ht":66,"hu":67,"id":68,"ie":69,"il":70,"in":71,"iq":72,"ir":73,"is":74,"it":75,"jo":76,"jp":77,"ke":78,"kg":79,"kh":80,"kp":81,"kr":82,"kw":83,"kz":84,"la":85,"lb":86,"lk":87,"lr":88,"ls":89,"lt":90,"lv":91,"ly":92,"ma":93,"md":94,"me":95,"mg":96,"mk":97,"ml":98,"mm":99,"mn":100,"mr":101,"mw":102,"mx":103,"my":104,"mz":105,"na":106,"ne":107,"ng":108,"ni":109,"nl":110,"no":111,"np":112,"nz":113,"om":114,"pa":115,"pe":116,"pg":117,"ph":118,"pk":119,"pl":120,"pt":121,"py":122,"qa":123,"ro":124,"rs":125,"ru":126,"rw":127,"sa":128,"sd":129,"se":130,"si":131,"sk":132,"sl":133,"sn":134,"so":135,"sr":136,"ss":137,"sv":138,"sy":139,"sz":140,"td":141,"tg":142,"th":143,"tj":144,"tm":145,"tn":146,"tr":147,"tw":148,"tz":149,"ua":150,"ug":151,"us":152,"uy":153,"uz":154,"ve":155,"vn":156,"xk":157,"ye":158,"za":159,"zm":160,"zw":161};
const FLAG_SPRITE = "data:image/webp;base64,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";

return { FLAG_W, FLAG_H, FLAG_COLS, FLAG_INDEX, FLAG_SPRITE };
};
})();
