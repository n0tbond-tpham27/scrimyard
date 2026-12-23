// One full match between four designs, and where points and time went. The same code runs in Node and in a browser's worker.
// job = {k, seed, r: [design x4: red 1, red 2, blue 1, blue 2]}
import { labSim } from '../../src/lab/robot.js';
import { Recorder } from '../../src/analysis/recorder.js';
export const SIDE = ['total', 'tips', 'tipsAuto', 'auto', 'cell', 'garden', 'park', 'flower', 'foulPts'], PER = ['shots', 'hits', 'near', 'mid', 'far', 'gets', 'loads', 'collect', 'pick', 'drive', 'aim', 'wait', 'flowerS', 'place', 'defence', 'parkS', 'pause', 'idle', 'moving', 'placed', 'parked', 'fouls', 'late'];
export async function playLab(job, env) {
  const log = job.r.map(() => ({ shots: [0, 0, 0], missed: [0, 0, 0], pick: 0 })), sim = await labSim(env, { seed: job.seed, robots: job.r }, log), m = sim.match, rec = new Recorder(sim, {}), H = 1 / 20;
  const P = job.r.map(() => Object.fromEntries(PER.map(k => [k, 0]))), was = [4, 4, 4, 4], line = []; for (let i = 0; i < 40; i++) sim.step(); sim.drainEvents(); m.start();
  for (let i = 0; m.phase !== 'post' && i < 60000; i++) {
    sim.step(); if (i % 12 !== 11 && m.phase !== 'post') continue;
    for (const e of sim.drainEvents()) { rec.event(e); if (e.type === 'foul' && P[e.robot]) P[e.robot].fouls++; if (e.type === 'intake') P[e.robot].gets++; if (e.type === 'place') P[e.robot].placed++; }
    rec.sample(); if (i % 2400 === 11) line.push(m.score.red.total, m.score.blue.total);
    if (m.phase === 'teleop') sim.robots.forEach((r, k) => {
      const d = m.drivers[k], p = P[k], v = Math.hypot(r.vel.x, r.vel.z), n = r.held.length, tip = sim.field.hives[r.alliance].state === 'tipping';
      if (d.pause > 0) p.pause += H; else if (d.mode === 'collect') p.collect += H; else if (d.mode === 'shoot') p[tip && v < 0.3 ? 'wait' : v > 0.25 && !d.p.firing ? 'drive' : 'aim'] += H; else if (d.mode === 'flower') p.flowerS += H; else if (d.mode === 'place') p.place += H; else if (d.mode === 'defense') p.defence += H; else if (d.mode === 'park') p.parkS += H; else p.idle += H;
      if (n < was[k] && was[k] && d.mode === 'shoot' && !p._in) { p.loads++; p._in = 1; } if (n > was[k]) p._in = 0; was[k] = n;
    });
  }
  const g = rec.finish(); for (const s of g.shots) { const p = P[s.r], hit = s.res === 'in' ? 1 : 0; p.shots++; p.hits += hit; if (s.v > .4) p.moving++; if (s.t > 128) p.late += hit; }
  log.forEach((l, k) => { const p = P[k]; [p.near, p.mid, p.far] = l.shots; p.pick = l.pick; p.parked = m.score[sim.robots[k].alliance].tele.park ? 1 : 0; });
  const side = a => { const s = m.score[a], t = s.tele; return [s.total, s.tips, s.tipsAuto, s.auto.leave + s.auto.park + s.auto.tip, t.cell, t.garden, t.park, t.flower + t.flowerBottom, s.foulsFor]; }, f = v => v.toFixed(5);
  let h = 2166136261; for (const c of [sim.steps, ...sim.robots.flatMap(r => [f(r.pos.x), f(r.pos.z), f(r.yaw)]), ...sim.balls.list.map(b => f(b.pos.x))].join()) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const out = { k: job.k, seed: job.seed, red: side('red'), blue: side('blue'), p: P.map(p => PER.map(k => Math.round(p[k] * 10) / 10)), tips: g.tips.map(t => [Math.round(t.t * 10) / 10, t.a, ...t.by.map(x => Math.round(x * 1000))]), line, miss: log.map(l => l.missed), h: (h >>> 0).toString(36) }; sim.dispose(); return out;
}
