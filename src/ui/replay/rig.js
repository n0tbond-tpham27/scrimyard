// Cameras of the replay: those of the game (render/cameras.js), a free one that you turn, move and zoom, and the slowly moving one of the highlights.
import * as THREE from 'three';
import { CameraRig, CAMERAS } from '../../render/cameras.js';
export const VIEWS = [...CAMERAS, ['free', 'Free camera']];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, mix = (a, b, u) => a + (b - a) * u, V = new THREE.Vector3(), T = new THREE.Vector3();

export class ReplayRig extends CameraRig {
  constructor() { super(); this.free = { a: .6, p: .5, d: 2.6, x: 0, y: .25, z: 0, tied: true }; this.scene = null; this.s = 0; }
  /** Any camera becomes the free one from where it stands, as soon as somebody drags. */
  loose(at) {
    if (this.mode === 'free') return; const c = this.cam.position, F = this.free; F.tied = this.mode !== 'top'; F.x = F.tied ? at.x : 0; F.z = F.tied ? at.z : 0; F.y = F.tied ? .25 : 0; F.at = { x: at.x, z: at.z }; let x = c.x - F.x, y = c.y - F.y, z = c.z - F.z; const d = Math.hypot(x, y, z) || 1; F.d = clamp(d, .5, 7.5); F.p = clamp(Math.asin(clamp(y / d, -1, 1)), .04, 1.5); F.a = this.mode === 'top' ? this.topA : Math.atan2(x, z); this.mode = 'free'; this.scene = null; this.cut = d > 7.6;
  }
  dragOrbit(dx, dy) { if (this.pinch) return; this.onDrag?.(); if (this.panning) return this.pan(dx, dy); const F = this.free; F.a -= dx * .006; F.p = clamp(F.p + dy * .005, .04, 1.5); }
  zoomOrbit(k) { this.onDrag?.(); this.free.d = clamp(this.free.d * k, .5, 7.5); }
  /** Sideways and to and fro over the FIELD. The camera lets go of the robot then. */
  pan(dx, dy) { this.onDrag?.(); const F = this.free, k = F.d * .0016, s = Math.sin(F.a), c = Math.cos(F.a); if (F.tied) { F.tied = false; F.x = F.at?.x ?? F.x; F.z = F.at?.z ?? F.z; } F.x = clamp(F.x - (c * dx + s * dy) * k, -2.4, 2.4); F.z = clamp(F.z - (-s * dx + c * dy) * k, -2.4, 2.4); }
  update(dt, o) {
    this.topA = o.alliance === 'red' ? -Math.PI / 2 : Math.PI / 2; const c = this.cam;
    if (this.mode === 'free') {
      const F = this.free; F.at = { x: o.pos.x, z: o.pos.z }; if (F.tied) { const k = this.cut ? 1 : 1 - Math.exp(-10 * dt); F.x = mix(F.x, o.pos.x, k); F.z = mix(F.z, o.pos.z, k); } T.set(F.x, F.y, F.z); V.set(Math.sin(F.a) * Math.cos(F.p), Math.sin(F.p), Math.cos(F.a) * Math.cos(F.p)).multiplyScalar(F.d).add(T); V.y = Math.max(.06, V.y); return this.put(V, T, o, o.aspect < 1 ? 62 : 46);
    }
    if (this.mode === 'show' && this.scene) { // moves from its first picture on, and never stands still
      const m = this.scene, P = m.pivot || { x: o.pos.x, y: .3, z: o.pos.z }, r = o.pos, base = m.base ??= Math.atan2(r.x - P.x * .6, r.z - P.z * .6 || .3), dir = m.dir ??= Math.sign(r.x * r.z) || 1, s = this.s += dt, a = base + dir * (.95 - (o.still ? .3 : .085 * s)), far = (o.aspect < 1 ? 3.3 : 2.6) - (o.still ? .2 : .05 * s), u = .3 + .55 * smooth(m.k * 1.15);
      V.set(clamp(P.x * .6 + Math.sin(a) * far, -2.75, 2.75), 1.05 + (o.still ? .2 : .045 * s), clamp(P.z * .6 + Math.cos(a) * far, -2.75, 2.75)); T.set(mix(r.x, P.x, u), mix(.2, P.y * .9, u), mix(r.z, P.z, u)); if (this.cut || !this.lk) this.lk = T.clone(); else this.lk.lerp(T, 1 - Math.exp(-6 * dt)); this.cut = false; return this.put(V, this.lk, o, o.aspect < 1 ? 66 : 44);
    }
    super.update(dt, o);
  }
  put(p, t, o, fov) { const c = this.cam; this.pos.copy(p); this.look.copy(t); this.cut = false; c.up.set(0, 1, 0); c.position.copy(p); c.lookAt(t); c.aspect = o.aspect; c.fov = fov; if (o.shift) c.setViewOffset(o.W, o.H, 0, o.shift, o.W, o.H); else c.clearViewOffset(); c.updateProjectionMatrix(); }
}
