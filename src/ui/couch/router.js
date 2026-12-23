// While people share this device: hands every key and every controller to the player who owns it. In menus any controller may lead.
import { Twins } from '../../couch/crew.js';

export class Router {
  /** parts: SeatInputs. free(pad, i, down): a controller that belongs to nobody was used during a match. */
  constructor(app, parts, { free = null } = {}) { Object.assign(this, { app, I: app.input, parts, free, twins: new Twins() }); }
  start() { this.I.couch = this; this.I.pads.many = this; return this; }
  stop() { if (this.I.couch === this) this.I.couch = null; if (this.I.pads.many === this) { this.I.pads.many = null; this.I.pads.guard(); } this.clear(); }
  owner(p) { return this.parts.find(s => s.seat.kind === 'pad' && s.seat.index === p.index && !s.lost) || null; }
  get playing() { return this.I.active; }
  edge(p, i, on) {
    const { I } = this, twin = on && this.twins.copy(p.index, i, performance.now()), s = this.owner(p); if (this.playing) { if (s) s.edge(i, on); else if (!twin) this.free?.(p, i, on); return; }
    if (twin || !s && on && this.free?.(p, i, on)) return; if (I.grab) return I.grab(i, on, p); if (on && I.pads.cur !== p) I.pads.use(p); if (I.pads.cur === p) { I.device = 'gamepad'; I.padEdge(i, on); }
  }
  /** A stick or button moved. In menus the ring follows the one who moves it. */
  used(p) { const { I } = this; if (this.playing || I.grab || I.pads.cur === p) return; const c = I.pads.cur; if (c && c.ax.some((v, k) => Math.abs(v - p.ax[k]) < .02 && Math.abs(v) > .3)) return; /* the same controller twice */ I.pads.use(p); I.device = 'gamepad'; }
  key(e, down) { let mine = false; for (const s of this.parts) if (s.seat.kind === 'keys' && s.tap(e, down)) mine = true; if (!mine && down && e.code === 'Escape') { mine = true; this.app.pause(); } if (mine) { e.preventDefault(); if (document.activeElement !== document.body) document.activeElement?.blur?.(); } }
  /** Letting go always counts, also in a pause. */
  up(code) { for (const s of this.parts) s.keys.delete(code); }
  clear() { for (const s of this.parts) s.clear(); }
}
