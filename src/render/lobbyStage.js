// The pit with room for four: every player in the lobby stands on a glowing pad as the robot they chose, you in front. Walls and light are those of the garage.
import * as THREE from 'three';
import { GarageStage } from './garageStage.js';
import { RobotView } from './robotView.js';

/** you, then the others in the order they came: x, z in metres, turn in radians */
const PLACES = [[0, 0, -.95], [-.74, -.42, -.6], [.74, -.42, -1.25], [1.36, -.72, -1.45]];
const ON = 0xfff3cf, READY = 0x3fe0a0, FREE = 0x8a5a08;

export class LobbyStage extends GarageStage {
  constructor(renderer, { mobile, still, dresser }) {
    super(renderer, { mobile, still }); this.mobile = mobile; this.table.visible = false; this.at = new THREE.Vector3(); this.labels = null;
    const c = this.key.shadow.camera; c.left = c.bottom = -2; c.right = c.top = 2; c.far = 9; c.updateProjectionMatrix(); this.key.position.set(1.6, 3.2, 3);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 9), new THREE.MeshStandardMaterial({ color: 0x4a2c0c, roughness: .6 })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, -.05, 1.9); floor.receiveShadow = true; this.scene.add(floor);
    const hex = new THREE.CylinderGeometry(1, 1.04, .05, 6), top = new THREE.CylinderGeometry(.9, .9, .054, 6), halo = new THREE.CircleGeometry(1.45, 6);
    this.pads = PLACES.map(([x, z], i) => {
      const r = i ? .31 : .36, g = new THREE.Group(), rim = new THREE.MeshBasicMaterial({ color: FREE }), glow = new THREE.MeshBasicMaterial({ color: ON, transparent: true, opacity: 0, depthWrite: false });
      const a = new THREE.Mesh(hex, rim), b = new THREE.Mesh(top, new THREE.MeshStandardMaterial({ color: 0x2b1b0e, roughness: .5 })), h = new THREE.Mesh(halo, glow); for (const m of [a, b]) { m.scale.set(r, 1, r); m.position.y = -.026; } b.receiveShadow = true; h.scale.setScalar(r); h.rotation.x = -Math.PI / 2; h.rotation.z = Math.PI / 6; h.position.y = -.046; g.add(a, b, h); g.position.set(x, 0, z); this.scene.add(g); return { g, rim, glow, view: null, key: '', look: null, worn: dresser?.() };
    });
  }
  /** people: [{spec, ready, look} | null] in the order of the places */
  show(people) {
    this.pads.forEach((pad, i) => {
      const p = people[i]; pad.look = p?.look; const key = p ? `${p.spec.id}|${p.spec.variant || ''}` : ''; pad.rim.color.setHex(!p ? FREE : p.ready ? READY : ON); pad.glow.color.setHex(p?.ready ? READY : ON); pad.glow.opacity = p ? .3 : 0; if (key === pad.key) return;
      pad.key = key; pad.worn?.off(); pad.view?.dispose(); pad.view = null; if (!p) return; const v = pad.view = new RobotView(p.spec, { lo: this.mobile || i > 0 }); v.group.rotation.y = PLACES[i][2]; pad.g.add(v.group); v.load(); // a simple box stands there until the model is here, or for good when it does not come
    });
  }
  clear() { this.show([]); }
  hitsOwnRobot(x, y, width, height) {
    const robot = this.pads[0].view;
    if (!robot) return false;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(2 * x / width - 1, 1 - 2 * y / height), this.camera);
    return ray.ray.intersectsBox(new THREE.Box3().setFromObject(robot.model));
  }
  drag() {}
  update(dt, W, H) {
    this.t += dt; const f = this.frame || { x: 0, y: 0, w: W, h: H }, tan = Math.tan(15 * Math.PI / 180), dist = Math.max(.5 * H / f.h, (W < 560 ? 1.35 : 1.14) * H / f.w) / tan, cam = this.camera, pitch = .2, cx = .34, cy = .27;
    if (!this.still) this.pads.forEach((p, i) => { p.view?.idle(this.t + i * 1.7); if (p.view) p.view.group.rotation.y = PLACES[i][2] + Math.sin(this.t * .5 + i * 1.3) * .16; });
    for (const p of this.pads) if (p.view && p.look) p.worn?.frame(p.view, p.look, this.t);
    cam.fov = 30; cam.aspect = W / H; cam.position.set(cx, cy + Math.sin(pitch) * dist, Math.cos(pitch) * dist); cam.lookAt(cx, cy, 0); cam.setViewOffset(W, H, W / 2 - (f.x + f.w / 2), H / 2 - (f.y + f.h / 2), W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const k = Math.max(1, dist / 2.6); this.wallRig.scale.set(k, k, 1); this.wallRig.position.y = -.1;
    // names follow the robots
    if (this.labels) this.labels(PLACES.map(([x, z], i) => { const v = this.pads[i].view; this.at.set(x, v ? (v.spec.dims?.h || .35) + .07 : .1, z).project(cam); return [(this.at.x + 1) / 2 * W, (1 - this.at.y) / 2 * H]; }));
  }
}
