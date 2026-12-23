// Settings, Controller: what is connected, buttons, sticks, rumble. And the test page.
import { h, btn, segmented, toggle, slider } from '../dom.js';
import { prefs, save, GP_DEFAULT, PAD_DEFAULT, ACTIONS } from '../store.js';
import { N, BACK, shapeOf, osOf } from './layouts.js';
import { rebind, radial, curve } from './feel.js';
import { forAction, glyph, menuButtons } from './glyph.js';
import { openSetup } from './setup.js';
import { padDiagram } from './diagram.js';

const GROUPS = [['Driving', ['axY', 'axX', 'axTurn', 'slow', 'centric']], ['Balls', ['shoot', 'spin', 'flower', 'nectar', 'reverse', 'intake', 'intakeHold']], ['Aiming', ['aim', 'hoodUp', 'hoodDown', 'turretL', 'turretR', 'rpmUp', 'rpmDown']], ['Match and display', ['pause', 'camera', 'skip', 'reset', 'map', 'telemetry', 'path', 'hud']]];
const HOW = { standard: 'standard layout', known: 'known layout', own: 'your own set-up', guess: 'unknown layout, so buttons may be mixed up' }, pct = v => Math.round(v * 100) + '%';
/** Why no pad shows up, in words a driver can act on. */
const none = I => I.guarded ? 'No controller. This browser protects against fingerprinting (LibreWolf does, Firefox and Zen can), and then it hides controllers from pages. To allow this one: open about:config, add ' + location.hostname + ' to privacy.resistFingerprinting.exemptedDomains and load the page again. Or play in Firefox, Safari or Chrome.' : I.pads.supported ? `No controller yet. Connect it, then press any button on it: browsers show it only after a press.${osOf() === 'mac' ? ' A Logitech F310, F510 or F710 needs the switch on its back on D: a Mac has no driver for X.' : ''}` : window.isSecureContext ? 'This browser does not support controllers. Try Chrome, Edge or Firefox.' : 'This browser gives controllers only to secure pages. Open the game with https, or on this computer as localhost, or try Chrome.';
let asked = null;

/** The rows of the Controller tab. draw() builds the settings again. */
export function padTab(app, draw) {
  const I = app.input, S = prefs, P = S.pad, B = I.gp, cur = I.pads.cur, groups = cur?.binds && (cur.one || !cur.have[N]) ? [...GROUPS, ['Driving with buttons', ['up', 'down', 'left', 'right', 'turnL', 'turnR']]] : GROUPS, set = f => v => { f(v); save(); app.applyPrefs(); I.fire('pad', I.pads.cur); }, state = h('p', { class: 'padnow', role: 'status' }), said = h('p', { class: 'hint padsaid', role: 'status' }, asked || ''); asked = null;
  const sync = () => { const p = I.pads.cur, t = p ? `${p.name}, ${HOW[p.how]}` : none(I); if (state.textContent !== t) state.textContent = t; }; sync(); const timer = setInterval(() => state.isConnected ? sync() : clearInterval(timer), 400), pic = padDiagram(I), live = setInterval(() => pic.el.isConnected ? pic.draw() : clearInterval(live), 40); requestAnimationFrame(pic.draw);
  const row = a => {
    const axis = a.startsWith('ax'), pic = () => { const b = B[a]; if (!b) return 'None'; if (axis) return I.name(b); const g = forAction(a, I), t = I.name(b); return g.textContent === t.replaceAll(' + ', '') ? g : [g, h('span', {}, t)]; }, b = h('button', { type: 'button', 'data-id': 'gp:' + a, onclick: () => {
      if (I.capture) return; b.classList.add('wait'); b.textContent = axis ? 'Push a stick' : 'Press a button'; let left = 8; const stop = () => { clearInterval(tick); if (I.capture === c) I.capture = null; }, tick = setInterval(() => { if (!b.isConnected || I.capture !== c) return clearInterval(tick); if (--left <= 0) { stop(); draw(); } }, 1000);
      const c = I.capture = { kind: 'gp', axis, done: x => { stop(); const other = B[a] === x ? null : rebind(B, a, x); if (cur?.binds === B) P.maps[cur.id] = { ...P.maps[cur.id], gp: B }; asked = other ? B[other] ? `Swapped: ${ACTIONS[other]} is on ${I.name(B[other])} now.` : `${ACTIONS[other]} has no button now.` : ''; save(); I.pads.guard(); draw(); } };
    } }, ...[pic()].flat()); return h('div', { class: 'bind' }, h('span', {}, ACTIONS[a]), b); };
  return [state, pic.el, h('div', { class: 'padbtns' }, btn('Test the controller', () => openTest(app), { ic: 'pad' }), btn('Set up buttons', () => openSetup(app, { done: draw }), { cls: 'flat' })), said,
    h('p', { class: 'hint' }, `Select an action, then press its new button. For a combination hold ${I.name('b' + BACK)} and press the other button.`), cur?.binds && h('p', { class: 'hint' }, `This controller has fewer buttons than most, so it has its own list.${cur.one ? ' With one stick, the robot turns to where it drives.' : ''}`),
    ...groups.map(([t, l]) => h('section', { class: 'grp' }, h('h3', {}, t), h('div', { class: 'binds' }, l.map(row)))),
    h('section', { class: 'grp' }, h('h3', {}, 'Sticks'),
      toggle('Swap the sticks', P.swap, set(v => P.swap = v), 'Drive with the right one, turn with the left one.'), slider('Left stick dead zone', 0, .4, .01, P.dzL ?? S.deadzone, set(v => P.dzL = v), pct), slider('Right stick dead zone', 0, .4, .01, P.dzR ?? S.deadzone, set(v => P.dzR = v), pct),
      slider('Driving curve', 0, 1, .05, P.curveD ?? S.expo, set(v => P.curveD = v), v => v < .1 ? 'Linear' : pct(v)), slider('Turning curve', 0, 1, .05, P.curveT ?? S.expo, set(v => P.curveT = v), v => v < .1 ? 'Linear' : pct(v)), h('p', { class: 'hint' }, 'More curve: finer control around the middle, still full speed at the end.'),
      slider('Driving speed', .3, 1, .05, P.speed, set(v => P.speed = v), pct), slider('Turning speed', .3, 1, .05, P.turn, set(v => P.turn = v), pct), slider('Slow mode speed', .15, .8, .05, P.slow, set(v => P.slow = v), pct),
      toggle('Turn round forwards and back', P.invY, set(v => P.invY = v)), toggle('Turn round left and right', P.invX, set(v => P.invX = v)), toggle('Turn round turning', P.invT, set(v => P.invT = v)), slider('Triggers react at', .1, .9, .05, P.trig, set(v => P.trig = v), pct)),
    h('section', { class: 'grp' }, h('h3', {}, 'Feel and names'), toggle('Rumble', S.rumble, set(v => S.rumble = v), I.pads.cur && !I.pads.canRumble() ? 'This controller or browser has no rumble.' : null), slider('Rumble strength', .1, 1, .1, P.rumble, set(v => P.rumble = v), pct),
      segmented('Button names', [['auto', 'Automatic'], ['xbox', 'A B X Y'], ['ps', 'Shapes'], ['nin', 'B A Y X']], P.names, v => { P.names = v; save(); I.fire('pad', I.pads.cur); draw(); }), toggle('Show the buttons while driving', P.hints, set(v => P.hints = v), 'In practice and at the start of a match.'),
      toggle('Swap A and B', S.flipAB, v => { S.flipAB = v; save(); I.pads.guard(); I.fire('pad', I.pads.cur); draw(); }), toggle('Swap X and Y', S.flipXY, v => { S.flipXY = v; save(); I.pads.guard(); I.fire('pad', I.pads.cur); draw(); }, 'For Nintendo-style controllers.')),
    btn('Restore controller defaults', () => { S.gp = structuredClone(GP_DEFAULT); S.pad = { ...structuredClone(PAD_DEFAULT), maps: P.maps, zero: P.zero }; for (const k in P.maps) delete P.maps[k].gp; Object.assign(S, { deadzone: .08, expo: .35, flipAB: false, flipXY: false }); save(); I.pads.reload(); asked = 'Everything here is back to how it came.'; I.fire('pad', I.pads.cur); draw(); }, { cls: 'flat' })].filter(Boolean);
}

// ---- test page ----------------------------------------------------------------------------------------------------------
export function openTest(app) {
  const I = app.input, P = prefs.pad, name = h('p', { class: 'padnow', role: 'status' }), note = h('p', { class: 'hint' }), pic = padDiagram(I, { labels: false }), box = pic.el, st = [0, 1].map(k => h('canvas', { width: 220, height: 220, role: 'img', 'aria-label': k ? 'Right stick' : 'Left stick' })), num = [0, 1].map(() => h('p', { class: 'num' })), raw = h('p', { class: 'num' }), feet = h('p', { class: 'hint' });
  const v = h('div', { class: 'veil padtest' }, h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Controller test' }, h('header', {}, h('h2', {}, 'Controller test')), h('div', { class: 'body scroll' }, name, h('div', { class: 'padlook' }, box, h('div', { class: 'sticks' }, st.map((c, k) => h('div', {}, c, num[k])))), note, raw, feet), h('footer', {}, btn('Rumble', () => shake(), { cls: 'flat' }), btn('Centre the sticks', () => centre(), { cls: 'flat' }), btn('Done', () => close(), { cls: 'go' }))));
  let over = false, msg = '', until = 0; const at = new Float64Array(N), tell = t => { msg = t; until = performance.now() + 2600; }, shake = () => { if (!I.pads.cur) return; tell(!prefs.rumble ? 'Rumble is switched off in the settings.' : I.pads.rumble(1, 350) ? 'Rumble sent.' : 'This controller or browser has no rumble.'); }, centre = () => { if (I.pads.cur) { tell(I.pads.centre() ? 'Saved: this is the middle now.' : 'Let go of the sticks first.'); save(); } };
  const [yes, no] = menuButtons(I), JOB = { 2: centre, [yes]: shake, [no]: () => close() };
  const close = () => { if (over) return; over = true; clearInterval(timer); removeEventListener('keydown', key, true); I.grab = null; I.pads.guard(); v.remove(); }, key = e => { if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } }; addEventListener('keydown', key, true);
  I.grab = (i, on) => { at[i] = on ? performance.now() : 0; }; document.getElementById('ui').append(v); feet.append('On the controller, hold ', glyph(yes, I), ' for rumble, ', glyph(2, I), ' with the sticks at rest to centre them, ', glyph(Math.max(0, no), I), ' to leave.');
  const ink = '#23160B', on = '#0B7F56', pale = 'rgba(35,22,11,.2)', tmp = [0, 0];
  const draw = () => {
    if (!v.isConnected) return close(); const p = I.pads.cur, now = performance.now(); for (const k in JOB) if (at[k] && now - at[k] > 900) { at[k] = 0; JOB[k](); if (over) return; }
    const t = p ? `${p.name}, ${HOW[p.how]}` : none(I); if (name.textContent !== t) name.textContent = t; pic.draw();
    let drift = 0; st.forEach((c, k) => {
      const q = c.getContext('2d'), dz = (k ? P.dzR : P.dzL) ?? prefs.deadzone, R = 100, x = p?.ax[2 * k] || 0, y = p?.ax[2 * k + 1] || 0; q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, 220, 220); q.translate(110, 110); q.fillStyle = '#FFF3CF'; q.beginPath(); q.arc(0, 0, R, 0, 7); q.fill(); q.fillStyle = 'rgba(163,18,27,.3)'; q.beginPath(); q.arc(0, 0, R * dz, 0, 7); q.fill(); q.strokeStyle = ink; q.lineWidth = 3; q.beginPath(); q.arc(0, 0, R, 0, 7); q.stroke(); q.strokeStyle = pale; q.beginPath(); q.moveTo(-R, 0); q.lineTo(R, 0); q.moveTo(0, -R); q.lineTo(0, R); q.stroke();
      radial(x, y, dz, tmp); const m = Math.min(1, Math.hypot(tmp[0], tmp[1])), e = (k ? P.curveT : P.curveD) ?? prefs.expo, u = m ? curve(m, e) / m : 0; q.fillStyle = on; q.beginPath(); q.arc(tmp[0] * u * R, tmp[1] * u * R, 13, 0, 7); q.fill(); q.fillStyle = ink; q.beginPath(); q.arc(x * R, y * R, 5, 0, 7); q.fill();
      const s = `${k ? 'Right' : 'Left'} stick ${pct(Math.hypot(tmp[0], tmp[1]) * u)}`; if (num[k].textContent !== s) num[k].textContent = s; if (p && Math.hypot(x, y) < .4) drift = Math.max(drift, Math.hypot(p.zero[2 * k], p.zero[2 * k + 1]));
    });
    const n = now < until ? msg : drift > .06 ? `A stick rests ${pct(drift)} off the middle. The game corrects that by itself.` : 'Dark dot: the stick. Green dot: what the robot gets. Red: the dead zone.'; if (note.textContent !== n) note.textContent = n;
    const r = p ? `${p.gp.buttons.length} buttons, ${p.gp.axes.length} axes, mapping ${p.gp.mapping || 'none'}${p.how === 'standard' ? '' : ', ' + shapeOf(p.gp, osOf())}. ${p.id.slice(0, 90)}` : ''; if (raw.textContent !== r) raw.textContent = r;
  };
  const timer = setInterval(draw, 33); draw(); v.draw = draw; v.padBack = close; return v;
}
