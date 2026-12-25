// Shared pieces of the leaderboard screens.
import { h, btn, icon, segmented, page, sheet, show as showMode, robotName, getSpec, allSpecs, prefs, styles as modeStyles } from '../modes/common.js';
import { select } from '../dom.js';
import { save as savePrefs } from '../store.js';
import { locale } from '../lang.js';
export { h, btn, icon, segmented, select, page, sheet, robotName, getSpec, allSpecs, prefs, savePrefs };
let css; export const styles = () => css ||= Promise.all([modeStyles(), new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./board.css', import.meta.url).href; l.onload = l.onerror = ok; document.body.append(l); })]);
export async function show(app, el, dark = false) { await styles(); return showMode(app, el, dark); }
/** t: a moment, shown in the player's own time zone, or a date like '2026-12-24' (entries and rounds), which is that day everywhere. */
export const day = (t, o = { day: 'numeric', month: 'short' }) => new Date(t).toLocaleDateString(locale(), /^\d{4}-\d\d-\d\d$/.test(t) ? { ...o, timeZone: 'UTC' } : o);
export const nth = n => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
export const out = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
