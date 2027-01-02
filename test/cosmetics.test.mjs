// Hats: every hat of every set on every robot fits, is only a picture, and changes nothing in a match. New hats are covered without a change here.
// node tools/cosmetics/index.mjs after adding hats; node --import ./test/loader.mjs --test test/cosmetics.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import * as THREE from 'three';
import { ROOM } from '../src/cosmetics/kit.js';
import { SIZE, room } from '../src/cosmetics/frame.js';
import { MOUNTS } from '../src/cosmetics/mounts.js';
import { ITEMS } from '../src/cosmetics/sets.js';
import { dress, covers, sights, place } from '../src/cosmetics/wear.js';
import { HATS } from '../src/cosmetics/list.js';
import * as L from '../src/progress/looks.js';
import { faults } from '../tools/cosmetics/check.js';
import { files } from '../tools/cosmetics/index.mjs';
import { measure, wrong, ROBOTS } from '../tools/cosmetics/fit.mjs';
import { robotModel } from '../tools/cosmetics/model.mjs';
import { RobotView } from '../src/render/robotView.js';
import { makeMatch, loadSpec } from './game-run.mjs';
import { mark } from './same/play.mjs';

const root = path.resolve(import.meta.dirname, '..'), wear = k => ({ hat: HATS[k % HATS.length][0] });

test('list.js and sets.js are those of the sets', async () => {
  for (const [f, t] of Object.entries(await files())) assert.equal(fs.readFileSync(path.join(root, 'src/cosmetics', f), 'utf8'), t, f + ' is old: node tools/cosmetics/index.mjs');
  assert.deepEqual(HATS.map(x => x[0]), ITEMS.map(i => i.id));
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'src/cosmetics/list.js'), 'utf8'), /^import /m, 'the server reads it');
});

test('every hat keeps the rules; ids are unique; names in both languages', () => {
  assert.ok(ITEMS.length >= 58, ITEMS.length + ' hats'); assert.deepEqual(SIZE, ROOM.hat.size); assert.equal(new Set(ITEMS.map(i => i.id)).size, ITEMS.length); assert.ok(ITEMS.every(i => i.slot === 'hat' && i.name && i.vi));
  assert.deepEqual(ITEMS.flatMap(i => faults(i, ITEMS).faults.map(f => i.id + ': ' + f)), []);
});

test('every robot has a place for the hat: high up, aslant, at full size or larger (a little less where a robot has no room: tight)', () => {
  for (const id of ROBOTS) { const m = MOUNTS[id]; assert.ok(m && m.s >= (m.tight ? .8 : 1), id); assert.ok(m.lean.some(a => a) && m.lean.every(a => Math.abs(a) <= 25), id); assert.ok(room(m.at, m.s)[1][1] > loadSpec(id).dims.h * (m.tight ? .6 : .85), id + ' high up'); }
});

for (const id of ROBOTS) test(`${id}: every hat rests on the robot, and none is in the way of a moving part, a ball or a plate`, async () => {
  const bad = []; for (const item of ITEMS) { const r = await measure(item, id); assert.ok(r, item.id); bad.push(...wrong(r).map(w => `${item.id} ${w}`)); } assert.deepEqual(bad, []);
});

test('the proof can fail: a room in the robot, on a wheel, above the shooter or before the intake is found', async () => {
  const model = await robotModel('vespa'), at = (x, y, z) => [[x - .04, y - .04, z - .04], [x + .04, y + .04, z + .04]], sh = model.spec.shooter;
  assert.ok(model.balls.count(...at(sh.exit[0], sh.exit[1] + .15, 0)) > 0, 'above the shooter'); assert.ok(model.balls.count(...at(model.spec.intake.mouth.c[0] + .1, .04, 0)) > 0, 'in front of the intake');
  assert.ok(model.moving.count(...at(...model.spec.drive.wheels[0].pos)) > 0, 'a wheel'); assert.ok(model.still.count(...at(0, .1, 0)) > 0, 'inside');
  const m = MOUNTS.vespa, was = m.at; try { m.at = [was[0], was[1] + .05, was[2]]; assert.match(wrong(await measure(ITEMS[0], 'vespa')).join(), /floats/); m.at = [was[0] - .12, was[1], was[2]]; assert.match(wrong(await measure(ITEMS[0], 'vespa')).join(), /moving part|balls/); } finally { m.at = was; }
});

test('looks: no hat until chosen; only known ids; old choices stay as they were', () => {
  const free = { plate: 'plain', accent: 'none', trail: 'none', tip: 'none' }, hat = HATS[0][0];
  assert.deepEqual(L.cleanLook({ plate: 'comb' }), { ...free, plate: 'comb' }); assert.deepEqual(L.cleanLook({ hat: 'nope', face: hat }), free); assert.deepEqual(L.cleanLook({ hat }), { ...free, hat });
  assert.ok(!L.isPlainLook({ hat })); assert.ok(L.isPlainLook({ hat: {} }));
  const store = new Map(); globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  L.wear('hat', hat); assert.deepEqual(L.wearing(), { ...free, hat }); L.wear('hat', 'none'); assert.deepEqual(L.wearing(), free);
  L.random(() => .999); assert.equal(L.wearing().hat, HATS.at(-1)[0]); L.random(() => 0); assert.deepEqual(L.wearing(), free); delete globalThis.localStorage;
});

test('a match with a hat on every robot is the same match, to the last bit', async () => {
  const play = async dressed => {
    const specs = [...ROBOTS, ROBOTS[0]], sim = await makeMatch({ specs, seed: 7 }), marks = [];
    const views = dressed ? sim.robots.map((r, i) => { const v = new RobotView(loadSpec(specs[i])); return { v, worn: dress(v, wear(i * 11), { own: i === 0 }) }; }) : [];
    const cam = new THREE.PerspectiveCamera(); cam.position.set(-2.6, 1.6, .5); sim.match.start();
    for (let s = 0; s < 240 * 40; s++) { sim.step(); sim.drainEvents(); if (s % 4 === 0) views.forEach(({ v, worn }, i) => { v.pose(sim.robots[i].pos, new THREE.Quaternion()); v.telemetry(sim.robots[i].telemetry); v.group.updateMatrixWorld(true); worn.frame(sim.time, cam, 'driver'); }); if (s % 480 === 0) marks.push(mark(sim, { n: 0, last: 0, events: 0 }).join('')); }
    if (dressed) { const ray = new THREE.Raycaster(); for (const { v, worn } of views) { assert.ok(worn.any); let meshes = 0; worn.root.traverse(o => { if (o.isMesh) { meshes++; assert.ok(!o.castShadow); } }); assert.ok(meshes >= 1 && meshes <= 4, meshes + ' meshes'); v.group.updateMatrixWorld(true); const c = new THREE.Box3().setFromObject(worn.root).getCenter(new THREE.Vector3()); ray.set(c.clone().add(new THREE.Vector3(0, 2, 0)), new THREE.Vector3(0, -1, 0)); assert.deepEqual(ray.intersectObject(worn.root, true), []); } }
    return marks;
  };
  const bare = await play(false); assert.ok(bare.length >= 20); assert.deepEqual(await play(true), bare);
});

test('the match, the replays and the lists know nothing of hats', () => {
  const walk = d => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]);
  for (const f of ['src/sim', 'src/game', 'src/replay', 'src/ranked', 'src/board'].flatMap(walk).filter(f => f.endsWith('.js'))) assert.doesNotMatch(fs.readFileSync(path.join(root, f), 'utf8'), /cosmetics\/|progress\/looks|\bHATS\b/, f);
});

test('the driver: a hat that would hide balls or the FIELD is found and turns see-through, on each robot', () => {
  let some = false;
  for (const id of ROBOTS) {
    const spec = loadSpec(id), t = sights(spec), wall = [[[.3, 0, -.4], [.32, .6, .4]]], behind = [[[-.34, 0, -.1], [-.32, .1, .1]]];
    assert.ok(covers([2.5, .8, 0], wall, spec, t), id + ' wall in front'); assert.ok(!covers([2.5, .8, 0], behind, spec, t), id + ' low thing behind');
    const worn = dress(new RobotView(spec), wear(0), { own: true }), cam = new THREE.PerspectiveCamera(), faint = () => { const all = []; worn.root.traverse(o => { if (o.isMesh) all.push(o.material.transparent && o.material.opacity < .4); }); assert.ok(all.every(x => x === all[0])); return all[0]; };
    worn.frame(1, cam, 'robot'); assert.ok(!worn.root.visible, 'not in the camera on the robot');
    cam.position.set(-1.15, .82, 0); worn.frame(2, cam, 'chase'); assert.ok(worn.root.visible); const low = faint(); assert.equal(worn.faded, low); assert.equal(low, covers([-1.15, .82, 0], place(ITEMS[0], id).boxes, spec, t), id + ': see-through in the chase camera only where it hides something'); some ||= low;
    cam.position.set(3, 1, 0); for (let i = 3; i < 20; i++) worn.frame(i, cam, 'driver'); assert.ok(!faint(), id + ': solid from the front'); worn.frame(20, cam, 'top', false); assert.ok(!worn.root.visible, 'plain picture'); worn.dispose();
  }
  assert.ok(some, 'one robot at least has a hat that must fade');
});
