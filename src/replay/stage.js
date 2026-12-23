// The match at any second, in the shape the game's own views expect from a simulation (field, balls, robots, match): so the replay is drawn by the same code as the match.
// at(k) is a pure look-up: the same second always gives the same picture, whether it was played or jumped to. Headless.
import { Reader, stepAt, RATE } from './track.js';
import { KINDS, GONE, DO } from './film.js';
import { BALL, MATCH, DT } from '../shared/constants.js';
import { quatToR } from '../sim/robot/mathx.js';
import { HEAD, SIDE } from '../analysis/recorder.js';

const RAD = Math.PI / 180, PHASES = ['pre', 'auto', 'transition', 'teleop', 'settle', 'post', 'practice'], LEN = { auto: MATCH.AUTO, transition: MATCH.TRANSITION, teleop: MATCH.TELEOP }, V0 = () => ({ x: 0, y: 0, z: 0 }), row = (r, a, k) => r[HEAD.length + a * SIDE.length + SIDE.indexOf(k)];

/** The same questions as the HIVE of the simulation answers (src/sim/field.js), from its angle alone. */
class Hive {
  constructor(stage, alliance, H, balance) { const P = H.pivot[alliance]; Object.assign(this, { stage, alliance, H, balance, pivot: { x: P[0], y: P[1], z: P[2] }, stop: H.stopDeg * RAD, angle: 0, upSide: 1, stableSide: 1, state: 'stable', tips: 0 }); }
  toLocal(p) { const y = p.y - this.pivot.y, z = p.z - this.pivot.z, c = Math.cos(this.angle), s = Math.sin(this.angle); return { x: p.x - this.pivot.x, y: y * c - z * s, z: z * c + y * s }; }
  inCell(p) { const C = this.H.cell, l = this.toLocal(p), z = l.z * this.upSide, ax = Math.abs(l.x); return z > C.zBack - .01 && z < C.zOpen && ax < C.xHalf + .005 && l.y > C.yFloor - .008 && l.y < C.yRidge - ax * (C.yRidge - C.yWallTop) / C.xHalf + .005; }
  contents() { return this.stage.balls.list.filter(b => b.state === 'free' && this.inCell(b.pos)); }
  load() { let m = 0; for (const b of this.contents()) m += b.m * Math.abs(b.pos.z - this.pivot.z); return m / this.balance; }
}
export class Stage {
  /** specs: robot files in the order of film.head.robots */
  constructor(film, fieldData, specs) {
    this.film = film; this.log = film.log; this.k = -1; this.t0 = film.t0; this.end = film.end; this.balls = { list: [], all: film.balls.map(b => { const K = BALL[KINDS[b.kind]]; return { id: b.id, kind: KINDS[b.kind], r: K.r, m: K.m, state: 'free', holder: null, pos: V0(), quat: { x: 0, y: 0, z: 0, w: 1 }, read: new Reader(b.t), body: null, seen: false }; }) };
    this.field = { data: fieldData, hives: { red: new Hive(this, 'red', fieldData.hive, film.balance[0]), blue: new Hive(this, 'blue', fieldData.hive, film.balance[1]) }, zones: fieldData.zones, flowers: fieldData.flowers.map(f => ({ id: f.id, pos: { x: f.pos[0], y: 0, z: f.pos[2] } })) }; this.H = film.hives.map(t => new Reader(t));
    this.robots = film.robots.map((r, i) => { const h = film.head.robots[i], spec = specs[i]; return { index: i, spec, alliance: h.a ? 'blue' : 'red', slot: h.slot, name: h.name, pos: V0(), quat: { x: 0, y: 0, z: 0, w: 1 }, R: new Float64Array(9), vel: V0(), yaw: 0, turn: 0, held: [], enabled: true, act: 0, cmd: {}, controller: h.by === 'bot' ? 'bot' : 'player', read: { pose: new Reader(r.pose), lean: new Reader(r.lean), rpm: new Reader(r.rpm), act: r.act, parts: r.parts.map(p => ({ s: p.s, r: new Reader(p.t) })) }, nodes: nodes(spec), wheels: wheels(spec), telemetry: { flywheelRPM: 0, targetRPM: 0, speed: 0, wheels: (spec.drive?.wheels || []).map(w => ({ node: w.node, angle: 0 })), mech: {} } }; });
    const S = () => ({ total: 0, tips: 0 }); this.match = { phase: 'pre', clock: MATCH.AUTO, score: { red: S(), blue: S() }, humans: {} }; this.tips = [0, 1].map(a => film.log.tips.filter(t => t.a === a).map(t => t.t)); this.at(0);
  }
  get time() { return (this.k - this.t0) / RATE; }              // s since AUTO began, as in the analysis
  /** Put everything where it was at sample k (may lie between two). */
  at(k) {
    this.k = k = Math.max(0, Math.min(this.end, k)); const { film, log } = this, t = this.time;
    for (const r of this.robots) {
      const Q = r.read, p = Q.pose.at(k), l = Q.lean.at(k), w = Math.sqrt(Math.max(0, 1 - l[1] * l[1] - l[2] * l[2] - l[3] * l[3])), s = Math.sin(p[2] / 2), c = Math.cos(p[2] / 2), q = r.quat; r.pos.x = p[0]; r.pos.y = l[0]; r.pos.z = p[1]; r.yaw = p[2]; q.x = l[1] * c - l[3] * s; q.y = w * s + l[2] * c; q.z = l[3] * c + l[1] * s; q.w = w * c - l[2] * s; quatToR(q, r.R);
      const x = p[0], z = p[1], y = p[2], a = Q.pose.at(Math.max(0, k - 4)), b = [a[0], a[1], a[2]], e = Q.pose.at(k + 4), f = (k + 4 > this.end ? 4 : 8) / RATE; r.vel.x = (e[0] - b[0]) / f; r.vel.z = (e[1] - b[1]) / f; r.turn = (e[2] - b[2]) / f; if (Math.abs(e[0] - b[0]) + Math.abs(e[1] - b[1]) > .6) r.vel.x = r.vel.z = r.turn = 0; r.pos.x = x; r.pos.z = z; r.yaw = y;
      const T = r.telemetry; T.speed = Math.hypot(r.vel.x, r.vel.z); T.flywheelRPM = Q.rpm.at(k)[0]; const v = r.act = Q.act.V[Math.max(0, stepAt(Q.act, k))]; r.enabled = !!(v & DO.on); T.jam = !!(v & DO.jam); T.ready = !!(v & DO.ready); r.held.length = 0; for (const m of Q.parts) { const g = m.r.at(k)[0]; for (const n of r.nodes) if (n.source === m.s) T.mech[n.node] = g * n.q; }
    }
    ['red', 'blue'].forEach((a, i) => { const h = this.field.hives[a], A = this.H[i], v = A.at(k)[0]; h.angle = v; const far = Math.abs(v) > h.stop - 4 * RAD; if (Math.abs(v) > 2 * RAD) h.upSide = Math.sign(v); const past = A.at(Math.max(0, k - 12))[0], next = A.at(Math.min(this.end, k + 12))[0]; h.state = far && Math.abs(past - next) < 3 * RAD ? 'stable' : Math.abs(v) < 26 * RAD || Math.abs(past - next) > 6 * RAD ? 'tipping' : 'stable'; h.angle = v; h.stableSide = h.state === 'stable' ? h.upSide : Math.sign(A.at(Math.max(0, k - 90))[0]) || h.upSide; });
    const L = this.balls.list; L.length = 0;
    for (const b of this.balls.all) { const m = b.read.mode(k); if (m === GONE || k < b.read.t.K[0]) continue; const p = b.read.at(k); if (m > 0) { const r = this.robots[m - 1], R = r.R; b.state = 'held'; b.holder = m - 1; b.pos.x = r.pos.x + R[0] * p[0] + R[1] * p[1] + R[2] * p[2]; b.pos.y = r.pos.y + R[3] * p[0] + R[4] * p[1] + R[5] * p[2]; b.pos.z = r.pos.z + R[6] * p[0] + R[7] * p[1] + R[8] * p[2]; r.held.push(b); } else { b.state = Math.max(Math.abs(p[0]), Math.abs(p[2])) > 1.83 && p[1] < .2 ? 'staged' : 'free'; b.holder = null; b.pos.x = p[0]; b.pos.y = p[1]; b.pos.z = p[2]; } L.push(b); }
    const M = this.match; let ph = 0, from = 0; for (const [s, q] of log.phases) if (s <= t + .001) { ph = q; from = s; } M.phase = PHASES[ph]; const len = LEN[M.phase]; M.clock = len ? Math.max(0, len - (t - from)) : ph ? 0 : MATCH.AUTO; const s = film.score, i = stepAt(s, k), v = i < 0 ? 0 : s.V[i]; M.score.red.total = v >> 10; M.score.blue.total = v & 1023; ['red', 'blue'].forEach((a, i) => { let n = 0; for (const q of this.tips[i]) if (q <= t + .001) n++; M.score[a].tips = n; }); return this;
  }
  /** Wheels, rollers and balls turn as they would at this speed. Only for the eye: dt seconds of match time have passed. */
  spin(dt) {
    dt = Math.max(-.1, Math.min(.1, dt)); if (!dt) return;
    for (const r of this.robots) { const T = r.telemetry, c = Math.cos(r.yaw), s = Math.sin(r.yaw), f = r.vel.x * c - r.vel.z * s, z = r.vel.x * s + r.vel.z * c, v = r.act; r.wheels.forEach((w, i) => { T.wheels[i].angle += (f + z * w.z + r.turn * w.w) / w.r * dt; }); const go = v & DO.intake ? 1 : v & DO.reverse ? -1 : 0, feed = v & DO.shoot && v & DO.ready ? 1 : go * .5; for (const n of r.nodes) { let q = 0; if (n.what === 'wheel') q = null; else if (n.what === 'intake' || n.what === 'zone') q = go * 32; else if (n.what === 'path') q = feed * 32; else if (n.what === 'flywheel') q = T.flywheelRPM * .10472; else continue; T.mech[n.node] = q === null ? (T.wheels[n.i]?.angle || 0) * n.q : (T.mech[n.node] || 0) + q * n.q * dt; } }
    for (const b of this.balls.list) { const p = b.pos, o = b.was; b.was = { x: p.x, y: p.y, z: p.z }; if (!o) continue; const x = p.x - o.x, z = p.z - o.z, d = Math.hypot(x, z); if (d < 1e-4 || d > .4) continue; const h = d / b.r / 2 * Math.sign(1), n = Math.sin(h) / d, X = z * n, Z = -x * n, W = Math.cos(h), q = b.quat, a = q.x, e = q.y, g = q.z, w = q.w; q.x = W * a + X * w - Z * e; q.y = W * e + Z * a - X * g; q.z = W * g + X * e + Z * w; q.w = W * w - X * a - Z * g; const m = Math.hypot(q.x, q.y, q.z, q.w) || 1; q.x /= m; q.y /= m; q.z /= m; q.w /= m; }
  }
}
const nodes = spec => (spec.nodes || []).map(n => { const s = n.source || '', what = s.split(':')[0]; return { node: n.node, source: s, what, i: +s.split(':')[1] || 0, q: n.ratio ?? 1 }; });
/** How much each wheel turns for driving sideways and for turning. Mecanum wheels do both, others only what their place gives. */
const wheels = spec => { const mec = spec.drive?.type === 'mecanum'; return (spec.drive?.wheels || []).map(w => { const [x, , z] = w.pos; return { r: w.r || .048, z: mec ? x * z < 0 ? 1 : -1 : 0, w: mec ? Math.sign(z) * (Math.abs(x) + Math.abs(z)) : z }; }); };
export { DT };
