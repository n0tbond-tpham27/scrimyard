// Another robot on your page. Far away it is shown as it was a moment ago, evenly. Close to yours it is where it must be by now, with its real weight: you can push it, and it can push you.
import { DT } from '../shared/constants.js';
import { newCmd } from '../sim/robot.js';
import { quatToR, rotT, wrap, yawOf } from '../sim/robot/mathx.js';

const V0 = () => ({ x: 0, y: 0, z: 0 }), clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const NEAR = 1.15, SOFT = 0.35;                           // m between the robots: shown at its place "now" from the first on, fully so SOFT nearer
const HOLD = 5, TWIST = 30, TOP = 3;                               // m/s2, rad/s2: how hard it goes on as it was when somebody pushes it (wheels on foam, estimate); m/s: no robot is faster
const EASE = Math.exp(-DT / 0.07), MEM = 60;

export class Other {
  constructor(sim, index, cfg, telemetry) {
    Object.assign(this, { sim, index, spec: cfg.spec, alliance: cfg.alliance, slot: cfg.slot, start: cfg.start, cmd: newCmd(), held: [], enabled: false, telemetry }); const s = cfg.start, R = sim.RAPIER, I = cfg.spec.inertia, m = this.mass = cfg.spec.mass; this.turn = I?.[1] || m * 0.03;
    this.pos = { x: s.x, y: 0, z: s.z }; this.quat = { x: 0, y: Math.sin(s.yaw / 2), z: 0, w: Math.cos(s.yaw / 2) }; this.vel = V0(); this.angvel = V0(); this.yaw = s.yaw; this.R = new Float64Array(9);
    this.body = sim.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(s.x, 0, s.z).setRotation(this.quat).setCanSleep(false).setAdditionalMassProperties(m, { x: cfg.spec.com?.[0] || 0, y: 0.08, z: cfg.spec.com?.[2] || 0 }, { x: this.turn, y: this.turn, z: this.turn }, { x: 0, y: 0, z: 0, w: 1 }));
    for (const c of this.spec.colliders) { const d = R.ColliderDesc.cuboid(...c.h).setTranslation(...c.c).setDensity(0).setFriction(0.25).setRestitution(0.05).setCollisionGroups(4 << 16 | 6); if (c.rotY) d.setRotation({ x: 0, y: Math.sin(c.rotY / 2), z: 0, w: Math.cos(c.rotY / 2) }); sim.world.createCollider(d, this.body); }
    this.live = false; this.near = 0; this.x = s.x; this.z = s.z; this.a = s.yaw; this.e = { x: 0, z: 0, a: 0 }; this.C = { x: 0, z: 0, a: 0, vx: 0, vz: 0, w: 0 }; this.mem = [];
  }
  toLocal(x, y, z) { return rotT(this.R, [x - this.pos.x, y - this.pos.y, z - this.pos.z]); }
  get tipped() { return this.R[4] < 0.5; } get envelope() { return null; }

  /** One step. n: the newest word of the host about it, from the moment t of its clock */
  move(n, t) {
    const { sim, e } = this, me = sim.predicting && sim.ref ? sim.robots[sim.me] : null, up = (n.R?.[4] ?? 1) > 0.95, d = me ? Math.hypot(this.x - me.pos.x, this.z - me.pos.z) : 9, live = up && d < NEAR + (this.live ? 0.1 : 0), R = sim.RAPIER.RigidBodyType;
    if (live !== this.live) { this.live = live; this.mem.length = 0; if (live) this.body.setBodyType(R.Dynamic, true), this.body.setEnabledTranslations(true, false, true, true), this.body.setEnabledRotations(false, true, false, true), this.body.setLinvel({ x: n.vx, y: 0, z: n.vz }, true), this.body.setAngvel({ x: 0, y: n.wy, z: 0 }, true); else this.body.setBodyType(R.KinematicPositionBased, true); }
    if (live) { // it goes on as it was, as far as nothing stops it
      const p = this.body.translation(), q = this.body.rotation(), v = this.body.linvel(), w = this.body.angvel().y, fast = Math.hypot(v.x, v.z); if (fast > TOP) { v.x *= TOP / fast; v.z *= TOP / fast; this.body.setLinvel(v, true); } const x = n.vx - v.x, z = n.vz - v.z, k = Math.min(1, HOLD * DT / (Math.hypot(x, z) || 1e-9)) * this.mass, r = clamp(n.wy - w, -TWIST * DT, TWIST * DT);
      this.x = p.x; this.z = p.z; this.a = yawOf(quatToR(q, this._R ||= new Float64Array(9))); this.body.applyImpulse({ x: x * k, y: 0, z: z * k }, true); this.body.applyTorqueImpulse({ x: 0, y: r * this.turn, z: 0 }, true); this.v = v; this.w = w;
    } else {
      const ex = sim.predicting ? clamp(sim.nowHost - t, 0, 0.25) : 0; const x = n.x + n.vx * ex, z = n.z + n.vz * ex, a = n.yaw + n.wy * ex * 0.7; if (this.n && this.n !== n) this.shift(this.x - x, this.z - z, wrap(this.a - a)); this.x = x; this.z = z; this.a = a;
      const h = a / 2; this.body.setNextKinematicTranslation({ x, y: n.y, z }); this.body.setNextKinematicRotation(up ? { x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) } : n.q);
    }
    this.n = n; e.x *= EASE; e.z *= EASE; e.a *= EASE;
    const want = me && up ? clamp((NEAR - d) / SOFT, 0, 1) : 0; this.near += clamp(want - this.near, -DT / 0.3, DT / 0.3); if (this.near <= 0) return; const f = this.near, y = this.yaw + wrap(this.a + e.a - this.yaw) * f, h = y / 2, o = this.pos, q = this.quat;
    o.x = lerp(o.x, this.x + e.x, f); o.z = lerp(o.z, this.z + e.z, f); if (up) { q.x = q.z = 0; q.y = Math.sin(h); q.w = Math.cos(h); quatToR(q, this.R); } this.yaw = y;
  }
  /** the picture slides over a jump of the calculation */
  shift(x, z, a) { const e = this.e; e.x += x; e.z += z; e.a += a; if (Math.hypot(e.x, e.z) > 0.5) e.x = e.z = e.a = 0; }
  note(l) { if (!this.live || !this.v) return; const C = this.C; this.mem.push({ l, x: this.x, z: this.z, a: this.a, vx: this.v.x, vz: this.v.z, w: this.w, C: { ...C } }); if (this.mem.length > MEM) this.mem.shift(); }
  /** the host's word about it at your time l */
  check(n, l) {
    const M = this.mem; if (!this.live || !M.length || l < M[0].l) return; let i = M.length - 1; while (i > 0 && M[i].l > l) i--; const m = M[i], C = this.C, c = m.C, off = Math.hypot(n.x - (m.x + C.x - c.x), n.z - (m.z + C.z - c.z)), g = off > 0.35 ? 1 : 0.5, x = (n.x - (m.x + C.x - c.x)) * g, z = (n.z - (m.z + C.z - c.z)) * g, a = wrap(n.yaw - (m.a + C.a - c.a)) * g, vx = (n.vx - (m.vx + C.vx - c.vx)) * g, vz = (n.vz - (m.vz + C.vz - c.vz)) * g, w = (n.wy - (m.w + C.w - c.w)) * g;
    this.shift(-x, -z, -a); C.x += x; C.z += z; C.a += a; C.vx += vx; C.vz += vz; C.w += w; this.x += x; this.z += z; this.a += a; const h = this.a / 2, v = this.body.linvel(), r = this.body.angvel().y;
    this.body.setTranslation({ x: this.x, y: 0, z: this.z }, true); this.body.setRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) }, true); this.body.setLinvel({ x: v.x + vx, y: 0, z: v.z + vz }, true); this.body.setAngvel({ x: 0, y: r + w, z: 0 }, true);
  }
}
