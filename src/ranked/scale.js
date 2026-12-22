// What a driver's strength (src/game/strength.js) is worth in rating points. Written by test/ranked/fit.mjs from 1975 full matches between AI drivers in the real simulation; how, and how well it fits: docs/RANKED.md.
// After a change to physics, rules or AI drivers these numbers are out of date: measure again.
const S = [0,0.5,1,1.5,2,2.5,3,3.5,4]; // strength
const R = { // rating at each of these strengths, straight lines in between
  offense: {"lambdabot":[713,870,1015,1184,1454,1657,1873,1997,2049],"vespa":[761,932,1090,1271,1555,1770,2000,2137,2203],"wxyz-ri3d":[783,940,1084,1251,1520,1722,1938,2061,2112]},
  defense: {"lambdabot":[779,843,895,970,1147,1256,1379,1410,1411],"vespa":[828,904,969,1057,1247,1370,1506,1550,1551],"wxyz-ri3d":[850,912,963,1037,1213,1321,1444,1474,1475]},
};
export const ROBOTS = ["lambdabot","vespa","wxyz-ri3d"], RANGE = [800, 2025], BOT_RD = 55; // robots everybody has; ratings that all of them can play at; how unsure one of these ratings is
const line = (x, X, Y) => { let i = 1; while (i < X.length - 1 && x > X[i]) i++; const k = Math.min(1, Math.max(0, (x - X[i - 1]) / (X[i] - X[i - 1]))); return Y[i - 1] + k * (Y[i] - Y[i - 1]); };
export const ratingFor = (s, robot, style = 'offense') => line(s, S, R[style][robot]);
/** can this robot play at this rating in this style? Defending costs an AI driver so much that the strong end is out of reach */
export const inReach = (r, robot, style = 'offense') => r >= R[style][robot][0] && r <= R[style][robot].at(-1);
/** the strength that plays at this rating, for one robot and style */
export const strengthFor = (r, robot, style = 'offense') => +line(r, R[style][robot], S).toFixed(3);
