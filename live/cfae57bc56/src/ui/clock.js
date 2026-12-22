import { MATCH } from '../shared/constants.js';
export const fmtClock = s => { if (!isFinite(s)) return '0:00'; s = Math.max(0, Math.ceil(s - 1e-6)); return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; };
/** The FIELD timer (manual, Table 9-1): 2:30 at the start of the MATCH, 2:00 when AUTO ends, 0:08 in the change-over, 2:00 again for TELEOP. */
export const showClock = (phase, clock) => fmtClock(phase === 'auto' || phase === 'pre' ? clock + MATCH.TELEOP : clock);
// The time between two frames. Most browsers give it exactly. With fingerprinting protection (LibreWolf, an option in Firefox and Zen) the clock only
// moves in steps of 17 or 100 ms, so frames seem to take 0, 0 and then 33 ms, and the robot would judder. This evens that out and still keeps real time.
const SOFT = .03, JUMP = 250, on = (t, step) => Math.abs(t - Math.round(t / step) * step) < .03, coarse = t => on(t, 16.667) || on(t, 100); // Firefox today: 16.667, before that 100
export class FrameClock {
  constructor() { this.last = null; this.n = 0; this.fine = 0; this.same = 0; this.per = 0; this.t = 0; }
  /** This browser hides the exact time. It then hides controllers and the Shift, Ctrl and Alt keys from pages as well. */
  get blurred() { return this.n >= 40 && this.fine < 2; }
  /** now: what requestAnimationFrame hands over. Returns ms since the frame before. */
  tick(now) {
    if (this.last === null) { this.last = this.t = now; return 0; } const ms = Math.max(0, now - this.last); this.last = now; if (this.n < 1e6) this.n++;
    if (!coarse(now)) this.fine++; if (ms > JUMP) { this.t = now; return ms; } // the page was in the background
    this.per += ((ms || 0) - this.per) * (this.n < 40 ? 1 / this.n : SOFT); if (ms === 0) this.same++; // no two frames share a moment, unless the clock is coarse
    if (this.same < 2 && !this.blurred || this.fine > this.n / 2) { this.t = now; return ms; }
    const was = this.t; this.t += this.per; const e = now - this.t; this.t += Math.abs(e) > JUMP ? e : e * SOFT; return Math.max(0, this.t - was);
  }
}

/** Which screen refreshes get a frame. A limit counts whole refreshes, so that frames come evenly: 60 on a 120 Hz phone is every second one, on a 90 Hz phone every one (45 would be under the limit, a mix would judder). */
export class Pace {
  constructor() { this.hz = 60; this.low = Infinity; this.n = 0; this.skip = 0; }
  /** ms: since the refresh before; limit: frames a second, 0 = none. True when a frame should be drawn now. */
  due(ms, limit) {
    if (ms > 3 && ms < this.low) this.low = ms; if (++this.n >= 40) { if (this.low < 200) this.hz = 1000 / this.low; this.n = 0; this.low = Infinity; } // the shortest gap is the screen's own pace: a slow frame only makes gaps longer
    if (!limit) { this.skip = 0; return true; } const k = Math.max(1, Math.floor(this.hz / limit + .15)), late = this.late = (this.late || 0) + ms; if (++this.skip < k && late < 1000 / limit) return false; this.skip = 0; this.late = 0; return true;
  }
}
