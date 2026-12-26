// Draft screens: ban vote, then four unique picks, then the match.
import { h, btn, segmented, show, page, launch, seats, resultsWith, autoSelect, robotPic, robotName, getSpec, allSpecs, mySpec, prefs, LEVEL, LEVELS } from './common.js';
import * as D from '../../modes/draft.js';
import * as Rec from '../../modes/records.js';
import { withVariant } from '../../render/assets.js';

const S = { you: 0, level: 'regional', ban: true }; let timer = 0, chosen = null;
export const open = app => setup(app);
function setup(app) {
  clearTimeout(timer); const start = () => { chosen = null; board(app, D.createDraft({ seed: Math.random() * 2 ** 31 | 0, robots: allSpecs().map(s => s.id), you: S.you, level: S.level, ban: S.ban })); };
  return show(app, page('Draft a match', () => app.go('menu'), h('div', { class: 'body narrow scroll' }, h('p', { class: 'lead' }, allSpecs().length < 4 ? 'Four drivers choose from one pool. When every robot is taken, all of them can be picked again.' : 'Four drivers choose from one pool. No robot is used twice, so an early pick matters.'),
    segmented('Your seat, in pick order', D.SEATS.map((s, i) => [i, D.seatName(i), s[0]]), S.you, v => { S.you = +v; }), segmented('Skill of the other drivers', LEVELS, S.level, v => { S.level = v; }),
    D.canBan(allSpecs()) && segmented('Bans', [['yes', 'Vote two robots out'], ['no', 'No bans']], S.ban ? 'yes' : 'no', v => { S.ban = v === 'yes'; }), autoSelect(app)), btn('Start draft', start, { cls: 'go big' }), 'evnew'));
}
function board(app, d) {
  clearTimeout(timer); const banning = d.stage === 'ban', over = d.stage === 'done', mine = banning || D.turn(d) === d.you, can = banning ? d.robots : over ? [] : D.free(d); if (mine && !can.includes(chosen)) chosen = banning ? can.find(id => id !== prefs.robot) : can.includes(prefs.robot) ? prefs.robot : can[0];
  const act = () => { if (banning) D.vote(d, chosen); else D.pick(d, chosen); board(app, d); };
  const main = over ? btn('Start match', () => play(app, d), { cls: 'go big', ic: 'play' }) : mine ? btn('', act, { cls: 'go big' }) : btn(`${D.seatName(D.turn(d))} is choosing`, () => {}, { cls: 'big', disabled: true });
  const name = () => { if (mine && !over) main.lastChild.textContent = `${banning ? 'Vote out' : 'Pick'} ${robotName(chosen)}`; };
  const by = id => { const l = d.picks.flatMap((x, i) => x === id ? [i] : []); return l.length ? l : d.banned.includes(id) ? 'Banned' : null; }; // a robot can be taken twice when there are fewer than four
  const wall = h('div', { class: 'wall scroll', role: 'group', 'aria-label': 'Robots' }, d.robots.map(id => { const gone = by(id), out = !can.includes(id), v = d.votes.filter(x => x === id).length, b = h('button', { type: 'button', class: 'bot' + (out ? ' gone' : ''), 'data-id': id, disabled: out || !mine || over, 'aria-pressed': String(mine && !over && id === chosen), onclick: () => { chosen = id; for (const x of wall.children) x.setAttribute('aria-pressed', x.dataset.id === id); name(); } }, robotPic(id), h('b', {}, robotName(id)), gone === 'Banned' ? h('small', { class: 'by ban' }, gone) : gone && gone.map(i => h('small', { class: 'by ' + D.SEATS[i][0] }, D.seatName(i))), d.votes.length && v ? h('small', {}, `${v} ${v === 1 ? 'vote' : 'votes'}`) : null); return b; }));
  const strip = h('ol', { class: 'seats' }, D.SEATS.map((s, i) => h('li', { class: `${s[0]}${i === D.turn(d) ? ' turn' : ''}` }, h('small', {}, D.seatName(i) + (i === d.you ? ', you' : '')), h('b', {}, d.picks[i] ? robotName(d.picks[i]) : i === D.turn(d) ? 'Choosing' : 'Waiting'))));
  const hint = banning ? 'Everyone votes at once. The two robots with the most votes are out.' : over ? 'All four robots are set.' : mine ? 'Your pick.' : 'The other drivers know which robots score.';
  name(); const p = show(app, page(banning ? 'Vote one robot out' : over ? 'Ready' : 'Pick your robot', () => setup(app), h('div', { class: 'body draft' }, strip, h('p', { class: 'hint' }, hint), wall), main, 'dft')); wall.scrollTop = board.top || 0; wall.addEventListener('scroll', () => { board.top = wall.scrollTop; });
  if (!over && !mine) timer = setTimeout(() => { if (app.screen === 'mode' && document.querySelector('.mode.dft')) { D.botPick(d); board(app, d); } }, 1100); return p;
}
function play(app, d) {
  const list = d.picks.map((id, i) => ({ spec: i === d.you ? withVariant(getSpec(id), prefs.variant[id]) : getSpec(id), alliance: D.SEATS[i][0], slot: D.SEATS[i][1], bot: i === d.you ? null : { level: d.level, style: 'offense' } }));
  launch(app, { mode: 'match', robots: seats(list), seed: Math.random() * 1e9 | 0, title: 'Draft match', onLeave: () => setup(app), onEnd: s => { Rec.addMatch(Rec.entryFrom(s.sim, s.me, { kind: 'draft', label: 'Draft', stats: s.stats })); return resultsWith(app, s, [btn('Menu', () => app.go('menu'), { cls: 'flat' }), btn('New draft', () => setup(app), { cls: 'go' })]); } });
}
