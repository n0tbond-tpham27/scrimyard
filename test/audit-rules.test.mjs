// RULES AUDIT, written by the rules auditor against the Competition Manual TU14 text and figures (not against src/).
// Each test name starts with the manual reference. A failing test is a place where the sim departs from the manual.
// Run: node --import ./test/loader.mjs test/audit-rules.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Match } from '../src/game/match.js';
import { flowerScore, gardenCount, isParked, hasLeft } from '../src/game/scoring.js';
import { PinCounter } from '../src/game/rules.js';
import { overlaps, rectPoly } from '../src/game/geom.js';
import { BALL, MATCH, POINTS, RP } from '../src/shared/constants.js';
import { lineUp } from '../src/ui/startSpots.js';
import { miniSim, DT } from './field-helper.mjs';
import { compactMatch } from '../src/modes/summary.js';
import { makeMatch } from './game-run.mjs';

const root = new URL('../', import.meta.url), F = JSON.parse(readFileSync(new URL('assets/field/field.json', root)));
const SPECS = readdirSync(new URL('assets/robots/', root)).filter(f => /^[\w-]+\.json$/.test(f) && f !== 'index.json').map(f => JSON.parse(readFileSync(new URL('assets/robots/' + f, root))));
const box = { id: 't', dims: { l: 0.4, w: 0.4, h: 0.4 }, colliders: [{ c: [0, 0.1, 0], h: [0.2, 0.1, 0.2] }], drive: { type: 'mecanum', wheels: [{ pos: [0.15, 0.05, -0.15], r: 0.05, width: 0.03 }], motors: [{ model: 'gobilda-19.2' }] },
  intake: { mouth: { c: [0.2, 0.05, 0], h: [0.04, 0.05, 0.15] }, side: 'front' }, shooter: { type: 'flywheel', exit: [0, 0.3, 0], elevDeg: { min: 60, max: 60, default: 60 } }, path: { capacity: 4 } };
const ball = (kind, x = 0, z = 0, y) => ({ kind, r: BALL[kind].r, m: BALL[kind].m, state: 'free', pos: { x, y: y ?? BALL[kind].r, z }, launchedBy: null, lastTouched: null });
/** Match on a field without physics: tests place things and emit events. */
function stub({ mode = 'match', opts = {}, n = 4 } = {}) {
  const starts = [[-0.3, 1.59], [-1.59, 0], [0.3, -1.59], [1.59, 0]].slice(0, n);
  const sim = { time: 0, events: [], rng: () => 0.5, emit(type, d = {}) { this.events.push({ type, t: this.time, ...d }); } };
  sim.robots = starts.map(([x, z], i) => ({ index: i, spec: { ...box }, alliance: i < 2 ? 'red' : 'blue', slot: i % 2 + 1, controller: 'idle', pos: { x, y: 0, z }, yaw: 0, quat: { x: 0, y: 0, z: 0, w: 1 }, vel: { x: 0, y: 0, z: 0 }, cmd: {}, held: [], preload() {} }));
  const hive = (a, up) => ({ upSide: up, stableSide: up, state: 'stable', items: [], contents() { return this.items; }, opening: () => ({ center: { x: a === 'red' ? -0.32 : 0.32, y: 1.4, z: up * 0.45 }, normal: { x: 0, y: 0.5, z: up * 0.87 } }) });
  const flower = (id, x, z) => ({ id, pos: { x, y: 0, z }, items: [], scoringBalls() { return this.items; } });
  sim.field = { zones: F.zones, hives: { red: hive('red', 1), blue: hive('blue', -1) }, flowers: F.flowers.map(f => flower(f.id, f.pos[0], f.pos[2])) };
  let id = 0;
  sim.balls = { list: [], spawn(kind, pos) { const b = ball(kind, pos.x, pos.z, pos.y); b.id = id++; this.list.push(b); return b; }, remove(b) { this.list.splice(this.list.indexOf(b), 1); } };
  sim.match = new Match(sim, { mode, ...opts });
  sim.run = s => { for (let i = Math.round(s / DT); i > 0; i--) { sim.match.preStep(DT); sim.hook?.(); sim.match.postStep(DT); sim.time += DT; } };
  sim.staged = sim.balls.list.slice(); sim.balls.list.length = 0;
  return sim;
}
const teleop = o => { const s = stub(o); s.match.start(); s.run(38.1); assert.equal(s.match.phase, 'teleop'); return s; };
const count = (sim, type, rule) => sim.match.log.filter(l => l.type === type && l.rule === rule).length;
const at = (r, x, z, yaw = 0) => { Object.assign(r.pos, { x, z }); r.yaw = yaw; };

// ---------------------------------------------------------------------------------------------------- tables and periods
test('Table 10-2, 10-3, 10-4, section 10.4: values', () => {
  assert.deepEqual(POINTS, { LEAVE: 3, PARK: 5, TIP: 20, CELL: 2, FLOWER_BOTTOM: 5, FLOWER: 2, GARDEN: 1, MINOR: 5, MAJOR: 20 });
  assert.deepEqual(RP, { SWARM: 16, POLLINATOR1: 4, POLLINATOR2: 7, WIN: 3, TIE: 1 });
  assert.deepEqual([MATCH.AUTO, MATCH.TRANSITION, MATCH.TELEOP, MATCH.FLOWER_OPEN], [30, 8, 120, 60]);
});
test('10.4: phases last 30 / 8 / 120 s', () => {
  const s = stub(), m = s.match, seen = {}; m.start(); s.hook = () => { seen[m.phase] = (seen[m.phase] || 0) + DT; }; s.run(162);
  for (const [k, v] of [['auto', 30], ['transition', 8], ['teleop', 120]]) assert.ok(Math.abs(seen[k] - v) < 0.02, `${k} ${seen[k]}`);
});
test('10.5 A/B, 10.6: a TIP in the 8 s transition is AUTO, one after 0:00 is TELEOP and still counts for POLLINATOR; fouls of a side go to the other', () => {
  const s = stub(), m = s.match; m.start(); const tip = a => { s.hook = () => { s.emit('hiveTip', { alliance: a }); s.hook = null; }; s.run(DT); };
  s.run(37.9); tip('red'); s.run(0.3); tip('red'); s.run(119.95); assert.equal(m.phase, 'settle'); tip('red'); s.run(2);
  assert.deepEqual([m.score.red.auto.tip, m.score.red.tele.tip, m.score.red.tips], [20, 40, 3]);
});

// ---------------------------------------------------------------------------------------------------- zones, PARK, LEAVE
test('9.3: LOADING ZONE and GARDEN include their tape; outer tape edges of the field CAD, about 23 x 11 in and 23 x 2 in', () => {
  // outer edges of the am-5850 gaffer tape parts, m
  const cad = { red: { minX: null, maxX: -1.5012, minZ: -1.1836, maxZ: -0.6072 }, blue: { minX: 1.5012, maxX: null, minZ: 0.6072, maxZ: 1.1836 } };
  for (const a of ['red', 'blue']) for (const k of Object.keys(cad[a])) if (cad[a][k] !== null) assert.ok(Math.abs(F.zones.loading[a][k] - cad[a][k]) < 0.003, `loading ${a} ${k}: ${F.zones.loading[a][k]} is not ${cad[a][k]}`);
  for (const a of ['red', 'blue']) { const g = F.zones.garden[a]; assert.ok(Math.abs(g.maxX - g.minX - 0.5764) < 0.004); assert.ok(Math.abs(Math.min(Math.abs(g.minZ), Math.abs(g.maxZ)) - 1.7298) < 0.003); }
});
test('Figure 10-7: a concave robot that only surrounds the zone corner with its opening is NOT parked, one with a prong inside is', () => {
  const U = { ...box, dims: { l: 0.44, w: 0.44, h: 0.4 }, colliders: [{ c: [-0.12, 0.1, 0], h: [0.10, 0.1, 0.22] }, { c: [0.1, 0.1, -0.19], h: [0.12, 0.1, 0.03] }, { c: [0.1, 0.1, 0.19], h: [0.12, 0.1, 0.03] }], drive: { ...box.drive, wheels: [] } };
  const z = F.zones.loading.red, cx = z.maxX, cz = z.maxZ, r = { spec: U, pos: {}, yaw: 3 * Math.PI / 4 }; // forward = away from +x, away from +z: toward the zone
  const put = back => { r.pos = { x: cx + back * Math.SQRT1_2, y: 0, z: cz + back * Math.SQRT1_2 }; r.yaw = 3 * Math.PI / 4; };
  put(0.12); // opening of the U is 0.32 wide: the zone corner sits in the opening, 0.1 m from every part
  assert.equal(isParked(r, z), false, 'zone corner inside the open mouth counted as PARK');
  r.pos.z -= 0.17; assert.equal(isParked(r, z), true, 'a prong over the tape is PARK');
});
test('10.5.4 LEAVE is per robot and read at the end of AUTO; a robot 2 cm off the wall no longer contacts it', () => {
  const s = stub(), m = s.match, [a, b] = s.robots; m.start(); const wall = 1.7938 - 0.2; at(a, -0.3, wall); a.startPose.z = wall; at(b, -wall, 0); b.startPose.x = -wall;
  a.pos.z -= 0.02; assert.equal(hasLeft(a), true, '2 cm of daylight is "no longer contacting"'); s.run(30.05); assert.equal(m.score.red.auto.leave, 3);
});
test('Figure 10-6: GARDEN counts by plan-view overlap of the ball, any height, any colour', () => {
  const z = F.zones.garden.blue, P = BALL.pollen.r, N = BALL.nectarBlue.r, L = [];
  const row = [['pollen', z.minX - P - .001, -1.75, 0], ['nectarBlue', 1.3, -1.75, 1], ['pollen', 1.4, z.maxZ + P + .001, 0], ['pollen', 1.45, z.maxZ + P - .005, 1], ['nectarBlue', 1.5, z.maxZ + N + .001, 0], ['nectarRed', 1.6, -1.74, 1], ['pollen', 1.75, -1.75, 1]];
  for (const [k, x, zz, ok] of row) assert.equal(gardenCount([ball(k, x, zz)], z), ok, `${k} ${x} ${zz}`);
});

// ---------------------------------------------------------------------------------------------------- FLOWER
test('Figure 10-5 A-H: owner, bottom NECTAR, points', () => {
  const P = ball('pollen'), R = ball('nectarRed'), B = ball('nectarBlue');
  const c = (L, r, b) => { const s = flowerScore(L); assert.deepEqual([s.red.bottom + s.red.owned, s.blue.bottom + s.blue.owned], [r, b]); };
  c([B, P, P, P, P, B], 0, 17); c([B, P, P, P, P], 0, 15); c([B, P, P, P, P, R], 12, 5); c([P, P, P, P, P, P, P, R], 21, 0);
  c([R, B, P, P], 5, 8); c([B, P, P, R], 8, 5); c([P, R, P, B, R, B], 5, 12); c([P, R, P, B, R, P, B], 5, 14); c([P, P], 0, 0);
});
test('Figure 10-5 C, D, G, H on the real FLOWER: bottom-ring POLLEN is out, POLLEN in the middle ring is in, a NECTAR on top of the pile is out, one dipping into the top ring is in', async () => {
  const sim = await miniSim({ stage: false }), f = sim.field.flowers[0], put = (k, y, dx = 0) => { const b = sim.balls.spawn(k, { x: f.pos.x + dx, y, z: f.pos.z }, null, { fresh: true }); return b; };
  const low = put('pollen', 0.0356), mid = put('pollen', 0.107), dip = put('nectarRed', 0.544 + 0.0457 - 0.004), above = put('nectarBlue', 0.544 + 0.0457 + 0.02);
  const got = new Set(f.scoringBalls()); assert.deepEqual([low, mid, dip, above].map(b => got.has(b)), [false, true, true, false]);
});
test('G410: MAJOR per NECTAR. The same NECTAR bobbing on the top ring is one NECTAR', () => {
  const s = teleop(), n = ball('nectarRed'), f = s.field.flowers[0]; n.lastTouched = 0;
  for (let i = 0; i < 3; i++) { f.items = [n]; s.run(0.2); f.items = []; s.run(0.2); }
  assert.equal(s.match.score.blue.foulsFor, 20);
});
test('G410 / G426.B boundary: 60 s or less remaining is allowed', () => {
  const s = teleop(), m = s.match; while (m.clock > 60.05) s.run(DT); s.field.flowers[0].items = [Object.assign(ball('nectarRed'), { lastTouched: 0 })]; s.run(0.03); assert.equal(m.score.blue.foulsFor, 20);
  while (m.clock > 60) s.run(DT); s.field.flowers[1].items = [Object.assign(ball('nectarRed'), { lastTouched: 0 })]; s.run(0.1); assert.equal(m.score.blue.foulsFor, 20); assert.equal(m.humans.red.canEnter, true);
});

// ---------------------------------------------------------------------------------------------------- set-up
test('10.3.1: 40 POLLEN are always on the FIELD. An absent ROBOT\'s 4 go to the middle of its LOADING ZONE against the wall', async () => {
  const s = stub({ n: 1 }), P = s.staged.filter(b => b.kind === 'pollen'); assert.equal(P.length, 16, `preloads staged: ${P.length}`);
  for (const [a, n] of [['red', 4], ['blue', 8]]) { const z = F.zones.loading[a]; assert.equal(P.filter(b => b.pos.x > z.minX && b.pos.x < z.maxX && b.pos.z > z.minZ && b.pos.z < z.maxZ).length, n); }
});
test('G304 C, D, E, A: every shipped robot starts in contact with the wall, on its own side, clear of FLOWER and LOADING ZONE', () => {
  const bad = [], H = F.perimeter.inner;
  for (const spec of SPECS) for (const alliance of ['red', 'blue']) for (const slot of [1, 2]) {
    const [p] = lineUp(F, [{ spec, alliance, slot }]), c = Math.cos(p.yaw), s = Math.sin(p.yaw), pts = [], polys = [];
    for (const k of spec.colliders) { const q = k.rotY || 0, cq = Math.cos(q), sq = Math.sin(q), poly = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => { const x = i * k.h[0], z = j * k.h[2], X = k.c[0] + x * cq + z * sq, Z = k.c[2] - x * sq + z * cq; return { x: p.x + X * c + Z * s, z: p.z - X * s + Z * c }; }); polys.push(poly); pts.push(...poly); }
    for (const w of spec.drive.wheels) for (const i of [-1, 1]) for (const j of [-1, 1]) { const X = w.pos[0] + i * w.r, Z = w.pos[2] + j * w.width / 2; pts.push({ x: p.x + X * c + Z * s, z: p.z - X * s + Z * c }); }
    const gap = H - Math.max(...pts.map(q => Math.max(Math.abs(q.x), Math.abs(q.z)))), side = alliance === 'red' ? -1 : 1, id = `${spec.id} ${alliance}${slot}`;
    if (gap > 0.006) bad.push(`${id}: ${(gap * 1000).toFixed(0)} mm from the wall`); if (gap < -0.004) bad.push(`${id}: ${(-gap * 1000).toFixed(0)} mm inside the wall`);
    if (pts.some(q => q.x * side < -0.001)) bad.push(`${id}: over the centre line`); if (polys.some(q => overlaps(q, rectPoly(F.zones.loading[alliance])))) bad.push(`${id}: in the LOADING ZONE`);
  }
  assert.deepEqual(bad, []);
});
test('R102 / R105: 18 in cube at the start, 18 x 24 x 29 in afterwards', () => {
  const known = { 'swyft-itkan': 0.461 };   // soft intake spikes stand 3 mm out in the team's own CAD: reported, not a sim bug
  const bad = []; for (const s of SPECS) { const { l, w, h } = s.start?.dims || s.dims; if (l > (known[s.id] || 0.458) || w > 0.458 || h > 0.458) bad.push(`${s.id} ${l} x ${w} x ${h}`); } assert.deepEqual(bad, []);
});

// ---------------------------------------------------------------------------------------------------- HUMAN PLAYER
test('G426: one TIP earns one NECTAR. Asking twice must not hand in a second one and cost a MINOR', () => {
  const s = teleop(), m = s.match, h = m.humans.red; h.auto = false; s.robots.forEach((r, i) => at(r, 0, i * 0.5 - 0.75)); m.onTip('red');
  assert.equal(m.requestNectar('red'), true); assert.equal(m.requestNectar('red'), false, 'second request with one TIP credit was accepted'); s.run(6); assert.equal(h.nectarLeft, 4); assert.equal(m.score.blue.foulsFor, 0);
});
test('G426: credits add up, also from AUTO TIPS, and an opponent TIP earns nothing', () => {
  const s = stub(), m = s.match; m.start(); m.onTip('red'); m.onTip('red'); m.onTip('blue'); assert.deepEqual([m.humans.red.allowance, m.humans.blue.allowance], [2, 1]);
});

// ---------------------------------------------------------------------------------------------------- referee
test('G402: contact means contact. 10 mm of air on the opponents\' side is not a MAJOR', () => {
  const s = stub(), m = s.match; m.start(); at(s.robots[0], 0.8, 1); at(s.robots[2], 1.21, 1); s.run(1); assert.equal(m.score.blue.foulsFor, 0);
});
test('G402: robots with an open intake: a corner inside the mouth without touching is not contact', () => {
  const s = stub(), m = s.match, [a, , b] = s.robots; b.spec = { ...box, colliders: [{ c: [-0.12, 0.1, 0], h: [0.08, 0.1, 0.2] }, { c: [0.08, 0.1, -0.18], h: [0.12, 0.1, 0.02] }, { c: [0.08, 0.1, 0.18], h: [0.12, 0.1, 0.02] }], drive: { ...box.drive, wheels: [] } };
  a.spec = { ...box, colliders: [{ c: [0, 0.1, 0], h: [0.1, 0.1, 0.1] }], drive: { ...box.drive, wheels: [] } }; m.start(); at(b, 1.2, 1, Math.PI); at(a, 0.96, 1, 0); s.run(0.5); assert.equal(m.score.blue.foulsFor, 0);
});
test('G402: per MATCH, so at most one MAJOR per team', () => {
  const s = stub(), m = s.match; m.start(); at(s.robots[0], 0.8, 1); at(s.robots[2], 1.2, 1); s.run(1); at(s.robots[0], 0.2, 1); s.run(1); at(s.robots[0], 0.8, 1); s.run(1); assert.equal(m.score.blue.foulsFor, 20);
});
test('G407 box: REPEATED control of 5 or more is likely STRATEGIC even when each time is short', () => {
  const s = teleop(), r = s.robots[0]; for (let k = 0; k < 4; k++) { for (let i = 0; i < 5; i++) r.held.push(ball('pollen')); s.run(2.5); r.held.length = 0; s.run(1); }
  assert.equal(count(s, 'warning', 'G407'), 1); assert.equal(count(s, 'foul', 'G407'), 1); assert.equal(count(s, 'card', 'G407'), 1);
});
test('G417: LAUNCHING into an upward-facing CELL is the one allowed way to move a HIVE, the opponents\' CELL included', () => {
  const s = teleop(), r = s.robots[0], c = s.field.hives.blue.opening().center;
  for (let i = 0; i < 4; i++) { const from = { x: 0.32, y: 0.3, z: -1.4 }, t = 0.55, v = { x: 0, y: (c.y - from.y + 4.905 * t * t) / t, z: (c.z - from.z) / t }; const b = Object.assign(ball('pollen', from.x, from.z, from.y), { id: 50 + i, body: { linvel: () => v } }); s.balls.list.push(b); s.emit('shot', { robot: r.index, ball: b.id }); s.run(0.3); }
  assert.equal(count(s, 'foul', 'G417') + count(s, 'card', 'G417'), 0); assert.equal(count(s, 'warning', 'G417'), 0);
});
test('G417.F: ramming the frame again after the warning is STRATEGIC, also 20 s later', () => {
  const s = teleop(), r = s.robots[0], ram = (v = 2.8) => { at(r, -1.2, 0); r.vel.x = v; s.run(0.1); at(r, -0.826, 0); s.run(0.05); r.vel.x = 0; s.run(0.2); at(r, -1.4, 0); s.run(0.1); };
  ram(); assert.equal(count(s, 'warning', 'G417'), 1); s.run(20); ram(); assert.equal(count(s, 'foul', 'G417'), 1);
});
test('G417.A: closing speed of a square hit on the frame does not depend on where the robot touches the bar', () => {
  for (const z of [0, 0.1, 0.4]) { const s = teleop(), r = s.robots[0]; at(r, -1.2, z); r.vel.x = 1.8; s.run(0.1); at(r, -0.826, z); s.run(0.05); assert.equal(count(s, 'warning', 'G417'), 1, `z ${z}: 1.8 m/s head-on not noticed`); }
});
test('G419: without damage there is no violation. Hard contact alone never costs points', () => {
  const s = teleop(), [a, , b] = s.robots; for (let k = 0; k < 8; k++) { at(a, 0, 1.2); at(b, 0.8, 1.2); a.vel.x = 2.5; s.run(0.1); at(a, 0.395, 1.2); s.run(0.05); a.vel.x = 0; }
  assert.equal(count(s, 'foul', 'G419') + count(s, 'card', 'G419'), 0);
});
const tipOver = (s, a, b) => { // a keeps pushing b while it goes over
  at(a, 0, 1.2); at(b, 0.4, 1.2); b.quat = { x: 0, y: 0, z: Math.sin(0.35), w: Math.cos(0.35) }; s.run(1); b.quat = { x: 0, y: 0, z: Math.sin(0.8), w: Math.cos(0.8) }; s.run(0.3); at(a, -0.6, 1.2); s.run(1.5); b.quat = { x: 0, y: 0, z: 0, w: 1 }; s.run(0.3); };
test('G420: STRATEGIC tipping of an opponent that cannot drive any more is MAJOR + RED CARD', () => {
  const s = teleop(), m = s.match; tipOver(s, s.robots[0], s.robots[2]); assert.equal(m.score.blue.foulsFor, 20); assert.equal(m.log.find(l => l.type === 'card' && l.rule === 'G420')?.color, 'red');
});
test('G420: the penalty is per instance, not once per MATCH', () => {
  const s = teleop(), m = s.match; tipOver(s, s.robots[0], s.robots[2]); tipOver(s, s.robots[0], s.robots[3]); assert.equal(m.score.blue.foulsFor, 40);
});
test('Table 10-6: 15 s in violation of G421 = 6 MAJOR FOULS (18 s of PIN)', () => {
  const A = { pos: { x: 0, z: 0 } }, B = { pos: { x: 0.4, z: 0 } }, p = new PinCounter(A, B); let n = 0; for (let i = 0; i < 18.1 * 40; i++) n += p.update(1 / 40, 0, false); assert.equal(n, 6);
});
/** red pinner, blue pinned. (px,pz) pinner, (qx,qz) pinned; blue tries to drive with cmd. */
function pin(px, pz, qx, qz, { yaw = 0, cmd = { fwd: -1 }, push = { fwd: 1 }, t = 3.6 } = {}) {
  const s = teleop(), [a, , b] = s.robots; at(a, px, pz, yaw); at(b, qx, qz, yaw); s.hook = () => { Object.assign(b.cmd, cmd); Object.assign(a.cmd, push); }; s.run(t); return s;
}
test('G421: opponent held in a corner while the pinner itself slides along the wall', () => {
  const W = 1.5938; for (const off of [0, 0.03, -0.03]) { const s = pin(W - 0.4, W - Math.max(0, off), W, W - Math.max(0, -off)); assert.equal(count(s, 'foul', 'G421'), 1, `offset ${off}`); }
});
test('G421: opponent held against a wall, pinner off-centre', () => {
  for (const off of [0, 0.15, -0.15, 0.3]) { const s = pin(1.5938 - 0.4, 0.3 + off, 1.5938, 0.3); assert.equal(count(s, 'foul', 'G421'), 1, `offset ${off}`); }
});
test('G421: nose to nose along a wall is not a PIN, the robot can back away', () => {
  for (const off of [0.02, 0.1]) { const s = pin(-0.1, 1.5938 - off, 0.3, 1.5938); assert.equal(count(s, 'foul', 'G421'), 0, `offset ${off}`); }
});
test('G421: the count goes on while the robots stay within 2 ft, and needs no contact of its own to end early (A, B, C only)', () => {
  const s = pin(1.1938, 0.3, 1.5938, 0.3, { t: 2.6 }), [a, , b] = s.robots; s.hook = null; b.cmd.fwd = 0; at(a, 1.0, 0.3); s.run(1); assert.equal(count(s, 'foul', 'G421'), 1); at(a, 0.4, 0.3); s.run(3.2); assert.equal(s.match.rules.pins.length, 0);
});
test('G421.C needs a real PIN of the pinner; the count ends then', () => {
  const A = { pos: { x: 0, z: 0 } }, B = { pos: { x: 0.4, z: 0 } }, p = new PinCounter(A, B); p.update(1, 0, false); p.update(0.025, 0, true); assert.equal(p.over, true);
});

// ---------------------------------------------------------------------------------------------------- result
test('10.6.1 / T601: a RED CARD disqualifies the team for the MATCH (0 RP), the partner keeps its result', () => {
  const s = teleop(), m = s.match; m.rules.card('G408', s.robots[0], 'a'); m.rules.card('G407', s.robots[0], 'b'); s.run(123); assert.equal(m.phase, 'post');
  const dq = m.result.disqualified ?? m.result.dq; assert.deepEqual(dq && [...dq], [0]);
});
test('10.6.1: a direct RED CARD (G420) also counts as red in the stored result that event mode uses (2 = red), so the team is DISQUALIFIED', () => {
  const s = teleop(), m = s.match; tipOver(s, s.robots[0], s.robots[2]); s.run(123); assert.deepEqual([...m.result.disqualified], [0]); assert.ok(compactMatch(s).cards[0] >= 2, `stored as ${compactMatch(s).cards[0]} = yellow`);
});
test('practice reset clears the referee completely', () => {
  const s = stub({ mode: 'practice', opts: { practiceFouls: true } }), r = s.robots[0], ram = (v = 2.8) => { at(r, -1.2, 0); r.vel.x = v; s.run(0.1); at(r, -0.826, 0); s.run(0.05); r.vel.x = 0; s.run(0.1); at(r, -1.4, 0); s.run(0.1); };
  ram(); s.match.rules.reset(); s.match.log.length = 0; ram(); assert.equal(count(s, 'foul', 'G417'), 0); assert.equal(count(s, 'warning', 'G417'), 1);
});

// ---------------------------------------------------------------------------------------------------- real physics (short)
test('G403 / G404: a FLOWER arm does not finish its move after the ROBOT is off', async () => {
  const sim = await makeMatch({ specs: ['ph'], controllers: ['idle', 'idle', 'idle', 'idle'], patch: s => { s.flower = { ...(s.flower || {}), score: { height: 0.6, cycleS: 1.5 } }; return s; } }), m = sim.match, r = sim.robots[0], f = sim.field.flowers.find(f => f.wall === 'audience');
  m.start(); m.setPhase('teleop', 50); const cf = Math.max(...r.spec.colliders.map(b => b.c[0] + b.h[0])); r.reset({ x: f.pos.x, z: f.pos.z - cf - 0.063, yaw: -Math.PI / 2 });
  for (let i = 0; i < 0.6 * 240; i++) { r.cmd.flower = true; r.cmd.intake = 0; sim.step(); } assert.ok(r.carry, 'arm did not pick a ball up: test set-up'); const u = r.scoreArm;
  m.clock = 1e-6; sim.step(); assert.equal(m.phase, 'settle'); const inFlower = f.column().length; for (let i = 0; i < 1.4 * 240 && m.phase === 'settle'; i++) sim.step();
  const now = r.scoreArm; const placed = f.column().length > inFlower || sim.events.some(e => e.type === 'place'); sim.dispose(); assert.equal(placed, false, `arm went on from ${u.toFixed(2)} to ${now.toFixed(2)} and placed a ball after 0:00`);
});
/** Real physics: red pushes blue for t seconds, blue tries to leave. Returns the calls. */
async function realPin(red, blue, { rc = { fwd: 1 }, bc = { fwd: -0.4 }, t = 4.5, specs = ['robits', 'robits', 'vespa', 'vespa'] } = {}) {
  const sim = await makeMatch({ specs, controllers: ['idle', 'idle', 'idle', 'idle'] }), m = sim.match, [a, x, b, y] = sim.robots; m.start(); m.setPhase('teleop', 100);
  x.reset({ x: -1.2, z: -1.4, yaw: 0 }); y.reset({ x: 1.4, z: -1.4, yaw: 0 }); a.reset(red); b.reset(blue); let gap = 0;
  for (let i = 0; i < t * 240; i++) { Object.assign(a.cmd, rc); Object.assign(b.cmd, bc); sim.step(); }
  const n = m.log.filter(l => l.type === 'foul' && l.rule === 'G421').map(l => l.alliance), at = [a, b].map(r => `${r.pos.x.toFixed(2)},${r.pos.z.toFixed(2)},${(r.yaw * 57.3).toFixed(0)}`).join(' | '), pins = m.rules.pins.map(p => p.count.toFixed(1)); sim.dispose(); return { n, at, pins };
}
test('G421 with real robots: held against the side wall, in the corner, and against the HIVE frame', async () => {
  const out = {}; // red faces +x and pushes; blue faces the wall and backs up into red
  out.wall = await realPin({ x: 1.1, z: 0.1, yaw: 0 }, { x: 1.548, z: 0.1, yaw: 0 }); out.offset = await realPin({ x: 1.1, z: 0.2, yaw: 0 }, { x: 1.548, z: 0.1, yaw: 0 });
  out.corner = await realPin({ x: 1.1, z: 1.58, yaw: 0 }, { x: 1.548, z: 1.61, yaw: 0 }); out.frame = await realPin({ x: 1.32, z: 0, yaw: Math.PI }, { x: 0.876, z: 0, yaw: Math.PI });
  for (const [k, v] of Object.entries(out)) assert.deepEqual(v.n, ['red'], `${k}: ${JSON.stringify(v)}`);
});
test('G421 with real robots: a shoving match in the open or along a wall is not a PIN', async () => {
  const out = {}; out.open = await realPin({ x: 0.0, z: 1.1, yaw: 0 }, { x: 0.55, z: 1.1, yaw: Math.PI }, { bc: { fwd: 1 }, t: 4.2 }); out.along = await realPin({ x: -0.6, z: 1.55, yaw: 0 }, { x: -0.05, z: 1.55, yaw: Math.PI }, { bc: { fwd: 1 }, t: 4.2 });
  for (const [k, v] of Object.entries(out)) assert.deepEqual(v.n, [], `${k}: ${JSON.stringify(v)}`);
});
test('G402 with real robots: a real hit on the opponents\' side in AUTO is seen', async () => {
  const sim = await makeMatch({ specs: ['robits', 'robits', 'vespa', 'vespa'], controllers: ['idle', 'idle', 'idle', 'idle'] }), m = sim.match, [a, , b] = sim.robots; m.start(); a.reset({ x: 0.45, z: 1.2, yaw: 0 }); b.reset({ x: 1.2, z: 1.2, yaw: 0 });
  for (let i = 0; i < 480; i++) { a.cmd.fwd = 0.6; sim.step(); } const f = m.log.filter(l => l.type === 'foul').map(l => l.rule + l.alliance); sim.dispose(); assert.deepEqual(f, ['G402red']);
});
test('10.5 E: POLLEN is not put back on the FIELD after 0:00', async () => {
  const sim = await makeMatch({ specs: ['ph'], controllers: ['idle', 'idle', 'idle', 'idle'] }), m = sim.match; m.start(); m.setPhase('teleop', 4.6); const b = sim.balls.list.find(b => b.kind === 'pollen' && b.state === 'free' && b.pos.z > 1.7 && b.pos.x < -1.5);
  b.body.setTranslation({ x: -1.4, y: 0.1, z: 2.1 }, true); sim.step(); for (let i = 0; i < 30; i++) sim.step(); assert.equal(b.state, 'out'); while (m.phase === 'teleop') sim.step(); assert.equal(b.state, 'out'); while (m.phase === 'settle') sim.step(); const st = b.state, g = m.score.red.tele.garden; sim.dispose();
  assert.equal(st, 'out', `returned during the settle phase, GARDEN ${g}`);
});
test('10.3.1 / G304.G: every shipped robot holds its 4 preloads', async () => {
  const bad = []; for (let i = 0; i < SPECS.length; i += 4) { const ids = [0, 1, 2, 3].map(k => SPECS[(i + k) % SPECS.length].id), sim = await makeMatch({ specs: ids, controllers: ['idle', 'idle', 'idle', 'idle'] }); sim.robots.forEach(r => { if (r.held.length !== 4) bad.push(`${r.spec.id} ${r.held.length}`); }); assert.equal(sim.balls.list.filter(b => b.kind === 'pollen').length, 40); sim.dispose(); }
  assert.deepEqual(bad, []);
});
test('G421: a PIN that is over takes its squeeze with it, no second is charged twice', async () => {
  const { Rules } = await import('../src/game/rules.js'), mk = (index, alliance, x) => ({ index, alliance, pos: { x, z: 0, y: 0 }, vel: { x: 0, y: 0, z: 0 }, spec: { colliders: [] }, held: [] }), p = mk(0, 'red', 1.2), q = mk(1, 'blue', 1.6), o = mk(2, 'blue', 0.9), at = [];
  const sim = { robots: [p, q, o], emit() {}, field: { flowers: [], hives: {} }, balls: { list: [] }, time: 0 }, R = new Rules({ sim, phase: 'teleop', foulsEnabled: true, frameRails: [], scoring: { foul() {} }, note(type) { if (type === 'foul') at.push(Math.round(sim.time)); } });
  for (let i = 0; i < 40 * 14; i++) { const t = sim.time = i / 40; for (const x of R.pins) x.gap = 0; R.countPins(1 / 40, t > 12.2 && t < 12.7 ? [[p, q], [o, p]] : [[p, q]]); }   // the pinner is itself squeezed for half a second
  assert.deepEqual(at, [3, 6, 9, 12]);
});
test('G421: the pinner is told the seconds left until the next MAJOR', async () => {
  const { pinLeft } = await import('../src/game/rules.js');
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(pinLeft), [2, 1, 0, 2, 1, 0, 2]);
});
