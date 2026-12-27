// Lo mínimo para pintar con la tarjeta gráfica (WebGL 2): el mapa con sus
// colores en una pasada y todos los dibujos en otra, de una sola vez.
const MAPA_V = `#version 300 es
in vec2 e; uniform vec4 uCaja; uniform vec2 uPant; out vec2 uv;
void main(){ uv = e; vec2 p = uCaja.xy + e * uCaja.zw; gl_Position = vec4(p / uPant * vec2(2., -2.) + vec2(-1., 1.), 0., 1.); }`;
const MAPA_F = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D uTerr, uTinte; uniform vec2 uTT, uTF; uniform vec2 uEsc; uniform float uT; uniform float uAgua;
// Cuadritos de borde limpio, sin que tiemblen al mover el mapa
vec2 limpio(vec2 p, vec2 tam, float esc){ vec2 q = p * tam + .5; vec2 i = floor(q); vec2 f = fract(q); f = clamp((f - .5) * max(1., esc) + .5, 0., 1.); return (i + f - .5) / tam; }
void main(){
  vec4 t = texture(uTerr, limpio(uv, uTT, uEsc.x * .55));
  vec3 c = t.rgb;
  float mar = 1. - smoothstep(.8, .97, t.a);
  if (uAgua > 0. && mar > .01) {
    vec2 p = floor(uv * uTT * .5) * 2.;
    float a = sin(p.x * .11 + sin(p.y * .17 + uT * .55) * 1.7 + uT * .6) * sin(p.y * .23 - p.x * .05 - uT * .42);
    float b = sin(p.x * .37 - uT * 1.1 + p.y * .21) * sin(p.y * .61 + uT * .7);
    c += mar * (vec3(.05, .09, .10) * smoothstep(.55, 1., a) + vec3(.03, .05, .055) * smoothstep(.8, 1., b) * step(.2, a));
  }
  vec4 k = texture(uTinte, limpio(uv, uTF, uEsc.y));
  c = c * (1. - k.a) + k.rgb;
  // El borde del mundo se funde con el fondo
  vec2 q = min(uv, 1. - uv) * uTT / 70.;
  float b = smoothstep(0., 1., min(q.x, q.y));
  o = vec4(mix(vec3(.027, .055, .105), c, b), 1.);
}`;
const DIB_V = `#version 300 es
in vec2 e; in vec4 iPos; in vec4 iUv; in vec4 iAn; in vec4 iCol; in float iLuz;
uniform vec2 uPant; out vec2 uv; out vec4 col; out float luz;
void main(){
  vec2 l = (e - iAn.xy) * iPos.zw; float s = sin(iAn.z), c = cos(iAn.z);
  vec2 p = iPos.xy + vec2(l.x * c - l.y * s, l.x * s + l.y * c);
  uv = mix(iUv.xy, iUv.zw, e); col = iCol; luz = iLuz;
  gl_Position = vec4(p / uPant * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;
const DIB_F = `#version 300 es
precision mediump float;
in vec2 uv; in vec4 col; in float luz; out vec4 o; uniform sampler2D uAtlas;
void main(){ vec4 t = texture(uAtlas, uv); vec3 c = mix(t.rgb * col.rgb, vec3(t.a), luz); o = vec4(c, t.a) * col.a; }`;

export const CAMPOS = 17; // números por dibujo
const TOPE = 6000;

function programa(gl, v, f, attrs) {
  const p = gl.createProgram();
  for (const [tipo, txt] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, txt);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'no se puede dibujar');
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const n = gl.getActiveUniform(p, i).name;
    u[n] = gl.getUniformLocation(p, n);
  }
  return { p, u };
}

export class Pintor {
  constructor(lienzo) {
    const gl = lienzo.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('sin-webgl');
    this.gl = gl;
    this.lienzo = lienzo;
    this.d = new Float32Array(TOPE * CAMPOS);
    this.n = 0;
    this.monta();
  }

  monta() {
    const { gl } = this;
    this.mapa = programa(gl, MAPA_V, MAPA_F, ['e']);
    this.dib = programa(gl, DIB_V, DIB_F, ['e', 'iPos', 'iUv', 'iAn', 'iCol', 'iLuz']);
    this.esquinas = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.esquinas);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    this.vMapa = gl.createVertexArray();
    gl.bindVertexArray(this.vMapa);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.vDib = gl.createVertexArray();
    gl.bindVertexArray(this.vDib);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.datos = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.datos);
    gl.bufferData(gl.ARRAY_BUFFER, this.d.byteLength, gl.DYNAMIC_DRAW);
    let o = 0;
    [4, 4, 4, 4, 1].forEach((n, i) => {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, n, gl.FLOAT, false, CAMPOS * 4, o);
      gl.vertexAttribDivisor(i + 1, 1);
      o += n * 4;
    });
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.tex = {};
  }

  /** Sube una imagen. `suave`: con copias reducidas, para verla de lejos sin ruido. */
  imagen(nombre, fuente, { premultiplica = true, suave = true } = {}) {
    const { gl } = this;
    const t = (this.tex[nombre] = gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiplica);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fuente);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (suave) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, suave ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /** La capa de colores, entera la primera vez y luego por trozos. */
  tinte(bytes, w, h) {
    const { gl } = this;
    this.tw = w;
    const t = (this.tex.tinte = gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }

  subeTinte(tierra) {
    if (!tierra.hay) return;
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.tex.tinte);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, this.tw);
    tierra.sube((x, y, w, h) => {
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, tierra.bytes);
    });
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
  }

  /** Apunta un dibujo `s` del atlas: dónde pisa, ancho (y alto), giro, opacidad, tinte y brillo. */
  pon(s, x, y, w, h, giro = 0, a = 1, luz = 0, r = 1, g = 1, b = 1) {
    if (this.n >= TOPE) return;
    const { d } = this;
    let i = this.n++ * CAMPOS;
    d[i++] = x;
    d[i++] = y;
    d[i++] = w;
    d[i++] = h;
    d[i++] = s.u0;
    d[i++] = s.v0;
    d[i++] = s.u1;
    d[i++] = s.v1;
    d[i++] = s.ax;
    d[i++] = s.ay;
    d[i++] = giro;
    d[i++] = 0;
    d[i++] = r;
    d[i++] = g;
    d[i++] = b;
    d[i++] = a;
    d[i] = luz;
  }

  /** Pinta el mapa en `caja` (x, y, ancho, alto, en píxeles de página) y encima todo lo apuntado. */
  pinta({ w, h, caja, tt, tf, dpr, seg, agua }) {
    const { gl } = this;
    gl.viewport(0, 0, this.lienzo.width, this.lienzo.height);
    gl.disable(gl.BLEND);
    gl.clearColor(0.027, 0.055, 0.105, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const M = this.mapa;
    gl.useProgram(M.p);
    gl.bindVertexArray(this.vMapa);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.terreno);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.tinte);
    gl.uniform1i(M.u.uTerr, 0);
    gl.uniform1i(M.u.uTinte, 1);
    gl.uniform2f(M.u.uPant, w, h);
    gl.uniform4f(M.u.uCaja, ...caja);
    gl.uniform2f(M.u.uTT, ...tt);
    gl.uniform2f(M.u.uTF, ...tf);
    gl.uniform2f(M.u.uEsc, (caja[2] * dpr) / tt[0], (caja[2] * dpr) / tf[0]);
    gl.uniform1f(M.u.uT, seg);
    gl.uniform1f(M.u.uAgua, agua ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.activeTexture(gl.TEXTURE0);
    if (this.n) {
      gl.enable(gl.BLEND);
      gl.useProgram(this.dib.p);
      gl.bindVertexArray(this.vDib);
      gl.bindTexture(gl.TEXTURE_2D, this.tex.atlas);
      gl.uniform1i(this.dib.u.uAtlas, 0);
      gl.uniform2f(this.dib.u.uPant, w, h);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.datos);
      // (memoria nueva cada vez: así no hay que esperar a que acabe el fotograma anterior)
      gl.bufferData(gl.ARRAY_BUFFER, this.d.byteLength, gl.DYNAMIC_DRAW);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.d, 0, this.n * CAMPOS);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n);
    }
    gl.bindVertexArray(null);
    this.n = 0;
  }
}
