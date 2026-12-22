// Watches a running sim through its public state and events and turns one match, drill or practice run into plain facts.
// Every goal, class and record in src/progress is judged from these facts and from nothing else. Headless.
import { isParked, hasLeft } from '../game/scoring.js';
import { nectarAlliance } from '../game/geom.js';
import { compactScore, other } from '../modes/summary.js';

const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const CLOSE = 0.72;          // m between robot centres that counts as "a defender on you" (two 18 in robots touching are 0.46-0.65 m apart)
const OUTRUN = 4;                   // s after a defender was on you in which a made shot still counts as beating them

export class Observer {
  constructor(sim, me = sim.robots[0], info = {}) {
    Object.assign(this, { sim, me, info, own: me.alliance, opp: other(me.alliance) });
    this.shots = []; this.byBall = new Map(); this.tips = []; this.pulls = 0; this.pulledFrom = new Set(); this.got = 0; this.dist = 0; this.top = 0; this.jams = 0; this.warn = 0; this.fouls = 0; this.pins = 0; this.nectarGot = 0; this.auto = {};
    this.closeAt = -99; this.close = 0; this.closeHeld = 0; this.inCol = new Map(); this.load = {}; this.parkSince = null; this.t = 0; this.slow = 0; this.live = 0;
  }
  // ---- while it runs ------------------------------------------------------------------------------------------------
  event(e) {
    const { me, own } = this, who = e.robot ?? e.index;
    if (e.type === 'shot' && who === me.index) {
      const h = this.sim.field.hives[own], dir = Math.atan2(-(h.pivot.z - me.pos.z), h.pivot.x - me.pos.x);   // yaw that would face the HIVE
      const s = { t: e.t, phase: this.sim.match.phase, clock: this.sim.match.clock, ball: e.ball, kind: e.kind, v: Math.hypot(me.vel.x, me.vel.z), off: Math.abs(wrap(me.yaw - dir)), d: near(me.pos, h.pivot), under: e.t - this.closeAt < OUTRUN, gotAt: this.lastGot ?? null, side: Math.sign(me.pos.z) || 1, in: false };
      s.pin = e.t - (this.pinAt ?? -99) < 6; this.shots.push(s); this.byBall.set(e.ball, s);
    } else if (e.type === 'intake' && who === me.index) { this.got++; this.lastGot = e.t; if (e.kind !== 'pollen') this.nectarGot++; }
    else if (e.type === 'jam' && who === me.index) this.jams++;
    else if (e.type === 'foul' && who === me.index) this.fouls++;
    else if (e.type === 'warning' && who === me.index) this.warn++;
    else if (e.type === 'pin' && e.pinned === me.index) { if (e.count === 1) this.pins++; this.pinAt = e.t; }
    else if (e.type === 'hiveTip') {
      const l = this.load[e.alliance] || { pollen: 0, nectar: 0, mine: 0, n: 0 };
      this.tips.push({ alliance: e.alliance, t: e.t, phase: this.sim.match.phase, clock: this.sim.match.clock, ...l }); this.load[e.alliance] = null;
    }
  }
  /** About 20 Hz or faster, with the seconds since the last call. */
  sample(dt) {
    const { sim, me, own } = this, m = sim.match, now = sim.time; this.t += dt; if (me.enabled) this.live += dt;
    const v = Math.hypot(me.vel.x, me.vel.z); if (me.enabled && v > 0.03) this.dist += v * dt; this.top = Math.max(this.top, v);
    // what was in each upward CELL when it began to tip
    for (const a of ['red', 'blue']) {
      const h = sim.field.hives[a]; if (h.state === 'stable') { this.load[a] = null; continue; }
      const c = h.contents(), l = this.load[a]; if (!l) { const mine = c.filter(b => b.launchedBy === me.index).length; this.load[a] = { pollen: c.filter(b => b.kind === 'pollen').length, nectar: c.filter(b => b.kind !== 'pollen').length, mine, n: c.length }; }
    }
    // makes: a ball you launched that sits in your upward CELL
    for (const b of sim.field.hives[own].contents()) if (b.launchedBy === me.index) { const s = this.byBall.get(b.id); if (s && !s.in) { s.in = true; s.inAt = now; } }
    // a defender on you
    const foe = m.phase !== 'auto' && me.enabled && sim.robots.some(r => r.alliance !== own && near(r.pos, me.pos) < CLOSE);
    if (foe) { this.closeAt = now; this.close += dt; if (me.held.length) this.closeHeld += dt; }
    if (this.at60 == null && m.phase === 'teleop' && m.clock <= 60) this.at60 = m.score[own].total - m.score[this.opp].total;
    // PARK: how early you were in for good
    const parked = isParked(me, sim.field.zones.loading[own]); this.parkSince = parked ? this.parkSince ?? { t: now, clock: m.clock, phase: m.phase } : null;
    if ((this.slow += dt) < 0.1) return; this.slow = 0;
    // POLLEN you pulled out of a FLOWER: it left the column while you were at the FLOWER
    for (const f of sim.field.flowers) {
      const was = this.inCol.get(f.id) || new Set(), is = new Set(f.column()); for (const b of was) if (!is.has(b) && b.kind === 'pollen' && near(me.pos, f.pos) < 0.55 && (b.state === 'free' || b.holder === me.index) && !sim.robots.some(r => r !== me && near(r.pos, f.pos) < near(me.pos, f.pos))) { this.pulls++; this.pulledFrom.add(f.id); }
      this.inCol.set(f.id, is);
    }
  }
  // ---- afterwards -----------------------------------------------------------------------------------------------------
  /** Plain JSON facts. extra: {kind, legal, drill, ...} is merged in. */
  facts(extra = {}) {
    const { sim, me, own, opp } = this, m = sim.match, S = this.shots, made = S.filter(s => s.in), at = s => s.t, R = v => v == null ? null : +v.toFixed(2);
    const vol = []; for (const s of S) { const g = vol.at(-1); if (g && s.t - g.end <= 3) { g.list.push(s); g.end = s.t; } else vol.push({ t: s.t, end: s.t, list: [s] }); }
    const bursts = []; for (const s of S) { const g = bursts.at(-1); if (g && s.t - g.at(-1).t <= 1.6 && g.length < 4) g.push(s); else bursts.push([s]); }      // one load leaving the robot
    const gaps = vol.slice(1).map((g, i) => g.t - vol[i].t).filter((_, i) => vol[i + 1].list[0].phase !== 'auto' && vol[i].list[0].phase !== 'auto');
    const score = compactScore(m.score[own]), foe = compactScore(m.score[opp]), matchEnd = m.phase === 'post', tele = S.filter(s => s.phase !== 'auto'), last = made.filter(s => s.phase === 'teleop' && s.clock <= 30).at(-1);
    const flowers = sim.field.flowers.map(f => { const c = f.scoringBalls(), n = c.filter(b => nectarAlliance(b)), top = n.at(-1); return { id: f.id, n: c.length, owner: top ? nectarAlliance(top) : null, bottom: n[0] ? nectarAlliance(n[0]) : null, capped: !!top && c.at(-1) === top, mine: !!top && top.lastTouched === me.index }; });
    const ownTips = this.tips.filter(t => t.alliance === own), parked = isParked(me, sim.field.zones.loading[own]), res = m.result;
    return {
      v: 1, kind: sim.mode === 'practice' ? 'practice' : 'match', robot: me.spec.id, variant: me.spec.variant || '', drive: me.spec.drive?.type, starter: me.spec.category === 'starter', foeTeams: sim.robots.filter(r => r.alliance !== own && r.spec.category !== 'starter').length, alliance: own, slot: me.slot, legal: true, done: matchEnd, duo: sim.robots.some(r => r !== me && r.alliance === own), foes: sim.robots.filter(r => r.alliance !== own).map(r => r.bot?.level || (r.controller === 'idle' ? 'idle' : 'player')), seconds: R(this.live),
      shots: S.length, makes: made.length, autoShots: S.length - tele.length, autoMakes: made.length - tele.filter(s => s.in).length, volley: Math.max(0, ...bursts.map(g => g.filter(s => s.in).length)), perfect: bursts.filter(g => g.length >= 4 && g.every(s => s.in)).length, streak: streak(S), far: R(Math.max(0, ...made.map(s => s.d))), quick: R(made.reduce((q, s) => s.gotAt == null ? q : Math.min(q, s.t - s.gotAt), 99)),
      moving: made.filter(s => s.v > 0.5).length, turned: made.filter(s => s.off > Math.PI / 2 && s.off < Math.PI * 0.92).length, back: made.filter(s => s.off >= Math.PI * 0.92).length, sides: new Set(made.map(s => s.side)).size, nectarMade: made.filter(s => s.kind !== 'pollen').length,
      volleys: vol.length, cycles: gaps.map(R), cycle: gaps.length ? R(Math.min(...gaps)) : null, avgCycle: gaps.length ? R(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null, got: this.got, nectarGot: this.nectarGot, dist: Math.round(this.dist), top: R(this.top), jams: this.jams,
      under: S.filter(s => s.under && s.in).length, afterPin: S.filter(s => s.pin && s.in).length, reload: made.filter(s => ownTips.some(t => s.inAt > t.t && s.inAt - t.t < 3)).length, close: R(this.close), pins: this.pins,
      tips: ownTips.length, tipsAuto: ownTips.filter(t => t.phase === 'auto' || t.phase === 'transition').length, tipLog: ownTips.map(t => ({ t: R(t.t), phase: t.phase, clock: isFinite(t.clock) ? R(t.clock) : null, pollen: t.pollen, nectar: t.nectar, mine: t.mine })), firstTip: ownTips[0] ? R(ownTips[0].t) : null,
      score, foe, margin: score.total - foe.total, at60: this.at60 ?? null, won: matchEnd && score.total > foe.total && !res?.disqualified?.includes(me.index),
      parked, parkClock: parked && this.parkSince?.phase === 'teleop' ? R(this.parkSince.clock) : null, late: last ? R(last.clock) : null, autoParked: false, autoLeft: false,
      pulls: this.pulls, flowersEmptied: this.pulledFrom.size, flowers, caps: flowers.filter(f => f.owner === own && f.capped).length, myCaps: flowers.filter(f => f.owner === own && f.mine).length,
      fouls: this.fouls, warnings: this.warn, card: res?.cards?.[me.index] || 0, teamFouls: Math.round(foe.fouls), ...this.auto, ...extra,
    };
  }
  /** Call when AUTO ends (phase event 'transition'): what your own robot did in AUTO. */
  autoEnd() { const { me, sim, own } = this; this.auto = { autoParked: isParked(me, sim.field.zones.loading[own]), autoLeft: hasLeft(me) }; }
}
function streak(S) { let n = 0, best = 0; for (const s of S) { n = s.in ? n + 1 : 0; best = Math.max(best, n); } return best; }
