// Small DOM helpers and the icon set (drawn here, stroke-based, 24px grid).
import { say, mark, ATTRS } from './lang.js';
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag), tr = props?.translate === 'no' ? x => x : say; // say: the text in the language of the page (lang.js)
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) e.style.setProperty(a, b);
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : ATTRS.includes(k) ? tr(v) : v);
  }
  for (const c of kids.flat(3)) if (c != null && c !== false) e.append(c.nodeType ? c : mark(document.createTextNode(tr(c)), c));
  return e;
}
const P = {
  flag: '<path d="M6 21V4M6 5h12l-3 4 3 4H6"/>', back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3.4"/>', play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.4"/>',
  shoot: '<path d="M5 19C6 11 11 6 19 5"/><path d="M13 4l6 1-1 6"/><circle cx="6" cy="19" r="2" fill="currentColor"/>',
  intake: '<path d="M12 3v10M7.5 9l4.5 4.5L16.5 9"/><path d="M4 14v3a4 4 0 004 4h8a4 4 0 004-4v-3"/>',
  reverse: '<path d="M12 14V4M7.5 8L12 3.5 16.5 8"/><path d="M4 14v3a4 4 0 004 4h8a4 4 0 004-4v-3"/>',
  aim: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  spin: '<circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><path d="M4.2 9.4A8.4 8.4 0 0 1 18.6 6.8M19 3.4v3.8h-3.8M19.8 14.6A8.4 8.4 0 0 1 5.4 17.2M5 20.6v-3.8h3.8"/>',
  flower: '<circle cx="12" cy="9" r="2.2" fill="currentColor"/><path d="M12 6.8c-3-5 3-5 0 0M14 8.3c5-2.6 5 3 0 1.4M13.2 11c3 5-3 5-2.4 0M10 9.7c-5 1.6-5-4 0-1.4M12 13v8"/>',
  nectar: '<circle cx="12" cy="13" r="7"/><path d="M12 10v6M9 13h6M9 3h6"/>',
  map: '<path d="M4 4h16v16H4z"/><path d="M4 12h4M16 12h4M12 4v4M12 16v4"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
  chart: '<path d="M4 20V4M4 20h16"/><path d="M7 15l4-5 3 3 5-7"/>',
  arc: '<path d="M3 19C6 5 17 4 21 13" stroke-dasharray="3 3"/><path d="M17.5 11.5l3.5 2 1.5-3.6"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/>',
  mute: '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>',
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>', gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z"/>',
  reset: '<path d="M5 12a7 7 0 107-7H7"/><path d="M10 1.8L6.5 5 10 8.2"/>', link: '<path d="M10 14l9-9M13 5h6v6M18 14v5H5V6h5"/>',
  draft: '<path d="M4 5h9M4 11h9M4 17h6"/><path d="M15 16l2.5 2.5L22 13"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.5 3.5-7.5 8-7.5s8 3 8 7.5"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  addPerson: '<circle cx="10" cy="8" r="4"/><path d="M2 21c0-4.5 3.500-7.500 8-7.500 1.600 0 3 .400 4.200 1M19 13v7M15.5 16.5h7"/>',
  wheel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M3.2 10.5h6.5M14.3 10.5h6.5M12 14.5V21"/>',
  cone: '<path d="M12 3L6 19h12z"/><path d="M9.6 9.5h4.8M7.9 14h8.2M3.5 21h17"/>',
  watch: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9M9.5 2.5h5M12 2.5V6M18 7l1.5-1.5"/>',
  day: '<path d="M4 6.5h16v14H4zM4 10.5h16M8 3.5v4.5M16 3.5v4.5M8.5 15.5l2.4 2.3 4.6-4.4"/>',
  cup: '<path d="M7 4h10v6a5 5 0 01-10 0zM7 5.5H3.5c0 3 1.2 5 3.9 5.5M17 5.5h3.5c0 3-1.2 5-3.9 5.5M12 15v3M8 20.5h8"/>',
  bracket: '<path d="M3 4h6v7H3M3 13h6v7H3M9 7.500h5v9H9M14 12h7"/>',
  podium: '<path d="M3 20.500v-7h6v7M9 20.500v-12h6v12M15 20.500v-5h6v5zM3 20.500h18"/><circle cx="12" cy="4" r="1.600" fill="currentColor"/>',
  link2: '<circle cx="6.5" cy="8" r="3"/><circle cx="17.5" cy="8" r="3"/><path d="M1.5 19c0-3 2-5 5-5s5 2 5 5M12.5 19c0-3 2-5 5-5s5 2 5 5"/>',
  wrench: '<path d="M20 7.5a5 5 0 01-6.7 5.6L6.8 19.6a2.1 2.1 0 01-3-3l6.5-6.5A5 5 0 0116 3.5l-3 3 1 3.5 3.5 1z"/>',
  turn: '<path d="M19 12a7 7 0 11-2.5-5.4"/><path d="M17.5 2.5V7H13"/>',
  evNext: '<path d="M5 5l8 7-8 7z" fill="currentColor"/><path d="M18 5v14" stroke-width="3"/>', evPrev: '<path d="M19 5l-8 7 8 7z" fill="currentColor"/><path d="M6 5v14" stroke-width="3"/>',
  keys: '<path d="M3 7h18v11H3z"/><path d="M6.5 10.5h.01M10.2 10.5h.01M13.9 10.5h.01M17.5 10.5h.01" stroke-width="2.6"/><path d="M8 14.5h8"/>', split: '<path d="M3 5h18v14H3zM12 5v14"/>',
  stepNext: '<path d="M9 6l6 6-6 6"/><path d="M19 9v6"/>', stepPrev: '<path d="M15 6l-6 6 6 6"/><path d="M5 9v6"/>',
  star: '<path d="M12 3.5l2.6 5.5 6 .8-4.400 4.200 1.100 6-5.300-2.900L6.700 20l1.100-6L3.400 9.800l6-.8z"/>', starOn: '<path d="M12 3.500l2.600 5.500 6 .8-4.400 4.200 1.100 6-5.300-2.900L6.700 20l1.100-6L3.400 9.800l6-.8z" fill="currentColor"/>', bolt: '<path d="M13 2.500L5 13.500h6l-1 8 8-11h-6z" fill="currentColor"/>', ghost: '<path d="M5 20V11a7 7 0 0114 0v9l-2.300-2-2.400 2-2.300-2-2.300 2-2.400-2z"/><path d="M9.500 11v.5M14.500 11v.5" stroke-width="3"/>', more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="4.500"/>', film: '<path d="M3 6h12v12H3zM15 10.500l6-3.500v10l-6-3.500"/>', bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  compass: '<circle cx="12" cy="12" r="8.5"/><path d="M12 6l3 9-3-2-3 2z" fill="currentColor"/>', pad: '<path d="M7 8h10a4 4 0 014 4l-.6 4.2a2.2 2.2 0 01-4 .8L15 15H9l-1.4 2a2.2 2.2 0 01-4-.8L3 12a4 4 0 014-4z"/><path d="M8 10v3M6.5 11.5h3"/><circle cx="16" cy="11.5" r="1" fill="currentColor"/>',
};
export const icon = (name, size = 24) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'ico' })) s.setAttribute(k, v);
  s.innerHTML = P[name] || ''; return s;
};
export const btn = (label, onclick, { ic, cls = '', ...rest } = {}) => h('button', { type: 'button', class: 'btn ' + cls, onclick, ...rest }, ic && icon(ic), h('span', {}, label));

/** Radio-style segmented control. options: [[value,label,hint?]] */
export function segmented(label, options, value, onchange) {
  const id = 'seg' + Math.random().toString(36).slice(2, 7);
  const group = h('div', { class: 'seg', role: 'radiogroup', 'aria-labelledby': id });
  const set = v => { value = v; for (const b of group.children) { const on = b.dataset.v === String(v); b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } if (![...group.children].some(b => b.tabIndex === 0) && group.firstChild) group.firstChild.tabIndex = 0; };
  for (const [v, text, tint] of options) group.append(h('button', { type: 'button', role: 'radio', 'data-v': String(v), 'data-tint': tint, onclick: () => { set(v); onchange(v); } }, text));
  group.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault();
    const i = options.findIndex(o => String(o[0]) === String(value)), n = (i + d + options.length) % options.length;
    set(options[n][0]); onchange(options[n][0]); group.children[n].focus();
  });
  set(value);
  const el = h('div', { class: 'field' }, h('span', { class: 'lab', id }, label), group); el.set = set; return el;
}
export function select(label, options, value, onchange) {
  const s = h('select', { onchange: () => onchange(s.value) }, options.map(([v, t]) => h('option', { value: String(v) }, t))); s.value = String(value);
  const el = h('label', { class: 'field' }, h('span', { class: 'lab' }, label), s); el.input = s; return el;
}
export function toggle(label, value, onchange, hint) {
  const i = h('input', { type: 'checkbox', onchange: () => onchange(i.checked) }); i.checked = !!value;
  const el = h('label', { class: 'toggle' }, i, h('span', { class: 'sw' }), h('span', { class: 'tx' }, label, hint && h('small', {}, hint))); el.input = i; return el;
}
export function slider(label, min, max, step, value, onchange, fmt = v => v) {
  const out = h('output', {}, fmt(value));
  const i = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), oninput: () => { out.textContent = fmt(+i.value); onchange(+i.value); } }); i.value = String(value);
  return h('label', { class: 'field slider' }, h('span', { class: 'lab' }, label, out), i);
}
