// Ranks, progress and seasons of the online ranked mode (against people), after Fortnite's Ranked. Shared by the server and the page. No DOM, no storage, no clock.
// Two numbers belong to every driver: the hidden rating (Glicko-2, rating.js), which finds opponents and stays from season to season, and the progress everybody sees: 100 % fill a division, three
// divisions are a rank. Every per cent a match brings or costs has a reason that is shown (parts). Inside, progress is one number: 100 for every division since Bronze I. Rules and sources: docs/RANKED_ONLINE.md.
// The ladder against AI drivers has names of its own (TIERS in rating.js), so nobody takes one for the other.
export const RANKS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Elite', 'Champion', 'Royal'], DIVS = 3, STEP = 100, TOP = (RANKS.length - 1) * DIVS * STEP; // Royal has no divisions, its progress just goes on
export const ELITE = RANKS.indexOf('Elite') * DIVS * STEP; // whoever got here stays here until the season ends
const P = { result: 20, pull: .05, foes: 12, score: 6, wide: .5, leave: 10 }, ROMAN = ['', 'I', 'II', 'III'];

// ---- seasons: from one FTC kickoff to the next, named like FTC's. The number of a season is the year it starts in
export const FIRST_SEASON = 2026;
export const seasonOf = t => { const d = new Date(t); return d.getUTCFullYear() - (d.getUTCMonth() < 8 ? 1 : 0); }; // 1 September, UTC
export const seasonStart = s => Date.UTC(s, 8, 1), seasonName = s => `${s}-${s + 1}`;

/** where a rating belongs on the ladder: 150 rating points are one rank, 1500 is the start of Platinum */
export const home = r => Math.max(0, 900 + (r - 1500) * 2);
export const ratingAt = pts => 1500 + (pts - 900) / 2;
/** {placed, i, name, div: 1..3 | null, in: per cent of the division, need: 100 | null, pts}. Not placed: no ranked match this season */
export function rankOf(pts, games = 1) {
  if (!games || pts == null) return { placed: false };
  pts = Math.max(0, Math.round(pts)); if (pts >= TOP) return { placed: true, i: RANKS.length - 1, name: RANKS.at(-1), div: null, in: pts - TOP, need: null, pts };
  const d = Math.floor(pts / STEP); return { placed: true, i: Math.floor(d / DIVS), name: RANKS[Math.floor(d / DIVS)], div: d % DIVS + 1, in: pts % STEP, need: STEP, pts };
}
export const rankName = k => !k?.placed ? 'Unranked' : k.div ? `${k.name} ${ROMAN[k.div]}` : k.name;
/** One rated match. pts = progress before, score = 1, .5, 0. foes = rating of the other side, margin = how one-sided the score was (0 even .. 1), weight = how much the match counts,
 *  left = this driver left it, first = first match of the day, best = the highest progress of this season, lead and own = how far this side and this driver are above the others (proven).
 *  -> {pts, by, parts: {result, foes, score}, fair: fairWeight, kept: 'day' | 'elite' | null} */
export function move(pts, { score, foes, margin = 0, weight = 1, left = false, first = false, best = pts, lead = 0, own = lead }) {
  const wide = Math.min(1, margin / P.wide), won = score === 1, lost = score === 0 || left;
  const parts = { result: won ? P.result : lost ? -P.result : 0, foes: Math.max(-P.foes, Math.min(P.foes, Math.round((home(foes) - pts) * P.pull))) || 0, score: won ? Math.round(P.score * wide) : lost ? Math.round(P.score * (1 - wide)) : 0 };
  const sum = parts.result + parts.foes + parts.score, fair = left || !sum ? 1 : fairWeight(sum > 0 ? Math.max(lead, own) : -lead); let to = pts + (left ? -P.result - P.leave : Math.round(sum * weight * fair)), kept = null;
  if (first && to < pts && !left) { to = pts; kept = 'day'; }
  if (to < ELITE && best >= ELITE) { to = Math.min(pts, ELITE); kept = 'elite'; } // min: somebody the admin moved below stays there
  to = Math.max(0, to); return { pts: to, by: to - pts, parts: left ? null : parts, fair, kept };
}
/** What happened, for the screen after the match: 'placed' (first match of the season), 'rank' | 'up' (new rank | division), 'down', or null. */
export const moment = (a, b) => !b.placed ? null : !a.placed ? 'placed' : b.i > a.i ? 'rank' : b.i < a.i || (b.div || 9) < (a.div || 9) ? 'down' : (b.div || 9) > (a.div || 9) ? 'up' : null;
/** How much a match counts when one of the same people is `lead` wins ahead (or behind, below 0) within a day. A small crowd meets again and again, and its results go both ways: that counts fully.
 *  Trading wins is one-sided. Decided before the match and whatever its result is, otherwise the rating would drift. */
export const FAR = 5, repeatWeight = lead => Math.abs(lead) < FAR ? 1 : .1;
/** wins minus losses of this driver in these matches (partners change in 2v2, so everybody has a count of their own) */
export const leadOf = (ms, id) => ms.reduce((n, m) => n + Math.sign((m.changes?.[id]?.score ?? .5) - .5), 0);
/** What a driver has shown so far: the rating less twice its uncertainty. A new account stands at 800, whoever drives it, and rises with its first matches. */
export const proven = x => x.r - 2 * x.rd;
/** How much a match counts that goes as everybody expected: in full up to 400 points of lead, then less, from 600 on nothing. An upset always counts in full.
 *  So anybody may meet anybody, and beating beginners or a row of new accounts lifts nobody. */
export const fairWeight = lead => Math.max(0, Math.min(1, (600 - lead) / 200));


const pc = n => `${n > 0 ? '+' : n < 0 ? '\u2212' : ''}${Math.abs(n)} %`;
/** Why the progress moved as it did, line by line: the parts first, then what changed their sum. x = a change from the server (hub.js, rate) */
export function why(x) {
  if (x.away) return ['You were away for more than 30 seconds. That is a loss, and 10 % on top.'];
  if (x.left) return ['You left the match. That is a loss, and 10 % on top.'];
  const out = [], q = x.parts; if (q) {
    out.push(x.score === 1 ? `Win: ${pc(q.result)}` : x.score === 0 ? `${x.card ? 'Loss by RED CARD' : 'Loss'}: ${pc(q.result)}` : 'Tie: 0 %');
    if (q.foes) out.push(`Opponents ${q.foes > 0 ? 'above' : 'below'} your rank: ${pc(q.foes)}`);
    if (q.score) out.push(`${x.score === 1 ? 'Clear score' : 'Close score'}: ${pc(q.score)}`);
  }
  if (x.fair < 1) out.push(`${x.score === 0 ? 'Opponents far above you, or you are new: this loss' : `Opponents far below you or new: this ${x.score === 1 ? 'win' : 'tie'}`} counts ${Math.round(x.fair * 100)} %.`);
  if (x.partnerLeft && x.score === 0) out.push('Your partner left, so this counts half.');
  if (x.repeat >= 3) /* matches from before 27 December 2026 */ out.push(`You have met ${x.repeat} times before within a day, so this match counts ${x.repeat < 5 ? 'half' : 'a quarter'}.`);
  if (Math.abs(x.lead) >= FAR) out.push(`Against the same people you have ${x.lead > 0 ? 'won' : 'lost'} ${Math.abs(x.lead)} more than you ${x.lead > 0 ? 'lost' : 'won'} within a day, so this match counts a tenth.`);
  if (x.kept === 'day') out.push('Rank protected: a loss in your first ranked match of the day costs nothing.');
  if (x.kept === 'elite') out.push('You reached Elite, so you stay in Elite until the season ends.');
  return out;
}
