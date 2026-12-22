// Five goals per robot that show what its design is good at. Named robots have their own list; robots added later get five from their spec.
import * as Store from './store.js';

const M = f => f.kind === 'match' && f.done;
// goal makers: [id, text, test]
const G = {
  away: n => ['away', `Score ${n} balls while the robot faces away from the HIVE. The turret does the turning.`, f => f.turned + f.back >= n],
  moving: n => ['moving', `Score ${n} balls on the move, faster than 0.5 m/s, in one run.`, f => f.moving >= n],
  quick: t => ['quick', `Score a ball within ${t} s of picking up your last one.`, f => f.quick <= t],
  cycle: t => ['cycle', `Start two volleys less than ${t} s apart in a match.`, f => M(f) && f.cycle != null && f.cycle < t],
  avg: (t, n = 4) => ['avg', `Average under ${t} s per cycle over ${n} volleys in a match.`, f => M(f) && f.volleys >= n && f.avgCycle <= t],
  volley: n => ['volley', `Put ${n} balls in from one volley.`, f => f.volley >= n],
  pulls: n => ['pulls', `Pull ${n} POLLEN out of FLOWERS in one match.`, f => M(f) && f.pulls >= n],
  nectar: n => ['nectar', `Put ${n} NECTAR in the CELL in one match.`, f => M(f) && f.nectarMade >= n],
  makes: n => ['makes', `Put ${n} balls in the CELL in one match.`, f => M(f) && f.makes >= n],
  got: n => ['got', `Collect ${n} balls in one match.`, f => M(f) && f.got >= n],
  acc: (p, n) => ['acc', `Finish a match with ${p}% of ${n} or more shots in.`, f => M(f) && f.shots >= n && f.makes / f.shots >= p / 100],
  far: d => ['far', `Score from ${d.toFixed(1)} m away from the HIVE.`, f => f.far >= d],
  sides: () => ['sides', 'Score into both sides of the HIVE in one match.', f => M(f) && f.sides === 2],
  under: n => ['under', `Score ${n} balls within 4 s of a defender being on you.`, f => M(f) && f.under >= n],
  back: n => ['back', `Score ${n} balls over the back in one match.`, f => M(f) && f.back >= n],
  top: v => ['top', `Reach ${v.toFixed(1)} m/s in a match you win.`, f => f.won && f.top >= v],
  cap: () => ['cap', 'Place your NECTAR on top of a FLOWER and own it at the end.', f => M(f) && f.myCaps > 0],
  tips: n => ['tips', `Win a match with ${n} TIPS.`, f => f.won && f.tips >= n],
  beat: () => ['beat', 'Win against at least one team robot.', f => f.won && f.foeTeams > 0],
  drill: (id, medal, name) => ['drill-' + id, `Win ${medal} in the drill ${name}.`, null, { drill: id, medal }],
};
const LISTS = {
  lambdabot: () => [G.pulls(4), G.away(5), G.moving(3), G.cycle(9), G.volley(4)],
  vespa: () => [G.moving(4), G.away(6), G.quick(1.5), G.avg(14), G.tips(5)],
  'wxyz-ri3d': () => [G.away(6), G.quick(2), G.volley(4), G.sides(), G.drill('corner', 'silver', 'Corner pickup')],
};
function fromSpec(s) {
  const sh = s.shooter || {}, l = [];
  if (s.flower?.score) l.push(G.cap()); if (s.flower?.extract) l.push(G.pulls(3)); if (sh.turret) l.push(G.away(3), G.moving(2)); if (sh.type === 'catapult' && (sh.catapult?.balls || 1) > 1) l.push(G.volley(Math.min(4, sh.catapult.balls)));
  if (s.drive?.type === 'tank') l.push(G.under(3)); if ((s.intake?.mouth?.h?.[2] || 0) > .1) l.push(G.got(14)); if (!sh.turret && Math.abs(sh.azimuthDeg || 0) > 90) l.push(G.back(6)); if (s.category === 'starter') l.push(G.beat());
  for (const g of [G.acc(70, 10), G.sides(), G.quick(2.5), G.cycle(14), G.tips(4)]) if (l.length < 5 && !l.some(x => x[0] === g[0])) l.push(g); return l.slice(0, 5);
}
const cache = new Map();
/** [{id, text, test, drill?, medal?}] x5 */
export function goalsFor(spec) { if (!spec) return []; if (!cache.has(spec.id)) cache.set(spec.id, (Object.hasOwn(LISTS, spec.id) ? LISTS[spec.id]() : fromSpec(spec)).map(([id, text, test, x]) => ({ id, text, test, ...x }))); return cache.get(spec.id); }
export const doneGoals = (robot, doc = Store.get()) => doc.mastery[robot] || {};
export const isMastered = (spec, doc = Store.get()) => { const d = doneGoals(spec.id, doc); return goalsFor(spec).every(g => d[g.id]); };
const MEDAL = ['bronze', 'silver', 'gold'];
/** New goals reached: [{id, text}]. Pass facts of a run, or {drill, medal} for a drill result. */
export function checkGoals(spec, f) {
  const d = Store.get(), out = []; for (const g of goalsFor(spec)) { if (d.mastery[spec.id]?.[g.id]) continue; const ok = g.drill ? f.drill === g.drill && MEDAL.indexOf(f.medal) >= MEDAL.indexOf(g.medal) : !f.drill && g.test(f); if (ok) { (d.mastery[spec.id] ||= {})[g.id] = Date.now(); out.push(g); } } return out;
}
