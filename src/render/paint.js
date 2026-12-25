// One draw call for a whole model. Our CAD models are painted, not textured: every part has a flat colour, roughness and metalness, and a few parts turn.
// So all parts of a model go into one mesh. Each corner knows the number of its paint and of the part that moves it; paints and part positions are small
// tables in the shader. The picture is the same as with one mesh per part and material, for a tenth of the work on the processor.
import * as THREE from 'three';

export const PARTS = 32, PAINTS = 24;                      // sizes of the tables. One size for all models, so that one shader is compiled for all. Fits the 256 vectors every WebGL 2 device has.
const M = new THREE.Matrix4(), I = new THREE.Matrix4(), N = new THREE.Matrix3(), V = new THREE.Vector3();
export const SHADOW_LAYER = 1;                      // only shadow cameras look at this layer (and at the ordinary one): what casts a shadow may be simpler than what is seen

export const HEAD = `attribute float tag;\nuniform vec4 uPart[${PARTS * 3}];\nuniform vec4 uBox;\n`;
export const FIND = `int paintId = int(tag) & 63, part3 = (int(tag) >> 6) * 3; vec4 pA = uPart[part3], pB = uPart[part3 + 1], pC = uPart[part3 + 2];\n`;
export const PLACE = `vec4 pAt = vec4(position * uBox.w + uBox.xyz, 1.); vec3 transformed = vec3(dot(pA, pAt), dot(pB, pAt), dot(pC, pAt));\n`;
export const TURN = `vec3 objectNormal = vec3(dot(pA.xyz, normal), dot(pB.xyz, normal), dot(pC.xyz, normal));\n`;
function seen(s) {
  Object.assign(s.uniforms, this.userData.tables);
  s.vertexShader = HEAD + `uniform vec4 uPaint[${PAINTS * 2}];\nvarying vec4 vPaint;\nvarying vec2 vPaint2;\n` + s.vertexShader.replace('#include <beginnormal_vertex>', FIND + 'vPaint = uPaint[paintId * 2]; vPaint2 = uPaint[paintId * 2 + 1].xy;\n' + TURN).replace('#include <begin_vertex>', PLACE);
  s.fragmentShader = 'varying vec4 vPaint;\nvarying vec2 vPaint2;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vPaint.rgb;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPaint.a;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPaint2.x;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vPaint.rgb * vPaint2.y;');
}
function shade(s) { Object.assign(s.uniforms, this.userData.tables); s.vertexShader = HEAD + s.vertexShader.replace('#include <begin_vertex>', FIND + PLACE); }
const seenKey = () => 'paint', shadeKey = () => 'paint-shadow';

/** Where the numbers of an attribute lie. */
const raw = t => { const a = t.array ?? t.data.array, k = !t.normalized ? 1 : a instanceof Int16Array ? 1 / 32767 : a instanceof Int8Array ? 1 / 127 : a instanceof Uint16Array ? 1 / 65535 : a instanceof Uint8Array ? 1 / 255 : 1; return t.isInterleavedBufferAttribute ? { a: t.data.array, at: t.offset, step: t.data.stride, k } : { a, at: 0, step: t.itemSize, k }; };

/** Can this mesh be painted? Plain solid colour only: no picture, no glass, no instances. */
export const paintable = o => { const m = o.material; return o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(m) && m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial && !m.map && !m.transparent && !m.alphaTest && m.side !== THREE.BackSide; };

/**
 * Work out the one mesh for every paintable mesh under `root`. movers: [{ o, axis }], parts that turn about an axis through their own origin.
 * Returns null when it does not fit (too many parts or paints); the caller then draws the model as it is. The result can serve several models at once.
 */
export function plan(root, movers = [], { skip = () => false, small = true, late = () => false } = {}) {
  root.updateMatrixWorld(true); I.copy(root.matrixWorld).invert(); if (movers.length >= PARTS) return null;
  const at = new Map(movers.map((m, i) => [m.o, i + 1])), up = o => { while (o && o !== root) { if (at.has(o)) return at.get(o); o = o.parent; } return 0; };
  const parts = movers.map(m => { M.multiplyMatrices(I, m.o.matrixWorld); const s = m.o.matrixWorld.getMaxScaleOnAxis(); return { up: up(m.o.parent), at: new THREE.Vector3().setFromMatrixPosition(M).toArray(), axis: m.axis.clone().transformDirection(M).toArray(), s }; });
  const list = [], gone = []; root.traverse(o => { if (o.isMesh && !skip(o) && paintable(o)) list.push(o); });
  let sign = -1; /* the paint of the number sign (sign.js) */ const paints = [], known = new Map(), sets = new Map(), box = new THREE.Box3(), done = [];
  for (const o of list) {
    const m = o.material, e = m.emissive.r + m.emissive.g + m.emissive.b > 0 && m.color.r ? m.emissive.r * m.emissiveIntensity / m.color.r : 0, c = [m.color.r, m.color.g, m.color.b, m.roughness, m.metalness, e, 0, 0], k = c.map(x => x.toFixed(5)).join();
    let p = known.get(k); if (p === undefined) { if (paints.length >= PAINTS) continue; /* one paint too many: this part stays a mesh of its own */ known.set(k, p = paints.length); paints.push(c); if (m.name === 'sign') sign = p; }
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, n = pos.count, P = new Float32Array(n * 3), Q = new Int8Array(n * 4); M.multiplyMatrices(I, o.matrixWorld); N.getNormalMatrix(M);
    const m4 = M.elements, m3 = N.elements, p0 = raw(pos), n0 = nor && raw(nor); let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0, j = p0.at; i < n; i++, j += p0.step) {
      const x = p0.a[j] * p0.k, y = p0.a[j + 1] * p0.k, z = p0.a[j + 2] * p0.k, u = m4[0] * x + m4[4] * y + m4[8] * z + m4[12], v = m4[1] * x + m4[5] * y + m4[9] * z + m4[13], w = m4[2] * x + m4[6] * y + m4[10] * z + m4[14]; P[i * 3] = u; P[i * 3 + 1] = v; P[i * 3 + 2] = w;
      if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; if (w < z0) z0 = w; if (w > z1) z1 = w;
    }
    box.expandByPoint(V.set(x0, y0, z0)); box.expandByPoint(V.set(x1, y1, z1));
    if (nor) for (let i = 0, j = n0.at; i < n; i++, j += n0.step) { const x = n0.a[j], y = n0.a[j + 1], z = n0.a[j + 2], u = m3[0] * x + m3[3] * y + m3[6] * z, v = m3[1] * x + m3[4] * y + m3[7] * z, w = m3[2] * x + m3[5] * y + m3[8] * z, l = 127 / (Math.sqrt(u * u + v * v + w * w) || 1); Q[i * 4] = Math.round(u * l); Q[i * 4 + 1] = Math.round(v * l); Q[i * 4 + 2] = Math.round(w * l); }
    const flip = M.determinant() < 0, idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i); if (flip) for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; }
    done.push({ P, Q, idx, tag: p | up(o) << 6, both: m.side === THREE.DoubleSide, late: !!late(o), cast: o.castShadow }); gone.push(o);
  }
  if (!done.length) return null;
  const total = done.reduce((a, d) => a + d.P.length / 3, 0), lo = box.min, size = Math.max(box.max.x - lo.x, box.max.y - lo.y, box.max.z - lo.z) || 1, mid = box.getCenter(new THREE.Vector3()), half = small ? size / 2 : 1;
  const A = small ? new Int16Array(total * 4) : new Float32Array(total * 4), B = new Int8Array(total * 4), q = small ? 32767 / half : 1; let o = 0;
  done.sort((a, b) => a.both - b.both || a.late - b.late); // so that each kind is one stretch of the index
  for (const d of done) { d.from = o; const n = d.P.length / 3; for (let i = 0; i < n; i++) { const j = (o + i) * 4; for (let k = 0; k < 3; k++) { const v = (d.P[i * 3 + k] - (small ? mid.getComponent(k) : 0)) * q; A[j + k] = small ? Math.round(v) : v; } A[j + 3] = d.tag; } B.set(d.Q, o * 4); o += n; }
  const Idx = total > 65535 ? Uint32Array : Uint16Array, index = keep => { const l = done.filter(keep), a = new Idx(l.reduce((s, d) => s + d.idx.length, 0)); let n = 0; for (const d of l) for (let i = 0; i < d.idx.length; i++) a[n++] = d.idx[i] + d.from; return a; };
  const ib = new THREE.InterleavedBuffer(A, 4), geo = idx => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0, small)); g.setAttribute('tag', new THREE.InterleavedBufferAttribute(ib, 1, 3, false)); g.setAttribute('normal', normal); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingBox = box.clone(); g.boundingSphere = new THREE.Sphere(mid.clone(), box.getSize(V).length() / 2 * (movers.length ? 1.15 : 1)); return g; }, normal = new THREE.BufferAttribute(B, 4, true);
  const seenBy = [false, true].map(both => { const l = done.filter(d => d.both === both); return l.length ? { both, geo: geo(index(d => d.both === both)), early: l.reduce((s, d) => s + (d.late ? 0 : d.idx.length), 0) } : null; }).filter(Boolean);
  const kinds = [false, true].filter(both => done.some(d => d.both === both && d.cast)), full = kinds.map(both => { const same = done.every(d => d.both !== both || d.cast), l = done.filter(d => d.both === both && d.cast); return { both, geo: same ? seenBy.find(x => x.both === both).geo : geo(index(d => d.both === both && d.cast)), early: l.reduce((s, d) => s + (d.late ? 0 : d.idx.length), 0) }; }), rough = new Map();
  /** What casts the shadow. cell: detail finer than this many metres is left out, since the shadow map cannot show it: corners in one cell of a grid become one corner. */
  const shadows = cell => {
    if (!cell || !small) return full; if (rough.has(cell)) return rough.get(cell); const k = 1 / (cell * q), seat = new Map(), to = new Uint32Array(total);
    for (let i = 0; i < total; i++) { const j = i * 4, key = ((Math.floor((A[j] + 32768) * k) * 4096 + Math.floor((A[j + 1] + 32768) * k)) * 4096 + Math.floor((A[j + 2] + 32768) * k)) * 64 + (A[j + 3] >> 6), first = seat.get(key); if (first === undefined) { seat.set(key, i); to[i] = i; } else to[i] = first; }
    const less = (src, n) => { // triangles that still have three corners, each once
      const known = new Set(), a = []; for (let i = 0; i < n; i += 3) { let x = to[src[i]], y = to[src[i + 1]], z = to[src[i + 2]]; if (x === y || y === z || z === x) continue; while (x > y || x > z) { const t = x; x = y; y = z; z = t; } const key = (x * total + y) * total + z; if (known.has(key)) continue; known.add(key); a.push(x, y, z); } return a;
    };
    const r = full.map(f => { const src = f.geo.index.array, early = less(src, f.early), all = f.early === src.length ? early : less(src, src.length); return { both: f.both, geo: geo(Idx.from(all)), early: early.length }; }); rough.set(cell, r); return r;
  };
  /** What is seen, without detail finer than `cell` metres: for the plain picture (plain.js). As for the shadows, but corners of different colour or direction stay apart, and what `late` named is left out. */
  const thin = cell => {
    if (!small) return seenBy; const known = rough.get(-cell); if (known) return known; const k = 1 / (cell * q), seat = new Map(), to = new Uint32Array(total), dir = v => v > 50 ? 2 : v < -50 ? 0 : 1;
    for (let i = 0; i < total; i++) { const j = i * 4, key = (((Math.floor((A[j] + 32768) * k) * 4096 + Math.floor((A[j + 1] + 32768) * k)) * 4096 + Math.floor((A[j + 2] + 32768) * k)) * 2048 + A[j + 3]) * 27 + dir(B[j]) * 9 + dir(B[j + 1]) * 3 + dir(B[j + 2]), first = seat.get(key); if (first === undefined) { seat.set(key, i); to[i] = i; } else to[i] = first; }
    const r = seenBy.map(s => { const src = s.geo.index.array, a = []; for (let i = 0; i < s.early; i += 3) { const x = to[src[i]], y = to[src[i + 1]], z = to[src[i + 2]]; if (x !== y && y !== z && z !== x) a.push(x, y, z); } return { both: s.both, geo: geo(Idx.from(a)), early: a.length }; }); rough.set(-cell, r); return r;
  };
  const table = new Float32Array(PAINTS * 8); paints.forEach((c, i) => table.set(c, i * 8));
  return { parts, gone: new Set(gone), seen: seenBy, shadows, thin, table, sign, box: new THREE.Vector4(small ? mid.x : 0, small ? mid.y : 0, small ? mid.z : 0, half), free() { for (const s of [...seenBy, ...full, ...[...rough.values()].flat()]) s.geo.dispose(); } };
}

/** One model on the field, drawn after a plan. Add `group` to the scene, turn parts with turn(i, angle). */
export class Painted {
  constructor(plan, { receive = true, cast = true, cell = 0, thin = 0, order = 0, look = {}, tint = null } = {}) { // tint: THREE.Color of the number sign, for this one only; thin: metres, for the plain picture (plain.js)
    this.plan = plan; const t = this.table = new Float32Array(PARTS * 12); for (let i = 0; i < PARTS; i++) t[i * 12] = t[i * 12 + 5] = t[i * 12 + 10] = 1; this.angle = new Float32Array(plan.parts.length); this.dirty = false;
    const table = tint && plan.sign >= 0 ? plan.table.slice() : plan.table; if (table !== plan.table) table.set([tint.r, tint.g, tint.b], plan.sign * 8);
    const tables = { uPart: { value: t }, uPaint: { value: table }, uBox: { value: plan.box } }; this.group = new THREE.Group(); this.group.name = 'painted'; this.mats = []; this.seen = []; this.shadows = [];
    const add = (M, s, hook, key, more) => { const m = new M({ side: s.both ? THREE.DoubleSide : THREE.FrontSide, ...more }); m.userData.tables = tables; m.onBeforeCompile = hook; m.customProgramCacheKey = key; this.mats.push(m); return m; };
    for (const s of plan.seen) { const mesh = new THREE.Mesh(s.geo, add(THREE.MeshStandardMaterial, s, seen, seenKey, look)); mesh.receiveShadow = receive; mesh.renderOrder = order; if (thin) { const i = this.seen.length; mesh.userData.thin = () => plan.thin(thin)[i].geo; } this.seen.push(mesh); this.group.add(mesh); }
    this.casts = cast ? plan.shadows(cell) : []; for (const s of this.casts) { const mesh = new THREE.Mesh(s.geo, this.seen.find((_, i) => plan.seen[i].both === s.both).material); /* only its side counts here */ mesh.customDepthMaterial = add(THREE.MeshDepthMaterial, s, shade, shadeKey); mesh.castShadow = true; mesh.layers.set(SHADOW_LAYER); this.shadows.push(mesh); this.group.add(mesh); }
    for (const m of this.group.children) { m.matrixAutoUpdate = false; m.onBeforeRender = m.onBeforeShadow = () => this.pose(); }
  }
  turn(i, a) { if (this.angle[i] !== a) { this.angle[i] = a; this.dirty = true; } }
  /** Leave out the parts that `late` named (lowest quality). */
  trim(on) { this.plan.seen.forEach(s => s.geo.setDrawRange(0, on ? s.early : Infinity)); this.shadows.forEach((m, i) => m.geometry.setDrawRange(0, on ? this.casts[i].early : Infinity)); }
  /** Angles to positions, only when something turned. */
  pose() {
    if (!this.dirty) return; this.dirty = false; const T = this.table, { parts } = this.plan;
    for (let i = 0; i < parts.length; i++) { // movers come parents first
      const q = parts[i], up = q.up, at = q.at, ax = q.axis, px = at[0], py = at[1], pz = at[2], x = ax[0], y = ax[1], z = ax[2], a = this.angle[i], c = Math.cos(a), s = Math.sin(a), k = 1 - c, o = (i + 1) * 12;
      const r00 = c + x * x * k, r01 = x * y * k - z * s, r02 = x * z * k + y * s, r10 = y * x * k + z * s, r11 = c + y * y * k, r12 = y * z * k - x * s, r20 = z * x * k - y * s, r21 = z * y * k + x * s, r22 = c + z * z * k;
      const tx = px - r00 * px - r01 * py - r02 * pz, ty = py - r10 * px - r11 * py - r12 * pz, tz = pz - r20 * px - r21 * py - r22 * pz, u = up * 12;
      for (let r = 0; r < 3; r++) { const m0 = T[u + r * 4], m1 = T[u + r * 4 + 1], m2 = T[u + r * 4 + 2], m3 = T[u + r * 4 + 3]; T[o + r * 4] = m0 * r00 + m1 * r10 + m2 * r20; T[o + r * 4 + 1] = m0 * r01 + m1 * r11 + m2 * r21; T[o + r * 4 + 2] = m0 * r02 + m1 * r12 + m2 * r22; T[o + r * 4 + 3] = m0 * tx + m1 * ty + m2 * tz + m3; }
    }
  }
  dispose() { for (const m of this.mats) m.dispose(); this.group.removeFromParent(); }
}
/** Parents before children, as pose() needs them. */
export const byDepth = movers => { const d = o => { let n = 0; while ((o = o.parent)) n++; return n; }; return [...movers].sort((a, b) => d(a.o) - d(b.o)); };
