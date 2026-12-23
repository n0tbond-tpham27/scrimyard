// The sentences and labels of the analysis screen that depend on the match, made from the same facts as the headline (story.js). Headless, so that test/analysis-words.test.mjs can check every one of them against the log.
import { voice, sources } from './story.js';
import { rivals, went } from './advice.js';
import { bestPlace } from './models.js';
const f1 = v => (Math.round(v * 10) / 10).toFixed(1), pc = v => Math.round(v * 100) + '%';

/** Parts of the time bar in the order in which they are drawn; the names stand in charts.js. */
export const TIMES = ['collect', 'drive', 'aim', 'wait', 'shoot', 'idle', 'free', 'end'];
export function words(log, o) {
  const s = o.story, W = voice(s), S = o.shots.filter(q => q.tele), t = o.time, L = o.loads, b = bestPlace(o.bot), src = sources(log);
  return {
    who: s.mine ? 'You' : s.name,
    line: s.mine ? 'Your chance to win' : `${s.us}’s chance to win`,
    turns: 'None. The chance to win never moved by 12% or more at once.',
    gaps: Object.keys(src[0]).map(k => [k, src[s.a][k], src[1 - s.a][k]]).filter(r => r[1] || r[2]),
    shots: s.all.shots ? `${s.all.made} of ${s.all.shots} in the CELL` : 'No shots',
    shotsTele: !s.tele.shots ? s.all.shots ? 'All of these are from AUTO. No shots in TELEOP.' : null : W(rivals(S, s.tele) || `${went(s.tele)} ${o.bench.regional ? 'Too few to compare with others.' : 'There are no bot matches with this robot to compare with yet.'}`),
    best: b ? `Best place for this robot, standing still: about ${f1(b.d)} m from the opening, ${b.ang < 15 ? 'straight in front' : 'slightly from the side'} (${pc(b.p)}).` : null,
    path: s.mine ? 'Where you drove' : 'Where it drove', pathHint: W('The darker a square, the longer {you} {were} there in TELEOP.'),
    time: s.mine ? `Where your ${s.secs} seconds went` : `Where the ${s.secs} seconds of ${s.name} went`,
    times: TIMES.filter(k => t[k] > .4).map(k => [k, Math.round(t[k])]),
    near: t.near >= 5 ? W(`For ${Math.round(t.near)} of these seconds an opponent was right next to {you}.`) : null,
    one: o.sum.driven < 2 ? L.length ? 'Too few loads in TELEOP to work out a cycle.' : 'No loads in TELEOP, so there is no cycle to show.' : null,
    middle: W(`The middle one of {your} ${o.sum.driven} loads${o.sum.driven < L.length ? `, without ${L.length - o.sum.driven} shot on the spot right after another` : ''}.`), every: L.length ? 'Left: balls that went in / balls shot. Right: seconds for the whole load.' : 'No loads in TELEOP.',
    old: s.mine ? null : 'This list is only for your own robot.',
  };
}
