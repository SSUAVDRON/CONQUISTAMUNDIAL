// Identidad de cada página en la red: un par de claves (ECDSA P-256, WebCrypto).
// En los servidores públicos cualquiera que conozca el canal puede publicar;
// con esto, cada mensaje va firmado por su autor y los demás comprueban la
// firma. El identificador de cada par sale de su clave pública, así que nadie
// puede hacerse pasar por otro sin su clave privada (que no sale de la página).

const ALG = { name: 'ECDSA', namedCurve: 'P-256' };
const SIG = { name: 'ECDSA', hash: 'SHA-256' };
const enc = new TextEncoder();
const subtle = () => globalThis.crypto?.subtle || null;

/** Forma de un identificador sacado de una clave: «K» y 15 caracteres (72 bits de su huella). */
const KEY_ID = /^K[0-9a-z]{15}$/;
export function isKeyId(id) {
  return typeof id === 'string' && KEY_ID.test(id);
}

function b64(bytes) {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function unb64(text) {
  const bin = atob(String(text).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Identificador de una clave pública (sus bytes en crudo). */
async function idOf(raw) {
  const h = new Uint8Array(await subtle().digest('SHA-256', raw));
  let id = 'K';
  for (let i = 0; i < 9; i += 3) id += ((h[i] << 16) | (h[i + 1] << 8) | h[i + 2]).toString(36).padStart(5, '0');
  return id;
}

/**
 * Identidad nueva, o la guardada (`saved`: lo que devolvió `save()`, para
 * volver a entrar en una partida tras recargar). null si el navegador no tiene
 * WebCrypto (páginas sin HTTPS): entonces la red va sin firmar, como antes.
 */
export async function createIdentity(saved = null) {
  const s = subtle();
  if (!s) return null;
  try {
    let priv;
    let pub;
    if (saved && typeof saved === 'object' && typeof saved.d === 'string') {
      priv = await s.importKey('jwk', { ...saved, key_ops: ['sign'] }, ALG, true, ['sign']);
      const { kty, crv, x, y } = saved;
      pub = await s.importKey('jwk', { kty, crv, x, y, key_ops: ['verify'] }, ALG, true, ['verify']);
    } else {
      const pair = await s.generateKey(ALG, true, ['sign', 'verify']);
      priv = pair.privateKey;
      pub = pair.publicKey;
    }
    const raw = new Uint8Array(await s.exportKey('raw', pub));
    return {
      id: await idOf(raw),
      pk: b64(raw),
      sign: async (text) => b64(await s.sign(SIG, priv, enc.encode(text))),
      /** Para guardarla en esta pestaña (sessionStorage) y recuperar el sitio tras recargar. */
      save: async () => {
        const { kty, crv, x, y, d } = await s.exportKey('jwk', priv);
        return { kty, crv, x, y, d };
      },
    };
  } catch {
    return null;
  }
}

/** La clave pública `pk` de un par, lista para comprobar firmas; null si no es la de ese identificador. */
export async function importPeerKey(id, pk) {
  const s = subtle();
  if (!s || !isKeyId(id) || typeof pk !== 'string' || pk.length > 100) return null;
  try {
    const raw = unb64(pk);
    if (raw.length !== 65 || (await idOf(raw)) !== id) return null;
    return await s.importKey('raw', raw, ALG, false, ['verify']);
  } catch {
    return null;
  }
}

/** ¿Es `sig` la firma de `text` con esa clave? */
export async function verifySig(key, text, sig) {
  if (!key || typeof sig !== 'string' || sig.length > 100) return false;
  try {
    return await subtle().verify(SIG, key, unb64(sig), enc.encode(text));
  } catch {
    return false;
  }
}
