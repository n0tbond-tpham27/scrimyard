// Flywheel and catapult launchers: rotor dynamics, velocity loop, turret/hood servos, per-shot energy exchange.
import { BALL } from '../../shared/constants.js';
import { Motor, Shaft } from './motor.js';
import { clamp, DEG, gauss, hash1, rot } from './mathx.js';

const KP = 2.5;                                           // velocity loop gain, duty per (error / maxRPM); shooter.gain multiplies it, for a light wheel straight on the motor, which would otherwise come back slower than in the logs
/** exit speed / wheel surface speed. spec.shooter.exitRatio (> 0) is used directly; otherwise spec.shooter.slip is read as this ratio when >= 0.35, as a slip fraction when smaller. */
export function exitRatio(s) {
  if (s.exitRatio > 0) return s.exitRatio;
  const base = s.dual ? 0.9 : 0.5;                       // two wheels: ball leaves near surface speed; one wheel + hood: it rolls, so ~half
  if (!(s.slip > 0)) return s.dual ? 0.85 : 0.47;
  return s.slip >= 0.35 ? s.slip : base * (1 - s.slip);
}
/** backspin of the ball, rim speed / flight speed. spec.shooter.backspin gives it directly (0..1); otherwise two wheels: almost none, one wheel + fixed hood: it nearly rolls along the hood */
export const spinShare = s => s.type === 'catapult' || s.spin === 'none' ? 0 : (s.backspin >= 0 ? s.backspin : s.dual ? 0.12 : 0.8) * (s.spin === 'top' ? -1 : 1);
const ETA = 0.55;                                        // share of the wheel's lost energy that ends up in the ball, estimate
const SPIN_E = 1.25;                                     // ball energy incl. rotation / translational energy
/** real balls vary: per-ball constant mass and diameter errors (manual 9.8: "may vary in size"), estimate +-3 % mass, +-2 % dia */
export const ballVar = (b, salt = 0) => ({ dm: 0.03 * hash1((b.id ?? 0) + salt, 1), dr: 0.02 * hash1((b.id ?? 0) + salt, 2) });
/** every match has its own set of balls: without this, ball 40 was the same oversized one in every match and red 1 always started with it */
const ballSet = sim => sim._ballSet ??= 64 * Math.floor(sim.rng() * 1e6);

export class Shooter {
  constructor(robot, s = robot.spec.shooter) {
    this.robot = robot; this.s = s; this.cat = s.type === 'catapult';
    this.hoodMin = s.elevDeg.min * DEG; this.hoodMax = s.elevDeg.max * DEG; this.hood = this.hoodCmd = clamp(s.elevDeg.default, s.elevDeg.min, s.elevDeg.max) * DEG;
    this.turret = this.turretCmd = this.turretV = 0; this.tMin = s.turret ? s.turret.min*DEG : 0; this.tMax = s.turret ? s.turret.max*DEG : 0; this.tRate = s.turret ? s.turret.rateDps*DEG : 0; this.turnMax = Math.max(1.5, this.tRate*0.5); this.free = !!s.turret?.continuous; /* rad/s the robot may turn while it fires: half of what the turret can take back */ if (this.free) { this.tMin = -1e9; this.tMax = 1e9; }
    this.az = (s.azimuthDeg || 0) * DEG; this.ratio = exitRatio(s); this.trimT = this.trimH = 0;
    const p = robot.spec.path.points.at(-1); this.pivot = s.turret?.pivot || [p[0], 0, p[2]];
    { const q = s.squeeze === undefined ? 0.003 : s.squeeze > 0.2 ? s.squeeze/1000 : s.squeeze; this.gripSigma = 0.009*clamp(0.003/Math.max(q, 0.0008), 0.7, 1.6); } // barely squeezed balls slip more
    this.lastShot = -9; this.settle = 0; this.meas = 0; this.duty = 0; this.shots = 0; this.target = 0; this.ready = false; this.tick = 0;
    if (this.cat) { const c = s.catapult || (s.catapult = { speed:5, balls:1, resetS:0.8 }); this.c = { speed:c.speed, balls:c.balls || 1, abreast:c.abreast || Math.min(2, c.balls || 1), pitch:c.ballPitch || 0.0745, tuned:!!c.powerByCount, resetS:c.resetS || 0.8 }; this.phase = 'ready'; this.t = 0; this.arm = 0; this.rpm = 0; this.maxRPM = 0; }
    else {
      const J = s.inertia || 5e-4; this.shaft = new Shaft(new Motor(s.motor, s.motors || 1), s.gear || 1, J, 0.004); this.J = this.shaft.J; this.kS = this.shaft.fr/(this.shaft.m.torqueStall(12)*this.shaft.g);
      this.maxRPM = Math.min(s.maxRPM || 6000, this.shaft.freeSpeed * 30/Math.PI * 0.97);
    }
  }
  get amps() { return this.cat ? (this.phase === 'reset' ? 4 : 0) : this.shaft.amps; }
  get liveRPM() { return this.cat ? 0 : this.shaft.w * 30/Math.PI; }
  /** wheel speed loss while one ball of mass m leaves at v */
  drop(w, m, v) { return w > 1 ? Math.min(w*0.6, m*v*v*0.5*SPIN_E/ETA/(this.J*w)) : 0; }
  speedAt(rpm, m = BALL.pollen.m) { // exit speed for a wheel turning at rpm just before the shot
    if (this.cat) return this.c.speed;
    const w = rpm*Math.PI/30, k = this.ratio*this.s.wheelR; let v = k*w; for (let i = 0; i < 2; i++) v = k*(w - 0.5*this.drop(w, m, v)); return v;
  }
  rpmFor(v, m = BALL.pollen.m) { const k = this.ratio*this.s.wheelR; let w = v/k; for (let i = 0; i < 3; i++) w = v/k + 0.5*this.drop(w, m, v); return w*30/Math.PI; }
  exitLocal(o = [0,0,0]) { // exit point in robot frame (rotates with the turret)
    const e = this.s.exit; if (!this.s.turret || !this.turret) { o[0]=e[0]; o[1]=e[1]; o[2]=e[2]; return o; }
    const c = Math.cos(this.turret), n = Math.sin(this.turret), x = e[0]-this.pivot[0], z = e[2]-this.pivot[2];
    o[0] = this.pivot[0] + c*x + n*z; o[1] = e[1]; o[2] = this.pivot[2] - n*x + c*z; return o;
  }
  dirLocal(dAz = 0, dEl = 0) { const a = this.az + this.turret + dAz, e = this.hood + dEl, c = Math.cos(e); return [c*Math.cos(a), Math.sin(e), -c*Math.sin(a)]; }

  /** aim: {turret,hood,rpm} targets (rad, rad, rpm), spin: run the wheel */
  step(dt, aim, spin, vbat, enabled) {
    const s = this.s;
    if (enabled && s.turret) { // rate + acceleration limited position loop
      const want = clamp(aim.turret, this.tMin, this.tMax), err = want - this.turret, acc = this.tRate * 12;
      const v = clamp(err*22 + (aim.turretFF || 0), -this.tRate, this.tRate); this.turretV += clamp(v - this.turretV, -acc*dt, acc*dt);
      this.turret = clamp(this.turret + this.turretV*dt, this.tMin, this.tMax);
    } else this.turretV = 0;
    if (enabled) { const h = clamp(aim.hood, this.hoodMin, this.hoodMax), r = 200*DEG*dt; this.hood += clamp(h - this.hood, -r, r); } // hood servo ~200 deg/s at the hood, estimate
    this.hoodCmd = clamp(aim.hood, this.hoodMin, this.hoodMax);
    if (this.cat) return this.stepCat(dt, enabled);
    this.target = enabled && spin ? clamp(aim.rpm, 0, this.maxRPM) : 0;
    if (this.tick++ % 5 === 0) { // ~50 Hz controller on an encoder with real quantisation (hub velocity: 50 ms window), partly low-passed as teams do
      const q = 60 / (0.05 * this.shaft.m.cpr * (s.gear || 1)), m = Math.round(this.liveRPM / q) * q; this.meas += 0.35*(m - this.meas);
      const err = this.target - this.meas;
      this.duty = this.target < 10 ? 0 : err > 0.12*this.target ? 1 : // flat out until close, as team spin-up logs show
        clamp((this.kS + this.target/(this.shaft.freeSpeed*30/Math.PI))*(12/vbat) + err*(KP*(s.gain || 1)/this.maxRPM), 0, 1);
      // voltage-compensated kS + kF feed-forward, plus kP: tuned so a wheel is back 0.15-0.30 s after a shot, as in the logs of FTC 20245 (median 0.22 s)
    }
    this.shaft.step(dt, this.duty, vbat);
    const e = this.target > 10 ? Math.abs(this.meas - this.target)/this.target : 1;               // judged on the measured (lagging) speed, like the robot's own code
    this.settle = e < (this.ready ? 0.03 : 0.015) ? this.settle + dt : 0; this.ready = this.settle > 0.04 && !(this.robot.sim.time - this.lastShot < 0.075); // the dip needs one velocity window to show up
  }
  stepCat(dt, enabled) {
    const c = this.c; this.t += dt;
    if (this.phase === 'throw') { this.arm = Math.min(1, this.t/0.09)*Math.min(1, this.t/0.09); if (this.t >= 0.09) { this.phase = 'reset'; this.t = 0; this.release = true; } }
    else if (this.phase === 'reset') { if (enabled) this.arm = 1 - Math.min(1, this.t/c.resetS); else this.t -= dt; if (this.t >= c.resetS) { this.phase = 'ready'; this.arm = 0; } }
    this.ready = this.phase === 'ready';
  }
  fire(ball, speed, off = null, scatter = 1) {
    const rb = this.robot, sim = rb.sim, rng = sim.rng, nect = ball.kind !== 'pollen';
    // entry offset: how far off-centre the ball meets the wheel -> direction error (estimate: sigma 0.8 deg az, 0.7 deg el; NECTAR is held tighter)
    const dAz = gauss(rng)*0.8*DEG*scatter*(nect ? 0.8 : 1), dEl = gauss(rng)*0.7*DEG*scatter, d = this.dirLocal(dAz, dEl), ex = this.exitLocal();
    if (off) for (let i = 0; i < 3; i++) ex[i] += off[i];
    const w = rb.toWorld(ex), v0 = rb.velAt(w), dw = rot(rb.R, d), rt = rot(rb.R, [-d[2], 0, d[0]]), h = Math.hypot(rt[0], rt[1], rt[2]) || 1;
    const spin = this.cat ? 3 : spinShare(this.s)*speed/ball.r, sp = (spin + gauss(rng)*0.04*speed/ball.r)/h; // backspin axis = robot-right of the shot
    sim.balls.release(ball, { pos:{ x:w[0], y:w[1], z:w[2] }, vel:{ x:v0[0]+dw[0]*speed, y:v0[1]+dw[1]*speed, z:v0[2]+dw[2]*speed }, angvel:{ x:rt[0]*sp, y:rt[1]*sp, z:rt[2]*sp }, launched:true });
    ball.launchedBy = rb.index; ball.lastTouched = rb.index; ball.launchTime = sim.time; rb.passThrough(ball, 0.09); this.shots++; this.lastShot = sim.time;
    sim.emit('shot', { robot:rb.index, alliance:rb.alliance, kind:ball.kind, ball:ball.id, speed:+speed.toFixed(2), rpm:Math.round(this.liveRPM), elev:+(this.hood/DEG).toFixed(1) });
  }
  shootBall(ball) { // flywheel: energy balance between wheel and this particular ball
    const { dm, dr } = ballVar(ball, ballSet(this.robot.sim)), m = ball.m*(1+dm), w = this.shaft.w, squash = 1 + 1.2*dr, k = this.ratio*this.s.wheelR*squash;
    let v = k*w, D = 0; for (let i = 0; i < 3; i++) { D = this.drop(w, m, v); v = k*(w - 0.5*D); }
    this.shaft.w = w - D; this.settle = 0; v *= 1 + gauss(this.robot.sim.rng)*this.gripSigma; // 0.9 % at 3 mm squeeze: grip variation, estimate
    this.fire(ball, v);
  }
  shootCatapult(balls) { // arm energy shared by however many balls are loaded (arm effective mass ~0.12 kg, estimate) unless the team tunes the power per count (powerByCount)
    const c = this.c, nom = c.balls*BALL.pollen.m, M = 0.12, mt = balls.reduce((a, b) => a + b.m, 0), base = c.tuned ? c.speed : c.speed*Math.sqrt((M+nom)/(M+mt)), rng = this.robot.sim.rng, n = balls.length;
    balls.forEach((b, i) => { const row = Math.floor(i/c.abreast), inRow = Math.min(c.abreast, n - row*c.abreast), z = (i % c.abreast - (inRow-1)/2)*c.pitch, x = -row*2.05*b.r;
      this.fire(b, base*(1 + x*0.35)*(1 + gauss(rng)*0.015), [x, 0.002, z], 1.2); });
  }
}
