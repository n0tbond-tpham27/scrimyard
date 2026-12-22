// The same drill and match for everybody on the same date, and a weekly cup of five drills. No streaks, and earlier days stay open.
import * as Store from './store.js';
import { DRILLS, drillById, better, blockedBy, needsOpponent } from '../modes/drills.js';

export function hash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ h >>> 15) >>> 0; }
const p2 = n => String(n).padStart(2, '0');
/** 'YYYY-MM-DD' in the player's own time zone. */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const dateOf = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const shiftDay = (key, n) => { const d = dateOf(key); d.setDate(d.getDate() + n); return dayKey(d); };
/** ISO week, 'YYYY-Www', Monday first. */
export function weekKey(d = new Date()) { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), n = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - n); const y = t.getUTCFullYear(); return `${y}-W${p2(Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7))}`; }
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
export const niceDay = key => { const [y, m, d] = key.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
export const niceWeek = key => `Week ${+key.slice(6)}, ${key.slice(0, 4)}`;

/** Pick by highest hash, so adding a robot to the catalogue changes few days and never the order of the others. */
const draw = (list, salt, id = x => x) => list.slice().sort((a, b) => hash(salt + id(b)) - hash(salt + id(a)));
const playable = (d, spec) => !blockedBy(d, spec);
const drillFor = (d, specs, salt) => draw(specs.filter(s => playable(d, s)), salt, s => s.id)[0];

/** {drill:{key,id,robot,alliance,seed}, match:{key,seed,alliance,slot,robots:[{robot,alliance,slot,level?,style?}]}}. The player is robots[0]. */
export function dayPlan(key, specs) {
  const back = shiftDay(key, -1), d = draw(DRILLS, 'drill' + key, x => x.id).find(x => x.id !== draw(DRILLS, 'drill' + back, y => y.id)[0].id) || DRILLS[0], r = draw(specs, 'match' + key, s => s.id), side = hash('side' + key) & 1 ? 'blue' : 'red', foe = side === 'red' ? 'blue' : 'red', level = ['rookie', 'regional', 'regional', 'regional', 'regional', 'worlds', 'worlds'][(dateOf(key).getDay() + 6) % 7], at = i => r[i % r.length].id, slot = 1 + (hash('slot' + key) & 1);
  return { drill: { key, id: d.id, robot: drillFor(d, specs, 'bot' + key).id, alliance: hash('dside' + key) & 1 ? 'blue' : 'red', seed: hash('dseed' + key) % 1e9 },
    match: { key, level, seed: hash('mseed' + key) % 1e9, alliance: side, slot, robots: [{ robot: at(0), alliance: side, slot }, { robot: at(1), alliance: side, slot: 3 - slot, level, style: 'offense' }, { robot: at(2), alliance: foe, slot: 1, level, style: 'offense' }, { robot: at(3), alliance: foe, slot: 2, level, style: hash('def' + key) % 3 ? 'offense' : 'defense' }] } };
}
/** Five different drills, five different robots where possible. */
export function cupPlan(week, specs) {
  const used = new Set(); return draw(DRILLS, 'cup' + week, x => x.id).slice(0, 5).map((d, i) => { const ok = specs.filter(s => playable(d, s)), s = drillFor(d, ok.filter(s => !used.has(s.id)).length ? ok.filter(s => !used.has(s.id)) : ok, `cup${week}${i}`); used.add(s.id); return { week, n: i, id: d.id, robot: s.id, alliance: hash(`cside${week}${i}`) & 1 ? 'blue' : 'red', seed: hash(`cseed${week}${i}`) % 1e9 }; });
}
export const CUP_TRIES = 3;      // the first tries that count, so the cup rewards driving and not patience

/** 0..100 for a drill result: gold is worth 85, bronze 40. Monotone, so a better result never scores less. */
export function drillPoints(d, r) {
  const g = d.medals, line = (x, pts) => { const v = Math.max(x, pts[0][0]); for (let i = 1; i < pts.length; i++) if (v <= pts[i][0]) { const [a, p] = pts[i - 1], [b, q] = pts[i]; return p + (q - p) * (v - a) / (b - a || 1); } return pts.at(-1)[1]; }, total = d.rounds * d.limit;
  if (d.mode === 'count') { const top = d.of > g.gold ? [[d.of, 94]] : [], v = r.value <= 0 ? 0 : line(r.value, [[0, 0], [g.bronze, 40], [g.silver, 65], [g.gold, d.of > g.gold ? 85 : 94], ...top]); return +(v + (r.value > 0 ? 6 * Math.max(0, 1 - r.time / total) * r.value / d.of : 0)).toFixed(1); }
  if (r.splits && !r.splits.some(s => s.ok)) return 0; const v = r.value; return +line(v, [[g.gold * .5, 100], [g.gold, 85], [g.silver, 65], [g.bronze, 40], [Math.max(total, g.bronze + 1), 5]]).toFixed(1);
}
/** Points for a daily match: what your ALLIANCE scored itself, minus the foul points it gave away. Fouls by the other side are luck. */
export const matchPoints = f => f.score.total - f.score.fouls - f.teamFouls;

const slotOf = (o, k) => o[k] ||= { n: 0, best: null, tries: [] };
/** Store a try. Returns {n, first, improved, before, counts}. */
function put(slot, r, counts = true) { slot.n++; const before = slot.best; slot.tries.push(r); if (slot.tries.length > 12) slot.tries.splice(1, 1); const improved = counts && (!before || r.points > before.points); if (improved) slot.best = r; return { n: slot.n, first: !before, improved, before, counts }; }
export function addDaily(key, part, r) { const d = Store.get(), out = put(slotOf(d.daily[key] ||= {}, part), { at: Date.now(), ...r }); Store.commit('daily'); return out; }
export function addCup(week, n, r) { const c = Store.get().cups[week] ||= [null, null, null, null, null], s = c[n] ||= { n: 0, best: null, tries: [] }, out = put(s, { at: Date.now(), ...r }, s.n < CUP_TRIES); Store.commit('cup'); return out; }
export const dailyOf = (key, doc = Store.get()) => doc.daily[key] || {};
export const cupOf = (week, doc = Store.get()) => doc.cups[week] || [null, null, null, null, null];
export const cupTotal = c => +c.reduce((s, r) => s + (r?.best?.points || 0), 0).toFixed(1);

export const resultText = (d, r) => d.mode === 'count' ? `${r.value} of ${d.of} in ${r.time.toFixed(1)} s` : `${r.value.toFixed(1)} s`;
const tries = s => s.n === 1 ? 'First try' : `Best of ${s.n} tries`;
/** Plain text for a message to friends. */
export function dailyCard(key, plan, names, doc = Store.get()) {
  const e = dailyOf(key, doc), l = [`Scrimyard daily, ${niceDay(key)}`];
  if (e.drill?.best) { const d = drillById(plan.drill.id), b = e.drill.best; l.push('', `${d.name} with ${names(plan.drill.robot)}`, resultText(d, b) + (b.medal ? `, ${b.medal}` : ''), ...(b.splits?.length ? [`Rounds: ${b.splits.map(x => x.toFixed(1)).join(' / ')}`] : []), tries(e.drill)); }
  if (e.match?.best) { const b = e.match.best; l.push('', `Match with ${names(plan.match.robots[0].robot)}`, b.note, `${b.points} points without fouls`, tries(e.match)); }
  return l.join('\n');
}
export function cupCard(week, plan, names, doc = Store.get()) { const c = cupOf(week, doc); return [`Scrimyard weekly cup, ${niceWeek(week)}`, ...plan.map((p, i) => `${i + 1}. ${drillById(p.id).name}, ${names(p.robot)}: ${c[i]?.best ? c[i].best.points.toFixed(1) : 'open'}`), `Total ${cupTotal(c).toFixed(1)} of 500`].join('\n'); }
export { drillById, better, needsOpponent };
