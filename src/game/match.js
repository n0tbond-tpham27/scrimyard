// Match flow for BIOBUZZ: periods, staging of preloads, automatic referee, scoring, human players and AI drivers.
import { MATCH } from '../shared/constants.js';
import { Scoring } from './scoring.js';
import { Rules } from './rules.js';
import { HumanCrew } from './human.js';
import { BotDriver } from './bots.js';
import { makeAuto, AUTOS, DRIVE } from './autos.js';
import { fieldHalf, forward, clamp, extents, sideOf } from './geom.js';

const SETTLE = { quiet: 0.6, min: 1.0, cap: 12, ball: 0.06, robot: 0.04 };   // s, s, s, m/s, m/s
const CMD0 = { fwd: 0, strafe: 0, turn: 0, intake: 0, shoot: false, spin: false, autoAim: false, turret: 0, hood: 0, flower: false, pilot: false };
export const clearCmd = r => Object.assign(r.cmd ||= {}, CMD0);
export { AUTOS };

export class Match {
  /**
   * opts: mode 'match'|'practice', playerAuto (AUTOS id for the players whose robot has no `auto` of its own; default DRIVE: they drive in AUTO too),
   *       practiceFouls (referee on in practice), foulsOff (referee off in a match),
   *       playerLoad (POLLEN on board of the player's robot, default 4; the rest of its 4 lies on the TILES ahead of it).
   *       race {alliance, tips}: a race of src/board: no AUTO, and it is over with that many TIPS of that ALLIANCE.
   */
  constructor(sim, opts = {}) {
    this.sim = sim; this.opts = opts; this.mode = opts.mode || 'match';
    this.half = fieldHalf(sim);
    this.log = []; this.phase = 'pre'; this.clock = MATCH.AUTO; this.elapsed = 0; this.result = null;
    const bars = sim.field.data?.frame?.footBars || [-1, 1].map(s => ({ c: [s * 0.603, 0.0275, 0], h: [0.0251, 0.0275, 0.4946] }));
    this.frameRails = bars.map(({ c, h }) => ({ minX: c[0] - h[0], maxX: c[0] + h[0], minZ: c[2] - h[2], maxZ: c[2] + h[2] }));
    for (const r of sim.robots) { r.startPose = { x: r.pos.x, z: r.pos.z, yaw: r.yaw }; r.enabled = false; clearCmd(r); }
    this.scoring = new Scoring(sim); this.humans = new HumanCrew(this); this.rules = new Rules(this);
    this.drivers = sim.robots.map(r => r.controller === 'bot' ? new BotDriver(sim, r, r.bot || {}, this) : null);
    this.autos = sim.robots.map(() => null);
    this.preload();
    if (this.mode === 'practice') this.start();
  }
  get score() { return this.scoring.score; }
  /** G410 / G426.B: true from 60 s left. */
  get flowersOpen() { return this.phase === 'teleop' && this.clock <= MATCH.FLOWER_OPEN || this.phase === 'settle'; }
  get foulsEnabled() { return this.mode === 'practice' ? !!this.opts.practiceFouls : !this.opts.foulsOff; }
  /** Seconds until the end of the MATCH (what a driver would call the match timer in TELEOP). */
  get remaining() { return this.phase === 'practice' ? Infinity : this.phase === 'teleop' ? this.clock : ['pre', 'auto', 'transition'].includes(this.phase) ? MATCH.TELEOP + this.clock : 0; }

  start() {
    if (this.phase !== 'pre') return;
    if (this.opts.race) return this.setPhase('teleop', MATCH.TELEOP);
    this.setPhase(this.mode === 'practice' ? 'practice' : 'auto', this.mode === 'practice' ? Infinity : MATCH.AUTO);
  }
  requestNectar(alliance, { force = false } = {}) { return this.humans[alliance].request(force); }

  /** Record in the match log and tell the UI. */
  note(type, data) { this.log.push({ t: this.elapsed, phase: this.phase, clock: this.clock, type, ...data }); this.sim.emit(type, data); }

  setPhase(phase, clock) {
    this.phase = phase; this.clock = clock; this.phaseTime = 0; this.quiet = 0;
    if (phase === 'settle') this.sim.balls.returnDelay = Infinity;               // FIELD STAFF put nothing back after 0:00
    const live = ['auto', 'teleop', 'practice'].includes(phase);
    for (const r of this.sim.robots) { r.enabled = live; clearCmd(r); }
    if (phase === 'auto') this.sim.robots.forEach((r, i) => {
      if (r.controller === 'player') this.autos[i] = makeAuto(this.plan(r), this.sim, r);
      if (r.controller === 'bot') this.botAuto(i);
    });
    else this.autos.fill(null);
    this.note('phase', { phase, clock });
  }

  /** What a player's robot does in AUTO: an AUTOS id. */
  plan(r) { return r.auto || this.opts.playerAuto || DRIVE; }
  /** An AI driver runs a routine in AUTO, also one that takes a robot over in the middle of it: then the routine knows how late it is. */
  botAuto(i) { const r = this.sim.robots[i], d = this.drivers[i], a = this.autos[i] = makeAuto(r.bot?.auto || d.autoChoice(), this.sim, r, d.autoOpts); if (a && this.clock < MATCH.AUTO) a.pilot.t = MATCH.AUTO - this.clock; }

  // ---- per step ------------------------------------------------------------------------------------------------------
  preStep() {
    // A robot with a routine takes no driver input in AUTO (G401): the routine's command overrides whatever the input layer wrote this frame. A player without one drives.
    if (this.phase === 'auto') this.autos.forEach((a, i) => { if (a?.cmd) Object.assign(this.sim.robots[i].cmd, a.cmd); });
    else if (['pre', 'transition', 'settle', 'post'].includes(this.phase)) this.sim.robots.forEach(clearCmd);
  }
  updateBots(dt) {
    if (this.phase === 'auto') this.autos.forEach((a, i) => { if (a) { a.update(dt); Object.assign(this.sim.robots[i].cmd, a.cmd); } });
    if (this.phase === 'teleop' || this.phase === 'practice') for (const d of this.drivers) d?.update(dt);
  }
  postStep(dt) {
    if (this.phase === 'pre' || this.phase === 'post') return;
    this.elapsed += dt; this.phaseTime += dt;
    this.readEvents();
    this.rules.update(dt); this.humans.update(dt);
    this.lateTick = (this.lateTick || 0) + 1;
    if (this.lateTick % 24 === 0) { this.humans.collectOutside(dt * 24); this.liveScore(); }
    if (this.phase === 'practice') return;
    if (this.phase === 'settle') return this.settle(dt);
    this.clock -= dt;
    if (this.clock > 1e-9) return;
    if (this.phase === 'auto') { this.scoring.assessAuto(); this.setPhase('transition', MATCH.TRANSITION); }
    else if (this.phase === 'transition') this.setPhase('teleop', MATCH.TELEOP);
    else if (this.phase === 'teleop') { this.scoring.assessPark(); this.setPhase('settle', 0); }
  }
  /** Events raised inside this very step (sim.time has not advanced yet). */
  readEvents() {
    const ev = this.sim.events, now = this.sim.time - 1e-9;
    for (let i = ev.length - 1; i >= 0 && ev[i].t >= now; i--) {
      const e = ev[i];
      if (e.seen) continue;
      if (e.type === 'hiveTip') { e.seen = true; this.onTip(e.alliance); }
      else if (e.type === 'shot') { e.seen = true; this.rules.onShot(e); }
    }
  }
  onTip(alliance) {
    const auto = this.phase === 'auto' || this.phase === 'transition';     // 10.5 B: complete before TELEOP starts = AUTO
    this.scoring.tip(alliance, auto); this.humans.onTip(alliance);
    this.log.push({ t: this.elapsed, phase: this.phase, clock: this.clock, type: 'tip', alliance, auto, n: this.score[alliance].tips });
    this.liveScore(); const R = this.opts.race; if (R && alliance === R.alliance && this.score[alliance].tips >= R.tips) this.finish();
  }
  liveScore() {
    const was = { red: this.score.red.total, blue: this.score.blue.total };
    if (this.phase === 'auto') this.scoring.assessAuto();
    if (['teleop', 'settle', 'practice'].includes(this.phase)) this.scoring.assessElements();
    if (this.phase === 'teleop' || this.phase === 'practice') this.scoring.assessPark();
    this.scoring.total();
    for (const a of ['red', 'blue']) if (this.score[a].total !== was[a]) this.sim.emit('score', { alliance: a, total: this.score[a].total, delta: this.score[a].total - was[a] });
  }
  settle(dt) {
    const moving = this.sim.balls.list.some(b => b.state === 'free' && b.pos.y > -0.1 && speedOf(b.body) > SETTLE.ball)
      || this.sim.robots.some(r => Math.hypot(r.vel.x, r.vel.y || 0, r.vel.z) > SETTLE.robot)
      || ['red', 'blue'].some(a => this.sim.field.hives[a].state === 'tipping');
    this.quiet = moving ? 0 : this.quiet + dt;
    if ((this.quiet > SETTLE.quiet && this.phaseTime > SETTLE.min) || this.phaseTime > SETTLE.cap) this.finish();
  }
  finish() {
    this.scoring.assessElements();
    const s = this.scoring.finish();
    this.result = { red: s.red.total, blue: s.blue.total, winner: s.red.total === s.blue.total ? 'tie' : s.red.total > s.blue.total ? 'red' : 'blue',
      rp: { red: s.red.rp.total, blue: s.blue.rp.total }, flowers: this.scoring.flowers, cards: { ...this.rules.cards },
      disqualified: [...this.rules.red] };                      // these teams get 0 points and 0 RP (10.6.1); the partner keeps the result
    this.setPhase('post', 0);
    this.note('matchEnd', this.result);
  }

  // ---- staging -------------------------------------------------------------------------------------------------------
  /** 4 POLLEN per robot (10.3.4). In the robot when it offers preload(), otherwise on the TILES touching its front. */
  preload() {
    const { balls } = this.sim;
    for (const r of this.sim.robots) {
      const f = forward(r.yaw), four = [];
      for (let i = 0; i < 4; i++) {
        const d = extents(r.spec).x1 + 0.05 + i * 0.075, lim = this.half - 0.05;
        four.push(balls.spawn('pollen', { x: clamp(r.pos.x + f.x * d, -lim, lim), y: 0.04, z: clamp(r.pos.z + f.z * d, -lim, lim) }));
      }
      const n = r.controller === 'player' ? this.opts.playerLoad ?? 4 : 4; r.preload?.(four.slice(0, n)); if (n < 4) this.layOut(r, four.slice(n));
    }
    // 10.3.1: the pre-loads of ROBOTS that are not there lie in the middle of the LOADING ZONE against the wall, so a FIELD always has 40 POLLEN
    const spots = this.sim.field.data?.staging?.noShowPreload || Object.fromEntries(['red', 'blue'].map(a => { const z = this.sim.field.zones.loading[a], s = sideOf(a);
      return [a, [-1.5, -0.5, 0.5, 1.5].map(k => [s * (this.half - 0.037), 0.0356, (z.minZ + z.maxZ) / 2 + k * 0.0725])]; }));
    for (const a of ['red', 'blue']) for (let k = 0; k < 2 - this.sim.robots.filter(r => r.alliance === a).length; k++)
      for (const [x, y, z] of spots[a]) balls.spawn('pollen', { x: x - Math.sign(x) * k * 0.0725, y, z });
  }
  /** In a row on free TILE, ahead of the robot or else on another side of it: something to pick up at once. */
  layOut(r, balls) {
    const { field, robots } = this.sim, e = extents(r.spec), lim = this.half - 0.12, inTheWay = (x, z) => Math.max(Math.abs(x), Math.abs(z)) > lim || this.frameRails.some(f => x > f.minX - 0.1 && x < f.maxX + 0.1 && z > f.minZ - 0.1 && z < f.maxZ + 0.1)
      || field.flowers.some(f => Math.hypot(f.pos.x - x, f.pos.z - z) < 0.2) || robots.some(o => o !== r && Math.hypot(o.pos.x - x, o.pos.z - z) < extents(o.spec).radius + 0.05) || this.sim.balls.list.some(b => b.state === 'free' && !balls.includes(b) && Math.hypot(b.pos.x - x, b.pos.z - z) < 0.09);
    let at = null; for (const gap of [0.2, 0.3, 0.12]) for (const turn of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) { const f = forward(r.yaw + turn), d = (turn ? e.radius : e.x1) + gap; const row = balls.map((_, i) => ({ x: r.pos.x + f.x * (d + i * 0.085), z: r.pos.z + f.z * (d + i * 0.085) })); if (!at && !row.some(p => inTheWay(p.x, p.z))) at = row; }
    if (at) balls.forEach((b, i) => { Object.assign(b.pos, at[i], { y: b.r + 0.001 }); b.body.setTranslation(b.pos, true); });
  }
  /** Practice: put the FIELD back to its starting state without rebuilding the simulation. */
  resetField() {
    const { sim } = this;
    sim.field.reset();
    for (const r of sim.robots) {                        // drop references to the old balls: path, NECTAR channel, FLOWER arm
      if (r.path?.clear) r.path.clear(); else if (r.path?.items) { r.path.items.length = 0; if (r.path.lane) r.path.lane.items.length = 0; r.path.jam = 0; }
      if (r.carry) r.carry = null;
      r.scoreArm = 0; r.syncHeld?.(); r.reset?.(r.startPose);
    }
    this.scoring.reset(); this.rules.reset(); this.humans.reset(); this.elapsed = 0; this.log = [];
    this.drivers.forEach(d => d?.reset?.());
    this.preload(); this.note('phase', { phase: this.phase, clock: this.clock, reset: true });
  }
}
const speedOf = body => { if (!body?.linvel) return 0; const v = body.linvel(); return Math.hypot(v.x, v.y, v.z); };
