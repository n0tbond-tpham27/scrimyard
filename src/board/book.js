// The lists themselves: one plain object per robot, kept as <robot>.json on the branch "leaderboard" and read by the page. No DOM, no Node, no network.
// {v, robot, rounds: {<round>: {from: 'YYYY-MM-DD', full: [entry], race: [entry]}}}, best first. entry = {n: GitHub name, u: GitHub number, v: result, t?: FTC team, d: 'YYYY-MM-DD', i: number of the issue, r: id of the run, f?: 1 when the run can be watched}
import { BOARDS, LIMITS, sooner } from './rules.js';
const own = Object.hasOwn, isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, NAME = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/, DAY = /^\d{4}-\d\d-\d\d$/;
export const blank = robot => ({ v: 1, robot, rounds: {} });
const goodEntry = e => { if (!isObj(e) || typeof e.n !== 'string' || !NAME.test(e.n) || !int(e.u, 1, 1e12) || !int(e.v, 1, 1e6) || !DAY.test(e.d) || !int(e.i, 1, 1e9) || !/^[a-z0-9-]{6,24}$/.test(e.r)) return null; const o = { n: e.n, u: e.u, v: e.v, d: e.d, i: e.i, r: e.r }; if (int(e.t, 1, 99999)) o.t = e.t; if (e.f) o.f = 1; return o; };
/** Whatever was read, with only what makes sense. */
export function mend(d, robot) {
  const o = blank(robot); if (!isObj(d) || !isObj(d.rounds)) return o; for (const k of Object.keys(d.rounds).slice(-50)) if (/^\d{4,7}$/.test(k) && isObj(d.rounds[k])) { const R = o.rounds[k] = { from: DAY.test(d.rounds[k].from) ? d.rounds[k].from : '2026-12-23' }; for (const b of BOARDS) R[b.id] = sort(b.id, (Array.isArray(d.rounds[k][b.id]) ? d.rounds[k][b.id] : []).slice(0, LIMITS.kept).map(goodEntry).filter(Boolean)); } return o;
}
/** Best first; who was there first stands before the same result later. */
export const sort = (board, l) => l.sort((a, b) => sooner(board, a.v, b.v) || a.i - b.i);
export const listOf = (d, round, board) => own(d.rounds, round) ? d.rounds[round][board] : [];
/** Puts an entry in when it is the best of this person. Returns {place, of, before (their old entry), kept}. */
export function add(d, round, board, e) {
  const R = d.rounds[round] ||= { from: e.d, ...Object.fromEntries(BOARDS.map(b => [b.id, []])) }, l = R[board], before = l.find(x => x.u === e.u) || null; for (const b of BOARDS) for (const x of R[b.id]) if (x.u === e.u) { x.n = e.n; if (e.t) x.t = e.t; } // a new name or team shows everywhere
  if (before && sooner(board, before.v, e.v) <= 0) return { place: l.indexOf(before) + 1, of: l.length, before, kept: false }; R[board] = sort(board, [...l.filter(x => x !== before), e]).slice(0, LIMITS.kept); const place = R[board].indexOf(e) + 1; return { place, of: R[board].length, before, kept: place > 0 };
}
/** Takes entries out: all of a person (test = entry => true). Returns how many. */
export function drop(d, test) { let n = 0; for (const R of Object.values(d.rounds)) for (const b of BOARDS) { const l = R[b.id].filter(e => !test(e)); n += R[b.id].length - l.length; R[b.id] = l; } return n; }
/** Where a result would stand, 1 = first. */
export const placeOf = (l, board, v) => 1 + l.filter(e => sooner(board, e.v, v) <= 0).length;
