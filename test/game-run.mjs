// Headless match runner: node --import ./test/loader.mjs test/game-run.mjs [--red=worlds,worlds] [--blue=...] [--specs=a,b,c,d] [--seed=1] [--practice=60] [--trace]
import RAPIER from 'rapier';
import fs from 'node:fs';
import { createSim } from '../src/sim/engine.js';
import { PLACEHOLDER_MECANUM } from '../src/sim/placeholderSpec.js';
const root = new URL('../', import.meta.url), json = p => JSON.parse(fs.readFileSync(new URL(p, root)));
const arg = Object.fromEntries(process.argv.slice(2).map(a => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
export const loadSpec = id => id === 'ph' || !fs.existsSync(new URL(`assets/robots/${id}.json`, root)) ? structuredClone(PLACEHOLDER_MECANUM) : json(`assets/robots/${id}.json`);
export async function makeMatch({ patch = null, specs = ['ph', 'ph', 'ph', 'ph'], red = ['regional', 'regional'], blue = ['regional', 'regional'], seed = 1, mode = 'match', options = {}, styles = [], controllers = [], autos = [] } = {}) {
  const fieldData = json('assets/field/field.json');
  const robots = [['red', 1], ['red', 2], ['blue', 1], ['blue', 2]].map(([alliance, slot], i) => {
    const spec = patch && i < 2 ? patch(loadSpec(specs[i % specs.length])) : loadSpec(specs[i % specs.length]), s = fieldData.startPoses.find(p => p.alliance === alliance && p.slot === slot);
    const d = spec.dims.l / 2 - s.forRobotHalfLength, f = [Math.cos(s.yaw), -Math.sin(s.yaw)];
    return { spec, alliance, slot, controller: controllers[i] || 'bot', start: { x: s.x + f[0] * d, z: s.z + f[1] * d, yaw: s.yaw }, bot: { level: (alliance === 'red' ? red : blue)[slot - 1], style: styles[i] || 'offense', auto: autos[i] } };
  });
  return createSim({ RAPIER, fieldData, robots, mode, seed, options });
}
if (process.argv[1]?.endsWith('game-run.mjs')) {
  const list = (k, d) => (arg[k] ? String(arg[k]).split(',') : d);
  const sim = await makeMatch({ specs: list('specs', ['ph']), patch: arg.arm && (s => { s.flower.score = { height: 0.6, cycleS: 1.5 }; return s; }), red: list('red', ['regional', 'regional']), blue: list('blue', ['regional', 'regional']), seed: +(arg.seed || 1), mode: arg.practice ? 'practice' : 'match', styles: list('styles', []), autos: list('autos', []), controllers: arg.solo ? ['bot', 'idle', 'idle', 'idle'] : [] });
  const m = sim.match, t0 = Date.now(), show = new Set(['phase', 'hiveTip', 'foul', 'warning', 'card', 'info', 'place', 'matchEnd', 'humanNectar', 'ballOut', ...(arg.shots ? ['shot', 'intake'] : [])]);
  const stats = sim.robots.map(() => ({ shot: 0, intake: 0, eject: 0, still: 0, goals: {} })); let steps = 0, lastTrace = -9;
  m.start();
  while (m.phase !== "post" && !(arg.until && sim.time > +arg.until) && !(arg.practice && sim.time > +arg.practice)) {
    sim.step(); steps++;
    for (const e of sim.drainEvents()) {
      if (e.type === 'shot' || e.type === 'intake' || e.type === 'eject') stats[e.robot][e.type]++;
      if (show.has(e.type) && !arg.quiet) { const { type, t, seen, ...d } = e; console.log(`${m.elapsed.toFixed(1).padStart(6)} ${m.phase}/${(+m.clock).toFixed(0)}`.padEnd(24), type, JSON.stringify(d)); }
    }
    if (steps % 24 === 0) sim.robots.forEach((r, i) => { const g = (r.bot?.goal || '').replace(/[\d(].*/, '').trim(); stats[i].goals[g] = (stats[i].goals[g] || 0) + 0.1; if (r.telemetry.speed < 0.03 && r.enabled) stats[i].still += 0.1; });
    if (arg.trace && sim.time - lastTrace > +(arg.trace === true ? 2 : arg.trace)) { lastTrace = sim.time; console.log(sim.time.toFixed(1).padStart(6), sim.robots.map((r, i) => `${r.alliance[0]}${r.slot} (${r.pos.x.toFixed(2)},${r.pos.z.toFixed(2)},${(r.yaw * 57.3).toFixed(0)}) h${r.held.length} ${(m.autos[i]?.goal || r.bot?.goal)} ${r.telemetry.aim.solution?.reason || ''}`).join(' | ')); }
  }
  const fmt = a => { const s = m.score[a]; return `${a} ${s.total} tips ${s.tips} (${s.tipsAuto} auto) auto ${JSON.stringify(s.auto)} tele ${JSON.stringify(s.tele)} foulsFor ${s.foulsFor} RP ${JSON.stringify(s.rp)}`; };
  console.log(fmt('red')); console.log(fmt('blue'));
  stats.forEach((s, i) => { const r = sim.robots[i]; console.log(`${r.alliance}${r.slot} ${r.spec.id}: shots ${s.shot} intakes ${s.intake} ejects ${s.eject} still ${s.still.toFixed(0)}s escapes ${r.pilot?.escapes || 0} tipped ${r.tipped}`, Object.entries(s.goals).map(([k, v]) => `${k}:${v.toFixed(0)}`).join(' ')); });
  console.log(`real ${(Date.now() - t0) / 1000}s for ${sim.time.toFixed(0)}s sim, fouls ${m.log.filter(l => l.type === 'foul').length}`);
}
