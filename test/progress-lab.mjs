// Real bot matches seen through the progress observer: gives the numbers the goals are judged by. Not a test.
//   node --import ./test/loader.mjs test/progress-lab.mjs red1,red2,blue1,blue2 level seed [seconds]
import RAPIER from 'rapier'; import fs from 'node:fs';
import { createSim } from '../src/sim/engine.js'; import { Observer } from '../src/progress/observer.js';
const root = new URL('../', import.meta.url), json = p => JSON.parse(fs.readFileSync(new URL(p, root))); export const F = json('assets/field/field.json'), spec = id => json(`assets/robots/${id}.json`);
export const at = (a, n, s) => { const p = F.startPoses.find(q => q.alliance === a && q.slot === n), k = s.dims.l / 2 - p.forRobotHalfLength; return { x: p.x + Math.cos(p.yaw) * k, z: p.z - Math.sin(p.yaw) * k, yaw: p.yaw }; };
export async function playMatch(ids, level = 'worlds', seed = 1, { until = 1e9 } = {}) {
  const robots = ids.map((id, i) => { const s = spec(id), alliance = i < 2 ? 'red' : 'blue', slot = i % 2 + 1; return { spec: s, alliance, slot, controller: 'bot', bot: { level, style: 'offense' }, start: at(alliance, slot, s) }; });
  const sim = await createSim({ RAPIER, fieldData: F, robots, mode: 'match', seed }), obs = sim.robots.map(r => new Observer(sim, r)); sim.match.start(); let n = 0;
  while (sim.match.phase !== 'post' && sim.time < until) { sim.step(); if (++n % 6 === 0) { for (const e of sim.drainEvents()) for (const o of obs) { if (e.type === 'phase' && e.phase === 'transition') o.autoEnd(); o.event(e); } for (const o of obs) o.sample(6 / 240); } }
  for (const e of sim.drainEvents()) for (const o of obs) o.event(e); const facts = obs.map(o => o.facts()); sim.dispose(); return facts;
}
if (process.argv[1].endsWith('progress-lab.mjs')) {
  const [ids, level, seed, until] = process.argv.slice(2), t = Date.now(), f = await playMatch(ids.split(','), level, +seed || 1, { until: +until || 1e9 });
  fs.writeFileSync(`/tmp/facts-${seed}.json`, JSON.stringify(f)); for (const x of f) { const { score, foe, tipLog, flowers, ...r } = x; console.log(JSON.stringify(r)); } console.log(JSON.stringify(f[0].tipLog), JSON.stringify(f[0].score), JSON.stringify(f[0].flowers)); console.log((Date.now() - t) / 1000, 's');
}
