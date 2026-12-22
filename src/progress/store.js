// Everything a player has achieved, in one plain JSON document. Storage may be missing (sandboxed page), so every access is guarded.
// The document is merge-friendly: levels, counts and bests only grow, so a copy from another device or a server can be merged in any order.
import { merge3 } from '../shared/merge3.js';
export const KEY = 'biobuzz-drive.progress.v1', VERSION = 1;
const KEEP = { tries: 12, days: 60, weeks: 12, ghosts: 24 };

export const blank = () => ({
  v: VERSION, at: 0,
  skills: {},      // {shooting: {c: [results at or above class 1..5], last: {grade, text}}}
  feats: {},       // {id: time first done}
  mastery: {},     // {robot: {goal: time}}
  best: {},        // {'all' | robot: {metric: value}}
  daily: {},       // {'2026-12-22': {drill: {n, best, tries}, match: {...}}}
  cups: {},        // {'2026-W52': [{n, best, tries} | null, x5]}
  ghosts: [],      // [{id, name, code, value, at, src}] newest first; `code` is the shareable text
  look: { plate: 'plain', accent: 'none', trail: 'none', tip: 'none' },
  seen: {},        // small UI flags: {newLook: [...], hint: true}
});

let mem = null, doc = null, listeners = new Set();
const local = {  // default adapter: this device
  load() { try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : mem; } catch { return mem; } },
  save(d) { mem = d; try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch { return false; } },
};
let adapter = local;

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), copy = v => JSON.parse(JSON.stringify(v)), num = v => typeof v === 'number' && isFinite(v), SAFE = /^[\w:.\-]{1,48}$/;
/** Keep only what the current version understands. Anything odd from an imported file is dropped, never trusted. */
export function clean(d) {
  const o = blank(); if (!isObj(d) || !num(d.v) || d.v > VERSION) return null;
  o.at = num(d.at) ? d.at : 0;
  const each = (src, f) => { if (isObj(src)) for (const k of Object.keys(src).slice(0, 400)) if (SAFE.test(k) && k !== '__proto__' && k !== 'constructor') f(k, src[k]); };
  const text = (s, n = 120) => String(s ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, n);
  each(d.skills, (k, s) => { if (isObj(s) && Array.isArray(s.c)) o.skills[k] = { c: [0, 1, 2, 3, 4].map(i => num(s.c[i]) ? Math.max(0, Math.min(99, s.c[i] | 0)) : 0), ...(isObj(s.last) && num(s.last.grade) ? { last: { grade: s.last.grade, text: text(s.last.text), at: num(s.last.at) ? s.last.at : 0 } } : {}) }; });
  each(d.feats, (k, t) => { if (num(t)) o.feats[k] = t; });
  each(d.mastery, (k, m) => { o.mastery[k] = {}; each(m, (g, t) => { if (num(t)) o.mastery[k][g] = t; }); });
  each(d.best, (k, m) => { o.best[k] = {}; each(m, (g, v) => { if (num(v)) o.best[k][g] = v; }); });
  const attempt = r => isObj(r) && num(r.points) ? { points: r.points, value: num(r.value) ? r.value : 0, time: num(r.time) ? r.time : 0, medal: ['gold', 'silver', 'bronze'].includes(r.medal) ? r.medal : null, note: text(r.note), at: num(r.at) ? r.at : 0, ...(Array.isArray(r.splits) ? { splits: r.splits.filter(num).slice(0, 8) } : {}) } : null;
  const slot = s => { if (!isObj(s)) return null; const tries = (Array.isArray(s.tries) ? s.tries : []).map(attempt).filter(Boolean).slice(0, KEEP.tries); return { n: num(s.n) ? s.n | 0 : tries.length, best: attempt(s.best), tries }; };
  each(d.daily, (k, v) => { if (/^\d{4}-\d\d-\d\d$/.test(k) && isObj(v)) { o.daily[k] = {}; for (const p of ['drill', 'match']) { const s = slot(v[p]); if (s?.best) o.daily[k][p] = s; } } });
  each(d.cups, (k, v) => { if (/^\d{4}-W\d\d$/.test(k) && Array.isArray(v)) o.cups[k] = [0, 1, 2, 3, 4].map(i => slot(v[i])); });
  if (Array.isArray(d.ghosts)) o.ghosts = d.ghosts.filter(g => isObj(g) && typeof g.code === 'string' && g.code.length < 60000 && SAFE.test(String(g.id))).slice(0, KEEP.ghosts).map(g => ({ id: String(g.id), name: text(g.name, 32), code: g.code.replace(/[^\w\-.]/g, ''), key: text(g.key, 48), value: num(g.value) ? g.value : 0, at: num(g.at) ? g.at : 0, src: g.src === 'friend' ? 'friend' : 'me' }));
  if (isObj(d.look)) for (const k in o.look) if (SAFE.test(String(d.look[k]))) o.look[k] = String(d.look[k]);
  if (isObj(d.seen)) for (const k of Object.keys(d.seen).slice(0, 40)) if (SAFE.test(k)) { const v = d.seen[k]; o.seen[k] = Array.isArray(v) ? v.filter(x => SAFE.test(String(x))).slice(0, 80).map(String) : num(v) || typeof v === 'boolean' ? v : text(v, 40); }
  return prune(o);
}
function prune(d) {
  const cut = (o, n) => { const k = Object.keys(o).sort(); for (const x of k.slice(0, Math.max(0, k.length - n))) delete o[x]; };
  cut(d.daily, KEEP.days); cut(d.cups, KEEP.weeks); d.ghosts.length = Math.min(d.ghosts.length, KEEP.ghosts); return d;
}

// `last` is the text in storage when this tab last read or wrote it, `base` this tab's document at that moment.
let last = '', base = null; const text = () => { const d = adapter.load(); return d ? JSON.stringify(d) : ''; };
export const get = () => { if (!doc) { const d = adapter.load(); last = d ? JSON.stringify(d) : ''; doc = clean(d) || blank(); base = copy(doc); } return doc; };
export function commit(why = 'change') { const d = get(), now = text(); if (now !== last) join(d, now); prune(d); d.at = Date.now(); const ok = adapter.save(d); base = copy(d); last = ok === false ? text() : JSON.stringify(d); for (const f of listeners) try { f(d, why); } catch (e) { console.warn(e); } return ok; }
/** Another tab saved since we last looked: keep what both have earned. Things counted in both add up, a ghost deleted in one stays deleted, and a choice changed here wins. */
function join(d, now) {
  const t = clean(now && JSON.parse(now)); if (!t) return; const b = base || blank(), m = merge(d, t), more = (x, y, z) => x + y - Math.min(z || 0, x, y);
  for (const k in m.skills) if (d.skills[k] && t.skills[k]) m.skills[k].c = d.skills[k].c.map((v, i) => Math.min(99, more(v, t.skills[k].c[i], b.skills[k]?.c[i])));
  for (const k in m.daily) for (const p in m.daily[k]) if (d.daily[k]?.[p] && t.daily[k]?.[p]) m.daily[k][p].n = more(d.daily[k][p].n, t.daily[k][p].n, b.daily[k]?.[p]?.n);
  for (const k in m.cups) m.cups[k].forEach((s, i) => { const x = d.cups[k]?.[i], y = t.cups[k]?.[i]; if (x && y) s.n = more(x.n, y.n, b.cups[k]?.[i]?.n); });
  const has = x => new Set(x.ghosts.map(g => g.id)), mine = has(d), theirs = has(t), gone = new Set([...has(b)].filter(i => !mine.has(i) || !theirs.has(i))); m.ghosts = m.ghosts.filter(g => !gone.has(g.id));
  m.look = merge3(b.look, d.look, t.look); m.seen = merge3(b.seen, copy(d.seen), t.seen); Object.assign(d, m);
}
globalThis.addEventListener?.('storage', e => { // another tab saved, or deleted everything: with nothing unsaved here its copy is simply the newer one
  if (adapter !== local || e.key !== null && e.key !== KEY) return; if (e.newValue == null) mem = null; if (!doc || JSON.stringify(doc) !== JSON.stringify(base)) return; doc = null; const d = get(); for (const f of listeners) try { f(d, 'tab'); } catch (e) { console.warn(e); }
});
export const onChange = f => { listeners.add(f); return () => listeners.delete(f); };
export const reload = () => { doc = null; return get(); };
export function reset() { doc = blank(); base = copy(doc); last = text(); commit('reset'); }
/** For tests and for a server account later: {load(): doc | null, save(doc): boolean}. Keep load synchronous and call merge() when remote data arrives. */
export function useAdapter(a) { adapter = a || local; return reload(); }

/** Merge two documents without losing anything. LOWER lists metrics where smaller is better. */
export const LOWER = new Set(['cycle', 'avgCycle', 'late', 'firstTip']);
export function merge(a, b) {
  const o = clean(a) || blank(), n = clean(b); if (!n) return o; const newer = n.at > o.at;
  for (const k in n.skills) { const x = o.skills[k], y = n.skills[k]; o.skills[k] = x ? { c: x.c.map((v, i) => Math.max(v, y.c[i])), last: (y.last?.at || 0) > (x.last?.at || 0) ? y.last : x.last || y.last } : y; if (!o.skills[k].last) delete o.skills[k].last; }
  const first = (p, q) => { for (const k in q) p[k] = k in p ? Math.min(p[k], q[k]) : q[k]; };
  first(o.feats, n.feats); for (const r in n.mastery) first(o.mastery[r] ||= {}, n.mastery[r]);
  for (const r in n.best) { const p = o.best[r] ||= {}; for (const k in n.best[r]) p[k] = k in p ? LOWER.has(k) ? Math.min(p[k], n.best[r][k]) : Math.max(p[k], n.best[r][k]) : n.best[r][k]; }
  const slot = (p, q) => { if (!p || !q) return p || q || null; const all = [...p.tries, ...q.tries], seen = new Set(), tries = all.sort((x, y) => x.at - y.at).filter(t => !seen.has(t.at) && seen.add(t.at)).slice(-KEEP.tries); return { n: Math.max(p.n, q.n, tries.length), best: q.best.points > p.best.points ? q.best : p.best, tries }; };
  for (const d in n.daily) { const p = o.daily[d] ||= {}; for (const k in n.daily[d]) p[k] = slot(p[k], n.daily[d][k]); }
  for (const w in n.cups) o.cups[w] = [0, 1, 2, 3, 4].map(i => slot(o.cups[w]?.[i], n.cups[w][i]));
  const ids = new Set(o.ghosts.map(g => g.id)); o.ghosts = [...o.ghosts, ...n.ghosts.filter(g => !ids.has(g.id))].sort((x, y) => y.at - x.at);
  if (newer) { o.look = n.look; Object.assign(o.seen, n.seen); } o.at = Math.max(o.at, n.at); return prune(o);
}
/** A file or paste for moving to another device. */
export const exportText = () => JSON.stringify({ app: 'scrimyard', ...get() });
/** Adds an exported file to what is here. Returns null when fine, else one sentence. */
export function importText(s) {
  let d; try { d = JSON.parse(s); } catch { return 'That is not a Scrimyard progress file.'; }
  if (d?.app !== 'scrimyard') return 'That is not a Scrimyard progress file.'; if (d.v > VERSION) return 'This file comes from a newer version. Reload the page and try again.';
  if (!clean(d)) return 'This file is damaged.'; doc = merge(get(), d); commit('import'); return null;
}
