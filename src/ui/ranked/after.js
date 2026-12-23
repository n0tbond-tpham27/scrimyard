// The screen after a ranked match: score, what it did to the rating and why, and the next match under one thumb.
import { h, btn, badge, signed, pct, tierText, TIERS, standCard, chanceBar, versus, robotName, prefs } from './kit.js';
import { chance, reasons } from '../../ranked/match.js';
import { news } from '../progress/kit.js';
import { breakNote } from '../progress/results.js';
import { RED_TEXT } from '../stats.js';
import { nextMatch } from './session.js';
import { share } from './card.js';
import { getSpec } from '../../render/assets.js';

/** o = what session.js finish() returns; full() builds the detailed score screen; go = {next, home} */
export function after(app, p, o, go) {
  const s = p.sim.match.score, own = p.me.alliance, side = a => h('div', { class: a }, h('b', {}, String(s[a].total)), h('span', {}, a === 'red' ? 'Red' : 'Blue', own === a && ' (you)'));
  const detail = app.screens.results(app, p.sim, p.stats, p.me), earned = p.progress?.out, t0 = o.S.tier, t1 = o.T.tier, m = matchOf(o), note = breakNote(), S = o.T, n = nextMatch(S), q = chance(S.me, n);
  const move = o.voided ? h('div', { class: 'rk-move' }, h('h2', {}, 'Does not count'), h('p', {}, VOID[o.voided](o)))
    : h('div', { class: 'rk-move' }, badge(t1.placed ? t1.index : 0, 84), h('div', {}, t1.placed ? [h('h2', {}, t0.placed ? [signed(o.line.d), h('small', {}, ' points')] : tierText(t1)), h('p', {}, h('b', {}, String(t1.rating)), t0.placed ? `, ${tierText(t1)}` : ', your first rating this season')] : [h('h2', {}, `${t1.done} of 5`), h('p', {}, `${t1.left} placement ${t1.left === 1 ? 'match' : 'matches'} to go, then you get a rating and a division.`)],
      t0.placed && t1.index > t0.index && h('p', { class: 'rk-new' }, `New division: ${t1.name}`), t0.placed && t1.index < t0.index && h('p', { class: 'rk-new low' }, `Now in ${t1.name}. ${t1.next.points} points bring you back.`)));
  const why = !o.voided && h('ul', { class: 'rk-why' }, o.card && h('li', {}, RED_TEXT), reasons({ before: o.line.before, after: o.line.after, score: o.score, p: o.line.p, games: o.line.games, card: o.card, m: o.m }).map(t => h('li', {}, t)), o.pace < .9 && h('li', {}, `Your device ran the match at ${pct(o.pace)} of real speed. The logbook says so.`), !o.kept && h('li', {}, 'This browser does not let the page save. The rating is gone when you close it.'));
  const root = h('main', { class: 'screen results dark pgwrap rk-after' }, h('div', { class: 'pgres' }, h('div', { class: 'pgscore' }, side('red'), h('strong', {}, o.verdict.title), side('blue')), h('div', { class: 'pgmid scroll' }, move, why, earned && news(earned, 2), note),
    h('div', { class: 'pgnext' }, h('p', { class: 'pgwho' }, h('b', {}, 'Next'), ` with ${robotName(n.partner.robot)} ${n.partner.rating}, against ${n.opps.map(x => `${robotName(x.robot)} ${x.rating}`).join(' and ')}`), chanceBar(q), h('div', { class: 'pgbar' }, h('div', { class: 'pgmain' }, btn('Next ranked match', go.next, { cls: 'go big', ic: 'play' })), h('div', { class: 'pgside' }, !o.voided && btn('Share', () => share({ m, line: o.line, T: S }), { cls: 'alt' }), btn('Full score', () => { root.replaceWith(detail); app.el = detail; }, { cls: 'flat' }), btn('Ranked', go.home, { cls: 'flat' }))))));
  app.analysisCard?.(p, root);
  detail.querySelector('.bar')?.replaceChildren(btn('Back', () => { detail.replaceWith(root); app.el = root; }, { cls: 'flat', ic: 'back' }), btn('Next ranked match', go.next, { cls: 'go', ic: 'play' }));
  root.padBack = go.home; queueMicrotask(() => { if (matchMedia('(hover:hover)').matches) root.querySelector('.go')?.focus({ preventScroll: true }); }); return root;
}
/** Why a match does not count. */
const VOID = {
  slow: o => `This device ran the match at ${pct(o.pace)} of real speed. Slow motion makes driving easier, so a match below 60 % is not rated. Set Graphics to Low in the settings, or close other programs.`,
  gone: () => 'Your ranked logbook was deleted while this match was running, in another tab or on the Privacy page. So the result is not rated. The next match counts again.',
  twice: () => 'Another tab has already finished or closed this match, and only the first result counts. Play ranked in one tab at a time.',
};
const matchOf = o => ({ ...o.m, ...o.R.me, at: Date.now(), score: o.score, you: o.you, opp: o.opp, how: 'played', card: o.card ? 1 : 0 });
