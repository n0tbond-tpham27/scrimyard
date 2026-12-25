// The way back, one for everything: Back on a phone or in a browser (button, swipe, mouse), Escape, and the back button of a controller (pad/nav.js).
// step() closes the top sheet, goes from a page to the one before it, pauses a match. On the first page there is nothing to do: there the browser's Back leaves the site.
// For the browser this keeps a few entries of the same address on top of the one the visit began with, as long as there is something to go back from: they catch the press.
// On the first page they go again. Never more than SPARE, so the history does not grow.
import { say, english } from './lang.js';
import { reducedMotion } from './store.js';

/** More than one, because a browser may ignore entries that were added without a touch: the first presses in a row find these. */
export const SPARE = 3;
const text = e => (e.textContent || '').trim().replace(/\s+/g, ' ');
/** Is this control called t? In the language of the page. */
export const called = (e, t) => [text(e), e.getAttribute('aria-label')].some(x => x && (x === say(t) || english(x) === t));
/** What stands for a control on the screen: a switch is drawn by its label. */
export const box = e => e.matches('input[type=checkbox],input[type=radio],input[type=range]') ? e.closest('label') || e : e;
export const shown = e => { const b = box(e); return !e.disabled && (b.checkVisibility ? b.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true }) : !!b.getClientRects().length); };
export const typing = e => e.matches('textarea') || e.matches('input') && !/checkbox|radio|range|button|submit|color/.test(e.type);

export class Back {
  constructor(app) { this.app = app; this.calm = 400; this.last = -1e9; }
  get driving() { return this.app.screen === 'play' && this.app.input.active; }
  /** The part of the page that has the word now: the top sheet, a replay, the match display, or the screen itself. Null while somebody drives. */
  top() {
    let last = null; for (const e of document.getElementById('ui').children) if (e.matches('.veil,.pgreplay') && !e.hidden) last = e; if (last) return last;
    const bar = document.querySelector('.touch.editing .padbar'); if (bar) return bar; const find = document.querySelector('.on-find:not([hidden])'); return find || (this.driving ? null : this.app.el) || null;
  }
  /** The page a visit begins with: the menu, or the lobby of a public server while nothing goes on there. */
  first(T) { return !!T?.matches('.home,.lb') && !T.padBack; }
  /** The button that leads back on this part of the page. */
  button(T) {
    const b = [...T.querySelectorAll('button')].filter(shown), named = (...n) => { for (const t of n) { const x = b.find(e => called(e, t)); if (x) return x; } return null; };
    if (T.matches('.veil')) return named('Close', 'Not now', 'Cancel', 'Decline', 'Done', 'Skip'); if (!T.matches('.screen')) { const x = named('Skip', 'Done', 'Cancel'); if (x) return x; }
    return b.find(e => e.closest('.topbar') && called(e, 'Back')) || (T.matches('.results') ? named('Back', 'Menu', 'Back to the event', 'Back to the room') || b.find(e => e.closest('.bar') && /^(Back|All|Menu)/.test(english(text(e)))) : null) || null;
  }
  /** One step back. by: 'browser', 'key' or 'pad'. False: there is nothing to go back from. */
  step(by) {
    const A = this.app; if (A.glEl) return true; if (A.busy || A.wayOut) { A.wayOut ? A.wayOut() : A.gate?.stop(); return true; } if (A.endEdit) return A.endEdit(), true;
    const T = this.top(); if (!T) return A.screen === 'play' ? (by === 'browser' && this.frail() || A.pause(), true) : false; if (T.stays && by !== 'pad') return true; /* a question with a clock: no press by mistake */ if (T.padBack) return T.padBack(), true; if (A.pad?.nav.hud) return A.leaveHud(), true;
    if (T === A.overlay) { if (by !== 'browser') A.resume(); else this.still(T); return true; }
    if (A.screen === 'results' && T === A.el && performance.now() - A.ended < 700) return true; // meant for the match that ended just now
    if (T === A.el && A.screen === 'play') return A.pause(), true; const b = this.button(T); if (b) return b.click(), true; if (this.first(T)) return false; if (T.matches('.tabbed,.garage')) return A.go('play'), true; if (T.matches('.veil,.pgreplay') || A.session?.online) return true; const leave = A.screen === 'results' && A.session?.cfg?.onLeave; /* results of a mode: its own page */ leave ? leave() : A.go('menu'); return true;
  }

  /** A run that a pause makes worthless (cfg.frail: the leaderboard): a swipe that nobody meant only asks, the next one pauses. */
  frail() {
    const s = this.app.session, t = performance.now(), d = t - (s.askedAt ?? -1e9); if (!s.cfg?.frail?.() || d > 400 && d < 5000) return false; if (d > 400) { s.askedAt = t; s.hud.toast('A run with a pause does not count. Go back once more to pause.', '', 5000); } return true;
  }
  /** Back does not end a pause: the title says so, and the sheet nods. */
  still(T) { const t = T.querySelector('h2'), s = T.querySelector('.sheet'); if (t && called(t, 'Paused')) t.textContent = 'Still paused'; if (!reducedMotion()) s?.animate?.([{ transform: 'none' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(7px)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' }); T.querySelector('.go')?.focus({ preventScroll: true }); }

  // ---- the browser's history --------------------------------------------------------------------------------------------
  /** Is there anything that Back should do inside the game? */
  get open() { const A = this.app; return !!A.up && (!document.getElementById('boot').hidden || !this.first(A.el) || !!this.top()?.matches('.veil,.pgreplay')); }
  /** Once, when the first page is up. win: the window (tests bring their own). */
  listen(win = window) {
    this.win = win; const H = win.history; this.touched = false; this.n = H.state?.sy ?? 0; /* more than 0: this page was loaded again in the middle of something */ this.mark(this.n);
    win.addEventListener('popstate', e => this.popped(e.state?.sy)); win.addEventListener('pageshow', e => { if (e.persisted) { this.n = H.state?.sy ?? 0; this.going = 0; this.sync(); } });
    for (const t of ['pointerup', 'click', 'keyup']) win.addEventListener(t, e => { if (e.isTrusted === false) return; this.touched = true; this.sync(); });
    this.watch(); this.sync();
  }
  /** Pages and sheets come and go in #ui, the loading screen beside it. */
  watch() {
    const see = new MutationObserver(() => this.sync()); see.observe(document.getElementById('ui'), { childList: true }); see.observe(document.getElementById('boot'), { attributes: true, attributeFilter: ['hidden'] });
  }
  mark(n) { try { this.win.history.replaceState({ ...this.win.history.state, sy: n }, ''); } catch { this.off = true; } }
  /** As many entries as this moment needs. Cheap when nothing has changed. */
  sync() {
    if (this.off || this.going) return; const w = this.open ? SPARE : 0, H = this.win.history; if (w === this.n || w && this.n && !this.touched) return; // filled up again with the next touch
    const d = this.last + this.calm - performance.now(); clearTimeout(this.later); if (w < this.n && d > 0) { this.later = setTimeout(() => this.sync(), d); return; } // go() counts from where the browser stands then: a second press on its way would make it one step too many, out of the game
    try { if (w > this.n) while (this.n < w) { H.pushState({ sy: this.n + 1 }, ''); if (H.state?.sy !== this.n + 1) break; /* Chrome leaves out what comes too fast, without a word: do not count it, or going back would leave the site */ this.n++; } else { this.going = setTimeout(() => { this.going = 0; this.n = H.state?.sy ?? 0; }, 1500); H.go(w - this.n); } } catch { this.off = true; setTimeout(() => { this.off = false; this.n = H.state?.sy ?? 0; }, 31000).unref?.(); } // for a while: a frame that allows no history, or Safari's limit of 100 in 30 seconds
  }
  /** n: the entry that the browser stands on now. */
  popped(n) {
    if (n == null) { this.n = 0; this.mark(0); return this.sync(); } // somebody changed the part after the #: a new place to begin
    const was = this.n; this.n = n; if (!this.going) this.last = performance.now(); if (this.going) { clearTimeout(this.going); this.going = 0; } else if (n < was) { this.touched = false; this.step('browser'); } this.sync(); // forward: nothing to do, and sync() goes away again from entries that nobody needs
  }
}
