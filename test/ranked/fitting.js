// The mathematics of the Climb scale, without files: used by fit.mjs in Node and by the night farm in a browser.
// Every AI driver gets R = curve(s) + robot + style, a team the average of its two, and the chance to win is the formula of the rating itself: 1 / (1 + 10^(-difference/400)).
// That makes it an ordinary logistic regression on won and lost. Points are measured against 1500 = half way between Easy (s = 1) and Medium (s = 3) on the mean of the three robots.
import { scaleJob } from './plan.js';
export const IDS = ['lambdabot', 'vespa', 'wxyz-ri3d'], KNOTS = [0, .5, 1, 1.5, 2, 2.5, 3, 3.5, 4], C = Math.LN10 / 400, HOLD = 1100;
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
/** expected against seen, in groups of equal width; the error bar is the 95 % interval of Wilson */
export function groups(list, n = 10) { const out = []; for (let i = 0; i < n; i++) { const l = list.filter(({ p }) => p >= i / n && (p < (i + 1) / n || i === n - 1)); if (!l.length) continue; const N = l.length, e = l.reduce((a, x) => a + x.p, 0) / N, s = l.reduce((a, x) => a + x.y, 0) / N, z = 1.96, d = 1 + z * z / N, c = (s + z * z / 2 / N) / d, h = z * Math.sqrt(s * (1 - s) / N + z * z / 4 / N / N) / d; out.push({ n: N, expected: +e.toFixed(3), seen: +s.toFixed(3), lo: +(c - h).toFixed(3), hi: +(c + h).toFixed(3) }); } return out; }
export const chanceOf = (F, x) => 1 / (1 + Math.exp(-C * x.reduce((a, v, i) => a + v * F.w[i], 0)));
export const slope = l => { let a = 0, b = 1; for (let it = 0; it < 50; it++) { let g0 = 0, g1 = 0, h00 = 0, h01 = 0, h11 = 0; for (const { p, y } of l) { const t = Math.log(p / (1 - p)), q = 1 / (1 + Math.exp(-a - b * t)), v = q * (1 - q); g0 += y - q; g1 += (y - q) * t; h00 += v; h01 += v * t; h11 += v * t * t; } const D = h00 * h11 - h01 * h01; a += (h11 * g0 - h01 * g1) / D; b += (h00 * g1 - h01 * g0) / D; if (Math.abs(g0) + Math.abs(g1) < 1e-9) return { a, b, se: Math.sqrt(h00 / D) }; } return { a, b, se: NaN }; };
/** matches {k, red, blue} of the plan "scale" as rows for fit() */
export const rows = list => list.map(m => ({ ...m, r: scaleJob(m.k).r, y: m.red > m.blue ? 1 : m.red < m.blue ? 0 : .5 })).map(m => ({ ...m, x: row(m.r) }));
/** The tables of src/ranked/scale.js: rating at each knot for robots and styles, always rising; the range that all robots reach; how unsure one rating is */
export function tables(F) {
    const tab = st => Object.fromEntries(IDS.map(id => { const v = KNOTS.map(s => Math.round(F.at(id, s, st))); for (let i = 1; i < v.length; i++) v[i] = Math.max(v[i], v[i - 1] + 1); return [id, v]; })), o = tab('o'), d = tab('d'), lo = Math.ceil(Math.max(...IDS.map(id => o[id][0])) / 25) * 25, hi = Math.floor(Math.min(...IDS.map(id => o[id].at(-1))) / 25) * 25, rd = Math.round(Math.sqrt(KNOTS.reduce((a, s) => a + IDS.reduce((b, id) => b + F.se(id, s, 'o') ** 2, 0), 0) / KNOTS.length / 3));
    return { o, d, lo, hi, rd: Math.max(rd, 20) };
}
/** scale.js as an object without writing the file: the night farm fits in the page and goes on with the check at once (test/ranked/night.py) */
export function scaleOf({ o, d, lo, hi }) {
  const R = { offense: o, defense: d }, line = (x, X, Y) => { let i = 1; while (i < X.length - 1 && x > X[i]) i++; const k = Math.min(1, Math.max(0, (x - X[i - 1]) / (X[i] - X[i - 1]))); return Y[i - 1] + k * (Y[i] - Y[i - 1]); };
  return { ROBOTS: IDS, RANGE: [lo, hi], ratingFor: (s, id, st = 'offense') => line(s, KNOTS, R[st][id]), inReach: (r, id, st = 'offense') => r >= R[st][id][0] && r <= R[st][id].at(-1), strengthFor: (r, id, st = 'offense') => +line(r, R[st][id], KNOTS).toFixed(3) };
}
