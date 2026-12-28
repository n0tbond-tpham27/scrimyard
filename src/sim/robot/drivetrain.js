// Drivetrain: motor shafts + per-wheel contact patch on foam, solved as a small coupled friction problem.
// Normal force: spring/damper (foam tile) at each wheel's lowest point, so load transfer, rocking and tipping emerge.
// Tangential force: velocity-level projected Gauss-Seidel over all wheels with Coulomb limits (true stiction, no jitter),
// a little compliance (creep), and the body + every drive shaft as unknowns. The result goes to Rapier as one impulse pair.
import { Motor } from './motor.js';
import { clamp, wrap } from './mathx.js';

export const FOAM = {
  k: 15000,        // N/m per wheel at 38 mm width, estimate: ~2 mm sink under a 30 N wheel load on EVA-type soft tile
  zeta: 0.55,      // damping ratio, estimate
  crr: 0.07,      // rolling resistance of a wheel on soft foam, estimate (see docs: calibrated with strafe ratio)
  roller: 0.115,    // drag coefficient of small mecanum rollers rolling on foam, estimate calibrated to the strafe/forward speed ratio
  visc: 0.3,       // N per m/s per kg robot: speed-dependent loss in gears, belts and rollers, from measured top speeds and coast-downs of FTC 19429/20245 (tuner output in their public code)
  omni: 0.07,      // omni roller drag, estimate
  creep: 0.45,     // CFM of tangential contact: gives ~2-4 % longitudinal creep at normal driving force
  kinetic: 0.85,   // sliding / static friction
};
const SQ = Math.SQRT1_2, ITER = 7;

export class Drivetrain {
  constructor(spec) {
    const d = spec.drive; this.type = d.type; this.visc = d.visc ?? FOAM.visc; this.crr = d.crr ?? FOAM.crr; this.roller = d.roller ?? FOAM.roller; this.boost = d.boost || 1; // a robot's file may bring its own losses
    this.gear = d.gear || 1; this.brake = d.brake !== false;
    this.wheels = d.wheels.map((w, i) => ({ i, spec: w, node: w.node, r: w.r, hw: (w.width || 0.038) / 2, pos: w.pos, kind: w.kind,
      left: w.side ? w.side === 'L' : w.pos[2] < 0, q: w.pos[0] * w.pos[2] < 0 ? 1 : -1,  // ground force of an "X" mecanum: FL/BR push forward-right
      mu: d.mu || { long: 0.95, lat: 0.95 }, k: FOAM.k * clamp((w.width || 0.038) / 0.038, 0.5, 1.6), N: 0, pen: 0, slip: 0, angle: 0, shaft: 0, steer: 0, cs: 1, sn: 0 }));
    this.steerRate = (d.steerRateDps || 600) * Math.PI / 180;                 // swerve modules: azimuth slew, estimate unless in the spec
    // Shafts: mecanum / swerve = one per wheel; tank = one per side (chain/gear linked), sharing all motors of that side.
    const eff = Math.abs(this.gear - 1) > 0.02 ? 0.95 : 1;
    const mk = (motors, wheels, left) => {
      const m = new Motor(motors[0].model, motors.length);
      const Jw = wheels.reduce((s, w) => s + 0.6 * wheelMass(w) * w.r * w.r, 0);
      return { m, left, J: Jw + m.J * this.gear * this.gear, w: 0, duty: 0, amps: 0, fr: m.friction * this.gear, stall: m.torqueStall(1) * this.gear * eff * this.boost, damp: m.damping * this.gear * this.gear * this.boost, wheels };
    };
    if (this.type === 'tank') {
      const idle = w => w.spec.driven === false, sides = [true, false].map(L => this.wheels.filter(w => w.left === L && !idle(w)));
      const used = sides.map(ws => new Set(ws.map(w => w.spec.motor)));
      const ms = [[], []]; d.motors.forEach((m, i) => { const a = used[0].has(i), b = used[1].has(i); ms[a && !b ? 0 : b && !a ? 1 : ms[0].length <= ms[1].length ? 0 : 1].push(m); });
      this.shafts = sides.map((ws, i) => mk(ms[i].length ? ms[i] : [d.motors[0]], ws, i === 0));
      for (const w of this.wheels.filter(idle)) { const f = mk([d.motors[0]], [w], w.left); this.shafts.push({ ...f, J:0.6 * wheelMass(w) * w.r * w.r + 1e-5, stall:0, damp:0, fr:0.004, free:true }); } // unpowered wheels just roll
    } else this.shafts = this.wheels.map(w => mk([d.motors[w.spec.motor] || d.motors[0]], [w], w.left));
    this.shafts.forEach((s, i) => s.wheels.forEach(w => { w.shaft = i; }));
    this.rows = [];
    for (const w of this.wheels) for (let k = 0; k < 2; k++) this.rows.push({ w, k, sticky: w.kind === 'traction', s: this.shafts[w.shaft], dx: 0, dz: 0, js: 0, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, K: 1, max: 0, l: 0 });
    this.imp = new Float64Array(6);
  }
  /** teleop-style power mix, normalised so no wheel exceeds 1 */
  mix(fwd, strafe, turn, dt = 1/240) {
    const S = this.shafts;
    if (this.type === 'tank') { const n = Math.max(1, Math.abs(fwd) + Math.abs(turn)); for (const s of S) s.duty = s.free ? 0 : (fwd + (s.left ? -turn : turn)) / n; return; }
    if (this.type === 'swerve') return this.mixSwerve(fwd, strafe, turn, dt);
    const st = strafe * 1.1, n = Math.max(1, Math.abs(fwd) + Math.abs(st) + Math.abs(turn)); // 1.1: the usual teleop strafe boost
    for (const s of S) { const w = s.wheels[0]; s.duty = (fwd + w.q * st + (w.left ? -turn : turn)) / n; }
  }
  /** swerve: each module steers (rate-limited) to its velocity vector, flipping the wheel instead of turning more than 90 deg */
  mixSwerve(fwd, strafe, turn, dt) {
    const W = this.wheels; let rm = 0, n = 1; for (const w of W) rm = Math.max(rm, Math.hypot(w.pos[0], w.pos[2]));
    for (const w of W) { w.tx = fwd + turn*w.pos[2]/rm; w.tz = strafe - turn*w.pos[0]/rm; n = Math.max(n, Math.hypot(w.tx, w.tz)); }
    for (const w of W) {
      const m = Math.hypot(w.tx, w.tz)/n, s = this.shafts[w.shaft]; let sign = 1, e = 0;
      if (m > 0.02) { e = wrap(Math.atan2(-w.tz, w.tx) - w.steer); if (Math.abs(e) > Math.PI/2) { e = wrap(e + Math.PI); sign = -1; } }
      w.steer = wrap(w.steer + clamp(e, -this.steerRate*dt, this.steerRate*dt)); w.cs = Math.cos(w.steer); w.sn = -Math.sin(w.steer);
      s.duty = m > 0.02 ? sign*m*Math.max(0, Math.cos(e)) : 0;                 // cosine scaling while the module is still turning
    }
  }
  get amps() { let a = 0; for (const s of this.shafts) a += s.amps; return a; }
  reset() { for (const s of this.shafts) { s.w = 0; s.duty = 0; s.amps = 0; } for (const r of this.rows) r.l = 0; }

  /** st: {R, pos:[3], v:[3], w:[3], com:[3] world, mInv, iInv:Float64Array(9) world}; returns impulse (at COM) + angular impulse in this.imp */
  step(st, dt, vbat) {
    const { R, com, mInv, iInv } = st, P = this.imp; P.fill(0);
    let vx = st.v[0], vy = st.v[1], vz = st.v[2], wx = st.w[0], wy = st.w[1], wz = st.w[2];
    // floor-plane heading axes
    let hx = R[0], hz = R[6]; const fl = Math.hypot(hx, hz) || 1; hx /= fl; hz /= fl; const sw = this.type === 'swerve';
    const ax = R[2], ay = R[5], az = R[8];                                    // wheel axle (+z local) in world
    const M = 1 / mInv, nW = this.wheels.length;
    const rl = Math.hypot(-ay * ax, 1 - ay * ay, -ay * az) || 1;              // down direction projected in the wheel plane
    const dx = ay * ax / rl, dy = -(1 - ay * ay) / rl, dz = ay * az / rl;
    const edge = clamp(-ay * 25, -1, 1);
    let r = 0;
    for (const w of this.wheels) {
      const p = w.pos, e = edge * w.hw;
      const cx = st.pos[0] + R[0]*p[0] + R[1]*p[1] + R[2]*p[2] + dx*w.r + ax*e;
      const cy = st.pos[1] + R[3]*p[0] + R[4]*p[1] + R[5]*p[2] + dy*w.r + ay*e;
      const cz = st.pos[2] + R[6]*p[0] + R[7]*p[1] + R[8]*p[2] + dz*w.r + az*e;
      const rx = cx - com[0], ry = cy - com[1], rz = cz - com[2];
      const pen = -cy; w.pen = pen; let N = 0;
      if (pen > 0) {
        const vyc = st.v[1] + st.w[2]*rx - st.w[0]*rz, c = 2 * FOAM.zeta * Math.sqrt(w.k * M / nW);
        N = clamp(w.k * Math.min(pen, 0.02) - c * vyc, 0, 40 * M);
        const J = N * dt, tx = -rz*J, tz = rx*J;                              // r x (0,J,0)
        P[1] += J; P[3] += tx; P[5] += tz; vy += J*mInv;
        wx += iInv[0]*tx + iInv[2]*tz; wy += iInv[3]*tx + iInv[5]*tz; wz += iInv[6]*tx + iInv[8]*tz;
      }
      w.N = N;
      const fx = sw ? hx*w.cs - hz*w.sn : hx, fz = sw ? hz*w.cs + hx*w.sn : hz, lx = -fz, lz = fx;  // rolling direction, and its right
      const s = this.shafts[w.shaft], mec = w.kind === 'mecanum';
      const pvx = st.v[0] + st.w[1]*rz - st.w[2]*ry, pvz = st.v[2] + st.w[0]*ry - st.w[1]*rx;
      const sl = pvx*fx + pvz*fz - s.w*w.r, sq = pvx*lx + pvz*lz; w.slip = sl;
      for (let k = 0; k < 2; k++, r++) {
        const o = this.rows[r]; let ux, uz, js, lim;
        if (mec) {
          const q = k ? -w.q : w.q; ux = (fx + q*lx)*SQ; uz = (fz + q*lz)*SQ; js = -w.r*SQ;
          const sp = Math.abs(sl*SQ + q*sq*SQ);
          lim = k ? this.roller : w.mu.long * (FOAM.kinetic + (1-FOAM.kinetic)*Math.exp(-sp/0.15));
        } else if (k === 0) { ux = fx; uz = fz; js = -w.r; lim = w.mu.long * (FOAM.kinetic + (1-FOAM.kinetic)*Math.exp(-Math.hypot(sl, w.kind === 'omni' ? 0 : sq)/0.15)); }
        else { ux = lx; uz = lz; js = 0; lim = w.kind === 'omni' ? FOAM.omni : w.mu.lat * (FOAM.kinetic + (1-FOAM.kinetic)*Math.exp(-Math.hypot(sl, sq)/0.15)); }
        o.dx = ux; o.dz = uz; o.js = js; o.max = lim * N * dt;
        const tx = ry*uz, ty = rz*ux - rx*uz, tz = -ry*ux;                    // r x u, u = (ux,0,uz)
        o.ax = tx; o.ay = ty; o.az = tz;
        o.bx = iInv[0]*tx + iInv[1]*ty + iInv[2]*tz; o.by = iInv[3]*tx + iInv[4]*ty + iInv[5]*tz; o.bz = iInv[6]*tx + iInv[7]*ty + iInv[8]*tz;
        o.K = mInv + tx*o.bx + ty*o.by + tz*o.bz + js*js/s.J;
        o.l = N > 0 ? clamp(o.l * 0.9, -o.max, o.max) : 0;                    // warm start
      }
    }
    // motor torque (implicit back-EMF)
    for (const s of this.shafts) {
      const on = s.duty !== 0 || this.brake;
      let c = 0; for (const w of s.wheels) c += this.visc * w.N/9.81 * w.r*w.r;
      s.w = (s.w + (on ? dt/s.J * s.stall * s.duty * vbat : 0)) / (1 + dt/s.J * ((on ? s.damp : 0) + c));
      let load = s.fr; for (const w of s.wheels) load += this.crr * w.N * w.r;
      s.fmax = load * dt; s.fl = 0;
    }
    // written out twice instead of a function: numbers shared with a closure would be put on the heap one by one
    const rows = this.rows, S = this.shafts, creep = FOAM.creep;
    for (let i = 0; i < rows.length; i++) { const o = rows[i], d = o.l; if (d) { const s = o.s; vx += o.dx*d*mInv; vz += o.dz*d*mInv; wx += o.bx*d; wy += o.by*d; wz += o.bz*d; s.w += o.js*d/s.J; } }
    for (let it = 0; it < ITER; it++) {
      for (let i = 0; i < S.length; i++) { const s = S[i], n = clamp(s.fl - s.w*s.J, -s.fmax, s.fmax); s.w += (n - s.fl)/s.J; s.fl = n; }
      for (let i = 0; i < rows.length; i++) {
        const o = rows[i]; if (o.max <= 0) continue; const s = o.s, was = o.l;
        const slip = vx*o.dx + vz*o.dz + wx*o.ax + wy*o.ay + wz*o.az + o.js*s.w;
        let max = o.max;
        if (o.sticky) { const p = rows[o.k ? i-1 : i+1], u = p.max > 0 ? p.l/p.max : 0; max *= Math.sqrt(Math.max(0.04, 1 - u*u)); } // friction ellipse
        const l = clamp(was - (slip + creep*was)/(o.K + creep), -max, max);
        if (l !== was) { const d = l - was; vx += o.dx*d*mInv; vz += o.dz*d*mInv; wx += o.bx*d; wy += o.by*d; wz += o.bz*d; s.w += o.js*d/s.J; o.l = l; }
      }
    }
    for (let i = 0; i < rows.length; i++) { const o = rows[i], l = o.l; if (l) { P[0] += o.dx*l; P[2] += o.dz*l; P[3] += o.ax*l; P[4] += o.ay*l; P[5] += o.az*l; } }
    for (const s of this.shafts) {
      const on = s.duty !== 0 || this.brake;
      s.amps = on && !s.free ? Math.max(0, s.duty * s.m.current(s.duty*vbat, s.w*this.gear) * s.m.n) : 0;
      for (const w of s.wheels) w.angle += s.w * dt;
    }
    return P;
  }
}
function wheelMass(w) { return (w.kind === 'traction' ? 1.6 : 2.6) * w.r * w.r * w.hw * 2 * Math.PI * 1000 * 0.35 * 0.5 + 0.05; } // kg, estimate from volume (96 mm mecanum -> ~0.17-0.3)
