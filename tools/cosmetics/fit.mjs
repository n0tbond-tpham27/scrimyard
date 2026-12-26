// Does every hat fit every robot? node tools/cosmetics/fit.mjs [--pictures DIR [--pick id,id,...]]
// measure() is what test/cosmetics.test.mjs asks too. Pictures: every robot with eight hats from the front and one from the player's camera (Chrome).
import fs from 'node:fs';
import * as THREE from 'three';
import { robotModel, V, LO, N } from './model.mjs';
import { MOUNTS } from '../../src/cosmetics/mounts.js';
import { place } from '../../src/cosmetics/wear.js';
import { SIZE } from '../../src/cosmetics/frame.js';
export const ROBOTS = JSON.parse(fs.readFileSync(new URL('../../assets/robots/index.json', import.meta.url))); // every robot of the game, new ones too
export const SINK = .036; // so far the robot may stand up into a hat: under it, out of sight, like a head
const fats = new Map(), cube = p => { const i = Math.floor((p.x - LO[0]) / V), j = Math.floor((p.y - LO[1]) / V), k = Math.floor((p.z - LO[2]) / V); return i >= 0 && j >= 0 && k >= 0 && i < N[0] && j < N[1] && k < N[2] ? (i * N[1] + j) * N[2] + k : -1; };
/** a grid with one more cube (4 mm) on every side */
function fat(grid) {
  if (fats.has(grid)) return fats.get(grid); const [X, Y, Z] = N, a = grid.a, out = new Uint8Array(a.length), step = [0, Y * Z, -Y * Z, Z, -Z, 1, -1];
  for (let i = 1; i < X - 1; i++) for (let j = 1; j < Y - 1; j++) for (let k = 1; k < Z - 1; k++) { const c = (i * Y + j) * Z + k; if (a[c]) for (const d of step) out[c + d] = 1; }
  fats.set(grid, out); return out;
}
/** points all over the hat, 4 mm apart, in the robot's coordinates */
function* skin(hat) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3(), all = []; hat.updateMatrixWorld(true); hat.traverse(o => { if (o.isMesh) all.push(o); });
  for (const o of all) { const g = o.geometry.attributes.position; for (let i = 0; i < g.count; i += 3) { [a, b, c].forEach((v, k) => v.fromBufferAttribute(g, i + k).applyMatrix4(o.matrixWorld)); const n = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), a.distanceTo(c)) / V)); for (let x = 0; x <= n; x++) for (let y = 0; y <= n - x; y++) yield p.set(0, 0, 0).addScaledVector(a, 1 - (x + y) / n).addScaledVector(b, x / n).addScaledVector(c, y / n); } }
}
/** One hat on one robot, as the game places it, over the whole run of its moving part. Numbers of points of the hat, metres. */
export async function measure(item, id) {
  const p = place(item, id); if (!p) return null; const model = await robotModel(id), m = MOUNTS[id], hat = p.root.children[0], r = { moving: 0, balls: 0, plates: 0, touch: 0, deep: 0, triangles: p.triangles, scale: m.s }, own = [fat(model.moving), fat(model.balls), fat(model.plates), fat(model.still)], touched = new Set(), box = new THREE.Box3();
  for (const t of [0, .35, .71, 1.4, 2.1, 3.3, 4.7]) { p.update(t); for (const q of skin(hat)) { box.expandByPoint(q); const c = cube(q); if (c < 0) continue; if (own[0][c]) r.moving++; if (own[1][c]) r.balls++; if (own[2][c]) r.plates++; if (own[3][c]) touched.add(c); } }
  r.touch = touched.size; r.size = box.getSize(new THREE.Vector3()).toArray(); // touch: cubes of the robot that the hat rests on
  const back = new THREE.Matrix4(), q = new THREE.Vector3(); p.update(0); hat.updateMatrixWorld(true); back.copy(hat.matrixWorld).invert(); // how high the robot stands into the hat
  for (let x = box.min.x; x <= box.max.x; x += V) for (let y = box.min.y; y <= box.max.y; y += V) for (let z = box.min.z; z <= box.max.z; z += V) { const c = cube(q.set(x, y, z)); if (c < 0 || !model.still.a[c]) continue; q.applyMatrix4(back); if (Math.abs(q.x) < SIZE[0] * .4 && Math.abs(q.z) < SIZE[2] * .4) r.deep = Math.max(r.deep, q.y * m.s); }
  const round = new Set(); for (const s of skin(hat)) { q.copy(s).applyMatrix4(back); if (q.y * m.s < SINK) round.add(Math.floor((Math.atan2(q.z, q.x) / Math.PI + 1) * 4) % 8); } r.over = r.deep > .025 && round.size === 8; // closed all the way round and the robot stands up into it: worn like on a head
  r.sink = SINK + (m.lower?.[item.id] || 0) * m.s; p.dispose(); return r;
}
/** What is wrong with these numbers. */
export const wrong = r => [r.touch < 12 && !r.over && `floats: touches the robot at ${r.touch} places`, r.deep > r.sink + V && `the robot stands ${(r.deep * 1000).toFixed(0)} mm into it`, r.moving > 0 && 'in the way of a moving part', r.balls > 0 && 'in the way of the balls', r.plates > 0 && 'covers a number plate', Math.max(...r.size) > .6 && 'too large'].filter(Boolean);

if (process.argv[1] === import.meta.filename) {
  const { ITEMS } = await import('../../src/cosmetics/sets.js'), at = process.argv.indexOf('--pictures');
  if (at > 0) { const { pictures } = await import('./pictures.mjs'), pick = process.argv.indexOf('--pick'); await pictures(process.argv[at + 1], pick > 0 ? process.argv[pick + 1].split(',') : null); }
  else for (const id of ROBOTS) {
    const m = MOUNTS[id], res = []; for (const item of ITEMS) res.push([item.id, await measure(item, id)]);
    const bad = res.flatMap(([i, r]) => wrong(r).map(w => i + ' ' + w));
    console.log(id.padEnd(10), `scale ${m.s}, lean ${m.lean}: ${res.length} hats, touching at least ${Math.min(...res.map(r => r[1].touch))} places, robot at most ${(Math.max(...res.map(r => r[1].deep)) * 1000).toFixed(0)} mm inside`, bad.length ? 'BAD ' + bad.join('; ') : 'ok');
  }
}
