// The last matches with their full log (about 40 kB each) and a line of numbers for each of the last 60. Kept in this browser only. Damaged or missing storage: the analysis works, it is just not kept.
import { pack, unpack } from './recorder.js';
import { isObj } from '../shared/merge3.js';
const KEY = 'biobuzz-drive.analysis.v1', LOGS = 8, LINES = 60;
let mem = null; const num = v => typeof v === 'number' && isFinite(v), okLine = l => isObj(l) && num(l.at) && typeof l.bot === 'string' && num(l.you) && num(l.opp) && isObj(l.sum);
const blank = () => ({ v: 1, logs: [], lines: [] });
/** Drop what is damaged, keep the rest. */
export function mend(d) { const o = blank(); if (!isObj(d) || d.v !== 1) return o; if (Array.isArray(d.logs)) o.logs = d.logs.filter(l => isObj(l) && num(l.at) && typeof l.text === 'string' && num(l.you) && num(l.opp)).slice(0, LOGS); if (Array.isArray(d.lines)) o.lines = d.lines.filter(okLine).slice(0, LINES); return o; }
function load() { if (mem) return mem; try { return mem = mend(JSON.parse(localStorage.getItem(KEY))); } catch { return mem = blank(); } }
function write(d) { mem = d; for (let n = d.logs.length; n >= 0; n--) try { localStorage.setItem(KEY, JSON.stringify({ ...d, logs: d.logs.slice(0, n) })); return; } catch {} } // full: the oldest logs go first
/** Keep a finished match. names: what the robots were called on screen. */
export function keep(log, { names, at = Date.now(), you, opp }) { const d = load(); d.logs = [{ at, you, opp, names, text: pack(log) }, ...d.logs].slice(0, LOGS); write(d); return at; }
/** The numbers of a match, for the comparison with later ones. */
export function keepLine(at, o) { const d = load(); if (d.lines.some(l => l.at === at)) return; d.lines = [{ at, bot: o.bot, you: o.result.you, opp: o.result.opp, best: o.advice[0]?.id || null, sum: o.sum }, ...d.lines].sort((a, b) => b.at - a.at).slice(0, LINES); write(d); }
export const kept = () => load().logs.map(({ text, ...l }) => l);
/** Newest first. before: only matches played before this one, so an old match is compared with what came before it, not with later ones. */
export const linesOf = (bot, before = null) => load().lines.filter(l => l.bot === bot && (before == null || l.at < before)).sort((a, b) => b.at - a.at);
/** The stored log that belongs to an entry of the records (same score, stored within a minute of it), or null. */
export function find(e) { const l = load().logs.find(l => Math.abs(l.at - e.at) < 60000 && l.you === e.you && l.opp === e.opp); return l ? { at: l.at, names: l.names, get log() { return unpack(l.text); } } : null; }
export function open(at) { const l = load().logs.find(l => l.at === at); return l ? unpack(l.text) : null; }
export const forget = () => { mem = null; };
