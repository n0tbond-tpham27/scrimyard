// The replay viewer. It takes the place of a running match in the game (app.session), so that the same loop, field, robots, scoreboard and cameras draw it, and puts everything back when it closes.
import * as THREE from 'three';
import { Stage } from '../../replay/stage.js';
import { you, marks, highlights, slowAt, doing, station, ghostOf, sideBySide, madeBy, chances, hopTo, LEAD } from '../../replay/moments.js';
import { RATE } from '../../replay/track.js';
import { analyseSoftly, clockAt, canShow } from '../../analysis/analyse.js';
import { cycles } from '../../analysis/cycles.js';
import { RobotView } from '../../render/robotView.js';
import { getSpec, withVariant } from '../../render/assets.js';
import { ghostRobot } from './ghostRobot.js';
import { styles as modeStyles } from '../modes/common.js';
import { pieces, cells, buildVenue } from '../play.js';
import { Hud } from '../hud.js';
import { dress } from '../../render/plain.js';
import { sfx } from '../audio.js';
import { prefs, save, reducedMotion } from '../store.js';
import { menuButtons } from '../pad/glyph.js';
import { view, pt } from '../view.js';
import { showClock } from '../clock.js';
import { ReplayRig, VIEWS } from './rig.js';
import { Panel } from './panel.js';
import { PLAIN } from '../quality.js';
import { dresser, myLook } from '../looks/dresser.js';

export { LEAD };
export const SPEEDS = [.25, .5, 1, 2, 4], STEP = 1 / 30;     // s: one step
const other = a => a === 'red' ? 'blue' : 'red', V = new THREE.Vector3();

export async function openViewer(app, film, { t = null, follow = null, show = false, back = null, ghost = null } = {}) {
  const was = { el: app.el, session: app.session, screen: app.screen, dark: document.body.classList.contains('dark'), overlay: app.overlay, active: app.input.active }, specs = film.head.robots.map(r => { const s = getSpec(r.id); if (!s) throw new Error(`This game does not have the robot of that match: ${r.name || r.id}`); return withVariant(s, r.variant); });
  app.replay = true; let v; const wait = document.createElement('p'); wait.className = 'notice'; wait.setAttribute('role', 'status'); wait.textContent = 'Loading the replay'; const slow = setTimeout(() => document.getElementById('ui').append(wait), 300);
  try { await Promise.all([modeStyles(), buildVenue(app.renderer, app.fieldData, app.mobile)]); v = new Viewer(app, film, specs, was, back); await v.load(); if (app.el !== was.el || app.busy) { v.dispose(true); app.replay = false; return null; } v.enter(); } catch (e) { v?.dispose(true) /* only itself: the match behind the results stays */; app.replay = false; throw e; } finally { clearTimeout(slow); wait.remove(); }
  if (follow != null) v.select(follow); v.seek(t ?? 0); if (ghost) v.race(ghost); if (show) v.startShow(); else v.play(t == null || true); return v;
}

export class Viewer {
  constructor(app, film, specs, was, back) {
    film.head.robots.forEach((r, i) => { if (r.name === r.id) r.name = specs[i].name || r.id; }); Object.assign(this, { app, film, specs, was, back, isReplay: true, paused: false, practice: false, online: null, fps: 60, simMs: 0, playing: false, speed: 1, k: 0, who: Math.max(0, film.head.me), show: null, ghost: null, jump: prefs.replay?.jump || 'main', slowTips: prefs.replay?.slow ?? true });
    this.log = film.log; this.stage = new Stage(film, app.fieldData, specs); this.sim = this.stage; this.T = (film.end - film.t0) / RATE; this.t = 0; this.side = film.head.robots[this.who].a ? 'blue' : 'red'; this.marks = marks(film); this.line = chances(film, this.side === 'blue' ? 1 : 0); this.C = []; this.tips = this.log.tips.map(q => q.t);
    this.rig = new ReplayRig(); this.rig.set(VIEWS.some(x => x[0] === prefs.replay?.camera) && prefs.replay.camera !== 'free' ? prefs.replay.camera : 'broadcast'); Object.assign(this.rig.orbit, { a: this.side === 'red' ? -.7 : 2.44, d: 5.3 }); this.rig.onDrag = () => { this.touched = performance.now(); if (this.rig.mode === 'free') return; this.rig.loose(this.me.pos); this.panel?.sync(); };
    this.poses = specs.map(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() }));
  }
  get me() { return this.stage.robots[this.who]; }
  get rest() { return !this.playing && performance.now() - (this.touched || 0) > 1200 && !this.video; } // a still picture: main.js then draws 10 a second on a phone
  loads(i = this.who) { return this.C[i] ||= cycles(this.log, i); }
  async load() {
    const { app, specs, film } = this, { arena } = pieces(), lo = app.mobile || app.quality === 'low'; this.scene = arena.scene; this.arena = arena;
    this.views = specs.map((s, i) => { const h = film.head.robots[i], v = new RobotView(s, { alliance: h.a ? 'blue' : 'red', lo: i !== this.who || lo, simple: true, cell: cells(app.mobile), plate: h.plate || null }); return v; }); await Promise.all(this.views.map(v => v.load())); this.worn = dresser(); this.yours = you(film); // your own robot wears what you wear now; the replay itself knows nothing of looks
    const shape = new THREE.RingGeometry(.35, .37, 6).rotateX(-Math.PI / 2); this.ring = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .6, depthWrite: false })); this.ring.renderOrder = 2; this.ring2 = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: 0x8fe6ff, transparent: true, opacity: .8, depthWrite: false })); this.ring2.renderOrder = 2;
  }
  // ---- in and out -------------------------------------------------------------------------------------------------------------
  /** The match on the FIELD (behind a results screen) steps aside. */
  park(on) { const s = this.was.session; if (!s?.views) return; for (const g of [...s.views.map(v => v.group), s.ring, s.mark, s.dots]) if (g) { if (on) { g.userData.shown = g.visible; g.visible = false; } else g.visible = g.userData.shown ?? true; } }
  enter() {
    const { app, was, arena } = this; this.park(true); this.stands = { red: arena.stand.red.visible, blue: arena.stand.blue.visible }; for (const v of this.views) this.scene.add(v.group); dress(this.scene); this.scene.add(this.ring, this.ring2);
    this.hud = new Hud({ alliance: you(this.film) < 0 ? '' : this.side, practice: false, tank: false, touch: false, actions: {} }); this.hud.root.classList.add('rphud'); this.hud.drawMap = this.hud.drawTele = () => {}; this.panel = new Panel(this); this.panel.root.prepend(this.hud.root);
    was.el?.remove(); if (was.overlay) was.overlay.hidden = true; app.overlay = null; app.el = this.panel.root; document.getElementById('ui').append(app.el); document.body.classList.add('dark'); app.session = this; app.lend(true); app.screen = 'replay'; app.input.active = false; app.audio.hush(); document.activeElement?.blur?.();
    const c = app.renderer.domElement, on = (e, t, f, o) => { e.addEventListener(t, f, o); (this.off ||= []).push(() => e.removeEventListener(t, f, o)); }; on(window, 'keydown', e => this.key(e), true); on(document, 'visibilitychange', () => { if (document.hidden) this.play(false); }); on(c, 'contextmenu', e => e.preventDefault());
    const P = this.fingers = new Map(); let down = null; on(c, 'pointerdown', e => { const p = pt(e); P.set(e.pointerId, p); this.rig.panning = e.button === 2; if (P.size === 1) down = { ...p, at: performance.now() }; else { down = null; this.rig.pinch = this.span(); } }, true);
    on(c, 'pointermove', e => { if (!P.has(e.pointerId)) return; P.set(e.pointerId, pt(e)); if (P.size !== 2) return; const a = this.rig.pinch, b = this.span(); if (!a || !b) return; this.rig.pinch = null; this.rig.zoomOrbit(a.d / Math.max(20, b.d)); if (Math.hypot(b.x - a.x, b.y - a.y) > .5) this.rig.pan(b.x - a.x, b.y - a.y); this.rig.pinch = b; }, true);
    const up = e => { P.delete(e.pointerId); if (P.size < 2) this.rig.pinch = null; if (!P.size) this.rig.panning = false; if (e.type === 'pointerup' && down && performance.now() - down.at < 350) { const p = pt(e); if (Math.hypot(p.x - down.x, p.y - down.y) < 8) this.pick(p); } down = null; }; on(c, 'pointerup', up, true); on(c, 'pointercancel', up, true);
    this.grab = (i, x) => this.pad(i, x); this.draw(0, view.W, view.H); app.compile(this).catch(() => {}); if (canShow(this.log)) analyseSoftly(this.film.head.shared ? { ...this.log, me: -1 } : this.log, { me: this.who }, { alive: () => !this.closed }).then(o => { if (!o || this.closed) return; this.report = o; this.marks = marks(this.film, o); this.panel.bar.fill(); }).catch(e => console.warn('replay', e));
  }
  span() { const [a, b] = [...this.fingers.values()]; return b ? { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null; }
  close() {
    if (this.closed) return; const { app, was, arena } = this; this.dispose(true); app.session = was.session; app.lend(false); app.screen = was.screen; this.park(false); Object.assign(arena.stand.red, { visible: this.stands.red }); Object.assign(arena.stand.blue, { visible: this.stands.blue }); arena.cone.visible = true; this.scene.fog.near = 10; this.scene.fog.far = 24;
    app.el = was.el; if (was.el) document.getElementById('ui').append(was.el); document.body.classList.toggle('dark', was.dark); if (was.overlay) { was.overlay.hidden = false; app.overlay = was.overlay; } app.layout(); if (this.back) this.back(); app.renderer.shadowMap.needsUpdate = true;
  }
  /** Also when the game goes somewhere else by itself: then the match behind it goes too. */
  dispose(own = false) {
    if (this.closed) return; this.closed = true; this.app.replay = false; for (const f of this.off || []) f(); if (this.app.input.grab === this.grab) this.app.input.grab = null; this.job?.stop(); this.video?.stop(true); this.ghost?.view?.dispose(); this.worn?.off(); for (const v of this.views || []) v.dispose(); if (this.ring) { this.ring.removeFromParent(); this.ring.geometry.dispose(); this.ring.material.dispose(); this.ring2.removeFromParent(); this.ring2.material.dispose(); } this.panel?.root.remove(); document.querySelectorAll('#ui>.veil.rpv').forEach(e => e.remove()); if (!own) { this.was.overlay?.remove(); this.was.session?.dispose(); }
  }
  remember() { prefs.replay = { camera: this.rig.mode === 'show' ? prefs.replay?.camera : this.rig.mode, jump: this.jump, slow: this.slowTips }; save(); }

  // ---- time -------------------------------------------------------------------------------------------------------------------
  play(on = !this.playing) { if (on && this.t >= this.T - .05 && !this.show) this.seek(0); this.playing = on; this.panel?.sync(); }
  /** Any second, at once: nothing has to be worked out on the way. */
  seek(t, keep = false) { this.t = Math.max(0, Math.min(this.T, t)); if (!keep) { this.show = null; if (this.rig.mode === 'show') this.setCamera(this.cam0 || 'broadcast', true); } this.stage.at(this.film.t0 + this.t * RATE); for (const b of this.stage.balls.all) b.was = null; if (this.rig.mode !== 'free') this.rig.cut = true; this.fresh = true; this.panel?.tick(true); }
  stepBy(d) { this.play(false); this.seek(this.t + d, true); }
  setSpeed(s) { this.speed = s; this.panel.sync(); } faster(d) { this.setSpeed(SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, SPEEDS.indexOf(this.speed) + d))]); }
  /** Marks that Next and Previous stop at. */
  stops() { const j = this.jump; return this.marks.filter(m => j === 'shots' ? m.type === 'volley' && m.r === this.who : j === 'tips' ? m.type === 'tip' : ['tip', 'foul', 'turn'].includes(m.type) || m.type === 'phase' && m.p !== 2); }
  hop(d) {
    if (this.show) { const i = this.show.i + d; return i < 0 || i >= this.show.list.length ? d > 0 ? this.endShow() : this.clip(0) : this.clip(i); }
    const to = hopTo(this.stops(), this.t, d, this.playing); if (to) { this.seek(to.at); this.said = to.m; } else if (d < 0) this.seek(0); this.panel.tick(true);
  }
  // ---- the five moments --------------------------------------------------------------------------------------------------------
  startShow() { const list = this.best ||= highlights(this.film); if (!list.length) return this.app.notice('This match is too short for highlights.'); if (this.rig.mode !== 'show') this.cam0 = this.rig.mode; this.show = { list, i: 0, from: this.who }; this.speed = 1; this.clip(0); this.play(true); }
  clip(i) { const S = this.show, m = S.list[i]; S.i = i; if (m.r >= 0) this.select(m.r, true); this.rig.set('show'); this.rig.scene = { pivot: m.pivot && this.stage.field.hives[m.pivot].pivot, k: 0 }; this.rig.s = 0; this.rig.lk = null; this.seek(m.t0, true); this.rig.cut = true; this.panel.sync(); }
  endShow() { const f = this.show?.from; this.show = null; this.play(false); if (this.rig.mode === 'show') this.setCamera(this.cam0 || 'broadcast', true); if (f != null) this.select(f, true); this.onShowEnd?.(); this.panel.sync(); }
  step(dt) {
    const P = this.app.input, sheet = document.querySelector('#ui>.veil'); if (P.grab === null || P.grab === this.grab) P.grab = sheet ? null : this.grab; if (!sheet && P.device === 'gamepad' && P.pads.cur) this.sticks(P.pads.cur, dt); if (this.held && !sheet && performance.now() > this.held.at) { this.held.at = performance.now() + 90; this.stepBy(this.held.d); }
    if (!this.playing) return; const S = this.show, m = S && S.list[S.i]; let r = this.speed; if (S ? m.type === 'tip' : this.slowTips && this.speed <= 1) { let q = 1; for (const x of this.tips) if (this.t > x - 1.2 && this.t < x + .95) q = Math.min(q, slowAt(this.t, x)); r *= q; }
    const t0 = this.t; this.t = Math.min(this.T, this.t + dt * r); if (m) { if (this.rig.scene) this.rig.scene.k = (this.t - m.t0) / Math.max(1, m.t - m.t0); if (this.t >= m.t1) { if (S.i + 1 < S.list.length) return this.clip(S.i + 1); return this.endShow(); } }
    this.moved = this.t - t0; if (this.speed <= 1) this.sounds(t0, this.t); if (this.t >= this.T) this.play(false);
  }
  sounds(a, b) { const now = x => x > a && x <= b; for (const q of this.log.tips) if (now(q.t)) sfx.tip((q.a ? 'blue' : 'red') === this.side); for (const q of this.log.shots) if (now(q.t)) sfx.shot(q.r === this.who ? .8 : .3, this.specs[q.r].shooter?.type === 'catapult'); for (const q of this.log.calls) if (q.pts && now(q.t)) sfx.foul(); }

  // ---- who and from where ------------------------------------------------------------------------------------------------------
  select(i, quiet = false) { if (i < 0 || i >= this.stage.robots.length) return; const was = this.who; this.who = i; if (was !== i && !['free', 'show', 'broadcast', 'top'].includes(this.rig.mode)) this.rig.cut = true; if (!quiet && this.show) this.show.from = i; this.panel?.bar.volleys(); this.panel?.sync(); this.panel?.tick(true); }
  pick(p) { let best = null; this.stage.robots.forEach((r, i) => { V.set(r.pos.x, .2, r.pos.z).project(this.rig.cam); if (V.z > 1) return; const d = Math.hypot((V.x + 1) / 2 * view.W - p.x, (1 - V.y) / 2 * view.H - p.y); if (d < 60 && (!best || d < best.d)) best = { d, i }; }); if (best) this.select(best.i); }
  setCamera(id, quiet = false) { if (id === 'free') this.rig.loose(this.me.pos); else this.rig.set(id); if (!quiet) this.remember(); this.touched = performance.now(); this.panel?.sync(); }
  nextCamera() { const i = VIEWS.findIndex(x => x[0] === this.rig.mode), n = VIEWS[(i + 1) % VIEWS.length]; this.setCamera(n[0]); }
  // ---- racing a ghost ----------------------------------------------------------------------------------------------------------
  /** g: {film, i, name}. Drawn see-through from the same start as robot `mine`. */
  async race(g) {
    this.ghost?.view?.dispose(); this.ghost = null; this.panel.sync(); if (!g) return; const mine = Math.max(0, this.film.head.me), h = g.film.head.robots[g.i], spec = getSpec(h.id); if (!spec) return this.app.notice('This game does not have the robot of that match.'); const G = this.ghost = { ...g, mine, run: ghostOf(g.film, g.i, this.film.head.robots[mine].a), rows: sideBySide(this.film, mine, g.film, g.i), view: null }; if (this.who !== mine) this.select(mine); this.panel.sync(); this.panel.tick(true);
    const v = await ghostRobot(this.scene, withVariant(spec, h.variant), RobotView, { alliance: this.side, color: 0x9fe8ff, opacity: .5 }); if (this.closed || this.ghost !== G) return v.dispose(); G.view = v;
  }
  /** How the two runs stand now: balls in the CELL, loads shot, seconds ahead at the last load that both have shot. */
  versus() { const G = this.ghost; if (!G) return null; const a = madeBy(this.log, G.mine, this.t), b = madeBy(G.film.log, G.i, this.t), off = (this.log.phases.find(p => p[1] === 3)?.[0] ?? 0), done = G.rows.filter(r => r.lead != null && Math.max(r.a.t1, r.b.t1) <= this.t + .01).at(-1); return { a, b, n: done?.n || 0, lead: done?.lead ?? null, off }; }

  // ---- drawing ------------------------------------------------------------------------------------------------------------------
  draw(dt, W, H) {
    const { stage, arena, app } = this; stage.at(this.film.t0 + this.t * RATE); stage.spin(this.playing ? this.moved || 0 : 0); if (!this.playing) this.moved = 0;
    stage.robots.forEach((r, i) => { this.views[i].pose(r.pos, r.quat); this.views[i].telemetry(r.telemetry); }); pieces().fieldView.update(stage, dt); { const g = this.ghost?.view && this.ghost.run.at(this.t); this.ring2.visible = !!g; if (g) { this.ghost.view.set(g); this.ring2.position.set(g.x, .005, g.z); this.ring2.rotation.y = g.yaw; } }
    const r = this.me, low = H < 520, o = this.poses[0]; o.p.set(r.pos.x, r.pos.y, r.pos.z); o.q.set(r.quat.x, r.quat.y, r.quat.z, r.quat.w); this.rig.update(dt, { pos: o.p, quat: o.q, yaw: r.yaw, alliance: r.alliance, slot: r.slot, seat: prefs.view.seat, spec: r.spec, centric: this.rig.mode === 'chase' ? 'robot' : 'field', fov: prefs.view.fov, aspect: W / H, shift: this.video ? 0 : H * (this.rig.mode === 'chase' ? .1 : H > W ? .05 : low ? .045 : .02), W, H, floorY: app.fieldData.floorOutsideY, still: reducedMotion() });
    const mode = this.rig.mode, top = mode === 'top' || mode === 'free' && this.rig.cam.position.y > 3.6; this.ring.visible = mode !== 'robot' && !this.video; this.ring.position.set(r.pos.x, .004, r.pos.z); this.ring.rotation.y = r.yaw; this.scene.fog.near = top ? 30 : 10; this.scene.fog.far = top ? 60 : 24; arena.cone.visible = !top; { const p = this.rig.cam.position; for (const a of ['red', 'blue']) arena.stand[a].visible = !(p.x * (a === 'red' ? -1 : 1) > 1.5 && Math.abs(p.x) < 4.2 && p.y < 2.6 && !top); } // people do not stand in front of the camera
    this.n = (this.n || 0) + 1; this.hud.update(stage, r, { why: 'idle', input: app.input, camera: '', centric: '', fps: this.fps }); if (this.fresh) { this.hud.n = 0; this.hud.update(stage, r, { why: 'idle', input: app.input, camera: '', centric: '' }); this.fresh = false; } if (this.n % 3 === 0 || !this.playing) this.panel.tick(); if (this.n % 12 === 0) arena.screen(stage.match.score.red.total, stage.match.score.blue.total, this.hud.clock.textContent, this.hud.phase.textContent);
    if (this.yours >= 0) { const v = this.views[this.yours]; if (app.ql >= PLAIN) this.worn.off(); else this.worn.frame(v, myLook(), this.t, { text: String(this.film.head.robots[this.yours].plate || ''), alliance: v.alliance, bare: mode === 'robot' && this.yours === this.who }); }
    return { scene: this.scene, camera: this.rig.cam };
  }
  /** After the picture is on the canvas. */
  drawn(canvas) { this.video?.frame(canvas); }
  clock() { return clockAt(this.log, this.t); } doing() { return doing(this.log, this.loads(), this.me, this.t); } name(i = this.who) { return station(this.film, i); }
  /** 'Your chance to win', or whose it is. */
  get odds() { return `${you(this.film) < 0 ? this.side === 'red' ? 'Red’s' : 'Blue’s' : 'Your'} chance to win`; }
  chance() { let p = this.line[0]?.p ?? .5; for (const q of this.line) { if (q.t > this.t) break; p = q.p; } return p; }

  // ---- keys and controllers ------------------------------------------------------------------------------------------------------
  /** Keys of the viewer. Camera and pause are the player's own from the settings. */
  keys() { const camera = prefs.kb.camera || [], taken = new Set(camera); return { camera, play: ['Space', ...(prefs.kb.pause || []).filter(c => c !== 'Escape' && !taken.has(c))], event: ['KeyB', 'KeyN'], step: ['Comma', 'Period'], show: 'KeyH', compare: 'KeyG' }; }
  /** Buttons: yes and back as in the menus, the camera where the player has it. */
  buttons() { const [play, back] = menuButtons(this.app.input), own = +(/^b(\d+)$/.exec(this.app.input.gp.camera || '')?.[1] ?? -1), free = [8, 3, 2, 10, 11, 0, 1].filter(i => i !== play && i !== back), camera = free.includes(own) ? own : 8, [robot, show] = [3, 2, 8, 0, 1].filter(i => free.includes(i) && i !== camera); return { play, back, camera, robot, show }; }
  key(e) {
    if (document.querySelector('#ui>.veil') || e.ctrlKey || e.metaKey || e.altKey) return; const c = e.code, box = e.target.closest?.('select,input,textarea'), b = e.target.closest?.('button'); if (box || b && (c === 'Enter' || c === 'Space')) return;
    const K = this.keys(), f = K.camera.includes(c) ? () => this.nextCamera() : K.play.includes(c) ? () => this.play() : { ArrowLeft: () => this.seek(this.t - (e.shiftKey ? 10 : 2)), ArrowRight: () => this.seek(this.t + (e.shiftKey ? 10 : 2)), Comma: () => this.stepBy(-STEP), Period: () => this.stepBy(STEP), ArrowUp: () => this.faster(1), ArrowDown: () => this.faster(-1), KeyN: () => this.hop(1), KeyB: () => this.hop(-1), KeyH: () => this.show ? this.endShow() : this.startShow(), KeyM: () => this.panel.more(), KeyG: () => this.panel.compare(), KeyS: () => this.panel.share(), Home: () => this.seek(0), End: () => this.seek(this.T) }[c] || (/^Digit[1-8]$/.test(c) ? () => this.select(+c[5] - 1) : null);
    if (!f) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat && /^(Space|Key|Digit)/.test(c)) return; f();
  }
  /** See buttons(); bumpers: events, d-pad: steps and speed, Start: more. */
  pad(i, on) { if (i === 14 || i === 15) { if (on) { this.held = { d: i === 15 ? STEP : -STEP, at: performance.now() + 350 }; this.stepBy(this.held.d); } else this.held = null; return; } if (!on) return; const B = this.buttons(), f = { [B.play]: () => this.play(), [B.back]: () => this.close(), [B.show]: () => this.show ? this.endShow() : this.startShow(), [B.camera]: () => this.nextCamera(), [B.robot]: () => this.select((this.who + 1) % this.stage.robots.length), 4: () => this.hop(-1), 5: () => this.hop(1), 9: () => this.panel.more(), 12: () => this.faster(1), 13: () => this.faster(-1) }[i]; f?.(); }
  /** Left stick or triggers: through the time. Right stick: turns the camera, with the left stick up and down it zooms. */
  sticks(p, dt) { const z = v => Math.abs(v) > .18 ? (v - Math.sign(v) * .18) / .82 : 0, [lx, ly, rx, ry] = [0, 1, 2, 3].map(i => z(p.ax[i] || 0)), I = this.app.input.pads, tr = (I.down(7) ? 1 : 0) - (I.down(6) ? 1 : 0), go = Math.abs(tr) > .1 ? tr : lx; if (rx || ry) this.rig.dragOrbit(rx * 420 * dt, ry * 300 * dt); if (ly && !lx) this.rig.zoomOrbit(1 + ly * 1.4 * dt); if (go) { this.seek(this.t + Math.sign(go) * go * go * 24 * dt); } }
  // ---- what the game asks of a session ---------------------------------------------------------------------------------------------
  flip() {} resetField() {} hideHud() {} event() {} nectar() {} refused() {} intakeSays() {}
}
export { other, showClock };
