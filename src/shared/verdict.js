// What a match was for one driver. The only place that decides won, lost, tied or RED CARD: ranked, records and analysis ask here, so they cannot tell different stories.
/** you, opp: final scores of your ALLIANCE and the other one. card: this driver's robot got a RED CARD. how: 'played', 'left', 'closed'.
 *  id: 'won' | 'lost' | 'tied' as it counts; points: the same from the score alone; score: 1, 0.5 or 0; word for lists, title for a results screen, tail for lists that show the score. */
export function verdict({ you = 0, opp = 0, card = false, how = 'played' }) {
  const name = m => m > 0 ? 'won' : m < 0 ? 'lost' : 'tied', points = name(you - opp), id = card || how !== 'played' ? 'lost' : points;
  return { id, points, card: !!card, score: { won: 1, tied: .5, lost: 0 }[id], word: { won: 'Won', lost: 'Lost', tied: 'Tied' }[id], title: card ? 'RED CARD' : { won: 'You win', lost: 'You lose', tied: 'Tie' }[id], tail: card ? 'RED CARD' : how === 'left' ? 'you left' : how === 'closed' ? 'page closed' : '' };
}
