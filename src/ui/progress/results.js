// The one-more-match screen: score, one line worth knowing, what you earned, and everything for the next match under one thumb.
import { h, btn, icon, sheet, news, robotPic, robotName, allSpecs, getSpec, prefs, savePrefs, mySpec, copy, saveFile, badge } from './kit.js';
import { redCard, RED_TEXT } from '../stats.js';
import { withVariant } from '../../render/assets.js';
import { finishRun, Breaks, Daily, Skills, Ghost } from '../../progress/index.js';

/** Same four robots, same settings, new luck. spec = another robot for you. */
export function runItBack(app, play, spec = null) {
  const S = prefs.setup, robots = play.sim.robots.map((r, i) => ({ spec: i ? r.spec : spec || r.spec, alliance: r.alliance, slot: r.slot, controller: i ? r.controller : 'player', ...(i && r.bot ? { bot: { level: r.bot.level, style: r.bot.style } } : {}) }));
  return app.play({ mode: 'match', robots, rematch: true, start: S.start, turn: S.turn, options: { hiveCalibration: S.calibration, driverAuto: S.driveAuto, playerAuto: S.auto } });
}
/** The quiet note after an hour. null when it is not due. */
export function breakNote() { if (!Breaks.due()) return null; const e = h('div', { class: 'pgbreak', role: 'status' }, h('span', {}, 'You have been driving for an hour. This is a good place to stop, everything is saved.'), h('button', { type: 'button', onclick: () => { Breaks.dismiss(); e.remove(); } }, 'OK')); return e; }
const score = (m, own, out) => { const R = m.score.red.total, B = m.score.blue.total, win = R === B ? null : R > B ? 'red' : 'blue', side = a => h('div', { class: a }, h('b', {}, String(m.score[a].total)), h('span', {}, a === 'red' ? 'Red' : 'Blue', own === a && ' (you)')); return h('div', { class: 'pgscore' }, side('red'), h('strong', {}, out ? 'RED CARD' : !win ? 'Tie' : win === own ? 'You win' : 'You lose'), side('blue')); };
export const nudgeLine = n => n && h('p', { class: `pgnudge ${n.kind}` }, n.text);

/** Results of an ordinary match. full() builds the detailed score screen. */
export function matchResults(app, play, run, out, full) {
  const me = play.me, dq = redCard(play.sim, me), clip = run?.buffer.flush()[0]; let swap = me.spec.id;
  const next = () => swap === me.spec.id ? me.spec : withVariant(getSpec(swap), prefs.variant[swap]), go = btn('Run it back', () => runItBack(app, play, next()), { cls: 'go big', ic: 'reset' });
  const strip = h('div', { class: 'pgstrip scroll', role: 'group', 'aria-label': 'Your robot for the next match' }, allSpecs().map(s => h('button', { type: 'button', class: 'pgbot', 'data-id': s.id, 'aria-pressed': String(s.id === swap), onclick: () => { swap = s.id; prefs.robot = s.id; savePrefs(); for (const b of strip.children) b.setAttribute('aria-pressed', String(b.dataset.id === swap)); app.preload(swap); line(); } }, robotPic(s.id), h('span', {}, s.name))));
  const who = h('p', { class: 'pgwho' }), foes = play.sim.robots.filter(r => r.alliance !== me.alliance).map(r => r.spec.name), line = () => who.replaceChildren('Next match: ', h('b', {}, robotName(swap)), foes.length ? ` against ${foes.join(' and ')}` : ' alone'); line();
  const root = h('main', { class: 'screen results dark pgwrap' }, h('div', { class: 'pgres' }, score(play.sim.match, me.alliance, dq), h('div', { class: 'pgmid scroll' }, dq && h('p', { class: 'pgnudge' }, RED_TEXT), nudgeLine(out.nudge), news(out), clip && btn(clip.type === 'tip' ? 'Watch your best TIP' : 'Watch the buzzer-beater', () => run.watch(clip), { ic: 'camera', cls: 'pgwatch' }), breakNote()),
    h('div', { class: 'pgnext' }, who, strip, h('div', { class: 'pgbar' }, h('div', { class: 'pgmain' }, go), h('div', { class: 'pgside' }, btn('New opponents', () => app.play(), { cls: 'alt' }), btn('Full score', () => { root.replaceWith(detail); app.el = detail; }, { cls: 'flat' }), btn('Menu', () => app.go('menu'), { cls: 'flat' }))))));
  const detail = full(), bar = detail.querySelector('.bar'); bar?.replaceChildren(btn('Back', () => { detail.replaceWith(root); app.el = root; }, { cls: 'flat', ic: 'back' }), btn('Run it back', () => runItBack(app, play, next()), { cls: 'go', ic: 'reset' }));
  queueMicrotask(() => { strip.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); if (matchMedia('(hover:hover)').matches) go.focus({ preventScroll: true }); }); return root;
}
/** For results that belong to a mode or an online room: the same line and news as a slim strip on top of their own screen. */
export function addStrip(el, out, run, extra = null) { const res = el.querySelector?.('.res'), clip = run?.buffer.flush()[0]; if (!res || res.querySelector('.pgadd')) return el; const head = res.querySelector('.final'), s = h('div', { class: 'pgadd' }, out && nudgeLine(out.nudge), out && news(out, 2), clip && btn('Watch the best moment', () => run.watch(clip), { ic: 'camera', cls: 'pgwatch' }), extra); if (!s.childNodes.length) return el; const cols = res.querySelector(':scope>.cols'); if (cols) { const w = h('div', { class: 'scroll pgroll' }); cols.before(w); w.append(s, cols); } /* news and table scroll as one */ else if (head) head.after(s); else res.prepend(s); res.classList.add('pghas'); return el; }

const NAME = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };
/** Result of a drill run by drillRun.js. o = its outcome; title, lines: extra paragraphs, actions: buttons after "Try again". */
export function drillResults(app, o, { title, lines = [], actions = [], back }) {
  const { d, r } = o, ghosted = o.ghost, best = Math.max(...r.splits.map(s => s.t));
  return h('main', { class: 'screen results dark pgwrap' }, h('div', { class: 'pgres' }, h('div', { class: 'pgtop' }, badge(r.medal ? { bronze: 1, silver: 2, gold: 3 }[r.medal] : 0, 84), h('div', {}, h('small', {}, title), h('h2', {}, d.mode === 'count' ? `${r.value} of ${d.of}` : `${r.value.toFixed(1)} s`), h('span', {}, [r.medal && NAME[r.medal], d.mode === 'count' && `${r.time.toFixed(1)} s in total`].filter(Boolean).join(', ') || 'No medal yet'))),
    h('div', { class: 'pgmid scroll' }, nudgeLine(o.nudge), ...lines, news(o.news), h('ol', { class: 'pgsplits' }, r.splits.map((x, i) => h('li', { class: x.ok || d.id === 'accuracy' ? '' : 'miss' }, h('span', {}, `Round ${i + 1}`), h('i', { style: { '--v': x.t / (best || 1) } }), h('b', {}, d.each && x.n != null ? `${x.n} of ${d.each} in, ${x.t.toFixed(1)} s` : x.ok || d.each ? `${x.t.toFixed(1)} s` : 'Time ran out')))), breakNote()),
    h('div', { class: 'pgnext' }, h('div', { class: 'pgbar' }, h('div', { class: 'pgmain' }, btn('Try again', () => o.again(), { cls: 'go big', ic: 'reset' })), h('div', { class: 'pgside' }, btn('Race this run', () => o.again(ghosted), { cls: 'alt' }), ...actions, btn('Back', back, { cls: 'flat' }))))));
}
