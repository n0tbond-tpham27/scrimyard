// Fewer draw calls: merge meshes that share a material and never move relative to each other.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const M = new THREE.Matrix4(), N = new THREE.Matrix3(), V = new THREE.Vector3();

/** Copy of a geometry as plain float position + normal, moved by matrix m (handles quantized attributes). */
function flat(geo, m) {
  const p = geo.attributes.position, n = geo.attributes.normal, P = new Float32Array(p.count * 3), Q = new Float32Array(p.count * 3), flip = m.determinant() < 0; N.getNormalMatrix(m);
  for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i).applyMatrix4(m).toArray(P, i * 3); if (n) V.fromBufferAttribute(n, i).applyMatrix3(N).normalize().toArray(Q, i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3));
  const idx = geo.index ? Array.from(geo.index.array) : Array.from({ length: p.count }, (_, i) => i); if (flip) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); return g;
}
/** Merge every mesh under `root` into its nearest kept ancestor (root itself, or an object in `keep`), one mesh per material. Textured and instanced meshes stay as they are. */
export function bake(root, keep = new Set()) {
  root.updateMatrixWorld(true); const groups = new Map(), gone = [];
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.material.map || Array.isArray(o.material) || keep.has(o)) return;
    let host = o.parent; while (host !== root && !keep.has(host)) host = host.parent;
    const k = host.uuid + o.material.uuid + o.castShadow + o.receiveShadow; if (!groups.has(k)) groups.set(k, { host, mat: o.material, cast: o.castShadow, recv: o.receiveShadow, geos: [] });
    groups.get(k).geos.push(flat(o.geometry, M.copy(host.matrixWorld).invert().multiply(o.matrixWorld))); gone.push(o);
  });
  for (const o of gone) o.removeFromParent();
  for (const g of groups.values()) { const m = new THREE.Mesh(mergeGeometries(g.geos), g.mat); m.castShadow = g.cast; m.receiveShadow = g.recv; m.userData.baked = true; g.host.add(m); g.geos.forEach(x => x.dispose()); }
}
