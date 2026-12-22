// Unit tests for scoring, referee, human player and match flow on small stubs (no physics).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/game/match.js';
import { flowerScore, gardenCount, isParked, hasLeft } from '../src/game/scoring.js';
import { PinCounter } from '../src/game/rules.js';
import { AUTOS } from '../src/game/autos.js';
import { yawTo, forward, right, polyGap, rectPoly } from '../src/game/geom.js';
import { BALL } from '../src/shared/constants.js';

const DT = 1 / 240;
const zones = { loading: { red: { minX: -1.7953, maxX: -1.5013, minZ: -1.158, maxZ: -0.607 }, blue: { minX: 1.5013, maxX: 1.7953, minZ: 0.607, maxZ: 1.158 } },
  garden: { red: { minX: -1.781, maxX: -1.204, minZ: 1.73, maxZ: 1.7953 }, blue: { minX: 1.204, maxX: 1.781, minZ: -1.7953, maxZ: -1.73 } } };
const spec = { id: 't', dims: { l: 0.4, w: 0.4, h: 0.4 }, colliders: [{ c: [0, 0.1, 0], h: [0.2, 0.1, 0.2] }], drive: { type: 'mecanum', wheels: [{ pos: [0.15, 0.05, -0.15], r: 0.05, width: 0.03 }], motors: [{ model: 'gobilda-19.2' }] },
  intake: { mouth: { c: [0.2, 0.05, 0], h: [0.04, 0.05, 0.15] }, side: 'front', accepts: ['pollen', 'nectar'] }, shooter: { type: 'flywheel', exit: [0, 0.3, 0], elevDeg: { min: 60, max: 60, default: 60 } }, path: { capacity: 4 } };
const ball = (kind, x = 0, z = 0, y) => ({ kind, r: BALL[kind].r, m: BALL[kind].m, state: 'free', pos: { x, y: y ?? BALL[kind].r, z }, launchedBy: null, lastTouched: null });
function stub({ mode = 'match', starts, opts = {} } = {}) {
  starts ||= [[-0.3, 1.59], [-1.59, 0], [0.3, -1.59], [1.59, 0]];
  const sim = { time: 0, events: [], rng: () => 0.5, emit(type, d = {}) { this.events.push({ type, t: this.time, ...d }); } };
  sim.robots = starts.map(([x, z], i) => ({ index: i, spec: { ...spec }, alliance: i < 2 ? 'red' : 'blue', slot: i % 2 + 1, controller: 'idle', pos: { x, y: 0, z }, yaw: 0, quat: { x: 0, y: 0, z: 0, w: 1 }, vel: { x: 0, y: 0, z: 0 }, cmd: {}, held: [], preload() {} }));
  const hive = (a, up) => ({ upSide: up, stableSide: up, state: 'stable', items: [], contents() { return this.items; }, opening: () => ({ center: { x: a === 'red' ? -0.32 : 0.32, y: 1.4, z: up * 0.45 }, normal: { x: 0, y: 0.5, z: up * 0.87 } }) });
  const flower = (id, x, z) => ({ id, pos: { x, y: 0, z }, items: [], scoringBalls() { return this.items; } });
  sim.field = { zones, hives: { red: hive('red', 1), blue: hive('blue', -1) }, flowers: [flower('F1', -0.59, -1.73), flower('F2', 1.73, -0.59)] };
  let id = 0;
  sim.balls = { list: [], spawn(kind, pos) { const b = ball(kind, pos.x, pos.z, pos.y); b.id = id++; this.list.push(b); return b; }, remove(b) { this.list.splice(this.list.indexOf(b), 1); } };
  sim.match = new Match(sim, { mode, ...opts });
  sim.run = s => { for (let i = Math.round(s / DT); i > 0; i--) { sim.match.preStep(DT); sim.hook?.(); sim.match.postStep(DT); sim.time += DT; } };
  sim.balls.list.length = 0;                      // drop the preloads: each test stages what it needs
  return sim;
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('geometry conventions: yaw 90 deg faces -z, right of +x is +z', () => {
  near(yawTo(0, -1), Math.PI / 2); near(forward(Math.PI / 2).z, -1); near(right(0).z, 1);
  near(polyGap(rectPoly({ minX: 0, maxX: 1, minZ: 0, maxZ: 1 }), rectPoly({ minX: 3, maxX: 4, minZ: 0, maxZ: 1 })).d, 2);
});
test('FLOWER: bottom NECTAR 5, owner 2 per element, POLLEN alone scores nothing', () => {
  const P = ball('pollen'), R = ball('nectarRed'), B = ball('nectarBlue');
  const none = flowerScore([P, P, P]); assert.equal(none.red.owned + none.blue.owned + none.red.bottom + none.blue.bottom, 0);
  const one = flowerScore([P, P, R]); assert.deepEqual(one.red, { bottom: 5, owned: 6 }); assert.deepEqual(one.blue, { bottom: 0, owned: 0 });
  const two = flowerScore([P, R, P, B]); assert.deepEqual(two.red, { bottom: 5, owned: 0 }); assert.deepEqual(two.blue, { bottom: 0, owned: 8 });
  const top = flowerScore([B, R, P]); assert.equal(top.owner, 'red'); assert.equal(top.bottom, 'blue');        // POLLEN on top does not take ownership
});
test('GARDEN: 1 per element at least partly inside, any colour, for the zone colour', () => {
  const r = BALL.pollen.r, z = zones.garden.red;
  const L = [ball('pollen', -1.5, 1.75), ball('pollen', -1.5, z.minZ - r + 0.002), ball('pollen', -1.5, z.minZ - r - 0.002), ball('nectarBlue', -1.3, 1.74)];
  assert.equal(gardenCount(L, z), 3);
});
test('LEAVE and PARK', () => {
  const sim = stub(), [a, b] = sim.robots;
  assert.equal(hasLeft(a), false); a.pos.z = 1.40; assert.equal(hasLeft(a), true);
  b.pos.x = -1.31; b.pos.z = -0.9; assert.equal(isParked(b, zones.loading.red), true);         // front/back edge 1 cm inside the tape
  b.pos.x = -1.29; assert.equal(isParked(b, zones.loading.red), false);
  assert.equal(isParked(b, zones.loading.blue), false);
});
test('AUTO: LEAVE 3, PARK 5 are assessed at the end of AUTO', () => {
  const sim = stub(), m = sim.match; m.start();
  Object.assign(sim.robots[0].pos, { x: -1.5, z: -0.9 }); sim.robots[1].pos.x = -1.2;
  sim.run(30.05); assert.equal(m.phase, 'transition'); assert.deepEqual(m.score.red.auto, { leave: 6, park: 5, tip: 0 }); assert.equal(m.score.blue.auto.leave, 0);
  sim.robots[1].pos.x = -1.59; sim.run(9); assert.equal(m.phase, 'teleop'); assert.equal(m.score.red.auto.leave, 6);
});
test('TIP: 20, before TELEOP counts as AUTO, afterwards TELEOP, always for the HIVE colour', () => {
  const sim = stub(), m = sim.match; m.start();
  const tip = a => { sim.hook = () => { sim.emit('hiveTip', { alliance: a }); sim.hook = null; }; sim.run(DT); };
  sim.run(29); tip('red'); sim.run(1.2); assert.equal(m.phase, 'transition'); tip('red'); assert.equal(m.score.red.auto.tip, 40);
  sim.run(8); assert.equal(m.phase, 'teleop'); tip('red'); tip('blue');
  assert.equal(m.score.red.auto.tip, 40); assert.equal(m.score.red.tele.tip, 20); assert.equal(m.score.red.tips, 3); assert.equal(m.score.blue.tele.tip, 20); assert.equal(m.score.red.tipsAuto, 2);
  sim.run(119.9); assert.equal(m.phase, 'settle'); tip('blue'); assert.equal(m.score.blue.tele.tip, 40);        // completes while things come to rest
});
test('final score: CELL, GARDEN, FLOWER, PARK, ranking points', () => {
  const sim = stub(), m = sim.match; m.start(); sim.robots.slice(0, 2).forEach((r, i) => Object.assign(r.pos, { x: -1.45, z: i ? -0.6 : -1.15 }));
  sim.field.hives.red.items = [ball('pollen'), ball('nectarRed')]; sim.balls.list.push(ball('pollen', -1.5, 1.75));
  sim.hook = () => { if (m.clock < 50 && m.phase === 'teleop') sim.field.flowers[0].items = [ball('pollen'), ball('nectarRed')]; };
  for (let i = 0; i < 4; i++) m.onTip('red');
  sim.run(162); assert.equal(m.phase, 'post'); const s = m.score.red;
  assert.deepEqual(s.tele, { tip: 0, cell: 4, flowerBottom: 5, flower: 4, garden: 1, park: 10 }); assert.deepEqual(s.auto, { leave: 6, park: 10, tip: 80 });
  assert.equal(s.total, 120); assert.deepEqual(s.rp, { swarm: true, p1: true, p2: false, win: 3, total: 5 }); assert.equal(m.score.blue.rp.total, 0); assert.equal(m.result.winner, 'red');
});
test('ranking points: thresholds 16 / 4 / 7, tie 1', () => {
  const sim = stub(), sc = sim.match.scoring, r = sc.score.red; r.auto.leave = 6; r.auto.park = 5; r.tele.park = 0; sc.finish(); assert.equal(r.rp.swarm, false);
  r.tele.park = 5; r.tips = 3; sc.finish(); assert.equal(r.rp.swarm, true); assert.equal(r.rp.p1, false);
  r.tips = 7; sc.finish(); assert.equal(r.rp.p1 && r.rp.p2, true); assert.equal(r.rp.total, 6);
  const t = stub().match.scoring; t.finish(); assert.equal(t.score.red.rp.win, 1); assert.equal(t.score.blue.rp.win, 1);
});
test('fouls credit the opponent: MINOR 5, MAJOR 20', () => {
  const sim = stub(), m = sim.match; m.start(); m.rules.call('G426', { alliance: 'red', level: 'MINOR', text: '' }); m.rules.call('G402', { robot: sim.robots[2], level: 'MAJOR', text: '' });
  assert.equal(m.score.blue.foulsFor, 5); assert.equal(m.score.red.foulsFor, 20);
});
test('G421 pin count: 3 s, every further 3 s, pause at 2 ft, end after 3 s apart, end when the pinner is pinned', () => {
  const A = { pos: { x: 0, z: 0 } }, B = { pos: { x: 0.4, z: 0 } }; let p = new PinCounter(A, B), n = 0;
  const run = (s, gap = 0, c = false) => { let f = 0; for (let i = Math.round(s / 0.025); i > 0; i--) f += p.update(0.025, gap, c); return f; };
  n = run(2.9); assert.equal(n, 0); n = run(0.2); assert.equal(n, 1); n = run(3); assert.equal(n, 1); n = run(9); assert.equal(n, 3);   // 15.1 s: 5 + the first
  p = new PinCounter(A, B); run(2); assert.equal(run(2.5, 0.7), 0); near(+p.count.toFixed(6), 2); assert.equal(p.over, false); assert.equal(run(1.1), 1);  // paused, resumed
  p = new PinCounter(A, B); run(2); run(3.1, 0.7); assert.equal(p.over, true);
  p = new PinCounter(A, B); run(2); A.pos.x = 0.7; B.pos.x = 1.1; assert.equal(run(2.9), 0); assert.equal(p.over, false); run(0.2); assert.equal(p.over, true); A.pos.x = 0; B.pos.x = 0.4;
  p = new PinCounter(A, B); p.update(0.025, 0, true); assert.equal(p.over, true);
});
test('G421 in the referee: squeezed against the wall while trying to leave', () => {
  const sim = stub(), m = sim.match; m.start(); sim.run(39);
  const [a, , b] = sim.robots; Object.assign(b.pos, { x: 1.5928, z: 0.9 }); Object.assign(a.pos, { x: 1.1908, z: 0.9 });
  sim.hook = () => { b.cmd.fwd = -1; }; sim.run(2.8); assert.equal(m.score.blue.foulsFor, 0); sim.run(0.6); assert.equal(m.score.blue.foulsFor, 20);
  b.cmd.fwd = 0; sim.hook = null; a.pos.x = 0.2; sim.run(4); assert.equal(m.score.blue.foulsFor, 20); assert.equal(m.rules.pins.length, 0);
});
test('plain contact in the open is not a PIN', () => {
  const sim = stub(), m = sim.match; m.start(); sim.run(39); const [a, , b] = sim.robots; Object.assign(b.pos, { x: 1.2, z: 1 }); Object.assign(a.pos, { x: 0.798, z: 1 });
  sim.hook = () => { b.cmd.fwd = -1; a.cmd.fwd = 1; }; sim.run(6); assert.equal(m.score.blue.foulsFor, 0);
});
test('G402: contact on the opponents side in AUTO is one MAJOR, crossing alone is nothing', () => {
  const sim = stub(), m = sim.match; m.start(); const a = sim.robots[0], b = sim.robots[2];
  Object.assign(a.pos, { x: 0.8, z: 1 }); sim.run(1); assert.equal(m.score.blue.foulsFor, 0);
  Object.assign(b.pos, { x: 1.202, z: 1 }); sim.run(2); assert.equal(m.score.blue.foulsFor, 20); assert.equal(m.score.red.foulsFor, 0);
});
test('G402: taking an element on the opponents side in AUTO', () => {
  const sim = stub(), m = sim.match; m.start(); sim.run(0.1); sim.robots[0].held.push(ball('pollen', 0.5, 0)); sim.run(0.1); assert.equal(m.score.blue.foulsFor, 20);
});
test('G407 warns first, G408 and G409 never cost points', () => {
  const sim = stub(), m = sim.match, r = sim.robots[0]; m.start(); sim.run(39);
  for (let i = 0; i < 5; i++) r.held.push(ball('pollen')); sim.run(2); assert.equal(m.log.filter(l => l.type === 'warning').length, 1); assert.equal(m.score.blue.foulsFor, 0);
  sim.run(4); assert.equal(m.score.blue.foulsFor, 0); r.held.length = 0; sim.run(1); for (let i = 0; i < 5; i++) r.held.push(ball('pollen')); sim.run(4); assert.equal(m.score.blue.foulsFor, 20);
  r.held.length = 0; sim.run(0.1); r.held.push(ball('nectarBlue')); sim.run(0.1); r.held.push(ball('nectarBlue')); sim.run(0.1);
  assert.equal(m.score.blue.foulsFor, 20); assert.equal(m.log.filter(l => l.type === 'card' && l.rule === 'G408').length, 1);
});
test('G410: NECTAR in a FLOWER before 60 s left is a MAJOR per NECTAR', () => {
  const sim = stub(), m = sim.match; m.start(); sim.run(39); const n = ball('nectarRed'); n.lastTouched = 0; sim.field.flowers[0].items = [ball('pollen'), n]; sim.run(1); assert.equal(m.score.blue.foulsFor, 20);
  sim.run(61); assert.equal(m.flowersOpen, true); sim.field.flowers[0].items.push(ball('nectarRed')); sim.run(1); assert.equal(m.score.blue.foulsFor, 20);
});
test('human player: one NECTAR per own TIP, the rest from 60 s, own zone, waits for robots', () => {
  const sim = stub(), m = sim.match, h = m.humans.red; m.start(); sim.robots.forEach((r, i) => Object.assign(r.pos, { x: 0, z: i * 0.4 }));
  sim.run(39); assert.equal(m.requestNectar('red'), false); assert.equal(h.nectarLeft, 5);
  m.onTip('red'); sim.run(3); assert.equal(h.nectarLeft, 4); sim.run(5); assert.equal(h.nectarLeft, 4); assert.equal(m.humans.blue.nectarLeft, 5);
  const b = sim.balls.list[0]; assert.equal(b.kind, 'nectarRed'); assert.ok(b.pos.x < zones.loading.red.maxX && b.pos.z > zones.loading.red.minZ && b.pos.z < zones.loading.red.maxZ);
  sim.robots[2].pos = { x: -1.5, y: 0, z: -0.88 }; Object.assign(sim.robots[2].spec, { colliders: [{ c: [0, 0.1, 0], h: [0.25, 0.1, 0.35] }] }); m.onTip('red'); sim.run(5); assert.equal(h.nectarLeft, 4); assert.match(h.waiting, /LOADING ZONE/);
  sim.robots[2].pos = { x: 1, y: 0, z: 0 }; sim.run(1); assert.equal(h.nectarLeft, 3);
  sim.run(44); assert.equal(h.nectarLeft, 3); assert.equal(m.score.blue.foulsFor, 0); sim.balls.list.forEach((x, i) => { x.pos.x = 0; x.pos.y = 0.045; });
  sim.hook = () => sim.balls.list.forEach(x => { x.pos.x = 0; x.pos.y = 0.045; }); sim.run(12); assert.equal(h.nectarLeft, 0); assert.equal(m.score.blue.foulsFor, 0);
});
test('G426: forcing an early NECTAR is a MINOR', () => {
  const sim = stub(), m = sim.match; m.start(); sim.robots.forEach(r => { r.pos.x = 0; }); sim.run(39); assert.equal(m.requestNectar('blue', { force: true }), true); sim.run(3); assert.equal(m.score.red.foulsFor, 5);
});
test('robots are off before the start, in the transition and after 0:00; AUTO ignores driver input', () => {
  const sim = stub(), m = sim.match; const on = () => sim.robots.every(r => r.enabled); assert.equal(on(), false); m.start(); assert.equal(on(), true);
  sim.run(31); assert.equal(on(), false); sim.robots[0].cmd.fwd = 1; sim.run(DT); assert.equal(sim.robots[0].cmd.fwd, 0); sim.run(8); assert.equal(on(), true); sim.run(120); assert.equal(on(), false);
});
test('practice: endless, no fouls unless asked, live score', () => {
  const sim = stub({ mode: 'practice' }), m = sim.match; assert.equal(m.phase, 'practice'); assert.equal(m.clock, Infinity); sim.run(200); assert.equal(m.phase, 'practice');
  m.rules.call('G402', { alliance: 'red', level: 'MAJOR', text: '' }); assert.equal(m.score.blue.foulsFor, 0); assert.equal(m.requestNectar('red'), true);
  const f = stub({ mode: 'practice', opts: { practiceFouls: true } }).match; f.rules.call('G402', { alliance: 'red', level: 'MAJOR', text: '' }); assert.equal(f.score.blue.foulsFor, 20);
});
test('AUTO list is complete', () => { for (const id of ['nothing', 'preloads-leave', 'preloads-park', 'preloads-garden', 'max-tips']) assert.ok(AUTOS.find(a => a.id === id && a.name && a.desc)); });
