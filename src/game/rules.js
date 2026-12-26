// Automatic referee for BIOBUZZ (manual TU14, Section 11). It only calls what a simulation can judge from positions and contacts.
// Rules it cannot judge fairly (G405 intent, G411 hoarding, G412-G416, human conduct) are left alone; see docs/GAME.md.
import { POINTS } from '../shared/constants.js';
import { HELD } from '../sim/robot/intake.js';
import { ballR, isNectar, nectarAlliance, other, sideOf, parts, partsGap, polyGap, contactNormal, toLocal, extents, rectPoly, dist2, within, fieldHalf } from './geom.js';

const NOBODY = new Map();         // stays empty
const FT2 = 0.6096;             // 2 ft
const FAR = { d: 9 };
const TOUCH = 0.003;            // gap between robot parts that still counts as contact (solver slop)
const SIDES = ['red', 'blue'];
const PERIOD = 6;               // referee looks every 6 steps (40 Hz)

export class PinCounter {
  /** One directed PIN (pinner -> pinned), counted exactly as G421 describes. */
  constructor(pinner, pinned) {
    Object.assign(this, { pinner, pinned, count: 0, apart: 0, moved: 0, fouls: 0, over: false });
    this.from = [pinner, pinned].map(r => ({ x: r.pos.x, z: r.pos.z }));
  }
  /** gap = distance between the robots, pinnerIsPinned = criterion C. Returns the number of MAJOR FOULS due now. */
  update(dt, gap, pinnerIsPinned) {
    const apart = gap >= FT2;
    const moved = [this.pinner, this.pinned].some((r, i) => dist2(r.pos.x, r.pos.z, this.from[i].x, this.from[i].z) >= FT2);
    this.apart = apart ? this.apart + dt : 0;
    this.moved = moved ? this.moved + dt : 0;
    if (this.apart > 3 || this.moved > 3 || pinnerIsPinned) { this.over = true; return 0; }
    if (!apart && !moved) this.count += dt;       // otherwise the count is paused
    const due = this.count > 3 ? Math.floor((this.count - 1e-9) / 3) : 0;   // >3 s: 1, >6 s: 2, ...
    const now = due - this.fouls; this.fouls = Math.max(due, this.fouls);
    return Math.max(0, now);
  }
}

/** Whole seconds a PIN has lasted -> seconds left until the next MAJOR; 0 = one is called right now. */
export const pinLeft = count => (3 - count % 3) % 3;

export class Rules {
  constructor(match) { this.match = match; this.sim = match.sim; this.half = fieldHalf(this.sim); this.reset(); }
  reset() {
    this.pins = []; this.trying = new Map(); this.squeeze = new Map();
    this.warned = new Set(); this.once = new Set(); this.tally = new Map(); this.cards = {};
    this.over = new Map(); this.heldPrev = new Map(); this.spill = { red: new Map(), blue: new Map() };
    this.flowerPrev = new Map(); this.contactPrev = new Map(); this.lastHit = new Map(); this.speedPrev = new Map();
    this.framePrev = new Map(); this.tick = 0; this.down = new Set(); this.lean = new Map(); this.onTop = new Map(); this.gripTold = new Set(); this.wasTipping = {}; this.red = new Set(); this.charged = new Set();
  }
  get active() { return this.match.foulsEnabled; }

  // ---- issuing -------------------------------------------------------------------------------------------------------
  /** Score and announce a penalty. level: 'MINOR' | 'MAJOR'. */
  call(rule, { robot, alliance = robot?.alliance, level, text, card }) {
    if (!this.active) return;
    this.match.scoring.foul(alliance, POINTS[level]);
    this.match.note('foul', { rule, alliance, robot: robot?.index, level, text, points: POINTS[level], to: other(alliance) });
    if (card) this.card(rule, robot, text, card === 'red' ? 'red' : 'yellow');
  }
  warn(rule, robot, text) {
    if (!this.active) return;
    this.warned.add(rule + robot.index);
    this.match.note('warning', { rule, alliance: robot.alliance, robot: robot.index, text });
  }
  card(rule, robot, text, color = 'yellow') {
    if (!this.active || !robot) return;
    const c = this.cards[robot.index] = (this.cards[robot.index] || 0) + 1;
    if (c > 1) color = 'red';                                                    // a second YELLOW is a RED (10.6.1)
    if (color === 'red') { this.red.add(robot.index); this.cards[robot.index] = Math.max(2, c); }        // cards: 1 = yellow, 2+ = red
    this.match.note('card', { rule, alliance: robot.alliance, robot: robot.index, color, text });
  }
  /** VERBAL WARNING first; the STRATEGIC penalty (MAJOR + YELLOW, or YELLOW only) at most once per MATCH for that robot. */
  escalate(rule, robot, text, strategic, { points = true } = {}) {
    const id = rule + robot.index;
    if (!strategic || !this.warned.has(id) && strategic !== 'now') { if (!this.warned.has(id)) this.warn(rule, robot, text); return; }
    if (this.once.has(id)) return;
    this.once.add(id);
    if (points) this.call(rule, { robot, level: 'MAJOR', text, card: true }); else this.card(rule, robot, text);
  }
  bump(key) { const n = (this.tally.get(key) || 0) + 1; this.tally.set(key, n); return n; }

  // ---- observation ---------------------------------------------------------------------------------------------------
  update(dt) {
    if (!this.active || !['auto', 'teleop', 'practice'].includes(this.match.phase)) return;
    this.watchSpill(); this.watchCaptures();
    if (this.tick++ % PERIOD) return;
    const h = dt * PERIOD;
    this.watchControl(h); this.watchFlowers(); this.watchFrame(); this.watchContacts(h);
  }

  /** Remember what a tipping HIVE pours out until each ball has met the TILE (G409). */
  watchSpill() {
    for (const a of SIDES) {
      const hive = this.sim.field.hives[a], s = this.spill[a];
      if (hive.state === 'tipping' && !this.wasTipping[a]) for (const b of hive.contents()) s.set(b, true);
      this.wasTipping[a] = hive.state === 'tipping';
      if (s.size) for (const b of s.keys()) if (b.state === 'free' && this.metSomething(b)) s.delete(b);
    }
  }
  /** Has a spilled ball touched the TILE, a wall, or (once outside the CELL) another ball? */
  metSomething(b) {
    const R = ballR(b), H = this.half - R - 0.003; if (b.pos.y - R < 0.008 || (b.pos.y < 0.33 && Math.max(Math.abs(b.pos.x), Math.abs(b.pos.z)) > H)) return true;
    const { hives } = this.sim.field; if (hives.red.inCell?.(b.pos, 1) || hives.red.inCell?.(b.pos, -1) || hives.blue.inCell?.(b.pos, 1) || hives.blue.inCell?.(b.pos, -1)) return false;
    return this.sim.balls.list.some(o => o !== b && o.state === 'free' && Math.abs(o.pos.x - b.pos.x) < 0.1 && Math.hypot(o.pos.x - b.pos.x, o.pos.y - b.pos.y, o.pos.z - b.pos.z) < R + ballR(o) + 0.003);
  }
  watchCaptures() {
    for (const r of this.sim.robots) {
      const was = this.heldPrev.get(r); if (was && was.size === r.held.length) { let same = true; for (let i = 0; same && i < r.held.length; i++) same = was.has(r.held[i]); if (same) continue; }
      const prev = was || new Set(), now = new Set(r.held);
      for (const b of now) if (!prev.has(b)) this.captured(r, b);
      this.heldPrev.set(r, now);
    }
  }
  captured(r, b) {
    const { match } = this;
    if (match.phase === 'auto' && b.pos.x * sideOf(r.alliance) < -ballR(b) && !this.once.has('G402' + r.index)) {
      this.once.add('G402' + r.index);
      this.call('G402', { robot: r, level: 'MAJOR', text: 'took a SCORING ELEMENT from the opposing side during AUTO' });
    }
    const owner = nectarAlliance(b);
    if (owner && owner !== r.alliance && !this.gripTold.delete(b)) // already called while the intake had hold of it
      this.escalate('G408', r, "controlled the opponents' NECTAR", this.bump('G408' + r.index) > 1, { points: false });
    for (const a of ['red', 'blue']) if (this.spill[a].has(b)) {
      this.spill[a].delete(b);
      const n = this.bump('G409' + r.index);
      this.escalate('G409', r, 'caught an element from a TIP before it met the TILE', n > 4, { points: false });
    }
  }
  /** Elements in CONTROL: carried inside, gripped by the running intake, plus lying still on top for a second (a bouncing ball is not CONTROL, nor is one that is only pushed along). */
  controlled(r, h) {
    const e = extents(r.spec), top = (r.spec.dims?.h ?? 0.4) + 0.06, on = this.onTop.get(r) || NOBODY, G = r.path?.gripped; let now = NOBODY; // a new list only when a ball lies up there
    let n = r.held.length; if (G?.size) for (const t of G.values()) if (t > HELD) n++;
    for (const b of this.sim.balls.list) {
      if (b.state !== 'free' || b.pos.y - ballR(b) < 0.05) continue; const x = b.pos.x - r.pos.x, z = b.pos.z - r.pos.z; if (x > 1 || x < -1 || z > 1 || z < -1 || dist2(b.pos.x, b.pos.z, r.pos.x, r.pos.z) > e.radius) continue;
      const l = toLocal(r, b.pos); if (l.y > top || l.x < e.x0 || l.x > e.x1 || l.z < e.z0 || l.z > e.z1) continue;
      const v = b.body?.linvel?.() || { x: 0, y: 0, z: 0 };
      if (Math.hypot(v.x - r.vel.x, v.y, v.z - r.vel.z) > 0.3) continue;
      const t = (on.get(b) || 0) + h; if (now === NOBODY) now = new Map(); now.set(b, t); if (t > 1) n++;
    }
    this.onTop.set(r, now); return n;
  }
  watchControl(h) {
    for (const r of this.sim.robots) {
      if (r.path?.gripped?.size) for (const [b, t] of r.path.gripped) if (t > 0.5 && !this.gripTold.has(b)) { const w = nectarAlliance(b); if (w && w !== r.alliance) { this.gripTold.add(b); this.escalate('G408', r, "controlled the opponents' NECTAR", this.bump('G408' + r.index) > 1, { points: false }); } }
      if (this.gripTold.size) for (const b of this.gripTold) if (b.state === 'free' && !this.sim.robots.some(q => q.path?.gripped?.has(b))) this.gripTold.delete(b);
      const n = r.control = this.controlled(r, h), o = this.over.get(r) || (n > 4 ? { t: 0, max: 0, told: false, long: false } : null);
      if (n > 4) {
        o.t += h; o.max = Math.max(o.max, n);
        if (o.t > 0.5 && !o.told) {                                  // REPEATED instances are STRATEGIC, however short (G407 box, 10.6)
          o.told = true; this.escalate('G407', r, `controlled ${n} SCORING ELEMENTS (limit 4)`, this.bump('G407' + r.index) > 1);
        }
        if (o.t > 3 && !o.long) { o.long = true; if (o.max >= 6) this.escalate('G407', r, `kept ${o.max} SCORING ELEMENTS (limit 4)`, 'now'); }
        this.over.set(r, o);
      } else if (o?.t) this.over.set(r, { t: 0, max: 0, told: false, long: false });
    }
  }
  watchFlowers() {
    const { match } = this;
    for (const f of this.sim.field.flowers) {
      const up = f.scoringBalls(), was = this.flowerPrev.get(f); if (!was?.size && !up.some(isNectar)) { if (!was) this.flowerPrev.set(f, new Set()); continue; }
      const now = new Set(up.filter(isNectar)), prev = was || new Set();
      if (match.phase !== 'practice' && !match.flowersOpen) for (const b of now) if (!prev.has(b) && !this.charged.has(b)) {          // per NECTAR, not per bounce
        this.charged.add(b); const by = this.sim.robots[b.launchedBy ?? b.lastTouched ?? -1];
        this.call('G410', { robot: by, alliance: by?.alliance || nectarAlliance(b), level: 'MAJOR', text: 'NECTAR in a FLOWER with more than 60 s left' });
      }
      for (const b of prev) if (!now.has(b) && b.state === 'held' && this.sim.robots[b.holder])
        this.escalate('G418', this.sim.robots[b.holder], 'removed NECTAR from a FLOWER', this.bump('G418' + b.holder) > 1);
      this.flowerPrev.set(f, now);
    }
  }

  // ---- robot to robot ------------------------------------------------------------------------------------------------
  /** Unit normals (pointing into the robot) of everything else it touches: walls, HIVE frame, FLOWERS, third robots. */
  supports(r, P, except) {
    const n = [], H = this.half - TOUCH, low = P.filter(p => p.y0 < 0.29).flat();
    if (low.some(p => p.x > H)) n.push([-1, 0]); if (low.some(p => p.x < -H)) n.push([1, 0]);
    if (low.some(p => p.z > H)) n.push([0, -1]); if (low.some(p => p.z < -H)) n.push([0, 1]);
    const add = other => { for (const p of P) if (polyGap(p, other).d < TOUCH) { n.push(contactNormal(other, p)); return; } };
    for (const rail of this.match.frameRails) if (rectDist(r.pos, rail) < extents(r.spec).radius) add(rectPoly(rail));
    for (const f of this.sim.field.flowers) if (dist2(r.pos.x, r.pos.z, f.pos.x, f.pos.z) < extents(r.spec).radius + 0.1) { const s = 0.06; add(rectPoly({ minX: f.pos.x - s, maxX: f.pos.x + s, minZ: f.pos.z - s, maxZ: f.pos.z + s })); }
    for (const o of this.sim.robots) if (o !== r && o !== except && dist2(o.pos.x, o.pos.z, r.pos.x, r.pos.z) < extents(o.spec).radius + extents(r.spec).radius) { const g = partsGap(P, parts(o)); if (g.d < TOUCH) n.push(contactNormal(g.B, g.A)); }
    return n;
  }
  watchContacts(h) {
    const { robots } = this.sim, polys = [], poly = i => polys[i] ||= parts(robots[i]); // most of the time nobody is near anybody
    for (const r of robots) {
      const c = r.cmd || {}, wants = r.enabled && Math.hypot(c.fwd || 0, c.strafe || 0) > 0.15;
      this.trying.set(r, wants ? 0.4 : Math.max(0, (this.trying.get(r) || 0) - h));
    }
    const speed = r => Math.hypot(r.vel.x, r.vel.z), pinnedBy = [];
    for (let i = 0; i < robots.length; i++) for (let j = i + 1; j < robots.length; j++) {
      const A = robots[i], B = robots[j]; if (A.alliance === B.alliance) continue;
      const near = within(A.pos.x, A.pos.z, B.pos.x, B.pos.z, extents(A.spec).radius + extents(B.spec).radius + 0.7);
      const g = near ? partsGap(poly(i), poly(j)) : FAR, touch = g.d < TOUCH, key = i * 16 + j;
      if (touch) {
        this.lastHit.set(A, { by: B, t: this.sim.time }); this.lastHit.set(B, { by: A, t: this.sim.time });
        if (!this.contactPrev.get(key)) this.impact(A, B);
        if (this.match.phase === 'auto') this.autoContact(A, B, poly(i).flat(), poly(j).flat());
        const n = contactNormal(g.A, g.B);
        for (const [p, q, push, P] of [[A, B, n, poly(j)], [B, A, [-n[0], -n[1]], poly(i)]]) {
          // q cannot get away: it is slow, wants to move, and something on its far side holds it against the push.
          if (speed(q) > 0.25 || !this.trying.get(q)) continue;
          if (this.supports(q, P, p).some(s => s[0] * push[0] + s[1] * push[1] < -0.5)) pinnedBy.push([p, q]);
        }
      }
      this.contactPrev.set(key, touch);
      for (const pin of this.pins) if ((pin.pinner === A && pin.pinned === B) || (pin.pinner === B && pin.pinned === A)) pin.gap = g.d;
    }
    this.countPins(h, pinnedBy); this.watchTipping(h);
    for (const r of robots) { const v = this.speedPrev.get(r); if (v) { v.x = r.vel.x; v.z = r.vel.z; } else this.speedPrev.set(r, { x: r.vel.x, z: r.vel.z }); }
  }
  countPins(h, pinnedBy) {
    // How long each robot has been squeezed by each opponent; a gap under 0.1 s (bouncing contact) does not restart it.
    for (const [p, q] of pinnedBy) { const k = p.index + '>' + q.index, s = this.squeeze.get(k) || { p, q, t: 0 }; s.t += h; s.miss = 0; s.seen = true; this.squeeze.set(k, s); }
    if (!this.squeeze.size && !this.pins.length) return;
    for (const [k, s] of this.squeeze) { if (!s.seen && (s.miss = (s.miss || 0) + h) > 0.1) this.squeeze.delete(k); s.seen = false; }
    const held = (p, q) => (this.squeeze.get(p.index + '>' + q.index)?.t || 0) > 0.3;
    for (const s of this.squeeze.values()) {
      if (s.t <= 0.3 || held(s.q, s.p) || this.pins.some(x => x.pinner === s.p && x.pinned === s.q)) continue;     // both squeezed: nobody is the pinner
      const pin = new PinCounter(s.p, s.q); pin.count = s.t; pin.gap = 0; this.pins.push(pin);
    }
    for (const pin of this.pins) {
      const before = Math.floor(pin.count);
      const due = pin.update(h, pin.gap ?? 9, this.sim.robots.some(o => o.alliance === pin.pinned.alliance && held(o, pin.pinner)));
      if (Math.floor(pin.count) > before && !pin.over) this.sim.emit('pin', { pinner: pin.pinner.index, pinned: pin.pinned.index, count: Math.floor(pin.count) });
      for (let i = 0; i < due; i++) this.call('G421', { robot: pin.pinner, level: 'MAJOR', text: `pinned an opponent for more than ${3 * (pin.fouls - due + i + 1)} s` });
    }
    for (const p of this.pins) if (p.over) this.squeeze.delete(p.pinner.index + '>' + p.pinned.index);     // its seconds are paid: a new PIN starts from nothing
    this.pins = this.pins.filter(p => !p.over);
  }
  /** The robot that reaches further over the centre line is the one hitting the other on its own side. */
  autoContact(A, B, PA, PB) {
    const over = (r, P) => Math.max(...P.map(c => -c.x * sideOf(r.alliance))), a = over(A, PA), b = over(B, PB);
    if (Math.max(a, b) < 0.05 || Math.abs(a - b) < 0.05) return;                 // meeting on the line: nobody's side
    const off = a > b ? A : B, id = 'G402' + off.index;
    if (this.once.has(id)) return;
    this.once.add(id); this.call('G402', { robot: off, level: 'MAJOR', text: 'hit an opponent on its own side during AUTO' });
  }
  /** Hard hits are noted, never penalised: G419 needs damage or impairment, and the sim has no damage model. */
  impact(A, B) {
    const a = this.speedPrev.get(A) || A.vel, b = this.speedPrev.get(B) || B.vel, d = unit(B.pos.x - A.pos.x, B.pos.z - A.pos.z);
    const va = a.x * d[0] + a.z * d[1], vb = -(b.x * d[0] + b.z * d[1]), r = va > vb ? A : B;
    if (va + vb > 1.9 && Math.max(va, vb) > 1.5 && this.bump('hit' + r.index) === 3) this.match.note('info', { alliance: r.alliance, robot: r.index, text: 'three hard hits on opponents (G419 would apply if anything broke)' });
  }
  watchTipping(h) {
    for (const r of this.sim.robots) {
      const q = r.quat; if (!q) continue;
      const up = 1 - 2 * (q.x * q.x + q.z * q.z), hit = this.lastHit.get(r), recent = hit && this.sim.time - hit.t < 1 ? hit.by : null;
      if (up < 0.9 && recent && this.sim.time - hit.t < 0.05) this.lean.set(r, (this.lean.get(r) || 0) + h); else if (up > 0.95) this.lean.set(r, 0);
      if (up < 0.5 && !this.down.has(r)) {
        this.down.add(r); this.match.note('info', { alliance: r.alliance, robot: r.index, text: 'robot tipped over' });
        if (recent) {
          // lying on its side the opponent cannot drive: STRATEGIC is MAJOR + RED, per instance
          if ((this.lean.get(r) || 0) > 0.7 || this.bump('G420' + recent.index) > 1) this.call('G420', { robot: recent, level: 'MAJOR', text: 'tipped an opponent over', card: 'red' });
          else this.warn('G420', recent, 'tipped an opponent over');
        }
      } else if (up > 0.8) this.down.delete(r);
    }
  }

  // ---- HIVE meddling (G417) ------------------------------------------------------------------------------------------
  watchFrame() {
    for (const r of this.sim.robots) {
      let hit = null; const rad = extents(r.spec).radius;
      for (const rail of this.match.frameRails) if (!hit && rectDist(r.pos, rail) < rad) { const R = rectPoly(rail); for (const P of parts(r)) if (clear(P, rail) || polyGap(P, R).d >= 0.012) continue; else { hit = contactNormal(P, R); break; } }
      if (hit && !this.framePrev.get(r)) {
        const v = this.speedPrev.get(r) || r.vel;
        if (v.x * hit[0] + v.z * hit[1] > 1.3) this.escalate('G417', r, 'rammed the HIVE frame', this.warned.has('G417' + r.index));    // REPEATED after a warning
      }
      this.framePrev.set(r, !!hit);
    }
  }
  /** A launch that misses its own HIVE and heads for the opponents' HIVE while that is tipping, or for the outside of its lower CELL.
   *  LAUNCHING into an upward-facing CELL is allowed for any HIVE. */
  onShot(e) {
    const r = this.sim.robots[e.robot ?? e.index ?? -1], b = e.ballObj || this.sim.balls.list.find(x => x.id === (e.ball?.id ?? e.ball));
    if (!this.active || !r || !b || b.state !== 'free') return;
    const v = b.body?.linvel ? b.body.linvel() : e.vel; if (!v) return;
    const sp = Math.hypot(v.x, v.z); if (sp < 1) return;
    const miss = c => { const t = ((c.x - b.pos.x) * v.x + (c.z - b.pos.z) * v.z) / (sp * sp);
      return t < 0 ? 9 : Math.hypot(b.pos.x + v.x * t - c.x, b.pos.z + v.z * t - c.z, Math.max(0, Math.abs(b.pos.y + v.y * t - 4.905 * t * t - c.y) - 0.15)); };
    const own = this.sim.field.hives[r.alliance], opp = this.sim.field.hives[other(r.alliance)], at = (h, side) => h.opening(side).center;
    if (miss(at(own, own.upSide)) < 0.55 || (opp.state !== 'tipping' && miss(at(opp, opp.upSide)) < 0.35)) return;
    const target = opp.state === 'tipping' ? Math.min(miss(at(opp, 1)), miss(at(opp, -1))) : miss(at(opp, -opp.upSide));
    if (target < 0.3) this.escalate('G417', r, opp.state === 'tipping' ? "launched at the opponents' HIVE while it was tipping" : "launched at the outside of the opponents' HIVE", this.bump('G417s' + r.index) >= 3);
  }
}
/** The part's circle is more than 2 cm from the rail: no need to measure */
const clear = (P, z) => { const m = P.r + 0.02; return P.cx - m > z.maxX || P.cx + m < z.minX || P.cz - m > z.maxZ || P.cz + m < z.minZ; };
const rectDist = (p, z) => Math.hypot(Math.max(z.minX - p.x, 0, p.x - z.maxX), Math.max(z.minZ - p.z, 0, p.z - z.maxZ));
const unit = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
