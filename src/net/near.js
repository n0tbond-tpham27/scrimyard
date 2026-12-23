// What is near your own robot runs on your own page at once: the real robot, the balls around it and in it, its shots. The host decides, but what you do shows without waiting for the network.
// Everything here lives in "your time": the moment at which the host will have applied what your sticks say now. The rest of the match (remoteSim.js) is shown as it was a moment ago.
import { DT } from '../shared/constants.js';
import { Balls } from '../sim/balls.js';
import { Robot } from '../sim/robot.js';

export const HIST = 4;                                    // steps between two notes of where things were: 60 a second
const R_IN = 0.56, R_OUT = 0.85;                          // m from the middle of the robot: balls nearer than the first are taken over, farther than the second given back
const GRACE = 0.12;                                       // s the host may differ about a ball in the robot before it is put right: small differences in time are no mistake
const FLIGHT = 0.7;                                       // s in which the picture of your shot goes over from your time to the time of everything else
const MEM = 72, FREE = 1, HELD = 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, V0 = () => ({ x: 0, y: 0, z: 0 });
const TELL = new Set(['shot', 'intake', 'eject', 'place']);

export class Near {
  /** view: the RemoteSim. cfg: how the robot is built. The robot sees this object as its simulation. */
  constructor(view, index, cfg) {
    Object.assign(this, { view, RAPIER: view.RAPIER, world: view.world, field: view.field, mode: view.mode, options: view.options, robots: view.robots || [], time: 0, steps: 0, fieldBounds: view.fieldBounds }); this.rng = () => 0.25; // no chance here: no scatter, no jam. The host tells when there is one
    this.balls = new Balls(this); this.me = new Robot(this, index, cfg.spec, cfg); this.done = new Map(); this.mute = false; this.wrong = { got: 0, shot: 0 };
    const P = this.world.physicsPipeline, w = this.world; this.stepWorld = P && w.multibodyJoints ? () => P.step(w.gravity, w.integrationParameters, w.islands, w.broadPhase, w.narrowPhase, w.bodies, w.colliders, w.softBodies, w.impulseJoints, w.multibodyJoints, w.ccdSolver) : () => w.step(); // as in sim/engine.js
  }
  emit(type, d = {}) { if (this.mute || !TELL.has(type) && type !== 'righted') return; if (type !== 'righted') this.done.set(type + d.ball, this.view.time); this.view.emit(type, d); }
  /** The host tells of something that this page has shown already? */
  told(type, ball) { const k = type + ball, t = this.done.get(k); if (t === undefined) return false; this.done.delete(k); return this.view.time - t < 2.5; }

  // ---- balls -----------------------------------------------------------------------------------------------------------
  /** Take a ball over: from now on it is a real one in this page's physics. */
  adopt(b, p, v = V0()) {
    const t = this.balls.spawn(b.kind, p, v, { fresh: true }), L = this.balls.list; L.pop(); b.body = t.body; b.collider = t.collider; b._ignore = 0; b._sq = -1; b.phys = { ...p }; b.good = null;
    if (p.y < b.r + 0.02) b.body.setAngvel({ x: v.z / b.r, y: 0, z: -v.x / b.r }, true); b.state = 'free'; b.holder = null; b.mine = true; b.badAt = null; b.fly = null; b.c = { x: 0, y: 0, z: 0, vx: 0, vz: 0 }; b.mem ||= { a: new Float32Array(MEM * 12), n: 0 }; b.mem.n = 0; L.push(b); return b;
  }
  /** Give it back to the host's picture. */
  leave(b) { const L = this.balls.list, i = L.indexOf(b); if (i >= 0) L.splice(i, 1); if (b.collider) { this.world.removeRigidBody(b.body); b.body = b.idle; b.collider = null; } b.mine = false; b.fly = null; }
  /** Out of the robot without anything happening to it. */
  unload(b) { const P = this.me.path; for (const l of [P.items, P.lane?.items]) { const i = l ? l.findIndex(x => x.ball === b) : -1; if (i >= 0) l.splice(i, 1); } if (this.me.carry?.it.ball === b) this.me.carry = null; this.me.syncHeld(); }
  /** Into the robot because the host says so. */
  load(b, first = false) {
    const P = this.me.path, lane = P.lane && b.kind !== 'pollen' ? P.lane : null; if (!b.mine) this.adopt(b, b.pos); b.fly = null; b.badAt = null; const was = this.mute;
    if (lane) { this.mute = true; lane.take(b, this.me.toLocal(b.pos.x, b.pos.y, b.pos.z)); this.mute = was; }
    else { this.mute = was || first; if (!P.preload(b)) { this.mute = was; this.leave(b); return false; } this.mute = was; if (first) { const x = P.items.pop(); x.s = P.gate; P.items.unshift(x); } } return true;
  }
  clear() { for (const b of [...this.balls.list]) this.leave(b); const P = this.me.path; P.clear(); this.me.carry = null; this.me._pass.length = 0; this.me.syncHeld(); this.done.clear(); }
  /** Begin: the balls on board as the host has them. */
  start() { this.clear(); this.mute = true; const D = this.view, pt = this.me.spec.path?.points?.at(-1) || [0, 0.3, 0], far = b => { const q = b.q.at(-1); return Math.hypot(q.x - pt[0], q.y - pt[1], q.z - pt[2]); }; for (const b of D.balls.list.filter(b => this.hostHas(b)).sort((a, b) => far(a) - far(b))) this.load(b); this.mute = false; }
  hostHas(b) { const q = b.q.at(-1); return q?.state === 'held' && this.view.map[q.who] === this.view.me; }

  /** One step of your robot and the balls around it. */
  step() {
    const { me, balls } = this; this.time = this.view.time; this.steps++; for (const b of balls.list) { const p = b.pos, q = b.phys; p.x = q.x; p.y = q.y; p.z = q.z; }
    const shots = me.path.items.length + (me.path.lane?.items.length || 0); me.preStep(DT); if (me.path.items.length + (me.path.lane?.items.length || 0) < shots) for (const b of balls.list) if (b.state === 'free' && b.launchedBy === me.index && !b.fly && b.launchTime === this.time) this.launched(b);
    balls.preStep(DT); this.stepWorld(); me.postStep(DT); balls.postStep(DT);
    for (const b of balls.list) { const p = b.pos, q = b.phys; q.x = p.x; q.y = p.y; q.z = p.z; if (b.fly) this.track(b); }
  }
  /** Twice a frame or so: notes for the comparison with the host, and which balls are near. now = the host's clock in your time */
  tick(l, now) {
    const { me } = this; for (let i = this.balls.list.length - 1; i >= 0; i--) {
      const b = this.balls.list[i], p = b.phys, d = Math.hypot(p.x - me.pos.x, p.z - me.pos.z); if (b.state === 'out' || b.state === 'free' && !b.fly && d > R_OUT) { this.leave(b); continue; }
      const v = b.state === 'free' ? b.body.linvel() : V0(), M = b.mem, k = M.n++ % MEM * 12, a = M.a, c = b.c; a[k] = l; a[k + 1] = b.state === 'held' ? HELD : FREE; a[k + 2] = p.x; a[k + 3] = p.y; a[k + 4] = p.z; a[k + 5] = v.x; a[k + 6] = v.z; a[k + 7] = c.x; a[k + 8] = c.y; a[k + 9] = c.z; a[k + 10] = c.vx; a[k + 11] = c.vz;
    }
    for (const b of this.view.balls.list) { if (b.mine) continue; const q = b.q.at(-1); if (!q || q.state !== 'free' || q.y > 0.62 || Math.abs(q.x - me.pos.x) > 1.2 || Math.abs(q.z - me.pos.z) > 1.2) continue; const p = this.ahead(b, q, now); if (p && Math.hypot(p.x - me.pos.x, p.z - me.pos.z) < R_IN) this.adopt(b, p, p.v); }
  }
  /** Where the host's ball is by now, going on as it was. Not for balls that fly. */
  ahead(b, q, now) { const v = b.hv || V0(); if (Math.abs(v.y) > 0.8 || Math.hypot(v.x, v.z) > 4) return null; const t = q.rest ? 0 : clamp(now - q.t, 0, 0.4), L = this.fieldBounds.half - b.r; return { x: clamp(q.x + v.x * t, -L, L), y: q.y, z: clamp(q.z + v.z * t, -L, L), v: { x: q.rest ? 0 : v.x, y: 0, z: q.rest ? 0 : v.z } }; }
  /** What was noted at your time l: index into the notes, or -1 */
  noted(b, l) { const M = b.mem, a = M.a; for (let n = M.n - 1, e = Math.max(0, M.n - MEM); n >= e; n--) if (a[n % MEM * 12] <= l + 1e-6) return l - a[n % MEM * 12] < 0.05 ? n % MEM * 12 : -1; return -1; }

  // ---- the host's word ---------------------------------------------------------------------------------------------------
  /** A snapshot has come. l: your time at which the host stood there. heard: ids of the balls in it (the others have not moved) */
  check(s, l, heard) {
    const { view } = this; this.sort(l);
    for (const b of this.balls.list.slice()) { // what this page has and the host does not: first, it needs the room
      if (b.state !== 'held' || this.hostHas(b)) continue; const q = b.q.at(-1), k = this.noted(b, l), then = k < 0 ? 0 : b.mem.a[k + 1]; if (then !== HELD) continue; if (q.state !== 'free') { this.unload(b); this.leave(b); b.badAt = null; continue; } // another robot has it, or it is off the FIELD
      if (l - (b.badAt ??= l) > GRACE) { const lost = b.had !== undefined && l - b.had < 1; this.unload(b); this.leave(b); if (!lost) { this.wrong.got++; this.done.delete('intake' + b.id); this.me.path.eject.set(b, this.time + 0.5); } b.badAt = null; } // it let go of it before we did, or never had it: do not grab it again at once
    }
    for (const b of view.balls.list) {
      const q = b.q.at(-1); if (!q) continue; const has = this.hostHas(b); if (has) b.had = l;
      if (!b.mine) { if (has) { b.badAt ??= l; if (l - b.badAt > 0.05) this.load(b); } else b.badAt = null; continue; }
      const k = this.noted(b, l), then = k < 0 ? 0 : b.mem.a[k + 1];
      if (has) { if (b.state === 'held') b.badAt = null; else if (b.fly) { if (l - b.fly.l > GRACE + 0.08) { this.done.delete('shot' + b.id); this.wrong.shot++; this.load(b, true); } } else if (then === FREE && l - (b.badAt ??= l) > GRACE) this.load(b); continue; }
      if (b.state === 'held') continue; if (q.state !== 'free') { this.leave(b); b.badAt = null; continue; }
      b.badAt = null; if (b.fly || then !== FREE || !heard.has(b.id) && !q.rest) continue; this.correct(b, q, k);
    }
  }
  correct(b, q, k) {
    const a = b.mem.a, c = b.c, ex = q.x - (a[k + 2] + c.x - a[k + 7]), ey = q.y - (a[k + 3] + c.y - a[k + 8]), ez = q.z - (a[k + 4] + c.z - a[k + 9]), e = Math.hypot(ex, ey, ez), hv = q.rest ? V0() : b.hv, v = b.body.linvel();
    const dvx = hv ? hv.x - (a[k + 5] + c.vx - a[k + 10]) : 0, dvz = hv ? hv.z - (a[k + 6] + c.vz - a[k + 11]) : 0, g = e > 0.3 ? 1 : e > 0.004 ? 0.5 : 0, h = Math.hypot(dvx, dvz) > 0.08 ? 0.4 : 0; if (!g && !h) return;
    if (g) { const x = ex * g, y = Math.abs(ey) > 0.02 ? ey * g : 0, z = ez * g, p = b.phys; p.x += x; p.y += y; p.z += z; c.x += x; c.y += y; c.z += z; b.body.setTranslation(p, true); if (b.off) { b.off.x -= x; b.off.y -= y; b.off.z -= z; } }
    if (h) { b.body.setLinvel({ x: v.x + dvx * h, y: v.y, z: v.z + dvz * h }, true); c.vx += dvx * h; c.vz += dvz * h; }
  }
  /** The same balls on board, but in another order than on the host: change places. */
  sort() {
    const I = this.me.path.items; if (I.length < 2) return; const pt = this.me.spec.path?.points?.at(-1) || [0, 0.3, 0], d = b => { const q = b.q.at(-1); return Math.hypot(q.x - pt[0], q.y - pt[1], q.z - pt[2]); }; if (!I.every(x => this.hostHas(x.ball))) return void (this.odd = 0);
    let bad = -1; for (let i = 1; i < I.length; i++) if (I[i].ball.kind !== I[i - 1].ball.kind && d(I[i].ball) < d(I[i - 1].ball) - 0.03) bad = i; if (bad < 0) return void (this.odd = 0); if ((this.odd = (this.odd || 0) + 1) > 6) { const x = I[bad].ball; I[bad].ball = I[bad - 1].ball; I[bad - 1].ball = x; this.odd = 0; }
  }

  /** Empty here, but the host has not told of the last shots yet */
  get waits() { if (this.me.shootable) return false; for (const b of this.balls.list) if (b.fly && b.fly.at === null && b.fly.t < 0.6) return true; return false; }

  // ---- your shots --------------------------------------------------------------------------------------------------------
  /** A ball has left your robot: note its way, step by step. The picture shows it at once and lets it fall back in time while it flies, so that it reaches the HIVE when everything else is there too. */
  launched(b) { const v = this.view; b.fly = { l: v.L, n: 0, tr: new Float32Array(Math.ceil((FLIGHT + 0.1) / DT) * 3), at: null, u: 0, t: 0 }; b.fly.lead = clamp(v.nowHost - v.T, 0, 0.6); b.badAt = null; }
  /** The host has launched it: when (its clock). */
  hostShot(id, t) { const b = this.view.byId.get(id); if (b?.fly) b.fly.at = t; }
  track(b) { const f = b.fly, k = f.n * 3; if (k + 2 < f.tr.length) { f.tr[k] = b.phys.x; f.tr[k + 1] = b.phys.y; f.tr[k + 2] = b.phys.z; f.n++; } }
  /** Where to draw it now; null = it has caught up with the host's picture. */
  flying(b, T, o) {
    const f = b.fly, t = f.t += DT, r = clamp(t / FLIGHT, 0, 1); if (f.at !== null) f.lead += (t - T + f.at - f.lead) * DT / 0.12; const age = Math.max(0, t - f.lead * r); if (r >= 1) return f.at === null ? undefined : null;
    const i = clamp(age / DT - 1, 0, f.n - 1), j = Math.floor(i), k = i - j, A = j * 3, B = Math.min(f.n - 1, j + 1) * 3, R = f.tr; for (let e = 0; e < 3; e++) o[e] = R[A + e] + (R[B + e] - R[A + e]) * k;
    if (f.at !== null) { const q = this.hostAt(b, f.at + age); if (q) { const D = f.d, k = D ? 0.15 : 1; f.d = D || [0, 0, 0]; for (let e = 0; e < 3; e++) f.d[e] += (q[e] - o[e] - f.d[e]) * k; } if (f.d) { f.u = Math.min(1, f.u + DT / 0.2); for (let e = 0; e < 3; e++) o[e] += f.d[e] * f.u; } } return o; // the host's shot scatters differently: go over to its way
  }
  hostAt(b, t) { const Q = b.q; for (let i = Q.length - 1; i > 0; i--) { const x = Q[i - 1], y = Q[i]; if (x.t <= t && y.t >= t) { if (x.state !== 'free' || y.state !== 'free') return null; const k = (t - x.t) / Math.max(1e-6, y.t - x.t); return [x.x + (y.x - x.x) * k, x.y + (y.y - x.y) * k, x.z + (y.z - x.z) * k]; } } return null; }
}
