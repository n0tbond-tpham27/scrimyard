// "Check it": plays the same full matches with two designs, one after the other, and compares pair by pair. Same seed, same bodies, same partner, same opponents.
import { BODIES, MIDDLE, simOf, tidy } from './design.js';
/** Match number k with design D in the first seat */
export function job(D, k) { const b = i => BODIES[(k * (i + 1) + i) % 3], mid = tidy(MIDDLE); return { seed: 9100000 + k, robots: [simOf(tidy(D), b(0)), simOf(mid, b(1)), simOf(mid, b(2)), simOf(mid, b(3))] }; }
const T = [0, 6.31, 2.92, 2.35, 2.13, 2.02, 1.94, 1.89, 1.86, 1.83, 1.81, 1.8, 1.78, 1.77, 1.76, 1.75, 1.75, 1.74, 1.73, 1.73, 1.72]; // 90 %, by pairs less one
/** pairs: [[points with A, points with B]] -> mean difference and its range; null below 3 pairs */
export function sum(pairs) { const n = pairs.length; if (n < 3) return null; const d = pairs.map(([a, b]) => b - a), v = d.reduce((x, y) => x + y, 0) / n, s = Math.sqrt(d.reduce((x, y) => x + (y - v) ** 2, 0) / (n - 1) / n), t = T[Math.min(20, n - 1)]; return { n, v, lo: v - t * s, hi: v + t * s, a: pairs.reduce((x, p) => x + p[0], 0) / n, b: pairs.reduce((x, p) => x + p[1], 0) / n }; }
/** Runs n pairs in the background. on(pairs, busy) after every match; returns stop() */
export function run({ A, B, n, workers, start, make, on, fail }) {
  const got = new Map(), todo = []; for (let k = 0; k < n; k++) todo.push([k, 0], [k, 1]); let left = todo.length, over = false; const W = [], end = () => { over = true; for (const w of W) w.terminate(); W.length = 0; };
  const next = w => { const j = todo.shift(); if (!j || over) return; const { seed, robots } = job(j[1] ? B : A, j[0]); w.postMessage({ id: j[0] * 2 + j[1], seed, robots }); };
  for (let i = 0; i < workers; i++) { let w; try { w = make(); } catch (e) { end(); fail(e); break; } W.push(w); w.onmessage = ({ data }) => { if (over) return; if (data.err) { end(); return fail(data.err); } if (data.ready) return next(w); const k = data.id >> 1, p = got.get(k) || [null, null]; p[data.id & 1] = data.pts; got.set(k, p); left--; const pairs = [...got.values()].filter(q => q[0] !== null && q[1] !== null); on(pairs, left); if (!left) end(); else next(w); }; w.onerror = e => { if (!over) { end(); fail(e.message || 'worker'); } }; w.postMessage({ start }); }
  return end;
}
