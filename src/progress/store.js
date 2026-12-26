// What the line after a match needs, in one plain JSON document: your best values per robot, and small flags. Storage may be missing (sandboxed page), so every access is guarded.
import { keepOld } from '../shared/keep.js';
export const KEY = 'biobuzz-drive.progress.v1', VERSION = 2; // 2: licence, feats, goals, looks, daily results, cups and ghosts are gone

export const blank = () => ({
  v: VERSION,
  best: {},        // {'all' | robot: {metric: value}}
  seen: {},        // {lastNudge, playS, playAt}
});
/** Metrics where smaller is better. */
export const LOWER = new Set(['cycle', 'avgCycle', 'late']);

let mem = null, doc = null;
const local = {  // default adapter: this device
  load() { try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : mem; } catch { return mem; } },
  save(d) { mem = d; if (!keepOld(KEY, o => o.v !== VERSION)) return false; try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch { return false; } },
};
let adapter = local;

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), num = v => typeof v === 'number' && isFinite(v), SAFE = /^(?!__proto__$|constructor$)[\w:.\-]{1,48}$/;
/** Keep only what this version understands. */
export function clean(d) {
  const o = blank(); if (!isObj(d)) return o;
  if (isObj(d.best)) for (const k of Object.keys(d.best)) if (SAFE.test(k) && isObj(d.best[k])) { o.best[k] = {}; for (const m of Object.keys(d.best[k])) if (SAFE.test(m) && num(d.best[k][m])) o.best[k][m] = d.best[k][m]; }
  if (isObj(d.seen)) { for (const k of ['playS', 'playAt']) if (num(d.seen[k])) o.seen[k] = d.seen[k]; if (SAFE.test(d.seen.lastNudge)) o.seen.lastNudge = d.seen.lastNudge; }
  return o;
}
/** The document. What an older version left in the storage and is gone now is deleted the first time. */
export const get = () => { if (!doc) { const d = adapter.load(); doc = clean(d); if (isObj(d) && d.v !== VERSION) adapter.save(doc); } return doc; };
/** Save. Bests of another tab are kept as well. */
export function commit() {
  const d = get(), t = clean(adapter.load());
  for (const r in t.best) { const p = d.best[r] ||= {}; for (const k in t.best[r]) p[k] = k in p ? Math[LOWER.has(k) ? 'min' : 'max'](p[k], t.best[r][k]) : t.best[r][k]; }
  return adapter.save(d);
}
globalThis.addEventListener?.('storage', e => { if (adapter === local && e.newValue == null && (e.key === null || e.key === KEY)) mem = doc = null; }); // everything was deleted in another tab
/** For tests: {load(): doc | null, save(doc): boolean} */
export function useAdapter(a) { adapter = a || local; doc = null; return get(); }
