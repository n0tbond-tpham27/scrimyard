// First-run lesson: four things to do, each ticked off by doing it. Shown once.
import { h } from './dom.js';
import { prefs, save } from './store.js';
import { keyName } from './input.js';
import { say as rich, forAction } from './pad/glyph.js';

const K = a => keyName(prefs.kb[a]?.[0]);
const say = { touch: { move: 'Drag on the left. Your robot faces where it goes.', shoot: 'Tap Shoot. It aims and fires the whole load.', collect: 'Drive over the yellow POLLEN. The intake runs by itself.', tip: 'Load up and tap Shoot again until your HIVE tips.' },
  keyboard: { move: () => `Drive with ${['up', 'left', 'down', 'right'].map(K).join(' ')}.`, shoot: () => `Hold ${K('shoot')}. It aims for you.`, collect: () => `Drive over the yellow POLLEN. The intake runs by itself, ${K('intake')} switches it off and on.`, tip: () => `Load up and hold ${K('shoot')} again until your HIVE tips.` },
  gamepad: { move: 'Drive with {axY}, turn with {axTurn}.', shoot: 'Hold {shoot}. It aims for you.', collect: 'Drive over the yellow POLLEN. The intake runs by itself, {intake} switches it off and on.', tip: 'Load up and hold {shoot} again until your HIVE tips.' } };
export class Coach {
  constructor(play) {
    this.play = play; this.i = 0; const s = play.stats.r[play.me.index], x = play.me.pos.x, z = play.me.pos.z;
    this.steps = [['move', () => Math.hypot(play.me.pos.x - x, play.me.pos.z - z) > .45], ['shoot', () => s.shots >= 2], ['collect', () => s.got >= 2], ['tip', () => play.sim.match.score[play.me.alliance].tips >= 1]];
    this.text = h('p', {}); this.dots = this.steps.map(() => h('i')); this.root = h('div', { class: 'coach', role: 'status' }, h('div', { class: 'dots', 'aria-hidden': 'true' }, this.dots), this.text, this.skip = h('button', { type: 'button', onclick: () => this.end(true) }, 'Skip')); this.ring = h('div', { class: 'pulse', 'aria-hidden': 'true' });
    play.hud.root.append(this.root); if (play.touch) play.hud.root.append(this.ring); this.show();
  }
  show() {
    const id = this.steps[this.i][0], dev = this.play.touch && this.play.app.input.device !== 'gamepad' ? 'touch' : this.play.app.input.device === 'gamepad' ? 'gamepad' : 'keyboard'; let t = say[dev][id]; if (typeof t === 'function') t = t();
    const aim = this.play.me.telemetry?.aim; if ((id === 'shoot' || id === 'tip') && this.play.me.held.length && aim?.inRange === false && aim.solution?.reason === 'wrong-side') { t = 'Drive to the green ring, then shoot.'; this.play.markT = 1; const p = this.play.shotSpot(); this.play.mark.position.set(p.x, .004, p.z); }
    const pad = dev === 'gamepad' ? this.play.app.pad.sig() : '', key = t + pad; if (this.key !== key) { this.key = key; this.text.replaceChildren(...rich(t, this.play.app.input)); this.skip.querySelector('.gks')?.remove(); if (pad) { const g = forAction('skip', this.play.app.input); if (g) this.skip.append(g); } } this.dots.forEach((d, k) => { d.className = k < this.i ? 'done' : k === this.i ? 'now' : ''; }); this.ring.className = 'pulse ' + ({ move: 'atL', shoot: 'atS', tip: 'atS' }[id] || 'off');
  }
  update() {
    if (this.over || (this.n = (this.n || 0) + 1) % 10) return;
    if (this.steps[this.i][1]()) { this.i++; this.play.app.input.device === 'touch' && this.play.app.input.rumble(.6, 80); this.play.app.audio.sfx.nectar(); if (this.i === this.steps.length) return this.end(false); }
    this.show();
  }
  end(skipped) {
    this.over = true; prefs.coached = true; save(); this.ring.remove(); const app = this.play.app; if (skipped) return this.root.remove();
    this.root.replaceChildren(h('p', {}, 'That is the whole game. Now do it against the clock.'), h('button', { type: 'button', class: 'yes', onclick: () => { prefs.setup.mode = 'match'; save(); app.play(); } }, 'Play a match'), h('button', { type: 'button', onclick: () => this.root.remove() }, 'Stay here'));
  }
}
