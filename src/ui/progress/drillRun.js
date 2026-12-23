// Runs one drill on a fixed seed, optionally against a ghost. Used by the daily drill, the weekly cup and the ghost courses.
import { h, btn, page, getSpec, allSpecs, robotName, prefs, mySpec } from './kit.js';
import { launch, seats, other } from '../modes/common.js';
import { DrillRun, needsOpponent, better, DRILLS } from '../../modes/drills.js';
import * as Rec from '../../modes/records.js';
import { Store, Ghost, Daily, seededDrill, finishDrill, Nudge } from '../../progress/index.js';
import { ghostRobot } from './effects.js';
import { RobotView } from '../../render/robotView.js';
import { saveGhost } from './run.js';
import { markZone } from '../zoneMark.js';

/** Is this run better than your stored ghost of the same course? */
function beatsStored(d, g) { const old = Store.get().ghosts.find(x => x.src === 'me' && x.key === Ghost.ghostKey(g)); if (!old) return true; try { return better(d)(g, Ghost.decode(old.code)) < 0; } catch { return true; } }
const s1 = v => `${v.toFixed(1)} s`;
/** cfg: {drill (id), spec, alliance, seed, title, ghost, back(), done(outcome) -> element}. outcome = {d, r, before, best, news, nudge, ghost (yours), again()} */
export function runDrill(app, cfg) {
  const d = Daily.drillById(cfg.drill), spec = cfg.spec || mySpec(), a = cfg.alliance || prefs.setup.alliance, robots = [{ spec, alliance: a, slot: 1 }]; let run, last = null, rec, rival = null, mine = null;
  if (needsOpponent(d)) robots.push({ spec: getSpec('gobilda-mecanum') || spec, alliance: other(a), slot: 1, bot: { level: d.defender ? 'worlds' : 'regional', style: 'defense' } });
  const again = ghost => runDrill(app, { ...cfg, ghost: ghost === undefined ? cfg.ghost : ghost });
  launch(app, { mode: 'practice', robots: seats(robots), seed: cfg.seed | 0, options: { stage: false }, title: cfg.title || d.name, noReset: true, progress: 'drill', onLeave: () => cfg.back(),
    onEnd: s => { s.progress?.countTime(); const r = last || run.result(), before = Rec.drillBest(d.id), got = r.splits.some(x => x.ok) || d.mode === 'count' && r.value > 0, best = got && Rec.addDrill(d.id, spec.id, r, better(d)), next = ['bronze', 'silver', 'gold'][r.medal ? ['bronze', 'silver', 'gold'].indexOf(r.medal) + 1 : 0];
      mine = rec.done({ value: r.value, time: r.time, medal: r.medal, name: prefs.number || '' }); if (got && beatsStored(d, mine)) saveGhost(mine);
      const out = finishDrill(d.id, r, spec, DRILLS.map(x => Rec.drillBest(x.id)?.medal || null)); return cfg.done({ d, r, before, best, news: out, nudge: Nudge.pickDrill(d, r, before, next && { id: next, name: next[0].toUpperCase() + next.slice(1) }), ghost: mine, again }); },
    onReady: s => {
      const big = h('b'), sub = h('span'), pips = h('span', { class: 'pips' }, [...Array(d.rounds)].map(() => h('i'))), time = h('b', { class: 'time' }), gap = h('span'), hud = s.hud, g = cfg.ghost; let gapSum = 0;
      hud.root.classList.add('drilling'); hud.root.append(h('div', { class: 'strip', role: 'timer' }, h('div', {}, big, sub), pips, h('div', { class: 'r' }, time, gap)));
      rec = new Ghost.GhostRecorder({ kind: 'drill', drill: d.id, seed: cfg.seed | 0, robot: spec.id, variant: spec.variant || '', alliance: a });
      run = new DrillRun(s.sim, seededDrill(d, cfg.seed | 0), { onRound: (k, ok) => { pips.children[k - 1].className = ok ? 'ok' : 'no'; if (g?.segs[k - 1]) gapSum += Math.min(d.limit, run.t) - Ghost.roundTime(g, k - 1); if (k < d.rounds) { rec.next(); app.audio.sfx.tick(); hud.say(ok ? 'Next' : 'Time', g ? `${s1(Math.abs(gapSum))} ${gapSum <= 0 ? 'ahead of' : 'behind'} the ghost` : `Round ${k + 1} of ${d.rounds}`, 900); } app.input.rumble(ok ? .5 : .2, 120); s.placed?.(); },
        onDone: r => { last = r; app.audio.sfx.done(); hud.say('Done', null, 0); setTimeout(() => app.session === s && app.finish(), app.testMode ? 0 : 900); } }); s.drill = run; s.placed?.();
      if (g) ghostRobot(s.scene, getSpec(g.robot) || allSpecs()[0], RobotView, { alliance: a }).then(v => { if (app.session !== s) return v.dispose(); rival = v; }).catch(e => console.warn(e));
      const set = (e, t) => { if (e.textContent !== t) e.textContent = t; }, step = s.step.bind(s), dispose = s.dispose.bind(s); const mark = d.mark && markZone(s, d.mark, 'LOADING ZONE'); s.dispose = () => { mark?.dispose(); rival?.dispose(); rival = null; dispose(); };
      const draw = () => { const live = run.state === 'go'; if (live) rec.add(run.t, run.me.pos, run.me.yaw); rival?.set(run.state === 'done' ? null : Ghost.poseAt(g, run.k, live ? run.t : 0)); set(big, run.state === 'lead' ? `Round ${Math.min(d.rounds, run.k + 1)}` : run.note || d.name); set(sub, `${cfg.title || d.name}, ${Math.min(d.rounds, run.k + 1)} of ${d.rounds}`); set(time, d.mode === 'count' ? run.left.toFixed(1) : (run.time + (run.state === 'done' ? 0 : run.t)).toFixed(1)); const left = g && live ? Ghost.roundTime(g, run.k) - run.t : null; set(gap, left != null ? left > 0 ? `ghost ${left.toFixed(1)}` : 'ghost is in' : d.mode === 'count' ? 'left' : 'total'); time.classList.toggle('low', live && run.left < 3); };
      s.step = dt => { step(dt); draw(); mark?.update(); }; draw(); if (app.testMode) return run.go();
      hud.say(cfg.title || d.name, d.goal, 0); setTimeout(function tick(n = 3) { if (app.session !== s) return; if (s.paused) return setTimeout(() => tick(n), 300); if (!n) return run.go(); hud.say(String(n), null, 700); app.audio.sfx.tick(); setTimeout(() => tick(n - 1), 700); }, 1500);
    } });
}
