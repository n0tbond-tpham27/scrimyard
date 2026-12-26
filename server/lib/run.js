// One match on the server: the real simulation, driven only by recorded operations. The same class plays a replay, so a stored match can be checked.
import { createHash } from 'node:crypto';
import { createSim } from '../../src/sim/engine.js';
import { HostLink } from '../../src/net/hostLink.js';
import { startPose } from '../../src/net/shared.js';
import { DT } from '../../src/shared/constants.js';

const SETTLE_STEPS = 120, FRAME_MAX = 24;
export class MatchRun {
  /** cfg: {id, seed, mode, options, robots:[{robot,variant,alliance,slot,human,level,auto,name}]}; onSnap(json text), onEnd(result) */
  static async create({ RAPIER, fieldData, resolve, cfg, onSnap = () => {}, onEnd = () => {} }) {
    const robots = cfg.robots.map(r => { const spec = resolve(r.robot, r.variant); if (!spec) throw new Error('unknown robot ' + r.robot); const o = { spec, alliance: r.alliance, slot: r.slot, controller: r.human ? 'player' : 'bot', bot: r.human ? null : { level: r.level, style: 'offense' }, auto: r.human ? r.auto || 'preloads-leave' /* matches stored before 'drive' was there: '' meant this one */ : '' }; o.start = startPose(fieldData, o); return o; });
    return new MatchRun(cfg, await createSim({ RAPIER, fieldData, robots, mode: cfg.mode, seed: cfg.seed, options: cfg.options || {} }), onSnap, onEnd);
  }
  constructor(cfg, sim, onSnap, onEnd) {
    Object.assign(this, { cfg, sim, onSnap, onEnd }); this.ops = []; this.acc = 0; this.paused = false; this.ended = false; this.idleAt = 0; this.shots = cfg.robots.map(() => 0); this.tipsBy = cfg.robots.map(() => 0);
    this.link = new HostLink(sim, { seats: cfg.robots.map(r => ({ local: false, human: !!r.human })), reliable: true, send: x => this.snap(x) });
  }
  snap({ s, e }) { const o = { k: 's', m: this.cfg.m, s }; if (e.length) o.e = e; this.onSnap(JSON.stringify(o)); }
  /** somebody came in: the whole state, not only what changed */
  refresh() { this.link.fresh = 1; this.link.asked = 1; this.link.publish(); }
  /** everything that can influence the match goes through here and is written down with the step it happened at */
  op(name, ...a) { if (this.ended || !Object.hasOwn(OPS, name)) return; this.ops.push([this.sim.steps, name, ...a]); OPS[name](this, ...a); }
  get waiting() { return this.sim.match.phase === 'pre' && this.sim.steps >= SETTLE_STEPS; }
  frame(dt, now) {
    if (this.ended) return; if (this.paused || this.waiting) { this.acc = 0; if (now - this.idleAt > 500) { this.idleAt = now; this.link.publish(); } return; }
    this.acc += dt / DT; let n = Math.min(FRAME_MAX, Math.floor(this.acc)); this.acc = Math.min(this.acc - n, 1); while (n-- > 0 && !this.ended) this.step();
  }
  step() {
    this.sim.step(); for (const e of this.sim.drainEvents()) if (e.type === 'shot') this.shots[e.robot]++; if (this.link.over && !this.ended) this.close();
  }
  close(aborted = null) {
    if (this.ended) return; if (!aborted) this.refresh(); /* a whole one: it may be all that somebody sees who was offline */ this.ended = true; const m = this.sim.match, sc = m.score, side = a => ({ total: sc[a].total, tips: sc[a].tips, auto: sum(sc[a].auto), tele: sum(sc[a].tele), foulsFor: sc[a].foulsFor, rp: sc[a].rp.total });
    this.result = { aborted, red: side('red'), blue: side('blue'), winner: m.result?.winner ?? null, disqualified: [...m.result?.disqualified || []] /* robots with a RED CARD, in the order of cfg; winner is by points, hub.js settles the rest */, fouls: m.log.filter(l => l.type === 'foul').length, shots: this.shots, steps: this.sim.steps, hash: this.hash() }; this.onEnd(this.result);
  }
  /** fingerprint of the final state */
  hash() { const f = v => v.toFixed(6), s = [this.sim.steps, this.sim.match.score.red.total, this.sim.match.score.blue.total, ...this.sim.robots.flatMap(r => [f(r.pos.x), f(r.pos.z), f(r.yaw)]), ...this.sim.balls.list.flatMap(b => [b.state, f(b.pos.x), f(b.pos.y), f(b.pos.z)])]; return createHash('sha1').update(s.join()).digest('hex').slice(0, 16); }
  replay(build) { return { v: 1, build, cfg: this.cfg, ops: this.ops, result: this.result }; }
  dispose() { this.ended = true; try { this.sim.dispose(); } catch {} }
}
const sum = o => Object.values(o).reduce((a, b) => a + b, 0), OPS = {
  go: r => r.link.realStart(), i: (r, n, s) => r.link.input(n, s), re: (r, n) => r.link.resetInput(n), bot: (r, n) => r.link.toBot(n), man: (r, n) => r.link.toHuman(n), field: r => { if (r.cfg.mode === 'practice') r.sim.match.resetField(); },
  end: r => { if (r.cfg.mode === 'practice') r.close('ended'); else if (r.sim.match.phase === 'pre') r.close('ended'); else r.link.finish(); if (r.link.over) r.close(); },
};
/** run a stored match again as fast as possible and compare */
export async function verify(replay, env) {
  const run = await MatchRun.create({ ...env, cfg: replay.cfg }); let i = 0; const last = replay.result.steps;
  while (!run.ended && run.sim.steps <= last) { while (i < replay.ops.length && replay.ops[i][0] === run.sim.steps) { const [, name, ...a] = replay.ops[i++]; run.op(name, ...a); } if (run.ended || run.sim.steps >= last && i >= replay.ops.length) break; run.step(); }
  const got = run.result || { hash: run.hash(), red: { total: run.sim.match.score.red.total }, blue: { total: run.sim.match.score.blue.total } }; run.dispose(); return { ok: got.hash === replay.result.hash && got.red.total === replay.result.red.total && got.blue.total === replay.result.blue.total, stored: [replay.result.red.total, replay.result.blue.total, replay.result.hash], replayed: [got.red.total, got.blue.total, got.hash] };
}
