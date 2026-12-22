// What a pad needs in place of things that belong to a mouse or a keyboard: a list for selects, letters for text fields, and links.
import { h, btn } from '../dom.js';

const put = (title, body, foot, cls) => { const v = h('div', { class: 'veil padpop' }, h('div', { class: 'sheet ' + cls, role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('header', {}, h('h2', {}, title)), h('div', { class: 'body scroll' }, body), foot && h('footer', {}, foot))); v.addEventListener('pointerdown', e => { if (e.target === v) v.padBack(); }); document.getElementById('ui').append(v); return v; };
const label = e => e.getAttribute('aria-label') || e.closest('label')?.querySelector('.lab')?.textContent || e.placeholder || 'Choose', tell = (e, ...t) => { for (const x of t) e.dispatchEvent(new Event(x, { bubbles: true })); };
const shut = (v, nav, e) => { v.remove(); nav.enter(nav.scope()); if (e.isConnected) nav.set(e); };

export function openList(e, nav) {
  const o = [...e.options].filter((x, i) => !(i === 0 && x.value === '' && e.matches('.on-act'))), pick = x => { shut(v, nav, e); if (e.value !== x.value || e.matches('.on-act')) { e.value = x.value; tell(e, 'input', 'change'); } };
  const v = put(label(e), h('div', { class: 'padlist' }, o.map(x => h('button', { type: 'button', class: 'padopt', disabled: x.disabled, 'aria-pressed': String(x.selected), onclick: () => pick(x) }, x.textContent))), null, 'small one'); v.padBack = () => shut(v, nav, e);
  nav.enter(v); const now = v.querySelector('[aria-pressed=true]'); if (now) nav.set(now);
}

const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', '.-_/:@#?&,'];
/** Letters for a text field. Every key goes into the field at once, so its own checks run as if it were typed. */
export function openKeys(e, nav) {
  let big = !e.value && e.type !== 'password' && !/url|email|numeric/.test(e.inputMode); const from = e.value, num = e.inputMode === 'numeric', out = h('output', { class: 'padtext' }), max = e.maxLength > 0 ? e.maxLength : 1e6;
  const set = t => { e.value = t.slice(0, max); tell(e, 'input'); draw(); }, add = c => { set(e.value + (big ? c.toUpperCase() : c)); if (big) { big = false; caps(); } }, del = () => set(e.value.slice(0, -1));
  const draw = () => { out.textContent = (e.type === 'password' ? '•'.repeat(e.value.length) : e.value) + '|'; out.scrollTop = out.scrollHeight; }, keys = [];
  const caps = () => { for (const k of keys) k.textContent = big ? k.dataset.c.toUpperCase() : k.dataset.c; shift?.setAttribute('aria-pressed', String(big)); }, key = c => { const b = h('button', { type: 'button', 'data-c': c, 'data-id': 'k' + c, onclick: () => add(c) }, c); if (/[a-z]/.test(c)) keys.push(b); return b; };
  const wide = (t, f, x = {}) => h('button', { type: 'button', class: 'w', 'data-id': 'w' + t, onclick: f, ...x }, t), shift = num ? null : wide('Capitals', () => { big = !big; caps(); }), done = () => { shut(v, nav, e); tell(e, 'change'); };
  const v = put(label(e), [out, h('div', { class: 'padkeys' + (num ? ' num' : '') }, (num ? ROWS.slice(0, 1) : ROWS).map((r, i) => h('div', {}, i === 3 && shift, [...r].map(key), i === 3 && wide('Delete', del), i === 4 && [wide('Space', () => add(' ')), wide('Clear', () => set(''))])), num && h('div', {}, wide('Delete', del), wide('Clear', () => set(''))))], [btn('Cancel', () => { set(from); shut(v, nav, e); }, { cls: 'flat' }), btn('Done', done, { cls: 'go' })], 'keys');
  v.padBack = () => { if (e.value === from) shut(v, nav, e); else done(); }; v.padStart = done; v.padKey = i => { if (i === 2) del(); else if (i === 3 && !num) add(' '); }; draw(); caps(); nav.enter(v); nav.set(v.querySelector('.padkeys button'));
}

/** A new page needs a click or a key in some browsers. The link gets the real focus, so Enter works. */
export function openLink(e, nav) {
  const a = h('a', { class: 'tlink', href: e.href, target: '_blank', rel: 'noopener noreferrer' }, e.href.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')), v = put('Open this link', [h('p', { class: 'hint' }, 'This browser opens links only for a click, a tap or a key. Press Enter on the keyboard, or type the address.'), a], [btn('Close', () => shut(v, nav, e), { cls: 'go' })], 'small one');
  v.padBack = () => shut(v, nav, e); nav.enter(v); a.focus({ preventScroll: true }); a.addEventListener('click', () => setTimeout(v.padBack, 0));
}
