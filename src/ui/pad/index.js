// Joins the pads to the game: what happens when one appears, disappears or is swapped, the prompts on the match display, and the offer to set up an unknown one.
import { h } from '../dom.js';
import { prefs } from '../store.js';
import { Nav } from './nav.js';
import { forAction, stick } from './glyph.js';
import { openSetup } from './setup.js';
import { loadDb, dbReady } from './layouts.js';
import { buttonName } from '../flower.js';
import { hasWheel } from '../spin.js';
import { keyName } from '../input.js';

export class PadUI {
  constructor(app) {
    this.app = app; this.input = app.input; this.nav = new Nav(app); const I = this.input;
    I.on('padconnect', p => this.connected(p)); I.on('padlost', e => this.lost(e)); I.on('device', d => this.device(d)); I.on('pad', () => { this.key = ''; });
    I.on('skip', () => { const s = app.session; if (!s) return; if (s.bar) s.skipAuto(); else if (s.coach && !s.coach.over) s.coach.end(true); });
  }
  say(t) { const s = this.app.session; if (s && this.app.screen === 'play' && !this.app.overlay) s.hud.toast(t, '', 3200); else this.app.notice(t); }
  /** Once a frame, before the game reads its commands. */
  tick() { const now = performance.now(); this.input.readPad(now); this.nav.tick(now); this.hints(); }

  // ---- coming and going -------------------------------------------------------------------------------------------------
  async connected(p) {
    const I = this.input; if (p.how === 'guess' && !dbReady()) { const quiet = () => {}; I.grab ||= quiet; const ok = await loadDb(); if (I.grab === quiet) I.grab = null; if (ok) I.pads.reload(); } p = I.pads.all[p.index]; if (!p) return; // the big table of layouts comes only for a pad that needs it; until then its buttons do nothing
    const A = this.app; if (A.session?.padBack?.(p)) return; while (A.busy || !A.screen) { await new Promise(r => setTimeout(r, 200)); if (this.input.pads.all[p.index] !== p) return; }
    if (this.wait && this.wait === A.overlay) { this.go(); return; } this.key = ''; if (!this.input.pads.many) this.say(`${p.name} connected`); /* the join page shows it by itself */
    if (p.how !== 'guess' || prefs.pad.maps[p.id] || p !== this.input.pads.cur) return; if (this.nav.driving) { if (A.session?.online) return this.say('This controller is new to the game, so buttons may be mixed up. Settings, Controller sets them up.'); A.pause(); } openSetup(A, { fresh: true });
  }
  lost({ pad, mine }) {
    const A = this.app, s = A.session; if (s?.padLost?.(pad)) return; if (!mine || !s || A.screen !== 'play') { if (mine) this.say(`${pad.name} disconnected`); return; }
    if (this.input.device !== 'gamepad') return this.say(`${pad.name} disconnected`);
    if (s.online) return this.say(`${pad.name} disconnected. The match goes on, the keyboard works too.`);
    if (A.overlay) return; A.pause(); if (!A.overlay) return; this.wait = A.overlay; const t = 'Controller disconnected'; A.overlay.querySelector('h2').textContent = t; A.overlay.querySelector('.sheet').setAttribute('aria-label', t);
    A.overlay.querySelector('.body').prepend(h('p', { class: 'hint padlost', role: 'alert' }, 'Plug it in again, or press a button on it, and the match goes on. You can also resume with the keyboard.'));
  }
  /** Back again: three seconds to get your thumbs on it. */
  go() {
    const A = this.app, s = A.session, o = this.wait; this.wait = null; if (!s) return; A.closeSettings?.(); o.hidden = true; let n = 3; const step = () => { if (A.session !== s || A.overlay !== o) return; if (!this.input.pads.cur) { o.hidden = false; this.wait = o; return; } if (!n) { s.hud.say('Go', null, 500); A.resume(); return; } s.hud.say(String(n--), null, 0); A.audio.sfx.tick(); setTimeout(step, 700); }; step();
  }
  /** Touch controls step aside for a pad, and come back with a touch. */
  device(d) {
    const s = this.app.session; document.documentElement.dataset.device = d; this.key = ''; if (!s?.touch) return; s.hud.root.classList.toggle('onpad', d === 'gamepad'); const T = this.input.touch; T.hold = {}; Object.assign(T, { lx: 0, ly: 0, rx: 0, ry: 0, fx: 0, fy: 0, burst: 0, aim: null });
    if (d === 'touch' && !prefs.allButtons) this.input.toggles.intake = true; // there is no intake button on the glass, so it runs by itself there
    s.touch.place();
  }

  // ---- prompts while driving ----------------------------------------------------------------------------------------------
  /** Main buttons or keys, in practice and until a match is under way. */
  hints() {
    const s = this.app.session, m = s?.sim?.match, pad = this.input.device === 'gamepad' && !!this.input.pads.cur, on = !!s && this.app.screen === 'play' && (pad ? prefs.pad.hints : this.input.device === 'keyboard' && prefs.keyHints && !s.touch) && !s.cfg?.watch && !s.cfg?.couch && !s.bare && !this.app.overlay && (s.practice || m.phase === 'pre' || m.phase === 'auto' || m.phase === 'transition' || m.phase === 'teleop' && m.clock > 100);
    if (!on) { if (this.box) { this.box.remove(); this.box = null; this.key = ''; } return; } if (this.box && this.box.parentElement === s.hud.root && this.key && ((this.n = (this.n || 0) + 1) % 15 || this.key === this.sig())) return;
    this.key = this.sig(); this.box?.remove(); const f = buttonName(s.me.spec), wheel = hasWheel(s.me.spec) && ['spin', 'Spin up'], main = [['shoot', 'Shoot'], wheel, f && ['flower', f === 'FLOWER' ? 'Empty FLOWER' : f], ['nectar', 'Ask for NECTAR']], L = [...main, ['reverse', 'Reverse intake'], pad && ['intake', 'Intake on / off'], ['slow', 'Slow'], ['pause', 'Pause']].filter(Boolean), B = this.input.gp, side = b => (+(b || 'a0').slice(1) > 1) !== prefs.pad.swap ? 'R' : 'L';
    if (!pad) { const K = l => h('span', { class: 'gks' }, l.map(a => this.input.kb[a]?.[0]).filter(Boolean).map(c => h('span', { class: 'gk' }, keyName(c).replace(/ arrow$/, '').replace(/^(Left|Right) (?=\w{3})/, '')))), row = (g, t) => g.childNodes.length ? h('div', {}, h('dt', {}, g), h('dd', {}, t)) : null; this.box = h('dl', { class: 'padhints keys' }, row(K(['up', 'left', 'down', 'right']), 'Drive'), row(K(['turnL', 'turnR']), 'Turn'), L.map(([a, t]) => row(K([a]), t))); s.hud.root.append(this.box); return; }
    this.box = h('dl', { class: 'padhints' }, h('div', {}, h('dt', {}, stick(side(B.axY))), h('dd', {}, 'Drive')), h('div', {}, h('dt', {}, stick(side(B.axTurn))), h('dd', {}, 'Turn')), L.map(([a, t]) => { const g = forAction(a, this.input); return g && h('div', {}, h('dt', {}, g), h('dd', {}, t)); })); s.hud.root.append(this.box);
  }
  sig() { const p = this.input.pads.cur; let k = (p?.brand || '') + prefs.pad.names + prefs.flipAB + prefs.flipXY + prefs.pad.swap; const B = this.input.gp; for (const a in B) k += B[a]; if (this.input.device === 'keyboard') k += JSON.stringify(this.input.kb); return k; }
}
