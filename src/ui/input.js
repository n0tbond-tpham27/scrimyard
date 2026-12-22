// Keyboard, gamepad and touch merged into one robot command. World frame: yaw 0 = +x, CCW positive.
import { prefs } from './store.js';
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a = -1, b = 1) => v < a ? a : v > b ? b : v;
const HOLD = ['up', 'down', 'left', 'right', 'turnL', 'turnR', 'slow', 'shoot', 'reverse', 'intakeHold', 'flower', 'hoodUp', 'hoodDown', 'turretL', 'turretR', 'rpmUp', 'rpmDown'];

const ASSIST = .45, FACE_AT = .55; // rad around the CELL in which hand aiming hands over to auto-aim; stick push from which the robot turns to where it goes
export class Input {
  constructor() {
    this.keys = new Set(); this.active = false; this.listeners = {}; this.capture = null; this.device = 'keyboard';
    this.touch = { lx: 0, ly: 0, rx: 0, ry: 0, fx: 0, fy: 0, hold: {}, burst: 0, aim: null, shot: null };
    this.smooth = { x: 0, y: 0, t: 0 }; this.rpmTrim = 0; this.pad = null; this.padPrev = [];
    this.resetToggles();
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('gamepadconnected', e => { this.pad = e.gamepad.index; this.fire('padconnect', e.gamepad.id); });
    addEventListener('gamepaddisconnected', () => { this.pad = null; this.fire('padlost'); });
  }
  resetToggles(auto = false) { this.toggles = { intake: auto, aim: true, spin: false }; this.rpmTrim = 0; Object.assign(this.touch, { burst: 0, aim: null, shot: null }); }
  on(name, fn) { (this.listeners[name] ||= []).push(fn); }
  fire(name, arg) { for (const f of this.listeners[name] || []) f(arg); this.any?.(name, arg); }

  key(e, down) {
    if (this.capture?.kind === 'kb' && down) { e.preventDefault(); const c = this.capture; this.capture = null; c.done(e.code); return; }
    if (!this.active) return;
    if (e.target.closest?.('input,select,textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
    const act = Object.keys(prefs.kb).filter(a => prefs.kb[a].includes(e.code));
    if (!act.length) return;
    // Space / Enter on a focused button would also click it while driving.
    e.preventDefault(); if (document.activeElement !== document.body) document.activeElement?.blur?.();
    this.device = 'keyboard';
    if (down) { if (!this.keys.has(e.code) && !e.repeat) act.forEach(a => this.press(a)); this.keys.add(e.code); } else this.keys.delete(e.code);
  }
  /** One-shot actions and toggles, from any device. */
  press(a) {
    if (a in this.toggles) { this.toggles[a] = !this.toggles[a]; this.fire('toggle', a); }
    else if (!HOLD.includes(a)) this.fire(a);
  }
  held(a) { return (prefs.kb[a] || []).some(k => this.keys.has(k)) || !!this.touch.hold[a] || !!this.padHold?.[a]; }

  readPad() {
    this.padHold = {}; let gp = null;
    try { const l = navigator.getGamepads?.() || []; gp = (this.pad != null && l[this.pad]) || [...l].find(p => p?.connected) || null; } catch {}
    if (!gp) { this.padAxes = null; return; }
    const val = b => b[0] === 'b' ? gp.buttons[+b.slice(1)]?.value || 0 : 0, now = gp.buttons.map(b => b.pressed || b.value > 0.4);
    if (this.capture?.kind === 'gp') {
      const i = now.findIndex((v, k) => v && !this.padPrev[k]), ax = gp.axes.findIndex(v => Math.abs(v) > 0.7);
      if (this.capture.axis ? ax >= 0 : i >= 0) { const c = this.capture; this.capture = null; c.done((c.axis ? 'a' + ax : 'b' + i)); }
      this.padPrev = now; return;
    }
    for (const [a, b] of Object.entries(prefs.gp)) {
      if (b[0] !== 'b') continue; const i = flip(+b.slice(1));
      if (HOLD.includes(a)) { if (val('b' + i) > 0.35) this.padHold[a] = true; }
      else if (now[i] && !this.padPrev[i]) { this.device = 'gamepad'; if (this.active || a === 'pause') this.press(a); }
    }
    this.padPrev = now;
    const ax = k => { const v = gp.axes[+(prefs.gp[k] || 'a0').slice(1)] || 0, d = prefs.deadzone, m = Math.abs(v); return m < d ? 0 : Math.sign(v) * (m - d) / (1 - d); };
    this.padAxes = { x: ax('axX'), y: -ax('axY'), t: ax('axTurn') }; this.gp = gp;
    if (this.padAxes.x || this.padAxes.y || this.padAxes.t || now.some(Boolean)) this.device = 'gamepad';
  }
  rumble(strong = 0.5, ms = 120) {
    if (!prefs.rumble) return;
    try { if (this.device === 'gamepad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * .6 })?.catch?.(() => {}); else if (this.device === 'touch') navigator.vibrate?.(Math.min(40, ms * strong * .4)); } catch {}
  }
  /**
   * Build the robot command.
   * ctx: { yaw (robot), heading (world yaw that "up" on the stick means; null = robot-centric), tank, full,
   *   and for touch: rate (yaw speed), held (balls), launch (launcher yaw on the robot), goal (world yaw to the CELL) }
   */
  poll(dt, ctx) {
    this.readPad();
    const h = a => this.held(a) ? 1 : 0, T = this.touch, G = this.padAxes || { x: 0, y: 0, t: 0 };
    const curve = v => { const m = Math.min(1, Math.abs(v)), e = prefs.expo; return Math.sign(v) * ((1 - e) * m + e * m * m * m); };
    const radial = (x, y) => { const m = Math.hypot(x, y); if (!m) return [0, 0]; const k = Math.abs(curve(Math.min(1, m))) / m; return [x * k, y * k]; };
    const [ax, ay] = radial(G.x + T.lx, G.y + T.ly), at = curve(G.t + T.rx);
    let x = clamp(h('right') - h('left') + ax), y = clamp(h('up') - h('down') + ay), t = clamp(h('turnR') - h('turnL') + at);
    // Keys are on/off; ease them so a tap is a nudge, as on a real stick.
    const k = this.device === 'keyboard' ? Math.min(1, dt * 11) : 1, s = this.smooth;
    s.x += (x - s.x) * k; s.y += (y - s.y) * k; s.t += (t - s.t) * (this.device === 'keyboard' ? Math.min(1, dt * 14) : 1);
    for (const a of ['x', 'y', 't']) if (Math.abs(s[a]) < 0.004) s[a] = 0;
    x = s.x; y = s.y; t = s.t * prefs.turnRate;
    if (h('slow')) { x *= .4; y *= .4; t *= .45; }
    let fwd, strafe;
    if (ctx.tank) { fwd = y; strafe = 0; t = clamp(t + x * prefs.turnRate * .9); }
    else if (ctx.heading == null) { fwd = y; strafe = x; }
    else {
      const a = ctx.heading, b = ctx.yaw; // up = (cos a, -sin a), right = (sin a, cos a) in (x,z)
      const wx = y * Math.cos(a) + x * Math.sin(a), wz = -y * Math.sin(a) + x * Math.cos(a);
      fwd = wx * Math.cos(b) - wz * Math.sin(b); strafe = wx * Math.sin(b) + wz * Math.cos(b);
    }
    // ---- touch: point the robot instead of steering it. Directions are the ones seen on screen.
    if (T.burst && (!ctx.held || performance.now() - T.burst > 5000)) { T.burst = 0; T.shot = null; } // one tap fires everything on board
    let face = null, hand = null, lob = 0; const on = this.device === 'touch', dir = (a, b) => (ctx.heading ?? ctx.yaw) - Math.atan2(a, b), lm = Math.hypot(T.lx, T.ly);
    if (on) {
      hand = T.aim ? T.aim.r > 0 && T.aim : T.burst && T.shot; if (hand && Math.abs(wrap(dir(hand.x, hand.y) - ctx.goal)) < ASSIST) hand = null; // aiming near the CELL: auto-aim finishes it
      if (hand) { face = dir(hand.x, hand.y) - ctx.launch; lob = (hand.r - .6) * 1500; }
      else if (Math.hypot(T.fx, T.fy) > .3) { if (ctx.heading == null) t = clamp(t + curve(T.fx) * prefs.turnRate); else face = dir(T.fx, T.fy); }
      if (ctx.heading != null && lm > .12) {
        const d = dir(T.lx, T.ly);
        if (ctx.tank) { // no sideways wheels: turn towards the thumb and go; straight back means reverse
          const e = wrap(d - ctx.yaw); this.back = Math.abs(e) > (this.back ? 1.9 : 2.5); t = 0; fwd = lm * (this.back ? Math.min(0, Math.cos(e)) : Math.max(0, Math.cos(e)) ** 2) * (h('slow') ? .4 : 1); strafe = 0; if (face == null) face = this.back ? d + Math.PI : d;
        } else if (face == null && prefs.autoFace && lm > FACE_AT && !T.hold.flower) face = d; // a gentle push slides sideways without turning
      } else this.back = false;
    }
    const e = face == null ? 0 : wrap(face - ctx.yaw), ft = Math.abs(e) < .03 ? 0 : clamp(2.4 * e - .2 * (ctx.rate || 0));
    const m = Math.max(1, Math.abs(fwd), Math.abs(strafe));
    this.rpmTrim = clamp(this.rpmTrim + (h('rpmUp') - h('rpmDown')) * dt * 400, -800, 800);
    const slewIn = h('reverse') ? -1 : (this.toggles.intake && !(ctx.full && this.device === 'touch' && prefs.stopFull) || h('intakeHold')) ? 1 : 0;
    const shoot = !!h('shoot') || !!T.burst; return { fwd: fwd / m, strafe: strafe / m, turn: face == null ? clamp(-t) : ft, intake: slewIn, shoot, spin: this.toggles.spin || shoot || !!T.aim?.r, autoAim: this.toggles.aim && !hand,
      turret: h('turretL') - h('turretR'), hood: h('hoodUp') - h('hoodDown'), flower: !!h('flower'), rpmTrim: clamp(this.rpmTrim + lob, -1200, 1200) };
  }
}
/** Nintendo-style pads swap A/B and X/Y; the binding stays on the printed letter. */
const flip = i => prefs.flipAB && i < 2 ? 1 - i : prefs.flipXY && (i === 2 || i === 3) ? 5 - i : i;
const NAMES = { Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ArrowLeft: 'Left arrow', ArrowRight: 'Right arrow', ArrowUp: 'Up arrow', ArrowDown: 'Down arrow', Escape: 'Esc', Equal: '+', Minus: '−', Backspace: 'Backspace' };
export const keyName = c => NAMES[c] || c?.replace(/^(Key|Digit)/, '') || 'None';
const PAD = ['A / Cross', 'B / Circle', 'X / Square', 'Y / Triangle', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'Left stick press', 'Right stick press', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Guide'];
export const padName = b => !b ? 'None' : b[0] === 'a' ? ['Left stick X', 'Left stick Y', 'Right stick X', 'Right stick Y'][+b.slice(1)] || 'Axis ' + b.slice(1) : PAD[+b.slice(1)] || 'Button ' + b.slice(1);
