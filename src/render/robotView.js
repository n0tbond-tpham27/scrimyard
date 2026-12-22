// Draws one robot: the real CAD GLB (hi or lo), moving nodes driven by telemetry, number plates; a collider box model until the GLB arrives.
import * as THREE from 'three';
import { loadGLB, robotModelPath } from './assets.js';
import { bake } from './bake.js';

const sanitize = n => THREE.PropertyBinding.sanitizeNodeName(n);
const Q = new THREE.Quaternion(), V = new THREE.Vector3();
export const ALLIANCE_COLOR = { red: '#D3222A', blue: '#1F4FD1' };

export function plateTexture(text, alliance) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 112; const g = c.getContext('2d');
  g.fillStyle = ALLIANCE_COLOR[alliance] || '#23160B'; g.fillRect(0, 0, 256, 112);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = 78;
  do { g.font = `700 ${s}px "Barlow Semi Condensed","Arial Narrow",sans-serif`; s -= 4; } while (g.measureText(text).width > 232 && s > 20);
  g.fillText(text, 128, 60);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function boxModel(spec) {
  const g = new THREE.Group(), body = new THREE.MeshStandardMaterial({ color: 0x7d6a55, roughness: .7 }), dark = new THREE.MeshStandardMaterial({ color: 0x2a2320, roughness: .8 });
  for (const b of spec.colliders || []) { const m = new THREE.Mesh(new THREE.BoxGeometry(b.h[0] * 2, b.h[1] * 2, b.h[2] * 2), body); m.position.set(...b.c); m.rotation.y = b.rotY || 0; m.castShadow = m.receiveShadow = true; g.add(m); }
  for (const w of spec.drive?.wheels || []) { const n = new THREE.Group(); n.name = sanitize(w.node || ''); n.position.set(...w.pos); const m = new THREE.Mesh(new THREE.CylinderGeometry(w.r, w.r, w.width, 18), dark); m.rotation.x = Math.PI / 2; m.castShadow = true; n.add(m); g.add(n); }
  return g;
}
/** Where a 14 x 6 cm sign fits on the robot's sides. */
function plateSpot(spec) {
  let z = 0, top = 0; for (const c of spec.colliders || []) { z = Math.max(z, Math.abs(c.c[2]) + c.h[2]); top = Math.max(top, c.c[1] + c.h[1]); }
  for (const w of spec.drive?.wheels || []) z = Math.max(z, Math.abs(w.pos[2]) + w.width / 2);
  z ||= (spec.dims?.w || .4) / 2; top ||= spec.dims?.h || .3; return { z: z + .006, y: Math.min(.17, Math.max(.09, top * .55)) };
}

export class RobotView {
  constructor(spec, { alliance = null, plate = null, lo = false, shadows = true, simple = false } = {}) {
    this.spec = spec; this.lo = lo; this.simple = simple; this.shadows = shadows; this.group = new THREE.Group(); this.group.name = 'robot:' + spec.id;
    this.model = boxModel(spec); this.group.add(this.model); this.bind(); this.isBox = true;
    if (plate) {
      const tex = plateTexture(plate, alliance), mat = new THREE.MeshStandardMaterial({ map: tex, roughness: .6 }), p = plateSpot(spec), geo = new THREE.PlaneGeometry(.15, .066);
      for (const s of [1, -1]) { const m = new THREE.Mesh(geo, mat); m.position.set(-.01, p.y, s * p.z); m.rotation.y = s > 0 ? 0 : Math.PI; m.castShadow = true; this.group.add(m); }
      this.sign = { geo, mat };
    }
  }
  async load(onProgress, lo = this.lo) {
    const path = robotModelPath(this.spec, lo); if (!path) return false;
    try {
      const gltf = await loadGLB(path, onProgress); if (this.disposed) return false;
      const m = gltf.scene.clone(true);
      m.traverse(o => { if (o.isMesh) { o.castShadow = this.shadows; o.receiveShadow = !lo; } });
      if (this.simple) { // robots you do not drive: only wheels, turret and other large motions stay separate
        const keep = new Set(); for (const n of this.spec.nodes || []) if (/^(wheel|turret|hood|catapult|flower)/.test(n.source || '')) { const o = m.getObjectByName(sanitize(n.node)); if (o && !(/^wheel/.test(n.source) && !(this.spec.drive?.wheels || []).some(w => w.node === n.node))) keep.add(o); }
        bake(m, keep);
      }
      this.freeBox(); this.group.remove(this.model); this.model = m; this.group.add(m); this.bind(); this.isBox = false; this.lo = lo; return true;
    } catch (e) { console.warn('robot model', this.spec.id, e.message); return false; }
  }
  bind() {
    this.nodes = new Map();
    for (const n of this.spec.nodes || []) {
      const o = this.model.getObjectByName(sanitize(n.node)) || this.model.getObjectByName(n.node); if (!o) continue;
      this.nodes.set(n.node, { o, axis: new THREE.Vector3(...(n.axis || [0, 0, 1])).normalize(), q0: o.quaternion.clone(), source: n.source, ratio: n.ratio || 1 });
    }
    for (const w of this.spec.drive?.wheels || []) if (w.node && !this.nodes.has(w.node)) { const o = this.model.getObjectByName(sanitize(w.node)); if (o) this.nodes.set(w.node, { o, axis: new THREE.Vector3(0, 0, 1), q0: o.quaternion.clone(), source: 'wheel' }); }
  }
  setNode(name, angle) { const n = this.nodes.get(name); if (n) n.o.quaternion.copy(n.q0).multiply(Q.setFromAxisAngle(n.axis, angle)); }
  pose(p, q) { this.group.position.set(p.x, p.y, p.z); this.group.quaternion.set(q.x, q.y, q.z, q.w); }
  telemetry(t) {
    if (!t) return;
    for (const w of t.wheels || []) if (w.node) this.setNode(w.node, w.angle);
    if (t.mech) for (const k in t.mech) this.setNode(k, t.mech[k]);
  }
  /** Garage idle: wheels and mechanisms turn slowly so the moving parts read. */
  idle(t) { for (const [k, n] of this.nodes) if (/^(wheel|intake|path|flywheel)/.test(n.source || '')) this.setNode(k, t * (n.source === 'flywheel' ? 5 : /wheel/.test(n.source) ? 0 : 1.6)); else if (n.source === 'turret') this.setNode(k, Math.sin(t * .5) * .5); }
  /** The box model and the sign belong to this robot alone; the CAD model is shared and stays. */
  freeBox() { if (this.isBox) this.model.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
  dispose() { this.disposed = true; this.freeBox(); this.model.traverse(o => { if (o.userData.baked) o.geometry.dispose(); }); if (this.sign) { this.sign.mat.map?.dispose(); this.sign.mat.dispose(); this.sign.geo.dispose(); this.sign = null; } this.group.removeFromParent(); }
}
