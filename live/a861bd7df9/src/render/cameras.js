// Camera rig. Driver station uses a real standing eye position behind your own wall.
import * as THREE from 'three';
export const CAMERAS = [['driver', 'Driver station'], ['chase', 'Chase'], ['robot', 'On the robot'], ['top', 'Overhead'], ['broadcast', 'Broadcast']];
const v = new THREE.Vector3(), t = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
const damp = (k, dt) => 1 - Math.exp(-k * dt), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export class CameraRig {
  constructor() { this.cam = new THREE.PerspectiveCamera(60, 1, .03, 40); this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.mode = 'driver'; this.cut = true; this.orbit = { a: 0, p: .6, d: 4.9 }; this.yaw = 0; }
  set(mode) { if (mode !== this.mode) { this.mode = mode; this.cut = true; } }
  dragOrbit(dx, dy) { if (this.mode !== 'broadcast') return; this.orbit.a -= dx * .006; this.orbit.p = Math.min(1.35, Math.max(.12, this.orbit.p + dy * .005)); }
  zoomOrbit(k) { if (this.mode === 'broadcast') this.orbit.d = Math.min(7.5, Math.max(1.6, this.orbit.d * k)); }
  /** World yaw that "stick up" means in this view, or null for robot-centric. */
  heading(alliance, centric) {
    const station = alliance === 'red' ? 0 : Math.PI;
    if (centric === 'robot' || this.mode === 'robot') return null;
    if (this.mode === 'broadcast') return Math.round((this.orbit.a + Math.PI / 2) / (Math.PI / 2)) * Math.PI / 2;
    return station;
  }
  update(dt, { pos, yaw, quat, alliance, slot, seat, spec, centric, fov, aspect, shift = 0, frame = null, W = 1, H = 1, floorY = -.015 }) {
    const c = this.cam, s = alliance === 'red' ? -1 : 1, home = alliance === 'red' ? 0 : Math.PI; let want = fov, k = 9, kl = 9; up.set(0, 1, 0);
    if (this.mode === 'driver') {
      // Red 1 / Blue 1 stands closest to the audience (manual 10.3.2 C). Eye 1.60 m above the venue floor.
      const eyeZ = { audience: .85, middle: 0, far: -.85 }[seat] ?? (slot === 1 ? .55 : -.55); v.set(s * 2.62, floorY + 1.6, { audience: .85, middle: 0, far: -.85 }[seat] ?? (slot === 1 ? .55 : -.55)); t.set(pos.x * .55 - s * .1, .36, pos.z * .52); kl = 4.5;
      if (frame) { // upright phone: aim half way between your robot and your raised CELL, and open up until both fit the clear band
        const E = [s * 2.62, floorY + 1.6, eyeZ], ang = p => { const dx = p[0] - E[0], dy = p[1] - E[1], dz = p[2] - E[2]; return [Math.atan2(dz, -s * dx), Math.atan2(dy, Math.hypot(dx, dz))]; }, A = ang([pos.x, pos.y + .1, pos.z]), B = ang(frame.hive), yaw = (A[0] + B[0]) / 2, pit = (A[1] + B[1]) / 2;
        t.set(E[0] - s * Math.cos(pit) * Math.cos(yaw), E[1] + Math.sin(pit), E[2] + Math.cos(pit) * Math.sin(yaw)); const half = Math.max(Math.abs(A[1] - B[1]) / 2 + .13, .3), wide = Math.abs(A[0] - B[0]) / 2 + .15; this.fit = 2 * Math.max(Math.atan(Math.tan(half) / frame.band), Math.atan(Math.tan(wide) / aspect)) * 180 / Math.PI;
      } else this.fit = 0; // head turns with the robot but keeps the HIVE in view
    } else if (this.mode === 'chase') {
      const h = centric === 'robot' ? yaw : home; if (this.cut) this.yaw = h; this.yaw += wrap(h - this.yaw) * damp(6, dt); const cx = Math.cos(this.yaw), cz = -Math.sin(this.yaw);
      v.set(pos.x - cx * 1.15, pos.y + .82, pos.z - cz * 1.15); t.set(pos.x + cx * .75, pos.y + .22, pos.z + cz * .75); k = 14; kl = 14;
    } else if (this.mode === 'robot') {
      const hgt = Math.min(.42, (spec.dims?.h || .35) + .05); v.set(-(spec.dims?.l || .4) * .42, hgt + .06, 0).applyQuaternion(quat).add(pos); t.set(1.1, hgt - .1, 0).applyQuaternion(quat).add(pos); up.set(0, 1, 0).applyQuaternion(quat); k = kl = 60; want = Math.max(fov, 72);
    } else if (this.mode === 'top') { v.set(0, 5.2, 0); t.set(0, 0, 0); up.set(-s, 0, 0); want = 2 * Math.atan((aspect > 1 ? 2.5 : 1.98) / 5.2 / Math.min(1, aspect)) * 180 / Math.PI; }
    else { const o = this.orbit; v.set(Math.sin(o.a) * Math.cos(o.p) * o.d, Math.sin(o.p) * o.d + .2, Math.cos(o.a) * Math.cos(o.p) * o.d); t.set(pos.x * .15, .35, pos.z * .15); k = 12; want = 44; }
    const cutNow = this.cut; if (this.cut) { this.pos.copy(v); this.look.copy(t); this.cut = false; } else { this.pos.lerp(v, damp(k, dt)); this.look.lerp(t, damp(kl, dt)); }
    // Narrow (portrait) screens: widen so at least ~62 degrees across stays visible.
    if (this.mode !== 'top') { const minH = (this.mode === 'driver' ? 66 : 54) * Math.PI / 180, need = 2 * Math.atan(Math.tan(minH / 2) / aspect) * 180 / Math.PI; want = Math.min(94, Math.max(want, need)); if (this.mode === 'driver' && this.fit) { const f = Math.min(104, Math.max(58, this.fit)); this.fov ??= f; this.fov += (f - this.fov) * (cutNow ? 1 : damp(4, dt)); want = this.fov; } }
    c.up.copy(up); c.position.copy(this.pos); c.lookAt(this.look); c.aspect = aspect; c.fov = want; if (shift) c.setViewOffset(W, H, 0, shift, W, H); else c.clearViewOffset(); c.updateProjectionMatrix();
  }
}
