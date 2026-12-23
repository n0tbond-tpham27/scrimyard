// Driver drills on the real simulation. A drill owns an ordinary practice sim: it places balls and robots between rounds and watches the state.
import { startPoseFor } from '../sim/field.js';
import { Pilot, canExtract } from '../game/pilot.js';
import { BotDriver } from '../game/bots.js';
import { isParked } from '../game/scoring.js';
import { sideOf, yawTo, dist2, clamp } from '../game/geom.js';
import { BALL } from '../shared/constants.js';

const R = BALL.pollen.r, LEAD = 0.9;                       // s with the robot disabled before each round
export const MEDALS = ['gold', 'silver', 'bronze'];

// ---- field helpers --------------------------------------------------------------------------------------------------
function unload(r) { for (const p of [r.path, r.path?.lane]) if (p) p.items.length = 0; if (r.path) r.path.jam = 0; r.syncHeld(); }
function clearBalls(run) { for (const r of run.sim.robots) unload(r); for (const b of [...run.sim.balls.list]) run.sim.balls.remove(b); run.sim.field.hives[run.me.alliance].reset(); run.sim.match.liveScore?.(); }
function removeFree(run) { for (const b of run.sim.balls.list.filter(b => b.state !== 'held')) run.sim.balls.remove(b); }
const drop = (run, x, z, y = R + 0.002) => run.sim.balls.spawn('pollen', { x, y, z }, null, { fresh: true });
function loadUp(run, n = 4) { const { me } = run, four = []; for (let i = 0; i < n; i++) four.push(drop(run, me.pos.x, me.pos.z, 0.6 + i * 0.1)); const k = me.preload(four); for (const b of four.slice(k)) run.sim.balls.remove(b); return k; }
const hive = run => run.sim.field.hives[run.me.alliance];
/** Balls that have been inside the upward CELL for a moment (not on their way through). */
function scored(run, dt) { const inside = new Set(hive(run).contents()); let n = 0; for (const b of run.sim.balls.list) { b.inCell = inside.has(b) ? (b.inCell || 0) + dt : 0; if (b.inCell > 0.3) n++; } return n; }
/** A random pose on the own half from which this robot cannot score yet: at least 0.4 m from every launch place the bots know for it. */
function awayFromRange(run) {
  const { me, sim, rng } = run, p = run.pilot, up = hive(run).upSide, s = sideOf(me.alliance), spots = p.spots.ok.map(c => ({ x: s < 0 ? c.x : -c.x, z: up > 0 ? c.z : -c.z })); let best = null;
  for (let k = 0; k < 60; k++) {
    const q = { x: s * (0.3 + rng() * 1.15), z: (rng() - 0.5) * 2.8, yaw: rng() * 2 * Math.PI }; if (!p.fits(q, 0.05) || (run.lastSpot && dist2(q.x, q.z, run.lastSpot.x, run.lastSpot.z) < 0.35)) continue;
    const d = Math.min(9, ...spots.map(c => dist2(q.x, q.z, c.x, c.z))); if (!best || d > best.d) best = { ...q, d }; if (d > 0.4) break;
  }
  return run.lastSpot = best || startPoseFor(sim.field.data, me.alliance, me.slot, me.spec);
}

/** Defender for the parking drill: stands between you and your LOADING ZONE and lets go before a PIN counts. */
class Blocker extends BotDriver {
  decide() { return 'block'; }
  block() {
    const me = this.sim.robots[0], z = this.sim.field.zones.loading[me.alliance], tx = (z.minX + z.maxX) / 2, tz = (z.minZ + z.maxZ) / 2, dx = tx - me.pos.x, dz = tz - me.pos.z, d = Math.hypot(dx, dz) || 1, k = Math.min(0.6, d * 0.7) / d, lim = this.p.half - 0.25;
    this.goal = 'Block the LOADING ZONE';
    this.p.drive(clamp(me.pos.x + dx * k + me.vel.x * 0.25, -lim, lim), clamp(me.pos.z + dz * k + me.vel.z * 0.25, -lim, lim), yawTo(-dx, -dz), { tol: 0.1, yawTol: 0.5 });
  }
}

// ---- the drills -----------------------------------------------------------------------------------------------------
// mode 'count': more is better, time breaks ties. mode 'time': total seconds, a missed round costs its limit.
// round(run, k) sets the field up; tick(run, dt) returns true when the round is finished and may update run.count / run.note.
export const DRILLS = [
  { id: 'accuracy', name: 'Shot accuracy', mode: 'count', of: 20, each: 4, rounds: 5, limit: 12, medals: { gold: 18, silver: 14, bronze: 9 },
    goal: 'Put 20 POLLEN in the CELL from 5 random spots.', how: 'You start each round loaded but out of range. Drive to a place your launcher reaches, settle, then shoot. 12 seconds per spot, speed breaks ties.',
    round(run) { clearBalls(run); run.me.reset(awayFromRange(run)); loadUp(run); run.base = run.count; run.quiet = 0; },
    tick(run, dt) {
      const n = scored(run, dt); run.count = Math.max(run.count, run.base + n); run.note = `${run.count - run.base} of 4 in`;
      const flying = run.me.held.length || run.sim.balls.list.some(b => b.state === 'free' && !b.inCell && b.pos.y > 0.12); run.quiet = flying ? 0 : run.quiet + dt; return n >= 4 || run.quiet > 0.35;
    } },
  { id: 'cycle', name: 'Cycle time', mode: 'time', rounds: 3, limit: 60, medals: { gold: 24, silver: 36, bronze: 60 },
    goal: 'Pick up 4 POLLEN and score all 4, three times.', how: 'The POLLEN lies in a new place each round. Your robot stays where it is, so finish near the middle.',
    round(run, k) {
      const { me, rng, sim } = run, s = sideOf(me.alliance); clearBalls(run); if (k === 0) me.reset(startPoseFor(sim.field.data, me.alliance, me.slot, me.spec));
      let c; for (let i = 0; i < 60; i++) { c = { x: s * (0.95 + rng() * 0.5), z: (rng() - 0.5) * 2.5 }; if (dist2(c.x, c.z, me.pos.x, me.pos.z) > 0.75 && sim.field.flowers.every(f => dist2(c.x, c.z, f.pos.x, f.pos.z) > 0.42)) break; }
      const a = rng() * 6.28; for (let i = 0; i < 4; i++) drop(run, c.x + Math.cos(a + i * 1.571) * (0.07 + rng() * 0.09), c.z + Math.sin(a + i * 1.571) * (0.07 + rng() * 0.09));
    },
    tick(run, dt) { const n = scored(run, dt); run.note = `${n} of 4 in`; return n >= 4; } },
  { id: 'flower', name: 'Empty a FLOWER', mode: 'time', rounds: 2, limit: 40, medals: { gold: 10, silver: 18, bronze: 35 }, needs: spec => !!spec.flower?.extract, needText: 'This robot cannot empty FLOWERS.',
    goal: 'Pull all 4 POLLEN out of a FLOWER, twice.', how: 'Drive up to the FLOWER and press {flower}: the robot lines up and takes the POLLEN one after another. Leaving a ball on the TILES is fine, it only has to be out.',
    round(run, k) {
      const { me, sim } = run, s = sideOf(me.alliance); clearBalls(run); if (k === 0) me.reset(startPoseFor(sim.field.data, me.alliance, 2, me.spec));
      const near = sim.field.flowers.filter(f => f.pos.x * s > 0).sort((a, b) => Math.abs(b.pos.x) - Math.abs(a.pos.x)); run.flower = near[k % near.length]; for (let i = 0; i < 4; i++) drop(run, run.flower.pos.x, run.flower.pos.z, R + 0.0001 + i * 0.0716);
    },
    tick(run) { const n = run.flower.column().length; run.note = `${n} left in the ${{ rear: 'far', audience: 'audience side' }[run.flower.wall] || 'side'} FLOWER`; return n === 0; } },
  { id: 'corner', name: 'Corner pickup', mode: 'time', rounds: 3, limit: 25, medals: { gold: 14, silver: 22, bronze: 40 },
    goal: 'Collect 3 of the 4 POLLEN in the GARDEN, then in two corners. Robots with a narrow intake need 2.', how: 'Come in along the wall with the intake running. Balls close to a side wall are hard for a narrow intake, so take the open ones first.',
    round(run, k) {
      const { me, sim } = run, s = sideOf(me.alliance); clearBalls(run); if (k === 0) me.reset({ x: s * 1.1, z: 0, yaw: s < 0 ? Math.PI / 2 : -Math.PI / 2 });
      const e = 1.7575, zg = me.alliance === 'red' ? 1 : -1;                       // the GARDEN is in the audience corner for red, the rear corner for blue
      if (k === 0) for (const x of [1.6107, 1.5373, 1.4639, 1.3905]) drop(run, s * x, zg * e);
      else { const z = k === 1 ? -zg : zg; for (const [x, dz] of [[e - 0.02, e - 0.17], [e - 0.17, e - 0.02], [e - 0.1, e - 0.1], [e - 0.3, e]]) drop(run, s * x, z * dz); }
    },
    tick(run) { const n = run.me.held.length; const need = run.me.spec.intake.mouth.h[2] < 0.09 ? 2 : 3;  // half width in m; narrow mouths cannot reach balls close to a side wall
      run.note = `${n} of ${need} on board`; return n >= need; } },
  { id: 'park', name: 'Park under pressure', mode: 'count', of: 5, rounds: 5, limit: 8, blocker: true, mark: 'loading', medals: { gold: 5, silver: 4, bronze: 3 },
    goal: 'Reach your LOADING ZONE in 8 seconds, five times.', how: 'Your LOADING ZONE has a green frame. A defender stands in your way. Any part of your robot over the tape counts. Speed breaks ties.',
    round(run, k) {
      const { me, sim, rng } = run, s = sideOf(me.alliance), z = sim.field.zones.loading[me.alliance], opp = sim.robots[1]; clearBalls(run);
      let p; for (let i = 0; i < 60; i++) { p = { x: -s * (0.9 + rng() * 0.45), z: (rng() - 0.5) * 2.4, yaw: rng() * 6.28 }; if (run.pilot.fits(p, 0.05)) break; }
      me.reset(p); opp.reset({ x: s * 0.98, z: (z.minZ + z.maxZ) / 2 * 0.8, yaw: s < 0 ? 0 : Math.PI }); sim.match.drivers[1]?.reset(); run.still = 0; run.base = k;
    },
    tick(run, dt) { const { me, sim } = run, ok = isParked(me, sim.field.zones.loading[me.alliance]); run.still = ok ? run.still + dt : 0; run.note = ok ? 'Hold it' : `${run.count} parked`; if (run.still < 0.5) return false; run.count++; return true; } },
  { id: 'escape', name: 'Beat the defender', mode: 'time', rounds: 3, limit: 40, defender: true, medals: { gold: 30, silver: 50, bronze: 80 },
    goal: 'Get away from a defender and score 4 POLLEN, three times.', how: 'You start loaded with a defender on you. Turn, change direction and use the HIVE frame. If you miss, pick the ball up again.',
    round(run, k) {
      const { me, sim, rng } = run, s = sideOf(me.alliance), opp = sim.robots[1]; clearBalls(run);
      const up = hive(run).upSide, z = -up * (0.95 + rng() * 0.4), x = s * [1.25, 0.95, 1.4][k % 3];   // on the wrong side of the HIVE, the defender on the way round
      me.reset({ x, z, yaw: up > 0 ? Math.PI / 2 : -Math.PI / 2 }); opp.reset({ x: s * 1.2, z: z + up * 0.62, yaw: up > 0 ? -Math.PI / 2 : Math.PI / 2 }); sim.match.drivers[1]?.reset(); loadUp(run);
    },
    tick(run, dt) { const n = scored(run, dt); run.note = `${n} of 4 in`; return n >= 4; } },
];
export const drillById = id => DRILLS.find(d => d.id === id);
export const needsOpponent = d => !!(d.blocker || d.defender);
/** Sort order of results of one drill: negative when a is better. */
export const better = d => (a, b) => d.mode === 'count' ? b.value - a.value || a.time - b.time : a.value - b.value;
export const medalFor = (d, v) => MEDALS.find(m => d.mode === 'count' ? v >= d.medals[m] : v <= d.medals[m]) || null;
/** Can this robot do the drill? null or the reason why not. */
export const blockedBy = (d, spec) => d.needs && !d.needs(spec) ? d.needText : null;
export { canExtract };

/** Runs one drill on a practice sim built with options {stage:false}. robots[0] is the driver, robots[1] the opponent when needsOpponent(d). Attaches itself to the sim. */
export class DrillRun {
  constructor(sim, drill, { onRound, onDone } = {}) {
    Object.assign(this, { sim, d: drill, me: sim.robots[0], onRound, onDone, rng: () => sim.rng(), k: 0, count: 0, time: 0, t: 0, note: '', splits: [], state: 'lead', lead: LEAD, frozen: true });
    this.pilot = new Pilot(sim, this.me); delete this.me.pilot;
    if (drill.blocker) sim.match.drivers[1] = new Blocker(sim, sim.robots[1], { level: 'regional', style: 'defense' }, sim.match);
    drill.round(this, 0); const post = sim.match.postStep.bind(sim.match); sim.match.postStep = dt => { post(dt); this.step(dt); }; this.hold();
  }
  /** Start the clock (after the countdown). */
  go() { this.frozen = false; }
  hold() { for (const r of this.sim.robots) { r.enabled = false; for (const k in r.cmd) r.cmd[k] = typeof r.cmd[k] === 'boolean' ? false : 0; } }
  get left() { return Math.max(0, this.d.limit - this.t); }
  step(dt) {
    if (this.state === 'done') return this.hold();
    if (this.state === 'lead') { this.hold(); if (this.frozen || (this.lead -= dt) > 0) return; this.state = 'go'; this.t = 0; for (const r of this.sim.robots) r.enabled = true; return; }
    this.t += dt; const ok = this.d.tick(this, dt), late = this.t >= this.d.limit; if (!ok && !late) return;
    this.time += Math.min(this.t, this.d.limit); this.splits.push({ t: Math.min(this.t, this.d.limit), ok: !!ok, ...(this.d.each ? { n: this.count - this.base } : null) }); this.k++; // n: balls in this round
    this.onRound?.(this.k, !!ok); if (this.k >= this.d.rounds) { this.state = 'done'; this.hold(); this.onDone?.(this.result()); return; }
    this.d.round(this, this.k); this.state = 'lead'; this.lead = LEAD; this.t = 0; this.hold();
  }
  result() { const value = this.d.mode === 'count' ? this.count : +this.time.toFixed(2), done = this.splits.some(s => s.ok) || this.count > 0; return { value, time: +this.time.toFixed(2), medal: done ? medalFor(this.d, value) : null, splits: this.splits }; }
}
