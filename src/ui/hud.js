// Match HUD: scoreboard, HIVE gauges, own-robot instruments, toasts, minimap, telemetry.
import { h, icon } from './dom.js';
import { prefs } from './store.js';
import { view } from './view.js';
import { fmtClock, showClock } from './clock.js';
import { has, hold, named } from './pad/glyph.js';
import { put, say } from './lang.js';
export { fmtClock };

const HEX = 'M0-8L7-4V4L0 8L-7 4V-4Z';
const css = c => '#' + c.toString(16).padStart(6, '0');
const comb = () => { // 10 cells, two staggered rows
  let s = ''; for (let i = 0; i < 10; i++) { const r = i % 2, q = i >> 1; s += `<path transform="translate(${8 + q * 15.6 + r * 7.8} ${9.5 + r * 14})" d="${HEX}"/>`; }
  return h('span', { html: `<svg class="comb" viewBox="0 0 88 34" aria-hidden="true">${s}</svg>` }).firstChild;
};
const tilt = () => h('span', { html: '<svg class="tilt" viewBox="-21 -15 42 34" aria-hidden="true"><path d="M-7 18L0 0L7 18" fill="none" stroke="currentColor" stroke-width="2.2" opacity=".55"/><g><path d="M-17 0H17" stroke="currentColor" stroke-width="2.6"/><path d="M-19-9V2H-9V-9M9-9V2H19V-9" fill="none" stroke="currentColor" stroke-width="2.6"/></g></svg>' }).firstChild;

/** What the lamp says for each state of Play.shotState(). */
const LAMP = { ready: 'Shoot', wait: 'Aiming', spin: 'Spinning up', empty: 'Empty', nectar: 'NECTAR only: drop it', wrong: 'Wrong side: go round the HIVE', far: 'Too far: go closer', close: 'Too close: back up', blocked: 'Other HIVE in the way', angle: 'Bad angle', moving: 'Drive slower', turning: 'Turn slower', tipping: 'HIVE tipping', auto: 'AUTO', fires: 'Shooting', next: 'Get ready' };
export class Hud {
  constructor({ alliance, practice, tank, actions, touch }) {
    this.alliance = alliance; this.touch = touch; this.practice = practice; this.n = 0; this.hist = []; this.last = {}; this.arms = null; /* are the beams shown at this size? asked again after a resize */
    const side = a => { const e = { b: h('b', {}, '0'), s: h('span', {}, a === 'red' ? 'Red' : 'Blue') }; e.root = h('div', { class: `side ${a}${a === alliance ? ' me' : ''}` }, h('span', {}, e.s), e.b); return e; };
    const gauge = a => { const c = comb(), t = tilt(), txt = h('span', { class: 't' }); return { root: h('div', { class: 'gauge ' + a }, t, c, txt), cells: [...c.children], arm: t.querySelector('g'), txt }; };
    this.red = side('red'); this.blue = side('blue'); this.g = { red: gauge('red'), blue: gauge('blue') };
    this.clock = h('b', {}, '2:30'); this.phase = h('span', {}, 'Ready'); this.clockBox = h('div', { class: 'clock', role: 'timer' }, this.clock, this.phase);
    this.slots = [0, 1, 2, 3].map(() => h('i', { class: 'slot' })); this.rpm = h('span'); this.tgt = h('span'); this.fill = h('i'); this.mark = h('u'); this.lamp = h('div', { class: 'lamp' }, 'Spin up'); this.batt = h('div', { class: 'batt' });
    this.fly = h('div', { class: 'fly' }, h('div', { class: 'n' }, this.rpm, this.tgt), h('div', { class: 'bar' }, this.fill, this.mark)); this.own = h('div', { class: 'own' }, h('div', { class: 'slots' }, this.slots), this.fly, this.lamp, this.batt);
    this.chips = h('div', { class: 'chips' }); this.toastBox = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); this.banner = h('div', { class: 'banner', hidden: true });
    this.map = h('canvas', { class: 'minimap', width: 352, height: 352, 'aria-label': 'Field minimap' }); this.tele = h('div', { class: 'tele' }); this.graph = h('canvas', { width: 456, height: 104 });
    const ib = (ic, label, act) => h('button', { type: 'button', class: 'ib', 'aria-label': label, title: label, onclick: act }, icon(ic, 22));
    this.bMap = ib('map', 'Minimap', actions.map); this.bTele = ib('chart', 'Telemetry', actions.telemetry); this.bSound = ib('sound', 'Sound', actions.mute);
    this.root = h('div', { class: 'hud' + (touch ? ' touchui' : '') }, this.map, this.tele,
      h('div', { class: 'board' }, this.red.root, this.clockBox, this.blue.root, h('div', { class: 'hives' }, this.g.red.root, this.g.blue.root)),
      h('div', { class: 'corner l' }, ib('pause', 'Pause', actions.pause), practice && ib('reset', 'Reset the field', actions.reset), touch && actions.mark && ib('flag', 'Mark a bug', actions.mark)),
      h('div', { class: 'corner' }, ib('camera', 'Next camera', actions.camera), !touch && [this.bMap, this.bTele, this.bSound]),
      this.mid = h('div', { class: 'mid' }, this.toastBox), this.own, this.chips, this.banner, this.perf = h('div', { class: 'perf', hidden: true }));
    if (touch) { this.pips = [0, 1, 2, 3].map(() => h('i')); this.tag = h('div', { class: 'tag', 'aria-hidden': 'true' }, this.pips, h('b', null, '+1')); this.root.prepend(this.tag); }
    this.syncButtons();
  }
  /** Ammo over the robot. at = [x, y] in pixels, or null when the robot cannot be seen: then the strip at the bottom shows it. */
  tagAt(at, W, H) { const off = !at; if (off !== this.tagOff) { this.tagOff = off; this.tag.hidden = off; this.root.classList.toggle('notag', off); } if (at) this.tag.style.transform = `translate(${Math.max(44, Math.min(W - 44, at[0])).toFixed(1)}px,${Math.max(70, Math.min(H - 10, at[1])).toFixed(1)}px) translate(-50%,-100%)`; }
  syncButtons() {
    this.map.hidden = !prefs.view.map; this.tele.hidden = !prefs.view.telemetry; this.bMap.setAttribute('aria-pressed', prefs.view.map); this.bTele.setAttribute('aria-pressed', prefs.view.telemetry);
    this.bSound.replaceChildren(icon(prefs.audio.mute ? 'mute' : 'sound', 22)); this.bSound.setAttribute('aria-label', prefs.audio.mute ? 'Turn sound on' : 'Mute');
  }
  /** Touch: older messages go when there is no room for them above the stick (.mid in style.css). */
  fit() { const b = this.toastBox; if (this.touch) while (b.children.length > 1 && b.scrollHeight > b.clientHeight + 1) b.lastChild.remove(); }
  toast(text, cls = '', ms = 3200) {
    if (this.root.classList.contains('busy')) { (this.late ||= []).push([text, cls, ms]); if (this.late.length > 3) this.late.shift(); return; } // a foul card is up: say it afterwards
    const e = h('div', { class: 'toast ' + cls }, text); this.toastBox.prepend(e); while (this.toastBox.children.length > (view.H < 520 ? 2 : view.W < 720 ? 3 : 6)) this.toastBox.lastChild.remove(); this.fit();
    setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 320); }, ms);
  }
  /** The pinner's own warning: one line that is updated in place. It stays visible under a foul card and goes away when no new second is counted. left = 0: gone now. */
  pinWarn(left) {
    clearTimeout(this.pt); if (!left) { this.pinEl?.remove(); this.pinEl = null; return; }
    if (!this.pinEl) this.root.append(this.pinEl = h('div', { class: 'pinwarn', role: 'alert' })); this.pinEl.textContent = say(`You are pinning. Back off: ${left} s`); this.pt = setTimeout(() => this.pinWarn(0), 1300);
  }
  /** Who fouled whom, large enough to read at a glance. */
  foul(who, whom, alliance, rule, text, points) {
    this.foulCard?.remove(); this.root.classList.add('busy'); clearTimeout(this.ft); this.ft = setTimeout(() => { this.root.classList.remove('busy'); const l = this.late || []; this.late = null; for (const t of l) this.toast(...t); }, 4200); const e = this.foulCard = h('div', { class: 'foulcard ' + alliance, role: 'alert' }, h('b', {}, whom ? `${who} fouled ${whom}` : `Foul on ${who}`), h('span', {}, `${text.charAt(0).toUpperCase()}${text.slice(1)} (${rule})`), points ? h('strong', {}, `+${points} ${alliance === 'red' ? 'Blue' : 'Red'}`) : ''); this.mid.append(e); setTimeout(() => e.remove(), 4200);
  }
  /** Touch: the strip under the HIVE counters says what to do next. */
  state(why) { if (!this.touch || why === this.why) return; this.why = why; this.own.classList.toggle('quiet', ['ready', 'wait', 'auto', 'fires', 'next'].includes(why)); const a = this.alliance; this.lamp.textContent = { ready: 'Hold Shoot', wait: 'Aiming', empty: 'Collect POLLEN', nectar: 'NECTAR only: drop it', close: 'Too close, back up', blocked: 'Other HIVE in the way, move', moving: 'Drive slower', turning: 'Turn slower', wrong: `Go to the open side of the ${a} HIVE`, far: 'Too far, move closer', angle: 'No clear shot, move a little', tipping: 'HIVE tipping, wait', auto: 'AUTO', fires: 'Shooting', next: 'Get ready', jam: 'Jammed, hold Reverse', over: this.drop ? 'Over 4 balls, drop NECTAR' : 'Over 4 balls, hold Reverse' }[why]; }
  /** f() writes to the page only when v is another than the last time. Most of what is asked for in every picture stays the same, and each write makes the browser calculate styles. */
  only(k, v, f) { if (this.last[k] === v) return; this.last[k] = v; f(v); }
  hide(on) { this.root.classList.toggle('bare', on); }
  say(big, small, ms = 1600) { clearTimeout(this.bt); this.banner.hidden = !big; if (!big) return; this.banner.replaceChildren(big, small ? h('small', {}, small) : ''); if (ms) this.bt = setTimeout(() => { this.banner.hidden = true; }, ms); }

  /** Called every frame; slower parts are staggered. */
  update(sim, me, extra) {
    const n = this.n++, m = sim.match, set = put;
    if (n % 6 === 0) {
      for (const a of ['red', 'blue']) { const s = m.score?.[a]; if (!s) continue; set(this[a].b, s.total); set(this[a].s, extra.words?.[a] || `${a === 'red' ? 'Red' : 'Blue'}, ${s.tips} tip${s.tips === 1 ? '' : 's'}`); this.hive(sim, a); }
      const P = { pre: 'Ready', auto: 'Auto', transition: 'Get ready', teleop: 'Teleop', settle: 'Counting', post: 'Final', practice: 'Practice' }; set(this.phase, extra.phase || P[m.phase] || m.phase);
      set(this.clock, m.phase === 'practice' ? fmtClock(m.elapsed) : showClock(m.phase, m.clock)); this.only('low', m.phase === 'teleop' && m.clock <= 20, v => this.clockBox.classList.toggle('low', v));
    }
    const t = me.telemetry || {};
    if (n % 3 === 0) {
      if (!this.touch) { /* touch screens have no strip for the flywheel (.touchui in style.css) */ const full = Math.max(t.targetRPM || 0, me.spec.shooter?.maxRPM || 6000, 1000) * 1.06, cat = me.spec.shooter?.type === 'catapult';
      set(this.rpm, cat ? 'Catapult' : `${Math.round((t.flywheelRPM || 0) / 10) * 10} rpm`); { const w = extra.wheel, s = cat || !w ? '' : w === 'ready' ? 'at speed' : w === 'up' ? 'spinning up' : me.held?.length && !this.touch && !extra.self && has('spin', extra.input) ? `${named('spin', extra.input)}: spin up` : t.flywheelRPM > 100 ? 'slowing down' : 'at rest'; set(this.tgt, s); if (this.fly.dataset.w !== (w || '')) this.fly.dataset.w = w || ''; }
      const frac = cat ? (t.ready ? 1 : .3) : Math.min(1, (t.flywheelRPM || 0) / full); this.only('fill', frac.toFixed(3), v => { this.fill.style.transform = `scaleX(${v})`; }); this.only('mark', Math.min(100, (t.targetRPM || 0) / full * 100), v => { this.mark.style.left = v + '%'; }); this.only('noMark', cat || !t.targetRPM, v => { this.mark.hidden = v; });
      }
      const held = me.held || [], why = extra.why, ready = why === 'ready'; this.only('own', (ready ? 1 : 0) + (t.jam ? 2 : 0) + (t.over ? 4 : 0), () => { const l = this.own.classList; l.toggle('ready', ready); l.toggle('jam', !!t.jam); l.toggle('over', !!t.over); });
      if (!this.touch) { const I = extra.input; set(this.lamp, why === 'over' ? this.drop ? 'Over 4, drop NECTAR' : hold('reverse', I, 'Over 4, hold') : why === 'jam' ? hold('reverse', I, 'Jammed, hold') : LAMP[why] || hold('shoot', I)); }
      this.slots.forEach((s, i) => { const c = 'slot ' + (held[i]?.kind || ''); if (s.className !== c) s.className = c; }); if (this.tag) { const n = held.length; this.pips.forEach((s, i) => { const c = held[i]?.kind || ''; if (s.className !== c) s.className = c; }); if (n !== this.tagN) { if (n < this.tagN) { this.tag.classList.remove('kick'); void this.tag.offsetWidth; this.tag.classList.add('kick'); } this.tagN = n; } this.only('tag', (ready ? 1 : 0) + (n ? 0 : 2) + (t.over ? 4 : 0), () => { const l = this.tag.classList; l.toggle('ready', ready); l.toggle('empty', !n); l.toggle('over', !!t.over); }); }
      if (!this.touch) { set(this.batt, `${(t.battery ?? 12.6).toFixed(1)} V`);
      const chips = [...(extra.intake ? [{ on: ['Intake ON', 'on'], off: ['Intake OFF', 'off'], full: ['FULL: shoot first', 'full'], rev: ['Reversing', 'on'] }[extra.intake]] : []), [extra.camera, 0], [extra.centric, 0], [extra.autoAim ? 'Auto-aim' : 'Manual aim', extra.autoAim], ...(extra.trim ? [[extra.trim, 'full']] : []), ...(extra.slow ? [['Slow', 1]] : [])], key = JSON.stringify(chips);
      if (key !== this.ck) { this.ck = key; this.chips.replaceChildren(...chips.map(([x, on]) => h('span', { class: 'chip ' + (on ? on.length ? on : 'on' : '') }, x))); } }
    }
    if (n % 20 === 7) this.fit(); if (n % 20 === 3) { this.only('perf', !prefs.view.fps, v => { this.perf.hidden = v; }); if (prefs.view.fps) this.perf.textContent = `${extra.fps} fps, sim ${(extra.simMs || 0).toFixed(1)} ms`; }
    if (prefs.view.map && n % 3 === 1) this.drawMap(sim, me);
    if (prefs.view.telemetry && n % 6 === 2) this.drawTele(me, extra);
  }
  hive(sim, a) {
    const hv = sim.field.hives?.[a], g = this.g[a]; if (!hv) return; const inside = hv.contents(), tipping = hv.state === 'tipping', stop = hv.stop || .52, over = tipping ? Math.min(1, Math.max(0, .5 - hv.angle * (hv.stableSide ?? hv.upSide) / stop / 2)) : 0;
    inside.sort((x, y) => (x.kind === 'pollen') - (y.kind === 'pollen'));
    g.cells.forEach((c, i) => { const b = inside[i], k = b ? b.kind === 'pollen' ? 'p' : b.kind === 'nectarRed' ? 'r' : 'b' : ''; if (c.getAttribute('class') !== k) c.setAttribute('class', k); });
    const need = morePollen(hv), txt = tipping ? 'Tipping' : need == null ? `${inside.length} in cell` : need <= 0 ? 'Tip coming' : `${need} to tip`; put(g.txt, txt); this.only('g' + a, tipping ? 1 : need != null && need <= 0 ? 2 : 0, v => { g.root.classList.toggle('tip', v === 1); g.root.classList.toggle('soon', v === 2); }); this.only('o' + a, over.toFixed(3), v => g.root.style.setProperty('--over', v));
    // The beam is drawn as seen from your own driver station.
    const right = this.alliance === 'red' ? 1 : -1; if (this.arms ??= getComputedStyle(g.arm.ownerSVGElement).display !== 'none') this.only('a' + a, (-hv.angle * right * 180 / Math.PI * .8).toFixed(1), v => g.arm.setAttribute('transform', `rotate(${v})`));
  }
  drawMap(sim, me) {
    const c = this.map, g = c.getContext('2d'), W = c.width, k = W / 3.9, red = this.alliance === 'red', X = p => W / 2 + (red ? p.z : -p.z) * k, Y = p => W / 2 - (red ? p.x : -p.x) * k; // up = away from your station
    g.clearRect(0, 0, W, W); g.fillStyle = '#4a3a2c'; g.fillRect(X({ z: red ? -1.79 : 1.79 }), Y({ x: red ? 1.79 : -1.79 }), 3.58 * k, 3.58 * k);
    g.strokeStyle = 'rgba(255,243,207,.13)'; g.lineWidth = 1; for (let i = -2; i <= 2; i++) { const d = W / 2 + i * .5978 * k; g.beginPath(); g.moveTo(d, 8); g.lineTo(d, W - 8); g.moveTo(8, d); g.lineTo(W - 8, d); g.stroke(); }
    const rect = (z, col, f) => { const x = Math.min(X({ z: z.minZ }), X({ z: z.maxZ })), y = Math.min(Y({ x: z.minX }), Y({ x: z.maxX })), w = (z.maxZ - z.minZ) * k, hh = (z.maxX - z.minX) * k; g.fillStyle = col; g.globalAlpha = f; g.fillRect(x, y, w, hh); g.globalAlpha = 1; };
    for (const a of ['red', 'blue']) { const col = a === 'red' ? '#e2353d' : '#4a78ff'; rect(sim.field.zones.loading[a], col, .55); rect(sim.field.zones.garden[a], col, .9); const hv = sim.field.hives[a], s = a === 'red' ? -1 : 1, up = hv.upSide; for (const q of [1, -1]) rect({ minX: s * .33 - .25, maxX: s * .33 + .25, minZ: q > 0 ? .24 : -.52, maxZ: q > 0 ? .52 : -.24 }, col, q === up ? .95 : .28); }
    for (const f of sim.field.flowers || []) { g.fillStyle = '#ffd45a'; g.beginPath(); g.arc(X(f.pos), Y(f.pos), 8, 0, 7); g.fill(); g.fillStyle = '#23160b'; g.beginPath(); g.arc(X(f.pos), Y(f.pos), 3.5, 0, 7); g.fill(); }
    for (const b of sim.balls.list) if (b.state === 'free') { g.fillStyle = b.kind === 'pollen' ? '#f7c91c' : b.kind === 'nectarRed' ? '#ff5a5f' : '#7d9dff'; g.beginPath(); g.arc(X(b.pos), Y(b.pos), b.kind === 'pollen' ? 4 : 5.5, 0, 7); g.fill(); }
    for (const r of sim.robots) { const L = (r.spec.dims?.l || .42) * k / 2, w = (r.spec.dims?.w || .42) * k / 2; g.save(); g.translate(X(r.pos), Y(r.pos)); g.rotate((red ? 0 : Math.PI) - r.yaw - Math.PI / 2); g.fillStyle = r.alliance === 'red' ? '#d3222a' : '#1f4fd1'; g.fillRect(-L, -w, 2 * L, 2 * w); if (r === me) { g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(-L, -w, 2 * L, 2 * w); } g.fillStyle = '#fff'; g.beginPath(); g.moveTo(L - 3, 0); g.lineTo(L * .25, -w * .5); g.lineTo(L * .25, w * .5); g.fill(); g.restore(); }
  }
  drawTele(me, extra) {
    const t = me.telemetry || {}, f = (v, d = 1) => v == null || !isFinite(v) ? '-' : (+v).toFixed(d); const now = performance.now(), P = this.was || { v: t.speed || 0, at: now - 100, a: 0 }, gap = Math.max(.02, (now - P.at) / 1000), acc = P.a + (((t.speed || 0) - P.v) / gap - P.a) * Math.min(1, gap / .15); this.was = { v: t.speed || 0, at: now, a: acc }; this.hist.push([t.speed || 0, t.current || 0]); if (this.hist.length > 114) this.hist.shift();
    const rows = (t.wheels || []).map((w, i) => `<tr class=w><td>${esc(w.node?.replace(/_/g, ' ') || 'wheel ' + (i + 1))}</td><td>${f(Math.abs(w.slip || 0), 2)}</td><td>${f(w.load, 0)} N</td></tr>`).join('');
    this.tele.innerHTML = `<table><tr><td>Speed</td><td colspan=2>${f(t.speed, 2)} m/s</td></tr><tr><td>Acceleration</td><td colspan=2>${f(Math.abs(acc) < .05 ? 0 : acc, 1)} m/s²</td></tr><tr><td>Turning</td><td colspan=2>${f(Math.abs((me.angvel?.y ?? me.w?.[1] ?? 0) * 57.3), 0)}°/s</td></tr><tr><td>Flywheel</td><td colspan=2>${f(t.flywheelRPM, 0)} rpm${t.targetRPM ? ' of ' + f(t.targetRPM, 0) : ''}</td></tr><tr><td>Battery</td><td colspan=2>${f(t.battery, 2)} V, ${f(t.current, 0)} A</td></tr><tr class=x><td>Hood, turret</td><td colspan=2>${f(t.hoodDeg, 0)}°, ${f(t.turretDeg, 0)}°</td></tr><tr class=x><td>Aim error</td><td colspan=2>${f((t.aim?.yawError || 0) * 57.3)}°</td></tr><tr class=x><td>Heading</td><td colspan=2>${f(me.yaw * 57.3, 0)}°</td></tr><tr><td>Worst slip</td><td colspan=2>${f(Math.max(0, ...(t.wheels || []).map(w => Math.abs(w.slip || 0))), 2)} m/s</td></tr><tr class=w><th>Wheel</th><th>Slip m/s</th><th>${say('Load', 'wheel')}</th></tr>${rows}<tr><td>Frame rate</td><td colspan=2>${extra.fps || '-'} fps, sim ${f(extra.simMs, 1)} ms</td></tr></table>`;
    const g = this.graph.getContext('2d'); g.clearRect(0, 0, 456, 104); const line = (i, max, col) => { g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); this.hist.forEach((p, x) => g.lineTo(x * 4, 100 - Math.min(1, p[i] / max) * 94)); g.stroke(); }; line(1, 60, '#ff9d5c'); line(0, 2.5, '#f7b718'); this.tele.append(this.graph, h('span', { class: 'leg', html: '<span style="color:#f7b718">Speed</span> and <span style="color:#ff9d5c">current</span>' }));
  }
}
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
/** Rough count of extra POLLEN before the balance point. hive.load(): 1 = starts to move; one POLLEN adds about 0.128 (same figure the AI drivers use). */
export const POLLEN_LOAD = .128;
export const morePollen = hive => typeof hive.load === 'function' ? Math.ceil((1 - hive.load()) / POLLEN_LOAD - .1) : null;
