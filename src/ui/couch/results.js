// The end of a match or race of several people at one device: the score, everybody's numbers side by side, analysis for each robot, and quickly on.
import { h, btn, icon } from '../dom.js';
import { scoreCard, robotName } from '../modes/common.js';
import { compactMatch } from '../../modes/summary.js';
import { stationName, redCard } from '../stats.js';
import { mountMark, line, VOICE } from '../brand.js';
import { keysOf } from '../analysis/keys.js';
import * as Store from './store.js';
import { badge } from './hud.js';

const COL = { red: 'Red', blue: 'Blue' }, num = t => parseFloat(t);
/** Rows of DriverStats that are worth comparing: more is better (1), less is better (-1), or neither (0). */
const ROWS = { 'In the CELL': 1, Collected: 1, 'Average cycle': -1, 'Best cycle': -1, Driven: 0, 'Top speed': 0, Fouls: -1 };

/** Everybody's numbers side by side. */
export function table(s, cards) {
  const names = Object.keys(ROWS), of = c => new Map(c.rows), best = k => { if (!ROWS[k] || cards.length < 2) return -1; const v = cards.map(c => { const x = num(of(c).get(k)); return isNaN(x) ? ROWS[k] * -1e9 : x; }), m = ROWS[k] > 0 ? Math.max(...v) : Math.min(...v); return v.filter(x => x === m).length === 1 ? v.indexOf(m) : -1; };
  return h('table', { class: 'tbl cptbl' }, h('thead', {}, h('tr', {}, h('td', {}), s.seats.map(x => h('th', { scope: 'col', class: x.me.alliance }, h('span', {}, x.crew.players.map(badge)), h('small', {}, `${robotName(x.me.spec.id).split(/[,(]/)[0]}, ${stationName(x.me)}`))))),
    h('tbody', {}, names.map(k => { const b = best(k); return h('tr', {}, h('th', { scope: 'row' }, k), cards.map((c, i) => h('td', { class: i === b ? 'top' : '' }, of(c).get(k)))); })));
}
export function results(app, s, { again, back, count }) {
  const { sim, race } = s, R = race?.result, sc = sim.match.score, out = race ? null : s.seats.filter(x => redCard(sim, x.me)), win = race ? R?.winner || null : sc.red.total === sc.blue.total ? null : sc.red.total > sc.blue.total ? 'red' : 'blue';
  const people = a => s.seats.filter(x => x.me.alliance === a).flatMap(x => x.crew.players), solo = race && race.sides.length < 2, names = l => l.map(p => p.name).join(' and '), T = solo ? null : count(s, win), all = s.stats.cards(), cards = s.seats.map(x => all.find(c => c.station === stationName(x.me)));
  const bot = h('span', { class: 'chomp' }), mk = mountMark(bot, { size: 90, variant: 'dark' }), good = solo ? R?.done : win && people(win).length > 0; setTimeout(() => mk.play(good ? 'win' : win ? 'loss' : 'chomp', win || good ? undefined : 1400).catch?.(() => {}), 350); if (!good && !win) setTimeout(() => mk.stop(), 3200);
  const title = solo ? R?.done ? `${R.time.toFixed(1)} s` : 'Time is up' : win ? `${COL[win]} wins` : 'Tie', side = a => h('div', { class: a[0] }, h('b', {}, race ? race.sides.includes(a) ? String(R.n[a]) : '' : String(sc[a].total)), h('span', {}, COL[a], h('small', {}, people(a).length ? names(people(a)) : race && !race.sides.includes(a) ? 'nobody' : 'bots')));
  let sub = ''; if (solo) { if (R?.done) { const b = Store.best(s.game.id, s.seats.length, R.time); sub = b.better ? b.was ? `New best on this device. It was ${b.was.toFixed(1)} s.` : 'The first time on this device. Try to beat it.' : `The best on this device is ${b.was.toFixed(1)} s.`; } else sub = `${s.game.words(R.n[race.sides[0]])[0].toUpperCase()}${s.game.words(R.n[race.sides[0]]).slice(1)} after ${s.game.cap / 60} minutes.`; }
  else if (race) sub = R.done ? `${s.goalText()}: done after ${R.time.toFixed(1)} s.` : `Nobody finished in ${s.game.cap / 60} minutes. The side that was closer wins.`; else if (out.length) sub = `RED CARD for ${names(out.flatMap(x => x.crew.players))}: that team gets 0 ranking points.`; else sub = s.aborted ? 'The match ended early.' : win && !people(win).length ? line(VOICE.loss).replace(/^[^.]*\. (?=.)/, '') : '';
  const a0 = T?.mine, tally = T && T.a + T.b + T.tie > 1 ? `So far: ${names(people(a0)) || COL[a0]} ${T.a}, ${names(people(a0 === 'red' ? 'blue' : 'red')) || 'bots'} ${T.b}${T.tie ? `, ${T.tie} tie${T.tie > 1 ? 's' : ''}` : ''}.` : '';
  const el = h('main', { class: 'screen results dark' }, h('div', { class: 'res cpres' }, h('div', { class: 'final' }, side('red'), h('div', { class: 'v' }, bot, h('strong', {}, title)), side('blue')), (sub || tally) && h('p', { class: 'say' }, sub, tally && h('b', {}, ' ' + tally)),
    h('div', { class: 'cols scroll' }, h('div', { class: 'cpleft' }, table(s, cards), race ? null : h('div', { class: 'cpan' }, s.analysis && s.seats.map(x => h('button', { type: 'button', class: 'anteaser', onclick: () => analyse(app, s, x, el) }, icon('chart', 24), h('span', {}, h('small', {}, 'Analysis'), h('b', {}, names(x.crew.players))), icon('next', 20)))),
      h('p', { class: 'hint' }, race ? 'A race does not change your records, licence or rating. The best time against the clock is kept on this device.' : 'Matches together do not change your records, licence or rating. The replay is kept under You, Replays.')), race ? null : h('div', { class: 'cpscore' }, scoreCard(compactMatch(sim), { red: [], blue: [] }, null, ' '))),
    h('div', { class: 'bar' }, btn('Menu', () => app.go('menu'), { cls: 'flat' }), btn('Change players or game', () => back(app), { cls: 'flat' }), btn(s.rivals || s.sim.robots.some(r => !s.sides.includes(r.alliance)) ? 'Swap sides' : 'Other side', () => again(app, true), { ic: 'turn' }), btn(race ? 'Again' : 'Rematch', () => again(app), { cls: 'go', ic: 'reset' }))));
  if (!race) setTimeout(() => watchCard(app, s, el), 80); return el;
}
/** Everybody gets an analysis of his own robot, in his own words. */
export async function analyse(app, s, seat, el) {
  const log = s.analysis?.finish(); if (!log) return app.notice('This match is too short for an analysis.'); const { openAnalysis } = await import('../analysis/screen.js'), me = seat.me.index; let page = null;
  openAnalysis(app, { log: { ...log, me }, names: s.sim.robots.map(r => r.spec.name), keys: keysOf({ input: seat.parts.at(-1) }), back: () => { page.replaceWith(el); app.el = el; document.body.classList.add('dark'); app.layout(); }, mount: x => { page = x; el.replaceWith(x); app.el = x; document.body.classList.remove('dark'); } });
}
/** The film is stored a moment after the end. */
function watchCard(app, s, el) { const log = s.analysis?.finish(), at = el.querySelector('.cpan'); if (!s.film || !log?.done || !at || !app.replays || s.aborted) return; at.append(h('button', { type: 'button', class: 'anteaser rpteaser', onclick: async () => app.replays.watch(await app.replays.forLog({ log }), {}) }, icon('play', 24), h('span', {}, h('small', {}, 'Replay'), h('b', {}, 'Watch it again')))); }
