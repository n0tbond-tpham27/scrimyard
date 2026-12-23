// The leaderboards: what counts, for whom, and in which order. Used by the page and by the program that checks what players send (board/). No DOM, no Node.
// Every robot has its own two boards. You drive alone, everybody gets the same FIELD and the same luck (seed), so only the robot and the driver make the difference.

/** One round of the boards per robot: season * 1000 + a number from here. When the same inputs no longer give the same run (physics, rules or the robot's file changed: test/board.test.mjs notices it), old and new results cannot be compared
 *  or checked any more. Then count `all` up for a change that touches everybody, or give one robot its own number. A new round starts empty, the old ones stay readable. A change to AI drivers alone needs nothing: nobody drives against them here.
 *  The season stands in board.json, so that the owner can start a new one without publishing a version. */
const ROUNDS = { all: 1 };
export const roundOf = (robot, season = 1) => season * 1000 + (Object.hasOwn(ROUNDS, robot) ? ROUNDS[robot] : ROUNDS.all);
/** The same for everybody in a round */
export const seedOf = (board, round) => 20261223 + round * 10 + BOARDS.findIndex(b => b.id === board);

export const TIPS = 3;
/** better: 1 = more is better, -1 = less. A result is one whole number: points, or physics steps (1/240 s). */
export const BOARDS = [
  { id: 'full', name: 'Full match', better: 1, unit: 'points', line: 'AUTO and TELEOP, alone on the FIELD. Most points win.' },
  { id: 'race', name: `Race to ${TIPS} TIPS`, better: -1, unit: 'time', line: `No AUTO. The clock runs until your HIVE has tipped ${TIPS} times.` },
];
export const boardOf = id => BOARDS.find(b => b.id === id) || null;
/** What a finished run is worth, or null when it does not count. r = `result` of a run (run.js) */
export function worth(board, r) {
  if (!r || r.card) return null; if (board === 'full') return r.you > r.gave ? r.you - r.gave : null; // what you gave away with fouls is taken off
  return r.tips >= TIPS ? r.time + r.gave * 240 : null;                                // every point given away costs a second
}
export const sooner = (board, a, b) => boardOf(board).better * (b - a);                // negative: a stands before b
export const show = (board, v) => board === 'race' ? `${(Math.floor(v / 2.4) / 100).toFixed(2)} s` : String(v);

/** A device that cannot keep up plays in slow motion, which is easier. The proof carries how long TELEOP took on the clock of the device. */
export const PACE = .95;
export const LIMITS = { text: 60000, perDay: 12, shown: 100, kept: 300, films: 10 };
export const goodTeam = t => { const n = Number(String(t ?? '').trim()); return Number.isInteger(n) && n >= 1 && n <= 99999 ? n : null; };
