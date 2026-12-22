// A ball that gets into a robot's body is let out without throwing the robot.
import test from 'node:test'; import assert from 'node:assert/strict'; import { mk, loadSpecs, DT } from './fuzz-lib.mjs';
const S = loadSpecs();
test('a ball let through a robot turns solid only outside of it, and the robot stays down', async () => {
  const bad = []; for (const id of Object.keys(S)) for (const kind of ['nectarRed', 'pollen']) for (const at of [[0, 0], [.05, -.09], [-.08, .1]]) for (const wall of [0, 1]) {
    const sim = await mk([{ spec: S[id], alliance: 'red', slot: 1 }], { seed: 3 }), r = sim.robots[0]; r.body.setTranslation({ x: wall ? -1.56 : -1, y: 0, z: 1.05 }, true); r.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); r.holdYaw = null; for (let i = 0; i < 60; i++) sim.step();
    const w = r.toWorld([at[0], .2, at[1]]), b = sim.balls.spawn(kind, { x: w[0], y: w[1], z: w[2] }); r.passThrough(b, .3); let vy = 0, up = 1, t = 0; for (let i = 0; i < 7 / DT; i++) { sim.step(); vy = Math.max(vy, r.body.linvel().y); up = Math.min(up, r.R[4]); if (r._pass.some(q => q.ball === b)) t = i * DT; }
    if (vy > .35 || up < .98 || t > 6) bad.push(`${id} ${kind} ${at} ${wall ? 'wall' : 'open'}: up at ${vy.toFixed(2)} m/s, lean ${up.toFixed(2)}, inside until ${t.toFixed(1)} s (${r.toLocal(b.pos.x, b.pos.y, b.pos.z).map(x => x.toFixed(2))}) ${b.state}`); sim.dispose();
  }
  assert.equal(bad.length, 0, '\n' + bad.join('\n'));
});
test('a ball that drops through a robot onto the floor does not lift it', async () => {
  for (const id of Object.keys(S)) for (const at of [[0, 0], [0, -.12], [-.05, .12]]) { const sim = await mk([{ spec: S[id], alliance: 'red', slot: 1 }], { seed: 3 }), r = sim.robots[0]; for (let i = 0; i < 60; i++) sim.step(); const w = r.toWorld([at[0], .3, at[1]]), b = sim.balls.spawn('nectarRed', { x: w[0], y: w[1], z: w[2] }); b.body.setLinvel({ x: 0, y: -2, z: 0 }, true); r.passThrough(b, .4); let vy = 0; for (let i = 0; i < 2 / DT; i++) { sim.step(); vy = Math.max(vy, r.body.linvel().y); } assert.ok(vy < .3, `${id} ${at}: up at ${vy.toFixed(2)} m/s`); sim.dispose(); }
});
test('a robot put down on top of balls stays down', async () => { for (const id of Object.keys(S)) { const sim = await mk([{ spec: S[id], alliance: 'red', slot: 1 }], { seed: 3 }), r = sim.robots[0]; for (const [a, b] of [[-.09, 0], [.15, -.04], [0, .12], [-.1, -.1]]) sim.balls.spawn('pollen', { x: -.6 + a, y: .036, z: 1.05 + b }); for (let i = 0; i < 24; i++) sim.step(); r.reset({ x: -.6, z: 1.05, yaw: 0 }); let vy = 0; for (let i = 0; i < 3 / DT; i++) { sim.step(); vy = Math.max(vy, r.body.linvel().y); } assert.ok(vy < .35, `${id}: up at ${vy.toFixed(2)} m/s`); sim.dispose(); } });
