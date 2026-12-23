// What a driver's strength (src/game/strength.js) is worth in rating points. Written by test/ranked/fit.mjs from 1495 full matches between AI drivers in the real simulation; how, and how well it fits: docs/RANKED.md.
// After a change to physics, rules or AI drivers these numbers are out of date: measure again.
const S = [0,0.5,1,1.5,2,2.5,3,3.5,4]; // strength
const R = { // rating at each of these strengths, straight lines in between
  offense: {"lambdabot":[567,805,932,1146,1521,1680,1969,2148,2358],"vespa":[710,930,1040,1236,1594,1735,2006,2168,2360],"wxyz-ri3d":[722,940,1047,1242,1597,1737,2006,2165,2356]},
  defense: {"lambdabot":[654,873,982,1178,1534,1675,1946,2106,2298],"vespa":[797,999,1090,1268,1607,1730,1983,2126,2300],"wxyz-ri3d":[808,1008,1097,1274,1611,1732,1983,2124,2295]},
};
export const ROBOTS = ["lambdabot","vespa","wxyz-ri3d"], RANGE = [725, 2350], BOT_RD = 66; // robots everybody has; ratings that all of them can play at; how unsure one of these ratings is
const line = (x, X, Y) => { let i = 1; while (i < X.length - 1 && x > X[i]) i++; const k = Math.min(1, Math.max(0, (x - X[i - 1]) / (X[i] - X[i - 1]))); return Y[i - 1] + k * (Y[i] - Y[i - 1]); };
export const ratingFor = (s, robot, style = 'offense') => line(s, S, R[style][robot]);
/** can this robot play at this rating in this style? Defending costs an AI driver so much that the strong end is out of reach */
export const inReach = (r, robot, style = 'offense') => r >= R[style][robot][0] && r <= R[style][robot].at(-1);
/** the strength that plays at this rating, for one robot and style */
export const strengthFor = (r, robot, style = 'offense') => +line(r, R[style][robot], S).toFixed(3);
