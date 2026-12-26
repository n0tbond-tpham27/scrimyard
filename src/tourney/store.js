// Tournaments kept on this device, and nowhere else. The newest comes first. Everything read is checked; a damaged one is left out, the others stay.
import { whole, ALONE } from './state.js';
import { keepOld } from '../shared/keep.js';
export const KEY = 'biobuzz-drive.tourney.v1', KEEP = 12; // finished ones; open ones are never thrown away for them
const obj = v => !!v && typeof v === 'object' && !Array.isArray(v); let doc = null, stuck = false;
const read = () => { let v = null; try { v = JSON.parse(localStorage.getItem(KEY)); } catch {} v = obj(v) ? v : {}; const list = [], other = []; for (const T of Array.isArray(v.list) ? v.list : []) if (whole(T)) list.push(T); else if (obj(T) && typeof T.id === 'string') other.push(T); return { v: 1, list, last: obj(v.last) ? v.last : {}, other /* cannot be shown here: kept in the storage as it is */ }; };
const older = d => Array.isArray(d.list) && d.list.some(T => obj(T) && obj(T.opts) && !ALONE.includes(T.opts.what));
const load = () => doc ||= read();
/** Read again next time. */
export const forget = () => { if (!stuck) doc = null; };
globalThis.addEventListener?.('storage', e => { if (e.key === KEY || e.key === null) forget(); });
/** False: the browser keeps nothing. Then it lasts until the page is closed. */
function write() { try { if (!keepOld(KEY, older)) throw 0; const { other = [], ...d } = doc; localStorage.setItem(KEY, JSON.stringify({ ...d, list: [...d.list, ...other.filter(x => !d.list.some(T => T.id === x.id))] })); stuck = false; return true; } catch { stuck = true; return false; } }
export const all = () => load().list, get = id => all().find(T => T.id === id) || null, open = () => all().find(T => !T.done) || null;
/** Another tab may have saved since: only this tournament is written over what is there. rev counts how often it was saved: see renew(). */
export function save(T) {
  T.rev = (T.rev || 0) + 1; const d = doc = stuck ? load() : read(), i = d.list.findIndex(x => x.id === T.id); if (i < 0) d.list.unshift(T); else d.list[i] = T; let n = 0; d.list = d.list.filter(x => x === T || !x.done || ++n <= KEEP - (T.done ? 1 : 0)); return write();
}
/** Two tabs with the same tournament: when the other one has saved since, T becomes what is kept now, and what was played there is not lost. True: T has changed. False: nothing new. Null: the other tab has deleted it. */
export function renew(T) { if (stuck) return false; const U = read().list.find(x => x.id === T.id); if (!U) return null; if ((U.rev || 0) <= (T.rev || 0)) return false; for (const k in T) delete T[k]; Object.assign(T, U); doc = null; return true; }
export function drop(id) { doc = stuck ? load() : read(); doc.list = doc.list.filter(x => x.id !== id); return write(); }
/** What was set last time: { opts, people } */
export const last = () => load().last, remember = v => { doc = stuck ? load() : read(); doc.last = v; return write(); };
