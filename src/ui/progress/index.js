// Everything the rest of the game needs from the progress layer. See docs/PROGRESS.md.
import { Run } from './run.js';
import { styles } from './kit.js';
import { finishRun, finishDrill, Breaks, Nudge, Store } from '../../progress/index.js';
import { matchResults, addStrip, runItBack, breakNote } from './results.js';
import { prefs } from '../store.js';
import * as Rec from '../../modes/records.js';
import { DRILLS } from '../../modes/drills.js';

export { runItBack, breakNote };
export const openToday = async app => (await import('./today.js')).open(app), openLicence = async (app, tab) => (await import('./licence.js')).open(app, tab), openDrill = async (app, id, back) => (await import('./today.js')).openDrill(app, id, back);
export const status = async () => { const [t, l] = await Promise.all([import('./today.js'), import('./licence.js')]); return { today: t.status(), licence: l.status() }; };

/** Start watching a session right after it was built. Safe to call for every session; returns the Run or null. */
export function attach(app, play) { if (play.progress) return play.progress; if (play.cfg?.watch || play.cfg?.couch || play.cfg?.guest /* nothing counts there */ || !play.me) return null; try { return play.progress = new Run(app, play); } catch (e) { console.warn('progress', e); return null; } }

/** The screen after a session. full() must return the game's detailed results element. Knows ordinary matches, rematches, modes, drills and online rooms. */
export function results(app, play, full) {
  const run = play.progress; if (!run) return full();
  try {
    run.countTime();
    const plain = !play.practice && (!play.cfg || play.cfg.rematch) && !play.online; if (run.out === undefined) { run.out = play.practice || play.aborted ? null : finishRun(run.facts(), run.me.spec); if (plain && play.cfg?.rematch) Rec.addMatch(Rec.entryFrom(play.sim, play.me, { stats: play.stats, legal: run.legal })); }
    if (!run.out) return full(); return plain ? matchResults(app, play, run, run.out, full) : addStrip(full(), run.out, run, breakNote());
  } catch (e) { console.warn('progress', e); return full(); }
}
/** For drills of src/ui/modes/drills.js, which show their own result. el = that element. */
function drillStrip(app, play, el) { const r = play.drill?.result?.(); if (!r || !el) return; const id = play.drill.d.id, out = finishDrill(id, r, play.me.spec, DRILLS.map(d => Rec.drillBest(d.id)?.medal || null)); addStrip(el, { nudge: null, ...out }, null, breakNote()); }

/** Hooks everything up from outside, for a game that does not call attach() and results() itself. Call once after app is ready. */
export function install(app) {
  if (app.progressOn) return; app.progressOn = true; styles(); const { Play } = app.playMod, create = Play.create, screens = app.screens, finish = app.finish;
  Play.create = async (...a) => { const p = await create.apply(Play, a); attach(app, p); return p; };
  app.screens = { ...screens, results: (a, sim, stats, me) => { const s = app.session, full = () => screens.results(a, sim, stats, me); return s && s.sim === sim ? results(app, s, full) : full(); } };
  app.finish = function () { const s = this.session; finish.call(this); if (s && s.drill && s.cfg?.progress !== 'drill' && !s.pgDrill) { s.pgDrill = true; try { drillStrip(app, s, this.el); } catch (e) { console.warn(e); } } };
}
