// AI drivers. A small decision layer on top of Pilot: collect, launch into the CELL that is (or is about to be) up, empty FLOWERS,
// play legal defence, park. Everything goes through robot.cmd, so a bot has exactly the robot a human would have.
import { Pilot, canExtract, feel } from './pilot.js';
import { clamp, dist2, yawTo, sideOf, isNectar, nectarAlliance, footprint, polyGap, within } from './geom.js';
import { FlowerVisit } from './maxtips.js';
import { habits, nearest, form, FORM } from './strength.js';

export const LEVELS = {
  // speed: share of top speed used; settle: s of steady aim before firing; think: s between decisions; margin: s kept for parking
  // hands: how fluently it takes balls (feel() in pilot.js), fly: launches while driving
  // pause: hesitation after a change of plan, fumble: after each ball; flowers: knows how to empty FLOWERS; plan: looks ahead to the next CELL
  // only for tests: visit: false = the FLOWER steps, places: false = the shooting places of before SIM 6
  rookie:   { speed: 0.33, settle: 1.40, aimNoise: 2.2, aimTol: 0.045, think: 1.80, margin: 4.5, pause: 5.0, fumble: 4.0, cap: 2, autos: ['leave', 'leave', 'leave', 'preloads-leave'], plan: false, flowers: false, hands: 0, fly: 0 }, // tuned to 20-60 alliance points, also with the best robots
  regional: { speed: 0.75, settle: 0.20, aimNoise: 0.2, aimTol: 0.032, think: 0.35, margin: 2.5, pause: 0.35, fumble: 0.25, cap: 4, autos: ['preloads-park', 'preloads-garden'], plan: true, flowers: true, hands: 0.35, fly: 0 },
  worlds:   { speed: 1.00, settle: 0.05, aimNoise: 0, aimTol: 0.024, think: 0.20, margin: 1.2, pause: 0, fumble: 0, cap: 4, autos: ['max-tips'], plan: true, flowers: true, hands: 1, fly: 1 },
};
/** A defender: how close (s) an opponent has to be, for how long it is guarded at most, what this robot may have on board itself, and the break in between */
const GUARD = { near: 1, long: 4, held: 1, rest: 4 };
export const STYLES = ['offense', 'defense'];

export class BotDriver {
  /** strength (0 to 4, strength.js) instead of a level: a driver in between the three. */
  constructor(sim, robot, { level = 'regional', style = 'offense', strength = null, spread = FORM, but, own } = {}, match) {
    const fine = Number.isFinite(strength); if (fine) level = nearest(strength);
    this._mates = null; this.want = this.fl = this.visit = this.pl = this.leaveT = this.backFrom = this.asideTo = this.markT = this.parked = undefined;
    this.sim = sim; this.robot = robot; this.match = match; this.level = LEVELS[level] ? level : 'regional'; this.style = style;
    this.L = this.base = fine ? habits(strength + spread * form(sim.rng), but) : LEVELS[this.level]; if (own) this.L = this.base = { ...this.base, ...own };
    robot.bot = { ...(robot.bot || {}), level: this.level, style, goal: 'Ready' };
    this.reset();
  }
  reset() {
    const { speed, settle, aimTol, aimNoise, cap } = this.L, K = this.feel();
    this.p = new Pilot(this.sim, this.robot, { speed, settle, aimTol, aimNoise, K }); this.p.capMax = Math.min(this.p.capMax, cap); this.p.places = this.L.places !== false; this.robot.pilot = this.p;
    this.mode = 'collect'; this.t = 0; this.next = 0; this.pause = 0; this.up = null; this.upWant = 0; this.upT = -9; this.stable = 0; this.touch = 0; this.backOff = 0; this.leave = null; this.mark = null; this.restT = 0; this.aside = 0;
    this.trip();
  }
  feel() { const { hands = 1, fly = 1, K } = this.L; return feel(hands, { fly: fly === true || fly > 0 && (fly >= 1 || this.sim.rng() < fly) ? 1 : 0, ...K }); }
  /** Before each trip a driver of a strength in between draws how it will play this one. */
  trip() {
    const B = this.base; if (!B.trips) return; const rng = this.sim.rng, n = Math.floor(B.cap + rng());
    this.p.capMax = Math.min(4, this.robot.spec.path?.capacity ?? 4, Math.max(1, n)); this.L = { ...B, flowers: rng() < B.flowers, plan: rng() < B.plan }; this.p.K = this.feel();
  }
  /** AUTO is code, not driving: a little slower than top speed, but as good as the team. */
  get autoOpts() { return { speed: Math.max(0.45, 0.85 * this.L.speed), settle: Math.max(0.1, 0.5 * this.L.settle), K: feel(Math.max(0.5, this.L.hands ?? 1), { fly: this.L.fly >= 1 ? 1 : 0 }) }; }
  autoChoice() { const a = this.L.autos; return a[Math.floor(this.sim.rng() * a.length)]; }
  get goal() { return this.robot.bot.goal; }
  set goal(g) { this.robot.bot.goal = g; }
  /** Partners that a person drives: nobody can ask them what they are up to. Their robot may still carry the pilot of its AUTO routine, which says nothing about TELEOP */
  get people() { return this.mates.filter(r => r.controller !== 'bot'); }
  get crew() { return this.mates.filter(r => r.controller === 'bot'); }
  get mates() { return this._mates ??= this.sim.robots.filter(r => r !== this.robot && r.alliance === this.robot.alliance); }

  update(dt) {
    const p = this.p; if (this.robot.pilot !== p) this.robot.pilot = p;
    this.t += dt; p.begin(dt);
    this.run(dt); p.purge(); p.clearArm();
    Object.assign(this.robot.cmd, p.cmd);
  }
  run(dt) {
    if (this.pause > 0) { this.pause -= dt; if (this.leave || this.match.rules.pins.some(x => x.pinner === this.robot && x.count > 0.8)) this.keepLegal(dt); return; }      // a slow driver thinks for a while, but not while an opponent is stuck behind the robot
    if (this.keepLegal(dt)) return;
    if (this.people.length && this.L.polite !== false && this.giveWay(dt)) return;
    if ((this.next -= dt) <= 0) { this.next = this.L.think; const m = this.decide(); if (m !== this.mode) { if (this.mode === 'shoot') this.trip(); if (this.visit) { this.visit = null; this.p.flowerId = null; } /* left before it was empty: the FLOWER is free for the partner */ this.mode = m; this.pause = this.L.pause * this.sim.rng(); this.p.target = null; } }
    this[this.mode](); const p = this.p, K = p.K, c = p.cmd;
    if (!c.shoot && p.held && this.mode !== 'shoot') { if (K.fly && (this.mode === 'collect' || this.mode === 'flower') && p.held >= K.flyMin) p.snap(); if (p.held >= K.warm) c.spin = true; }
  }

  // ---- decisions -----------------------------------------------------------------------------------------------------
  decide() {
    const p = this.p, left = this.match.remaining, held = p.held, parkNeed = p.parkTime() + this.L.margin;
    if (left < 90 && this.mode === 'park') return 'park';
    const spot = held ? (p.spot || p.shotSpot(this.upSide(), this.partnerSpots())) : null;
    const shotNeed = spot ? p.travelTime(spot.x, spot.z) + 0.8 + 0.45 * held : 0;
    if (left < parkNeed + 0.2) return 'park';
    if (held && left < shotNeed + parkNeed + 2.5) return left > shotNeed + parkNeed - 0.8 ? 'shoot' : 'park';
    if (this.style === 'defense' && left > 12 && this.worthIt(held)) return 'defense';     // in between it plays like everybody else: a defender that only follows somebody is worth less than one that scores
    if (this.placeJob()) return 'place';
    if (p.K.fill && held && held < p.cap && this.sim.field.hives[this.robot.alliance].state === 'tipping') { const b = p.pick(this.partnerTargets()); if (b && p.travelTime(b.pos.x, b.pos.z) < p.K.fill) { this.want = b; return 'collect'; } }
    if (this.mode === 'shoot' && held && !(p.stalled && held < p.cap)) return 'shoot';
    if (held >= p.cap) return 'shoot';
    const mine = b => nectarAlliance(b) === this.robot.alliance;
    const forFlower = this.robot.spec.flower?.score && left < 75 && !this.robot.held.some(mine);
    this.want = (forFlower && p.pick(this.partnerTargets(), mine)) || p.pick(this.partnerTargets());
    const flower = this.flowerJob();
    if (held && this.L.plan) {
      const load = p.cellLoad() + p.ammo;                              // enough on board to finish the TIP?
      const d = this.want ? p.travelTime(this.want.pos.x, this.want.pos.z) : 9;
      if (load >= 1.0 && (d > 1.0 || held >= 3)) return 'shoot';
      if (held >= 3 && d > 2.2) return 'shoot';
    }
    if (flower && (!this.want || flower.t + 1.5 < p.travelTime(this.want.pos.x, this.want.pos.z) || held + 2 < p.cap && flower.t < 2.0)) { this.fl = flower.f; return 'flower'; }
    if (this.want) return 'collect';
    return held ? 'shoot' : 'wait';
  }
  /** Which CELL side to plan for: after the TIP that is under way, or that the partner is about to finish. */
  upSide() {
    const h = this.sim.field.hives[this.robot.alliance];
    let up = h.state === 'tipping' ? -h.stableSide : h.upSide;
    const mate = this.crew.find(m => m.pilot?.firing && this.sim.time - m.pilot.lastShot < 1.5);
    if (this.L.plan && h.state !== 'tipping' && mate && this.p.cellLoad() + mate.pilot.ammo >= 1.05) up = -up;       // the partner is emptying into it right now
    else if (this.p.K.flip && h.state !== 'tipping' && this.p.cellLoad() >= 1.0 && !this.p.firing) up = -up;
    // a TIP settles it at once; a mere forecast has to hold for a moment and is not taken back for 3 s
    const sure = h.state === 'tipping' || h.stableSide !== this.stable; this.stable = h.stableSide;
    if (this.up === null || sure) { this.up = up; this.upT = this.t; }
    else if (up !== this.up && this.t - this.upT > 3) { if ((this.upWant += this.L.think) > 0.3) { this.up = up; this.upT = this.t; this.upWant = 0; } } else this.upWant = 0;
    return this.up;
  }
  partnerSpots() { const l = this.crew.map(m => m.pilot?.spot).filter(Boolean); for (const h of this.people) if (h.held.length > 1) l.push({ x: h.pos.x + 0.3 * h.vel.x, z: h.pos.z + 0.3 * h.vel.z }); return l; }
  partnerTargets() { const s = new Set(this.crew.map(m => m.pilot?.target).filter(Boolean)); for (const h of this.people) this.wants(h, s); return s; }
  /** Balls a person is about to take: those close to the robot, and those ahead of it. They stay the person's unless this robot is much closer. */
  wants(h, s) {
    const v = Math.hypot(h.vel.x, h.vel.z), it = h.spec.intake, k = it?.side === 'back' ? -1 : 1, d = v > 0.25 ? [h.vel.x / v, h.vel.z / v] : [k * Math.cos(h.yaw), -k * Math.sin(h.yaw)], me = this.robot.pos;
    if (h.held.length < 4) for (const b of this.sim.balls.list) { if (b.state !== 'free') continue; const x = b.pos.x - h.pos.x, z = b.pos.z - h.pos.z, L = Math.hypot(x, z); if (L < 0.6 || L < 0.6 + 0.9 * Math.min(1, v) && (x * d[0] + z * d[1]) > 0.7 * L) if (dist2(me.x, me.z, b.pos.x, b.pos.z) > 0.6 * L) s.add(b); }
  }
  /** Out of the way of a person who drives here: a step aside, across the way that robot goes. */
  giveWay(dt) {
    const r = this.robot, p = this.p; if ((this.aside || 0) > 0) { this.aside -= dt; this.goal = 'Make room'; p.drive(this.asideTo.x, this.asideTo.z, null, { tol: 0.1, direct: true }); return true; }
    p.away = p.firstAway || (p.firstAway = p.away);
    for (const h of this.people) {
      const v = Math.hypot(h.vel.x, h.vel.z); if (v > 0.3) p.away = [...p.firstAway, { x: h.pos.x + 0.8 * h.vel.x, z: h.pos.z + 0.8 * h.vel.z, r: 0.45, c: 3 }];
      const x = r.pos.x - h.pos.x, z = r.pos.z - h.pos.z; if (v < 0.35 || p.cmd.shoot || p.firing) continue;
      const u = [h.vel.x / v, h.vel.z / v], along = x * u[0] + z * u[1], side = x * u[1] - z * u[0]; if (along < 0 || along > 0.45 + 0.8 * v || Math.abs(side) > 0.42) continue;
      if (Math.hypot(r.vel.x, r.vel.z) > 0.3 && r.vel.x * u[0] + r.vel.z * u[1] > 0.6 * v) continue;                              // already going the same way, ahead of it
      const lim = p.half - p.ext.radius, at = k => ({ x: clamp(r.pos.x + k * u[1] * 0.5, -lim, lim), z: clamp(r.pos.z - k * u[0] * 0.5, -lim, lim) }), k = Math.sign(side) || 1, a = at(k), b = at(-k);
      this.asideTo = Math.hypot(a.x - r.pos.x, a.z - r.pos.z) > 0.25 && p.fits({ ...a, yaw: r.yaw }, 0) ? a : b; this.aside = 0.45; return true;
    }
    return false;
  }
  /** Is it worth standing in the way now? An opponent with a load, on its way to launch, that this robot can still cut off. */
  worthIt(held) {
    const r = this.robot, p = this.p, D = this.L.guard || GUARD; if (this.mode === 'defense' && this.mark && this.t - this.markT < D.long && this.mark.held.length >= 2) return true;
    if (this.t < (this.restT || 0) || held > D.held) return false; let best = null;
    for (const o of this.sim.robots) if (o.alliance !== r.alliance && o.held.length >= 3) { const g = this.lane(o), t = p.travelTime(g.x, g.z), to = dist2(o.pos.x, o.pos.z, g.gx, g.gz) / 1.4; if (t < D.near && to > 0.35 && (!best || t < best.t)) best = { t, o }; }
    if (!best) { if (this.mode === 'defense') this.restT = this.t + D.rest; return false; }
    if (this.mark !== best.o || this.mode !== 'defense') { this.mark = best.o; this.markT = this.t; } return true;
  }
  /** Where to stand: between an opponent and the place most shots come from. */
  lane(o) {
    const h = this.sim.field.hives[o.alliance], up = h.state === 'tipping' ? -h.stableSide : h.upSide, c = h.opening().center, gx = c.x, gz = up * 1.15, dx = gx - o.pos.x, dz = gz - o.pos.z, d = Math.hypot(dx, dz) || 1, k = Math.min(0.55, d * 0.6) / d, lim = this.p.half - 0.25;
    return { x: clamp(o.pos.x + dx * k + o.vel.x * 0.35, -lim, lim), z: clamp(o.pos.z + dz * k + o.vel.z * 0.35, -lim, lim), gx, gz };
  }

  // ---- behaviours ----------------------------------------------------------------------------------------------------
  collect() {
    const p = this.p; let b = p.target || this.want;
    if (p.target && this.people.length && this.partnerTargets().has(p.target)) b = p.target = null;                       // the person got there first
    if (!b || !p.usable(b)) b = this.want = p.pick(this.partnerTargets());
    if (!b) { this.wait(); return; }
    this.goal = `Collect ${isNectar(b) ? 'NECTAR' : 'POLLEN'} (${p.held}/4)`;
    const done = p.collect(b); if (done) { this.want = null; this.next = 0; if (done === 'got') this.pause = this.L.fumble * this.sim.rng(); }
  }
  shoot() {
    const up = this.upSide(), h = this.sim.field.hives[this.robot.alliance];
    this.goal = h.state === 'tipping' ? 'Wait for the TIP' : `Launch ${this.p.held} at the ${up > 0 ? 'audience' : 'rear'} CELL`;
    if (this.p.shootAll({ up, claimed: this.partnerSpots() })) this.next = 0;
  }
  park() { this.goal = 'Park'; this.parked = this.p.park(); }
  wait() {
    // nothing to fetch: wait beside the lower CELL's spill area on the own side, off the opponents' way
    const h = this.sim.field.hives[this.robot.alliance], s = sideOf(this.robot.alliance);
    this.goal = 'Wait for balls';
    this.p.drive(s * 0.95, h.upSide * (this.robot.slot === 2 ? 0.6 : 1.0), yawTo(-s * 0.6, h.upSide * 0.3), { tol: 0.15, yawTol: 0.3 });
  }
  /** Nearest FLOWER whose bottom POLLEN this robot can pull out. */
  flowerJob() {
    const p = this.p; if (!this.L.flowers || !canExtract(this.robot.spec)) return null;
    const busy = this.crew.map(m => m.pilot?.flowerId).filter(Boolean); let best = null;
    for (const f of this.sim.field.flowers) {
      if (p.blocked.has(f) || busy.includes(f.id) || !f.bottomBall?.() || isNectar(f.bottomBall())) continue;
      const q = p.flowerPose(f); if (!q) continue;
      if (this.sim.robots.some(o => o !== this.robot && dist2(o.pos.x, o.pos.z, q.x, q.z) < 0.45)) continue;
      const t = p.travelTime(q.x, q.z); if (!best || t < best.t) best = { f, t };
    }
    return best;
  }
  flower() {
    const p = this.p, f = this.fl; this.goal = `Empty FLOWER (${p.held}/4)`;
    if (f && this.L.visit !== false) { if (this.visit?.f !== f || p.flowerId !== f.id) this.visit = new FlowerVisit(p, f); if (this.visit.tick()) return; this.visit = null; this.fl = null; this.next = 0; this.mode = 'collect'; return; }
    if (!f || p.held >= p.cap || !p.extract(f)) { p.flowerId = null; this.fl = null; this.next = 0; this.mode = 'collect'; }
  }

  /** Last 60 s, robots with a placing arm: one own NECTAR on top of every FLOWER that is not ours yet (5 + 2 per element). */
  placeJob() {
    const p = this.p, r = this.robot; if (!r.spec.flower?.score || !this.match.flowersOpen || !r.held.some(b => nectarAlliance(b) === r.alliance)) return null;
    let best = null;
    for (const f of this.sim.field.flowers) {
      const top = f.scoringBalls().filter(isNectar).at(-1), col = f.column(); if (p.blocked.has(f) || (top && nectarAlliance(top) === r.alliance)) continue;
      if (col.length && col.at(-1).pos.y > 0.46) continue;                                                // full
      const t = p.travelTime(f.pos.x + f.normal.x * 0.3, f.pos.z + f.normal.z * 0.3); if (!best || t < best.t) best = { f, t };
    }
    return this.pl = best && best.t + 4 + p.parkTime() < this.match.remaining ? best.f : null;
  }
  place() { this.goal = 'NECTAR into a FLOWER'; if (!this.pl || !this.p.place(this.pl)) this.next = 0; }

  // ---- staying legal -------------------------------------------------------------------------------------------------
  /** Break contact before a PIN becomes a foul (G421): needs > 2 ft for > 3 s. Returns true while doing so. */
  keepLegal(dt) {
    const r = this.robot, pin = this.match.rules.pins.find(x => x.pinner === r);
    if (pin && pin.count > 0.8) { this.leave = pin.pinned; this.leaveT = 7; }
    if (this.leave) {                                                             // stay well clear until the referee has ended the count
      if (!pin || (this.leaveT -= dt) <= 0) this.leave = null;
      else { this.goal = 'Back off (pin count)'; const q = this.refuge(this.leave); this.p.drive(q.x, q.z, null, { tol: 0.1 }); this.touch = 0; return true; }
    }
    if (this.backOff > 0) {
      this.backOff -= dt; const o = this.backFrom; if (dist2(o.pos.x, o.pos.z, r.pos.x, r.pos.z) > 1.1) return false;
      this.goal = 'Give room'; const q = this.refuge(o); this.p.drive(q.x, q.z, null, { tol: 0.1 }); return true;
    }
    let near = null, P = null;
    for (const o of this.sim.robots) if (o.alliance !== r.alliance && within(o.pos.x, o.pos.z, r.pos.x, r.pos.z, 0.75) && polyGap(P ||= footprint(r), footprint(o)).d < 0.03) near = o;
    this.touch = near ? this.touch + dt : Math.max(0, this.touch - 0.5 * dt);
    if (this.touch > 1.6 && near) { this.backFrom = near; this.backOff = 0.7; this.touch = 0; }
    return false;
  }
  /** Nearest free place at least 1.6 m from the other robot. */
  refuge(o) {
    const r = this.robot, lim = this.p.half - this.p.ext.radius; let best = null;
    for (let i = 0; i < 16; i++) for (const R of [1.6, 2.0]) {
      const x = clamp(o.pos.x + R * Math.cos(i * Math.PI / 8), -lim, lim), z = clamp(o.pos.z + R * Math.sin(i * Math.PI / 8), -lim, lim);
      const s = dist2(x, z, r.pos.x, r.pos.z) + 4 * Math.max(0, 1.5 - dist2(x, z, o.pos.x, o.pos.z)) + (Math.abs(Math.abs(x) - 0.6) < 0.35 && Math.abs(z) < 0.8 ? 1.5 : 0);
      if (!best || s < best.s) best = { s, x, z };
    }
    return best;
  }
  /** Legal defence: stand in the lane between the most dangerous opponent and its shooting place, without ramming. */
  defense() {
    const p = this.p, r = this.robot;
    if (this.backOff > 0) { this.goal = 'Give room'; return; }
    let mark = this.mark; if (!mark || mark.alliance === r.alliance) { const l = this.sim.robots.filter(o => o.alliance !== r.alliance).map(o => ({ o, v: 2 * o.held.length - 0.4 * dist2(o.pos.x, o.pos.z, r.pos.x, r.pos.z) })).sort((a, b) => b.v - a.v); mark = this.mark = l[0]?.o; } // told to defend without having chosen anybody
    if (!mark) { this.wait(); return; }
    this.goal = `Defend ${mark.spec.team || mark.spec.name || 'opponent'}`; const g = this.lane(mark);
    const close = dist2(mark.pos.x, mark.pos.z, r.pos.x, r.pos.z) < 0.9;
    p.drive(g.x, g.z, yawTo(mark.pos.x - r.pos.x, mark.pos.z - r.pos.z), { tol: 0.12, yawTol: 0.4, speed: close ? 0.55 : 1 });
    if (p.held < p.cap) p.intake(1);
  }
}
