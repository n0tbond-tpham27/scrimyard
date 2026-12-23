// AUTO only, played to the end of the transition: who went to a FLOWER, what came out of it, TIPS, points. Used by study.mjs and test/auto-flower.test.mjs. env as in test/same/env.mjs.
import { lineUp } from '../../src/ui/startSpots.js';
export const ROBOTS = ['lambdabot', 'vespa', 'wxyz-ri3d'];
/** Starting places for red (blue: turned by 180 degrees): the two usual ones, and others that people choose */
export const PLACES = { audience: { x: -0.3, z: 1.8, slot: 1 }, side: { x: -1.8, z: -0.05, slot: 2 }, rear: { x: -0.3, z: -1.8, slot: 1 }, corner: { x: -1.0, z: 1.8, slot: 1 }, sideways: { x: -1.8, z: 0.1, slot: 2, turn: 1 }, away: { x: -0.35, z: 1.8, slot: 1, turn: 2 } };
/** job: {robot, place, alliance, mate: null | [id, level, auto?], foes: null | level, seed, auto} */
export async function playAuto(job, env, watch = null) {
  const S = job.alliance === 'blue' ? 1 : -1, p = PLACES[job.place], red = S < 0, turned = q => ({ x: -S * q.x, z: -S * q.z }), F = env.fieldData;
  const list = [{ spec: env.spec(job.robot), alliance: job.alliance, slot: p.slot, want: turned(p), turn: p.turn || 0, controller: 'player' }];
  if (job.mate) list.push({ spec: env.spec(job.mate[0]), alliance: job.alliance, slot: 3 - p.slot, controller: 'bot', bot: { level: job.mate[1], ...(job.mate[2] ? { auto: job.mate[2] } : {}) } });
  if (job.foes) for (const slot of [1, 2]) list.push({ spec: env.spec(ROBOTS[(job.seed + slot) % 3]), alliance: red ? 'blue' : 'red', slot, controller: 'bot', bot: { level: job.foes } });
  const at = lineUp(F, list); list.forEach((r, i) => { r.start = at[i]; });
  const sim = await env.createSim({ RAPIER: env.RAPIER, fieldData: F, robots: list, mode: 'match', seed: job.seed, options: { playerAuto: job.auto || 'max-tips' } }), m = sim.match, me = sim.robots[0];
  const mine = list.map((_, i) => i).filter(i => list[i].alliance === job.alliance), out = mine.map(() => ({ flower: 0, gets: 0, visits: 0, shots: 0, hits: 0 })), V = [], from = new Map(), own = sim.field.flowers.filter(f => f.pos.x * S > 0); let fouls = 0, warn = 0, both = 0; const says = new Set(); const shots = [], goals = {}, tipAt = [], fly = new Map(), hive = sim.field.hives[job.alliance];
  const open = mine.map(() => null), was = mine.map(() => 0);
  m.start();
  for (let i = 0; m.phase !== 'teleop' && i < 240 * 60; i++) {
    sim.step(); if (i % 4) continue;
    for (const e of sim.drainEvents()) if (e.type === 'foul' && e.alliance === job.alliance) fouls += e.points || 0; else if (e.type === 'hiveTip' && e.alliance === job.alliance) tipAt.push(+sim.time.toFixed(1)); else if (e.type === 'warning' && e.alliance === job.alliance) warn++;
    for (const b of sim.balls.list) { const r = b.launchedBy; if (b.state === 'free' && r != null && mine.includes(r) && b.launchTime > sim.time - 2 && fly.get(b) !== b.launchTime) { if (sim.time - b.launchTime < 0.1) { fly.set(b, b.launchTime); out[mine.indexOf(r)].shots++; b._hit = false; if (r === mine[0]) { const c = hive.opening().center, q = me.pos; shots.push(b._s = [+sim.time.toFixed(1), +Math.hypot(q.x - c.x, q.z - c.z).toFixed(2), +(Math.atan2((q.x - c.x) * S, Math.abs(q.z - c.z)) * 57.3).toFixed(0), +Math.hypot(me.vel.x, me.vel.z).toFixed(2), +(hive.load?.() ?? 0).toFixed(2), 0]); } else b._s = null; } } else if (b.state === 'free' && fly.has(b) && !b._hit && sim.time - b.launchTime > 0.9 && sim.time - b.launchTime < 1.2 && hive.inCell(b.pos)) { b._hit = true; if (b._s) b._s[5] = 1; out[mine.indexOf(r)].hits++; } }
    for (const f of own) for (const b of f.column()) from.set(b, sim.time);
    if (m.phase === 'auto') { const [a, b] = mine.map(k => m.autos[k]?.pilot.flowerId); if (a && a === b) both++; says.add(m.autos[0].goal); const g = (m.autos[0].goal.match(/^(AUTO: )?(\w+)/) || [])[2] || '-'; goals[g] = (goals[g] || 0) + 1 / 60; }
    mine.forEach((k, j) => {
      const r = sim.robots[k], o = out[j], id = m.phase === 'auto' ? m.autos[k]?.pilot.flowerId : null;
      for (const b of r.held) if (from.has(b)) { from.delete(b); o.flower++; if (open[j]) open[j].got++; else { const v = V.findLast(v => v.r === j); if (v && sim.time - v.t1 < 1.5) v.got++; else o.odd = (o.odd || 0) + 1; } }
      if (r.held.length > was[j]) o.gets += r.held.length - was[j]; was[j] = r.held.length;
      if ((id || null) !== (open[j]?.f || null)) { if (open[j]) { open[j].t1 = sim.time; open[j].why = m.autos[k]?.pilot.lastWhy; open[j].end = r.held.length; } open[j] = id ? { r: j, f: id, t0: sim.time, t1: 0, got: 0, had: r.held.length, col: sim.field.flowers.find(f => f.id === id).column().length } : null; if (id) { V.push(open[j]); o.visits++; } }
    });
    watch?.(sim, i);
  }
  for (const v of V) if (!v.t1) { v.t1 = 30; v.why = 'end of AUTO'; }
  const s = m.score[job.alliance]; const res = { ...job, points: s.auto.leave + s.auto.park + s.auto.tip, tips: s.tipsAuto, leave: s.auto.leave, park: s.auto.park, foul: fouls, warn, both, says: [...says], left: own.reduce((n, f) => n + f.column().filter(b => b.kind === 'pollen').length, 0), end: me.held.length, me: out[0], shots, goals, tipAt, mate: out[1] || null, visits: V.map(v => ({ ...v, t0: +v.t0.toFixed(2), t1: +v.t1.toFixed(2) })) };
  sim.dispose(); return res;
}
