// Driver licence: six disciplines, five classes each. A class is earned by results, never by hours: every match or drill gives a grade,
// and a class needs one or a few results at that grade. Nothing is ever taken away.
import * as Store from './store.js';

export const NEED = [1, 1, 2, 2, 3];                                        // results needed for class 1..5
const step = (v, list, up) => { let g = 0; for (const x of list) { if (v == null || (up ? v < x : v > x)) break; g++; } return g; };   // how many thresholds are met
const one = (n, w, p = w + 's') => `${n} ${n === 1 ? w : p}`;

// Each route: what a class asks for (words) and how a result is graded. Drill limits follow src/modes/drills.js (gold = class 4).
export const SKILLS = [
  { id: 'shooting', name: 'Shooting', why: 'Balls that miss cost a whole cycle.', drill: 'accuracy',
    drillText: ['5 of 20 in Shot accuracy', '9 of 20 in Shot accuracy', '14 of 20 in Shot accuracy', '18 of 20 in Shot accuracy', 'all 20 in Shot accuracy'], drillGrade: r => step(r.value, [5, 9, 14, 18, 20], true),
    matchText: ['4 of 10 shots in during a match', 'half of 10 or more shots in', '65% of 12 or more shots in', '80% of 16 or more shots in', '90% of 20 or more shots in'],
    matchGrade: f => { const a = f.shots ? f.makes / f.shots : 0; let g = 0; for (const [p, n] of [[.4, 10], [.5, 10], [.65, 12], [.8, 16], [.9, 20]]) { if (a < p || f.shots < n) break; g++; } return g; }, matchLast: f => f.shots ? `${f.makes} of ${f.shots} in` : null },
  { id: 'cycling', name: 'Cycling', why: 'The time from one volley to the next decides how many TIPS you get.', drill: 'cycle',
    drillText: ['Cycle time under 90 s', 'Cycle time under 60 s', 'Cycle time under 36 s', 'Cycle time under 24 s', 'Cycle time under 20 s'], drillGrade: r => step(r.value, [90, 60, 36, 24, 20], false),
    matchText: ['3 volleys in a match', '4 volleys, 30 s apart on average', '4 volleys, 22 s apart', '5 volleys, 16 s apart', '6 volleys, 12 s apart'],
    matchGrade: f => { const c = f.avgCycle ?? 999; let g = 0; for (const [n, t] of [[3, 998], [4, 30], [4, 22], [5, 16], [6, 12]]) { if (f.volleys < n || c > t) break; g++; } return g; }, matchLast: f => f.avgCycle ? `${f.avgCycle.toFixed(1)} s per cycle` : null },
  { id: 'flowers', name: 'FLOWERS', why: 'A FLOWER holds 4 POLLEN nobody else is fighting for.', drill: 'flower', needs: s => !!s?.flower?.extract, needText: 'Your robot cannot empty FLOWERS. Pick one that can in the Garage.',
    drillText: ['Empty a FLOWER twice in 80 s', 'Empty a FLOWER twice in 35 s', 'Empty a FLOWER twice in 18 s', 'Empty a FLOWER twice in 10 s', 'Empty a FLOWER twice in 8 s'], drillGrade: r => r.splits && !r.splits.some(s => s.ok) ? 0 : step(r.value, [79.9, 35, 18, 10, 8], false),
    matchText: ['pull 1 POLLEN out of a FLOWER in a match', 'pull 2', 'pull 4', 'pull 6', 'pull 8, two whole FLOWERS'], matchGrade: f => step(f.pulls, [1, 2, 4, 6, 8], true), matchLast: f => f.pulls ? `${f.pulls} pulled in a match` : null },
  { id: 'escape', name: 'Beating defence', why: 'Good teams get defended. Scoring anyway wins playoffs.', drill: 'escape',
    drillText: ['Beat the defender in 110 s', 'Beat the defender in 80 s', 'Beat the defender in 50 s', 'Beat the defender in 30 s', 'Beat the defender in 25 s'], drillGrade: r => step(r.value, [110, 80, 50, 30, 25], false),
    matchText: ['1 ball in within 4 s of a defender on you', '3 balls in that way', '6 balls in that way', '9 balls in that way', '12 balls in that way'], matchGrade: f => f.foes.length ? step(f.under, [1, 3, 6, 9, 12], true) : 0, matchLast: f => f.under ? `${one(f.under, 'ball')} in under defence` : null },
  { id: 'auto', name: 'AUTO choice', why: 'Your routine and start spot are your first decision of the match.', drill: null, legalOnly: true,
    matchText: ['your robot earns LEAVE', 'LEAVE and AUTO PARK', 'your robot helps finish a TIP in AUTO', 'a TIP, LEAVE and PARK in one AUTO', 'two TIPS in one AUTO'],
    matchGrade: f => { const t = f.tipLog.filter(x => (x.phase === 'auto' || x.phase === 'transition') && x.mine > 0).length; return t >= 2 ? 5 : t && f.autoLeft && f.autoParked ? 4 : t ? 3 : f.autoLeft && f.autoParked ? 2 : f.autoLeft ? 1 : 0; },
    matchLast: f => { const t = f.tipLog.filter(x => (x.phase === 'auto' || x.phase === 'transition') && x.mine > 0).length, l = [t && one(t, 'TIP'), f.autoLeft && 'LEAVE', f.autoParked && 'PARK'].filter(Boolean); return l.length ? l.join(', ') : null; } },
  { id: 'endgame', name: 'Endgame', why: 'Score as late as you can and still PARK.', drill: 'park',
    drillText: ['1 of 5 in Park under pressure', '3 of 5 in Park under pressure', '4 of 5 in Park under pressure', '5 of 5 in Park under pressure', '5 of 5 in under 18 s'], drillGrade: r => r.value >= 5 && r.time < 18 ? 5 : step(r.value, [1, 3, 4, 5], true),
    matchText: ['PARK at the end of a match', 'score in the last 30 s and PARK', 'score in the last 20 s and PARK', 'score in the last 12 s and PARK', 'score in the last 7 s and PARK'], matchGrade: f => !f.parked ? 0 : 1 + step(f.late, [30, 20, 12, 7], false), matchLast: f => f.parked ? f.late == null ? 'Parked' : `Last ball in at ${Math.round(f.late)} s, parked` : null },
];
export const CLASSES = ['Learner', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'];
export const skillById = id => SKILLS.find(s => s.id === id);

/** Class reached in one discipline. */
export function levelOf(id, doc = Store.get()) { const c = doc.skills[id]?.c || [0, 0, 0, 0, 0]; let l = 0; while (l < 5 && c[l] >= NEED[l]) l++; return l; }
/** Licence class: the class you hold in at least four of the six disciplines, so one weak spot does not block you. */
export function licence(doc = Store.get()) { const l = SKILLS.map(s => levelOf(s.id, doc)).sort((a, b) => b - a); return l[3]; }
/** All a screen needs for one discipline. */
export function pathOf(s, spec = null, doc = Store.get()) {
  const level = levelOf(s.id, doc), k = doc.skills[s.id], done = level < 5 ? k?.c[level] || 0 : 0;
  return { id: s.id, name: s.name, why: s.why, level, max: level >= 5, have: done, need: level < 5 ? NEED[level] : 0, match: level < 5 ? s.matchText[level] : null, drill: level < 5 && s.drill ? s.drillText[level] : null, drillId: s.drill, last: k?.last?.text || null, blocked: s.needs && spec && !s.needs(spec) ? s.needText : null };
}
/** The discipline worth working on next: the lowest class first, among those this robot can do. */
export const advice = (spec, doc = Store.get()) => SKILLS.map(s => pathOf(s, spec, doc)).filter(p => !p.max && !p.blocked).sort((a, b) => a.level - b.level || b.have / b.need - a.have / a.need)[0] || null;

function add(s, grade, text) {
  if (!text && !grade) return null; const doc = Store.get(), before = levelOf(s.id), k = doc.skills[s.id] ||= { c: [0, 0, 0, 0, 0] }; for (let i = 0; i < grade; i++) k.c[i]++;
  k.last = { grade, text: text || '', at: Date.now() }; const after = levelOf(s.id); return after > before ? { id: s.id, name: s.name, from: before, to: after } : null;
}
/** Grade a finished match or practice run. Returns the classes that went up: [{id,name,from,to}]. Practice counts for nothing here: no clock, no pressure. */
export function gradeMatch(f) { if (f.kind !== 'match' || !f.done) return []; return SKILLS.map(s => s.legalOnly && !f.legal ? null : add(s, s.matchGrade(f), s.matchLast(f))).filter(Boolean); }
/** Grade a finished drill. result = DrillRun.result(). */
export function gradeDrill(id, result) { return SKILLS.filter(s => s.drill === id).map(s => add(s, s.drillGrade(result), null) ).filter(Boolean); }
