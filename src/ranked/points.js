// Ranks and rank points of the online ranked mode (against people). Shared by the server and the page. No DOM, no storage, no clock.
// Two numbers belong to every driver: the hidden rating (Glicko-2, rating.js), which finds opponents, and the points everybody sees. Points move by a win or a loss and are pulled gently
// towards the rating, so that both say the same after a while. Why, and how well it works: docs/RANKED_ONLINE.md.
// The ladder against AI drivers has names of its own (TIERS in rating.js), so nobody takes one for the other.
import { PLACEMENT } from './rating.js';
export const RANKS = ['Pollen', 'Nectar', 'Comb', 'Honey', 'Amber', 'Royal'], DIVS = 3, STEP = 100, TOP = (RANKS.length - 1) * DIVS * STEP; // Royal has no divisions, its points just go on
export const FIRST_MAX = TOP - STEP / 2; // the highest place after placement: Amber 3. Royal has to be won
const P = { base: 22, pull: .06, win: [10, 40], loss: [8, 40], tie: 8, promoted: 10, demoted: 75, shields: 2, leave: 10, leaveMin: 20 };
const lim = (v, [a, b]) => Math.max(a, Math.min(b, v));

/** where a rating belongs on the scale of points: 200 rating points are one rank, 1500 is the middle of Comb */
export const home = r => Math.max(0, 750 + (r - 1500) * 1.5);
export const ratingAt = pts => 1500 + (pts - 750) / 1.5;
/** {placed, i, name, div: 1..3 | null, in: points in the division, need: points of the division | null, pts} */
export function rankOf(pts, games = PLACEMENT) {
  if (games < PLACEMENT || pts == null) return { placed: false, done: Math.min(games, PLACEMENT), left: Math.max(0, PLACEMENT - games) };
  pts = Math.max(0, Math.round(pts)); if (pts >= TOP) return { placed: true, i: RANKS.length - 1, name: RANKS.at(-1), div: null, in: pts - TOP, need: null, pts };
  const d = Math.floor(pts / STEP); return { placed: true, i: Math.floor(d / DIVS), name: RANKS[Math.floor(d / DIVS)], div: d % DIVS + 1, in: pts % STEP, need: STEP, pts };
}
export const rankName = k => !k?.placed ? 'In placement' : k.div ? `${k.name} ${k.div}` : k.name;
/** after the last placement match: the middle of the division the rating belongs to */
export const place = r => Math.min(FIRST_MAX, Math.floor(home(r) / STEP) * STEP + STEP / 2);
const floorOf = pts => pts >= TOP ? TOP : Math.floor(pts / STEP) * STEP;
/** One rated match. was = {pts, shield}, r = the new hidden rating, score = 1, .5, 0, weight = how much the match counts, left = this driver left it.
 *  -> {pts, shield, by, saved}: saved says that the shield kept the rank. */
export function move(was, r, score, { weight = 1, left = false } = {}) {
  const gap = home(r) - was.pts, up = score === 1, low = floorOf(was.pts); let by, shield = was.shield || 0, saved = false;
  if (left) by = -Math.max(P.leaveMin, lim(P.base - gap * P.pull, P.loss) + P.leave); else by = weight * (up ? lim(P.base + gap * P.pull, P.win) : score === 0 ? -lim(P.base - gap * P.pull, P.loss) : lim(gap * P.pull, [-P.tie, P.tie]));
  by = Math.sign(by) * Math.max(by && weight ? 1 : 0, Math.round(Math.abs(by))); let pts = was.pts + by;
  if (floorOf(pts) > low) { pts = Math.max(pts, floorOf(pts) + P.promoted); if (rankOf(pts).i > rankOf(was.pts).i) shield = P.shields; } // up: a small cushion, and in a new rank two losses at its bottom that do not cost it
  else if (pts < low) { // down: first to 0, and only the next loss takes the division
    if (was.pts > low) pts = low; else if (low === 0) pts = 0; else if (shield > 0 && !left && rankOf(low).i > rankOf(low - 1).i) { shield--; pts = low; saved = true; } else pts = low - STEP + P.demoted;
  }
  return { pts, shield, by: pts - was.pts, saved };
}
/** What happened, for the screen after the match: 'placed', 'rank' | 'up' (new rank | division), 'down', 'saved', or null. */
export const moment = (a, b, saved) => !b.placed ? null : !a.placed ? 'placed' : b.i > a.i ? 'rank' : b.i < a.i || b.i === a.i && (b.div || 9) < (a.div || 9) ? 'down' : (b.div || 9) > (a.div || 9) ? 'up' : saved ? 'saved' : null;
/** How much a match counts when the same people met `n` times before within a day. A small crowd meets again and again, that is fine; trading wins with a friend should not pay. */
export const repeatWeight = n => n < 3 ? 1 : n < 5 ? .5 : .25;

/** Looks of the workshop (progress/looks.js) that a rank opens at once, in whatever season it was reached. The skills that open them otherwise stay a second way. */
export const REWARDS = [[1, 'plate.frame', 'Framed plate'], [2, 'plate.comb', 'Comb plate'], [3, 'accent.honey', 'Honey light'], [4, 'trail.comb', 'Honeycomb trail'], [5, 'tip.swarm', 'Swarm at every TIP']];
export const rewardsFor = best => REWARDS.filter(([i]) => best != null && best >= i).map(([, id]) => id);

/** Why the points moved as they did: short sentences, most important first. x = {score, p: chance before the match, by, weight, left, partnerLeft, repeat, gap: home(rating) - points, before, after} */
export function why(x) {
  const pc = Math.round(x.p * 100), out = [];
  if (x.left) return ['You left the match. That is a loss, and ten points on top.'];
  if (x.partnerLeft && x.score === 0) out.push('Your partner left, so you lose half as much.');
  if (x.score === 1) out.push(pc <= 40 ? `You had a ${pc} % chance and won.` : pc >= 60 ? `You were expected to win (${pc} %).` : `An even match (${pc} %), and it is yours.`);
  else if (x.score === 0) out.push(pc <= 40 ? `The others were stronger, your chance was ${pc} %.` : pc >= 60 ? `You were expected to win (${pc} %).` : `An even match (${pc} %), this time theirs.`); else out.push(`A tie. Your chance to win was ${pc} %.`);
  if (x.saved) out.push(`Your shield kept your rank. ${x.shield ? 'One more' : 'It is used up now'}.`);
  if (x.repeat >= 3) out.push(`You have met ${x.repeat} times before within a day, so this match counts ${x.weight === .5 ? 'half' : 'a quarter'}.`);
  if (x.after?.placed && x.before?.placed) { if (x.gap > 90) out.push('You play better than your rank says: wins bring more until it fits.'); else if (x.gap < -90) out.push('Your rank is a little ahead of your results: losses cost more until it fits.'); }
  return out;
}
