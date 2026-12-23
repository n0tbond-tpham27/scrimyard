// All connected pads: finds the one in use, reads it through its layout, tells what was pressed and let go, and shakes it.
import { N, layoutFor, compile, source, haves } from './layouts.js';
import { pressed, centred, adapt } from './feel.js';

const TRIG = i => i === 6 || i === 7, MOVE = .3, STILL = 1200, COPY = 250;
export class Pads {
  /** prefs: the saved settings. on: { edge(i, down), connect(pad), lost(pad, wasInUse), use(pad): another one took over, active(pad): it was used just now, release(): forget what is held } */
  constructor(prefs, on, nav = globalThis.navigator) { this.prefs = prefs; this.on = on; this.nav = nav; this.all = []; this.cur = null; this.asleep = false; this.driving = false; /** People share this device (ui/couch/router.js): { edge(pad, i, down), used(pad) } hears every pad by itself. null: one pad at a time. */ this.many = null; }
  get supported() { return typeof this.nav?.getGamepads === 'function'; }
  snapshot() { try { return this.nav.getGamepads() || []; } catch { return []; } } // throws in a frame that is not allowed to see pads
  open(gp) {
    const own = this.prefs.pad.maps[gp.id], L = layoutFor(gp, own), c = compile(L.src), z = this.prefs.pad.zero[gp.id], have = haves(gp, c);
    return { index: gp.index, id: gp.id, gp, ...L, kind: c.kind, idx: c.idx, have, /** its own buttons for the actions, when it has fewer than most */ binds: own?.gp || (this.prefs.gp ? adapt(this.prefs.gp, have) : null), one: !have[N + 2], val: new Float32Array(N), now: new Uint8Array(N), block: new Uint8Array(N), ax: new Float32Array(4), raw: new Float32Array(4), last: new Float32Array(4), seen: new Uint8Array(Math.max(16, gp.axes.length)),
      zero: Float32Array.from(z || [0, 0, 0, 0]), own: !!z, ref: new Float32Array(4), still: [0, 0] };
  }
  /** Read a pad again after its layout or resting position changed. */
  reload() { this.all = this.all.map(p => p && this.keep(this.open(p.gp), p)); }
  keep(n, p) { if (this.cur === p) this.cur = n; n.seen.set(p.seen); this.read(n, p.gp, 0); n.block.set(n.now); return n; }
  read(p, gp, t) {
    p.gp = gp; const f = this.prefs, on = f.pad.trig; let used = false;
    for (let i = 0; i < N; i++) {
      const j = f.flipAB && i < 2 ? 1 - i : f.flipXY && (i === 2 || i === 3) ? 5 - i : i, v = p.val[i] = source(gp, p.kind[j], p.idx[j], p.seen), was = p.now[i], now = pressed(was, v, TRIG(i) ? on : .5) ? 1 : 0;
      if (now !== was) { p.now[i] = now; if (now) used = true; else p.block[i] = 0; }
    }
    for (let i = 0; i < 4; i++) { const k = N + i, n = N + 4 + k, v = p.raw[i] = source(gp, p.kind[k], p.idx[k], p.seen) - (p.kind[n] ? source(gp, p.kind[n], p.idx[n], p.seen) : 0); p.ax[i] = centred(v, p.zero[i]); if (Math.abs(p.ax[i] - p.last[i]) > MOVE) { used = true; p.last[i] = p.ax[i]; } }
    if (t > 0 && !p.own && !this.driving) this.rest(p, t); return used;
  }
  /** A stick that lies still near the middle for a second while nobody drives is at rest: that is its middle. Never while driving, where it could be a gentle push. */
  rest(p, t) { for (let s = 0; s < 2; s++) { const a = 2 * s, b = a + 1; if (Math.hypot(p.raw[a], p.raw[b]) > .22 || Math.abs(p.raw[a] - p.ref[a]) > .02 || Math.abs(p.raw[b] - p.ref[b]) > .02 || !p.still[s]) { p.still[s] = t || 1; p.ref[a] = p.raw[a]; p.ref[b] = p.raw[b]; } else if (t - p.still[s] > STILL) { p.zero[a] = p.ref[a]; p.zero[b] = p.ref[b]; } } }
  /** The player says that the sticks are at rest now. */
  centre(p = this.cur) { if (!p) return false; const z = [...p.raw].map(v => +v.toFixed(3)); if (z.some(v => Math.abs(v) > .5)) return false; p.zero.set(z); p.own = true; this.prefs.pad.zero[p.id] = z; return true; }
  forget(p = this.cur) { if (!p) return; delete this.prefs.pad.zero[p.id]; p.own = false; p.zero.fill(0); p.still[0] = p.still[1] = 0; }
  /** Ignore whatever is held right now until it is let go: after a change of screen, a pause, a lost cable or another window. */
  guard() { for (const p of this.all) if (p) p.block.set(p.now); }
  down(i) { const p = this.cur; return !!p && !!p.now[i] && !p.block[i]; }
  update(t, awake = true) {
    if (!awake) { if (!this.asleep) { this.asleep = true; this.on.release?.(); } return; } // another window is in front: the pad belongs to that one
    const l = this.snapshot(), n = Math.max(l.length, this.all.length);
    const first = this.cur?.index ?? 0; for (let q = 0; q < n; q++) { // the one in use first
      const i = q === 0 ? Math.min(first, n - 1) : q <= first ? q - 1 : q, gp = l[i]; let p = this.all[i];
      if (p && (!gp || gp.connected === false || gp.id !== p.id)) { this.all[i] = null; const mine = this.cur === p; if (mine) { this.cur = null; this.on.release?.(); } this.on.lost?.(p, mine); p = null; }
      if (!gp || gp.connected === false) continue;
      if (!p) { p = this.all[i] = this.open(gp); this.read(p, gp, t); for (let k = 0; k < 4; k++) p.last[k] = p.ax[k]; p.block.set(p.now); const hit = p.now.some(Boolean); if (!this.cur || hit) this.use(p); if (hit) this.on.active?.(p); this.on.connect?.(p); if (this.many && !this.asleep) for (let k = 0; k < N; k++) if (p.now[k]) { p.block[k] = 0; this.many.edge(p, k, true); } /* the press that wakes a pad may already join */ continue; }
      if (this.many) { this.each(p, gp, t); continue; }
      if (p !== this.cur) { if (this.read(p, gp, t)) { p.block.set(p.now); if (!this.asleep && !this.busy(t)) { this.use(p); this.on.active?.(p); } } continue; } // it was only noticed now, so this press picks the pad and does nothing else
      this.was ||= new Uint8Array(N); this.was.set(p.now); const used = this.read(p, gp, t); if (this.asleep) { p.block.set(p.now); continue; }
      if (used) { p.at = t; this.on.active?.(p); } for (let k = 0; k < N; k++) if (p.now[k] !== this.was[k] && this.cur === p) { if (p.now[k]) { if (!p.block[k]) this.on.edge?.(k, true); } else this.on.edge?.(k, false); }
    }
    this.asleep = false;
  }
  /** One pad of several. */
  each(p, gp, t) { const was = p.was ||= new Uint8Array(N); was.set(p.now); const used = this.read(p, gp, t); if (this.asleep) { p.block.set(p.now); return; } if (used) { p.at = t; this.many.used(p); } for (let k = 0; k < N; k++) if (p.now[k] !== was[k]) { if (!p.now[k]) this.many.edge(p, k, false); else if (!p.block[k]) this.many.edge(p, k, true); } }
  /** Steam, DS4Windows and the like show one controller twice, and both copies move together. So no other pad takes over while the one in use holds a button (up to 20 s, in case one is stuck) or did something a moment ago. */
  busy(t) { const p = this.cur; if (!p) return false; const d = t - (p.at ?? -1e9); return d < COPY || d < 20000 && p.now.some((v, k) => v && !p.block[k]); }
  use(p) { if (this.cur === p) return; if (this.cur) this.on.release?.(); this.cur = p; this.on.use?.(p); }

  // ---- rumble: whatever this browser and pad can do, or nothing
  /** strong 0-1, ms. kick: a shot, felt in the trigger where there is a motor for it. */
  rumble(strong, ms, kick = false, t = globalThis.performance?.now?.() || 0) {
    const p = this.cur, k = this.prefs.pad.rumble; if (!p || !this.prefs.rumble || !(k > 0)) return false; strong = Math.min(1, strong * k); if (t < this.until && strong < this.level) return false; this.until = t + ms; this.level = strong; // a bump does not cut a TIP short
    const v = p.gp.vibrationActuator;
    try {
      if (v?.playEffect) { const can = x => v.effects ? [...v.effects].includes(x) : v.canPlayEffectType ? v.canPlayEffectType(x) : x === 'dual-rumble', o = { startDelay: 0, duration: ms, strongMagnitude: strong, weakMagnitude: strong * .6 };
        if (kick && can('trigger-rumble')) { v.playEffect('trigger-rumble', { ...o, strongMagnitude: strong * .5, rightTrigger: strong, leftTrigger: 0 })?.catch?.(() => {}); return true; }
        if (can('dual-rumble')) { v.playEffect('dual-rumble', o)?.catch?.(() => {}); return true; } }
      const h = p.gp.hapticActuators?.[0] || (v?.pulse ? v : null); if (h?.pulse) { h.pulse(strong, ms)?.catch?.(() => {}); return true; }
    } catch {} return false;
  }
  canRumble(p = this.cur) { const g = p?.gp; return !!(g?.vibrationActuator?.playEffect || g?.vibrationActuator?.pulse || g?.hapticActuators?.length); }
}
