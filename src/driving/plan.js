// The shortest way a robot can drive from A to B, and how long that takes at least. Obstacles: the two foot bars of the HIVE frame, FLOWERS, walls, and robots that stand still. Exact shortest paths round corners (a graph of who sees whom), no grid. Headless.
import { MOTORS } from '../shared/constants.js';
import { extents } from '../game/geom.js';

export const ACC = 2.6, BRAKE = 3.8, TOP = 2.45;                   // m/s², m/s²: what robots reach on the TILES with the stick pushed all the way and let go; m/s: nobody gets faster on this FIELD, there is no room (measured, src/driving/top.mjs)
/** What we need to know about a robot: half its narrow side, top speed on the FIELD, how long it is, what it can carry. */
export function facts(spec) {
  const e = extents(spec), d = spec.drive, w = d.wheels[0], m = MOTORS[d.motors[0].model] || { freeRPM: 312 }; const it = spec.intake;
  return { inner: Math.min(e.halfW, (e.x1 - e.x0) / 2), ext: e, tank: d.type === 'tank', top: Math.min(TOP, m.freeRPM / 60 * 2 * Math.PI * w.r / (d.gear || 1) * .85), cap: Math.min(4, spec.path?.capacity ?? 4), front: it && (it.mouth.c[0] < 0 || it.side === 'back') ? -1 : 1, mouth: it ? Math.abs(it.mouth.c[0]) : e.x1, takes: new Set(it?.accepts || ['pollen']) };
}
/** Fixed obstacles: [x, z, half width, half depth] */
export function solids(fd) { const L = (fd.frame?.footBars || [-1, 1].map(s => ({ c: [s * .603, 0, 0], h: [.0251, 0, .4946] }))).map(b => [b.c[0], b.c[2], b.h[0], b.h[2]]); return { bars: L, half: fd.perimeter?.inner || 1.7938 }; }

/** Eight corners round a box grown by r: a box with its corners cut, close to a circle rolling round it. */
function ring([x, z, a, b], r) { const c = r * .4142, A = a + r, B = b + r; return [[A, -b - c], [A, b + c], [a + c, B], [-a - c, B], [-A, b + c], [-A, -b - c], [-a - c, -B], [a + c, -B]].map(([u, v]) => ({ x: x + u, z: z + v })); }
/** Does the line pq go through the inside of the convex polygon P (corners in one direction round)? */
function through(px, pz, qx, qz, P) { // clip the line by the sides
  let a = 0, b = 1; const dx = qx - px, dz = qz - pz, n = P.length;
  for (let i = 0; i < n; i++) { const c = P[i], d = P[(i + 1) % n], nx = d.z - c.z, nz = c.x - d.x, L = Math.hypot(nx, nz), s = ((px - c.x) * nx + (pz - c.z) * nz) / L + 1e-6, t = (dx * nx + dz * nz) / L; if (Math.abs(t) < 1e-12) { if (s >= 0) return false; } else { const u = -s / t; if (t > 0) { if (u < b) b = u; } else if (u > a) a = u; } if (a >= b) return false; } return b - a > 1e-4;
}
const inside = (p, P) => { for (let i = 0; i < P.length; i++) { const c = P[i], d = P[(i + 1) % P.length]; if ((p.x - c.x) * (d.z - c.z) + (p.z - c.z) * (c.x - d.x) > -1e-6) return false; } return true; };

export class Roads {
  /** boxes: solids().bars, plus robots that stand in the way as [x, z, half, half]. r: half the narrow side of the robot. half: half the FIELD. */
  constructor(boxes, r, half) {
    this.half = half - r * .9; this.R = boxes.map(b => ring(b, r)); this.boxes = boxes; this.r = r; const V = this.V = this.R.flat().filter(p => Math.abs(p.x) < this.half && Math.abs(p.z) < this.half && !this.R.some(P => inside(p, P))), n = V.length, D = this.D = Array.from({ length: n }, () => new Float64Array(n).fill(Infinity)); this.N = Array.from({ length: n }, () => new Int16Array(n).fill(-1));
    for (let i = 0; i < n; i++) { D[i][i] = 0; for (let j = 0; j < i; j++) if (this.free(V[i], V[j])) { D[i][j] = D[j][i] = Math.hypot(V[i].x - V[j].x, V[i].z - V[j].z); this.N[i][j] = j; this.N[j][i] = i; } }
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) { const a = D[i][k]; if (a === Infinity) continue; for (let j = 0; j < n; j++) if (a + D[k][j] < D[i][j] - 1e-9) { D[i][j] = a + D[k][j]; this.N[i][j] = this.N[i][k]; } }
  }
  /** Straight from p to q? pi, qi: narrower outlines for somebody who stands closer to a box than the robot is wide (turned the other way): he may leave, but not go nearer. */
  free(p, q, pi = null, qi = null) { for (let i = 0; i < this.R.length; i++) if (through(p.x, p.z, q.x, q.z, pi?.[i] && qi?.[i] ? pi[i].r < qi[i].r ? pi[i] : qi[i] : pi?.[i] || qi?.[i] || this.R[i])) return false; return true; }
  /** The point with the corners it sees. Make it once, use it for many ways. */
  spot(p) { const at = this.R.map((P, i) => { if (!inside(p, P)) return null; let r = this.r, Q = P; while (r > .02 && inside(p, Q)) Q = ring(this.boxes[i], r -= .015); Q.r = r; return Q; }), pi = at.some(Boolean) ? at : null, see = []; for (let i = 0; i < this.V.length; i++) if (this.free(p, this.V[i], pi)) see.push(i, Math.hypot(p.x - this.V[i].x, p.z - this.V[i].z)); return { x: p.x, z: p.z, pi, see }; }
  /** Metres from one spot to another. */
  far(a, b) { if (this.free(a, b, a.pi, b.pi)) return Math.hypot(a.x - b.x, a.z - b.z); let m = Infinity; this.via = null; for (let i = 0; i < a.see.length; i += 2) { const r = this.D[a.see[i]], c = a.see[i + 1]; if (c >= m) continue; for (let j = 0; j < b.see.length; j += 2) { const s = c + r[b.see[j]] + b.see[j + 1]; if (s < m) { m = s; this.via = [a.see[i], b.see[j]]; } } } return m < Infinity ? m : Math.hypot(a.x - b.x, a.z - b.z); /* squeezed in where no way is drawn */ }
  /** The way itself: [{x, z}, ...] with both ends. */
  way(a, b) { this.via = null; const m = this.far(a, b), P = [{ x: a.x, z: a.z }]; if (this.via) { let [i, j] = this.via; P.push(this.V[i]); while (i !== j) { i = this.N[i][j]; P.push(this.V[i]); } } P.push({ x: b.x, z: b.z }); return P; }
}
/** Seconds for d metres: from speed v0, at most `top`, with `v1` at the end. */
export function least(d, top, v0 = 0, v1 = 0, acc = ACC, brake = BRAKE) {
  if (d <= 0) return 0; v0 = Math.min(v0, top); v1 = Math.min(v1, top); const p = Math.sqrt((2 * d + v0 * v0 / acc + v1 * v1 / brake) / (1 / acc + 1 / brake)); // speed at which braking has to begin
  if (p < Math.max(v0, v1)) return 2 * d / Math.max(.05, v0 + v1); if (p <= top) return (p - v0) / acc + (p - v1) / brake; return (top - v0) / acc + (top - v1) / brake + (d - (top * top - v0 * v0) / 2 / acc - (top * top - v1 * v1) / 2 / brake) / top;
}
