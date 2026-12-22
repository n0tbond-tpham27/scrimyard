// "Press each button once": teaches the game a pad that it does not know, and just as well a flight stick, a wheel or an arcade stick. Saved by the pad's own id.
import { h, btn } from '../dom.js';
import { prefs, save } from '../store.js';
import { N, UP } from './layouts.js';

const LX = N, LY = N + 1, RX = N + 2, RY = N + 3;
/** [control, side of a stick, words, hint] in the order that matters most, so that stopping early still leaves something to drive with. */
const ASK = [[0, 0, 'the bottom face button', 'A or Cross on most pads. On a stick or a wheel, any button that means yes.'], [1, 0, 'the right face button', 'B or Circle. Any button that means back.'], [2, 0, 'the left face button', 'X or Square'], [3, 0, 'the top face button', 'Y or Triangle'],
  [LX, 1, 'the left stick to the right', 'Or the lever, or the wheel'], [LY, 1, 'the left stick towards you', 'Or the lever, or the brake'], [7, 0, 'the right trigger', 'All the way'], [6, 0, 'the left trigger', 'All the way'], [5, 0, 'the right bumper', 'The upper button at the front'], [4, 0, 'the left bumper'], [9, 0, 'the small button on the right', 'Start, Menu, Options or Plus'], [8, 0, 'the small button on the left', 'Back, View, Create or Minus'],
  [RX, 1, 'the right stick to the right', 'Or twist the flight stick'], [RY, 1, 'the right stick towards you'], [12, 0, 'the d-pad up'], [13, 0, 'the d-pad down'], [14, 0, 'the d-pad left'], [15, 0, 'the d-pad right'], [10, 0, 'the left stick, straight down like a button'], [11, 0, 'the right stick, straight down like a button']];
const BACKW = { [LX]: ['the left stick to the left', 'Or the lever, or the wheel'], [LY]: ['the left stick away from you', 'Or the lever, or the accelerator'], [RX]: ['the right stick to the left', 'Or twist the flight stick'], [RY]: ['the right stick away from you'] };
const HATV = { u: -1, d: 1 / 7, l: 5 / 7, r: -3 / 7 }, HOLD = 2000;

/** Finds what changed between the pad at rest and now: 'b3', 't4', '+a2' and so on, or null. Pure, for the tests. want: which control was asked for. */
export function spot(rest, gp, want) {
  for (let i = 0; i < gp.buttons.length; i++) if ((gp.buttons[i].pressed || gp.buttons[i].value > .6) && !rest.b[i]) return 'b' + i; let k = -1, d = .55; for (let i = 0; i < gp.axes.length; i++) { const x = Math.abs(gp.axes[i] - rest.a[i]); if (x > d) { d = x; k = i; } } if (k < 0) return null; const v = gp.axes[k], r = rest.a[k];
  if (k === 9 || Math.abs(r) > 1.05) { for (const c in HATV) if (Math.abs(v - HATV[c]) < .08) return `h${k}${c}`; return null; } if (r < -.6) return 't' + k; if (r > .6) return 'u' + k; return want >= N ? (v > r ? 'a' : '~a') + k : (v > r ? '+a' : '-a') + k;
}
export const atRest = gp => ({ b: gp.buttons.map(b => b.pressed || b.value > .5), a: gp.axes.map(v => v) });
/** Everything let go again? A trigger on an axis says 0 until it first moves and -1 afterwards, which counts as let go. */
export const calm = (rest, gp) => gp.buttons.every((b, i) => !(b.pressed || b.value > .5) || rest.b[i]) && gp.axes.every((v, i) => Math.abs(v - rest.a[i]) < .3 || rest.a[i] === 0 && v < -.95 || Math.abs(rest.a[i]) > 1.05 && Math.abs(v) > 1.05);

/** The questions without the page: feed it the pad every 50 ms. Returns the text to show, or done / stopped. Tested in pad.test.mjs. */
export class Quiz {
  constructor() { this.src = Array(N + 4).fill('-'); this.steps = ASK.map(a => a.slice()); this.i = 0; this.rest = null; this.wait = true; this.held = 0; this.first = null; this.over = null; this.note = ''; }
  get now() { return this.steps[this.i]; }
  /** Enough to play with: a yes button and three more, or a yes button and a way to steer. */
  get enough() { const b = this.src.slice(0, N).filter(s => s !== '-').length; return this.src[0] !== '-' && (b >= 4 || this.src[LX] !== '-'); }
  skip() { if (this.i === 0) return; this.take('-'); }
  take(s) {
    const [k, side] = this.now, S = this.src; this.note = ''; if (side === 1) { S[k] = s; if (s !== '-' && !/^~?a/.test(s)) { this.steps.splice(this.i + 1, 0, [k, -1, ...BACKW[k]]); } } else if (side === -1) S[k] = S[k] === '-' ? '-' : `${s}|${S[k]}`; else S[k] = s; if (this.i === 0) this.first = s; this.i++; this.wait = true; if (this.i >= this.steps.length) this.over = 'done';
  }
  feed(gp, ms = 50) {
    if (this.over) return this.over; const any = gp.buttons.some(b => b.pressed); if (any && (this.wait || !this.rest)) { this.held += ms; if (this.held > HOLD) return this.over = this.enough ? 'done' : 'stopped'; } else this.held = 0;
    if (!this.rest) { if (!any) { this.rest = atRest(gp); this.wait = false; } return null; }
    if (this.wait) { if (!calm(this.rest, gp)) return null; this.rest = atRest(gp); this.src.forEach((s, k) => { if (/^\+a/.test(s) && k < N && this.rest.a[+s.slice(2)] < -.9) this.src[k] = 't' + s.slice(2); }); this.wait = false; return null; }
    const s = spot(this.rest, gp, this.now[0]); if (!s) return null; if (this.i > 0 && s === this.first) { this.take('-'); return null; }
    if (this.src.some(x => x.split('|').includes(s))) { this.note = 'That one is taken. Try the one asked for.'; this.wait = true; return null; } this.take(s); return this.over;
  }
}

export function openSetup(app, { fresh = false, done } = {}) {
  const I = app.input, p = I.pads.cur; if (!p) return app.notice('Connect a controller and press any button on it first.'); if (document.querySelector('.padsetup')) return;
  const Q = new Quiz(), big = h('p', { class: 'ask', role: 'status' }), small = h('p', { class: 'hint' }), bar = h('div', { class: 'meter' }, h('i')), skip = btn('Skip this one', () => { Q.skip(); show(); }, { cls: 'flat' }), end = btn('Finish', () => close(true), { cls: 'go' }); let timer = 0, over = false;
  const v = h('div', { class: 'veil padsetup' }, h('div', { class: 'sheet small one', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Set up buttons' }, h('header', {}, h('h2', {}, fresh ? 'New controller' : 'Set up buttons')), h('div', { class: 'body' }, big, small, bar), h('footer', {}, btn(fresh ? 'Not now' : 'Cancel', () => close(false), { cls: 'flat' }), skip, end)));
  const show = () => { const [k, side, t, x] = Q.now || []; skip.disabled = Q.i === 0; end.hidden = !Q.enough; if (!t) return; big.textContent = `${k >= N ? 'Push' : 'Press'} ${t}`; small.textContent = Q.note || [x && x.replace(/\.?$/, '.'), Q.i ? `Not there? Press the first button again. Hold it for two seconds to ${Q.enough ? 'finish' : 'stop'}.` : fresh ? 'The game does not know this controller yet. This takes half a minute.' : ''].filter(Boolean).join(' '); bar.firstChild.style.width = Q.i / Q.steps.length * 100 + '%'; };
  const close = ok => {
    if (over) return; over = true; clearInterval(timer); removeEventListener('keydown', key, true); if (ok) prefs.pad.maps[p.id] = { src: Q.src }; else if (fresh) prefs.pad.maps[p.id] = { left: true }; save(); I.pads.reload(); I.fire('pad', I.pads.cur); I.pads.guard(); I.grab = null; v.remove(); app.notice(ok ? 'Buttons saved for this controller.' : 'Buttons left as they were. Settings, Controller sets them up later.'); done?.(ok);
  };
  const key = e => { if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(false); } }; addEventListener('keydown', key, true); I.grab = () => {}; // the pad's buttons mean nothing else until this is over
  document.getElementById('ui').append(v); show();
  timer = setInterval(() => { const gp = I.pads.snapshot()[p.index]; if (!v.isConnected || !gp || gp.connected === false) return close(false); const r = Q.feed(gp); if (r) return close(r === 'done'); show(); }, 50); return v;
}
