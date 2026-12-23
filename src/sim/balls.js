// POLLEN and NECTAR: rigid bodies with drag, Magnus lift and rolling resistance. Headless-safe.
import { BALL, GROUP, G, RHO_AIR, DT } from '../shared/constants.js';
import { setVel, setSpin, pushAt } from './lib.js';

export const BALL_PHYS = {
  Cd: 0.47,             // smooth sphere, subcritical (Re 1e4..5e4 here); estimate for the dimpled ResisDent shell
  e: 0.64,              // ball-ball / hard surface. Hollow PE pickleball standard: 30-34 in rebound from 78 in -> sqrt(32/78)
  mu: 0.45,             // upper bound, the other surface's lower value wins (Min rule)
  crr: { pollen: 0.0095, nectarRed: 0.004, nectarBlue: 0.004 },   // rolling resistance on tile. From match film (Mona Shores team repo, FieldSim.java: 0.08-0.10 and ~0.04 m/s2; NECTAR is low confidence)
  crrCell: 0.010,       // same on the thin PC skins of a CELL, estimate
  spinDecay: 0.35,      // 1/s spin damping in the air, estimate
};
const KIND = {};
for (const [k, b] of Object.entries(BALL)) {
  const area = Math.PI * b.r * b.r;
  KIND[k] = {
    r: b.r, m: b.m,
    drag: 0.5 * RHO_AIR * BALL_PHYS.Cd * area / b.m,    // a = drag * v^2
    lift: 0.5 * RHO_AIR * area / b.m,                   // a = lift * Cl * v^2
    I: (2 / 3) * b.m * (b.r - 0.0008) * (b.r - 0.0008),             // thin-wall hollow sphere
  };
}
const ZERO = { x: 0, y: 0, z: 0 }, QID = { x: 0, y: 0, z: 0, w: 1 };

/** Acceleration of a ball in flight (gravity + drag + Magnus). Shared with aim.js so solver and world agree. */
export function ballAccel(kind, v, w, out = {}) {
  const k = KIND[kind], s = Math.hypot(v.x, v.y, v.z);
  out.x = -k.drag * s * v.x; out.y = -G - k.drag * s * v.y; out.z = -k.drag * s * v.z;
  if (w && s > 0.3) {
    const wm = Math.hypot(w.x, w.y, w.z);
    if (wm > 1) {
      // Cl = 1/(2 + v/(r w)), direction w x v
      const cx = w.y * v.z - w.z * v.y, cy = w.z * v.x - w.x * v.z, cz = w.x * v.y - w.y * v.x;
      const f = k.lift * s / (wm * (2 + s / (k.r * wm)));
      out.x += f * cx; out.y += f * cy; out.z += f * cz;
    }
  }
  return out;
}

export class Balls {
  constructor(sim) {
    this.sim = sim; this.list = []; this._id = 0; this._a = { x: 0, y: 0, z: 0 }; this._v = { x: 0, y: 0, z: 0 }; this._w = { x: 0, y: 0, z: 0 }; this._seen = []; this._kind = []; this._near = { point: { x: 0, y: 0, z: 0 }, isInside: false };
    this._bounds = sim.fieldBounds || { half: 1.7938, outer: 1.8202, top: 0.2964 };
    this._solids = { k: 45000, c: 300, max: 2000 };             // N/m, N s/m, N: stiffness of a squeezed PE shell, estimate
    this.returnDelay = sim.options?.pollenReturnDelay ?? 5;    // s, estimate: "earliest safe opportunity" (manual 10.8.2)
  }

  /** Create a ball. Reuses a NECTAR parked in the ALLIANCE AREA (state 'staged') or an 'out' one of the same colour, so there are never more than 8 per colour. */
  spawn(kind, pos, vel = null, opts = {}) {
    if (kind !== 'pollen' && !opts.fresh) {
      const s = this.list.find(b => b.kind === kind && b.state === 'staged') || this.list.find(b => b.kind === kind && b.state === 'out');
      if (s) return this.reintroduce(s, pos, vel);
    }
    const { RAPIER: R, world } = this.sim, k = KIND[kind];
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setCcdEnabled(true));
    const collider = world.createCollider(R.ColliderDesc.ball(k.r)
      .setMassProperties(k.m, ZERO, { x: k.I, y: k.I, z: k.I }, QID)
      .setRestitution(BALL_PHYS.e).setRestitutionCombineRule(R.CoefficientCombineRule.Min)
      .setFriction(BALL_PHYS.mu).setFrictionCombineRule(R.CoefficientCombineRule.Min)
      .setCollisionGroups(GROUP.BALL), body);
    body.setAdditionalSolverIterations(4);
    const ball = { id: this._id++, kind, r: k.r, m: k.m, body, collider, state: 'free', holder: null,
      pos: { x: pos.x, y: pos.y, z: pos.z }, quat: { ...QID }, lastTouched: null, launchedBy: null, launchTime: -1, touchedSinceTip: false, outTime: 0, outPos: null,
      good: null, vx: 0, vz: 0, _ignore: 0, _trap: 0, _sq: -1 };   // every field from the start, in one order: engines are quick with objects that all look alike
    if (vel) body.setLinvel(vel, true);
    this.list.push(ball);
    if (opts.staged) this.park(ball, pos, 'staged');
    return ball;
  }

  /** Take a ball out of the physics world (body disabled) in a given state. */
  park(ball, pos, state = 'staged') {
    ball.state = state; ball.holder = null; this._setPos(ball, pos);
    ball.body.setTranslation(pos, false); ball.body.setLinvel(ZERO, false); ball.body.setAngvel(ZERO, false); ball.body.setEnabled(false);
    return ball;
  }
  /** Put a staged/out/held ball back into play. */
  reintroduce(ball, pos, vel = null) {
    ball.launchedBy = null; ball.lastTouched = null; ball.outPos = null;
    return this.release(ball, { pos, vel: vel || ZERO, angvel: ZERO, launched: false, keep: true });
  }
  staged(kind) { return this.list.filter(b => b.kind === kind && b.state === 'staged'); }

  capture(ball, robotIndex) {
    if (ball.state === 'held' && ball.holder === robotIndex) return ball;
    ball.state = 'held'; ball.holder = robotIndex; ball.lastTouched = robotIndex; ball.launchedBy = null;
    ball.body.setLinvel(ZERO, false); ball.body.setAngvel(ZERO, false); ball.body.setEnabled(false);
    return ball;
  }
  release(ball, { pos, vel = ZERO, angvel = ZERO, launched = false } = {}) {
    const by = ball.holder;
    ball.state = 'free'; ball.holder = null; ball.touchedSinceTip = false;
    ball.body.setEnabled(true);
    const p = pos || ball.pos; this._setPos(ball, p);
    ball.body.setTranslation(p, true); ball.body.setLinvel(vel, true); ball.body.setAngvel(angvel, true);
    if (by !== null) ball.lastTouched = by;
    if (launched) { ball.launchedBy = by; ball.launchTime = this.sim.time; }
    return ball;
  }
  remove(ball) {
    const i = this.list.indexOf(ball); if (i < 0) return;
    this.list.splice(i, 1); this.sim.world.removeRigidBody(ball.body); ball.body = ball.collider = null; ball.state = 'out';
  }
  /** Free balls whose centre is within `radius` of `pos`. out: a list to use again. Whoever wants the balls near a robot has to ask here: online, the page of a guest answers "none", because its balls come from the host. */
  near(pos, radius, out = []) {
    const r2 = radius * radius, far = radius + 1e-6, L = this.list; out.length = 0;
    for (let i = 0; i < L.length; i++) {
      const b = L[i]; if (b.state !== 'free') continue; const dx = b.pos.x - pos.x; if (dx > far || dx < -far) continue;
      const dy = b.pos.y - pos.y, dz = b.pos.z - pos.z; if (dx * dx + dy * dy + dz * dz <= r2) out.push(b);
    }
    return out;
  }
  count(kind, state) { let n = 0; for (const b of this.list) if ((!kind || b.kind === kind) && (!state || b.state === state)) n++; return n; }

  /**
   * A ball pinned between a robot and something solid has to carry the robot's push to the wall. The impulse solver cannot do that
   * through a 25 g body (it lets both sink in by tens of mm), so the shell's stiffness acts on the robot directly.
   */
  _squeeze(b, dt) {
    const C = this.sim.world.colliders, seen = this._seen; seen.length = 0; let some = 0;
    this._found ||= h => { const c = C.get(h); if (c) seen.push(c); }; /* a ball that was taken out of the world since the last step is still in the library's list. Asked about it, the library would stop for good */ this.sim.world.narrowPhase.raw.contact_pairs_with(b.collider.handle, this._found);
    let n = 0; for (let i = 0; i < seen.length; i++) { const g = seen[i].collisionGroups() >>> 16; if (!(g & 5) || g & 4 && g & b._ignore) continue; seen[n] = seen[i]; this._kind[n++] = g; some |= g & 4 ? 1 : 2; } // 1 = static, 4 = robot; not one that the ball is passing through
    if (some !== 3) return;                                      // needs a robot on one side and something solid on the other
    const S = this._solids; let robots = null, solids = null;
    for (let i = 0; i < n; i++) {
      const c = seen[i], g = this._kind[i], q = c.projectPoint(b.pos, false, this._near); if (!q) continue;
      const x = q.point.x - b.pos.x, y = q.point.y - b.pos.y, z = q.point.z - b.pos.z, d = Math.hypot(x, y, z); if (d < 1e-6) continue;
      const depth = q.isInside ? b.r + d : b.r - d; if (depth < 0.0005) continue;
      const k = (q.isInside ? -1 : 1) / d, o = { c, depth, x: x * k, y: y * k, z: z * k };
      if (g & 4) (robots ||= []).push(o); else (solids ||= []).push(o);
    }
    if (!robots || !solids) return;
    for (const r of robots) {
      let deep = 0; for (const s of solids) if (r.x * s.x + r.y * s.y + r.z * s.z < -0.4) deep = Math.max(deep, s.depth);
      const x = r.depth + deep - 0.002, body = r.c.parent(); if (!deep || x <= 0 || !body?.isDynamic()) continue;
      const p = { x: b.pos.x + r.x * b.r, y: b.pos.y + r.y * b.r, z: b.pos.z + r.z * b.r }, v = body.velocityAtPoint(p);
      const F = Math.max(0, Math.min(S.max, S.k * x - S.c * (v.x * r.x + v.y * r.y + v.z * r.z)));
      pushAt(body, r.x * F * dt, r.y * F * dt, r.z * F * dt, p.x, p.y, p.z);
    }
  }

  preStep(dt = DT) {
    const L = this.list, n = L.length, R = this.sim.robots;
    if (R) for (let k = 0; k < R.length; k++) { const r = R[k], x = r.pos.x, z = r.pos.z; for (let i = 0; i < n; i++) { const b = L[i], p = b.pos;
      if (b.state === 'free' && Math.abs(p.x - x) < 0.45 && Math.abs(p.z - z) < 0.45 && p.y < 0.5 && b._sq !== this.sim.steps && this._touched(b, R)) { b._sq = this.sim.steps; this._squeeze(b, dt); } } }
    const a = this._a, P = BALL_PHYS, v = this._v, w = this._w;
    for (let i = 0; i < n; i++) {
      const b = L[i], B = b.body; if (b.state === 'held' || b.state === 'staged' || !B.isEnabled() || B.isSleeping()) continue;
      B.linvel(v); const s2 = v.x * v.x + v.y * v.y + v.z * v.z;
      if (s2 < 1e-6) continue;
      B.angvel(w); const y = b.pos.y;
      if (s2 > 0.25) {                                        // aerodynamics (negligible below 0.5 m/s)
        ballAccel(b.kind, v, w, a);
        v.x += a.x * dt; v.y += (a.y + G) * dt; v.z += a.z * dt;
        setVel(B, v.x, v.y, v.z, true);
        if (y > b.r + 0.02) { const f = 1 - P.spinDecay * dt; w.x *= f; w.y *= f; w.z *= f; setSpin(B, w.x, w.y, w.z, true); }
      }
      if (y > 0.75 && y < 1.7 && Math.abs(b.pos.z) < 0.6 && Math.abs(b.pos.x) < 0.65 && Math.abs(v.x) < 0.5 && Math.abs(w.x) < 8) {
        // rolling resistance across a CELL floor. Only sideways (x), so it cannot hold the HIVE, which turns about x.
        const h = Math.abs(v.x), f = h > 1e-7 ? Math.max(0, 1 - P.crrCell * G * dt / h) : 1;
        if (f < 1) { setVel(B, v.x * f, v.y, v.z, false); setSpin(B, w.x, w.y * f, w.z * f, false); }
      } else if (y < b.r + 0.004 && y > 0 && Math.abs(v.y) < 0.25) { // rolling resistance of the foam
        const h = Math.hypot(v.x, v.z);
        if (h > 1e-4) {
          const f = Math.max(0, 1 - P.crr[b.kind] * G * dt / h);
          setVel(B, v.x * f, v.y, v.z * f, false);
          setSpin(B, w.x * f, w.y * (1 - 2 * dt), w.z * f, false);
        }
      }
    }
  }
  /** Can a part of a robot be at this ball at all? Asked before the library is, with 2 mm to spare. Right after a robot was put somewhere else its parts are still where they were: then the library is asked in any case. */
  _touched(b, R) {
    for (let k = 0; k < R.length; k++) { const r = R[k], dx = b.pos.x - r.pos.x, dz = b.pos.z - r.pos.z; if (r.jumped !== false) return true; if (dx > 0.6 || dx < -0.6 || dz > 0.6 || dz < -0.6) continue; if (r.nearPart(b.pos.x, b.pos.y, b.pos.z, b.r + 0.002)) return true; }
    return false;
  }

  postStep(dt = DT) {
    const B = this._bounds, t = this.sim.time, L = this.list;
    for (let i = 0; i < L.length; i++) {
      const b = L[i]; if (b.state === 'held' || b.state === 'staged') continue;
      if (b.body.isEnabled() && !b.body.isSleeping()) {
        const p = b.body.translation(b.pos); b.body.rotation(b.quat);
        if (b.state === 'out') {                               // rolled well clear of the FIELD: freeze it out there until FIELD STAFF bring it back
          if (Math.abs(p.x) > 3 || Math.abs(p.z) > 3 || !(p.y > -0.2)) { b.body.setLinvel(ZERO, false); b.body.setAngvel(ZERO, false); b.body.setEnabled(false); }
        } else if (!(p.y > -0.2)) {                            // never lose a ball: back to where it last was on the tiles
          const g = b.good || { x: 0, y: 0.5, z: 1 }; this._setPos(b, g); b.body.setTranslation(g, true); b.body.setLinvel(ZERO, true); b.body.setAngvel(ZERO, true);
        } else if (p.y > b.r * 0.8 && Math.abs(p.x) < B.half - b.r && Math.abs(p.z) < B.half - b.r) { const g = b.good || (b.good = { x: 0, y: 0, z: 0 }); g.x = p.x; g.y = p.y; g.z = p.z; }
      }
      if (b.state === 'free') {
        const m = Math.max(Math.abs(b.pos.x), Math.abs(b.pos.z));
        if (m > B.outer + b.r * 0.5 && (b.pos.y < B.top || m > B.outer + 0.35)) this._goOut(b, t);
      } else if (b.state === 'out' && b.kind === 'pollen') this._staffReturn(b, t);
      else if (b.state === 'out' && t - b.outTime > 2 && b.body.isEnabled()) b.body.setEnabled(false);   // NECTAR waits for the DRIVE TEAM (match)
    }
  }

  _goOut(b, t) {
    b.state = 'out'; b.outTime = t; b.outPos = { ...b.pos };
    this.sim.emit?.('ballOut', { ball: b.id, kind: b.kind, alliance: b.kind === 'nectarRed' ? 'red' : b.kind === 'nectarBlue' ? 'blue' : null, pos: { ...b.pos }, launchedBy: b.launchedBy, lastTouched: b.lastTouched });
  }
  /** Assumption (manual 10.8.2 gives no time): FIELD STAFF drop POLLEN back just inside the wall where it left, after returnDelay, when no robot is there. */
  _staffReturn(b, t) {
    if (t - b.outTime < this.returnDelay) return;
    if (this.returnOut(b)) this.sim.emit?.('ballReturned', { ball: b.id, kind: b.kind, pos: { ...b.pos } });
    else b.outTime = t - this.returnDelay + 0.5;              // blocked: try again in 0.5 s
  }
  returnOut(b) {
    const lim = this._bounds.half - 0.10, c = v => Math.max(-lim, Math.min(lim, v)), o = b.outPos || b.pos;
    const x = c(o.x), z = c(o.z);
    for (const r of this.sim.robots || []) if (r.pos && Math.hypot(r.pos.x - x, r.pos.z - z) < 0.4) return false;
    this.reintroduce(b, { x, y: 0.18, z });
    return true;
  }
  _setPos(ball, p) { ball.pos.x = p.x; ball.pos.y = p.y; ball.pos.z = p.z; }
}
