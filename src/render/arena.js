// The venue around the FIELD: polished dark floor, light rig, stands, alliance areas, big screen. Decorative only, all procedural.
import * as THREE from 'three';
import { Painted, plan, SHADOW_LAYER } from './paint.js';
import { isPlain } from './plain.js';
const HONEY = 0xF7B718, INK = 0x23160b;

export function studioEnv(renderer, bright) {
  const s = new THREE.Scene(), box = new THREE.Mesh(new THREE.BoxGeometry(20, 10, 20), new THREE.MeshBasicMaterial({ color: bright ? 0xd9a53a : 0x120c07, side: THREE.BackSide })); s.add(box);
  const strip = (x, y, z, w, d, c, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, .1, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); s.add(m); };
  if (bright) { strip(0, 4.8, 0, 9, 9, 0xfff6e0, 5); strip(-9, 2, 4, .4, 6, 0xffffff, 7); strip(9, 2, -3, .4, 6, 0xffffff, 5); }
  else for (const z of [-5, -1.7, 1.7, 5]) strip(0, 4.7, z, 11, .7, 0xfff0d6, 13);
  const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(s, .03, .1, 50); p.dispose(); s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); rt.texture.userData.all = rt; return rt.texture;
}
/** Gives the shadow map of a light back to the card (8 MB on a phone). three makes it again with the next shadows. */
export const freeShadow = light => { const s = light?.shadow; if (!s?.map) return; s.map.depthTexture?.dispose(); s.map.dispose(); s.map = null; };
/** The same for the light of the room (6 MB): studioEnv() has to make it again. */
export const freeRoom = scene => { scene.environment?.userData.all?.dispose(); scene.environment = null; };
function floorTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#6f6a64'; g.fillRect(0, 0, 512, 512);
  let r = 7; const R = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) { const v = 80 + R() * 50 | 0; g.fillStyle = `rgba(${v},${v - 6},${v - 12},.07)`; const s = 2 + R() * 26; g.beginPath(); g.ellipse(R() * 512, R() * 512, s, s * .4, R() * 3, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 9); return t;
}

export function buildArena(renderer, field, { mobile }) {
  const scene = new THREE.Scene(), y0 = field.floorOutsideY ?? -.015; scene.background = new THREE.Color(0x0d0805); scene.fog = new THREE.Fog(0x0d0805, 10, 24);
  if (!isPlain()) scene.environment = studioEnv(renderer, false); scene.environmentIntensity = .62; // the plain picture has it as a formula; play.js makes it when it is needed after all
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, ...o }), dummy = new THREE.Object3D();
  // The building does not move: collect it, then draw it as one mesh (paint.js). Lying: what gets shadows from the FIELD.
  const still = new THREE.Group(), lying = new THREE.Group(), paint = (g, o) => { const p = new Painted(plan(g), { cast: false, ...o }); g.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); }); return p.group; }, many = (geo, mat, n, place) => { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, typeof mat === 'function' ? mat(i) : mat); place(i, m); still.add(m); } };
  // floor
  const ft = floorTexture(), floor = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), std(0x37322e, { map: ft, roughness: .55, metalness: .05, envMapIntensity: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = y0 - .001; floor.receiveShadow = true; floor.userData.plain = { far: true }; floor.userData.thin = () => new THREE.PlaneGeometry(44, 44, 20, 20); /* light per corner needs corners */ scene.add(floor);
  // lights
  const key = new THREE.DirectionalLight(0xfff2dd, 2.5); key.position.set(1.7, 6.2, 2.6); key.castShadow = true; const sc = key.shadow.camera; sc.left = sc.bottom = -2.7; sc.right = sc.top = 2.7; sc.near = 2; sc.far = 11;
  key.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .012; key.shadow.radius = 3; key.shadow.camera.layers.enable(SHADOW_LAYER); scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xcfdcff, .65); fill.position.set(-3, 5, -4); scene.add(fill, new THREE.HemisphereLight(0xffeccb, 0x2b1a0c, .55));
  // alliance areas: tape outline and a small console table
  for (const a of ['red', 'blue']) {
    const z = field.allianceAreas?.[a]; if (!z) continue; const col = a === 'red' ? 0xd3222a : 0x1f4fd1, tape = std(col, { roughness: .7, emissive: col, emissiveIntensity: .04 }), w = .05;
    const strip = (x, zz, lx, lz) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(lx, lz), tape); m.rotation.x = -Math.PI / 2; m.position.set(x, y0 + .002, zz); lying.add(m); };
    const cx = (z.minX + z.maxX) / 2, cz = (z.minZ + z.maxZ) / 2, far = a === 'red' ? z.minX : z.maxX; strip(cx, z.minZ + w / 2, z.maxX - z.minX, w); strip(cx, z.maxZ - w / 2, z.maxX - z.minX, w); strip(far + (a === 'red' ? w / 2 : -w / 2), cz, w, z.maxZ - z.minZ);
  }
  // people: the stands (two instanced meshes, near-silhouettes) and the drive teams
  const seats = [], col = new THREE.Color(), Z0 = 6, D = .8, U = .4;
  const parts = (list, geos) => geos.map(([geo, mat, dy, tint]) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([x, y, z, s, turn], i) => { dummy.scale.setScalar(s); dummy.rotation.set(0, turn, 0); dummy.position.set(x, y + dy * s, z); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (tint) m.setColorAt(i, col.setHex(tint(i))); }); scene.add(m); return m; });
  for (const side of [1, -1]) for (let r = 0; r < 6; r++) for (let i = -10; i <= 10; i++) { const n = Math.sin(i * 12.9 + r * 78.2 + side * 3) * 43758.5, f = n - Math.floor(n); if (f < .2) continue; seats.push([i * .6 + (f - .5) * .26, y0 + U * (r + 1), side * (Z0 + r * D), .9 + f * .16, (f - .5) * .7]); }
  const bust = new THREE.CapsuleGeometry(.17, .34, mobile ? 3 : 4, mobile ? 8 : 10).scale(1.2, 1, .7), head = new THREE.SphereGeometry(.098, 12, 9).scale(.92, 1.14, 1), face = mobile ? new THREE.SphereGeometry(.098, 8, 6).scale(.92, 1.14, 1) : head;
  const cloth = std(0xffffff, { roughness: 1, envMapIntensity: .12 }), tones = [0x1b120a, 0x221608, 0x15100c, 0x291a08, 0x5c3f08], tint = i => tones[(i * 7) % 13 > 11 ? 4 : i % 4];
  parts(seats, [[bust, cloth, .33, tint], [face, std(0x24160c, { envMapIntensity: .15 }), .8]]).forEach((m, i) => { m.userData.thin = () => i ? new THREE.SphereGeometry(.098, 6, 4).scale(.92, 1.14, 1) : new THREE.CapsuleGeometry(.17, .34, 2, 6).scale(1.2, 1, .7); }); // coarser people: plain.js
  for (const side of [1, -1]) for (let r = 0; r < 6; r++) { const m = new THREE.Mesh(new THREE.BoxGeometry(13, U * (r + 1), D), std(0x140d08, { envMapIntensity: .15 })); m.position.set(0, y0 + U * (r + 1) / 2, side * (Z0 + r * D)); still.add(m); }
  const stand = {}, limb = (r, len) => new THREE.CapsuleGeometry(r, len, 3, 8);
  for (const a of ['red', 'blue']) { // drive teams standing in their area (hidden on the side you drive from)
    const s = a === 'red' ? -1 : 1, g = new THREE.Group(), shirt = std(a === 'red' ? 0x5e0f13 : 0x10265f, { envMapIntensity: .4 }), skin = std(0x4b2f1d, { envMapIntensity: .4 }), leg = std(0x100c09), pad = std(0x0b0908), badge = std(HONEY);
    for (const [z, x, k, hasPad] of [[-.86, 2.5, .98, 1], [-.4, 2.78, 1.02, 0], [.42, 2.5, 1.03, 1], [.88, 2.76, .95, 0]]) {
      const p = new THREE.Group(), put = (geo, mat, X, Y, Zz, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(X, Y, Zz); m.rotation.set(rx, 0, rz); p.add(m); };
      for (const q of [-1, 1]) { put(limb(.062, .66), leg, 0, .4, q * .085); put(limb(.042, .24), shirt, .02, 1.17, q * .205, q * .12, .15); if (hasPad) put(limb(.034, .2), skin, .14, 1.03, q * .13, 0, 1.35); else put(limb(.034, .22), skin, .04, .88, q * .225); }
      put(new THREE.CylinderGeometry(.17, .13, .5, 12).scale(.66, 1, 1.05), shirt, 0, 1.08, 0); put(new THREE.SphereGeometry(.17, 12, 8).scale(.66, .5, 1.12), shirt, 0, 1.33, 0); put(limb(.045, .05), skin, 0, 1.42, 0); put(head, skin, .01, 1.56, 0); put(new THREE.BoxGeometry(.01, .09, .065), badge, .115, 1.13, .05); if (hasPad) put(new THREE.BoxGeometry(.09, .03, .16), pad, .27, 1.04, 0);
      p.rotation.y = s > 0 ? Math.PI : 0; p.position.set(s * x, y0, z); p.scale.setScalar(k); g.add(p);
    }
    scene.add(stand[a] = paint(g, { receive: false }));
  }
  // light rig: two trusses with lamp heads
  const bar = std(0x3b332c, { metalness: .7, roughness: .45 }), rods = [], lampG = new THREE.CylinderGeometry(.13, .19, .26, 14), lamps = [];
  for (const z of [-3.1, 3.1]) { for (const [dy, dz] of [[0, 0], [.3, -.15], [.3, .15]]) rods.push([0, 4.3 + dy, z + dz, 12, 0]); for (let i = -11; i < 11; i++) for (const s of [-1, 1]) rods.push([i * .545 + .27, 4.45, z + s * .075, .42, (i % 2 ? 1 : -1) * .75]); for (let i = -2; i <= 2; i++) lamps.push([i * 1.35, 4.12, z]); }
  many(new THREE.CylinderGeometry(.022, .022, 1, 6), bar, rods.length, (i, m) => { const [x, y, z, L, a] = rods[i]; m.position.set(x, y, z); m.rotation.z = Math.PI / 2 + a; m.scale.y = L; });
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff0cc }), can = std(0x15100c, { metalness: .5 }), disc = new THREE.InstancedMesh(new THREE.CircleGeometry(.17, 16), glow, lamps.length);
  const coneG = new THREE.CylinderGeometry(.16, .62, 1.7, 20, 1, true); coneG.translate(0, -.85, 0);
  const cone = new THREE.InstancedMesh(coneG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float h;void main(){h=-position.y/1.7;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying float h;void main(){gl_FragColor=vec4(1.,.86,.6,.05*pow(1.-h,1.6));}' }), lamps.length);
  lamps.forEach(([x, y, z], i) => { const tilt = z > 0 ? .5 : -.5; dummy.scale.set(1, 1, 1); dummy.rotation.set(tilt, 0, 0); dummy.position.set(x, y, z); dummy.updateMatrix(); cone.setMatrixAt(i, dummy.matrix); dummy.position.set(x, y - .135 * Math.cos(tilt), z - .135 * Math.sin(tilt)); dummy.rotation.set(tilt + Math.PI / 2, 0, 0); dummy.updateMatrix(); disc.setMatrixAt(i, dummy.matrix); }); scene.add(disc, cone); many(lampG, can, lamps.length, (i, m) => { const [x, y, z] = lamps[i]; m.position.set(x, y, z); m.rotation.x = z > 0 ? .5 : -.5; });
  // honeycomb backdrop behind the far stand and the venue screen
  const hexes = []; for (let r = 0; r < 5; r++) for (let q = -9; q <= 9; q++) { const n = Math.sin(q * 31.7 + r * 17.3) * 9731.7, f = n - Math.floor(n); hexes.push([(q + (r % 2) * .5) * .96, 2.5 + r * .83, f]); }
  const cell = new THREE.CylinderGeometry(.52, .52, .2, 6), wax = [0x8a5f0c, 0x4a300c, 0x2a1a0b].map(c => std(c, { roughness: .6, envMapIntensity: .5 }));
  many(cell, i => { const f = hexes[i >> 1][2]; return wax[f > .8 ? 0 : f > .5 ? 1 : 2]; }, hexes.length * 2, (i, m) => { const [x, y, f] = hexes[i >> 1]; m.rotation.x = Math.PI / 2; m.position.set(x, y, (i % 2 ? -1 : 1) * (11.2 + f * .25)); });
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 300; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; let last = '';
  for (const s of [1, -1]) { const frame = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.36, .12), std(INK)); frame.position.set(0, 4, s * 10.6); const scr = new THREE.Mesh(new THREE.PlaneGeometry(4.36, 1.24), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false })); scr.position.set(0, 4, s * 10.53); if (s > 0) scr.rotation.y = Math.PI; still.add(frame); scene.add(scr); }
  scene.add(paint(still, { receive: false }), paint(lying));
  const screen = (red, blue, clock, label) => {
    const k = [red, blue, clock, label].join(); if (k === last) return; last = k; const g = cv.getContext('2d'); g.fillStyle = '#d3222a'; g.fillRect(0, 0, 380, 300); g.fillStyle = '#1f4fd1'; g.fillRect(644, 0, 380, 300); g.fillStyle = '#f7b718'; g.fillRect(380, 0, 264, 300);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = '700 210px "Barlow Semi Condensed","Arial Narrow",sans-serif'; g.fillText(red, 190, 160); g.fillText(blue, 834, 160); g.fillStyle = '#23160b'; g.font = '700 98px "Barlow Semi Condensed","Arial Narrow",sans-serif'; g.fillText(clock, 512, 128); g.font = '700 44px "Barlow Semi Condensed",sans-serif'; g.fillText(label, 512, 220); tex.needsUpdate = true;
  }; screen(0, 0, '2:30', 'Ready');
  scene.traverse(o => { if (o.isMesh && o !== floor) o.matrixAutoUpdate = false, o.updateMatrix(); });
  // Near things first, so that the card does not shade the hall behind them: robots, FIELD, balls (negative orders, see there), then the hall, the big floor last.
  floor.renderOrder = 1;
  return { scene, key, screen, stand, cone, floor };
}
