// One line after a match: the most interesting thing you just improved or nearly beat. True numbers only.
import * as Store from './store.js';

const s1 = v => `${Math.abs(v).toFixed(1)} s`, n = (v, w, p = w + 's') => `${v} ${v === 1 ? w : p}`, pct = v => `${Math.round(v * 100)}%`;
// metric: value from facts (null = nothing to compare), low = smaller is better, near = distance still worth mentioning, weight = how much a driver learns from it
export const METRICS = [
  { id: 'cycle', low: true, near: 2, scale: 3, weight: 1, get: f => f.volleys >= 3 ? f.cycle : null, won: (v, b) => `Your fastest cycle yet: ${s1(v)}, ${s1(b - v)} quicker than before.`, off: (v, b) => `${s1(v - b)} off your fastest cycle.`, first: v => `Your fastest cycle was ${s1(v)}. Beat that.` },
  { id: 'avgCycle', low: true, near: 2.5, scale: 4, weight: 1.05, get: f => f.volleys >= 4 ? f.avgCycle : null, won: (v, b) => `${s1(b - v)} faster per cycle than ever before: ${s1(v)} on average.`, off: (v, b) => `${s1(v - b)} per cycle off your best average.` },
  { id: 'acc', near: .08, scale: .15, weight: 1, get: f => f.shots >= 8 ? +(f.makes / f.shots).toFixed(3) : null, won: (v, b) => `Your most accurate match: ${pct(v)} in, up from ${pct(b)}.`, off: (v, b, f) => { const k = Math.floor(b * f.shots) + 1 - f.makes; return k > 0 && f.makes + k <= f.shots ? `${n(k, 'more ball')} in and it was your most accurate match.` : null; }, first: (v, f) => `${f.makes} of ${f.shots} in.` },
  { id: 'makes', near: 3, scale: 5, weight: .9, get: f => f.makes || null, won: (v, b) => `${v} balls in the CELL, ${v - b} more than ever before.`, off: (v, b) => v === b ? 'You matched your most balls in the CELL.' : `${n(b - v, 'ball')} short of your most in one match.` },
  { id: 'tips', near: 1, scale: 1.5, weight: .95, get: f => f.tips || null, won: (v, b) => `${v} TIPS, your ALLIANCE's best so far. It was ${b}.`, off: (v, b) => v === b ? 'Level with your most TIPS in a match.' : `One TIP short of your best.` },
  { id: 'margin', near: 6, scale: 25, weight: .8, get: f => f.foes.length && f.margin > 0 && !(f.card > 1) ? f.margin : null, won: (v, b) => `Your clearest win: ${v} points ahead, up from ${b}.`, off: (v, b) => v === b ? 'Level with your clearest win.' : `${n(b - v, 'point')} short of your clearest win.` },
  { id: 'late', low: true, near: 4, scale: 6, weight: .85, get: f => f.parked && f.late != null ? f.late : null, won: (v, b) => `You scored with ${s1(v)} left and still parked. Your latest yet.`, off: () => null },
  { id: 'pulls', near: 1, scale: 3, weight: .8, get: f => f.pulls || null, won: (v, b) => `${v} POLLEN out of FLOWERS, up from ${b}.`, off: (v, b) => v === b ? 'Level with your most POLLEN out of FLOWERS.' : `One POLLEN short of your most out of FLOWERS.` },
  { id: 'streak', near: 1, scale: 4, weight: .75, get: f => f.streak >= 3 ? f.streak : null, won: (v, b) => `${v} shots in a row, your longest run. It was ${b}.`, off: (v, b) => v === b ? null : `One shot short of your longest run of ${b}.` },
];
const better = (m, a, b) => m.low ? a < b : a > b;

/** The bests this run is compared with, before it is added. Compared per robot, because robots differ a lot. */
export const bestsFor = (robot, doc = Store.get()) => doc.best[robot] || {};
/** Remember the bests of this run. Returns the metric ids that improved on an earlier value. */
export function noteBests(f) {
  const d = Store.get(), out = []; for (const who of [f.robot, 'all']) { const b = d.best[who] ||= {}; for (const m of METRICS) { const v = m.get(f); if (v == null) continue; if (b[m.id] == null) b[m.id] = v; else if (better(m, v, b[m.id])) { b[m.id] = v; if (who === f.robot) out.push(m.id); } } } return out;
}

/** Everything worth saying, best first: [{id, kind: 'won'|'level'|'near'|'first', text, score}]. Call BEFORE noteBests. */
export function candidates(f, { avoid = null, doc = Store.get() } = {}) {
  const b = bestsFor(f.robot, doc), out = [], push = (id, kind, text, score) => { if (text) out.push({ id, kind, text, score: score * (id === avoid ? .6 : 1) }); };
  for (const m of METRICS) {
    const v = m.get(f), old = b[m.id]; if (v == null) continue; if (old == null) { if (m.first) push(m.id, 'first', m.first(v, f), .3 * m.weight); continue; }
    if (better(m, v, old)) push(m.id, 'won', m.won(v, old), m.weight * (1.2 + Math.min(1, Math.abs(v - old) / m.scale) * .6));
    else if (Math.abs(v - old) <= m.near + 1e-9) push(m.id, v === old ? 'level' : 'near', m.off(v, old, f), m.weight * (1 - Math.abs(v - old) / m.near * .45));
  }
  if (f.kind === 'match' && f.done) {
    if (f.foes.length && f.margin < 0 && f.margin >= -10) push('close', 'near', f.margin >= -5 ? `Lost by ${n(-f.margin, 'point')}. One PARK is worth 5.` : `Lost by ${n(-f.margin, 'point')}. One more TIP was the match.`, 1.35);
    if (f.foes.length && f.margin === 0) push('close', 'near', 'A tie. A single POLLEN left in the CELL would have won it.', 1.4);
    if (f.tips === 3 || f.tips === 6) push('rp', 'near', `One TIP short of the ${f.tips === 3 ? 'POLLINATOR 1' : 'POLLINATOR 2'} ranking point.`, 1.02);
    if (!f.parked && f.foes.length) push('park', 'near', 'You were not in the LOADING ZONE at the end. PARK is 5 points.', .7);
  }
  return out.sort((x, y) => y.score - x.score);
}
/** Always returns one line. */
export function pick(f, opt = {}) {
  const c = candidates(f, opt)[0]; if (c) return c;
  if (f.shots === 0) return { id: 'start', kind: 'point', text: 'No shots this time. Fill up on 4 POLLEN, line up and shoot.' };
  if (!f.makes) return { id: 'start', kind: 'point', text: 'No ball stayed in. Let the launcher get to speed before you shoot.' };
  return { id: 'makes', kind: 'point', text: `${f.makes} of ${f.shots} in${f.avgCycle ? `, ${s1(f.avgCycle)} per cycle` : ''}.` };
}
