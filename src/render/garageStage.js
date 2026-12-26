// The pit: a bright honeycomb wall and a hexagonal turntable showing the chosen robot's real CAD model.
import * as THREE from 'three';
import { RobotView } from './robotView.js';
import { studioEnv, freeShadow } from './arena.js';
import { robotModelPath } from './assets.js';
import { SHADOW_LAYER } from './paint.js';

/** how far the camera looks down, and the turntable's own tilt at rest */
const PITCH = .3, SCALE = new THREE.Vector3();

export class GarageStage {
  constructor(renderer, { mobile, still }) {
    this.still = still; this.dress = null; /* (view, t): main.js puts your looks on the robot, in every frame */ const s = this.scene = new THREE.Scene(); s.background = new THREE.Color(0xf7b718); s.environment = studioEnv(renderer, true); s.environmentIntensity = .75;
    this.camera = new THREE.PerspectiveCamera(30, 1, .05, 30); this.angle = -.6; this.pitch = PITCH; this.frame = null; this.view = null; this.t = 0; this.zoom = 1;
    const key = this.key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(1.4, 2.6, 2.2); key.castShadow = true; const c = key.shadow.camera; c.left = c.bottom = -.9; c.right = c.top = .9; c.near = .5; c.far = 7; key.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048); key.shadow.bias = -.0003; key.shadow.normalBias = .006; key.shadow.radius = 4; key.shadow.camera.layers.enable(SHADOW_LAYER); s.add(key, new THREE.HemisphereLight(0xfff5dc, 0xb87a10, .8));
    // honeycomb wall: cells of slightly different depth
    const R = .34, dx = R * Math.sqrt(3), dy = R * 1.5, n = [], d = new THREE.Object3D(), col = new THREE.Color();
    for (let r = -5; r < 9; r++) for (let q = -12; q <= 12; q++) { const v = Math.sin(q * 12.99 + r * 78.23) * 43758.5, f = v - Math.floor(v); n.push([(q + (r & 1) * .5) * dx, r * dy + .3, f]); }
    const wall = new THREE.InstancedMesh(new THREE.CylinderGeometry(R * .965, R * .965, .5, 6), new THREE.MeshLambertMaterial({ color: 0xffffff }), n.length);
    n.forEach(([x, y, f], i) => { d.rotation.set(Math.PI / 2, 0, 0); d.position.set(x, y, -2.6 + f * f * .2); d.updateMatrix(); wall.setMatrixAt(i, d.matrix); wall.setColorAt(i, col.setHex(f > .86 ? 0xddb83e : f > .5 ? 0xcfa526 : 0xc99e20)); }); wall.frustumCulled = false; this.wall = wall;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(30, 20), new THREE.MeshBasicMaterial({ color: 0xc07a05 })); back.position.z = -2.75; const rig = this.wallRig = new THREE.Group(); rig.add(wall, back); s.add(rig);
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(.4, .425, .06, 6), new THREE.MeshStandardMaterial({ color: 0x2b1b0e, roughness: .55 })); pod.position.y = -.031; pod.receiveShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(.46, .49, .05, 6), new THREE.MeshStandardMaterial({ color: 0xfff3cf, roughness: .5 })); rim.position.y = -.064; rim.receiveShadow = rim.castShadow = true;
    this.table = new THREE.Group(); this.table.add(pod, rim); s.add(this.table);
    for (const [a, r, c, R] of [[.5, .37, 0xd8bd12, .0355], [.72, .355, 0xd8bd12, .0355], [3.5, .37, 0xd8bd12, .0355], [2.45, .36, 0xd3222a, .0457], [5.55, .355, 0x1f4fd1, .0457]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(R, 24, 16), new THREE.MeshStandardMaterial({ color: c, roughness: .42 })); b.position.set(Math.cos(a) * r, R, Math.sin(a) * r); b.castShadow = true; this.table.add(b); }
  }
  async show(spec, { onProgress, lo } = {}) {
    let v = this.view; if (v?.spec === spec) { if (!v.isBox || !robotModelPath(spec, v.lo)) return; if (v.busy) return v.busy; } // still a box because its model did not arrive: ask for it again
    else { v?.dispose(); v = this.view = new RobotView(spec, { lo }); this.table.add(v.group); this.size = Math.max(spec.dims?.l || .45, spec.dims?.w || .45, spec.dims?.h || .4); }
    return v.busy = v.load(onProgress).finally(() => { v.busy = null; });
  }
  /** After a lost graphics context: the light of the room was drawn on the card and is gone. */
  relight(renderer) { this.scene.environment = studioEnv(renderer, true); }
  /** A match begins: what the garage does not need for now goes. */
  rest() { freeShadow(this.key); }
  /** Keep the robot centred in this CSS-pixel rectangle of the canvas. */
  setFrame(rect) { this.frame = rect; }
  /** The front of the robot follows the finger. */
  drag(dx, dy) { this.angle += dx * .008; this.pitch = Math.min(1.1, Math.max(.05, this.pitch + dy * .005)); this.grab = 1.5; }
  update(dt, W, H) {
    this.t += dt; if (this.grab > 0) this.grab -= dt; else if (!this.still) this.angle += dt * .28; if (!this.still) this.view?.idle(this.t); if (this.view) this.dress?.(this.view, this.t);
    const f = this.frame || { x: 0, y: 0, w: W, h: H }, cam = this.camera, hSpec = this.view?.spec.dims?.h || .35, r = 1.02, fov = 30, tan = Math.tan(fov * Math.PI / 360);
    // distance so that a ~1 m wide podium fits the free rectangle
    const need = Math.max((.24 + hSpec * .3) * H / f.h, .46 * H / f.w) / tan * r; cam.fov = fov; cam.aspect = W / H;
    const y = hSpec * .43; cam.position.set(0, y + Math.sin(PITCH) * need, Math.cos(PITCH) * need); cam.lookAt(0, y, 0); cam.updateMatrixWorld();
    // up and down tilts the turntable about the robot's middle, not the camera: the wall stands still
    const tilt = this.pitch - PITCH; this.table.rotation.set(tilt, this.angle, 0); this.table.position.set(0, y - y * Math.cos(tilt), -y * Math.sin(tilt));
    // the robot goes where the page leaves room (and along when it scrolls); the wall is drawn as if the picture had not been shifted
    const k = Math.max(1, need / 2.6), rig = this.wallRig, m = rig.matrix; cam.clearViewOffset(); cam.updateProjectionMatrix(); m.copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse).scale(SCALE.set(k, k, 1));
    cam.setViewOffset(W, H, W / 2 - (f.x + f.w / 2), H / 2 - (f.y + f.h / 2), W, H); cam.updateProjectionMatrix(); m.premultiply(cam.projectionMatrixInverse).premultiply(cam.matrixWorld); rig.matrixAutoUpdate = false; rig.matrixWorldNeedsUpdate = true;
  }
}
