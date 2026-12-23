// Room codes and the lock made from them. A code is eight signs out of 28 (no vowels, so no words; no 0, 1, I, L, O), 2^38 possibilities. Two keys are made from it, slowly on purpose
// (PBKDF2): the address of the room at the meeting points, and the key that locks every message there. Whoever does not have the code sees neither who plays nor what the message says.
const SIGNS = 'BCDFGHJKMNPQRSTVWXYZ23456789', ROUNDS = 600000, enc = new TextEncoder(), dec = new TextDecoder();
export const CODE_LENGTH = 8;
export const bytes = n => crypto.getRandomValues(new Uint8Array(n)), hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
/** A code nobody can guess: every sign equally likely. */
export function newRoomCode(rnd = bytes) { let s = ''; while (s.length < CODE_LENGTH) for (const b of rnd(16)) if (b < 252 && s.length < CODE_LENGTH) s += SIGNS[b % 28]; return s; }
/** What somebody typed or pasted, a whole link included: capital letters, only signs that exist. */
export const cleanRoomCode = s => { s = String(s ?? '').slice(0, 400); const m = /[#&?]join=([^&\s]+)/i.exec(s); return (m ? m[1] : s).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/[^BCDFGHJKMNPQRSTVWXYZ2-9]/g, '').slice(0, CODE_LENGTH); };
export const showCode = c => c.slice(0, 4) + '-' + c.slice(4);

const cache = new Map();
/** {inbox, pass, key}: address of the host at the meeting points, the word that keeps it his, and the key for seal() and open(). */
export function roomKeys(code) {
  if (!cache.has(code)) cache.set(code, (async () => {
    const S = crypto.subtle, salt = enc.encode('scrimyard friends 1'), slow = await S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, await S.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']), 256);
    const b = new Uint8Array(await S.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode('room') }, await S.importKey('raw', slow, 'HKDF', false, ['deriveBits']), 512));
    return { inbox: hex(b.subarray(0, 16)), pass: hex(b.subarray(16, 32)), key: await S.importKey('raw', b.subarray(32, 64), 'AES-GCM', false, ['encrypt', 'decrypt']) };
  })()); return cache.get(code);
}
export const toText = b => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
/** null unless s is a clean, short base64url text */
export function fromText(s, max = 4000) { if (typeof s !== 'string' || !s || s.length > max || !/^[\w-]+$/.test(s) || s.length % 4 === 1) return null; try { return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); } catch { return null; } }
/** Locks a small object. to: the address it is sent to; it counts into the lock, so a relay cannot send a message on to somebody else. */
export async function seal(key, obj, to) { const iv = bytes(12), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(to) }, key, enc.encode(JSON.stringify(obj)))), b = new Uint8Array(12 + c.length); b.set(iv); b.set(c, 12); return toText(b); }
/** The object, or null when it was not locked with this key, for this address. Never throws. */
export async function open(key, text, to) { const b = fromText(text); if (!b || b.length < 30) return null; try { const o = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: enc.encode(to) }, key, b.subarray(12)))); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch { return null; } }
