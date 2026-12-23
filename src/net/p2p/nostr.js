// The little of Nostr that a meeting point needs: a throw-away key and signed short-lived events (NIP-01, BIP-340). The signature is only there because relays ask for one:
// what protects a message is seal() in code.js. So this does not have to be fast or hide its timing.
const P = 2n ** 256n - 2n ** 32n - 977n, N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n, G = [0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n, 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n];
const mod = (a, m = P) => (a %= m) < 0n ? a + m : a, enc = new TextEncoder(), num = b => BigInt('0x' + hex(b)), raw = n => Uint8Array.from(n.toString(16).padStart(64, '0').match(/../g), x => parseInt(x, 16));
const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join(''), sha = async (...l) => { const b = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of l) { b.set(x, o); o += x.length; } return new Uint8Array(await crypto.subtle.digest('SHA-256', b)); };
const tagged = async (tag, ...l) => { const t = await sha(enc.encode(tag)); return sha(t, t, ...l); };
function inv(a) { let [x, y, u, v] = [mod(a), P, 1n, 0n]; while (x) { const q = y / x; [x, y] = [y - q * x, x]; [u, v] = [v - q * u, u]; } return mod(v); }
// points as X:Y:Z with x = X/Z^2, y = Y/Z^3
const twice = ([X, Y, Z]) => { const a = X * X % P, b = Y * Y % P, c = b * b % P, d = mod(2n * ((X + b) * (X + b) - a - c)), e = 3n * a % P, x = mod(e * e - 2n * d); return [x, mod(e * (d - x) - 8n * c), 2n * Y * Z % P]; };
const add = (p, q) => { if (!p) return q; if (!q) return p; const [X, Y, Z] = p, [U, V, W] = q, z = Z * Z % P, w = W * W % P, u = X * w % P, v = U * z % P, s = Y * w % P * W % P, t = V * z % P * Z % P, h = mod(v - u), r = mod(t - s); if (!h) return r ? null : twice(p); const hh = h * h % P, k = hh * h % P, a = u * hh % P, x = mod(r * r - k - 2n * a); return [x, mod(r * (a - x) - s * k), h * Z % P * W % P]; };
function times(k) { let r = null, p = [...G, 1n]; for (; k; k >>= 1n) { if (k & 1n) r = add(r, p); p = twice(p); } const z = inv(r[2]), zz = z * z % P; return [r[0] * zz % P, r[1] * zz % P * z % P]; }
/** BIP-340: {pub(), sign(32 bytes, 32 random bytes)}, both as hex text */
export function signer(secret) {
  let d = num(secret); if (!d || d >= N) throw new Error('bad key'); const p = times(d); if (p[1] & 1n) d = N - d; const px = raw(p[0]);
  return { pub: hex(px), async sign(m, aux) { const t = raw(d), h = await tagged('BIP0340/aux', aux); for (let i = 0; i < 32; i++) t[i] ^= h[i]; let k = mod(num(await tagged('BIP0340/nonce', t, px, m)), N); if (!k) throw new Error('bad nonce'); const r = times(k); if (r[1] & 1n) k = N - k; const rx = raw(r[0]), e = mod(num(await tagged('BIP0340/challenge', rx, px, m)), N); return hex(rx) + hex(raw(mod(k + e * d, N))); } };
}
export const KIND = 21736; // short-lived: relays pass it on and do not keep it
export async function event(who, to, content, now = Date.now()) {
  const created_at = Math.floor(now / 1000), tags = [['x', to]], id = await sha(enc.encode(JSON.stringify([0, who.pub, created_at, KIND, tags, content])));
  return { id: hex(id), pubkey: who.pub, created_at, kind: KIND, tags, content, sig: await who.sign(id, crypto.getRandomValues(new Uint8Array(32))) };
}
