// Selectable 30 s AUTO routines. They use the same Pilot skills as the AI drivers and only write a command, never the physics.
import { Pilot, canExtract } from './pilot.js';
import { sideOf, wallGap } from './geom.js';
import { hasLeft } from './scoring.js';
import { MATCH } from '../shared/constants.js';
import { maxTips } from './maxtips.js';
import { fourTips } from './fourtips.js';

/** The person drives in AUTO as well: no routine at all. The default for everybody who drives; AI drivers always run a routine. */
export const DRIVE = 'drive';
export const AUTOS = [
  { id: DRIVE, name: 'Drive it yourself', desc: 'You drive from the first second. At real events nobody drives in AUTO: choose a routine to practise that.' },
  { id: 'nothing', name: 'Do nothing', desc: 'Robot stays where it was placed. 0 points.' },
  { id: 'preloads-leave', name: 'Preloads + leave', desc: 'Drive off the wall, launch the 4 preloaded POLLEN into the upward CELL (with the 3 staged NECTAR that is a TIP), stay clear.' },
  { id: 'preloads-park', name: 'Preloads + park', desc: 'Launch the 4 preloads, then finish partly inside the LOADING ZONE for AUTO PARK.' },
  { id: 'preloads-garden', name: 'Preloads + garden cycle', desc: 'Launch the preloads, collect the 4 POLLEN of the own GARDEN, launch those into the new upward CELL, park if time allows.' },
  { id: 'max-tips', name: 'Max tips', desc: 'Launch the preloads, empty the two FLOWERS on the own side, collect POLLEN from the TILES when that is quicker, and launch until time runs out. Parks at the end, unless the last seconds bring one more TIP.' },
  { id: '4-tips', name: '4 TIPS (alone)', desc: 'A fixed plan for a robot that is alone: preloads, GARDEN, both FLOWERS and the POLLEN in the LOADING ZONE, then what the TIPS spilled. Usually three TIPS; Chilicola v2 gets the fourth about one time in five. Start at the audience wall beside the GARDEN. With a partner, or from far away, it runs "Max tips".' },
  { id: 'leave', name: 'Leave only', desc: 'Drive off the wall and stop. 3 points.' },
];

function* leave(p) {
  const r = p.robot, H = p.half, sx = Math.abs(r.pos.x) > Math.abs(r.pos.z), d = 0.3;
  const x = sx ? Math.sign(r.pos.x) * (Math.abs(r.pos.x) - d) : r.pos.x, z = sx ? r.pos.z : Math.sign(r.pos.z) * (Math.abs(r.pos.z) - d);
  const t = p.now + 3;
  while (p.now < t && !p.drive(x, z, r.startPose?.yaw ?? null, { direct: true, tol: 0.05 })) yield;
}
/** Latest time to stop working and still park, from where the robot is now. */
const parkBy = p => MATCH.AUTO - p.parkTime() - 0.7;
function* shoot(p, until = () => MATCH.AUTO - 1) {
  p.goal = 'Shoot';
  while (p.t < until(p) && p.held && !p.shootAll({ claimed: p.partnerSpots() })) yield;
}
function* park(p) {
  p.goal = 'Park';
  while (!p.park()) yield;
}
function* collect(p, want, until, filter, onlyFilter = false) {
  p.goal = 'Collect'; let idle = 0;
  while (p.held < want && p.t < until) {
    const b = p.pick(p.partnerTargets(), filter) || (onlyFilter ? null : p.pick(p.partnerTargets()));
    if (!b) {                                                      // nothing within reach on this side: wait for a TIP to spill more, but not forever
      idle += p.dt; if (idle > (onlyFilter ? 0.3 : 3)) return;
      const w = p.waitPose(); p.drive(w.x, w.z, null, { tol: 0.15 }); yield; continue;
    }
    idle = 0;
    while (p.t < until && p.held < want) { const s = p.collect(b); if (s) break; yield; }
    if (!p.target) yield;
  }
}
/** Robots that can pull POLLEN out of FLOWERS use the two on their own half. */
function* flower(p, until) {
  if (!canExtract(p.spec) || p.held >= p.cap - 1) return;
  const near = p.sim.field.flowers.filter(f => f.pos.x * p.side > 0 && !p.blocked.has(f) && f.bottomBall?.()?.kind === 'pollen' && !p.partnerFlowers().includes(f.id))
    .map(f => ({ f, t: p.travelTime(f.pos.x, f.pos.z) })).sort((a, b) => a.t - b.t)[0];
  if (!near) return;
  const b = p.pick(p.partnerTargets()); if (b && p.travelTime(b.pos.x, b.pos.z) + 0.6 < near.t) return;
  p.goal = 'Empty FLOWER'; p.target = null;
  while (p.t < until && p.extract(near.f)) yield;
  p.flowerId = null;
}
const SCRIPTS = {
  'nothing': function* () {},
  'leave': function* (p) { p.goal = 'Leave'; yield* leave(p); },
  'preloads-leave': function* (p) { yield* shoot(p); yield* offWall(p); },
  'preloads-park': function* (p) { yield* shoot(p, parkBy); yield* park(p); },
  'preloads-garden': function* (p) {
    yield* shoot(p, () => 20);
    const z = p.sim.field.zones.garden[p.robot.alliance];
    const inGarden = b => b.state === 'free' && b.pos.x > z.minX - 0.15 && b.pos.x < z.maxX + 0.15 && b.pos.z > z.minZ - 0.2 && b.pos.z < z.maxZ + 0.2;
    yield* collect(p, p.cap, 21, inGarden, true);
    yield* shoot(p, parkBy); yield* park(p);
  },
  'max-tips': maxTips,
  '4-tips': fourTips,
  /** "Max tips" as it was until 23 December 2026 (SIM 4): only for playing older runs of the leaderboard again (src/board/run.js). Not in AUTOS. */
  'max-tips-4': function* (p) {
    for (;;) {
      if (p.held) yield* shoot(p, parkBy);
      if (p.t > parkBy(p) - 0.4) break;
      const last = parkBy(p) - 2.8, until = Math.min(last, p.t + 9);
      yield* flower(p, until); yield* collect(p, p.cap, until);
      if (!p.held && p.t > last - 0.2) break;
      yield;
    }
    yield* park(p);
  },
};
function* offWall(p) { if (!hasLeft(p.robot, p.half) || wallGap(p.robot, p.half) < 0.03) yield* leave(p); }

export class AutoRoutine {
  constructor(id, sim, robot, opts = {}) {
    this.id = id; this.sim = sim; this.robot = robot;
    const p = this.pilot = new Pilot(sim, robot, { side: sideOf(robot.alliance), speed: 0.85, aimTol: 0.025, settle: 0.15, ...opts });
    p.t = 0; robot.pilot = p;
    const mates = () => sim.robots.filter(r => r !== robot && r.alliance === robot.alliance && r.pilot);
    p.mates = mates; p.partnerSpots = () => mates().map(r => r.pilot.spot).filter(Boolean);
    p.partnerFlowers = () => mates().map(r => r.pilot.flowerId).filter(Boolean);
    p.partnerTargets = () => new Set(mates().map(r => r.pilot.target).filter(Boolean));
    p.waitPose = () => { const s = p.shotSpot(p.hive.upSide, p.partnerSpots()); return s || robot.pos; };
    this.script = (SCRIPTS[id] || SCRIPTS['nothing'])(p); this.cmd = p.cmd; this.done = false;
  }
  get goal() { return this.done ? 'Done' : 'AUTO: ' + (this.pilot.goal || 'run'); }
  update(dt) {
    const p = this.pilot; p.t += dt; p.begin(dt);
    if (!this.done && this.script.next().done) { this.done = true; p.begin(0); }
    p.purge(); p.clearArm();
    return this.cmd;
  }
}
/** A choice from somewhere else, checked: whatever is not on the list means DRIVE. */
export const knownAuto = id => AUTOS.some(a => a.id === id) ? id : DRIVE;
/** null for DRIVE: there is nothing to run. */
export const makeAuto = (id, sim, robot, opts) => id === DRIVE ? null : new AutoRoutine(id, sim, robot, opts);
