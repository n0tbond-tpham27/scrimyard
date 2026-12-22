// Shared pieces of the progress screens.
import { h, btn, icon, show as showMode, page, sheet, robotName, robotPic, getSpec, allSpecs, prefs, mySpec, styles as modeStyles } from '../modes/common.js';
import { save as savePrefs } from '../store.js';
export { h, btn, icon, page, sheet, robotName, robotPic, getSpec, allSpecs, prefs, mySpec, savePrefs };

let css;
export const styles = () => css ||= Promise.all([modeStyles(), new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./progress.css', import.meta.url).href; l.onload = l.onerror = ok; document.head.append(l); })]);
export async function show(app, el, dark = false) { await styles(); return showMode(app, el, dark); }

const svg = (vb, body, cls, w, h2) => h('span', { class: cls, html: `<svg viewBox="${vb}" width="${w}" height="${h2}" aria-hidden="true">${body}</svg>` });
const HEX = 'M-10.5-19H10.5L21.5 0L10.5 19H-10.5L-21.5 0Z';
/** Class badge: a cell with the number, hollow for 0. */
export const badge = (n, size = 44) => svg('-24 -22 48 44', `<path d="${HEX}"/>${n ? `<text y="8">${n}</text>` : ''}`, `pgbadge${n ? ' on' : ''}`, size, size * .92);
export const pips = (n, of = 5) => h('span', { class: 'pgpips', role: 'img', 'aria-label': `${n} of ${of}` }, [...Array(of)].map((_, i) => h('i', { class: i < n ? 'on' : '' })));
export const check = (on, size = 30) => svg('-24 -22 48 44', `<path d="${HEX}"/>${on ? '<path class="tick" d="M-8 0L-2 6L9-6"/>' : ''}`, `pgcheck${on ? ' on' : ''}`, size, size * .92);
export const lock = () => svg('0 0 24 24', '<path d="M6 11h12v9H6z" fill="currentColor"/><path d="M8.5 11V8a3.5 3.5 0 017 0v3" fill="none" stroke="currentColor" stroke-width="2.2"/>', 'pglock', 18, 18);

/** Copy text, with a visible fallback when the browser refuses. */
export async function copy(text, b, label = 'Copy') {
  const say = t => { const s = b?.querySelector('span'); if (!s) return; s.textContent = t; clearTimeout(b._t); b._t = setTimeout(() => { s.textContent = label; }, 1800); };
  try { await navigator.clipboard.writeText(text); say('Copied'); return true; } catch {}
  const a = h('textarea', { class: 'pgclip', readonly: true }); a.value = text; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} a.remove(); if (ok) { say('Copied'); return true; }
  const t = h('textarea', { class: 'pgcode', readonly: true, rows: '7' }); t.value = text; sheet('Copy this text', [h('p', { class: 'hint' }, 'Your browser does not let the page copy by itself. Select the text and copy it.'), t]); t.focus(); t.select(); return false;
}
export function saveFile(name, text, type = 'text/plain') { const u = URL.createObjectURL(new Blob([text], { type })), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
export const pickFile = (accept, go) => { const i = h('input', { type: 'file', accept, hidden: true, onchange: async () => { const f = i.files[0]; i.remove(); if (f) go(f.size > 3e6 ? '' : await f.text()); } }); document.body.append(i); i.click(); };
/** What one finished run earned, one line each, most important first. */
export function news(out, max = 3) {
  const l = [...out.classes.map(c => ['class', `${c.name} class ${c.to}`, 'Licence']), ...out.goals.map(g => ['goal', g.text, 'Robot goal']), ...out.feats.map(f => ['feat', f.name, 'Feat']), ...out.looks.map(x => ['look', x.name, 'Unlocked'])]; if (!l.length) return null;
  return h('ul', { class: 'pgnews' }, l.slice(0, max).map(([k, t, s]) => h('li', { class: k }, k === 'class' ? badge(+t.at(-1), 34) : check(true, 34), h('span', {}, h('small', {}, s), h('b', {}, t)))), l.length > max && h('li', { class: 'more' }, `and ${l.length - max} more on your licence`));
}
