// Human players: hand-entry of own NECTAR into the LOADING ZONE (G425-G427), and NECTAR that left the FIELD coming back to its DRIVE TEAM (10.8.2).
import { nectarKind, ballR, sideOf, footprint, rectPoly, overlaps, fieldHalf, dist2, isNectar, nectarAlliance, toLocal, extents } from './geom.js';
import { BALL } from '../shared/constants.js';

const REACH = 1.3, REACH_SPREAD = 0.6;  // s to pick a NECTAR up, lean over and set it down (estimate)
const RETURN_NECTAR = 4.0;               // s until NECTAR that left the FIELD is back with its DRIVE TEAM (estimate)
const DROP_H = 0.10;                     // m from hand to tile (estimate: placed, not thrown)

class HumanPlayer {
  constructor(crew, alliance) {
    Object.assign(this, { crew, alliance, nectarLeft: 5, allowance: 0, returned: 0, queue: 0, timer: REACH, entered: 0, auto: true, waiting: '', by: null });
  }
  get canEnter() {
    const m = this.crew.match;
    if (this.returned > 0) return true;                       // left the FIELD: may go back at any time (G426 box)
    if (this.nectarLeft <= 0) return false;
    return m.phase === 'practice' || m.flowersOpen || this.allowance > 0;
  }
  /** Ask for one NECTAR. force = enter it even though G426 does not allow it yet (costs a foul). */
  request(force = false) {
    if (!this.canEnter && !(force && this.nectarLeft > 0)) return false;
    const m = this.crew.match, all = force || m.phase === 'practice' || m.flowersOpen;      // before 60 s: only as many as TIPS have earned (G426)
    if (this.queue >= Math.min(this.nectarLeft, all ? Infinity : this.allowance) + this.returned) return false;
    this.queue++; return true;
  }
  /** Why request() says no: 'none' (all of them are in or on their way), 'asked' (what is allowed is on its way), 'early' (G426), or '' */
  get refusal() {
    const m = this.crew.match, all = m.phase === 'practice' || m.flowersOpen, n = this.nectarLeft + this.returned;
    if (this.canEnter && this.queue < Math.min(this.nectarLeft, all ? Infinity : this.allowance) + this.returned) return '';
    return !n ? 'none' : this.queue ? 'asked' : 'early';
  }
  update(dt) {
    const { match } = this.crew, live = ['auto', 'teleop', 'practice', 'transition'].includes(match.phase);
    if (!live) { this.queue = 0; return; }
    // Default behaviour: during TELEOP hand in whatever is allowed straight away (it is TIP weight, then FLOWER ammunition).
    if (this.auto && match.phase === 'teleop' && this.queue === 0 && this.canEnter) this.request();
    if (!this.queue) { this.timer = this.reach(); this.waiting = ''; return; }
    this.timer -= dt;
    if (this.timer > 0) return;
    const spot = this.spot();
    if (!spot) { this.waiting = this.by === 'balls' ? 'balls in the LOADING ZONE' : 'robot in the LOADING ZONE'; this.timer = 0.15; return; }
    this.waiting = ''; this.place(spot); this.queue--; this.timer = this.reach();
  }
  reach() { return REACH + REACH_SPREAD * this.crew.sim.rng(); }
  /** A free place inside the LOADING ZONE (G427.C: any of its TILE), clear of robots (now and for the next moment) and of other balls: by the wall first, then further in. null: this.by = the robot in the way, or 'balls'. */
  spot() {
    const { sim } = this.crew, z = sim.field.zones.loading[this.alliance], r = BALL[nectarKind(this.alliance)].r;
    const sx = sideOf(this.alliance), x0 = this.crew.half - r - 0.035, inner = Math.min(Math.abs(z.minX), Math.abs(z.maxX)) + r; this.by = 'balls';
    const n = 5, c = (z.minZ + z.maxZ) / 2, span = (z.maxZ - z.minZ) - 2 * (r + 0.03);
    for (let d = x0; d > inner; d -= 2 * r + 0.006) for (const k of [0, 1, -1, 2, -2]) {
      const p = { x: sx * d, z: c + k * span / (n - 1) };
      const box = rectPoly({ minX: p.x - r - 0.03, maxX: p.x + r + 0.03, minZ: p.z - r - 0.03, maxZ: p.z + r + 0.03 });
      const robotHere = sim.robots.find(o => overlaps(footprint(o), box) || overlaps(footprint(o, o.pos.x + o.vel.x * 0.25, o.pos.z + o.vel.z * 0.25), box));
      if (robotHere) { this.by = robotHere.index; continue; }
      if (sim.balls.list.some(b => b.state === 'free' && dist2(b.pos.x, b.pos.z, p.x, p.z) < r + ballR(b) + 0.004)) continue;
      return p;
    }
    return null;
  }
  place(p) {
    const { sim, match } = this.crew, kind = nectarKind(this.alliance), r = BALL[kind].r;
    let legal = true;
    if (!this.returned) {
      legal = match.phase === 'practice' || match.flowersOpen || this.allowance > 0;
      this.nectarLeft--; if (this.allowance > 0) this.allowance--;
    }
    const pos = { x: p.x, y: r + DROP_H, z: p.z }, vel = { x: -sideOf(this.alliance) * 0.12, y: -0.2, z: 0 };
    const back = this.returned > 0 && this.crew.outside.find(o => o.kind === kind && o.t <= 0);
    if (back) { this.crew.outside.splice(this.crew.outside.indexOf(back), 1); this.returned--; }
    const parked = back?.ball || sim.balls.list.find(b => b.state === 'staged' && b.kind === kind);
    const ball = parked && sim.balls.reintroduce ? sim.balls.reintroduce(parked, pos, vel) : sim.balls.spawn(kind, pos, vel);
    this.entered++;
    this.crew.falling.push({ ball, alliance: this.alliance, t: 0 });
    sim.emit('humanNectar', { alliance: this.alliance, ball: ball?.id, left: this.nectarLeft });
    if (!legal) match.rules.call('G426', { alliance: this.alliance, level: 'MINOR', text: 'NECTAR entered before a TIP earned it or 60 s were left' });
  }
}

export class HumanCrew {
  constructor(match) {
    this.match = match; this.sim = match.sim; this.half = fieldHalf(this.sim); this.reset();
  }
  reset() {
    const useful = a => this.sim.robots.some(r => r.alliance === a && usesNectar(r));
    this.red = new HumanPlayer(this, 'red'); this.blue = new HumanPlayer(this, 'blue');
    this.red.auto = useful('red'); this.blue.auto = useful('blue');        // nobody on the ALLIANCE can handle NECTAR: it would only be in the way
    this.falling = []; this.outside = [];
  }
  onTip(alliance) { const h = this[alliance]; if (h.allowance < h.nectarLeft) h.allowance++; }
  update(dt) {
    this.red.update(dt); this.blue.update(dt);
    // G427.C: the NECTAR must meet the TILE before a robot does.
    if (this.falling.length) this.falling = this.falling.filter(f => {
      f.t += dt; const b = f.ball; if (!b || b.state === 'out') return false;
      if (b.state === 'free' && b.pos.y - ballR(b) < 0.006) return false;
      const hit = b.state === 'held' ? this.sim.robots[b.holder] : this.sim.robots.find(o => {
        const l = toLocal(o, b.pos), e = extents(o.spec), g = ballR(b);
        return b.pos.y < (o.spec.dims?.h ?? 0.4) + g && l.x > e.x0 - g && l.x < e.x1 + g && l.z > e.z0 - g && l.z < e.z1 + g;
      });
      if (hit) {
        // An opponent driving through the drop is not the human player's fault (G204 example B).
        if (hit.alliance === f.alliance) this.match.rules.call('G427', { alliance: f.alliance, level: 'MINOR', text: 'entered NECTAR met a robot before the TILE' });
        return false;
      }
      return f.t < 2;
    });
  }
  /** NECTAR that left the FIELD goes back to its own ALLIANCE for re-entry (10.8.2). POLLEN is put back by FIELD STAFF in balls.js. */
  collectOutside(dt) {
    for (const b of this.sim.balls.list)
      if (b.state === 'out' && isNectar(b) && !this.outside.some(o => o.ball === b)) this.outside.push({ ball: b, kind: b.kind, t: RETURN_NECTAR });
    for (const o of this.outside) if (o.t > 0 && (o.t -= dt) <= 0) this[nectarAlliance(o)].returned++;
  }
}
/** Can this robot do anything with NECTAR: launch it or place it on a FLOWER? */
export const usesNectar = r => !!r.shooter2 || !!r.spec.flower?.score || ((r.spec.intake?.accepts || []).includes('nectar') && (r.spec.shooter?.accepts || ['nectar']).includes('nectar'));
