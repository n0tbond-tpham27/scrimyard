// One small, storable shape for an ALLIANCE's match score, shared by real matches and the fast model.
export const other = a => a === 'red' ? 'blue' : 'red';
/** From `sim.match.score[alliance]`. */
export function compactScore(s) {
  return { total: s.total, fouls: s.foulsFor, tips: s.tips, tipsAuto: s.tipsAuto, leave: s.auto.leave, autoPark: s.auto.park, auto: s.auto.leave + s.auto.park + s.auto.tip,
    cell: s.tele.cell, flower: s.tele.flowerBottom + s.tele.flower, garden: s.tele.garden, park: s.tele.park,
    swarm: +!!s.rp.swarm, p1: +!!s.rp.p1, p2: +!!s.rp.p2, win: s.rp.win, rp: s.rp.total };
}
export const winnerOf = r => r.red.total === r.blue.total ? 'tie' : r.red.total > r.blue.total ? 'red' : 'blue';
/** Storable result of a finished sim: scores and the cards each robot index got (1 = yellow, 2 = red). */
export const compactMatch = sim => ({ red: compactScore(sim.match.score.red), blue: compactScore(sim.match.score.blue), cards: { ...(sim.match.result?.cards || {}) } });
/** Seconds between two volleys, TELEOP only: a gap that begins or ends in AUTO is no cycle (the observer counts the same way). */
export const cycles = s => s.volleys.slice(1).map((t, i) => t - s.volleys[i]).filter((_, i) => !s.auto[i] && !s.auto[i + 1]);
