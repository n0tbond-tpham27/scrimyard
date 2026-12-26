// The AUTO routine "Max tips": as many TIPS as 30 s allow. Before every trip it compares what is worth more for its time: the POLLEN in a FLOWER or the balls on the TILES, and says so (p.goal is on the screen).
// FlowerVisit is one visit to a FLOWER from lining up to the last ball, with the same steps and the same wheel control as the player's FLOWER button (src/ui/flower.js).
import { armRoom } from '../sim/robot/arm.js';
import { MATCH } from '../shared/constants.js';
import { canExtract, tryShot } from './pilot.js';
import { clamp, dist2, forward, isNectar, right, within, wrap } from './geom.js';

const LAST = MATCH.AUTO - 0.35;                 // s: the last ball has to be on its way by then
const V = 1.6;                                  // m/s that a full stick means for the wheel control below

export class FlowerVisit {
  constructor(p, f) {
    this.p = p; this.f = f; this.t = this.dry = this.idle = this.none = this.back = this.tries = this.block = this.wait = 0; this.I = this.S = 0; this.top = p.held; this.out = new Map(); this.seen = new Set(); this.close = this.lined = false; this.fold = undefined; this.why = '';
    this.room = p.spec.flower.arm ? armRoom(p.spec) - p.flowerTool[0] + 0.006 : 0; p.flowerId = f.id; p.target = null; p.fT = 0; this.old = p.tank || ['left', 'right'].includes(p.flowerPose(f).side);
  }
  end(why = '') { this.why = why; this.p.lastWhy = why || 'done'; this.p.flowerId = null; if (why) this.p.blocked.set(this.f, this.p.now + 4); return false; }
  /** One tick. False when it is over: `why` says what went wrong, '' = everything that fits is on board. */
  tick() {
    const { p, f } = this, r = p.robot; if (this.old) return p.extract(f) || this.end(p.blocked.has(f) ? 'stuck' : '');       // tanks and side wheels: the AI drivers' way
    const dt = p.dt, n = f.normal, q = p.flowerPose(f), x = r.pos.x - q.x, z = r.pos.z - q.z, out = x * n.x + z * n.z, lat = z * n.x - x * n.z, yaw = wrap(q.yaw - r.yaw), col = f.column(), low = f.bottomBall(), down = r.flowerArm >= 1, { room } = this; this.t += dt;
    // balls on their way from the FLOWER into the robot
    for (const b of col) this.seen.add(b); for (const b of this.seen) if (!col.includes(b)) { this.seen.delete(b); if (b.state === 'free') this.out.set(b, 0); }
    for (const [b, t] of this.out) if (b.state !== 'free' || t > 1 || dist2(b.pos.x, b.pos.z, r.pos.x, r.pos.z) > 0.45) this.out.delete(b); else this.out.set(b, t + dt);
    if (p.held !== this.top) { this.top = p.held; this.idle = this.tries = this.dry = 0; } this.none = col.some(b => !isNectar(b)) ? 0 : this.none + dt;
    if (p.held >= p.cap) return this.end(); if (low && isNectar(low)) return this.end('NECTAR'); if (this.none > 0.25 && !this.out.size) return this.end();
    // somebody stands there
    this.block = p.sim.robots.some(o => o !== r && dist2(o.pos.x, o.pos.z, q.x, q.z) < 0.42) ? this.block + dt : 0; if (this.block > 1.2) return this.end('robot');
    if (!this.close && dist2(r.pos.x, r.pos.z, q.x + n.x * room, q.z + n.z * room) < 0.45 && out > room - 0.03) this.close = true; else if (this.close && dist2(r.pos.x, r.pos.z, q.x, q.z) > 0.8) this.close = false;
    p.cmd.spin = p.held > 0 || p.hive.state !== 'tipping'; p.intake(1); const lost = r.held.length > p.held, hold = lost ? 0.32 : Math.max(room + 0.012, 0.03);                             // NECTAR on board that has no launcher rolls out first, clear of the FLOWER
    if (!this.close) { p.drive(q.x + n.x * (hold + 0.04), q.z + n.z * (hold + 0.04), q.yaw, { tol: 0.03, yawTol: 0.05, exit: 0.4 }); return true; }
    if (r.loaderStop === 'robot') this.fold = 0.5; else if (this.fold > 0) this.fold -= dt;                                   // the match loader touches a robot beside the FLOWER: up again, and down only once it is on the line
    p.cmd.flower = this.fold > 0 ? false : room ? down || out > room - 0.004 && out < 0.5 && Math.abs(yaw) < (this.fold === undefined ? 0.7 : 0.06) && (this.fold === undefined || Math.abs(lat) < 0.025) : out < 0.3; p.stuck = p.free = 0;
    const lined = Math.abs(lat) < (this.lined ? 0.05 : 0.03) && Math.abs(yaw) < (this.lined ? 0.2 : 0.1), at = lined && out < 0.055; this.lined = lined;
    if ((this.wait = lined ? 0 : this.wait + dt) > 3) return this.end('stuck');                                            // something holds it: elsewhere there is more
    if ((this.dry += dt) > (p.held ? 3 : 5)) return this.end('stuck');                                                     // once in some hundred visits a ball wedges itself: launch what is there and come back
    this.idle += (at ? 1 : 0.5) * dt; if (this.idle > 1) { this.idle = 0; this.tries++; this.back = 0.35; }          // nothing comes: a short step back, then in again
    if (this.back > 0) this.back -= dt; const stay = lost || room && !down, to = this.back > 0 ? room + 0.03 : lined && !stay ? -0.03 : hold + 0.12 * clamp(Math.abs(yaw) - 0.2, 0, 1), d = to - out;     // it turns a little further out: the corner of the robot or the match loader would knock the POLLEN away
    let vn = clamp(Math.sign(d) * Math.min(4 * Math.abs(d), Math.sqrt(4 * Math.abs(d))), lined && !stay ? out < 0.05 ? -0.3 : -0.85 : -1.2, 0.8), vt = -Math.sign(lat) * Math.min(5 * Math.abs(lat), Math.sqrt((p.slide || 4) * Math.abs(lat)), 1.2);
    this.go(vn, vt, yaw); return true;
  }
  /** Speeds along and across, m/s: what the wheels need for that, and more as long as it does not come. A small command does not move a robot at all: sideways Chilicola needs 0.3 of a full stick and the others 0.2 before the wheels give way. */
  go(vn, vt, yaw) {
    const { p } = this, r = p.robot, n = this.f.normal, a = forward(r.yaw), b = right(r.yaw), v = r.vel, w = r.angvel?.y || 0, x = vn * n.x - vt * n.z, z = vn * n.z + vt * n.x, f = x * a.x + z * a.z, s = x * b.x + z * b.z, mf = v.x * a.x + v.z * a.z, ms = v.x * b.x + v.z * b.z, kick = (q, v, still, on) => Math.abs(q) > 0.04 ? (Math.abs(v) < 0.03 ? still : on) * Math.sign(q) : 0;
    if (this.I * f < 0) this.I = 0; if (this.S * s < 0) this.S = 0;                                 // what it took to brake must not hold it back on the way to the line
    this.I = clamp(this.I + (f - mf) * p.dt * 0.8, -0.25, 0.25); this.S = clamp(this.S + (s - ms) * p.dt * 1.2, -0.35, 0.35);
    p.cmd.fwd = clamp(f / V + 0.3 * (f - mf) + this.I + kick(f, mf, 0.1, 0.04), -1, 1); p.cmd.strafe = clamp(s / V + 0.3 * (s - ms) + this.S + kick(s, ms, 0.22, 0.12), -1, 1); p.cmd.turn = clamp(2.8 * yaw - 0.25 * w + (Math.abs(yaw) > 0.02 && Math.abs(w) < 0.2 ? 0.06 * Math.sign(yaw) : 0), -1, 1);
  }
}

// ---- what next ---------------------------------------------------------------------------------------------------------
/** Enough is in the CELL (balls in the air do not count: some miss) and it is about to TIP. If it does not after a moment, one more ball helps */
export const landed = p => p.hive.load ? p.hive.load() : p.cellLoad(), full = p => p.hive.state !== 'tipping' && landed(p) >= 0.985 && p.fullFor < 1.8;
/** The CELL to plan for: the one that is up after a TIP that is under way or that the partner finishes right now. */
function upSide(p) {
  const h = p.hive; if (h.state === 'tipping') return -h.stableSide; if (full(p)) return -h.upSide;
  const mate = !p.firing && p.mates().find(m => m.pilot.firing && p.sim.time - (m.pilot.lastShot ?? -9) < 1.5); return mate && p.cellLoad() + mate.pilot.ammo >= 1.05 ? -h.upSide : h.upSide;
}
export const leg = (p, a, b) => dist2(a.x, a.z, b.x, b.z) / (p.vmax * p.speed * 0.75) + 0.35 + (a.z * b.z < 0 && laneShut(p) ? 2 : 0);
/** A robot that stands in the lane between wall and HIVE frame: the only other way to the far side leads under the HIVE and is narrow */
const laneShut = p => p.sim.robots.some(o => o !== p.robot && o.pos.x * p.side > 0.75 && Math.abs(o.pos.z) < 0.55 && Math.hypot(o.vel.x, o.vel.z) < 0.15);
/** About where it launches from */
const stand = p => { const u = upSide(p), o = p.openingFor(u); return p.spot?.up === u ? p.spot : { x: o.x + p.side * 0.1, z: o.z + u * 0.9 }; };
export const home = (p, from) => leg(p, from, p.parkPose()) + 0.35;
const RATE = 0.65, TIPPED = 1.5, LIKE = 1.25;       // balls per second that a trip brings on average: a detour has to be better than that; a TIP is worth so many balls; a FLOWER gives four at once and nobody pushes them away
/** What there is to fetch: {f or b, n balls, t seconds until they are on board, at: where the robot is then} */
function flowers(p) {
  const out = []; out.why = 'the FLOWERS are empty'; if (!canExtract(p.spec)) { out.why = ''; return out; }
  for (const f of p.sim.field.flowers) {
    if (f.pos.x * p.side < 0) continue; const low = f.bottomBall(); if (!low || isNectar(low)) continue; const q = p.flowerPose(f);
    if (p.partnerFlowers().includes(f.id)) { out.why = 'partner at the FLOWER'; continue; } if (p.blocked.has(f)) { out.why = 'FLOWER again soon'; continue; }
    if (p.sim.robots.some(o => o !== p.robot && dist2(o.pos.x, o.pos.z, q.x, q.z) < 0.42 && Math.hypot(o.vel.x, o.vel.z) < 0.3)) { out.why = 'robot at the FLOWER'; continue; }
    if (p.mates().some(m => m.held.length && m.pilot.spot && dist2(m.pilot.spot.x, m.pilot.spot.z, q.x, q.z) < 0.5)) { out.why = 'partner in front of the FLOWER'; continue; }
    let n = 0; for (const b of f.column()) if (isNectar(b)) break; else n++; n = Math.min(n, p.cap - p.held); out.push({ f, n, t: leg(p, p.robot.pos, q) + 0.4 + 0.33 * n, at: q });
  }
  return out;
}
export function floor(p) {
  const claimed = p.partnerTargets(), L = p.sim.balls.list.filter(b => p.usable(b) && !claimed.has(b) && (b.pos.x + 0.6 * (b.body?.linvel().x || 0)) * p.side > 0.16), out = [], v = p.vmax * p.speed, want = p.cap - p.held;
  const edge = b => { const x = p.half - Math.abs(b.pos.x), z = p.half - Math.abs(b.pos.z); return x < 0.15 && z < 0.4 || z < 0.15 && x < 0.4 ? 0.9 : Math.min(x, z) < 0.12 ? 0.3 : 0; };           // along a wall it takes longer, in a corner much longer
  const risk = b => { let t = 0; for (const o of p.sim.robots) if (o !== p.robot && within(o.pos.x, o.pos.z, b.pos.x, b.pos.z, 0.4)) t += 2; for (const o of p.sim.balls.list) if (o.state === 'free' && isNectar(o) && within(o.pos.x, o.pos.z, b.pos.x, b.pos.z, p.takesNectar ? 0.25 : 0.18)) t += p.takesNectar ? 3 : 0.4; return t; };
  for (const first of L) {
    let b = first, at = p.robot.pos, t = leg(p, at, b.pos) + 0.15 + edge(b) + risk(b); const left = new Set(L);
    for (let n = 1; ; n++) { out.push({ b: first, n, t, at: b.pos }); left.delete(b); at = b.pos; if (n >= want) break; let d = 0.9; b = null; for (const o of left) { const k = dist2(o.pos.x, o.pos.z, at.x, at.z); if (k < d) { d = k; b = o; } } if (!b) break; t += d < 0.11 ? 0.15 : d / (0.5 * v) + 0.3 + (edge(b) ? 0.2 : 0) + risk(b); }
  }
  return out;
}
/** {do: 'shoot' | 'flower' | 'floor' | 'park' | 'wait', ...} */
function decide(p) {
  const t = p.t, me = p.robot.pos, held = p.held, H = p.hive, empty = H.state === 'tipping' || full(p), load = empty ? 0 : p.cellLoad(), one = held ? p.ammo / held : 0.1255, tips = n => load + n * one > 0.99, up = empty ? Math.max(0, 3.2 - p.tipFor) : 0;      // up: s until the next CELL is there
  const done = (at, dt, n) => t + Math.max(dt + leg(p, at, stand(p)), up) + 0.35 + p.pace * n, fits = (at, dt, n) => { const e = done(at, dt, n); return e + home(p, stand(p)) < LAST || tips(n) && e < LAST; };         // a TIP is worth more than the AUTO PARK
  const F = held < p.cap ? flowers(p) : [], G = held < p.cap ? floor(p) : [], now = done(me, 0, held);
  let best = null, bf = null; for (const c of [...F, ...G]) { if (!fits(c.at, c.t, held + c.n)) continue; const e = done(c.at, c.t, held + c.n), gain = c.n + (tips(held + c.n) && !tips(held) ? TIPPED : 0); c.s = (held ? gain / Math.max(0.2, e - now) : gain / (e - t)) * (c.f ? LIKE : 0.9); if (!best || c.s > best.s) best = c; if (c.f && (!bf || c.s > bf.s)) bf = c; }
  if (held && (held >= p.cap || !best || !p.stalled && (tips(held) && !empty || best.s < RATE))) { if (fits(me, 0, held)) return { do: 'shoot' }; best = null; }
  if (best && best.b && bf?.n > 1 && done(best.at, best.t, held + best.n) + bf.t + done(bf.at, 0, bf.n) - t > LAST - 1) best = bf;                                                   // the last chance for this FLOWER
  if (best) return best.f ? { do: 'flower', f: best.f } : { do: 'floor', b: best.b, why: bf ? 'closer than the FLOWER' : F.length ? 'no time for the FLOWER' : F.why };
  if (held < p.cap) for (const c of [...F, ...G].sort((a, b) => b.n / b.t - a.n / a.t)) if (t + c.t + home(p, c.at) < LAST) return c.f ? { do: 'flower', f: c.f } : { do: 'floor', b: c.b, why: 'on board for TELEOP' };
  return held || t + home(p, me) > LAST - 1.2 ? { do: 'park' } : { do: 'wait' };
}
export function* maxTips(p) {
  const run = plan(p); for (;;) { p.fullFor = p.hive.state !== 'tipping' && landed(p) >= 0.985 ? (p.fullFor || 0) + p.dt : 0; p.tipFor = p.hive.state === 'tipping' ? (p.tipFor || 0) + p.dt : 0; if (run.next().done) return; warm(p); free(p); yield; }
}
/** A ball that stopped between gate and wheel (Ri3D's last ball does that) keeps the launcher on the job, and then the whole robot turns with the aim instead of driving where it should: pull it back a little. */
export function free(p) {
  const P = p.robot.path, b = P.items[0]; if (!b || !(b.s > P.gate + 0.003)) { p.past = 0; return; } if ((p.past = (p.past || 0) + p.dt) > 0.4) { p.cmd.intake = -1; p.cmd.shoot = p.cmd.flower = false; }
}
/** A heavy wheel cannot brake: do not let it run faster on the way than the next shot needs (without a solution it is told to run at a middle speed). VESPA waited up to 1.5 s for that. */
export function warm(p) {
  const s = p.spot, a = p.robot.telemetry.aim?.solution, up = p.hive.state !== 'tipping' && s?.up === p.hive.upSide; if (up && !s.rpm) s.rpm = tryShot(p.sim, p.robot, s.x, s.z, s.yaw, p.kind)?.rpm || 0;
  if (s?.rpm || a?.ok) p.rpm = s?.rpm || a.rpm; if (p.cmd.spin && !p.cmd.shoot && p.rpm && p.robot.telemetry.flywheelRPM > 1.01 * p.rpm) p.cmd.spin = false;
}
function* plan(p) {
  p.speed = Math.min(1, p.speed / 0.85); p.spot = null; p.exact = p.places = true; p.settle = Math.min(p.settle, 0.08); p.K = { ...p.K, push: 1, tol: 0.04 }; p.outV = 0.9; p.fullFor = p.tipFor = 0; p.pace = 0.14; p.outAt = -9;
  for (;;) {
    const a = decide(p); if (a.do === 'park') break;
    if (a.do === 'shoot') {
      p.firing = false; let dry = 0, n = p.held; while (p.held && p.t < LAST) {
        if (p.held < p.cap && (full(p) || p.hive.state === 'tipping') && decide(p).do !== 'shoot') break;                     // the rest has to wait for the next CELL: fill up in the meantime
        p.goal = p.hive.state === 'tipping' ? 'Wait for the TIP' : 'Launch ' + p.held; if (p.shootAll({ up: upSide(p), claimed: p.partnerSpots() })) break;
        if (p.held < n) { if (p.now - p.outAt < 0.8) p.pace += 0.4 * (clamp(p.now - p.outAt, 0.05, 0.5) - p.pace); p.outAt = p.now; }              // seconds a ball takes in a volley: 0.07 with a heavy wheel, 0.4 with Ri3D's light one
        if (p.held !== n) { n = p.held; dry = 0; } else if (p.cmd.shoot && (dry += p.dt) > 1.6) { p.stallUntil = p.now + 6; dry = 0; if (p.held < p.cap) break; } yield;                      // the trigger is held and nothing comes: more balls push from behind
        if (!p.firing && p.t + home(p, p.robot.pos) > LAST && !(p.cellLoad() + p.ammo > 0.99)) break;
      }
      p.spot = null; if (p.held) { if (p.t > LAST - 1) break; yield; }
    } else if (a.do === 'flower') {
      const v = new FlowerVisit(p, a.f); while (p.t < LAST && v.tick()) { p.goal = `Empty FLOWER (${p.held}/4)`; yield; } p.flowerId = null;
    } else if (a.do === 'floor') {
      p.goal = `Collect (${p.held}/4), ${a.why}`; const n = p.held; let jam = 0; for (let t = 0; t < 1 || p.target && p.held === n && dist2(p.target.pos.x, p.target.pos.z, p.robot.pos.x, p.robot.pos.z) < 0.6; t += p.dt) { const s = p.collect(a.b); if (s) break;
        if (p.cmd.intake <= 0 && (jam += p.dt) > 0.35) { for (const q of p.sim.balls.list) if (q.state === 'free' && dist2(q.pos.x, q.pos.z, a.b.pos.x, a.b.pos.z) < 0.25) p.blocked.set(q, p.now + 8); p.target = null; break; } yield; }        // NECTAR beside it keeps the intake off: other balls are quicker
      if (!p.target) yield;
    } else { p.goal = 'Wait for balls'; const s = stand(p); p.drive(s.x, s.z, null, { tol: 0.15 }); yield; }
  }
  p.goal = flowers(p).length ? 'Park, no time for the FLOWER' : 'Park'; while (!p.park()) yield;
}
