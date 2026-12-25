// Menus with a pad: moves a focus ring from control to control by where they are on screen, presses, goes back, switches tabs and scrolls.
// It looks at the page as it is, so new screens work without doing anything: buttons, links, lists, sliders, switches, text fields.
import { h } from '../dom.js';
import { view, rect } from '../view.js';
import { UP, DOWN, LEFT, RIGHT, START } from './layouts.js';
import { glyph, padStyle, menuButtons } from './glyph.js';
import { openList, openKeys, openLink } from './pop.js';

const SEL = 'button,a[href],select,summary,textarea,input:not([type=hidden]):not([type=file]),[role=slider][tabindex]', WAIT = 380, AGAIN = 105, PUSH = .55, REST = .35;
const text = e => (e.textContent || '').trim().replace(/\s+/g, ' '), typing = e => e.matches('textarea') || e.matches('input') && !/checkbox|radio|range|button|submit|color/.test(e.type);
/** What the ring goes around: a switch is drawn by its label. */
const box = e => e.matches('input[type=checkbox],input[type=radio],input[type=range]') ? e.closest('label') || e : e;
const shown = e => { const b = box(e); return !e.disabled && (b.checkVisibility ? b.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true }) : !!b.getClientRects().length); };
const scrolls = (e, y = true) => { const s = getComputedStyle(e); return y ? e.scrollHeight > e.clientHeight + 3 && /auto|scroll/.test(s.overflowY) : e.scrollWidth > e.clientWidth + 3 && /auto|scroll/.test(s.overflowX); };
const scroller = (e, top, flat) => { let any = null; for (let p = e.parentElement; p && p !== top.parentElement; p = p.parentElement) { if (scrolls(p)) return p; if (scrolls(p, false)) { if (flat) return p; any ||= p; } } return any; };
const active = () => navigator.userActivation?.isActive ?? false;

export class Nav {
  constructor(app) {
    this.app = app; this.input = app.input; this.cur = null; this.memo = new Map(); this.mark = null; this.top = null; this.rep = { dir: -1, at: 0 }; this.input.menu = (i, on) => this.press(i, on); this.shown_ = false;
    this.ring = h('div', { class: 'padring', hidden: true }); this.tags = [0, 1, 2, 3].map(() => h('span', { class: 'padtag', hidden: true })); this.lay = h('div', { class: 'padlay', 'aria-hidden': 'true' }, this.ring, this.tags); document.getElementById('ui').append(this.lay);
    const other = d => { if (this.input.device === 'gamepad') this.input.device = d; };
    addEventListener('pointerdown', e => other(e.pointerType === 'touch' ? 'touch' : 'keyboard'), true); addEventListener('keydown', e => e.isTrusted && other('keyboard'), true);
    addEventListener('mousemove', e => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 3 && !this.driving) other('keyboard'); }, true);
    this.input.on('device', d => { if (d !== 'gamepad') this.hide(); }); this.input.on('pad', () => { this.tagKey = ''; });
  }
  get driving() { return this.app.screen === 'play' && this.input.active; }
  /** The part of the page that has the word now: the top sheet, a replay, the match display, or the screen itself. */
  scope() {
    const ui = document.getElementById('ui'); let last = null; for (const e of ui.children) if (e.matches('.veil,.pgreplay') && !e.hidden) last = e; if (last) return last;
    const bar = document.querySelector('.touch.editing .padbar'); if (bar) return bar; const find = document.querySelector('.on-find:not([hidden])'); return find || (this.driving ? null : this.app.el) || null;
  }
  /** Invitations lie over the screen but belong to it. */
  has(e) { return this.top.contains(e) || this.top === this.app.el && !!e.closest('.lb-asks'); }
  list(top = this.top) { return !top ? [] : [...top.querySelectorAll(SEL), ...(top === this.app.el ? document.querySelectorAll('.lb-asks button') : [])].filter(e => shown(e) && (!this.hud || !e.closest('.touch'))); }

  // ---- every frame ------------------------------------------------------------------------------------------------------
  tick(now) {
    this.now = now; if (this.hud && (this.app.screen !== 'play' || this.app.overlay || this.input.active)) this.hud = false; if (this.input.capture) return; if (this.input.device !== 'gamepad' || this.driving || !this.input.pads.cur || this.input.grab || this.app.busy || !document.getElementById('boot')?.hidden) return this.hide();
    const top = this.scope(); if (top !== this.top) this.enter(top); if (!top) return this.hide(); this.show(); this.keep();
    const p = this.input.pads.cur, a = p.ax; // the left stick steps like the d-pad, the right one scrolls
    let dir = -1; for (let i = UP; i <= RIGHT; i++) if (this.input.pads.down(i)) dir = i;
    if (dir < 0) { const m = Math.max(Math.abs(a[0]), Math.abs(a[1])); if (m < REST) this.rested = true; else if (m > PUSH && this.rested) dir = Math.abs(a[0]) > Math.abs(a[1]) ? a[0] < 0 ? LEFT : RIGHT : a[1] < 0 ? UP : DOWN; }
    if (dir !== this.rep.dir) { this.rep.dir = dir; this.rep.at = now + WAIT; if (dir >= 0) this.step(dir); } else if (dir >= 0 && now >= this.rep.at) { this.rep.at = now + (this.cur?.matches?.('input[type=range]') && dir >= LEFT ? 45 : AGAIN); this.step(dir, true); }
    const sx = Math.abs(a[2]) > .25 ? a[2] : 0, sy = Math.abs(a[3]) > .25 ? a[3] : 0, dt = Math.min(.05, (now - (this.then || now)) / 1000); if (sx || sy) this.scroll(sx * Math.abs(sx) * 1500 * dt, sy * Math.abs(sy) * 1500 * dt, sx * dt); this.then = now;
    this.draw();
  }
  hide() { if (!this.shown_) return; this.shown_ = false; this.then = 0; document.documentElement.classList.remove('padnav'); this.ring.hidden = true; for (const t of this.tags) t.hidden = true; if (this.grabbed) this.grabbed = null; }
  show() { if (this.shown_) return; this.shown_ = true; document.documentElement.classList.add('padnav'); if (this.cur) this.focus(this.cur, false); }

  // ---- where the focus is -----------------------------------------------------------------------------------------------
  key(top = this.top) { return !top ? '' : (top === this.app.el ? this.app.screen + (this.hud ? '+hud' : '') : 'over') + ':' + (top.querySelector('[role=dialog]')?.getAttribute('aria-label') || text(top.querySelector('h2,h1') || top).slice(0, 40)); }
  sign(e) { const row = e.closest('.bind,.field,.row,.trow'); return { tag: e.tagName, t: e.getAttribute('aria-label') || text(e).slice(0, 60) || e.placeholder || '', at: e.closest('.tabs,.on-nav,.lg-nav') ? 1 : 0, d: e.dataset?.id || e.dataset?.v || e.id || '', row: row && row !== e ? text(row.querySelector('.lab,span,b') || row).slice(0, 40) : '' }; }
  find(s, l = this.list()) { return l.find(e => { const x = this.sign(e); return x.at === s.at && x.tag === s.tag && x.d === s.d && x.row === s.row && (s.d || x.t === s.t); }) || l.find(e => { const x = this.sign(e); return x.at === s.at && x.tag === s.tag && x.t === s.t && x.d === s.d; }); }
  enter(top) {
    this.top = top; this.grabbed = null; this.rested = false; this.rep.dir = -2; this.cur = this.mark = null; if (!top) return; const l = this.list(), m = this.memo.get(this.key());
    this.set((m && this.find(m, l)) || this.first(l), false);
  }
  first(l) {
    const T = this.top, now = document.activeElement, q = s => l.find(e => e.matches(s)); if (T.matches('.veil') && l.includes(now) && !typing(now) && !T.querySelector('.tabbed1')) return now;
    return q('.tabbed1>.field:first-child [aria-checked=true]') || q('.wall [aria-pressed=true]') || q('.home .deck .go,.pgmain .go,.small .go,.rank .foot .go') || q('.tabbed .rows .row') || q('.veil .body :is(button,select,input)') || l.find(e => !e.closest('.topbar,.tabs,.on-nav')) || l[0] || null;
  }
  /** Screens redraw themselves after a choice: find the same control again, or the one that took its place. */
  keep() {
    const e = this.cur; if (e && e.isConnected && this.has(e) && shown(e)) { const a = document.activeElement; if (a !== e && a !== document.body && this.asked !== a && this.top.contains(a) && a.matches?.(SEL) && !typing(a) && !typing(e)) { this.asked = a; this.set(a, false); } return; }
    const l = this.list(); if (!l.length) { this.cur = null; return; } let n = this.mark && this.find(this.mark, l); if (!n && this.at) { let best = 1e9; for (const x of l) { const r = rect(box(x)), d = Math.hypot(r.x + r.width / 2 - this.at[0], r.y + r.height / 2 - this.at[1]); if (d < best) { best = d; n = x; } } } this.set(n || this.first(l), false);
  }
  set(e, move = true) { this.cur = e; if (!e) return; this.mark = this.sign(e); this.memo.set(this.key(), this.mark); this.grabbed = null; if (this.shown_) this.focus(e, move); this.note(e); }
  note(e) { const r = rect(box(e)); this.at = [r.x + r.width / 2, r.y + r.height / 2]; }
  /** The real focus follows, for screen readers and for a hand on the keyboard. Not into text fields: a phone would open its keyboard. */
  focus(e, move) { this.asked = e; if (typing(e)) document.activeElement?.blur?.(); else e.focus?.({ preventScroll: true }); this.into(e, move); }
  into(e) {
    const b = box(e); for (let p = b.parentElement; p && p !== this.top.parentElement; p = p.parentElement) { const v = scrolls(p), w = scrolls(p, false); if (!v && !w) continue; const r = rect(b), q = rect(p), m = 14;
      if (v) { if (r.height + 2 * m > q.height) p.scrollTop += r.y - q.y - m; else if (r.y < q.y + m) p.scrollTop += r.y - q.y - m; else if (r.y + r.height > q.y + q.height - m) p.scrollTop += r.y + r.height - q.y - q.height + m; }
      if (w) { if (r.x < q.x + m) p.scrollLeft += r.x - q.x - m; else if (r.x + r.width > q.x + q.width - m) p.scrollLeft += r.x + r.width - q.x - q.width + m; } }
  }
  /** The part of a control that is not scrolled away, or null. */
  seen(e) { const r = rect(box(e)); let l = r.x, t = r.y, R = l + r.width, b = t + r.height; for (let p = box(e).parentElement; p && p !== document.body; p = p.parentElement) { if (getComputedStyle(p).overflow === 'visible') continue; const q = rect(p); l = Math.max(l, q.x); t = Math.max(t, q.y); R = Math.min(R, q.x + q.width); b = Math.min(b, q.y + q.height); } return R - l > Math.min(12, r.width / 3) && b - t > Math.min(12, r.height / 3) ? r : null; }

  // ---- moving -----------------------------------------------------------------------------------------------------------
  step(dir, again = false) {
    if (!this.shown_) { this.show(); return; } const e = this.cur; if (this.grabbed) { this.arrow(this.grabbed, dir); return; }
    if (!e) { if (dir === DOWN || dir === UP) this.scroll(0, dir === DOWN ? 90 : -90); return; }
    if (e.matches('input[type=range]') && dir >= LEFT) { this.slide(e, dir === RIGHT ? 1 : -1); return; }
    const n = this.next(e, dir, again); if (n) this.set(n); else if (dir === DOWN || dir === UP) this.scroll(0, dir === DOWN ? 90 : -90);
  }
  next(e, dir, again) {
    const flat = dir >= LEFT, sign = dir === UP || dir === LEFT ? -1 : 1, sc = scroller(box(e), this.top, flat), c = this.seen(e) || rect(box(e)), here = !!this.seen(e); let best = null, low = 1e9;
    const at = r => flat ? [r.x, r.x + r.width, r.y, r.y + r.height] : [r.y, r.y + r.height, r.x, r.x + r.width], [a0, a1, o0, o1] = at(c), nearest = (l, look) => {
      for (const x of l) { if (x === e || box(x) === box(e)) continue; const r = look ? this.seen(x) : rect(box(x)); if (!r) continue; const [b0, b1, p0, p1] = at(r), gap = sign > 0 ? b0 - a1 : a0 - b1, mid = sign * ((b0 + b1) / 2 - (a0 + a1) / 2); if (mid < 3 || gap < -.5 * Math.min(a1 - a0, b1 - b0)) continue;
        const off = Math.max(0, p0 - o1, o0 - p1), skew = Math.abs((p0 + p1) / 2 - (o0 + o1) / 2); if (flat && off > 0 && look !== 'far' && off > Math.max(0, gap) * 1.5 + 30) continue; const cost = Math.max(0, gap) + 2.6 * off + .22 * skew; if (cost < low) { low = cost; best = x; } } return best; };
    const all = this.list(); if (!here) { // the ring was scrolled away: go on from what can be seen, never backwards
      const vis = all.filter(x => this.seen(x)), mid = r => r.y + r.height / 2, y0 = mid(rect(box(e))), way = vis.filter(x => flat || sign * (mid(rect(box(x))) - y0) > 3), pick = l => l.sort((p, q) => sign * (mid(rect(box(p))) - mid(rect(box(q)))))[0], inn = way.filter(x => sc?.contains(x)); if (inn.length) return pick(inn); if (!flat && sc && this.rest(sc, dir)) return null; if (way.length) return pick(way); }
    const same = sc ? all.filter(x => sc.contains(x)) : [], away = all.filter(x => !sc || !sc.contains(x));
    if (sc && !flat) return nearest(same) || (again && scrolls(sc) ? null : this.rest(sc, dir) ? null : nearest(away, true));
    if (sc && flat) { nearest(same); const inside = best; best = null; const w = low; low = 1e9; nearest(away, true); return inside && (!best || w <= low) ? inside : best; }
    return nearest(all, true);
  }
  /** More to read below the last control: scroll on before leaving the list. */
  rest(sc, dir) { return dir === DOWN ? sc.scrollTop + sc.clientHeight < sc.scrollHeight - 6 : sc.scrollTop > 6; }
  scroll(dx, dy, turn = 0) {
    const T = this.top, fit = (p, x) => scrolls(p, !x); let y = null, x = null; for (let p = this.cur; p && p !== T.parentElement; p = p.parentElement) { if (!y && fit(p)) y = p; if (!x && fit(p, true)) x = p; }
    if (!y && dy) { let big = 0; for (const p of [T, ...T.querySelectorAll('.scroll,.body,.pane,.lg-doc,[class*=log]')]) if (fit(p)) { const r = rect(p), s = r.width * r.height; if (s > big) { big = s; y = p; } } }
    if (dy && y) { this.fy = (this.fy || 0) + dy; const n = Math.trunc(this.fy); this.fy -= n; y.scrollTop += n; } if (dx && x) x.scrollLeft += dx; else if (turn && this.app.stage && !this.app.session && this.app.el?.querySelector('[data-stage]') && T === this.app.el) this.app.stage.drag(turn * 420, 0); else if (turn && this.app.session && T === this.app.el) this.app.session.rig.dragOrbit(turn * 420, 0);
  }
  slide(e, d) { const s = +e.step || 1, v = Math.max(+e.min, Math.min(+e.max, +(+e.value + d * s).toFixed(6))); if (v === +e.value) return; e.value = String(v); for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); }
  arrow(e, dir) { e.dispatchEvent(new KeyboardEvent('keydown', { key: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'][dir - UP], bubbles: true, cancelable: true })); }

  // ---- buttons ----------------------------------------------------------------------------------------------------------
  press(i, on) {
    if (on && this.app.wayOut && i === menuButtons(this.input)[1]) return this.app.wayOut(); // the loading screen takes long
    if (!on || this.app.busy || !this.top && !this.scope()) return; const [yes, no] = menuButtons(this.input); if (this.scope() !== this.top) this.enter(this.scope());
    if (i === yes) { if (!this.shown_ || !this.cur) { this.show(); return; } this.go(this.cur); } else if (i === no) this.back(); else if (i === 4 || i === 5) this.tab(i === 5 ? 1 : -1); else if (i === 6 || i === 7) this.page(i === 7 ? 1 : -1); else if (i === START) this.start(); else if (this.top.padKey) this.top.padKey(i);
  }
  go(e) {
    if (!e.isConnected || e.disabled) return; if (this.grabbed) { this.grabbed = null; return; }
    if (e.matches('select')) return openList(e, this); if (typing(e)) { if (!e.readOnly) openKeys(e, this); return; } if (e.matches('input[type=range]')) return; if (e.getAttribute('role') === 'slider') { this.grabbed = e; return; }
    if (e.matches('a[href]') && e.target === '_blank' && !active()) return openLink(e, this); // some browsers open new pages only for a click or a key
    if ((e.matches('.fullbtn') || text(e) === 'Full screen') && !active()) return this.app.notice('This browser fills the screen only after a tap, a click or a key.');
    if (this.hud && !e.closest('.on-over')) this.app.leaveHud(); const files = document.querySelectorAll('input[type=file]').length; e.click(); if (document.querySelectorAll('input[type=file]').length > files) this.app.notice('Choosing a file needs a mouse, a finger or the keyboard.');
  }
  /** The way back of the screen that is up. */
  backButton(T = this.top) {
    const b = [...T.querySelectorAll('button')].filter(shown), named = (...n) => { for (const t of n) { const x = b.find(e => text(e) === t || e.getAttribute('aria-label') === t); if (x) return x; } return null; };
    if (T.matches('.veil')) return named('Close', 'Not now', 'Cancel', 'Decline', 'Done', 'Skip') || null; return named('Skip', 'Done', 'Cancel') && !T.matches('.screen') ? named('Skip', 'Done', 'Cancel') : b.find(e => e.closest('.topbar') && (text(e) === 'Back' || e.getAttribute('aria-label') === 'Back')) || (T.matches('.results') ? named('Back', 'Menu', 'Back to the event', 'Back to the room') || b.find(e => e.closest('.bar') && /^(Back|All|Menu)/.test(text(e))) : null);
  }
  back() {
    const T = this.top, A = this.app; if (this.grabbed) { this.grabbed = null; return; } if (!this.shown_) this.show(); if (T.padBack) return T.padBack(); if (this.hud) return A.leaveHud(); if (T === A.overlay) return A.resume();
    const b = this.backButton(); if (b) return b.click(); if (T.matches('.tabbed,.garage')) A.go('play');
  }
  start() { const T = this.top, A = this.app; if (this.hud) return A.leaveHud(); if (T === A.overlay) return A.resume(); if (T.padStart) return T.padStart(); if (T.matches('.pgreplay')) return this.back(); if (T.matches('.home')) { this.show(); T.querySelector('.deck .go')?.click(); } }
  /** The row that the bumpers walk through: the main tabs, or the first choice called Show. */
  tabs(T = this.top) { if (!T) return null; const s = [...T.querySelectorAll('.tabbed1>.field:first-child .seg')][0]; if (s) return s; if (!T.matches('.veil')) { const n = [...T.querySelectorAll('.tabs,.on-nav,.lg-nav,.lb-nav')].find(shown); if (n) return n; } for (const g of T.querySelectorAll('.seg')) if (shown(g) && /^Show$/.test(text(g.previousElementSibling || g))) return g; return null; }
  tab(d) { const g = this.tabs(); if (!g) return; const b = [...g.querySelectorAll('button')].filter(shown), i = b.findIndex(x => x.getAttribute('aria-current') && x.getAttribute('aria-current') !== 'false' || x.getAttribute('aria-checked') === 'true' || x.getAttribute('aria-selected') === 'true'), n = b[(i + d + b.length) % b.length]; if (!n) return; this.show(); const inside = g.matches('.seg'); if (inside) this.set(n, false); n.click(); }
  page(d) { const T = this.top; let y = null; for (let p = this.cur; p && p !== T.parentElement; p = p.parentElement) if (scrolls(p)) { y = p; break; } this.scroll(0, d * (y ? y.clientHeight * .8 : 260)); }

  // ---- drawing ----------------------------------------------------------------------------------------------------------
  draw() {
    if (!this.shown_) return this.lay.parentElement && (this.ring.hidden = true); const e = this.cur, r = e && this.seen(e), R = this.ring; if (this.lay.nextSibling) this.lay.parentElement.append(this.lay);
    R.hidden = !r; if (r) { this.note(e); const g = 5, k = `${(r.x - g).toFixed(1)},${(r.y - g).toFixed(1)},${(r.width + 2 * g).toFixed(1)},${(r.height + 2 * g).toFixed(1)}`; if (k !== this.rk) { this.rk = k; const [x, y, w, H] = k.split(','); R.style.transform = `translate(${x}px,${y}px)`; R.style.width = w + 'px'; R.style.height = H + 'px'; } R.classList.toggle('hold', !!this.grabbed); }
    const [brand] = padStyle(this.input), [yes, no] = menuButtons(this.input), key = brand + yes; if (key !== this.tagKey) { this.tagKey = key; [yes, Math.max(0, no), 4, 5].forEach((b, i) => this.tags[i].replaceChildren(glyph(b, this.input))); }
    const range = e?.matches('input[type=range],[role=slider]'); this.pin(0, r && !range ? r : null, 1, 0); const b = this.backButton(); this.pin(1, b && b !== e ? this.seen(b) : null, 0, 0); const g = this.input.pads.cur.have[5] && this.tabs(), v = g && g.closest('.wall') !== g ? this.seen(g) : null, l = v && [...g.querySelectorAll('button')].filter(shown); this.pin(2, l?.length > 1 ? this.seen(l[0]) : null, 0, 0); this.pin(3, l?.length > 1 ? this.seen(l.at(-1)) : null, 1, 0);
  }
  /** A small button picture on a corner of a control. fx: 0 left, 1 right. */
  pin(i, r, fx, fy) { const t = this.tags[i]; if (t.hidden !== !r) t.hidden = !r; if (!r) return; const x = Math.max(2, Math.min(view.W - 30, r.x + fx * r.width - 14)), y = Math.max(2, Math.min(view.H - 30, r.y + fy * r.height - 14)), k = x.toFixed(0) + ',' + y.toFixed(0); if (t._k !== k) { t._k = k; t.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px)`; } }
}
