// Attaches progress to one running session (a Play instance): observer, highlight buffer, looks, ghosts and play time. Everything is guarded:
// if any of it fails, the match goes on without it.
import { Observer, Looks, Breaks, Ghost, Replay, Feats, Mastery, Store } from '../../progress/index.js';
import { Effects, dressPlates, ghostRobot } from './effects.js';
import { RobotView } from '../../render/robotView.js';
import { prefs, reducedMotion } from '../store.js';
import { h, icon, getSpec, allSpecs } from './kit.js';
import { plateNumber } from '../specs.js';
import { playClip } from './replayer.js';

export class Run {
  constructor(app, play) {
    Object.assign(this, { app, play, sim: play.sim, me: play.me, cfg: play.cfg, played: 0, tick: 0 });
    this.obs = new Observer(this.sim, this.me); this.buffer = new Replay.ReplayBuffer(this.sim, this.me); this.free = play.practice && !play.cfg;
    const { event, step, draw, dispose } = play, self = this, guard = f => (...a) => { if (self.off) return; try { return f.apply(self, a); } catch (e) { self.off = true; console.warn('progress', e); } };
    const onEvent = guard(this.event), onStep = guard(this.step), onDraw = guard(this.draw), onEnd = guard(this.dispose);
    play.event = e => { event.call(play, e); onEvent(e); }; play.step = dt => { step.call(play, dt); onStep(dt); }; play.draw = (dt, W, H) => { onDraw(dt); return draw.call(play, dt, W, H); }; play.dispose = () => { onEnd(); dispose.call(play); };
    guard(this.dress)(); if (this.free) guard(this.practiceTools)();
  }
  get legal() { return !this.sim.match.opts?.driverAuto && !this.play.skipped; }
  dress() {
    const { play, me } = this, look = this.look = Looks.wearing(), view = play.views[0]; if (look.plate !== 'plain') { const r = this.cfg?.robots?.[0]?.plate; dressPlates(view, { text: String(r || prefs.number || plateNumber(me.spec, (me.alliance === 'red' ? 'R' : 'B') + me.slot)), alliance: me.alliance, style: look.plate }); }
    this.effects = new Effects(play.scene, view, me.spec, look, { still: reducedMotion() });
  }
  event(e) {
    if (e.type === 'phase' && e.phase === 'transition') this.obs.autoEnd(); this.obs.event(e); Replay.spot(this.buffer, e, this.obs);
    if (e.type === 'hiveTip' && e.alliance === this.me.alliance) this.effects?.burst(this.sim.field.hives[e.alliance].pivot);
  }
  step(dt) {
    this.obs.sample(dt); this.buffer.push(); Replay.spotBuzzer(this.buffer, this.obs); this.played += dt; this.ghostStep?.(dt);
    if (this.free && (this.tick += dt) > 2) { this.tick = 0; this.live(); }
  }
  draw(dt) { const { play, me } = this, o = play.pose[0]; this.effects?.update(play.paused ? 0 : dt, o.p, me.yaw, Math.hypot(me.vel.x, me.vel.z)); }
  /** Practice has no end, so feats and robot goals are checked while you drive. */
  live() { if (!this.obs.shots.length || this.play.coach && !this.play.coach.over) return; /* nothing pops up during the lesson */ const before = Looks.openIds(), f = this.facts(), l = [...Feats.checkFeats(f).map(x => `Feat: ${x.name}`), ...Mastery.checkGoals(this.me.spec, f).map(g => `Robot goal: ${g.text}`)]; if (!l.length) return; l.push(...Looks.newLooks(before).map(x => `Unlocked: ${x.name}`)); Store.commit('live'); for (const t of l.slice(0, 3)) this.play.hud.toast(t, '', 4200); }
  facts(extra) { return this.obs.facts({ legal: this.legal, balance: this.cfg ? 'official' : prefs.setup.calibration, ...extra }); }
  // ---- practice: record a run and race it, watch the last TIP ---------------------------------------------------------
  practiceTools() {
    const { play } = this, tools = h('div', { class: 'pgtools' }), b = h('button', { type: 'button', class: 'pgchip', onclick: () => this.rec ? this.stopGhost() : this.startGhost() }), again = h('button', { type: 'button', class: 'pgchip hot', hidden: true, onclick: () => this.watch(this.fresh) }, icon('camera', 20), h('span', {}, 'Watch that TIP'));
    this.recBtn = b; this.recLabel(); tools.append(b); (play.touch ? play.hud.mid : tools).append(again); play.hud.root.append(tools); let timer; this.buffer.onClip = c => { this.fresh = c; if (!c) return; again.hidden = false; clearTimeout(timer); timer = setTimeout(() => { again.hidden = true; }, 7000); };
    const reset = play.resetField.bind(play); play.resetField = () => { reset(); if (this.rec) { this.rec = null; this.recLabel(); } this.ghostT = 0; }; const mine = Store.get().ghosts.find(g => g.key === 'practice'); if (mine) try { this.race(Ghost.decode(mine.code)); } catch {}
  }
  recLabel() { this.recBtn.setAttribute('aria-label', this.rec ? 'Save this run as a ghost' : 'Record a run as a ghost'); this.recBtn.replaceChildren(h('i', { class: this.rec ? 'pgrec on' : 'pgrec' }), h('span', {}, this.rec ? 'Save run' : 'Record run')); }
  startGhost() { const { me } = this; this.play.resetField(); this.rec = new Ghost.GhostRecorder({ kind: 'practice', drill: '', seed: 0, robot: me.spec.id, variant: me.spec.variant || '', alliance: me.alliance }); this.recT = 0; this.recLabel(); this.play.hud.toast('Recording from the reset field. Two minutes at most.', '', 3000); }
  stopGhost() { const g = this.rec.done({ value: +this.recT.toFixed(1), time: +this.recT.toFixed(1), name: prefs.number || '' }); this.rec = null; this.recLabel(); if (g.value < 3) return this.play.hud.toast('Too short to keep.', '', 2000); saveGhost(g); this.play.resetField(); this.race(g); this.play.hud.toast('Saved. Race it now, or share it under Today, Ghosts.', '', 4200); }
  race(g) {
    this.rival?.dispose(); this.rival = null; this.ghostT = 0; const spec = getSpec(g.robot) || allSpecs()[0], token = this.token = {}; ghostRobot(this.play.scene, spec, RobotView, { alliance: g.alliance }).then(v => { if (this.over || token !== this.token) return v.dispose(); this.rival = v; }).catch(e => console.warn(e));
    this.ghostStep = dt => { if (this.rec) { this.recT += dt; this.rec.add(this.recT, this.me.pos, this.me.yaw); if (this.recT > 120) this.stopGhost(); } this.ghostT += dt; this.rival?.set(this.ghostAt ? this.ghostAt(g) : this.rec ? null : Ghost.poseAt(g, 0, this.ghostT)); };
  }
  /** Show a clip now. The session pauses meanwhile. */
  watch(clip, done) { const { play, app } = this; if (!clip || this.playing) return; const was = play.paused; play.paused = true; app.audio.hush(); app.input.active = false; this.playing = playClip(app, play, clip, { effects: this.effects, onDone: () => { this.playing = null; play.paused = was; if (!was) app.input.active = true; done?.(); } }); }
  countTime() { if (this.played > 5) { Breaks.played(this.played); this.played = 0; Store.commit('time'); } }
  dispose() { this.over = true; this.playing?.(); this.countTime(); this.effects?.dispose(); this.rival?.dispose(); }
}
Run.prototype.ghostStep = function (dt) { if (this.rec) { this.recT += dt; this.rec.add(this.recT, this.me.pos, this.me.yaw); if (this.recT > 120) this.stopGhost(); } };

/** Keep a ghost. Your own best per course replaces the earlier one; friends' ghosts stay until deleted. Returns the stored entry. */
export function saveGhost(g, src = 'me') { const d = Store.get(), key = Ghost.ghostKey(g), code = Ghost.encode(g), e = { id: 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: g.name || (src === 'me' ? 'You' : 'Friend'), key, code, value: g.value, at: Date.now(), src }; d.ghosts = d.ghosts.filter(x => src === 'me' ? !(x.src === 'me' && x.key === key) : x.code !== code); d.ghosts.unshift(e); Store.commit('ghost'); return e; }
