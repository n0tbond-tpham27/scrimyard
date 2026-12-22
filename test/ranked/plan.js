// The matches of the calibration, made from numbers only, so that a stored result needs no more than its number k and the plan's name.
const IDS = ['lambdabot', 'vespa', 'wxyz-ri3d'], rngOf = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const HAB = ['speed', 'settle', 'aimNoise', 'aimTol', 'think', 'margin', 'pause', 'fumble', 'cap', 'flowers', 'plan', 'autos'];
/** What is one habit worth? Two equal pairs of robots at s = 2; one side has a single habit of s = 1 or s = 3. */
export function habitJob(k) { const r = rngOf(7e6 + k), i = k % 26, h = HAB[i >> 1], to = i % 2 ? 3 : 1, a = IDS[r() * 3 | 0], b = IDS[r() * 3 | 0], flip = r() < .5, S = h ? 2 : to, but = h ? { [h]: to } : null, x = [[a, S, 'o', but], [b, S, 'o', but]], y = [[a, 2], [b, 2]]; return { k, seed: 500000 + k, r: flip ? [...y, ...x] : [...x, ...y], h: h || 'all', to, flip }; }
/** The scale: four drivers around a common strength, robots drawn, now and then a defender. */
export function scaleJob(k) { const r = rngOf(9e6 + k), c = r() * 4.4 - .2, n = () => (r() + r() + r() + r() - 2), r2 = v => Math.round(v * 100) / 100, one = d => [IDS[r() * 3 | 0], r2(Math.min(4, Math.max(0, c + n()))), r() < d ? 'd' : 'o']; return { k, seed: 1000000 + k, r: [one(0), one(.2), one(0), one(.2)] }; }
/** The test of the finished scale, with matches it has not seen: drivers chosen by rating. Even k: a ranked match as the game would offer it. Odd k: four ratings drawn within 700 points, so that every gap comes up. sc = src/ranked/scale.js */
export function checkJob(k, sc) {
  const r = rngOf(12e6 + k), [lo, hi] = sc.RANGE, g = v => (r() * 2 - 1) * v, lim = v => Math.min(hi, Math.max(lo, Math.round(v / 5) * 5)), c = lo + r() * (hi - lo), one = (v, d = 0) => { const id = IDS[r() * 3 | 0], R = lim(v), st = r() < d && sc.inReach(R, id, 'defense') ? 'd' : 'o'; return [id, sc.strengthFor(R, id, st === 'd' ? 'defense' : 'offense'), st, R]; };
  let four; if (k % 2) { const s = [0, 1].map(() => g(350)); four = [one(c + s[0] + g(150)), one(c + s[0] + g(150), .15), one(c + s[1] + g(150)), one(c + s[1] + g(150), .15)]; } else { const me = one(c), mate = one(me[3] + g(75)), want = (me[3] + mate[3]) / 2 + g(55), h = r() * 90, a = one(want + h), b = one(2 * want - a[3], .15); four = [me, mate, a, b]; if (r() < .5) four = [a, b, me, mate]; }
  return { k, seed: 3000000 + k, r: four.map(x => x.slice(0, 3)), R: four.map(x => x[3]) };
}
