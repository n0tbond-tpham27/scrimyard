// A line of numbers for each of the last 60 matches, about 900 characters. It stays when the film is gone. Kept in this browser only.
import { isObj } from '../shared/merge3.js';
import { HABITS, V } from './report.js';
export const KEY = 'biobuzz-drive.driving.v1', LINES = 60;
let mem = null; const num = v => typeof v === 'number' && isFinite(v), nums = (l, n) => Array.isArray(l) && l.length === n && l.every(num);
/** Only what we know, only in the form we know. */
export function good(l) {
  if (!isObj(l) || typeof l.id !== 'string' || !l.id || l.id.length > 40 || !num(l.at) || typeof l.bot !== 'string' || !/^[\w.:-]{1,48}$/.test(l.bot) || !num(l.you) || !num(l.opp) || !isObj(l.b)) return null; const b = l.b; if (b.v !== V || !num(b.tele) || !num(b.act) || b.act < 1 || !num(b.d) || !num(b.m) || !isObj(b.h) || !nums(b.ln, 3) || !nums(b.nx, 6) || !nums(b.ni, 9) || !nums(b.la, 9) || !/^[A-Z]{144}$/.test(b.g) || !isObj(b.pr)) return null;
  const h = {}, pr = {}, w = {}; for (const id in HABITS) { if (nums(b.h[id], 3)) h[id] = b.h[id]; if (isObj(b.w) && num(b.w[id]) && b.w[id] >= 0) w[id] = b.w[id]; } for (const k of ['defended', 'miss', 'foul', 'behind', 'late']) if (nums(b.pr[k], 8)) pr[k] = b.pr[k]; return { id: l.id, at: l.at, bot: l.bot, you: l.you, opp: l.opp, b: { v: V, tele: b.tele, act: b.act, d: b.d, m: b.m, near: num(b.near) ? b.near : 0, h, ln: b.ln, nx: b.nx, ni: b.ni, la: b.la, g: b.g, pr, w, ...(nums(b.b, 3) ? { b: b.b } : null) } };
}
export const mend = d => ({ v: 1, lines: isObj(d) && d.v === 1 && Array.isArray(d.lines) ? d.lines.map(good).filter(Boolean).sort((a, b) => b.at - a.at).slice(0, LINES) : [] });
function load() { if (mem) return mem; try { return mem = mend(JSON.parse(localStorage.getItem(KEY))); } catch { return mem = mend(null); } }
/** Newest first. */
export const lines = () => load().lines;
export const has = id => load().lines.some(l => l.id === id);
export function put(l) { const g = good(JSON.parse(JSON.stringify(l))); if (!g) return false; const d = load(); d.lines = [g, ...d.lines.filter(x => x.id !== g.id)].sort((a, b) => b.at - a.at).slice(0, LINES); for (let n = d.lines.length; n > 0; n -= 5) try { localStorage.setItem(KEY, JSON.stringify({ v: 1, lines: d.lines.slice(0, n) })); return true; } catch {} return false; }
export function wipe() { mem = null; try { localStorage.removeItem(KEY); } catch {} }
export const forget = () => { mem = null; };
