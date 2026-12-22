// Evaluates the trained models (model.js, written by src/analysis/train.py). Plain tables and sums, a few microseconds per call. test/analysis.test.mjs compares with the training script.
import { MODEL as M } from './model.js';
import { side, NAMES, bank } from './features.js';
export { M as MODEL };

const K = M.knots, U = M.use.map(k => NAMES.indexOf(k)), clamp = (v, a, b) => v < a ? a : v > b ? b : v, at = Object.fromEntries(NAMES.map((k, i) => [k, i])), F = [[], []];
/** Straight line between the knots of the time left. */
function mix(w, rem) { const t = clamp(rem, K[0], K.at(-1)); let j = 0; while (j < K.length - 2 && t >= K[j + 1]) j++; const u = (t - K[j]) / (K[j + 1] - K[j]); return w[j] * (1 - u) + w[j + 1] * u; }
/** Points an ALLIANCE can still expect, on top of what it already has for certain. f = side() of features.js. */
export function rest(f) { let s = 0; for (let k = 0; k < U.length; k++) s += mix(M.rest[k], f[at.rem]) * (U[k] < 0 ? 1 : f[U[k]] / M.scale[k]); return s; }
/** Normal distribution, accurate to 1e-7 (W. J. Cody's rational form as used in Numerical Recipes, erfcc). */
export function normal(z) { const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + .5 * x), e = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (.37409196 + t * (.09678418 + t * (-.18628806 + t * (.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-.82215223 + t * .17087277))))))))); return z > 0 ? 1 - e / 2 : e / 2; }
export const spread = rem => Math.exp(mix(M.sigma, rem));
/** From two feature lists: {p: chance that red wins (a tie counts half), red, blue: expected final scores, margin} */
export function fromFeatures(r, b) { const er = r[at.bank] + rest(r), eb = b[at.bank] + rest(b); return { p: normal((er - eb) / spread(r[at.rem])), red: er, blue: eb, margin: er - eb }; }
/** The match at state row i of a log (or of a running recorder). After the last ball has come to rest the result is known. */
export function outlook(log, i) {
  const r = log.S[i]; if (r[1] === 5 || log.done && i === log.S.length - 1) { const R = log.score.red.total, B = log.score.blue.total; return { p: R > B ? 1 : R < B ? 0 : .5, red: R, blue: B, margin: R - B }; }
  return fromFeatures(side(log, i, 0, F[0]), side(log, i, 1, F[1]));
}
export { bank };

const expit = z => 1 / (1 + Math.exp(-z));
/** Chance that a POLLEN goes in. s: {d, ang, v, load, near, w} as the recorder notes them. aim: 0.2 = a steady driver (Medium bots), 0 = the best, 2.2 = beginners. Null outside the distances that were tried. */
export function shotChance(bot, s, aim = .2) {
  const r = M.bots.indexOf(bot), lim = M.shotRange[bot]; if (r < 0 || !lim || s.d < lim[0] - .15 || s.d > lim[1] + .15) return null;
  const w = M.shot, o = r * 7, a = Math.abs(s.ang) / 90, d = s.d, x = d - 1.4, v = s.v || 0, l = s.load || 0, g = 21;
  return expit(w[o] + w[o + 1] * x + w[o + 2] * x * x + w[o + 3] * a + w[o + 4] * a * a + w[o + 5] * Math.min(v, 1.5) + w[o + 6] * aim + w[g] * Math.min(v, 1.5) ** 2 + w[g + 1] * Math.min(l, 1.2) + w[g + 2] * Math.max(0, l - .85) + w[g + 3] * (s.near ? 1 : 0) + w[g + 4] * Math.min(s.w || 0, 2) + w[g + 5] * aim * d + w[g + 6] * a * d);
}
/** The best a robot can do from a standing start: {d, ang, p}. */
export function bestPlace(bot) { const lim = M.shotRange[bot]; if (!lim) return null; let b = null; for (let d = Math.ceil(lim[0] * 20) / 20; d <= lim[1]; d += .05) for (let ang = 0; ang <= 60; ang += 10) { const p = shotChance(bot, { d, ang, v: 0, load: .4 }); if (p != null && (!b || p > b.p)) b = { d, ang, p }; } return b; }
/** Points a ball in the CELL is worth on average (an eighth of a TIP, plus what stays in the CELL at the end). */
export const BALL = M.ball.points_per_made_ball;
/** What an action was worth, in points of margin per second: {v, lo, hi, n} or null when it was not tried often enough. */
export function actionValue(act, held, rem) { const r = M.actions.find(q => q[0] === act && held >= q[1] && held <= q[2] && rem >= q[3] && rem < q[4]); return r ? { v: r[6], lo: r[7], hi: r[8], n: r[5] } : null; }
/** Bots of a level with this robot, or null: {perBall, drive, aim, shoot: [quarter, middle, three quarters], hit, perMatch, ...} */
export const bench = (bot, level = 'regional') => M.bench[bot]?.[level] || null;
