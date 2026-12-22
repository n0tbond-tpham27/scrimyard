// What the models look at. The same code feeds the training data (src/analysis/export.mjs) and the game, so both always mean the same thing.
import { HEAD, SIDE, COLS, HZ, FLAG } from './recorder.js';

const S0 = HEAD.length, W = SIDE.length, at = k => SIDE.indexOf(k), I = Object.fromEntries(SIDE.map((k, i) => [k, i]));
export const TIP = 20, FREE = 0.62;                                // FREE: share of the first TIP that the 3 NECTAR staged in the CELL already make up
/** State of one ALLIANCE, in points or seconds. */
export const NAMES = ['rem', 'auto', 'last60', 'bank', 'cell', 'park', 'garden', 'load', 'pend', 'held', 'n', 'out', 'recent', 'floor', 'flowers', 'near', 'pace', 'opace', 'air', 'lpace'];

/** Balls on board and defended robots of ALLIANCE a in frame k. */
function crew(log, k, a) { const { F, n, robots } = log, o = Math.max(0, Math.min(k, F.length / (n * COLS) - 1)) * n * COLS; let held = 0, near = 0, m = 0; for (let i = 0; i < n; i++) if (robots[i].a === a) { m++; held += F[o + i * COLS + 3]; if (F[o + i * COLS + 4] & FLAG.near) near++; } return [held, near, m]; }
/** A TIP that is under way and not yet counted: the HIVE moves for a moment longer after the referee has counted it. */
function coming(S, i, a) { const o = S0 + a * W; if (!S[i][o + I.tipping]) return 0; let k = i; while (k > 0 && S[k][o + I.tipping]) k--; return S[k][o + I.tips] === S[i][o + I.tips] ? 1 : 0; }
/** Balls of the ALLIANCE that left a robot in the last second: neither on board nor in the CELL yet. */
function flying(log, t, a) { let n = 0; for (let k = log.shots.length - 1; k >= 0; k--) { const s = log.shots[k]; if (s.t > t) continue; if (t - s.t > .9) break; if (log.robots[s.r].a === a) n++; } return n; }
/** Output so far in points: TIPS, plus what lies in the CELL as its share of the next TIP. It rises with every ball, not only when the HIVE goes over. */
const output = (S, i, a) => { const o = S0 + a * W, r = S[i]; return TIP * (r[o + I.tips] + (r[o + I.tipping] ? coming(S, i, a) : Math.min(1.1, r[o + I.load])) - FREE); };

/** Features of ALLIANCE a (0 red, 1 blue) at state row i, in the order of NAMES. log: anything with S, F, n, robots (a finished log or a running Recorder's view). */
export function side(log, i, a, out = []) {
  const { S } = log, r = S[i], o = S0 + a * W, rem = Math.max(0, r[2]), t = r[0], ph = r[1], [held, near, n] = crew(log, Math.round(t * HZ), a), auto = ph <= 2 ? 1 : 0, now = output(S, i, a), pend = coming(S, i, a);
  const live = Math.max(1, t - (ph >= 3 ? 8 : 0)), pace = (now + 12) / (live + 30), opace = (output(S, i, 1 - a) + 12) / (live + 30); // points a second, pulled towards a slow start while little is known
  out[0] = rem; out[1] = auto; out[2] = Math.min(60, rem); out[3] = r[o + I.auto] + r[o + I.tip] + r[o + I.fouls]; out[4] = r[o + I.cell]; out[5] = r[o + I.park]; out[6] = r[o + I.garden]; out[7] = r[o + I.tipping] ? 0 : r[o + I.load]; out[8] = pend; out[9] = held; out[10] = n;
  out[11] = now; out[12] = now - output(S, Math.max(0, i - 30), a); out[13] = r[3] + r[4]; out[14] = r[5] + r[6] + r[7] + r[8]; out[15] = near; out[16] = pace; out[17] = opace; out[18] = flying(log, t, a); out[19] = Math.log(Math.max(.05, pace)); /* the first step up in pace says more than the next */ return out;
}
export const bank = (row, a) => { const o = S0 + a * W; return row[o + I.auto] + row[o + I.tip] + row[o + I.fouls]; };
export const total = (row, a) => row[S0 + a * W + at('total')];

/** A shot as the shot model sees it. ang is mirrored so that both sides of the opening are the same. */
export const SHOT = ['d', 'ang', 'v', 'load', 'near', 'w'];
export const shotX = s => [s.d, Math.abs(s.ang), s.v, s.load, s.near, s.w];
/** Shot place on one common map: red ALLIANCE, open CELL towards the audience (+z). */
export const place = (s, a) => ({ x: a ? -s.x : s.x, z: s.z * s.up });
