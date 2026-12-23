// Plan-view geometry shared by scoring, referee, human player and bots. World frame: x right, z toward the audience.
import { BALL } from '../shared/constants.js';

export const HALF = 1.7938;            // inside face of the perimeter (field.json perimeter.inner, from the field CAD)
export const fieldHalf = sim => sim.field?.data?.perimeter?.inner ?? sim.fieldBounds?.half ?? HALF;
export const ballR = b => b.r ?? BALL[b.kind].r;
export const isNectar = b => b.kind !== 'pollen';
export const nectarKind = alliance => alliance === 'red' ? 'nectarRed' : 'nectarBlue';
export const nectarAlliance = b => b.kind === 'nectarRed' ? 'red' : b.kind === 'nectarBlue' ? 'blue' : null;
export const other = alliance => alliance === 'red' ? 'blue' : 'red';
export const sideOf = alliance => alliance === 'red' ? -1 : 1;     // sign of x of the ALLIANCE's half
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
/** dist2(...) < r for r > 0, to the last bit, but without the slow Math.hypot unless it is a matter of the last digits. */
export function within(ax, az, bx, bz, r) { const x = ax - bx, z = az - bz, s = x * x + z * z, q = r * r; return s > q * 1.000000001 ? false : s < q * 0.999999999 ? true : Math.hypot(x, z) < r; }
/** Yaw that faces the direction (dx,dz). yaw 0 = +x, CCW positive seen from above, so +90 deg = -z. */
export const yawTo = (dx, dz) => Math.atan2(-dz, dx);
export const forward = yaw => ({ x: Math.cos(yaw), z: -Math.sin(yaw) });
export const right = yaw => ({ x: Math.sin(yaw), z: Math.cos(yaw) });

/** Robot-local plan-view extents of the chassis, from the spec colliders (falls back to dims). */
export function extents(spec) {
  if (spec.__ext) return spec.__ext;
  let e = null;
  for (const c of spec.colliders || []) {
    const a = c.rotY || 0, ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a));
    const hx = ca * c.h[0] + sa * c.h[2], hz = sa * c.h[0] + ca * c.h[2];
    e ||= { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
    e.x0 = Math.min(e.x0, c.c[0] - hx); e.x1 = Math.max(e.x1, c.c[0] + hx);
    e.z0 = Math.min(e.z0, c.c[2] - hz); e.z1 = Math.max(e.z1, c.c[2] + hz);
  }
  if (!e) { const { l = 0.4, w = 0.4 } = spec.dims || {}; e = { x0: -l / 2, x1: l / 2, z0: -w / 2, z1: w / 2 }; }
  for (const w of spec.drive?.wheels || []) {
    e.x0 = Math.min(e.x0, w.pos[0] - w.r); e.x1 = Math.max(e.x1, w.pos[0] + w.r);
    e.z0 = Math.min(e.z0, w.pos[2] - w.width / 2); e.z1 = Math.max(e.z1, w.pos[2] + w.width / 2);
  }
  e.radius = Math.hypot(Math.max(-e.x0, e.x1), Math.max(-e.z0, e.z1));
  e.halfW = Math.max(-e.z0, e.z1);
  try { Object.defineProperty(spec, '__ext', { value: e, enumerable: false }); } catch { /* frozen spec */ }
  return e;
}
/** Four plan-view corners of the robot footprint, optionally at another pose. */
export function footprint(robot, x = robot.pos.x, z = robot.pos.z, yaw = robot.yaw, grow = 0) {
  const e = extents(robot.spec), c = Math.cos(yaw), s = Math.sin(yaw), at = (a, b) => ({ x: x + a * c + b * s, z: z + a * -s + b * c }), x1 = e.x1 + grow, x0 = e.x0 - grow, z1 = e.z1 + grow, z0 = e.z0 - grow;
  return [at(x1, z0), at(x1, z1), at(x0, z1), at(x0, z0)];
}
export const rectPoly = r => [{ x: r.minX, z: r.minZ }, { x: r.maxX, z: r.minZ }, { x: r.maxX, z: r.maxZ }, { x: r.minX, z: r.maxZ }];

function separated(A, B) {
  for (let k = 0; k < 2; k++) for (let P = k ? B : A, i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], nx = b.z - a.z, nz = a.x - b.x;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const p of A) { const d = p.x * nx + p.z * nz; if (d < a0) a0 = d; if (d > a1) a1 = d; }
    for (const p of B) { const d = p.x * nx + p.z * nz; if (d < b0) b0 = d; if (d > b1) b1 = d; }
    if (a1 < b0 || b1 < a0) return true;
  }
  return false;
}
export const overlaps = (A, B) => !separated(A, B);
export function closestOnSeg(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz;
  const t = L ? clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / L, 0, 1) : 0;
  return { x: a.x + t * dx, z: a.z + t * dz };
}
/** Closest approach of two convex polygons: {d, p (on A), q (on B)}; d = 0 when they overlap. Hot: called for every pair of robot parts, so nothing is allocated on the way. */
const G = { d: 0, far: 0, p: null, x: 0, z: 0, flip: false };
function scan(P, Q, flip) {
  for (const p of P) for (let i = 0, n = Q.length; i < n; i++) {
    const a = Q[i], b = Q[(i + 1) % n], dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz, t = L ? clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / L, 0, 1) : 0; // closestOnSeg(p, a, b)
    const x = a.x + t * dx, z = a.z + t * dz, u = p.x - x, w = p.z - z; if (u * u + w * w > G.far) continue; const d = Math.hypot(u, w);
    if (d < G.d) { G.d = d; G.far = d * d * (1 + 1e-9); G.p = p; G.x = x; G.z = z; G.flip = flip; }
  }
}
export function polyGap(A, B) {
  G.d = G.far = Infinity; G.p = null; scan(A, B, false); scan(B, A, true);
  const c = { x: G.x, z: G.z }, best = !G.p ? { d: Infinity, p: A[0], q: B[0] } : G.flip ? { d: G.d, p: c, q: G.p } : { d: G.d, p: G.p, q: c };
  if (overlaps(A, B)) best.d = 0;
  return best;
}
/** Contact normal of two convex polygons, pointing from A to B: the separating axis with the least overlap (exact for flat contacts). */
export function contactNormal(A, B) {
  let best = -Infinity, nx = 1, nz = 0;
  for (const P of [A, B]) for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b.z - a.z, a.x - b.x) || 1, x = (b.z - a.z) / l, z = (a.x - b.x) / l;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const p of A) { const d = p.x * x + p.z * z; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
    for (const p of B) { const d = p.x * x + p.z * z; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
    if (b0 - a1 > best) { best = b0 - a1; nx = x; nz = z; }
    if (a0 - b1 > best) { best = a0 - b1; nx = -x; nz = -z; }
  }
  return [nx, nz];
}
/** The robot as it really stands on the plan: one convex polygon per collider and wheel, with its height range. An open intake mouth stays open. */
export function parts(robot) {
  const sp = robot.spec; let L = sp.__parts;
  if (!L) {
    L = (sp.colliders || []).map(c => { const a = c.rotY || 0, f = forward(a), r = right(a), [hx, hy, hz] = c.h;
      return { y0: c.c[1] - hy, y1: c.c[1] + hy, pts: [[hx, -hz], [hx, hz], [-hx, hz], [-hx, -hz]].map(([u, v]) => [c.c[0] + u * f.x + v * r.x, c.c[2] + u * f.z + v * r.z]) }; });
    for (const w of sp.drive?.wheels || []) { const [x, y, z] = w.pos, h = (w.width || 0.03) / 2; L.push({ y0: y - w.r, y1: y + w.r, pts: [[x + w.r, z - h], [x + w.r, z + h], [x - w.r, z + h], [x - w.r, z - h]] }); }
    if (!L.length) { const e = extents(sp); L = [{ y0: 0, y1: sp.dims?.h ?? 0.4, pts: [[e.x1, e.z0], [e.x1, e.z1], [e.x0, e.z1], [e.x0, e.z0]] }]; }
    try { Object.defineProperty(sp, '__parts', { value: L, enumerable: false }); } catch { /* frozen spec */ }
  }
  const { yaw } = robot, { x, z } = robot.pos, was = robot._parts; if (was && was.L === L && was.x === x && was.z === z && was.yaw === yaw && was.by === Math.cos) return was.P; // several ask in the same step. Nobody changes what comes back
  const f = forward(yaw), r = right(yaw), P = place(L, x, z, f, r); if (was) { was.L = L; was.x = x; was.z = z; was.yaw = yaw; was.by = Math.cos; was.P = P; } else if (robot.body) robot._parts = { L, x, z, yaw, by: Math.cos, P };
  return P;
}
function place(L, x, z, f, r) {
  return L.map(p => { const P = p.pts.map(([a, b]) => ({ x: x + a * f.x + b * r.x, z: z + a * f.z + b * r.z })); P.y0 = p.y0; P.y1 = p.y1; const a = P[0], c = P[2]; P.cx = (a.x + c.x) / 2; P.cz = (a.z + c.z) / 2; P.r = Math.hypot(a.x - c.x, a.z - c.z) / 2; return P; }); // cx, cz, r: circle around the four corners
}
/** Closest approach of two robots part by part (only parts that share a height): {d, A, B} with the two nearest parts. */
export function partsGap(PA, PB, stop = 0) {
  let best = { d: Infinity, A: PA[0], B: PB[0] };
  for (const a of PA) for (const b of PB) {
    if (a.y1 < b.y0 || b.y1 < a.y0) continue;
    if (best.d < Infinity && Math.hypot(a.cx - b.cx, a.cz - b.cz) - a.r - b.r > best.d + 1e-9) continue; // too far apart to be the nearest pair
    const g = polyGap(a, b); if (g.d < best.d) { best = { d: g.d, A: a, B: b }; if (g.d <= stop) return best; }
  }
  return best;
}
export const pointInPoly = (p, P) => overlaps([p, p, p], P);
export const inRect = (p, r, z) => p.x + r > z.minX && p.x - r < z.maxX && p.z + r > z.minZ && p.z - r < z.maxZ;
/** Ball (sphere, any height) at least partially inside an infinitely tall rectangular zone. */
export function ballInZone(pos, r, z) {
  const dx = Math.max(z.minX - pos.x, 0, pos.x - z.maxX), dz = Math.max(z.minZ - pos.z, 0, pos.z - z.maxZ);
  return dx * dx + dz * dz < r * r;
}
/** Smallest gap between the robot footprint and any perimeter wall (can be slightly negative). */
export const wallGap = (robot, half = HALF) => Math.min(...parts(robot).filter(P => P.y0 < 0.29).flat().map(p => Math.min(half - Math.abs(p.x), half - Math.abs(p.z))));
/** World position -> robot-local (x forward, y up from the tile plane, z right), using yaw only. */
export function toLocal(robot, p) {
  const c = Math.cos(robot.yaw), s = Math.sin(robot.yaw), dx = p.x - robot.pos.x, dz = p.z - robot.pos.z; // forward (c, -s), right (s, c)
  return { x: dx * c + dz * -s, y: p.y, z: dx * s + dz * c };
}
