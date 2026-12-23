// Some CAD models carry their own number sign: a red (or blue) panel with white digits on it. In a match the sign has to show the ALLIANCE and the chosen
// number, so it is found by its shape and colour, the digits are taken off, and the panel gets a paint of its own (robotView.js puts the number back on).
// Nothing here knows a robot by name. A model without such a sign, or with one that does not look like this, stays exactly as it is.
import * as THREE from 'three';

const V = new THREE.Vector3(), M = new THREE.Matrix4(), I = new THREE.Matrix4();
/** m: what counts as a sign. Panel: standing upright, this thick, high and long. Digits: this flat, lying on the panel, together this much of it. */
const PANEL = { thick: .016, high: [.03, .12], long: [.08, .34] }, DIGIT = { thick: .005, gap: .005, high: .35, wide: .3, few: 2, many: 6 }, MARK = [.05, .13]; // a blank ALLIANCE marker beside the sign: a plain box of the same paint with sides this long
const isPanel = c => { const hi = Math.max(c.r, c.b), lo = Math.max(c.g, Math.min(c.r, c.b)); return hi > .2 && lo < hi * .3; }, isLight = c => Math.min(c.r, c.g, c.b) > .5;

/** Pieces of a mesh that hang together: [{ mesh, tris: [first corner of each triangle], box }], in the coordinates of the model. */
function pieces(mesh) {
  const pos = mesh.geometry.attributes.position, ix = mesh.geometry.index?.array, n = pos.count, P = new Float32Array(n * 3), at = new Map(), up = new Int32Array(n), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  M.multiplyMatrices(I, mesh.matrixWorld); for (let i = 0; i < n; i++) { V.fromBufferAttribute(pos, i).applyMatrix4(M).toArray(P, i * 3); const k = (Math.round(V.x * 2e4) * 131072 + Math.round(V.y * 2e4)) * 131072 + Math.round(V.z * 2e4) /* 0.05 mm */, first = at.get(k); if (first === undefined) at.set(k, i); up[i] = first ?? i; }
  const count = ix ? ix.length : n, c = i => ix ? ix[i] : i; for (let i = 0; i < count; i += 3) { const a = find(c(i)); up[find(c(i + 1))] = a; up[find(c(i + 2))] = a; }
  const out = new Map(); for (let i = 0; i < count; i += 3) { const r = find(c(i)); let p = out.get(r); if (!p) out.set(r, p = { mesh, tris: [], box: new THREE.Box3() }); p.tris.push(i); for (let k = 0; k < 3; k++) p.box.expandByPoint(V.fromArray(P, c(i + k) * 3)); } return [...out.values()];
}
/** The mesh with only these triangles. The corners are shared with the original. */
function only(geo, tris) { const g = new THREE.BufferGeometry(), ix = geo.index?.array, a = new (geo.attributes.position.count > 65535 ? Uint32Array : Uint16Array)(tris.length * 3); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); tris.forEach((t, i) => { for (let k = 0; k < 3; k++) a[i * 3 + k] = ix ? ix[t + k] : t + k; }); g.setIndex(new THREE.BufferAttribute(a, 1)); return g; }

/**
 * Look for signs in `root` (a clone that may be changed; its geometries are not). moving: Set of objects that turn, their parts are left alone.
 * Returns null, or { spots: [{ at: [x, y, z] middle of the outer face, out: [x, 0, z], w, h }], mat }: mat is the paint of the panels.
 */
export function takeSigns(root, moving = new Set()) {
  root.updateMatrixWorld(true); I.copy(root.matrixWorld).invert(); const still = o => { for (; o && o !== root; o = o.parent) if (moving.has(o)) return false; return true; }, red = [], light = [], s = new THREE.Vector3(), d = new THREE.Vector3(), c = new THREE.Vector3(), e = new THREE.Vector3();
  root.traverse(o => { const m = o.material; if (!o.isMesh || Array.isArray(m) || !m.color || m.map || m.transparent || !still(o)) return; if (isPanel(m.color)) red.push(o); else if (isLight(m.color)) light.push(o); }); if (!red.length || !light.length) return null;
  const within = (v, [a, b]) => v >= a && v <= b, all = red.flatMap(pieces), panels = all.map(p => { p.box.getSize(s); p.n = s.x < s.z ? 'x' : 'z'; p.a = s.x < s.z ? 'z' : 'x'; p.w = s[p.a]; p.h = s.y; return p; }).filter(p => { p.box.getSize(s); return s[p.n] <= PANEL.thick && within(p.h, PANEL.high) && within(p.w, PANEL.long) && p.w > p.h; }); if (!panels.length) return null;
  const flat = light.flatMap(pieces), spots = [], gone = new Map(), panel = new Map(), take = (map, p) => { if (!map.has(p.mesh)) map.set(p.mesh, new Set()); for (const t of p.tris) map.get(p.mesh).add(t); };
  for (const p of panels) {
    p.box.getCenter(c); let best = null;
    for (const side of [1, -1]) { const face = side > 0 ? p.box.max[p.n] : p.box.min[p.n], on = flat.filter(q => { q.box.getSize(d); q.box.getCenter(e); return d[p.n] <= DIGIT.thick && (e[p.n] - c[p.n]) * side > 0 && Math.abs(e[p.n] - face) <= DIGIT.gap && q.box.min.y >= p.box.min.y - .002 && q.box.max.y <= p.box.max.y + .002 && q.box.min[p.a] >= p.box.min[p.a] - .002 && q.box.max[p.a] <= p.box.max[p.a] + .002 && d.y >= p.h * DIGIT.high; });
      if (on.length < DIGIT.few || on.length > DIGIT.many) continue; const sum = on.reduce((b, q) => b.union(q.box), new THREE.Box3()); sum.getSize(d); if (d[p.a] < p.w * DIGIT.wide) continue; if (!best || on.length > best.on.length) best = { side, face, on }; }
    if (!best) continue; for (const q of best.on) take(gone, q); take(panel, p); const at = c.clone(); at[p.n] = best.face; spots.push({ at: at.toArray(), out: p.n === 'x' ? [best.side, 0, 0] : [0, 0, best.side], w: p.w, h: p.h });
  }
  if (!spots.length) return null; let mat = null; const paint = new Set([...panel.keys()].map(m => m.material));
  for (const p of all) if (p.tris.length === 12 && paint.has(p.mesh.material) && !panel.get(p.mesh)?.has(p.tris[0])) { p.box.getSize(s); if (s[p.n] <= .01 && within(s[p.a], MARK) && within(s.y, MARK)) take(panel, p); }
  for (const [mesh, T] of [...gone, ...panel]) {
    if (panel.has(mesh)) { if (!mat) { mat = mesh.material.clone(); mat.name = 'sign'; mat.roughness = .6; mat.metalness = 0; mat.color.setRGB(.4321, .0123, .0123); /* a colour of its own, so that paint.js does not mix it with other parts */ } const m = new THREE.Mesh(only(mesh.geometry, [...T]), mat); m.position.copy(mesh.position); m.quaternion.copy(mesh.quaternion); m.scale.copy(mesh.scale); m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow; m.userData.baked = true; mesh.parent.add(m); }
    const n = mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.attributes.position.count, rest = []; for (let i = 0; i < n; i += 3) if (!T.has(i)) rest.push(i); if (rest.length) { mesh.geometry = only(mesh.geometry, rest); mesh.userData.baked = true; } else mesh.removeFromParent();
  }
  return { spots, mat };
}
