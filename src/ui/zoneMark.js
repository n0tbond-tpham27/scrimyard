// A green frame on the TILES around a zone with its name on it, for drills in which you have to find it. When the zone is out of the picture, the name waits at the edge nearest to it.
import * as THREE from 'three';
import { h } from './dom.js';
/** The label must not lie on the mini map: it moves the shortest way off it, above, below or beside. */
function offMap(map, X, Y, a, b, W, H) {
  if (!map || map.hidden || !map.offsetWidth) return [X, Y]; const l = map.offsetLeft, t = map.offsetTop, r = l + map.offsetWidth, d = t + map.offsetHeight; if (X + a <= l || X - a >= r || Y + b <= t || Y - b >= d) return [X, Y];
  const to = [[X, t - b], [X, d + b], [r + a, Y], [l - a, Y]].filter(([x, y]) => x >= a && x <= W - a && y >= 76 && y <= H - 22); return to.sort((p, q) => Math.hypot(p[0] - X, p[1] - Y) - Math.hypot(q[0] - X, q[1] - Y))[0] || [X, Y];
}
/** play: the running session; name: the zone, as in field.zones; label: what to write. Returns { update(), dispose() }; call update() once a frame. */
export function markZone(play, name, label) {
  const { scene, sim, me, hud } = play, z = sim.field.zones[name][me.alliance], w = z.maxX - z.minX, d = z.maxZ - z.minZ, b = .035, s = new THREE.Shape([[0, 0], [w, 0], [w, d], [0, d]].map(p => new THREE.Vector2(...p))); s.holes.push(new THREE.Path([[b, b], [b, d - b], [w - b, d - b], [w - b, b]].map(p => new THREE.Vector2(...p))));
  const mat = o => new THREE.MeshBasicMaterial({ color: 0x3fe0a0, transparent: true, opacity: o, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), g = new THREE.Group(), line = new THREE.Mesh(new THREE.ShapeGeometry(s), mat(.95)), fill = new THREE.Mesh(new THREE.PlaneGeometry(w, d).translate(w / 2, d / 2, 0), mat(.25));
  g.name = 'zone mark'; g.rotation.x = Math.PI / 2; g.position.set(z.minX, .005, z.minZ); line.renderOrder = fill.renderOrder = 2; g.add(fill, line); scene.add(g);
  const tip = h('div', { class: 'zonetip', 'aria-hidden': 'true' }, label), v = new THREE.Vector3(); hud.root.append(tip); hud.root.classList.add('marked');
  return {
    update() {
      fill.material.opacity = .2 + .12 * Math.sin(performance.now() / 260); const cam = play.rig.cam, W = hud.root.clientWidth, H = hud.root.clientHeight; v.set(z.minX + w / 2, .02, z.minZ + d / 2).applyMatrix4(cam.matrixWorldInverse); const back = v.z > -.05; v.applyMatrix4(cam.projectionMatrix); if (back) { v.x = -v.x * 9; v.y = -9; }
      const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H, a = tip.offsetWidth / 2 + 8; let X = Math.max(a, Math.min(W - a, x)), Y = Math.max(76, Math.min(H - 22, y)); [X, Y] = offMap(hud.map, X, Y, a, tip.offsetHeight / 2 + 4, W, H); tip.dataset.to = y > H - 4 ? 'down' : x < 4 ? 'left' : x > W - 4 ? 'right' : y < 60 ? 'up' : ''; tip.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) translate(-50%,-50%)`;
    },
    dispose() { tip.remove(); g.removeFromParent(); for (const m of [line, fill]) { m.geometry.dispose(); m.material.dispose(); } },
  };
}
