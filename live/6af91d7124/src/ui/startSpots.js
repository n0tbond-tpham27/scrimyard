// Legal starting places (manual G304): on your own side, touching the perimeter, clear of FLOWERS, the LOADING ZONE and staged POLLEN.
import { extents } from '../game/geom.js';
const STEP = .02;
const overlaps = (a, b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
/** Plan-view bounds of the robot at a quarter-turn pose. Its origin (wheelbase centre) is usually not the middle of its body, so use the real extents. */
export function box(p, spec) {
  const e = extents(spec), c = Math.cos(p.yaw), n = Math.sin(p.yaw), X = [], Z = [];
  for (const a of [e.x0, e.x1]) for (const b of [e.z0, e.z1]) { X.push(p.x + a * c + b * n); Z.push(p.z - a * n + b * c); }
  return { minX: Math.min(...X), maxX: Math.max(...X), minZ: Math.min(...Z), maxZ: Math.max(...Z) };
}
/** Things a robot may not cover at the start, for one alliance. */
export function blocked(F, a) {
  const out = F.flowers.map(f => ({ minX: f.pos[0] - .08, maxX: f.pos[0] + .08, minZ: f.pos[2] - .08, maxZ: f.pos[2] + .08 })); out.push(F.zones.loading[a]);
  for (const s of F.staging.pollen) if (String(s.where).startsWith('garden')) out.push({ minX: s.pos[0] - .04, maxX: s.pos[0] + .04, minZ: s.pos[2] - .04, maxZ: s.pos[2] + .04 });
  return out;
}
/** turn: 0 faces into the field, then quarter turns. others: boxes of robots already placed. */
export function legalSpots(F, a, spec, turn = 0, others = []) {
  const lim = F.perimeter.inner - .001, out = [], bad = [...blocked(F, a), ...others], red = a === 'red';   // 1 mm: touching, without starting inside the wall
  for (const [wall, face] of [['side', red ? 0 : Math.PI], ['audience', Math.PI / 2], ['rear', -Math.PI / 2]]) {
    const yaw = face + turn * Math.PI / 2, b = box({ x: 0, z: 0, yaw }, spec);
    if (wall === 'side') for (let z = -lim - b.minZ; z <= lim - b.maxZ; z += STEP) out.push({ x: red ? -lim - b.minX : lim - b.maxX, z, yaw });
    else { const z = wall === 'rear' ? -lim - b.minZ : lim - b.maxZ, from = red ? -lim - b.minX : .004 - b.minX, to = red ? -.004 - b.maxX : lim - b.maxX; for (let x = from; x <= to; x += STEP) out.push({ x, z, yaw }); }
  }
  return out.filter(p => { const q = box(p, spec); return !bad.some(o => overlaps(q, o)); });
}
export const nearest = (spots, x, z) => spots.reduce((m, p) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; return d < m.d ? { d, p } : m; }, { d: 1e9, p: null }).p;
/** Resolve a full line-up: your spot first, then everyone else at (or next to) their usual place. entries: [{spec, alliance, slot, want?, turn?}] */
export function lineUp(F, entries) {
  const placed = { red: [], blue: [] };
  return entries.map(e => { const d = F.startPoses.find(p => p.alliance === e.alliance && p.slot === e.slot), w = e.want || d, p = nearest(legalSpots(F, e.alliance, e.spec, e.turn || 0, placed[e.alliance]), w.x, w.z) || d, b = box(p, e.spec); placed[e.alliance].push({ minX: b.minX - .02, maxX: b.maxX + .02, minZ: b.minZ - .02, maxZ: b.maxZ + .02 }); return { x: p.x, z: p.z, yaw: Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw)) }; });
}
