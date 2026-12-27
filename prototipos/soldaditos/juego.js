// Une las piezas: el motor (reglas), la vista (mapa) y los paneles. Los paneles
// son los de Trinchera; la novedad es tocar algo del mapa y que salga, ahí
// abajo, lo que puedes hacer con ello.
import { Sound, SFX } from '../../src/sonido.js';
import { montaArte } from './arte.js';
import { EDIFICIOS, H, Motor, PAISES, R, TPS, TROPAS, W } from './motor.js';
import { FH, FW } from './tierra.js';
import { Vista } from './vista.js';

const $ = (id) => document.getElementById(id);
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
const MS = 1000 / TPS;
const num = (n) => (n >= 10000 ? `${(n / 1000).toFixed(1).replace('.', ',')}k` : String(Math.floor(n)));
const pct = (v) => (v < 9.95 ? v.toFixed(1).replace('.', ',') : Math.round(v)) + ' %';
const reloj = (t) => `${Math.floor(t / TPS / 60)}:${String(Math.floor(t / TPS) % 60).padStart(2, '0')}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const icono = (n) => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
const DE = { ciudad: 'la ciudad', fabrica: 'la fábrica', puerto: 'el puerto', puesto: 'el puesto', tanque: 'el tanque', ayto: 'el ayuntamiento' };
const CORTO = { ciudad: 'Ciudad', fabrica: 'Fábrica', puerto: 'Puerto', puesto: 'Puesto' };
const GENTE = ['soldado', 'defensor', 'tanque'];
const PLURAL = { soldado: 'soldaditos', defensor: 'guardias', tanque: 'tanques' };
const QUE = {
  ciudad: 'Da espacio y crea soldaditos y guardias',
  fabrica: 'Da trabajo, y el trabajo da oro. También crea tanques',
  puerto: 'Da trabajo. Va en la orilla del mar',
  puesto: 'Desde aquí tus guardias protegen la zona',
  soldado: 'Abre camino y trabaja',
  defensor: 'Aguanta mucho y defiende',
  tanque: 'Abre mucho hueco en la tierra enemiga',
  ayto: 'Tu capital',
};
const GRUPOS = [['Construir', '#f2b33d', ['ciudad', 'fabrica', 'puerto', 'puesto']]];

/** Dibujo de un edificio, de la imagen del juego. */
function ed(tipo, nivel = 1, l = 0) {
  const tam = l ? `--l:${l}px;` : '';
  if (tipo === 'ayto') return `<i class="ed torre" style="${tam}--cx:${nivel - 1};--cy:0"></i>`;
  if (TROPAS[tipo]) return `<i class="tropita" style="background-image:url(${gentita[tipo]})"></i>`;
  const k = { ciudad: 0, puerto: 1, fabrica: 2, puesto: 3 }[tipo] + 6 * (nivel - 1);
  return `<i class="ed" style="${tam}--cx:${k % 12};--cy:${2 + Math.floor(k / 12)}"></i>`;
}
const bandera = (id) => `<i class="bandera" style="--b:${id - 1}"></i>`;

/** Pone `html` en `el` cambiando solo lo que haga falta (así no se pierde un toque a medias). */
function pinta(el, html) {
  if (el._html === html) return;
  el._html = html;
  const t = document.createElement('template');
  t.innerHTML = html;
  igual(el, t.content);
}
function igual(a, b) {
  const x = [...a.childNodes];
  const y = [...b.childNodes];
  for (let i = 0; i < y.length; i++) {
    const p = x[i];
    const q = y[i];
    if (!p) a.append(q);
    else if (p.nodeType !== q.nodeType || p.nodeName !== q.nodeName || (p.dataset?.k || '') !== (q.dataset?.k || '')) p.replaceWith(q);
    else if (p.nodeType === 3) {
      if (p.data !== q.data) p.data = q.data;
    } else {
      for (const at of [...p.attributes]) if (!q.hasAttribute(at.name)) p.removeAttribute(at.name);
      for (const at of q.attributes) if (p.getAttribute(at.name) !== at.value) p.setAttribute(at.name, at.value);
      igual(p, q);
    }
  }
  for (let i = y.length; i < x.length; i++) x[i].remove();
}
const texto = (el, v) => {
  if (el._v !== v) el.textContent = el._v = v;
};

// ------------------------------------------------------------ ajustes que se recuerdan

const guardado = (() => {
  try {
    return JSON.parse(localStorage.getItem('soldaditos') || '{}');
  } catch {
    return {};
  }
})();
const recuerda = (o) => {
  Object.assign(guardado, o);
  try {
    localStorage.setItem('soldaditos', JSON.stringify(guardado));
  } catch {
    /* sin permiso para guardar: no pasa nada */
  }
};

// ------------------------------------------------------------ sonido (el del juego)

SFX.espadas = (s, t, v) => {
  const f = 2300 + Math.random() * 1100;
  s._tone(t, 'triangle', f, f * 0.93, 0.07, 0.05 * v, { reverb: 0.2 });
  s._noiseBurst(t, 'highpass', 4200, 3600, 0.03, 0.06 * v);
};
SFX.pica = (s, t, v) => {
  s._noiseBurst(t, 'bandpass', 900 + Math.random() * 500, 500, 0.05, 0.12 * v, { q: 1.4 });
};
const son = new Sound();
son.setOptions({ music: guardado.musica !== false, sfx: guardado.sonido !== false, musicVol: 0.4, sfxVol: 0.8 });
const suena = (n, v = 1, gap = 60, at = null) => son.play(n, v, gap, at);
/** Un ruido del mapa: más bajo y hacia un lado según dónde caiga en la pantalla. */
function suenaEn(n, x, y, v = 1, gap = 90) {
  const [sx, sy] = vista.aPantalla(x, y);
  const dx = (sx - vista.w / 2) / (vista.w / 2);
  const dy = (sy - vista.h / 2) / (vista.h / 2);
  const d = Math.max(Math.abs(dx), Math.abs(dy));
  if (d > 1.35) return;
  suena(n, v * lim(vista.cam.z / 15, 0.3, 1) * (d > 1 ? 0.5 : 1), gap, { pan: lim(dx, -1, 1) * 0.7, far: lim(d - 0.4, 0, 1) });
}

// ------------------------------------------------------------ estado

let m = null; // el motor
let vista = null;
let yo = null;
let arte = null;
let gentita = {}; // el dibujo de cada tropa, para los botones
let edificiosImg;
let terreno;
let fina;
let genera = null; // el turno que se está calculando a trozos
let listo = false; // …ya está, a falta de que le toque salir
let jugando = false;
let enPausa = false;
let ficha = null; // lo que has tocado
let coloca = ''; // edificio que estás colocando
let sitioBueno = -1;
let consejo = null;
let consejoDesde = 0;
let consejoNo = 0; // hasta cuándo no sale ninguno
let cuenta = null; // para el final
let pedidas = 0; // tropas creadas de una en una (para enseñar a mantener pulsado)
let ultimoFin = null;
const nombres = [];

/** Una orden tuya: primero se termina el turno a medias, para no pisarlo. */
function orden(fn) {
  if (genera) {
    while (!genera.next().done);
    genera = null;
    listo = true;
  }
  return fn();
}
/** Da la orden y, si no se puede, dice por qué. */
function manda(fn, bien = 'click') {
  const no = orden(fn);
  if (no) {
    avisa(no, 'mal', 'error');
    return false;
  }
  if (bien) suena(bien);
  refresca(true);
  return true;
}

// ------------------------------------------------------------ avisos

function avisa(txt, clase = '', sonido = '') {
  const c = $('avisos');
  for (const a of c.children) if (a._txt === txt && !a.classList.contains('va')) return;
  while (c.querySelectorAll('.aviso:not(.va):not(.oferta)').length >= (chica() ? 2 : 3)) quitaAviso(c.querySelector('.aviso:not(.va):not(.oferta)'), true);
  const d = document.createElement('div');
  d.className = `aviso ${clase}`;
  d.textContent = d._txt = txt;
  c.append(d);
  setTimeout(() => quitaAviso(d), 4200);
  if (sonido) suena(sonido);
}
function quitaAviso(d, ya) {
  if (!d?.isConnected) return;
  if (ya) return d.remove();
  d.classList.add('va');
  setTimeout(() => d.remove(), 320);
  return undefined;
}
let ofertaEl = null;
function repasaOferta() {
  const o = m.fin ? null : m.oferta;
  if (!o) {
    quitaAviso(ofertaEl);
    ofertaEl = null;
    return;
  }
  if (ofertaEl?._de === o.de) return;
  quitaAviso(ofertaEl, true);
  const q = m.paises[o.de];
  const d = document.createElement('div');
  d.className = 'aviso oferta bien';
  d._de = o.de;
  d.innerHTML = `${bandera(o.de)}<span style="flex:1 0 calc(100% - 40px)">${esc(q.nombre)} te propone una tregua de ${R.tregua} s</span><button type="button" class="oro">Aceptar</button><button type="button" class="linea">No, gracias</button>`;
  const [si, no] = d.querySelectorAll('button');
  si.onclick = () => manda(() => m.propone(yo, q), '');
  no.onclick = () => {
    orden(() => (m.oferta = null));
    suena('click');
    repasaOferta();
  };
  $('avisos').append(d);
  ofertaEl = d;
  if (chica() && !$('c-lista').hidden) $('c-cab').click();
  suena('tregua');
}

// ------------------------------------------------------------ lo que cuenta el motor

function cuentaSucesos() {
  const el = (id) => m.paises[id]?.nombre || '';
  for (const s of m.sucesos) {
    const mio = s.id === yo.id;
    switch (s.tipo) {
      case 'golpe':
        suenaEn('pica', s.u.x, s.u.y, 0.35, 90);
        break;
      case 'choque':
        suenaEn('espadas', s.x, s.y, 0.6, 110);
        break;
      case 'disparo':
        suenaEn('cannon', s.x, s.y, 0.6, 260);
        break;
      case 'casilla':
        if (mio) cuenta.ganadas++;
        break;
      case 'muere':
        if (mio) cuenta.caidos++;
        break;
      case 'casita':
        if (mio) suenaEn('built', m.x(s.t), m.y(s.t), 0.22, 700);
        break;
      case 'obra':
        if (mio) {
          suena('build');
          cuenta.edificios++;
        }
        break;
      case 'lista':
        if (!mio) break;
        suenaEn('built', m.x(s.t), m.y(s.t), 0.8, 200);
        if (s.que === 'ayto' && !s.nuevo) {
          const antes = R.frentes[s.nivel - 2];
          avisa(`Ayuntamiento a nivel ${s.nivel}${R.frentes[s.nivel - 1] > antes ? `: ya puedes abrir ${R.frentes[s.nivel - 1]} frentes` : s.nivel === 2 ? ': ya puedes hacer tanques' : ''}`, 'bien', 'chime');
        } else if (!s.nuevo) avisa(`${EDIFICIOS[s.que].nombre} a nivel ${s.nivel}`, 'bien');
        break;
      case 'captura':
        if (mio && s.que !== 'casa') {
          avisa(`Has tomado ${DE[s.que]} de ${el(s.antes)}`, 'bien', 'capture');
          cuenta.tomados++;
        } else if (s.antes === yo.id && s.que !== 'casa') avisa(`${el(s.id)} te ha quitado ${DE[s.que]}`, 'mal', 'retirada');
        break;
      case 'cae':
        if (mio) {
          avisa(`¡Has tomado el ayuntamiento de ${el(s.antes)}! +${s.botin} de oro`, 'bien', 'conquer');
          cuenta.capitales++;
        } else if (s.antes === yo.id) avisa(`${el(s.id)} ha tomado tu ayuntamiento. Puedes fundar otro`, 'mal', 'defeat');
        else avisa(`${el(s.id)} ha tomado el ayuntamiento de ${el(s.antes)}`);
        break;
      case 'rinde':
        avisa(s.por ? `${el(s.id)} se rinde: su tierra pasa a ${s.por === yo.id ? 'ti' : el(s.por)}` : `${el(s.id)} ha desaparecido`, s.por === yo.id ? 'bien' : '', s.por === yo.id ? 'conquer' : '');
        break;
      case 'alarma':
        if (mio) avisa(`${el(s.de)} te ataca`, 'mal', 'alert');
        break;
      case 'hecho':
        if (mio) avisa(s.contra ? `Ya no queda nada de ${el(s.contra)} ahí` : 'No queda tierra libre ahí', 'bien');
        break;
      case 'sinpaso':
        if (mio) avisa(s.contra ? `Ya no hay paso hacia ${el(s.contra)}` : 'Ya no hay paso hacia la tierra libre');
        break;
      case 'tregua':
        if (s.a === yo.id || s.b === yo.id) avisa(`Tregua con ${el(s.a === yo.id ? s.b : s.a)} durante ${R.tregua} s`, 'bien', 'tregua');
        break;
      case 'bandera':
        if (mio) suena(s.contra ? 'ataque' : 'expandir');
        break;
      case 'nace':
        if (!mio) break;
        cuenta.creados++;
        if (s.u.tipo === 'soldado') suenaEn('built', s.u.x, s.u.y, 0.2, 500);
        else suenaEn('built', s.u.x, s.u.y, 0.7, 150);
        break;
      case 'fin':
        acaba();
        break;
      default:
    }
  }
  m.sucesos.length = 0;
}

// ------------------------------------------------------------ paneles

function montaObras() {
  const tropas = GENTE.map((t, i) => `<button type="button" class="gente" data-que="${t}" title="${QUE[t]} (tecla ${i + 1})">${ed(t)}<span class="g-nom">${TROPAS[t].nombre}</span><span class="g-pide"><b class="g-oro">${icono('oro')}${TROPAS[t].oro}</b><b class="g-esp">${'<i></i>'.repeat(TROPAS[t].espacio)}</b></span><em class="g-hay">0</em><em class="g-cola"></em><u class="lleno"></u></button>`).join('');
  $('tropas').innerHTML = `<h3>Crear tropas</h3><div>${tropas}</div>`;
  for (const b of $('tropas').querySelectorAll('.gente')) montaGente(b);
  const cartas = GRUPOS.map(([n, c, l]) => `<div class="grupo" style="--g:${c}"><h3>${n}</h3><div>${l.map((t) => `<button type="button" class="obra" data-que="${t}" aria-label="${EDIFICIOS[t]?.nombre || TROPAS[t].nombre}">${ed(t)}<span>${CORTO[t]}</span><b></b><u class="lleno"></u></button>`).join('')}</div></div>`).join('');
  $('obras').innerHTML = cartas;
  for (const b of $('obras').querySelectorAll('.obra')) b.onclick = () => eligeObra(b.dataset.que);
}

/** Un toque crea una; si lo mantienes, siguen saliendo pedidos. */
function montaGente(b) {
  const que = b.dataset.que;
  let espera = 0;
  let seguidas = 0;
  const para = () => {
    clearTimeout(espera);
    espera = 0;
  };
  const otra = () => {
    seguidas++;
    if (!pideTropa(que, seguidas > 1)) return para();
    espera = setTimeout(otra, seguidas < 6 ? 150 : 80);
    return undefined;
  };
  b.addEventListener('pointerdown', (ev) => {
    if (ev.button > 0) return;
    para();
    seguidas = 0;
    espera = setTimeout(otra, 380);
  });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) b.addEventListener(t, para);
  b.addEventListener('contextmenu', (ev) => ev.preventDefault());
  b.onclick = () => {
    para();
    // (si ya han salido al mantener pulsado, soltar no crea otra)
    if (!seguidas) pideTropa(que);
    seguidas = 0;
  };
}
function pideTropa(que, callado) {
  if (!jugando || enPausa || m.fin) return false;
  const no = orden(() => m.recluta(yo, que));
  if (no) {
    if (!callado) avisa(no, 'mal', 'error');
    if (m.cabe(yo, que) < 1) late($('d-tropas'));
    return false;
  }
  suena('click');
  late($('tropas').querySelector(`[data-que="${que}"]`));
  if (!guardado.sabeMantener && ++pedidas === 3) {
    avisa('Mantén pulsado para crear muchos seguidos');
    recuerda({ sabeMantener: true });
  }
  refresca(true);
  return true;
}
function late(el) {
  el.classList.remove('late');
  void el.offsetWidth;
  el.classList.add('late');
}

function pintaGente() {
  const hay = { soldado: yo.soldados, defensor: yo.defensores, tanque: yo.tanques };
  for (const b of $('tropas').querySelectorAll('.gente')) {
    const t = b.dataset.que;
    const T = TROPAS[t];
    const no = m.bloqueo(yo, t);
    const { n, va } = m.pedidos(yo, t);
    const lleno = m.cabe(yo, t) < 1;
    const caro = yo.oro < T.oro;
    b.classList.toggle('no', !!no);
    b.classList.toggle('caro', !no && caro);
    b.classList.toggle('llena', !no && lleno);
    b.style.setProperty('--f', n ? va.toFixed(2) : '0');
    texto(b.querySelector('.g-hay'), num(hay[t]));
    texto(b.querySelector('.g-cola'), n ? `+${n}` : '');
    b.setAttribute('aria-label', `Crear ${T.nombre.toLowerCase()}: ${T.oro} de oro, ocupa ${T.espacio}. Tienes ${hay[t]}${n ? `, ${n} en camino` : ''}${no ? `. ${no}` : ''}`);
    const nom = no ? (t === 'tanque' && m.nivelAyto(yo) < 2 ? 'Ayto. nivel 2' : t === 'tanque' ? 'Haz una fábrica' : 'Sin ciudad') : T.nombre;
    texto(b.querySelector('.g-nom'), nom);
  }
}

function pintaObras() {
  for (const b of $('obras').querySelectorAll('.obra')) {
    const t = b.dataset.que;
    const no = m.bloqueo(yo, t);
    const oro = m.precio(yo, t);
    const caro = !no && yo.oro < oro;
    b.classList.toggle('no', !!no);
    b.classList.toggle('caro', caro);
    b.classList.toggle('puesta', coloca === t);
    b.style.setProperty('--f', caro ? (yo.oro / oro).toFixed(2) : '0');
    const c = b.querySelector('b');
    const v = no ? 'Cerrado' : num(oro);
    if (c._v !== v) {
      c._v = v;
      c.innerHTML = no ? icono('candado') + v : v;
    }
  }
}

function pintaBarra() {
  const usado = m.usado(yo);
  texto($('v-tropas'), num(usado));
  $('d-tropas').classList.toggle('justo', usado >= yo.cupo);
  texto($('v-cupo'), num(yo.cupo));
  const total = Math.max(1, yo.soldados);
  $('r-luchan').style.width = `${(100 * yo.luchan) / total}%`;
  $('r-trabajan').style.width = `${(100 * yo.trabajan) / total}%`;
  texto($('v-oro'), num(yo.oro));
  texto($('v-ritmo'), `+${yo.ganaba < 10 ? yo.ganaba.toFixed(1).replace('.', ',') : Math.round(yo.ganaba)}/s`);
  texto($('v-tierra'), pct((100 * yo.casillas) / m.tierraTotal));
  texto($('reloj'), reloj(m.turno));
  texto($('f-luchan'), `Luchan ${yo.frente}`);
  texto($('f-trabajan'), `Trabajan ${yo.trabajan}`);
  const paro = yo.enCasa - yo.trabajan;
  texto($('f-paro'), paro > 2 ? `Sin trabajo ${paro}` : '');
}

function pintaClasif() {
  const vivos = m.paises.slice(1).sort((a, b) => b.vivo - a.vivo || b.casillas - a.casillas);
  const puesto = vivos.indexOf(yo) + 1;
  texto($('c-puesto'), `${puesto}.º`);
  if ($('c-lista').hidden) return;
  pinta($('c-lista'), vivos.map((p, i) => `<li class="${p === yo ? 'yo' : ''}${p.vivo ? '' : ' fuera'}"><span>${i + 1}</span>${bandera(p.id)}<span>${esc(p.nombre)}</span><em title="Tropas">${p.vivo ? p.soldados + p.defensores + p.tanques : ''}</em><b>${p.vivo ? pct((100 * p.casillas) / m.tierraTotal) : 'Cayó'}</b></li>`).join(''));
}

function pintaAyto() {
  const e = yo.ayto;
  const nivel = e?.nivel || 1;
  const puedo = e ? !m.puedeMejorar(yo, e) : yo.oro >= m.precio(yo, 'ayto');
  pinta($('a-dibujo').parentElement, `<i class="ed torre" id="a-dibujo" style="--cx:${nivel - 1};--cy:0;${e ? '' : 'filter:grayscale(1)'}"></i><b id="a-nivel">${e ? nivel : '–'}</b>`);
  $('ayto').classList.toggle('puede', puedo && !e?.obra);
  let tit;
  let sub;
  let lleno = 0;
  if (!e) {
    const oro = m.precio(yo, 'ayto');
    tit = 'Fundar otro ayuntamiento';
    sub = yo.oro >= oro ? `Cuesta ${oro} de oro` : `Faltan ${Math.ceil(oro - yo.oro)} de oro`;
    lleno = yo.oro / oro;
  } else if (e.obra) {
    tit = `Subiendo a nivel ${nivel + 1}`;
    sub = `Quedan ${Math.ceil(e.obra)} s`;
    lleno = 1 - e.obra / e.obraTotal;
  } else {
    const oro = m.precioMejora(e);
    tit = oro ? `Mejorar a nivel ${nivel + 1}` : 'Ayuntamiento al máximo';
    sub = !oro ? `Nivel ${nivel}` : yo.oro >= oro ? `Cuesta ${oro} de oro` : `Faltan ${Math.ceil(oro - yo.oro)} de oro`;
    lleno = oro ? yo.oro / oro : 1;
  }
  texto($('a-tit'), tit);
  texto($('a-sub'), sub);
  $('ayto').setAttribute('aria-label', `${tit}. ${sub}`);
  $('a-lleno').style.width = `${lim(lleno, 0, 1) * 100}%`;
}

function pintaConsejo(ahora) {
  const c = ahora < consejoNo || ficha || coloca || m.oferta || m.fin ? null : m.consejo(yo);
  // Que no baile: el que está se queda un momento
  if (consejo && c?.clave !== consejo.clave && ahora - consejoDesde < 2600 && c) return;
  if (!c) {
    consejo = null;
    $('consejo').hidden = true;
    return;
  }
  if (consejo?.clave !== c.clave) {
    consejoDesde = ahora;
    $('consejo').hidden = true;
    void $('consejo').offsetWidth;
  }
  consejo = c;
  texto($('k-texto'), c.texto);
  texto($('k-boton'), c.boton);
  $('consejo').hidden = false;
}

// ------------------------------------------------------------ la ficha

const cab = (dibujo, tit, sub, der = '') => `<div class="f-cab">${dibujo}<div><h2>${tit}</h2><p>${sub}</p></div>${der}</div><button type="button" class="f-x" data-acc="cierra" aria-label="Cerrar">${icono('cierra')}</button>`;
const boton = (acc, txt, { oro = false, sub = '', no = false } = {}) => `<button type="button" class="${oro ? 'oro' : 'linea'}" data-acc="${acc}" data-k="${acc}"${no ? ' disabled' : ''}>${txt}${sub ? `<small>${sub}</small>` : ''}</button>`;

function fichaColoca() {
  const oro = m.precio(yo, coloca);
  const falta = Math.ceil(oro - yo.oro);
  const n = EDIFICIOS[coloca].nombre;
  return cab(ed(coloca), n, QUE[coloca] + (falta > 0 ? '' : '. Toca tu país para elegir el sitio')) + `<div class="f-acc">${boton('mejor-sitio', falta > 0 ? `Faltan ${falta} de oro` : 'En el mejor sitio', { oro: true, sub: falta > 0 ? '' : `${oro} de oro`, no: falta > 0 || sitioBueno < 0 })}</div>`;
}

function fichaEdificio(e) {
  const d = EDIFICIOS[e.tipo];
  const l = e.nivel;
  let hace;
  let dara = '';
  if (e.tipo === 'ayto') {
    hace = `Da ${d.cupo[l - 1]} de espacio, crea soldaditos y guardias y te deja abrir ${m.frentes(yo)} frentes`;
    if (l < 6) {
      const mas = [`${d.cupo[l]} de espacio`];
      if (l === 1) mas.push('tanques y edificios a nivel 2');
      else if (R.topeNivel[l] > R.topeNivel[l - 1]) mas.push(`edificios a nivel ${R.topeNivel[l]}`);
      if (R.frentes[l] > R.frentes[l - 1]) mas.push(`${R.frentes[l]} frentes`);
      dara = `Nivel ${l + 1}: ${mas.join(', ')}. Tus golpes abren más tierra`;
    }
  } else if (e.tipo === 'ciudad') {
    hace = `Da ${d.cupo[l - 1]} de espacio y crea soldaditos y guardias`;
    if (l < 3) dara = `Nivel ${l + 1}: ${d.cupo[l]} de espacio y crea más deprisa`;
  } else if (e.tipo === 'puesto') {
    hace = `Guardan la zona ${e.vivos} de ${d.cupo[l - 1]} guardias`;
    if (l < 3) dara = `Nivel ${l + 1}: caben ${d.cupo[l]} guardias`;
  } else {
    hace = `Trabajan ${e.trabajan} de ${d.empleos[l - 1]} soldaditos`;
    if (e.tipo === 'fabrica') hace += '. También crea tanques';
    if (l < 3) dara = `Nivel ${l + 1}: trabajo para ${d.empleos[l]}`;
  }
  if (e.crea) hace += `. Creando ${e.crea === 'defensor' ? 'un guardia' : e.crea === 'tanque' ? 'un tanque' : 'un soldadito'}: ${Math.round(100 * lim(1 - e.falta / TROPAS[e.crea].crea, 0, 1))} %`;
  if (!e.lista) hace = `En obras: quedan ${Math.ceil(e.obra)} s`;
  const cuesta = m.precioMejora(e);
  const no = m.puedeMejorar(yo, e);
  const huecos = e.tipo === 'puesto' && e.lista ? d.cupo[l - 1] - e.vivos : 0;
  const guardia = huecos > 0 ? boton('guardia', 'Crear guardia', { sub: `${TROPAS.defensor.oro} de oro, ocupa 2`, no: yo.oro < TROPAS.defensor.oro || m.cabe(yo, 'defensor') < 1 }) : '';
  const mejora = !cuesta ? '' : e.obra && e.lista ? boton('mejora', `Mejorando: ${Math.ceil(e.obra)} s`, { no: true }) : !e.lista ? '' : boton('mejora', no ? esc(no) : `Mejorar a nivel ${l + 1}`, { oro: true, sub: no ? '' : `${cuesta} de oro`, no: !!no });
  return cab(ed(e.tipo, l), `${d.nombre}${e.lista ? `, nivel ${l}` : ''}`, hace) + (dara && e.lista ? `<p style="margin:9px 0 0;font-size:13.5px;color:#cfe0f7">${dara}</p>` : '') + (mejora || guardia ? `<div class="f-acc">${guardia}${mejora}</div>` : '');
}

function fichaPais(q, t) {
  const a = m.poder(yo);
  const b = m.poder(q);
  const r = a / b;
  const dice = r > 1.6 ? 'Mucho más débil que tú' : r > 1.15 ? 'Algo más débil que tú' : r > 0.85 ? 'Igual de fuerte que tú' : r > 0.6 ? 'Algo más fuerte que tú' : 'Mucho más fuerte que tú';
  const f = yo.banderas.find((x) => x.contra === q.id);
  const quedan = m.quedaTregua(yo.id, q.id);
  const teAtaca = yo.alarmas.has(q.id);
  let acc;
  if (quedan) acc = boton('nada', `En tregua ${quedan} s más`, { no: true });
  else if (f) acc = boton('mas', f.peso > 1 ? 'Volver a lo normal' : 'Más gente aquí', { oro: f.peso === 1, sub: `${f.cuantos} luchando` }) + boton('retira', 'Retirar');
  else {
    const lleno = yo.banderas.length >= m.frentes(yo);
    acc = boton('ataca', 'Atacar aquí', { oro: true, sub: lleno ? 'Retira antes otro frente' : `${yo.banderas.length} de ${m.frentes(yo)} frentes abiertos`, no: lleno }) + boton('tregua', 'Pedir tregua', { sub: `${R.tregua} s sin atacaros` });
  }
  const yoC = `rgb(${arteColor(yo)})`;
  const elC = `rgb(${arteColor(q)})`;
  return cab(bandera(q.id), esc(q.nombre), teAtaca ? `Te está atacando. ${dice}` : dice) + `<div class="balanza" style="--yo:${yoC};--el:${elC}"><b>Tú ${yo.soldados + yo.defensores + yo.tanques}</b><span><i style="width:${((100 * a) / (a + b)).toFixed(0)}%"></i></span><b>${q.soldados + q.defensores + q.tanques}</b></div><div class="f-acc" data-t="${t}">${acc}</div>`;
}
const arteColor = (p) => [1, 3, 5].map((i) => parseInt(p.color.slice(i, i + 2), 16)).join(',');

function fichaTierra(t) {
  const cartas = ['ciudad', 'fabrica', 'puerto', 'puesto'].map((k) => {
    const no = m.puede(yo, k, t);
    const sitio = m.sitio(yo, k, t);
    return `<button type="button" class="obra${no ? (sitio ? ' no' : ' caro') : ''}" data-acc="pon-${k}" data-k="${k}">${ed(k)}<span>${CORTO[k]}</span><b>${sitio ? (k === 'puerto' && !m.esCosta(t) ? 'En la costa' : 'No cabe') : num(m.precio(yo, k))}</b></button>`;
  });
  return cab('', 'Construir aquí', 'Elige qué poner en este sitio') + `<div class="f-obras">${cartas.join('')}</div>`;
}

function fichaLibre(f) {
  return cab(`<img src="../../img/logo-mini.svg" alt="" width="44" height="44">`, 'Creciendo', `${f.cuantos} soldaditos abren camino hacia donde tocas`) + `<div class="f-acc">${boton('mas', f.peso > 1 ? 'Volver a lo normal' : 'Más gente aquí', { oro: f.peso === 1 })}${boton('retira', 'Parar')}</div>`;
}

function pintaFicha() {
  let html = '';
  vista.marcas.elegido = null;
  if (coloca) html = fichaColoca();
  else if (ficha?.clase === 'edificio') {
    if (ficha.e.fuera || ficha.e.dueno !== yo.id) ficha = null;
    else {
      html = fichaEdificio(ficha.e);
      vista.marcas.elegido = ficha.e;
    }
  } else if (ficha?.clase === 'pais') {
    const q = m.paises[ficha.id];
    if (!q.vivo) ficha = null;
    else html = fichaPais(q, ficha.t);
  } else if (ficha?.clase === 'libre') {
    const f = yo.banderas.find((x) => !x.contra);
    if (!f) ficha = null;
    else html = fichaLibre(f);
  } else if (ficha?.clase === 'tierra') {
    if (m.dueno[ficha.t] !== yo.id) ficha = null;
    else html = fichaTierra(ficha.t);
  }
  vista.marcas.sitio = coloca ? sitioBueno : ficha?.clase === 'tierra' ? ficha.t : -1;
  $('ficha').hidden = !html;
  if (html) pinta($('ficha'), html);
  document.body.classList.toggle('con-ficha', !!html);
}

function abre(f) {
  ficha = f;
  coloca = '';
  vista.marcas.tipo = '';
  $('mundo').classList.remove('coloca');
  $('ficha').hidden = true; // (vuelve a entrar con su animación)
  refresca(true);
}
function cierra() {
  ficha = null;
  coloca = '';
  vista.marcas.tipo = '';
  $('mundo').classList.remove('coloca');
  refresca(true);
}

function eligeObra(que) {
  const no = m.bloqueo(yo, que);
  if (no) return avisa(no, 'mal', 'error');
  if (coloca === que) return cierra();
  ficha = null;
  coloca = que;
  sitioBueno = orden(() => m.mejorSitio(yo, que));
  vista.marcas.tipo = que;
  vista.marcas.raton = -1;
  $('mundo').classList.add('coloca');
  $('ficha').hidden = true;
  suena('click');
  // Que se vea el sitio propuesto
  if (sitioBueno >= 0 && !enVista(sitioBueno)) vista.ve(m.x(sitioBueno) + 0.5, m.y(sitioBueno) + 0.5);
  refresca(true);
  return undefined;
}
/** ¿Se ve la casilla `t` sin que la tapen los paneles? */
function enVista(t) {
  const [x, y] = vista.aPantalla(m.x(t) + 0.5, m.y(t) + 0.5);
  return x > 40 && x < vista.w - 60 && y > 80 && y < vista.h - 260;
}

function construye(que, t) {
  if (!manda(() => m.construye(yo, que, t), '')) return false;
  cierra();
  return true;
}

$('ficha').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-acc]');
  if (!b || b.disabled) return;
  const acc = b.dataset.acc;
  const f = ficha && yo.banderas.find((x) => x.contra === (ficha.clase === 'pais' ? ficha.id : 0));
  if (acc === 'cierra') {
    suena('click');
    cierra();
  } else if (acc === 'mejor-sitio') {
    const t = orden(() => m.mejorSitio(yo, coloca));
    if (t < 0) avisa('No queda sitio libre', 'mal', 'error');
    else construye(coloca, t);
  } else if (acc === 'guardia') pideTropa('defensor');
  else if (acc === 'mejora') manda(() => m.mejora(yo, ficha.e), 'build');
  else if (acc === 'ataca') {
    if (manda(() => m.bandera(yo, ficha.t), '')) cierra();
  } else if (acc === 'tregua') {
    if (manda(() => m.propone(yo, m.paises[ficha.id]), '')) cierra();
  } else if (acc === 'mas' && f) manda(() => m.refuerza(yo, f.n, f.peso > 1 ? 1 : 3));
  else if (acc === 'retira' && f) {
    orden(() => m.quitaBandera(yo, f.n));
    suena('retirada');
    cierra();
  } else if (acc.startsWith('pon-')) construye(acc.slice(4), ficha.t);
});

// ------------------------------------------------------------ tocar el mapa

function tocaMapa(sx, sy) {
  const ahora = performance.now();
  const [x, y] = vista.aMapa(sx, sy);
  const t = x < 0 || y < 0 || x >= W || y >= H ? -1 : Math.floor(y) * W + Math.floor(x);
  if (coloca) {
    const falta = m.precio(yo, coloca) - yo.oro;
    if (falta > 0) return avisa(`Te faltan ${Math.ceil(falta)} de oro`, 'mal', 'error');
    if (!construye(coloca, t)) vista.toque(x, y, ahora, false);
    return undefined;
  }
  if (t < 0) return cierra();
  // Un edificio (con algo de margen para el dedo)
  const r = Math.max(1.5, 20 / vista.cam.z);
  let e = null;
  let nota = r;
  for (const q of m.edificios) {
    if (q.tipo === 'casa' || q.dueno !== yo.id) continue;
    const d = Math.hypot(q.x - x, q.y - 0.6 - y);
    if (d < nota) {
      nota = d;
      e = q;
    }
  }
  if (e) {
    suena('click');
    return abre({ clase: 'edificio', e });
  }
  const o = m.dueno[t];
  if (!m.esTierra(t)) {
    if (m.isla[t]) avisa('A las islas no se llega andando');
    return cierra();
  }
  if (o === yo.id) {
    suena('click');
    return abre({ clase: 'tierra', t });
  }
  if (!o) {
    // Tierra libre: se va directamente
    const bien = manda(() => m.bandera(yo, t), '');
    vista.toque(x, y, ahora, bien);
    if (bien) abre({ clase: 'libre' });
    return undefined;
  }
  // Un país: si ya luchas con él, el frente se mueve ahí
  const ya = yo.banderas.some((b) => b.contra === o);
  if (ya) vista.toque(x, y, ahora, manda(() => m.bandera(yo, t), ''));
  else suena('click');
  return abre({ clase: 'pais', id: o, t });
}

function montaMandos() {
  const c = $('mundo');
  const dedos = new Map();
  let movido = false;
  let doble = 0;
  let ult = null; // { x, y, t } para la inercia
  const suelta = (ev) => {
    if (!dedos.has(ev.pointerId)) return;
    dedos.delete(ev.pointerId);
    if (dedos.size) {
      const [[x, y]] = dedos.values();
      ult = { x, y, t: ev.timeStamp };
      return;
    }
    c.classList.remove('arrastra');
    if (ev.type === 'pointercancel') return;
    if (!movido) tocaMapa(ev.clientX, ev.clientY);
    else if (ev.timeStamp - ult.t > 60) vista.cam.vx = vista.cam.vy = 0;
  };
  c.addEventListener('pointerdown', (ev) => {
    if (!jugando || ev.button > 0) return;
    try {
      c.setPointerCapture(ev.pointerId);
    } catch {
      /* (algunos navegadores no dejan) */
    }
    dedos.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (dedos.size === 1) {
      movido = false;
      ult = { x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, t: ev.timeStamp };
    } else movido = true;
    doble = 0;
    vista.cam.vx = vista.cam.vy = 0;
    vista.cam.zMeta = 0;
  });
  c.addEventListener('pointermove', (ev) => {
    if (coloca && ev.pointerType === 'mouse') {
      const [x, y] = vista.aMapa(ev.clientX, ev.clientY);
      const t = x < 0 || y < 0 || x >= W || y >= H ? -1 : Math.floor(y) * W + Math.floor(x);
      if (t !== vista.marcas.raton) {
        vista.marcas.raton = t;
        vista.marcas.vale = !m.puede(yo, coloca, t);
      }
    }
    if (!dedos.has(ev.pointerId)) return;
    dedos.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (dedos.size === 1) {
      const dx = ev.clientX - ult.x;
      const dy = ev.clientY - ult.y;
      if (!movido && Math.hypot(ev.clientX - ult.x0, ev.clientY - ult.y0) < (ev.pointerType === 'mouse' ? 5 : 10)) return;
      if (!movido) c.classList.add('arrastra');
      movido = true;
      vista.arrastra(dx, dy);
      const dt = Math.max(1, ev.timeStamp - ult.t);
      const k = Math.min(1, dt / 40);
      vista.cam.vx += (dx / dt - vista.cam.vx) * k;
      vista.cam.vy += (dy / dt - vista.cam.vy) * k;
      ult.x = ev.clientX;
      ult.y = ev.clientY;
      ult.t = ev.timeStamp;
      return;
    }
    const [[ax, ay], [bx, by]] = dedos.values();
    const d = Math.hypot(ax - bx, ay - by);
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    if (doble) {
      vista.arrastra(mx - ult.x, my - ult.y);
      vista.zoom(d / doble, mx, my);
    }
    doble = d;
    ult = { ...ult, x: mx, y: my, t: ev.timeStamp };
  });
  c.addEventListener('pointerup', suelta);
  c.addEventListener('pointercancel', suelta);
  c.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    if (jugando) vista.zoomSuave(Math.exp(-lim(ev.deltaY * (ev.deltaMode ? 30 : 1), -180, 180) * 0.0021), ev.clientX, ev.clientY);
  }, { passive: false });
  c.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    if (coloca || ficha) cierra();
  });
  for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (ev) => ev.preventDefault());

  addEventListener('keydown', (ev) => {
    if (!jugando || document.querySelector('dialog[open]') || ev.target.id === 'f-rango') return;
    const paso = { ArrowLeft: [90, 0], ArrowRight: [-90, 0], ArrowUp: [0, 90], ArrowDown: [0, -90], a: [90, 0], d: [-90, 0], w: [0, 90], s: [0, -90] }[ev.key];
    if (paso) {
      const c2 = vista.cam;
      const de = c2.meta || c2;
      vista.ve(de.x - paso[0] / c2.z, de.y - paso[1] / c2.z);
    } else if (ev.key === '+' || ev.key === '=') vista.zoomSuave(1.35);
    else if (ev.key === '-') vista.zoomSuave(1 / 1.35);
    else if (ev.key === 'Escape') (coloca || ficha ? cierra : pausa)();
    else if (ev.key === 'p') pausa();
    else if (ev.key === ' ' && ev.target === document.body) aCasa();
    else if ('123'.includes(ev.key)) pideTropa(GENTE[ev.key - 1], ev.repeat);
    else if ('4567'.includes(ev.key)) eligeObra(['ciudad', 'fabrica', 'puerto', 'puesto'][ev.key - 4]);
    else return;
    ev.preventDefault();
  });

  $('z-mas').onclick = () => vista.zoomSuave(1.5);
  $('z-menos').onclick = () => vista.zoomSuave(1 / 1.5);
  $('z-yo').onclick = aCasa;
  $('b-pausa').onclick = pausa;
  $('c-cab').onclick = () => {
    const l = $('c-lista');
    l.hidden = !l.hidden;
    $('c-cab').setAttribute('aria-expanded', String(!l.hidden));
    suena('click');
    pintaClasif();
  };
  $('k-boton').onclick = () => {
    if (!consejo) return;
    const { haz } = consejo;
    consejoNo = performance.now() + 1400;
    consejo = null;
    manda(haz, 'click');
    $('consejo').hidden = true;
  };
  $('ayto').onclick = () => {
    if (!yo.ayto) return eligeObra('ayto');
    suena('click');
    if (!enVista(yo.ayto.t)) aCasa();
    return abre({ clase: 'edificio', e: yo.ayto });
  };
  $('f-rango').oninput = (ev) => {
    const v = +ev.target.value;
    yo.fuerza = v / 100;
    ev.target.style.setProperty('--v', `${((v - 10) / 80) * 100}%`);
    texto($('f-valor'), `${v} %`);
    recuerda({ fuerza: v });
  };
}
function aCasa() {
  const z = Math.max(vista.cam.z, zInicial());
  if (yo.ayto) vista.ve(yo.ayto.x, yo.ayto.y + 60 / z, z);
  else if (yo.casillas) vista.ve(yo.sumaX / yo.casillas, yo.sumaY / yo.casillas, z);
}
const chica = () => innerWidth < 761 || innerHeight < 481;
const zInicial = () => (chica() ? 13 : 17);

// ------------------------------------------------------------ nombres en el mapa

function montaNombres() {
  $('nombres').replaceChildren();
  nombres.length = 0;
  for (const p of m.paises) {
    if (!p) continue;
    const d = document.createElement('div');
    d.className = `nom${p === yo ? ' yo' : ''}`;
    d.innerHTML = `<span>${p === yo ? '' : bandera(p.id)}${esc(p.nombre)}</span><b></b>`;
    $('nombres').append(d);
    nombres.push({ p, d, b: d.lastChild, x: null, y: null, ve: true, tam: 0, w: 0 });
  }
}
/** Tamaños, cifras y quién tapa a quién (unas pocas veces por segundo). */
function repasaNombres() {
  const z = vista.cam.z;
  const puestos = [];
  for (const n of [...nombres].sort((a, b) => (b.p === yo) - (a.p === yo) || b.p.casillas - a.p.casillas)) {
    const { p, d } = n;
    n.ve = p.vivo;
    if (!p.vivo) {
      d.style.opacity = 0;
      continue;
    }
    const tam = Math.round(lim(Math.sqrt(p.casillas) * z * 0.035, 11, innerWidth < 761 ? 17 : 21));
    if (tam !== n.tam) {
      n.tam = tam;
      d.style.fontSize = `${tam}px`;
    }
    texto(n.b, num(p.soldados + p.defensores + p.tanques));
    d.classList.toggle('tregua', p !== yo && m.enTregua(yo.id, p.id));
    d.classList.toggle('guerra', p !== yo && yo.alarmas.has(p.id));
    // Encima del ayuntamiento; sin él, en el centro de su tierra
    const tx = p.ayto ? p.ayto.x : p.sumaX / p.casillas + 0.5;
    const ty = p.ayto ? p.ayto.y : p.sumaY / p.casillas + 0.5;
    n.mx = tx;
    n.my = ty;
    n.sube = p.ayto ? lim(z * 3.3, 19, 92) * 0.8 : 10;
    const [sx, sy] = vista.aPantalla(tx, ty);
    const w = tam * p.nombre.length * 0.62 + 30;
    const caja = [sx - w / 2, sy - n.sube - tam * 2.6, w, tam * 2.6];
    n.tapado = puestos.some((q) => caja[0] < q[0] + q[2] && q[0] < caja[0] + caja[2] && caja[1] < q[1] + q[3] && q[1] < caja[1] + caja[3]);
    if (!n.tapado) puestos.push(caja);
    d.style.opacity = n.tapado ? 0 : 1;
  }
}
function mueveNombres() {
  for (const n of nombres) {
    if (!n.ve || n.mx === undefined) continue;
    n.x = n.x === null ? n.mx : n.x + (n.mx - n.x) * 0.12;
    n.y = n.y === null ? n.my : n.y + (n.my - n.y) * 0.12;
    const [sx, sy] = vista.aPantalla(n.x, n.y);
    const y = sy - n.sube;
    if (sx < -160 || y < -60 || sx > vista.w + 160 || y > vista.h + 90) {
      if (!n.fuera) {
        n.fuera = true;
        n.d.style.visibility = 'hidden';
      }
      continue;
    }
    if (n.fuera) {
      n.fuera = false;
      n.d.style.visibility = '';
    }
    n.d.style.transform = `translate3d(${sx.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-100%)`;
  }
}

// ------------------------------------------------------------ el bucle

let antes = 0;
let t0 = 0; // cuándo salió el último turno
let vez = 0;
let rapido = 0;
let lento = 0;
const NITIDEZ = [2, 1.5, 1.25, 1];
let nitidez = 0;
let cuadros = 0;
let malos = 0;
let fpsDesde = 0;
let fpsN = 0;
export const medida = { js: 0, max: 0, turno: 0, n: 0 };

function refresca(ya) {
  if (!m || !jugando) return;
  if (ya) rapido = lento = 0;
}

function cuadro(ahora) {
  requestAnimationFrame(cuadro);
  if (!vista || !m) return;
  const dt = Math.min(60, ahora - antes);
  const real = ahora - antes;
  antes = ahora;
  const a = performance.now();
  if (jugando && !enPausa && !ultimoFin) turno(ahora);
  const b = performance.now();
  if (enPausa) t0 += real;
  vista.pinta(ahora, dt);
  if (jugando) {
    mueveNombres();
    vez++;
    // Los paneles, por turnos: nunca todos en el mismo fotograma
    if (ahora > rapido) {
      rapido = ahora + 200;
      pintaBarra();
      pintaGente();
      pintaObras();
      pintaFicha();
    } else if (ahora > lento) {
      lento = ahora + 700;
      pintaClasif();
      pintaAyto();
      if (!enPausa) pintaConsejo(ahora);
      repasaOferta();
    } else if (vez % 14 === 0) repasaNombres();
  }
  const js = performance.now() - a;
  medida.js += js;
  medida.turno += b - a;
  medida.max = Math.max(medida.max, js);
  medida.n++;
  ajusta(real, ahora);
}

/** Va calculando el turno siguiente a ratos y lo saca cuando toca. */
function turno(ahora) {
  if (m.fin && !genera) listo = true; // (el último turno también se enseña)
  if (!genera && !listo) genera = m.pasos();
  const falta = t0 + MS - ahora;
  if (genera) {
    const tope = performance.now() + (falta < 0 ? 12 : falta < 30 ? 5 : 2.5);
    while (genera) {
      if (genera.next().done) {
        genera = null;
        listo = true;
      } else if (performance.now() > tope && falta > -MS) break;
    }
  }
  if (!listo || falta > 2) return;
  listo = false;
  t0 = falta < -MS ? ahora : t0 + MS;
  vista.publica(t0);
  cuentaSucesos();
}

/** Si el aparato no llega, se baja la nitidez (nunca la velocidad del juego). */
function ajusta(real, ahora) {
  if (real < 200) {
    cuadros++;
    if (real > 24) malos++;
  }
  if (cuadros >= 90) {
    if (malos > 34 && nitidez < NITIDEZ.length - 1 && Math.min(devicePixelRatio || 1, NITIDEZ[nitidez]) > 1) {
      while (nitidez < NITIDEZ.length - 1 && NITIDEZ[nitidez + 1] >= (devicePixelRatio || 1)) nitidez++;
      nitidez = Math.min(nitidez + 1, NITIDEZ.length - 1);
      mide();
    } else if (malos > 50) vista.efectos = false;
    cuadros = malos = 0;
  }
  fpsN++;
  if (ahora - fpsDesde > 1000) {
    if (!$('fps').hidden) $('fps').textContent = `${Math.round((fpsN * 1000) / (ahora - fpsDesde))} fps · ${m.tropas.length} tropas`;
    fpsN = 0;
    fpsDesde = ahora;
  }
}

function mide() {
  vista?.mide(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, NITIDEZ[nitidez]));
}

// ------------------------------------------------------------ empezar, parar y acabar

function empieza() {
  const jugador = guardado.pais ?? 0;
  const nivel = guardado.nivel ?? 1;
  m = new Motor({ semilla: (Date.now() ^ (Math.random() * 1e9)) >>> 0, jugador, nivel });
  yo = m.paises[m.yo];
  arte = montaArte(edificiosImg, m.paises, m.yo);
  gentita = dibujaGente();
  if (!vista) vista = new Vista($('mundo'), m, { arte, terreno, fina });
  else {
    vista.arte = arte;
    vista.mapaDe(m);
  }
  mide();
  genera = null;
  listo = false;
  ficha = null;
  coloca = '';
  vista.marcas.tipo = '';
  consejo = null;
  consejoNo = performance.now() + 1200;
  ultimoFin = null;
  cuenta = { ganadas: 0, caidos: 0, edificios: 0, tomados: 0, capitales: 0, creados: 0 };
  pedidas = 0;
  $('avisos').replaceChildren();
  ofertaEl = null;
  $('b-bandera').style.setProperty('--b', m.yo - 1);
  texto($('b-nombre'), yo.nombre);
  const v = guardado.fuerza || 50;
  $('f-rango').value = v;
  $('f-rango').oninput({ target: $('f-rango') });
  montaObras();
  montaNombres();
  const chico = chica();
  $('c-lista').hidden = chico;
  $('c-cab').setAttribute('aria-expanded', String(!chico));
  // Se ve Europa entera un momento y se baja a tu país
  const z = zInicial();
  vista.cam.x = W / 2;
  vista.cam.y = H / 2;
  vista.cam.z = vista.zMin * 1.15;
  vista.cam.vx = vista.cam.vy = 0;
  vista.ve(yo.ayto.x, yo.ayto.y + 60 / z, z);
  t0 = performance.now();
  jugando = true;
  enPausa = false;
  document.body.classList.remove('en-inicio');
  $('hud').hidden = false;
  repasaNombres();
  refresca(true);
}

/** El dibujo de cada tropa con tus colores, para los botones. */
function dibujaGente() {
  const L = arte.lienzo;
  const c = document.createElement('canvas');
  c.width = 138;
  c.height = 114;
  const g = c.getContext('2d');
  const pon = (n, x, y, w, giro = 0) => {
    const s = arte.s[n];
    const sw = (s.u1 - s.u0) * L.width;
    const sh = (s.v1 - s.v0) * L.height;
    const h = w / s.prop;
    g.save();
    g.translate(x, y);
    g.rotate(giro);
    g.drawImage(L, s.u0 * L.width, s.v0 * L.height, sw, sh, -s.ax * w, -s.ay * h, w, h);
    g.restore();
  };
  const saca = (f) => {
    g.clearRect(0, 0, c.width, c.height);
    f();
    return c.toDataURL();
  };
  const y = m.yo;
  return {
    soldado: saca(() => {
      pon(`soldado${y}_0`, 62, 108, 86);
      pon(`espada${y}`, 78, 66, 36, 0.55);
    }),
    defensor: saca(() => {
      pon(`lanza${y}`, 82, 64, 42, 0.12);
      pon(`soldado${y}_0`, 60, 108, 86);
      pon(`escudo${y}`, 84, 72, 44);
    }),
    tanque: saca(() => {
      pon(`tanque${y}`, 64, 100, 118);
      pon(`torre${y}`, 59, 60, 99);
    }),
  };
}

function pausa() {
  if (!jugando || enPausa || m.fin) return;
  enPausa = true;
  $('menu').showModal();
  suena('click');
}
function sigue() {
  enPausa = false;
  t0 = performance.now();
  if ($('menu').open) $('menu').close();
}

function acaba() {
  if (ultimoFin) return;
  ultimoFin = m.fin;
  const gano = m.fin.gana === m.yo;
  cierra();
  quitaAviso(ofertaEl, true);
  ofertaEl = null;
  $('consejo').hidden = true;
  suena(gano ? 'victory' : 'defeat');
  son.setMood('calma');
  const g = m.paises[m.fin.gana];
  setTimeout(() => {
    if (m.fin !== ultimoFin) return;
    $('final').className = `panel ${gano ? 'gana' : 'pierde'}`;
    $('x-tit').textContent = gano ? 'Victoria' : 'Derrota';
    $('x-que').textContent = gano ? 'Tuya es media Europa.' : yo.vivo ? `${g.nombre} se ha hecho con media Europa.` : `${g.nombre} ha acabado contigo.`;
    const filas = [
      ['Duración', reloj(m.fin.turno)],
      ['Tu mejor momento', pct((100 * yo.mejor) / m.tierraTotal)],
      ['Casillas conquistadas', num(cuenta.ganadas)],
      ['Ayuntamientos tomados', cuenta.capitales],
      ['Tropas creadas', num(cuenta.creados)],
      ['Tropas caídas', num(cuenta.caidos)],
    ];
    $('x-datos').innerHTML = filas.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
    $('final').showModal();
  }, 1500);
}
function alInicio() {
  jugando = false;
  enPausa = false;
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  $('hud').hidden = true;
  document.body.classList.add('en-inicio');
  son.setMood('menu');
}

function montaInicio() {
  $('i-paises').innerHTML = PAISES.map((p, i) => `<button type="button" role="radio" data-n="${i}">${bandera(i + 1)}${p.nombre}</button>`).join('');
  const grupo = (caja, clave, pre) => {
    const bs = [...caja.querySelectorAll('button')];
    const elige = (n) => bs.forEach((b) => {
      b.setAttribute('aria-checked', String(+b.dataset.n === n));
      b.tabIndex = +b.dataset.n === n ? 0 : -1;
    });
    elige(guardado[clave] ?? pre);
    caja.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      son.unlock();
      suena('click');
      recuerda({ [clave]: +b.dataset.n });
      elige(+b.dataset.n);
    });
    caja.addEventListener('keydown', (ev) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
      if (!d) return;
      ev.preventDefault();
      const n = (bs.indexOf(document.activeElement) + d + bs.length) % bs.length;
      bs[n].focus();
      recuerda({ [clave]: n });
      elige(n);
    });
  };
  grupo($('i-paises'), 'pais', 0);
  grupo($('i-nivel'), 'nivel', 1);
  $('i-jugar').onclick = () => {
    son.unlock();
    empieza();
    suena('start');
    son.setMood('calma');
  };
  const ajuste = (id, clave, aplica) => {
    const b = $(id);
    b.setAttribute('aria-pressed', String(clave === 'fps' ? !!guardado.fps : guardado[clave] !== false));
    b.onclick = () => {
      const v = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(v));
      recuerda({ [clave]: v });
      aplica(v);
      suena('click');
    };
    aplica(b.getAttribute('aria-pressed') === 'true');
  };
  ajuste('m-sonido', 'sonido', (v) => son.setOptions({ sfx: v }));
  ajuste('m-musica', 'musica', (v) => son.setOptions({ music: v }));
  ajuste('m-fps', 'fps', (v) => ($('fps').hidden = !v));
  $('m-seguir').onclick = sigue;
  $('menu').addEventListener('close', () => enPausa && sigue());
  $('m-salir').onclick = alInicio;
  $('x-otra').onclick = () => {
    $('final').close();
    alInicio();
  };
  $('x-mapa').onclick = () => $('final').close();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pausa();
  });
  addEventListener('resize', mide);
}

// ------------------------------------------------------------ carga

const imagen = (u) => new Promise((si, no) => {
  const i = new Image();
  i.onload = () => si(i);
  i.onerror = () => no(new Error(`No se ha podido cargar ${u.split('/').pop()}`));
  i.src = u;
});
function falla(e) {
  $('error').hidden = false;
  $('error').textContent = e.message === 'sin-webgl' ? 'Este navegador no puede dibujar el mapa. Prueba con Chrome, Edge o Safari al día.' : `Algo ha fallado: ${e.message}`;
  $('i-jugar').textContent = 'No se puede jugar';
  $('i-jugar').disabled = true;
}

async function carga() {
  montaInicio();
  [edificiosImg, terreno] = await Promise.all([imagen('../../img/edificios.webp'), imagen('img/terreno.webp')]);
  // Dónde hay tierra, sacado del propio dibujo
  const c = document.createElement('canvas');
  c.width = FW;
  c.height = FH;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(terreno, 0, 0, FW, FH);
  const d = g.getImageData(0, 0, FW, FH).data;
  fina = new Uint8Array(FW * FH);
  for (let i = 0; i < fina.length; i++) fina[i] = d[i * 4 + 3] > 228 ? 1 : 0;
  montaMandos();
  $('i-jugar').disabled = false;
  $('i-jugar').textContent = 'Jugar';
  requestAnimationFrame(cuadro);
}
carga().catch(falla);

/** Para las pruebas automáticas. */
window.prueba = { get m() { return m; }, get vista() { return vista; }, get yo() { return yo; }, medida, orden, abre, cierra, tocaMapa, turno: () => orden(() => 0) };
