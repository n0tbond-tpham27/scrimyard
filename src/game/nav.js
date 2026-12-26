// Light grid planner (A* on 8 cm cells) for AI drivers. Static obstacles: walls, HIVE frame rails, FLOWERS. Dynamic: other robots.
import { HALF, extents, clamp, within } from './geom.js';

const CELL = 0.08;
export class Nav {
  constructor(sim, rails, half = HALF) {
    this.sim = sim; this.rails = rails; this.half = half; this.n = Math.ceil(2 * half / CELL);
    this.g = new Float32Array(this.n * this.n); this.from = new Int32Array(this.n * this.n); this.cost = new Float32Array(this.n * this.n);
    this.closed = new Uint8Array(this.n * this.n); this.cache = new Map();
    this.mid = Float64Array.from({ length: this.n }, (_, i) => this.at(i)); this.heap = new Heap(8 * this.n * this.n + 8); this.far = null; // mid: middle of each cell; far: distance over so many cells across and down
  }
  idx(v) { return clamp(Math.floor((v + this.half) / CELL), 0, this.n - 1); }
  at(i) { return (i + 0.5) * CELL - this.half; }
  /** Static cost layer for a robot size: Infinity = cannot be there in any orientation, >0 = tight. */
  base(robot) {
    const e = extents(robot.spec), inner = Math.min(e.halfW, (e.x1 - e.x0) / 2), outer = e.radius, key = inner.toFixed(2) + outer.toFixed(2);
    if (this.cache.has(key)) return this.cache.get(key);
    const c = new Float32Array(this.n * this.n), flowers = this.sim.field.flowers || [];
    for (let iz = 0; iz < this.n; iz++) for (let ix = 0; ix < this.n; ix++) {
      const x = this.at(ix), z = this.at(iz);
      let d = Math.min(this.half - Math.abs(x), this.half - Math.abs(z)) + 0.02, soft = 0;
      for (const r of this.rails) d = Math.min(d, Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ)) - 0.02);
      for (const f of flowers) d = Math.min(d, Math.hypot(f.pos.x - x, f.pos.z - z) - 0.07);
      if (d < inner) soft = Infinity; else if (d < outer) soft = 1.5 * (outer - d) / (outer - inner);
      c[iz * this.n + ix] = soft;
    }
    this.cache.set(key, c); return c;
  }
  /**
   * Path of {x,z} from the robot to the goal, simplified by line of sight. opts.side = -1|+1 keeps the centre on that half (AUTO).
   * The goal itself may be tight against a wall; the planner then ends at the nearest free cell and the goal is appended.
   */
  path(robot, goal, { side = 0, avoid = [], over = 0 } = {}) {
    const n = this.n, base = this.base(robot), { g, from, closed, cost } = this, ro = extents(robot.spec).radius;
    cost.set(base);
    for (const o of this.sim.robots) {
      if (o === robot) continue;
      const R = 0.75 * (ro + extents(o.spec).radius), px = o.pos.x + o.vel.x * 0.35, pz = o.pos.z + o.vel.z * 0.35;
      this.stamp(cost, px, pz, R, 6); this.stamp(cost, px, pz, R + 0.18, 1);
    }
    for (const a of avoid) this.stamp(cost, a.x, a.z, a.r, a.c ?? 1.5);
    if (side) for (let ix = 0; ix < n; ix++) if (this.at(ix) * side < 0.22 - over) /* the whole robot, not only its middle: contact over the centre line in AUTO is G402 */ for (let iz = 0; iz < n; iz++) cost[iz * n + ix] = Infinity;
    g.fill(Infinity); closed.fill(0);
    const s = this.idx(robot.pos.z) * n + this.idx(robot.pos.x), tx = this.idx(goal.x), tz = this.idx(goal.z), t = tz * n + tx;
    if (this.farBy !== Math.hypot) { this.farBy = Math.hypot; this.far = new Float64Array(n * n); for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) this.far[a * n + b] = Math.hypot(a, b); }
    const heap = this.heap, far = this.far; heap.n = 0; heap.push(0, s); g[s] = 0; from[s] = -1;
    let best = s, bestH = Infinity, count = 0;
    while (heap.n) {
      const c = heap.pop(); if (closed[c]) continue; closed[c] = 1; if (++count > n * n) break;
      const cx = c % n, cz = (c - cx) / n, h = far[Math.abs(cx - tx) * n + Math.abs(cz - tz)], hard = cost[c] === Infinity, gc = g[c];
      if (h < bestH) { bestH = h; best = c; }
      if (c === t) break;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= n || z >= n) continue;
        const k = z * n + x; if (closed[k]) continue;
        let w = cost[k];
        if (w === Infinity) { if (hard) w = 8; else continue; }     // allowed only to climb out of a tight spot
        else if (dx && dz && (cost[cz * n + x] === Infinity || cost[z * n + cx] === Infinity)) continue;
        const ng = gc + (dx && dz ? 1.414 : 1) * (1 + w);
        if (ng < g[k]) { g[k] = ng; from[k] = c; heap.push(ng + far[Math.abs(x - tx) * n + Math.abs(z - tz)], k); }
      }
    }
    const cells = []; for (let c = best; c !== -1; c = from[c]) cells.push(c);
    cells.reverse();
    const pts = cells.map(c => ({ x: this.at(c % n), z: this.at((c - c % n) / n) }));
    const out = []; let i = 0;
    while (i < pts.length - 1) {
      let j = Math.min(pts.length - 1, i + 14);
      while (j > i + 1 && !this.clear(cost, pts[i], pts[j])) j--;
      out.push(pts[j]); i = j;
    }
    if (bestH * CELL < 0.6 || !out.length) { if (out.length && bestH < 1.5) out.pop(); out.push({ x: goal.x, z: goal.z }); }
    out.reached = bestH * CELL < 0.6;
    out.length_m = out.reduce((acc, p) => { acc.d += Math.hypot(p.x - acc.x, p.z - acc.z); acc.x = p.x; acc.z = p.z; return acc; }, { d: 0, x: robot.pos.x, z: robot.pos.z }).d;
    return out;
  }
  stamp(cost, x, z, R, w) {
    const a = this.idx(x - R), b = this.idx(x + R), c = this.idx(z - R), d = this.idx(z + R);
    const M = this.mid, n = this.n; if (!(R > 0)) return;
    for (let iz = c; iz <= d; iz++) for (let ix = a; ix <= b; ix++) if (within(M[ix], M[iz], x, z, R)) cost[iz * n + ix] += w;
  }
  clear(cost, a, b) {
    const L = Math.hypot(b.x - a.x, b.z - a.z), k = Math.ceil(L / (CELL * 0.5));
    for (let i = 1; i <= k; i++) if (cost[this.idx(a.z + (b.z - a.z) * i / k) * this.n + this.idx(a.x + (b.x - a.x) * i / k)] > 0.8) return false;
    return true;
  }
}
/** Smallest first. Equal keys come out in the order that a plain binary heap gives them: the routes depend on it. */
class Heap {
  constructor(size) { this.k = new Float64Array(size); this.c = new Int32Array(size); this.n = 0; }
  push(key, cell) { const { k, c } = this; let i = this.n++; while (i) { const p = (i - 1) >> 1, q = k[p]; if (q <= key) break; k[i] = q; c[i] = c[p]; i = p; } k[i] = key; c[i] = cell; }
  pop() {
    const { k, c } = this, top = c[0], n = --this.n; if (!n) return top; const key = k[n], cell = c[n]; let i = 0;
    for (;;) { let l = 2 * i + 1; if (l >= n) break; if (l + 1 < n && k[l + 1] < k[l]) l++; if (key <= k[l]) break; k[i] = k[l]; c[i] = c[l]; i = l; } k[i] = key; c[i] = cell; return top;
  }
}
