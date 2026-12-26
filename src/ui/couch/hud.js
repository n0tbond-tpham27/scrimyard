// The small display of one player: number and colour, balls on board, what Shoot would do, and his own messages. It answers to the same calls as the big one (ui/hud.js).
import { Hud } from '../hud.js';
import { h } from '../dom.js';
import { hold, forAction, stick } from '../pad/glyph.js';
import { keyName } from '../input.js';
import { buttonName } from '../flower.js';
import { hasWheel } from '../spin.js';
import { prefs } from '../store.js';
import { AutoLine } from '../autoSays.js';
import { put } from '../lang.js';

const LAMP = { ready: 'Shoot', wait: 'Aiming', spin: 'Spinning up', idle: null, empty: 'Collect POLLEN', nectar: 'NECTAR only: drop it', wrong: 'Go round the HIVE', far: 'Too far', close: 'Too close', blocked: 'HIVE in the way', angle: 'Bad angle', moving: 'Drive slower', turning: 'Turn slower', tipping: 'HIVE tipping', auto: 'AUTO', fires: 'Shooting', next: 'Get ready' };
/** Number or name of a player in his colour. Names (tournament) are shown as they were typed. */
export const badge = p => h('b', { class: /^P\d$/.test(p.name) ? 'cpn' : 'cpn nm', translate: 'no', style: { '--pc': p.colour } }, p.name);
export class SeatHud {
  /** big: the display that everybody shares; names: ['P1'] or ['P1', 'P2'] with their colours */
  constructor({ big, crew, station, drop }) {
    this.clock = big.clock; this.phase = big.phase; this.drop = false; this.n = 0;
    this.slots = [0, 1, 2, 3].map(() => h('i', { class: 'slot' })); this.lamp = h('div', { class: 'lamp' }); this.chips = h('div', { class: 'cpchips' }); this.toastBox = h('div', { class: 'cptoasts', role: 'status', 'aria-live': 'polite' }); this.banner = h('div', { class: 'cpsay', hidden: true });
    this.own = h('div', { class: 'cpown' }, h('div', { class: 'cpwho' }, crew.map(badge)), h('div', { class: 'slots' }, this.slots), this.lamp);
    this.root = h('section', { class: 'cseat', 'aria-label': `${crew.map(p => p.name).join(' and ')}, ${station}`, style: { '--pc': crew[0].colour } }, this.banner, h('div', { class: 'cpfoot' }, this.toastBox, this.legend = h('div', { class: 'cplegend', hidden: true }), this.tip = h('div', { class: 'fprompt', role: 'status', hidden: true }), this.chips, this.own));
  }
  syncButtons() {} hide(on) { this.root.classList.toggle('bare', on); } tagAt() {} foul() {}
  pinWarn(left) { Hud.prototype.pinWarn.call(this, left); }
  state(w) { this.own.classList.toggle('ready', w === 'ready'); this.own.classList.toggle('bad', w === 'jam' || w === 'over'); }
  toast(text, cls = '', ms = 2600) { const e = h('div', { class: 'toast ' + cls }, text); this.toastBox.append(e); while (this.toastBox.children.length > 2) this.toastBox.firstChild.remove(); setTimeout(() => e.remove(), ms); }
  say(big, small, ms = 1200) { clearTimeout(this.bt); this.banner.hidden = !big; if (!big) return; this.banner.replaceChildren(big, small ? h('small', {}, small) : ''); if (ms) this.bt = setTimeout(() => { this.banner.hidden = true; }, ms); }
  update(sim, me, x) {
    if (this.n++ % 3) return; const set = put, I = x.input, held = me.held;
    // in AUTO the lamp says what the robot does and why: it stands there anyway, so no picture gets smaller
    const says = x.why === 'auto' || x.why === 'fires' ? (this.line ||= new AutoLine()).step(sim.match.autos?.[me.index]?.goal, sim.time) : ''; if (this.said !== !!says) this.lamp.classList.toggle('says', this.said = !!says);
    set(this.lamp, says ? says : x.why === 'over' ? this.drop ? 'Over 4, drop NECTAR' : hold('reverse', I, 'Over 4, hold') : x.why === 'jam' ? hold('reverse', I, 'Jammed, hold') : LAMP[x.why] || hold('shoot', I));
    this.slots.forEach((s, i) => { const c = 'slot ' + (held[i]?.kind || ''); if (s.className !== c) s.className = c; });
    const l = [{ off: ['Intake OFF', 'off'], full: ['FULL: shoot first', 'full'], rev: ['Reversing', 'on'] }[x.intake], !x.autoAim && ['Manual aim', 'full'], x.wheel && x.wheel !== 'rest' && x.why !== 'spin' && x.why !== 'ready' && [x.wheel === 'ready' ? 'Flywheel ready' : 'Spinning up', 'on'], x.slow && ['Slow', 'on'], x.trim && [x.trim, 'full']].filter(Boolean), k = JSON.stringify(l); if (k !== this.ck) { this.ck = k; this.chips.replaceChildren(...l.map(([t, c]) => h('span', { class: 'chip ' + c }, t))); }
  }
}
const keyWord = c => ({ Period: '.', Comma: ',', Slash: '/', Semicolon: ';', ShiftLeft: 'Shift', ShiftRight: 'Shift' })[c] || keyName(c).replace(/ arrow$/, '');
/** The buttons of one player, as pictures or key names: [[what to press, what it does]]. Only what is his. */
export function buttonsOf(input, spec) {
  const f = buttonName(spec), B = input.gp, may = a => input.as === undefined || input.may(a), side = b => (+(b || 'a0').slice(1) > 1) !== prefs.pad.swap ? 'R' : 'L', out = [], K = a => input.kb[a]?.[0] && h('b', { class: 'kk', 'data-code': input.kb[a][0] }, keyWord(input.kb[a][0])), act = (a, t) => { if (!may(a)) return; const g = input.device === 'gamepad' ? forAction(a, input) : K(a); if (g) out.push([g, t]); };
  if (may('up')) { if (input.device === 'gamepad') out.push([stick(side(B.axY)), 'Drive'], [stick(side(B.axTurn)), 'Turn']); else { const arrows = input.kb.up[0] === 'ArrowUp'; out.push([arrows ? h('b', { class: 'kk' }, 'Arrows') : h('span', { class: 'gks' }, ['up', 'left', 'down', 'right'].map(K)), 'Drive'], [h('span', { class: 'gks' }, K('turnL'), K('turnR')), 'Turn']); } }
  act('shoot', 'Shoot, aims by itself'); if (f) act('flower', f); act('nectar', 'Ask for NECTAR'); if (hasWheel(spec)) act('spin', 'Spin up'); act('reverse', 'Reverse intake'); act('intake', 'Intake on or off'); act('slow', 'Slow'); act('camera', 'Camera'); return out;
}
export const legendRow = l => h('dl', { class: 'cpkeys' }, l.map(([g, t]) => h('div', {}, h('dt', {}, g), h('dd', {}, t))));
