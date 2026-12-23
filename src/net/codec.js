// Wire format. Fixed-point binary in base64: every number is range-limited by its own encoding, so a hostile message can be wrong but never huge or NaN.
import { BALL } from '../shared/constants.js';

export const PROTO = 2;
export const PHASES = ['pre', 'auto', 'transition', 'teleop', 'settle', 'post', 'practice'];
export const KINDS = Object.keys(BALL), STATES = ['free', 'held', 'staged', 'out'];
export const REASONS = ['ok', 'no-hive', 'moving', 'too-close', 'margin', 'too-far', 'low', 'high', 'tipping', 'wrong-side', 'angle', 'blocked', 'other'];
const SCORE = [['auto', 'leave'], ['auto', 'park'], ['auto', 'tip'], ['tele', 'tip'], ['tele', 'cell'], ['tele', 'flowerBottom'], ['tele', 'flower'], ['tele', 'garden'], ['tele', 'park'], [null, 'tips'], [null, 'tipsAuto'], [null, 'foulsFor'], [null, 'fouls'], [null, 'total']];
export const MAX_BALLS = 64, MAX_ROBOTS = 4;

const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', I64 = new Int8Array(128).fill(-1); for (let i = 0; i < 64; i++) I64[A64.charCodeAt(i)] = i;
export function toB64(b, n = b.length) { let s = ''; for (let i = 0; i < n; i += 3) { const k = n - i, v = b[i] << 16 | (k > 1 ? b[i + 1] : 0) << 8 | (k > 2 ? b[i + 2] : 0); s += A64[v >> 18] + A64[v >> 12 & 63] + (k > 1 ? A64[v >> 6 & 63] : '') + (k > 2 ? A64[v & 63] : ''); } return s; }
/** null unless `s` is a short, clean base64url string. */
export function fromB64(s, max = 3000) {
  if (typeof s !== 'string' || s.length > max || s.length % 4 === 1) return null;
  const out = new Uint8Array(s.length * 3 >> 2); let v = 0, bits = 0, o = 0;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i), d = c < 128 ? I64[c] : -1; if (d < 0) return null; v = (v << 6 | d) & 0xffffff; bits += 6; if (bits >= 8) { bits -= 8; out[o++] = v >> bits & 255; } }
  return out;
}
const lim = (v, a, b) => { v = Math.round(v); return v > a ? v < b ? v : b : v <= a ? a : 0; };
class Out {
  constructor(n = 2400) { this.b = new Uint8Array(n); this.v = new DataView(this.b.buffer); this.o = 0; }
  u8(x) { this.v.setUint8(this.o, lim(x, 0, 255)); this.o += 1; } i8(x) { this.v.setInt8(this.o, lim(x, -127, 127)); this.o += 1; }
  u16(x) { this.v.setUint16(this.o, lim(x, 0, 65535)); this.o += 2; } i16(x) { this.v.setInt16(this.o, lim(x, -32767, 32767)); this.o += 2; }
  u32(x) { this.v.setUint32(this.o, x >>> 0); this.o += 4; }
  done() { return toB64(this.b, this.o); }
}
class In {
  constructor(b) { this.v = new DataView(b.buffer, b.byteOffset, b.byteLength); this.o = 0; } // reading past the end throws; decode* catches
  u8() { return this.v.getUint8(this.o++); } i8() { return this.v.getInt8(this.o++); }
  u16() { this.o += 2; return this.v.getUint16(this.o - 2); } i16() { this.o += 2; return this.v.getInt16(this.o - 2); } u32() { this.o += 4; return this.v.getUint32(this.o - 4); }
}
const Q = 511 * Math.SQRT2;
export function packQuat(q) { // smallest three, 10 bits each
  const a = [q.x, q.y, q.z, q.w]; let k = 0; for (let i = 1; i < 4; i++) if (Math.abs(a[i]) > Math.abs(a[k])) k = i;
  const s = a[k] < 0 ? -1 : 1; let v = k; for (let i = 0; i < 4; i++) if (i !== k) v = v * 1024 + lim(a[i] * s * Q, -511, 511) + 511; return v >>> 0;
}
export function unpackQuat(v) {
  const k = v >>> 30, a = [0, 0, 0, 0]; let sh = 20, s = 0; for (let i = 0; i < 4; i++) if (i !== k) { a[i] = ((v >>> sh & 1023) - 511) / Q; s += a[i] * a[i]; sh -= 10; }
  a[k] = Math.sqrt(Math.max(0, 1 - s)); return { x: a[0], y: a[1], z: a[2], w: a[3] };
}
/** int16 difference of wrapping uint16 counters: > 0 when a is newer than b */
export const seqDiff = (a, b) => (a - b << 16) >> 16;

// ---- driver input ------------------------------------------------------------------------------------------------------
// counter, step of the driver's own time from which it holds, NECTAR requests, the command (8 bytes), and up to two commands before it with how many steps earlier they began
const OK = v => Number.isFinite(v) ? v : 0, AXES = ['fwd', 'strafe', 'turn', 'intake', 'turret', 'hood'];
function putCmd(w, c) { for (const k of AXES) w.i8(lim(OK(+c[k]) * 100, -100, 100)); w.u8((c.shoot ? 1 : 0) | (c.spin ? 2 : 0) | (c.autoAim ? 4 : 0) | (c.flower ? 8 : 0)); w.i8(OK(+c.rpmTrim) / 10); }
function getCmd(r) { const c = {}; for (const k of AXES) c[k] = Math.max(-1, Math.min(1, r.i8() / 100)); const f = r.u8(); c.shoot = !!(f & 1); c.spin = !!(f & 2); c.autoAim = !!(f & 4); c.flower = !!(f & 8); c.rpmTrim = r.i8() * 10; return c; }
/** a command as the host will read it */
export const cleanInput = c => { const o = {}, q = v => lim(OK(+v) * 100, -100, 100) / 100; for (const k of AXES) o[k] = q(c[k]); o.shoot = !!c.shoot; o.spin = !!c.spin; o.autoAim = !!c.autoAim; o.flower = !!c.flower; o.rpmTrim = lim(OK(+c.rpmTrim) / 10, -127, 127) * 10; return o; };
export function encodeInput(seq, step, c, nectar = 0, past = []) {
  const w = new Out(48); w.u16(seq & 65535); w.u16(step & 65535); w.u8(nectar & 255); putCmd(w, c); for (const p of past.slice(0, 2)) { w.u8(p.ago); putCmd(w, p.cmd); } return w.done();
}
export const INPUT_MAX = 42; // characters
export function decodeInput(s) {
  const b = fromB64(s, INPUT_MAX); if (!b || b.length < 13 || (b.length - 13) % 9) return null; const r = new In(b), o = { seq: r.u16(), step: r.u16(), nectar: r.u8(), cmd: getCmd(r), past: [] };
  while (r.o < b.length) o.past.push({ ago: r.u8(), cmd: getCmd(r) }); return o;
}

// ---- snapshot --------------------------------------------------------------------------------------------------------
/** s = {seq,t,phase,clock,elapsed,robots:[],hives:[red,blue],score:{red,blue},humans:{red,blue},balls:[]} (see hostLink.js) */
export function encodeSnap(s) {
  const w = new Out(); w.u8(PROTO); w.u16(s.seq & 65535); w.u32(s.t * 1000); w.u8(PHASES.indexOf(s.phase)); w.u16(Number.isFinite(s.clock) ? Math.min(65000, Math.max(0, s.clock * 100)) : 65535); w.u16(s.elapsed * 20);
  const more = s.more !== false; w.u8(s.robots.length | (more ? 128 : 0)); // the score and slow instruments do not travel every time
  for (const r of s.robots) {
    w.u16(r.ack & 65535); const flat = Math.abs(r.y) < 5e-4; w.u8((r.stale ? 1 : 0) | (flat ? 0 : 2)); w.i16(r.x * 1e4); if (!flat) w.i16(r.y * 1e4); w.i16(r.z * 1e4); w.u32(packQuat(r.q)); w.i16(r.vx * 1e3); w.i16(r.vz * 1e3); w.i16(r.wy * 1e3);
    w.u8(r.flags); w.u16(r.rpm); w.i16(r.turret * 100); w.i8(r.intake * 100); w.u8(r.wheels.length << 4 | r.extra.length); for (const o of r.wheels) w.i8(o * 2); for (const a of r.extra) w.i16(a * 1e3);
    if (more) { w.u8(r.battery * 16); w.u8(r.current); w.u16(r.target); w.u8(r.hood * 2); w.u8(Math.max(0, REASONS.indexOf(r.reason))); const e = r.err || [0, 0, 0]; w.i8(e[0] * 1e3); w.i8(e[1] * 1e3); w.i8(e[2] * 1e3); }
  }
  for (const h of s.hives) { w.i16(h.angle * 1e4); w.u8((h.tipping ? 1 : 0) | (h.upSide > 0 ? 2 : 0)); }
  if (more) for (const a of ['red', 'blue']) { const x = s.score[a], hu = s.humans[a]; for (const [g, k] of SCORE) w.u16(g ? x[g][k] : x[k]); w.u8((x.rp.swarm ? 1 : 0) | (x.rp.p1 ? 2 : 0) | (x.rp.p2 ? 4 : 0) | x.rp.win << 4); w.u8(hu.nectarLeft); w.u8(hu.allowance); w.u8(hu.returned || 0); }
  w.u8(s.balls.length);
  for (const b of s.balls) { w.u8(b.id); w.u8(STATES.indexOf(b.state) | KINDS.indexOf(b.kind) << 2 | (b.who == null ? 0 : b.who + 1) << 4 | (b.rest ? 128 : 0)); if (b.state === 'held') { w.i8(b.x * 250); w.u8(b.y * 400); w.i8(b.z * 250); } else { w.i16(b.x * 1e4); w.i16(b.y * 1e4); w.i16(b.z * 1e4); } }
  return w.done();
}
/** null unless it is a whole, sensible snapshot. was: the one before, for what this one leaves out */
export function decodeSnap(str, was = null) {
  const b = fromB64(str); if (!b) return null;
  try {
    const r = new In(b), s = { robots: [], hives: [], score: {}, humans: {}, balls: [] }; if (r.u8() !== PROTO) return null;
    s.seq = r.u16(); s.t = r.u32() / 1000; s.phase = PHASES[r.u8()]; if (!s.phase) return null; s.clock = r.u16(); s.clock = s.clock === 65535 ? Infinity : s.clock / 100; s.elapsed = r.u16() / 20;
    const h = r.u8(), more = !!(h & 128), n = h & 127; if (n < 1 || n > MAX_ROBOTS || !more && was && was.robots.length !== n) return null; s.more = more;
    for (let i = 0; i < n; i++) {
      const o = { ack: r.u16() }, f = r.u8(), p = was?.robots[i]; o.stale = !!(f & 1); o.x = r.i16() / 1e4; o.y = f & 2 ? r.i16() / 1e4 : 0; o.z = r.i16() / 1e4; o.q = unpackQuat(r.u32()); o.vx = r.i16() / 1e3; o.vz = r.i16() / 1e3; o.wy = r.i16() / 1e3;
      o.flags = r.u8(); o.rpm = r.u16(); o.turret = r.i16() / 100; o.intake = r.i8() / 100; o.wheels = []; o.extra = []; const c = r.u8(); for (let k = 0; k < c >> 4; k++) o.wheels.push(r.i8() / 2); for (let k = 0; k < (c & 15); k++) o.extra.push(r.i16() / 1e3);
      if (more) { o.battery = r.u8() / 16; o.current = r.u8(); o.target = r.u16(); o.hood = r.u8() / 2; o.reason = REASONS[r.u8()] || 'other'; o.err = [r.i8() / 1e3, r.i8() / 1e3, r.i8() / 1e3]; } else { o.battery = p?.battery ?? 12.6; o.current = p?.current ?? 0; o.target = p?.target ?? 0; o.hood = p?.hood ?? 0; o.reason = p?.reason ?? 'other'; } s.robots.push(o);
    }
    for (let i = 0; i < 2; i++) { const angle = r.i16() / 1e4, f = r.u8(); s.hives.push({ angle, tipping: !!(f & 1), upSide: f & 2 ? 1 : -1 }); }
    if (!more) { s.score = was?.score || { red: noScore(), blue: noScore() }; s.humans = was?.humans || { red: {}, blue: {} }; }
    else for (const a of ['red', 'blue']) { const x = s.score[a] = { auto: {}, tele: {}, rp: {} }; for (const [g, k] of SCORE) (g ? x[g] : x)[k] = r.u16(); const f = r.u8(); x.rp = { swarm: !!(f & 1), p1: !!(f & 2), p2: !!(f & 4), win: f >> 4 & 3 }; x.rp.total = x.rp.win + x.rp.swarm + x.rp.p1 + x.rp.p2; s.humans[a] = { nectarLeft: r.u8(), allowance: r.u8(), returned: r.u8() }; }
    const nb = r.u8(); if (nb > MAX_BALLS) return null;
    for (let i = 0; i < nb; i++) { const id = r.u8(), f = r.u8(), o = { id, state: STATES[f & 3], kind: KINDS[f >> 2 & 3], who: (f >> 4 & 7) - 1, rest: !!(f & 128) }; if (id >= MAX_BALLS || !o.kind || o.who >= n) return null; if (o.who < 0) o.who = null; if (o.state === 'held') { if (o.who == null) return null; o.x = r.i8() / 250; o.y = r.u8() / 400; o.z = r.i8() / 250; } else { o.x = r.i16() / 1e4; o.y = r.i16() / 1e4; o.z = r.i16() / 1e4; } s.balls.push(o); }
    return s;
  } catch { return null; }
}
const noScore = () => { const x = { auto: {}, tele: {}, rp: { swarm: false, p1: false, p2: false, win: 0, total: 0 } }; for (const [g, k] of SCORE) (g ? x[g] : x)[k] = 0; return x; };
export const FLAG = { enabled: 1, ready: 2, jam: 4, locked: 8, inRange: 16, brownout: 32, solving: 64, over: 128 };

/** What every robot did so far (ui/stats.js, tally), n robots; null unless it is whole and sensible. */
export function readTally(a, n) {
  if (!Array.isArray(a) || a.length !== n) return null; const TOP = [2000, 2000, 2000, 500, 5000, 20, 200], out = [];
  for (const r of a) { if (!Array.isArray(r) || r.length !== 8 || !Array.isArray(r[7]) || r[7].length > 60) return null; for (let i = 0; i < 7; i++) if (!(typeof r[i] === 'number' && r[i] >= 0 && r[i] <= TOP[i])) return null; if (!r[7].every(v => Number.isInteger(v) && v >= 0 && v < 1e6)) return null; out.push([...r.slice(0, 7), r[7].slice()]); } return out;
}

// ---- match events: short JSON arrays [id, time, type, fields] repeated for about a second -------------------------------
const AL = v => v === 'red' || v === 'blue', IDX = v => Number.isInteger(v) && v >= 0 && v < MAX_ROBOTS, INT = v => Number.isInteger(v) && v >= 0 && v < 1e4, NUM = v => typeof v === 'number' && Math.abs(v) < 1e5;
/** Text from another person's page: printable characters only, capped. Always shown with textContent. */
export const cleanText = (v, max) => typeof v === 'string' ? v.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}]/gu, '').replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim().slice(0, max) : '';
const TXT = n => v => typeof v === 'string' && v.length <= n;
const FIELDS = { alliance: AL, robot: IDX, pinner: IDX, pinned: IDX, count: INT, left: INT, tips: INT, rule: TXT(12), level: TXT(12), color: TXT(12), text: TXT(110), phase: v => PHASES.includes(v), clock: NUM, kind: v => KINDS.includes(v), ball: INT, speed: NUM, red: INT, blue: INT, winner: v => AL(v) || v === 'tie', reset: v => v === true };
export const EVENTS = { phase: 1, hiveTip: 1, foul: 1, card: 1, matchEnd: 1, warning: 2, info: 2, humanNectar: 2, pin: 2, jam: 2, place: 3, shot: 3, intake: 3, eject: 3 };
export function packEvent(id, e) {
  if (!Object.hasOwn(EVENTS, e.type)) return null; const f = {};
  for (const k in FIELDS) { let v = e[k]; if (k === 'text' && typeof v === 'string') v = cleanText(v, 110); if (typeof v === 'number' && !Number.isInteger(v)) v = Math.round(v * 100) / 100; if (v !== undefined && FIELDS[k](v)) f[k] = v; }
  return [id, Math.round(e.t * 1000), e.type, f];
}
export function readEvent(a) {
  if (!Array.isArray(a) || !Number.isInteger(a[0]) || !Number.isFinite(a[1]) || typeof a[2] !== 'string' || !Object.hasOwn(EVENTS, a[2])) return null;
  const e = { id: a[0], t: a[1] / 1000, type: a[2] }, f = a[3]; if (f && typeof f === 'object') for (const k in FIELDS) if (Object.hasOwn(f, k) && FIELDS[k](f[k])) e[k] = k === 'text' ? cleanText(f[k], 110) : f[k]; return e;
}
