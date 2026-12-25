// Records: leaderboards, bests per robot, match history with one card per match.
import { h, btn, segmented, show, page, sheet, scoreCard, statList, robotName, getSpec, signed, LEVEL } from './common.js';
import * as Rec from '../../modes/records.js';
import { RED_TEXT } from '../stats.js';
import { locale } from '../lang.js';

const S = { tab: 'board', format: 'duo', sort: 'margin' };
let game = null; export const open = app => records(game = app);
/** Call when an ordinary match ends (not practice, not from a mode). Returns ['margin'|'score'] for new personal bests. */
export function noteMatch(session, { legal = true } = {}) { try { return Rec.addMatch(Rec.entryFrom(session.sim, session.me, { stats: session.stats, legal, skipped: !!session.skipped })).best; } catch (e) { console.warn(e); return []; } }

const day = t => new Date(t).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }), result = e => Rec.told(e).tail || Rec.told(e).word;
const level = e => [...new Set(e.opps.map(o => LEVEL[o.level]))].join(' and ').toLowerCase();
async function card(e) {
  const look = game && await import('../analysis/index.js').then(m => m.recordButton(game, e, () => records(game))).catch(() => null), film = game && await game.replays?.recordButton(e, () => {}).catch(() => null); // only while its log is still kept
  const mate = e.alliance === 'red' ? 'red' : 'blue', opp = mate === 'red' ? 'blue' : 'red', names = { [mate]: ['You', ...(e.partner ? [robotName(e.partner.robot)] : [])], [opp]: e.opps.map(o => robotName(o.robot)) }, s = e.stats, v = Rec.told(e);
  sheet(`${labelOf(e) || 'Match'}, ${day(e.at)}`, [scoreCard(e, names, mate, v.card ? v.title : null), v.card ? h('p', { class: 'hint' }, RED_TEXT + (e.partner ? ' The ranking points above are those of your partner.' : '')) : null, h('h3', { class: 'sub' }, `${robotName(e.robot)}, ${e.alliance} ${e.slot}`), s ? statList([['In the CELL', s.shots ? `${s.makes} of ${s.shots}` : 'No shots'], ['Balls collected', String(s.balls)], ['Average cycle', s.cycle ? s.cycle + ' s' : 'None'], ['Driven', s.dist + ' m'], ['Top speed', s.top + ' m/s']]) : null, e.legal ? null : h('p', { class: 'hint' }, e.skipped ? 'You skipped AUTO, so this match is not on the leaderboard.' : 'You drove or skipped AUTO, so this match is not on the leaderboard.')], look || film ? [look, film].filter(Boolean) : null);
}
/** The Climb was called Ranked until 23 December 2026, and older entries still say so */
const labelOf = e => e.kind === 'ranked' ? 'Climb' : e.label;
const row = (e, i) => h('button', { type: 'button', class: 'rec', onclick: () => card(e) }, h('span', { class: 'no' }, i == null ? result(e) : String(i + 1)), h('span', { class: 'team' }, h('b', {}, robotName(e.robot)), h('small', {}, [e.opps.length && `against ${level(e)} robots`, e.kind === 'event' ? labelOf(e) : e.kind === 'draft' ? 'draft' : '', day(e.at)].filter(Boolean).join(', '))), h('span', { class: 'n' }, h('b', {}, `${e.you}-${e.opp}`), h('small', {}, 'score')), h('span', { class: 'n' }, h('b', {}, signed(e.margin)), h('small', {}, 'margin')));
const empty = (app, t) => h('div', { class: 'blank' }, h('p', {}, t), btn('Play a match', () => app.go('setup', 'match'), { cls: 'go', ic: 'play' }));

function records(app) {
  const body = h('div', { class: 'pane scroll' }), draw = () => {
    const tabs = segmented('Show', [['board', 'Best matches'], ['robots', 'By robot'], ['log', 'Last 50']], S.tab, v => { S.tab = v; draw(); }); let c;
    if (S.tab === 'board') { const l = Rec.board(S.format, S.sort).filter(e => getSpec(e.robot)); c = [h('div', { class: 'two' }, segmented('Drivers', [['duo', 'With partner'], ['solo', 'Alone']], S.format, v => { S.format = v; draw(); }), segmented('Rank by', [['margin', 'Margin'], ['score', 'Score']], S.sort, v => { S.sort = v; draw(); })), l.length ? h('div', { class: 'recs' }, l.map(row)) : empty(app, S.format === 'duo' ? 'Your best matches with a partner show up here.' : 'Set your partner to Nobody in match setup, and the result lands here.')]; }
    else if (S.tab === 'robots') { const l = Rec.robotBests(); c = [l.length ? h('table', { class: 'tbl grid bests' }, h('thead', {}, h('tr', {}, ['Robot', 'Won', 'Best margin', 'Best score', 'Most tips'].map(t => h('th', { scope: 'col' }, t)))), h('tbody', {}, l.map(r => h('tr', {}, h('th', { scope: 'row' }, robotName(r.robot)), h('td', {}, `${r.wins} of ${r.n}`), h('td', {}, r.margin == null ? '-' : signed(r.margin)), h('td', {}, String(r.score ?? '-')), h('td', {}, String(r.tips ?? '-')))))) : empty(app, 'Every robot you play gets a line with its best results.')]; }
    else { const l = Rec.history(); c = [l.length ? h('div', { class: 'recs' }, l.map(e => row(e))) : empty(app, 'No matches yet.')]; }
    body.replaceChildren(tabs, ...c);
  };
  draw(); return show(app, page('Records', () => app.go('menu'), h('div', { class: 'body narrow broad' }, body), null, 'recsp'));
}
