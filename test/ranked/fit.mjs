// Turns the calibration matches into ratings: node test/ranked/fit.mjs [write]
// Every AI driver gets R = curve(s) + robot + style, a team the average of its two, and the chance to win is the formula of the rating itself: 1 / (1 + 10^(-difference/400)).
// That makes it an ordinary logistic regression on won and lost. Points are measured against 1500 = half way between Easy (s = 1) and Medium (s = 3) on the mean of the three robots.
import fs from 'node:fs'; import { scaleJob } from './plan.js';
export const IDS = ['lambdabot', 'vespa', 'wxyz-ri3d'], KNOTS = [0, .5, 1, 1.5, 2, 2.5, 3, 3.5, 4], C = Math.LN10 / 400, HOLD = 1500;
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8').trim().split('\n').filter(Boolean).map(l => { const [k, red, blue] = l.split(','); return { k: +k, red: +red, blue: +blue }; });
/** features of one driver: hat functions over s, robot (sum to zero), robot x s, defence, defence x s */
export function feat(id, s, style) { const x = KNOTS.map(k => Math.max(0, 1 - Math.abs(s - k) / .5)), i = IDS.indexOf(id), z = (s - 2) / 2, r = [0, 1].map(j => i === 2 ? -1 : +(i === j)), d = style === 'd' || style === 'defense' ? 1 : 0; return [...x, ...r, ...r.map(v => v * z), d, d * z]; }
const P = feat('vespa', 2, 'o').length;
/** r = [red 1, red 2, blue 1, blue 2] as [id, s, style]; the difference of the team averages as features */
export const row = r => { const f = r.map(x => feat(...x)); return f[0].map((_, j) => (f[0][j] + f[1][j] - f[2][j] - f[3][j]) / 2); };
export function solve(A, b) { const n = b.length, M = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]]; for (let k = 0; k < n; k++) if (k !== i) { const f = M[k][i] / M[i][i]; if (f) for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; } } return M.map((r, i) => r[n] / r[i]); }
const inverse = A => { const n = A.length, cols = A.map((_, j) => solve(A, A.map((_, i) => +(i === j)))); return A.map((_, i) => cols.map(c => c[i])); };
export function fit(data, smooth = 2e-6, ridge = 2e-6) { // smooth: against kinks in the curve, ridge: robots and styles are alike until shown otherwise; both are weak next to thousands of matches
  let w = Array(P).fill(0); KNOTS.forEach((k, i) => { w[i] = 1500 + 200 * (k - 2); }); let H; const pen = Array.from({ length: P }, () => Array(P).fill(0)); for (let i = 1; i < KNOTS.length - 1; i++) for (const [a, x] of [[i - 1, 1], [i, -2], [i + 1, 1]]) for (const [b, y] of [[i - 1, 1], [i, -2], [i + 1, 1]]) pen[a][b] += smooth * x * y; for (let i = KNOTS.length; i < P; i++) pen[i][i] += ridge; const mid = [[2, 1], [6, 1]]; // anchor: mean of s = 1 and s = 3 is 1500
  for (let it = 0; it < 40; it++) { const g = Array(P).fill(0); H = pen.map(r => r.slice()); for (let i = 0; i < P; i++) for (let j = 0; j < P; j++) g[i] -= pen[i][j] * w[j]; for (const { x, y } of data) { let e = 0; for (let j = 0; j < P; j++) e += x[j] * w[j]; const p = 1 / (1 + Math.exp(-C * e)), v = C * C * p * (1 - p), d = C * (y - p); for (let i = 0; i < P; i++) if (x[i]) { g[i] += d * x[i]; for (let j = 0; j < P; j++) H[i][j] += v * x[i] * x[j]; } } const a = 1e-2, m = (w[2] + w[6]) / 2 - 1500; for (const [i] of mid) { g[i] -= a * m / 2; for (const [j] of mid) H[i][j] += a / 4; } const s = solve(H, g); w = w.map((v, i) => v + s[i]); if (Math.max(...s.map(Math.abs)) < 1e-6) break; }
  const V = inverse(H); return { w, V, at: (id, s, st) => { const f = feat(id, s, st); return f.reduce((a, v, i) => a + v * w[i], 0); }, se: (id, s, st) => { const f = feat(id, s, st); let v = 0; for (let i = 0; i < P; i++) for (let j = 0; j < P; j++) v += f[i] * f[j] * V[i][j]; return Math.sqrt(v); } };
}
export const load = (f = './scale.csv') => read(f).map(m => ({ ...m, r: scaleJob(m.k).r, y: m.red > m.blue ? 1 : m.red < m.blue ? 0 : .5 })).map(m => ({ ...m, x: row(m.r) }));
/** expected against seen, in groups of equal width; the error bar is the 95 % interval of Wilson */
export function groups(list, n = 10) { const out = []; for (let i = 0; i < n; i++) { const l = list.filter(({ p }) => p >= i / n && (p < (i + 1) / n || i === n - 1)); if (!l.length) continue; const N = l.length, e = l.reduce((a, x) => a + x.p, 0) / N, s = l.reduce((a, x) => a + x.y, 0) / N, z = 1.96, d = 1 + z * z / N, c = (s + z * z / 2 / N) / d, h = z * Math.sqrt(s * (1 - s) / N + z * z / 4 / N / N) / d; out.push({ n: N, expected: +e.toFixed(3), seen: +s.toFixed(3), lo: +(c - h).toFixed(3), hi: +(c + h).toFixed(3) }); } return out; }
export const chanceOf = (F, x) => 1 / (1 + Math.exp(-C * x.reduce((a, v, i) => a + v * F.w[i], 0)));
export const slope = l => { let a = 0, b = 1; for (let it = 0; it < 50; it++) { let g0 = 0, g1 = 0, h00 = 0, h01 = 0, h11 = 0; for (const { p, y } of l) { const t = Math.log(p / (1 - p)), q = 1 / (1 + Math.exp(-a - b * t)), v = q * (1 - q); g0 += y - q; g1 += (y - q) * t; h00 += v; h01 += v * t; h11 += v * t * t; } const D = h00 * h11 - h01 * h01; a += (h11 * g0 - h01 * g1) / D; b += (h00 * g1 - h01 * g0) / D; if (Math.abs(g0) + Math.abs(g1) < 1e-9) return { a, b, se: Math.sqrt(h00 / D) }; } return { a, b, se: NaN }; };
if (process.argv[2] === 'json') { // for plot.py
  const F = fit(load()), sc = await import('../../src/ranked/scale.js'), { checkJob } = await import('./plan.js'), l = read('./check.csv').map(m => { const j = checkJob(m.k, sc), d = (j.R[0] + j.R[1] - j.R[2] - j.R[3]) / 2, y = m.red > m.blue ? 1 : m.red < m.blue ? 0 : .5; return m.k & 1 ? { p: 1 / (1 + Math.exp(-C * d)), y } : { p: 1 / (1 + Math.exp(-C * d)), y, near: true }; }), both = l;
  console.log(JSON.stringify({ n: l.length, check: groups(both), slope: slope(both), near: groups(l.filter(x => x.near), 1), s: KNOTS, curve: Object.fromEntries(IDS.map(id => [id, KNOTS.map(s => Math.round(sc.ratingFor(s, id)))])) }));
} else if (process.argv[1]?.endsWith('fit.mjs')) {
  const all = load(), half = fit(all.filter(m => m.k < HOLD)), test = all.filter(m => m.k >= HOLD).map(m => ({ p: chanceOf(half, m.x), y: m.y })), F = fit(all); console.log(`${all.length} matches, ${all.filter(m => m.y === .5).length} ties`);
  if (test.length) { console.log(`fitted on ${all.length - test.length}, tried on ${test.length} others:`); console.table(groups(test)); const s = slope(test); console.log(`slope ${s.b.toFixed(3)} +- ${(1.96 * s.se).toFixed(3)} (1 = the formula is right), log loss ${(-test.reduce((a, { p, y }) => a + y * Math.log(p) + (1 - y) * Math.log(1 - p), 0) / test.length).toFixed(4)}`); }
  const mean = (s, st) => IDS.reduce((a, id) => a + F.at(id, s, st), 0) / 3; console.table(KNOTS.map(s => ({ s, mean: Math.round(mean(s, 'o')), ...Object.fromEntries(IDS.map(id => [id, Math.round(F.at(id, s, 'o'))])), 'defends (mean)': Math.round(mean(s, 'd')), 'error (sd)': Math.round(F.se('vespa', s, 'o')) })));
  if (process.argv[2] === 'write') {
    const tab = st => Object.fromEntries(IDS.map(id => { const v = KNOTS.map(s => Math.round(F.at(id, s, st))); for (let i = 1; i < v.length; i++) v[i] = Math.max(v[i], v[i - 1] + 1); return [id, v]; })), o = tab('o'), d = tab('d'), lo = Math.ceil(Math.max(...IDS.map(id => o[id][0])) / 25) * 25, hi = Math.floor(Math.min(...IDS.map(id => o[id].at(-1))) / 25) * 25, rd = Math.round(Math.sqrt(KNOTS.reduce((a, s) => a + IDS.reduce((b, id) => b + F.se(id, s, 'o') ** 2, 0), 0) / KNOTS.length / 3));
    fs.writeFileSync(new URL('../../src/ranked/scale.js', import.meta.url), `// What a driver's strength (src/game/strength.js) is worth in rating points. Written by test/ranked/fit.mjs from ${all.length} full matches between AI drivers in the real simulation; how, and how well it fits: docs/RANKED.md.
// After a change to physics, rules or AI drivers these numbers are out of date: measure again.
const S = ${JSON.stringify(KNOTS)}; // strength
const R = { // rating at each of these strengths, straight lines in between
  offense: ${JSON.stringify(o)},
  defense: ${JSON.stringify(d)},
};
export const ROBOTS = ${JSON.stringify(IDS)}, RANGE = [${lo}, ${hi}], BOT_RD = ${Math.max(rd, 20)}; // robots everybody has; ratings that all of them can play at; how unsure one of these ratings is
const line = (x, X, Y) => { let i = 1; while (i < X.length - 1 && x > X[i]) i++; const k = Math.min(1, Math.max(0, (x - X[i - 1]) / (X[i] - X[i - 1]))); return Y[i - 1] + k * (Y[i] - Y[i - 1]); };
export const ratingFor = (s, robot, style = 'offense') => line(s, S, R[style][robot]);
/** can this robot play at this rating in this style? Defending costs an AI driver so much that the strong end is out of reach */
export const inReach = (r, robot, style = 'offense') => r >= R[style][robot][0] && r <= R[style][robot].at(-1);
/** the strength that plays at this rating, for one robot and style */
export const strengthFor = (r, robot, style = 'offense') => +line(r, R[style][robot], S).toFixed(3);
`); console.log('written, range', lo, hi, 'rd', rd);
  }
}
