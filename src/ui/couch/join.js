// "On this device": everybody presses a button to join, then sets up his own card with his own controller or keys. Then one of them starts.
import { h, btn, icon, segmented } from '../dom.js';
import { show, page, sheet, robotPic } from '../modes/common.js';
import { allSpecs, getSpec, withVariant } from '../../render/assets.js';
import { prefs } from '../store.js';
import { refuse } from '../saved.js';
import { keyName } from '../input.js';
import { canEmpty } from '../flower.js';
import { menuButtons, glyph } from '../pad/glyph.js';
import { openKeys } from '../pad/pop.js';
import { UP, DOWN, LEFT, RIGHT, START } from '../pad/layouts.js';
import { ACTIONS } from '../store.js';
import { Crew, COLOURS, SEATS, MAX, seatName, sideOfSeat, slotOf } from '../../couch/crew.js';
import { GAMES } from '../../couch/games.js';
import { Router } from './router.js';
import { SeatInput } from './inputs.js';
import { buttonsOf, legendRow } from './hud.js';
import { halves, rekey, SHOWN } from './keys.js';
import * as Store from './store.js';
import { makePlay } from './play.js';
import { results } from './results.js';

const WAIT = 420, AGAIN = 160, BOT = { none: 'None', rookie: 'Easy', regional: 'Medium', worlds: 'Hard' }, other = a => a === 'red' ? 'blue' : 'red', wrap = (l, v, d) => l[(l.indexOf(v) + d + l.length) % l.length];
let crew = null, page_ = null, tally = { key: '', a: 0, b: 0, tie: 0 }; // who has joined stays until the page is closed
let css; export const styles = () => css ||= new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./couch.css', import.meta.url).href; l.onload = l.onerror = ok; document.body.append(l); });
const nameOf = n => `P${n + 1}`, robotName = id => getSpec(id)?.name.split(/[,(]/)[0].trim() || id;

export async function open(app, { note = '' } = {}) { await styles(); page_?.stop(); page_ = new Join(app); await show(app, page_.el); page_.start(); if (note) app.notice(note); return page_; }
/** For tests, and for the results. */
export const current = () => ({ page: page_, crew, tally });

class Join {
  constructor(app) {
    this.app = app; this.O = Store.load(); const ids = allSpecs().map(s => s.id), first = [prefs.robot, ...ids.filter(x => x !== prefs.robot)]; crew ||= new Crew({ robots: first, autos: (app.autos || []).map(a => a.id), keep: this.O }); crew.robots = first; this.crew = crew; this.row = new Map(); this.rep = new Map(); this.lit = new Set();
    for (const p of [...crew.list]) if (p.dev.kind === 'pad' && !app.input.pads.all[p.dev.index]) crew.leave(p); // went away since
    this.cards = h('div', { class: 'cjcards' }); this.say = h('p', { class: 'cjsay', role: 'status' }); this.go = btn('Start', () => this.launch(), { ic: 'play', cls: 'go' }); this.bar = h('div', { class: 'cjbar' });
    this.el = page('On this device', () => this.back(), h('div', { class: 'body cjbody' }, this.cards, this.bar), [this.say, this.go], 'cj'); this.draw();
  }
  start() {
    const { app } = this, I = app.input; this.router = new Router(app, []).start(); this.grab = (i, on, p) => this.pad(i, on, p || I.pads.cur); I.grab = this.grab; this.onKey = e => this.key(e, true); this.offKey = e => this.key(e, false); addEventListener('keydown', this.onKey, true); addEventListener('keyup', this.offKey, true); this.timer = setInterval(() => this.tick(), 25); this.live = true;
  }
  stop() { if (!this.live) return; this.live = false; clearInterval(this.timer); removeEventListener('keydown', this.onKey, true); removeEventListener('keyup', this.offKey, true); this.app.input.grab = null; this.router.stop(); this.keep(); }
  keep() { Store.store({ ...this.crew.memory(), game: this.O.game, split: this.O.split, bots: this.O.bots, intake: this.O.intake }); }
  back() { this.stop(); import('../together.js').then(m => m.open(this.app)); }

  // ---- joining and choosing with a controller -----------------------------------------------------------------------------
  pad(i, on, p) {
    if (!on || !p) return; const q = this.crew.pad(p.index), [yes, no] = menuButtons({ pads: { cur: p } });
    if (!q) { if (i === no && i !== yes) return this.back(); if (i === yes || i === START) this.join({ kind: 'pad', index: p.index, id: p.id }); return; }
    if (i === UP || i === DOWN) this.move(q, i === UP ? -1 : 1); else if (i === LEFT || i === RIGHT) this.change(q, i === LEFT ? -1 : 1); else if (i === yes) this.press(q); else if (i === no) this.leave(q); else if (i === START) this.launch(); else if (i === 4 || i === 5) this.option('game', i === 4 ? -1 : 1); else if (i === 2) this.option('split', 1); else if (i === 3) this.option('bots', 1);
  }
  join(dev) { const p = this.crew.join(dev); if (!p) return; this.app.audio?.sfx.tick(); this.row.set(p.id, 0); this.draw(); }
  leave(p) { this.crew.leave(p); this.draw(); }
  tick() {
    if (!this.el.isConnected) return this.stop(); const I = this.app.input, now = performance.now(); if (I.grab !== this.grab) { if (this.app.busy || document.querySelector('#ui>.veil')) return; I.grab = this.grab; this.draw(); } /* letters for a number, or the set-up of an unknown controller, had it */
    for (const p of [...this.crew.list]) { if (p.dev.kind !== 'pad') continue; const g = I.pads.all[p.dev.index]; if (!g) { this.leave(p); this.app.notice('A controller was unplugged. Press a button on it to join again.'); continue; }
      let d = 0; for (const [i, v] of [[UP, 1], [DOWN, 2], [LEFT, 3], [RIGHT, 4]]) if (g.now[i] && !g.block[i]) d = v; const held = !!d; if (!d) { const [x, y] = g.ax; if (Math.max(Math.abs(x), Math.abs(y)) > .6) d = Math.abs(x) > Math.abs(y) ? x < 0 ? 3 : 4 : y < 0 ? 1 : 2; }
      const r = this.rep.get(p.id) || { d: 0, at: 0 }; if (d !== r.d) { r.d = d; r.at = now + WAIT; if (d && !held) this.dir(p, d); } else if (d && now > r.at) { r.at = now + AGAIN; this.dir(p, d); } this.rep.set(p.id, r); }
  }
  dir(p, d) { if (d < 3) this.move(p, d === 1 ? -1 : 1); else this.change(p, d === 3 ? -1 : 1); }

  // ---- the keyboard -------------------------------------------------------------------------------------------------------
  key(e, down) {
    if (document.querySelector('#ui>.veil') || e.ctrlKey || e.metaKey || e.altKey) return; this.light(e.code, down); if (!down) return; const a = document.activeElement, field = a?.matches?.('input');
    if (field || e.code === 'Tab') return; if (/^(Enter|Space)$/.test(e.code) && a?.matches('button') && a.matches(':focus-visible') && this.el.contains(a)) return; // somebody walks over the page with Tab
    const half = { Space: 'left', Enter: 'right' }[e.code], C = this.crew, T = C.typists, eat = () => { e.preventDefault(); e.stopImmediatePropagation(); a?.blur?.(); }; if (half && !T.some(p => p.dev.half === half)) { eat(); if (!e.repeat) this.join({ kind: 'keys', half }); return; }
    if (half) { eat(); if (!e.repeat) this.press(T.find(p => p.dev.half === half)); return; } const D = { KeyW: ['left', 1], KeyS: ['left', 2], KeyA: ['left', 3], KeyD: ['left', 4], ArrowUp: ['right', 1], ArrowDown: ['right', 2], ArrowLeft: ['right', 3], ArrowRight: ['right', 4] }[e.code];
    if (D) { const p = T.length === 1 ? T[0] : T.find(p => p.dev.half === D[0]); if (p) { eat(); this.dir(p, D[1]); } return; } if (e.code === 'KeyP') { eat(); return this.launch(); }
    const n = /^(?:Digit|Numpad)(\d)$/.exec(e.code)?.[1], q = T.find(p => this.rows(p)[this.row.get(p.id)]?.id === 'number'); if (q && (n || e.code === 'Backspace')) { eat(); const c = C.captain(q); c.number = n ? (c.number + n).slice(0, 5) : c.number.slice(0, -1); this.draw(); }
  }
  /** Keys light up while they are down: so two people see whether their keyboard notices all of them. */
  light(code, down) { if (down) this.lit.add(code); else this.lit.delete(code); for (const e of this.el.querySelectorAll('[data-code]')) e.classList.toggle('lit', this.lit.has(e.dataset.code)); }

  // ---- one card -----------------------------------------------------------------------------------------------------------
  rows(p) {
    const C = this.crew, cap = C.captain(p), mate = C.mate(p), R = [], who = q => nameOf(C.no(q)); if (cap === p) R.push({ id: 'robot', name: 'Robot', text: robotName(p.robot), step: d => C.stepRobot(p, d) }, { id: 'seat', name: 'Side', text: seatName(p.seat), cls: sideOfSeat(p.seat), step: d => C.stepSeat(p, d) });
    if (cap === p && GAMES[this.O.game].mode === 'match') R.push({ id: 'auto', name: 'AUTO', text: this.app.autos?.find(a => a.id === p.auto)?.name || 'Drive it yourself', step: d => C.stepAuto(p, d) });
    if (C.list.length > 1) R.push({ id: 'job', name: 'Job', text: !mate ? 'Own robot' : p.job.as === 'drive' ? `Driver, with ${who(mate)}` : `Operator, with ${who(mate)}`, step: d => C.stepJob(p, d) });
    if (mate && cap === p) R.push({ id: 'intake', name: 'Intake', text: `${who(this.O.intake === 'drive' ? p : mate)} has it`, step: () => { this.O.intake = this.O.intake === 'drive' ? 'score' : 'drive'; } });
    if (cap === p) R.push({ id: 'number', name: 'Number', text: p.number || 'Robot’s own', act: () => this.number(p), step: null }); if (p.dev.kind === 'keys' && (cap === p)) R.push({ id: 'turns', name: 'Turning', text: p.turns ? 'By itself' : 'With two keys', step: () => { p.turns = !p.turns; } });
    return R;
  }
  move(p, d) { const l = this.rows(p); this.row.set(p.id, ((this.row.get(p.id) || 0) + d + l.length) % l.length); this.draw(); }
  change(p, d) { const r = this.rows(p)[this.row.get(p.id) || 0]; if (!r?.step) return; this.stepRow(p, r.id, d); }
  stepRow(p, id, d) { const l = this.rows(p), i = l.findIndex(r => r.id === id); l[i].step(d); const m = this.rows(p), k = m.findIndex(r => r.id === id); this.row.set(p.id, Math.max(0, k)); for (const q of this.crew.list) this.row.set(q.id, Math.min(this.row.get(q.id) || 0, this.rows(q).length - 1)); this.draw(); }
  press(p) { const r = this.rows(p)[this.row.get(p.id) || 0]; if (r?.act) r.act(); else this.change(p, 1); }
  /** Team number: typed on the keyboard, or picked with the controller. */
  number(p) { const e = this.el.querySelector(`[data-p="${p.id}"] .cjnum`); if (!e) return; if (p.dev.kind === 'pad') { const I = this.app.input, g = I.pads.all[p.dev.index]; I.grab = null; I.pads.use(g); I.device = 'gamepad'; openKeys(e, this.app.pad.nav); } else e.focus(); }
  device(p) { if (p.dev.kind === 'keys') { const f = this.crew.half(p); return { ic: 'keys', t: f === 'all' ? 'Keyboard' : `Keyboard, ${f} half` }; } return { ic: 'pad', t: this.app.input.pads.all[p.dev.index]?.name || 'Controller' }; }
  /** The controls that this player will have, for the legend. */
  input(p) { const H = halves(this.O.keys), f = this.crew.half(p); return new SeatInput(this.app.input, { dev: p.dev, kb: f && f !== 'all' ? H[f] : null, as: p.job === 'own' ? 'own' : p.job.as, intake: this.O.intake }); }
  card(p) {
    const C = this.crew, n = C.no(p), cap = C.captain(p), mate = C.mate(p), D = this.device(p), at = this.row.get(p.id) || 0, half = C.half(p), arrow = (r, d) => h('button', { type: 'button', class: 'cjar', tabindex: '-1', 'aria-label': `${r.name}: ${d < 0 ? 'previous' : 'next'}`, onclick: () => this.stepRow(p, r.id, d) }, icon(d < 0 ? 'back' : 'next', 20));
    const row = (r, i) => h('div', { class: `cjrow ${i === at ? 'on' : ''} ${r.cls || ''}`, 'data-row': r.id, onpointerdown: () => { this.row.set(p.id, i); for (const [j, x] of [...el.querySelectorAll('.cjrow')].entries()) x.classList.toggle('on', j === i); } }, h('span', {}, r.name), r.id === 'number' ? h('input', { class: 'cjnum', type: 'text', inputmode: 'numeric', maxlength: '5', 'aria-label': `Team number of ${nameOf(n)}`, placeholder: 'Robot’s own', value: p.number, oninput: e => { p.number = e.target.value = e.target.value.replace(/\D/g, '').slice(0, 5); } }) : [arrow(r, -1), h('b', {}, r.text), arrow(r, 1)]);
    const keys = buttonsOf(this.input(p), getSpec(cap.robot)); const el = h('section', { class: `cjcard ${cap === p ? '' : 'mate'}`, 'data-p': String(p.id), 'aria-label': `Player ${n + 1}`, style: { '--pc': COLOURS[n] } },
      h('header', {}, h('b', { class: 'cpn', style: { '--pc': COLOURS[n] } }, nameOf(n)), h('span', {}, icon(D.ic, 22), D.t), h('button', { type: 'button', class: 'cjout', 'aria-label': `Player ${n + 1} leaves`, onclick: () => this.leave(p) }, 'Leave')),
      h('div', { class: 'cjtop' }, robotPic(cap.robot), h('div', {}, h('b', {}, robotName(cap.robot)), h('small', { class: sideOfSeat(cap.seat) }, seatName(cap.seat)), mate && h('small', {}, p === cap ? `${nameOf(n)} drives, ${nameOf(C.no(mate))} scores` : `${nameOf(C.no(cap))} drives, ${nameOf(n)} scores`))),
      h('div', { class: 'cjrows' }, this.rows(p).map(row)), h('div', { class: 'cjkeys' }, legendRow(keys.slice(0, 7)), half && half !== 'all' && h('button', { type: 'button', class: 'cjlink', onclick: () => this.keysSheet(half) }, 'Change these keys')));
    return el;
  }
  /** The place of the next one. */
  empty(n) { const T = this.crew.typists, L = !T.some(p => p.dev.half === 'left'), R = !T.some(p => p.dev.half === 'right'), pad = this.brand(), k = (t, c) => h('b', { class: 'kk', 'data-code': c }, t);
    return h('section', { class: 'cjcard none', 'aria-label': `Place for player ${n + 1}`, style: { '--pc': COLOURS[n] } }, h('b', { class: 'cpn', style: { '--pc': COLOURS[n] } }, nameOf(n)), h('p', { class: 'cjbig' }, 'Press ', glyph(menuButtons(pad)[0], pad), !pad.pads.cur && [' or ', glyph(0, { pads: { cur: { brand: 'ps' } } })], ' on a controller'), (L || R) && h('p', {}, 'or ', L && k('Space', 'Space'), L && R && ' or ', R && k('Enter', 'Enter'), ' on the keyboard', T.length ? '. Two people then share it, half each.' : '.')); }
  /** Pictures of the buttons as on the controller used last. */
  brand() { const I = this.app.input; return { pads: { cur: I.pads.cur || null } }; }
  bots() { return GAMES[this.O.game].needs ? 'none' : this.O.bots; }
  option(k, d) { const O = this.O; if (k === 'game') O.game = wrap(Object.keys(GAMES), O.game, d); else if (k === 'split') O.split = !O.split; else if (!GAMES[O.game].needs) O.bots = wrap(Store.BOTS, O.bots, d); this.draw(); }
  /** Why it cannot start yet, or ''. */
  why() { const C = this.crew, G = GAMES[this.O.game], l = C.list.length; if (l < 2) return l ? 'One more person has to join.' : 'Everybody presses a button to join.'; const bad = G.needs && C.crews.find(c => !canEmpty(getSpec(c.cap.robot))); return bad ? `${robotName(bad.cap.robot)} cannot empty a FLOWER. ${nameOf(C.no(bad.cap))} needs another robot for this game.` : ''; }
  draw() {
    const C = this.crew, O = this.O, G = GAMES[O.game], n = C.list.length, why = this.why(), B = this.brand(), g = (i, pre = '') => n && C.list.some(p => p.dev.kind === 'pad') ? h('span', { class: 'cjg' }, pre, glyph(i, B)) : null, seg = (label, opts, v, k, gl) => { const e = segmented(label, opts, v, x => { O[k] = k === 'split' ? x === 'true' || x === true : x; this.draw(); }); for (const b of e.querySelectorAll('button')) b.tabIndex = 0; e.querySelector('.lab').append(...gl.filter(Boolean)); return e; };
    const open = n < MAX ? Array.from({ length: Math.max(1, 2 - n) }, (_, i) => this.empty(n + i)) : []; this.cards.dataset.n = String(n + open.length); this.cards.replaceChildren(...C.list.map(p => this.card(p)), ...open);
    const bots = seg('Other robots', Store.BOTS.map(b => [b, BOT[b]]), this.bots(), 'bots', [g(3)]); if (G.needs) { bots.classList.add('off'); for (const b of bots.querySelectorAll('button')) b.disabled = true; }
    this.bar.replaceChildren(seg('Game', Object.values(GAMES).map(x => [x.id, x.name]), O.game, 'game', [g(4), g(5)]), seg('Picture', [[false, 'One for all'], [true, 'Split screen']], O.split, 'split', [g(2)]), bots, h('p', { class: 'hint' }, G.line));
    this.go.disabled = !!why; this.say.textContent = why || this.line(); this.go.querySelector('.cjg')?.remove(); const s = g(START) || (n && C.typists.length ? h('b', { class: 'kk cjg' }, 'P') : null); if (s && !why) this.go.append(s);
  }
  /** Who plays with whom, in one line. */
  line() { const C = this.crew, side = a => C.crews.filter(c => sideOfSeat(c.cap.seat) === a).flatMap(c => c.players).map(p => nameOf(C.no(p))).join(' and '); return C.rivals ? `${side('red')} against ${side('blue')}` : `${side('red') || side('blue')} together`; }
  keysSheet(half) {
    const { app } = this, body = h('div', { class: 'grp' }), draw = () => { const H = halves(this.O.keys); body.replaceChildren(h('p', { class: 'hint' }, 'Select a key, then press the new one. Hold all your keys down together on the join page: those that light up are the ones your keyboard notices.'), h('div', { class: 'binds' }, SHOWN.map(a => { const b = h('button', { type: 'button', onclick: () => { b.classList.add('wait'); b.textContent = 'Press a key'; app.input.capture = { kind: 'kb', refuse: (c, k) => { const w = c === 'KeyP' ? 'P is for pause.' : refuse(prefs.kb, 'none', c, k); if (w) app.notice(w); return !!w; }, done: c => { if (c !== 'Escape') { const n = rekey(halves(this.O.keys), half, a, c), out = {}; for (const f of ['left', 'right']) { out[f] = {}; for (const x of SHOWN) if (n[f][x][0]) out[f][x] = n[f][x][0]; } Store.store({ keys: out }); } draw(); } }; } }, keyName(H[half][a][0])); return h('div', { class: 'bind' }, h('span', {}, ACTIONS[a]), b); })), btn('Back to the usual keys', () => { Store.store({ keys: { left: {}, right: {} } }); draw(); }, { cls: 'flat' })); };
    draw(); sheet(`Keys, ${half} half`, body, null, () => { app.input.capture = null; this.draw(); });
  }

  // ---- and go ------------------------------------------------------------------------------------------------------------
  launch() { const w = this.why(); if (w) return this.app.notice(w); if (this.app.busy) return; const cfg = this.config(); this.stop(); this.app.play(cfg); }
  config() {
    const { O, app } = this, C = this.crew, G = GAMES[O.game], bots = this.bots(), spec = id => withVariant(getSpec(id), prefs.variant[id]), H = halves(O.keys), used = new Set(C.crews.map(c => c.cap.robot)), bag = allSpecs().map(s => s.id).sort(() => Math.random() - .5).sort((a, b) => used.has(a) - used.has(b));
    const robots = C.crews.map(c => ({ spec: spec(c.cap.robot), alliance: sideOfSeat(c.cap.seat), slot: slotOf(c.cap.seat), controller: 'player', auto: c.cap.auto, plate: c.cap.number || undefined })); let k = 0;
    if (bots !== 'none') for (const s of SEATS) if (C.free(s)) robots.push({ spec: spec(bag[k++ % bag.length]), alliance: sideOfSeat(s), slot: slotOf(s), controller: 'bot', bot: { level: bots, style: 'offense' } });
    const crews = C.crews.map((c, i) => ({ camera: this.cams?.[i], players: c.players.map(p => { const f = C.half(p); return { id: p.id, name: nameOf(C.no(p)), colour: COLOURS[C.no(p)], dev: p.dev, kb: f && f !== 'all' ? H[f] : null, as: p.job === 'own' ? 'own' : p.job.as, intake: O.intake, turns: p.turns }; }) }));
    return { make: makePlay, near: true, mode: G.mode, noReset: !!G.now, title: 'Together', robots, seed: Math.random() * 1e9 | 0, couch: { robots: crews.length, sharp: crews.length < 3 ? crews.length : 0, crews, split: O.split, game: O.game, onSplit: v => { O.split = v; Store.store({ split: v }); } }, leaveLabel: 'Change players or game', onLeave: () => open(app), onEnd: s => results(app, s, { again, back: open, count }), more: a => [crews.length > 1 && btn(a.session.split ? 'One picture for all' : 'Split screen', () => { a.session.setSplit(!a.session.split); a.resume(); }, { ic: 'split' })] };
  }
}
/** Once more with the same people. swap: everybody changes sides. */
export function again(app, swap = false) { if (swap) for (const c of crew.crews) c.cap.seat = Crew.swap(c.cap.seat); const j = new Join(app), w = j.why(); if (w) { open(app, { note: w }); return; } j.keep(); app.play(j.config()); }
/** Wins of the people who play now, over all matches since they joined. side: who won, or null. */
function count(s, side) {
  const team = a => s.seats.filter(x => x.me.alliance === a).flatMap(x => x.crew.players.map(p => p.id)).sort().join(), A = s.sides[0], first = Math.min(...s.people.map((_, i) => s.playerOf(s.people[i]).id)), mine = s.sides.find(a => team(a).split(',').includes(String(first))) || A, key = [team('red'), team('blue')].sort().join('|');
  if (key !== tally.key) tally = { key, a: 0, b: 0, tie: 0, mine }; if (!side) tally.tie++; else if (side === mine) tally.a++; else tally.b++; return { a: tally.a, b: tally.b, tie: tally.tie, mine };
}
