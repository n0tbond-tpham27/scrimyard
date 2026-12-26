// Attaches progress to one running session (a Play instance): observer, highlight buffer and play time. Everything is guarded:
// if any of it fails, the match goes on without it.
import { Observer, Breaks, Replay, Store } from '../../progress/index.js';
import { prefs } from '../store.js';
import { h, icon } from './kit.js';
import { playClip } from './replayer.js';
import { practiceGhost } from './ghosts.js';

export class Run {
  constructor(app, play) {
    Object.assign(this, { app, play, sim: play.sim, me: play.me, cfg: play.cfg, played: 0 });
    this.obs = new Observer(this.sim, this.me); this.buffer = new Replay.ReplayBuffer(this.sim, this.me); this.free = play.practice && !play.cfg;
    const { event, step, dispose } = play, self = this, guard = f => (...a) => { if (self.off) return; try { return f.apply(self, a); } catch (e) { self.off = true; console.warn('progress', e); } };
    const onEvent = guard(this.event), onStep = guard(this.step), onEnd = guard(this.dispose);
    play.event = e => { event.call(play, e); onEvent(e); }; play.step = dt => { step.call(play, dt); onStep(dt); }; play.dispose = () => { onEnd(); dispose.call(play); };
    if (this.free) guard(this.practiceTools)();
  }
  /** AUTO was played, by the driver or by a routine, and not skipped. */
  get legal() { return !this.play.skipped; }
  event(e) {
    if (e.type === 'phase' && e.phase === 'transition') this.obs.autoEnd(); this.obs.event(e); Replay.spot(this.buffer, e, this.obs);
  }
  step(dt) {
    this.obs.sample(dt); this.buffer.push(); Replay.spotBuzzer(this.buffer, this.obs); this.played += dt;
  }
  facts(extra) { return this.obs.facts({ legal: this.legal, balance: this.cfg ? 'official' : prefs.setup.calibration, ...extra }); }
  /** Practice: a button for the last TIP, and ghosts. */
  practiceTools() {
    const { play } = this, tools = h('div', { class: 'pgtools' }), again = h('button', { type: 'button', class: 'pgchip hot', hidden: true, onclick: () => this.watch(this.fresh) }, icon('camera', 20), h('span', {}, 'Watch that TIP'));
    (play.touch ? play.hud.mid : tools).append(again); play.hud.root.append(tools); practiceGhost(play, tools); let timer; this.buffer.onClip = c => { this.fresh = c; if (!c) return; again.hidden = false; clearTimeout(timer); timer = setTimeout(() => { again.hidden = true; }, 7000); };
  }
  /** Show a clip now. The session pauses meanwhile. */
  watch(clip, done) { const { play, app } = this; if (!clip || this.playing) return; const was = play.paused; play.paused = true; app.audio.hush(); app.input.active = false; this.playing = playClip(app, play, clip, { onDone: () => { this.playing = null; play.paused = was; if (!was) app.input.active = true; done?.(); } }); }
  countTime() { if (this.played > 5) { Breaks.played(this.played); this.played = 0; Store.commit(); } }
  dispose() { this.over = true; this.playing?.(); this.countTime(); }
}
