// How good a picture this device can draw in time. Pure rules, no page needed: main.js feeds it the time between pictures and does what it says. Tested in test/quality.test.mjs.
/** Points of the picture for each point of the page. 0 to 2: the whole picture. 3 and 4: the plain one (render/plain.js), so cheap for the graphics card that it is sharp again on level 3. */
export const SHARP = [2, 1.5, 1.25, 1.25, .8], PLAIN = 3, LAST = 4;
/** What a picture costs the card compared with a point-for-point whole picture. The plain one: measured in software and by counting, docs/PERFORMANCE.md; careful numbers, since corners cost the same at any sharpness. */
const cost = (l, dpr) => { const r = Math.min(dpr, SHARP[l]); return l < PLAIN ? .35 + r * r : .2 + r * r * .15; };
const WINDOW = 1000, SETTLE = 350, AGE = 14 * 864e5, BEGIN = 1500;      // ms that are looked at together; ms after a change that do not count; after two weeks a level that was too much gets another chance; ms at the start of a match that do not count (everything is new, and nobody drives yet)
/** ms of good pictures before the next try of a level that was too much n times. Never "no more": one bad moment on a good device (a call, a hot day, a cold start) looks the same as a weak one. */
const calm = n => n < 2 ? 45e3 : 6e5 * Math.min(4, 2 ** (n - 2));
const near = (a, b) => Math.abs(a - b) < 2.5;

export class Quality {
  /** start: level of the settings; saved: what note() gave at the last visit, or null. */
  constructor({ start = 0, mobile = false, dpr = 1, saved = null, now = 0 } = {}) {
    Object.assign(this, { start, mobile, dpr, ql: start, steady: false, tries: 0, held: false, slow: [0, 0, 0, 0, 0], known: false, /* when it was last too slow; null: just now */ at: null }); this.clear(); this.good = 0;
    if (saved && saved.of === start && Math.abs(saved.dpr - dpr) < .3) { this.known = true; this.ql = Math.max(start, saved.ql); this.steady = mobile && saved.steady; const old = now - saved.at > AGE; this.tries = old ? Math.min(saved.tries, 1) : saved.tries; this.slow = saved.slow.map(n => old ? Math.min(n, 1) : n); this.at = saved.at; this.good = saved.good === true ? 1e9 /* until 24 December 2026 */ : +saved.good || 0; }
  }
  /** To keep for the next visit; null while nothing has been learned. */
  note(now) { return this.known ? { of: this.start, dpr: this.dpr, ql: this.held ? this.start : this.ql, steady: this.steady && !this.held, tries: this.tries, slow: [...this.slow], good: Math.round(this.good), at: this.at ??= now } : null; }
  clear() { this.sum = this.n = this.max = this.cpu = 0; this.wait = SETTLE; this.bad = 0; }
  /** For something that must not teach it anything: two or more pictures at a time, a replay. */
  copy() { const q = Object.assign(new Quality(), this, { slow: [...this.slow] }); q.before = null; q.clear(); return q; }
  /** Something else was on the screen for a moment (a pause, a new size of the picture): begin to count afresh. */
  pass() { this.sum = this.n = this.max = this.cpu = 0; this.wait = Math.max(this.wait, SETTLE * 2); }
  /** Pictures a second worth asking for, 0 = no limit of ours. */
  get cap() { return this.steady ? 30 : 0; }
  to(ql) { if (ql !== this.ql) this.good = 0; this.ql = ql; this.known = true; this.at = null; this.clear(); return true; }
  /** A match begins: the only moment when it goes up again, one step and to the full rate together, after enough time without trouble. True: look behind the loading screen whether it is enough (probe). */
  begin() {
    const l = this.ql > this.start ? this.up() : this.ql, v = !this.held && (l < this.ql || this.steady) && this.good >= calm(Math.max(l < this.ql ? this.slow[l] : 0, this.steady ? this.tries : 0));
    if (v) { this.ql = l; this.steady = false; this.good = 0; } this.before = null; this.clear(); this.wait = BEGIN; return v;
  }
  /** The next better level that looks different on this screen. */
  up() { let l = this.ql - 1; while (l > this.start && l < PLAIN && Math.min(this.dpr, SHARP[l]) === Math.min(this.dpr, SHARP[l - 1])) l--; return Math.max(this.start, l); }
  /** The next level that takes the picture from `ms` to `goal` ms; the plain one when no other is enough. */
  down(ms, goal, exact = false) { const c = cost(this.ql, this.dpr), k = Math.round(ms / goal); if (!exact && k > 1 && near(ms, k * goal)) ms = (k - .5) * goal; /* a picture waits for the screen: 33 ms can be anything from 17 on */ for (let l = this.ql + 1; l < PLAIN; l++) if (cost(l, this.dpr) / c * ms <= goal * 1.15) return l; return Math.max(PLAIN, Math.min(LAST, this.ql + 1)); }
  /** One picture. ms: since the one before; work: ms of our own script in it (physics, display), without the drawing; limit: pictures a second that are asked for. True when something changed. */
  feed(ms, work, limit = 60) {
    if (this.held || ms > 1000) return false; if (this.wait > 0) { this.wait -= ms; return false; }
    this.sum += ms; this.n++; this.cpu += work; if (ms > this.max) this.max = ms; if (this.sum < WINDOW || this.n < 6) return false;
    const goal = Math.max(1000 / 60, 1000 / (limit || 60)), avg = (this.sum - this.max) / (this.n - 1), w = this.cpu / this.n, span = this.sum; /* one slow picture alone does not count */ this.sum = this.n = this.max = this.cpu = 0; this.avg = avg;
    if (avg <= Math.max(20, goal + 4)) { this.good += span; this.bad = 0; if (!this.steady && this.good > 9e4) { this.tries = 0; for (let l = this.ql; l < LAST; l++) this.slow[l] = 0; } /* it can do this, whatever was before */ return false; }
    if (++this.bad < (this.good > 3e4 ? 3 : avg < goal * 1.6 ? 2 : 1)) return false; // a little slow, or good until now: look again, it may be over in a moment
    this.bad = 0; this.good = Math.max(0, this.good - 3e4);
    if (this.before && this.ql >= PLAIN && !this.steady && avg > this.before.avg * .92) { // the plain picture did not help at all: the browser itself holds the rate, as Safari does at 30 to save power, or the script is what takes the time
      const b = this.before; this.before = null; this.slow = b.slow; if (near(avg, 1000 / 30)) { this.held = true; return this.to(b.ql); } if (this.mobile) { this.steady = true; this.tries = Math.min(4, this.tries + 1); return this.to(b.ql); }
    }
    if (w > avg * .7) { if (!this.mobile || this.steady) return false; this.steady = true; this.tries = Math.min(4, this.tries + 1); return this.to(this.ql); } // the script: a simpler picture would not help, an even 30 does
    if (this.ql < PLAIN) { this.before ||= { ql: this.ql, avg, slow: [...this.slow] }; this.slow[this.ql]++; return this.to(this.down(avg, goal)); }
    if (this.mobile && !this.steady && avg < 1000 / 30 * 1.6) { this.steady = true; this.tries = Math.min(4, this.tries + 1); return this.to(this.ql); }
    if (this.ql < LAST) { this.slow[this.ql]++; if (this.mobile) { this.steady = true; } return this.to(LAST); }
    if (this.mobile && !this.steady) { this.steady = true; this.tries = Math.min(4, this.tries + 1); return this.to(this.ql); } return false;
  }
  /** Behind the loading screen: ms that one picture took with everything waited for. draw() makes one more. A guess that spares the first seconds of the match; feed() corrects it.
   *  again: begin() has gone up, to a level that was too much before. A clear yes goes up all the way, anything else back at once. */
  probe(draw, again = false) {
    let ms = draw(); const most = again ? 20 : 26, dearer = l => cost(l, this.dpr) / cost(this.ql, this.dpr) * ms;
    if (ms <= most) { if (!again) return false; const was = this.ql; while (this.ql > this.start && dearer(this.ql - 1) <= 14) this.ql--; return this.ql !== was; }
    while (ms > (this.ql < PLAIN ? most : 30) && this.ql < LAST) { this.slow[this.ql]++; this.to(this.down(ms, 20, true)); ms = draw(); }
    if (ms > 20 && this.mobile && this.ql >= PLAIN && !this.steady) { this.steady = true; this.tries = Math.min(4, this.tries + 1); } return true;
  }
}
