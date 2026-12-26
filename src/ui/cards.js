// RED CARDS on the result screens of online matches: who won, and one plain sentence for each reason. The rules are in shared/verdict.js.
import { redCard } from './stats.js';
import { winnerOf, scoreOf } from '../shared/verdict.js';

/** The match as this page saw it, together with what the server said (o = its 'end' message, null without one). me: the own robot, or null for a spectator.   -> {winner, score, lost: by a RED CARD, news} */
export function settled(sim, me, game, o = null) {
  const R = sim.match.score.red.total, B = sim.match.score.blue.total, told = o && Array.isArray(o.cards) ? o.cards : null, left = o?.left || [], at = r => game?.order ? game.order[r.index] : r.index;
  const players = sim.robots.map(r => ({ r, side: r.alliance, card: told ? told.includes(at(r)) : redCard(sim, r), left: left.includes(at(r)) })), own = me && players.find(p => p.r === me), points = R === B ? 'tie' : R > B ? 'red' : 'blue', winner = o?.winner || winnerOf(points, players), m = { winner, players };
  const score = !own ? null : [0, .5, 1].includes(o?.score) ? o.score : scoreOf(m, own); return { winner, score, lost: !!own?.card && !score, news: own ? news(players, own, score) : winner !== points && players.some(p => p.card) ? ['A RED CARD decided this match, not the score.'] : [] };
}
/** Sentences about the RED CARDS of a match for one of its drivers. */
export function news(players, own, score) {
  if (!own || own.left) return []; const mate = players.find(p => p !== own && p.side === own.side), foes = players.filter(p => p.side !== own.side), bad = foes.filter(p => p.card).length, t = [];
  if (own.card) t.push(score === .5 ? 'You got a RED CARD, so you cannot win. The other side is out too, so it is a tie.' : mate && !mate.card ? 'You got a RED CARD: you are DISQUALIFIED and lose this match. Your partner keeps the result.' : 'You got a RED CARD: you are DISQUALIFIED and lose this match, whatever the score.');
  else if (mate?.card) t.push('Your partner got a RED CARD and loses this match. You keep the result.');
  if (bad && !own.card) t.push(score === 1 && foes.every(p => p.card || p.left) ? foes.length > bad ? 'One opponent got a RED CARD and the other one left, so you win, whatever the score.' : bad > 1 ? 'Both opponents got a RED CARD and are DISQUALIFIED, so you win, whatever the score.' : 'Your opponent got a RED CARD and is DISQUALIFIED, so you win, whatever the score.' : 'An opponent got a RED CARD and loses this match. The partner keeps the result.');
  return t;
}
