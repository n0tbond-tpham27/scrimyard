// The controls of one player among several: like the main input (ui/input.js), but it only hears its own controller or its own keys. Crew puts two of them on one robot.
import { Input } from '../input.js';
import { curve } from '../pad/feel.js';
import { mayUse } from '../../couch/crew.js';
import { prefs } from '../store.js';

export class SeatInput extends Input {
  /** main: the app's input. dev: { kind: 'pad', index }, { kind: 'keys' } or { kind: 'touch' } (the controls on his part of the glass, tablets only); kb: his keys; as: 'own', 'drive' or 'score'; intake: who of two has the intake; turns: the robot turns to where it drives */
  constructor(main, { dev, kb = null, as = 'own', intake = 'score', turns = false, no = 0 }) {
    super({ part: true }); Object.assign(this, { main, seat: { ...dev }, keysOwn: kb, as, who: intake, turns, no, up: null, lost: false }); this.dev = { pad: 'gamepad', touch: 'touch' }[dev.kind] || 'keyboard';
    const all = main.pads, own = this.seat; this.pads = Object.create(all, { cur: { get: () => own.kind === 'pad' ? all.all[own.index] || null : null } }); // reads and shakes his own controller
  }
  get active() { return this.main ? this.main.active : false; } set active(v) {}
  get kb() { return this.keysOwn || prefs.kb; }
  get guarded() { return this.main.guarded; } set guarded(v) {}
  get oneStick() { return this.turns && this.as !== 'score' || super.oneStick; }
  may(a) { return mayUse(this.as, a, this.who); }
  of(a) { return this; }
  readPad() { this.binds.sync(this.gp); }
  fire(name, arg) { super.fire(name, arg); this.up?.fire(name, arg); }
  press(a) { if (this.may(a)) super.press(a); }
  held(a) { return this.may(a) && super.held(a); }
  /** A button of his controller went down or up. */
  edge(i, on) { this.binds.sync(this.gp); if (on && this.as !== 'own') { const l = this.binds.plain[i]; if (l.length && !l.some(a => this.may(a))) this.fire('notmine', { a: l[0], from: this }); } this.binds.edge(i, on, a => this.press(a)); }
  /** A key; true when it is one of his. */
  tap(e, down) { const act = Object.keys(this.kb).filter(a => this.kb[a].includes(e.code)); if (!act.length) return false; if (down) { if (!this.keys.has(e.code) && !e.repeat) for (const a of act) this.press(a); this.keys.add(e.code); } else this.keys.delete(e.code); return true; }
  clear() { this.keys.clear(); this.binds.clear(); if (this.seat.kind === 'touch') Object.assign(this.touch, { lx: 0, ly: 0, rx: 0, ry: 0, fx: 0, fy: 0, hold: {}, burst: 0, aim: null }); for (const a in this.padHold) this.padHold[a] = false; }
  padSticks() { if (this.as !== 'score') return super.padSticks(); const G = this.padAxes; G.x = G.y = G.t = 0; return G; }
  poll(dt, ctx) {
    const c = super.poll(dt, ctx), p = this.pads.cur; if (this.as !== 'score' || c.autoAim || !p || !this.active) return c;
    const x = curve(p.ax[2], .4), y = curve(p.ax[3], .4); if (Math.abs(x) > .06) c.turret = Math.max(-1, Math.min(1, c.turret - x)); if (Math.abs(y) > .06) c.hood = Math.max(-1, Math.min(1, c.hood - y)); return c; // aiming by hand: the second controller moves turret and hood with its right stick
  }
}

/** Driver and operator on one robot, as on a Driver Station: gamepad 1 drives, gamepad 2 scores. Buttons stay where they are, only the owner changes. */
export class CrewInput extends Input {
  constructor(main, parts) { super({ part: true }); this.main = main; this.parts = parts; for (const p of parts) p.up = this; this.pads = parts[0].pads; this.resetToggles(); }
  get active() { return this.main ? this.main.active : false; } set active(v) {}
  get device() { return this.parts?.[0].device || 'keyboard'; } set device(d) {}
  get kb() { return this.parts?.[0].kb || prefs.kb; }
  get gp() { return this.parts[0].gp; }
  get oneStick() { return !!this.parts?.[0].oneStick; }
  get rpmTrim() { return this.of('rpmUp')?.rpmTrim || 0; } set rpmTrim(v) { const p = this.of('rpmUp'); if (p) p.rpmTrim = v; }
  /** Whoever has action `a`. */
  of(a) { return this.parts?.find(p => p.may(a)); }
  resetToggles() { super.resetToggles(); for (const p of this.parts || []) { p.resetToggles(); p.toggles = this.toggles; } }
  held(a) { return this.parts.some(p => p.held(a)); }
  down(a) { let on = false; for (const p of this.parts) if (p.down(a)) on = true; return on; }
  readPad() {}
  rumble(...a) { for (const p of this.parts) p.rumble(...a); }
  clear() { for (const p of this.parts) p.clear(); }
  poll(dt, ctx) { const [d, s] = this.parts, a = d.poll(dt, ctx), b = s.poll(dt, { ...ctx, heading: null }); return { ...b, fwd: a.fwd, strafe: a.strafe, turn: a.turn, intake: (this.of('intake') === d ? a : b).intake }; }
}
