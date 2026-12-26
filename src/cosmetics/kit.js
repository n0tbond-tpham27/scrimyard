// Building blocks for the hats. A cosmetic is only a picture on the robot: no physics, no collider, no shadow over the FIELD, never read by the match.
// Units are metres. Axes: +x is the FRONT of the robot, +y up, +z the robot's right side. Rules and sizes: docs/COSMETICS.md.
import * as THREE from 'three';

/** Nominal room of a hat: [x depth, y height, z width] in metres, and where the origin sits. The game scales a hat evenly to the room a robot really has for it. */
export const ROOM = {
  hat: { size: [.15, .13, .15], origin: 'middle of the underside, it stands on y = 0' },
};
/** the box a hat must stay in, as THREE.Box3 */
export function roomBox(slot = 'hat') {
  const [x, y, z] = ROOM[slot].size; return new THREE.Box3(new THREE.Vector3(-x / 2, 0, -z / 2), new THREE.Vector3(x / 2, y, z / 2));
}

const part = (geometry, color, { glow = 0, metal = 0 } = {}) => {
  const m = new THREE.Mesh(geometry); m.userData.paint = { color: new THREE.Color(color), kind: glow ? 'glow' : metal ? 'metal' : 'matte' };
  m.at = (x = 0, y = 0, z = 0) => (m.position.set(x, y, z), m); m.turn = (x = 0, y = 0, z = 0) => (m.rotation.set(x, y, z), m); m.size = (x, y = x, z = x) => (m.scale.set(x, y, z), m); return m;
};
/** Every maker takes sizes, a colour (0xrrggbb) and {glow: 1} or {metal: 1}. The result has .at(x, y, z), .turn(x, y, z) in radians, .size(x, y, z). */
export const kit = {
  box: (x, y, z, color, o) => part(new THREE.BoxGeometry(x, y, z), color, o),
  ball: (r, color, o = {}) => part(new THREE.SphereGeometry(r, o.seg || 16, (o.seg || 16) * .75 | 0), color, o),
  dome: (r, color, o = {}) => part(new THREE.SphereGeometry(r, o.seg || 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), color, o), // open below
  tube: (rTop, rBottom, h, color, o = {}) => part(new THREE.CylinderGeometry(rTop, rBottom, h, o.seg || 20, 1, !!o.open), color, o), // stands on its middle
  cone: (r, h, color, o = {}) => part(new THREE.ConeGeometry(r, h, o.seg || 20), color, o),
  ring: (r, thick, color, o = {}) => part(new THREE.TorusGeometry(r, thick, o.seg || 8, o.around || 24, o.arc || Math.PI * 2), color, o), // lies in the x-y plane
  /** a turned shape: points [[radius, height], ...] from bottom to top */
  lathe: (points, color, o = {}) => part(new THREE.LatheGeometry(points.map(p => new THREE.Vector2(p[0], p[1])), o.seg || 24), color, o),
  /** a rope or wire through points [[x, y, z], ...] */
  wire: (points, r, color, o = {}) => part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), !!o.closed), o.along || 20, r, o.seg || 6, !!o.closed), color, o),
  /** a flat shape with a thickness. draw(s): s is a THREE.Shape in the x-y plane; holes: s.holes.push(new kit.THREE.Path()...). It grows from z = 0 to z = thick */
  plate: (draw, thick, color, o = {}) => { const s = new THREE.Shape(); draw(s); return part(new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: !!o.bevel, bevelSize: o.bevel || 0, bevelThickness: o.bevel || 0, bevelSegments: 1, curveSegments: o.curve || 10 }), color, o); },
  group: (...parts) => { const g = new THREE.Group(); g.add(...parts.flat(Infinity).filter(Boolean)); g.at = (x = 0, y = 0, z = 0) => (g.position.set(x, y, z), g); g.turn = (x = 0, y = 0, z = 0) => (g.rotation.set(x, y, z), g); g.size = (x, y = x, z = x) => (g.scale.set(x, y, z), g); return g; },
  /** n copies on a circle around y: f(i, angle) -> part */
  around: (n, f) => kit.group(Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return kit.group(f(i, a)).turn(0, a, 0); })),
  /** the one part that may move: turns around y (or axis 'x', 'z') at `speed` radians a second, or sways by `sway` radians. At most one per piece */
  moving: (obj, { axis = 'y', speed = 0, sway = 0 } = {}) => { obj.userData.moving = { axis, speed, sway }; return obj; },
  // By name, not the whole library: the packed page keeps only the parts whose names stand in the code. A set that needs more must add it here, or it breaks in the test already.
  THREE: { CatmullRomCurve3: THREE.CatmullRomCurve3, ConeGeometry: THREE.ConeGeometry, CylinderGeometry: THREE.CylinderGeometry, Euler: THREE.Euler, Path: THREE.Path, Quaternion: THREE.Quaternion, SphereGeometry: THREE.SphereGeometry, SplineCurve: THREE.SplineCurve, TorusGeometry: THREE.TorusGeometry, Vector2: THREE.Vector2, Vector3: THREE.Vector3 },
};

const MAT = {};
const material = kind => MAT[kind] ||= Object.assign(kind === 'glow' ? new THREE.MeshBasicMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: kind === 'metal' ? .35 : .8, metalness: kind === 'metal' ? .6 : 0, side: THREE.DoubleSide }), { name: 'cosmetic-' + kind });
function melt(root, skip) { // all parts of one kind become one mesh: few draw calls, whatever the piece looks like
  root.updateMatrixWorld(true); const back = root.matrixWorld.clone().invert(), by = {};
  const walk = o => { if (o === skip) return; if (o.isMesh) { const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()); const m = back.clone().multiply(o.matrixWorld); g.applyMatrix4(m); if (m.determinant() < 0) { const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) for (const a of [g.attributes.position, g.attributes.normal]) for (const k of ['X', 'Y', 'Z']) { const t = a['get' + k](i); a['set' + k](i, a['get' + k](i + 1)); a['set' + k](i + 1, t); } } (by[o.userData.paint?.kind || 'matte'] ||= []).push([g, o.userData.paint?.color || new THREE.Color(0xffffff)]); } o.children.forEach(walk); }; walk(root);
  return Object.entries(by).map(([kind, list]) => { const n = list.reduce((s, [g]) => s + g.attributes.position.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let at = 0; for (const [g, c] of list) { const k = g.attributes.position.count; P.set(g.attributes.position.array, at * 3); N.set(g.attributes.normal.array, at * 3); for (let i = 0; i < k; i++) C.set([c.r, c.g, c.b], (at + i) * 3); at += k; g.dispose(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); const m = new THREE.Mesh(g, material(kind)); m.castShadow = false; m.receiveShadow = false; m.raycast = () => {}; return m; });
}
/** Build one cosmetic: {root, update(t), triangles, meshes, box, dispose()}. root has its origin as ROOM says. */
export function make(item) {
  const src = kit.group(item.build(kit)), root = new THREE.Group(); let mover = null; src.traverse(o => { if (o.userData.moving && !mover) mover = o; }); src.updateMatrixWorld(true);
  root.add(...melt(src, mover)); let spin = null;
  if (mover) { const hold = new THREE.Group(); hold.applyMatrix4(new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().copy(src.matrixWorld).invert(), mover.parent.matrixWorld)); const m = new THREE.Vector3().copy(mover.position), q = mover.quaternion.clone(), s = mover.scale.clone(); spin = new THREE.Group(); const still = new THREE.Group(); still.position.copy(m); still.quaternion.copy(q); still.scale.copy(s); mover.position.set(0, 0, 0); mover.quaternion.identity(); mover.scale.set(1, 1, 1); mover.removeFromParent(); spin.add(...melt(mover)); still.add(spin); hold.add(still); root.add(hold); }
  src.traverse(o => o.geometry?.dispose()); mover?.traverse?.(o => o.geometry?.dispose());
  let triangles = 0, meshes = 0; root.traverse(o => { if (o.isMesh) { meshes++; triangles += o.geometry.attributes.position.count / 3; } }); const mv = mover?.userData.moving;
  return { root, triangles, meshes, box: new THREE.Box3().setFromObject(root, true), update(t) { if (spin) spin.rotation[mv.axis] = mv.speed ? t * mv.speed : Math.sin(t * 2.2) * mv.sway; }, dispose() { root.traverse(o => o.geometry?.dispose()); root.removeFromParent(); } };
}
