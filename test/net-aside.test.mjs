// The host's match in a worker (src/aside) with other people driving along: the same match and the same snapshots as on the page, also when it has to be played again after a fault.
import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from 'rapier';
import { createSim } from '../src/sim/engine.js';
import { Engine } from '../src/aside/engine.js';
import { HostLink } from '../src/net/hostLink.js'; Engine.Host = HostLink;
import { encodeInput, decodeSnap } from '../src/net/codec.js';
import { startPose } from '../src/net/shared.js';
import { forgetSpots } from '../src/game/pilot.js';
import { fieldData, spec, duel } from './net-lab.mjs';
const what = () => { const robots = duel().map(r => ({ slot: 1, spec: spec(r.robot), controller: 'player', bot: null, ...r })); robots.forEach(r => { r.start = startPose(fieldData, r); }); return { fieldData, robots, mode: 'match', seed: 7, options: { hiveCalibration: 'official' }, net: { seats: [{ local: true, human: true, auto: 'preloads-leave' }, { local: false, human: true, auto: 'preloads-leave' }] } }; };
const stick = f => ({ fwd: Math.sin(f / 40), strafe: 0, turn: Math.sin(f / 90) * 0.5, intake: 1, shoot: f % 200 > 150, spin: true, autoAim: true, turret: 0, hood: 0, flower: false, rpmTrim: 0 }), FRAMES = 420;
/** what the page orders for frame f */
const acts = f => [...f === 5 ? [['start']] : [], ...f === 30 ? [['net', 'loaded', []]] : [], ...f === 60 ? [['skip']] : [], ...f % 2 ? [['net', 'input', [1, encodeInput(f, f * 4, stick(f + 60), 0)]]] : [], ...f === 380 ? [['net', 'nonsense', [1]]] : []], command = f => ({ ...stick(f), pilot: false });
const state = sim => JSON.stringify([sim.steps, sim.robots.map(r => [r.pos, r.quat]), sim.balls.list.map(b => [b.id, b.state, b.pos]), sim.match.score]);
test('worker and page send the same snapshots, and a match played again ends in the same state', async () => {
  const w = what(); forgetSpots(); const sim = await createSim({ RAPIER, ...w }), sentA = []; let all = false; const link = new HostLink(sim, { ...w.net, loaded: () => all, send: x => sentA.push(x) }); for (let i = 0; i < 40; i++) sim.step(); sim.drainEvents(); const { FlowerAssist, flowerCommand } = await import('../src/ui/flower.js'), A = new FlowerAssist(sim, sim.robots[0]);
  for (let f = 0; f < FRAMES; f++) { for (const [k, a, b] of acts(f)) { if (k === 'start') sim.match.start(); else if (k === 'skip') { sim.match.scoring.assessAuto(); sim.match.setPhase('teleop', 120); } else if (a === 'loaded') all = true; else link[a]?.(...b); } Object.assign(sim.robots[0].cmd, flowerCommand(A, command(f), 1 / 60, { on: true, driving: !['auto', 'transition'].includes(sim.match.phase) })); for (let k = 0; k < 4; k++) sim.step(); sim.drainEvents(); }
  const go = async quick => { const E = new Engine(RAPIER), sent = []; E.brake = 1e9; const a = await E.open(what()); sent.push(...a.net || []); for (let f = 0; f < FRAMES; f++) { const r = E.frame({ n: 4, c: command(f), dt: 1 / 60, assist: true, acts: acts(f) }, quick); if (r?.net) sent.push(...r.net); } const s = state(E.sim); E.close(); return { s, sent }; };
  const E = await go(false), Q = await go(true); assert.equal(E.s, state(sim)); assert.equal(Q.s, E.s, 'played again'); assert.ok(Q.sent.length <= 6, 'without telling anybody a second time'); assert.equal(E.sent.length, sentA.length); assert.deepEqual(E.sent.map(x => x.s), sentA.map(x => x.s)); assert.ok(sentA.length > 200);
  const last = decodeSnap(E.sent.at(-1).s, decodeSnap(E.sent.findLast(x => decodeSnap(x.s).more).s)); assert.equal(last.phase, 'teleop'); assert.equal(last.robots[1].stale, false); assert.ok(Math.hypot(sim.robots[1].pos.x - w.robots[1].start.x, sim.robots[1].pos.z - w.robots[1].start.z) > 0.1, 'the guest has driven'); sim.dispose();
});
