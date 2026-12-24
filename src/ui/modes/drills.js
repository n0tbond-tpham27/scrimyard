// Drill screens: list, in-play strip, result.
import { h, btn, icon, show, page, launch, seats, mySpec, robotName, getSpec, prefs, other } from './common.js';
import { DRILLS, DrillRun, drillById, needsOpponent, blockedBy, better, MEDALS } from '../../modes/drills.js';
import * as Rec from '../../modes/records.js';
import { markZone } from '../zoneMark.js';
import { tell } from '../pad/glyph.js';
import { isTouch } from '../store.js';
import { put } from '../lang.js';

const NAME = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };
const medal = (m, size = 44) => { const s = h('span', { class: `medal ${m || 'none'}`, html: `<svg viewBox="-24 -22 48 44" width="${size}" height="${size * .92}" aria-hidden="true"><path d="M-10.5-19H10.5L21.5 0L10.5 19H-10.5L-21.5 0Z"/>${m ? `<text y="8">${3 - MEDALS.indexOf(m)}</text>` : ''}</svg>` }); s.title = m ? NAME[m] : 'No medal yet'; return s; };
const secs = v => `${v.toFixed(1)} s`;
const show2 = (d, r) => d.mode === 'count' ? `${r.value} of ${d.of}` : secs(r.value);
const target = (d, m) => d.mode === 'count' ? d.medals[m] === d.of ? `all ${d.of}` : `${d.medals[m]} of ${d.of}` : `under ${d.medals[m]} s`;
let picked = 'accuracy';

export const open = app => list(app);
/** Medals won so far, for a menu line. */
export function status() { const n = DRILLS.filter(d => Rec.drillBest(d.id)?.medal).length; return n ? `${n} of ${DRILLS.length} medals` : null; }

function list(app) {
  const spec = mySpec(), detail = h('section', { class: 'detail', 'aria-live': 'polite' }), start = btn('Start drill', () => play(app, drillById(picked)), { cls: 'go big', ic: 'play' });
  const rows = DRILLS.map((d, i) => { const b = Rec.drillBest(d.id); return h('button', { type: 'button', class: 'drill', 'data-id': d.id, style: { order: 2 * i }, onclick: () => { set(d.id); rows[i].scrollIntoView({ block: 'nearest' }); } }, medal(b?.medal), h('span', {}, h('b', {}, d.name), h('small', {}, b ? `Best ${show2(d, b)}` : 'Not tried yet'))); });
  const set = id => {
    picked = id; const d = drillById(id), no = blockedBy(d, spec), b = Rec.drillBest(id), mine = Rec.drillBest(id, prefs.robot); for (const r of rows) r.setAttribute('aria-pressed', r.dataset.id === id); start.disabled = !!no; detail.style.order = 2 * DRILLS.indexOf(d) + 1; // upright phones show one list, the description opens under its row
    detail.replaceChildren(...[h('h3', {}, d.name), h('p', { class: 'lead' }, d.goal), h('p', {}, tell(d.how, app.input, isTouch())),
      h('dl', { class: 'targets' }, MEDALS.map(m => h('div', { class: b?.medal && MEDALS.indexOf(b.medal) <= MEDALS.indexOf(m) ? 'won' : '' }, medal(m, 34), h('dt', {}, NAME[m]), h('dd', {}, target(d, m))))),
      no ? h('p', { class: 'note' }, `${no} Choose another one in the garage.`) : h('p', { class: 'hint' }, mine ? `Your best with ${robotName(prefs.robot)}: ${show2(d, mine)}${d.mode === 'count' ? ` in ${secs(mine.time)}` : ''}.` : `You drive ${robotName(prefs.robot)}. ${b ? `The best so far is by ${robotName(b.robot)}.` : ''}`)]);
  };
  set(picked); return show(app, page('Drills', () => app.go('menu'), h('div', { class: 'body split drills' }, h('div', { class: 'drillrows scroll' }, rows), detail), [btn('Garage', () => app.go('garage'), { cls: 'flat' }), start], 'dr'));
}

function play(app, d) {
  const S = prefs.setup, a = S.alliance, robots = [{ spec: mySpec(), alliance: a, slot: 1 }]; let last = null;
  if (needsOpponent(d)) robots.push({ spec: getSpec('gobilda-mecanum') || mySpec(), alliance: other(a), slot: 1, bot: { level: d.defender ? 'worlds' : 'regional', style: 'defense' } });
  launch(app, { mode: 'practice', robots: seats(robots), seed: Math.random() * 1e9 | 0, options: { stage: false }, title: d.name, noReset: true, onLeave: () => list(app), onEnd: s => result(app, d, last, s),
    onReady: s => { stage(app, s, d, r => { last = r; }); } });
}
/** Puts drill `d` on the FIELD of session `s`: its rounds, the strip at the top, the countdown. done(result) comes just before the session ends. */
export function stage(app, s, d, done) {
  let run;
  const big = h('b'), sub = h('span'), pips = h('span', { class: 'pips' }, [...Array(d.rounds)].map(() => h('i'))), time = h('b', { class: 'time' }), hud = s.hud;
  hud.root.classList.add('drilling'); hud.root.append(h('div', { class: 'strip', role: 'timer' }, h('div', {}, big, sub), pips, h('div', { class: 'r' }, time, h('span', {}, d.mode === 'count' ? 'left' : 'total'))));
  run = new DrillRun(s.sim, d, { onRound: (k, ok) => { pips.children[k - 1].className = ok ? 'ok' : 'no'; if (k < d.rounds) { app.audio.sfx.tick(); hud.say(ok ? 'Next' : 'Time', `Round ${k + 1} of ${d.rounds}`, 800); } app.input.rumble(ok ? .5 : .2, 120); s.placed?.(); }, onDone: r => { done(r); app.audio.sfx.done(); hud.say('Done', null, 0); setTimeout(() => app.session === s && app.finish(), app.testMode ? 0 : 900); } }); s.drill = run; s.placed?.();
  const set = put, step = s.step.bind(s);
  const draw = () => { set(big, run.state === 'lead' ? `Round ${Math.min(d.rounds, run.k + 1)}` : run.note || d.name); set(sub, `${d.name}, ${Math.min(d.rounds, run.k + 1)} of ${d.rounds}`); set(time, d.mode === 'count' ? run.left.toFixed(1) : (run.time + (run.state === 'done' ? 0 : run.t)).toFixed(1)); time.classList.toggle('low', run.state === 'go' && run.left < 3); };
  const mark = d.mark && markZone(s, d.mark, 'LOADING ZONE'), dispose = s.dispose.bind(s); if (mark) s.dispose = () => { mark.dispose(); dispose(); };
  s.step = dt => { step(dt); draw(); mark?.update(); }; draw(); if (app.testMode) return run.go();
  hud.say(d.name, d.goal, 0); setTimeout(function tick(n = 3) { if (app.session !== s) return; if (s.paused) return setTimeout(() => tick(n), 300); if (!n) return run.go(); hud.say(String(n), null, 760); app.audio.sfx.tick(); setTimeout(() => tick(n - 1), 760); }, 1700);
}
function result(app, d, r, s) {
  const before = Rec.drillBest(d.id), isBest = (r.splits.some(x => x.ok) || d.mode === 'count' && r.value > 0) && Rec.addDrill(d.id, prefs.robot, r, better(d)), next = MEDALS[(r.medal ? MEDALS.indexOf(r.medal) : 3) - 1];
  return h('main', { class: 'screen results dark' }, h('div', { class: 'res drillres' }, h('div', { class: 'body scroll' },
    h('div', { class: 'award' }, medal(r.medal, 96), h('div', {}, h('small', {}, d.name), h('h2', {}, show2(d, r)), h('p', {}, r.medal ? NAME[r.medal] : 'No medal yet', isBest && before ? ', new best' : ''))),
    h('p', { class: 'hint' }, [d.mode === 'count' ? `Time ${secs(r.time)}. ` : '', !isBest && before ? `Your best is ${show2(d, before)}. ` : '', next ? `${NAME[next]} needs ${target(d, next)}.` : 'Nothing above this one but a better time.'].join('')),
    h('ol', { class: 'splits' }, r.splits.map((x, i) => h('li', { class: x.ok ? '' : 'miss' }, h('span', {}, `Round ${i + 1}`), h('i', { style: { '--v': x.t / d.limit } }), h('b', {}, d.each ? `${x.n} of ${d.each} in, ${secs(x.t)}` : x.ok ? secs(x.t) : 'Time ran out'))))),
    h('div', { class: 'bar' }, btn('All drills', () => list(app), { cls: 'flat' }), btn('Try again', () => play(app, d), { cls: 'go', ic: 'reset' }))));
}
