// First-run lesson: five things to do, each ticked off by doing it. Shown once.
import { h } from './dom.js';
import { prefs, save } from './store.js';
import { tell, forAction } from './pad/glyph.js';
import { canEmpty } from './flower.js';
import { morePollen } from './hud.js';
import { hasWheel } from './spin.js';

/** What to say in each step. {shoot} becomes the key or button of the device in use. The words of the game are explained where they first come up. */
const say = {
  move: dev => ({ touch: 'Drag on the left. Your robot turns to where it drives.', gamepad: 'Drive with {axY}, turn with {axTurn}.' }[dev] || `Drive with ${['up', 'left', 'down', 'right'].map(a => `{${a}}`).join(' ')}.`),
  spin: dev => `${prefs.autoSpin ? 'A full robot gets its flywheel up to speed by itself. {spin} starts it earlier' : '{spin} starts the flywheel on the way, so the first ball leaves at once'}: ${dev === 'touch' ? 'tap' : 'press'} it now.`,
  shoot: (dev, a) => `${dev === 'touch' ? 'Tap' : 'Hold'} {shoot}. Your robot aims at your HIVE, the high ${a} boxes in the middle, and shoots.`,
  collect: () => 'Drive over the yellow balls. They are called POLLEN. Your robot picks them up by itself.',
  tip: (dev, a, n) => `Shoot more POLLEN until your HIVE tips: 20 points.${n > 0 ? ` “${n} to tip” at the top means ${n} more.` : ''}`,
  wrong: () => 'Wrong side. Only the upper box of your HIVE is open, and it faces the other way. Drive to the green ring.',
};
const after = (dev, spec) => `Well done! One more thing: the posts at the walls are FLOWERS. They hold POLLEN too.${canEmpty(spec) ? ` Stop next to one and ${dev === 'touch' ? 'tap' : 'press'} {flower}: your robot takes it out by itself.` : ''}${dev === 'touch' ? ' {reverse} pushes balls out of your robot.' : ''}`;
export class Coach {
  constructor(play) {
    this.play = play; this.i = 0; const s = play.stats.r[play.me.index], x = play.me.pos.x, z = play.me.pos.z;
    this.steps = [['move', () => Math.hypot(play.me.pos.x - x, play.me.pos.z - z) > .45], ['shoot', () => s.shots >= 2], ['collect', () => s.got >= 2], ...(hasWheel(play.me.spec) ? [['spin', () => play.spinUp.mine || s.shots > this.shots || play.sim.match.score[play.me.alliance].tips >= 1]] : []), ['tip', () => play.sim.match.score[play.me.alliance].tips >= 1]];
    this.text = h('p', {}); this.dots = this.steps.map(() => h('i')); this.root = h('div', { class: 'coach', role: 'status' }, h('div', { class: 'dots', 'aria-hidden': 'true' }, this.dots), this.text, this.skip = h('button', { type: 'button', onclick: () => this.end(true) }, 'Skip')); this.ring = h('div', { class: 'pulse', 'aria-hidden': 'true' });
    play.hud.mid.append(this.root); if (play.touch) play.hud.root.append(this.ring); this.show();
  }
  get dev() { return this.play.app.input.device === 'gamepad' ? 'gamepad' : this.play.touch ? 'touch' : 'keyboard'; }
  show() {
    const id = this.steps[this.i][0], { dev } = this, a = this.play.me.alliance; let t = say[id](dev, a, id === 'tip' ? morePollen(this.play.sim.field.hives[a]) : 0);
    const aim = this.play.me.telemetry?.aim; if ((id === 'shoot' || id === 'tip') && this.play.me.held.length && aim?.inRange === false && aim.solution?.reason === 'wrong-side') { t = say.wrong(); this.play.markT = 1; const p = this.play.shotSpot(); this.play.mark.position.set(p.x, .004, p.z); }
    const pad = dev === 'gamepad' ? this.play.app.pad.sig() : '', key = t + pad; if (this.key !== key) { this.key = key; this.text.replaceChildren(...tell(t, this.play.app.input, dev === 'touch')); this.skip.querySelector('.gks')?.remove(); if (pad) { const g = forAction('skip', this.play.app.input); if (g) this.skip.append(g); } } this.dots.forEach((d, k) => { d.className = k < this.i ? 'done' : k === this.i ? 'now' : ''; }); this.ring.className = 'pulse ' + ({ move: 'atL', shoot: 'atS', spin: 'atP', tip: 'atS' }[id] || 'off');
  }
  update() {
    if (this.over || (this.n = (this.n || 0) + 1) % 10) return;
    if (this.steps[this.i][1]()) { this.i++; this.shots = this.play.stats.r[this.play.me.index].shots; this.play.app.input.device === 'touch' && this.play.app.input.rumble(.6, 80); this.play.app.audio.sfx.nectar(); if (this.i === this.steps.length) return this.end(false); }
    this.show();
  }
  /** The language has changed: a sentence with buttons in it is made of pieces, so it is written anew. */
  again() { if (this.over) this.last?.(); else { this.key = null; this.show(); } }
  end(skipped) {
    this.over = true; prefs.coached = true; save(); this.ring.remove(); const app = this.play.app; if (skipped) return this.root.remove();
    (this.last = () => this.root.replaceChildren(h('p', {}, tell(after(this.dev, this.play.me.spec), app.input, this.dev === 'touch')), h('button', { type: 'button', class: 'yes', onclick: () => { prefs.setup.mode = 'match'; save(); app.play(); } }, 'Play a match'), h('button', { type: 'button', onclick: () => this.root.remove() }, 'Stay here')))();
  }
}
