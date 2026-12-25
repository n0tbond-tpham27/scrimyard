// One run for the leaderboard in the page: sets it up, writes the inputs down and decides at the end whether it counts.
import { getSpec, prefs, show as showPage } from './kit.js';
import { Recorder } from '../../ranked/replay.js';
import { TIPS, PACE, show, worth } from '../../board/rules.js';
import { encode, finished, makeCfg, refusal, setup } from '../../board/run.js';
import * as Store from '../../board/store.js';
import * as Net from '../../board/net.js';
import * as Rec from '../../modes/records.js';
import { btn } from '../dom.js';

export const BUILD = /\/live\/(\w+)\//.exec(import.meta.url)?.[1] || 'dev';
const newId = () => Date.now().toString(36) + '-' + (crypto.getRandomValues(new Uint32Array(1))[0] >>> 8).toString(36);
/** The same robot for everybody: as it stands in its file, without a version chosen on the Robots page. */
export const robotOf = id => getSpec(id), autoOf = app => app.autos?.some(a => a.id === prefs.setup.auto) ? prefs.setup.auto : 'preloads-leave';

/** go = {robot, over(result, play), back()} */
export function play(app, board, go) {
  const cfg = makeCfg(board, go.robot || prefs.robot, autoOf(app), Store.get().season), { robots, seed, options } = setup(cfg, app.fieldData, robotOf), R = { cfg, id: newId(), real: 0, paused: 0, begun: false, ended: false }, again = () => play(app, board, go);
  return app.play({ mode: 'match', robots: robots.map(({ start, ...r }) => r), seed, options, title: 'board', noRestart: true, more: () => [btn('Start again', again, { ic: 'reset' })], leaveLabel: 'Leave the run',
    onReady: p => attach(app, p, R), onPause: () => { if (R.begun && !R.ended) R.paused++; }, onEnd: p => go.over(finish(app, p, R), p, again), onLeave: () => { R.ended = true; go.back(); } });
}
function attach(app, p, R) {
  R.rec = p.far ? p.far.record(R.cfg) : new Recorder(p.sim, R.cfg, () => p.manual || p.cmd); const race = R.cfg.board === 'race', step = p.step.bind(p), m = p.sim.match; let last = 0, simAt = 0, was = 0;
  // How long TELEOP takes on the clock of this device. A break in it (a pause, a page in the background) is not driving time, but it is counted as a pause.
  p.step = dt => { const t = performance.now(), d = (t - last) / 1000, live = m.phase === 'teleop'; last = t; step(dt); if (live) { R.begun = true; if (d < 1) R.real += d; else if (was) R.real += p.sim.time - simAt; } simAt = p.sim.time; was = live; if (R.paused && !R.told && live) { R.told = true; p.hud.toast('You paused, so this run does not count for the leaderboard. You can finish it, or pause and press Start again.', '', 7000); } };
  if (!race) return; const { event } = p, up = p.hud.update.bind(p.hud); let t0 = null; const set = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  p.event = e => { event.call(p, e); if (e.type === 'phase' && e.phase === 'teleop') { t0 = p.sim.time; p.hud.say('Go', `${TIPS} TIPS, as fast as you can`, 1500); } };
  p.hud.update = (sim, me, extra) => { up(sim, me, extra); const t = t0 === null ? 0 : Math.max(0, (R.ended ? R.time : sim.time - t0)); set(p.hud.clock, t.toFixed(1)); set(p.hud.phase, `${m.score[me.alliance].tips} of ${TIPS}`); p.hud.clockBox.classList.remove('low'); };
}
/** {id, cfg, result, v (null: no result), why (it does not count), best, before, code (promise)} */
function finish(app, p, R) {
  R.ended = true; const { cfg } = R, raw = R.rec.replay(), at = Date.now(); if (cfg.board === 'full') Rec.addMatch(Rec.entryFrom(p.sim, p.me, { kind: 'board', label: 'Leaderboard run', stats: p.stats })); if (!raw) return { id: R.id, cfg, v: null, why: 'The inputs of this run got lost, so it cannot be checked.' };
  const rep = finished(raw, { id: R.id, at, build: BUILD, real: 0 }), secs = cfg.board === 'race' ? rep.result.time / 240 : 120; rep.real = R.real > 0 ? Math.max(R.real, secs * .97) : secs; R.time = secs; // the clock of the page and the steps never end at the same moment
  const v = worth(cfg.board, rep.result), o = { id: R.id, cfg, result: rep.result, v, pace: secs / rep.real, at }; o.why = refusal(rep, Store.get().season) || (R.paused ? 'You paused during the run. Thinking time would be an advantage, so only runs without a pause count.' : p.aborted ? 'The run was stopped.' : '');
  if (o.why || v == null) return o; const run = { id: o.id, robot: cfg.robot, board: cfg.board, round: cfg.round, v, at, sent: 0, code: '' }; Object.assign(o, Store.add(run)); if (o.best) o.code = encode(rep).then(t => { Store.change(d => { const r = d.runs.find(r => r.id === o.id); if (r) r.code = t; }); return t; }).catch(e => { console.warn('board', e); return ''; }); return o;
}
export { show, PACE, Net, showPage };
