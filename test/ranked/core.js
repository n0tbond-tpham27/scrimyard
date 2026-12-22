// Plays one match between bots of chosen strengths and reports it. The same code runs in Node and in a browser worker.
// job = {k, seed, r: [[robot, s, style?, but?] x4: red 1, red 2, blue 1, blue 2]}
export async function playJob(job, { RAPIER, createSim, startPoseFor, fieldData, spec }) {
  const robots = job.r.map(([id, s, style, but], i) => { const S = spec(id), alliance = i < 2 ? 'red' : 'blue', slot = 1 + i % 2; return { spec: S, alliance, slot, controller: 'bot', start: startPoseFor(fieldData, alliance, slot, S), bot: { strength: s, style: style === 'd' ? 'defense' : 'offense', ...(but || job.h ? { but, spread: 0 } : null) } }; });
  const sim = await createSim({ RAPIER, fieldData, robots, mode: 'match', seed: job.seed, options: { hiveCalibration: 'official' } }), m = sim.match, shots = [0, 0, 0, 0]; m.start();
  while (m.phase !== 'post') { sim.step(); if (sim.steps % 12 === 0) for (const e of sim.drainEvents()) if (e.type === 'shot') shots[e.robot]++; }
  const side = a => { const s = m.score[a]; return [s.total, s.tips, s.tipsAuto, s.foulsFor]; }, f = v => v.toFixed(6);
  let h = 2166136261; for (const c of [sim.steps, ...sim.robots.flatMap(r => [f(r.pos.x), f(r.pos.z), f(r.yaw)]), ...sim.balls.list.flatMap(b => [b.state, f(b.pos.x), f(b.pos.y), f(b.pos.z)])].join()) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const out = { k: job.k, seed: job.seed, r: job.r, red: side('red'), blue: side('blue'), cards: m.result.disqualified?.length || 0, shots, h: (h >>> 0).toString(36) }; sim.dispose(); return out;
}
