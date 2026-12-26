// Puts looks on the robots of a match: yours from this device, those of others from the server. Only draws; the match never knows.
import { wearing, isPlainLook } from '../../progress/looks.js';
import { PLAIN } from '../quality.js';
import { reducedMotion } from '../store.js';
import { Effects, dressPlates } from './effects.js';

export function wearLooks(play) {
  const { cfg } = play; if (cfg?.couch) return; // several players on one device: whose would it be?
  const all = [];
  try {
    play.views.forEach((view, i) => {
      const look = i === 0 && !cfg?.watch ? wearing() : cfg?.robots?.[i]?.look; if (!look || isPlainLook(look)) return;
      const alliance = view.alliance; if (look.plate !== 'plain') dressPlates(view, { text: String(play.plates[i]), alliance, style: look.plate });
      all.push({ i, alliance, fx: new Effects(play.scene, view, view.spec, look, { still: reducedMotion() }) });
    });
  } catch (e) { console.warn('looks', e); }
  if (!all.length) return;
  const { event, draw, dispose } = play;
  play.event = e => { event.call(play, e); if (e.type === 'hiveTip' && play.app.ql < PLAIN) for (const a of all) if (a.alliance === e.alliance) a.fx.burst(play.sim.field.hives[e.alliance].pivot); };
  play.draw = (dt, W, H) => {
    const out = draw.call(play, dt, W, H), on = !(play.app.ql >= PLAIN);
    for (const { i, fx } of all) { const r = play.sim.robots[i]; fx.show(on); if (on) fx.update(play.paused ? 0 : dt, play.pose[i].p, r.yaw, r.vel ? Math.hypot(r.vel.x, r.vel.z) : 0); }
    return out;
  };
  play.dispose = () => { for (const a of all) a.fx.dispose(); dispose.call(play); };
}
