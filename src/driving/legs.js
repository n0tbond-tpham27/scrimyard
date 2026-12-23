// A film cut into drives. One drive goes from one event to the next: from a pickup or the last shot of a load to the next pickup ("ball"), from the last pickup to the shooting place ("shot"), from the last shot to the LOADING ZONE ("park").
// Everything is measured from the film (30 poses a second within 6 mm) and the log of the analysis. Headless.
import { Reader, RATE, stepAt } from '../replay/track.js';
import { DO, GONE } from '../replay/film.js';
import { cycles, teleop } from '../analysis/cycles.js';
import { facts, solids, Roads, least } from './plan.js';
import { handsOf } from './hands.js';

export const DT = .05, NEAR = .72, MOVE = .06, FAR = .5;           // s between two looks; m between robot centres that counts as "an opponent next to you" (as in the analysis); m/s below which a robot stands; m from which a drive is long enough to be judged
export const sum = (l, f = x => x) => l.reduce((s, x) => s + f(x), 0), median = l => { if (!l.length) return null; const s = [...l].sort((a, b) => a - b), k = (s.length - 1) / 2; return (s[Math.floor(k)] + s[Math.ceil(k)]) / 2; }, quant = (l, q) => { const s = [...l].sort((a, b) => a - b), k = (s.length - 1) * q, i = Math.floor(k); return s.length ? s[i] + ((s[i + 1] ?? s[i]) - s[i]) * (k - i) : null; };

/** Poses of TELEOP every DT seconds, for robot me and all others. Second s of the log is index (s - t0) / DT. */
export function read(film, me, spec, fd) {
  const { log } = film, T = teleop(log); if (!T || !film.robots[me]) return null; const n = Math.floor((T[1] - T[0]) / DT) + 1, N = film.robots.length, P = film.robots.map(r => new Reader(r.pose)), F = () => new Float32Array(n), s = { film, log, me, spec, T, t0: T[0], t1: T[1], n, N, a: log.robots[me].a, x: F(), z: F(), yaw: F(), v: F(), w: F(), act: new Uint16Array(n), near: new Uint8Array(n), all: film.robots.map(() => [F(), F()]), f: facts(spec), fd, S: solids(fd), hands: me === film.head.me ? handsOf(film.hands) : null };
  const A = film.robots[me].act, k = i => film.t0 + (T[0] + i * DT) * RATE; let q = 0;
  for (let i = 0; i < n; i++) { const kk = k(i); for (let r = 0; r < N; r++) { const p = P[r].at(kk); s.all[r][0][i] = p[0]; s.all[r][1][i] = p[1]; if (r === me) { s.x[i] = p[0]; s.z[i] = p[1]; s.yaw[i] = p[2]; } } while (q + 1 < A.K.length && A.K[q + 1] <= kk) q++; s.act[i] = A.V[q]; }
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2), h = (b - a) * DT || 1; s.v[i] = Math.hypot(s.x[b] - s.x[a], s.z[b] - s.z[a]) / h; s.w[i] = (s.yaw[b] - s.yaw[a]) / h; for (let r = 0; r < N; r++) if (log.robots[r].a !== s.a && Math.hypot(s.all[r][0][i] - s.x[i], s.all[r][1][i] - s.z[i]) < NEAR) s.near[i] = 1; }
  s.at = t => Math.max(0, Math.min(n - 1, Math.round((t - s.t0) / DT))); s.t = i => s.t0 + i * DT; s.doing = (i, bit) => (s.act[i] & bit) > 0; s.k = k; const cache = new Map();
  /** The FIELD for this robot while it drives from i to j: robots that do not move in that time stand in the way. */
  s.roads = (i, j) => { const box = [...s.S.bars]; let key = ''; for (let r = 0; r < N; r++) { if (r === me) continue; const [X, Z] = s.all[r]; let far = 0; for (let q = i; q <= j; q += 4) far = Math.max(far, Math.hypot(X[q] - X[i], Z[q] - Z[i])); if (far < .1 && j - i > 10) { const e = facts(film.specs?.[r] || spec).inner * .95; box.push([X[i], Z[i], e, e]); key += `${r}:${Math.round(X[i] * 20)},${Math.round(Z[i] * 20)};`; } } if (!cache.has(key)) cache.set(key, new Roads(box, s.f.inner, s.S.half)); return cache.get(key); };
  s.balls = film.balls.map(b => new Reader(b.t)); s.kinds = film.balls.map(b => b.kind); s.hive = new Reader(film.hives[s.a]); return s;
}
/** Metres driven from i to j. Trembling of a robot that stands is not driving. */
export const metres = (s, i, j) => { let m = 0; for (let q = i; q < j; q++) if (s.v[q] > MOVE) m += Math.hypot(s.x[q + 1] - s.x[q], s.z[q + 1] - s.z[q]); return m; };

/** All drives of TELEOP in order: {kind, t0, t1, i, j, driven, best, extra, secs, still, least, near (share of the time next to an opponent), clean (may be judged), free (not at a FLOWER, not switched off), load}. */
export function legs(s) {
  const C = cycles(s.log, s.me), gets = s.log.gets.filter(g => g.r === s.me && g.t >= s.t0 && g.t <= s.t1), L = [], add = (kind, t0, t1, load, g = null) => {
    if (t1 - t0 < .15) return; const i = s.at(t0), j = s.at(t1); if (j <= i) return; const R = s.roads(i, j), a = { x: s.x[i], z: s.z[i] }, b = { x: s.x[j], z: s.z[j] }, driven = metres(s, i, j); let best = R.far(R.spot(a), R.spot(b)); if (!(best < 9)) best = Math.hypot(a.x - b.x, a.z - b.z); best = Math.min(best, driven); let near = 0, still = 0, flower = g?.src === 'flower' ? 1 : 0, off = 0; for (let q = i; q < j; q++) { near += s.near[q]; if (s.v[q] < MOVE) still++; if (s.doing(q, DO.flower)) flower++; if (!s.doing(q, DO.on)) off++; }
    const secs = (j - i) * DT, l = { kind, t0: s.t(i), t1: s.t(j), i, j, driven, best, extra: driven - best, secs, still: still * DT, least: least(best, s.f.top, s.v[i], s.v[j]), near: near / (j - i), free: !flower && !off, clean: !flower && !off && near / (j - i) < .25, load, g }; L.push(l); return l;
  };
  C.list.forEach((c, q) => { let t = c.from; for (const g of gets) if (g.t > c.from && g.t <= c.t0) { add('ball', t, g.t, q, g); t = g.t; } if (!c.on) add('shot', t, Math.max(t, c.t0 - c.aim), q); });
  let t = C.tail?.from ?? s.t0; for (const g of gets) if (g.t > t) { add('ball', t, g.t, -1, g); t = g.t; }
  const Z = s.fd.zones.loading[s.a ? 'blue' : 'red'], home = i => s.x[i] > Z.minX - s.f.inner && s.x[i] < Z.maxX + s.f.inner && s.z[i] > Z.minZ - s.f.inner && s.z[i] < Z.maxZ + s.f.inner; if (C.list.length && home(s.n - 1)) { let i = s.n - 1; while (i > s.at(t) && home(i - 1)) i--; add('park', t, s.t(i), -1); }
  return { L, C, gets };
}
/** The way as points, about every 5 cm, for the map. */
export function trace(s, i, j) { const P = [[s.x[i], s.z[i], s.v[i]]]; for (let q = i + 1; q <= j; q++) { const p = P.at(-1); if (Math.hypot(s.x[q] - p[0], s.z[q] - p[1]) > .05 || q === j) P.push([s.x[q], s.z[q], s.v[q]]); } return P; }
/** Balls that lie on the TILES at index i and could be picked up: [{b, x, z}] */
export function lying(s, i) { const k = s.k(i), o = [], H = 1.81; for (let b = 0; b < s.balls.length; b++) { if (s.kinds[b]) continue; const B = s.balls[b], m = B.mode(k); if (m) continue; const p = B.at(k); if (p[1] > .09 || Math.abs(p[0]) > H || Math.abs(p[2]) > H) continue; const x = p[0], z = p[2]; if (s.fd.flowers.some(f => Math.hypot(f.pos[0] - x, f.pos[2] - z) < .1)) continue; o.push({ b, x, z }); } return o; }
/** Number of the ball that was picked up at second t, or -1. */
export function taken(s, t) { let best = -1, d = .2; const k = s.film.t0 + t * RATE; s.film.balls.forEach((b, q) => { const { K, S } = b.t; for (let c = 1; c < K.length; c++) if (S[c] === 1 + s.me && S[c - 1] !== S[c]) { const e = Math.abs(K[c] - k) / RATE; if (e < d) { d = e; best = q; } } }); return best; }
export { DO, GONE, stepAt, RATE, least };
