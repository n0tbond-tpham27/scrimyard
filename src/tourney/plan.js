// The schedule of a tournament among a few people: who plays when, with whom, against whom and on which side. Plain data, seeded, no page.
// Criteria and their order are those of the manual (13.6.2) and of modes/event.js: rest, partners, opponents, side. event.js needs a multiple of 4 teams and knows only whole events.
// Here every number from 2 to 16 works, and a schedule that is half played can be made anew when somebody leaves or comes late.
import { shuffle } from '../modes/rng.js';

/** An AI driver in a line-up. */
export const AI = -1;
export const humans = m => [...m.red, ...m.blue].filter(id => id !== AI);

/**
 * people: [{ id, need, help? }] how many matches each one still has to get; help: they do not count for this person. size: people on a side, 1 or 2. past: matches that are over, in order [{ red, blue }].
 * Returns [{ red, blue, sur? }]. Nobody sits twice in one match. A seat that nobody needs goes to an AI driver when there are two on a side; one against one it goes to somebody
 * for whom the match does not count (`sur`, a SURROGATE in the manual), because a match against an AI driver would be an easier one. The same when a match for two on a side would have only one person in it.
 */
export function plan(people, { size = 1, rng, past = [], tries = 30000 }) {
  people = people.filter(p => p.need > 0).map(p => ({ ...p })); const everybody = people.length; if (everybody < 2) return [];
  const per = 2 * size, n = p => p.need + (p.extra || 0), sum = () => people.reduce((s, p) => s + n(p), 0), most = Math.max(...people.map(p => p.need)), total = Math.max(Math.ceil(sum() / per), most), played = id => past.filter(m => humans(m).includes(id)).length;
  while (sum() < 2 * total) { /* at least two people in every match */ const p = shuffle(people.filter(p => n(p) < total), rng).sort((a, b) => n(a) + played(a.id) - n(b) - played(b.id))[0]; p.extra = (p.extra || 0) + 1; }
  const order = []; for (let k = 0; k < total; k++) order.push(...shuffle(people.filter(p => n(p) > k), rng).map(p => p.id));
  const free = total * per - order.length; for (let k = 0; k < free; k++) order.splice(Math.round((k + .5) * total / free) * per - 1, 0, AI); order.length = total * per; for (const id of order.keys()) order[id] ??= AI;
  const ids = [...new Set([...people.map(p => p.id), ...past.flatMap(humans), AI])], at = new Map(ids.map((id, i) => [id, i])), N = ids.length, A = at.get(AI), slots = order.map(id => at.get(id));
  // what has been played already counts like the rest of the schedule
  const last0 = Array(N).fill(null), col0 = Array(N).fill(0), ally0 = new Int16Array(N * N), opp0 = new Int16Array(N * N), pair = (a, b) => a < b ? a * N + b : b * N + a;
  past.forEach((m, k) => { const r = m.red.map(x => at.get(x)), b = m.blue.map(x => at.get(x)); for (const x of r) { last0[x] = k - past.length; col0[x]++; } for (const x of b) { last0[x] = k - past.length; col0[x]--; } if (r.length > 1) ally0[pair(...r)]++; if (b.length > 1) ally0[pair(...b)]++; for (const x of r) for (const y of b) opp0[pair(x, y)]++; });
  const ideal = Math.max(1, everybody / per), close = everybody > 2 * per ? 1000 : everybody > per ? 25 : 0, OPP = size === 1 ? 120 : 12, ally = new Int16Array(N * N), opp = new Int16Array(N * N);
  const wait = g => g <= ideal ? 0 : 30 * ((g - ideal) / ideal) ** 2;
  const cost = () => {
    const last = last0.slice(); ally.set(ally0); opp.set(opp0); let c = 0;
    for (let m = 0; m < total; m++) {
      for (let i = 0; i < per; i++) {
        const x = slots[m * per + i]; if (x !== A) { const l = last[x]; if (l === m) c += 1e5; else if (l == null) c += wait(m + 1); else { const g = m - l; if (g === 1) c += close; c += 30 * ((g - ideal) / ideal) ** 2; } last[x] = m; }
        for (let j = i + 1; j < per; j++) { const y = slots[m * per + j], same = (i < size) === (j < size), k = pair(x, y); if (x === A && y === A) { c += same ? 3000 : 200; continue; } if (same) c += 120 * ally[k]++; else if (x !== A && y !== A) c += OPP * opp[k]++; }
      }
    }
    for (let i = 0; i < N; i++) if (i !== A && last[i] >= 0) c += wait(total - last[i]) / 2; return c;
  };
  let now = cost(), best = now, keep = slots.slice(); const count = slots.length;
  for (let k = 0; k < tries && best > 0; k++) {
    const i = Math.floor(rng() * count), j = Math.floor(rng() * count); if (slots[i] === slots[j]) continue; [slots[i], slots[j]] = [slots[j], slots[i]]; const c = cost(), heat = 45 * (1 - k / tries) ** 2;
    if (c <= now || rng() < Math.exp((now - c) / (heat + 1e-6))) { now = c; if (c < best) { best = c; keep = slots.slice(); } } else [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  const out = [...Array(total)].map((_, m) => { const q = keep.slice(m * per, m * per + per).map(x => ids[x]), f = l => l.sort((a, b) => (a === AI) - (b === AI)); return { red: f(q.slice(0, size)), blue: f(q.slice(size)) }; });
  // Sides last: turning a match round changes neither partners nor opponents
  const side = m => { for (const [l, d] of [[m.red, 1], [m.blue, -1]]) for (const x of l) if (x !== AI) col0[at.get(x)] += d; }, uneven = () => col0.reduce((s, v) => s + v * v, 0), turn = m => { [m.red, m.blue] = [m.blue, m.red]; for (const [l, d] of [[m.red, 2], [m.blue, -2]]) for (const x of l) if (x !== AI) col0[at.get(x)] += d; };
  out.forEach(side); for (let k = 0, was = uneven(); k < 6; k++) { for (const m of out) { turn(m); const c = uneven(); if (c < was) was = c; else turn(m); } for (const m of out) for (const q of out) if (m !== q) { turn(m); turn(q); const c = uneven(); if (c < was) was = c; else { turn(q); turn(m); } } }
  for (const p of people) for (const m of out.filter(m => humans(m).includes(p.id)).slice(p.help ? 0 : p.need)) (m.sur ||= []).push(p.id); // their last ones
  return out;
}

/** How many matches each person may get, so that it comes out even: [numbers]. */
export function choices(n, size) {
  const per = 2 * size, l = [1, 2, 3, 4, 5, 6].filter(r => n * r % per === 0 || size === 2 && n < 4); if (size === 2 && l.length < 2 && !l.includes(2)) l.unshift(2); return l.filter(r => size === 2 || r <= Math.max(3, n - 1));
}
export const matchesFor = (n, each, size) => Math.max(Math.ceil(n * each / (2 * size)), each);
/** A sensible number of matches each: about a dozen matches, at least two each. */
export function usual(n, size) { const l = choices(n, size), ok = l.filter(r => r > 1 && matchesFor(n, r, size) <= 12 && r <= Math.min(4, Math.max(3, n - 1))); return ok.at(-1) ?? l.find(r => r > 1) ?? l[0] ?? 2; }

// ---- time ----------------------------------------------------------------------------------------------------------------
/** Seconds that one run or match takes, with finding the next people, loading and the result. The first number is driving, estimated from the clock of the game; CHANGE is a guess that the page corrects while it goes on. */
export const CHANGE = 40;
export const DRIVE = { race: 55, full: 170, match: 178, tips: 75, accuracy: 50, cycle: 55, flower: 40, corner: 45, park: 45, escape: 65 };
export const secondsFor = what => (DRIVE[what] || 60) + CHANGE;
/** Games that the finals take on average */
export const FINAL_GAMES = { none: 0, final: 2.5, semis: 4.5, double: 6.5 };
/** Minutes as one says them: 4, 8, 25, 40 */
export const roundMinutes = s => { const m = s / 60; return m < 1 ? 1 : m < 10 ? Math.round(m) : 5 * Math.round(m / 5); };
