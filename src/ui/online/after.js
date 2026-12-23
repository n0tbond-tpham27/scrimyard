// After a match that the server found: score, what it did to your points and why, a rank gained or lost, the others, a rematch. Also the question before leaving.
import { h, btn, sheet as big, robotName } from '../modes/common.js';
import { redCard, RED_TEXT } from '../stats.js';
import { breakNote } from '../progress/results.js';
import { news } from '../progress/kit.js';
import { why, rankName, REWARDS } from '../../ranked/points.js';
import { emblem, driver, gifts, plus, rankCard } from './kit.js';
import { reducedMotion } from '../store.js';

const HEAD = { placed: k => `You are ${rankName(k)}`, rank: k => `New rank: ${rankName(k)}`, up: k => `Up to ${rankName(k)}`, down: k => `Down to ${rankName(k)}`, saved: () => 'Your shield held' };
/** A bar that runs from the old points to the new ones, over the edge when the division changed. */
function run(c) {
  const a = c.before, b = c.after, bar = h('i', { style: { width: `${a.placed ? a.need ? a.in : 100 : 0}%` } }), n = h('strong', {}, String(a.placed ? a.in : 0)), em = h('span', { class: 'ro-em', html: emblem(a.placed ? a : b, 104) }), el = h('div', { class: 'ro-rank ro-move' }, em, h('div', {}, h('b', { class: 'ro-name' }, a.placed ? rankName(a) : rankName(b)), h('span', {}, n, b.need ? ' of 100 points' : ' points above the start of Royal'), h('div', { class: 'ro-bar' }, bar)));
  const end = () => { em.innerHTML = emblem(b, 104); el.querySelector('.ro-name').textContent = rankName(b); n.textContent = b.in; bar.style.width = `${b.need ? b.in : 100}%`; if (['rank', 'up', 'placed'].includes(c.moment)) em.classList.add('pop'); };
  if (reducedMotion() || !a.placed) { end(); return el; } const up = b.pts >= a.pts, jump = a.i !== b.i || a.div !== b.div; setTimeout(() => { if (!jump) return end(); bar.style.width = up ? '100%' : '0%'; setTimeout(() => { bar.style.transition = 'none'; bar.style.width = up ? '0%' : '100%'; void bar.offsetWidth; bar.style.transition = ''; end(); }, 650); }, 500); return el;
}
/** The screen after the match. p = the session on the field */
export function after(app, S, g, p, { back }) {
  const s = p.sim.match.score, own = p.me.alliance, off = [], ranked = g.kind === 'ranked', card = redCard(p.sim, p.me), side = a => h('div', { class: a }, h('b', {}, String(s[a].total)), h('span', {}, a === 'red' ? 'Red' : 'Blue', own === a && ' (you)')), title = h('strong', {}), mid = h('div', { class: 'pgmid scroll' }), foot = h('div', { class: 'pgnext' }), note = breakNote(), earned = p.progress?.out;
  const detail = app.screens.results(app, p.sim, p.stats, p.me), leave = () => { off.splice(0).forEach(f => f()); }, again = () => { const seats = S.room?.seats || []; return seats.length ? g.format === '1v1' ? ranked ? ['ranked1'] : ['casual1'] : ranked ? ['ranked2'] : ['casual2'] : ranked ? [g.format === '1v1' ? 'ranked1' : 'ranked2'] : [g.format === '1v1' ? 'casual1' : 'casual2']; };
  const next = () => { leave(); S.leaveRoom(); back(); S.find(again()); }, home = () => { leave(); S.leaveRoom(); back(); };
  const root = h('main', { class: 'screen results dark pgwrap rk-after ro-after' }, h('div', { class: 'pgres' }, h('div', { class: 'pgscore' }, side('red'), title, side('blue')), mid, foot)); let shown = null, granted = [];
  const others = () => h('div', { class: 'ro-others' }, g.cfg.filter(c => c.p && c.p !== S.me).map(c => { const f = g.who.find(x => x.p === c.p), on = S.room?.people?.find(x => x.p === c.p); return h('span', { class: c.seat < 2 ? 'red' : 'blue' }, driver(S, c.p, c.nick), h('small', {}, [robotName(c.robot), f?.team && `FTC ${f.team}`, on?.vote && 'wants a rematch', !on && 'has left'].filter(Boolean).join(', '))); }));
  const draw = () => {
    const o = S.outcome?.id === g.id ? S.outcome : null, c = o?.change, dead = o?.aborted || p.aborted; title.textContent = dead ? 'Does not count' : o ? o.winner === 'tie' ? 'Tie' : o.winner === own ? 'You win' : 'You lose' : '\u2026';
    const key = JSON.stringify([!!o, S.room?.voteEnds != null, S.room?.people?.map(x => [x.p, x.vote]), granted]); if (key === shown) return; const first = !shown?.startsWith('[true'); shown = key;
    if (first && o) { const parts = []; if (dead) parts.push(h('p', { class: 'lead' }, { 'no-show': 'A driver did not show up, so nobody wins or loses points.', server: 'The server had a problem and stopped this match. Nobody loses points.' }[dead] || 'The match stopped early.')); else if (c) { const m = c.moment; parts.push(h('div', { class: 'ro-big' }, m ? h('h2', { class: m === 'down' ? 'low' : '' }, HEAD[m](c.after)) : null, c.before.placed ? h('p', { class: 'ro-by' + (c.by < 0 ? ' low' : '') }, `${plus(c.by)} points`) : null), c.after.placed ? run(c) : rankCard(S.self?.ladders?.[g.format === '1v1' ? 'r1' : 'r2'] || { k: c.after, games: 1, wins: 0, losses: 0 }), h('ul', { class: 'rk-why' }, card && h('li', {}, RED_TEXT), o.forfeit && o.forfeit !== own && h('li', {}, 'The others left, so the match is yours.'), why(c).map(t => h('li', {}, t)))); if (m === 'rank' || m === 'placed' || m === 'up') try { app.audio.sfx.tip(true); } catch {} }
      else parts.push(h('p', { class: 'lead' }, 'Quick play, no points.')); mid.replaceChildren(...parts, h('div', { class: 'ro-slot' }), ...[earned && news(earned, 2), note].filter(Boolean)); app.analysisCard?.(p, root); gifts(S.self?.best).then(l => { granted = l; if (l.length) mid.append(h('p', { class: 'rk-new' }, `Yours in the workshop now: ${l.join(', ')}`)); }); }
    else if (first) mid.replaceChildren(h('p', { class: 'lead', role: 'status' }, 'Waiting for the server’s result.'));
    mid.querySelector('.ro-slot')?.replaceChildren(others()); const R = S.room, me = R?.people?.find(x => x.p === S.me), can = R?.voteEnds != null; foot.replaceChildren(h('div', { class: 'pgbar' }, h('div', { class: 'pgmain' }, btn('Next match', next, { cls: 'go big', ic: 'play' })), h('div', { class: 'pgside' }, can && btn(me?.vote ? 'Waiting for the others' : 'Rematch', () => S.vote(!me?.vote), { cls: me?.vote ? '' : 'alt' }), btn('Full score', () => { root.replaceWith(detail); app.el = detail; }, { cls: 'flat' }), btn(ranked ? 'Ranked' : 'Back', home, { cls: 'flat' }))));
  };
  detail.querySelector('.bar')?.replaceChildren(btn('Back', () => { detail.replaceWith(root); app.el = root; }, { cls: 'flat', ic: 'back' }), btn('Next match', next, { cls: 'go', ic: 'play' })); root.padBack = home; draw(); off.push(S.on('change', draw), S.on('end', draw), S.on('closed', leave), S.on('start', leave)); return root;
}
/** Leaving costs the match, and that is said before. */
export function askLeave(app, S, g, back) {
  if (g.sim?.match.result || S.game !== g || g.kind !== 'ranked') { S.leaveRoom(); return back(); } const L = S.self?.ladders?.[g.format === '1v1' ? 'r1' : 'r2'];
  const done = big('Leave the match?', [h('p', { class: 'lead' }, L?.k.placed ? 'You lose this match and ten points on top.' : 'It counts as a lost placement match.'), h('p', {}, g.format === '2v2' ? 'Your partner plays on with an AI driver on your robot. Ranked is closed for you for a minute, and longer if it happens again.' : 'The others win. Ranked is closed for you for a minute, and longer if it happens again.')], [btn('Leave and lose', () => { done(); S.leaveRoom(); back('You left the match, so it counts as a loss.'); }, { cls: 'flat' }), btn('Keep driving', () => { done(); app.resume(); }, { cls: 'go', ic: 'play' })]);
}
export { REWARDS };
