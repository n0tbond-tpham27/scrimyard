// node --import ./test/loader.mjs --test test/ghost.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import * as Ghost from '../src/progress/ghost.js';
const disk = new Map(); let full = false;
globalThis.localStorage = { getItem: k => disk.get(k) ?? null, setItem: (k, v) => { if (full) throw Error('full'); disk.set(k, String(v)); }, removeItem: k => disk.delete(k) };
const make = (info, value = 20) => { const g = new Ghost.GhostRecorder({ drill: '', seed: 0, robot: 'vespa', variant: '', alliance: 'red', ...info }), truth = []; for (let k = 0; k < (info.rounds || 1); k++) { if (k) g.next(); for (let i = 0; i <= 400; i++) { const t = i / 20, p = { x: Math.sin(t * .7 + k) * 1.4, z: Math.cos(t * .5) * 1.3 }, yaw = Math.atan2(Math.sin(t), Math.cos(t)); g.add(t, p, yaw); truth.push([k, t, p, yaw]); } } return { ghost: g.done({ value, time: value, name: 'Mai 36789' }), truth }; };

// what a player of the older version has saved: a drill ghost and a practice ghost inside the progress document
const old = [make({ kind: 'drill', drill: 'cycle', seed: 123456, rounds: 3 }), make({ kind: 'practice' })].map(({ ghost }, i) => ({ id: 'g' + i, name: 'You', key: Ghost.ghostKey(ghost), code: Ghost.encode(ghost), value: ghost.value, at: i, src: 'me' }));
disk.set('biobuzz-drive.progress.v1', JSON.stringify({ v: 1, ghosts: old }));
const Ghosts = await import('../src/progress/ghostStore.js');

test('ghost code: text round trip within 1 cm and 3 degrees, damaged text is refused', () => {
  const { ghost, truth } = make({ kind: 'drill', drill: 'cycle', seed: 123456, rounds: 3 }), code = Ghost.encode(ghost), d = Ghost.decode(`look at this\n${code.replace(/(.{70})/g, '$1\n')}\n`); assert.equal(d.segs.length, 3); assert.equal(d.name, 'Mai 36789');
  for (const [k, t, p, yaw] of truth) { const q = Ghost.poseAt(d, k, t); assert.ok(Math.hypot(q.x - p.x, q.z - p.z) < .012); assert.ok(Math.abs(Math.sin(q.yaw - yaw)) < .06); }
  assert.throws(() => Ghost.decode('hello'), /No ghost code/); assert.throws(() => Ghost.decode(code.slice(0, 200) + code.slice(210)), /not complete/); assert.throws(() => Ghost.decode(code.replace('SG1', 'SG2')), /newer/);
});
test('old saved ghosts load again, also after the progress document is written anew', () => {
  disk.set('biobuzz-drive.progress.v1', JSON.stringify({ v: 2, best: {}, seen: {} }));
  assert.deepEqual(Ghosts.list().map(e => e.id), ['g0', 'g1']); assert.equal(Ghosts.mine('practice').value, 20); assert.equal(Ghosts.mine('cycle:123456').segs.length, 3);
});
test('the copy of the old document is read when nothing else holds the ghosts', () => {
  disk.delete(Ghosts.KEY); disk.set('biobuzz-drive.progress.v1.old', JSON.stringify({ v: 1, ghosts: old })); assert.equal(Ghosts.list().length, 2);
  for (const e of Ghosts.list()) Ghosts.remove(e.id); assert.equal(Ghosts.list().length, 0, 'deleted ghosts do not come back');
});
test('your newest run replaces your own, friends stay; each robot has its own race ghost; no room says so', () => {
  const race = (robot, v) => make({ kind: 'drill', drill: 'race', seed: 3, robot }, v).ghost;
  Ghosts.save(race('vespa', 50)); Ghosts.save(race('other', 60)); Ghosts.save(race('vespa', 40), 'friend'); Ghosts.save(race('vespa', 45));
  assert.equal(Ghosts.list().length, 3); assert.equal(Ghosts.mine('race:3:vespa').value, 45); assert.equal(Ghosts.mine('race:3:other').value, 60);
  full = true; assert.equal(Ghosts.save(race('vespa', 30)), false); full = false;
});
test('playback: rounds one after another, and turned for the other ALLIANCE', () => {
  const g = make({ kind: 'drill', drill: 'cycle', seed: 1, rounds: 2 }).ghost; assert.equal(Ghost.runLength(g), 40);
  assert.deepEqual(Ghost.poseOver(g, 22.5), Ghost.poseAt(g, 1, 1)); const p = Ghost.poseOver(g, 3), q = Ghost.fromSide(p, true); assert.ok(q.x === -p.x && q.z === -p.z); assert.equal(Ghost.fromSide(p, false), p);
});
