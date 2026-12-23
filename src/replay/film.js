// A film of one match: where every robot and ball was, 60 times a second, kept as few keys (track.js). It only reads public state, so any match can be filmed:
// against bots, ranked, in an event, online. Reading it back at any second is a look-up, nothing is simulated again. Headless. See docs/REPLAY.md.
import { Track, Steps, RATE } from './track.js';
import { quatToR, yawOf, rotT } from '../sim/robot/mathx.js';

export const FILM_V = 1, EVERY = 240 / RATE;                       // physics steps between two samples
export const KINDS = ['pollen', 'nectarRed', 'nectarBlue'], GONE = 15, FREE = 0; // a ball's stretch: 0 on its own, 1 + i on board of robot i (then its place is told in that robot's frame), 15 taken off the FIELD
/** What a robot was doing, bit by bit. */
export const DO = { on: 1, shoot: 2, spin: 4, intake: 8, reverse: 16, jam: 32, flower: 64, ready: 128, aim: 256, range: 512 };
const MM = .001, POSE = [MM, MM, .002], POSE_T = [.004, .004, .010], LEAN = [MM, .002, .002, .002], LEAN_T = [.004, .007, .007, .007], BALL = [MM, MM, MM], BALL_T = [.008, .008, .008];
const ZERO = [0, 0, 0], DRIVEN = /^(wheel|intake|path|flywheel|zone)/;               // turning parts that the viewer can work out from the movement

export class Camera {
  constructor(sim) {
    this.sim = sim; this.k = -1; this.n = 0; this.balls = new Map(); this.row = []; this.v = [0, 0, 0, 0]; this.l = [0, 0, 0]; this.d = [0, 0, 0]; this.R = new Float64Array(9); this.score = new Steps(); this.t0 = null; this.over = false;
    this.robots = sim.robots.map(r => { const parts = new Map(); for (const n of r.spec.nodes || []) { const s = n.source || ''; if (s && !DRIVEN.test(s) && !parts.has(s)) parts.set(s, { s, node: n.node, q: n.ratio || 1, t: new Track([.01], [.03]) }); } return { pose: new Track(POSE, POSE_T), lean: new Track(LEAN, LEAN_T), rpm: new Track([20], [70]), act: new Steps(), parts: [...parts.values()], yaw: 0, k: -1 }; });
    this.hives = ['red', 'blue'].map(a => ({ h: sim.field.hives[a], t: new Track([.001], [.004]) })); this.one = [0];
  }
  /** Call after every physics step (or as often as you like): works 60 times a second of match time, for each robot 30 times. */
  shoot() {
    const { sim } = this, k = Math.floor(sim.steps / EVERY); if (k === this.k || this.over) return; const first = !this.n++; this.k = k; const { v, l, d, one } = this;
    for (let i = 0; i < this.robots.length; i++) {
      if ((k + i) % 2 && !first) continue; // a robot is heavy enough for 30 a second; half of them each time
      const o = this.robots[i], gap = o.k >= 0 && k - o.k > 30; o.k = k; const r = sim.robots[i], q = r.quat, T = r.telemetry, c = r.cmd, R = r.R; let y = r.yaw; y += Math.round((o.yaw - y) / 6.283185307179586) * 6.283185307179586; const p = o.pose, turn = Math.abs(y - o.yaw) > .8 || gap; o.yaw = y;
      const far = p.kl >= 0 && Math.abs(r.pos.x - p.L[0]) + Math.abs(r.pos.z - p.L[1]) > .3; v[0] = r.pos.x; v[1] = r.pos.z; v[2] = y; p.add(k, v, 0, p.kl >= 0 && (turn || far));
      const h = y / 2, s = Math.sin(h), e = Math.cos(h); let x = q.x * e + q.z * s, w = q.w * e + q.y * s, u = q.y * e - q.w * s, z = q.z * e - q.x * s; if (w < 0) { x = -x; u = -u; z = -z; w = -w; } // lean = turn * (turn about the vertical)^-1
      v[0] = r.pos.y; v[1] = x; v[2] = u; v[3] = z; o.lean.add(k, v, 0, o.lean.kl >= 0 && (turn || Math.abs(x - o.lean.L[1]) + Math.abs(z - o.lean.L[3]) > .5));
      const M = T.mech; for (const m of o.parts) { const a = M[m.node]; if (a === undefined) continue; one[0] = a / m.q; m.t.add(k, one, 0, Math.abs(one[0] - m.t.L[0]) > 1); } one[0] = T.flywheelRPM || 0; o.rpm.add(k, one);
      o.act.add(k, (r.enabled ? 1 : 0) | (c.shoot ? 2 : 0) | (c.spin || c.shoot ? 4 : 0) | (c.intake > 0 ? 8 : 0) | (c.intake < 0 ? 16 : 0) | (T.jam ? 32 : 0) | (c.flower ? 64 : 0) | (T.ready ? 128 : 0) | (T.aim?.locked ? 256 : 0) | (T.aim?.inRange ? 512 : 0));
    }
    for (const h of this.hives) { one[0] = h.h.angle; h.t.add(k, one); }
    const L = sim.balls.list; for (let i = 0; i < L.length; i++) {
      const b = L[i]; let o = this.row[i]; if (!o || o.id !== b.id) this.row[i] = o = this.balls.get(b.id); if (!o) this.balls.set(b.id, o = { id: b.id, kind: KINDS.indexOf(b.kind), t: new Track(BALL, BALL_T, 1), last: 0, x: NaN, y: 0, z: 0 }), this.row[i] = o; o.last = k; const t = o.t, p = b.pos;
      if (t.still && t.mode === FREE && p.x === o.x && p.z === o.z && p.y === o.y && b.state === 'free') { t.kl = k; t.how = 0; continue; } o.x = p.x; o.y = p.y; o.z = p.z; // most balls lie still most of the time
      const r = b.state === 'held' ? sim.robots[b.holder] : null;
      if (r) { d[0] = p.x - r.pos.x; d[1] = p.y - r.pos.y; d[2] = p.z - r.pos.z; rotT(r.R, d, l); t.add(k, l, 1 + b.holder, false); continue; }
      if (b.state === 'out' && b.body && !b.body.isEnabled?.()) { if (t.mode !== GONE || t.kl < 0) t.add(k, ZERO, GONE); continue; }
      v[0] = p.x; v[1] = p.y; v[2] = p.z; t.add(k, v, 0, t.kl >= 0 && Math.abs(p.x - t.L[0]) + Math.abs(p.y - t.L[1]) + Math.abs(p.z - t.L[2]) > .5);
    }
    if (this.balls.size !== sim.balls.list.length) for (const o of this.balls.values()) if (o.last !== k && o.t.mode !== GONE) o.t.add(k, ZERO, GONE);
    const s = sim.match.score; this.score.add(k, s.red.total * 1024 + s.blue.total); if (this.t0 === null && sim.match.phase !== 'pre') this.t0 = sim.time; if (sim.match.phase === 'post' && (this.tail = (this.tail || 0) + 1) > 30) this.over = true;
  }
  /** The film as plain data. t0: when AUTO began, in samples (0 of the clock used by the analysis). */
  finish() {
    const { sim } = this; this.over = true;
    return { v: FILM_V, t0: (this.t0 ?? 0) * RATE, end: this.k, score: this.score.end(), hives: this.hives.map(h => h.t.end()),
      robots: this.robots.map(o => ({ pose: o.pose.end(), lean: o.lean.end(), rpm: o.rpm.end(), act: o.act.end(), parts: o.parts.map(p => ({ s: p.s, t: p.t.end() })).filter(p => p.t.K.length) })), balls: [...this.balls.values()].map(o => ({ id: o.id, kind: o.kind, t: o.t.end() })), balance: this.hives.map(h => +h.h.balance.toFixed(5)) };
  }
}
/** Films a session without anybody noticing: hooks into sim.step. off() lets go. */
export function film(sim) { const c = new Camera(sim), step = sim.step; sim.step = () => { step.call(sim); if (sim.steps % EVERY === 0) try { c.shoot(); } catch (e) { c.over = true; c.broken = e; } }; c.shoot(); return c; }
export { quatToR, yawOf };
