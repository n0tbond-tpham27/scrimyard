// node --import ./test/loader.mjs --test test/intake-control.test.mjs   What fits into each intake, and balls in its grip count as CONTROL.
import test from 'node:test'; import assert from 'node:assert/strict';
import { make, loadSpecs } from './robot.helpers.mjs'; import { DT, BALL } from '../src/shared/constants.js';
const specs = loadSpecs();
/** Drive slowly straight at one ball on the open floor with the intake running. */
export async function meet(spec, kind, T = 1.6, z = 0) {
  const sim = await make([spec], { starts: [{ x: -.9, z: 1.1, yaw: 0 }] }), r = sim.robots[0]; r.enabled = true;
  const nose = r.pos.x + spec.intake.mouth.c[0] + spec.intake.mouth.h[0] + .16, b = sim.balls.spawn(kind, { x: nose, y: BALL[kind].r, z: r.pos.z - spec.intake.mouth.c[2] + z }); let deepest = 9, grip = 0;
  for (let i = 0; i < T / DT; i++) { r.cmd.intake = 1; r.cmd.fwd = .3; sim.step(); if (b.state === 'free') deepest = Math.min(deepest, Math.hypot(b.pos.x - r.pos.x)); grip = Math.max(grip, r.path.gripped.get(b) || 0); }
  return { taken: r.held.includes(b), deepest, grip, y: b.pos.y };
}
const rows = {}; for (const s of specs) rows[s.id] = { p: await meet(s, 'pollen'), n: await meet(s, 'nectarRed') };
if (process.env.TABLE) for (const s of specs) { const { p, n } = rows[s.id]; console.log(s.id.padEnd(20), 'POLLEN', p.taken ? 'in ' : 'OUT', '| NECTAR', n.taken ? 'in ' : 'out', 'closest', (n.deepest * 1000).toFixed(0), 'mm, axle', s.intake.roller?.x ?? '-', 'held at the roller', n.grip.toFixed(2), 's'); }
test('POLLEN fits into the front of every intake', () => { for (const id in rows) assert.ok(rows[id].p.taken, id); });
test('NECTAR goes in only where the CAD has room for it; elsewhere it stops in front of the roller and never gets under the robot', () => {
  for (const s of specs) { const n = rows[s.id].n, can = s.intake.accepts.includes('nectar') || !!s.path.nectar; assert.equal(n.taken, can, s.id); if (!can) assert.ok(n.deepest > s.intake.roller.x + .04, `${s.id} ${n.deepest}`); }
});
const { makeMatch } = await import('./game-run.mjs');
/** Red 1 with 4 POLLEN on board in TELEOP; put() lays one more in front of its intake. */
async function full(kind, script, T = 3) {
  const sim = await makeMatch({ specs: ['ph'], controllers: ['player', 'idle', 'idle', 'idle'], options: { playerAuto: 'drive' }, seed: 3 }), r = sim.robots[0], m = sim.match; m.start(); while (m.phase !== 'teleop') sim.step(); assert.equal(r.held.length, 4);
  const put = () => { const M = r.spec.intake.mouth, d = M.c[0] + M.h[0] + .1, x = r.pos.x + Math.cos(r.yaw) * d, z = r.pos.z - Math.sin(r.yaw) * d; return sim.balls.spawn(kind, { x, y: BALL[kind].r, z }, null, { fresh: true }); };
  const log = () => m.log.filter(l => /G407|G408/.test(l.rule || l.text || '')); await script({ sim, r, put, run: (t, cmd) => { for (let i = 0; i < t / DT; i++) { Object.assign(r.cmd, { fwd: 0, strafe: 0, turn: 0, shoot: false }, cmd); sim.step(); } } }); const l = log(); sim.dispose(); return { l, r };
}
const n = (l, type, rule) => l.filter(x => x.type === type && x.rule === rule).length;
test('G407: a fifth ball gripped by the running intake is CONTROL: warning first, then MAJOR FOUL and card', async () => {
  const { l } = await full('pollen', ({ r, put, run }) => { put(); run(1.6, { intake: 1, fwd: .25 }); assert.equal(r.held.length, 4); assert.equal(r.control, 5); run(.8, { intake: 0, fwd: -.5 }); assert.equal(r.control, 4); run(1.8, { intake: 1, fwd: .3 }); run(.1, { intake: 1, fwd: .25 }); });
  assert.equal(n(l, 'warning', 'G407'), 1, JSON.stringify(l)); assert.equal(n(l, 'foul', 'G407'), 1); assert.equal(n(l, 'card', 'G407'), 1);
});
test('no G407: intake off (only pushing it), or reversed at once', async () => {
  const a = await full('pollen', ({ r, put, run }) => { put(); run(1.6, { intake: 0, fwd: .25 }); assert.equal(r.control, 4); }); assert.equal(a.l.length, 0);
  const b = await full('pollen', ({ put, run }) => { put(); run(.45, { intake: 1, fwd: .25 }); run(1, { intake: -1, fwd: -.3 }); }); assert.equal(b.l.length, 0);
});

// the two ways the old intake left a ball lying although it was right under it (22 Dec)
const F0 = s => Math.max(...s.colliders.map(c => c.c[0] + c.h[0])), HALF = s => Math.min(-s.intake.roller.z0, s.intake.roller.z1) - .035;
async function lay(s, balls, run) { const sim = await make([s], { starts: [{ x: -.9, z: 1, yaw: 0 }] }), r = sim.robots[0], go = (t, c, stop) => { for (let i = 0; i < t / DT && !stop?.(); i++) { Object.assign(r.cmd, { fwd: 0, strafe: 0, turn: 0, intake: 0 }, c); sim.step(); } }; go(.2, {}); const F = Math.max(...s.colliders.map(c => c.c[0] + c.h[0])), B = balls(F).map(([dx, dz]) => sim.balls.spawn('pollen', { x: r.pos.x + dx, y: BALL.pollen.r + .001, z: r.pos.z + dz })); run(go, r, B); return { r, B }; }
test('a robot that ran into a ball with the intake off picks it up when the intake starts', async () => {
  for (const s of specs) for (const f of [.4, .7, 1]) for (const z of [-.6, 0, .6]) { const { r, B } = await lay(s, F => [[F + .2, z * Math.min(.1, HALF(s))]], (go, r, B) => { go(.6, { fwd: f }); go(.5, {}); const l = r.toLocal(B[0].pos.x, B[0].pos.y, B[0].pos.z); B.away = Math.abs(l[2]) > HALF(s) - .02 || l[0] > F0(s) + .2; /* rolled clear away: not under the robot any more */ go(3, { intake: 1, fwd: .5 }, () => r.held.includes(B[0])); }); assert.ok(B.away || r.held.includes(B[0]), `${s.id} fwd ${f} z ${z}`); }
});
test('four POLLEN lying together in front of the robot all go in', async () => {
  for (const s of specs) { const { r } = await lay(s, F => [[F + .15, .037], [F + .15, -.037], [F + .225, .037], [F + .225, -.037]], (go, r) => { go(5, { fwd: .35, intake: 1 }, () => r.held.length === 4); }); assert.equal(r.held.length, 4, s.id); }
});
test('roller at rest: nothing goes in, however hard the robot pushes; balls are pushed along in front', async () => {
  for (const s of specs) for (const kind of ['pollen', 'nectarRed']) for (const [f, st, wall] of [[1, 0, 0], [.4, .3, 0], [1, -.4, 0], [1, 0, 1]]) { const sim = await make([s], { starts: [wall ? { x: .9, z: .6, yaw: 0 } : { x: -1.2, z: 1.1, yaw: 0 }] }), r = sim.robots[0], F = Math.max(...s.colliders.map(c => c.c[0] + c.h[0])), n0 = r.held.length; for (let i = 0; i < 40; i++) sim.step();
    const B = [-.07, 0, .07].map(z => sim.balls.spawn(kind, { x: wall ? 1.7885 - BALL[kind].r - .002 : r.pos.x + F + .12, y: BALL[kind].r + .001, z: r.pos.z + z * 1.4 })); let deep = 9, vy = 0, tilt = 1; for (let i = 0; i < 240 * 1.6; i++) { Object.assign(r.cmd, { fwd: f, strafe: st, turn: 0, intake: 0 }); sim.step(); vy = Math.max(vy, r.body.linvel().y); const q = r.body.rotation(); tilt = Math.min(tilt, 1 - 2 * (q.x * q.x + q.z * q.z));
      for (const b of B) { const l = r.toLocal(b.pos.x, b.pos.y, b.pos.z); if (Math.abs(l[2]) < HALF(s) && l[1] < .1 && b.state === 'free') deep = Math.min(deep, l[0]); } }
    const id = `${s.id} ${kind} ${f}/${st}${wall ? ' wall' : ''}`; assert.equal(r.held.length, n0, id + ' took one'); assert.ok(deep > r.gateX + BALL[kind].r - .02, `${id} went in to ${(deep * 1000).toFixed(0)} mm, gate ${(r.gateX * 1000).toFixed(0)}`); assert.ok(vy < .56 && tilt > .985, `${id} robot jumped ${vy.toFixed(2)} ${tilt.toFixed(3)}`); }
});
test('switching the intake on opens it again at once', async () => { for (const s of specs) { const { r, B } = await lay(s, F => [[F + .12, 0]], (go, r, B) => { go(.8, { fwd: .5 }); go(1.2, { intake: 1, fwd: .2 }, () => r.held.includes(B[0])); }); assert.ok(r.held.includes(B[0]), s.id); } });
