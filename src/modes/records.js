// Results kept on this device: last 50 matches, best matches and per-robot bests. Storage may be missing (sandboxed page).
import { compactMatch, cycles, other } from './summary.js';
import { whole } from './event.js';
import { isObj } from '../shared/merge3.js';
import { verdict } from '../shared/verdict.js';
import { keepOld } from '../shared/keep.js';
const KEY = 'biobuzz-drive.records.v1', EVENT = 'biobuzz-drive.event.v1', KEEP = 50, TOP = 20;
let mem = {}; const stuck = new Set(); // fallback when localStorage is not available; stuck: what did not fit into it any more
const read = k => { if (stuck.has(k)) return mem[k]; try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : mem[k] ?? null; } catch { return mem[k] ?? null; } };
const write = (k, v) => { mem[k] = v; if (k === KEY && !keepOld(k, o => 'drills' in o)) { stuck.add(k); return false; } try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); stuck.delete(k); return true; } catch { stuck.add(k); return false; } };

const blank = () => ({ v: 1, next: 1, matches: [], top: [], robots: {} });
const num = v => typeof v === 'number' && isFinite(v), int = v => Number.isInteger(v) && v >= 0, goodMatch = e => isObj(e) && typeof e.robot === 'string' && ['red', 'blue'].includes(e.alliance) && isObj(e.red) && isObj(e.blue) && [e.you, e.opp, e.margin, e.at, e.red.total, e.blue.total].every(num) && Array.isArray(e.opps) && e.opps.every(isObj) && (e.partner == null || isObj(e.partner));
const each = (o, f) => { const r = {}; if (isObj(o)) for (const k of Object.keys(o)) if (k !== '__proto__' && isObj(o[k])) r[k] = f(o[k]); return r; };
/** Drop what is damaged, keep the rest. */
export function mend(d) {
  const o = blank(); if (!isObj(d)) return o; for (const k of ['matches', 'top']) if (Array.isArray(d[k])) o[k] = d[k].filter(goodMatch); o.next = Math.max(int(d.next) ? d.next : 1, 1 + [...o.matches, ...o.top].reduce((m, e) => int(e.id) ? Math.max(m, e.id) : m, 0));
  const best = v => num(v) ? v : null; o.robots = each(d.robots, r => ({ n: int(r.n) ? r.n : 0, wins: int(r.wins) ? r.wins : 0, margin: best(r.margin), score: best(r.score), tips: best(r.tips) }));
  return o;
}
let db = null; const load = again => { if (db && !again) return db; const d = read(KEY); db = mend(d); if (isObj(d) && 'drills' in d) write(KEY, db); /* drills are gone, so are their results */ return db; }; // again: before adding something, because another tab may have added its own
globalThis.addEventListener?.('storage', e => { if (e.key !== null && e.key !== KEY && e.key !== EVENT) return; if (e.newValue == null) for (const k of e.key ? [e.key] : [KEY, EVENT]) delete mem[k]; if (e.key !== EVENT) db = null; });
export const reload = () => { db = null; return load(); };
export const clearRecords = () => { db = blank(); write(KEY, db); };

export const loadEvent = () => { const e = read(EVENT); return whole(e) ? e : null; };
export const saveEvent = ev => write(EVENT, ev);
export const dropEvent = () => write(EVENT, null);

// ---- matches --------------------------------------------------------------------------------------------------------
/** Build an entry from a finished sim. stats = DriverStats (optional). kind: 'match' | 'event' | 'draft'. */
export function entryFrom(sim, me, { kind = 'match', label = '', stats = null, legal = true, skipped = false } = {}) {
  const m = compactMatch(sim), a = me.alliance, bot = r => r && ({ robot: r.spec.id, level: r.bot?.level || 'idle', slot: r.slot });
  const st = stats?.r?.[me.index], gaps = st ? cycles(st) : [];
  return { at: Date.now(), kind, label, robot: me.spec.id, alliance: a, slot: me.slot, legal, ...(skipped ? { skipped: true } : null), red: m.red, blue: m.blue, cards: m.cards[me.index] || 0,
    you: m[a].total, opp: m[other(a)].total, margin: m[a].total - m[other(a)].total,
    partner: bot(sim.robots.find(r => r !== me && r.alliance === a)) || null, opps: sim.robots.filter(r => r.alliance !== a).map(bot),
    stats: st ? { shots: st.shots, makes: Math.min(st.makes, st.shots), balls: st.got, dist: Math.round(st.dist), top: +st.top.toFixed(1), cycle: gaps.length ? +(gaps.reduce((a, x) => a + x, 0) / gaps.length).toFixed(1) : null } : null };
}
/** What the match was for you: won, lost, tied or RED CARD (2 in `cards`). */
export const told = e => verdict({ you: e.you, opp: e.opp, card: e.cards > 1 });
/** Matches count for the boards when somebody played against you, AUTO was not skipped and your team was not DISQUALIFIED. */
export const ranked = e => e.legal && e.opps.length > 0, onBoard = e => ranked(e) && !told(e).card;
export const formatOf = e => e.partner ? 'duo' : 'solo';
const by = { margin: (a, b) => b.margin - a.margin || b.you - a.you || a.at - b.at, score: (a, b) => b.you - a.you || b.margin - a.margin || a.at - b.at };

/** Store a match. Returns { entry, best: ['margin','score'] } naming the personal records it broke (earlier matches needed). */
export function addMatch(entry) {
  const d = load(true), e = { id: d.next++, ...entry }, best = [];
  if (ranked(e)) {
    const r = d.robots[e.robot] ||= { n: 0, wins: 0, margin: null, score: null, tips: null }; r.n++; r.wins += told(e).id === 'won';
    if (onBoard(e)) {
      const same = d.top.filter(x => formatOf(x) === formatOf(e));
    for (const [k, f] of [['margin', 'margin'], ['score', 'you']]) if (same.length && e[f] > Math.max(...same.map(x => x[f]))) best.push(k);
    const keep = new Set(), all = [...d.top, e]; for (const f of ['solo', 'duo']) for (const k in by) all.filter(x => formatOf(x) === f).sort(by[k]).slice(0, TOP).forEach(x => keep.add(x)); d.top = all.filter(x => keep.has(x));
    for (const [k, v] of [['margin', e.margin], ['score', e.you], ['tips', e[e.alliance].tips]]) if (r[k] == null || v > r[k]) r[k] = v;
    }
  }
  d.matches.unshift(e); d.matches.length = Math.min(d.matches.length, KEEP); write(KEY, d); return { entry: e, best };
}
export const history = () => load().matches;
export const board = (format, sort, robot = null) => load().top.filter(e => onBoard(e) && formatOf(e) === format && (!robot || e.robot === robot)).sort(by[sort]).slice(0, TOP);
export const robotBests = () => Object.entries(load().robots).map(([robot, r]) => ({ robot, ...r })).sort((a, b) => (b.margin ?? -1e9) - (a.margin ?? -1e9));
