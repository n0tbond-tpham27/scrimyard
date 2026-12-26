// A session for several people at one device. The simulation is the ordinary one; what is there more than once is the driver: a Seat looks at the same match with its own robot,
// controls, display, camera and messages. A Seat is a Play whose own fields lie over those of the session (Object.create), so everything that Play says to a driver works for each of them.
import * as THREE from 'three';
import { Play, pieces } from '../play.js';
import { CameraRig, CAMERAS } from '../../render/cameras.js';
import { FlowerAssist, OnePress } from '../flower.js';
import { SpinUp } from '../spin.js';
import { h } from '../dom.js';
import { buildTouch } from '../touch.js';
import { prefs } from '../store.js';
import { view } from '../view.js';
import { sfx, drones, hush } from '../audio.js';
import { stationName } from '../stats.js';
import { named } from '../pad/glyph.js';
import { SeatInput, CrewInput } from './inputs.js';
import { Router } from './router.js';
import { SharedRig, sharedList, cut } from './camera.js';
import { SeatHud, badge, buttonsOf, legendRow } from './hud.js';
import { GAMES, Race } from '../../couch/games.js';
import { say } from '../lang.js';
import { pinLeft } from '../../game/rules.js';

const B = Play.prototype, other = a => a === 'red' ? 'blue' : 'red', own = (o, k, get) => Object.defineProperty(o, k, { get, configurable: true });
/** The app as one player sees it: his own controls, everything else is that of the app. Calls that change the app go to the app itself. */
const share = (app, more) => { const a = Object.assign(Object.create(app), more); for (const k of ['pause', 'resume', 'finish', 'go', 'play', 'notice']) a[k] = (...x) => app[k](...x); return a; };
/** For cfg.make: cfg.couch = { robots: how many people drive, crews: [{ players: [{ name, colour, dev, kb, as, intake, turns }] }] for robots[0], [1], ..., split, game } */
export const makePlay = (app, cfg) => new CouchPlay(app, cfg);

export class CouchPlay extends Play {
  /** A seat: that of its robot. The session as a whole has one only when nobody drives in AUTO. */
  get routine() { const L = !this.host && this.seats; return !L ? super.routine : L.every(s => s.routine) ? L[0].routine : ''; }
  get solo() { return !this.cfg?.fixed; } // nobody else waits: AUTO may be skipped. fixed: not in a tournament, where every match is the same
  async build(onProgress) {
    this.real = this.app; await super.build(onProgress); const { app, cfg, sim } = this, C = cfg.couch; this.game = GAMES[C.game] || GAMES.match; this.split = !!C.split; let no = 0;
    this.sides = [...new Set(C.crews.map((_, i) => sim.robots[i].alliance))]; this.rivals = this.sides.length > 1;
    this.rig = new SharedRig(this.rivals ? 'audience' : this.sides[0], sim.robots[0]); const L = this.cams = sharedList(C.crews.length); this.rig.set(L.some(c => c[0] === C.camera) ? C.camera : C.crews.length > 1 ? 'duo' : prefs.view.camera);
    this.flower = null; this.hud.drawMap = this.hud.drawTele = () => {}; const root = this.hud.root; root.classList.add('couch'); this.box = h('div', { class: 'cpviews' }); root.prepend(this.box);
    this.seats = C.crews.map((c, i) => this.seat(c, i, c.players.map(p => new SeatInput(app.input, { ...p, no: no++ })))); this.people = this.seats.flatMap(s => s.parts); this.bySim = new Map(this.seats.map(s => [s.me.index, s]));
    const calm = Object.create(this.seats[0].app.input, { rumble: { value() {} } }); this.app = share(app, { input: calm }); // what the session itself says does not shake anybody's controller
    for (const m of [this.ring, this.mark, this.dots]) m.visible = false; this.dots.count = 0;
    this.router = new Router(app, this.people, { free: (p, i, on) => this.stranger(p, i, on) }).start();
    if (this.game.now) { const teams = this.sides.concat(sim.robots.some(r => !this.sides.includes(r.alliance)) ? other(this.sides[0]) : []); this.race = new Race(sim, this.game, teams, { count: s => { this.hud.say(String(s), s === 3 ? this.goalText() : null, 900); sfx.tick(); }, go: () => { this.hud.say('Go', null, 700); sfx.teleop(); }, end: r => this.raceOver(r) }); root.classList.add('race'); }
    this.legends(); this.place();
  }
  seat(crew, i, parts) {
    const { app, sim } = this, s = Object.create(this), me = sim.robots[i], input = parts.length > 1 ? new CrewInput(app.input, parts) : parts[0], C = this.cfg.couch, D = share(app, { input, pad: { sig: () => app.pad.sig() + parts.map(p => p.pads.cur?.id || '').join() } });
    Object.assign(s, { host: this, no: i, crew, parts, me, app: D, tank: me.spec.drive?.type === 'tank', flower: new FlowerAssist(sim, me), spinUp: new SpinUp(me.spec), press: new OnePress(), cmd: { autoAim: true }, told: null, fell: null, box: null }); let centric = prefs.view.centric; own(s, 'centric', () => centric);
    s.hud = new SeatHud({ big: this.hud, crew: crew.players, station: stationName(me) }); s.tipBox = s.hud.tip; this.box.append(s.hud.root); this.glass(s); this.extras.call(s); s.ring.material.color.set(crew.players[0].colour); s.ring.material.opacity = .8;
    s.ownRig = new CameraRig(); s.ownRig.set(crew.camera || prefs.view.camera); s.tagEl = h('div', { class: 'cptag', 'aria-hidden': 'true' }, crew.players.map(badge)); this.box.append(s.tagEl); s.shared = Object.create(this.rig, { update: { value() {} } }); // the shared picture moves once a frame, not once a player
    const on = (k, f) => input.on(k, f); on('pause', () => this.pauseBy(s)); on('camera', () => this.nextCamera(s)); on('nectar', () => B.nectar.call(s)); on('reset', () => this.resetField()); on('skip', () => this.skipAuto()); on('hud', () => this.hideHud()); on('toggle', a => a === 'intake' ? B.intakeSays.call(s) : a === 'aim' && B.aimSays.call(s)); on('intakefull', () => B.intakeSays.call(s, true));
    on('path', () => { prefs.view.path = !prefs.view.path; }); on('centric', () => { centric = centric === 'field' ? 'robot' : 'field'; s.hud.toast(centric === 'field' ? 'Field centric' : 'Robot centric', '', 1300); }); on('notmine', ({ a, from }) => { const o = input.of?.(a), p = o && crew.players[parts.indexOf(o)]; if (p && o !== from) s.hud.toast(`${p.name} has that button`, '', 1200); });
    return s;
  }
  /** Two people at one tablet: each has the usual touch controls on his half of the picture. */
  glass(s) { if (s.parts[0].seat.kind !== 'touch') return; s.touch = buildTouch(s.parts[0], { spec: s.me.spec, own: false }); s.hud.root.classList.add('glass'); s.hud.root.prepend(h('div', { class: 'cpglass touchui' }, s.touch.root)); this.split = true; }
  /** Which robots a race is about, in one line. */
  goalText() { return this.game.id === 'tips' ? 'First to 3 TIPs' : 'Empty the two FLOWERS on your side'; }
  /** What each player presses, until the match is under way. */
  legends() { for (const s of this.seats) { if (s.touch) continue; s.hud.legend.replaceChildren(...s.parts.map((p, i) => h('div', {}, s.parts.length > 1 && badge(s.crew.players[i]), legendRow(buttonsOf(p, s.me.spec).slice(0, this.seats.length > 2 ? 4 : 6))))); s.hud.legend.hidden = false; } this.legendT = 9; }

  // ---- simulation --------------------------------------------------------------------------------------------------------
  command(dt) { for (const s of this.seats) B.command.call(s, dt); if (this.race && this.race.state !== 'go') for (const s of this.seats) Object.assign(s.me.cmd, { shoot: false, spin: false }); }
  nectarWaits() { for (const s of this.seats) B.nectarWaits.call(s); }
  checkReach() { for (const s of this.seats) B.checkReach.call(s); }
  step(dt) { const t = this.sim.time; super.step(dt); this.race?.update(this.sim.time - t); if (this.legendT > 0 && (!this.race || this.race.state === 'go') && this.sim.match.phase !== 'pre' && this.driving && (this.legendT -= dt) <= 0) for (const s of this.seats) s.hud.legend.hidden = true; }
  cues() {
    super.cues(); for (const s of this.seats) { const v = Math.hypot(s.me.vel.x, s.me.vel.z), dv = (s.speed ?? v) - v; s.speed = v; if (dv > .45) { if (s.no) sfx.bump(dv * 2); s.app.input.rumble(Math.min(1, dv), 90); } }
  }
  /** What concerns one robot goes to its player, the rest to everybody. */
  event(e) {
    const T = e.type, s = this.bySim.get(e.robot ?? e.index), of = a => this.seats.filter(x => x.me.alliance === a), keep = () => this.stats.event(e), name = e.alliance === 'red' ? 'Red' : 'Blue';
    if (T === 'pin') this.bySim.get(e.pinner)?.hud.pinWarn(pinLeft(e.count));
    if (T === 'phase') for (const x of this.seats) if (e.phase === 'auto' || e.phase === 'teleop' && x.routine) x.app.input.rpmTrim = 0;
    if (T === 'hiveTip') { keep(); const mine = of(e.alliance); sfx.tip(mine.length > 0); this.hud.toast(`${name} HIVE tipped, +20`, e.alliance); for (const x of this.seats) { const m = mine.includes(x); x.app.input.rumble(m ? .8 : .3, 260); if (m) x.hud.say(this.race ? 'TIP' : '+20', null, 900); } }
    else if (T === 'shot') { keep(); sfx.shot(s ? 1 : .4, this.sim.robots[e.robot ?? e.index]?.spec.shooter?.type === 'catapult'); s?.app.input.rumble(.35, 70, true); }
    else if (T === 'intake') { keep(); if (s) sfx.intake(); }
    else if (T === 'righted') s?.hud.toast('Back on its wheels', s.me.alliance, 1600);
    else if (T === 'jam') s?.hud.toast(`Jam. Hold ${named('reverse', s.app.input)} to clear it.`, '', 2600);
    else if (T === 'pin') this.bySim.get(e.pinned)?.hud.toast(`You are being pinned, ${e.count} s`, other(this.bySim.get(e.pinned).me.alliance), 1100);
    else if (T === 'humanNectar') { const l = of(e.alliance); if (l.length) sfx.nectar(); for (const x of l) { x.asked = false; x.hud.toast(`NECTAR in your LOADING ZONE, ${e.left} left`, e.alliance); } }
    else if (T === 'score') { if (!this.race) for (const x of of(e.alliance)) B.scoreFell.call(x, e); }
    else super.event(e);
  }
  raceOver(r) { const w = r.winner && (r.winner === 'red' ? 'Red' : 'Blue'); sfx.done(); this.hud.say(this.race.sides.length < 2 ? r.done ? `${r.time.toFixed(1)} s` : say('Time', 'over') : w ? `${w} wins` : 'Tie', null, 0); setTimeout(() => this.app.session === this && this.app.finish(), this.app.testMode ? 0 : 1500); }

  // ---- drawing -----------------------------------------------------------------------------------------------------------
  /** One picture for all, or one each. On the results always one. */
  get single() { return !this.split || this.app.screen === 'results' || this.seats.length < 2; }
  setSplit(on) { if (this.seats.some(s => s.parts[0].seat.kind === 'touch')) on = true; this.split = this.cfg.couch.split = on; this.place(); this.cfg.couch.onSplit?.(on); }
  place(W = view.W, H = view.H) {
    const one = this.single, n = this.seats.length, R = this.rects = cut(one ? 1 : n, W, H), k = [one, n, W, H].join(); if (k === this.placeK) return; this.placeK = k; this.box.dataset.view = one ? 'one' : n === 2 ? R[0][2] < W ? 'side' : 'stack' : 'four'; this.hud.root.classList.toggle('split', !one);
    this.seats.forEach((s, i) => { const e = s.hud.root.style, r = one ? [Math.round(W * i / n), 0, Math.round(W / n), H] : R[i]; s.rig = one ? s.shared : s.ownRig; ['left', 'top', 'width', 'height'].forEach((k, j) => { e.setProperty(k, r[j] + 'px'); }); s.hud.root.classList.toggle('slim', r[2] < 520 || r[3] < 420); s.hud.root.classList.toggle('tight', r[2] < 350); });
  }
  draw(dt, W, H) {
    this.place(W, H); this.move(dt); const one = this.single;
    if (one) this.rig.follow(dt, this.seats.map(s => this.pose[s.me.index]), { fov: prefs.view.fov, seat: prefs.view.seat, spec: this.me.spec, centric: this.seats[0].centric, yaw: this.me.yaw, aspect: W / H, shift: H * .055, W, H, floorY: this.app.fieldData.floorOutsideY });
    this.seats.forEach((s, i) => { const r = this.rects[one ? 0 : i]; B.see.call(s, dt, r[2], r[3]); s.markOn = s.mark.visible; s.dotsOn = s.dots.count > 0; if (one) this.label(s, W, H); else s.tagEl.hidden = true; });
    this.frameN = (this.frameN || 0) + 1; this.board(); this.screen(); B.autoBar.call(this); this.hear(); const cam = one ? this.rig.cam : this.seats[0].rig.cam; this.dress(one ? null : this.seats[0]);
    return { scene: this.scene, camera: cam, paint: one ? null : r => this.paint(r, W, H) };
  }
  autoBar() {} // the session draws it once, not every seat
  /** The scoreboard. In a race it shows the race. */
  board() { const { sim, race } = this, G = this.game, side = a => ({ total: race.n[a], tips: race.n[a] }), S = race ? Object.create(sim, { match: { value: { phase: 'practice', elapsed: race.t, clock: 0, score: { red: side('red'), blue: side('blue') } } } }) : sim;
    this.hud.update(S, this.me, { why: 'idle', input: this.app.input, camera: '', centric: '', fps: this.fps, simMs: this.simMs, ...(race && { phase: G.name, words: Object.fromEntries(['red', 'blue'].map(a => [a, `${a === 'red' ? 'Red' : 'Blue'}, ${race.sides.includes(a) ? G.words(race.n[a]) : 'nobody'}`])) }) }); }
  /** Name over the robot, in the shared picture. */
  label(s, W, H) { const p = this.pose[s.me.index].p, v = this.vec ||= new THREE.Vector3(); v.set(p.x, p.y + (s.me.spec.dims?.h || .35) + .12, p.z).project(this.rig.cam); const off = v.z > 1 || this.app.screen !== 'play'; if (s.tagEl.hidden !== off) s.tagEl.hidden = off; if (!off) s.tagEl.style.transform = `translate(${((v.x + 1) / 2 * W).toFixed(1)}px,${((1 - v.y) / 2 * H).toFixed(1)}px) translate(-50%,-100%)`; }
  /** The scene as one player sees it: fog, stands and helpers follow his camera. null: the shared picture. */
  dress(seat) {
    const { arena } = pieces(), mode = (seat ? seat.rig : this.rig).mode, lone = seat || this.seats.length < 2, top = mode === 'top', behind = seat ? seat.me.alliance : mode === 'driver' ? this.rig.station : mode === 'duo' ? this.rig.side : null; this.scene.fog.near = top ? 30 : 10; this.scene.fog.far = top ? 60 : 24; arena.cone.visible = !top && mode !== 'duo'; /* the lamp hangs in front of a camera that high */ for (const a of ['red', 'blue']) arena.stand[a].visible = a !== behind;
    for (const s of this.seats) { s.ring.visible = !(mode === 'robot' && (s === seat || lone)); s.mark.visible = s.markOn && (!seat || s === seat); s.dots.visible = s.dotsOn && (!seat || s === seat); }
  }
  /** One picture after the other into its part of the window. Shadows are the same for all and are made once. */
  paint(r, W, H) {
    const sm = r.shadowMap, auto = sm.autoUpdate; r.setScissorTest(true);
    this.seats.forEach((s, i) => { const [x, y, w, k] = this.rects[i]; this.dress(s); if (i) { sm.autoUpdate = false; sm.needsUpdate = false; } r.setViewport(x, H - y - k, w, k); r.setScissor(x, H - y - k, w, k); r.render(this.scene, s.rig.cam); });
    sm.autoUpdate = auto; r.setScissorTest(false); r.setViewport(0, 0, W, H);
  }
  /** Every driven robot is heard from its own side of the room. */
  hear() { if (this.paused) hush(); else drones(this.seats.map(s => s.me)); }

  // ---- actions -----------------------------------------------------------------------------------------------------------
  nextCamera(s = null) {
    const L = this.single ? this.cams : CAMERAS, rigs = this.single ? [this.rig] : s ? [s.ownRig] : this.seats.map(x => x.ownRig), n = L[(L.findIndex(c => c[0] === rigs[0].mode) + 1) % L.length]; for (const r of rigs) r.set(n[0]);
    if (this.single) { this.cfg.couch.camera = n[0]; this.hud.toast(n[1] + ' camera', '', 1300); } else for (const x of this.seats) if (rigs.includes(x.ownRig)) { x.crew.camera = n[0]; x.hud.toast(n[1] + ' camera', '', 1300); }
  }
  resetField() { if (!this.practice || this.cfg?.noReset || this.race) return; try { this.sim.match.resetField(); } catch (e) { console.warn(e); } for (const s of this.seats) { s.app.input.resetToggles(); s.spinUp.reset(); s.press.reset(); s.flower.reset(); s.asked = false; s.saidT = s.hintT = s.fullN = 0; s.ownRig.cut = true; } this.wasReset(); }
  flip() {}
  who(s) { return s.crew.players.map(p => p.name).join(' and '); }
  /** Headline of the pause sheet. Real names need a font with all letters. */
  head(o, t) { const e = o.querySelector('h2'); e.textContent = t; e.classList.toggle('named', this.seats.some(s => s.crew.players.some(p => !/^P\d$/.test(p.name)))); o.querySelector('.sheet').setAttribute('aria-label', t); }
  pauseBy(s) { this.app.pause(); const o = this.real.overlay; if (o) { const t = `Paused by ${this.who(s)}`; this.head(o, t); } }

  // ---- a controller goes, and comes back --------------------------------------------------------------------------------
  /** Called by ui/pad/index.js. True: dealt with here. */
  padLost(pad) {
    const p = this.people.find(x => x.seat.kind === 'pad' && x.seat.index === pad.index && !x.lost), A = this.real; if (!p) return true; p.lost = true; p.lostId = pad.id; p.clear(); if (A.screen !== 'play') return true;
    if (!A.overlay) A.pause(); this.tellLost(); return true;
  }
  tellLost() {
    const A = this.real, o = A.overlay, l = this.people.filter(x => x.lost).map(x => this.playerOf(x).name); if (!o || !l.length) return; A.pad.wait = o; this.head(o, `${l.join(' and ')}: controller gone`); o.querySelector('.padlost')?.remove();
    o.querySelector('.body').prepend(h('p', { class: 'hint padlost', role: 'alert' }, `Plug it in again, or press a button on another controller: that one then belongs to ${l[0]}.`));
  }
  playerOf(part) { for (const s of this.seats) { const i = s.parts.indexOf(part); if (i >= 0) return s.crew.players[i]; } return null; }
  /** Another controller, or the same one again: it takes the place of the one that went. */
  takeUp(pad) {
    const A = this.real, l = this.people.filter(x => x.lost), p = l.find(x => x.lostId === pad.id) || l[0]; if (!p || this.people.some(x => x.seat.kind === 'pad' && x.seat.index === pad.index && !x.lost)) return false; p.seat.index = pad.index; p.lost = false; const who = this.playerOf(p); who.dev.index = pad.index; who.dev.id = pad.id; p.clear(); this.legends();
    if (l.length > 1) { this.tellLost(); return true; } A.notice(`${who.name} has a controller again`); A.input.device = 'gamepad'; if (A.pad.wait && A.pad.wait === A.overlay) { A.pad.wait.querySelector('h2').textContent = 'Paused'; A.pad.wait.querySelector('.padlost')?.remove(); A.pad.go(); } return true;
  }
  padBack(pad) { return this.takeUp(pad); }
  stranger(pad, i, on) { return !!on && this.people.some(x => x.lost) && this.takeUp(pad); }

  dispose() {
    this.router?.stop(); drones([]); super.dispose(); for (const s of this.seats || []) for (const m of [s.ring, s.mark, s.dots]) if (m) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.dispose?.(); }
  }
}
