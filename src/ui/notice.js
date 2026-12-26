// Short messages over the menus (app.notice). They stand at the bottom, but not on a button: they go up to the first place where they cover nothing that somebody may want to press or read.
// Up to three at a time, the newest at the bottom. A message that stands somewhere stays there; only another page makes it look for a new place.
import { h } from './dom.js';
import { view, rect } from './view.js';

const LOW = 24, GAP = 8, AIR = 6, STEP = 4, MOST = 3;
/** How bad it would be to put a box of w x h there: 0 in the middle at the bottom with nothing under it. x: its middle, up: from the bottom edge. boxes: { x, y, width, height, k }, k = how bad it is to cover it. */
export function harm({ w, h, W, H, boxes, low = LOW }, x, up) {
  if (x - w / 2 < 0 || x + w / 2 > W || up + h > H) return 99; const x0 = x - w / 2 - AIR, x1 = x + w / 2 + AIR, y1 = H - up + AIR, y0 = y1 - h - 2 * AIR; let c = Math.abs(x - W / 2) / W * 1.2 + (up - low) / H * .6;
  for (const b of boxes) { const o = Math.min(y1, b.y + b.height) - Math.max(y0, b.y); if (o > 0 && b.x < x1 && b.x + b.width > x0) c += b.k * (.4 + .6 * Math.min(1, o / Math.min(h, b.height))); } return c;
}
/** The place that does least harm: { x, up }. */
export function spot(o) {
  const { w, h, W, H, low = LOW } = o, half = w / 2 + 8, most = Math.max(low, H - h - 8); let best = { x: W / 2, up: low }, least = harm(o, best.x, low);
  for (let k = 0; k <= 30 && k / 60 * 1.2 < least; k++) for (const x of k ? [W / 2 - k * W / 60, W / 2 + k * W / 60] : [W / 2]) { if (k && (x < half || x > W - half)) continue; for (let up = low; up <= most; up += STEP) { const c = harm(o, x, up); if (c < least - 1e-6) { least = c; best = { x, up }; } } }
  return best;
}
/** What is on this part of the page. Buttons that lead on count most, then all others, then text. */
function things(T) {
  const out = []; if (!T) return out; for (const e of T.querySelectorAll('button,a[href],select,input,textarea,summary,h1,h2,h3,p,li,td,dt,dd')) {
    if (!e.getClientRects().length || e.closest('.notice')) continue; let r = rect(e); const s = e.closest('.scroll'); if (s && s !== e) { const q = rect(s), y = Math.max(r.y, q.y), b = Math.min(r.y + r.height, q.y + q.height); if (b - y < 6) continue; r = { x: r.x, width: r.width, y, height: b - y }; }
    const press = e.matches('button,a,select,input,textarea,summary'); out.push({ ...r, k: !press ? 1 : e.matches('.go') || e.closest('.foot,footer,.bar,.tabs,.topbar,.deck') ? 12 : 4 });
  }
  return out;
}
export class Notices {
  /** top(): the part of the page that has the word now (ui/back.js) */
  constructor(ui, top) { this.ui = ui; this.top = top; this.at = { x: view.W / 2, up: LOW }; }
  get list() { return [...this.ui.querySelectorAll(':scope>.notice.said')]; }
  /** ms: stay at least so long */
  say(t, ms = 4000) {
    const e = h('p', { class: 'notice said', role: 'status' }, t); for (const x of this.list) if (x.textContent === e.textContent) x.remove(); // said again: one is enough
    const alone = !this.list.length; this.ui.append(e); for (const x of this.list.slice(0, -MOST)) x.remove(); this.place(alone); setTimeout(() => e.remove(), Math.max(ms, 55 * t.length)); return e;
  }
  /** look: find a place anew. Otherwise the newest takes the place that is there and the older ones move up, unless that does real harm. */
  place(look = true) {
    const l = this.list; if (!l.length) return; const boxes = things(this.top()), low = LOW + (parseFloat(getComputedStyle(this.ui).getPropertyValue('--sab')) || 0);
    const size = most => { for (const e of l) { e.style.left = ''; e.style.maxWidth = most; } return { w: Math.max(...l.map(e => e.offsetWidth)), h: l.reduce((s, e) => s + e.offsetHeight + GAP, -GAP), W: view.W, H: view.H, boxes, low }; }; // measured in the middle of the screen
    let o = size(''), to = spot(o); if (harm(o, to.x, to.up) > 3) { const n = size('250px'), t = spot(n); if (harm(n, t.x, t.up) < harm(o, to.x, to.up) - 1) { o = n; to = t; } else size(''); } // a narrow one may fit beside things
    if (look || harm(o, this.at.x, this.at.up) > harm(o, to.x, to.up) + 1.5) this.at = to; let up = this.at.up; for (const e of l.reverse()) { e.style.left = this.at.x + 'px'; e.style.bottom = up + 'px'; up += e.offsetHeight + GAP; }
  }
}
