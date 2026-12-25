// Shared pieces of the progress screens.
import { h, btn, icon, show as showMode, page, sheet, robotName, robotPic, getSpec, allSpecs, prefs, mySpec, styles as modeStyles } from '../modes/common.js';
import { save as savePrefs } from '../store.js';
export { h, btn, icon, page, sheet, robotName, robotPic, getSpec, allSpecs, prefs, mySpec, savePrefs };

let css;
export const styles = () => css ||= Promise.all([modeStyles(), new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./progress.css', import.meta.url).href; l.onload = l.onerror = ok; document.body.append(l); })]);
export async function show(app, el, dark = false) { await styles(); return showMode(app, el, dark); }

/** Copy text, with a visible fallback when the browser refuses. */
export async function copy(text, b, label = 'Copy') {
  const say = t => { const s = b?.querySelector('span'); if (!s) return; s.textContent = t; clearTimeout(b._t); b._t = setTimeout(() => { s.textContent = label; }, 1800); };
  try { await navigator.clipboard.writeText(text); say('Copied'); return true; } catch {}
  const a = h('textarea', { class: 'pgclip', readonly: true }); a.value = text; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} a.remove(); if (ok) { say('Copied'); return true; }
  const t = h('textarea', { class: 'pgcode', readonly: true, rows: '7' }); t.value = text; sheet('Copy this text', [h('p', { class: 'hint' }, 'Your browser does not let the page copy by itself. Select the text and copy it.'), t]); t.focus(); t.select(); return false;
}
export function saveFile(name, text, type = 'text/plain') { const u = URL.createObjectURL(new Blob([text], { type })), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
export const pickFile = (accept, go) => { const i = h('input', { type: 'file', accept, hidden: true, onchange: async () => { const f = i.files[0]; i.remove(); if (f) go(f.size > 3e6 ? '' : await f.text()); } }); document.body.append(i); i.click(); };
