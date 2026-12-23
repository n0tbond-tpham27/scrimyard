// One picture for everybody: the cameras of the game that show the whole FIELD, and one that keeps all driven robots in view. "Up" on a stick is up in the picture, for everybody.
import * as THREE from 'three';
import { CameraRig, CAMERAS } from '../../render/cameras.js';
const SHARED = [['duo', 'Everybody'], ...CAMERAS.filter(c => ['driver', 'top', 'broadcast'].includes(c[0]))];
/** The cameras for n robots in one picture. With one robot all of the ordinary ones. */
export const sharedList = n => n < 2 ? CAMERAS : SHARED;
const damp = (k, dt) => 1 - Math.exp(-k * dt), PITCH = .8, EYE = .5, REACH = 2.45, up = new THREE.Vector3(0, 1, 0), D = 180 / Math.PI;

export class SharedRig extends CameraRig {
  /** side: 'red' or 'blue' (behind that station), 'audience' (red left, blue right) when people play against each other */
  constructor(side, seat) { super(); this.side = side; this.seat = seat; this.at = new THREE.Vector3(); this.dist = 0; }
  get station() { return this.side === 'audience' ? this.seat.alliance : this.side; }
  heading(alliance, centric) { if (centric === 'robot') return null; if (this.mode === 'duo') return this.side === 'red' ? 0 : this.side === 'blue' ? Math.PI : Math.PI / 2; return super.heading(this.station, 'field'); }
  /** poses: where the driven robots are drawn */
  follow(dt, poses, o) {
    if (this.mode !== 'duo') { if (poses.length < 2) return super.update(dt, { ...o, pos: poses[0].p, quat: poses[0].q, alliance: this.station, slot: this.seat.slot }); let x = 0, z = 0; for (const p of poses) { x += p.p.x / poses.length; z += p.p.z / poses.length; } return super.update(dt, { ...o, pos: { x, y: 0, z }, quat: poses[0].q, yaw: 0, alliance: this.station, slot: this.seat.slot }); }
    const a = this.heading('red', 'field'), f = { x: Math.cos(a), z: -Math.sin(a) }, s = { x: -f.z, z: f.x }; // away from us, and to the right
    let u0 = 9, u1 = -9, v0 = 9, v1 = -9; for (const p of poses) { const u = p.p.x * f.x + p.p.z * f.z, v = p.p.x * s.x + p.p.z * s.z; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    u0 = Math.min(u0 - .35, -.35); u1 = Math.max(u1 + .35, .35); v0 = Math.min(v0 - .4, -.55); v1 = Math.max(v1 + .4, .55); // the HIVES in the middle always belong to the picture
    const fov = 46, tv = Math.tan(fov / 2 / D) * .66, th = Math.tan(fov / 2 / D) * o.aspect * .94, u = (u0 + u1) / 2, v = (v0 + v1) / 2, deep = (u1 - u0) / 2, wide = (v1 - v0) / 2, far = (C, S) => Math.min(6, Math.max(3.8, wide / th + deep * C, deep * S / tv + deep * C)); let C = Math.cos(PITCH), S = Math.sin(PITCH);
    if (this.side === 'audience') { C = Math.min(C, (REACH + u) / Math.max(this.dist, far(C, S))); S = Math.sqrt(1 - C * C); } // the lamps hang there: stay in front of them, and look down more steeply
    const need = far(C, S), first = this.cut; this.dist = first ? need : this.dist + (need - this.dist) * damp(need > this.dist ? 3.2 : 1.3, dt); // opens quickly, closes slowly
    const x = u * f.x + v * s.x, z = u * f.z + v * s.z; if (first) { this.at.set(x, EYE, z); this.cut = false; } else { const k = damp(3, dt); this.at.y = EYE; this.at.x += (x - this.at.x) * k; this.at.z += (z - this.at.z) * k; }
    const c = this.cam; c.position.set(this.at.x - f.x * C * this.dist, EYE + S * this.dist, this.at.z - f.z * C * this.dist); this.pos.copy(c.position); this.look.copy(this.at); c.up.copy(up); c.lookAt(this.at); c.aspect = o.aspect; c.fov = fov; c.setViewOffset(o.W, o.H, 0, o.H * .06, o.W, o.H); c.updateProjectionMatrix();
  }
}
/** How the window is cut for n pictures: left and right on a wide one, else one above the other; three and four in a square. [x, y, w, h] in pixels, y from the top. */
export function cut(n, W, H) {
  if (n < 2) return [[0, 0, W, H]]; const w = Math.floor(W / 2), h = Math.floor(H / 2); if (n === 2) return W > H * 1.15 ? [[0, 0, w, H], [w, 0, W - w, H]] : [[0, 0, W, h], [0, h, W, H - h]];
  return [[0, 0, w, h], [w, 0, W - w, h], [0, h, w, H - h], [w, h, W - w, H - h]];
}
