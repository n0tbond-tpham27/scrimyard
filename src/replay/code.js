// A film as bytes (for storage) and as text (for friends): SV1.<data>.<checksum>. with a point at the end. Everything that comes from outside is checked number by number, because a friend's file may be cut, changed or made up.
import { print, to64, from64, pipe } from '../ranked/replay.js';
import { pack as packLog, unpack as unpackLog, COLS, HZ, HEAD, SIDE, FLAG, RES, SRC } from '../analysis/recorder.js';
import { Reader, RATE, JUMP, stepAt } from './track.js';
import { FILM_V, DO, GONE } from './film.js';

export const MAX_TEXT = 600000, MAX_BYTES = 3 << 20;               // characters of a code, bytes after unpacking. A match takes about 50,000 characters.
const END = 60 * 1200, KEYS = 200000, ID = /^[\w.:-]{1,48}$/, LEVELS = ['rookie', 'regional', 'worlds', 'idle'];

// ---- numbers as bytes -------------------------------------------------------------------------------------------------
class Out { constructor() { this.b = new Uint8Array(1 << 16); this.n = 0; } byte(v) { if (this.n === this.b.length) { const c = new Uint8Array(this.n * 2); c.set(this.b); this.b = c; } this.b[this.n++] = v; } num(v) { while (v > 127) { this.byte(v % 128 | 128); v = Math.floor(v / 128); } this.byte(v); } diff(v) { this.num(v < 0 ? -v * 2 - 1 : v * 2); } done() { return this.b.slice(0, this.n); } }
class In { constructor(b) { this.b = b; this.i = 0; } byte() { if (this.i >= this.b.length) throw new Error('cut'); return this.b[this.i++]; } num() { let v = 0, f = 1; for (let k = 0; k < 6; k++) { const c = this.byte(); v += (c & 127) * f; if (c < 128) return v; f *= 128; } throw new Error('long'); } diff() { const v = this.num(); return v & 1 ? -(v + 1) / 2 : v / 2; } }
function putTrack(o, t) { const n = t.K.length; o.num(n); let p = 0; for (let i = 0; i < n; i++) { o.num(t.K[i] - p); p = t.K[i]; } for (let i = 0; i < n; i++) o.byte(t.M[i] | t.S[i] << 2); for (const V of t.V) { let a = 0; for (let i = 0; i < n; i++) { o.diff(V[i] - a); a = V[i]; } } }
function getTrack(q, unit, fall, max, end, modes = 1) {
  const n = q.num(); if (!n || n > KEYS || (q.keys = (q.keys || 0) + n) > KEYS) throw new Error('keys'); const K = new Int32Array(n), M = new Uint8Array(n), S = new Uint8Array(n), V = unit.map(() => new Int32Array(n)); let p = 0;
  for (let i = 0; i < n; i++) { p += q.num(); if (p > end || i && p <= K[i - 1]) throw new Error('time'); K[i] = p; } for (let i = 0; i < n; i++) { const b = q.byte(); M[i] = b & 3; S[i] = b >> 2; if (M[i] > JUMP || !i && M[i] !== JUMP || M[i] === 1 && fall < 0 || S[i] >= modes && S[i] !== GONE || S[i] === GONE && modes === 1 || i && M[i] !== JUMP && S[i] !== S[i - 1]) throw new Error('kind'); }
  V.forEach((v, c) => { let a = 0; const m = max[c] / unit[c]; for (let i = 0; i < n; i++) { a += q.diff(); if (!(Math.abs(a) <= m)) throw new Error('far'); v[i] = a; } }); return { unit, fall, K, M, S, V };
}
function putSteps(o, s) { o.num(s.K.length); let p = 0; for (const k of s.K) { o.num(k - p); p = k; } for (const v of s.V) o.num(v); }
function getSteps(q, max, end) { const n = q.num(); if (!n || n > KEYS || (q.keys = (q.keys || 0) + n) > KEYS) throw new Error('keys'); const K = new Int32Array(n), V = new Int32Array(n); let p = 0; for (let i = 0; i < n; i++) { p += q.num(); if (p > end || i && p <= K[i - 1]) throw new Error('time'); K[i] = p; } for (let i = 0; i < n; i++) { V[i] = q.num(); if (V[i] > max) throw new Error('value'); } return { K, V }; }
const U = { pose: [.001, .001, .002], lean: [.001, .002, .002, .002], rpm: [20], part: [.01], ball: [.001, .001, .001], hive: [.001] }, FAR = { pose: [4, 4, 2000], lean: [4, 1.1, 1.1, 1.1], rpm: [30000], part: [5000], ball: [30, 30, 30], hive: [1.6] };

/** film: what Camera.finish() gives, with head (who played) and log (of the analysis). All as bytes, not yet packed. own: for the player's own store, with what the hands did (src/driving/hands.js); a shared replay never has that. */
export function toBytes(film, head = film.head, own = false) {
  const o = new Out(), { F, ...log } = film.log, h = { v: FILM_V, ...head, t0: film.t0, end: film.end, balance: film.balance, parts: film.robots.map(r => r.parts.map(p => p.s)), kinds: film.balls.map(b => b.kind), ids: film.balls.map(b => b.id), log: packLog({ ...log, F: new Int16Array(0) }), ...(own && film.hands ? { hands: film.hands } : null) }; // the poses of the log are in the film already: frames() makes them again
  putSteps(o, film.score); for (const t of film.hives) putTrack(o, t); for (const r of film.robots) { putTrack(o, r.pose); putTrack(o, r.lean); putTrack(o, r.rpm); putSteps(o, r.act); for (const p of r.parts) putTrack(o, p.t); } for (const b of film.balls) putTrack(o, b.t);
  const j = new TextEncoder().encode(JSON.stringify(h)), d = o.done(), b = new Uint8Array(8 + j.length + d.length); b.set([83, 86, 49, 10]); new DataView(b.buffer).setUint32(4, j.length); b.set(j, 8); b.set(d, 8 + j.length); return b;
}
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), num = v => typeof v === 'number' && Number.isFinite(v), int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').slice(0, n) : '';
/** The head, only what we know and only in the form we know. */
function goodHead(h) {
  if (!isObj(h) || h.v !== FILM_V) throw new Error('version'); if (!Array.isArray(h.robots) || !h.robots.length || h.robots.length > 8 || !int(h.end, 60, END) || !num(h.t0) || h.t0 < 0 || h.t0 > h.end) throw new Error('head');
  const robots = h.robots.map(r => { if (!isObj(r) || !ID.test(r.id) || ![0, 1].includes(r.a) || ![1, 2].includes(r.slot)) throw new Error('robot'); return { id: r.id, a: r.a, slot: r.slot, name: str(r.name, 40) || r.id, plate: str(r.plate, 12), by: r.by === 'bot' ? 'bot' : 'person', ...(typeof r.variant === 'string' && ID.test(r.variant) ? { variant: r.variant } : null), ...(LEVELS.includes(r.level) ? { level: r.level } : null), ...(num(r.strength) && r.strength >= 0 && r.strength <= 4 ? { strength: r.strength } : null), ...(['offense', 'defense'].includes(r.style) ? { style: r.style } : null) }; });
  return { v: FILM_V, id: str(h.id, 40), at: num(h.at) ? h.at : 0, kind: str(h.kind, 20), seed: int(h.seed, 0, 4294967295) ? h.seed : 1, cal: ['official', 'loose', 'varied'].includes(h.cal) ? h.cal : 'official', me: int(h.me, -1, robots.length - 1) ? h.me : -1, robots, ...(h.thin ? { thin: true } : null) };
}
/** The log of the analysis, checked as deep as the analysis reads it. */
export function goodLog(l, n) {
  if (!l || l.n !== n || !Array.isArray(l.robots) || l.robots.length !== n) throw new Error('log'); const list = (v, max, f) => { if (!Array.isArray(v) || v.length > max || !v.every(f)) throw new Error('log'); return v; }, t = v => num(v) && v >= 0 && v < 1300, ri = v => int(v, 0, n - 1);
  list(l.phases, 12, p => Array.isArray(p) && num(p[0]) && int(p[1], 0, 6)); list(l.S, 1300, r => r.every(num)); list(l.shots, 3000, s => isObj(s) && t(s.t) && ri(s.r) && RES.includes(s.res) && ['x', 'z', 'v', 'd', 'ang', 'load', 'near', 'w', 'up', 'k'].every(k => num(s[k]))); list(l.gets, 3000, g => isObj(g) && t(g.t) && ri(g.r) && SRC.includes(g.src));
  list(l.tips, 300, q => isObj(q) && t(q.t) && [0, 1].includes(q.a) && Array.isArray(q.by) && q.by.length === n && q.by.every(num) && num(q.m)); list(l.calls, 500, c => isObj(c) && t(c.t) && int(c.r, -1, n - 1) && [0, 1].includes(c.a) && num(c.pts)); for (const c of l.calls) { c.text = str(c.text, 200); c.rule = str(c.rule, 12); } list(l.more, 3000, Array.isArray);
  if (!isObj(l.score)) throw new Error('log'); for (const a of ['red', 'blue']) if (!isObj(l.score[a]) || !int(l.score[a].total, 0, 1023)) throw new Error('log'); for (const r of l.robots) if (!isObj(r) || !ID.test(r.id) || ![0, 1].includes(r.a)) throw new Error('log'); if (!int(l.me, -1, n - 1)) l.me = -1; return l;
}
export function fromBytes(b) {
  if (b.length < 20 || b[0] !== 83 || b[1] !== 86) throw new Error('start'); if (b[2] !== 49) throw new Error('version'); const n = new DataView(b.buffer, b.byteOffset).getUint32(4); if (n > b.length - 8 || n > 1 << 20) throw new Error('head'); const raw = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + n))), head = goodHead(raw), end = raw.end, N = head.robots.length, q = new In(b.subarray(8 + n));
  if (!Array.isArray(raw.parts) || raw.parts.length !== N || !raw.parts.every(l => Array.isArray(l) && l.length < 12 && l.every(s => /^[\w:]{1,16}$/.test(s))) || !Array.isArray(raw.kinds) || raw.kinds.length > 80 || !raw.kinds.every(k => int(k, 0, 2)) || !Array.isArray(raw.ids) || raw.ids.length !== raw.kinds.length || !raw.ids.every(k => int(k, 0, 1e6))) throw new Error('head');
  const film = { v: FILM_V, t0: raw.t0, end, balance: [0, 1].map(i => num(raw.balance?.[i]) && raw.balance[i] > .01 && raw.balance[i] < 1 ? raw.balance[i] : .046), score: getSteps(q, 1048575, end), hives: [0, 1].map(() => getTrack(q, U.hive, -1, FAR.hive, end)) };
  film.robots = raw.parts.map(l => ({ pose: getTrack(q, U.pose, -1, FAR.pose, end), lean: getTrack(q, U.lean, -1, FAR.lean, end), rpm: getTrack(q, U.rpm, -1, FAR.rpm, end), act: getSteps(q, 1023, end), parts: l.map(s => ({ s, t: getTrack(q, U.part, -1, FAR.part, end) })) }));
  film.balls = raw.kinds.map((kind, i) => ({ id: raw.ids[i], kind, t: getTrack(q, U.ball, 1, FAR.ball, end, N + 1) })); if (q.i !== q.b.length) throw new Error('rest');
  film.log = goodLog(unpackLog(raw.log), N); film.head = head; film.log.F = frames(film); if (typeof raw.hands === 'string' && /^[\w-]{1,200000}$/.test(raw.hands)) film.hands = raw.hands; return film;
}
/** The poses that the analysis wants, 5 a second, on an exact grid. */
export function frames(film) {
  const N = film.robots.length, w = N * COLS, T = Math.max(0, (film.end - film.t0) / RATE), nf = Math.floor(T * HZ) + 1, F = new Int16Array(nf * w), P = film.robots.map(r => new Reader(r.pose)), B = film.balls.map(b => new Reader(b.t)), A = film.log?.robots || film.head.robots;
  for (let f = 0; f < nf; f++) { const k = film.t0 + f * RATE / HZ, o = f * w; for (const b of B) { const m = b.mode(k); if (m > 0 && m !== GONE) F[o + (m - 1) * COLS + 3]++; } const at = P.map(p => p.at(k).slice()); for (let i = 0; i < N; i++) { const p = at[i], a = film.robots[i].act, v = a.V[Math.max(0, stepAt(a, k))]; let g = (v & DO.on ? FLAG.on : 0) | (v & DO.shoot ? FLAG.shoot : 0) | (v & DO.spin ? FLAG.spin : 0) | (v & DO.aim ? FLAG.locked : 0) | (v & DO.range ? FLAG.range : 0) | (v & DO.intake ? FLAG.intake : 0) | (v & DO.jam ? FLAG.jam : 0) | (v & DO.flower ? FLAG.flower : 0); for (let j = 0; j < N; j++) if (A[j].a !== A[i].a && Math.hypot(at[j][0] - p[0], at[j][1] - p[1]) < .72) g |= FLAG.near; const y = Math.atan2(Math.sin(p[2]), Math.cos(p[2])); F[o + i * COLS] = Math.round(p[0] * 1000); F[o + i * COLS + 1] = Math.round(p[1] * 1000); F[o + i * COLS + 2] = Math.round(y * 100); F[o + i * COLS + 4] = g; } }
  return F;
}

/** Who played, from a running match. names, plates: as shown on screen; me: the player's robot, or -1. */
export function headOf(sim, { me = 0, names = [], plates = [], id = '', at = 0, kind = '', seed = 1 } = {}) { return { v: FILM_V, id, at, kind, seed, cal: sim.options?.hiveCalibration || 'official', me, robots: sim.robots.map((r, i) => ({ id: r.spec.id, ...(r.spec.variant ? { variant: r.spec.variant } : null), a: r.alliance === 'red' ? 0 : 1, slot: r.slot, name: names[i] || r.spec.id, plate: plates[i] || '', by: r.controller === 'bot' ? 'bot' : 'person', ...(r.bot ? { level: r.bot.level, strength: r.bot.strength, style: r.bot.style } : null) })) }; }

// ---- packed -----------------------------------------------------------------------------------------------------------
export const squash = b => pipe(b, new CompressionStream('deflate-raw'), MAX_BYTES * 4);
export const unsquash = b => pipe(b, new DecompressionStream('deflate-raw'), MAX_BYTES); // stops there: a small file must not unfold into gigabytes
/** Bytes for the store. */
export const save = film => squash(toBytes(film, film.head, true));
export const load = async bytes => fromBytes(await unsquash(bytes));

/** For friends: what the match needs and nothing about you: no date, no names of other players, only robots, stations and the number you typed yourself. */
export function clean(head) { return { ...head, id: '', at: 0, robots: head.robots.map((r, i) => ({ ...r, plate: r.by === 'person' && i !== head.me ? '' : r.plate, name: r.id })) }; }
export async function encode(film) { const s = to64(await squash(toBytes(film, clean(film.head)))); return `SV1.${s}.${print(s)}.`; /* the last point: text that follows is not part of it */ }
/** Text to film. Throws one plain sentence. Spaces and line breaks in the text do not matter. */
export async function decode(text) {
  text = String(text); if (text.length > MAX_TEXT * 1.2) throw new Error('This text is too long for a replay.'); const m = /SV(\d+)\.([\w-]+)(?:\.(\w+)\.)?/.exec(text.replace(/\s+/g, '')); if (!m) throw new Error('No replay found in this text. It starts with SV1.'); if (m[1] !== '1') throw new Error('This replay comes from a newer version of the game.');
  if (m[2].length > MAX_TEXT) throw new Error('This text is too long for a replay.'); if (print(m[2]) !== m[3]) throw new Error('The replay is damaged: a part is missing or changed. Copy or save it again.');
  let f; try { f = await load(from64(m[2])); } catch (e) { throw new Error(e.message === 'version' ? 'This replay comes from another version of the game.' : 'The replay is damaged and cannot be shown.'); } f.head.at = 0; f.head.shared = true; return f;
}
