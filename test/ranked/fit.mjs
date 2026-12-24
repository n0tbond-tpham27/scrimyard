// Turns the calibration matches into ratings: node test/ranked/fit.mjs [write]. The mathematics are in fitting.js.
import fs from 'node:fs'; import { IDS, KNOTS, C, HOLD, fit, rows, groups, chanceOf, slope, tables } from './fitting.js'; export * from './fitting.js';
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8').trim().split('\n').filter(Boolean).map(l => { const [k, red, blue] = l.split(','); return { k: +k, red: +red, blue: +blue }; });
export const load = (f = './scale.csv') => rows(read(f));
if (process.argv[2] === 'json') { // for plot.py
  const F = fit(load()), sc = await import('../../src/ranked/scale.js'), { checkJob } = await import('./plan.js'), l = read('./check.csv').map(m => { const j = checkJob(m.k, sc), d = (j.R[0] + j.R[1] - j.R[2] - j.R[3]) / 2, y = m.red > m.blue ? 1 : m.red < m.blue ? 0 : .5; return m.k & 1 ? { p: 1 / (1 + Math.exp(-C * d)), y } : { p: 1 / (1 + Math.exp(-C * d)), y, near: true }; }), both = l;
  console.log(JSON.stringify({ n: l.length, check: groups(both), slope: slope(both), near: groups(l.filter(x => x.near), 1), s: KNOTS, curve: Object.fromEntries(IDS.map(id => [id, KNOTS.map(s => Math.round(sc.ratingFor(s, id)))])) }));
} else if (process.argv[1]?.endsWith('fit.mjs')) {
  const all = load(), half = fit(all.filter(m => m.k < HOLD)), test = all.filter(m => m.k >= HOLD).map(m => ({ p: chanceOf(half, m.x), y: m.y })), F = fit(all); console.log(`${all.length} matches, ${all.filter(m => m.y === .5).length} ties`);
  if (test.length) { console.log(`fitted on ${all.length - test.length}, tried on ${test.length} others:`); console.table(groups(test)); const s = slope(test); console.log(`slope ${s.b.toFixed(3)} +- ${(1.96 * s.se).toFixed(3)} (1 = the formula is right), log loss ${(-test.reduce((a, { p, y }) => a + y * Math.log(p) + (1 - y) * Math.log(1 - p), 0) / test.length).toFixed(4)}`); }
  const mean = (s, st) => IDS.reduce((a, id) => a + F.at(id, s, st), 0) / 3; console.table(KNOTS.map(s => ({ s, mean: Math.round(mean(s, 'o')), ...Object.fromEntries(IDS.map(id => [id, Math.round(F.at(id, s, 'o'))])), 'defends (mean)': Math.round(mean(s, 'd')), 'error (sd)': Math.round(F.se('vespa', s, 'o')) })));
  if (process.argv[2] === 'write') {
    const { o, d, lo, hi, rd } = tables(F);
    fs.writeFileSync(new URL('../../src/ranked/scale.js', import.meta.url), `// What a driver's strength (src/game/strength.js) is worth in rating points. Written by test/ranked/fit.mjs from ${all.length} full matches between AI drivers in the real simulation; how, and how well it fits: docs/RANKED.md.
// After a change to physics, rules or AI drivers these numbers are out of date: measure again.
const S = ${JSON.stringify(KNOTS)}; // strength
const R = { // rating at each of these strengths, straight lines in between
  offense: ${JSON.stringify(o)},
  defense: ${JSON.stringify(d)},
};
export const ROBOTS = ${JSON.stringify(IDS)}, RANGE = [${lo}, ${hi}], BOT_RD = ${rd}; // robots everybody has; ratings that all of them can play at; how unsure one of these ratings is
const line = (x, X, Y) => { let i = 1; while (i < X.length - 1 && x > X[i]) i++; const k = Math.min(1, Math.max(0, (x - X[i - 1]) / (X[i] - X[i - 1]))); return Y[i - 1] + k * (Y[i] - Y[i - 1]); };
export const ratingFor = (s, robot, style = 'offense') => line(s, S, R[style][robot]);
/** can this robot play at this rating in this style? Defending costs an AI driver so much that the strong end is out of reach */
export const inReach = (r, robot, style = 'offense') => r >= R[style][robot][0] && r <= R[style][robot].at(-1);
/** the strength that plays at this rating, for one robot and style */
export const strengthFor = (r, robot, style = 'offense') => +line(r, R[style][robot], S).toFixed(3);
`); console.log('written, range', lo, hi, 'rd', rd);
  }
}
