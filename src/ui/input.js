// Keyboard, gamepad and touch merged into one robot command. World frame: yaw 0 = +x, CCW positive.
import { TRIM } from '../shared/constants.js';
import { prefs } from './store.js';
import { CTRL_OK, uses } from './saved.js';
import { Pads } from './pad/pads.js';
import { Binds, radial, curve } from './pad/feel.js';
import { AXES, BACK, buttonName } from './pad/layouts.js';
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a = -1, b = 1) => v < a ? a : v > b ? b : v;
const HOLD = ['up', 'down', 'left', 'right', 'turnL', 'turnR', 'slow', 'shoot', 'reverse', 'intakeHold', 'flower', 'hoodUp', 'hoodDown', 'turretL', 'turretR', 'rpmUp', 'rpmDown', 'spin'];
/** Held or tapped, both count: even a tap shorter than one picture must arrive. */
const TAPS = ['spin', 'flower'];

const ASSIST = .45, FACE_AT = .55; // rad around the CELL in which hand aiming hands over to auto-aim; stick push from which the robot turns to where it goes
export class Input {
  /** part: one player's share of the controls (ui/couch/inputs.js). It listens to nothing itself: the main input hands it what belongs to it. */
  constructor({ part = false } = {}) {
    this.keys = new Set(); this.fromDrive = new Set(); this.active = false; this.listeners = {}; this.capture = null; this.dev = 'keyboard';
    this.touch = { lx: 0, ly: 0, rx: 0, ry: 0, fx: 0, fy: 0, hold: {}, burst: 0, aim: null, shot: null };
    this.smooth = { x: 0, y: 0, t: 0 }; this.rpmTrim = 0;
    this.padHold = {}; this.padAxes = { x: 0, y: 0, t: 0 }; this.stickL = [0, 0]; this.stickR = [0, 0]; this.tapped = new Set(); this.binds = new Binds(HOLD, TAPS); /** set by the menus and the test page: (button, down) */ this.menu = this.grab = null; /** set while people share this device: gets the keys, and all pads */ this.couch = null; if (part) return void this.resetToggles();
    this.pads = new Pads(prefs, { edge: (i, on) => this.padEdge(i, on), release: () => { this.binds.clear(); for (const a in this.padHold) this.padHold[a] = false; }, connect: p => this.fire('padconnect', p), lost: (p, mine) => this.fire('padlost', { pad: p, mine }), use: p => this.fire('pad', p), active: () => { this.device = 'gamepad'; } });
    this.resetToggles();
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => { this.keys.clear(); this.fromDrive.clear(); this.couch?.clear(); });
    for (const t of ['gamepadconnected', 'gamepaddisconnected']) addEventListener(t, () => this.readPad()); // the event only means: look again
  }
  /** keyboard, touch or gamepad: whichever was used last. Prompts follow it. */
  get device() { return this.dev; }
  set device(d) { if (d === this.dev) return; this.dev = d; this.fire('device', d); }
  /** True while keys and buttons drive the robot. */
  get active() { return this.on_; }
  set active(v) { v = !!v; if (v === this.on_) return; this.on_ = v; this.binds?.clear(); for (const a in this.padHold) this.padHold[a] = false; this.pads?.guard(); this.couch?.clear(); } // what is held now belonged to the other screen
  /** The intake runs from the start; it stops by itself at four balls (prefs.stopFull). */
  resetToggles() { this.full = false; this.toggles = { intake: true, aim: true }; this.tapped.clear(); this.rpmTrim = 0; Object.assign(this.touch, { burst: 0, aim: null, shot: null }); }
  on(name, fn) { (this.listeners[name] ||= []).push(fn); }
  fire(name, arg) { for (const f of this.listeners[name] || []) f(arg); this.any?.(name, arg); }

  key(e, down) {
    if (this.capture?.kind === 'kb' && down) { e.preventDefault(); const c = this.capture; if (c.refuse?.(e.code, e.key)) return; /* it says why and goes on waiting */ this.capture = null; c.done(e.code); return; }
    learn(e); // Letting go always counts: also in a pause, under Alt or in a text field, or the robot would drive on by itself. A Mac does not tell about keys let go under Command.
    const was = this.fromDrive.has(e.code) && !(down && !e.repeat); if (!down || !was) this.fromDrive.delete(e.code); if (down && this.active) this.fromDrive.add(e.code);
    if (!down) { this.keys.delete(e.code); this.couch?.up(e.code); } if (e.key === 'Meta' || e.metaKey) { this.keys.clear(); this.couch?.clear(); return; }
    if (!this.active) { if (was) e.preventDefault(); return; } // still held from driving: letting go of Space must not press the button that the results have in focus
    if (e.target.closest?.('input,select,textarea')) return;
    // Ctrl and Alt work as keys of the game once they are bound. Together with Ctrl, letters and digits still belong to the browser (Ctrl + R loads the page again), arrows and Space to the game.
    if (!/^(Control|Alt)/.test(e.code) && (e.ctrlKey && !(uses(prefs.kb, 'Control') && CTRL_OK.test(e.code)) || e.altKey && !uses(prefs.kb, 'Alt'))) { if (down && this.keys.has(e.code)) e.preventDefault(); return; }
    if (e.key === '/' || e.key === "'") e.preventDefault(); // Firefox opens its search bar, which would take the keyboard away
    if (this.couch) return this.couch.key(e, down);
    const act = Object.keys(prefs.kb).filter(a => prefs.kb[a].includes(e.code));
    if (!act.length) return;
    // Space / Enter on a focused button would also click it while driving.
    e.preventDefault(); if (document.activeElement !== document.body) document.activeElement?.blur?.();
    this.device = 'keyboard';
    if (down) { if (!this.keys.has(e.code) && !e.repeat) act.forEach(a => this.press(a)); this.keys.add(e.code); } else this.keys.delete(e.code);
  }
  /** One-shot actions and toggles, from any device. */
  press(a) {
    if (a === 'intake' && this.toggles.intake && this.full && prefs.stopFull) this.fire('intakefull'); // it stands still because the robot is full: whoever presses now wants it to run, not to switch it off
    else if (a in this.toggles) { this.toggles[a] = !this.toggles[a]; if (a === 'aim') this.rpmTrim = 0; this.fire('toggle', a); }
    else if (TAPS.includes(a)) this.tapped.add(a); else if (!HOLD.includes(a)) this.fire(a);
  }
  /** The keys in use. */
  get kb() { return prefs.kb; }
  held(a) { return (this.kb[a] || []).some(k => this.keys.has(k)) || !!this.touch.hold[a] || !!this.padHold?.[a]; }

  /** Held, or tapped since the last time somebody asked. */
  down(a) { const t = this.tapped.delete(a); return this.held(a) || t; }

  // ---- gamepad: everything about pads themselves is in ./pad/
  readPad(t = performance.now()) { this.pads.driving = !!this.active; this.binds.sync(this.gp); this.pads.update(t, !globalThis.document?.hasFocus || document.hasFocus()); if (this.capture?.axis && this.pads.cur) this.captureAxis(this.pads.cur); }
  /** The bindings in use: the player's, or those of a pad with fewer controls. */
  get gp() { return this.pads.cur?.binds || prefs.gp; }
  /** One stick only: the robot turns to where it drives, as with the touch stick. */
  get oneStick() { return this.dev === 'gamepad' && !!this.pads.cur?.one; }
  padEdge(i, on) {
    if (this.capture?.kind === 'gp') { if (!this.capture.axis) this.capturePad(i, on); return; }
    if (this.grab) this.grab(i, on); else if (this.active) this.binds.edge(i, on, a => this.press(a)); else this.menu?.(i, on);
  }
  /** Waiting for a new binding: Back waits for a second button, any other counts at once. */
  capturePad(i, on) { const c = this.capture, done = b => { this.capture = null; c.done(b); }; if (on) { if (i === BACK) c.back = true; else done(c.back && this.pads.down(BACK) ? `b${BACK}+b${i}` : 'b' + i); } else if (i === BACK && c.back) done('b' + BACK); }
  captureAxis(p) { const c = this.capture; c.rest ||= [...p.ax]; const i = p.ax.findIndex((v, k) => Math.abs(v) > .7 && Math.abs(v - c.rest[k]) > .4); if (i >= 0) { this.capture = null; c.done('a' + i); } }
  /** The sticks as drive and turn, after dead zone, curve, speed and turning round. Called for each command. */
  padSticks() {
    const P = prefs.pad, p = this.pads.cur, G = this.padAxes; G.x = G.y = G.t = 0; if (!p || !this.active || this.pads.asleep) return G;
    radial(p.ax[0], p.ax[1], P.dzL ?? prefs.deadzone, this.stickL); radial(p.ax[2], p.ax[3], P.dzR ?? prefs.deadzone, this.stickR);
    const b = this.gp, ax = b => { let i = +(b || 'a0').slice(1); if (P.swap && !p.one) i ^= 2; return i > 1 ? this.stickR[i - 2] : this.stickL[i]; };
    let x = b.axX ? ax(b.axX) : 0, y = b.axY ? -ax(b.axY) : 0; const m = Math.min(1, Math.hypot(x, y)), k = m ? curve(m, P.curveD ?? prefs.expo) * P.speed / Math.hypot(x, y) : 0;
    G.x = x * k * (P.invX ? -1 : 1); G.y = y * k * (P.invY ? -1 : 1); G.t = curve(b.axTurn ? ax(b.axTurn) : 0, P.curveT ?? prefs.expo) * P.turn * (P.invT ? -1 : 1); return G;
  }
  /** What to call a binding on the pad in use. */
  name(b) { return padName(b, this.pads.cur?.brand, this.pads.cur); }
  rumble(strong = 0.5, ms = 120, kick = false) {
    if (!prefs.rumble) return;
    try { if (this.device === 'gamepad') this.pads.rumble(strong, ms, kick); else if (this.device === 'touch') navigator.vibrate?.(Math.min(40, ms * strong * .4)); } catch {}
  }
  /**
   * Build the robot command.
   * ctx: { yaw (robot), heading (world yaw that "up" on the stick means; null = robot-centric), tank, full,
   *   and for touch: rate (yaw speed), held (balls), busy (it works at a FLOWER by itself), launch (launcher yaw on the robot), goal (world yaw to the CELL) }
   */
  poll(dt, ctx) {
    this.full = !!ctx.full; this.readPad(); if (this.active) this.binds.held(this.padHold); else for (const a in this.padHold) this.padHold[a] = false;
    const h = a => this.held(a) ? 1 : 0, T = this.touch, G = this.padSticks(), bend = v => curve(v, prefs.expo), tm = Math.hypot(T.lx, T.ly), tk = tm ? bend(tm) / tm : 0;
    let x = clamp(h('right') - h('left') + T.lx * tk + G.x), y = clamp(h('up') - h('down') + T.ly * tk + G.y), t = clamp(h('turnR') - h('turnL') + bend(T.rx) + G.t);
    // Keys are on/off; ease them so a tap is a nudge, as on a real stick.
    const k = this.device === 'keyboard' ? Math.min(1, dt * 11) : 1, s = this.smooth;
    s.x += (x - s.x) * k; s.y += (y - s.y) * k; s.t += (t - s.t) * (this.device === 'keyboard' ? Math.min(1, dt * 14) : 1);
    for (const a of ['x', 'y', 't']) if (Math.abs(s[a]) < 0.004) s[a] = 0;
    x = s.x; y = s.y; t = s.t * prefs.turnRate;
    if (h('slow')) { const s = this.device === 'gamepad' ? prefs.pad.slow : .4; x *= s; y *= s; t *= s * 1.125; }
    let fwd, strafe;
    if (ctx.tank) { fwd = y; strafe = 0; t = clamp(t + x * prefs.turnRate * .9); }
    else if (ctx.heading == null) { fwd = y; strafe = x; }
    else {
      const a = ctx.heading, b = ctx.yaw; // up = (cos a, -sin a), right = (sin a, cos a) in (x,z)
      const wx = y * Math.cos(a) + x * Math.sin(a), wz = -y * Math.sin(a) + x * Math.cos(a);
      fwd = wx * Math.cos(b) - wz * Math.sin(b); strafe = wx * Math.sin(b) + wz * Math.cos(b);
    }
    // ---- touch: point the robot instead of steering it. Directions are the ones seen on screen.
    const one = this.oneStick && !ctx.tank && ctx.heading == null; if (one) { t = clamp(t + x * prefs.turnRate); strafe = 0; }
    if (T.burst && (!ctx.held || performance.now() - T.burst > 5000)) { T.burst = 0; T.shot = null; } // one tap fires everything on board
    let face = null, hand = null, lob = 0; const solo = this.oneStick, on = this.device === 'touch' || solo, X = solo ? x : T.lx, Y = solo ? y : T.ly, dir = (a, b) => (ctx.heading ?? ctx.yaw) - Math.atan2(a, b), lm = Math.min(1, Math.hypot(X, Y));
    if (on) {
      hand = T.aim ? T.aim.r > 0 && T.aim : T.burst && T.shot; if (hand && Math.abs(wrap(dir(hand.x, hand.y) - ctx.goal)) < ASSIST) hand = null; // aiming near the CELL: auto-aim finishes it
      if (hand) { face = dir(hand.x, hand.y) - ctx.launch; lob = (hand.r - .6) * 1500; }
      else if (Math.hypot(T.fx, T.fy) > .3) { if (ctx.heading == null) t = clamp(t + bend(T.fx) * prefs.turnRate); else face = dir(T.fx, T.fy); }
      if (ctx.heading != null && lm > .12) {
        const d = dir(X, Y);
        if (ctx.tank) { // no sideways wheels: turn towards the thumb and go; straight back means reverse
          const e = wrap(d - ctx.yaw); this.back = Math.abs(e) > (this.back ? 1.9 : 2.5); t = 0; fwd = lm * (this.back ? Math.min(0, Math.cos(e)) : Math.max(0, Math.cos(e)) ** 2) * (h('slow') && !solo ? .4 : 1); strafe = 0; if (face == null) face = this.back ? d + Math.PI : d;
        } else if (face == null && (prefs.autoFace || solo) && lm > (solo ? .3 : FACE_AT) && !T.hold.flower && !ctx.busy) face = d; // a gentle push slides sideways without turning
      } else this.back = false;
    }
    const e = face == null ? 0 : wrap(face - ctx.yaw), ft = Math.abs(e) < .03 ? 0 : clamp(2.4 * e - .2 * (ctx.rate || 0));
    const m = Math.max(1, Math.abs(fwd), Math.abs(strafe));
    const most = this.toggles.aim ? TRIM.rpm : 800, fine = h('slow') ? .4 : 1; this.rpmTrim = clamp(this.rpmTrim + (h('rpmUp') - h('rpmDown')) * dt * (this.toggles.aim ? 120 : 400), -most, most); // auto-aim can only be nudged
    const slewIn = h('reverse') ? -1 : (this.toggles.intake && !(ctx.full && prefs.stopFull) || h('intakeHold')) ? 1 : 0;
    const shoot = !!h('shoot') || !!T.burst; return { fwd: fwd / m, strafe: strafe / m, turn: face == null ? clamp(-t) : ft, intake: slewIn, shoot, spin: shoot || !!T.aim?.r, autoAim: this.toggles.aim && !hand,
      turret: (h('turretL') - h('turretR')) * fine, hood: (h('hoodUp') - h('hoodDown')) * fine, flower: this.down('flower'), rpmTrim: clamp(this.rpmTrim + lob, -1200, 1200) };
  }
}
const NAMES = { Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', AltRight: 'Right Alt', ArrowLeft: 'Left arrow', ArrowRight: 'Right arrow', ArrowUp: 'Up arrow', ArrowDown: 'Down arrow', Escape: 'Esc', Equal: '+', Minus: '−', Backspace: 'Backspace' };
/** What is printed on the keys of this keyboard: a French one has A where others have Q. Known once a key was pressed, or at once where the browser tells. */
const PRINTED = {}, latin = (c, k) => { if (/^Key[A-Z]$/.test(c) && /^[a-z]$/i.test(k || '')) PRINTED[c] = k.toUpperCase(); };
const learn = e => { if (!e.ctrlKey && !e.altKey && !e.metaKey) latin(e.code, e.key); };
try { globalThis.navigator?.keyboard?.getLayoutMap?.().then(m => { for (const [c, k] of m) latin(c, k); }, () => {}); } catch {}
export const keyName = c => NAMES[c] || PRINTED[c] || c?.replace(/^(Key|Digit)/, '') || 'None';
/** A pad binding in words: 'b7' is RT or R2, 'b8+b0' is View + A. */
export const padName = (b, brand = 'xbox', p = null) => { if (!b) return 'None'; if (b[0] === 'a') return AXES[+b.slice(1)] || 'Axis ' + b.slice(1); return b.split('+').map(x => buttonName(+x.slice(1), prefs.pad.names === 'auto' ? brand : prefs.pad.names, { flipAB: prefs.flipAB, flipXY: prefs.flipXY, aFirst: p?.aFirst, back: p?.back, start: p?.start })).join(' + '); };
