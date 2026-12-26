// One run for the leaderboard in the page: sets it up, writes the inputs down and decides at the end whether it counts.
import { getSpec, prefs, show as showPage } from './kit.js';
import { Recorder } from '../../ranked/replay.js';
import { TIPS, PACE, show, worth } from '../../board/rules.js';
import { driven, encode, finished, makeCfg, refusal, setup } from '../../board/run.js';
import * as Store from '../../board/store.js';
import * as Net from '../../board/net.js';
import * as Rec from '../../modes/records.js';
import { btn } from '../dom.js';
import { autoOf } from '../autoPick.js';
import { raceClock } from '../raceClock.js';
import { clockGhost } from '../progress/ghosts.js';

export const BUILD = /\/live\/(\w+)\//.exec(import.meta.url)?.[1] || 'dev';
const newId = () => Date.now().toString(36) + '-' + (crypto.getRandomValues(new Uint32Array(1))[0] >>> 8).toString(36);
/** The same robot for everybody: as it stands in its file, without a version chosen on the Robots page. */
export const robotOf = id => getSpec(id);

/** go = {robot, over(result, play), back()} */
export function play(app, board, go) {
  const cfg = makeCfg(board, go.robot || prefs.robot, autoOf(app), Store.get().season), { robots, seed, options } = setup(cfg, app.fieldData, robotOf), R = { cfg, id: newId(), real: 0, paused: 0, begun: false, ended: false }, again = () => play(app, board, go);
  return app.play({ mode: 'match', robots: robots.map(({ start, ...r }) => r), seed, options, title: 'board', noRestart: true, more: () => [btn('Start again', again, { ic: 'reset' })], leaveLabel: 'Leave the run',
    onReady: p => attach(app, p, R), frail: () => R.begun && !R.ended && !R.paused && !R.over(), onPause: () => { if (R.begun && !R.ended && !R.over() /* the second and a half between the end and the results is no driving time any more */) R.paused++; }, onEnd: p => go.over(finish(app, p, R), p, again), onLeave: () => { R.ended = true; go.back(); }, stake: () => R.ended || R.paused || R.over?.() ? null : 'This run will not count.', quit: () => { R.ended = true; } });
}
function attach(app, p, R) {
  R.rec = p.far ? p.far.record(R.cfg) : new Recorder(p.sim, R.cfg, () => p.manual || p.cmd); const race = R.cfg.board === 'race', step = p.step.bind(p), m = p.sim.match; let last = 0, simAt = 0, was = 0; R.over = () => m.phase === 'post';
  // How long the driving takes on the clock of this device: TELEOP, and AUTO for somebody who drives it. A break in it (a pause, a page in the background) is not driving time, but it is counted as a pause.
  p.step = dt => { const t = performance.now(), d = (t - last) / 1000, live = m.phase === 'teleop' || m.phase === 'auto' && p.driving; last = t; step(dt); if (live) { R.begun = true; if (d < 1) R.real += d; else if (was) R.real += p.sim.time - simAt; } simAt = p.sim.time; was = live; if (R.paused && !R.told && live) { R.told = true; p.hud.toast('You paused, so this run does not count for the leaderboard. You can finish it, or pause and press Start again.', '', 7000); } };
  if (race) raceClock(p, TIPS, () => R.ended ? R.time : null);
  if (race) R.ghost = clockGhost(p, R.cfg.round);
}
/** {id, cfg, result, v (null: no result), why (it does not count), best, before, code (promise)} */
function finish(app, p, R) {
  R.ended = true; const { cfg } = R, raw = R.rec.replay(), at = Date.now(); if (cfg.board === 'full') Rec.addMatch(Rec.entryFrom(p.sim, p.me, { kind: 'board', label: 'Leaderboard run', stats: p.stats })); if (!raw) return { id: R.id, cfg, v: null, why: 'The inputs of this run got lost, so it cannot be checked.' };
  const rep = finished(raw, { id: R.id, at, build: BUILD, real: 0 }), secs = driven(cfg, rep.result); rep.real = R.real > 0 ? Math.max(R.real, secs * .97) : secs; R.time = secs; // the clock of the page and the steps never end at the same moment
  R.ghost?.(worth(cfg.board, rep.result) == null || rep.result.card || p.aborted ? null : secs);
  const v = worth(cfg.board, rep.result), o = { id: R.id, cfg, result: rep.result, v, pace: secs / rep.real, at }; p.reportInputs = () => encode(rep); o.why = refusal(rep, Store.get().season) || (R.paused ? 'You paused during the run. Thinking time would be an advantage, so only runs without a pause count.' : p.aborted ? 'The run was stopped.' : '');
  if (o.why || v == null) return o; const run = { id: o.id, robot: cfg.robot, board: cfg.board, round: cfg.round, v, at, sent: 0, code: '' }; Object.assign(o, Store.add(run)); if (o.best) o.code = encode(rep).then(t => { Store.change(d => { const r = d.runs.find(r => r.id === o.id); if (r) r.code = t; }); return t; }).catch(e => { console.warn('board', e); return ''; }); return o;
}
export { show, PACE, Net, showPage };
