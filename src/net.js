// Transporte en tiempo real para el multijugador. Las tres variantes ofrecen
// la misma interfaz (la de la capacidad `room` de Claude):
//   canal.emit(tema, datos) · canal.on(tema, fn) · canal.presence(parche)
//   canal.peers() · canal.onPeers(fn) · canal.connected() · canal.leave()
//
// - Dentro de Claude: `room` conecta a todas las personas con el enlace abierto.
// - En la web (Hostinger u otro hosting): un servidor MQTT público por
//   WebSocket seguro conecta navegadores de distintos dispositivos. Es gratis
//   y sin cuentas, pero público: cualquiera que conozca el canal puede leer o
//   escribir, así que el juego valida todo lo que recibe y cada mensaje va
//   firmado por su autor (firma.js): nadie puede hablar en nombre de otro.
// - Si no hay ninguno (o con ?red=local): BroadcastChannel entre pestañas del
//   mismo navegador, para probar.
import { MqttClient } from './mqtt.js';
import { RelayClient, relayUrl } from './relay.js';
import { createIdentity, importPeerKey, verifySig, isKeyId } from './firma.js';
import { mediana, nivelDe } from './senal.js';

/** Servidores MQTT públicos por WebSocket seguro, en orden de preferencia. */
/** Índice del repetidor propio (api/relay.php) entre los servidores del transporte. */
export const RELAY_INDEX = -2;
/** Nombres cortos de los servidores (diagnóstico de conexión). */
export const BROKER_NAMES = ['EMQX', 'HiveMQ', 'Eclipse'];
export const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://mqtt.eclipseprojects.io/mqtt'];
/** Prefijo de los temas MQTT del juego (cambia con incompatibilidades de protocolo). */
export const TOPIC_PREFIX = 'trinchera-ssuav/v1';

/**
 * Cuando un servidor contesta, lo que se espera a que lo haga otro mejor (el
 * preferido, el de los enlaces). Antes se le esperaba hasta 5 s aunque los
 * demás ya estuvieran listos. Al repetidor de la web, que es más lento, se
 * recurre más tarde.
 */
const MARGEN_MS = 400;
const MARGEN_REPETIDOR_MS = 2000;
const HEARTBEAT_MS = 1500;
/** Latidos con los que se mide la señal, y lo que se espera al eco de cada uno (pasado eso, se ha perdido). */
const MEDIDAS = 6;
const ECO_MAX_MS = 3000;
/** Cada cuánto se mira si la página responde, y el retraso a partir del cual está atascada (cargando, o congelada). */
const PULSO_MS = 200;
const ATASCO_MS = 100;
/** Tras este silencio, un par se marca «reconectando» (sigue en la lista). */
export const STALE_MS = 4000;
/** Vestíbulo: se olvida a quien lleva este tiempo sin dar señales. */
const LOBBY_TIMEOUT_MS = 6000;
/** Salas: la plaza se reserva este tiempo para que pueda volver a conectar. */
export const ROOM_TIMEOUT_MS = 15000;

const hasWindow = typeof window !== 'undefined';

/**
 * Identidad de esta página: la misma mientras siga abierta, también tras un
 * corte de conexión (el cliente MQTT se reconecta solo y la presencia vuelve
 * con el mismo par, así que conserva su plaza en la sala).
 */
const PAGE_PEER = Math.random().toString(36).slice(2, 12);
function tabPeerId() {
  return PAGE_PEER;
}

/**
 * Identidad con clave de esta página (firma.js): su identificador sale de la
 * clave, y con ella firma todo lo que manda. null sin WebCrypto (página sin
 * HTTPS): entonces vale el identificador de siempre y la red va sin firmar.
 */
let PAGE_IDENTITY = null;
export function pageIdentity() {
  if (!PAGE_IDENTITY) PAGE_IDENTITY = createIdentity();
  return PAGE_IDENTITY;
}

/** Número de cada canal que abre esta página: siempre mayor que el del anterior (también tras recargar). */
let EPOCH = 0;
function nextEpoch() {
  EPOCH = Math.max(Date.now(), EPOCH + 1);
  return EPOCH;
}

/**
 * Elige el transporte. `prefer`: 'local' (solo pestañas), un índice de
 * servidor MQTT (el del anfitrión, que llega en el enlace de invitación) o
 * nada (el primero que responda).
 */
export async function connectTransport({ prefer = null, brokerUrl = null, peerId = null, brokers = null, identity = undefined } = {}) {
  // `brokers`: otra lista de servidores en lugar de BROKERS (para pruebas: ?brokers=ws://…,ws://…)
  const list = Array.isArray(brokers) && brokers.length ? brokers : BROKERS;
  const claude = hasWindow ? window.claude : null;
  if (claude && typeof claude.use === 'function') {
    try {
      const room = await claude.use('room');
      if (room) return new ClaudeTransport(room);
    } catch {
      /* sin room: probamos las alternativas */
    }
  }
  // Fuera de Claude (donde el remitente lo pone la plataforma): identidad con
  // clave. `identity`: una guardada (volver a entrar tras recargar) o null
  // (sin firma); con `peerId` a mano (pruebas), sin firma
  const ident = identity !== undefined ? identity : peerId ? null : await pageIdentity();
  const pid = ident ? ident.id : peerId || tabPeerId();
  if (prefer !== 'local' && typeof WebSocket !== 'undefined') {
    // El repetidor de la propia web (si la hay): una vía más que llega siempre que llegue la página
    const relay = relayUrl();
    const viaRelay = (t) => {
      if (!relay) return t;
      new RelayClient(relay).connect(5000).then(
        (c) => t.addClient(c, RELAY_INDEX),
        () => t.retryLater(RELAY_INDEX),
      );
      return t;
    };
    // Servidor propio o de pruebas (?broker=ws://…): solo ese (y el repetidor)
    if (brokerUrl) {
      try {
        const client = await new MqttClient(brokerUrl, { clientId: `trinchera-${tabPeerId()}-${Math.random().toString(36).slice(2, 6)}` }).connect(5000);
        return viaRelay(new MqttTransport(client, -1, brokerUrl, pid, BROKERS, ident));
      } catch {
        /* sigue con los públicos */
      }
    }
    const order = Number.isInteger(prefer) && list[prefer] ? [prefer, ...list.keys()].filter((v, i, a) => a.indexOf(v) === i) : [...list.keys()];
    // A todos los servidores a la vez (doc de red v2): el preferido es el
    // principal (va en los enlaces), pero se queda conectado a todos los que
    // respondan y lo envía todo por todos. Así dos jugadores se ven con que
    // compartan uno, aunque a uno de ellos no le llegue el del otro
    const attempts = order.map((i) => new MqttClient(list[i], { clientId: `trinchera-${tabPeerId()}-${Math.random().toString(36).slice(2, 6)}` }).connect(5000));
    // El repetidor va el último: es el principal solo si no llega ningún servidor público
    const idx = [...order];
    if (relay) {
      attempts.push(new RelayClient(relay).connect(5000));
      idx.push(RELAY_INDEX);
    }
    const won = await firstByPreference(attempts.map((p) => () => p), { keep: true, margen: idx.map((i) => (i === RELAY_INDEX ? MARGEN_REPETIDOR_MS : MARGEN_MS)) });
    if (won) {
      const t = new MqttTransport(won.value, idx[won.index], null, pid, list, ident);
      attempts.forEach((p, k) => {
        if (k === won.index) return;
        p.then(
          (c) => t.addClient(c, idx[k]),
          () => t.retryLater(idx[k]),
        );
      });
      return t;
    }
  }
  if (typeof BroadcastChannel !== 'undefined') return new LocalTransport(pid, ident);
  return null;
}

/**
 * Lanza todos los intentos a la vez y se queda con el primero de la lista que
 * funcione: el n.º 2 solo gana si el n.º 1 ya ha fallado (todos los jugadores
 * deben acabar en el mismo servidor para verse). Así, si el preferido no
 * responde, no hay que esperar 5 s por cada uno, uno detrás de otro. Los que
 * conectan y no se usan se cierran. Devuelve { value, index } o null.
 *
 * `margen[k]`: cuando contesta el n.º k, lo que se espera (ms) a los que van
 * antes; pasado, gana el primero de la lista que haya contestado. Solo con
 * `keep`, si todos los que respondan se van a usar igual.
 */
export function firstByPreference(starts, { keep = false, margen = null } = {}) {
  return new Promise((resolve) => {
    const n = starts.length;
    const state = new Array(n).fill('wait');
    const values = new Array(n);
    let done = false;
    let reloj = 0;
    let limite = Infinity;
    const settle = (yaBasta = false) => {
      if (done) return;
      for (let k = 0; k < n; k++) {
        if (state[k] === 'wait') {
          if (yaBasta) continue;
          return; // uno preferido aún puede llegar
        }
        if (state[k] === 'ok') {
          done = true;
          clearTimeout(reloj);
          if (!keep) for (let j = 0; j < n; j++) if (j !== k && state[j] === 'ok') values[j]?.close?.();
          resolve({ value: values[k], index: k });
          return;
        }
      }
      done = true;
      resolve(null);
    };
    starts.forEach((start, k) => {
      let p;
      try {
        p = Promise.resolve(start());
      } catch (err) {
        p = Promise.reject(err);
      }
      p.then(
        (v) => {
          values[k] = v;
          state[k] = 'ok';
          if (done && !keep) v?.close?.(); // llegó tarde: ya se eligió otro
          settle();
          if (!done && margen) {
            const fin = performance.now() + margen[k];
            if (!reloj || fin < limite) {
              clearTimeout(reloj);
              limite = fin;
              reloj = setTimeout(() => settle(true), margen[k]);
            }
          }
        },
        () => {
          state[k] = 'fail';
          settle();
        },
      );
    });
    if (!n) resolve(null);
  });
}

/** Etiqueta de esta pestaña dentro de un canal (o null si aún no se sabe). */
export function selfPeer(channel) {
  const me = channel.peers().find((p) => p.sameTab);
  return me ? me.peer : null;
}

class ClaudeTransport {
  constructor(room) {
    this.kind = 'claude';
    this.lobby = room;
  }

  join(name) {
    return this.lobby.join(name);
  }
}

// ---------------------------------------------- buses (por dónde viajan)

/** Pestañas del mismo navegador. */
class LocalBus {
  constructor(name) {
    this.bc = new BroadcastChannel(`dominia:${name}`);
    this.fn = null;
    this.bc.onmessage = (e) => this.fn?.(e.data);
  }

  send(m) {
    this.bc?.postMessage(m);
  }

  onMessage(fn) {
    this.fn = fn;
  }

  connected() {
    return !!this.bc;
  }

  onConnection(fn) {
    queueMicrotask(() => fn(this.connected()));
    return () => {};
  }

  close() {
    this.bc?.close();
    this.bc = null;
  }
}

/** Un tema MQTT por canal, compartido por todos sus pares. */
/** Número de mensaje de esta página (con el par, identifica cada mensaje para descartar copias). */
let MSG_SEQ = 0;
/** Copias recientes que se recuerdan por canal para descartar las repetidas. */
const DEDUPE_KEEP = 2048;
/** Un par «solo por el repetidor»: oído por él hace menos de esto y por ningún servidor público. */
const RELAY_ONLY_MS = 5000;

/**
 * Canal sobre uno o varios servidores MQTT a la vez (los del transporte, y
 * los que se le sumen después): publica en todos y entrega cada mensaje una
 * sola vez. Las copias de un mensaje firmado se reconocen por su texto exacto
 * (antes, por el par y el número `k`: cualquiera podía adelantarse con esos
 * dos datos y hacer que el de verdad se tirase por repetido); los que van sin
 * firma, por su par y su `k`.
 */
class MqttBus {
  constructor(transport, name) {
    this.transport = transport;
    this.topic = `${TOPIC_PREFIX}/c/${name}`;
    this.fn = null;
    this.links = []; // { client, unsubMsg, unsubState }
    this.seen = new Set();
    this.order = [];
    this.connFns = new Set();
    this.wasOn = false;
    // Por dónde se oye a cada par: { m: último por un servidor público, r: último por el repetidor }
    this.via = new Map();
    this._viaPrune = 0;
    this._pN = 0;
    for (const c of transport.clients) this.attach(c.client);
    transport.buses.add(this);
  }

  /** Suma un servidor más (al conectar tarde o al volver). */
  attach(client) {
    if (this.links.some((l) => l.client === client)) return;
    const unsubMsg = client.onMessage((topic, payload) => {
      if (topic !== this.topic) return;
      let m;
      try {
        m = JSON.parse(payload);
      } catch {
        return;
      }
      const own = !!m && typeof m === 'object' && typeof m.peer === 'string';
      if (own && m.peer !== this.transport.peerId) {
        let v = this.via.get(m.peer);
        if (!v && this.via.size < 512) this.via.set(m.peer, (v = { m: 0, r: 0 }));
        if (!v) {
          /* demasiados pares distintos (alguien inventándoselos): no se apuntan más */
        } else if (client.isRelay) {
          v.r = Date.now();
          // Alguien que solo llega por el repetidor: a ritmo rápido ya
          if (Date.now() - v.m > RELAY_ONLY_MS) client._wake?.();
        } else v.m = Date.now();
      }
      const key = !own ? null : typeof m.s === 'string' ? payload : m.k != null ? `${m.peer}|${m.k}` : null;
      if (key !== null) {
        if (this.seen.has(key)) return;
        this.seen.add(key);
        this.order.push(key);
        if (this.order.length > DEDUPE_KEEP) this.seen.delete(this.order.shift());
      }
      this.fn?.(m);
    });
    const unsubState = client.onState(() => this._state());
    this.links.push({ client, unsubMsg, unsubState });
    client.subscribe(this.topic);
    this._state();
  }

  send(m) {
    const data = JSON.stringify({ ...m, k: ++MSG_SEQ });
    // Por el repetidor: la presencia siempre (así se encuentra a quien solo
    // llega por él) y lo demás solo si hace falta
    // (sin nadie que dependa de él, la presencia periódica va uno de cada tres latidos)
    const relay = this.needsRelay() || m.t === 'hola' || m.t === 'adios' || (m.t === 'p' && this._pN++ % 3 === 0);
    for (const l of this.links) {
      if (!l.client.isConnected || (l.client.isRelay && !relay)) continue;
      l.client.publish(this.topic, data);
    }
  }

  /**
   * ¿Hay que mandarlo todo también por el repetidor? Si no llegamos a ningún
   * servidor público, o si algún par solo se oye por el repetidor (no
   * comparte ningún servidor público con nosotros).
   */
  needsRelay() {
    if (!this.links.some((l) => l.client.isConnected && !l.client.isRelay)) return true;
    const now = Date.now();
    let need = false;
    for (const [peer, v] of this.via) {
      // (solo cuentan los pares del canal: con un nombre inventado, cualquiera
      // nos hacía mandarlo todo por el repetidor de la web)
      if (now - v.r < RELAY_ONLY_MS && now - v.m > RELAY_ONLY_MS && (!this.known || this.known(peer))) need = true;
      else if (now - Math.max(v.r, v.m) > 60000 && now - this._viaPrune > 10000) this.via.delete(peer);
    }
    if (now - this._viaPrune > 10000) this._viaPrune = now;
    return need;
  }

  /** Pares que solo se oyen por el repetidor (diagnóstico). */
  relayOnlyPeers() {
    const now = Date.now();
    return [...this.via].filter(([p, v]) => now - v.r < RELAY_ONLY_MS && now - v.m > RELAY_ONLY_MS && (!this.known || this.known(p))).map(([p]) => p);
  }

  onMessage(fn) {
    this.fn = fn;
  }

  connected() {
    return this.links.some((l) => l.client.isConnected);
  }

  /** Conectado si lo está con al menos un servidor; avisa al cambiar. */
  _state() {
    const on = this.connected();
    if (on === this.wasOn) return;
    this.wasOn = on;
    for (const fn of [...this.connFns]) fn(on);
  }

  onConnection(fn) {
    queueMicrotask(() => fn(this.connected()));
    this.connFns.add(fn);
    return () => this.connFns.delete(fn);
  }

  close() {
    this.transport.buses.delete(this);
    for (const l of this.links) {
      l.unsubMsg();
      l.unsubState();
      l.client.unsubscribe(this.topic);
    }
    this.links = [];
    this.connFns.clear();
    this.fn = null;
  }
}

class LocalTransport {
  constructor(peerId = tabPeerId(), identity = null) {
    this.kind = 'local';
    this.peerId = peerId;
    this.identity = identity;
    this.lobby = new PeerChannel(new LocalBus('vestibulo'), this.peerId, { timeout: LOBBY_TIMEOUT_MS, identity, name: 'vestibulo' });
  }

  async join(name) {
    return new PeerChannel(new LocalBus(`sala:${name}`), this.peerId, { timeout: ROOM_TIMEOUT_MS, identity: this.identity, name: `sala-${name}` });
  }

  close() {
    this.lobby.leave({ now: true });
  }
}

export class MqttTransport {
  constructor(client, brokerIndex, brokerUrl = null, peerId = tabPeerId(), list = BROKERS, identity = null) {
    this.kind = 'mqtt';
    this.identity = identity;
    this.list = list;
    /** El servidor principal (el que va en los enlaces); `clients`, todos a los que está conectado. */
    this.client = client;
    this.clients = [{ client, index: brokerIndex }];
    if (client.isRelay) this._pace(client);
    this.buses = new Set();
    /** Índice en BROKERS (va en el enlace de invitación), -1 si es uno propio (brokerUrl) o RELAY_INDEX (el repetidor). */
    this.brokerIndex = brokerIndex;
    this.brokerUrl = brokerUrl || list[brokerIndex];
    this.peerId = peerId;
    this.closed = false;
    this._retries = new Map();
    this.lobby = new PeerChannel(new MqttBus(this, 'vestibulo'), this.peerId, { timeout: LOBBY_TIMEOUT_MS, identity, name: 'vestibulo' });
  }

  /** Índices de los servidores a los que está conectado ahora. */
  brokers() {
    return this.clients.filter((c) => c.client.isConnected).map((c) => c.index);
  }

  /** Otro servidor que ha respondido: los canales abiertos también lo usan. */
  addClient(client, index) {
    if (this.closed || this.clients.some((c) => c.index === index)) {
      client.close();
      return;
    }
    this.clients.push({ client, index });
    if (client.isRelay) this._pace(client);
    for (const bus of this.buses) bus.attach(client);
  }

  /** El repetidor va a ritmo lento mientras ningún canal dependa de él. */
  _pace(client) {
    client.isSlow = () => ![...this.buses].some((b) => b.needsRelay());
  }

  /** Un servidor que no respondió al principio se vuelve a probar cada 45 s. */
  retryLater(index) {
    const isRelay = index === RELAY_INDEX && !!relayUrl();
    if (this.closed || (!isRelay && (index < 0 || !this.list[index])) || this._retries.has(index)) return;
    const timer = setTimeout(() => {
      this._retries.delete(index);
      if (this.closed || this.clients.some((c) => c.index === index)) return;
      (isRelay ? new RelayClient(relayUrl()) : new MqttClient(this.list[index], { clientId: `trinchera-${this.peerId}-${Math.random().toString(36).slice(2, 6)}` }))
        .connect(5000)
        .then(
          (c) => this.addClient(c, index),
          () => this.retryLater(index),
        );
    }, 45000);
    this._retries.set(index, timer);
  }

  async join(name) {
    return new PeerChannel(new MqttBus(this, `sala-${name}`), this.peerId, { timeout: ROOM_TIMEOUT_MS, identity: this.identity, name: `sala-${name}`, senal: true });
  }

  close() {
    this.closed = true;
    for (const t of this._retries.values()) clearTimeout(t);
    this._retries.clear();
    this.lobby.leave({ now: true });
    for (const c of this.clients) c.client.close();
  }
}

// ------------------------------------------- canal con presencia (común)

/** Pares de los que se recuerda la clave y por dónde iban (también de los que ya se fueron). */
const SIG_KEEP = 256;

/** Lo que se firma: canal, número de canal y de mensaje, tipo, tema, destinatario del saludo y contenido. */
function sigText(name, m, body) {
  return `${JSON.stringify([name, m.ep, m.n, m.t, m.topic ?? null, m.to ?? null, m.re ?? null])}\n${body}`;
}

/** El contenido de un mensaje, tal como se firmó (el mismo texto en quien manda y en quien recibe). */
function bodyOf(m) {
  return m.t === 'adios' ? '' : String(JSON.stringify(m.t === 'e' ? m.data : m.presence));
}

/**
 * Presencia por latidos: cada par repite la suya cada 1,5 s; quien calla más
 * de STALE_MS se marca «reconectando» (stale) y, pasado `timeout`, sale de la
 * lista. Al volver con la misma identidad recupera su sitio.
 *
 * Con `identity` (firma.js) el canal va firmado. Cada mensaje lleva el número
 * de este canal (`ep`), el suyo (`n`) y la firma (`s`), y solo se acepta:
 * - si la firma es de la clave de ese par (su identificador sale de la clave);
 * - si el par ha demostrado que está aquí ahora: al saludarse, cada uno firma
 *   el número de canal del otro, que antes no existía. Sin eso, alguien podría
 *   repetir mensajes viejos de un jugador (su rendición, su despedida);
 * - una sola vez (los repetidos se tiran), y nada de un canal ya cerrado.
 * `name` es el canal: una firma hecha para una sala no vale en otra.
 */
export class PeerChannel {
  /** `senal`: medir mi conexión y contarla con la presencia (en las salas; ver senal.js). `latido`: para las pruebas. */
  constructor(bus, peerId, { timeout = LOBBY_TIMEOUT_MS, identity = null, name = '', senal = false, latido = HEARTBEAT_MS } = {}) {
    this.bus = bus;
    this.peerId = peerId;
    this.timeout = timeout;
    this.identity = identity && identity.id === peerId ? identity : null;
    this.name = name;
    this.ep = this.identity ? nextEpoch() : 0;
    this.sig = new Map(); // par → { key, ep, fresh, lo, hi, seen, told, greeted, bye }
    this._n = 0;
    // Firmar y comprobar es asíncrono: una cola de salida y otra de entrada conservan el orden
    this._tx = Promise.resolve();
    this._rx = Promise.resolve();
    this._rxN = 0;
    this._asked = 0;
    this._bye = null;
    this._byeReady = Promise.resolve();
    this._closing = null;
    this.heardAt = Date.now();
    this.linkAt = Date.now();
    this.checkedAt = Date.now();
    this.awakeAt = 0;
    this.mine = {};
    // Mi señal: cuándo salió cada latido (n → ms) y lo que tardó en volver el eco de los últimos
    this._mide = senal && !!this.identity;
    this._salen = new Map();
    this._medidas = [];
    this._ecoMax = (ECO_MAX_MS * latido) / HEARTBEAT_MS;
    this._pulsoAt = Date.now();
    this._pulso = this._mide ? setInterval(() => this._sinAtasco(), PULSO_MS) : 0;
    this.others = new Map(); // peer → { presence, updatedAt, lastSeen }
    this.topics = new Map(); // tema → Set(fn)
    this.peerFns = new Set();
    this.open = true;
    if (this.identity) {
      // La despedida se firma ya: al cerrar la página no da tiempo
      const bye = { t: 'adios', peer: peerId, ep: this.ep, n: 0 };
      this._byeReady = this.identity.sign(sigText(name, bye, '')).then(
        (s) => {
          this._bye = { ...bye, s };
        },
        () => {},
      );
    }
    bus.known = (peer) => this.others.has(peer);
    bus.onMessage((m) => this._recv(m));
    this._hb = setInterval(() => {
      if (this._mide) this._mira();
      this._send({ t: 'p', presence: this.mine });
      this._expire();
    }, latido);
    // Al volver la conexión, se anuncia de nuevo (los demás responden con la suya).
    // Si el corte era nuestro, los demás no se han ido: se les da margen para
    // volver a dar señales antes de quitarlos de la lista.
    this._unConn = bus.onConnection((on) => {
      if (!on || !this.open) return;
      const grace = Date.now() - STALE_MS - 1;
      for (const info of this.others.values()) info.lastSeen = Math.max(info.lastSeen, grace);
      this._send({ t: 'hola', presence: this.mine }, { pk: true });
    });
    this._onHide = () => this.leave({ now: true });
    if (hasWindow) window.addEventListener('pagehide', this._onHide);
    this._send({ t: 'hola', presence: this.mine }, { pk: true });
  }

  /** `pk`: con mi clave pública (saludos). `to` y `re`: saludo a ese par, firmando su número de canal. */
  _send(m, { pk = false, to = null, re = null } = {}) {
    if (!this.open || this._closing) return;
    const id = this.identity;
    if (!id) {
      this.bus.send({ ...m, peer: this.peerId });
      return;
    }
    // Lo que viaja es una copia de lo firmado (si quien lo manda lo cambia después, la firma sigue valiendo)
    const body = bodyOf(m);
    const out = { ...m, peer: this.peerId, ep: this.ep, n: ++this._n };
    if (m.t === 'e') out.data = body === 'undefined' ? undefined : JSON.parse(body);
    else out.presence = JSON.parse(body);
    if (pk) out.pk = id.pk;
    if (to) {
      out.to = to;
      out.re = re;
    }
    const text = sigText(this.name, out, body);
    this._tx = this._tx
      .then(() => id.sign(text))
      .then(
        (s) => {
          if (!this.open) return;
          // (a solas no se mide: el repetidor pregunta entonces despacio a propósito)
          if (this._mide && m.t === 'p' && this.others.size) this._salen.set(out.n, Date.now());
          this.bus.send({ ...out, s });
        },
        () => {},
      );
  }

  _recv(m) {
    if (!m || typeof m !== 'object' || typeof m.peer !== 'string') return;
    // Lo mío que vuelve del servidor, o lo de otros: mi conexión va bien
    this.linkAt = Date.now();
    if (m.peer === this.peerId) {
      if (m.ep === this.ep) this._vuelve(m.n);
      return;
    }
    if (!this.identity) {
      this._handle(m);
      return;
    }
    if (!isKeyId(m.peer) || typeof m.s !== 'string' || !Number.isSafeInteger(m.ep) || !Number.isSafeInteger(m.n) || typeof m.t !== 'string') return;
    if (this._rxN > 4000) return; // (una avalancha: lo que no quepa se pierde, como en cualquier corte)
    this._rxN++;
    this._rx = this._rx
      .then(() => this._admit(m))
      .then(
        (ok) => {
          this._rxN--;
          if (ok && this.open) this._handle(m);
        },
        () => {
          this._rxN--;
        },
      );
  }

  /** ¿Se acepta este mensaje firmado? (es de quien dice, es de ahora y no está repetido) */
  async _admit(m) {
    let st = this.sig.get(m.peer);
    if (!st) {
      // Su clave viene en su saludo; sin ella, se le pide que salude
      if (typeof m.pk !== 'string') {
        this._ask();
        return false;
      }
      const key = await importPeerKey(m.peer, m.pk);
      if (!key || !this.open) return false;
      st = { key, ep: 0, fresh: false, lo: 0, hi: 0, seen: new Set(), told: 0, greeted: 0, bye: 0 };
      if (this.sig.size >= SIG_KEEP) {
        for (const p of [...this.sig.keys()]) {
          if (!this.others.has(p)) this.sig.delete(p);
          if (this.sig.size < SIG_KEEP) break;
        }
      }
      this.sig.set(m.peer, st);
    }
    if (!(await verifySig(st.key, sigText(this.name, m, bodyOf(m)), m.s)) || !this.open) return false;
    // Es suyo. ¿Y de ahora? Lo de un canal suyo anterior (o ya cerrado) no vale
    if (m.ep < st.ep || m.ep === st.bye) return false;
    if (m.ep > st.ep) Object.assign(st, { ep: m.ep, fresh: false, lo: 0, hi: 0, seen: new Set(), told: 0 });
    const toMe = m.to === this.peerId;
    if (toMe && m.re === this.ep && !st.fresh) {
      // Desde este saludo en adelante: lo que mandó antes no se puede repetir aquí
      st.fresh = true;
      st.lo = m.n - 1;
    }
    if (m.t === 'hola' || (toMe && st.told !== st.ep)) this._greet(m.peer, st);
    if (!st.fresh) {
      if (m.t !== 'hola' && !toMe) this._ask();
      return false;
    }
    if (m.t === 'adios') {
      st.bye = m.ep;
      return true;
    }
    if (m.n <= st.lo || st.seen.has(m.n)) return false;
    st.seen.add(m.n);
    if (m.n > st.hi) st.hi = m.n;
    if (st.seen.size > 1024) {
      const lo = st.hi - 512;
      for (const n of st.seen) if (n <= lo) st.seen.delete(n);
      if (lo > st.lo) st.lo = lo;
    }
    return true;
  }

  /** Saludo a un par: mi presencia y mi clave, firmando su número de canal. */
  _greet(peer, st) {
    const now = Date.now();
    if (st.told === st.ep && now - st.greeted < 1000) return;
    st.told = st.ep;
    st.greeted = now;
    this._send({ t: 'p', presence: this.mine }, { pk: true, to: peer, re: st.ep });
  }

  /** Hay alguien de quien falta la clave o el saludo: se saluda otra vez y todos responden. */
  _ask() {
    const now = Date.now();
    if (now - this._asked < 2000) return;
    this._asked = now;
    this._send({ t: 'hola', presence: this.mine }, { pk: true });
  }

  _handle(m) {
    this.heardAt = Date.now();
    if (m.t === 'p' || m.t === 'hola') {
      const prev = this.others.get(m.peer);
      const presence = m.presence && typeof m.presence === 'object' ? m.presence : {};
      const changed = !prev || JSON.stringify(prev.presence) !== JSON.stringify(presence);
      const wasStale = prev && Date.now() - prev.lastSeen > STALE_MS;
      this.others.set(m.peer, {
        presence: Object.freeze({ ...presence }),
        updatedAt: changed ? Date.now() : prev.updatedAt,
        lastSeen: Date.now(),
      });
      // (con firma, a un «hola» se responde con el saludo: ver _admit)
      if (m.t === 'hola' && !this.identity) this._send({ t: 'p', presence: this.mine });
      if (!prev) this._notify({ joined: [this._peer(m.peer)] });
      else if (changed || wasStale) this._notify({ updated: [this._peer(m.peer)] });
    } else if (m.t === 'adios') {
      if (this.others.delete(m.peer)) this._notify({ left: [{ peer: m.peer, presence: {} }] });
    } else if (m.t === 'e' && typeof m.topic === 'string') {
      const info = this.others.get(m.peer);
      if (info) info.lastSeen = Date.now();
      this._deliver(m.topic, m.data, m.peer, false);
    }
  }

  /** Milisegundos sin oír a nadie del canal (ni latidos ni mensajes). */
  quiet() {
    return Date.now() - this.heardAt;
  }

  /** Milisegundos desde que se comprobó que mi conexión va (llegó algo, aunque sea el eco de lo mío). */
  link() {
    return Date.now() - this.linkAt;
  }

  /** Si la página ha estado atascada, lo que esté esperando su eco no dice nada de la red: no cuenta. */
  _sinAtasco() {
    const now = Date.now();
    if (now - this._pulsoAt > PULSO_MS + ATASCO_MS) this._salen.clear();
    this._pulsoAt = now;
  }

  /** Ha vuelto mi latido `n`. */
  _vuelve(n) {
    this._sinAtasco();
    const salio = this._salen.get(n);
    if (salio === undefined) return;
    this._salen.delete(n);
    this._apunta(Date.now() - salio);
  }

  _apunta(ms) {
    this._medidas.push(ms);
    if (this._medidas.length > MEDIDAS) this._medidas.shift();
  }

  /** Antes de cada latido: los que no han vuelto se dan por perdidos, y mi señal va con la presencia. */
  _mira() {
    const now = Date.now();
    this._sinAtasco();
    if (!this.bus.connected()) this._salen.clear();
    for (const [n, salio] of this._salen) {
      if (now - salio <= this._ecoMax) break;
      this._salen.delete(n);
      this._apunta(Infinity);
    }
    const red = this.senal();
    if (!red || red === this.mine.red) return;
    this.mine = Object.freeze({ ...this.mine, red });
    this._notify({ updated: [this._peer(this.peerId)] });
  }

  /** Mi señal ahora: 3 buena, 2 justa, 1 mala, o null si no se sabe. */
  senal() {
    return nivelDe(this._medidas);
  }

  /** Lo que tarda en ir y volver un mensaje mío (ms), o null si no se sabe. */
  ping() {
    const ms = this._medidas.length ? mediana(this._medidas) : null;
    return Number.isFinite(ms) ? ms : null;
  }

  /** Milisegundos sin oír nada de `peer` (Infinity si no está). */
  silence(peer) {
    const info = this.others.get(peer);
    return info ? Date.now() - info.lastSeen : Infinity;
  }

  _expire() {
    // Sin conexión no sabemos nada de los demás: no se les da por ido
    if (!this.bus.connected()) return;
    const now = Date.now();
    // Hacía mucho que no se repasaba: la página ha estado congelada (un móvil en
    // segundo plano) y no ha podido oír a nadie. Antes, al despertar, todos
    // contaban como idos y quien volvía se quedaba con la partida: ahora el
    // plazo empieza de nuevo
    if (now - this.checkedAt > STALE_MS) this.awakeAt = now;
    this.checkedAt = now;
    const left = [];
    const stale = [];
    for (const [peer, info] of this.others) {
      const quiet = now - Math.max(info.lastSeen, this.awakeAt);
      if (quiet > this.timeout) {
        this.others.delete(peer);
        left.push({ peer, presence: info.presence });
      } else if (quiet > STALE_MS && !info.flagged) {
        info.flagged = true;
        stale.push(this._peer(peer));
      } else if (quiet <= STALE_MS && info.flagged) {
        info.flagged = false;
        stale.push(this._peer(peer));
      }
    }
    if (left.length || stale.length) this._notify({ left, updated: stale });
  }

  _peer(peer) {
    if (peer === this.peerId) {
      return { peer, presence: this.mine, isMe: true, sameTab: true, by: null, kind: 'viewer', guest: false, updatedAt: Date.now(), stale: !this.connected() };
    }
    const info = this.others.get(peer);
    const quiet = info ? Date.now() - info.lastSeen : Infinity;
    return { peer, presence: info ? info.presence : {}, isMe: false, sameTab: false, by: null, kind: 'viewer', guest: false, updatedAt: info ? info.updatedAt : 0, stale: quiet > STALE_MS };
  }

  _deliver(topic, data, peer, mine) {
    const fns = this.topics.get(topic);
    if (!fns) return;
    const msg = { topic, data, peer, isMe: mine, sameTab: mine, by: null, kind: 'viewer', guest: false };
    for (const fn of [...fns]) fn(msg);
  }

  _notify({ joined = [], left = [], updated = [] }) {
    const change = { peers: this.peers(), joined, left, updated };
    for (const fn of [...this.peerFns]) fn(change);
  }

  emit(topic, data) {
    this._send({ t: 'e', topic, data });
    queueMicrotask(() => this._deliver(topic, data, this.peerId, true));
    return Promise.resolve();
  }

  on(topic, fn) {
    if (!this.topics.has(topic)) this.topics.set(topic, new Set());
    this.topics.get(topic).add(fn);
    return () => this.topics.get(topic)?.delete(fn);
  }

  presence(patch) {
    const next = { ...this.mine };
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) delete next[k];
      else next[k] = v;
    }
    this.mine = Object.freeze(next);
    this._send({ t: 'p', presence: this.mine });
    queueMicrotask(() => this._notify({ updated: [this._peer(this.peerId)] }));
    return Promise.resolve();
  }

  peers() {
    return [this._peer(this.peerId), ...[...this.others.keys()].map((p) => this._peer(p))];
  }

  onPeers(fn) {
    this.peerFns.add(fn);
    queueMicrotask(() => fn({ peers: this.peers(), joined: this.peers(), left: [], updated: [] }));
    return () => this.peerFns.delete(fn);
  }

  connected() {
    return this.open && this.bus.connected();
  }

  /** fn(true|false) al conectar o perder la conexión (MQTT); con pestañas, siempre true. */
  onConnection(fn) {
    return this.bus.onConnection(fn);
  }

  _close() {
    this.open = false;
    clearInterval(this._hb);
    clearInterval(this._pulso);
    this._unConn?.();
    if (hasWindow) window.removeEventListener('pagehide', this._onHide);
    this.bus.close();
    this.topics.clear();
    this.peerFns.clear();
  }

  /**
   * Deja el canal avisando a los demás. Con firma, antes sale lo que quedara
   * por firmar (una orden o un aviso mandados justo antes de salir); `now`
   * (al cerrar la página, o al cerrar la conexión entera): ya, con la
   * despedida que se dejó firmada.
   */
  leave({ now = false } = {}) {
    if (!this.open) return Promise.resolve();
    if (!this.identity) {
      this._send({ t: 'adios' });
      this._close();
      return Promise.resolve();
    }
    if (now) {
      if (this._bye) this.bus.send(this._bye);
      this._close();
      return Promise.resolve();
    }
    if (this._closing) return this._closing;
    clearInterval(this._hb);
    clearInterval(this._pulso);
    this.topics.clear();
    this.peerFns.clear();
    this._closing = this._tx
      .then(() => this._byeReady)
      .then(() => {
        if (!this.open) return;
        if (this._bye) this.bus.send(this._bye);
        this._close();
      });
    return this._closing;
  }
}
