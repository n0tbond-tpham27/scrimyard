// The robots as the cosmetics see them: every triangle that stands still, and three kinds of space a piece must leave free, as small cubes.
// moving: all that moves, over its whole range. balls: the way of POLLEN in, through and out. plates: the signs and what stands in front of them.
import fs from 'node:fs'; import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { takeSigns } from '../../src/render/sign.js';
import { plateSpot } from '../../src/render/plateSpot.js';
import { BALL } from '../../src/shared/constants.js';

const ROOT = path.resolve(import.meta.dirname, '../..');
export const V = .004, LO = [-.46, -.02, -.42], N = [240, 218, 210], DEG = Math.PI / 180;
const idx = v => Math.floor(v), at = (i, j, k) => (i * N[1] + j) * N[2] + k;

export class Grid {
  constructor() { this.a = new Uint8Array(N[0] * N[1] * N[2]); this.sum = null; }
  set(x, y, z) { const i = idx((x - LO[0]) / V), j = idx((y - LO[1]) / V), k = idx((z - LO[2]) / V); if (i >= 0 && j >= 0 && k >= 0 && i < N[0] && j < N[1] && k < N[2]) { this.a[at(i, j, k)] = 1; this.sum = null; } }
  range(min, max) { return [0, 1, 2].map(d => [Math.max(0, idx((min[d] - LO[d]) / V + 1e-6)), Math.min(N[d], Math.ceil((max[d] - LO[d]) / V - 1e-6))]); }
  build() { const [X, Y, Z] = N, S = this.sum = new Int32Array((X + 1) * (Y + 1) * (Z + 1)), s = (i, j, k) => (i * (Y + 1) + j) * (Z + 1) + k; for (let i = 0; i < X; i++) for (let j = 0; j < Y; j++) { let line = 0; for (let k = 0; k < Z; k++) { line += this.a[at(i, j, k)]; S[s(i + 1, j + 1, k + 1)] = S[s(i, j + 1, k + 1)] + S[s(i + 1, j, k + 1)] - S[s(i, j, k + 1)] + line; } } }
  /** how many filled cubes the box [min, max] touches */
  count(min, max) {
    if (!this.sum) this.build(); const [[a, b], [c, d], [e, f]] = this.range(min, max); if (a >= b || c >= d || e >= f) return 0; const S = this.sum, Y = N[1] + 1, Z = N[2] + 1, s = (i, j, k) => S[(i * Y + j) * Z + k];
    return s(b, d, f) - s(a, d, f) - s(b, c, f) - s(b, d, e) + s(a, c, f) + s(a, d, e) + s(b, c, e) - s(a, c, e);
  }
  /** distance from the box to the nearest filled cube, up to `most` metres */
  away(min, max, most = .06) {
    const [[a, b], [c, d], [e, f]] = this.range(min.map(v => v - most), max.map(v => v + most)); let best = most;
    for (let i = a; i < b; i++) for (let j = c; j < d; j++) for (let k = e; k < f; k++) if (this.a[at(i, j, k)]) { let q = 0; [i, j, k].forEach((n, dim) => { const lo = LO[dim] + n * V, g = Math.max(0, min[dim] - lo - V, lo - max[dim]); q += g * g; }); if (q < best * best) best = Math.sqrt(q); }
    return best;
  }
}
/** points all over a triangle, closer together than a cube */
function sprinkle(a, b, c, put) {
  const n = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / (V * .7)));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v; put(a.x * w + b.x * u + c.x * v, a.y * w + b.y * u + c.y * v, a.z * w + b.z * u + c.z * v); }
}
function triangles(mesh, f) { const p = mesh.geometry.attributes.position, ix = mesh.geometry.index?.array, n = ix ? ix.length : p.count, v = [0, 1, 2].map(() => new THREE.Vector3()); for (let i = 0; i < n; i += 3) { for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, ix ? ix[i + k] : i + k).applyMatrix4(mesh.matrixWorld); f(...v); } }
async function glb(file) {
  const b = fs.readFileSync(path.join(ROOT, file)), loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return (await new Promise((ok, no) => loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '', ok, no))).scene;
}
const clean = n => THREE.PropertyBinding.sanitizeNodeName(n);

/** Put the moving parts in every pose, f(mesh) for each mesh of a part that has just moved. */
function sweep(scene, spec, f) {
  const nodes = (spec.nodes || []).map(n => { const o = scene.getObjectByName(clean(n.node)); return o && { o, n, q0: o.quaternion.clone(), axis: new THREE.Vector3(...n.axis).normalize(), p0: o.position.clone() }; }).filter(Boolean);
  const Q = new THREE.Quaternion(), turn = (e, a) => e.o.quaternion.copy(e.q0).multiply(Q.setFromAxisAngle(e.axis, a)), mine = new Set(nodes.map(e => e.o));
  const moves = o => { for (; o; o = o.parent) if (mine.has(o)) return true; return false; };
  const each = root => { scene.updateMatrixWorld(true); root.traverse(o => { if (o.isMesh) f(o); }); };
  const sh = spec.shooter, T = sh.turret, turret = nodes.find(e => e.n.source === 'turret'), hoods = nodes.filter(e => e.n.source === 'hood'), spins = nodes.filter(e => /^(wheel|steer|intake|path|flywheel)/.test(e.n.source) || e.n.source === 'turret' && e !== turret), arms = nodes.filter(e => e.n.source === 'flower');
  for (let i = 0; i < 12; i++) { for (const e of spins) turn(e, i / 12 * Math.PI * 2 * Math.sign(e.n.ratio || 1)); for (const e of spins) { each(e.o); if (/^intake/.test(e.n.source)) for (const up of [.013, .026]) { e.o.position.y += up; each(e.o); e.o.position.copy(e.p0); } } } // the intake may give way upwards
  for (let i = 0; i <= 10; i++) { for (const e of arms) turn(e, i / 10 * (e.n.ratio || 1)); for (const e of arms) each(e.o); }
  if (turret) {
    const el0 = sh.elevDeg.default * DEG; let k = 0;
    for (let a = T.min; a <= T.max; a += 6) for (const el of [sh.elevDeg.min, sh.elevDeg.default, sh.elevDeg.max]) { turn(turret, a * DEG); for (const h of hoods) turn(h, (el * DEG - el0) * (h.n.ratio || 1)); for (const e of spins) turn(e, k++ * .41); each(turret.o); }
  }
  for (const e of nodes) e.o.quaternion.copy(e.q0); scene.updateMatrixWorld(true); return moves;
}
/** the flight of a ball out of the launcher and its way through the robot and in */
function balls(spec, G) {
  const r = BALL.pollen.r, blob = (p, rad) => { for (let x = -rad; x <= rad + 1e-9; x += V) for (let y = -rad; y <= rad + 1e-9; y += V) for (let z = -rad; z <= rad + 1e-9; z += V) if (x * x + y * y + z * z <= rad * rad) G.set(p[0] + x, p[1] + y, p[2] + z); };
  const P = spec.path?.points || []; for (let i = 1; i < P.length; i++) { const d = Math.hypot(...P[i].map((v, k) => v - P[i - 1][k])), n = Math.ceil(d / .012) || 1; for (let s = 0; s <= n; s++) blob(P[i].map((v, k) => P[i - 1][k] + (v - P[i - 1][k]) * s / n), r); }
  const m = spec.intake.mouth, wide = Math.max(m.h[2], Math.abs(spec.intake.roller.z0), Math.abs(spec.intake.roller.z1)); // all in front of the intake, as wide as the roller
  for (let x = m.c[0]; x <= m.c[0] + .28; x += V) for (let y = .004; y <= Math.max(m.c[1] + m.h[1], r * 2); y += V) for (let z = -wide - .01; z <= wide + .01; z += V) G.set(x, y, z);
  const N2 = spec.path?.nectar; if (N2?.shooter) { const Q = N2.points.concat(N2.out || []); for (let i = 1; i < Q.length; i++) for (let s = 0; s <= 4; s++) blob(Q[i].map((v, k) => Q[i - 1][k] + (v - Q[i - 1][k]) * s / 4), BALL.nectarRed.r); }
  for (const sh of [spec.shooter, ...(N2?.shooter ? [{ ...spec.shooter, ...N2.shooter, elevDeg: { min: N2.shooter.elevDeg, max: N2.shooter.elevDeg }, ball: BALL.nectarRed.r }] : [])]) { // two launchers, or none of them on a turret
  const T = sh.turret || { min: 0, max: 0 }, piv = T.pivot || [0, 0, 0], big = sh.ball || r, seen = new Set(), fly = (a, e, v) => { const c = Math.cos(a), s = Math.sin(a), ex = sh.exit[0] - piv[0], ez = sh.exit[2] - piv[2], from = [piv[0] + c * ex + s * ez, sh.exit[1], piv[2] - s * ex + c * ez], az = a + (sh.azimuthDeg || 0) * DEG;
    for (let t = 0; t < .5; t += .011 / v) { const h = v * Math.cos(e) * t, p = [from[0] + h * Math.cos(az), from[1] + v * Math.sin(e) * t - 4.9 * t * t, from[2] - h * Math.sin(az)]; if (p[1] > .85 || h > .5) break; const key = p.map(q => Math.round(q / .008)).join(); if (!seen.has(key)) { seen.add(key); blob(p, big + .005); } } };
  for (let a = T.min; a <= T.max; a += 4) for (let e = sh.elevDeg.min; ; e = Math.min(sh.elevDeg.max, e + 8)) { for (const v of [3.5, 6, 13]) fly(a * DEG, e * DEG, v); if (e >= sh.elevDeg.max) break; }
  }
}
/** the signs: the CAD's own, or the two a robot without any carries */
function plates(spec, scene, G) {
  const moving = new Set([...(spec.nodes || []), ...(spec.drive?.wheels || [])].map(n => n.node && scene.getObjectByName(clean(n.node))).filter(Boolean)), found = takeSigns(scene.clone(true), new Set()), q = plateSpot(spec);
  const spots = found ? found.spots : [1, -1].map(s => ({ at: [-.01, q.y, s * q.z], out: [0, 0, s], w: .15, h: .066 })); void moving;
  for (const s of spots) { const [nx, , nz] = s.out, side = [-nz, 0, nx]; for (let u = -s.w / 2; u <= s.w / 2; u += V) for (let v = -s.h / 2; v <= s.h / 2; v += V) for (let d = -.004; d <= .16; d += V) G.set(s.at[0] + side[0] * u + nx * d, s.at[1] + v, s.at[2] + side[2] * u + nz * d); }
  return spots;
}
const cache = {};
export async function robotModel(id) {
  if (cache[id]) return cache[id];
  const spec = JSON.parse(fs.readFileSync(path.join(ROOT, `assets/robots/${id}.json`))), still = new Grid(), moving = new Grid(), rest = new Grid() /* what moves, as it stands at the start */, ball = new Grid(), plate = new Grid(), tris = [], movers = []; let spots;
  for (const file of [spec.glb, spec.glbLo]) {
    const scene = await glb(file), seen = new Set(), moves = sweep(scene, spec, m => triangles(m, (a, b, c) => sprinkle(a, b, c, (x, y, z) => moving.set(x, y, z))));
    for (const w of spec.drive.wheels) { const o = scene.getObjectByName(clean(w.node)); if (o) seen.add(o); }
    scene.updateMatrixWorld(true); scene.traverse(o => { if (!o.isMesh) return; const to = moves(o) ? movers : tris; triangles(o, (a, b, c) => { to.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); sprinkle(a, b, c, (x, y, z) => (to === tris ? still : rest).set(x, y, z)); }); });
    spots = plates(spec, scene, plate);
  }
  balls(spec, ball);
  return cache[id] = { id, spec, still, rest, moving, balls: ball, plates: plate, tris: new Float32Array(tris), spots };
}
/** How deep the box lies in what stands still: the least it has to shrink by on every side until no triangle is inside, in metres. */
export function cut(model, box) {
  const t = model.tris, T = new THREE.Triangle(), near = [];
  for (let i = 0; i < t.length; i += 9) { if (Math.min(t[i], t[i + 3], t[i + 6]) > box.max.x || Math.max(t[i], t[i + 3], t[i + 6]) < box.min.x || Math.min(t[i + 1], t[i + 4], t[i + 7]) > box.max.y || Math.max(t[i + 1], t[i + 4], t[i + 7]) < box.min.y || Math.min(t[i + 2], t[i + 5], t[i + 8]) > box.max.z || Math.max(t[i + 2], t[i + 5], t[i + 8]) < box.min.z) continue; T.a.fromArray(t, i); T.b.fromArray(t, i + 3); T.c.fromArray(t, i + 6); if (box.intersectsTriangle(T)) near.push(T.clone()); }
  if (!near.length) return 0; const size = box.getSize(new THREE.Vector3()), b = new THREE.Box3(); let lo = 0, hi = Math.min(size.x, size.y, size.z) / 2;
  for (let i = 0; i < 9; i++) { const d = (lo + hi) / 2; b.copy(box).expandByScalar(-d); if (near.some(x => b.intersectsTriangle(x))) lo = d; else hi = d; }
  return hi;
}
/** distance from a point to what stands still */
export function touch(model, p) {
  const t = model.tris, T = new THREE.Triangle(), P = new THREE.Vector3(...p), Q = new THREE.Vector3(); let best = .05;
  for (let i = 0; i < t.length; i += 9) { let far = false; for (let d = 0; d < 3 && !far; d++) far = Math.min(t[i + d], t[i + 3 + d], t[i + 6 + d]) - p[d] > best || p[d] - Math.max(t[i + d], t[i + 3 + d], t[i + 6 + d]) > best; if (far) continue; T.a.fromArray(t, i); T.b.fromArray(t, i + 3); T.c.fromArray(t, i + 6); best = Math.min(best, T.closestPointToPoint(P, Q).distanceTo(P)); }
  return best;
}
