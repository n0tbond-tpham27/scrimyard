// Ghosts: a drill or practice run as a short text that friends can paste. Poses only (2 mm, half a degree), thinned so that straight driving costs nothing.
const HEAD = 'SG1', XY = 500, YAW = 100, HZ = 20;                 // units per metre, per radian, ticks per second
const wrapTo = (a, ref) => a + Math.round((ref - a) / (2 * Math.PI)) * 2 * Math.PI;

export class GhostRecorder {
  /** info: {kind:'drill'|'practice', drill, seed, robot, variant, alliance} */
  constructor(info) { this.info = info; this.segs = []; this.next(); }
  /** Start a new round. A practice run has one. */
  next() { this.cur = { raw: [], last: -1 }; this.segs.push(this.cur); }
  /** t = seconds since the round began. Call as often as you like, 20 per second are kept. */
  add(t, pos, yaw) { const c = this.cur, k = Math.round(t * HZ); if (k <= c.last) return; const p = c.raw.at(-1); c.raw.push([k, pos.x, pos.z, p ? wrapTo(yaw, p[3]) : yaw]); c.last = k; }
  /** result: {value, time, medal, name} -> ghost */
  done(result = {}) { return { v: 1, ...this.info, value: 0, time: 0, medal: null, name: '', ...result, segs: this.segs.filter(s => s.raw.length).map(s => thin(s.raw)) }; }
}
/** Drop every sample that a straight line between its neighbours predicts within 8 mm and 2.5 degrees. */
export function thin(raw) {
  if (raw.length < 3) return raw.slice(); const out = [raw[0]]; let a = 0;
  const fits = (i, j) => { const [t0, x0, z0, w0] = raw[i], [t1, x1, z1, w1] = raw[j]; for (let k = i + 1; k < j; k++) { const u = (raw[k][0] - t0) / (t1 - t0); if (Math.hypot(x0 + (x1 - x0) * u - raw[k][1], z0 + (z1 - z0) * u - raw[k][2]) > .008 || Math.abs(w0 + (w1 - w0) * u - raw[k][3]) > .044) return false; } return true; };
  for (let j = 2; j < raw.length; j++) if (j - a > 60 || !fits(a, j)) { a = j - 1; out.push(raw[a]); } out.push(raw.at(-1)); return out;
}
/** Pose at t seconds into a round: {x,z,yaw,done}, or null when there is no such round. */
export function poseAt(g, round, t) {
  const s = g.segs[round]; if (!s?.length) return null; const k = t * HZ; let lo = 0, hi = s.length - 1; if (k >= s[hi][0]) return { x: s[hi][1], z: s[hi][2], yaw: s[hi][3], done: true }; if (k <= s[0][0]) return { x: s[0][1], z: s[0][2], yaw: s[0][3], done: false };
  while (hi - lo > 1) { const m = lo + hi >> 1; if (s[m][0] <= k) lo = m; else hi = m; } const a = s[lo], b = s[hi], u = (k - a[0]) / (b[0] - a[0]); return { x: a[1] + (b[1] - a[1]) * u, z: a[2] + (b[2] - a[2]) * u, yaw: a[3] + (b[3] - a[3]) * u, done: false };
}
export const roundTime = (g, i) => g.segs[i]?.length ? g.segs[i].at(-1)[0] / HZ : 0;
export const ghostKey = g => g.kind === 'drill' ? `${g.drill}:${g.seed}` : 'practice';

// ---- text form ------------------------------------------------------------------------------------------------------
const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const b64 = a => { let s = ''; for (let i = 0; i < a.length; i += 3) { const n = a[i] << 16 | (a[i + 1] || 0) << 8 | (a[i + 2] || 0); s += B[n >> 18] + B[n >> 12 & 63] + (i + 1 < a.length ? B[n >> 6 & 63] : '') + (i + 2 < a.length ? B[n & 63] : ''); } return s; };
const un64 = s => { const o = []; for (let i = 0; i < s.length; i += 4) { const c = [0, 1, 2, 3].map(k => i + k < s.length ? B.indexOf(s[i + k]) : 0), n = c[0] << 18 | c[1] << 12 | c[2] << 6 | c[3]; o.push(n >> 16 & 255); if (i + 2 < s.length) o.push(n >> 8 & 255); if (i + 3 < s.length) o.push(n & 255); } return o; };
const sum = a => { let h = 0x811c9dc5; for (const x of a) h = Math.imul(h ^ x, 0x01000193); return (h >>> 0).toString(36).padStart(7, '0'); };
const zig = v => v < 0 ? -v * 2 - 1 : v * 2, zag = v => v & 1 ? -(v + 1) / 2 : v / 2;

export function encode(g) {
  const o = [], put = v => { v = Math.round(v); while (v > 127) { o.push(v % 128 | 128); v = Math.floor(v / 128); } o.push(v); };
  const head = new TextEncoder().encode(JSON.stringify({ k: g.kind[0], d: g.drill, s: g.seed, r: g.robot, w: g.variant || undefined, a: g.alliance[0], v: g.value, t: g.time, m: g.medal || undefined, n: g.name || undefined })); put(head.length); o.push(...head); put(g.segs.length);
  for (const s of g.segs) { put(s.length); let k = 0, x = 0, z = 0, w = 0; for (const [K, X, Z, W] of s) { const a = Math.round(X * XY), b = Math.round(Z * XY), c = Math.round(W * YAW); put(K - k); put(zig(a - x)); put(zig(b - z)); put(zig(c - w)); k = K; x = a; z = b; w = c; } }
  return `${HEAD}.${b64(o)}.${sum(o)}`;
}
/** Text to ghost. Throws an Error with one plain sentence when the text is not usable. Accepts line breaks and surrounding text. */
export function decode(text) {
  const m = String(text).replace(/\s+/g, '').match(/SG(\d+)\.([\w-]+)\.([a-z0-9]{6,8})/); if (!m) throw Error('No ghost code found in this text.'); if (m[1] !== '1') throw Error('This ghost comes from a newer version.'); if (m[2].length > 60000) throw Error('This ghost is too long.');
  const a = un64(m[2]); if (sum(a) !== m[3]) throw Error('The code is not complete. Copy all of it and try again.'); let i = 0;
  const get = () => { let v = 0, f = 1; for (let n = 0; n < 7; n++) { if (i >= a.length) throw Error('The code is damaged.'); const c = a[i++]; v += (c & 127) * f; if (c < 128) return v; f *= 128; } throw Error('The code is damaged.'); }; const bad = () => { throw Error('The code is damaged.'); };
  const n = get(); if (n > 600 || i + n > a.length) bad(); let h; try { h = JSON.parse(new TextDecoder().decode(new Uint8Array(a.slice(i, i + n)))); } catch { bad(); } i += n; const num = v => typeof v === 'number' && isFinite(v), id = v => typeof v === 'string' && /^[\w-]{1,40}$/.test(v);
  if (!h || !id(h.r) || !['d', 'p'].includes(h.k) || h.k === 'd' && (!id(h.d) || !num(h.s))) bad(); const ns = get(); if (!ns || ns > 12) bad(); const segs = []; let total = 0;
  for (let q = 0; q < ns; q++) { const c = get(); if (!c || (total += c) > 12000) bad(); const s = []; let k = 0, x = 0, z = 0, w = 0; for (let j = 0; j < c; j++) { const dk = get(); if (j && !dk) bad(); k += dk; x += zag(get()); z += zag(get()); w += zag(get()); if (k > HZ * 600 || Math.abs(x) > 2.5 * XY || Math.abs(z) > 2.5 * XY) bad(); s.push([k, x / XY, z / XY, w / YAW]); } segs.push(s); }
  return { v: 1, kind: h.k === 'd' ? 'drill' : 'practice', drill: h.d, seed: h.s, robot: h.r, variant: id(h.w) ? h.w : '', alliance: h.a === 'b' ? 'blue' : 'red', value: num(h.v) ? h.v : 0, time: num(h.t) ? h.t : 0, medal: ['gold', 'silver', 'bronze'].includes(h.m) ? h.m : null, name: String(h.n || '').replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 24), segs };
}
/** Pose t seconds into the whole run. A run of several rounds (an older drill) plays them one after another. */
export function poseOver(g, t) { let i = 0; while (i < g.segs.length - 1 && t > roundTime(g, i) + 1.5) t -= roundTime(g, i++) + 1.5; return poseAt(g, i, t); }
/** The same pose seen from the other ALLIANCE: the FIELD looks the same after half a turn. */
export const fromSide = (p, turn) => p && turn ? { ...p, x: -p.x, z: -p.z, yaw: p.yaw + Math.PI } : p;
export const runLength = g => g.segs.reduce((s, _, i) => s + roundTime(g, i), 0);
