// Lets a bot do the drills: proves they can be finished and gives reference times for the medals.
//   node --import ./test/loader.mjs test/modes-drillbot.mjs [robot] [level] [drill,drill]
import RAPIER from 'rapier'; import fs from 'node:fs';
import { createSim } from '../src/sim/engine.js'; import { LEVELS } from '../src/game/bots.js'; import { Pilot } from '../src/game/pilot.js';
import { DRILLS, DrillRun, needsOpponent, blockedBy } from '../src/modes/drills.js';
const root = new URL('../', import.meta.url), json = p => JSON.parse(fs.readFileSync(new URL(p, root))), F = json('assets/field/field.json');
export async function botDrill(id, robot = 'lambdabot', level = 'worlds', { alliance = 'red', seed = 3 } = {}) {
  const d = DRILLS.find(x => x.id === id), spec = json(`assets/robots/${robot}.json`), L = LEVELS[level]; if (blockedBy(d, spec)) return { blocked: blockedBy(d, spec) };
  const at = (a, n, s) => { const p = F.startPoses.find(q => q.alliance === a && q.slot === n), k = s.dims.l / 2 - p.forRobotHalfLength; return { x: p.x + Math.cos(p.yaw) * k, z: p.z - Math.sin(p.yaw) * k, yaw: p.yaw }; };
  const robots = [{ spec, alliance, slot: 1, controller: 'player', start: at(alliance, 1, spec) }]; const opp = alliance === 'red' ? 'blue' : 'red', os = json('assets/robots/gobilda-mecanum.json');
  if (needsOpponent(d)) robots.push({ spec: os, alliance: opp, slot: 1, controller: 'bot', bot: { level: 'worlds', style: 'defense' }, start: at(opp, 1, os) });
  const sim = await createSim({ RAPIER, fieldData: F, robots, mode: 'practice', seed, options: { stage: false } }), run = new DrillRun(sim, d); run.go();
  let p = null, k = -1, n = 0;
  while (run.state !== 'done' && n < 240 * 200) {
    sim.step(); n++; if (n % 4) continue; if (run.state !== 'go') continue; if (k !== run.k || !p) { p = new Pilot(sim, run.me, { speed: L.speed, settle: L.settle, aimTol: L.aimTol }); k = run.k; }
    if (process.env.V && n % 960 === 0) console.log(run.k, run.t.toFixed(1), run.note, 'held', run.me.held.length, 'at', run.me.pos.x.toFixed(2), run.me.pos.z.toFixed(2), p.firing, sim.balls.list.map(b => `${b.state[0]}${b.pos.x.toFixed(2)},${b.pos.y.toFixed(2)},${b.pos.z.toFixed(2)}`).join(' '));
    p.begin(4 / 240);
    if (id === 'park') p.park(); else if (id === 'flower') { if (!p.extract(run.flower)) p.flowerId = null; }
    else if (id === 'corner') { if (n % 600 === 0) p.blocked.clear(); const b = p.pick(); if (b) p.collect(b); if (process.env.V && n % 480 === 0) console.log(run.k, run.t.toFixed(1), 'held', run.me.held.length, 'at', run.me.pos.x.toFixed(2), run.me.pos.z.toFixed(2), run.me.yaw.toFixed(2), sim.balls.list.filter(b => b.state === 'free').map(b => b.pos.x.toFixed(2) + ',' + b.pos.z.toFixed(2) + (p.usable(b) ? '' : '-')).join(' ')); }
    else if (p.held && (id === 'accuracy' || p.held >= 4 || !p.pick() || p.firing) && !(id === 'cycle' && !p.firing && p.held < sim.balls.list.filter(b => b.state !== 'free' || !b.inCell).length && p.pick())) p.shootAll({}); else { const b = p.pick(); if (b && id !== 'accuracy') p.collect(b); }
    Object.assign(run.me.cmd, p.cmd);
  }
  const res = run.state === 'done' ? run.result() : { unfinished: true, k: run.k }; sim.dispose(); return res;
}
if (process.argv[1].endsWith('modes-drillbot.mjs')) {
  const [robot = 'lambdabot', level = 'worlds', ids] = process.argv.slice(2);
  for (const d of DRILLS) if (!ids || ids.split(',').includes(d.id)) { const t = Date.now(), r = await botDrill(d.id, robot, level); console.log(d.id.padEnd(9), robot, level, r.blocked || r.unfinished ? JSON.stringify(r) : `${r.value} ${r.medal} time ${r.time} | ${r.splits.map(s => s.t.toFixed(1) + (s.ok ? '' : '!')).join(' ')}`, `(${((Date.now() - t) / 1000).toFixed(0)} s real)`); }
}
