// A quiet "good place to stop" after about an hour of driving. Shown between matches only, once, and gone when dismissed.
import * as Store from './store.js';
export const LONG = 60 * 60, REST = 20 * 60;                        // seconds of play before the note, seconds away that count as a break
/** Add driving time. now = Date.now(). */
export function played(seconds, now = Date.now()) { const s = Store.get().seen; if (now - (s.playAt || 0) > REST * 1000) s.playS = 0; s.playAt = now; s.playS = (s.playS || 0) + seconds; }
export const due = (now = Date.now()) => { const s = Store.get().seen; return (s.playS || 0) >= LONG && now - (s.playAt || 0) <= REST * 1000; };
/** Start counting again. */
export function dismiss() { Store.get().seen.playS = 0; Store.commit('break'); }
