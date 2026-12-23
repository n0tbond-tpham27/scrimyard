// Makes a whole film from a running simulation without a page: a ranked replay played again, or an AI driver on your starting place. Used by worker.js and the tests.
import { film } from './film.js';
import { headOf } from './code.js';
import { Recorder } from '../analysis/recorder.js';
import { createSim } from '../sim/engine.js';
import { rerun } from '../ranked/replay.js';

/** Films a simulation that somebody else steps. each() after every step; finish() at the end. */
export function filming(sim, info) {
  const cam = film(sim), rec = new Recorder(sim, { me: info.me ?? -1, balance: sim.options?.hiveCalibration || 'official' });
  return { each() { if (sim.steps % 4) return; for (const e of sim.drainEvents()) rec.event(e); rec.sample(); }, finish() { for (const e of sim.drainEvents()) rec.event(e); rec.sample(); const log = rec.finish(); return Object.assign(cam.finish(), { log, head: headOf(sim, info) }); } };
}
const names = sim => sim.robots.map(r => r.spec.name || r.spec.id);
/** A ranked replay (what decode() of src/ranked/replay.js gives) as a film. {film, ok}: ok = it ends exactly as it says. */
export async function fromTape(rep, env, tick) { let f, sim; const r = await rerun(rep, env, tick, s => { sim = s; f = filming(s, { me: 0, id: rep.id || '', at: rep.at || 0, kind: 'ranked', seed: rep.cfg.seed, names: names(s) }); return f.each; }).then(r => r); return { film: f.finish(), ok: r.ok, result: r.result, at: r.at, steps: sim.steps }; }
/** The same match once more, with an AI driver on robot `who`. starts: [{x, z, yaw}] of all robots. */
export async function withBot(head, starts, who, level, env, tick = null) {
  const robots = head.robots.map((r, i) => { const spec = env.resolve(r.id, r.variant); if (!spec) throw new Error('This game does not have the robot ' + r.id); const own = i === who ? { level, style: 'offense' } : r.strength != null ? { strength: r.strength, style: r.style || 'offense' } : { level: r.level || 'regional', style: r.style || 'offense' }; return { spec, alliance: r.a ? 'blue' : 'red', slot: r.slot, controller: 'bot', bot: own, start: starts[i] }; });
  const sim = await createSim({ RAPIER: env.RAPIER, fieldData: env.fieldData, robots, mode: 'match', seed: head.seed, options: { hiveCalibration: head.cal } });
  try { for (let i = 0; i < 40; i++) sim.step(); sim.drainEvents(); const f = filming(sim, { me: who, kind: 'bot', seed: head.seed, names: names(sim) }); sim.match.start(); while (sim.match.phase !== 'post' && sim.steps < 48000) { sim.step(); f.each(); if (tick && sim.steps % 960 === 0) await tick(Math.min(1, sim.steps / 38400)); } return f.finish(); } finally { sim.dispose(); }
}
