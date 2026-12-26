// After a run for the leaderboard: the result, whether it is your best, where it would stand, and the way to send it.
import { h, btn, nth, day, robotName, prefs } from './kit.js';
import { BOARDS, TIPS, boardOf, show } from '../../board/rules.js';
import * as Book from '../../board/book.js'; import * as Net from '../../board/net.js'; import * as Store from '../../board/store.js';
import { breakNote } from '../progress/results.js';
import { ghostsButton } from '../progress/ghosts.js';
import { send } from './send.js'; import { share } from './card.js';

/** o = what run.js finish() returns; go = {again, home} */
export function after(app, p, o, go) {
  const { board, robot, round } = o.cfg, B = boardOf(board), detail = board === 'full' ? app.screens.results(app, p.sim, p.stats, p.me) : null, s = p.sim.match.score.red, r = o.result, l = Net.known(robot), list = l ? Book.listOf(l.d, round, board) : null, place = list && o.best ? Book.placeOf(list.filter(e => !Store.mine().has(e.r)), board, o.v) : 0;
  const big = o.v != null ? show(board, o.v) : board === 'race' ? `${s.tips} of ${TIPS} TIPS` : '0', word = o.why ? 'Does not count' : o.best ? o.before ? 'Your new best' : 'Your first run' : 'Not your best', gap = o.before && !o.best ? Math.abs(o.before.v - o.v) : 0;
  const lines = [o.why, r?.gave > 0 && o.v != null && (board === 'race' ? `Fouls cost you ${r.gave} seconds.` : `Fouls cost you ${r.gave} points.`), o.before && (o.best ? `Before: ${show(board, o.before.v)}.` : gap ? `Your best is ${show(board, o.before.v)}, ${board === 'race' ? show(board, gap) : `${gap} ${gap === 1 ? 'point' : 'points'}`} better.` : 'Exactly as good as your best.'), place > 0 && (list.length ? `On the leaderboard this would be ${nth(place)} of ${list.length + 1}.` : 'Nobody is on the leaderboard yet: you would be the first.'), !Store.kept() && 'This browser does not let the page save, so send or share the run before you close it.'].filter(Boolean);
  const sendB = o.best && btn('Send to the leaderboard', async () => { await o.code; const run = Store.best(robot, board, round); if (run) send(app, run); }, { cls: 'go big', ic: 'link' }), root = h('main', { class: 'screen results dark pgwrap bdafter' }, h('div', { class: 'pgres' }, h('div', { class: 'bdtop' }, h('small', {}, `${robotName(robot)}, ${B.name}`), h('b', {}, big), h('strong', {}, word)), h('div', { class: 'pgmid scroll' }, lines.map(t => h('p', { class: 'pgnudge' }, t)), breakNote()),
    h('div', { class: 'pgnext' }, h('div', { class: 'pgbar' }, h('div', { class: 'pgmain' }, sendB || btn('Again', go.again, { cls: 'go big', ic: 'reset' })), h('div', { class: 'pgside' }, sendB && btn('Again', go.again, { cls: 'alt', ic: 'reset' }), o.v != null && !o.why && btn('Share', () => share({ robot, board, v: o.v, at: o.at, best: o.best }), { cls: 'flat' }), detail && btn('Full score', () => { root.replaceWith(detail); app.el = detail; }, { cls: 'flat' }), btn('Leaderboard', go.home, { cls: 'flat' }))))));
  if (sendB) { sendB.hidden = true; const ag = btn('Again', go.again, { cls: 'go big', ic: 'reset' }), row = root.querySelector('.pgmain'), side = root.querySelector('.pgside .alt'); row.append(ag); side.hidden = true; Net.config().then(c => { if (c.open) { sendB.hidden = false; ag.remove(); side.hidden = false; } }); }
  app.analysisCard?.(p, root); if (board === 'race') root.querySelector('.anteaser:not(.rpteaser)')?.remove(); /* the analysis is about whole matches */ detail?.querySelector('.bar')?.replaceChildren(btn('Back', () => { detail.replaceWith(root); app.el = root; }, { cls: 'flat', ic: 'back' }), btn('Again', go.again, { cls: 'go', ic: 'reset' }));
  if (board === 'race') root.querySelector('.pgside')?.append(ghostsButton(app, { again: go.again }));
  root.padBack = go.home; queueMicrotask(() => { if (matchMedia('(hover:hover)').matches) root.querySelector('.go')?.focus({ preventScroll: true }); }); return root;
}
export { BOARDS, day, prefs };
