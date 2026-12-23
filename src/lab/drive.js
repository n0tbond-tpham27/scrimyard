// How the drive of the simulated robots answers to the two brakes of robot.js, measured with test/lab/drive.mjs (mean of the three bodies, SIM 3).
// Per top speed: [brake on the stick in s, seconds to 90 % of top speed], [stick for turning, seconds for half a turn]. The first line of each is the robot without a brake.
export const DRIVE = [
  [0.8,[[0.05,0.251],[0.8,0.706],[1.367,1.189],[1.933,1.675],[2.5,2.158]],[[0.2,1.118],[1.5,1.118],[1.667,1.219],[1.833,1.319],[2.0,1.419]]],
  [1.1,[[0.05,0.331],[0.8,0.747],[1.367,1.219],[1.933,1.703],[2.5,2.189]],[[0.2,0.857],[1.091,0.857],[1.394,1.04],[1.697,1.225],[2.0,1.407]]],
  [1.4,[[0.05,0.436],[0.84,0.844],[1.393,1.286],[1.947,1.757],[2.5,2.228]],[[0.2,0.717],[0.857,0.717],[1.238,0.951],[1.619,1.192],[2.0,1.432]]],
  [1.7,[[0.05,0.567],[1.02,1.074],[1.513,1.457],[2.007,1.863],[2.5,2.285]],[[0.2,0.637],[0.706,0.637],[1.137,0.912],[1.569,1.199],[2.0,1.493]]],
  [2.0,[[0.05,0.71],[1.2,1.318],[1.633,1.643],[2.067,1.99],[2.5,2.349]],[[0.2,0.596],[0.6,0.596],[1.067,0.908],[1.533,1.251],[2.0,1.61]]],
  [2.3,[[0.05,0.944],[1.38,1.64],[1.753,1.906],[2.127,2.189],[2.5,2.482]],[[0.2,0.569],[0.522,0.569],[1.014,0.915],[1.507,1.319],[2.0,1.779]]],
  [2.6,[[0.05,1.214],[1.56,1.999],[1.873,2.212],[2.187,2.435],[2.5,2.665]],[[0.2,0.565],[0.462,0.565],[0.974,0.961],[1.487,1.469],[2.0,2.129]]]
];
const line = (P, x, a, b) => { if (x <= P[0][a]) return P[0][b]; for (let i = 1; i < P.length; i++) if (x <= P[i][a]) { const u = P[i][a] - P[i - 1][a]; return u ? P[i - 1][b] + (P[i][b] - P[i - 1][b]) * (x - P[i - 1][a]) / u : P[i][b]; } return P.at(-1)[b]; };
const at = (v, f) => { const L = DRIVE; if (v <= L[0][0]) return f(L[0]); for (let i = 1; i < L.length; i++) if (v <= L[i][0]) { const u = (v - L[i - 1][0]) / (L[i][0] - L[i - 1][0]); return f(L[i - 1]) * (1 - u) + f(L[i]) * u; } return f(L.at(-1)); };
/** seconds from standing to 90 % of top speed, and for half a turn, when the brakes are set to accel and half */
export const startOf = (v, accel) => at(v, r => line(r[1], accel, 0, 1)), turnOf = (v, half) => at(v, r => line(r[2], half, 0, 1));
/** and the other way round: where to set the brakes for a robot that needs these seconds */
export const brakeFor = (v, s) => at(v, r => line(r[1], s, 1, 0)), stickFor = (v, s) => at(v, r => line(r[2], s, 1, 0));
/** The quickest that motors and tyres allow at this top speed: a faster gear starts more slowly */
export const best = { accel: v => at(v, r => r[1][0][1]), half: v => at(v, r => r[2][0][1]) };
