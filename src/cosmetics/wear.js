// Puts a hat on a drawn robot, at the place of mounts.js: it sits right on the robot, a little aslant. Pictures only. Loaded with import() when the first one is needed.
import * as THREE from 'three';
import { make } from './kit.js';
import { ITEMS } from './sets.js';
import { MOUNTS } from './mounts.js';
import { room } from './frame.js';

export const BY_ID = new Map(ITEMS.map(i => [i.id, i]));
const DEG = Math.PI / 180;

/** One hat placed on robot `id`, in the robot's own coordinates: { root, boxes: [[min, max]], update(t), dispose() }. null: no place on this robot. */
export function place(item, id) {
  const m = MOUNTS[id]; if (!m) return null;
  const p = make(item), root = new THREE.Group(), hat = p.root; hat.position.set(...m.at); hat.rotation.set(m.lean[0] * DEG, 0, m.lean[1] * DEG); hat.scale.setScalar(m.s); hat.translateY(-(m.lower?.[item.id] || 0)); hat.updateMatrixWorld(true); root.add(hat);
  const all = new THREE.Box3(...room([0, 0, 0]).map(a => new THREE.Vector3(...a))).applyMatrix4(hat.matrixWorld);
  return { root, boxes: [[all.min.toArray(), all.max.toArray()]], triangles: p.triangles, update(t) { p.update(t); }, dispose() { p.dispose(); root.removeFromParent(); } };
}
/** Several meshes of one material become one: few draw calls. */
function join(meshes, material) {
  const parts = meshes.map(m => { m.updateMatrix(); m.parent.updateMatrixWorld(true); return m.geometry.clone().applyMatrix4(m.matrixWorld); });
  const n = parts.reduce((s, g) => s + g.attributes.position.count, 0), out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color']) { const a = new Float32Array(n * 3); let at = 0; for (const g of parts) { a.set(g.attributes[k].array, at); at += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, 3)); }
  for (const g of parts) g.dispose(); const mesh = new THREE.Mesh(out, material); mesh.castShadow = mesh.receiveShadow = false; mesh.raycast = () => {}; return mesh;
}
/** The still parts of a placed hat as one mesh per material. The one part that moves stays a mesh of its own. */
function weld(p) {
  const group = new THREE.Group(), by = new Map(), gone = [];
  p.root.updateMatrixWorld(true); for (const hat of p.root.children) for (const o of hat.children) if (o.isMesh) { (by.get(o.material) || by.set(o.material, []).get(o.material)).push(o); gone.push(o); }
  for (const [material, meshes] of by) group.add(join(meshes, material));
  for (const o of gone) { o.geometry.dispose(); o.removeFromParent(); }
  group.add(p.root); return group;
}
/** segment a -> b against the box [min, max] */
function crosses(a, b, [min, max]) {
  let lo = 0, hi = 1; for (let k = 0; k < 3; k++) { const d = b[k] - a[k]; if (Math.abs(d) < 1e-9) { if (a[k] < min[k] || a[k] > max[k]) return false; continue; } let u = (min[k] - a[k]) / d, v = (max[k] - a[k]) / d; if (u > v) [u, v] = [v, u]; lo = Math.max(lo, u); hi = Math.min(hi, v); if (lo > hi) return false; } return true;
}
/** What the driver must be able to see, in the robot's coordinates: the balls in front of the intake and the FIELD ahead. */
export function sights(spec) {
  const m = spec.intake.mouth, x = m.c[0] + m.h[0], w = m.h[2];
  return [...[.04, .15, .35].flatMap(d => [-w, 0, w].map(z => [x + d, .035, z])), ...[.8, 1.5].flatMap(d => [-.35, 0, .35].map(z => [d, .02, z]))];
}
/** Does something in these boxes stand between the eye and a thing that the robot itself does not already hide? */
export function covers(eye, boxes, spec, targets = sights(spec)) {
  const own = (spec.colliders || []).map(c => [c.c.map((v, i) => v - c.h[i]), c.c.map((v, i) => v + c.h[i])]);
  return targets.some(t => boxes.some(b => crosses(eye, t, b)) && !own.some(b => crosses(eye, t, b)));
}
const FAINT = .28; // how much of a hat is left while it is in the way
/** Make a worn hat see-through, or solid again. Only your own hat is ever faded. */
function fade(worn, on) {
  worn.traverse(o => { if (!o.isMesh) return; const U = o.userData; U.solid ||= o.material; if (on && !U.faint) { U.faint = U.solid.clone(); Object.assign(U.faint, { transparent: true, opacity: FAINT, depthWrite: false }); } o.material = on ? U.faint : U.solid; });
}
/**
 * Put the hat on one RobotView. look: the choice ({hat: id, ...}); own: the robot of the one who looks, whose hat turns see-through where it would be in the way of the eyes.
 * → { root, any, faded, frame(t, camera, mode, on), dispose() }
 */
export function dress(view, look, { own = false, still = false } = {}) {
  const spec = view.spec, item = BY_ID.get(look?.hat), hat = item ? place(item, spec.id) : null;
  const root = new THREE.Group(); root.name = 'cosmetics'; const worn = hat ? weld(hat) : null; if (worn) { root.add(worn); view.group.add(root); }
  const targets = sights(spec), eye = new THREE.Vector3(); let last = 0, clear = 0;
  const api = {
    root, any: !!hat, faded: false,
    frame(t, camera, mode, on = true) {
      root.visible = on && !(own && mode === 'robot') /* a camera on the robot: not there at all */; if (!root.visible || !hat) return; const dt = Math.max(0, Math.min(.1, t - last)); last = t; if (!still) hat.update(t); if (!own || !camera) return;
      view.group.updateWorldMatrix(true, false); const blocked = covers(view.group.worldToLocal(camera.getWorldPosition(eye)).toArray(), hat.boxes, spec, targets);
      clear = blocked ? 0 : clear + dt; const faint = blocked || api.faded && clear <= .4; if (faint !== api.faded) fade(worn, api.faded = faint); // at once, and back after a moment: no flicker
    },
    dispose() { hat?.dispose(); root.traverse(o => { o.geometry?.dispose(); o.userData.faint?.dispose(); }); root.removeFromParent(); },
  };
  return api;
}
