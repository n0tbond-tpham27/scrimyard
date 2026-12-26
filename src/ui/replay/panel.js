// Everything on screen around the picture: way back, robot panel, controls and timeline. No logic about time in here, that is viewer.js.
import { h, icon, btn } from '../dom.js';
import { VIEWS } from './rig.js';
import { Bar } from './bar.js';
import { SPEEDS } from './viewer.js';
import { you } from '../../replay/moments.js';
import { getSpec } from '../../render/assets.js';
import { put } from '../lang.js';

const set = put, ib = (ic, label, act, cls = '') => h('button', { type: 'button', class: 'rpib ' + cls, 'aria-label': label, title: label, onclick: e => { act(); if (e.detail) e.currentTarget.blur(); } }, icon(ic, 24)), pick = (label, l, value, go, cls = '') => { const s = h('select', { class: 'rpsel ' + cls, 'aria-label': label, title: label, onchange: () => { go(s.value); s.blur(); } }, l.map(([v, t]) => h('option', { value: String(v) }, t))); s.value = String(value); return s; };
export class Panel {
  constructor(v) {
    this.v = v; const R = v.stage.robots, ids = v.film.head.robots, self = you(v.film); this.bar = new Bar(v);
    this.chips = R.map((r, i) => h('button', { type: 'button', class: `rpchip ${r.alliance}`, onclick: e => { v.select(i); if (e.detail) e.currentTarget.blur(); }, 'aria-label': `${v.name(i)}: ${ids[i].name}`, title: ids[i].name }, i === self ? 'You' : `${r.alliance === 'red' ? 'R' : 'B'}${r.slot}`));
    this.nm = h('b', {}); this.pips = [0, 1, 2, 3].map(() => h('i', {})); this.sp = h('span', { class: 'v' }); this.fill = h('i', {}); this.what = h('p', { class: 'do' });
    this.box = h('section', { class: 'rpwho', 'aria-label': 'Robot' }, h('div', { class: 'rprobs' }, this.chips), h('div', { class: 'rpfacts' }, this.nm, v.film.head.thin && h('p', { class: 'rpthin' }, 'No balls in this simple replay.'), h('div', { class: 'rpline' }, h('span', { class: 'rppips', role: 'img' }, this.pips), h('span', { class: 'sp' }, h('u', {}, this.fill)), this.sp), this.what), this.vs = h('button', { type: 'button', class: 'rpvs', hidden: true, onclick: () => this.compare() }));
    this.cam = pick('Camera', VIEWS, v.rig.mode, x => v.setCamera(x), 'cam'); this.speed = pick('Speed', SPEEDS.map(s => [s, `${s}x`]), 1, x => v.setSpeed(+x), 'spd'); this.bPlay = ib('play', 'Play', () => v.play(), 'big'); this.bShow = h('button', { type: 'button', class: 'rpbtn', onclick: e => { v.show ? v.endShow() : v.startShow(); if (e.detail) e.currentTarget.blur(); } }, icon('bolt', 22), h('span', {}, 'Highlights')); this.say = h('p', { class: 'rpsay', role: 'status', 'aria-live': 'off' });
    this.title = h('div', { class: 'rptitle', hidden: true });
    this.root = h('main', { class: 'screen pass rpl' + (v.film.head.thin ? ' thin' : ''), 'aria-label': 'Replay' }, h('div', { class: 'rptl' }, btn('Back', () => v.close(), { ic: 'back', cls: 'flat' })), h('div', { class: 'rptr' }, this.cam, v.app.reports && ib('flag', 'Report a bug', () => v.app.reports.open()), ib('more', 'More', () => this.more())), this.box, this.title,
      h('div', { class: 'rpbot' }, h('div', { class: 'rprow' }, h('div', { class: 'grp' }, ib('evPrev', 'Previous event', () => v.hop(-1)), ib('stepPrev', 'One step back', () => v.stepBy(-1 / 30), 'st'), this.bPlay, ib('stepNext', 'One step on', () => v.stepBy(1 / 30), 'st'), ib('evNext', 'Next event', () => v.hop(1)), this.speed), this.say, h('div', { class: 'grp r' }, this.bShow, h('button', { type: 'button', class: 'rpbtn', 'aria-label': 'Compare', title: 'Compare', onclick: () => this.compare() }, icon('ghost', 22), h('span', {}, 'Compare')), h('button', { type: 'button', class: 'rpbtn', 'aria-label': 'Share', title: 'Share', onclick: () => this.share() }, icon('link', 22), h('span', {}, 'Share')))), this.bar.root));
    for (const b of this.root.querySelectorAll('.rpib.st')) this.hold(b, b.getAttribute('aria-label').endsWith('on') ? 1 / 30 : -1 / 30); this.root.padBack = () => v.close(); this.sync(); this.tick(true);
  }
  /** A step button goes on while it is held. */
  hold(b, d) { let t = 0; const stop = () => { clearInterval(t); t = 0; }; b.addEventListener('pointerdown', () => { clearInterval(t); const from = performance.now(); t = setInterval(() => { if (performance.now() - from > 350) this.v.stepBy(d); }, 80); }); for (const e of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(e, stop); }
  /** After a choice: buttons show what is on. */
  sync() {
    const v = this.v, S = v.show; this.bPlay.replaceChildren(icon(v.playing ? 'pause' : 'play', 28)); this.bPlay.setAttribute('aria-label', v.playing ? 'Pause' : 'Play'); this.bPlay.title = v.playing ? 'Pause' : 'Play'; this.speed.value = String(v.speed); this.cam.value = v.rig.mode === 'show' ? 'broadcast' : v.rig.mode; this.chips.forEach((c, i) => c.setAttribute('aria-pressed', i === v.who)); this.bShow.classList.toggle('on', !!S); this.bShow.querySelector('span').textContent = S ? 'Stop' : 'Highlights'; this.bShow.setAttribute('aria-label', S ? 'Stop the highlights' : 'Highlights');
    const r = v.film.head.robots[v.who]; set(this.nm, r.name); this.root.classList.toggle('show', !!S); this.title.hidden = !S; if (S) { const m = S.list[S.i], a = Math.round(m.from * 100), b = Math.round(m.to * 100); this.title.replaceChildren(h('small', {}, `${S.i + 1} of ${S.list.length}, at ${m.clock}`), h('b', {}, m.text), h('span', {}, `${v.odds}: ${a}% to ${b}%`)); }
    this.vs.hidden = !v.ghost || !!S; this.bar.sync();
  }
  /** Ten to twenty times a second while it plays. */
  tick(now) {
    const v = this.v, r = v.me; this.bar.tick(); r.held.length; const n = r.held.length; this.pips.forEach((p, i) => { const c = r.held[i]?.kind || ''; if (p.className !== c) p.className = c; }); this.pips[0].parentElement.setAttribute('aria-label', `${n} ${n === 1 ? 'ball' : 'balls'} on board`); set(this.sp, `${r.telemetry.speed.toFixed(1)} m/s`); this.fill.style.transform = `scaleX(${Math.min(1, r.telemetry.speed / 3).toFixed(2)})`; set(this.what, v.doing());
    let m = null; for (const x of v.marks) { if (x.t > v.t + .05) break; if (v.t - x.t < 3.5 && (x.type !== 'volley' || x.r === v.who) && !(m && m.type !== 'volley' && x.type === 'volley')) m = x; } const soon = !m && v.said && v.said.t > v.t && v.said.t - v.t < 4 ? v.said : null, k = m || soon; set(this.say, k ? `${soon ? 'Coming: ' : ''}${k.text}` : `${v.odds}: ${Math.round(v.chance() * 100)}%`);
    if (v.ghost && !this.vs.hidden) { const q = v.versus(), g = q.lead == null ? '' : `, load ${q.n}: ${Math.abs(q.lead).toFixed(1)} s ${q.lead >= 0 ? 'ahead' : 'behind'}`, t = `${q.a} to ${q.b} in the CELL${g}`; if (t !== this.vt) { this.vt = t; this.vs.replaceChildren(h('small', {}, `${v.name(v.ghost.mine)} and ${v.ghost.name}`), h('b', {}, t)); } }
  }
  async more() { (await import('./sheets.js')).more(this.v); }
  async compare() { this.v.play(false); (await import('./sheets.js')).compare(this.v); }
  async share() { this.v.play(false); (await import('./share.js')).share(this.v); }
}
export { getSpec };
