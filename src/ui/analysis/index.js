// Hooks the match analysis into the game: records every match, puts a way in on the results screen and in Records, and an optional chance-to-win bar for spectators.
// install(app) once, after the progress layer. If anything here fails, the match goes on without it.
import { Recorder } from '../../analysis/recorder.js';
import { h, btn, icon } from '../dom.js';
import { prefs } from '../store.js';
import * as Store from '../../analysis/store.js';
import { keysOf } from './keys.js';

const quiet = f => (...a) => { try { return f(...a); } catch (e) { console.warn('analysis', e); } };
/** Watches one session. Practice and drills have no analysis. */
export function attach(app, play) {
  if (play.analysis || play.practice || play.cfg?.online && !play.sim?.match || play.cfg?.guest && !play.cfg.couch /* somebody else drives */) return null; const me = play.cfg?.watch || play.cfg?.couch ? -1 : 0, rec = new Recorder(play.sim, { me, balance: play.sim.options?.hiveCalibration || 'official' }), A = play.analysis = { rec, off: false, log: null, at: null }, { event, step } = play;
  const safe = f => (...a) => { if (!A.off) try { f(...a); } catch (e) { A.off = true; console.warn('analysis', e); } }, ev = safe(e => rec.event(e)), sm = safe(() => rec.sample()); play.event = e => { event.call(play, e); ev(e); }; play.step = dt => { step.call(play, dt); sm(); };
  A.finish = () => { if (A.log || A.off || rec.S.length < 20 || play.sim.joined > 3 /* loaded again in the middle of an online match: half a match would be read wrongly */) return A.log; try { A.log = rec.finish(); } catch (e) { A.off = true; console.warn('analysis', e); } return A.log; }; if (play.cfg?.watch && prefs.view.odds) import('./live.js').then(m => m.bar(play, rec)).catch(e => console.warn(e)); return A;
}
const names = play => play.sim.robots.map(r => r.spec.name);
/** Stores the log and returns {log, at, names}, or null when there is nothing to look at. */
function done(play) { const A = play.analysis, log = A?.finish(); if (!log) return null; if (!A.kept) { A.kept = true; A.names = names(play); if (log.done && log.me >= 0 && !play.aborted) A.at = Store.keep(log, { names: A.names, you: play.sim.match.score[play.me.alliance].total, opp: play.sim.match.score[play.me.alliance === 'red' ? 'blue' : 'red'].total }); } return { log, at: A.at, names: A.names }; }
/** The way in on a results screen: a card with the headline, worked out after the screen is up. */
function card(app, play, el) {
  const d = done(play); if (!d || el.querySelector('.anteaser')) return; const text = h('b', {}, 'Looking at your match'), b = h('button', { type: 'button', class: 'anteaser', onclick: open }, icon('chart', 26), h('span', {}, h('small', {}, 'Analysis'), text), icon('next', 22));
  async function open() { const at = app.el, { openAnalysis } = await import('./screen.js'); if (app.el !== at) return; openAnalysis(app, { ...d, back: () => { page.replaceWith(was); app.el = was; document.body.classList.add('dark'); app.layout(); }, mount: x => { page = x; was = app.el; was.replaceWith(x); app.el = x; document.body.classList.remove('dark'); } }); } let page = null, was = null;
  const mid = el.querySelector('.pgmid'), res = el.querySelector('.res'); if (mid) mid.insertBefore(b, mid.querySelector('.pgnews,.pgwatch,.pgbreak')); else if (res) { const at = res.querySelector('.final'); at ? at.after(h('div', { class: 'anteabox' }, b)) : res.prepend(b); } else return;
  setTimeout(quiet(async () => { const [{ analyseSoftly, canShow }, S] = await Promise.all([import('../../analysis/analyse.js'), import('./screen.js')]); if (!canShow(d.log)) return b.remove(); const o = await analyseSoftly(d.log, { keys: keysOf(app) }, { ms: 4, alive: () => b.isConnected || app.el !== el }); if (o) { text.textContent = o.headline; if (d.at && d.log.me >= 0) Store.keepLine(d.at, o); } }), 60);
}
/** For the sheet of a stored match in Records: a button, or null when its log is not kept any more. */
export function recordButton(app, entry, back) { const f = Store.find(entry); if (!f) return null; return btn('Analysis', async () => { const { openAnalysis } = await import('./screen.js'); document.querySelector('.veil')?.remove(); const log = f.log; if (!log) return app.notice('This match cannot be read any more.'); openAnalysis(app, { log, at: f.at, names: f.names, back }); }, { ic: 'chart', cls: 'go' }); }
let css; const styles = () => css ||= Object.assign(document.body.appendChild(document.createElement('link')), { rel: 'stylesheet', href: new URL('./analysis.css', import.meta.url).href });
export function install(app) {
  if (app.analysisOn) return; app.analysisOn = true; styles(); app.analysisCard = quiet((play, el) => card(app, play, el)); /* for result screens of other modes */ const { Play } = app.playMod, create = Play.create, results = app.screens.results;
  Play.create = async (...a) => { const p = await create.apply(Play, a); quiet(attach)(app, p); return p; };
  app.screens = { ...app.screens, results: (a, sim, stats, me) => { const el = results(a, sim, stats, me), s = app.session; if (s && s.sim === sim) quiet(card)(app, s, el); return el; } };
}
