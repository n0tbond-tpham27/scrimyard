// Pilot: driving and handling skills shared by AUTO routines and AI drivers. It acts only through robot.cmd, like a human would.
import { MOTORS } from '../shared/constants.js';
import { solveShot, solveFrom } from '../sim/aim.js';
import { armRoom } from '../sim/robot/arm.js';
import { Nav } from './nav.js';
import { isParked } from './scoring.js';
import { clamp, wrap, dist2, yawTo, forward, right, extents, footprint, ballR, isNectar, nectarAlliance, sideOf, overlaps, rectPoly, fieldHalf, toLocal, within } from './geom.js';

export const TIP_MASS = 0.1985;          // 8 POLLEN = 199 g, 3 NECTAR + 3 POLLEN = 198.6 g (Field Guide calibration loads)
const ACC = 2.6;                         // m/s^2 used to plan braking (estimate, well inside foam traction)
const ZERO = () => ({ fwd: 0, strafe: 0, turn: 0, intake: 0, shoot: false, spin: false, autoAim: false, turret: 0, hood: 0, flower: false, pilot: true }), REST = Object.freeze(ZERO());
/** What a good driver does by feel; found by letting two versions play each other (test/bots). Shares of top speed, seconds, metres */
export const FEEL = {
  near: 0.55, line: 0.8,                 // speed over the last 12 cm to a ball, and while lined up with it
  exit: 0.55,                            // speed kept at the point where the run at a ball begins (0: brake there first)
  lat: 0.65, tol: 0.03, push: 0.4, ride: 1,   // how far off the middle of the mouth a ball may be for the run (share of half the mouth), how exact the start of the run is (m), extra push per s of standing still, 1: goes along with a rolling ball
  clus: 0.5, clusR: 0.4,                 // worth of the other balls around one, and how far around
  wall: 0.6, corner: 1.5, crowd: 2.5,    // s it costs to take a ball at a wall, in a corner, beside another robot
  home: 0,                               // the last ball of a load: s per s of the way from there to a shooting place
  race: 1, raceT: 1.5,                   // s per s that another robot would be there earlier, and most of it that counts
  nect: 3,                               // s for a ball beside NECTAR that must not come along
  stop: 1.8,                             // s without coming closer after which a ball is given up
  fly: 1, flyV: 0.9, flyM: 0.035, flyMin: 2,   // launch while driving: on or off, fastest (m/s), margin it wants (m), balls on board from which it does so while collecting
  warm: 9,                               // balls on board from which the wheel is kept turning
  flip: 0,                               // 1: a CELL that is full enough counts as tipped when choosing the side
  full: 1.6,                             // s before one more ball is sent at a CELL that is full and does not move
  fill: 1.3,                            // s: while the HIVE tips, fetch a ball that is this close
};
/** The same of somebody who has not driven much: slowly and one thing after the other. Drivers in between: feel(0..1) */
export const PLAIN = { ...FEEL, near: 0.35, line: 0.6, exit: 0, lat: 0.45, tol: 0.06, push: 0.2, ride: 0, race: 0, stop: 3, fly: 0, fill: 0 };
export function feel(u, more) { const K = {}; for (const k in FEEL) K[k] = PLAIN[k] + (FEEL[k] - PLAIN[k]) * u; return Object.assign(K, more); }
/** Fields that a pilot fills in on the way. All pilots get them at once and in one order: engines are quick with objects that look alike */
const LATER = 'dt speedNow still tankNear route routeTo target chase closeT vain bestD n0 lastA lastYaw way solid spot lastSpot spotT aimed firing tries probe fullT stallT stallUntil shake lastN lastShot volley want flowerId fT fN lined fBad placeId pT pN escapes freeDir firstAway op1 op-1 t exact places outV'.split(' ');
const navs = new WeakMap(), spotCache = new Map();

/**
 * Places to shoot from into the upward CELL, for one robot spec: along rays in front of the opening, the middle of every distance window that
 * works (fixed-speed launchers have narrow ones) and further samples in wide windows. Computed once per spec.
 */
class SpotTable {
  constructor(sim, robot, kind) { this.sim = sim; this.spec = robot.spec; this.kind = kind; this.ok = []; this.done = false; }
  /** Map a canonical pose (red HIVE, +z CELL up) to the wanted alliance / side. The HIVES are mirror images in x and in z. */
  static map(p, alliance, up) { return { x: alliance === 'red' ? p.x : -p.x, z: up > 0 ? p.z : -p.z, D: p.D }; }
  build(robot) {
    const hive = this.sim.field.hives[robot.alliance], up = hive.upSide, o = upperOpening(hive, up); if (!o || this.done) return;
    const sh = launcherFor(robot, this.kind), az = sh.az || 0, mx = robot.alliance === 'red' ? 1 : -1, STEP = 0.05, LIM = 1.62;
    for (let deg = -72; deg <= 72; deg += 9) {
      const a = deg * Math.PI / 180, dx = Math.sin(a), dz = Math.cos(a), row = [];       // canonical ray direction away from the CELL
      for (let D = 0.4; D <= 2.6; D += STEP) {
        const c = { x: -Math.abs(o.center.x) + dx * D, z: Math.abs(o.center.z) + dz * D, D };
        if (Math.abs(c.x) > LIM || c.z > LIM || c.z < 0.62) { row.push(null); continue; }
        const x = mx * c.x, z = up * c.z, s = openShot(robot, sh, x, z, yawTo(o.center.x - x, o.center.z - z) - az, o, this.kind); row.push(s ? { ...c, q: s.margin } : null);
      }
      for (let k = 0; k < row.length; k++) if (row[k]) {
        let e = k; while (e + 1 < row.length && row[e + 1]) e++;
        const n = e - k + 1, pts = n < 6 ? [k + (n >> 1)] : Array.from({ length: Math.ceil((n - 3) / 4) }, (_, i) => Math.min(e - 2, k + 2 + i * 4));
        for (const q of new Set(pts)) this.ok.push({ ...row[q], room: STEP * (Math.min(q - k, e - q) + 0.5) });       // room = distance error it forgives
        k = e;
      }
    }
    this.done = true;
  }
}
/** Sorting robots have a second launcher for NECTAR. */
export const launcherFor = (robot, kind) => kind !== 'pollen' && robot.shooter2 ? robot.shooter2 : robot.shooter;
/** Ask the aiming solver about a standing pose (auto-aim's own code, including shots blocked by the neighbouring HIVE), for the CELL that is up now. */
export function tryShot(sim, robot, x, z, yaw, kind = 'pollen') {
  const f = forward(yaw), r = right(yaw), sh = launcherFor(robot, kind);
  const ghost = { alliance: robot.alliance, launcher: sh, launchKind: kind, velAt: () => [0, 0, 0], toWorld: l => [x + l[0] * f.x + l[2] * r.x, l[1], z + l[0] * f.z + l[2] * r.z] };
  const s = solveShot(sim, ghost, { lead: 0, kind }); return s.ok && s.margin > 0.02 ? s : null;
}
/** The same without the neighbouring HIVE in the way (that depends on which way it lies; shotSpot() checks it when choosing). */
function openShot(robot, sh, x, z, yaw, op, kind) {
  const e = sh.s.exit, f = forward(yaw), r = right(yaw), s = solveFrom([x + e[0] * f.x + e[2] * r.x, e[1], z + e[0] * f.z + e[2] * r.z], [0, 0, 0], sh, op, kind);
  return s.ok && s.margin > 0.02 ? s : null;
}
/** The HIVE is symmetric: opening of the CELL on side `up` once it is the upper one, derived from the current stable one. */
export function upperOpening(hive, up) {
  if (hive.state === 'tipping') return null;
  const o = hive.opening();
  return { ...o, center: { x: o.center.x, y: o.center.y, z: up * Math.abs(o.center.z) }, normal: { x: 0, y: o.normal.y, z: up * Math.abs(o.normal.z) }, side: up };
}

/** Shooting places are looked up again: needed when the page changes its maths (shared/exact.js). */
export const forgetSpots = () => spotCache.clear();

export class Pilot {
  /** opts: speed 0..1, side (-1/+1: stay on that half, AUTO), aimTol rad, settle s to hold aim before firing */
  constructor(sim, robot, opts = {}) {
    for (const k of LATER) this[k] = undefined;
    Object.assign(this, { sim, robot, spec: robot.spec, speed: 1, side: 0, aimTol: 0.03, settle: 0.1, cmd: ZERO(), goal: '', half: fieldHalf(sim) }, opts); this.K = opts.K ? { ...FEEL, ...opts.K } : FEEL;
    const d = robot.spec.drive, mot = MOTORS[d.motors[0].model] || { freeRPM: 312 }, r = d.wheels[0].r;
    this.vmax = mot.freeRPM / 60 * 2 * Math.PI * r / (d.gear || 1) * 0.85;
    const w0 = d.wheels[0].pos; this.wmax = this.vmax / (d.type === 'tank' ? Math.abs(w0[2]) * 1.5 : Math.abs(w0[0]) + Math.abs(w0[2]));
    this.tank = d.type === 'tank'; this.ext = extents(robot.spec);
    const it = robot.spec.intake; this.front = it ? (it.mouth.c[0] < 0 || it.side === 'back' ? -1 : 1) : 1;
    this.mouthX = it ? Math.abs(it.mouth.c[0]) : this.ext.x1; this.mouthZ = it ? it.mouth.h[2] : 0.1; this.mouthC = it ? it.mouth.c[2] : 0;
    this.accepts = new Set(it?.accepts || ['pollen']); this.capMax = Math.min(4, robot.spec.path?.capacity ?? 4);
    this.fires = new Set(robot.spec.shooter?.accepts || it?.accepts || ['pollen']);
    if (!navs.has(sim)) navs.set(sim, new Nav(sim, sim.field.data?.frame?.footBars ? sim.field.data.frame.footBars.map(railOf) : [-1, 1].map(s => railOf({ c: [s * 0.603, 0, 0], h: [0.025, 0, 0.495] })), this.half));
    this.nav = navs.get(sim); this.blocked = new Map(); this.stuck = 0; this.free = 0; this.replan = 0; this.now = 0; this.away = []; this.badSpots = [];
    if (robot.shooter2) { this.fires.add('nectar'); this.accepts.add('nectar'); }
    this.takesNectar = this.accepts.has('nectar') || !!robot.spec.path?.nectar;
    this.tables = {}; const nk = sideOf(robot.alliance) < 0 ? 'nectarRed' : 'nectarBlue';
    for (const kind of this.fires.has('nectar') ? ['pollen', nk] : ['pollen']) {
      const cal = sim.options?.hiveCalibration, key = robot.spec.id + (kind === 'pollen' ? '' : ':nectar') + (!cal || cal === 'official' ? '' : ':' + cal); /* official matches must not depend on what was played before them */ if (!spotCache.has(key) || spotCache.get(key).spec !== robot.spec) spotCache.set(key, new SpotTable(sim, robot, kind));
      const t = this.tables[kind] = spotCache.get(key); t.sim = sim; t.build(robot);
    }
  }
  begin(dt) {
    this.dt = dt; this.now += dt; Object.assign(this.cmd, REST);
    this.replan -= dt; if (!this.spots.done) { this.spots.sim = this.sim; this.spots.build(this.robot); };
    this.speedNow = Math.hypot(this.robot.vel.x, this.robot.vel.z);
    if (this.blocked.size) for (const [k, t] of this.blocked) if (t < this.now) this.blocked.delete(k);
    return this.cmd;
  }
  /** What leaves the robot next, and the places to launch that from. */
  get kind() { return this.robot.held.length ? this.robot.launchKind || 'pollen' : 'pollen'; }
  get spots() { return this.tables[this.kind] || this.tables.pollen; }
  shootable(b) { const a = nectarAlliance(b); return this.fires.has(a ? 'nectar' : 'pollen') && (!a || a === this.robot.alliance); }
  /** Balls on board that can be launched, and how many of those there is room for (NECTAR in a side channel takes room). */
  get held() { let n = 0; for (const b of this.robot.held) if (this.shootable(b)) n++; return n; }
  get cap() { return this.capMax - (this.robot.held.length - this.held); }
  /** Let go of NECTAR that must not (G408) or cannot be launched: open the gate of a separate channel, or reverse the intake. */
  purge() {
    const bad = this.robot.held.find(b => !this.shootable(b) && !(this.spec.flower?.score && nectarAlliance(b) === this.robot.alliance)); if (!bad) return;
    if (this.spec.path?.nectar && !this.spec.path.nectar.lift) { // the way out is over the front: that has to be free, so own NECTAR waits until the robot is not after a ball
      const urgent = nectarAlliance(bad) !== this.robot.alliance || this.robot.held.length >= 3, busy = this.target && this.cmd.intake > 0; if (busy && !urgent) return;
      this.cmd.flower = true; this.cmd.intake = 0; if (busy) { this.cmd.fwd = -0.45 * this.front; this.cmd.strafe = this.cmd.turn = 0; } // back off, so that it does not land on the ball ahead
    }
    else if (nectarAlliance(bad) !== this.robot.alliance && !this.cmd.shoot) { this.cmd.intake = -1; this.cmd.flower = false; }
  }
  /** A match loader that still lies under a FLOWER: straight back until it can be raised, before anything else. */
  clearArm() { const r = this.robot, c = this.cmd; if (!c.flower && r.arm?.at >= r.arm?.low && r.arm.near()) { c.fwd = -(this.outV || 0.5) * this.front; c.strafe = c.turn = 0; this.stuck = 0; } }
  get hive() { return this.sim.field.hives[this.robot.alliance]; }

  // ---- driving -------------------------------------------------------------------------------------------------------
  /** Drive to a pose. Returns true once there. opts: tol m, yawTol rad, speed, direct (skip planner), through (do not brake), face */
  drive(x, z, yaw = null, { tol = 0.05, yawTol = 0.06, speed = 1, direct = false, through = false, avoid = this.away, exit = 0, ride = null } = {}) {
    const r = this.robot, goal = { x, z };
    const under = this.exact && !direct && Math.abs(r.pos.x) < 0.8 && Math.abs(r.pos.z) < 1.1 && r.pos.z * z < 0;       // on the way under the HIVE: slower than a hit on the frame may be (G417)
    if (this.exact && !direct && Math.abs(r.pos.x) < 0.6 && Math.abs(r.pos.z) < 0.85 && dist2(r.pos.x, r.pos.z, x, z) > 0.4) yaw = Math.round(r.yaw / (Math.PI / 2)) * Math.PI / 2;    // under the HIVE there is only room for a robot that is square to the frame
    const far = dist2(r.pos.x, r.pos.z, x, z), yawErr = yaw === null ? 0 : wrap(yaw - r.yaw);
    if (this.free > 0) { this.escape(); return false; }
    if (!direct) {
      if (!this.route || this.replan <= 0 || dist2(this.routeTo.x, this.routeTo.z, x, z) > 0.08) {
        this.route = this.nav.path(r, goal, { side: this.side, avoid, over: this.over || 0 }); this.routeTo = goal; this.replan = 0.35;
      }
      while (this.route.length > 1 && dist2(r.pos.x, r.pos.z, this.route[0].x, this.route[0].z) < 0.14) this.route.shift();
    }
    const next = direct || !this.route.length ? goal : this.route[0];
    let left = dist2(r.pos.x, r.pos.z, next.x, next.z);
    if (!direct) for (let i = 1; i < this.route.length; i++) left += dist2(this.route[i - 1].x, this.route[i - 1].z, this.route[i].x, this.route[i].z);
    const dx = next.x - r.pos.x, dz = next.z - r.pos.z, L = Math.hypot(dx, dz) || 1, cap = under ? Math.min(1.1, this.vmax * this.speed * speed) : this.vmax * this.speed * speed;
    let v = through ? cap : Math.min(cap, Math.sqrt(exit * exit + 2 * (this.acc || ACC) * Math.max(0, left - 0.4 * tol)), exit + 5 * left);
    const near = far < tol;
    if (near) v = this.tank ? 0 : Math.min(v, exit + 2 * far);
    const f = forward(r.yaw), rt = right(r.yaw), w = r.angvel?.y ?? 0;
    // static friction: push a little harder the longer the robot has not moved
    this.still = this.speedNow < 0.03 && Math.abs(w) < 0.15 ? Math.min(1, (this.still || 0) + this.dt) : 0;
    const kick = 0.08 + 0.3 * this.still;
    const turnCmd = err => clamp(2.4 * err - 0.22 * w, -1, 1) * Math.max(0.55, this.speed) + (Math.abs(err) > 0.03 && Math.abs(w) < 0.25 ? kick * Math.sign(err) : 0);
    if (this.tank) {
      if (near || (far < tol * 3 && this.tankNear && Math.abs(yawErr) > yawTol)) { this.tankNear = true; this.cmd.turn = yaw === null ? 0 : turnCmd(yawErr); }
      else {
        this.tankNear = false;
        const head = yawTo(dx, dz); let err = wrap(head - r.yaw), dir = 1;
        const back = Math.abs(err) > 1.9 && (left < 1.0 || yaw === null || Math.abs(wrap(head + Math.PI - yaw)) < 1.0);
        if (back) { dir = -1; err = wrap(err + Math.PI); }
        this.cmd.turn = turnCmd(err); const ahead = Math.max(0, Math.cos(err)); this.cmd.fwd = dir * v / this.vmax * (ahead * ahead * ahead); /* no ** in the simulation: its last digit differs between browsers */
      }
    } else {
      const vx = dx / L * v + (ride ? ride.x : 0), slow = !this.side ? 9 : this.exact ? 2.8 * (-this.overLine(r.pos.x, r.yaw) + (this.over || 0) - 0.05) /* below 0: back again */ : Math.max(0, -this.overLine(r.pos.x, r.yaw)) * 4, ux = vx * this.side < -slow ? -slow * this.side : vx, vz = dz / L * v + (ride ? ride.z : 0);   // ride: speed of what it goes for, so that a rolling ball is caught up with and not only followed
      this.cmd.fwd = clamp((ux * f.x + vz * f.z) / this.vmax, -1, 1);
      this.cmd.strafe = clamp((ux * rt.x + vz * rt.z) / (0.8 * this.vmax), -1, 1);
      this.cmd.turn = yaw === null ? 0 : turnCmd(yawErr);
      if (v > 0.05) { const m = Math.hypot(this.cmd.fwd, this.cmd.strafe), min = 0.12 + this.K.push * this.still; if (m < min && m > 0) { this.cmd.fwd *= min / m; this.cmd.strafe *= min / m; } }
    }
    if (this.exact && !this.tank && v > 0.05 && !(this.side && dx * this.side < 0 && this.overLine(r.pos.x, r.yaw) > (this.over || 0) - 0.2)) { const m = Math.hypot(this.cmd.fwd, this.cmd.strafe) || 1; this.cmd.fwd = clamp(this.cmd.fwd * (1 + 0.06 / m), -1, 1); this.cmd.strafe = clamp(this.cmd.strafe * (1 + 0.24 / m), -1, 1); }   // what it takes to move at all: with less, a robot stands a hand's width beside its place and waits (sideways Chilicola needs 0.3 of a full stick, the others 0.2). Not towards the centre line in AUTO
    this.watchStuck();
    return near && Math.abs(yawErr) < yawTol && (this.speedNow < 0.25 || through);
  }
  watchStuck() {
    const asks = Math.hypot(this.cmd.fwd, this.cmd.strafe) > 0.12, w = Math.abs(this.robot.angvel?.y ?? 0);
    if (asks && this.speedNow < 0.06 && w < 0.25) this.stuck += this.dt; else this.stuck = Math.max(0, this.stuck - 2 * this.dt);
    if (this.stuck > 0.9) { this.stuck = 0; this.free = 0.55; this.escapes = (this.escapes || 0) + 1; this.freeDir = this.escapeDir(); this.replan = 0; }
  }
  escapeDir() {
    // back out toward the most open direction, with some variety
    const r = this.robot, c = [];
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, dx = Math.cos(a), dz = Math.sin(a), x = r.pos.x + dx * 0.35, z = r.pos.z + dz * 0.35;
      const e = this.ext.halfW, room = Math.min(this.half - Math.abs(x), this.half - Math.abs(z)) - e, bots = Math.min(...this.sim.robots.filter(o => o !== r).map(o => dist2(o.pos.x, o.pos.z, x, z)), 9) - 0.4;
      const rail = Math.min(...this.nav.rails.map(q => Math.hypot(Math.max(q.minX - x, 0, x - q.maxX), Math.max(q.minZ - z, 0, z - q.maxZ)))) - e;
      c.push({ dx, dz, s: Math.min(room, bots, rail, 0.2) + 0.1 * this.sim.rng() });
    }
    return c.sort((a, b) => b.s - a.s)[0];
  }
  escape() {
    this.free -= this.dt; const r = this.robot, f = forward(r.yaw), rt = right(r.yaw), d = this.freeDir;
    const a = d.dx * f.x + d.dz * f.z, b = d.dx * rt.x + d.dz * rt.z;
    if (this.tank) { this.cmd.fwd = a >= 0 ? 0.6 : -0.6; this.cmd.turn = -0.5 * b * Math.sign(a || 1); } else { this.cmd.fwd = 0.6 * a; this.cmd.strafe = 0.6 * b; }
  }
  /** AUTO: how far (m) the robot would reach over the centre line with its middle at x. Contact there, or a ball from there, is G402. */
  overLine(x, yaw) { return Math.abs(Math.cos(yaw)) * Math.max(-this.ext.x0, this.ext.x1) + Math.abs(Math.sin(yaw)) * this.ext.halfW - x * this.side; }
  travelTime(x, z) {
    const r = this.robot.pos; let d = dist2(r.x, r.z, x, z);
    if (Math.sign(r.x - 0.6) !== Math.sign(x - 0.6) || Math.sign(r.x + 0.6) !== Math.sign(x + 0.6)) if (Math.min(Math.abs(r.z), Math.abs(z)) < 0.7) d += 0.6;
    return d / (this.vmax * this.speed * 0.75) + 0.35;
  }

  // ---- collecting ----------------------------------------------------------------------------------------------------
  usable(b) {
    if (b.state !== 'free' || b.pos.y > ballR(b) + 0.03 || this.blocked.has(b)) return false;
    if (!this.accepts.has(isNectar(b) ? 'nectar' : 'pollen')) return false;
    const a = nectarAlliance(b); if (a && a !== this.robot.alliance) return false;
    if (Math.max(Math.abs(b.pos.x), Math.abs(b.pos.z)) > this.half + 0.02) return false;
    if (this.side && b.pos.x * this.side < (this.over ? 0.07 : 0.1)) return false;                            // AUTO: stay on the own side (G402)
    for (const f of this.sim.field.flowers) if (within(f.pos.x, f.pos.z, b.pos.x, b.pos.z, 0.085)) return false;                 // against a foot bar it is still reachable from one side
    return true;
  }
  /** Best ball to fetch next: travel time over the TIP weight that lies around it. claimed = balls teammates are after. */
  pick(claimed = new Set(), filter = null) {
    let best = null, bestS = Infinity; const K = this.K, rivals = K.race ? this.sim.robots.filter(o => o !== this.robot && o.enabled && o.held.length < 4).map(o => ({ x: o.pos.x, z: o.pos.z, v: o.pilot && o.controller === 'bot' ? Math.max(0.5, o.pilot.vmax * o.pilot.speed * 0.75) : 1.3 })) : null, last = K.home && this.held + 1 >= this.cap && this.hive.state !== 'tipping' ? this.openingFor(this.hive.upSide) : null, list = this.sim.balls.list.filter(b => this.usable(b) && (!filter || filter(b)));
    for (const b of list) {
      if (claimed.has(b) && list.length > claimed.size) continue;
      let w = b.m || 0.025; for (const o of list) if (o !== b && within(o.pos.x, o.pos.z, b.pos.x, b.pos.z, K.clusR)) w += K.clus * (o.m || 0.025);
      let t = this.travelTime(b.pos.x, b.pos.z);
      for (const o of this.sim.robots) if (o !== this.robot && within(o.pos.x, o.pos.z, b.pos.x, b.pos.z, 0.35)) t += K.crowd;
      if (K.race) for (const q of rivals) { const lead = t - dist2(q.x, q.z, b.pos.x, b.pos.z) / q.v - 0.35; if (lead > 0) t += K.race * Math.min(K.raceT, lead); }
      if (last) t += K.home * Math.max(0, dist2(b.pos.x, b.pos.z, last.x, last.z + 0.9 * Math.sign(last.z)) - 0.5) / (this.vmax * this.speed);
      for (const o of this.sim.balls.list) if (o.state === 'free' && isNectar(o) && within(o.pos.x, o.pos.z, b.pos.x, b.pos.z, 0.16) && !this.shootable(o)) t += K.nect;
      if (this.half - Math.max(Math.abs(b.pos.x), Math.abs(b.pos.z)) < 0.12) t += K.wall;                    // against a wall: slower to pick up
      if (this.half - Math.min(Math.abs(b.pos.x), Math.abs(b.pos.z)) < 0.15) t += K.corner;                    // in a corner
      if (b === this.target) t *= 0.7;
      const s = (t + 0.4) / Math.min(w, 0.11);
      if (s < bestS) { bestS = s; best = b; }
    }
    return best;
  }
  /** Pose that puts the ball in the intake mouth, moving along unit vector u. off = lateral offset of the ball in the mouth. */
  poseFor(p, ux, uz, back = 0, off = 0) {
    const yaw = yawTo(ux * this.front, uz * this.front), rt = right(yaw), lat = this.mouthC + off;
    return { x: p.x - ux * (this.mouthX + back) - rt.x * lat, z: p.z - uz * (this.mouthX + back) - rt.z * lat, yaw };
  }
  fits(q, slack = 0.03) {
    const P = footprint(this.robot, q.x, q.z, q.yaw);
    if (P.some(c => Math.abs(c.x) > this.half + slack || Math.abs(c.z) > this.half + slack)) return false;
    const S = this.solid ||= [...this.nav.rails, ...this.sim.field.flowers.map(f => { const [w, d] = f.F?.outline || [0.0755, 0.0607], n = f.normal, a = Math.abs(n.x) > 0.5 ? d : w, b = Math.abs(n.x) > 0.5 ? w : d; return { minX: f.pos.x - a + 0.008, maxX: f.pos.x + a - 0.008, minZ: f.pos.z - b + 0.008, maxZ: f.pos.z + b - 0.008 }; })].map(r => ({ r, poly: rectPoly(r) })); // rails and FLOWERS never move
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const c of P) { if (c.x < x0) x0 = c.x; if (c.x > x1) x1 = c.x; if (c.z < z0) z0 = c.z; if (c.z > z1) z1 = c.z; } const e = 1e-9;
    for (const { r, poly } of S) if (x1 > r.minX - e && x0 < r.maxX + e && z1 > r.minZ - e && z0 < r.maxZ + e && overlaps(P, poly)) return false;
    return true;
  }
  approach(b) {
    const lim = Math.max(this.half - ballR(b) - 0.001, Math.abs(b.pos.x), Math.abs(b.pos.z)), p = { x: clamp(b.pos.x + clamp((b.vx || 0) * 0.3, -0.3, 0.3), -lim, lim), z: clamp(b.pos.z + clamp((b.vz || 0) * 0.3, -0.3, 0.3), -lim, lim) }, r = this.robot;   // where it will be; a wall stops it
    // the whole choice (51 ways to come at it) is made 10 times a second; in between the same way is followed up to where the ball is now
    const L = this.way; if (L && L.b === b && (L.t -= this.dt) > 0) { const q = this.poseFor(p, L.u[0], L.u[1], 0, L.off); if (this.fits(q) && !(this.side && this.overLine(q.x, q.yaw) > (this.over || 0) - 0.02)) return { ...L, q, pre: this.poseFor(p, L.u[0], L.u[1], this.tank ? 0.30 : 0.17, L.off) }; }
    let best = null; const d00 = dist2(p.x, p.z, r.pos.x, r.pos.z), d0 = Math.atan2(p.z - r.pos.z, p.x - r.pos.x);
    for (let k = -1; k < 16; k++) for (const off of [0, 0.55, -0.55]) {
      const a = k < 0 ? d0 : k * Math.PI / 8, u = [Math.cos(a), Math.sin(a)], q = this.poseFor(p, u[0], u[1], 0, off * this.mouthZ);
      const pre = this.poseFor(p, u[0], u[1], this.tank ? 0.30 : 0.17, off * this.mouthZ);    // a tank needs room to line up without sweeping the ball away

      const go = dist2(r.pos.x, r.pos.z, pre.x, pre.z), head = go > 0.1 ? yawTo(pre.x - r.pos.x, pre.z - r.pos.z) : r.yaw;
      // a tank turns to the pre-pose, then again to the final heading; a mecanum robot turns while it drives
      const turn = this.tank ? 0.3 * (Math.abs(wrap(head - r.yaw)) + Math.abs(wrap(q.yaw - head))) : 0.22 * Math.abs(wrap(q.yaw - r.yaw));
      const c = go + turn + (off ? 0.08 : 0) + (k < 0 ? (this.tank ? -0.4 : -0.1) : 0) + (this.lastA !== undefined && this.target === b ? 0.15 * Math.abs(wrap(a - this.lastA)) : 0);
      if ((!best || c < best.c) && this.fits(q) && !(this.side && this.overLine(q.x, q.yaw) > (this.over || 0) - 0.02)) best = { c, q, pre, u, a, off: off * this.mouthZ };   // is there room? The dear question last
    }
    this.way = best && { ...best, b, t: 0.1 };
    return best;
  }
  /** Go and get one ball. Returns 'got' | 'lost' | null (still working). */
  collect(b) {
    if (this.target !== b) { this.target = b; this.chase = this.closeT = this.vain = 0; this.bestD = 9; this.n0 = this.held; this.lastA = this.lastYaw = undefined; }
    this.chase += this.dt;
    if (this.held > this.n0) { this.target = null; return 'got'; }
    if (!b || !this.usable(b)) { this.target = null; return 'lost'; }
    if (dist2(b?.pos.x ?? 9, b?.pos.z ?? 9, this.robot.pos.x, this.robot.pos.z) < 0.5) this.closeT += this.dt;
    { const d = dist2(b.pos.x, b.pos.z, this.robot.pos.x, this.robot.pos.z) + 0.1 * Math.min(1, Math.abs(wrap((this.lastYaw ?? this.robot.yaw) - this.robot.yaw))); if (d < this.bestD - 0.015) { this.bestD = d; this.vain = 0; } else this.vain += this.dt; }
    if (this.vain > this.K.stop || this.chase > 9 || this.closeT > 3.5 || (this.escapes || 0) > 2) { this.blocked.set(b, this.now + (this.half - Math.max(Math.abs(b.pos.x), Math.abs(b.pos.z)) < 0.1 ? 25 : 12)); this.escapes = 0; this.target = null; return 'lost'; }
    const v = b.body?.linvel?.(); b.vx = v?.x; b.vz = v?.z;
    const a = this.approach(b), r = this.robot;
    if (!a) { this.blocked.set(b, this.now + 6); this.target = null; return 'lost'; }
    this.lastA = a.a; this.lastYaw = a.q.yaw;
    const bv = Math.hypot(b.vx || 0, b.vz || 0), ride = this.K.ride && !this.tank && bv > 0.06 && dist2(b.pos.x, b.pos.z, r.pos.x, r.pos.z) < 0.9 ? { x: this.K.ride * b.vx * Math.min(1, 1.2 / bv), z: this.K.ride * b.vz * Math.min(1, 1.2 / bv) } : null;
    const rt = right(a.q.yaw), ex = r.pos.x - a.q.x, ez = r.pos.z - a.q.z, along = -(ex * a.u[0] + ez * a.u[1]), lat = Math.abs(ex * rt.x + ez * rt.z);
    const lined = lat < Math.max(0.03, this.K.lat * this.mouthZ) && Math.abs(wrap(a.q.yaw - r.yaw)) < (this.tank ? 0.2 : 0.3) && along < 0.45 && along > -0.12;
    this.intake(1);
    if (lined) { const q = this.poseFor({ x: b.pos.x, z: b.pos.z }, a.u[0], a.u[1], -0.05, a.off); this.drive(q.x + a.u[0] * 0.1, q.z + a.u[1] * 0.1, a.q.yaw, { direct: true, through: true, ride, speed: along < 0.12 ? Math.min(this.K.near, Math.max(0.35, this.runway(b, a.u))) : Math.min(this.K.line, Math.max(0.6, this.runway(b, a.u))) }); }
    else if (this.tank && lat < 0.05 && along > 0.03 && along < 0.4 && Math.abs(wrap(a.q.yaw - r.yaw)) > 0.15) this.drive(r.pos.x, r.pos.z, a.q.yaw, { direct: true });   // turn on the spot
    else { const dx = a.pre.x - r.pos.x, dz = a.pre.z - r.pos.z, c = (dx * a.u[0] + dz * a.u[1]) / (Math.hypot(dx, dz) || 1); this.drive(a.pre.x, a.pre.z, a.q.yaw, { tol: this.K.tol, yawTol: 0.2, ride, exit: this.K.exit && !this.tank ? Math.max(0, c) * Math.min(this.K.exit, this.runway(b, a.u)) * this.vmax * this.speed : 0 }); }
    return null;
  }
  /** Share of top speed at which the robot can still stop before the wall behind the ball. */
  runway(b, u) { const lim = this.half - 0.03, sx = u[0] > 0.02 ? (lim - b.pos.x) / u[0] : u[0] < -0.02 ? (-lim - b.pos.x) / u[0] : 9, sz = u[1] > 0.02 ? (lim - b.pos.z) / u[1] : u[1] < -0.02 ? (-lim - b.pos.z) / u[1] : 9, room = Math.max(0, Math.min(sx, sz)); return clamp(Math.sqrt(0.08 + 2 * ACC * 0.7 * room) / this.vmax, 0.2, 1); }
  /** Run the intake, but not with 4 on board (G407), and not into the opponents' NECTAR (G408) or NECTAR this robot cannot launch. One that takes only POLLEN just pushes NECTAR aside, which is allowed (G407 box, D). */
  intake(p) {
    if (this.held >= this.cap) { this.cmd.intake = 0; return; }
    const bad = this.takesNectar && this.sim.balls.list.some(b => b.state === 'free' && isNectar(b) && this.inMouth(b, 0.13) && !this.shootable(b));
    this.cmd.intake = !bad ? p : this.robot.held.length ? 0 : -1;          // reversing would also push out what is on board
  }
  inMouth(b, grow = 0) {
    if (b.pos.y > 0.2) return false; const x = b.pos.x - this.robot.pos.x, z = b.pos.z - this.robot.pos.z; if (x > 0.61 || x < -0.61 || z > 0.61 || z < -0.61 || dist2(b.pos.x, b.pos.z, this.robot.pos.x, this.robot.pos.z) > 0.6) return false;
    const l = toLocal(this.robot, b.pos), dx = l.x * this.front - this.mouthX;
    return dx > -0.08 && dx < 0.08 + grow && Math.abs(l.z - this.mouthC) < this.mouthZ + 0.03;
  }

  // ---- shooting ------------------------------------------------------------------------------------------------------
  /** Load of the upward CELL as a fraction of what tips it, plus own-HIVE launches still in the air (one POLLEN is about 1/8). */
  cellLoad() {
    const h = this.hive; if (h.state === 'tipping') return 0;
    let n = h.load ? h.load() : h.contents().reduce((s, b) => s + b.m, 0) / TIP_MASS;
    for (const b of this.sim.balls.list) if (b.state === 'free' && b.pos.y > 0.4 && b.launchedBy !== null && b.launchedBy !== undefined && this.sim.robots[b.launchedBy]?.alliance === this.robot.alliance
      && this.sim.time - b.launchTime < 1.3 && !h.inCell?.(b.pos)) n += 0.9 * b.m / TIP_MASS;
    return n;
  }
  /** TIP share of what is on board (NECTAR counts 1.66 POLLEN). */
  get ammo() { let m = 0; for (const b of this.robot.held) if (this.shootable(b)) m += b.m; return m / TIP_MASS; }
  /** Choose where to shoot from. up = which CELL (+1/-1 z). */
  shotSpot(up, claimed = []) {
    const r = this.robot, o = this.openingFor(up); const all = [];
    const list = this.spots.ok.length ? this.spots.ok : [{ x: -0.32, z: 1.45, room: 0.1 }, { x: -0.9, z: 1.35, room: 0.1 }, { x: 0.2, z: 1.45, room: 0.1 }];
    for (const c of list) {
      const p = SpotTable.map(c, r.alliance, up); if (this.places) this.atExit(p, o);
      if (this.side && p.x * this.side < this.ext.radius + 0.03) continue;
      const yaw = this.aimYaw(p, o); if (!this.fits({ ...p, yaw }, -0.02)) continue;
      let s = this.travelTime(p.x, p.z) + (this.turret ? 0 : 0.15 * Math.abs(wrap(yaw - r.yaw)));
      if (this.places) s += 25 * Math.max(0, 0.06 - c.q);                                                                         // places where the ball may be a bit off hit more often: every miss costs a trip
      if (this.lastSpot && dist2(p.x, p.z, this.lastSpot.x, this.lastSpot.z) < 0.02) s -= 0.4;
      s += 0.4 * Math.max(0, dist2(p.x, p.z, o.x, o.z) - 1.3) + 8 * Math.max(0, 0.12 - c.room) + (c.x > 0.1 ? 0.5 : 0);                             // closer shots scatter less
      for (const q of this.badSpots) if (q.t > this.now && within(p.x, p.z, q.x, q.z, 0.3)) s += 6;
      for (const q of claimed) if (within(p.x, p.z, q.x, q.z, 0.66)) s += 8;
      for (const q of this.sim.robots) if (q !== r) { if (within(p.x, p.z, q.pos.x, q.pos.z, 0.64)) s += q.alliance !== r.alliance ? 1.5 : Math.hypot(q.vel.x, q.vel.z) < 0.15 ? 6 : 2.5; }
      all.push({ s, ...p, room: c.room, yaw });
    }
    all.sort((a, b) => a.s - b.s);
    const live = this.hive.state !== 'tipping' && this.hive.upSide === up;                 // the CELL is there now: make sure nothing blocks this very shot
    let best = all[0] || null; if (live) for (const c of all.slice(0, 14)) if (tryShot(this.sim, r, c.x, c.z, this.places ? c.yaw : yawTo(o.x - c.x, o.z - c.z) - (launcherFor(r, this.kind).az || 0), this.kind)) { best = c; best.checked = true; break; }
    this.lastSpot = best; return best;
  }
  /** The places of the table are for a robot that faces the CELL. One with a turret keeps its heading, and VESPA's launcher sits 8 cm behind the middle: put the launcher where it would be, not the robot. (`places`: AUTO "Max tips", and the AI drivers in TELEOP since SIM 6) */
  atExit(p, o) { const e = launcherFor(this.robot, this.kind).s.exit, at = y => { const f = forward(y), g = right(y); return { x: e[0] * f.x + e[2] * g.x, z: e[0] * f.z + e[2] * g.z }; }, a = at(yawTo(o.x - p.x, o.z - p.z) - (launcherFor(this.robot, this.kind).az || 0)), b = at(this.aimYaw(p, o)); p.x += a.x - b.x; p.z += a.z - b.z; }
  get turret() { const t = launcherFor(this.robot, this.kind).s.turret; return t && t.max - t.min > 40 ? t : null; }
  /** Robot yaw that points the shooter (or the middle of the turret range) at the opening. */
  aimYaw(p, o) {
    const az = launcherFor(this.robot, this.kind).az || 0, t = this.turret, want = yawTo(o.x - p.x, o.z - p.z) - az;
    if (!t) return want;
    // with a turret any yaw inside its range will do: keep the current one when possible
    const off = wrap(want - this.robot.yaw) * 180 / Math.PI, m = 8;
    if (t.max - t.min >= 350 || (off > t.min + m && off < t.max - m)) return this.robot.yaw;
    return want - clamp(off, t.min + m, t.max - m) * Math.PI / 180;
  }
  /** Opening centre of the CELL on side `up`, also when it is currently the lower one. */
  /** Opening centre of the CELL on side `up`, as it stands once that CELL is up. */
  openingFor(up) { const o = upperOpening(this.hive, up); if (o) this['op' + up] = o.center; return this['op' + up] || { x: sideOf(this.robot.alliance) * 0.3237, z: up * 0.45 }; }

  /**
   * Drive to a spot, aim and fire until empty. opts: up, hold (stop firing: next TIP is already loaded), claimed spots.
   * Returns true when the robot has nothing left to shoot.
   */
  shootAll({ up = this.hive.upSide, claimed, minHeld = 0 } = {}) {
    const r = this.robot, tel = r.telemetry || {}, aim = tel.aim || {}, live = this.hive.state !== 'tipping' && this.hive.upSide === up;
    if (this.held <= minHeld) { this.spot = null; this.spotT = 0; this.aimed = 0; this.firing = false; return true; }
    if (!this.spot || this.spot.up !== up || this.spot.kind !== this.kind || this.spot.age > 2.5 && !this.firing && dist2(r.pos.x, r.pos.z, this.spot.x, this.spot.z) > 0.3 || (live && !this.spot.checked && !this.spot.set)) { const s = this.shotSpot(up, claimed); if (!s) return false; this.spot = { ...s, up, kind: this.kind, age: 0, checked: s.checked || live }; this.tries = 0; }
    this.spot.age += this.dt; this.spotT = this.firing ? 0 : (this.spotT || 0) + this.dt;
    const s = this.spot;
    this.cmd.spin = true;                                                       // spin up on the way
    const d = dist2(r.pos.x, r.pos.z, s.x, s.z), tol = this.tank ? 0.12 : 0.08;
    // close enough counts when a shot works from right here (saves shuffling about, above all for tank drives)
    if (live && !s.set && d < 0.4 && (this.probe = (this.probe || 0) - this.dt) <= 0) {
      this.probe = 0.12; const c = this.openingFor(up), lead = 0.12, x = r.pos.x + r.vel.x * lead, z = r.pos.z + r.vel.z * lead, yaw = this.aimYaw({ x, z }, c);
      if (this.fits({ x, z, yaw }, -0.02) && !this.crowded() && (tryShot(this.sim, r, x, z, yaw, this.kind)?.margin ?? 0) > (this.places ? 0.046 : 0.035)) Object.assign(s, { x, z, yaw, D: dist2(c.x, c.z, x, z), set: true });
    }
    const here = d < (this.firing || s.set ? 0.3 : tol + 0.01);
    if (!here && this.K.fly && live) { this.drive(s.x, s.z, s.yaw, { tol, yawTol: 0.15 }); if (this.snap(up)) { this.aimed = 0; if (this.cmd.shoot) { this.spotT = 0; this.firing = true; } if (this.spotT > 5 && this.speedNow < 0.15) this.dropSpot(); return false; } }
    this.cmd.autoAim = live && (!!this.turret || here);                         // autoAim also steers the chassis of a fixed launcher
    if (!here) {
      this.aimed = 0; this.firing = false; s.set = false; if (this.turret) s.yaw = this.aimYaw(s, this.openingFor(up));
      this.drive(s.x, s.z, s.yaw, { tol, yawTol: 0.15 }); if (this.spotT > 5 && this.speedNow < 0.15) this.dropSpot(); return false;
    }
    const w = r.angvel?.y ?? 0, err = live ? aim.yawError ?? 0 : wrap(this.aimYaw(r.pos, this.openingFor(up)) - r.yaw);
    if (!live) { this.aimed = 0; this.firing = false; if (Math.abs(err) > 0.05) this.drive(r.pos.x, r.pos.z, r.yaw + err, { direct: true }); return false; }   // wait for the TIP
    const stable = !!aim.solution && Math.abs(err) < Math.max(this.aimTol, 0.02) && this.speedNow < 0.2 && Math.abs(w) < 0.6;
    this.aimed = stable ? this.aimed + this.dt : 0;
    const room = this.cellLoad() < 0.985; this.fullT = room ? 0 : (this.fullT || 0) + this.dt;       // full but not tipping: send one more after a while
    const go = room || this.fullT > this.K.full;
    if (this.spec.shooter.type === 'catapult') this.cmd.intake = 1;             // the intake belts also bring the next ball to the arm
    if (go && this.aimed > this.settle && aim.inRange) { this.cmd.shoot = true; this.firing = true; }
    this.stallT = this.held !== this.lastN ? 0 : (this.stallT || 0) + (this.cmd.shoot && aim.locked ? this.dt : 0);        // aimed, trigger held, nothing comes out
    if (this.stallT > 3) { this.stallT = 0; this.stallUntil = this.now + 8; this.shake = this.held >= this.cap ? 0.5 : 0; }
    if (this.shake > 0) { this.shake -= this.dt; this.cmd.shoot = false; this.cmd.intake = -1; }        // a short reverse loosens a full path
    const n = this.held; if (n !== this.lastN) { if (n < this.lastN) this.lastShot = this.sim.time; this.lastN = n; this.tries = 0; } else if (go) this.tries += this.dt * (aim.solution?.reason === 'blocked' ? 8 : 1);
    // aimed but a little too near or far: creep along the line of fire to the distance that works
    if (!aim.inRange && aim.solution && s.D && Math.abs(err) < 0.2) {
      const c = this.openingFor(up), L = dist2(c.x, c.z, r.pos.x, r.pos.z), e = L - s.D, f = forward(r.yaw), rt = right(r.yaw), ux = (c.x - r.pos.x) / L, uz = (c.z - r.pos.z) / L;
      this.still = this.speedNow < 0.03 ? Math.min(1, (this.still || 0) + this.dt) : 0;
      if (Math.abs(e) > 0.012) { const k = Math.sign(e) * Math.min(0.3, 0.1 + 0.25 * this.still + 2 * Math.abs(e) / this.vmax); this.cmd.fwd = k * (ux * f.x + uz * f.z); if (!this.tank) this.cmd.strafe = k * (ux * rt.x + uz * rt.z); }
    }
    if (this.aimNoise && !this.cmd.shoot) this.wobble();
    if (this.tries > 3.5) this.dropSpot();
    return false;
  }
  /** Launch while driving, as teams with a turret do: aim all the time, hold the trigger when the shot is good from right here. Returns true while it aims. Driving is not touched. */
  snap(up = this.hive.upSide) {
    const r = this.robot, h = this.hive, t = this.turret, sh = launcherFor(r, this.kind); if (!t || !this.held || h.state === 'tipping' || h.upSide !== up || sh.cat) return false;
    const o = this.openingFor(up), dz = (r.pos.z - o.z) * up, D = dist2(r.pos.x, r.pos.z, o.x, o.z); if (dz < 0.25 || D > 2.3 || D < 0.5) return false;                   // not in front of the open side
    if (t.max - t.min < 350) { const off = wrap(yawTo(o.x - r.pos.x, o.z - r.pos.z) - (sh.az || 0) - r.yaw) * 180 / Math.PI; if (off < t.min + 12 || off > t.max - 12) return false; }
    const c = this.cmd, a = r.telemetry.aim; c.autoAim = c.spin = true; const s = a.solution;
    if (s?.ok && s.margin > this.K.flyM && this.speedNow < this.K.flyV && Math.abs(a.yawError) < Math.max(this.aimTol, s.yawTol) && this.cellLoad() < 0.985) c.shoot = true;
    if (c.shoot && c.intake < 0) c.intake = 0; return true;
  }
  crowded() { return this.sim.robots.some(q => q !== this.robot && q.alliance === this.robot.alliance && dist2(q.pos.x, q.pos.z, this.robot.pos.x, this.robot.pos.z) < 0.5); }
  /** Less practised drivers bump the aim trims: a new error for every volley. */
  wobble() {
    if (this.volley !== this.spot) { this.volley = this.spot; const g = () => this.sim.rng() + this.sim.rng() + this.sim.rng() - 1.5; this.want = [g() * 0.16 * this.aimNoise, g() * 0.09 * this.aimNoise]; }
    const a = this.want[0] - (this.robot.trimAz || 0), e = this.want[1] - (this.robot.trimEl || 0);
    this.cmd.turret = clamp(a * 40, -1, 1); this.cmd.hood = clamp(e * 40, -1, 1);
  }
  /** The last balls do not feed: more balls behind them may push them on. */
  get stalled() { return (this.stallUntil || 0) > this.now; }
  /** This place does not work out: avoid it for a while and choose another. */
  dropSpot() { if (this.spot) this.badSpots.push({ x: this.spot.x, z: this.spot.z, t: this.now + 15 }); this.spot = this.lastSpot = null; this.firing = false; this.tries = this.spotT = 0; }

  // ---- FLOWERS -------------------------------------------------------------------------------------------------------
  /** Which side of the robot a mechanism works on: spec says so, or its contact point does. */
  sideOfTool(tool, declared) {
    if (declared === 'left' || declared === 'right' || declared === 'back') return declared;
    if (declared === 'front' || !tool) return this.front < 0 ? 'back' : 'front';
    return Math.abs(tool[2]) > this.ext.halfW && Math.abs(tool[2]) > Math.abs(tool[0]) ? (tool[2] > 0 ? 'right' : 'left') : tool[0] < 0 ? 'back' : 'front';
  }
  /** Pose that puts the robot-local point `tool` on the FLOWER axis with that side square to the wall, `back` metres away from it. */
  poseAt(f, tool, side, back = 0) {
    const n = f.normal, yaw = yawTo(-n.x, -n.z) + { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 }[side], fw = forward(yaw), rt = right(yaw);
    return { x: f.pos.x + n.x * back - tool[0] * fw.x - tool[2] * rt.x, z: f.pos.z + n.z * back - tool[0] * fw.z - tool[2] * rt.z, yaw: wrap(yaw), side };
  }
  /** Contact point of the extracting mechanism, robot-local. */
  get flowerTool() { const F = this.spec.flower || {}; return F.tip || F.pos || [this.front * (this.mouthX + this.spec.intake.mouth.h[0]), 0.04, this.mouthC]; }
  /** Where to stand to pull POLLEN out of a FLOWER's bottom opening. */
  flowerPose(f, back = 0) {
    const tool = this.flowerTool; return this.poseAt(f, tool, this.sideOfTool(tool, this.spec.flower?.side), back);
  }
  /** One tick of emptying a FLOWER. Returns false when it is finished or hopeless. */
  extract(f) {
    const col = f.column().length;
    if (this.flowerId !== f.id) { this.flowerId = f.id; this.fT = 0; this.fN = this.held - col; this.lined = false; }
    if (this.held - col > this.fN) { this.fN = this.held - col; this.fT = 0; }              // progress: a ball left the FLOWER
    const b = f.bottomBall(), n = f.normal, r = this.robot, q = this.flowerPose(f), side = q.side === 'left' || q.side === 'right';
    const room = this.spec.flower.arm ? armRoom(this.spec) - this.flowerTool[0] + 0.012 : 0, down = r.flowerArm >= 1, pre = this.flowerPose(f, this.tank ? 0.3 : 0.16), ex = r.pos.x - q.x, ez = r.pos.z - q.z, out = ex * n.x + ez * n.z, lat = Math.abs(ex * n.z - ez * n.x), yawOff = Math.abs(wrap(q.yaw - r.yaw));
    if (dist2(r.pos.x, r.pos.z, q.x, q.z) < 0.4) this.fT += this.dt;
    if (this.held >= this.cap || (!b && this.fT > 0.8) || (b && isNectar(b))) return false;
    if (this.fT > 5) { this.blocked.set(f, this.now + 25); return false; }
    this.cmd.flower = room ? down || out < 0.45 && out > room - 0.008 : out < 0.3; if (!side) this.intake(1); if (this.cmd.intake < 0) { if ((this.fBad = (this.fBad || 0) + this.dt) > 1.5) { this.fBad = 0; this.blocked.set(f, this.now + 25); return false; } } else this.fBad = 0; // NECTAR that it must not take lies in the way: elsewhere there is more
    const lined = lat < (this.lined ? 0.06 : 0.03) && yawOff < (this.lined ? 0.25 : 0.1) && out < 0.36; this.lined = lined;
    if (lined && out < 0.12) this.stuck = 0;                                    // pressing against the FLOWER is the point here
    if (room && !down && out < room + 0.04 && lat < 0.12) { const s = this.flowerPose(f, room + 0.02); this.stuck = 0; this.drive(s.x, s.z, q.yaw, { direct: true, tol: 0.01, yawTol: 0.05, speed: 0.4 }); if (!this.cmd.flower) this.cmd.intake = Math.min(0, this.cmd.intake); return true; } // the match loader needs room to swing down
    if (lined) this.drive(q.x - n.x * 0.05, q.z - n.z * 0.05, q.yaw, { direct: true, through: true, speed: out < 0.06 ? 0.16 : 0.35 });
    else this.drive(pre.x, pre.z, q.yaw, { tol: 0.03, yawTol: 0.05 });
    return true;
  }

  /** Robots with an arm (spec.flower.score): stand so that the arm tip is over the FLOWER and let the front ball go. False = nothing (more) to do here. */
  place(f) {
    if (!this.robot.held.length) return false;                                                         // NECTAR counts here, also for a robot that cannot launch it
    if (this.placeId !== f.id) { this.placeId = f.id; this.pT = 0; this.pN = this.robot.held.length; }
    if (this.robot.held.length < this.pN) { this.placeId = null; return false; }                       // one is in: decide again
    const S = this.spec.flower.score, r = this.robot, tool = S.tip || [this.front * (this.ext.x1 + 0.063), 0, this.mouthC], side = this.sideOfTool(tool, S.side);
    const q = this.poseAt(f, tool, side), pre = this.poseAt(f, tool, side, 0.18), d = dist2(r.pos.x, r.pos.z, q.x, q.z), close = d < 0.24 && Math.abs(wrap(q.yaw - r.yaw)) < 0.12;
    if (d < 0.6) this.pT += this.dt; if (this.pT > 6) { this.blocked.set(f, this.now + 20); this.placeId = null; return false; }
    if (close) this.drive(q.x, q.z, q.yaw, { direct: true, tol: 0.02, speed: 0.3 }); else this.drive(pre.x, pre.z, q.yaw, { tol: 0.05, yawTol: 0.08 });
    this.cmd.intake = 0; this.cmd.flower = d < 0.05;
    return true;
  }

  // ---- parking -------------------------------------------------------------------------------------------------------
  /** Pose partially inside the own LOADING ZONE, one end of it per robot slot so both partners fit. */
  parkPose() {
    const r = this.robot, z = this.sim.field.zones.loading[r.alliance], s = sideOf(r.alliance), end = r.slot === 2 ? 1 : -1, e = this.ext;
    const inner = s > 0 ? z.minX : z.maxX, c = (z.minZ + z.maxZ) / 2, hl = Math.max(-e.x0, e.x1), yaw = Math.abs(wrap(r.yaw)) < Math.PI / 2 ? 0 : Math.PI;
    return { x: inner - s * (hl - 0.13), z: c + end * 0.29, yaw };
  }
  park() {
    const p = this.parkPose(), r = this.robot, d = dist2(r.pos.x, r.pos.z, p.x, p.z);
    if (d < 0.12 && isParked(r, this.sim.field.zones.loading[r.alliance])) { this.stuck = this.free = 0; return true; }       // in the zone: stay there. Shuffling for the last centimetre once ended in backing out of it
    return this.drive(p.x, p.z, p.yaw, { tol: 0.06, yawTol: 0.35 });
  }
  parkTime() { const p = this.parkPose(); return this.travelTime(p.x, p.z) * 1.25 + 0.8; }
}
const railOf = ({ c, h }) => ({ minX: c[0] < 0 ? c[0] - h[0] : c[0] - h[0] - 0.07, maxX: c[0] < 0 ? c[0] + h[0] + 0.07 : c[0] + h[0], minZ: c[2] - h[2], maxZ: c[2] + h[2] });
/** A side wheel sits in a recess of the chassis: only a robot that can strafe gets it to the opening (checked: a tank drive hits the FLOWER ring with its front). */
export const canExtract = spec => !!spec.flower?.extract && !((spec.flower.side === 'right' || spec.flower.side === 'left') && spec.drive.type === 'tank');
