// FIELD tests. Run: node --import ./test/loader.mjs test/field.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { miniSim, inHive, fieldData, DT, G, RAPIER } from './field-helper.mjs';
import { GROUP } from '../src/shared/constants.js';

const V0 = { x: 0, y: 0, z: 0 };
const cpu = () => process.cpuUsage().user / 1e3;                 // ms, not disturbed by other processes
const flipHive = h => { const a = h.angle; h.angle = -a; h.upSide = -h.upSide; h.stableSide = -h.stableSide; h.body.setRotation({ x: Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) }, true); };
const toss = (s, h, kind, hard) => {                             // a hand toss through the opening
  const sp = hard ? 1.2 + 1.2 * s.rng() : 0.3;
  return s.balls.spawn(kind, inHive(h, (s.rng() - .5) * .36, .10 + .06 * s.rng(), .44 + .08 * s.rng()), { x: (s.rng() - .5) * .4 * sp, y: -.6 * sp, z: -h.upSide * .8 * sp }, { fresh: true });
};
async function calib({ alliance, flip, n, p, seed, mode = 'official' }) {
  const s = await miniSim({ stage: false, seed, hiveCalibration: mode }), h = s.field.hives[alliance];
  if (flip) flipHive(h);
  const kinds = [...Array(n).fill(alliance === 'red' ? 'nectarRed' : 'nectarBlue'), ...Array(p).fill('pollen')];
  let early = false, t0 = 0, tTip = null;
  kinds.forEach((k, i) => { if (early) return; toss(s, h, k, seed % 3 !== 0); t0 = s.time; if (i < kinds.length - 1) { s.run(1.5); early = h.tips > 0; } });
  let maxBounce = 0;
  s.run(11, () => { if (h.tips && tTip === null) tTip = s.time - t0; if (h.tips) maxBounce = Math.max(maxBounce, 0); });
  const r = { early, tips: h.tips, time: tTip, events: s.events.filter(e => e.type === 'hiveTip').length, settled: Math.abs(Math.abs(h.angle) - h.stop) < .003, left: h.contents(-h.upSide).length, emptied: s.balls.list.every(b => !h.inCell(b.pos, 1) && !h.inCell(b.pos, -1)) };
  s.world.free(); return r;
}

test('official HIVE calibration, settled balls, both hives, both sides', async () => {
  for (const alliance of ['red', 'blue']) for (const flip of [false, true]) for (const [n, p, tips] of [[3, 2, 0], [3, 3, 1], [0, 7, 0], [0, 8, 1]]) for (const seed of [1, 2, 3]) {
    const r = await calib({ alliance, flip, n, p, seed }), id = `${alliance}${flip ? ' flipped' : ''} ${n}N+${p}P seed ${seed}`;
    assert.equal(r.early, false, id + ' tipped early'); assert.equal(r.tips, tips, id); assert.equal(r.events, tips, id + ' events'); assert.ok(r.settled, id + ' at a stop');
    if (tips) assert.ok(r.emptied, id + ' poured out');
    if (seed === 1) console.log(`  ${id}: ${tips ? `tip ${r.time.toFixed(2)} s after the last toss` : 'no tip'}`);
  }
});
test("'loose' calibration: 6 POLLEN hold, 7 tip", async () => {
  for (const alliance of ['red', 'blue']) for (const [p, tips] of [[6, 0], [7, 1]]) {
    const r = await calib({ alliance, n: 0, p, seed: 2, mode: 'loose' }); assert.equal(r.tips, tips, `${alliance} ${p}P`);
    if (tips) console.log(`  loose ${alliance} 7P: ${r.time.toFixed(2)} s`);
  }
});
test('a knocked, nearly full CELL reads stable again while it creeps back', async () => {
  const s = await miniSim({ stage: false, seed: 1 }), h = s.field.hives.red; for (let i = 0; i < 6; i++) { toss(s, h, 'pollen', false); s.run(1); }
  h.body.applyTorqueImpulse({ x: .05, y: 0, z: 0 }, true); let run = 0, worst = 0, low = 1; s.run(8, () => { low = Math.min(low, h.angle / h.stop); run = h.state === 'tipping' ? run + DT : 0; worst = Math.max(worst, run); });
  assert.equal(h.tips, 0); assert.equal(h.state, 'stable'); assert.equal(h.upSide, 1); assert.ok(low < .985, 'the knock moved it'); assert.ok(worst < 1.5, 'labelled tipping for ' + worst); s.world.free();
});
test('a wavering HIVE scores once per real state change', async () => {
  const s = await miniSim({ stage: false }), h = s.field.hives.red;
  s.run(.3); h.body.applyTorqueImpulse({ x: .25, y: 0, z: 0 }, true);   // shove that is not enough to cross over
  s.run(6); assert.equal(h.tips, 0); assert.equal(h.upSide, 1); assert.equal(h.state, 'stable');
  h.body.applyTorqueImpulse({ x: 1.2, y: 0, z: 0 }, true); s.run(5); assert.equal(h.tips, 1); assert.equal(h.upSide, -1); assert.equal(h.state, 'stable');
  let maxBack = 0; h.body.applyTorqueImpulse({ x: -1.2, y: 0, z: 0 }, true); s.run(5, () => { if (h.tips === 2) maxBack = Math.max(maxBack, h.contactAngle - h.angle); });
  assert.equal(h.tips, 2); assert.ok(maxBack < .02, 'no bounce back past the damper'); s.world.free();
});
test('staged field is stable for 30 s, right counts', async () => {
  const s = await miniSim({}); s.run(3);
  const L = s.balls.list; assert.equal(L.length, 40); assert.equal(s.balls.count('pollen', 'free'), 24); assert.equal(s.balls.count('nectarRed', 'staged'), 5); assert.equal(s.balls.count('nectarBlue', 'free'), 3);
  const p0 = L.map(b => ({ ...b.pos })); s.run(30);
  const drift = Math.max(...L.map((b, i) => Math.hypot(b.pos.x - p0[i].x, b.pos.y - p0[i].y, b.pos.z - p0[i].z)));
  console.log(`  max drift ${(drift * 1000).toFixed(3)} mm, sleeping ${L.filter(b => b.state === 'free' && b.body.isSleeping()).length}/30`);
  assert.ok(drift < .001); assert.equal(s.events.length, 0);
  assert.equal(s.field.hives.red.contents().length, 3); assert.equal(s.field.hives.blue.contents().length, 3); assert.equal(s.field.hives.red.upSide, 1); assert.equal(s.field.hives.blue.upSide, -1);
  for (const f of s.field.flowers) { assert.equal(f.column().length, 4); assert.ok(f.bottomBall()); }
  const Z = s.field.zones, inG = z => L.filter(b => b.kind === 'pollen' && s.field.inZone(b.pos, b.r, z)).length;
  assert.equal(inG(Z.garden.red), 4); assert.equal(inG(Z.garden.blue), 4); s.world.free();
});
const sweep = (s, f, dir) => {                                    // a finger that pushes the bottom ball out sideways (field check 2.9)
  const n = f.normal, t = { x: -n.z * dir, z: n.x * dir }, a = Math.atan2(-t.z, t.x) / 2;
  const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setGravityScale(0).lockRotations().setCanSleep(false)
    .setTranslation(f.pos.x + n.x * .012 - t.x * .085, .045, f.pos.z + n.z * .012 - t.z * .085).setRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) }));
  s.world.createCollider(RAPIER.ColliderDesc.cuboid(.005, .030, .022).setMass(3).setFriction(.3).setCollisionGroups((4 << 16) | 2), body);
  s.run(.4, () => body.setLinvel({ x: t.x * .6, y: 0, z: t.z * .6 }, true));
  s.world.removeRigidBody(body); s.run(.8);
};
test('FLOWER drains from the bottom ring, column drops, NECTAR stays (field check 2.8-2.10)', async () => {
  for (const id of [0, 1, 2, 3]) {
    const s = await miniSim({}), f = s.field.flowers[id]; s.run(.5);
    const n = []; for (let k = 0; k < 4; k++) { sweep(s, f, k % 2 ? 1 : -1); n.push(f.column().length); }
    assert.ok(n[0] === 3, `first sweep leaves 3 (${n})`); assert.ok(n[3] <= 1, `four sweeps empty it (${n})`); if (!id) console.log('  column after each sweep', n.join(' '));
    // 2 POLLEN + NECTAR + 2 POLLEN dropped in through the top
    for (const b of f.column()) s.balls.remove(b);
    const T = f.topOpening, drop = k => {                           // a POLLEN dropped into an empty FLOWER can bounce out of the bottom: try again
      const want = f.column().length + 1;
      for (let i = 0; i < 6 && f.column().length < want; i++) { s.balls.spawn(k, { x: T.x + (s.rng() - .5) * .012, y: T.y, z: T.z + (s.rng() - .5) * .012 }, V0, { fresh: true }); s.run(1.4); }
    };
    drop('pollen'); drop('pollen'); drop('nectarRed'); assert.equal(f.column().length, 3); sweep(s, f, 1); sweep(s, f, -1); s.run(1);
    const c = f.column(); assert.equal(c.length, 1, 'both POLLEN out'); assert.equal(c[0].kind, 'nectarRed'); assert.ok(c[0].pos.y > .10 && c[0].pos.y < .135, 'NECTAR rests on the middle ring ' + c[0].pos.y);
    drop('pollen'); drop('pollen'); assert.equal(f.scoringBalls().length, 3); assert.equal(f.scoringBalls()[0].kind, 'nectarRed'); s.world.free();
  }
});
test('no tunnelling at 12 m/s: CELL from inside and outside, wall, tile', async () => {
  const s = await miniSim({ stage: false, seed: 5 }), h = s.field.hives.red; let leaks = 0, N = 0;
  for (let k = 0; k < 160; k++) {
    const b = s.balls.spawn(k % 2 ? 'pollen' : 'nectarRed', inHive(h, (s.rng() - .5) * .3, .05 + .08 * s.rng(), .33 + .1 * s.rng()), V0, { fresh: true });
    const d = [s.rng() - .5, s.rng() - .5, -s.rng() * h.upSide], m = Math.hypot(...d) / 12; b.body.setLinvel({ x: d[0] / m, y: d[1] / m, z: d[2] / m }, true); N++;
    for (let i = 0, off = 0; i < 120; i++) {                       // off = consecutive steps with the centre in/behind a wall (one or two at impact are solver penetration)
      const up = h.upSide; s.step(); if (h.toLocal(b.pos).z * up > .5) break;
      off = h.inCell(b.pos, up) ? 0 : off + 1; if (off > 6) { leaks++; break; }
    }
    s.balls.remove(b);
  }
  for (let k = 0; k < 160; k++) {                                 // from outside at the walls: must never appear inside
    const a = s.rng() * 6.283, from = inHive(h, Math.cos(a) * .55, .14 + Math.sin(a) * .55, .26 + .2 * s.rng()), to = inHive(h, 0, .12, .38);
    const d = [to.x - from.x, to.y - from.y, to.z - from.z], m = Math.hypot(...d) / 12;
    const b = s.balls.spawn('pollen', from, { x: d[0] / m, y: d[1] / m, z: d[2] / m }, { fresh: true }); N++;
    for (let i = 0; i < 30; i++) { s.step(); if (h.inCell(b.pos, h.upSide) && h.toLocal(b.pos).z * h.upSide < .5) { leaks++; break; } }
    s.balls.remove(b);
  }
  for (let k = 0; k < 160; k++) {
    const a = s.rng() * 6.283, b = s.balls.spawn('pollen', { x: Math.cos(a) * 1.2, y: .05 + .18 * s.rng(), z: Math.sin(a) * 1.2 }, { x: Math.cos(a) * 12, y: k % 3 ? 0 : -6, z: Math.sin(a) * 12 }, { fresh: true }); N++;
    s.run(.2); if ((Math.max(Math.abs(b.pos.x), Math.abs(b.pos.z)) > 1.80 && b.pos.y < .27) || b.pos.y < .03) leaks++; s.balls.remove(b);
  }
  console.log(`  ${N} shots, ${leaks} leaks`); assert.equal(leaks, 0); s.world.free();
});
test('energy sanity and flight', async () => {
  const s = await miniSim({ stage: false }), E = b => { const v = b.body.linvel(); return .5 * (v.x ** 2 + v.y ** 2 + v.z ** 2) + G * b.pos.y; };
  const b = s.balls.spawn('pollen', { x: -1, y: 1.5, z: 1 }, V0); let peak = 0, hit = false, prev = E(b), gain = 0;
  s.run(3, () => { const e = E(b); gain = Math.max(gain, e - prev); prev = e; if (b.pos.y < .045) hit = true; else if (hit) peak = Math.max(peak, b.pos.y); });
  console.log(`  1.5 m drop on tile rebounds to ${peak.toFixed(3)} m`); assert.ok(gain < .15, 'energy gain ' + gain); assert.ok(peak > .25 && peak < .55);
  // rolling: 0.08-0.10 m/s2 on film -> 1.25-1.56 m from 0.5 m/s
  const r = s.balls.spawn('pollen', { x: -1.6, y: .0357, z: 1.3 }, { x: .5, y: 0, z: 0 }); r.body.setAngvel({ x: 0, y: 0, z: -.5 / .0355 }, true); s.run(8); console.log(`  0.5 m/s roll travels ${(r.pos.x + 1.6).toFixed(2)} m`); assert.ok(r.pos.x + 1.6 > 1.1 && r.pos.x + 1.6 < 1.65);
  // drag shortens and backspin lifts a 7 m/s shot
  const fly = w => { const q = s.balls.spawn('pollen', { x: -1.5, y: .4, z: -1.2 }, { x: 4.6, y: 5.3, z: 0 }); q.body.setAngvel({ x: 0, y: 0, z: w }, true); let top = 0; s.run(.8, () => { top = Math.max(top, q.pos.y); }); const x = q.pos.x; s.balls.remove(q); return { x, top }; };
  const a = fly(0), c = fly(150); console.log(`  7 m/s shot: apex ${a.top.toFixed(2)} m, with 150 rad/s backspin ${c.top.toFixed(2)} m (vacuum 1.83 m)`); assert.ok(a.top < 1.83 && c.top > a.top); s.world.free();
});
test('balls that leave come back (POLLEN) or wait for the DRIVE TEAM (NECTAR)', async () => {
  const s = await miniSim({ stage: false, pollenReturnDelay: 2 });
  const p = s.balls.spawn('pollen', { x: 1.5, y: .5, z: .3 }, { x: 5, y: 1, z: 0 }), n = s.balls.spawn('nectarBlue', { x: 1.5, y: .5, z: -.3 }, { x: 5, y: 1, z: 0 });
  s.run(1.5); assert.equal(p.state, 'out'); assert.equal(n.state, 'out'); assert.equal(s.events.filter(e => e.type === 'ballOut').length, 2);
  const far = s.balls.spawn('pollen', { x: 1.5, y: 1, z: 0 }, { x: 9, y: 3, z: 0 }, { fresh: true }); let ghost = false;
  s.run(2.2, () => { if (far.state === 'out' && Math.abs(far.pos.x) < 1.8) ghost = true; }); assert.equal(ghost, false, 'an out ball never shows up on the FIELD');
  s.run(3); assert.equal(p.state, 'free'); assert.ok(p.pos.x < 1.79 && p.pos.y < .3); assert.equal(n.state, 'out');
  assert.equal(s.balls.spawn('nectarBlue', { x: 1.6, y: .1, z: .8 }), n, 'spawn re-uses the parked NECTAR'); s.run(.5); assert.equal(n.state, 'free'); s.world.free();
});
test('start poses are legal (G304) for an 18 in robot', () => {
  const F = fieldData, R = .2286, hit = (s, z) => s.x + R > z.minX && s.x - R < z.maxX && s.z + R > z.minZ && s.z - R < z.maxZ;
  for (const s of [...F.startPoses, ...F.startPoseAlternatives]) {
    const sg = s.alliance === 'red' ? -1 : 1; assert.ok(sg * s.x - R >= 0, 'own side'); assert.ok(Math.abs(Math.max(Math.abs(s.x), Math.abs(s.z)) + R - F.perimeter.inner) < .001, 'touches the wall');
    assert.ok(!hit(s, F.zones.loading[s.alliance])); for (const f of F.flowers) assert.ok(Math.abs(s.x - f.pos[0]) > R + .076 || Math.abs(s.z - f.pos[2]) > R + .067, 'clear of ' + f.id);
  }
});
test('reset() restores the pre-match field', async () => {
  const s = await miniSim({}), F = s.field; s.run(1); const ref = s.balls.list.map(b => b.kind + b.state).join();
  for (const a of ['red', 'blue']) F.hives[a].body.applyTorqueImpulse({ x: 1.2 * F.hives[a].upSide, y: 0, z: 0 }, true);
  s.run(5); assert.equal(F.hives.red.tips + F.hives.blue.tips, 2);
  s.balls.capture(s.balls.list[0], 0); F.reset(); s.run(4);
  assert.equal(s.balls.list.map(b => b.kind + b.state).join(), ref);
  for (const a of ['red', 'blue']) { const h = F.hives[a]; assert.equal(h.tips, 0); assert.equal(h.state, 'stable'); assert.equal(h.upSide, fieldData.hive.start[a]); assert.equal(h.contents().length, 3); }
  for (const f of F.flowers) assert.equal(f.column().length, 4); s.world.free();
});
test('deterministic', async () => {
  const run = async () => { const s = await miniSim({ seed: 9 }); for (let i = 0; i < 12; i++) { s.balls.spawn('pollen', { x: -.32 + (s.rng() - .5) * .3, y: 2, z: .5 }, { x: 0, y: 0, z: -.4 }, { fresh: true }); s.run(.4); } s.run(4); const k = JSON.stringify(s.balls.list.map(b => b.pos)) + s.field.hives.red.angle + s.field.hives.red.tips; s.world.free(); return k; };
  assert.equal(await run(), await run());
});
test('timing: 56 balls', async () => {
  const s = await miniSim({}); for (let i = 0; i < 16; i++) s.balls.spawn('pollen', { x: -1 + .13 * i, y: .6, z: 1.2 }, { x: 0, y: 0, z: -2 });
  const stir = () => { if (s.steps % 60 === 0) for (const b of s.balls.list) if (b.state === 'free' && b.pos.y < .1) b.body.applyImpulse({ x: (s.rng() - .5) * .06, y: .02, z: (s.rng() - .5) * .06 }, true); };
  s.run(2, stir); const m = [], q = []; for (let k = 0; k < 8; k++) { const t = cpu(); s.run(1, stir); m.push((cpu() - t) / 240); }
  s.run(8); for (let k = 0; k < 8; k++) { const t = cpu(); s.run(1); q.push((cpu() - t) / 240); }
  const med = a => a.sort((x, y) => x - y)[a.length >> 1]; console.log(`  ms/step (CPU): everything moving median ${med(m).toFixed(3)} min ${m[0].toFixed(3)}; at rest median ${med(q).toFixed(3)}`); assert.ok(m[0] < .6); s.world.free();
});
