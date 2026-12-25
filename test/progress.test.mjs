// Progress logic without a sim: node --import ./test/loader.mjs --test test/progress.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as P from '../src/progress/index.js'; import { cameraAt, speedAt, runTime, frameAt, ReplayBuffer } from '../src/progress/replay.js';
const { Store, Breaks, Nudge } = P;
const side = (o = {}) => ({ total: 60, fouls: 0, tips: 2, tipsAuto: 0, leave: 0, autoPark: 0, auto: 0, cell: 0, flower: 0, garden: 0, park: 0, swarm: 0, p1: 0, p2: 0, win: 0, rp: 0, ...o });
export const facts = (o = {}) => ({ v: 1, kind: 'match', done: true, legal: true, robot: 'vespa', drive: 'mecanum', starter: false, foeTeams: 0, alliance: 'red', slot: 1, duo: true, foes: ['regional', 'regional'], shots: 0, makes: 0, volley: 0, perfect: 0, streak: 0, far: 0, quick: 99, moving: 0, turned: 0, back: 0, sides: 0, nectarMade: 0, volleys: 0, cycles: [], cycle: null, avgCycle: null, got: 0, top: 0, under: 0, afterPin: 0, reload: 0, pins: 0, tips: 0, tipsAuto: 0, tipLog: [], score: side(), foe: side(), margin: 0, at60: null, won: false, parked: false, parkClock: null, late: null, autoParked: false, autoLeft: false, pulls: 0, flowers: [], caps: 0, myCaps: 0, fouls: 0, warnings: 0, card: 0, teamFouls: 0, ...o });
const fresh = () => { let d = null; Store.useAdapter({ load: () => d, save: x => { d = JSON.parse(JSON.stringify(x)); return true; } }); };

test('store: what the removed parts had saved is deleted, bests and rubbish are sorted out', () => {
  let d = { v: 1, at: 5, skills: { shooting: { c: [2, 0, 0, 0, 0] } }, feats: { tip: 1 }, mastery: { vespa: { a: 1 } }, daily: {}, cups: {}, ghosts: [{ id: 'a', code: 'SG1.x' }], look: { plate: 'comb' }, best: { vespa: { cycle: 12, bad: 'x' }, '<b>': { cycle: 1 } }, seen: { newLook: ['plate.comb'], gifts: ['plate.comb'], playS: 60, lastNudge: 'cycle' } };
  Store.useAdapter({ load: () => d, save: x => { d = JSON.parse(JSON.stringify(x)); return true; } }); assert.deepEqual(d, { v: 2, best: { vespa: { cycle: 12 } }, seen: { playS: 60, lastNudge: 'cycle' } });
  for (const x of [null, 4, 'x', [], { v: 2, best: 5, seen: [] }]) assert.deepEqual(Store.clean(x), Store.blank());
});
test('nudge: one true line, near misses only when near', () => {
  fresh(); const f = facts({ volleys: 5, cycle: 12, avgCycle: 18, shots: 16, makes: 9 }); P.finishRun(f); let n = Nudge.pick(facts({ volleys: 5, cycle: 12.4, avgCycle: 30, shots: 16, makes: 3, foes: [] })); assert.equal(n.text, '0.4 s off your fastest cycle.');
  n = Nudge.pick(facts({ volleys: 5, cycle: 10.8, avgCycle: 30, shots: 9, makes: 1, foes: [] })); assert.equal(n.kind, 'won'); assert.match(n.text, /10\.8 s, 1\.2 s quicker/); n = Nudge.pick(facts({ margin: -4, foes: ['worlds'], volleys: 4, cycle: 40, avgCycle: 60, shots: 8, makes: 1 })); assert.match(n.text, /Lost by 4 points. One PARK/);
  assert.ok(Nudge.pick(facts({})).text);
  // the line that says "k more balls" must be right
  fresh(); P.finishRun(facts({ shots: 10, makes: 8 })); const g = facts({ shots: 14, makes: 11, foes: [] }), c = Nudge.candidates(g).find(x => x.id === 'acc'); assert.match(c.text, /^1 more ball in/); assert.ok(12 / 14 > .8 && 11 / 14 < .8);
});
test('replay: clip, slow motion and a camera that moves from the first frame to the last', () => {
  const robot = { index: 0, alliance: 'red', spec: { nodes: [] }, telemetry: {}, pos: { x: -1, y: 0, z: .8 }, quat: { x: 0, y: 0, z: 0, w: 1 } }, ball = { id: 3, kind: 'pollen', state: 'free', pos: { x: 0, y: .5, z: 0 } }, sim = { time: 0, robots: [robot], balls: { list: [ball] }, field: { hives: { red: { angle: .4 }, blue: { angle: -.4 } } } }, buf = new ReplayBuffer(sim); 
  for (let i = 0; i < 60 * 30; i++) { sim.time += 1 / 60; robot.pos.x = -1 + sim.time * .01; ball.pos.y = .5 + sim.time * .01; buf.push(); if (i === 1500) buf.mark({ type: 'tip', title: 'TIP', score: 3, pivot: { x: 0, y: .9, z: 0 } }); } assert.ok(buf.frames.length <= 240); const c = buf.flush()[0]; assert.ok(c && c.t1 - c.t0 > 5.5 && c.t1 - c.t0 < 6.3); const mid = (c.t0 + c.t1) / 2, f = frameAt(c, mid); assert.ok(Math.abs(f.robots[0].pos.x - (-1 + mid * .01)) < .001); assert.equal(f.balls.length, 1);
  assert.ok(speedAt(c, c.t) < .4 && speedAt(c, c.t0) > .95); const T = runTime(c); assert.ok(T > 7 && T < 10, T); let t = c.t0, s = 0, p = cameraAt(c, t, 0).pos, slow = 9; while (t < c.t1 - .02) { t += speedAt(c, t) / 60; s += 1 / 60; const q = cameraAt(c, t, s).pos; slow = Math.min(slow, Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) * 60); p = q; } assert.ok(slow > .1, `slowest ${slow} m/s`);
  sim.time = 0; buf.push(); assert.equal(buf.frames.length, 1, 'a reset clears the buffer');
});
test('break note: only after an hour without a real pause', () => {
  fresh(); let now = 1e12; for (let i = 0; i < 19; i++) { now += 18e4; Breaks.played(180, now); } assert.equal(Breaks.due(now), false); now += 18e4; Breaks.played(180, now); assert.equal(Breaks.due(now), true); Breaks.dismiss(); assert.equal(Breaks.due(now), false); Breaks.played(3500, now); now += 21 * 6e4; Breaks.played(180, now); assert.equal(Breaks.due(now), false);
});
