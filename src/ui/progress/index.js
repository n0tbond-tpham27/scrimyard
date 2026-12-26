// Everything the rest of the game needs from the progress layer. See docs/PROGRESS.md.
import { Run } from './run.js';
import { styles } from './kit.js';
import { finishRun, Store } from '../../progress/index.js';
import { pauseGhosts } from './ghosts.js';
import { matchResults, addStrip, runItBack, breakNote } from './results.js';
import * as Rec from '../../modes/records.js';

export { runItBack, breakNote };

/** Start watching a session right after it was built. Safe to call for every session; returns the Run or null. */
export function attach(app, play) { if (play.progress) return play.progress; if (play.cfg?.watch || play.cfg?.couch || play.cfg?.guest /* nothing counts there */ || !play.me) return null; try { return play.progress = new Run(app, play); } catch (e) { console.warn('progress', e); return null; } }

/** The screen after a session. full() must return the game's detailed results element. Knows ordinary matches, rematches, modes and online rooms. */
export function results(app, play, full) {
  const run = play.progress; if (!run) return full();
  try {
    run.countTime();
    const plain = !play.practice && (!play.cfg || play.cfg.rematch) && !play.online; if (run.out === undefined) { run.out = play.practice || play.aborted ? null : finishRun(run.facts()); if (plain && play.cfg?.rematch) Rec.addMatch(Rec.entryFrom(play.sim, play.me, { stats: play.stats, legal: run.legal })); }
    if (!run.out) return full(); return plain ? matchResults(app, play, run, run.out, full) : addStrip(full(), run.out, run, breakNote());
  } catch (e) { console.warn('progress', e); return full(); }
}

/** Hooks everything up from outside, for a game that does not call attach() and results() itself. Call once after app is ready. */
export function install(app) {
  if (app.progressOn) return; app.progressOn = true; styles(); Store.get(); Rec.reload(); /* both delete what older versions saved and no longer exists */ const { Play } = app.playMod, create = Play.create, screens = app.screens;
  Play.create = async (...a) => { const p = await create.apply(Play, a); attach(app, p); return p; };
  app.screens = { ...screens, pause: (a, o) => { const el = screens.pause(a, o); return o.practice ? pauseGhosts(a, el) : el; }, results: (a, sim, stats, me) => { const s = app.session, full = () => screens.results(a, sim, stats, me); return s && s.sim === sim ? results(app, s, full) : full(); } };
}
