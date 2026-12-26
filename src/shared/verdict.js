// What a match was for one driver. The only place that decides won, lost, tied or RED CARD: ranked, records and analysis ask here, so they cannot tell different stories.
/** you, opp: final scores of your ALLIANCE and the other one. card: this driver's robot got a RED CARD. how: 'played', 'left', 'closed'.
 *  id: 'won' | 'lost' | 'tied' as it counts; points: the same from the score alone; score: 1, 0.5 or 0; word for lists, title for a results screen, tail for lists that show the score. */
export function verdict({ you = 0, opp = 0, card = false, how = 'played' }) {
  const name = m => m > 0 ? 'won' : m < 0 ? 'lost' : 'tied', points = name(you - opp), id = card || how !== 'played' ? 'lost' : points;
  return { id, points, card: !!card, score: { won: 1, tied: .5, lost: 0 }[id], word: { won: 'Won', lost: 'Lost', tied: 'Tied' }[id], title: card ? 'RED CARD' : { won: 'You win', lost: 'You lose', tied: 'Tie' }[id], tail: card ? 'RED CARD' : how === 'left' ? 'you left' : how === 'closed' ? 'page closed' : '' };
}
// ---- online: one result for everybody in the match, and what it is for each driver
const out = p => !!(p.card || p.left);
/** Who wins. byScore: 'red' | 'blue' | 'tie' by points. players: every robot, {side, card, left}. A RED CARD disqualifies one team and the partner keeps the result (10.6.1), so an ALLIANCE loses by RED CARDS
 *  only when nobody of it still counts. Nobody on both sides: a tie. */
export function winnerOf(byScore, players) {
  if (!byScore || !players.some(p => p.card)) return byScore; const gone = a => { const l = players.filter(p => p.side === a); return l.length > 0 && l.every(out); }, red = gone('red'), blue = gone('blue');
  return red && blue ? 'tie' : red ? 'blue' : blue ? 'red' : byScore;
}
/** 1, .5 or 0 for one driver of a match {winner, players}: whoever left or has a RED CARD does not win, whatever the ALLIANCE did. */
export function scoreOf(m, p) {
  const tie = m.winner === 'tie'; if (p.left) return 0; if (p.card) return tie && m.players.every(out) ? .5 : 0; return tie ? .5 : m.winner === p.side ? 1 : 0;
}
