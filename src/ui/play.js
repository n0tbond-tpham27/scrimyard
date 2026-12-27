// One running match or practice session: builds the sim, steps it at 240 Hz, draws interpolated frames, turns sim events into HUD and sound.
import * as THREE from 'three';
import { createSim } from '../sim/engine.js';
import { predictPath, shotEnvelope } from '../sim/aim.js';
import { DT, MATCH } from '../shared/constants.js';
import { h, icon } from './dom.js';
import { createFieldView } from '../render/fieldView.js';
import { RobotView } from '../render/robotView.js';
import { CameraRig, CAMERAS } from '../render/cameras.js';
import { buildArena, studioEnv, freeRoom, freeShadow } from '../render/arena.js';
import { allSpecs, getSpec, loadGLB, withVariant } from '../render/assets.js';
import { isPlain, setPlain, dress, undress } from '../render/plain.js';
import { Hud } from './hud.js';
import { buildTouch } from './touch.js';
import { Coach } from './coach.js';
import { DriverStats, stationName } from './stats.js';
import { lineUp } from './startSpots.js';
import { autoOf } from './autoPick.js';
import { sideOf } from '../game/geom.js';
import { plateNumber } from './specs.js';
import { prefs, save, isTouch } from './store.js';
import { sfx, drone, hush } from './audio.js';
import { forAction, has, named, tell } from './pad/glyph.js';
import { SpinUp, wheelState } from './spin.js';
import { AutoLine } from './autoSays.js';
import { FlowerAssist, OnePress, canEmpty, dropsNectar, flowerCommand, flowerPrompt, flowerWhy } from './flower.js';
import { open as openAside } from '../aside/link.js';
import { put, say } from './lang.js';
import { wearLooks } from './looks/play.js';
import { pinLeft } from '../game/rules.js';

let arena = null, fieldView = null, building = null; // built once, kept between matches
const TQ = new THREE.Quaternion(), other = a => a === 'red' ? 'blue' : 'red', lerp = (a, b, t) => a + (b - a) * t;
export async function buildVenue(renderer, fieldData, mobile, onProgress) {
  if (!arena) arena = buildArena(renderer, fieldData, { mobile });
  if (!fieldView) await (building ||= createFieldView({ THREE, fieldData, loadGLB, onProgress, mobile, scene: arena.scene }).then(v => { fieldView = v; if (v.group && !v.group.parent) arena.scene.add(v.group); }).finally(() => { building = null; }));
  setPlain(isPlain(), arena.scene); if (isPlain()) await plain(true, renderer);
}
/** Hall and FIELD, for the replay viewer: it draws with the same pieces. */
export const pieces = () => ({ arena, fieldView }), cells = cellOf;
export const venue = () => arena?.scene;
/** On a phone one point of the shadow map covers 5 mm: finer detail casts no shadow of its own. */
function cellOf(mobile) { return mobile ? .006 : 0; }
/** A robot as the others in a match are drawn: once made, its model stays ready. */
export const warmRobot = (spec, mobile) => new RobotView(spec, { lo: true, simple: true, cell: cellOf(mobile) });
/** Sees the whole hall at once: for getting it ready (main.js, warm). */
export const warmCamera = () => { const c = new THREE.PerspectiveCamera(110, 2, .03, 40); c.position.set(-3.4, 2, 1); c.lookAt(0, .5, 0); c.updateMatrixWorld(); return c; };
/** After a lost graphics context: the light of the room was drawn on the card and is gone. */
export const relight = renderer => { if (arena) arena.scene.environment = isPlain() ? null : studioEnv(renderer, false); };
/** The plain picture (render/plain.js) on or off, at once. The picture of the floor may come later; resolves when it is there. */
export async function plain(v, renderer, softly = false) {
  const change = setPlain(v, arena?.scene, softly); if (!arena || !fieldView) return; if (!v && !arena.scene.environment) relight(renderer); fieldView.plain(v); if (!v) { renderer.shadowMap.needsUpdate = true; return; } freeRoom(arena.scene); freeShadow(arena.key); if (!change) dress(arena.scene);
  const t = fieldView.group.getObjectByName('field_tile'), had = t?.userData.plain; if (await fieldView.floor() && !had && isPlain()) { undress(t); fieldView.plain(true); dress(t); }
}
/** Ask for what the plain picture needs, ahead of time. */
export const plainSoon = () => { fieldView?.floor(); };

export const fieldQuality = low => fieldView?.setQuality?.(low ? 'low' : 'high');

export class Play {
  static async create(app, onProgress, cfg) { const p = cfg?.make ? cfg.make(app, cfg) : new Play(app, cfg); try { await p.build(onProgress); } catch (e) { p.dispose(); throw e; } return p; }
  constructor(app, cfg = null) { this.app = app; this.cfg = cfg; /* set by a mode (docs/MODES.md), null for an ordinary match */ this.acc = 0; this.paused = true; this.manual = null; this.fps = 60; this.simMs = 0; this.slowFor = 0; this.fN = this.saidT = this.hintT = 0; }
  async build(onProgress) {
    const { app } = this, wait = app.gate?.wait || (p => p) /* ends with an error when the player cancels */, game = this.online = this.cfg?.online || null; if (game) this.cfg = { mode: game.mode, robots: game.robots, watch: game.role === 'spectator', noReset: !game.host, online: game, ...(game.onEnd && { onEnd: game.onEnd }), ...(game.onLeave && { onLeave: game.onLeave, leaveLabel: 'Leave the match' }) }; // a match found by the server has a screen of its own afterwards
    const { cfg } = this, S = cfg ? { ...prefs.setup, mode: cfg.mode, alliance: cfg.robots[0].alliance, slot: cfg.robots[0].slot } : app.coaching ? { ...prefs.setup, mode: 'practice', practiceBots: false, slot: 1, start: null, turn: 0, calibration: 'official' } : app.trying ? { ...prefs.setup, mode: 'practice' } : prefs.setup, me = cfg ? cfg.robots[0].spec : withVariant(getSpec(prefs.robot), prefs.variant[prefs.robot]), all = allSpecs(), bag = [], any = () => { if (!bag.length) bag.push(...(all.length > 1 ? all.filter(s => s.id !== me.id) : all)); return bag.splice(Math.random() * bag.length | 0, 1)[0]; }, /* each other robot once before any comes twice */ pick = v => v === 'none' ? null : v === 'auto' ? any() : getSpec(v) || any();
    const robots = [{ spec: me, alliance: S.alliance, slot: S.slot, controller: 'player' }], add = (v, a, n, level, style) => { const spec = pick(v); if (spec) robots.push({ spec, alliance: a, slot: n, controller: 'bot', bot: { level, style } }); };
    if (cfg) robots.splice(0, 1, ...cfg.robots.map(r => ({ ...r, plate: r.plate || (game && r.name) || undefined }))); else if (S.mode === 'match' || S.practiceBots) {
    add(S.partner, S.alliance, 3 - S.slot, S.partnerLevel, 'offense');
    add(S.opp1, other(S.alliance), 1, S.oppLevel, S.defence === 'heavy' ? 'defense' : 'offense'); add(S.opp2, other(S.alliance), 2, S.oppLevel, S.defence !== 'none' ? 'defense' : 'offense'); }
    if (!game) lineUp(app.fieldData, robots.map((r, i) => i ? r : { ...r, want: cfg ? cfg.start || null : S.start, turn: cfg ? cfg.turn || 0 : S.turn })).forEach((p, i) => { robots[i].start = p; });
    this.practice = S.mode === 'practice';
    const what = game ? app.aside && game.hostArgs?.({ fieldData: app.fieldData }) || null : { fieldData: app.fieldData, robots, mode: S.mode, seed: cfg?.seed ?? Math.random() * 1e9 | 0, options: { hiveCalibration: cfg ? 'official' : S.calibration, playerAuto: autoOf(app), ...(S.mode === 'practice' && !cfg && !app.coaching ? { playerLoad: 2 } : null) /* room to collect at once; the other two lie ahead */, ...cfg?.options } };
    this.plan = robots.map(r => r.controller !== 'player' ? '' : r.auto || what?.options?.playerAuto || 'drive'); /* what each person's robot does in AUTO */
    if (app.aside && what) try { this.far = await wait(openAside(app, what, { watch: !!cfg?.watch })); this.far.play = this; if (game) game.far(this.far); } catch (e) { if (e.cancelled) throw e; console.warn('worker', e); await wait(app.physics()); } // no worker: as ever
    this.sim = this.far ? this.far.sim : game ? await wait(game.createSim({ RAPIER: app.RAPIER, fieldData: app.fieldData })) : await createSim({ RAPIER: app.RAPIER, ...what });
    this.me = this.sim.robots[0]; this.flower = cfg?.watch ? null : new FlowerAssist(this.sim, this.me); this.spinUp = new SpinUp(cfg?.watch ? null : this.me.spec); this.press = new OnePress(); this.tank = me.drive?.type === 'tank'; this.stats = new DriverStats(this.sim, this.me);
    this.scene = arena.scene; this.rig = new CameraRig(); this.rig.set(cfg?.watch ? 'broadcast' : prefs.view.camera); arena.stand[S.alliance].visible = false; arena.stand[other(S.alliance)].visible = true;
    const people = cfg?.couch ? cfg.couch.sharp : 1 /* robots drawn with every part: those that are looked at closely */, lo = app.mobile || app.quality === 'low', part = robots.map(() => 0), prog = (i, v) => { part[i] = v; onProgress?.(part.reduce((a, b) => a + b, 0) / part.length); };
    this.plates = []; this.views = robots.map((r, i) => { const v = new RobotView(r.spec, { alliance: r.alliance, lo: i >= people || lo, simple: i >= people, cell: cellOf(app.mobile), plate: this.plates[i] = r.plate || i === 0 && prefs.number || plateNumber(r.spec, (r.alliance === 'red' ? 'R' : 'B') + r.slot) }); this.scene.add(v.group); return v; });
    await wait(Promise.all(this.views.map((v, i) => v.load(p => prog(i, p)).finally(() => prog(i, 1)))));
    wearLooks(this); dress(this.scene); this.extras(); fieldView.reset?.(this.sim);
    this.touch = (isTouch() || app.forceTouch) && !cfg?.couch ? buildTouch(app.input, me && { spec: me }) : null;
    this.hud = new Hud({ alliance: S.alliance, practice: this.practice, tank: this.tank, touch: !!this.touch, actions: { pause: () => app.pause(), camera: () => this.nextCamera(), map: () => this.flip('map'), telemetry: () => this.flip('telemetry'), reset: () => this.resetField(), mute: () => app.mute(), mark: cfg?.watch || cfg?.couch ? null : () => app.reports?.mark() } });
    if (this.touch && !cfg?.watch) { this.hud.root.append(this.touch.root); this.hud.root.classList.toggle('onpad', app.input.device === 'gamepad'); } if (cfg?.watch) this.hud.root.classList.add('watching'); if (game?.el) this.hud.root.append(game.el);
    this.placed = () => { this.balls.clear(); this.snap(); }; // a mode moved robots or balls: do not draw a slide
    app.input.resetToggles(); this.prev = this.sim.robots.map(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() })); this.pose = this.sim.robots.map(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), yaw: 0 })); this.balls = new Map(); this.hives = {}; this.snap();
    if (!this.far) for (let i = 0; i < 40 && this.sim.match.phase === 'pre'; i++) this.sim.step(); this.sim.drainEvents(); this.snap(); if (app.coaching) { this.coach = new Coach(this); app.coaching = false; }
  }
  extras() {
    // ring on the tiles under your robot, and the shot preview
    const shape = new THREE.Shape(), hole = new THREE.Path(), R = .37; for (let i = 0; i <= 6; i++) { const a = i * Math.PI / 3; shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * R, Math.sin(a) * R); hole[i ? 'lineTo' : 'moveTo'](Math.cos(a) * (R - .016), Math.sin(a) * (R - .016)); } shape.holes.push(hole);
    this.ring = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55, depthWrite: false })); this.ring.rotation.x = -Math.PI / 2; this.ring.renderOrder = 2; this.scene.add(this.ring);
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(.011, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .85, toneMapped: false }), 60); this.mark = this.ring.clone(); this.mark.material = this.ring.material.clone(); this.mark.material.color.set(0x3fe0a0); this.mark.material.opacity = .95; this.mark.scale.setScalar(.8); this.mark.visible = false; this.scene.add(this.mark); this.dots.frustumCulled = false; this.dots.count = 0; this.scene.add(this.dots); this.dm = new THREE.Matrix4();
  }
  // ---- simulation ----------------------------------------------------------------------------------------------------
  snap() {
    this.sim.robots.forEach((r, i) => { this.prev[i].p.copy(r.pos); this.prev[i].q.copy(r.quat); });
    for (const b of this.sim.balls.list) { let s = this.balls.get(b); if (!s) this.balls.set(b, s = { x: 0, y: 0, z: 0, st: '' }); s.x = b.pos.x; s.y = b.pos.y; s.z = b.pos.z; s.st = b.state; }
    for (const a of ['red', 'blue']) this.hives[a] = this.sim.field.hives[a].angle;
  }
  command(dt) {
    if (this.cfg?.watch) { this.app.input.poll(dt, { yaw: 0, heading: null }); const p = this.app.input.pads.cur, x = p ? p.ax[2] : 0; if (Math.abs(x) > .2) this.rig.dragOrbit(x * 420 * dt, 0); return; } // bots drive every robot
    this.full = this.me.held.length >= (this.me.spec.path?.capacity || 4); let c = this.manual || this.app.input.poll(dt, { yaw: this.me.yaw, heading: this.rig.heading(this.me.alliance, this.centric), tank: this.tank, full: this.full, busy: this.press.go, ...(this.touch || this.app.input.oneStick ? this.aimInfo() : null) });
    if (!this.manual) this.helpers(c, dt); this.sent = c; if (this.flower && !this.manual) c = this.flowerButton(c, dt); if (!this.far) Object.assign(this.me.cmd, c); this.cmd = c; this.intakeHint(dt); this.aimHints(c);
  }
  /** What one press starts: the flywheel (spin.js) and the job at a FLOWER (flower.js). Both only write the driver's command. */
  helpers(c, dt) {
    const { me } = this, I = this.app.input, U = this.spinUp, idle = !this.driving || me.enabled === false, down = I.down('spin'), had = U.on, fresh = down && !U.was; c.flower = this.press.step(this.flower, dt, { down: c.flower, c, on: prefs.flowerAssist && !idle });
    const FLY = 'Flywheel on. Now collect POLLEN.', run = U.step(dt, { down, held: this.noAmmo ? 0 : me.held.length, cap: me.spec.path?.capacity || 4, inRange: !!c.autoAim && !!me.telemetry?.aim?.inRange, by: prefs.autoSpin, idle }); if (run) c.spin = true; else if (had && this.said === FLY) this.saidT = 0;
    if (!fresh || idle || this.coach && !this.coach.over) return; if (!U.wheel) this.notice('This robot has no flywheel. {shoot} is all it needs.', 2.6); else if (had && !U.stop && U.auto) this.notice('The flywheel runs already. It spins up by itself.', 1.8); else if (!me.held.length && !U.stop /* this press stops it */) this.notice(FLY, 1.8);
  }
  get centric() { return prefs.view.centric; }
  /** The AUTO routine of this player's robot, or '' for somebody who drives in AUTO too. */
  get routine() { const a = this.plan?.[this.me.index]; return a && a !== 'drive' ? a : ''; }
  /** The player drives, not the AUTO routine. */
  get driving() { return !['auto', 'transition'].includes(this.sim.match.phase) || !this.routine && !this.cfg?.watch; }
  /** Holding the FLOWER button near a FLOWER does the whole job (flower.js). As long as it can do nothing, the display says why. */
  flowerButton(c, dt) {
    const A = this.flower; const job = this.hadJob, far = this.far, m = this.me.cmd, o = far ? A.job ? { ...c, flower: m.flower, intake: m.intake } : c /* the worker does it, with the state of its own step; here is what it said */ : flowerCommand(A, c, dt, { on: prefs.flowerAssist, driving: this.driving }); this.hadJob = A.job; if (!this.driving || this.me.enabled === false) return o;
    if (!c.flower) this.fN = 0; else if (prefs.flowerAssist && A.note) this.notice(A.note, 2.6); else if (!A.job && !A.done && this.fN++ % 8 === 0) { const t = flowerWhy(A); if (t) { const x = A.tools.length || dropsNectar(this.me.spec) ? t : t + this.loaders(); if (x === this.said && this.saidT > 0) this.saidT = Math.max(this.saidT, .5); else this.notice(x); } } else if (A.job && !job) this.saidT = 0;
    return o;
  }
  /** Which robots have what this one lacks. */
  loaders() { const l = allSpecs().filter(canEmpty).map(s => s.name.split(/[,(]/)[0].trim()); return l.length ? ` ${l.slice(0, 3).join(', ').replace(/, ([^,]*)$/, ' and $1')} ${l.length > 1 ? 'have' : 'has'} one.` : ''; }
  /** A line in the middle, over the instruments, for s seconds. '{shoot}' becomes the button of the device in use. */
  notice(t, s = 2.6) { this.said = t; this.saidT = s; }
  /** The intake button was pressed. */
  intakeSays(full) { if (this.cfg?.watch) return; this.hintT = .5; const on = this.app.input.toggles.intake; this.notice(full ? 'Full: 4 on board. Shoot first, then the intake runs again by itself.' : !on ? 'Intake OFF. {intake} switches it on again.' : this.full && prefs.stopFull ? 'Intake ON. It starts when there is room: shoot first.' : 'Intake ON', on && !full ? 1.8 : 3); }
  /** The auto-aim button was pressed. */
  aimSays() { if (this.cfg?.watch) return; this.notice(this.app.input.toggles.aim ? 'Auto-aim ON' : 'Auto-aim OFF: you aim by hand. {aim} switches it on again.', this.app.input.toggles.aim ? 1.8 : 3); }
  /** Driving into balls while the intake stands still: say why it takes none. */
  intakeHint(dt) {
    if (this.saidT > 0 && ((this.saidT -= dt) <= 0 || !this.full && /^Full/.test(this.said) && !this.flower?.done)) this.saidT = 0; if (this.hintT > 0) { this.hintT -= dt; return; } const c = this.cmd, me = this.me; if (this.manual || c.intake || this.flower?.job || !this.driving || me.enabled === false || !(me.path?.inMouth > 0) || Math.hypot(c.fwd, c.strafe) < .15) { this.bumpT = 0; return; }
    if ((this.bumpT = (this.bumpT || 0) + dt) < .2) return; this.bumpT = 0; const on = this.app.input.toggles.intake; if (on && (this.fullN = (this.fullN || 0) + 1) > 4) return; this.hintT = 6; this.notice(on ? 'Full: 4 on board. Hold {shoot} first, then collect.' : 'The intake is OFF. {intake} switches it on.', 3);
  }
  /** Said once: keys that move nothing on this robot, and how to get rid of a trim. */
  aimHints(c) {
    if (this.manual || !this.driving) return; const S = this.me.spec.shooter || {}, told = this.told ||= new Set(), once = (k, t) => { if (!told.has(k)) { told.add(k); this.notice(t, 4); } }, e = S.elevDeg;
    if (c.hood && e && e.max - e.min < .5) once('hood', `The hood of this robot is fixed at ${Math.round(e.min)}°. Its distance comes from the flywheel: {rpmUp} and {rpmDown}.`); else if (c.turret && !S.turret) once('turret', 'This robot has no turret. It aims by turning.');
    else if (c.autoAim && this.trimText()) once('trim', 'You are trimming auto-aim. {aim} twice sets it back to zero.');
  }
  /** What the trim keys have changed, or ''. */
  trimText() { const { me } = this, r = Math.round(this.app.input.rpmTrim / 5) * 5, deg = (v, a, b) => { const d = Math.round((v || 0) * 573) / 10; return d ? `${Math.abs(d)}° ${d > 0 ? a : b}` : ''; }, l = [r && `${r > 0 ? '+' : '−'}${Math.abs(r)} rpm`, deg(me.trimAz, 'left', 'right'), me.shooter?.hoodMax - me.shooter?.hoodMin > .01 && deg(me.trimEl, 'up', 'down')].filter(Boolean); return l.length ? 'Trim ' + l.join(', ') : ''; }
  /** What the display says about the intake: on, off, full, rev, or null while the robot drives itself. */
  intakeState() { const c = this.cmd || {}, on = this.app.input.toggles.intake; return this.cfg?.watch || !this.driving ? null : c.intake < 0 ? 'rev' : c.intake > 0 ? 'on' : !on ? 'off' : this.full && prefs.stopFull ? 'full' : 'on'; }
  /** At a FLOWER or not at all: what the display says while the robot works by itself. */
  jobTip() { const A = this.flower; return A?.job && this.press.go && !A.done ? A.place ? 'Filling the FLOWER. Drive away to stop.' : A.waits ? 'Full: shoot from here. The robot takes the rest by itself.' : 'Emptying the FLOWER. Drive away to stop.' : ''; }
  /** A NECTAR may be asked for, and nobody has thought of it yet: said twice a match at most, for a few seconds. */
  nectarTip() {
    const m = this.sim.match, N = this.nTip ||= { n: 0, t: 0, was: false }, s = this.me.spec, can = m.phase === 'practice' ? m.elapsed > 25 : m.phase === 'teleop' && m.clock > 25, ok = can && !this.asked && has('nectar', this.app.input, !!this.touch) && (s.intake?.accepts?.includes('nectar') || !!s.path?.nectar) && this.padInfo().nectar;
    if (ok && !N.was && N.n < 2) { N.n++; N.t = this.sim.time + 7; } N.was = ok; return ok && this.sim.time < N.t ? 'Press {nectar}: ask for a NECTAR' : '';
  }
  /** The first time on a phone without the lesson: drive, collect, shoot, one line each until it is done. Then never again. */
  firstTip() {
    if (prefs.coached || prefs.drove || prefs.swapSticks || !this.touch || this.coach || !this.solo || this.cfg?.couch || this.app.input.device !== 'touch') return ''; const { me } = this, r = this.stats.r[me.index], F = this.first ||= { x: me.pos.x, z: me.pos.z, got: r.got, shots: r.shots, step: 0 };
    if (!F.step && Math.hypot(me.pos.x - F.x, me.pos.z - F.z) > .4) F.step = 1; if (F.step === 1 && (r.got - F.got >= 2 || me.held.length >= 2)) F.step = 2; if (F.step === 2 && r.shots > F.shots) { F.step = 3; prefs.drove = true; save(); }
    if (!F.step && !F.ring) this.hud.root.append(F.ring = h('div', { class: 'pulse atL', 'aria-hidden': 'true' })); else if (F.step && F.ring) { F.ring.remove(); F.ring = null; }
    return ['Drag on the left. Your robot turns to where it drives.', 'Drive over the yellow balls (POLLEN). Your robot picks them up by itself.', this.hud.why === 'wrong' ? 'Only the upper box of your HIVE is open. Drive to the side it faces.' : ['ready', 'wait', 'moving', 'turning'].includes(this.hud.why) ? 'Press {shoot}: your robot aims at your HIVE by itself.' : ''][F.step] || '';
  }
  /** 'Press B: empty the FLOWER', with the button of the device in use */
  flowerTip() {
    // no key or button for it: say where to set one, instead of a prompt that nobody can follow
    const lacks = t => /\{flower\}/.test(t) && !has('flower', I, !!this.touch) ? `FLOWER has no ${I.device === 'gamepad' ? 'button: Settings, Controller' : 'key: Settings, Keyboard'}` : t;
    const A = this.flower, I = this.app.input, say = this.saidT > 0 && !this.bare && this.said; if (!A) return; const raw = say || (prefs.flowerAssist && this.app.screen === 'play' && !this.bare && (['teleop', 'practice'].includes(this.sim.match.phase) || this.sim.match.phase === 'auto' && this.driving) ? this.jobTip() || this.firstTip() || lacks(flowerPrompt(A)) || this.nectarTip() : this.driving && this.me.enabled !== false && dropsNectar(this.me.spec) && A.nectar ? lacks('Hold {flower}: drop NECTAR') : ''), t = this.touch && I.device !== 'gamepad' ? raw.replace(/\b([Pp])ress \{/g, (_, p) => (p === 'P' ? 'Tap {' : 'tap {')) : raw, at = !say && /^Press .*FLOWER$/.test(raw) && A.find()?.f, k = t + I.device + (I.device === 'gamepad' ? this.app.pad.sig() : JSON.stringify(I.kb)); this.markAt(at); if (k === this.tipK) return; this.tipK = k;
    this.tipBox ||= this.hud.mid.appendChild(h('div', { class: 'fprompt', role: 'status' })); this.tipBox.hidden = !t; this.tipBox.classList.toggle('why', !!say); this.tipBox.classList.toggle('job', !say && !/^(Press|Hold|Full|FLOWER has)/.test(raw)); if (t) this.tipBox.replaceChildren(...tell(t, I, !!this.touch));
  }
  /** The key or button over the FLOWER that it would work on. In the shared picture of several players only the line at the bottom says it. */
  markAt(f) { this.markF = this.cfg?.couch ? null : f || null; if (!this.markF) { if (this.fmark) this.fmark.hidden = true; return; } this.fmark ||= this.hud.root.insertBefore(h('div', { class: 'fmark', 'aria-hidden': 'true', hidden: true }), this.hud.root.firstChild); const k = this.app.input.device + (this.app.input.device === 'gamepad' ? this.app.pad.sig() : prefs.kb.flower); if (k !== this.fmarkK) { this.fmarkK = k; this.fmark.replaceChildren(...(this.touch && this.app.input.device !== 'gamepad' ? [icon('flower', 26)] : tell('{flower}', this.app.input))); } }
  /** Keeps it over the FLOWER; hidden when that is out of the picture or behind the instruments. */
  markMove(W, H) { const f = this.markF; if (!f) return; const v = this.fvec ||= new THREE.Vector3(); v.set(f.pos.x, .6, f.pos.z).project(this.rig.cam); const px = (v.x + 1) / 2 * W, x = Math.max(34, Math.min(W - 34, px)), y = (1 - v.y) / 2 * H, off = v.z > 1 || px < -40 || px > W + 40 || y < H * .2 || y > H * (this.touch ? .8 : .78) || this.bare || this.app.screen !== 'play'; if (this.fmark.hidden !== off) this.fmark.hidden = off; if (!off) this.fmark.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }
  /** What the touch controls need to point the robot. */
  aimInfo() { const { me } = this, o = this.sim.field.hives[me.alliance].opening().center, D = Math.PI / 180; return { rate: me.angvel?.y || 0, held: me.held.length, launch: ((me.spec.shooter?.azimuthDeg || 0) + (me.telemetry?.turretDeg || 0)) * D, goal: Math.atan2(me.pos.z - (o.z ?? o[2]), (o.x ?? o[0]) - me.pos.x) }; }
  /** Which side buttons are worth pressing now, and how far the launcher is. */
  padInfo() {
    const { me, sim } = this, t = me.telemetry || {}, m = sim.match, hu = m.humans?.[me.alliance], A = this.flower, cat = me.spec.shooter?.type === 'catapult', c = this.cmd || {}, on = this.driving ? c.spin || c.shoot : t.targetRPM > 0, held = me.held.length;
    const near = !!A && (!!A.job || !!A.find()), drop = !near && !!A && dropsNectar(me.spec) && A.nectar > 0;
    return { held, flower: this.driving && (near || drop), drop, nectar: !!hu && me.enabled !== false && (hu.returned > 0 || hu.nectarLeft > 0 && (m.phase === 'practice' || m.flowersOpen || hu.allowance > 0)), nectarLeft: hu ? hu.nectarLeft + (hu.returned || 0) : '', job: !!A?.job, wheel: this.wheel(), spin: !on ? 0 : t.ready ? 1 : cat ? .5 : t.targetRPM ? (t.flywheelRPM || 0) / t.targetRPM * .97 : 0 };
  }
  /** 'rest', 'up' or 'ready'; null without a flywheel. While the robot drives itself, what the driver presses means nothing: the wheel runs when it has a speed to reach. */
  wheel() { return this.spinUp?.wheel ? wheelState(this.me.telemetry, !this.driving || !!(this.cmd?.spin || this.cmd?.shoot)) : null; }
  step(dt) {
    const t0 = performance.now(); let n = 0; if (this.far) this.far.frame(this, dt); else { this.command(dt); this.nectarWaits(); this.acc = Math.min(this.acc + dt, .1); }
    while (!this.far && this.acc >= DT) { if (this.acc < 2 * DT) this.snap(); this.sim.step(); this.acc -= DT; n++; if (n % 4 === 0 && performance.now() - t0 > 30) { this.acc = Math.min(this.acc, DT * .99); this.snap(); this.slowFor++; break; } }
    this.simMs = lerp(this.simMs, this.far ? this.far.ms : performance.now() - t0, .1); this.sampleT = (this.sampleT || 0) + (this.far ? this.far.took : dt); if (this.sampleT > .05) { this.stats.sample(this.sampleT); this.sampleT = 0; }
    for (const e of this.sim.drainEvents()) this.event(e); this.cues(); this.checkReach(); this.coach?.update();
    if (this.far) this.cost = this.far.load * DT * 1000; else if (n) this.cost = lerp(this.cost || (performance.now() - t0) / n, (performance.now() - t0) / n, .02); // ms for one step: decides whether the next match runs in a worker (aside/link.js)
    this.behind(t0);
  }
  /** Time that a slow device cannot follow is left out of the match, never caught up with a jump. When the match runs slower than nine tenths of real time for 8 seconds, say so, once a visit. */
  behind(now) {
    if (this.online) return; /* there the network may be what is slow */ const S = this.pace_ ||= { real: 0, sim: 0, last: 0, at: this.sim.time }, gap = now - S.last, t = this.sim.time; S.last = now; if (this.paused || gap > 1000 || t < S.at) { S.at = t; return; } S.real += gap; S.sim += (t - S.at) * 1000; S.at = t; if (S.real < 8000) return;
    const slow = S.sim < S.real * .9; S.real = S.sim = 0; if (slow && !Play.told && !this.app.testMode && !this.cfg?.replay) { Play.told = true; this.hud.toast('This device cannot keep up, so the match runs slower than real time. Try fewer robots.', '', 7000); }
  }
  event(e) {
    const { hud, me } = this, mine = e.alliance === me.alliance, name = e.alliance === 'red' ? 'Red' : 'Blue'; this.stats.event(e);
    if (e.type === 'phase') { if (e.phase === 'auto' || e.phase === 'teleop' && !this.hands) this.app.input.rpmTrim = 0; if (e.phase === 'auto') this.hands = this.driving; } // no trim from before the start; one that was set while driving in AUTO stays
    if (e.type === 'phase' && !e.reset) {
      if (e.phase === 'auto') { sfx.start(); hud.say('Auto', this.cfg?.watch ? null : this.driving ? 'You are driving' : this.touch ? null : 'Your routine is running'); }
      if (e.phase === 'transition') { sfx.autoEnd(); hud.say('Drivers ready', 'Teleop starts in 8 seconds', 2600); }
      if (e.phase === 'teleop') { sfx.teleop(); hud.say('Teleop', this.touch ? null : 'Two minutes. Go.', 1300); }
      if (e.phase === 'settle') { sfx.end(); hud.say(say('Time', 'over'), 'Waiting for everything to come to rest', 4000); }
    } else if (e.type === 'hiveTip') { sfx.tip(mine); this.app.input.rumble(mine ? .8 : .3, 260); hud.toast(`${name} HIVE tipped, +20`, e.alliance); if (mine) hud.say('+20', null, 900); }
    else if (e.type === 'foul') { sfx.foul(); const by = this.sim.robots[e.robot]; let near = null; if (by && /^G4(02|21)/.test(e.rule)) for (const r of this.sim.robots) { const d = Math.hypot(r.pos.x - by.pos.x, r.pos.z - by.pos.z); if (r.alliance !== by.alliance && d < .75 && (!near || d < near.d)) near = { d, r }; } hud.foul(by ? stationName(by) : name, near && stationName(near.r), e.alliance, e.rule, e.text || '', e.points); }
    else if (e.type === 'score') { if (mine) this.scoreFell(e); }
    else if (e.type === 'card') hud.toast(`${name} ${e.color || e.level || ''} card${e.rule ? ', ' + e.rule : ''}: ${e.text || ''}`, 'foul ' + e.alliance, 5200);
    else if (e.type === 'info') hud.toast(`${name}: ${e.text || ''}`, e.alliance, 3000);
    else if (e.type === 'warning') hud.toast(`${name} warning${e.rule ? ', ' + e.rule : ''}: ${e.text || ''}`, e.alliance, 4200);
    else if (e.type === 'humanNectar') { if (mine) { this.asked = false; sfx.nectar(); hud.toast(`NECTAR in your LOADING ZONE, ${e.left} left`, e.alliance); } }
    else if (e.type === 'shot') { const own = (e.robot ?? e.index) === me.index; sfx.shot(own ? 1 : .4, this.sim.robots[e.robot ?? e.index]?.spec.shooter?.type === 'catapult'); if (own) this.app.input.rumble(.35, 70, true); }
    else if (e.type === 'intake') { if ((e.robot ?? e.index) === me.index) sfx.intake(); }
    else if (e.type === 'righted') { if (e.robot === me.index) hud.toast('Back on its wheels', me.alliance, 1600); }
    else if (e.type === 'jam') { if ((e.robot ?? e.index) === me.index) hud.toast(`Jam. Hold ${named('reverse', this.app.input, !!this.touch)} to clear it.`, '', 2600); }
    else if (e.type === 'collision' || e.type === 'bump') { const v = e.speed || e.dv || 1; sfx.bump(v); this.app.input.rumble(Math.min(1, v / 3), 110); }
    else if (e.type === 'ballHit' || e.type === 'hit') sfx.hit(e.speed || e.v || 2);
    else if (e.type === 'pin' && e.pinned === me.index) hud.toast(`You are being pinned, ${e.count} s`, other(me.alliance), 1100);
    else if (e.type === 'pin' && e.pinner === me.index) hud.pinWarn(pinLeft(e.count));
    else if (e.type === 'matchEnd') { this.aborted = e.aborted; if (e.aborted) sfx.abort(); hud.say(e.aborted ? 'Match stopped' : 'Final', null, 1500); setTimeout(() => this.app.session === this && this.app.finish(), this.app.testMode ? 0 : 1600); }
  }
  /** The score shows what would count if the match ended now, so it also goes down. Said once per reason, or it looks like a fault. */
  scoreFell(e) {
    const t = this.sim.match.score[this.me.alliance].tele, was = this.tele || t; this.tele = { ...t }; if (e.delta >= 0 || this.coach && !this.coach.over || this.sim.match.phase === 'settle' || this.cfg?.watch) return;
    const told = this.fell ||= new Set(), once = (k, s) => { if (t[k] < was[k] && !told.has(k)) { told.add(k); this.hud.toast(`Score −${was[k] - t[k]}: ${s}`, this.me.alliance, 6000); } };
    once('garden', 'a ball left your GARDEN. Balls there count 1 point each at the end.'); once('park', 'you left the LOADING ZONE. PARK counts at the end.');
  }
  /** Tell the driver early when this robot has no shot at all (some variants really cannot reach the CELL). */
  checkReach() { if (this.reachDone || this.sim.time < 1.5 || this.sim.field.hives[this.me.alliance].state !== 'stable') return; this.reachDone = true; try { if (this.me.shooter && shotEnvelope(this.sim, this.me) === null) this.hud.toast('This robot cannot reach the CELL from anywhere. Play it for collecting and defence.', '', 7000); } catch {} }
  cues() { // clock-driven sounds, and bumps from sudden speed changes
    const m = this.sim.match, s = Math.ceil(m.clock), v = Math.hypot(this.me.vel.x, this.me.vel.z), dv = (this.lastV ?? v) - v; this.lastV = v;
    if (dv > .45) { sfx.bump(dv * 2); this.app.input.rumble(Math.min(1, dv), 90); }
    // Ball impacts: a sudden change in a free ball's velocity between frames.
    const now = this.sim.time, h = now - (this.hitT ?? now); if (h > .004) { let best = 0; for (const b of this.sim.balls.list) { if (b.state !== 'free') { if (b._pv) b._pv[7] = 0; continue; } const q = b._pv ||= new Float64Array(8), p = b.pos, on = q[7], vx = on ? (p.x - q[0]) / h : 0, vy = on ? (p.y - q[1]) / h : 0, vz = on ? (p.z - q[2]) / h : 0; /* the same numbers are written over: no rubbish */ if (on > 1) { const a = vx - q[3], b2 = vy - q[4], c = vz - q[5], d = Math.sqrt(a * a + b2 * b2 + c * c); if (d > best) best = d; } q[0] = p.x; q[1] = p.y; q[2] = p.z; q[3] = vx; q[4] = vy; q[5] = vz; q[7] = on ? 2 : 1; } if (best > 1.1) sfx.hit(best); } if (h > .004 || h === 0) this.hitT = now;
    if (s !== this.lastS) { this.lastS = s; if (m.phase === 'teleop' && s === 60) { sfx.flowers(); this.hud.say('Flowers open', 'All NECTAR can enter. Own a FLOWER with yours on top.', 2600); } if (m.phase === 'teleop' && s === 20) { sfx.last20(); this.hud.say('20 seconds', 'Get to your LOADING ZONE to park', 1700); } if (m.phase === 'transition' && s <= 3 && s > 0) { sfx.count(); this.hud.say(String(s), null, 900); } }
  }
  // ---- drawing -------------------------------------------------------------------------------------------------------
  draw(dt, W, H) { this.move(dt); const d = this.see(dt, W, H); this.screen(); this.autoBar(); this.hear(); return d; }
  /** Robots, balls and FIELD go to where they are between two steps. */
  move(dt) {
    const { sim, far } = this, t = Math.min(1, this.acc / DT); if (far) this.lend(); else sim.robots.forEach((r, i) => { const o = this.pose[i], p = this.prev[i]; o.p.set(lerp(p.p.x, r.pos.x, t), lerp(p.p.y, r.pos.y, t), lerp(p.p.z, r.pos.z, t)); o.q.copy(p.q).slerp(TQ.copy(r.quat), t); this.views[i].pose(o.p, o.q); this.views[i].telemetry(r.telemetry); });
    // Lend the field view interpolated positions, then put the simulation's own values back.
    const keep = this.lent ||= [], L = sim.balls.list; let n = far ? this.keptN : 0; if (!far) for (let i = 0; i < L.length; i++) { const b = L[i], s = this.balls.get(b); if (!s || s.st !== b.state || (b.pos.x - s.x) ** 2 + (b.pos.y - s.y) ** 2 + (b.pos.z - s.z) ** 2 > .04) continue; const k = keep[n] ||= { b: null, x: 0, y: 0, z: 0 }; n++; k.b = b; k.x = b.pos.x; k.y = b.pos.y; k.z = b.pos.z; b.pos.x = lerp(s.x, b.pos.x, t); b.pos.y = lerp(s.y, b.pos.y, t); b.pos.z = lerp(s.z, b.pos.z, t); }
    const { red, blue } = sim.field.hives, ra = red.angle, ba = blue.angle; red.angle = far ? this.hives.red : lerp(this.hives.red, ra, t); blue.angle = far ? this.hives.blue : lerp(this.hives.blue, ba, t);
    fieldView.update(sim, dt, this.pose); for (let i = 0; i < n; i++) { const k = keep[i], p = k.b.pos; p.x = k.x; p.y = k.y; p.z = k.z; } red.angle = ra; blue.angle = ba;
  }
  /** Camera, display and helpers of the player. */
  see(dt, W, H) {
    const { sim, me } = this, o = this.pose[me.index]; this.rig.update(dt, { pos: o.p, quat: o.q, yaw: me.yaw, alliance: me.alliance, slot: me.slot, seat: prefs.view.seat, spec: me.spec, centric: this.centric, fov: prefs.view.fov, aspect: W / H, shift: H * (H > W ? 0 : H < 520 ? this.touch ? -.03 : .1 : .055), frame: this.touch && (H > W || H < 520) ? { band: H < W ? .56 : H < 700 ? .4 : .5, hive: this.hiveTop() } : null, W, H, floorY: this.app.fieldData.floorOutsideY });
    if (this.markT > 0) this.markT -= dt; this.mark.visible = this.markT > 0; const inside = this.rig.mode === 'robot'; this.ring.visible = !inside; this.ring.position.set(o.p.x, .003, o.p.z); this.ring.rotation.z = me.yaw; this.scene.fog.near = this.rig.mode === 'top' ? 30 : 10; this.scene.fog.far = this.rig.mode === 'top' ? 60 : 24; arena.cone.visible = this.rig.mode !== 'top';
    this.frameN = (this.frameN || 0) + 1; if (this.frameN % 8 === 0) { this.lineHint(); this.flowerTip(); } this.hud.drop = !!this.flower && dropsNectar(me.spec) && this.flower.nectar > 0; if (this.frameN % 2 === 0) this.preview();
    const c = this.cmd || {}, why = this.why(); this.hud.update(sim, me, { why, trim: this.trimText(), wheel: this.wheel(), self: !this.driving, autoAim: c.autoAim, intake: this.intakeState(), slow: this.app.input.held('slow'), input: this.app.input, camera: CAMERAS.find(x => x[0] === this.rig.mode)?.[1], centric: this.tank ? 'Arcade drive' : this.rig.heading(me.alliance, this.centric) == null ? 'Robot centric' : 'Field centric', fps: this.fps, simMs: this.simMs }); this.markMove(W, H); const say = why === 'spin' || why === 'idle' ? 'wait' : why; this.hud.state(say); if (this.touch) { this.touch.update(say, this.padInfo()); this.tag(o.p, W, H); }
    return { scene: this.scene, camera: this.rig.cam };
  }
  /** The big screen in the hall. */
  screen() { const m = this.sim.match; if (this.frameN % 12 === 0) arena.screen(m.score.red.total, m.score.blue.total, this.hud.clock.textContent, this.hud.phase.textContent); }
  hear() { if (this.paused) hush(); else drone(this.me); }
  /** The same from a simulation in the worker: between two moments that it has sent (aside/link.js). */
  lend() {
    const { sim } = this, T3 = this.far.between(), A = T3[0], B = T3[1], t = T3[2], a = A.r, b = B.r, far2 = .04 * Math.max(1, B.step - A.step) ** 2, L = sim.balls.list, keep = this.lent ||= []; let n = 0;
    for (let i = 0; i < sim.robots.length; i++) { const r = sim.robots[i], o = this.pose[i], k = i * 7; o.p.set(lerp(a[k], b[k], t), lerp(a[k + 1], b[k + 1], t), lerp(a[k + 2], b[k + 2], t)); o.q.set(a[k + 3], a[k + 4], a[k + 5], a[k + 6]).slerp(TQ.set(b[k + 3], b[k + 4], b[k + 5], b[k + 6]), t); this.views[i].pose(o.p, o.q); this.views[i].telemetry(r.telemetry); }
    for (let i = 0; i < L.length; i++) { const q = L[i], k = q.id * 4, x = B.b, y = A.b, p = q.pos; if (!(x[k] >= 0)) continue; const s = keep[n] ||= { b: null, x: 0, y: 0, z: 0 }; n++; s.b = q; s.x = p.x; s.y = p.y; s.z = p.z; const u = y[k] === x[k] && (x[k + 1] - y[k + 1]) ** 2 + (x[k + 2] - y[k + 2]) ** 2 + (x[k + 3] - y[k + 3]) ** 2 <= far2 ? t : 1; p.x = u === 1 ? x[k + 1] : lerp(y[k + 1], x[k + 1], u); p.y = u === 1 ? x[k + 2] : lerp(y[k + 2], x[k + 2], u); p.z = u === 1 ? x[k + 3] : lerp(y[k + 3], x[k + 3], u); }
    this.keptN = n; this.hives.red = lerp(A.h[0], B.h[0], t); this.hives.blue = lerp(A.h[1], B.h[1], t);
  }
  /** Touch: what is on board floats over the robot, where the eyes are. */
  tag(p, W, H) { const cam = this.rig.cam, v = this._v ||= new THREE.Vector3(), hide = this.rig.mode === 'robot' || this.app.screen !== 'play'; v.set(p.x, p.y + (this.me.spec.dims?.h || .35) + .1, p.z).project(cam); this.hud.tagAt(hide || v.z > 1 ? null : [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H], W, H); }
  /** shotState() for the display: each state stays for at least 0.3 s, or it could not be read while driving. */
  why() { const w = this.shotState(), t = this.sim.time; if (w !== this.whyNow && !(t - this.whyT < .3 && t >= this.whyT)) { this.whyNow = w; this.whyT = t; } return this.whyNow; }
  /** Only NECTAR on board, and no launcher for it. */
  get noAmmo() { const h = this.me.held; return h.length > 0 && dropsNectar(this.me.spec) && h.every(b => b.kind !== 'pollen'); }
  /** Why Shoot would or would not fire now: over (more than 4 balls), jam, empty, nectar (only NECTAR, which it cannot launch), ready, tipping; wrong, far, close, blocked, angle, moving: no shot from here; turning (too fast), wait (aiming), spin (wheel not up to speed), idle (Shoot not held). While the robot drives itself: auto and fires; in the change-over: next. */
  shotState() {
    const { me, sim } = this, t = me.telemetry || {}, a = t.aim || {}, c = this.cmd || {}, go = c.shoot || c.spin, auto = c.autoAim ?? this.app.input.toggles.aim, err = Math.abs(me.chassisErr || 0);
    if (!this.driving || sim.match.phase === 'transition') return sim.match.phase !== 'auto' ? 'next' : me.cmd.shoot && me.held.length ? 'fires' : 'auto'; if (t.over) return 'over'; if (t.jam) return 'jam'; if (!me.held.length) return 'empty'; if (this.noAmmo) return 'nectar'; if (auto && sim.field.hives[me.alliance].state === 'tipping') return 'tipping'; if (t.ready) return 'ready'; if (!auto) return go ? 'spin' : 'idle';
    if (a.inRange === false && a.solution) return this.noShot(a.solution.reason);
    if (go && me.shooter?.s.turret && err < .02 && Math.abs(c.turn) > .05 && Math.abs(me.angvel?.y || 0) > me.shooter.turnMax) return 'turning';
    if (!c.shoot && err > .02) return 'idle'; /* it turns to the HIVE as soon as Shoot is held */ return !a.locked ? 'wait' : go ? 'spin' : 'idle';
  }
  /** The solver's reason in the driver's terms. Right under the CELL it says 'too-far' or 'angle' (no speed is enough for so steep a shot), so the distance decides between near and far. */
  noShot(r) {
    const w = { 'wrong-side': 'wrong', blocked: 'blocked', moving: 'moving', tipping: 'tipping' }[r]; if (w) return w; const { me, sim } = this, e = shotEnvelope(sim, me); if (!e) return r === 'too-close' ? 'close' : r === 'too-far' ? 'far' : 'angle';
    const o = sim.field.hives[me.alliance].opening().center, d = Math.hypot(me.pos.x - (o.x ?? o[0]), me.pos.z - (o.z ?? o[2])), far = r === 'too-far'; return r === 'too-close' || d < e.min || far && d < e.best ? 'close' : far || d > e.max ? 'far' : 'angle';
  }
  /** An ordinary match against bots, or its rematch: nobody else is waiting, and the match settings apply. */
  get solo() { return !this.online && (!this.cfg || !!this.cfg.rematch); }
  /** The rules of AUTO that nobody knows before the first foul (G402): said once a match, to somebody who drives over the line in the middle. */
  lineHint() { const { me } = this, m = this.sim.match; if (this.toldLine || m.phase !== 'auto' || !this.driving || me.pos.x * sideOf(me.alliance) > .05) return; this.toldLine = true; this.notice('The other half! In AUTO, balls you take or robots you touch here are a foul.', 4); }
  /** AUTO and the change-over: say that the robot is driving itself, or that all robots are switched off for a moment, and let a solo driver skip ahead. */
  autoBar() {
    const m = this.sim.match, on = (m.phase === 'transition' || m.phase === 'auto' && !this.driving) && !this.cfg?.watch; if (!on || this.barP !== m.phase) { this.bar?.remove(); this.bar = null; this.barP = m.phase; } if (!on) return;
    if (!this.bar) { this.barT = h('p', {}); this.barW = h('p', { class: 'does', hidden: true }); this.autoLine = new AutoLine(); this.bar = h('div', { class: 'autobar' }, h('div', {}, this.barT, this.barW), this.solo && h('button', { type: 'button', onclick: () => this.skipAuto() }, m.phase === 'auto' ? 'Skip AUTO' : 'Skip')); this.barK = null; this.hud.mid.append(this.bar); this.hud.fit(); }
    const s = Math.ceil(m.clock + (m.phase === 'auto' ? 8 : 0)), t = m.phase === 'transition' ? `AUTO is over, all robots wait. You drive in ${s} s.` : `${this.cfg?.couch ? 'The robots drive themselves' : 'Your robot drives itself'}. You take over in ${s} s.`; put(this.barT, t); if (!this.cfg?.couch) { const w = m.phase === 'auto' ? this.autoLine.step(m.autos?.[this.me.index]?.goal, this.sim.time) : ''; if (this.barWas !== w) { this.barWas = w; this.barW.textContent = say(w); this.barW.hidden = !w; } } const c = this.app.input, k = c.device === 'gamepad' && this.solo ? c.name(c.gp.skip) : ''; if (k !== this.barK) { this.barK = k; this.bar.querySelector('.gks')?.remove(); if (k) { const g = forAction('skip', c); if (g) this.bar.querySelector('button').append(g); } } const stick = c.device === 'gamepad' && (c.padAxes.x || c.padAxes.y) || this.touch && (c.touch.lx || c.touch.ly) || Object.keys(prefs.kb).slice(0, 6).some(k => c.held(k)); this.bar.classList.toggle('ask', !!stick);
  }
  skipAuto() { const m = this.sim.match; if (!this.solo || !['auto', 'transition'].includes(m.phase)) return; if (m.phase === 'auto') this.skipped = true; if (m.skipAuto) return m.skipAuto(); /* in the worker */ m.scoring.assessAuto(); m.setPhase('teleop', MATCH.TELEOP); }
  preview() {
    const { me, sim, dots } = this; dots.count = 0; dots.visible = false; if (!prefs.view.path || !me.held.length || this.noAmmo || !me.enabled || !this.driving) return;
    let pts; try { pts = predictPath(sim, me); } catch { return; } if (!pts?.length) return; const n = Math.min(60, pts.length); for (let i = 0; i < n; i++) { const p = pts[i]; this.dm.makeTranslation(p.x, p.y, p.z); dots.setMatrixAt(i, this.dm); } dots.count = n; dots.visible = n > 0; dots.instanceMatrix.needsUpdate = true; dots.material.color.set(this.whyNow === 'ready' ? 0x3fe0a0 : 0xf7b718);
  }
  hiveTop() { const o = this.sim.field.hives[this.me.alliance].opening().center; return this._ht = this._ht ? [this._ht[0], lerp(this._ht[1], o.y ?? o[1], .05), lerp(this._ht[2], o.z ?? o[2], .05)] : [o.x ?? o[0], o.y ?? o[1], o.z ?? o[2]]; }
  /** Where to stand for a shot: on the floor in front of the open CELL. */
  shotSpot() { const o = this.sim.field.hives[this.me.alliance].opening(), g = (v, k, i) => v[k] ?? v[i], nz = g(o.normal, 'z', 2), d = shotEnvelope(this.sim, this.me)?.best || 1.2; return { x: g(o.center, 'x', 0), z: Math.max(-1.45, Math.min(1.45, g(o.center, 'z', 2) + Math.sign(nz) * d)) }; }
  /** Shoot pressed with no shot available: say why where the thumb and eyes are, and mark the floor. */
  refused(why) { if (!this.driving) return; this.app.input.rumble(.7, 60); this.markT = 2.6; try { const p = this.shotSpot(); this.mark.position.set(p.x, .004, p.z); } catch {} }
  // ---- actions -------------------------------------------------------------------------------------------------------
  nextCamera() { const i = CAMERAS.findIndex(c => c[0] === this.rig.mode), n = CAMERAS[(i + 1) % CAMERAS.length]; this.setCamera(n[0]); this.hud.toast(n[1] + ' camera', '', 1300); }
  hideHud(on = !this.bare) { this.bare = on; this.hud.hide(on); }
  setCamera(id) { this.rig.set(id); prefs.view.camera = id; save(); }
  flip(k) { prefs.view[k] = !prefs.view[k]; save(); this.hud.syncButtons(); }
  /** Ask the human player for a NECTAR, and say what comes of it. Online only the numbers are known, not the queue. */
  nectar() {
    const { me, hud } = this, m = this.sim.match, hu = m.humans[me.alliance], ok = m.requestNectar(me.alliance), no = ok ? '' : hu.refusal ?? (hu.nectarLeft + (hu.returned || 0) > 0 ? 'early' : 'none'), inWay = (ok || no === 'asked' || hu.queue > 0) && hu.spot && !hu.spot();
    if (inWay) { this.asked = 'told'; return hud.toast(this.nectarBlock(hu), '', 4200); } if (ok) this.asked = true;
    if (no === 'none') return hud.toast(hu.queue ? 'All your NECTAR is asked for. The rest is on its way.' : 'All 5 of your NECTAR are in already.', '', 3000);
    if (no) return hud.toast(no === 'asked' ? 'Already asked for. It is on its way.' : 'No NECTAR allowed yet. Tip your HIVE, or wait for the last 60 seconds.', '', 2600);
    const s = me.spec; hud.toast(s.intake?.accepts?.includes('nectar') || s.path?.nectar || this.noNectar ? 'Your human player brings a NECTAR.' : (this.noNectar = true, 'NECTAR is coming, but this robot cannot pick it up, only push it.'), '', this.noNectar ? 3600 : 1800);
  }
  nectarBlock(hu) { const r = this.sim.robots[hu.by]; return r === this.me ? 'Your robot is in the way in the LOADING ZONE. Drive out, then the NECTAR comes in.' : r ? `${stationName(r)} is in the way in your LOADING ZONE. The NECTAR comes in when it leaves.` : 'Balls fill your LOADING ZONE. Collect some, then the NECTAR comes in.'; }
  /** You asked, and then something got in the way: say it once. */
  nectarWaits() { const hu = this.sim.match.humans?.[this.me.alliance]; if (this.asked === true && hu?.waiting) { this.asked = 'told'; this.hud.toast(this.nectarBlock(hu), '', 4200); } }
  resetField() { if (!this.practice || this.cfg?.noReset) return; try { this.sim.match.resetField(); } catch (e) { console.warn(e); } this.app.input.resetToggles(); this.spinUp.reset(); this.press.reset(); this.flower?.reset(); if (!this.far) this.wasReset(); }
  /** The FIELD is laid out anew: nothing of the old one may be drawn on. */
  wasReset() { this.saidT = this.hintT = this.fullN = 0; this.asked = false; this.balls.clear(); fieldView.reset?.(this.sim); this.snap(); this.rig.cut = true; this.hud.toast('Field reset', '', 1400); }
  /** Also for a session that was cancelled before it was complete. */
  dispose() { hush(true); if (this.cost && this.sim?.time > 20 && !this.app.testMode && !this.cfg?.near && !this.online) { prefs.stepMs = Math.round(this.cost * 100) / 100; save(); } this.views?.forEach(v => v.dispose()); for (const m of [this.ring, this.mark, this.dots]) if (m) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.dispose?.(); } this.hud?.root.remove(); this.app.input.touch.hold = {}; try { this.far ? this.far.close() : this.sim.dispose(); } catch {} }
}
