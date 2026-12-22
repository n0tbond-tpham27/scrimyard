// Robot draft before a match: four drivers vote to ban, then pick unique robots in snake order.
import { rngFrom, gauss } from './rng.js';
import { expectedPoints } from './model.js';

export const SEATS = [['red', 1], ['blue', 1], ['blue', 2], ['red', 2]];     // pick order: Red 1, Blue 1, Blue 2, Red 2
export const BANS = 2;
export const seatName = i => `${SEATS[i][0] === 'red' ? 'Red' : 'Blue'} ${SEATS[i][1]}`;

/** you = your seat (0-3); level of the three AI drivers; ban = false skips the vote. */
export function createDraft({ seed = 1, robots, you = 0, level = 'regional', ban = true }) {
  return { v: 1, rs: seed | 0, robots: robots.slice(), you, level, stage: ban && canBan(robots) ? 'ban' : 'pick', votes: [], banned: [], picks: [] };
}
const taste = (d, id, rng) => expectedPoints(id, d.level) + 14 * gauss(rng);   // bots know which robots score, but do not agree exactly
const best = (d, ids, rng) => ids.map(id => [taste(d, id, rng), id]).sort((a, b) => b[0] - a[0])[0][1];
/** What can still be picked: no robot twice, unless there are fewer than four. Then each may come again once all have been taken. */
export const free = d => { const l = d.robots.filter(id => !d.banned.includes(id)), n = id => d.picks.filter(x => x === id).length, low = Math.min(...l.map(n)); return l.filter(id => n(id) === (l.length < 4 ? low : 0)); };
export const canBan = robots => robots.length >= 4 + BANS;

/** Everybody votes at once. The two robots with the most votes are out; ties are drawn by lot. */
export function vote(d, id) {
  const rng = rngFrom(d); d.votes = SEATS.map((_, i) => i === d.you ? id : best(d, d.robots, rng));
  const n = new Map(); for (const v of d.votes) if (v) n.set(v, (n.get(v) || 0) + 1);
  d.banned = [...n].map(([v, c]) => [c + rng() * .5, v]).sort((a, b) => b[0] - a[0]).slice(0, BANS).map(x => x[1]); d.stage = 'pick'; return d.banned;
}
export const turn = d => d.stage === 'pick' ? d.picks.length : -1;
export function pick(d, id) { if (!free(d).includes(id)) throw new Error('that robot is gone'); d.picks.push(id); if (d.picks.length === 4) d.stage = 'done'; }
export const botPick = d => pick(d, best(d, free(d), rngFrom(d)));
