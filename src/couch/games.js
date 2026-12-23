// Small games for people at one device, on the ordinary practice simulation. They only look at the FIELD: nothing is put down by hand, so every robot plays by the same rules.
// A race is won by an ALLIANCE. With everybody on one ALLIANCE and no opponents it is a run against the clock.
import { isNectar } from '../game/geom.js';

const count = (sim, a) => sim.match.score[a].tips, SIDE = { red: -1, blue: 1 };
/** POLLEN still in the two FLOWERS on the side of an ALLIANCE. */
export const pollenLeft = (sim, a) => sim.field.flowers.filter(f => f.pos.x * SIDE[a] > 0).reduce((n, f) => n + f.column().filter(b => !isNectar(b)).length, 0);
export const GAMES = {
  match: { id: 'match', name: 'Match', line: 'A whole match: AUTO, then two minutes. Robots drive AUTO themselves.', mode: 'match' },
  practice: { id: 'practice', name: 'Practice', line: 'No clock and no score to beat. Reset the field whenever you like.', mode: 'practice' },
  tips: { id: 'tips', name: '3 TIPs', line: 'The first side with 3 TIPs wins. On one side together: how fast can you do it?', mode: 'practice', goal: 3, cap: 240, bots: true, now: count, left: (sim, a, n) => Math.max(0, 3 - n), words: n => `${n} of 3 tips` },
  flowers: { id: 'flowers', name: 'FLOWER race', line: 'Each side has two FLOWERS. The first side that has taken all POLLEN out of its own wins. A robot holds 4, so shoot in between.', mode: 'practice', cap: 180, needs: 'flower', now: pollenLeft, left: (sim, a, n) => n, words: n => `${n} POLLEN left` },
};
export const LEAD = 3;                                   // s of countdown, robots off

export class Race {
  /** def: an entry of GAMES with a goal; sides: ALLIANCES that take part. on: {count(s), go(), end(result)} */
  constructor(sim, def, sides, on = {}) { Object.assign(this, { sim, def, sides, on }); this.reset(); }
  reset() { this.state = 'lead'; this.t = 0; this.wait = LEAD; this.said = LEAD + 1; this.hold = {}; this.n = {}; this.result = null; for (const a of ['red', 'blue']) this.n[a] = 0; this.look(); this.stop(); }
  stop() { for (const r of this.sim.robots) r.enabled = false; }
  look() { for (const a of this.sides) this.n[a] = this.def.now(this.sim, a); }
  /** Once a frame, after the steps of that frame. dt: seconds of match time that have passed. */
  update(dt) {
    if (this.state === 'done') return; if (this.state === 'lead') { this.stop(); this.wait -= dt; const s = Math.ceil(this.wait); if (s < this.said && s > 0) { this.said = s; this.on.count?.(s); } if (this.wait > 0) return; this.state = 'go'; for (const r of this.sim.robots) r.enabled = true; this.on.go?.(); return; }
    this.t += dt; this.look(); const ready = this.sides.filter(a => { const ok = this.def.left(this.sim, a, this.n[a]) === 0; this.hold[a] = ok ? (this.hold[a] || 0) + dt : 0; return this.hold[a] > (this.def.goal ? 0 : .25); }); // a ball may roll back for a moment
    if (ready.length) return this.finish(ready.length > 1 ? null : ready[0], true); if (this.t >= this.def.cap) { const [a, b] = this.sides, l = x => this.def.left(this.sim, x, this.n[x]); this.finish(!b || l(a) === l(b) ? null : l(a) < l(b) ? a : b, false); }
  }
  finish(winner, done) { this.state = 'done'; this.stop(); this.result = { winner, done, time: Math.round(this.t * 10) / 10, n: { ...this.n } }; this.on.end?.(this.result); }
}
