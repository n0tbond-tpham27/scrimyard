// Integration with the real field, balls and robot physics (slow: about 20 s of match time).
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMatch } from './game-run.mjs';

test('AUTO with real physics: preloads make a TIP that counts as AUTO, nobody fouls', async () => {
  const sim = await makeMatch({ specs: ['ph'], controllers: ['player', 'idle', 'idle', 'idle'], options: { playerAuto: 'preloads-leave' }, seed: 5 });
  const m = sim.match, r = sim.robots[0]; assert.equal(sim.balls.list.filter(b => b.kind === 'pollen').length, 40);
  assert.ok(sim.robots.every(x => x.held.length === 4)); m.start();
  while (m.phase === 'auto' && m.clock > 16) { r.cmd.fwd = -1; sim.step(); }            // the driver's stick must not matter
  assert.ok(r.held.length < 2, `still holds ${r.held.length}`); assert.equal(m.score.red.auto.tip, 20); assert.equal(m.humans.red.allowance, 1);
  assert.equal(m.log.filter(l => l.type === 'foul').length, 0); sim.dispose();
});
// one seed is luck; measured over 100 seeds: 87 TIPs (62 with the old aim point). 3 of the 4 must stay in; a real robot made this TIP in 7 of 9 AUTOs (Mona Shores, Belding)
test('AUTO preloads TIP in most matches, not just with one seed', async () => {
  let tips = 0; const N = 20; for (let seed = 1; seed <= N; seed++) { const sim = await makeMatch({ specs: ['ph'], controllers: ['player', 'idle', 'idle', 'idle'], options: { playerAuto: 'preloads-leave' }, seed }); sim.match.start(); while (sim.match.phase === 'auto' && !sim.match.score.red.auto.tip) sim.step(); if (sim.match.score.red.auto.tip) tips++; sim.dispose(); }
  console.log(`  ${tips} of ${N} seeds`); assert.ok(tips >= 15, `${tips} of ${N}`);
});
test('same seed, same match, also after resetField (balls keep their own size errors)', async () => {
  const go = async () => { const sim = await makeMatch({ specs: ['ph'], mode: 'practice', controllers: ['bot', 'idle', 'idle', 'idle'], red: ['worlds', 'worlds'], seed: 9 }), run = n => { for (let i = 0; i < 240 * n; i++) sim.step(); }; run(4); const set = sim._ballSet; sim.match.resetField(); run(5); assert.ok(set !== undefined && sim._ballSet === set); const k = JSON.stringify([sim.balls.list.map(b => [b.id, b.pos]), sim.robots[0].pos, sim._ballSet]); sim.dispose(); return k; };
  assert.equal(await go(), await go());
});
test('practice: a bot drives, resetField restores staging and preloads', async () => {
  const sim = await makeMatch({ specs: ['ph'], mode: 'practice', controllers: ['bot', 'idle', 'idle', 'idle'], red: ['worlds', 'worlds'] });
  for (let i = 0; i < 240 * 4; i++) sim.step();
  assert.ok(sim.robots[0].held.length < 4); sim.match.resetField(); for (let i = 0; i < 24; i++) sim.step();
  const P = sim.balls.list.filter(b => b.kind === 'pollen'); assert.equal(P.length, 40); assert.equal(P.filter(b => b.state === 'held').length, 16);
  assert.equal(sim.balls.list.filter(b => b.kind !== 'pollen').length, 16); assert.equal(sim.field.hives.red.upSide, 1); assert.equal(sim.match.score.red.tips, 0);
  assert.ok(Math.hypot(sim.robots[0].pos.x - sim.robots[0].startPose.x, sim.robots[0].pos.z - sim.robots[0].startPose.z) < 0.1); sim.dispose();
});
test('missing robots: their preloads lie in the LOADING ZONE, always 40 POLLEN (10.3.1)', async () => {
  const { createSim } = await import('../src/sim/engine.js'), { default: RAPIER } = await import('rapier'), fs = await import('node:fs'), { PLACEHOLDER_MECANUM } = await import('../src/sim/placeholderSpec.js');
  const fieldData = JSON.parse(fs.readFileSync(new URL('../assets/field/field.json', import.meta.url)));
  for (const n of [0, 1]) {
    const sim = await createSim({ RAPIER, fieldData, mode: 'match', seed: 1, robots: n ? [{ spec: PLACEHOLDER_MECANUM, alliance: 'red', slot: 1, controller: 'idle', start: fieldData.startPoses[0] }] : [] });
    const check = () => { const P = sim.balls.list.filter(b => b.kind === 'pollen'), in_ = a => P.filter(b => b.state === 'free' && sim.field.inZone(b.pos, 0, sim.field.zones.loading[a])).length; assert.equal(P.length, 40); assert.equal(in_('red'), 8 - 4 * n); assert.equal(in_('blue'), 8); };
    check(); for (let i = 0; i < 240; i++) sim.step(); check(); sim.match.resetField(); check(); sim.dispose();
  }
});
test('resetField drops a ball riding the FLOWER arm', async () => {
  const sim = await makeMatch({ specs: ['ph'], mode: 'practice', controllers: ['idle', 'idle', 'idle', 'idle'] }), r = sim.robots[0], it = r.path.items.shift();
  r.carry = { it, t: 0, from: [0, 0, 0] }; r.syncHeld(); sim.match.resetField(); assert.equal(r.carry, null); assert.equal(r.held.length, 4); assert.ok(r.held.every(b => sim.balls.list.includes(b))); sim.dispose();
});
