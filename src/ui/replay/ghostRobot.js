import * as THREE from 'three';

/** A see-through copy of a robot for ghosts. It has no body in the simulation. */
export async function ghostRobot(scene, spec, RobotView, { alliance = 'red', color = 0xffffff, opacity = .3 } = {}) {
  const v = new RobotView(spec, { alliance, lo: true, simple: true, shadows: false, plain: true }), mats = new Map(); await v.load().catch(() => {}); const paint = o => { if (!o.isMesh) return; const f = m => { if (!mats.has(m)) { const c = m.clone(); c.transparent = true; c.opacity = opacity; c.depthWrite = false; c.color?.lerp(new THREE.Color(color), .55); mats.set(m, c); } return mats.get(m); }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); o.castShadow = o.receiveShadow = false; o.renderOrder = 3; }; v.group.traverse(paint); scene.add(v.group);
  return { group: v.group, set(p) { v.group.visible = !!p; if (!p) return; v.group.position.set(p.x, 0, p.z); v.group.rotation.set(0, p.yaw, 0); const o = p.done ? opacity * .43 : opacity; if (o !== this.o) { this.o = o; for (const m of mats.values()) m.opacity = o; } }, dispose() { for (const m of mats.values()) m.dispose(); v.dispose(); } };
}
