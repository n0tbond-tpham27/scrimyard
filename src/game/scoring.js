// BIOBUZZ scoring, manual TU14 Table 10-2 / 10-3 and Section 10.5. Pure functions over sim state plus a small accumulator.
import { POINTS, RP } from '../shared/constants.js';
import { ballR, ballInZone, parts, rectPoly, overlaps, wallGap, nectarAlliance, dist2, other, fieldHalf, extents, HALF } from './geom.js';

const LEAVE_CLEAR = 0.004;   // m of daylight needed to call "no longer contacting the wall" (estimate)
const LEAVE_MOVED = 0.01;    // and it must have moved (guards against a start pose that is a few mm off the wall)

/** Points from one FLOWER. balls = elements in the scoring volume, bottom to top (10.5.2). */
export function flowerScore(balls) {
  const out = { red: { bottom: 0, owned: 0 }, blue: { bottom: 0, owned: 0 }, owner: null, bottom: null };
  const nectar = balls.map(nectarAlliance).filter(Boolean);
  if (!nectar.length) return out;                       // POLLEN alone belongs to nobody
  out.bottom = nectar[0]; out.owner = nectar[nectar.length - 1];
  out[out.bottom].bottom = POINTS.FLOWER_BOTTOM;
  out[out.owner].owned = balls.length * POINTS.FLOWER;
  return out;
}
export function gardenCount(balls, zone) { let n = 0; for (let i = 0; i < balls.length; i++) { const b = balls[i]; if (b.state !== 'out' && b.state !== 'staged' && ballInZone(b.pos, ballR(b), zone)) n++; } return n; }
export function isParked(robot, zone) {
  const { x, z } = robot.pos, m = extents(robot.spec).radius + 0.001; if (x - m > zone.maxX || x + m < zone.minX || z - m > zone.maxZ || z + m < zone.minZ) return false;   // not even its corners get there
  const Z = rectPoly(zone); return parts(robot).some(P => overlaps(P, Z));
}
export function hasLeft(robot, half = HALF) {
  const s = robot.startPose;
  if (s && dist2(s.x, s.z, robot.pos.x, robot.pos.z) < LEAVE_MOVED) return false;
  return wallGap(robot, half) > LEAVE_CLEAR;
}

export class Scoring {
  constructor(sim) {
    this.sim = sim;
    this.half = fieldHalf(sim);
    this.reset();
  }
  reset() {
    const blank = () => ({ auto: { leave: 0, park: 0, tip: 0 }, tele: { tip: 0, cell: 0, flowerBottom: 0, flower: 0, garden: 0, park: 0 },
      tips: 0, tipsAuto: 0, foulsFor: 0, fouls: 0, total: 0, rp: { swarm: false, p1: false, p2: false, win: 0, total: 0 } });
    this.score = { red: blank(), blue: blank() };
    this.flowers = [];
  }
  /** A completed TIP belongs to the HIVE's ALLIANCE, whoever launched the elements. auto = completed before TELEOP began. */
  tip(alliance, auto) {
    const s = this.score[alliance];
    s.tips++; if (auto) s.tipsAuto++;
    (auto ? s.auto : s.tele).tip += POINTS.TIP;
  }
  foul(offender, points) { this.score[other(offender)].foulsFor += points; this.score[offender].fouls++; }
  /** LEAVE and AUTO PARK, assessed at the end of AUTO (live preview during AUTO). */
  assessAuto() {
    for (const a of ['red', 'blue']) {
      const team = this.sim.robots.filter(r => r.alliance === a);
      this.score[a].auto.leave = POINTS.LEAVE * team.filter(r => hasLeft(r, this.half)).length;
      this.score[a].auto.park = POINTS.PARK * team.filter(r => isParked(r, this.sim.field.zones.loading[a])).length;
    }
  }
  assessPark() {
    for (const a of ['red', 'blue'])
      this.score[a].tele.park = POINTS.PARK * this.sim.robots.filter(r => r.alliance === a && isParked(r, this.sim.field.zones.loading[a])).length;
  }
  /** CELL, FLOWER and GARDEN. Live during TELEOP, final once everything is at rest. */
  assessElements() {
    const { field, balls } = this.sim;
    for (const a of ['red', 'blue']) {
      const t = this.score[a].tele, h = field.hives[a];
      t.cell = h.state === 'tipping' ? 0 : POINTS.CELL * h.contents().length;
      t.garden = POINTS.GARDEN * gardenCount(balls.list, field.zones.garden[a]);
      t.flower = 0; t.flowerBottom = 0;
    }
    this.flowers = field.flowers.map(f => {
      const s = flowerScore(f.scoringBalls());
      for (const a of ['red', 'blue']) { this.score[a].tele.flower += s[a].owned; this.score[a].tele.flowerBottom += s[a].bottom; }
      return { id: f.id, owner: s.owner, bottom: s.bottom };
    });
  }
  total() {
    for (const s of Object.values(this.score)) {
      s.total = s.auto.leave + s.auto.park + s.auto.tip + s.foulsFor + Object.values(s.tele).reduce((x, y) => x + y, 0);
      s.rp.swarm = s.auto.leave + s.auto.park + s.tele.park >= RP.SWARM;
      s.rp.p1 = s.tips >= RP.POLLINATOR1; s.rp.p2 = s.tips >= RP.POLLINATOR2;
    }
    return this.score;
  }
  finish() {
    this.total();
    const { red, blue } = this.score;
    red.rp.win = red.total > blue.total ? RP.WIN : red.total === blue.total ? RP.TIE : 0;
    blue.rp.win = blue.total > red.total ? RP.WIN : red.total === blue.total ? RP.TIE : 0;
    for (const s of [red, blue]) s.rp.total = s.rp.win + s.rp.swarm + s.rp.p1 + s.rp.p2;
    return this.score;
  }
}
