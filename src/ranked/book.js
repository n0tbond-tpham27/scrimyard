// The ranked logbook: every ranked match as a plain fact. Ratings are never stored as truth, they are computed from the matches, in order.
// So two tabs (or two devices) can be put together by putting their matches together, and a damaged entry costs one match, not the rating. No DOM, no storage: see store.js.
import { START, PLACEMENT, SEASON_WEEKS, softReset, idle, tier } from './rating.js';
import { chance, rate } from './match.js';
import { verdict } from '../shared/verdict.js';
const WEEK = 7 * 864e5, EPOCH = Date.UTC(2026, 11, 21);      // Monday, first day of season 1
export const VERSION = 1, KEEP = 300, FOLD = 100, FREE = 1, OF = 10; // KEEP..KEEP+FOLD matches in detail, older ones only in the totals; FREE closed pages in OF matches do not count
export const seasonAt = t => Math.max(1, 1 + Math.floor((t - EPOCH) / (SEASON_WEEKS * WEEK))), seasonEnd = n => EPOCH + n * SEASON_WEEKS * WEEK;

const wlt = () => ({ n: 0, w: 0, l: 0, t: 0 }), add = (o, s) => { o.n++; o[s === 1 ? 'w' : s ? 't' : 'l']++; };
export const fresh = () => ({ me: { ...START }, season: 0, games: 0, total: wlt(), at: 0, streak: 0, bestStreak: 0, bestWin: null, peak: null, now: wlt(), robots: {}, vs: {}, seasons: [] });
export const blank = (born = 0) => ({ v: VERSION, born, base: null, matches: [], voids: [], open: {}, next: null, seen: {} });

/** Into the season of time t. Seasons nobody played change nothing: a long pause costs one soft reset at most, never several. */
function roll(S, t) {
  const n = seasonAt(t); if (!S.season) { S.season = n; return S; } if (n <= S.season) return S;
  if (S.games) { S.seasons.push({ n: S.season, r: Math.round(S.me.r), games: S.games, w: S.now.w, l: S.now.l, t: S.now.t, tier: S.games >= PLACEMENT ? tier(S.me.r).index : null, peak: S.peakS ?? null }); S.me = softReset(S.me); S.games = 0; S.now = wlt(); S.peakS = null; }
  S.season = n; return S;
}
/** One match on top of state S. Returns what it did: {id, before, after, p, d}. */
function step(S, m) {
  roll(S, m.at); const before = S.at ? idle(S.me, (m.at - S.at) / WEEK) : S.me, p = chance(before, m), after = rate(before, m, m.score), games = S.games;
  const R = S.robots[m.robot] ||= { ...wlt(), r: before.r, rd: Math.max(before.rd, 200), vol: START.vol }; Object.assign(R, rate({ r: R.r, rd: R.rd, vol: R.vol }, m, m.score)); add(R, m.score);
  for (const o of m.opps) add(S.vs[o.robot] ||= wlt(), m.score); add(S.total, m.score); add(S.now, m.score); S.games++; S.at = Math.max(S.at, m.at); S.me = after;
  S.streak = m.score === 1 ? S.streak + 1 : m.score ? S.streak : 0; S.bestStreak = Math.max(S.bestStreak, S.streak); const foe = (m.opps[0].rating + m.opps[1].rating) / 2;
  if (m.score === 1 && (!S.bestWin || foe > S.bestWin.foe)) S.bestWin = { id: m.id, at: m.at, foe, opps: m.opps.map(o => ({ robot: o.robot, rating: o.rating })), you: m.you, opp: m.opp };
  if (S.games >= PLACEMENT) { S.peak = Math.max(S.peak ?? 0, after.r); S.peakS = Math.max(S.peakS ?? 0, after.r); }
  return { id: m.id, before, after, p, games, season: S.season, d: Math.round(after.r) - Math.round(before.r) };
}
const order = (a, b) => a.at - b.at || (a.id < b.id ? -1 : 1);
/** Everything there is to know at time `now`. log = one line per kept match, oldest first. */
export function standing(doc, now) {
  const S = doc.base ? structuredClone(doc.base) : fresh(), log = doc.matches.slice().sort(order).map(m => step(S, m)); roll(S, now); if (S.at) S.me = idle(S.me, Math.max(0, now - S.at) / WEEK);
  return { ...S, log, tier: tier(S.me.r, S.games), last: log.at(-1) || null, best: S.peak == null ? null : tier(S.peak) };
}
/** Old matches go into the totals, so the logbook does not grow for ever. */
export function trim(doc) {
  if (doc.matches.length <= KEEP + FOLD) return doc; const l = doc.matches.slice().sort(order), old = l.splice(0, l.length - KEEP), S = doc.base ? structuredClone(doc.base) : fresh(); for (const m of old) step(S, m);
  return { ...doc, base: S, matches: l };
}

// ---- a match from start to end -----------------------------------------------------------------------------------------
/** The match has begun: from now on it counts, however it ends. */
export const begin = (doc, m, now) => { doc.open[m.id] = { ...m, at: now, beat: now }; doc.next = null; return doc; };
/** r = {score, how: 'played' | 'left' | 'closed', you, opp, card?, pace?}. Null when the match is not open any more: the logbook was deleted, or another tab has finished the same match. */
export function finish(doc, id, r, now) {
  const o = doc.open[id]; if (!o || doc.matches.some(m => m.id === id)) return null; delete doc.open[id]; const { beat, sec, ...m } = o; const e = { ...m, at: now, score: r.score, how: r.how, you: r.you ?? 0, opp: r.opp ?? 0, ...(r.card ? { card: 1 } : null), ...(r.pace ? { pace: r.pace } : null) }; doc.matches.push(e); return e;
}
/** Won, lost, tied or RED CARD, for every list and picture. Older entries did not say that there was a card, but a match that was played and lost with more points can only be that. */
export const told = m => verdict({ you: m.you, opp: m.opp, how: m.how, card: m.card || m.how === 'played' && m.score === 0 && m.you >= m.opp });
export const drop = (doc, id, why, now) => { if (!doc.open[id]) return; delete doc.open[id]; doc.voids.push({ id, at: now, why }); doc.voids = doc.voids.slice(-20); };
/** A page that closed during a match: battery, crash, a parent, or a way out of a loss. Nobody can tell from here, so: once in ten matches it does not count, after that it is a loss. */
export function orphan(doc, id, now, why = 'closed') { // why = 'differs' (server): the replay does not give the same match, as after a change to the game or to the file. Same rule, or it would be a way out too.
  const o = doc.open[id]; if (!o) return null; const at = why === 'closed' ? o.beat : now, recent = [...doc.matches.map(m => ({ at: m.at, closed: m.how === 'closed' })), ...doc.voids.map(v => ({ at: v.at, closed: v.why !== 'slow' }))].sort((a, b) => b.at - a.at).slice(0, OF - 1);
  if (recent.filter(x => x.closed).length < FREE) { drop(doc, id, why, at); return { counted: false, match: o }; } const e = finish(doc, id, { score: 0, how: 'closed', you: o.you, opp: o.opp }, at); return { counted: true, match: e };
}

// ---- reading, joining ---------------------------------------------------------------------------------------------------
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), num = (v, a, b) => typeof v === 'number' && v >= a && v <= b, ID = /^[\w.:-]{1,48}$/, id = v => typeof v === 'string' && ID.test(v), BAD = new Set(['__proto__', 'constructor', 'prototype']), T = [0, 8e15], SIDE = /^(red|blue)[12]$/;
const bot = b => isObj(b) && id(b.robot) && num(b.rating, 0, 4000) && num(b.strength, 0, 4) && ['offense', 'defense'].includes(b.style) && SIDE.test(b.side) ? { robot: b.robot, rating: b.rating, strength: b.strength, style: b.style, side: b.side } : null;
const plan = m => { if (!isObj(m) || !id(m.id) || !Number.isInteger(m.seed) || !SIDE.test(m.side) || !Array.isArray(m.opps) || m.opps.length !== 2) return null; const partner = bot(m.partner), opps = m.opps.map(bot); return partner && opps.every(Boolean) ? { id: m.id, seed: m.seed, side: m.side, partner, opps } : null; };
const started = m => { const p = plan(m); return p && num(m.at, ...T) && id(m.robot) ? { ...p, at: m.at, robot: m.robot, ...(id(m.variant) ? { variant: m.variant } : null), ...(id(m.auto) ? { auto: m.auto } : null) } : null; };
const match = m => { const p = started(m); return p && [0, .5, 1].includes(m.score) && ['played', 'left', 'closed'].includes(m.how) ? { ...p, score: m.score, how: m.how, you: num(m.you, 0, 5000) ? m.you : 0, opp: num(m.opp, 0, 5000) ? m.opp : 0, ...(m.card ? { card: 1 } : null), ...(num(m.pace, 0, 1) ? { pace: m.pace } : null) } : null; };
const dict = (o, f) => { const r = {}; if (isObj(o)) for (const k of Object.keys(o).slice(0, 200)) if (!BAD.has(k) && ID.test(k)) { const v = f(o[k]); if (v) r[k] = v; } return r; }, rec = o => isObj(o) && ['n', 'w', 'l', 't'].every(k => Number.isInteger(o[k]) && o[k] >= 0) ? { n: o.n, w: o.w, l: o.l, t: o.t } : null, rating = o => isObj(o) && num(o.r, -2000, 6000) && num(o.rd, 1, 400) && num(o.vol, 0, 1) ? { r: o.r, rd: o.rd, vol: o.vol } : null, count = v => Number.isInteger(v) && v >= 0;
function base(b) {
  if (!isObj(b)) return null; const me = rating(b.me), total = rec(b.total), now = rec(b.now); if (!me || !total || !now || ![b.season, b.games, b.streak, b.bestStreak].every(count) || !num(b.at, ...T)) return null; const top = v => num(v, -2000, 6000) ? v : null, w = b.bestWin;
  return { me, season: b.season, games: b.games, total, at: b.at, streak: b.streak, bestStreak: b.bestStreak, peak: top(b.peak), peakS: top(b.peakS), now, bestWin: isObj(w) && num(w.foe, 0, 5000) && num(w.at, ...T) && id(w.id) && Array.isArray(w.opps) && w.opps.length === 2 && w.opps.every(o => isObj(o) && id(o.robot) && num(o.rating, 0, 4000)) ? { id: w.id, at: w.at, foe: w.foe, opps: w.opps.map(o => ({ robot: o.robot, rating: o.rating })), you: num(w.you, 0, 5000) ? w.you : 0, opp: num(w.opp, 0, 5000) ? w.opp : 0 } : null,
    robots: dict(b.robots, o => { const a = rating(o), c = rec(o); return a && c && { ...c, ...a }; }), vs: dict(b.vs, rec), seasons: (Array.isArray(b.seasons) ? b.seasons : []).filter(s => isObj(s) && count(s.n) && num(s.r, -2000, 6000) && [s.games, s.w, s.l, s.t].every(count)).slice(-40).map(s => ({ n: s.n, r: s.r, games: s.games, w: s.w, l: s.l, t: s.t, tier: num(s.tier, 0, 5) ? s.tier : null, peak: top(s.peak) })) };
}
/** Whatever was saved, made safe: a damaged part is left out, the rest stays. */
export function mend(d) {
  const o = blank(); if (!isObj(d)) return o; o.born = num(d.born, ...T) ? d.born : 0; o.base = base(d.base); const seen = new Set(); if (Array.isArray(d.matches)) o.matches = d.matches.map(match).filter(m => m && !seen.has(m.id) && seen.add(m.id));
  if (Array.isArray(d.voids)) o.voids = d.voids.filter(v => isObj(v) && id(v.id) && num(v.at, ...T)).map(v => ({ id: v.id, at: v.at, why: ['closed', 'differs'].includes(v.why) ? v.why : 'slow' })).slice(-20);
  o.open = dict(d.open, m => { const p = started(m); return p && num(m.beat, ...T) ? { ...p, beat: m.beat, ...(num(m.you, 0, 5000) ? { you: m.you } : null), ...(num(m.opp, 0, 5000) ? { opp: m.opp } : null) } : null; }); for (const k in o.open) if (o.open[k].id !== k) delete o.open[k];
  o.next = plan(d.next); if (isObj(d.seen)) for (const k of ['rules', 'placed', 'season']) if (num(d.seen[k], ...T)) o.seen[k] = d.seen[k]; return o;
}
/** Two versions of one logbook, in any order. A logbook that was started afresh later wins as a whole. */
export function join(a, b) {
  if (a.born !== b.born) return a.born > b.born ? a : b; const [A, B] = (a.base?.total.n || 0) >= (b.base?.total.n || 0) ? [a, b] : [b, a], o = blank(a.born), from = A.base?.at ?? -1, same = (A.base?.total.n || 0) === (B.base?.total.n || 0), seen = new Set(); o.base = A.base;
  o.matches = [...A.matches, ...(same ? B.matches : B.matches.filter(m => m.at > from))].filter(m => !seen.has(m.id) && seen.add(m.id)).sort(order); const v = new Map([...A.voids, ...B.voids].map(x => [x.id, x])); o.voids = [...v.values()].filter(x => !seen.has(x.id)).sort((x, y) => x.at - y.at).slice(-20);
  for (const s of [a.open, b.open]) for (const k in s) if (!seen.has(k) && !v.has(k) && !(o.open[k]?.beat > s[k].beat)) o.open[k] = s[k]; o.next = [a.next, b.next].find(n => n && !seen.has(n.id) && !v.has(n.id) && !o.open[n.id]) || null; for (const s of [a.seen, b.seen]) for (const k in s) o.seen[k] = Math.max(o.seen[k] || 0, s[k]); return o;
}
