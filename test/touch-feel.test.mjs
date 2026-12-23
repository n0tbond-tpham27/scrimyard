// node --import ./test/loader.mjs --test test/touch-feel.test.mjs   The touch assist on every robot: turning to the thumb, tanks, one-tap volleys.
import test from 'node:test'; import assert from 'node:assert/strict';
Object.assign(globalThis, { matchMedia: () => ({ matches: true }), innerWidth: 844, innerHeight: 390, addEventListener() {}, localStorage: { getItem: () => null, setItem() {} } });
const { Input } = await import('../src/ui/input.js'), { make, loadSpecs } = await import('./robot.helpers.mjs'), { DT } = await import('../src/shared/constants.js');
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), specs = loadSpecs();
export async function drive(spec, script, T = 2.5, start = { x: -.9, z: .9, yaw: 0 }, late = 0) { // late: frames until the page knows the state (1 with the simulation in a worker, docs/WORKER.md)
  const sim = await make([spec], { starts: [start] }), r = sim.robots[0], I = new Input(); I.device = 'touch'; I.active = true; I.resetToggles(true); r.enabled = true; const log = [], seen = [];
  for (let i = 0; i < T / DT; i++) { if (i % 4 === 0) { script(I.touch, i * DT); seen.push({ yaw: r.yaw, rate: r.angvel.y, held: r.held.length }); const k = seen[Math.max(0, seen.length - 1 - late)], c = I.poll(DT * 4, { yaw: k.yaw, heading: 0, tank: spec.drive.type === 'tank', full: k.held >= 4, rate: k.rate, held: k.held, launch: 0, goal: 0 }); Object.assign(r.cmd, c); } sim.step(); log.push({ t: i * DT, x: r.pos.x, z: r.pos.z, yaw: r.yaw, held: r.held.length }); }
  sim.dispose?.(); return log;
}
for (const s of specs) for (const f of [0, 1]) test(`${s.id}: turns to the thumb, no wobble${f ? ', simulation in a worker' : ''}`, async () => {
  // heading 0: up = +x, right = +z. Thumb right means the robot should face yaw -90 degrees.
  const L = await drive(s, t => { t.lx = 1; t.ly = 0; }, 2, { x: 0, z: -1.2, yaw: 0 }, f), want = -Math.PI / 2, err = L.map(l => wrap(l.yaw - want)), at = L.find((l, i) => Math.abs(err[i]) < .2), over = Math.max(0, ...err.map(e => -e)), late = Math.max(...err.slice(-120).map(Math.abs));
  console.log((s.id + (f ? ' +1' : '')).padEnd(20), s.drive.type.padEnd(8), 'there after', at?.t.toFixed(2), 's, overshoot', (over * 57.3).toFixed(1), 'deg, settled within', (late * 57.3).toFixed(1), 'deg, moved', (L.at(-1).z - L[0].z).toFixed(2), 'm');
  assert.ok(at && at.t < 1.3); assert.ok(over < .3); assert.ok(late < .12); assert.ok(L.at(-1).z - L[0].z > .5);
});
const TANK = specs.find(x => x.drive.type === 'tank'), skip = TANK ? false : 'no tank robot in this copy';
test('tank: thumb straight back reverses instead of turning round', { skip }, async () => { const s = TANK, L = await drive(s, t => { t.lx = 0; t.ly = -1; }, 1.2, { x: .9, z: 1.2, yaw: 0 }); assert.ok(L.at(-1).x < .5); assert.ok(Math.abs(wrap(L.at(-1).yaw)) < .15); });
test('stick at rest: the robot stops and stays put', async () => { for (const s of [specs[0], specs.at(-1)]) { const L = await drive(s, (t, T) => { t.lx = T < .8 ? 1 : 0; t.ly = 0; }, 2.4, { x: 0, z: -1.2, yaw: 0 }), a = L.at(-1), b = L.at(-60); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < .02 && Math.abs(wrap(a.yaw - b.yaw)) < .02, s.id); } });
