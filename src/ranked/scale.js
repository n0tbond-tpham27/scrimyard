// What a driver's strength (src/game/strength.js) is worth in rating points. Written by test/ranked/fit.mjs from 1500 full matches between AI drivers in the real simulation; how, and how well it fits: docs/RANKED.md.
// After a change to physics, rules or AI drivers these numbers are out of date: measure again.
const S = [0,0.5,1,1.5,2,2.5,3,3.5,4]; // strength
const R = { // rating at each of these strengths, straight lines in between
  offense: {"lambdabot":[690,830,961,1211,1562,1751,2012,2204,2422],"vespa":[828,939,1041,1262,1584,1745,1976,2139,2329],"wxyz-ri3d":[873,972,1062,1271,1581,1730,1949,2101,2278]},
  defense: {"lambdabot":[656,792,919,1166,1513,1699,1955,2143,2358],"vespa":[794,901,999,1217,1535,1692,1920,2079,2265],"wxyz-ri3d":[839,934,1021,1226,1532,1677,1893,2040,2214]},
};
export const ROBOTS = ["lambdabot","vespa","wxyz-ri3d"], RANGE = [875, 2275], BOT_RD = 64; // robots everybody has; ratings that all of them can play at; how unsure one of these ratings is
const line = (x, X, Y) => { let i = 1; while (i < X.length - 1 && x > X[i]) i++; const k = Math.min(1, Math.max(0, (x - X[i - 1]) / (X[i] - X[i - 1]))); return Y[i - 1] + k * (Y[i] - Y[i - 1]); };
export const ratingFor = (s, robot, style = 'offense') => line(s, S, R[style][robot]);
/** can this robot play at this rating in this style? Defending costs an AI driver so much that the strong end is out of reach */
export const inReach = (r, robot, style = 'offense') => r >= R[style][robot][0] && r <= R[style][robot].at(-1);
/** the strength that plays at this rating, for one robot and style */
export const strengthFor = (r, robot, style = 'offense') => +line(r, R[style][robot], S).toFixed(3);
