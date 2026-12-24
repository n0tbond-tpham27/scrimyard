// Shared pieces of the ranked screens.
import { h, btn, icon, segmented, page, sheet, show as showMode, robotName, robotPic, getSpec, allSpecs, prefs, styles as modeStyles, scoreCard } from '../modes/common.js';
import { select } from '../dom.js';
import { save as savePrefs } from '../store.js';
import { tierBadge } from '../brand.js';
import { TIERS, tierText, band } from '../../ranked/rating.js';
import { told } from '../../ranked/book.js';
import { locale } from '../lang.js';
export { h, btn, icon, segmented, select, page, sheet, robotName, robotPic, getSpec, allSpecs, prefs, savePrefs, scoreCard, TIERS, tierText, band };

let css; export const styles = () => css ||= Promise.all([modeStyles(), new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./ranked.css', import.meta.url).href; l.onload = l.onerror = ok; document.head.append(l); })]);
export async function show(app, el, dark = false) { await styles(); return showMode(app, el, dark); }
export const signed = v => v > 0 ? `+${v}` : v < 0 ? `\u2212${-v}` : '\u00b10', pct = p => `${Math.round(p * 100)} %`, day = (t, o = { day: 'numeric', month: 'short' }) => new Date(t).toLocaleDateString(locale(), o);
export const badge = (i, size) => h('span', { class: 'rk-badge', html: tierBadge(i ?? 0, size, 'biobuzz') });
export const record = o => `${o.w}-${o.l}${o.t ? '-' + o.t : ''}`, outcome = m => told(m).word, how = m => told(m).tail;
export const station = s => (s.startsWith('red') ? 'Red ' : 'Blue ') + s.at(-1), colour = s => s.slice(0, -1);
export const best = t => { try { return new Intl.ListFormat(locale() || 'en').format(t); } catch { return t.join(' and '); } };

/** Where the driver stands: badge, division, rating and how sure it is. */
export function standCard(S, { size = 92 } = {}) {
  const t = S.tier, [lo, hi] = band(S.me);
  return h('div', { class: 'rk-stand' }, badge(t.placed ? t.index : 0, size), h('div', {}, h('b', { class: 'rk-tier' }, t.placed ? tierText(t) : `Placement ${t.done + 1} of ${t.done + t.left}`),
    t.placed ? h('p', { class: 'rk-num' }, h('strong', {}, String(t.rating)), h('span', {}, `most likely between ${lo} and ${hi}`)) : h('p', { class: 'rk-num' }, h('span', {}, 'After five matches you get a rating and a division.')),
    h('div', { class: 'rk-prog', role: 'img', 'aria-label': t.placed ? t.next ? `${t.next.points} points to ${t.next.name}` : 'Highest division' : `${t.done} of ${t.done + t.left} placement matches played` }, t.placed ? h('i', { style: { width: `${Math.round(100 * t.progress)}%` } }) : [...Array(t.done + t.left)].map((_, i) => h('i', { class: i < t.done ? 'on' : '' }))),
    t.placed && h('small', {}, t.next ? `${t.next.points} points to ${t.next.name}` : 'The highest division')));
}
/** Both sides of a match with their ratings. me = {name, rating | null} */
export function versus(m, me) {
  const mine = colour(m.side), side = a => { const l = a === mine ? [{ side: m.side, me: true }, { ...m.partner }] : m.opps; return h('div', { class: a }, h('span', { class: 'who' }, a === 'red' ? 'Red' : 'Blue'), l.slice().sort((x, y) => x.side < y.side ? -1 : 1).map(r => h('div', { class: 'team' + (r.me ? ' me' : '') }, h('b', {}, r.me ? 'You' : robotName(r.robot)), h('small', {}, r.me ? me.name : [String(r.rating), r.style === 'defense' && 'plays defence'].filter(Boolean).join(', '))))); };
  return h('div', { class: 'versus' }, side('red'), side('blue'));
}
/** 'You are expected to win 46 %', as a sentence and a bar */
export const chanceBar = p => h('div', { class: 'rk-chance' }, h('p', {}, 'You are expected to win ', h('b', {}, pct(p))), h('div', { class: 'rk-bar', 'aria-hidden': 'true' }, h('i', { style: { width: `${(p * 100).toFixed(1)}%` } })));

/** Rating after every match, with the band in which the true rating lies 95 times out of 100. One line in ink; dashed lines are the divisions. */
export function graph(log, { max = 60 } = {}) {
  const L = log.slice(-max), W = 560, H = 190, X0 = 44, X1 = W - 12, Y0 = 12, Y1 = H - 24; if (L.length < 2) return h('p', { class: 'hint' }, 'Your rating appears here as a line once you have played two matches.');
  const pts = [{ r: L[0].before.r, rd: L[0].before.rd }, ...L.map(l => ({ r: l.after.r, rd: l.after.rd, l }))], vals = pts.flatMap(p => [p.r - 1.96 * Math.min(p.rd, 200), p.r + 1.96 * Math.min(p.rd, 200)]), lo = Math.floor((Math.min(...vals) - 10) / 100) * 100, hi = Math.ceil((Math.max(...vals) + 10) / 100) * 100;
  const x = i => X0 + (X1 - X0) * i / (pts.length - 1), y = v => Y1 - (Y1 - Y0) * (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo), f = v => v.toFixed(1), NS = 'http://www.w3.org/2000/svg', el = (n, a, t) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; return e; };
  const s = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'rk-graph', role: 'img', 'aria-label': `Rating over the last ${L.length} matches, from ${Math.round(pts[0].r)} to ${Math.round(pts.at(-1).r)}` });
  const stepY = [100, 200, 500, 1000].find(v => (hi - lo) / v <= 5) || 1000; for (let v = Math.ceil(lo / stepY) * stepY; v <= hi; v += stepY) s.append(el('line', { x1: X0, x2: X1, y1: f(y(v)), y2: f(y(v)), class: 'gr' }), el('text', { x: X0 - 7, y: f(y(v) + 5), class: 'ax', 'text-anchor': 'end' }, v));
  s.append(el('path', { class: 'bd', d: 'M' + pts.map((p, i) => `${f(x(i))} ${f(y(p.r + 1.96 * p.rd))}`).join('L') + 'L' + pts.map((p, i) => `${f(x(i))} ${f(y(p.r - 1.96 * p.rd))}`).reverse().join('L') + 'Z' }), el('path', { class: 'ln', d: 'M' + pts.map((p, i) => `${f(x(i))} ${f(y(p.r))}`).join('L') }));
  const cross = el('line', { y1: Y0, y2: Y1, class: 'cr', visibility: 'hidden' }), dot = el('circle', { r: 5.5, class: 'dt', cx: f(x(pts.length - 1)), cy: f(y(pts.at(-1).r)) }); s.append(cross, dot, el('text', { x: X0, y: H - 5, class: 'ax' }, day(L[0].at || L[0].t)), el('text', { x: X1, y: H - 5, class: 'ax', 'text-anchor': 'end' }, day(L.at(-1).at || L.at(-1).t)));
  const say = h('p', { class: 'rk-read', 'aria-live': 'off' }), tell = i => { const p = pts[i]; say.replaceChildren(...(p.l ? [h('b', {}, `${Math.round(p.r)} (${signed(p.l.d)})`), ` ${p.l.what}`] : [h('b', {}, String(Math.round(p.r))), ' before these matches'])); dot.setAttribute('cx', f(x(i))); dot.setAttribute('cy', f(y(p.r))); cross.setAttribute('x1', f(x(i))); cross.setAttribute('x2', f(x(i))); };
  const at = e => { const r = s.getBoundingClientRect(), T = document.documentElement.classList.contains('turned'), k = T ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width; tell(Math.max(0, Math.min(pts.length - 1, Math.round((k * W - X0) / (X1 - X0) * (pts.length - 1))))); cross.setAttribute('visibility', 'visible'); };
  s.addEventListener('pointermove', at); s.addEventListener('pointerdown', at); s.addEventListener('pointerleave', () => { tell(pts.length - 1); cross.setAttribute('visibility', 'hidden'); }); tell(pts.length - 1);
  return h('figure', { class: 'rk-fig' }, say, s, h('figcaption', { class: 'hint' }, 'The shaded band is where your true rating most likely lies. It gets narrower with every match.'));
}
