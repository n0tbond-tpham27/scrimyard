// You, Your driving: how you drive over your last matches. Works out the matches that are still missing from their films, then reads the kept numbers.
import { show, page, styles as modeStyles } from '../modes/common.js';
import { h, btn, icon, more, f1, big, points, drill, styles, report, keep, bars, SHOW, NOCOST, robotName, slowed } from './part.js';
import { heat } from './map.js';
import { spark } from '../analysis/charts.js';
import { lines, has } from '../../driving/keep.js';
import { over, words, FEW, TREND } from '../../driving/long.js';
import * as Films from '../../replay/store.js';

/** Films of your own matches that have no line yet, oldest first. */
const missing = async () => (await Films.list()).filter(l => l.me >= 0 && !has(l.id) && !skip.has(l.id)).reverse(); const skip = new Set();
/** Works out up to `most` of them. tell(i, n) before each. */
export async function catchUp(app, { most = 60, tell, alive = () => true } = {}) {
  const L = (await missing()).slice(0, most), { stored } = await import('../replay/index.js'); for (let i = 0; i < L.length && alive(); i++) { tell?.(i, L.length); try { const f = await stored(L[i].id), r = f && await report(app, f, alive); if (r) keep(f, r); } catch (e) { console.warn('driving', e); } if (alive()) skip.add(L[i].id); } // not twice when it was too short or damaged
}
/** After a match: only when films are about to be deleted that nobody has read yet. */
export async function rescue(app) { const n = (await missing()).length; if (n >= Films.KEEP - 6) await catchUp(app, { most: 2, alive: () => app.screen !== 'play' }); }

export async function open(app) {
  await styles(); const body = h('div', { class: 'anbody drbody' }, h('p', { class: 'lead', role: 'status' }, 'Reading your last matches')), el = page('Your driving', () => app.go('menu'), body, null, 'an drpage'); let bot = null; await show(app, el);
  await catchUp(app, { tell: (i, n) => body.replaceChildren(h('p', { class: 'lead', role: 'status' }, `Reading your last matches: ${i + 1} of ${n}`)), alive: () => el.isConnected }); if (!el.isConnected) return el; const films = new Set((await Films.list().catch(() => [])).map(l => l.id));
  const all = lines(), bots = [...new Set(all.map(l => l.bot))].map(b => [b, all.filter(l => l.bot === b).length]).sort((a, b) => b[1] - a[1]); bot = bots[0]?.[0]; const draw = () => { body.replaceChildren(...view(app, all.filter(l => l.bot === bot), { bots, bot, films, pick: b => { bot = b; draw(); } })); body.scrollTop = 0; el.dataset.ready = '1'; }; draw(); return el;
}
function view(app, L, c) {
  const again = () => open(app); if (L.length < FEW) return [h('div', { class: 'blank' }, h('p', {}, L.length ? `${L.length === 1 ? 'One match is' : 'Two matches are'} not enough to speak of habits. ` : 'No match to look at yet. ', `Play ${FEW - L.length} more ${FEW - L.length === 1 ? 'match' : 'matches'} with ${c.bot ? robotName(c.bot) : 'one robot'}.`), btn('Play a match', () => app.go('setup', 'match'), { cls: 'go', ic: 'play' })), pickBot(c)].filter(Boolean);
  const o = over(L), W = words(o, robotName(c.bot)), t = o.top, others = o.back.filter(h => h !== t);
  const row = h0 => h('li', { class: 'anadv dradv' }, h0.pts >= 1 ? points(h0.pts, 'a match') : h('b', { class: 'pts one' }, icon('next', 30)), h('div', {}, h('h4', {}, big(h0.name)), h('p', {}, W.habit(h0)), h('p', { class: 'do' }, h0.do), h0.pts >= 1 ? null : h('p', { class: 'hint' }, NOCOST), look(h0)), drill(app, h0.drill, c.bot, again));
  const look = h0 => { const x = h0.see.find(x => c.films.has(x.id)); return x ? h('p', { class: 'drgo' }, h('button', { type: 'button', class: 'anwatch', 'aria-label': `Watch: ${h0.name}, in your newest match with it`, onclick: async () => { const { stored } = await import('../replay/index.js'), f = await stored(x.id); app.replays.watch(f, { t: Math.max(0, x.t - 2), follow: f?.head.me }); } }, icon('play', 20), 'Watch it')) : null; }; // the newest match that shows it and whose film is still here
  const shift = h0 => h('li', {}, h('span', {}, SHOW[h0.id]?.[0] || big(h0.name)), spark([...h0.v].reverse()), h('b', {}, SHOW[h0.id] ? SHOW[h0.id][1](h0.now) : f1(h0.now)), h('small', {}, `was ${SHOW[h0.id] ? SHOW[h0.id][1](h0.was) : f1(h0.was)}`));
  const grid = new Array(144).fill(0); for (const l of L) [...l.b.g].forEach((q, i) => { grid[i] += ((q.charCodeAt(0) - 65) / 4) ** 2 / L.length; });
  return [h('div', { class: 'drtop' }, pickBot(c), h('div', { class: 'drhead' }, h('h1', { class: 'anline' }, W.head), h('p', { class: 'lead' }, W.lead)), t ? h('ol', { class: 'drlist' }, row(t)) : null),
    h('section', { class: 'anpanel map drmap' }, h('h3', {}, 'Where you drive most'), h('div', { class: 'anmapbox' }, heat(app.fieldData, grid)), h('p', { class: 'hint' }, 'Your station is at the bottom.')),
    h('div', { class: 'drwide' }, others.length ? more(`What else comes back (${others.length})`, h('ol', { class: 'drlist' }, others.map(row))) : null,
      more('Better or worse', L.length < TREND ? h('p', {}, `From ${TREND} matches on this shows what changes. You have ${L.length}.`) : [o.better.length ? [h('h4', {}, 'Better'), h('ul', { class: 'antrend' }, o.better.map(shift))] : null, o.worse.length ? [h('h4', {}, 'Worse'), h('ul', { class: 'antrend' }, o.worse.map(shift))] : null, o.better.length + o.worse.length ? h('p', { class: 'hint' }, 'Only what would hardly happen by luck. Left: your oldest match.') : h('p', {}, 'No number changed so clearly that luck can be ruled out.')]),
      more('How easy you are to guess', W.lane || W.next ? [W.lane && h('p', {}, W.lane), W.next && h('p', {}, W.next), W.unused && h('p', {}, W.unused), h('p', { class: 'hint' }, 'If they are right more than half of the time, change your way now and then.')] : h('p', {}, 'Too few drives across the FIELD so far.')),
      more('You at your best', o.best ? [bars(o.best), h('p', {}, W.best), h('p', { class: 'hint' }, `Middle of ${o.best.n} matches. 100% is the shortest free way with full speed.`)] : h('p', {}, 'Too few longer drives so far.')),
      more('Under pressure', W.press.length ? h('ul', { class: 'drpress' }, W.press.map(p => h('li', { class: p.sure ? 'sure' : '' }, h('span', {}, p.text))), W.press.some(p => p.k === 'defended' && p.sure) ? h('li', { class: 'hint' }, slowed()) : null) : h('p', {}, 'Too few hard moments so far.')))];
}
function pickBot(c) { return c.bots.length > 1 ? h('p', { class: 'drbots' }, c.bots.map(([b, n]) => h('button', { type: 'button', 'aria-pressed': String(b === c.bot), onclick: () => c.pick(b) }, `${robotName(b)} (${n})`))) : null; }
export const status = () => null;
