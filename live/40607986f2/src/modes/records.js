// Results kept on this device: last 50 matches, best matches, per-robot bests, drill bests. Storage may be missing (sandboxed page).
import { compactMatch, other } from './summary.js';
const KEY = 'biobuzz-drive.records.v1', EVENT = 'biobuzz-drive.event.v1', KEEP = 50, TOP = 20;
let mem = {}; // fallback when localStorage is not available
const read = k => { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : mem[k] ?? null; } catch { return mem[k] ?? null; } };
const write = (k, v) => { mem[k] = v; try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

const blank = () => ({ v: 1, next: 1, matches: [], top: [], robots: {}, drills: {} });
let db = null; const load = () => db ||= Object.assign(blank(), read(KEY));
export const reload = () => { db = null; return load(); };
export const clearRecords = () => { db = blank(); write(KEY, db); };

export const loadEvent = () => { const e = read(EVENT); return e?.v === 1 ? e : null; };
export const saveEvent = ev => write(EVENT, ev);
export const dropEvent = () => write(EVENT, null);

// ---- matches --------------------------------------------------------------------------------------------------------
/** Build an entry from a finished sim. stats = DriverStats (optional). kind: 'match' | 'event' | 'draft'. */
export function entryFrom(sim, me, { kind = 'match', label = '', stats = null, legal = true } = {}) {
  const m = compactMatch(sim), a = me.alliance, bot = r => r && ({ robot: r.spec.id, level: r.bot?.level || 'idle', slot: r.slot });
  const st = stats?.r?.[me.index], vol = st?.volleys || [], gaps = vol.slice(1).map((t, i) => t - vol[i]);
  return { at: Date.now(), kind, label, robot: me.spec.id, alliance: a, slot: me.slot, legal, red: m.red, blue: m.blue, cards: m.cards[me.index] || 0,
    you: m[a].total, opp: m[other(a)].total, margin: m[a].total - m[other(a)].total,
    partner: bot(sim.robots.find(r => r !== me && r.alliance === a)) || null, opps: sim.robots.filter(r => r.alliance !== a).map(bot),
    stats: st ? { shots: st.shots, makes: Math.min(st.makes, st.shots), balls: st.got, dist: Math.round(st.dist), top: +st.top.toFixed(1), cycle: gaps.length ? +(gaps.reduce((a, x) => a + x, 0) / gaps.length).toFixed(1) : null } : null };
}
/** Matches count for the boards when somebody played against you and AUTO was legal. */
export const ranked = e => e.legal && e.opps.length > 0;
export const formatOf = e => e.partner ? 'duo' : 'solo';
const by = { margin: (a, b) => b.margin - a.margin || b.you - a.you || a.at - b.at, score: (a, b) => b.you - a.you || b.margin - a.margin || a.at - b.at };

/** Store a match. Returns { entry, best: ['margin','score'] } naming the personal records it broke (earlier matches needed). */
export function addMatch(entry) {
  const d = load(), e = { id: d.next++, ...entry }, best = [];
  if (ranked(e)) {
    const same = d.top.filter(x => formatOf(x) === formatOf(e));
    for (const [k, f] of [['margin', 'margin'], ['score', 'you']]) if (same.length && e[f] > Math.max(...same.map(x => x[f]))) best.push(k);
    const keep = new Set(), all = [...d.top, e]; for (const f of ['solo', 'duo']) for (const k in by) all.filter(x => formatOf(x) === f).sort(by[k]).slice(0, TOP).forEach(x => keep.add(x)); d.top = all.filter(x => keep.has(x));
    const r = d.robots[e.robot] ||= { n: 0, wins: 0, margin: null, score: null, tips: null }; r.n++; r.wins += e.margin > 0;
    for (const [k, v] of [['margin', e.margin], ['score', e.you], ['tips', e[e.alliance].tips]]) if (r[k] == null || v > r[k]) r[k] = v;
  }
  d.matches.unshift(e); d.matches.length = Math.min(d.matches.length, KEEP); write(KEY, d); return { entry: e, best };
}
export const history = () => load().matches;
export const board = (format, sort, robot = null) => load().top.filter(e => formatOf(e) === format && (!robot || e.robot === robot)).sort(by[sort]).slice(0, TOP);
export const robotBests = () => Object.entries(load().robots).map(([robot, r]) => ({ robot, ...r })).sort((a, b) => b.margin - a.margin);

// ---- drills ---------------------------------------------------------------------------------------------------------
/** result = {value, time}. better(a,b) < 0 when a beats b. Returns true for a new personal best. */
export function addDrill(id, robot, result, better) {
  const d = load(), D = d.drills[id] ||= { n: 0, best: null, robots: {} }, r = { value: result.value, time: result.time, medal: result.medal, robot, at: Date.now() }; D.n++;
  const beats = !D.best || better(r, D.best) < 0; if (beats) D.best = r; if (!D.robots[robot] || better(r, D.robots[robot]) < 0) D.robots[robot] = r; write(KEY, d); return beats;
}
export const drillBest = (id, robot = null) => { const D = load().drills[id]; return D ? robot ? D.robots[robot] || null : D.best : null; };
