// Charts of the lab, hand-drawn SVG and bars in the site's colours. Every number a chart shows is also written as text.
import { h } from '../dom.js';
import { view } from '../view.js';
import { signed, r0 } from '../../lab/words.js';
const NS = 'http://www.w3.org/2000/svg';
export function s(tag, a = {}, ...kids) { const e = document.createElementNS(NS, tag); for (const k in a) if (a[k] != null && a[k] !== false) e.setAttribute(k, a[k]); for (const c of kids.flat(3)) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); return e; }
const hex = (x, y, r) => `M${x - r} ${y}L${x - r / 2} ${y - r * .87}H${x + r / 2}L${x + r} ${y}L${x + r / 2} ${y + r * .87}H${x - r / 2}Z`;
/** A bar from 0 to the value, and a line from the lowest to the highest value it may have. lo, hi: ends of the scale, the same for all bars of a list */
export function gainBar(g, lo, hi) {
  const X = v => (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * 100, z = X(0), a = X(g.v), cls = g.lo > 0 ? ' up' : g.hi < 0 ? ' dn' : '';
  return h('span', { class: 'lbbar' + cls, 'aria-hidden': 'true' }, h('i', { class: 'b', style: { left: Math.min(z, a) + '%', width: Math.abs(a - z) + '%' } }), h('i', { class: 'z', style: { left: z + '%' } }), h('i', { class: 'r', style: { left: X(g.lo) + '%', width: X(g.hi) - X(g.lo) + '%' } }));
}
/** Points against one number: the line, its range, and where the robot stands now */
export function curveChart(L, at, { x: fx, W = 640, H = 300, base = 0 } = {}) {
  const x0 = 46, x1 = W - 16, y0 = 14, y1 = H - 34, lo = Math.min(...L.map(q => q.lo)), hi = Math.max(...L.map(q => q.hi)), st = [1, 2, 5, 10, 20, 50].find(t => (hi - lo) / t <= 5) || 100, a = Math.floor(lo / st) * st, b = Math.ceil(hi / st) * st || st;
  const xa = x0 + 11 /* room for the hexagon beside the numbers */, X = v => xa + (x1 - xa) * (v - L[0].x) / (L.at(-1).x - L[0].x), Y = v => y1 - (y1 - y0) * (v - a) / (b - a), ticks = []; for (let t = a; t <= b + 1e-9; t += st) ticks.push(t);
  const line = k => L.map((q, i) => `${i ? 'L' : 'M'}${X(q.x).toFixed(1)} ${Y(q[k]).toFixed(1)}`).join(''), area = line('hi') + [...L].reverse().map(q => `L${X(q.x).toFixed(1)} ${Y(q.lo).toFixed(1)}`).join('') + 'Z', near = L.reduce((p, q) => Math.abs(q.x - at) < Math.abs(p.x - at) ? q : p), xs = L.length < 6 ? L.map(q => q.x) : [0, .25, .5, .75, 1].map(u => L[0].x + u * (L.at(-1).x - L[0].x));
  return s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'lbline', role: 'img', 'aria-label': L.filter((_, i) => i % Math.ceil(L.length / 6) === 0).map(q => `${fx(q.x)}: ${signed(q.v)}`).join(', ') },
    ticks.map(t => s('g', {}, s('line', { x1: x0, x2: x1, y1: Y(t), y2: Y(t), class: t === 0 ? 'zero' : 'grid' }), s('text', { x: x0 - 7, y: Y(t) + 5, 'text-anchor': 'end' }, signed(t)))), xs.map((v, i) => s('text', { x: X(v), y: H - 10, 'text-anchor': i === 0 ? 'start' : i === xs.length - 1 ? 'end' : 'middle' }, fx(v))),
    s('path', { d: area, class: 'band' }), s('path', { d: line('v'), class: 'ln' }), s('path', { d: hex(X(at), Y(near.v), 9), class: 'you' }));
}
/** Bars from 0 with the value at the end */
export function plainBars(rows, dec = 0) { const m = Math.max(...rows.map(r => r[1])) || 1; return h('ul', { class: 'lbplain' }, rows.map(([t, v]) => h('li', {}, h('span', {}, t), h('span', { class: 'tr' }, h('i', { style: { width: v / m * 100 + '%' } })), h('b', {}, dec ? v.toFixed(dec) : v < 1 ? v.toFixed(1) : String(r0(v)))))); }
/** Gains with their ranges, all on one scale */
export function gainRows(rows) { const lo = Math.min(0, ...rows.map(r => r[2])), hi = Math.max(0, ...rows.map(r => r[3])), p = (hi - lo) * .04 || 1; return h('ul', { class: 'lbgain' }, rows.map(([t, v, a, b]) => h('li', { class: /opponents/.test(t) ? 'foe' : null }, h('span', {}, t), gainBar({ v, lo: a, hi: b }, lo - p, hi + p), h('b', {}, signed(v)), h('small', {}, a === 0 && b === 0 ? 'compared with' : `${signed(a)} to ${signed(b)}`)))); }
export function lineChart(x, y, { W = 560, H = 210 } = {}) {
  const x0 = 38, x1 = W - 12, y0 = 10, y1 = H - 28, m = Math.ceil(Math.max(...y) / 20) * 20, X = v => x0 + (x1 - x0) * v / x.at(-1), Y = v => y1 - (y1 - y0) * v / m;
  return s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'lbline', role: 'img', 'aria-label': `${r0(y[3])} points after AUTO, ${r0(y.at(-1))} near the end` }, [0, .5, 1].map(u => s('g', {}, s('line', { x1: x0, x2: x1, y1: Y(u * m), y2: Y(u * m), class: 'grid' }), s('text', { x: x0 - 6, y: Y(u * m) + 5, 'text-anchor': 'end' }, String(u * m)))),
    [[0, 'AUTO'], [38, 'TELEOP']].map(([t, w]) => s('g', {}, s('line', { x1: X(t), x2: X(t), y1: y0, y2: y1, class: 'zero' }), s('text', { x: X(t) + 5, y: H - 8 }, w))), s('path', { d: x.map((v, i) => `${i ? 'L' : 'M'}${X(v).toFixed(1)} ${Y(y[i]).toFixed(1)}`).join(''), class: 'ln' }));
}
export const PARTS = { collect: ['Getting to balls', '#0B7F56'], pick: ['Stopped at a ball', '#C2347B'], drive: ['Driving to launch', '#7A4FD0'], aim: ['Aiming and launching', '#CF6A08'], wait: ['Waiting for a TIP', '#8A5A2B'], flower: ['At FLOWERS', '#1B86A8'], end: ['Going to PARK', '#8C7B63'], other: ['Standing, thinking', '#5B4A3A'] };
/** Seconds of TELEOP as one bar cut into parts */
export function timeBar(T) { const L = Object.keys(PARTS).filter(k => T[k] * 120 >= 1); return [h('div', { class: 'lbtime', role: 'img', 'aria-label': L.map(k => `${PARTS[k][0]} ${Math.round(T[k] * 120)} s`).join(', ') }, L.map(k => h('i', { style: { width: T[k] * 100 + '%', background: PARTS[k][1] } }, T[k] > (view.W < 500 ? .13 : .07) && `${Math.round(T[k] * 120)} s`))), h('ul', { class: 'lbkey' }, L.map(k => h('li', {}, h('i', { style: { background: PARTS[k][1] } }), `${PARTS[k][0]} ${Math.round(T[k] * 120)} s`)))]; }
