// The display of a race against the clock (match option `race`): it counts up in place of the match clock, and says how many TIPS there are. For the leaderboard and for tournaments.
import { put } from './lang.js';
/** p: the session, tips: how many end the race, over(): the final time once it is over, else null */
export function raceClock(p, tips, over) {
  const { event } = p, m = p.sim.match, up = p.hud.update.bind(p.hud); let t0 = null;
  p.event = e => { event.call(p, e); if (e.type === 'phase' && e.phase === 'teleop') { t0 = p.sim.time; p.hud.say('Go', `${tips} TIPS, as fast as you can`, 1500); } };
  p.hud.update = (sim, me, extra) => { up(sim, me, extra); const t = t0 === null ? 0 : Math.max(0, over() ?? sim.time - t0); put(p.hud.clock, t.toFixed(1)); put(p.hud.phase, `${m.score[me.alliance].tips} of ${tips}`); p.hud.clockBox.classList.remove('low'); };
}
