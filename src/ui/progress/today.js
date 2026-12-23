// Today: daily drill, daily match, weekly cup and ghosts.
import { h, btn, icon, show, page, sheet, robotName, robotPic, getSpec, allSpecs, prefs, savePrefs, mySpec, copy, saveFile, pickFile, badge, check } from './kit.js';
import { autoPick, segmented, LEVEL } from '../modes/common.js';
import { withVariant } from '../../render/assets.js';
import { DRILLS, drillById, blockedBy } from '../../modes/drills.js';
import { Store, Daily, Ghost, Breaks } from '../../progress/index.js';
import { runDrill } from './drillRun.js';
import { drillResults, breakNote } from './results.js';
import { saveGhost } from './run.js';

const rank = m => m ? { bronze: 1, silver: 2, gold: 3 }[m] : 0, MED = { gold: 'gold', silver: 'silver', bronze: 'bronze' }, pic = id => h('span', { class: 'pgpic' }, robotPic(id));
export const open = app => today(app);
/** Short line for a menu button. */
export function status() { const e = Daily.dailyOf(Daily.dayKey()), n = !!e.drill?.best + !!e.match?.best; return n ? `${n} of 2 done` : null; }

export function today(app, key = Daily.dayKey()) {
  const now = Daily.dayKey(), plan = Daily.dayPlan(key, allSpecs()), e = Daily.dailyOf(key), week = Daily.weekKey(Daily.dateOf(key)), cup = Daily.cupOf(week), done = cup.filter(x => x?.best).length, d = drillById(plan.drill.id), back = () => today(app, key), any = e.drill?.best || e.match?.best;
  const row = (title, sub, robot, res, go, label) => h('button', { type: 'button', class: 'pgrow', onclick: go }, pic(robot), h('span', { class: 'tx' }, h('b', {}, title), h('small', {}, sub), h('em', {}, res)), h('span', { class: 'pgo' }, label, icon('next', 22)));
  const m = plan.match, foes = m.robots.slice(2).map(r => robotName(r.robot)).join(' and ');
  return show(app, page('Today', () => app.go('menu'), h('div', { class: 'body narrow scroll pgtoday' },
    h('div', { class: 'pgday' }, btn('', () => today(app, Daily.shiftDay(key, -1)), { ic: 'back', cls: 'flat', 'aria-label': 'The day before' }), h('div', {}, h('h3', {}, Daily.niceDay(key)), h('p', {}, key === now ? 'The same drill and match for everybody' : 'Earlier days stay open')), btn('', () => today(app, Daily.shiftDay(key, 1)), { ic: 'next', cls: 'flat', 'aria-label': 'The day after', disabled: key >= now })),
    row(d.name, `Drill with ${robotName(plan.drill.robot)}`, plan.drill.robot, e.drill?.best ? `${Daily.resultText(d, e.drill.best)}${e.drill.best.medal ? ', ' + e.drill.best.medal : ''}` : d.goal, () => dailyDrill(app, key, plan), e.drill?.best ? 'Again' : 'Drive'),
    row('Match', `${robotName(m.robots[0].robot)} against ${foes}`, m.robots[0].robot, e.match?.best ? `${e.match.best.note}, ${e.match.best.points} points without fouls` : `${LEVEL[m.level]} opponents. Points without fouls count.`, () => dailySetup(app, key, plan), e.match?.best ? 'Again' : 'Drive'),
    row(`Weekly cup, ${Daily.niceWeek(week).toLowerCase()}`, 'Five drills, 100 points each', Daily.cupPlan(week, allSpecs())[0].robot, done ? `${Daily.cupTotal(cup).toFixed(1)} points, ${done} of 5 driven` : 'Your best of three tries counts', () => cupScreen(app, week, back), 'Open'),
    row('Ghosts', 'Race your best run or a friend’s', prefs.robot, ghostCount(), () => ghosts(app, back), 'Open'),
    any && h('div', { class: 'pgshare' }, h('pre', {}, Daily.dailyCard(key, plan, robotName)), copyBtn(() => Daily.dailyCard(key, plan, robotName), 'Copy result')), breakNote()), null, 'pgp'));
}
const ghostCount = () => { const n = Store.get().ghosts.length; return n ? `${n} saved` : 'A ghost is a run you can send as text'; };
const copyBtn = (text, label, cls = 'flat') => { const b = btn(label, () => copy(text(), b, label), { cls }); return b; };

// ---- daily ----------------------------------------------------------------------------------------------------------
const myGhost = p => { const g = Store.get().ghosts.find(x => x.src === 'me' && x.key === `${p.id}:${p.seed | 0}`); try { return g ? Ghost.decode(g.code) : null; } catch { return null; } };
export function dailyDrill(app, key, plan = Daily.dayPlan(key, allSpecs())) {
  const p = plan.drill, d = drillById(p.id), back = () => today(app, key);
  runDrill(app, { drill: p.id, spec: getSpec(p.robot), alliance: p.alliance, seed: p.seed, title: 'Daily drill', ghost: myGhost(p), back, done: o => {
    const res = Daily.addDaily(key, 'drill', { points: Daily.drillPoints(d, o.r), value: o.r.value, time: o.r.time, medal: o.r.medal, note: '', splits: o.r.splits.map(s => +s.t.toFixed(1)) });
    return drillResults(app, { ...o, nudge: versus(res, b => Daily.resultText(d, b), o.nudge) }, { title: `Daily drill, ${Daily.niceDay(key)}`, back, actions: [copyBtn(() => Daily.dailyCard(key, plan, robotName), 'Copy result')], lines: [tries(Daily.dailyOf(key).drill, b => Daily.resultText(d, b))] });
  } });
}
/** Comparison with your own earlier tries on the same seed. */
const versus = (res, show, other) => res.first ? other : res.improved ? { kind: 'won', text: `Better than your best try today, which was ${show(res.before)}.` } : { kind: 'near', text: `Your best on this course is still ${show(res.before)}.` };
const tries = (s, f) => s.n > 1 ? h('p', { class: 'pgtries' }, `Tries: ${s.tries.map(t => f(t)).join(', ')}`) : null;

function dailySetup(app, key, plan) {
  const m = plan.match, done = sheet('Daily match', [h('div', { class: 'pgvs' }, ['red', 'blue'].map(a => h('div', { class: a }, m.robots.map((r, i) => [r, i]).filter(([r]) => r.alliance === a).map(([r, i]) => h('span', {}, i ? robotName(r.robot) : `You, ${robotName(r.robot)}`))))), h('p', { class: 'hint' }, 'Everybody gets the same robots, opponents and random numbers. The AUTO routine is your choice.'), autoPick(app)], [btn('Start match', () => { done(); dailyMatch(app, key, plan); }, { cls: 'go big', ic: 'play' })]);
}
export function dailyMatch(app, key, plan = Daily.dayPlan(key, allSpecs())) {
  const m = plan.match, back = () => today(app, key);
  app.play({ mode: 'match', seed: m.seed, progress: 'daily', title: 'Daily match', onLeave: back, options: { playerAuto: prefs.setup.auto, driverAuto: false }, robots: m.robots.map((r, i) => ({ spec: getSpec(r.robot), alliance: r.alliance, slot: r.slot, controller: i ? 'bot' : 'player', ...(i ? { bot: { level: r.level, style: r.style } } : {}) })),
    onEnd: s => {
      const run = s.progress, f = run ? run.facts() : null, el = app.screens.results(app, s.sim, s.stats, s.me); if (!f) return el; const note = `${f.won ? 'Won' : f.margin ? 'Lost' : 'Tied'} ${f.score.total} to ${f.foe.total}`, res = Daily.addDaily(key, 'match', { points: Daily.matchPoints(f), value: f.score.total, time: 0, medal: null, note }), slot = Daily.dailyOf(key).match;
      el.querySelector('.bar')?.replaceChildren(btn('Today', back, { cls: 'flat' }), copyBtn(() => Daily.dailyCard(key, plan, robotName), 'Copy result'), btn('Try again', () => dailyMatch(app, key, plan), { cls: 'go', ic: 'reset' })); const add = el.querySelector('.pgadd .pgnudge'); if (add && !res.first) add.textContent = versus(res, b => `${b.points} points`).text; add?.after(h('p', { class: 'pgtries' }, `${Daily.matchPoints(f)} points without fouls. ${slot.n > 1 ? `Try ${slot.n}.` : 'First try.'}`)); return el;
    } });
}

// ---- weekly cup -----------------------------------------------------------------------------------------------------
export function cupScreen(app, week = Daily.weekKey(), back = () => today(app)) {
  const plan = Daily.cupPlan(week, allSpecs()), c = Daily.cupOf(week), total = Daily.cupTotal(c), next = plan.find(p => !c[p.n]?.best) || plan.slice().sort((a, b) => (c[a.n].n >= Daily.CUP_TRIES) - (c[b.n].n >= Daily.CUP_TRIES) || c[a.n].best.points - c[b.n].best.points)[0];
  const run = p => cupRun(app, week, p, back);
  return show(app, page('Weekly cup', back, h('div', { class: 'body narrow scroll pgtoday' }, h('div', { class: 'pgtotal' }, h('b', {}, total ? total.toFixed(1) : '0'), h('span', {}, `of 500 points, ${Daily.niceWeek(week).toLowerCase()}`)),
    plan.map(p => { const s = c[p.n], d = drillById(p.id), left = Math.max(0, Daily.CUP_TRIES - (s?.n || 0)); return h('button', { type: 'button', class: 'pgrow', onclick: () => run(p) }, pic(p.robot), h('span', { class: 'tx' }, h('b', {}, d.name), h('small', {}, robotName(p.robot)), h('em', {}, s?.best ? `${Daily.resultText(d, s.best)}, ${left ? `${left} ${left === 1 ? 'try' : 'tries'} left` : 'open for practice'}` : d.goal)), h('span', { class: 'pgo num' }, s?.best ? s.best.points.toFixed(1) : icon('next', 22))); }),
    h('p', { class: 'hint' }, 'The best of your first three tries counts. After that you can go on practising. A gold medal is worth 85 of the 100 points of a drill.')), [total ? copyBtn(() => Daily.cupCard(week, plan, robotName), 'Copy result') : null, btn(c.some(x => x?.best) ? `Drive ${drillById(next.id).name}` : 'Start the cup', () => run(next), { cls: 'go big', ic: 'play' })], 'pgp'));
}
function cupRun(app, week, p, back) {
  const d = drillById(p.id), home = () => cupScreen(app, week, back), nth = (Daily.cupOf(week)[p.n]?.n || 0) + 1;
  runDrill(app, { drill: p.id, spec: getSpec(p.robot), alliance: p.alliance, seed: p.seed, title: nth <= Daily.CUP_TRIES ? `Cup, try ${nth} of 3` : 'Cup practice', ghost: myGhost(p), back: home, done: o => {
    const points = Daily.drillPoints(d, o.r), res = Daily.addCup(week, p.n, { points, value: o.r.value, time: o.r.time, medal: o.r.medal, note: '' }), c = Daily.cupOf(week), more = Daily.cupPlan(week, allSpecs()).find(x => !c[x.n]?.best);
    return drillResults(app, { ...o, again: g => g === undefined ? cupRun(app, week, p, back) : o.again(g), nudge: res.counts ? versus(res, b => `${b.points.toFixed(1)} points`, o.nudge) : o.nudge }, { title: `${d.name}, weekly cup`, back: home, lines: [h('p', { class: 'pgtries' }, `${points.toFixed(1)} points${res.counts ? '' : ', practice only'}. Cup total ${Daily.cupTotal(c).toFixed(1)}.`)], actions: [more && btn(`Next: ${drillById(more.id).name}`, () => cupRun(app, week, more, back), { cls: 'alt' })].filter(Boolean) });
  } });
}

// ---- ghosts and courses ---------------------------------------------------------------------------------------------
const COURSES = ['A', 'B', 'C'], courseSeed = (id, c) => Daily.hash(`course${id}${c}`) % 1e9, courseOf = g => COURSES.find(c => courseSeed(g.drill, c) === g.seed), read = e => { try { return Ghost.decode(e.code); } catch { return null; } };
const label = g => g.kind === 'practice' ? `Practice run, ${g.value.toFixed(0)} s` : `${drillById(g.drill)?.name || g.drill}${courseOf(g) ? `, course ${courseOf(g)}` : ''}: ${drillById(g.drill)?.mode === 'count' ? `${g.value} of ${drillById(g.drill).of}` : g.value.toFixed(1) + ' s'}`;
/** Drill on one of three fixed courses, so that runs can be compared and raced. */
export function openDrill(app, id = 'cycle', back = () => ghosts(app)) { return courses(app, id, back); }
function courses(app, id, back) {
  let c = 'A'; const S = { id }, body = h('div', { class: 'pgform' }), draw = () => { const d = drillById(S.id), spec = mySpec(), no = blockedBy(d, spec), key = `${S.id}:${courseSeed(S.id, c)}`, list = Store.get().ghosts.filter(g => g.key === key); if (!list.some(g => g.id === S.g)) S.g = list[0]?.id || '';
    body.replaceChildren(segmented('Drill', DRILLS.map(x => [x.id, x.name]), S.id, v => { S.id = v; draw(); }), segmented('Course', COURSES.map(x => [x, x]), c, v => { c = v; draw(); }), segmented('Race', [['', 'Nobody'], ...list.map(g => [g.id, `${g.src === 'me' ? 'Your best' : g.name}, ${d.mode === 'count' ? g.value : g.value.toFixed(1) + ' s'}`])], S.g, v => { S.g = v; }), h('p', { class: no ? 'note' : 'hint' }, no || [`${d.goal} You drive ${robotName(prefs.robot)}.`, h('br'), 'On a course every round starts the same way each time, so you can race your own run or a friend’s.'])); start.disabled = !!no; };
  const start = btn('Start', () => { const e = Store.get().ghosts.find(g => g.id === S.g); raceDrill(app, { drill: S.id, seed: courseSeed(S.id, c), ghost: e && read(e), title: `${drillById(S.id).name}, course ${c}`, back }); }, { cls: 'go big', ic: 'play' }); draw();
  return show(app, page('Courses', back, h('div', { class: 'body narrow scroll pgcourse' }, body), [btn('Garage', () => app.go('garage'), { cls: 'flat' }), start], 'pgp'));
}
export function raceDrill(app, { drill, seed, ghost, title, back, spec, alliance }) { const home = back || (() => ghosts(app)); runDrill(app, { drill, seed, ghost, title: title || drillById(drill).name, spec: spec || mySpec(), alliance: alliance || ghost?.alliance || 'red', back: home, done: o => drillResults(app, { ...o, nudge: ghost ? raced(o, ghost) : o.nudge }, { title: title || o.d.name, back: home, actions: [btn('Share', () => share(o.ghost), { cls: 'alt' })] }) }); }
const raced = (o, g) => { const d = o.d, who = g.name && g.name !== prefs.number ? g.name : 'the ghost', diff = d.mode === 'count' ? o.r.value - g.value : g.value - o.r.value; return diff > 0 || !diff && d.mode === 'count' && o.r.time < g.time ? { kind: 'won', text: diff ? `You beat ${who} by ${d.mode === 'count' ? diff : diff.toFixed(1) + ' s'}.` : `Same count as ${who}, and faster.` } : { kind: 'near', text: diff ? `${d.mode === 'count' ? -diff + ' short of' : (-diff).toFixed(1) + ' s behind'} ${who}.` : `Level with ${who}.` }; };
function share(g) { const code = Ghost.encode(g), text = `Scrimyard ghost: ${label(g)} with ${robotName(g.robot)}. Paste this under Today, Ghosts.\n${code}`, a = h('textarea', { class: 'pgcode', readonly: true, rows: '6', 'aria-label': 'Ghost code' }); a.value = code; sheet('Share this run', [h('p', {}, `${label(g)} with ${robotName(g.robot)}`), a, h('p', { class: 'hint' }, `${code.length} characters. Send the text or the file, both work. It holds where the robot drove and the team number on your plate, nothing else.`)], [btn('Save file', () => saveFile(`scrimyard-ghost-${g.drill || 'practice'}.txt`, text), { cls: 'flat' }), copyBtn(() => text, 'Copy', 'go')]); }
export function ghosts(app, back = () => today(app)) {
  const again = () => ghosts(app, back), list = Store.get().ghosts.map(e => [e, read(e)]).filter(x => x[1]), body = h('div', { class: 'body narrow scroll pgtoday' });
  const race = g => { if (g.kind === 'practice') return app.play({ mode: 'practice', robots: [{ spec: mySpec(), alliance: g.alliance, slot: 1, controller: 'player' }], progress: 'practice', onReady: s => { s.progress?.race(g); s.hud.say('Follow the ghost', 'Reset the field to start again', 1800); }, onLeave: again, options: {} }); raceDrill(app, { drill: g.drill, seed: g.seed, ghost: g, back: again }); };
  const menu = (e, g) => { const done = sheet(e.src === 'me' ? 'Your run' : `Run by ${e.name}`, [h('p', {}, `${label(g)} with ${robotName(g.robot)}`), g.drill && blockedBy(drillById(g.drill), mySpec()) ? h('p', { class: 'note' }, `${blockedBy(drillById(g.drill), mySpec())} Choose another robot to race it.`) : null], [btn('Delete', () => { const d = Store.get(); d.ghosts = d.ghosts.filter(x => x !== e); Store.commit('ghost'); done(); again(); }, { cls: 'flat' }), btn('Share', () => { done(); share(g); }), !(g.drill && blockedBy(drillById(g.drill), mySpec())) && btn('Race', () => { done(); race(g); }, { cls: 'go' })].filter(Boolean)); };
  const add = text => { try { const g = Ghost.decode(text); if (g.kind === 'drill' && !drillById(g.drill)) throw Error('This drill does not exist here.'); saveGhost(g, 'friend'); again(); } catch (e) { app.notice(e.message); } };
  const paste = () => { const a = h('textarea', { class: 'pgcode', rows: '6', placeholder: 'SG1.', 'aria-label': 'Ghost code' }), done = sheet('Add a friend’s ghost', [h('p', { class: 'hint' }, 'Paste the text you were sent. Extra words around the code do not matter.'), a], [btn('Open a file', () => pickFile('.txt,text/plain', t => { done(); add(t); }), { cls: 'flat' }), btn('Add', () => { const t = a.value; done(); add(t); }, { cls: 'go' })]); a.focus(); };
  body.append(...(list.length ? list.map(([e, g]) => h('button', { type: 'button', class: 'pgrow', onclick: () => menu(e, g) }, pic(g.robot), h('span', { class: 'tx' }, h('b', {}, e.src === 'me' ? 'You' : e.name), h('small', {}, label(g)), h('em', {}, robotName(g.robot))), h('span', { class: 'pgo' }, icon('next', 22)))) : [h('p', { class: 'lead' }, 'Drive a course once and your run becomes a see-through robot to race. Send it to a friend as text and they can race it too.')]));
  return show(app, page('Ghosts', back, body, [btn('Add a friend’s', paste, { cls: 'flat' }), btn('Drive a course', () => courses(app, 'cycle', again), { cls: 'go big', ic: 'play' })], 'pgp'));
}
