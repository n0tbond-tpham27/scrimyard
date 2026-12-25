// Draws the FIELD from assets/field/field.glb: tiles, perimeter, frame, two moving HIVES, FLOWERS and all SCORING ELEMENTS.
import { BALL } from '../shared/constants.js';
import { Painted, plan, SHADOW_LAYER } from './paint.js';
import { Spots, loadFloor, trickle } from './plain.js';

const MAX_BALLS = 60;
// Hole directions of the am-5851 / am-5852 balls, measured from the official CAD (26 round holes), and their angular radius.
const HOLES = {
  pollen: { a: .160, d: [.001,-.756,.655,-.37,-.27,.889,-.889,-.272,.369,.365,-.269,.892,-.89,-.274,-.365,.659,-.752,.002,.888,-.267,.375,-.651,-.759,.004,.548,.76,.35,-.373,-.276,-.886,.894,-.265,-.361,-.35,.756,.553,.007,-1,-.007,.004,1,-.009,.361,-.278,-.89,.006,-.749,-.663,.351,.764,-.542,-.546,.28,-.79,.17,.278,-.945,.788,.276,-.55,-.943,.282,-.175,-.558,.753,-.349,.947,.275,.166,-.803,.26,.536,-.192,.262,.946,.555,.273,.786] },
  nectar: { a: .180, d: [.001,.308,-.951,.613,-.79,-.002,.565,.792,-.233,.672,.306,-.674,.237,.788,.568,-.67,.31,-.674,.88,-.305,.364,.367,-.306,.878,-.359,-.308,.881,.001,-.786,-.618,.952,.305,-.004,.881,-.303,-.363,-.95,.312,-.005,-.875,-.31,.371,.005,-.794,.608,-.677,.314,.666,.369,-.301,-.879,.678,.303,.669,-.571,.785,.242,.004,1,-.009,-.882,-.312,-.354,.007,-1,-.007,-.228,.795,-.561,-.01,.315,.949,-.622,-.783,-.004,-.359,-.299,-.884] },
};

/** Equirectangular texture for SphereGeometry: rgb = rim shading, alpha = 0 inside the holes. */
function holeTexture(THREE, { a, d }, w) {
  const h = w / 2, data = new Uint8Array(w * h * 4), px = Math.PI / h;
  for (let j = 0; j < h; j++) {
    const th = (1 - (j + .5) / h) * Math.PI, y = Math.cos(th), s = Math.sin(th);      // row 0 = v 0 = south pole
    for (let i = 0; i < w; i++) {
      const u = (i + .5) / w * 2 * Math.PI, x = -Math.cos(u) * s, z = Math.sin(u) * s; // three's SphereGeometry convention
      let best = -1; for (let k = 0; k < d.length; k += 3) { const c = x * d[k] + y * d[k + 1] + z * d[k + 2]; if (c > best) best = c; }
      const g = Math.acos(Math.min(1, best)) - a, o = (j * w + i) * 4, seam = Math.abs(y) < .02 ? .93 : 1;
      const v = Math.min(1, .55 + Math.max(0, g) * 14) * seam * 255; data[o] = data[o + 1] = data[o + 2] = v;
      data[o + 3] = Math.max(0, Math.min(1, .5 + g / px * .5)) * 255;
    }
  }
  const t = new THREE.DataTexture(data, w, h); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** Fine closed-cell foam speckle, as colour and roughness variation. */
function foamTexture(THREE, size) {
  const data = new Uint8Array(size * size * 4); let r = 12345; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < size * size; i++) { const v = 218 + (rnd() + rnd() + rnd() - 1.5) * 26; data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v; data[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(data, size, size); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export async function createFieldView({ THREE, fieldData, loadGLB, scene, mobile = false, onProgress }) {
  const gltf = await loadGLB('assets/field/field.glb', onProgress), group = new THREE.Group(); group.name = 'fieldView';
  const root = gltf.scene.clone(true); group.add(root);

  const see = new Set(['skin', 'panel']), flat = new Set(['tile', 'seam', 'tape_red', 'tape_blue', 'tags', 'tagback', 'banner', 'skin', 'panel']);
  root.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material = o.material.clone(), n = m.name;
    o.castShadow = !flat.has(n); o.receiveShadow = !see.has(n); m.envMapIntensity = 1;
    if (see.has(n)) { m.transparent = true; m.depthWrite = false; m.side = THREE.DoubleSide; o.renderOrder = n === 'panel' ? 6 : 4; }
    if (n === 'tile') {                                            // planar uv so the foam grain stays 1:1
      const p = o.geometry.attributes.position, uv = new Float32Array(p.count * 2), s = o.scale.x;
      for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) * s / .30; uv[i * 2 + 1] = p.getZ(i) * s / .30; }
      o.geometry = o.geometry.clone(); o.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); m.map = foamTexture(THREE, 256);
    }
    if (n === 'seam') { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }
    if (n.startsWith('tape')) { m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -6; }
    if (n === 'tags' && m.map) { m.map.anisotropy = 8; m.emissive.setHex(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = .3; }   // they face the floor: fake the bounce light
    if (n === 'banner' && m.map) m.map.anisotropy = 4;
  });
  const hive = { red: root.getObjectByName('hive_red'), blue: root.getObjectByName('hive_blue') };
  // Everything plain is one mesh (paint.js). What stays by itself: glass, pictures, the tiles, and what lies flat on them.
  const cell = mobile ? .006 : 0; // on a phone one point of the shadow map covers 5 mm
  const small = new Set(['steel', 'tie_red', 'tie_blue', 'nylon']), sides = ['red', 'blue'].filter(a => hive[a]), P1 = plan(root, sides.map(a => ({ o: hive[a], axis: new THREE.Vector3(1, 0, 0) })), { skip: o => flat.has(o.material.name) && o.material.name !== 'tagback', late: o => small.has(o.material.name) }), solid = P1 && new Painted(P1, { order: -4, cell, thin: .01 }), P2 = plan(root, [], { skip: o => !o.material.name.startsWith('tape') }), tape = P2 && new Painted(P2, { cast: false, order: -2, look: { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 } });
  for (const [p, v] of [[P1, solid], [P2, tape]]) if (p) { for (const o of p.gone) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } root.add(v.group); }
  root.traverse(o => { if (o.isMesh && !o.renderOrder) o.renderOrder = -2; });
  // Glass is drawn back sides first, then front sides. As two meshes, or three would rebuild the material twice in every frame.
  const glass = []; root.traverse(o => { if (o.isMesh && see.has(o.material.name)) glass.push(o); });
  for (const o of glass) { const front = o.clone(); front.material = o.material.clone(); front.material.side = THREE.FrontSide; o.material.side = THREE.BackSide; o.parent.add(front); } // same place, made later: three draws it second

  // SCORING ELEMENTS ------------------------------------------------------------------------------------------------------
  const tw = mobile ? 256 : 512, tex = { pollen: holeTexture(THREE, HOLES.pollen, tw), nectar: holeTexture(THREE, HOLES.nectar, tw) }, inst = {};
  const seg = mobile ? [18, 12] : [28, 18];
  for (const kind of Object.keys(BALL)) {
    const mat = new THREE.MeshStandardMaterial({ color: BALL[kind].color, roughness: .42, map: tex[kind === 'pollen' ? 'pollen' : 'nectar'], alphaTest: .5, side: THREE.DoubleSide });
    mat.userData.hollow = true; mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n if(!gl_FrontFacing) diffuseColor.rgb *= .42;'); };
    const im = inst[kind] = new THREE.InstancedMesh(new THREE.SphereGeometry(BALL[kind].r, ...seg), mat, MAX_BALLS);
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.count = 0; im.name = 'balls_' + kind; im.renderOrder = -3; im.userData.thin = () => im.shade?.geometry || new THREE.SphereGeometry(BALL[kind].r, 12, 8); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(im);
    if (mobile) { // the shadow of a ball is 14 points wide on a phone: a coarser ball casts it, at the same places
      const c = im.shade = new THREE.InstancedMesh(new THREE.SphereGeometry(BALL[kind].r, 12, 8), mat, MAX_BALLS); c.instanceMatrix = im.instanceMatrix; c.layers.set(SHADOW_LAYER); c.castShadow = true; c.frustumCulled = false; im.castShadow = false; group.add(c);
    }
  }
  const spots = new Spots(), tile = root.getObjectByName('field_tile'), seam = root.getObjectByName('field_seam'); let plain = false; group.add(spots.mesh);
  const m4 = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1);

  const view = {
    group, hives: hive, balls: inst, spots,
    /** Before the materials change (setPlain in plain.js): the floor with its shadows as one picture. Resolves when that is there. */
    async floor() { const t = await loadFloor(); if (t && tile && !tile.userData.plain) tile.userData.plain = { floor: t, half: 1.7934 }; return !!t; },
    plain(v) { plain = v; if (seam) seam.visible = !(v && tile?.userData.plain); spots.mesh.visible = false; },
    /** Draw the current state of `sim` (the caller interpolates positions beforehand if it wants to). */
    update(sim, dt, poses = null) { // poses: where the robots are drawn, when that is not where the simulation has them
      sides.forEach((a, i) => { const v = sim.field?.hives?.[a]; if (v) { hive[a].rotation.x = -v.angle; solid?.turn(i, -v.angle); } });
      for (const k in inst) inst[k].count = 0;
      const L = sim.balls.list; for (let i = 0; i < L.length; i++) {
        const b = L[i], im = inst[b.kind]; if (!im || im.count >= MAX_BALLS) continue;
        if (b.state === 'out' && b.body && !b.body.isEnabled()) continue;                 // picked up by FIELD STAFF
        m4.compose(P.set(b.pos.x, b.pos.y, b.pos.z), Q.set(b.quat.x, b.quat.y, b.quat.z, b.quat.w), S); im.setMatrixAt(im.count++, m4);
      }
      if (plain) { trickle(); spots.begin(); for (let i = 0; i < L.length; i++) { const b = L[i]; if (b.state !== 'out') spots.ball(b.pos, BALL[b.kind].r); }
        for (let i = 0; i < (sim.robots?.length || 0); i++) { const r = sim.robots[i], p = poses?.[i].p || r.pos, q = poses?.[i].q || r.quat, d = r.spec?.dims; spots.robot(p, Math.atan2(2 * (q.w * q.y - q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z)), d?.l || .44, d?.w || .44, d?.h || .35); } spots.end(); }
      for (const k in inst) { const im = inst[k]; im.instanceMatrix.needsUpdate = true; if (im.shade) im.shade.count = im.count; }
    },
    reset(sim) { if (sim) view.update(sim); },
    setQuality(q) {                                                                      // 'low' | 'high'
      const lo = q === 'low'; for (const k in inst) (inst[k].shade || inst[k]).castShadow = !lo;
      if (solid) solid.trim(lo); else root.traverse(o => { if (o.isMesh && small.has(o.material.name)) o.visible = !lo; });
    },
    dispose() { group.removeFromParent(); for (const x of [solid, tape]) x?.dispose(); for (const x of [P1, P2]) x?.free(); root.traverse(o => { if (o.isMesh) o.material.dispose(); }); for (const k in inst) { inst[k].shade?.geometry.dispose(); inst[k].geometry.dispose(); inst[k].material.dispose(); } tex.pollen.dispose(); tex.nectar.dispose(); },
  };
  scene?.add(group); return view;
}
