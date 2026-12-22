// Progress against the real sim (about 20 s): node --import ./test/loader.mjs --test test/progress-sim.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from 'rapier';
import { createSim } from '../src/sim/engine.js'; import { Observer } from '../src/progress/observer.js'; import { ReplayBuffer, spot } from '../src/progress/replay.js'; import { seededDrill } from '../src/progress/seeded.js'; import { featById } from '../src/progress/feats.js'; import { DRILLS, DrillRun } from '../src/modes/drills.js'; import { F, spec, at } from './progress-lab.mjs';
const make = (id, seed = 1) => { const s = spec(id); return createSim({ RAPIER, fieldData: F, robots: [{ spec: s, alliance: 'red', slot: 1, controller: 'player', start: at('red', 1, s) }], mode: 'practice', seed, options: { stage: false } }); };
const clear = sim => { for (const r of sim.robots) { for (const p of [r.path, r.path?.lane]) if (p) p.items.length = 0; r.syncHeld(); } for (const b of [...sim.balls.list]) sim.balls.remove(b); };

test('observer: a TIP with exactly 8 POLLEN is counted as 8, and the highlight is cut around it', async () => {
  const sim = await make('vespa'), obs = new Observer(sim), buf = new ReplayBuffer(sim); clear(sim); const hv = sim.field.hives.red, C = hv.H.cell; let n = 0, tip = null;
  for (let i = 0; i < 240 * 30 && !(tip && sim.time > tip + 2.5); i++) {
    if (i % 120 === 0 && n < 8 && hv.state === 'stable') { const p = hv.toWorld({ x: (n % 3 - 1) * .08, y: C.yFloor + .1, z: hv.upSide * (C.zBack + .06 + (n % 4) * .05) }), b = sim.balls.spawn('pollen', p, null, { fresh: true }); b.launchedBy = 0; b.launchTime = sim.time; n++; }
    sim.step(); if (i % 4 === 0) { for (const e of sim.drainEvents()) { obs.event(e); spot(buf, e, obs); if (e.type === 'hiveTip') tip = sim.time; } obs.sample(4 / 240); buf.push(); }
  }
  assert.ok(tip, `no TIP with ${n} POLLEN, load ${hv.load().toFixed(3)}`); const f = obs.facts(); assert.equal(f.tipLog.length, 1); assert.equal(f.tipLog[0].pollen, 8); assert.equal(f.tipLog[0].nectar, 0); assert.equal(f.tipLog[0].mine, 8); assert.ok(featById('eight').test(f)); JSON.stringify(f);
  const c = buf.flush()[0]; assert.match(c.title, /TIP with 8 POLLEN/); assert.ok(c.frames.length > 60); sim.dispose();
});
test('seeded drill: round 2 starts the same whatever happened in round 1', async () => {
  for (const id of ['accuracy']) {
    const lay = []; for (const wild of [false, true]) { const sim = await make('gobilda-mecanum', 77), d = seededDrill({ ...DRILLS.find(x => x.id === id), limit: 1.2 }, 77), run = new DrillRun(sim, d); run.go(); for (let i = 0; i < 240 * 5 && run.k < 1; i++) { if (wild && run.state === 'go') Object.assign(run.me.cmd, { fwd: 1, turn: .4, shoot: true, spin: true, autoAim: true }); if (wild) sim.rng(); sim.step(); } assert.equal(run.k, 1); lay.push([run.me.pos.x, run.me.pos.z, run.me.yaw]); sim.dispose(); }
    lay[0].forEach((v, i) => assert.ok(Math.abs(v - lay[1][i]) < 1e-3, `${id} ${lay}`));
  }
});
