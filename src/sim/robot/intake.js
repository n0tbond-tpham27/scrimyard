// Intake rollers (free balls in the mouth) and the 1-D ball path (held balls).
import { BALL } from '../../shared/constants.js';
import { Motor, Shaft } from './motor.js';
import { clamp, rot, rotT } from './mathx.js';
import { setVel, setSpin, push, pushAt } from '../lib.js';

const MU_ROLLER = 0.8;       // compliant roller / gecko wheel on PE ball, estimate
const SQUEEZE = 6;           // N normal force of the roller at full engagement, estimate
const SOFT = 1400;           // N/m, how hard the rubber pushes back per metre of squeeze, estimate
const DAMP = 3.5;            // N s/m of the same rubber, estimate
const HARD = 14;             // N, most a floating or compliant roller can press, estimate
const GIVE = 0.010;          // m, squeeze at which a roller starts to ride up on its float (balls the robot is built for), estimate
const DEEP = 0.095;          // m behind the entry in which the ramp and the next roller still work on a ball, estimate
const GRIP = 22;             // m/s^2 max acceleration of a ball on the path belt, estimate
const GRIPS = { gecko:30, silicone:26, rubber:26, belt:22, foam:16, tpu:18, none:0 }; // per path.zones[].grip, m/s^2 at 3 mm squeeze, estimates
const ARCH = 0.06;          // chance that two balls meeting at a narrow throat arch across it, estimate
const SHAKE = 1.2;           // per second: chance that running rollers shake an arch or a tight ball loose without reversing, estimate
const LOOSE = 6;             // per second: the same for two balls at the mouth, which the running roller keeps knocking about (about 0.2 s), estimate
const JAM = 0.006;          // chance per ball at a tight spot of risk 1, estimate: a robot with a few such spots jams about once in 20-50 loads
const COAST = 0.35;          // m/s^2 rolling resistance on plastic/sheet where nothing drives the ball (~0.035 g), estimate
const ROLL = 0.6;            // a rolling hollow ball accelerates at 1/(1+2/3) of the slope
/** What is left after dt of an offset that dies away with 18/s. Asked for every ball in every step, so the last answer is kept */
let fadeT = -1, fadeV = 1, fadeBy = null; const fade = dt => { if (dt !== fadeT || fadeBy !== Math.exp) { fadeT = dt; fadeBy = Math.exp; fadeV = Math.exp(-dt*18); } return fadeV; };
const mm = v => v > 0.2 ? v / 1000 : v;   // squeeze may be given in m or mm
/** along-path centre spacing of two balls of diameter d in a channel of width w: single file, staggered, or n abreast */
export const pitchFor = (w, d) => w >= 1.97*d ? 1/Math.floor(w/d + 0.03) : w <= d*1.02 ? 1 : clamp(Math.sqrt(1 - ((w - d)/d)*((w - d)/d)), 0.5, 1);
/** s a ball must stay in the running intake before it counts as held, estimate */
export const HELD = 0.25;
const NONE = [];                                           // no ball in the mouth
export const isNectar = b => b.kind !== 'pollen';

function segments(pts) { const seg = []; let L = 0;
  for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i+1], d = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], l = Math.hypot(...d) || 1e-6; seg.push({ s0:L, l, d:d.map(x => x/l), a }); L += l; }
  return { seg, L };
}
function pointAt(seg, s, o) { let g = seg[0]; for (const x of seg) if (s >= x.s0) g = x; const u = s - g.s0; for (let i = 0; i < 3; i++) o[i] = g.a[i] + g.d[i]*u; return o; }

/** Separate storage channel for NECTAR (size-sorting robots, spec.path.nectar). Loaded by the intake, emptied through a gate: cmd.flower opens it.
 *  With n.shooter the channel ends at a second launcher (robot.shooter2) and NECTAR is launched once the main path is empty.
 *  n.out: the way from the gate over the front edge to where the ball drops free, so it never lands on the bumper.
 *  n.lift (m/s, with n.shooter): n.out is a powered lift from the gate up to that launcher. NECTAR waits at the gate, the FLOWER button leaves it there, and a reversed intake brings it back out of the mouth.
 *  n.stops: [s, z] for the first, second, ... NECTAR in a wide tray: how far along the way it waits, and how far (m) beside it. */
export class NectarLane {
  constructor(robot, n, speed) { this.robot = robot; this.n = n; this.L = segments(n.points).L; this.seg = segments(n.out ? n.points.concat(n.out) : n.points).seg; this.end = this.L + (n.out ? segments([n.points.at(-1), ...n.out]).L : 0); this.items = []; this.speed = Math.min(1.2, speed || 1); this.open = 0; this.stops = n.stops || null; }
  get full() { return this.items.length >= (this.n.capacity || 1); }
  get past() { return this.items.some(x => x.s > this.L + 0.002); }
  entryFree(b) { const t = this.items.at(-1); return !this.full && (!t || t.s > 2*b.r || !!this.stops && t.s > this.stops[this.items.length - 1][0] - 0.004); }
  /** the offset it came in with dies away; in a wide tray it settles on its own side */
  settle(x, dt) { const f = fade(dt), z = this.stops && x.s <= this.L + 0.002 ? this.stops[this.items.indexOf(x)][1] : 0; x.off[0] *= f; x.off[1] *= f; x.off[2] = z + (x.off[2] - z)*f; }
  /** reversed intake: back out of the mouth, last one first */
  back(dt, path, vr) { const I = this.items; for (const x of I) if (x.s <= this.L + 0.002) { x.v = -0.6; x.s += x.v*dt; } while (I.length && I.at(-1).s < 0) path.drop(I.pop(), -0.6, vr); }
  at(s, o = [0,0,0]) { return pointAt(this.seg, s, o); }
  take(b, l) { const rb = this.robot, p = pointAt(this.seg, 0, [0,0,0]); rb.sim.balls.capture(b, rb.index); this.items.push({ ball:b, s:0, v:0.3, off:[l[0]-p[0], l[1]-p[1], l[2]-p[2]], roll:0, local:l.slice(), lane:this }); rb.syncHeld(); rb.sim.emit('intake', { robot:rb.index, alliance:rb.alliance, kind:b.kind, ball:b.id }); }
  /** Room for the ball at s, outside the robot? A wall, a FLOWER, a robot or another ball in front stops it on its way over the edge. */
  clear(b, s) { const rb = this.robot, w = rb.toWorld(this.at(s)), S = rb.sim.RAPIER; return !rb.sim.world.intersectionWithShape({ x:w[0], y:w[1], z:w[2] }, { x:0, y:0, z:0, w:1 }, new S.Ball(b.r - 0.008), S.QueryFilterFlags?.EXCLUDE_SENSORS, (4 << 16) | 7, undefined, rb.body); }
  step(dt, power, gate) {
    if (!this.items.length && this.open === 0 && !gate) return; const past = this.past; if (!this.robot.arm || this.n.lift) this.open = clamp(this.open + (gate || past ? dt : -dt)*5, 0, 1); /* a flap that is also the match loader moves in arm.js */ let lim = (gate || !this.n.out) && this.open > 0.8 ? Infinity : this.L; const rb = this.robot; // a ball already on the lowered flap keeps it down
    for (const x of this.items) {
      if (x.s > this.L + 0.002) { let g = this.seg[0]; for (const q of this.seg) if (x.s >= q.s0) g = q; x.v = this.n.lift || Math.max(0.3, x.v - ROLL*9.81*g.d[1]*dt); const s = Math.min(this.end, x.s + x.v*dt); if (this.n.lift || this.clear(x.ball, s)) x.s = s; else x.v = 0; lim = x.s - 2*x.ball.r; this.settle(x, dt); continue; } // rolls down over the edge by itself
      const v = this.open > 0.8 ? Math.max(0.5, power*this.speed) : power*this.speed; x.v += clamp(v - x.v, -GRIP*dt, GRIP*dt); x.s = Math.min(lim, Math.max(x.s, 0) + Math.max(0, x.v)*dt); if (x.s === lim) x.v = 0; lim = this.stops ? this.stops[Math.min(this.stops.length, this.items.indexOf(x) + 2) - 1][0] : x.s - 2*x.ball.r;
      this.settle(x, dt);
    }
    if (this.items.length && this.items[0].s >= this.end + (this.n.out ? -1e-6 : 0.002)) {
      const s2 = rb.shooter2; if (s2 && !rb.active.flower) { s2.shootBall(this.items.shift().ball); rb.syncHeld(); return; }
      if (this.n.out) { // clear of the robot: it drops there, unless something stands in the way. Then it waits on the flap until the robot backs off
        const x = this.items[0], b = x.ball, w = rb.toWorld(this.at(this.end)); if (!this.clear(b, this.end)) { x.v = 0; return; }
        this.items.shift(); const v0 = rb.velAt(w), u = rot(rb.R, this.seg.at(-1).d.map(q => q*x.v)); rb.sim.balls.release(b, { pos:{ x:w[0], y:w[1], z:w[2] }, vel:{ x:v0[0]+u[0], y:v0[1]+u[1], z:v0[2]+u[2] }, angvel:{ x:0, y:0, z:0 }, launched:false });
        rb.path.eject.set(b, rb.sim.time + 1); rb.syncHeld(); rb.sim.emit('eject', { robot:rb.index, alliance:rb.alliance, kind:b.kind, ball:b.id }); return;
      }
      const b = this.items.shift().ball, R = rb.R, d = this.seg.at(-1).d, w = rb.toWorld(this.n.exit || this.n.points.at(-1)), v0 = rb.velAt(w), u = rot(R, [d[0]*0.9, 0, d[2]*0.9]);
      rb.sim.balls.release(b, { pos:{ x:w[0], y:Math.max(w[1], b.r+0.002), z:w[2] }, vel:{ x:v0[0]+u[0], y:v0[1], z:v0[2]+u[2] }, angvel:{ x:0, y:0, z:0 }, launched:false }); rb.passThrough(b, 0.35); rb.path.eject.set(b, rb.sim.time + 1); rb.syncHeld();
      rb.sim.emit('eject', { robot:rb.index, alliance:rb.alliance, kind:b.kind, ball:b.id });
    }
  }
}

export class BallPath {
  constructor(robot) {
    const sp = robot.spec, p = sp.path, it = sp.intake; this.robot = robot; this.p = p; this.it = it;
    this.pts = p.points; const { seg, L } = segments(this.pts); this.seg = seg;
    this.L = L; this.items = []; this.sent = 0; /* balls fired since the gate opened */                         // front of path (next to be shot) first: {ball,s,v,off:[3],spin}
    this.gate = Math.max(0, L - BALL.pollen.r - 0.004);   // the front ball waits just short of the wheel
    // Hoppers are often wider than one ball: balls then stagger, so the pitch is what fits `capacity` balls between entry and gate.
    this.pitch = clamp(this.gate / Math.max(1e-3, (p.capacity - 1) * 2 * BALL.pollen.r), 0.3, 1);
    if (p.rest?.length > 1 && !p.width) { const r = [...p.rest].sort((a, b) => a - b); this.pitch = clamp((r.at(-1) - r[0])/(r.length - 1)/(2*BALL.pollen.r), 0.4, 1.3); }
    this.width = p.width?.length ? [...p.width].sort((a, b) => a.s - b.s) : null; if (this.width) this.pitch = 1;
    // a stopper/indexer holds the front ball short of itself; openS = time it needs to let one through
    const G0 = (p.gates || []).filter(g => Number.isFinite(g.s) && !/sort/i.test(g.kind || '')).sort((a, b) => a.s - b.s).at(-1);
    this.g0 = G0 || null; this.gateOpen = 0; this.lastPass = -9; this.pace = Math.max(0, (sp.shooter.feedInterval || 0) - 0.01);              // minimum spacing at the gate
    // time from opening the gate to touching the wheel: the feed may start that much before feedInterval is over
    { const z = p.zones?.find(z => G0 && z.s0 <= G0.s && z.s1 >= G0.s), v = Math.max(0.1, z?.speed || p.speed || 1); this.feedLead = Math.min(0.85*(sp.shooter.feedInterval || 0.1), (G0?.openS || 0) + (L - this.gate)/v); this.fireAt = -9; }
    this.volley = !!G0 && !/index|windmill/i.test(G0.kind || ''); this.perBall = !!G0 && /index|windmill/i.test(G0.kind || ''); if (G0) this.gate = clamp(G0.s - BALL.pollen.r, 0.02, this.gate);
    // causes that name a condition only count when it holds
    this.jams = (p.jams || []).filter(j => Number.isFinite(j.s) && j.risk > 0).map(j => ({ ...j, pair:/side by side|two (balls|pollen)|together/i.test(j.cause || ''), nectar:/^NECTAR/.test(j.cause || ''), last:/\b4th\b/.test(j.cause || '') })); this.stuck = null; this.jamCause = null;
    this.roller = new Shaft(new Motor(it.motor), it.gear, 6e-5);
    this.belt = new Shaft(new Motor(p.motor), p.gear, 8e-5);
    this.beltR = (p.speed || 1) / Math.max(1, this.belt.freeSpeed);        // effective radius that yields the nominal speed at 12 V
    // powered zones; without path.zones the whole path is one belt (the main path motor)
    this.shafts = [this.belt]; const key = z => `${z.motor || p.motor}|${z.gear || p.gear}`, map = new Map([[key(p), this.belt]]);
    this.zones = p.zones?.length ? p.zones.map(z => {
      const driven = z.driven !== false && z.grip !== 'none'; let sh = null;
      if (driven) { sh = map.get(key(z)); if (!sh) { sh = new Shaft(new Motor(z.motor || p.motor), z.gear || p.gear, 6e-5); sh.brake = true; map.set(key(z), sh); this.shafts.push(sh); } }
      const sq = z.squeeze === undefined ? 1 : clamp(mm(z.squeeze)/0.003, 0.25, 1.5), v = z.speed || (z.rollerR ? sh?.freeSpeed*z.rollerR*0.5 : p.speed) || 1;
      if (sh && this.perBall && z.s0 <= G0.s && z.s1 >= G0.s) sh.feeder = true; // windmill / indexer: turns only while shooting
      return { s0:z.s0, s1:z.s1, sh, R:sh ? v/Math.max(1, sh.freeSpeed) : 0, grip:driven ? (GRIPS[z.grip] ?? GRIP)*sq : 0 };
    }) : [{ s0:-1, s1:9, sh:this.belt, R:this.beltR, grip:GRIP }];
    // a soft roller still drags a ball whose centre is just past it (1.4 cm, a third of the grip; estimates)
    this.over = this.zones.filter(z => z.sh).map(z => ({ ...z, s0:z.s1, s1:z.s1 + 0.014, grip:z.grip*0.35 }));
    this.entry = { s0:-1, s1:0.04, sh:this.roller, R:it.rollerR*0.5, grip:GRIP };
    this.accepts = new Set(it.accepts || ['pollen']);
    this.lane = p.nectar ? new NectarLane(robot, p.nectar, p.speed) : null; this.jam = 0; this.jamRev = 0; this.pairT = -1; this.eject = new Map(); this.inMouth = 0; this.contact = [];
    this.press = 0; this._near = []; this._mid = { x:0, y:0, z:0 }; this._wc = [0,0,0]; this._l = [0,0,0]; this._d = [0,0,0];
    this.rub = new Map();                                  // friction impulse of the roller on each ball it touches, carried over between steps
    this.gripped = new Map();                              // free balls the running intake holds against the robot -> seconds. They count as CONTROL (glossary: "stuck in, on, or under the ROBOT")
    const M0 = it.mouth, z0 = it.roller?.z0 ?? M0.c[2] - M0.h[2], z1 = it.roller?.z1 ?? M0.c[2] + M0.h[2];
    this.axle = { x: it.roller?.x ?? M0.c[0], y: it.roller?.y ?? it.rollerR + 0.064, z0, z1 }; // the roller: a soft cylinder where the CAD has it, from end to end
    const m = it.mouth; this.mR = Math.max(Math.hypot(...m.h) + 0.06, Math.hypot(0.14, 0.1, (z1 - z0)/2 + 0.04), it.corner ? Math.abs(it.corner.wheels[0][2]) + 0.12 : 0);
    const t = this.seg[0].d; this.out = [-t[0], 0, -t[2]]; const n = Math.hypot(this.out[0], this.out[2]);
    this.out = n > 0.2 ? [this.out[0]/n, 0, this.out[2]/n] : [it.side === 'back' ? -1 : 1, 0, 0];
    // how far ahead a ball can be touched; intake.reachesWall (from a CAD section) overrides the boxes for balls lying against a wall
    const sx = it.side === 'back' ? -1 : 1, cf = Math.max(...sp.colliders.map(c => sx*c.c[0] + c.h[0])); this.sx = sx;
{ // how far ahead of its axis the roller meets a POLLEN on the floor; intake.reachesWall (from a CAD section) decides whether it still gets one lying against a wall
      const A = this.axle, S = it.rollerR + BALL.pollen.r, dy = Math.max(A.y, 2*BALL.pollen.r + it.rollerR - GIVE) - BALL.pollen.r, X = Math.sqrt(Math.max(1e-6, S*S - dy*dy)), wall = cf - BALL.pollen.r - sx*A.x;
      this.stretch = X/Math.max(0.004, it.reachesWall === true ? Math.max(X, wall + 0.012) : it.reachesWall === false ? Math.min(X, wall - 0.004) : X);
    }
  }
  at(s, o = [0,0,0]) { return pointAt(this.seg, s, o); }
  widthAt(s) { const W = this.width; if (!W) return 0; if (s <= W[0].s) return W[0].w; for (let i = 1; i < W.length; i++) if (s < W[i].s) { const a = W[i-1], b = W[i]; return a.w + (b.w - a.w)*(s - a.s)/Math.max(1e-6, b.s - a.s); } return W.at(-1).w; }
  gap(a, b, s = 0) { const d = a.r + b.r; return d * (this.width ? pitchFor(this.widthAt(s), d) : this.pitch); }
  zoneAt(s) {
    for (const z of this.zones) if (z.sh && s >= z.s0 && s <= z.s1) return z;
    if (s > 0.04) for (const z of this.over) if (s > z.s0 && s <= z.s1) return z;
    return s <= 0.04 ? this.entry : null;                 // right behind the mouth the intake roller itself is still on the ball
  }
  /** where a held ball sits (staggered sideways where the channel is wide) */
  place(it, o) { this.at(it.s, o); if (this.width) o[2] += it.z; return o; }
  /** half of the sideways room a ball has at s */
  room(s, b) { return Math.max(0, this.widthAt(s)/2 - b.r); }
  accept(ball) { return this.accepts.has(isNectar(ball) ? 'nectar' : 'pollen'); }
  get amps() { let a = this.roller.amps; for (const s of this.shafts) a += s.amps; return a; }
  clear() { this.items.length = 0; this.gripped.clear(); this.rub.clear(); this.stuck = null; this.jam = 0; this.jamRev = 0; if (this.lane) this.lane.items.length = 0; }
  /** balls on board plus those the running intake holds (the CONTROL limit is 4, G407) */
  get count() { let n = this.items.length + (this.lane ? this.lane.items.length : 0); for (const t of this.gripped.values()) if (t > HELD) n++; return n; }
  get full() { return this.items.length + (this.lane?.n.shooter ? this.lane.items.length : 0) >= this.p.capacity; } // a separate NECTAR channel has room of its own; more than 4 on board is a rules matter (G407), not a mechanical one. A second launch channel shares the tray
  entryFree(ball) { const t = this.items[this.items.length-1]; return !this.full && this.jam <= 0 && (!t || t.s >= this.gap(t.ball, ball, 0)); }

  /** power: roller command; feed: 0 hold at gate, 1 feed the wheel; advance: run the belt until the front ball is at the gate; returns the balls that reached the wheel, or null */
  step(dt, power, feed, vbat, advance = false) {
    const rb = this.robot, sim = rb.sim, R = rb.R, c = this.it.mouth.c, h = this.it.mouth.h, items = this.items;
    // --- shafts
    let load = (this.press || 0) * MU_ROLLER * 0.35 * this.it.rollerR + (this.jam > 0 ? this.roller.m.torqueStall(9) * this.roller.g * 0.7 : 0);
    this.roller.step(dt, power, vbat, load);
    let settled = items.length > 0 && items[0].s >= this.gate - 1e-4 && items[0].s <= this.gate + 0.003; /* one past the gate is brought on to the wheel */ for (let i = 1; settled && i < items.length; i++) settled = items[i-1].s - items[i].s <= this.gap(items[i-1].ball, items[i].ball, items[i].s) + 0.002;
    const beltCmd = power < -0.05 ? power : feed || (advance && !settled) ? 1 : power > 0.05 && !(settled && this.full) ? power : 0;
    this.belt.brake = true;
    for (let k = 0; k < this.shafts.length; k++) { const sh = this.shafts[k]; let l = 0; for (let i = 0; i < items.length; i++) { const it = items[i], z = this.zoneAt(it.s); if (z && z.sh === sh) l += (isNectar(it.ball) ? 1.6 : 0.8) * z.R * 0.5; } sh.step(dt, sh.feeder ? (beltCmd < 0 ? beltCmd : feed || advance ? 1 : 0) : beltCmd, vbat, l + (this.stuck ? sh.m.torqueStall(9)*sh.g*0.6 : 0)); } // 0.8 / 1.6 N drag per ball, estimate
    const vb = this.belt.w * this.beltR, vr = this.roller.w * this.it.rollerR;
    // --- free balls in the mouth
    this.contact.length = 0;
    if (this.jam > 0) { // two balls arched across the throat: rollers reversing clears it, otherwise it shakes loose now and then
      if (power < -0.1) this.jamRev += dt; if (this.jamRev > 0.2 || ((power > 0.1 || advance) && sim.rng() < (this.stuck ? SHAKE : LOOSE)*dt)) { this.jam = 0; this.jamRev = 0; this.stuck = null; this.jamCause = null; } else this.jam += dt;
    }
    else if (this.stuck) { this.stuck = null; this.jamCause = null; }
    if (this.eject.size) for (const [b, t] of this.eject) if (sim.time > t) this.eject.delete(b);
    // free balls within mR of the middle of the mouth, and those of them the roller or the space behind it can reach
    const wc = rb.toWorld(c, this._wc), m = this._mid, L = this._l; m.x = wc[0]; m.y = wc[1]; m.z = wc[2]; const near = sim.balls.near(m, this.mR, this._near); let mouth = NONE;
    for (let i = 0; i < near.length; i++) {
      const b = near[i]; if (b.state !== 'free' || !b.body) continue; const d = this._d; d[0] = b.pos.x - rb.p[0]; d[1] = b.pos.y - rb.p[1]; d[2] = b.pos.z - rb.p[2]; rotT(R, d, L);
      const k = this.meet(L, b); if (k) { if (mouth === NONE) mouth = []; mouth.push({ b, l:[L[0], L[1], L[2]], k }); }
    }
    const P0 = this.pts[0]; this.inMouth = mouth.length; const shut = this.shutter(power, mouth);
    if (this.rub.size) for (const b of this.rub.keys()) if (b.state !== 'free' || !mouth.some(m => m.b === b)) this.rub.delete(b);
    const grip = this.gripped, inward = power > 0.05 && this.roller.w > 0; if (grip.size) for (const b of grip.keys()) if (!inward || b.state !== 'free' || !mouth.some(m => m.b === b)) grip.delete(b);
    const C = this.it.corner; if (C && Math.abs(vr) > 0.05) for (const cw of C.wheels) for (const b of near) { // horizontal corner wheels sweep balls in toward the roller
      if (b.state !== 'free' || b.pos.y > 0.12) continue; const l = rotT(R, [b.pos.x - rb.p[0], b.pos.y - rb.p[1], b.pos.z - rb.p[2]]), nx = l[0]-cw[0], nz = l[2]-cw[2], d = Math.hypot(nx, nz) || 1e-6; if (d > C.r + b.r + 0.006) continue;
      const sg = Math.sign(-cw[2])*Math.sign(vr), vs = C.rpm*Math.PI/30*C.r, v0 = rb.velAt([b.pos.x, b.pos.y, b.pos.z]), bv = b.body.linvel(), rel = rotT(R, [bv.x-v0[0], bv.y-v0[1], bv.z-v0[2]]);
      const N = clamp((C.r + b.r - d)*400, 0, 6), t = [nz/d*-sg, 0, nx/d*sg], j = clamp((vs - rel[0]*t[0] - rel[2]*t[2])*b.m, 0, (0.5 + MU_ROLLER*N)*dt), J = rot(R, [t[0]*j + nx/d*N*dt, 0, t[2]*j + nz/d*N*dt]); push(b.body, J[0], J[1], J[2]); b.lastTouched = rb.index;
    }
    this.press = mouth.length ? this.work(mouth, power, shut, vr, inward, dt) : 0;
    // --- held balls: belt friction + spacing contacts, front to back
    const g0 = this.g0; if (g0?.openS > 0) this.gateOpen = clamp(this.gateOpen + (feed ? dt : -dt)/g0.openS, 0, 1); else this.gateOpen = feed ? 1 : 0;
    const open = feed && this.gateOpen >= 1, n = items.length; let fired = null;
    for (let i = 0; i < n; i++) { // forces: powered zones grip the ball, elsewhere it coasts on gravity and friction
      const x = items[i], z = this.zoneAt(x.s); x.s0 = x.s;
      if (x === this.stuck || x.atWheel) { x.v = 0; continue; }
      if (z && z.sh && (beltCmd || z.sh.w !== 0 || z.sh.brake)) x.v += clamp((beltCmd || z.sh.feeder ? z.sh.w*z.R : 0) - x.v, -z.grip*dt, z.grip*dt);
      else { let q = this.seg[0]; for (const e of this.seg) if (x.s >= e.s0) q = e; const A = rb.acc, a = -ROLL*(q.d[0]*A[0] + q.d[1]*A[1] + q.d[2]*A[2]), f = COAST*dt; x.v += a*dt; x.v = Math.abs(x.v) <= f ? 0 : x.v - Math.sign(x.v)*f; }
    }
    // a ball pushes the row ahead of it, unless the front of that row is held by the gate, the wheel or a jam
    let held = false; for (let i = 0; i < n; i++) { const x = items[i], a = items[i-1]; const touch = i > 0 && a.s - x.s <= this.gap(a.ball, x.ball, x.s) + 1e-3; x.held = x === this.stuck || !!x.atWheel || (touch ? held : false) || (!open && x.s >= this.gate - 1e-4 && x.s <= this.gate + 0.003); x.touch = touch; held = x.held; }
    for (let i = n-1; i > 0; i--) { const a = items[i-1], x = items[i]; if (x.touch && x.v > a.v && !a.held) a.v = x.v = 0.5*(a.v + x.v); }
    // a ball already past the gate is committed: it goes on into the wheel even if the gate has shut behind the one before
    for (let i = 0; i < n; i++) {
      const x = items[i], past = x.s0 > this.gate + 0.003, stop = past || (open && sim.time - this.lastPass >= this.pace) ? Infinity : this.gate; let limit = stop; x.s += x.v*dt;
      if (i) limit = Math.min(stop, items[i-1].s - this.gap(items[i-1].ball, x.ball, x.s));
      if (x.s > limit && x.v >= 0) { if (x.s - limit > 0.02) x.s -= Math.min(0.02, x.s - limit); else x.s = limit; x.v = Math.min(x.v, i ? Math.max(0, items[i-1].v) : 0); }
      if (this.width) { // sideways: neighbours stagger, funnel walls push the ball in; it cannot go on until it fits the narrower channel
        const near = i && items[i-1].s - x.s < 1.9*x.ball.r, room = this.room(x.s, x.ball), want = near ? x.side*Math.min(room, x.ball.r) : clamp(x.z, -room, room);
        const rate = (Math.abs(x.z) > room ? 0.45*Math.min(1, Math.abs(x.v) + 0.15) : 0.4)*dt; x.z += clamp(want - x.z, -rate, rate); if (Math.abs(x.z) > room + 0.004 && x.s > x.s0) x.s = x.s0;
      }
      if (!past && x.s > this.gate + 0.003) this.lastPass = sim.time;
      if (x.s < 0 && beltCmd >= 0) { x.s = 0; x.v = Math.max(0, x.v); }                   // the intake roller blocks the way out
      // known tight spots (CAD analysis): risk r -> JAM x r per ball passing, more with a ball right behind or a tired battery (estimates)
      if (this.jams.length) for (const j of this.jams) if (!this.stuck && x.s0 < j.s && x.s >= j.s) { const tail = items[i+1], close = tail && x.s - tail.s < 1.1*this.gap(x.ball, tail.ball, tail.s), p = JAM*j.risk*(close ? 2 : 1)*(vbat < 10.5 ? 2 : 1); if (j.pair && !close || j.nectar && !rb.held.some(isNectar) || j.last && n < this.p.capacity) continue; if (sim.rng() < p) { this.stuck = x; this.jam = dt; this.jamRev = 0; this.jamCause = j.cause || 'tight spot'; } }
      const f = fade(dt); x.off[0]*=f; x.off[1]*=f; x.off[2]*=f;
    }
    while (items.length && items[0].s >= this.L) {
      if (sim.time - this.fireAt < this.pace) { items[0].s = this.L; items[0].v = 0; items[0].atWheel = true; break; } // the wheel takes one ball per feedInterval
      this.fireAt = sim.time; (fired ||= []).push(items.shift()); if (this.perBall) this.gateOpen = 0; }
    if (beltCmd < 0) for (let i = items.length-1; i > 0; i--) { const g = this.gap(items[i-1].ball, items[i].ball, items[i].s); if (items[i-1].s < items[i].s + g) items[i-1].s = items[i].s + g; }
    while (items.length && items[items.length-1].s < -0.005) this.drop(items.pop(), Math.min(-0.3, beltCmd < 0 ? vb : 0), vr);
    if (this.lane) { const up = this.lane.n.lift; this.lane.step(dt, Math.max(0, power, advance ? 1 : 0), rb.enabled && (rb.active.flower && !up || rb.feeding2)); if (up && beltCmd < 0) this.lane.back(dt, this, vr); }
    if (fired || rb.itemCount !== rb.held.length) rb.syncHeld();
    return fired;
  }
  /** What the roller, the ramp and the ball ahead do to the balls in the mouth. Returns how hard they press on the roller (N). A part of step(), apart from it because most of the time there is no ball */
  work(mouth, power, shut, vr, inward, dt) {
    const rb = this.robot, sim = rb.sim, R = rb.R, items = this.items, P0 = this.pts[0], grip = this.gripped; let press = 0;
    for (const m of mouth) {
      const { b, l } = m; b.lastTouched = rb.index;
      const wp = [b.pos.x, b.pos.y, b.pos.z], vp = rb.velAt(wp), bv = b.body.linvel();
      const rel = rotT(R, [bv.x - vp[0], bv.y - vp[1], bv.z - vp[2]]);
      const lane = this.lane && isNectar(b) ? this.lane : null, okKind = !!lane || this.accept(b), turn = lane && mouth.some(o => o !== m && isNectar(o.b) && o.b.state === 'free' && this.inFront(o.l, l, P0)), free = lane ? !turn && lane.entryFree(b) && (!lane.n.shooter || !this.full) : okKind && this.entryFree(b), { n, pen, inside } = m.k;
      // a ball the roller has hold of: it goes where the robot goes, although it is not on board (robot full). NECTAR that does not fit never gets under the roller: the robot only pushes it, and that is not CONTROL (G407 box, D)
      if (inward && !free && okKind && (pen > -0.002 || inside)) { if (Math.hypot(rel[0], rel[2]) < 0.3) grip.set(b, (grip.get(b) || 0) + dt); } else grip.delete(b);
      if (shut !== 'open' && (l[0] - rb.gateX)*this.sx > 0) { if (shut === 'closing') this.wall(b, l, rel); this.rub.delete(b); continue; } // roller at rest: the gate holds it, no pull and no grip
      if (!okKind) { this.stop(b, l, rel, vr, dt); continue; }                                // too big for the throat: the roller is a wall with a moving surface
      const near = this.nearest(l, b), { to, dist, s: sN, side } = near;
      if (pen > 0) { // soft rubber cylinder on a ball: spring and damper along the line between them, friction at the contact point, which also spins the ball
        const vn = rel[0]*n[0] + rel[1]*n[1] + rel[2]*n[2], N = clamp(SOFT*pen - DAMP*vn, 0, HARD); press += N;
        const w = b.body.angvel(), wl = rotT(R, [w.x - rb.w[0], w.y - rb.w[1], w.z - rb.w[2]]), q = n.map(x => -x*b.r), at = [rel[0] + wl[1]*q[2] - wl[2]*q[1], rel[1] + wl[2]*q[0] - wl[0]*q[2], rel[2] + wl[0]*q[1] - wl[1]*q[0]], // velocity of the ball's surface where they touch
          slip = [this.sx*vr*n[1] - at[0], -this.sx*vr*n[0] - at[1], -at[2]];
        // the rubber keeps its grip from step to step: the friction builds up until it holds the ball or slips (mu N). Without that a ball pinned between roller and floor would only creep.
        const f = this.rub.get(b) || [0, 0, 0]; for (let i = 0; i < 3; i++) f[i] += slip[i]*b.m*0.25; const fn = f[0]*n[0] + f[1]*n[1] + f[2]*n[2]; for (let i = 0; i < 3; i++) f[i] -= fn*n[i];
        const fl = Math.hypot(...f), fm = MU_ROLLER*N*dt; if (fl > fm) for (let i = 0; i < 3; i++) f[i] *= fm/fl; this.rub.set(b, f);
        const F = f.map((x, i) => x + (slip[i] - (slip[0]*n[0] + slip[1]*n[1] + slip[2]*n[2])*n[i])*b.m*0.25), k = Math.min(1, fm/(Math.hypot(...F) || 1e-9));
        const J = rot(R, [n[0]*N*dt + F[0]*k, n[1]*N*dt + F[1]*k, n[2]*N*dt + F[2]*k]), P = rot(R, q); pushAt(b.body, J[0], J[1], J[2], wp[0] + P[0], wp[1] + P[1], wp[2] + P[2]);
      }
      else this.rub.delete(b);
      if (Math.abs(vr) > 0.05 && (inside || pen > 0)) {
        const drive = (d, sp, most) => { const dv = d.map((x, i) => x === null ? 0 : x*sp - rel[i]), v = Math.hypot(...dv), k = v > most ? most/v : 1, J = rot(R, dv.map(x => x*k*b.m)); push(b.body, J[0], J[1], J[2]); }, most = MU_ROLLER*SQUEEZE*dt/b.m;
        if (vr < 0) { if (inside) drive([this.out[0], 0.05, this.out[2]], -vr*0.85, most); }
        else if (turn) drive([null, null, Math.sign(l[2] - P0[2]) || 1], 0.4, 2*most);        // out of the way of the other one
        else if (!free) { if (inside) drive([0, 0, 0], 0, most); }                            // no room behind it: the ball is scrubbed in place
        else if (inside) drive(dist > 1e-4 ? to.map(x => x/dist) : [0, 0, 0], vr*0.6, most);  // past the roller: ramp, side plates and the next roller bring it to the path
        else if (side) drive([null, null, Math.sign(side)], vr*0.35, most*0.4);               // under the roller but beside the channel: the funnel leads it in (estimate)
      }
      // contact with the last held ball (its collider is disabled)
      const t = items[items.length-1];
      if (t && t.s < 2.2*b.r) {
        const q = [t.local[0]-l[0], t.local[1]-l[1], t.local[2]-l[2]], dd = Math.hypot(...q) || 1e-6, ov = t.ball.r + b.r - dd;
        if (ov > 0 && !free) { const n = q.map(x => x/dd), vn = rel[0]*n[0]+rel[1]*n[1]+rel[2]*n[2], j = Math.max(0, vn + Math.min(1, ov*20)) * b.m, J = rot(R, n.map(x => -x*j)); push(b.body, J[0], J[1], J[2]); }
      }
      if (vr <= 0.02 || !free || this.eject.has(b)) continue;
      // two balls reaching a throat that is wide enough for one, together from both sides, can arch across it (one draw per encounter, estimate)
      if (!lane && this.widthAt(0) < 3.6*b.r && dist < 1.3*b.r && sim.time > this.pairT) { const o = mouth.find(o => o !== m && o.b.state === 'free' && this.accept(o.b) && (o.l[2]-P0[2])*(l[2]-P0[2]) < 0 && Math.hypot(o.l[0]-P0[0], o.l[1]-P0[1], o.l[2]-P0[2]) < 1.45*o.b.r);
        if (o) { this.pairT = sim.time + 0.4; if (sim.rng() < ARCH) { this.jam = dt; this.jamRev = 0; this.jamCause = 'two balls at the throat'; continue; } } }
      if (dist < 0.6*b.r && (l[0] - P0[0])*this.sx < 0.3*b.r) { const t0 = this.seg[0].d; if (lane) lane.take(b, l); else this.take(b, Math.min(sN, 0.03), l, Math.max(0.2, rel[0]*t0[0]+rel[1]*t0[1]+rel[2]*t0[2])); }
    }
    return press;
  }
  /** Free ball against the roller cylinder and the space behind it, robot axes: { n: unit vector roller -> ball, pen: squeeze (m, negative = gap), inside }, or null when it is out of reach */
  meet(l, b) {
    const A = this.axle, r = b.r, Rr = this.it.rollerR, big = !this.accept(b) && !(this.lane && isNectar(b)), z = clamp(l[2], A.z0, A.z1), dz = l[2] - z; if (Math.abs(dz) > r) return null;
    const ay = big ? A.y : Math.max(A.y, 2*r + Rr - GIVE), dx0 = l[0] - A.x, dx = dx0*this.sx > 0 ? dx0*this.stretch : dx0, dy = l[1] - ay, d = Math.hypot(dx, dy, dz) || 1e-6, pen = Rr + r - d;   // the roller floats up over a ball that is taller than its gap
    const P = this.pts[0], back = (P[0] - l[0])*this.sx, inside = !big && back > -0.3*r && back < DEEP && l[1] < ay && Math.abs(dz) < 0.3*r;
    return pen > -0.012 || inside || big && Math.abs(dx0) < Rr + r + 0.006 && Math.abs(dy) < Rr + r ? { n: [dx/d, dy/d, dz/d], pen, inside } : null;
  }
  /** nearest point of the first centimetres of the ball path; sideways only what lies outside the channel counts */
  nearest(l, b) {
    const slack = this.width ? this.room(0, b) : 0, lane = this.lane && isNectar(b) ? this.lane : null, p = [0, 0, 0]; let best = null;
    for (let s = 0; s <= 0.0501; s += 0.01) { (lane || this).at(s, p); let dz = p[2] - l[2]; dz = Math.abs(dz) <= slack ? 0 : dz - Math.sign(dz)*slack; const dx = p[0] - l[0], dy = p[1] - l[1], d = Math.hypot(dx, dy, dz); if (!best || d < best.dist - 1e-6) best = { to: [dx, dy, dz], dist: d, s, side: dz }; }
    return best;
  }
  /** The roller stands still: nothing goes in. The gate closes as soon as no ball lies across it; until then the balls in front of it are held back one by one. */
  shutter(power, mouth) {
    const rb = this.robot; let s = 'open';
    if (Math.abs(power) <= 0.05) s = mouth.length && mouth.some(m => Math.abs(m.l[0] - rb.gateX) < m.b.r - 0.002 && m.l[1] < 0.102 + m.b.r) && rb.gateOpen ? 'closing' : 'shut';
    if (rb.gateOpen !== (s !== 'shut')) { rb.gateOpen = s !== 'shut'; rb.gate.setCollisionGroups(rb.gateOpen ? 0 : rb.gateGroup); }
    // a ball jammed between wall and roller: the rubber and the ball give a little, so the robot does not rear up on it
    if (s === 'shut' && mouth.length && mouth.some(m => { const g = (m.l[0] - rb.gateX)*this.sx - m.b.r; return g > -0.02 && g < 0.004; })) { const w = rb.body.angvel(), v = rb.body.linvel(), k = 0.72; setSpin(rb.body, w.x*k, w.y, w.z*k, true); if (v.y > 0) setVel(rb.body, v.x, v.y*k, v.z, true); }
    return s;
  }
  /** Two NECTAR side by side do not fit the throat: the one closer to it goes first (the sorter arms shake them out of step), the other waits. */
  inFront(o, l, P) { const d = Math.hypot(l[0]-P[0], l[2]-P[2]) - Math.hypot(o[0]-P[0], o[2]-P[2]); return Math.hypot(o[0]-l[0], o[2]-l[2]) < 0.1 && Math.abs(l[2] - P[2]) < 0.07 && (d > 0.002 || d > -0.002 && o[2] < l[2]); }
  wall(b, l, rel) { const gap = (l[0] - this.robot.gateX)*this.sx - b.r, v = rel[0]*this.sx, want = gap < 0 ? Math.min(0.6, -gap*30) : 0; if (gap < 0.004 && v < want) { const J = rot(this.robot.R, [(want - v)*b.m*this.sx, 0, 0]); push(b.body, J[0], J[1], J[2]); } }
  /** A ball that cannot go under the roller stops where it meets it (4 mm of rubber give), like at a wall across the mouth; the turning surface keeps hold of it there. */
  stop(b, l, rel, vr, dt) {
    const A = this.axle, S = this.it.rollerR + b.r - 0.004, dy = l[1] - A.y, lim = A.x*this.sx + Math.sqrt(Math.max(0, S*S - dy*dy)), gap = l[0]*this.sx - lim; if (gap > 0.006) return; // gap to the roller, straight ahead
    const v = rel[0]*this.sx, want = gap < 0 ? Math.min(1.5, -gap*30) : 0, hold = MU_ROLLER*SQUEEZE*0.3*dt, on = Math.abs(vr) > 0.05;
    const jx = v < want ? (want - v)*b.m : on ? (vr > 0 ? -Math.min(hold, (v - want)*b.m) : Math.min(hold, Math.max(0, 0.8*Math.abs(vr) - v)*b.m)) : 0, jz = on ? clamp(-rel[2]*b.m, -hold, hold) : 0;
    const J = rot(this.robot.R, [jx*this.sx, 0, jz]); push(b.body, J[0], J[1], J[2]); if (on) this.contact.push(b);
  }
  take(b, s, l, v) {
    const rb = this.robot, p = this.at(s); rb.sim.balls.capture(b, rb.index); b.holder = rb.index;
    this.items.push({ ball:b, s, v, off: l ? [l[0]-p[0], l[1]-p[1], l[2]-p[2]] : [0,0,0], roll:0, side:0, z:0, local: l ? l.slice() : p, lane:null, s0:0, held:false, touch:false, atWheel:false });
    const x = this.items.at(-1), pv = this.items.at(-2); if (this.width && l) { x.z = l[2] - p[2]; x.off[2] = 0; } x.side = pv && pv.s - s < 2.2*b.r ? -pv.side : x.z >= 0 ? 1 : -1;
    rb.syncHeld(); rb.sim.emit('intake', { robot:rb.index, alliance:rb.alliance, kind:b.kind, ball:b.id });
  }
  /** load a ball directly (pre-load) */
  preload(b) { const n = this.items.length; if (n >= this.p.capacity) return false; const s = n ? Math.max(0, this.items[n-1].s - this.gap(this.items[n-1].ball, b, this.items[n-1].s - 0.05)) : this.gate; this.take(b, s, null, 0); this.robot.writeHeld(); return true; }
  drop(x, vb, vr) {
    const rb = this.robot, b = x.ball, R = rb.R, P0 = this.pts[0], o = this.out, k = 0.4*b.r;
    const lp = [P0[0]+o[0]*k, Math.max(P0[1], b.r+0.002), P0[2]+o[2]*k], w = rb.toWorld(lp), v0 = rb.velAt(w), sp = Math.min(2.5, Math.max(-vb, -vr*0.8, 0.3));
    const d = rot(R, [o[0]*sp, 0, o[2]*sp]); w[1] = Math.max(w[1], b.r + 0.001);
    rb.sim.balls.release(b, { pos:{ x:w[0], y:w[1], z:w[2] }, vel:{ x:v0[0]+d[0], y:v0[1]+d[1], z:v0[2]+d[2] }, angvel:{ x:0, y:0, z:0 }, launched:false });
    b.lastTouched = rb.index; this.eject.set(b, rb.sim.time + 0.35); rb.passThrough(b, 0.12);
    rb.sim.emit('eject', { robot:rb.index, alliance:rb.alliance, kind:b.kind, ball:b.id });
  }
}
const e = b => 0.4 * b.r;
