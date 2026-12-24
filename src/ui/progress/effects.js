// Draws what a player wears: number plate style, accent light, trail and TIP effect. Only ever adds to the player's own robot group or the field scene.
import * as THREE from 'three';
import { lookById } from '../../progress/looks.js';
import { dress, undress } from '../../render/plain.js';

const FACE = '"Barlow Semi Condensed","Arial Narrow",sans-serif', TEAM = { red: '#D3222A', blue: '#1F4FD1' }, W = 256, H = 112;
const hex = (g, x, y, r) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); };
// Every style keeps the ALLIANCE colour as the ground and the number in white, so the plate still does its job.
const STYLES = {
  plain() {},
  frame(g) { g.strokeStyle = '#fff'; g.lineWidth = 7; g.strokeRect(9, 9, W - 18, H - 18); },
  hazard(g) { g.save(); for (const y of [0, H - 17]) { g.beginPath(); g.rect(0, y, W, 17); g.save(); g.clip(); g.fillStyle = '#F7B718'; g.fillRect(0, y, W, 17); g.fillStyle = '#23160B'; for (let x = -20; x < W + 20; x += 30) { g.beginPath(); g.moveTo(x, y + 17); g.lineTo(x + 15, y + 17); g.lineTo(x + 32, y); g.lineTo(x + 17, y); g.fill(); } g.restore(); } g.restore(); },
  comb(g) { g.strokeStyle = 'rgba(255,214,84,.75)'; g.lineWidth = 3; for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) { const x = c * 33, y = r * 38 + (c % 2) * 19; if (x > 34 && x < W - 34) continue; hex(g, x < 99 ? x - 6 : x - 2, y, 19); g.stroke(); } },
  blueprint(g) { g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1; for (let x = 8; x < W; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 8; y < H; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(14, 100); g.lineTo(W - 14, 100); g.moveTo(14, 94); g.lineTo(14, 106); g.moveTo(W - 14, 94); g.lineTo(W - 14, 106); g.stroke(); },
  stencil(g) { g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(0, 0, 13, H); g.fillRect(W - 13, 0, 13, H); },
  speed(g) { g.fillStyle = 'rgba(255,255,255,.34)'; for (const [y, l] of [[12, 120], [26, 74], [84, 88], [98, 140]]) { g.beginPath(); g.moveTo(0, y); g.lineTo(l, y); g.lineTo(l - 9, y + 7); g.lineTo(0, y + 7); g.fill(); } },
  night(g, c) { g.fillStyle = '#17100a'; g.fillRect(0, 0, W, H); g.fillStyle = c; g.fillRect(0, 0, W, 15); g.fillRect(0, H - 15, W, 15); },
  champion(g) { g.fillStyle = '#F7B718'; g.beginPath(); g.moveTo(0, 0); g.lineTo(52, 0); g.lineTo(28, H); g.lineTo(0, H); g.fill(); g.beginPath(); g.moveTo(W, 0); g.lineTo(W - 28, 0); g.lineTo(W - 52, H); g.lineTo(W, H); g.fill(); },
};
/** Paint a plate on a 256 x 112 canvas. Used on the robot and as the preview in the workshop. */
export function paintPlate(canvas, { text, alliance = 'red', style = 'plain' }) {
  canvas.width = W; canvas.height = H; const g = canvas.getContext('2d'), c = TEAM[alliance] || '#23160B'; g.fillStyle = c; g.fillRect(0, 0, W, H); (STYLES[style] || STYLES.plain)(g, c);
  const room = { champion: 160, stencil: 206, comb: 152 }[style] || 224; let s = { hazard: 66, frame: 70, blueprint: 70, night: 72 }[style] || 78; g.textAlign = 'center'; g.textBaseline = 'middle'; do { g.font = `700 ${s}px ${FACE}`; s -= 4; } while (g.measureText(text).width > room && s > 20);
  g.fillStyle = '#fff'; g.fillText(text, W / 2, H / 2 + 4 - (style === 'blueprint' ? 7 : 0)); if (style === 'stencil') { g.fillStyle = c; g.fillRect(0, H / 2 - 1, W, 4); } return canvas;
}
/** Restyle the plates RobotView has put on. Returns how many. */
export function dressPlates(view, { text, alliance, style }) {
  let n = 0, tex = null; for (const m of view.group.children) if (m.userData.plate) { if (!tex) { const old = m.material.map; tex = new THREE.CanvasTexture(paintPlate(document.createElement('canvas'), { text, alliance, style })); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; m.material.map = tex; old.dispose(); } n++; } return n;
}
const soft = () => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 26, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(.45, 'rgba(255,255,255,.42)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); };
const Z = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
const hexGeo = r => { const s = new THREE.Shape(); for (let i = 0; i <= 6; i++) { const a = i * Math.PI / 3; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); };

export class Effects {
  /** scene: the field scene; view: RobotView of the player; look: {accent, trail, tip}; still: reduced motion */
  constructor(scene, view, spec, look, { still = false } = {}) {
    Object.assign(this, { scene, view, look, still }); this.root = new THREE.Group(); this.root.name = 'effects'; scene.add(this.root); this.t = 0; this.marks = []; this.bits = null; const d = spec.dims || { l: .45, w: .4 };
    const accent = lookById('accent', look.accent), color = accent.color ?? 0xf7b718;
    if (accent.color) {
      this.glow = new THREE.Mesh(new THREE.PlaneGeometry(d.l * 1.75, d.w * 1.75).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft(), color, transparent: true, opacity: .62, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); this.glow.position.y = .006; this.glow.renderOrder = 1;
      const mat = new THREE.MeshBasicMaterial({ color, toneMapped: false }); this.strips = [1, -1].map(s => { const m = new THREE.Mesh(new THREE.BoxGeometry(d.l * .46, .007, .005), mat); m.position.set(0, .052, s * (d.w / 2 + .003)); view.group.add(m); return m; }); view.group.add(this.glow);
    }
    if (look.trail !== 'none' && !still) { const n = this.max = look.trail === 'line' ? 90 : 34, geo = look.trail === 'line' ? new THREE.PlaneGeometry(.052, .02).rotateX(-Math.PI / 2) : hexGeo(look.trail === 'comb' ? .034 : .011); this.trail = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: look.trail === 'line' ? 0xffffff : accent.color ? color : 0xf7b718, transparent: true, opacity: look.trail === 'line' ? .5 : .8, depthWrite: false, toneMapped: false }), n); this.trail.frustumCulled = false; this.trail.count = 0; this.trail.renderOrder = 1; this.root.add(this.trail); this.color = color; this.l = d.l; this.w = d.w; }
  }
  update(dt, pos, yaw, speed) {
    this.t += dt; if (this.trail) {
      const p = this.lastPos, line = this.look.trail === 'line', gap = line ? .046 : this.look.trail === 'comb' ? .085 : .05; if (speed > .35 && (!p || Math.hypot(p.x - pos.x, p.z - pos.z) > gap)) { const c = Math.cos(yaw), s = -Math.sin(yaw); for (const side of line ? [1, -1] : [0]) { const j = line ? 0 : Math.sin(this.t * 91.7) * this.w * .36, off = side * this.w * .42 + j; this.marks.push({ x: pos.x - c * this.l * .3 - s * off, z: pos.z - s * this.l * .3 + c * off, a: Math.atan2(-(pos.z - (p?.z ?? pos.z)), pos.x - (p?.x ?? pos.x)), t: 0 }); } this.lastPos = { x: pos.x, z: pos.z }; while (this.marks.length > this.max) this.marks.shift(); }
      const life = line ? 1.3 : .9; let i = 0; for (const m of this.marks) { m.t += dt; const k = 1 - m.t / life; if (k <= 0) continue; M.compose(Z.set(m.x, .004 + (this.look.trail === 'spark' ? Math.sin(m.t / life * Math.PI) * .07 : 0), m.z), Q.setFromAxisAngle(UP, m.a), S.set(line ? 1 : k, 1, k)); this.trail.setMatrixAt(i++, M); } this.trail.count = i; this.trail.instanceMatrix.needsUpdate = true; if (this.marks[0]?.t > life) this.marks.shift();
    }
    const b = this.bits; if (b) { b.t += dt; if (b.t > b.life) { b.mesh.removeFromParent(); b.mesh.geometry.dispose(); b.mesh.material.dispose(); b.mesh.dispose(); this.bits = null; } else { b.step(b.t, dt); b.mesh.instanceMatrix.needsUpdate = true; } }
  }
  /** Your HIVE tipped. */
  burst(p) {
    const kind = this.look.tip; if (kind === 'none' || this.still) return; if (this.bits) { const m = this.bits.mesh; m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.dispose(); } const n = { pop: 46, rings: 3, drip: 40, swarm: 54 }[kind], life = { pop: 1.3, rings: 1.1, drip: 1.7, swarm: 1.9 }[kind], rnd = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
    const geo = kind === 'rings' ? new THREE.RingGeometry(.93, 1, 6).rotateX(-Math.PI / 2) : hexGeo(kind === 'drip' ? .014 : .02), mat = new THREE.MeshBasicMaterial({ color: 0xffc62e, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }), mesh = new THREE.InstancedMesh(geo, mat, n); mesh.frustumCulled = false; this.root.add(mesh);
    const step = t => { const u = t / life; mat.opacity = Math.min(1, (1 - u) * 2.2); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + rnd(i), r1 = rnd(i + 50), r2 = rnd(i + 99);
      if (kind === 'rings') { const k = Math.max(0, t - i * .16) * 1.9; M.compose(Z.set(p.x, .012 + i * .002, p.z), Q.identity(), S.set(.2 + k, 1, .2 + k)); }
      else if (kind === 'pop') { const v = .7 + r1 * 1.3; M.compose(Z.set(p.x + Math.cos(a) * v * t, Math.max(.01, p.y + (1.2 + r2 * 1.6) * t - 4.9 * t * t), p.z + Math.sin(a) * v * t), Q.setFromAxisAngle(S.set(r1, r2, .4).normalize(), t * 9), S.set(1, 1, 1)); }
      else if (kind === 'drip') { const s = Math.max(0, t - r1 * .5); M.compose(Z.set(p.x + Math.cos(a) * .42 * r2, Math.max(.01, p.y + .1 - 1.1 * s * s - .12 * s), p.z + Math.sin(a) * .42 * r2), Q.identity(), S.set(1, 1, 1)); }
      else { const w = a + t * (2.2 + r1 * 2), r = .25 + r2 * .3 + t * .16; M.compose(Z.set(p.x + Math.cos(w) * r, p.y + .1 + Math.sin(t * 7 + i) * .06 + t * .28 * r1, p.z + Math.sin(w) * r), Q.setFromAxisAngle(UP, -w), S.set(.8, 1, .8)); }
      mesh.setMatrixAt(i, M); } };
    this.bits = { mesh, t: 0, life, step }; step(0);
  }
  dispose() { this.root.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); o.dispose?.(); }); this.root.removeFromParent(); this.glow?.removeFromParent(); this.glow?.geometry.dispose(); this.glow?.material.map.dispose(); this.glow?.material.dispose(); for (const s of this.strips || []) { s.removeFromParent(); s.geometry.dispose(); s.material.dispose(); } }
}

/** A see-through copy of a robot for ghosts. It has no body in the simulation. */
export async function ghostRobot(scene, spec, RobotView, { alliance = 'red', color = 0xffffff, opacity = .3 } = {}) {
  const v = new RobotView(spec, { alliance, lo: true, simple: true, shadows: false, plain: true }), mats = new Map(); await v.load().catch(() => {}); const paint = o => { if (!o.isMesh) return; const f = m => { if (!mats.has(m)) { const c = m.clone(); c.transparent = true; c.opacity = opacity; c.depthWrite = false; c.color?.lerp(new THREE.Color(color), .55); mats.set(m, c); } return mats.get(m); }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); o.castShadow = o.receiveShadow = false; o.renderOrder = 3; }; v.group.traverse(paint); dress(v.group); /* on the plain picture: its cheap materials, see-through too */ scene.add(v.group);
  return { group: v.group, set(p) { v.group.visible = !!p; if (!p) return; v.group.position.set(p.x, 0, p.z); v.group.rotation.set(0, p.yaw, 0); const o = p.done ? opacity * .43 : opacity; if (o !== this.o) { this.o = o; for (const m of mats.values()) m.opacity = o; v.group.traverse(e => { const t = e.userData.twin; if (t) t.uniforms.opacity.value = o; }); } }, dispose() { undress(v.group); for (const m of mats.values()) m.dispose(); v.dispose(); } };
}
