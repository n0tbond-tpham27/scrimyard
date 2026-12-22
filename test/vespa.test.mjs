// node --import ./test/loader.mjs --test test/vespa.test.mjs   VESPA: balls at the ends of the roller, NECTAR in its own channel, the flap as an outlet and as a match loader.
import test from 'node:test'; import assert from 'node:assert/strict';
import { make, loadSpecs } from './robot.helpers.mjs'; import { DT, BALL } from '../src/shared/constants.js';
const V = loadSpecs().find(s => s.id === 'vespa'), F = Math.max(...V.colliders.map(c => c.c[0] + c.h[0])), W = 1.7885;
/** balls: [kind, ahead, sideways][]; wall: they lie against the wall, 0.35 m ahead of the robot */
async function lay(balls, { wall = false, load = 0 } = {}) {
  const sim = await make([V], { starts: [wall ? { x: W - F - .35, z: .6, yaw: 0 } : { x: -.9, z: 1, yaw: 0 }] }), r = sim.robots[0]; for (let i = 0; i < load; i++) r.path.preload(sim.balls.spawn('pollen', { x: 1, y: .05, z: -1 }));
  const go = (t, c, stop) => { let i = 0; for (; i < t / DT && !stop?.(); i++) { Object.assign(r.cmd, { fwd: 0, strafe: 0, turn: 0, intake: 0, flower: false }, c); sim.step(); } return i * DT; }; go(.2, {});
  const B = balls.map(([k, dx, dz]) => sim.balls.spawn(k, { x: wall ? W - BALL[k].r - .002 - dx : r.pos.x + F + .14 + dx, y: BALL[k].r + .001, z: r.pos.z + dz })); return { sim, r, B, go, all: () => B.every(b => r.held.includes(b)) };
}
test('a ball anywhere along the roller goes in, in the open and against a wall, slow and fast', async () => {
  for (const wall of [false, true]) for (const kind of ['pollen', 'nectarRed']) for (const z of [-.137, -.125, -.06, 0, .06, .125, .137]) for (const fwd of [.2, .5, 1]) { const { r, B, go, all } = await lay([[kind, 0, z]], { wall }); go(3, { fwd, intake: 1 }, all); assert.ok(all(), `${kind} z ${z} fwd ${fwd}${wall ? ' wall' : ''}: ${r.toLocal(B[0].pos.x, B[0].pos.y, B[0].pos.z).map(x => x.toFixed(3))}`); }
});
test('two and three at once, POLLEN and NECTAR mixed', async () => {
  const P = 'pollen', N = 'nectarRed'; for (const set of [[[P, 0, .135], [P, 0, -.135]], [[P, 0, .135], [P, 0, .06]], [[P, 0, .135], [N, 0, .04]], [[N, 0, .047], [N, .003, -.047]], [[N, 0, -.1], [N, 0, 0], [N, 0, .1]], [[P, 0, .135], [N, 0, .05], [P, 0, -.05]]]) for (const fwd of [.25, .7]) { const { go, all } = await lay(set); go(4, { fwd, intake: 1 }, all); assert.ok(all(), JSON.stringify(set) + ' fwd ' + fwd); }
});
test('NECTAR has a channel of its own: it goes in with 4 POLLEN on board, up to three, and that counts as CONTROL', async () => {
  const { r, B, go, all } = await lay([['nectarRed', 0, 0]], { load: 4 }); assert.equal(r.held.length, 4); go(2.5, { fwd: .4, intake: 1 }, all); assert.ok(all()); assert.equal(r.path.count, 5); assert.equal(r.path.items.length, 4); assert.equal(r.path.lane.items[0].ball, B[0]);
  const b = await lay([['nectarRed', 0, 0], ['nectarRed', .12, 0], ['nectarRed', .24, 0], ['nectarRed', .36, 0]]); b.go(4, { fwd: .4, intake: 1 }); assert.equal(b.r.held.length, 3);
});
test('the flap lets NECTAR out over the bumper and it stays out', async () => {
  for (const load of [0, 4]) for (const fwd of [0, .4, -.4]) { const { r, B, go, all } = await lay([['nectarRed', 0, 0]], { load }); go(2, { fwd: .4, intake: 1 }, all); go(.8, {}); assert.ok(all()); let low = 9; const b = B[0], l = () => r.toLocal(b.pos.x, b.pos.y, b.pos.z);
    go(1.5, { flower: true, fwd }, () => { if (b.state === 'free') low = Math.min(low, l()[0]); return false; }); assert.equal(b.state, 'free'); go(1.5, { fwd: 0 }, () => { low = Math.min(low, l()[0]); return false; }); assert.ok(low > F + .02 || fwd > 0 && low > r.gateX, `came back to ${low.toFixed(3)}`); assert.equal(r.held.length, load); assert.equal(r.telemetry.mech.nectar_gate < .02, true, 'flap up again'); }
});
test('with flap open and intake running NECTAR goes straight up, through and out', async () => {
  const { r, B, go } = await lay([['nectarRed', 0, 0], ['nectarRed', .15, .02]]); let seen = new Set(); go(2, { fwd: .3, intake: 1, flower: true }, () => { for (const b of B) if (r.held.includes(b)) seen.add(b); return false; }); go(2, { flower: true }); assert.equal(seen.size, 2); assert.equal(r.held.length, 0);
});
test('a NECTAR that cannot drop because of a wall waits on the flap, and drops once the robot backs off', async () => {
  const { r, B, go, all } = await lay([['nectarRed', 0, 0]], { wall: true }); go(3, { fwd: .5, intake: 1 }, all); go(1.2, { fwd: .3 }); go(1.5, { flower: true }); assert.ok(r.held.includes(B[0])); go(1.2, { flower: true, fwd: -.5 }); assert.equal(B[0].state, 'free'); assert.equal(r.held.length, 0);
});
test('match loader: with the flap down VESPA takes a FLOWER’s POLLEN, about three a second', async () => {
  const sim = await make([V]), r = sim.robots[0], f = sim.field.flowers[0], n = f.normal; for (let i = 0; i < 4; i++) sim.balls.spawn('pollen', { x: f.pos.x, y: .0356 + i * .0716, z: f.pos.z }); r.reset({ x: f.pos.x + n.x * .45, z: f.pos.z + n.z * .45, yaw: Math.atan2(n.z, -n.x) }); const T = [];
  for (let i = 0; i < 6 / DT; i++) { Object.assign(r.cmd, { fwd: .35, intake: 1, flower: true }); sim.step(); if (r.held.length > T.length) T.push(i * DT); } assert.equal(r.held.length, 4); assert.equal(f.column().length, 0); assert.ok(T[3] - T[0] > .8 && T[3] - T[0] < 1.8, T.map(x => x.toFixed(1)).join()); assert.ok(r.telemetry.mech.nectar_gate > 1.3);
});
