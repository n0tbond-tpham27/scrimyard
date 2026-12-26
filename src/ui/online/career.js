// The Career page: this season's rank, peak and stats beside the robot you drive most, and every season before. The sheet that explains the ranks lives here too.
import { h, icon, segmented } from '../dom.js';
import { mem, remember } from './common.js';
import { badge, sheet, rankName, robotName, toNext } from './kit.js';
import { emblem } from './emblem.js';
import { RANKS, DIVS, STEP, rankOf, seasonName, seasonStart } from '../../ranked/points.js';
import { prefs } from '../store.js';
import { getSpec, withVariant } from '../../render/assets.js';

const MODE = { r1: '1v1', r2: '2v2' }, num = n => n == null ? '\u2013' : n.toLocaleString(), date = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
/** the grid of the page; draws itself again when the server answers. go(tab) leads to another page */
export function careerView(app, S, go) {
  const main = h('div', { class: 'ca-main scroll' }, h('p', { class: 'ca-wait', role: 'status' }, 'Loading your rank')), cap = h('p', { class: 'ca-cap' }), stage = h('div', { class: 'ca-stage', 'data-stage': '' });
  const side = (ic, name, run, on) => h('button', { type: 'button', 'aria-label': name, title: name, 'aria-current': on ? 'page' : null, onclick: run }, icon(ic, 26));
  let d = null, s = null, l = (S.lobby ? S.lobby.format === '2v2' : mem.rank === 'r2') ? 'r2' : 'r1'; // the size that is chosen for the next match
  const robot = id => { const own = !getSpec(id), base = own ? app.mySpec() : getSpec(id); if (!base) return; app.showRobot(own ? base : withVariant(base, prefs.variant[id])).then(() => stage.isConnected && app.layout()); cap.replaceChildren(h('b', {}, robotName(base.id)), h('small', {}, own ? 'Your robot' : 'Most used robot')); };
  const tile = (ic, v, name, more) => h('div', {}, icon(ic, 30), h('b', {}, v), h('span', {}, name), more && h('small', {}, more));
  const draw = () => {
    const Q = d.seasons.find(x => x.s === s), L = Q.ladders[l], now = s === d.seasons[0].s, k = L.k, n = L.games, share = x => `${Math.round(100 * x / n)} % win rate`;
    main.replaceChildren(
      h('header', { class: 'ca-id' }, h('h2', {}, S.self.name), S.self.team && h('span', {}, `FTC ${S.self.team}`)),
      h('div', { class: 'ca-bar' }, h('label', {}, h('b', {}, now ? 'Current season' : 'Past season'), h('select', { 'aria-label': 'Season', onchange: e => { s = +e.target.value; draw(); main.querySelector('select').focus(); } }, d.seasons.map(x => h('option', { value: String(x.s), selected: x.s === s }, seasonName(x.s))))), segmented('Size', Object.entries(MODE), l, v => { l = v; remember({ rank: v }); draw(); main.querySelector('.seg [aria-checked=true]').focus(); })),
      h('div', { class: 'ca-grid' },
        h('section', { class: 'ca-rank', 'aria-label': 'Rank' }, badge(k, 112), h('b', {}, rankName(k)), h('small', {}, now ? 'Current rank' : 'Final rank'),
          k.placed ? [h('div', { class: 'ca-prog', role: 'img', 'aria-label': toNext(k) }, h('i', { style: { width: `${k.need ? k.in : 100}%` } })), h('span', {}, toNext(k)), L.rank && h('span', {}, `Number ${num(L.rank)} on the leaderboard`)] : h('span', {}, now ? 'Play one ranked match to get your rank.' : 'No ranked match in this season.'),
          L.peak?.placed && h('div', { class: 'ca-peak' }, badge(L.peak, 46), h('span', {}, h('b', {}, rankName(L.peak)), h('small', {}, 'Peak rank')))),
        h('section', { class: 'ca-tiles', 'aria-label': 'Wins' }, tile('cup', num(L.wins ?? 0), 'Wins', n ? share(L.wins) : null), tile('bolt', num(L.streak), 'Best streak', 'wins in a row'), tile('star', num(L.best), 'Best score', 'in one match')),
        h('section', { class: 'ca-tiles', 'aria-label': 'Matches' }, tile('film', num(n), 'Matches played', n ? `${L.losses} lost${L.ties ? `, ${L.ties} tied` : ''}` : null), tile('chart', num(L.avg), 'Avg score', 'per match'), tile('aim', num(L.total), 'Total points', 'scored'))),
      h('section', { class: 'ca-past', 'aria-label': 'Your seasons' }, h('h3', {}, 'Your seasons'), h('div', {}, d.seasons.map(x => { const y = x.ladders[l]; return h('button', { type: 'button', 'aria-pressed': String(x.s === s), onclick: () => { s = x.s; draw(); main.querySelector('.ca-past [aria-pressed=true]').focus(); } }, badge(y.k, 48), h('span', {}, h('b', {}, seasonName(x.s)), h('span', {}, rankName(y.k)), h('small', {}, y.peak?.placed ? `Peak ${rankName(y.peak)}` : 'No peak yet'))); })), d.seasons.length < 2 && h('p', {}, 'This is the first season. Each one stays here with its final rank and peak.')),
      h('p', { class: 'ca-note' }, icon('watch', 24), now ? `The season ends on ${date(seasonStart(s + 1) - 1)}. Then everyone starts again in Bronze.` : `This season ended on ${date(seasonStart(s + 1) - 1)}.`));
    robot(Q.robot || d.robot);
  };
  const off = S.on('career', x => { d = x; if (!d.seasons.some(q => q.s === s)) s = d.seasons[0].s; const L = d.seasons[0].ladders, o = l === 'r1' ? 'r2' : 'r1'; if (!L[l].games && L[o].games) l = o; draw(); }), offAgain = S.on('welcome', () => S.send('career')); S.send('career');
  return { nodes: [h('nav', { class: 'ca-rail', 'aria-label': 'Career' }, side('cup', 'Your rank', () => {}, true), side('podium', 'Ranked leaderboard', () => go('board')), side('film', 'Your matches', () => go('log')), side('compass', 'How ranks work', () => rules(S))), main, stage, cap],
    off: () => { off?.(); offAgain?.(); app.showRobot(app.mySpec()); } };
}

/** How ranks work. at: the page that is open first */
export function rules(S, at = 'ranks') {
  const li = l => h('ul', {}, l.map(t => h('li', {}, t))), up = (a, b) => h('tr', {}, h('th', { scope: 'row' }, a), h('td', {}, b));
  const PAGES = {
    ranks: ['Ranks', () => [h('div', { class: 'ca-ladder' }, RANKS.map((n, i) => h('div', { class: S.self?.best === i ? 'me' : '', title: S.self?.best === i ? 'Your best rank' : null }, h('b', {}, n), (i < RANKS.length - 1 ? [3, 2, 1] : [0]).map(v => h('span', {}, h('span', { html: emblem(rankOf((i * DIVS + Math.max(0, v - 1)) * STEP), v ? 40 + v * 6 : 70) }), h('small', {}, v ? 'I'.repeat(v) : 'the top')))))),
      li(['Win matches to climb from Bronze I to Royal. Each rank has three divisions: I, II, then III.', '1v1 and 2v2 have a rank each.', 'Royal has no divisions. There your place on the leaderboard counts.'])]],
    progress: ['Progress', () => [li(['Every match moves your progress bar. At 100 % you go up a division, and the rest counts there. Below 0 % you drop to the division before.']),
      h('table', {}, h('tbody', {}, up('Win', '+20 %'), up('Loss', '\u221220 %'), up('Opponents above your rank', 'up to +12 %, win or lose'), up('Opponents below your rank', 'down to \u221212 %, win or lose'), up('You won by a clear score', 'up to +6 %'), up('You lost by a close score', 'up to +6 %'))),
      li(['After the match you see each of these numbers.', 'Rank protection: a loss in your first ranked match of the day costs nothing.', 'Once you reach Elite, you stay in Elite or higher until the season ends. Champion and Royal can be lost.', 'A RED CARD is a loss, whatever the score. In 2v2 your partner keeps the result. If all opponents are out by RED CARDS, you win.', 'Leaving a match costs 30 %, and Ranked closes for a minute, longer each time. If your connection breaks, you have 30 seconds to come back.', 'If everybody in the match loses the connection at the same time, nobody left: the match does not count.', 'If one side is far above the other, or the other is new, the expected result counts less, down to nothing: the winners gain less, the losers lose less. A surprise counts in full.', 'The same people again within a day: matches count fully while results go both ways. Once you have won 5 more than you lost, or lost 5 more than you won, a match counts a tenth until it is closer.'])]],
    season: ['Season reset', () => [li([`This season is ${seasonName(S.self.season)}. It ends on ${date(S.self.seasonEnds - 1)}.`, 'Then everyone starts again in Bronze. Your first match shows your new rank.', 'Your skill rating carries over. It is hidden and finds your opponents, so you meet drivers of your level from the start, and climb faster if your rank is below your skill.', 'Your final rank and your peak of every season stay on the Career page.'])]],
    match: ['Matchmaking', () => [li(['You meet drivers with a skill rating near yours. The longer you wait, the wider the search. After two minutes you can meet anybody.', 'Alone you can choose Either: you search 1v1 and 2v2 at once and play the first match that comes.', 'In 2v2 you can bring one friend, whatever your ranks are. The team is matched by its average.', 'Real players only. If nobody is there, the game says so.', 'The same for everybody: official HIVE balance, fouls on, a full match, no pause. Auto-aim and the other helpers are allowed.'])]],
  };
  const page = h('div', { class: 'ca-page' }), nav = h('nav', { 'aria-label': 'How ranks work' }, Object.entries(PAGES).map(([id, [n]]) => h('button', { type: 'button', 'data-p': id, onclick: () => open(id) }, n)));
  const open = id => { for (const b of nav.children) b.setAttribute('aria-current', b.dataset.p === id ? 'page' : 'false'); page.replaceChildren(h('h3', {}, PAGES[id][0]), ...PAGES[id][1]()); }; open(at);
  return sheet('How ranks work', h('div', { class: 'ca-how' }, nav, page));
}
