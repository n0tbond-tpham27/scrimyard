// The plain picture, for phones whose graphics card cannot work out light, reflections and shadows for every point (quality levels 4 and 5, main.js). The scene stays the same, only its materials change:
// - Light is worked out once per corner of a model instead of once per point, with the lights of arena.js written down as a few numbers. A point then costs nothing, or one look into a picture.
// - No shadow map: the shadows of what stands still are in a picture of the floor (assets/ui/floor.jpg, made by src/front/floorpic.mjs), robots and balls get one soft dark spot each, where the main lamp would throw their shadow.
// - Fewer corners: paint.js leaves out detail finer than a point of the picture, the people in the stands are coarser.
// Never used on a device that keeps up. New things in the hall: an ordinary MeshStandardMaterial is changed here by itself; anything else stays as it is.
import * as THREE from 'three';
import { SHADOW_LAYER, HEAD, FIND, PLACE, TURN, PAINTS } from './paint.js';

// The hall's light, from arena.js: main lamp, second lamp, sky and ground, and the four strips of the ceiling as a formula in the height that a surface looks at (fits the blurred room to about 5 %).
const LIGHT = `
const vec3 KEY = vec3(.2454, .8949, .3753), KEY_C = vec3(.7958, .7066, .5754), FILL = vec3(-.4243, .7071, -.5657), FILL_C = vec3(.1291, .1481, .2069);
const vec3 SKY = vec3(.1751, .1469, .1046), GROUND = vec3(.0042, .0018, .0006), ROOM = vec3(1.86, 1.62, 1.252);
float glint(vec3 n, vec3 v, vec3 l, float a, float nv) { float k = max(dot(n, l), 0.), h = max(dot(n, normalize(v + l)), 0.), d = h * h * (a * a - 1.) + 1.; return k * a * a / (d * d) * .5 / max(mix(2. * k * nv, k + nv, a), .05); }
vec3 plainLight(vec3 c, float rough, float metal, vec3 n, vec3 v, float room) {
  float up = .5 + .5 * n.y; vec3 r = reflect(-v, n); float nv = clamp(dot(n, v), 0., 1.), k = max(dot(n, KEY), 0.);
  vec3 soft = KEY_C * k + FILL_C * max(dot(n, FILL), 0.) + mix(GROUND, SKY, up) + ROOM * room * up * up;
  vec3 f0 = mix(vec3(.04), c, metal); vec4 e = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float g = min(e.x * e.x, exp2(-9.28 * nv)) * e.x + e.y;
  vec3 mirror = f0 * (-1.04 * g + e.z) + 1.04 * g + e.w; float a = max(rough * rough, .12);
  return c * (1. - metal) * soft + mirror * ROOM * room * 1.6 * pow(max(.5 + .5 * r.y, 0.), mix(7., 2.2, rough)) + f0 * (KEY_C * glint(n, v, KEY, a, nv) + FILL_C * glint(n, v, FILL, a, nv));
}
vec3 plainTone(vec3 c) { // three's neutral tone mapping, then the curve of the screen
  float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p > .76) { float s = 1. - .0576 / (p + .24 - .76); c *= s / p; c = mix(c, vec3(s), 1. - 1. / (.15 * (p - s) + 1.)); }
  return mix(12.92 * c, 1.055 * pow(max(c, vec3(1e-5)), vec3(.41666)) - .055, step(.0031308, c));
}
`;
const VERTEX = `
#ifdef PAINTED
${HEAD}uniform vec4 uPaint[${PAINTS * 2}];
#endif
uniform vec3 color, glow; uniform vec4 look; uniform float mean; uniform vec2 fogAt; uniform vec3 fogTone;
varying mediump vec3 vTone;
#ifdef PICTURE
uniform mat3 turn; varying vec2 vAt;
#endif
#ifdef FAR
varying float vFar;
#endif
${LIGHT}
void main() {
#ifdef PAINTED
  ${FIND} ${PLACE} ${TURN} vec3 c = uPaint[paintId * 2].rgb, shine = c * uPaint[paintId * 2 + 1].y; float rough = uPaint[paintId * 2].a, metal = uPaint[paintId * 2 + 1].x;
#else
  vec3 transformed = position, objectNormal = normal, c = color * mean, shine = glow; float rough = look.x, metal = look.y;
#endif
#ifdef USE_INSTANCING
  transformed = (instanceMatrix * vec4(transformed, 1.)).xyz; objectNormal = mat3(instanceMatrix) * objectNormal;
#endif
#ifdef USE_INSTANCING_COLOR
  c *= instanceColor;
#endif
  vec4 at = modelMatrix * vec4(transformed, 1.); vec3 n = normalize(mat3(modelMatrix) * objectNormal), v = normalize(cameraPosition - at.xyz);
#ifdef BOTH
  if (dot(n, v) < 0.) n = -n;
#endif
#ifdef BACK
  n = -n;
#endif
  vec4 eye = viewMatrix * at; gl_Position = projectionMatrix * eye; vTone = plainTone(plainLight(c, rough, metal, n, v, look.z) + shine);
#ifdef FAR
  vFar = -eye.z;
#else
  vTone = mix(vTone, fogTone, smoothstep(fogAt.x, fogAt.y, -eye.z));
#endif
#ifdef FLOOR
  vAt = vec2(.5 + at.x / look.w * .5, .5 - at.z / look.w * .5);
#elif defined(PICTURE)
  vAt = (turn * vec3(uv, 1.)).xy;
#endif
}`;
const FRAGMENT = `
varying mediump vec3 vTone; uniform mediump float opacity;
#ifdef PICTURE
uniform mediump sampler2D map; varying vec2 vAt;
#endif
#ifdef FAR
varying float vFar; uniform vec2 fogAt; uniform vec3 fogTone;
#endif
void main() {
  mediump vec4 c = vec4(vTone, opacity);
#ifdef PICTURE
  mediump vec4 t = texture2D(map, vAt);
  #ifdef CUT
  if (t.a < .5) discard;
  #endif
  #ifdef FLOOR
  c.rgb = t.rgb;
  #elif defined(FAR)
  c.rgb *= 1. + (t.g - .415) * .8; // a dark, shiny floor: most of what is seen is light on it, not its colour
  #else
  c.rgb *= sqrt(t.rgb);
  #endif
#endif
#ifdef HOLLOW
  if (!gl_FrontFacing) c.rgb *= .67;
#endif
#ifdef FAR
  c.rgb = mix(c.rgb, fogTone, smoothstep(fogAt.x, fogAt.y, vFar));
#endif
  gl_FragColor = c;
}`;

let on = false, fog = null, wait = 0; const todo = [];
/** In the middle of a match the coarser models are made one by one, some pictures apart: together they would stop a slow phone for a moment. Call once per picture. */
export const trickle = () => { if (todo.length && ++wait % 12 === 0) todo.shift()(); };
const made = new Set(), fogV = new THREE.Vector2(10, 24), fogAt = { get value() { if (fog) fogV.set(fog.near, fog.far); return fogV; } }, fogTone = { value: new THREE.Color(0x0d0805) };
export const isPlain = () => on;
/** The plain twin of a material. more: { floor: picture of the floor, half: half its side in metres } or { far: true } for surfaces so large that the fog has to be worked out per point. */
function twin(m, more = {}) {
  const T = m.userData.tables, pic = more.floor || (!T && m.map) || null, D = {}; if (T) D.PAINTED = 1; if (pic) D.PICTURE = 1; if (more.floor) D.FLOOR = 1; if (more.far) D.FAR = 1; if (m.alphaTest) D.CUT = 1; if (m.userData.hollow) D.HOLLOW = 1; if (m.side === THREE.DoubleSide) D.BOTH = 1; if (m.side === THREE.BackSide) D.BACK = 1; if (pic && !more.floor) pic.updateMatrix();
  const e = m.emissiveMap && m.emissiveMap === m.map ? m.emissive.clone().multiplyScalar(m.emissiveIntensity) : new THREE.Color(m.emissive).multiplyScalar(m.emissiveIntensity);
  const p = new THREE.ShaderMaterial({ defines: D, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: m.side, transparent: m.transparent, depthWrite: m.depthWrite, polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits,
    uniforms: { ...T, color: { value: m.color }, glow: { value: e }, look: { value: new THREE.Vector4(m.roughness, m.metalness, .62 /* arena.js, environmentIntensity; three does not ask a material's own envMapIntensity then */, more.half || 1) }, mean: { value: more.far ? .42 : 1 }, opacity: { value: m.opacity }, map: { value: pic }, turn: { value: pic && !more.floor ? pic.matrix : new THREE.Matrix3() }, fogAt, fogTone } });
  p.name = 'plain'; made.add(p); p.addEventListener('dispose', () => made.delete(p)); return p;
}
/** Change what is under `root` to the plain picture, if that is on, or back. Call it for everything that is put into the hall later (robots). mesh.userData.thin: a coarser geometry, or a function that makes it; mesh.userData.plain: what twin() needs to know. */
export function dress(root, plain = on, softly = false) {
  root.traverse(o => {
    if (!o.isMesh || o.layers.mask === 1 << SHADOW_LAYER || Array.isArray(o.material)) return; const U = o.userData;
    if (plain) { if (!U.rich) { if (!o.material.isMeshStandardMaterial) return; U.rich = o.material; U.dense = o.geometry; } o.material = U.twin ||= twin(U.rich, U.plain); if (U.thin) { const thin = () => { if (U.rich) o.geometry = typeof U.thin === 'function' ? U.thin = U.thin() : U.thin; }; if (softly) todo.push(thin); else thin(); } }
    else if (U.rich) { o.material = U.rich; o.geometry = U.dense; U.rich = null; }
  });
}
/** Switch it. scene: the hall, or null when it is not built yet (then it is built plain). True when something changed. */
export function setPlain(v, scene, softly = false) { if (scene) fog = scene.fog; if (v === on) return false; on = v; todo.length = 0; if (scene) dress(scene, v, softly); return true; }
/** What dress() made for something that goes away. */
export function undress(root) { root.traverse(o => { const U = o.userData; if (!U.twin) return; if (U.rich) { o.material = U.rich; o.geometry = U.dense; U.rich = null; } U.twin.dispose(); U.twin = null; }); }

/** One soft dark spot under each robot and ball, where the main lamp throws its shadow. All of them are one draw call. */
export class Spots {
  constructor(max = 80) {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); g.setAttribute('kind', this.kind = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2)); this.kind.setUsage(THREE.DynamicDrawUsage); this.max = max; this.n = 0;
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, vertexShader: 'attribute vec2 kind; varying mediump vec2 vAt, vKind; void main() { vAt = position.xz; vKind = kind; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'varying mediump vec2 vAt, vKind; void main() { mediump vec2 a = clamp((1. - abs(vAt)) * 3.2, 0., 1.); mediump float b = clamp(1.25 - dot(vAt, vAt) * 1.25, 0., 1.); gl_FragColor = vec4(.018, .016, .022, mix(b, a.x * a.y, vKind.x) * vKind.y); }' }), max);
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.count = 0; this.mesh.renderOrder = -1; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.matrixAutoUpdate = false; this.mesh.name = 'spots';
  }
  begin() { this.n = 0; }
  put(x, z, lx, lz, yaw, box, dark) { if (this.n >= this.max) return; const M = this.mesh.instanceMatrix.array, o = this.n * 16, c = Math.cos(yaw), s = Math.sin(yaw), K = this.kind.array; M[o] = c * lx; M[o + 1] = 0; M[o + 2] = -s * lx; M[o + 4] = 0; M[o + 5] = 1; M[o + 6] = 0; M[o + 8] = s * lz; M[o + 9] = 0; M[o + 10] = c * lz; M[o + 12] = x; M[o + 13] = .0035; M[o + 14] = z; M[o + 15] = 1; K[this.n * 2] = box; K[this.n * 2 + 1] = dark; this.n++; }
  robot(p, yaw, l, w, h) { const y = Math.max(0, p.y) + h * .32; this.put(p.x - y * .274, p.z - y * .419, l * .62, w * .62, yaw, 1, .4); }
  ball(p, r) { const y = p.y - r; if (y < -.05 || y > 3) return; const q = r * (1.15 + Math.min(1, y) * .35), x = p.x - Math.max(0, p.y) * .274, z = p.z - Math.max(0, p.y) * .419; if (Math.abs(x) > 1.77 || Math.abs(z) > 1.77) return; this.put(x, z, q, q, 0, 0, .45 / (1 + Math.max(0, y) * .5)); }
  end() { const m = this.mesh; m.count = this.n; m.visible = this.n > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, this.n * 16); m.instanceMatrix.needsUpdate = true; this.kind.needsUpdate = true; }
}

let floor = null;
/** The picture of the floor. Resolves to null when it does not arrive: then the tiles have one colour, and their seams stay. */
export const loadFloor = () => floor ||= (async () => { const i = new Image(); i.src = './assets/ui/floor.jpg'; await i.decode(); const t = new THREE.Texture(i); t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; })().catch(() => { floor = null; return null; });
