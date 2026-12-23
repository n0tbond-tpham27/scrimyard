// Finds a fair ranked match against AI drivers: opponents near the driver's rating, a partner of about the same strength, and a chance of winning that is known before.
import { expected, team, rateMatch, PLACEMENT } from './rating.js';
import { ROBOTS, RANGE, BOT_RD, strengthFor, inReach } from './scale.js';
export const SPREAD = { gap: 55, mate: 75, foes: 90, placement: 60, defence: .15 };   // rating points; share of matches with a defender

/** mulberry32, the same generator as the simulation */
export const rngOf = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const clamp = v => Math.min(RANGE[1], Math.max(RANGE[0], Math.round(v / 5) * 5));
const bot = (robot, rating, style = 'offense') => { rating = clamp(rating); if (!inReach(rating, robot, style)) style = 'offense'; return { robot, rating, strength: strengthFor(rating, robot, style), style }; };

/** A match for this driver, made from the seed alone. p = {r, rd}, games = ranked matches so far this season, robots = ids that can be loaded.
 *  Returns {seed, side, partner, opps}; partner and opps = {robot, rating, strength, style, side}. */
export function propose(p, { seed, games = PLACEMENT, robots = ROBOTS }) {
  const rng = rngOf(seed ^ 0x5bd1e995), have = ROBOTS.filter(id => robots.includes(id)), one = v => (rng() * 2 - 1) * v; if (!have.length) throw new Error('No robots for a ranked match');
  const deck = have.slice().sort(() => 0), draw = [0, 1, 2].map(i => { if (i % have.length === 0) for (let k = deck.length - 1; k > 0; k--) { const j = Math.floor(rng() * (k + 1)); [deck[k], deck[j]] = [deck[j], deck[k]]; } return deck[i % have.length]; }); // each robot once before any comes twice
  const colour = rng() < .5 ? 'red' : 'blue', slot = rng() < .5 ? 1 : 2, foe = colour === 'red' ? 'blue' : 'red', partner = { ...bot(draw[0], p.r + one(SPREAD.mate)), side: colour + (3 - slot) };
  // The first matches start a little easier: somebody who meets this for the first time should see how it works.
  const own = (p.r + partner.rating) / 2, want = own + one(SPREAD.gap) - (games === 0 ? SPREAD.placement : 0), half = rng() * SPREAD.foes, d = rng() < SPREAD.defence, a = bot(draw[1], want + half), b = bot(draw[2], 2 * want - a.rating, d ? 'defense' : 'offense');
  const flip = rng() < .5; return { seed, side: colour + slot, partner, opps: [{ ...a, side: foe + (flip ? 2 : 1) }, { ...b, side: foe + (flip ? 1 : 2) }].sort((x, y) => x.side < y.side ? -1 : 1) };
}
const asBot = b => ({ id: b.side, rating: { r: b.rating, rd: BOT_RD, vol: .06 } });
/** chance to win, 0 to 1. Counts how unsure the driver's own rating still is, so it stays nearer to 50 % at first. */
export const chance = (p, m) => expected(team([p, asBot(m.partner).rating]), team(m.opps.map(o => asBot(o).rating)));
/** the driver's new rating; score 1, 0.5 or 0 */
export const rate = (p, m, score) => rateMatch([{ id: 'me', rating: p }, asBot(m.partner)], m.opps.map(asBot), score).get('me');
/** what replay.js plays */
export const cfgOf = (m, me) => ({ v: 1, seed: m.seed, auto: me.auto, robots: [{ robot: me.robot, ...(me.variant ? { variant: me.variant } : null), side: m.side }, ...[m.partner, ...m.opps].map(b => ({ robot: b.robot, side: b.side, strength: b.strength, style: b.style }))] });

/** Why the rating moved as it did: short facts, most important first. before/after = {r, rd}; p = chance before the match */
export function reasons({ before, after, score, p, games, how = 'played', card = false, m }) {
  const out = [], pc = Math.round(p * 100), d = Math.round(after.r) - Math.round(before.r), own = Math.round((before.r + m.partner.rating) / 2), foe = Math.round((m.opps[0].rating + m.opps[1].rating) / 2);
  if (how === 'left') out.push('You left the match, which counts as a loss.'); if (how === 'closed') out.push('The page closed during the match, for the second time in ten matches. That counts as a loss.');
  if (card) out.push('A RED CARD counts as a loss, whatever the score.');
  out.push(how !== 'played' || card ? `Before the match your chance to win was ${pc} %.` : score === 1 ? pc >= 55 ? `You won a match you were expected to win (${pc} %), so it brings a little less than winning an even match.` : pc <= 45 ? `You won with a ${pc} % chance. Beating stronger robots brings more.` : `You won an even match (${pc} %).`
    : score === 0 ? pc <= 45 ? `You lost with a ${pc} % chance. A loss against stronger robots costs less.` : pc >= 55 ? `You lost a match you were expected to win (${pc} %), so it costs a little more than losing an even match.` : `You lost an even match (${pc} %).` : `A tie counts as half a win. You were expected to win ${pc} % of these.`);
  out.push(`Your side was rated ${own} on average, the others ${foe}.`);
  if (before.rd > 130) out.push(games < PLACEMENT ? 'We know little about your driving yet, so the first matches move your rating a lot.' : 'Your rating is still settling, so it moves in big steps.'); else if (Math.abs(d) <= 12) out.push('Your rating is well known by now, so one match moves it little.');
  return out;
}
