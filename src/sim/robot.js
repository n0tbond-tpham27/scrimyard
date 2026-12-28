// Robot: 6-DoF rigid body + drivetrain + intake/path + launcher. See docs/ROBOT_PHYSICS.md and docs/CONTRACT.md.
import { GROUP, TRIM } from '../shared/constants.js';
import { Drivetrain } from './robot/drivetrain.js';
import { Battery } from './robot/motor.js';
import { BallPath } from './robot/intake.js';
import { Shooter } from './robot/shooter.js';
import { clamp, DEG, finite, gauss, quatToR, rot, rotT, wrap, yawOf, yawQuat } from './robot/mathx.js';
import { LoaderArm } from './robot/arm.js';
import { solveShot, followShot, shotEnvelope } from './aim.js';
import { push, twist, setVel } from './lib.js';
export { validateSpec } from './robot/spec.js';

const LOOP = 5;                    // steps between control loops: 48 Hz, a typical OpMode loop
const AIM_EVERY = 12;              // 20 Hz: the whole aiming problem (which arc, is the way free). While the robot drives, every loop follows it up (followShot)
const EARLY = 0.2;                // wheel speed error at which the lift to the second launcher may already start with the next ball of a volley
const SURE = 0.8, BIAS = 1.007;    // share of the speed error a shot forgives that the wheel may use up; the rest is for the scatter of ball and grip / the wheel target sits a little high, because a slow ball misses sooner than a fast one (test/moving.mjs)
const WHEEL_LAG = 0.06;            // s the wheel needs to follow a change of speed: its target looks this far ahead, estimate
const FLIP_S = 2, WEDGE_S = 3;                  // a robot lying on its side or roof this long is set back on its wheels (a help for the player: a real one would stay there)
const ELECTRONICS_A = 1.0;         // hubs, camera, holding servos, estimate
const TAP = 18*DEG, TAP_HOOD = 12*DEG, gather = t => { const k = clamp((t - 0.25)/0.9, 0, 1); return k*k; }; // rad/s: hand aiming starts this slowly, so that a tap moves one or two degrees, and speeds up while the key is held
/** pilot: an AI driver or an AUTO routine wrote this command, not a person */
export const newCmd = () => ({ fwd:0, strafe:0, turn:0, intake:0, shoot:false, spin:false, autoAim:false, turret:0, hood:0, flower:false, rpmTrim:0, pilot:false });

/** What a robot tells about itself. mech: angles of the moving parts, worked out when somebody asks for them */
class Telemetry {
  #rb; constructor(rb) { this.#rb = rb; }
  get mech() { this.#rb.pose(); return this.#rb._mech; }
  set mech(m) { this.#rb.posed = true; this.#rb._mech = m; }
}
export class Robot {
  constructor(sim, index, spec, cfg = {}) {
    Object.assign(this, { sim, index, spec, alliance:cfg.alliance || 'red', slot:cfg.slot || 1, enabled:true, cmd:newCmd(), held:[] });
    this.headingHold = cfg.headingHold ?? cfg.controller === 'player'; this.start = cfg.start || { x:0, z:0, yaw:0 };
    this.R = new Float64Array(9); this.p = [0,0,0]; this.v = [0,0,0]; this.w = [0,0,0]; this.vPrev = [0,0,0]; this.acc = [0,9.81,0]; this.comW = [0,0,0]; this.iInv = new Float64Array(9);
    this.pos = { x:0, y:0, z:0 }; this.quat = { x:0, y:0, z:0, w:1 }; this.vel = { x:0, y:0, z:0 }; this.angvel = { x:0, y:0, z:0 }; this.yaw = 0;
    const R = sim.RAPIER, st = this.start;
    this.body = sim.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(st.x, 0, st.z).setRotation(yawQuat(st.yaw || 0)).setCanSleep(false).setAngularDamping(0.05).setCcdEnabled(false).setAdditionalSolverIterations(8)); // extra iterations: a 25 g ball squeezed between 10 kg and a wall must not sink in
    const own = this.bit = ROBOT_BIT << index << 16;  // every robot also has its own membership bit, so a ball it lets go can ignore just this robot
    this.colliders = spec.colliders.map(c => { const cw = isCornerWheel(c, spec), d = (cw ? R.ColliderDesc.cuboid(c.h[0], 0.043, c.h[2]).setTranslation(c.c[0], 0.058, c.c[2]) : R.ColliderDesc.cuboid(...c.h).setTranslation(...c.c)) // corner wheels: made taller so a flat disc cannot wedge itself over the foot bar
        .setDensity(0).setFriction(0.25).setRestitution(0.08).setCollisionGroups((cw ? GROUP.ROBOT & ~2 : GROUP.ROBOT) | own);
      if (c.rotY) d.setRotation(yawQuat(c.rotY)); return sim.world.createCollider(d, this.body); });
    // wheels: solid to balls and other robots; the floor contact is the drivetrain model, so they must ignore STATIC
    const wheelGroup = (4 << 16) | own | (2 | 4), s = Math.SQRT1_2;
    for (const w of spec.drive.wheels) this.colliders.push(sim.world.createCollider(R.ColliderDesc.cylinder((w.width || 0.038)/2, w.r).setTranslation(...w.pos).setRotation({ x:s, y:0, z:0, w:s }).setDensity(0).setFriction(0.35).setRestitution(0.1).setCollisionGroups(wheelGroup), this.body));
    // and a slightly raised box in each wheel for frame, walls and FLOWERS (its bottom clears the tile): wheels bump into the 55 mm foot bar instead of passing through
    for (const w of spec.drive.wheels) { const y0 = 0.014, y1 = 2*w.r*0.95; this.colliders.push(sim.world.createCollider(R.ColliderDesc.cuboid(w.r*0.97, (y1 - y0)/2, (w.width || 0.038)/2).setTranslation(w.pos[0], (y0 + y1)/2, w.pos[2]).setDensity(0).setFriction(0.2).setRestitution(0.05).setCollisionGroups((4 << 16) | 1), this.body)); }
    { // the roller at rest: a gate across the mouth, for balls only. The ball path opens it while the intake runs (either way)
      const it = spec.intake, sx = it.side === 'back' ? -1 : 1, z0 = it.roller?.z0 ?? it.mouth.c[2] - it.mouth.h[2], z1 = it.roller?.z1 ?? it.mouth.c[2] + it.mouth.h[2]; this.gateX = gateX(it); this.gateOpen = true;
      this.gate = sim.world.createCollider(R.ColliderDesc.cuboid(0.006, 0.045, (z1 - z0)/2).setTranslation(this.gateX - sx*0.006, 0.057, (z0 + z1)/2).setDensity(0).setFriction(0.3).setRestitution(0.1).setCollisionGroups(0), this.body); this.gateGroup = (4 << 16) | own | 2;
    }
    // Every field from the start, in one order: code that runs over robots which all look alike stays quick, otherwise the engine throws it away again and again
    this.wasAim = false; this.aimT = null; this.lastYaw = st.yaw || 0; this.flipT = 0; this.control = undefined; this.steady = false; this.boost = 0; this.box = bounds(spec); this.hookT = 0; this._parts = null; this._front = undefined; this.posed = true;
    this._wedge = null; this._aim = { turret:0, turretFF:0, hood:0, rpm:0 }; this._st = null; this._g = [0,0,0]; this._f = [0,0,0]; this._ve2 = [0,0,0]; this._E = [0,0,0]; this._vo = [0,0,0]; this._hl = [0,0,0]; this._hw = [0,0,0]; this._lv = { x:0, y:0, z:0 };
    this._mech = {}; this.jumped = true; // jumped: pos was read anew since the last step, as after it was put somewhere else, so the library's colliders are not where pos says
    this.arm = spec.flower?.arm ? new LoaderArm(this) : null;
    this.charge = cfg.charge ?? 1; this._pass = []; this.initMechanisms();
    this.telemetry = Object.assign(new Telemetry(this), { battery:this.battery.v, current:0, speed:0, flywheelRPM:0, targetRPM:0, ready:false, hoodDeg:this.shooter.hood/DEG, turretDeg:0, aim:{ locked:false, inRange:false, yawError:0, solution:null }, jam:false, over:false, brownout:false,
      wheels:this.drive.wheels.map(w => ({ node:w.node, angle:0, omega:0, slip:0, load:0, steer:0 })), jamCause:null });
    this.setMass(); this.read(); this.stale = true; this.anim = this.compileNodes(); this.posed = true; this.parts = partBoxes(spec, this); this.partN = this.colliders.length + 1 + (this.arm ? 2 : 0);
  }
  /** fresh drivetrain, battery, path, launchers and timers (construction and reset) */
  initMechanisms() {
    const spec = this.spec; if (this.anim) this.pose();
    this.drive = new Drivetrain(spec); this.battery = new Battery(this.charge);
    this.path = new BallPath(this); this.shooter = new Shooter(this);
    const n2 = this.path.lane?.n.shooter; // sorting robots can have a second launcher for NECTAR
    this.shooter2 = n2 ? new Shooter(this, { ...spec.shooter, ...n2, elevDeg:typeof n2.elevDeg === 'number' ? { min:n2.elevDeg, max:n2.elevDeg, default:n2.elevDeg } : n2.elevDeg || spec.shooter.elevDeg, inertia:n2.inertia || spec.shooter.inertia }) : null; this.feeding2 = this.side = false; this.solution2 = null;
    this.active = newCmd(); this.pending = newCmd(); this.tick = this.index*3; this.solution = null; this.feeding = false; this.aimI = 0; this.holdYaw = null; this.holdT = 0;
    this.poseErr = [0,0,0]; this.flowerArm = 0; this.scoreArm = 0; this.carry = null; this.trimAz = 0; this.trimEl = 0; this.keyT = 0; this.keyH = 0; this.leanT = 0; this.baseRPM = spec.shooter.defaultRPM || 0; this.manualHood = this.shooter.hood; this.manualTurret = 0;
    this.chassisErr = 0; this.yawErr = 0; this.ready = false; this.flowerBusy = false; this.hooked = null; this.hookT = 0; this.arm?.reset(); this.loaderStop = ''; /* what the match loader ran into: flower, wall, robot */ if (this.anim) this.anim = this.compileNodes();
  }
  // ---- geometry helpers (robot frame <-> world)
  toWorld(l, o) { o = rot(this.R, l, o); o[0] += this.p[0]; o[1] += this.p[1]; o[2] += this.p[2]; return o; }
  toLocal(x, y, z) { return rotT(this.R, [x-this.p[0], y-this.p[1], z-this.p[2]]); }
  velAt(p, o = [0,0,0]) { const { v, w, comW:c } = this, x = p[0]-c[0], y = p[1]-c[1], z = p[2]-c[2]; o[0] = v[0] + w[1]*z - w[2]*y; o[1] = v[1] + w[2]*x - w[0]*z; o[2] = v[2] + w[0]*y - w[1]*x; return o; }
  read() {
    const b = this.body, P = this.p, R = this.R, V = this.v, W = this.w, v = this._lv, t = b.translation(this.pos), q = b.rotation(this.quat), w = b.angvel(this.angvel); b.linvel(v);
    P[0]=t.x; P[1]=t.y; P[2]=t.z; quatToR(q, R); this.jumped = true; /* postStep says otherwise */ V[0]=v.x; V[1]=v.y; V[2]=v.z; W[0]=w.x; W[1]=w.y; W[2]=w.z; // linvel is the COM velocity
    const c = rot(R, this.com, this.comW); c[0]+=t.x; c[1]+=t.y; c[2]+=t.z;
    const I = this.invI, M = this.iInv, a0 = I[0], a1 = I[1], a2 = I[2]; for (let i = 0; i < 3; i++) { const x = R[i*3]*a0, y = R[i*3+1]*a1, z = R[i*3+2]*a2; for (let j = i; j < 3; j++) M[i*3+j] = M[j*3+i] = x*R[j*3] + y*R[j*3+1] + z*R[j*3+2]; }
    this.yaw = yawOf(R); const o = this.velAt(P, this._vo ||= [0,0,0]); this.vel.x=o[0]; this.vel.y=o[1]; this.vel.z=o[2];
  }
  /** Is a part of the robot within m of this point? Boxes around all colliders (partBoxes), so never a no where the library would find something. A collider that partBoxes does not know (an arm that was added, say): always yes */
  nearPart(x, y, z, m) {
    if (this.body.numColliders() !== this.partN) return true;
    const p = this.p, R = this.R, a = x - p[0], b = y - p[1], c = z - p[2], u = R[0]*a + R[3]*b + R[6]*c, v = R[1]*a + R[4]*b + R[7]*c, w = R[2]*a + R[5]*b + R[8]*c, B = this.parts;
    for (let i = 0; i < B.length; i += 6) if (Math.abs(u - B[i]) < B[i+3] + m && Math.abs(v - B[i+1]) < B[i+4] + m && Math.abs(w - B[i+2]) < B[i+5] + m) return true; return false;
  }
  /** robot + held balls */
  setMass() {
    const s = this.spec; let m = s.mass; const c = s.com.map(x => x*s.mass), its = this.items();
    for (const it of its) { const l = (it.lane || this.path).at(it.s); m += it.ball.m; for (let i = 0; i < 3; i++) c[i] += l[i]*it.ball.m; }
    for (let i = 0; i < 3; i++) c[i] /= m; const I = s.inertia.slice();
    const add = (mm, p) => { const x = p[0]-c[0], y = p[1]-c[1], z = p[2]-c[2]; I[0] += mm*(y*y+z*z); I[1] += mm*(x*x+z*z); I[2] += mm*(x*x+y*y); };
    add(s.mass, s.com); for (const it of its) add(it.ball.m, (it.lane || this.path).at(it.s));
    this.mass = m; this.com = c; this.invI = I.map(x => 1/x);
    this.body.setAdditionalMassProperties(m, { x:c[0], y:c[1], z:c[2] }, { x:I[0], y:I[1], z:I[2] }, { x:0, y:0, z:0, w:1 }, true);
  }
  /** held balls: launch path first, then the NECTAR channel of sorting robots */
  items() { const l = this.path.lane, a = l && l.items.length ? this.path.items.concat(l.items) : this.path.items; return this.carry ? a.concat(this.carry.it) : a; }
  get itemCount() { return this.path.items.length + (this.path.lane ? this.path.lane.items.length : 0) + (this.carry ? 1 : 0); }
  /** number of balls that can be launched */
  get shootable() { return this.path.items.length + (this.shooter2 ? this.path.lane.items.length : 0); }
  /** the launcher in use: the main one until its path is empty, then the NECTAR one */
  get launcher() { return this.shooter2 && !this.path.items.length && this.path.lane.items.length ? this.shooter2 : this.shooter; }
  /** a ball at hand for each of the two launchers */
  get pair() { return !!this.shooter2 && this.path.items.length > 0 && this.path.lane.items.length > 0; }
  get launchKind() { return (this.path.items[0] || (this.shooter2 && this.path.lane.items[0]))?.ball.kind || 'pollen'; }
  syncHeld() { this.held.length = 0; for (const it of this.items()) this.held.push(it.ball); this.setMass(); }
  get capacity() { return this.path.p.capacity; }
  /** put balls straight into the robot (match pre-load) */
  preload(balls) { let n = 0; for (const b of balls) if (this.path.preload(b)) n++; return n; }
  /** teleport upright and at rest, with every mechanism, the battery and all timers as at the start; balls in the path stay in */
  reset(st = this.start) {
    this.body.setTranslation({ x:st.x, y:0, z:st.z }, true); this.body.setRotation(yawQuat(st.yaw || 0), true); this.body.setLinvel({ x:0,y:0,z:0 }, true); this.body.setAngvel({ x:0,y:0,z:0 }, true);
    for (const q of this._pass) this.endPass(q.ball); this.flipT = 0; this.lastYaw = st.yaw || 0;
    const path = this.path, k = this.carry, main = path.items.slice(), lane = path.lane?.items.slice() || [];
    this._pass = []; this.initMechanisms(); const alive = it => it.ball.body && it.ball.state === 'held' && it.ball.holder === this.index;
    if (k && alive(k.it)) { const it = k.it; it.s = 0; it.v = 0; it.off = [0,0,0]; (it.lane ? lane : main).push(it); }
    this.path.items.push(...main.filter(alive)); if (this.path.lane) for (const it of lane.filter(alive)) { it.lane = this.path.lane; this.path.lane.items.push(it); }
    this.syncHeld(); this.read(); this.stale = true; this.writeHeld();
    for (const b of this.sim.balls?.near({ x:st.x, y:0.15, z:st.z }, 0.45) || []) { const X = this.box ??= bounds(this.spec), l = this.toLocal(b.pos.x, b.pos.y, b.pos.z); if (Math.abs(l[0] - X.cx) < X.hx + b.r && Math.abs(l[2] - X.cz) < X.hz + b.r) this.passThrough(b, 0.3); } // put down on top of a ball: it is let out
  }
  /** Lies on its side or roof (more than 60 degrees over), or is stuck leaning by more than 25: after FLIP_S back on its wheels, facing as it last did, at the nearest place with room. Balls on board, battery and mechanisms stay as they are. */
  right(dt) {
    const up = this.R[4]; if (up > 0.9) this.lastYaw = this.yaw; if (this.wedged(dt)) return this.setFree(); if (up > 0.9 || up > 0.5 && Math.hypot(this.v[0], this.v[2]) > 0.15) { this.flipT = 0; return; } // leaning on something counts too once it is stuck there
    if ((this.flipT = (this.flipT || 0) + dt) < FLIP_S) return; this.flipT = 0; this.setFree();
  }
  /** Off its wheels at a FLOWER: leaning by more than 2.5 degrees or lifted by more than 12 mm */
  onFlower() { const p = this.pos; if (this.R[4] > 0.999 && p.y < 0.012) return false; for (const f of this.sim.field.flowers || []) if (Math.hypot(f.pos.x - p.x, f.pos.z - p.z) < 0.6) return true; return false; }
  /** Hung up on the HIVE frame, or on a FLOWER (onFlower): for WEDGE_S the driver has pushed at least two opposite ways and the robot has not come loose. Pushing one way against something never counts, however long, nor does being held by another robot (G421). */
  wedged(dt) {
    const p = this.pos, c = this.active, W = this._wedge ??= { x:p.x, z:p.z, yaw:this.yaw, t:0, d:new Float64Array(6) };
    if ((Math.abs(p.x) > 1.151 || Math.abs(p.z) > 1.151 || Math.hypot(p.x, p.z) > 1.15) && !this.onFlower() || Math.hypot(p.x - W.x, p.z - W.z) > 0.06 || Math.abs(wrap(this.yaw - W.yaw)) > 0.2 || this.besideRobot(0.62)) return this.unwedge(W); if (!this.enabled) return false;
    let k = 0, m = c.fwd; if (Math.abs(c.strafe) > Math.abs(m)) { k = 1; m = c.strafe; } if (Math.abs(c.turn) > Math.abs(m)) { k = 2; m = c.turn; } if (!(Math.abs(m) > 0.3)) return false;
    W.t += dt; const d = W.d; d[2*k + (m > 0 ? 1 : 0)] += dt; if (W.t < WEDGE_S || !(d[0] > 0.5 && d[1] > 0.5 || d[2] > 0.5 && d[3] > 0.5 || d[4] > 0.5 && d[5] > 0.5)) return false; this.unwedge(W); return true;
  }
  unwedge(W) { const p = this.pos; W.x = p.x; W.z = p.z; W.yaw = this.yaw; W.t = 0; W.d.fill(0); return false; }
  besideRobot(d) { const L = this.sim.robots, p = this.pos; for (let i = 0; i < L.length; i++) { const r = L[i], x = r.pos.x - p.x; if (r === this || x > 1 || x < -1) continue; if (Math.hypot(x, r.pos.z - p.z) < d) return true; } return false; }
  /** Put the robot on its wheels at the nearest place with room, facing as it last did. */
  setFree() {
    const X = this.box ??= bounds(this.spec), R = this.sim.RAPIER, yaw = this.lastYaw ?? this.yaw, q = yawQuat(yaw), H = (this.spec.dims.h - 0.03)/2, shape = new R.Cuboid(X.hx, H, X.hz), c = Math.cos(yaw), s = Math.sin(yaw), lim = 1.79 - Math.hypot(X.hx, X.hz);
    const at = this.comW, free = (x, z) => !this.sim.world.intersectionWithShape({ x:x + X.cx*c + X.cz*s, y:0.03 + H, z:z - X.cx*s + X.cz*c }, q, shape, undefined, (4 << 16) | (1 | 4 | 8), undefined, this.body);
    let x = clamp(at[0], -lim, lim), z = clamp(at[2], -lim, lim);
    search: for (let r = 0; r <= 1.2; r += 0.1) for (let k = 0, n = r ? 12 : 1; k < n; k++) { const a = Math.atan2(-at[2], -at[0]) + (k % 2 ? 1 : -1)*Math.ceil(k/2)*Math.PI/6, u = clamp(at[0] + r*Math.cos(a), -lim, lim), w = clamp(at[2] + r*Math.sin(a), -lim, lim); if (free(u, w)) { x = u; z = w; break search; } } // towards the middle of the field first
    const o = { x:0, y:0, z:0 }; this.body.setTranslation({ x, y:0, z }, true); this.body.setRotation(q, true); this.body.setLinvel(o, true); this.body.setAngvel(o, true); this.read(); this.vPrev.fill(0); this.holdYaw = null;
    for (const b of this.sim.balls.near({ x, y:0.15, z }, 0.4)) if (b.state === 'free') this.passThrough(b, 0.4);
    this.sim.emit?.('righted', { robot:this.index });
  }
  /** let a ball that just left the robot clear this robot's colliders (and only this robot's) */
  passThrough(ball, t) {
    const q = this._pass.find(q => q.ball === ball), end = this.sim.time + t; if (q) q.t = Math.max(q.t, end); else this._pass.push({ ball, t:end });
    ball._ignore = (ball._ignore || 0) | (ROBOT_BIT << this.index); ballGroups(ball);
  }
  /** Has a passing ball left the robot? Made solid while still inside, it would be squeezed out and throw the robot over. One that takes long is led out, along each side in turn. */
  isOut(b, late) {
    if (b.state !== 'free' || !b.body) return true; const l = this.toLocal(b.pos.x, b.pos.y, b.pos.z), X = this.box ??= bounds(this.spec); if (Math.abs(l[0] - X.cx) > X.hx + b.r + 0.05 || Math.abs(l[2] - X.cz) > X.hz + b.r + 0.05) return true;
    const ball = new this.sim.RAPIER.Ball(b.r - 0.002), q = { x:0, y:0, z:0, w:1 }; let hit = false; for (let i = 0; i < this.body.numColliders() && !hit; i++) { const c = this.body.collider(i); hit = c.collisionGroups() !== 0 && c.intersectsShape(ball, b.pos, q); } if (!hit) return true;
    if (late > 0.15) { const cx = l[0] - X.cx, cz = l[2] - X.cz, first = X.hx - Math.abs(cx) < X.hz - Math.abs(cz) ? 0 : 1, k = Math.floor((late - 0.15)/0.6) % 4, side = (first + k) % 2, sg = (Math.sign(side ? cz : cx) || 1)*(k > 1 ? -1 : 1), u = rot(this.R, side ? [0, 0, sg] : [sg, 0, 0]), v = this.velAt([b.pos.x, b.pos.y, b.pos.z]), y = b.body.linvel().y; b.body.setLinvel({ x:v[0] + u[0], y, z:v[2] + u[2] }, true); }
    return false;
  }
  endPass(ball) { ball._ignore = (ball._ignore || 0) & ~(ROBOT_BIT << this.index); ballGroups(ball); }

  preStep(dt) {
    if (this.stale) this.read(); this.stale = true; const sim = this.sim, bat = this.battery, sh = this.launcher;
    if (++this.tick % LOOP === 0) { Object.assign(this.active, this.pending); copyCmd(this.cmd, this.pending); } // commands take effect one loop after they were sampled
    const en = this.enabled, c = en ? this.active : OFF, held = this.shootable;
    // --- aiming
    // a ball past the gate cannot be held back: until it has left, launcher and turret stay on the job, whatever the driver does next
    const gone = this.path.items[0], last = en && !sh.cat && !!gone && gone.s > this.path.gate + 0.003, aiming = en && (c.autoAim || last && this.wasAim), act = c.shoot || c.spin || last; this.wasAim = aiming;
    // both launchers at once (path.nectar.together): from the first moment that both have a ball until Shoot is let go or the tray is empty
    if (this.shooter2 && this.path.lane.n.together) this.side = !!held && (this.pair || this.side && c.shoot);
    if (this.tick % AIM_EVERY === 0) { this.drift(AIM_EVERY*dt); this.freeTrapped(); }
    if (aiming && (held || act)) { if (!this.solution || this.tick % AIM_EVERY === 0) { this.solution = solveShot(sim, this); if (this.side) this.midline(true); this.trace(this.solution, true); } else if (this.tick % LOOP === 0 && followShot(this, this.solution)) { if (this.side) this.midline(false); this.trace(this.solution, false); } } else { this.solution = this.solution2 = null; this.aimT = null; }
    const sol = this.solution, sol2 = this.side ? this.solution2 : null, wr = this.w[1], at = this.aimT, dtAim = at ? sim.time - at.t : 0; // at: how fast yaw and wheel speed have to change just now
    const tz = c.pilot ? 0.2 : TRIM.az, te = c.pilot ? 0.12 : TRIM.el; // a person only nudges auto-aim; rookie AI drivers really spoil it
    this.trimAz = aiming ? clamp(this.trimAz + c.turret*dt*0.25, -tz, tz) : 0; this.trimEl = aiming ? clamp(this.trimEl + c.hood*dt*0.15, -te, te) : 0;
    let yawErr = 0; const aim = this._aim ||= { turret:0, turretFF:0, hood:0, rpm:0 }, trim = Math.abs(c.rpmTrim) < 1 ? 1 + c.rpmTrim*0.2 : null;
    if (sol) {
      const want = wrap(sol.yaw + at.dy*dtAim + this.trimAz - this.yaw - sh.az);
      let t = want; if (sh.free) t = sh.turret + wrap(want - sh.turret); else if (sh.s.turret) { if (t > sh.tMax && t - 2*Math.PI >= sh.tMin) t -= 2*Math.PI; else if (t < sh.tMin && t + 2*Math.PI <= sh.tMax) t += 2*Math.PI; t = clamp(t, sh.tMin, sh.tMax); }
      yawErr = wrap(want - sh.turret); this.chassisErr = sh.s.turret ? wrap(want - t) : want;
      aim.turret = t; aim.turretFF = at.dy - wr; aim.hood = sol.hood + this.trimEl; aim.rpm = sol.rpm*clamp(1 + at.dn*(dtAim + WHEEL_LAG), 0.92, 1.08); if (sol.ok) this.baseRPM = sol.rpm; else aim.rpm = (this.baseRPM || sh.maxRPM*0.6)*(sh.s.idle && (sol.dist < 1 || sol.reason === 'wrong-side') ? sh.s.idle : 1); /* shooter.idle: too close to the HIVE or behind it there is no shot, so the wheel only idles */
      this.manualHood = aim.hood; this.manualTurret = sh.turret;
    } else {
      this.keyT = c.turret ? this.keyT + dt : 0; this.keyH = c.hood ? this.keyH + dt : 0;
      this.manualTurret = clamp(this.manualTurret + c.turret*Math.min(sh.tRate*0.6, TAP + (sh.tRate*0.6 - TAP)*gather(this.keyT))*dt, sh.tMin, sh.tMax); this.manualHood = clamp(this.manualHood + c.hood*(TAP_HOOD + (25*DEG - TAP_HOOD)*gather(this.keyH))*dt, sh.hoodMin, sh.hoodMax); this.chassisErr = 0;
      aim.turret = this.manualTurret; aim.turretFF = 0; aim.hood = this.manualHood; aim.rpm = this.baseRPM || sh.maxRPM*0.65;
    }
    let need = 0, ahead = sol?.ok ? BIAS : 1;                                                                  // need: wheel speed this shot wants with the driver's trim, without the head start for a volley
    if (sol && this.path.volley && (sh.s.feedInterval || 1) < 0.2 && !sh.s.paced && !sh.cat) { // a fast volley slows the wheel ball by ball: aim for the middle of it, as a table tuned on volleys does
      if (!this.feeding) { const w = aim.rpm*Math.PI/30, n = this.path.items.length; const q = w > 1 ? sh.drop(w, 0.0249, sol.speed)/w : 1; this.steady = q < 0.04; this.boost = q < 0.02 ? 0.4*Math.max(0, n - 1)*q : 0; // light wheels pause between shots instead
        } if (this.boost) ahead = 1 + Math.min(0.05, this.boost);
    }
    aim.rpm = trim ? aim.rpm*trim : aim.rpm + (aiming && !c.pilot ? clamp(c.rpmTrim, -TRIM.rpm, TRIM.rpm) : c.rpmTrim);
    if (sol?.ok) { need = aim.rpm; aim.rpm *= ahead; }
    // --- drive command
    let turn = c.turn; const steer = sol && (c.shoot && held || c.pilot && act) && Math.abs(this.chassisErr) > 1e-3 && sol.reason !== 'no-hive';
    if (steer) { // chassis aims while shooting (fixed launcher, or turret past its limit), never for a pre-spin: then the driver steers; PD + static-friction kick, driver keeps translation
      const e = this.chassisErr, tank = this.drive.type === 'tank'; this.aimI = Math.abs(e) < 0.2 ? clamp(this.aimI + e*dt*6, -0.12, 0.12) : 0;
      const ks = (tank ? 0.16 : 0.07)*clamp(e/(0.4*DEG), -1, 1); turn = clamp(2.6*e - 0.22*wr + this.aimI + (Math.abs(e) > (sol.yawTol || 0.01)*0.4 ? ks : 0), -1, 1);
    } else this.aimI = 0;
    // heading hold, as most teams' TELEOP code has it: without a turn command the robot keeps its heading while it drives. Pressed against a wall it gives way, so that the wall can square it
    this.leanT = Math.hypot(c.fwd, c.strafe) > 0.2 && Math.hypot(this.v[0], this.v[2]) < 0.12 ? this.leanT + dt : 0;
    if (this.headingHold && !c.pilot && !steer) { if (Math.abs(c.turn) > 0.04 || this.leanT > 0.25) { this.holdT = 0.25; this.holdYaw = null; } else if ((this.holdT -= dt) <= 0) { if (this.holdYaw === null) this.holdYaw = this.yaw; turn = clamp(2.2*wrap(this.holdYaw - this.yaw) - 0.15*wr, -0.6, 0.6); if (!c.fwd && !c.strafe && Math.abs(turn) < 0.05) turn = 0; } } else { this.holdYaw = null; this.holdT = 0.25; }
    this.drive.mix(clamp(finite(c.fwd), -1, 1), clamp(finite(c.strafe), -1, 1), clamp(finite(turn), -1, 1), dt);
    this._st ||= { R:this.R, pos:this.p, v:this.v, w:this.w, com:this.comW, iInv:this.iInv, mInv:1 }; this._st.mInv = 1/this.mass;
    const P = this.drive.step(this._st, dt, bat.v);
    push(this.body, P[0], P[1], P[2]); twist(this.body, P[3], P[4], P[5]);
    // --- launcher
    sh.step(dt, aim, act, bat.v, en); const other = this.shooter2 && (sh === this.shooter ? this.shooter2 : this.shooter); if (other) other.step(dt, sol?.ok && sol2?.ok ? Object.assign(this._aim2 ||= {}, aim, { hood:sol2.hood + this.trimEl, rpm:sol2.rpm*BIAS*(aim.rpm/(sol.rpm*BIAS || 1)) }) : aim, act, bat.v, en);
    const aligned = !sol || (sol.ok && Math.abs(yawErr) < sol.yawTol && Math.abs(wr) < sh.turnMax), hoodOk = Math.abs(sh.hood - sh.hoodCmd) < 0.7*DEG;
    this.yawErr = yawErr; let fast = true; /* a slow feed gives the wheel time between two balls */ if (need && !sh.cat) { let k = 0; for (const x of this.path.items) if (x.s > this.path.gate + 0.003) k++; const w = sh.shaft.w, slow = (sh.s.feedInterval || 0) >= 0.2 || !!sh.s.paced, q = w > 1 && !slow ? sh.drop(w, 0.0249, sol.speed)/w : 0, e = sh.liveRPM*(1 - k*q)/need - 1, dip = this.feeding && this.steady ? Math.min(0.05, q*(k + this.path.sent)) : 0; fast = e > -clamp(SURE*sol.lo, 0.03, 0.08) - (slow && this.feeding ? 0.05 : dip) && e < clamp(SURE*sol.hi, 0.03, 0.08); } // the wheel as the next ball will find it: is it right for this shot?
    const go = sh.ready && fast && hoodOk && (aiming ? !!sol && aligned : true); this.ready = go && act;
    // --- ball path; the feed opens only when ready, one ball at a time, paced by feedInterval
    const now = sim.time, items = this.path.items;
    if (sh.cat) {
      this.path.step(dt, c.intake, false, bat.v, c.shoot && sh.phase === 'ready');
      if (c.shoot && go && items.length && items[0].s >= this.path.gate - 0.004 && sh.phase === 'ready') { sh.phase = 'throw'; sh.t = 0; }
      if (sh.release) { sh.release = false; const n = Math.min(sh.c.balls, items.length), rows = Math.ceil(sh.c.balls/sh.c.abreast), back = this.path.gate - (rows - 1)*0.071 - (sh.c.abreast > 1 ? 0.11 : 0.012); let k = 1; while (k < n && items[k].s > back) k++; const out = items.splice(0, k).map(i => i.ball); if (out.length) { sh.shootCatapult(out); this.syncHeld(); } }
    } else {
      const second = sh !== this.shooter; const s2 = this.shooter2, twin = !second && !!this.side && this.pair, need2 = second ? need || s2.target : twin ? (aiming ? sol2?.ok && sol?.ok ? sol2.rpm*(aim.rpm/(sol.rpm*ahead || 1)) : 0 : s2.target) : 0;
      const early = need2 > 0 && (second || twin) && s2.s.paced && this.path.lane.n.lift && now - s2.lastShot < 1 && Math.abs(s2.liveRPM/need2 - 1) < EARLY && (!aiming || aligned); // the ball is on its way up for longer than the wheel needs to come back, so it may start before
      const go2 = early || (twin ? need2 > 0 && s2.ready && (!aiming || aligned && Math.abs(s2.liveRPM/need2 - 1) < clamp(SURE*Math.min(sol2.lo, sol2.hi), 0.03, 0.08)) : go);
      this.feeding2 = (second || twin) && c.shoot && (this.feeding2 || go2 && now - s2.lastShot >= (s2.s.paced ? 0.06 : 0.3)); if (this.feeding2 && now - s2.lastShot < 0.05) this.feeding2 = false;
      if (!this.feeding) this.path.sent = 0;
      if (!c.shoot || !items.length || second) this.feeding = false;
      else if (this.feeding && this.path.volley) this.feeding = (!aiming || (!!sol && sol.ok && Math.abs(yawErr) < 1.5*sol.yawTol && fast)) && Math.abs(sh.liveRPM - sh.target) < (sh.s.paced ? 0.12 : (sh.s.feedInterval || 0) >= 0.3 || this.steady ? 0.08 : 0.025)*sh.target; // slow feeds, and those timed to a wheel that is quick to recover (shooter.paced), have time to recover, and heavy wheels (steady) lose so little per ball that all four score, so their gate never shuts mid-volley; the gate stays open for the volley while wheel and aim are good
      else if (!this.feeding && go && now - sh.lastShot >= (sh.s.feedInterval || 0.1) - this.path.feedLead) this.feeding = true;
      const fired = this.path.step(dt, c.intake, this.feeding, bat.v, c.shoot || last);
      if (fired) { for (const it of fired) { sh.shootBall(it.ball); this.path.sent++; if (!this.path.volley) this.feeding = false; } this.syncHeld(); }
    }
    if (en && !this.placeInFlower(dt, c)) this.flower(dt, c); // disabled = no powered movement: arms freeze where they are
    bat.step(dt, this.drive.amps + this.path.amps + sh.amps + (other ? other.amps : 0) + ELECTRONICS_A);
    for (let i = this._pass.length-1; i >= 0; i--) if (now > this._pass[i].t && this.isOut(this._pass[i].ball, now - this._pass[i].t)) { this.endPass(this._pass[i].ball); this._pass.splice(i, 1); }
  }
  /** safety net, 20 Hz: a free ball that got squeezed into the robot's body leaves by the shortest open way (sideways, front or back) instead of riding along */
  freeTrapped() {
    const p = this.pos; for (const b of this.sim.balls.near({ x:p.x, y:p.y + 0.15, z:p.z }, 0.36)) {
      if (this._pass.some(q => q.ball === b)) continue; const l = this.toLocal(b.pos.x, b.pos.y, b.pos.z); let deep = null;
      for (const c of this.spec.colliders) { if (c.rotY) continue; const dx = c.h[0] - Math.abs(l[0]-c.c[0]), dy = c.h[1] - Math.abs(l[1]-c.c[1]), dz = c.h[2] - Math.abs(l[2]-c.c[2]); if (dx > 0 && dy > 0 && dz > 0) { deep = c; break; } }
      const X = this.box ??= bounds(this.spec), H = this.spec.dims.h, m = this.spec.intake.mouth, cx = l[0] - X.cx, cz = l[2] - X.cz, inMouth = [0,1,2].every(i => Math.abs(l[i]-m.c[i]) < m.h[i] + b.r);
      const inside = !inMouth && !this.path.gripped.has(b) && !this.path.meet(l, b)?.inside && Math.abs(cx) < X.hx - 0.01 && Math.abs(cz) < X.hz - 0.01 && l[1] < H - 0.03;                 // in a hollow of the body, or under it
      const n = b._trap = deep ? (b._trap || 0) + 8 : inside ? (b._trap || 0) + 1 : 0; if (n < 40) continue;                  // 0.25 s inside a part, 2 s in a hollow
      const ex = X.hx - Math.abs(cx), ez = X.hz - Math.abs(cz), d = ex < ez ? [Math.sign(cx) || 1, 0, 0] : [0, 0, Math.sign(cz) || 1], u = rot(this.R, d), v = this.velAt([b.pos.x, b.pos.y, b.pos.z]);
      this.passThrough(b, 0.3); b.body.setLinvel({ x:v[0] + u[0]*1.2, y:Math.max(0, v[1]), z:v[2] + u[2]*1.2 }, true); b._trap = 0; b.lastTouched = this.index;
    }
  }
  /** localisation error of odometry + AprilTags as auto-aim sees it: slow random walk pulled back to zero (4 s), sigma 2 cm and 0.7 deg, estimates */
  drift(h) { const e = this.poseErr, k = h/4, s = Math.sqrt(2*k), rng = this.sim.rng; e[0] += -k*e[0] + 0.02*s*gauss(rng); e[1] += -k*e[1] + 0.02*s*gauss(rng); e[2] += -k*e[2] + 0.7*DEG*s*gauss(rng); }
  /** Speed at which the solution changes: yaw rad/s, wheel speed 1/s. A jump (another arc, another CELL) is no speed */
  /** Both launchers fire on the same heading: the robot aims so that the HIVE's middle lies between the two parallel paths, and each wheel gets its own speed. */
  midline(whole) {
    const A = this.solution, other = this.launcher === this.shooter ? this.shooter2 : this.shooter;
    if (whole || !this.solution2) this.solution2 = solveShot(this.sim, this, { sh:other, kind:other === this.shooter ? 'pollen' : this.path.lane.items[0]?.ball.kind || 'nectarRed' }); else followShot(this, this.solution2, other);
    const B = this.solution2; if (!A.ok || !B.ok) return; const own = A.yaw, half = wrap(B.yaw - own)/2; A.yaw = own + half; B.yaw = A.yaw; A.yawTol = Math.max(0.4*DEG, Math.min(A.yawTol, B.yawTol)*0.7);
  }
  trace(s, whole) {
    const a = this.aimT ||= { yaw:0, rpm:0, t:-9, dy:0, dn:0 }, h = this.sim.time - a.t, vx = this.v[0], vz = this.v[2]; if (!s.ok) { this.aimT = { yaw:0, rpm:0, t:this.sim.time, dy:0, dn:0 }; return; }
    if (vx*vx + vz*vz < 0.0025) { a.dy = a.dn = 0; } else if (h < 0.06) { const y = wrap(s.yaw - a.yaw)/h, n = (s.rpm/(a.rpm || s.rpm) - 1)/h, k = 0.4; if (Math.abs(y) < 6 && Math.abs(n) < 3) { a.dy += k*(y - a.dy); a.dn += k*(n - a.dn); } }
    a.yaw = s.yaw; a.rpm = s.rpm; a.t = this.sim.time;
  }
  /** Elevator / arm that drops a ball into the top of a FLOWER (spec.flower.score {height, cycleS, tip?}): cmd.flower with the intake off, robot parked against the FLOWER.
   *  The ball rides up during the first 60 % of the cycle and is let go over the ring only if the FLOWER is under it. */
  placeInFlower(dt, c) {
    const S = this.spec.flower?.score; if (!S) return false; const T = Math.max(0.4, S.cycleS || 1.5), M = this.spec.intake.mouth, sx = this.path.sx;
    const cf = this._front ??= Math.max(...this.spec.colliders.map(b => sx*b.c[0] + b.h[0])), tip = S.tip || [sx*(cf + 0.063), 0, M.c[2]], top = Math.max(S.height || 0, 0.575) + 0.05;
    const w = this.toWorld([tip[0], 0, tip[2]]), fl = this.sim.field.flowers?.find(f => Math.hypot(f.pos.x - w[0], f.pos.z - w[2]) < 0.05), want = c.flower && c.intake <= 0;
    if (!this.carry && want && fl && this.scoreArm <= 0) { const lane = this.path.lane, it = lane?.items.length ? lane.items.shift() : this.path.items.shift(); if (it) { this.carry = { it, t:0, from:it.local.slice() }; it.fixed = it.local; } }
    const k = this.carry; if (!k) { this.scoreArm = Math.max(0, this.scoreArm - dt/(0.4*T)); return this.scoreArm > 0 || want; }
    k.t += dt; const u = clamp(k.t/(0.6*T), 0, 1), e = u*u*(3 - 2*u); this.scoreArm = u; const l = k.it.local, h = top - this.p[1]; // up first, then out over the ring
    l[1] = k.from[1] + (h - k.from[1])*clamp(e*1.4, 0, 1); const o = clamp((e - 0.55)/0.45, 0, 1); l[0] = k.from[0] + (tip[0] - k.from[0])*o; l[2] = k.from[2] + (tip[2] - k.from[2])*o;
    if (u >= 1) { if (fl) { const b = k.it.ball, p = this.toWorld(l), n = this.sim.rng; this.carry = null; this.sim.balls.release(b, { pos:{ x:p[0] + 0.006*(n()-0.5), y:p[1], z:p[2] + 0.006*(n()-0.5) }, vel:{ x:this.vel.x, y:0, z:this.vel.z }, angvel:{ x:0, y:0, z:0 }, launched:false }); b.lastTouched = this.index; this.passThrough(b, 0.25); this.sim.emit('place', { robot:this.index, alliance:this.alliance, kind:b.kind, ball:b.id }); this.syncHeld(); }
      else if (!want) { const it = k.it; this.carry = null; it.s = 0; it.v = 0; if (it.lane) it.lane.items.push(it); else this.path.items.push(it); it.off = [0,0,0]; } } // moved away: lower it again
    return true;
  }
  /** FLOWER mechanism: a wheel/finger that sweeps the bottom POLLEN out of the retrieval opening toward the intake */
  flower(dt, c) {
    const f = this.spec.flower, on = c.flower && f?.extract; if (this.arm) { this.arm.step(dt, on); this.flowerArm = this.arm.at; this.loaderStop = this.arm.stop; return; } this.flowerArm = clamp(this.flowerArm + (on ? dt : -dt)*4, 0, 1); this.flowerBusy = false;
    if (!on || this.flowerArm < 0.6 || !this.sim.field.flowers) { this.hooked = null; return; }
    const M = this.spec.intake.mouth, sx = this.spec.intake.side === 'back' ? -1 : 1, side = !!f.pos, tips = (f.tips || [f.pos || f.tip || [M.c[0] + sx*M.h[0], 0.04, M.c[2]]]).map(p => this.toWorld(p)); // some robots have one on each side
    const reach = side ? (f.r || 0.025) + 0.045 : Math.min(f.reach || 0.10, 0.085);      // the wheel really has to be at the retrieval opening
    for (const fl of this.sim.field.flowers) {
      const d = Math.min(...tips.map(t => Math.hypot(fl.pos.x - t[0], fl.pos.z - t[2]))); if (d > reach) continue;
      const b = fl.bottomBall ? fl.bottomBall() : null; if (!b || b.kind !== 'pollen') continue;
      if (this.hooked !== b) { this.hooked = b; this.hookT = 0; } if ((this.hookT += dt) < (f.cycleS || 0.28) - 0.2) { b.lastTouched = this.index; this.flowerBusy = true; continue; } // time to get hold of each ball before it comes; one after another, so that they do not crowd at the roller (0.28 s, estimate)
      const w = this.toWorld(this.path.pts[0]); let dx = w[0]-b.pos.x, dz = w[2]-b.pos.z; if (side) { dx = this.R[0] + 0.5*fl.normal.x; dz = this.R[6] + 0.5*fl.normal.z; } // side wheel rolls it out along the robot
      const n = Math.hypot(dx, dz) || 1, v = b.body.linvel(), F = 5*dt; // N, estimate: compliant wheel on the ball
      const jx = clamp((dx/n*1.3 - v.x)*b.m, -F, F), jz = clamp((dz/n*1.3 - v.z)*b.m, -F, F), jy = b.pos.y < b.r + 0.014 ? clamp((0.35 - v.y)*b.m, 0, F) : 0; // lift over the 1 cm ring
      b.body.applyImpulse({ x:jx, y:jy, z:jz }, true); b.lastTouched = this.index; this.flowerBusy = true;
    }
  }
  writeHeld() {
    const its = this.items(); if (!its.length) return; const l = this._hl ||= [0,0,0], w = this._hw ||= [0,0,0];
    for (let i = 0; i < its.length; i++) { const it = its[i]; if (this.carry?.it === it) { l[0] = it.local[0]; l[1] = it.local[1]; l[2] = it.local[2]; it.off[0] = it.off[1] = it.off[2] = 0; } else if (it.lane) it.lane.at(it.s, l); else this.path.place(it, l); it.local[0] = l[0]+it.off[0]; it.local[1] = l[1]+it.off[1]; it.local[2] = l[2]+it.off[2]; this.toWorld(it.local, w);
      const b = it.ball; b.pos.x = w[0]; b.pos.y = w[1]; b.pos.z = w[2]; it.roll -= it.v*(1/240)/b.r; const h = it.roll/2, q = this.quat, s = Math.sin(h), k = Math.cos(h); // rolls about robot z
      b.quat.x = q.x*k + q.y*s; b.quat.y = q.y*k - q.x*s; b.quat.z = q.z*k + q.w*s; b.quat.w = q.w*k - q.z*s; }
  }
  postStep(dt) {
    this.read(); this.jumped = false; this.right(dt); this.stale = false; this.writeHeld();
    // what the balls inside feel: gravity plus the robot's own acceleration (20 ms average), robot frame
    { const V = this.v, q = this.vPrev, k = 0.2, g = this._g ||= [0,0,0], f = this._f ||= [0,0,0]; g[0] = clamp((V[0]-q[0])/dt, -60, 60); g[1] = clamp((V[1]-q[1])/dt, -20, 20) + 9.81; g[2] = clamp((V[2]-q[2])/dt, -60, 60); rotT(this.R, g, f); for (let i = 0; i < 3; i++) { this.acc[i] += k*(f[i] - this.acc[i]); q[i] = V[i]; } }
    const T = this.telemetry, sh = this.launcher, sol = this.solution, D = this.drive;
    T.battery = this.battery.v; T.current = this.battery.i; T.brownout = this.battery.brownout; T.speed = Math.hypot(this.vel.x, this.vel.z); T.flywheelRPM = sh.liveRPM; T.targetRPM = sh.target; T.ready = this.ready;
    T.hoodDeg = sh.hood/DEG; T.turretDeg = wrap(sh.turret)/DEG; T.jam = this.path.jam > 0.1; T.over = this.path.count > 4; T.jamCause = T.jam ? this.path.jamCause : null; T.aim.locked = !!sol && sol.ok && Math.abs(this.yawErr) < sol.yawTol; T.aim.inRange = !!sol?.ok; T.aim.yawError = this.yawErr || 0; T.aim.solution = sol;
    for (let i = 0; i < D.wheels.length; i++) { const w = D.wheels[i], o = T.wheels[i]; o.angle = w.angle; o.omega = D.shafts[w.shaft].w; o.slip = w.slip; o.load = w.N; o.steer = w.steer; }
    this.posed = false;
  }
  /** Angles of the moving parts for whoever draws them: worked out when somebody asks (telemetry.mech), not in every step */
  pose() { if (this.posed) return; this.posed = true; const m = this._mech; for (const f of this.anim) f(m); }
  /** one small function per moving node. Positive = forward / inward / launching, the node axis carries the sign */
  compileNodes() {
    const D = this.drive, P = this.path, W = D.wheels, main = this.shooter, el0 = this.spec.shooter.elevDeg.default*DEG;
    return (this.spec.nodes || []).map(n => { const s = n.source, i = +s.split(':')[1], k = n.ratio ?? 1, lim = Number.isFinite(n.min) && Number.isFinite(n.max) && !/wheel|intake|path|zone|steer/.test(s), name = n.node;
      const get = s.startsWith('steer:') ? () => W[i]?.steer || 0 : s.startsWith('wheel:') ? () => W[i]?.angle || 0 : s.startsWith('zone:') ? () => P.zones[i]?.sh?.angle || 0 : s === 'intake' ? () => P.roller.angle : s === 'path' ? () => P.belt.angle
        : s === 'flywheel' ? () => main.cat ? 0 : main.shaft.angle : s === 'turret' ? () => main.turret : s === 'hood' ? () => main.hood - el0 : s === 'flower' ? () => this.flowerArm : s === 'catapult' ? () => main.arm || 0
        : s === 'elevator' ? () => this.scoreArm : s === 'nectar' ? () => P.lane?.open || 0 : () => 0;
      return m => { const a = get()*k; m[name] = lim ? clamp(a, n.min, n.max) : a; }; });
  }
  /** scoring distance window {min,max,best} in metres (robot centre to CELL opening, straight on), or null if it cannot score */
  get envelope() { return shotEnvelope(this.sim, this); }
  get tipped() { return this.R[4] < 0.5; }
}
/** horizontal corner wheels are compliant and driven: BallPath applies their force on balls, so their box must not also block the ball */
const isCornerWheel = (c, spec) => !!spec.intake.corner?.wheels.some(w => Math.hypot(w[0]-c.c[0], w[2]-c.c[2]) < 0.006);
const ROBOT_BIT = 16, ALL_ROBOTS = 0xff0;   // bits 4..11: up to 8 robots; the shared ROBOT bit (4) stays set on all of them
/** normal balls filter on the shared ROBOT bit; a ball passing out of robot i filters on every robot's own bit except i */
function ballGroups(b) { b.collider?.setCollisionGroups(b._ignore ? (GROUP.BALL & ~4) | (ALL_ROBOTS & ~b._ignore) : GROUP.BALL); }
/** x of the front face of the closed gate: where a POLLEN on the floor just touches the roller */
function gateX(it) { const sx = it.side === 'back' ? -1 : 1, r = 0.0355, S = it.rollerR + r, x = it.roller?.x ?? it.mouth.c[0], dy = Math.max(it.roller?.y ?? it.rollerR + 0.064, 2*r + it.rollerR - 0.01) - r; return x + sx*(Math.sqrt(Math.max(1e-6, S*S - dy*dy)) - r); }
function bounds(spec) { let a = 9, b = -9, c = 9, d = -9; for (const k of spec.colliders) { a = Math.min(a, k.c[0]-k.h[0]); b = Math.max(b, k.c[0]+k.h[0]); c = Math.min(c, k.c[2]-k.h[2]); d = Math.max(d, k.c[2]+k.h[2]); } return { cx:(a+b)/2, cz:(c+d)/2, hx:(b-a)/2, hz:(d-c)/2 }; }
/** A box around every collider of the body in robot axes: middle and half sizes, six numbers each. For nearPart */
function partBoxes(spec, rb) {
  const l = []; for (const c of spec.colliders) { const cw = isCornerWheel(c, spec), a = c.rotY || 0, C = Math.abs(Math.cos(a)), S = Math.abs(Math.sin(a)); l.push(c.c[0], cw ? 0.058 : c.c[1], c.c[2], C*c.h[0] + S*c.h[2], cw ? 0.043 : c.h[1], S*c.h[0] + C*c.h[2]); }
  for (const w of spec.drive.wheels) l.push(w.pos[0], Math.max(w.pos[1], w.r), w.pos[2], w.r, Math.max(w.pos[1], w.r), (w.width || 0.038)/2);
  const it = spec.intake, z0 = it.roller?.z0 ?? it.mouth.c[2] - it.mouth.h[2], z1 = it.roller?.z1 ?? it.mouth.c[2] + it.mouth.h[2]; l.push(rb.gateX - (it.side === 'back' ? -1 : 1)*0.006, 0.057, (z0 + z1)/2, 0.006, 0.045, Math.abs(z1 - z0)/2);
  const g = rb.arm && spec.flower.arm; if (g) { let far = 0, wide = g.half; const at = (x, y, t) => { far = Math.max(far, Math.hypot(x, y) + t); }; for (const b of g.bars) { at(b[0], b[1], b[4]); at(b[2], b[3], b[4]); wide = Math.max(wide, Math.abs(b[5]), Math.abs(b[6] ?? 0)); } for (const [p, q] of g.faces) { at(p[0], p[1], 0.006); at(q[0], q[1], 0.006); } l.push(g.pivot[0], g.pivot[1], 0, far, far, wide); } // the match loader: all that its flap and ramp can reach, turning about their hinge
  return Float64Array.from(l);
}
const OFF = Object.freeze(newCmd());
function copyCmd(a, b) { a = a || OFF; b.fwd=finite(+a.fwd); b.strafe=finite(+a.strafe); b.turn=finite(+a.turn); b.intake=clamp(finite(+a.intake),-1,1); b.shoot=!!a.shoot; b.spin=!!a.spin; b.autoAim=!!a.autoAim; b.turret=clamp(finite(+a.turret),-1,1); b.hood=clamp(finite(+a.hood),-1,1); b.flower=!!a.flower; b.rpmTrim=finite(+a.rpmTrim); b.pilot=!!a.pilot; }
