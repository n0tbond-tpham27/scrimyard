// Per-robot driver statistics gathered from the public sim state and events.
import { cycles } from '../modes/summary.js';
export class DriverStats {
  constructor(sim, me) { this.sim = sim; this.meIndex = me.index; this.r = sim.robots.map(robot => ({ robot, shots: 0, makes: 0, got: 0, volleys: [], auto: [], last: -9, dist: 0, top: 0, acc: 0, v: [], fouls: 0, counted: new Map() })); }
  get shots() { return this.r[this.meIndex].shots; } get makes() { return this.r[this.meIndex].makes; } get intakes() { return this.r[this.meIndex].got; }
  /** The numbers of every robot as plain data, for pages that saw only a part of the match. */
  tally() { return this.r.map(s => [s.shots, s.makes, s.got, s.fouls, Math.round(s.dist * 10) / 10, Math.round(s.top * 100) / 100, Math.round(s.acc * 10) / 10, s.volleys.slice(-60).map((t, i, l) => Math.round(t * 10) * 2 + (s.auto[s.volleys.length - l.length + i] ? 1 : 0))]); }
  /** Online the computer that runs the match counts. What it says holds, also for the time before this page was loaded again. final: the match is over */
  adopt(list, final) { this.r.forEach((s, i) => { const n = list[i], m = final ? (a, b) => b : Math.max; if (!n) return; s.shots = m(s.shots, n[0]); s.makes = m(s.makes, n[1]); s.got = m(s.got, n[2]); s.fouls = m(s.fouls, n[3]); s.dist = m(s.dist, n[4]); s.top = m(s.top, n[5]); s.acc = m(s.acc, n[6]); if (final || n[7].length > s.volleys.length) { s.volleys = n[7].map(v => (v >> 1) / 10); s.auto = n[7].map(v => !!(v & 1)); } }); }
  event(e) {
    const s = this.r[e.robot ?? -1]; if (!s) return;
    if (e.type === 'shot') { s.shots++; if (e.t - s.last > 3) { s.volleys.push(e.t); s.auto.push(this.sim.match?.phase === 'auto'); } s.last = e.t; }
    if (e.type === 'intake') s.got++;
    if (e.type === 'foul') s.fouls++;
  }
  /** ~20 Hz. A make is a ball this robot launched that is now inside its own HIVE's upward CELL. */
  sample(dt) {
    if (this.sim.tally && this.sim.tally !== this.had) this.adopt(this.had = this.sim.tally, this.sim.tallyFinal);
    const { sim } = this, inside = { red: new Set(sim.field.hives.red.contents()), blue: new Set(sim.field.hives.blue.contents()) };
    for (const s of this.r) { const v = Math.hypot(s.robot.vel.x, s.robot.vel.z); if (s.robot.enabled && v > .03) s.dist += v * dt; s.top = Math.max(s.top, v); s.v.push([sim.time, v]); while (s.v.length > 2 && sim.time - s.v[0][0] > .3) s.v.shift(); const [t0, v0] = s.v[0]; if (sim.time - t0 > .2) s.acc = Math.max(s.acc, (v - v0) / (sim.time - t0)); } // hardest start over a quarter of a second
    for (const b of sim.balls.list) { const s = this.r[b.launchedBy ?? -1]; if (!s || b.state !== 'free' || s.counted.get(b.id) === b.launchTime) continue; if (inside[s.robot.alliance].has(b)) { s.makes++; s.counted.set(b.id, b.launchTime); } }
  }
  /** One card per robot, yours first: {name, station, alliance, me, rows}. */
  cards() {
    if (this.sim.tally) this.adopt(this.sim.tally, this.sim.tallyFinal);
    return [...this.r].sort((a, b) => (b.robot.index === this.meIndex) - (a.robot.index === this.meIndex) || (b.robot.alliance === this.r[this.meIndex].robot.alliance) - (a.robot.alliance === this.r[this.meIndex].robot.alliance)).map(s => {
      const c = cycles(s), avg = c.length ? c.reduce((a, b) => a + b, 0) / c.length : 0;
      return { name: s.robot.spec.name, station: stationName(s.robot), alliance: s.robot.alliance, me: s.robot.index === this.meIndex, acc: s.shots ? Math.min(1, s.makes / s.shots) : 0, rows: [['In the CELL', `${s.makes} of ${s.shots}`], ['Collected', String(s.got)], ['Average cycle', avg ? avg.toFixed(1) + ' s' : 'none'], ['Best cycle', c.length ? Math.min(...c).toFixed(1) + ' s' : 'none'], ['Driven', s.dist.toFixed(0) + ' m'], ['Top speed', s.top.toFixed(1) + ' m/s'], ['Top acceleration', s.acc.toFixed(1) + ' m/s²'], ['Fouls', String(s.fouls)]] };
    });
  }
}
/** Has this robot a RED CARD? Its team is DISQUALIFIED: 0 MATCH points, 0 RANKING POINTS (10.6.1). */
export const redCard = (sim, r) => !!sim.match.result?.disqualified?.includes(r.index) || sim.match.log.some(l => l.type === 'card' && l.color === 'red' && l.robot === r.index);
export const RED_TEXT = 'RED CARD: your team is DISQUALIFIED. It gets 0 points and 0 ranking points (a partner keeps the result).';
export const stationName = r => `${r.alliance === 'red' ? 'Red' : 'Blue'} ${r.slot}`;
