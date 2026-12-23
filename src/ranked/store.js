// The ranked logbook on this device. Storage may be missing or full, and another tab may write at any time: every change starts from what lies there now.
import * as Book from './book.js';
export const KEY = 'biobuzz-drive.ranked.v1', TAPES = 'biobuzz-drive.ranked.replays.v1', KEEP_TAPES = 5;
let mem = null, bad = false; const heard = new Set();
const read = k => { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
/** The logbook as it is now, all tabs together. */
export function get() { const d = read(KEY); if (!mem) mem = Book.mend(d); else if (d) mem = Book.join(mem, Book.mend(d)); return mem; }
/** f changes the logbook in place (or returns a new one). False when it could only be kept until the page closes. */
export function change(f) { const d = structuredClone(get()); mem = Book.trim(f(d) || d); bad = !write(KEY, mem); for (const g of heard) g(mem); return !bad; }
export const kept = () => !bad, onChange = f => { heard.add(f); return () => heard.delete(f); };
export const standing = (now = Date.now()) => Book.standing(get(), now);
/** Everything ranked is gone, also in other tabs. */
export const reset = () => { const born = Math.max(Date.now(), get().born + 1); mem = Book.blank(born); bad = !write(KEY, mem); try { localStorage.removeItem(TAPES); } catch {} for (const g of heard) g(mem); };
globalThis.addEventListener?.('storage', e => { if (e.key !== null && e.key !== KEY) return; if (e.newValue == null) mem = null; /* the delete button on the Privacy page */ else get(); for (const g of heard) g(get()); });

// ---- the last few matches as replay texts
export const tape = id => { const t = read(TAPES); return Array.isArray(t) ? t.find(x => x?.id === id && typeof x.code === 'string')?.code || null : null; };
export function addTape(id, code) { const t = read(TAPES), l = [{ id, code }, ...(Array.isArray(t) ? t.filter(x => x?.id !== id && typeof x?.code === 'string') : [])]; for (let n = KEEP_TAPES; n; n--) if (write(TAPES, l.slice(0, n))) return true; return false; }

// ---- a copy of the logbook as a file
/** scrimyard: 'ranked' is the old name of the Climb. It stays in the file, so that old copies open here and new ones in an older version */
export const copyText = () => JSON.stringify({ scrimyard: 'ranked', ...get(), open: {}, next: null });
/** Puts a saved copy and what is here together; nothing here is lost. Throws a sentence. */
export function loadCopy(text) { let d; try { d = JSON.parse(text); } catch { d = null; } if (d?.scrimyard !== 'ranked') throw new Error('This file is not a Climb logbook from Scrimyard.'); const m = Book.mend(d), here = get(), n = here.matches.length; m.born = here.born; /* a copy is added, it never replaces */ change(x => Book.join(x, m)); return get().matches.length - n; }

// ---- which pages with a running match are still open? A lock lives exactly as long as its page; where there are none, a sign of life every few seconds has to do.
const lock = id => 'scrimyard-ranked-' + id, QUIET = 90e3; let free = null;
export function hold(id) { let done = false; const p = new Promise(ok => { free = () => { done = true; ok(); }; }); try { navigator.locks?.request(lock(id), () => done ? null : p).catch(() => {}); } catch {} return () => free?.(); }
export async function closed(now = Date.now()) {
  const l = Object.values(get().open); if (!l.length) return []; let held = null; try { held = new Set((await navigator.locks.query()).held.map(x => x.name)); } catch {}
  return l.filter(m => held ? !held.has(lock(m.id)) : now - m.beat > QUIET).map(m => m.id);
}
/** Look after matches whose page has closed. Returns [{counted, match}]. */
export async function sweep(now = Date.now()) { const ids = await closed(now), out = []; if (ids.length) change(d => { for (const id of ids) { const r = Book.orphan(d, id, now); if (r) out.push(r); } }); return out; }
