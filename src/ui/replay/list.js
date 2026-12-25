// You, Replays: the films on this device, newest first. Marked ones stay, the others make room for new matches.
import { h, btn, icon } from '../dom.js';
import { show, page, sheet, robotName, colour } from '../modes/common.js';
import { styles as progressStyles } from '../progress/kit.js';
import * as Store from '../../replay/store.js';
import { watch, stored, styles } from './index.js';
import { openText } from './share.js';
import { locale } from '../lang.js';

const day = t => new Date(t).toLocaleDateString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), room = b => b < 1e6 ? `${Math.ceil(b / 1000)} kB` : `${(b / 1e6).toFixed(1)} MB`, result = l => l.me < 0 ? 'Watched' : l.you > l.opp ? 'Won' : l.you < l.opp ? 'Lost' : 'Tied';
export async function open(app) {
  await Promise.all([styles(), progressStyles()]); const L = await Store.list(), body = h('div', { class: 'pane scroll' }), again = () => {};
  const draw = l => body.replaceChildren(l.length ? h('ul', { class: 'rplist' }, l.map(row)) : h('div', { class: 'blank' }, h('p', {}, 'Every match you finish is kept here, so you can watch it again in 3D.'), btn('Play a match', () => app.go('setup', 'match'), { cls: 'go', ic: 'play' })), l.length ? h('p', { class: 'hint' }, `The last ${Store.KEEP} matches stay on this device, and up to ${Store.STARS} that you mark with a star. ${room(l.reduce((n, x) => n + x.size, 0))} now.`): '');
  function row(l) {
    const mine = l.me >= 0 ? l.robots[l.me] : null, foes = l.robots.filter(r => mine && r.a !== mine.a), star = h('button', { type: 'button', class: 'sm', 'aria-pressed': String(!!l.star), 'aria-label': 'Keep this replay', title: 'Keep this replay', onclick: async () => { const on = !l.star; if (!await Store.star(l.id, on)) return app.notice(on ? `${Store.STARS} replays are marked already, or this browser does not let the page save.` : 'That did not work.'); l.star = on; star.setAttribute('aria-pressed', on); star.replaceChildren(icon(on ? 'starOn' : 'star', 24)); } }, icon(l.star ? 'starOn' : 'star', 24));
    return h('li', {}, h('button', { type: 'button', class: 'go', onclick: async () => watch(app, await stored(l.id), { back: again }) }, h('span', { class: 'no' }, result(l)), h('span', {}, h('b', {}, mine ? robotName(mine.id) : l.robots.map(r => robotName(r.id)).join(', ')), h('small', {}, [mine && foes.length && `against ${foes.map(r => robotName(r.id)).join(' and ')}`, l.kind === 'ranked' ? 'Climb' /* its name since 23 December 2026; old films say 'ranked' inside, too */ : l.kind, day(l.at)].filter(Boolean).join(', '))), h('span', { class: 'n' }, mine ? `${l.you}-${l.opp}` : `${l.red}-${l.blue}`)), star,
      h('button', { type: 'button', class: 'sm', 'aria-label': 'Delete this replay', title: 'Delete this replay', onclick: () => { const d = sheet('Delete this replay?', [h('p', {}, `${result(l)} ${l.you}-${l.opp}, ${day(l.at)}. The result stays in your records.`)], [btn('Delete it', async () => { await Store.remove(l.id); d(); draw(await Store.list()); }, { cls: 'flat' }), btn('Keep it', () => d(), { cls: 'go' })]); } }, icon('bin', 22)));
  }
  draw(L); return show(app, page('Replays', () => app.go('menu'), h('div', { class: 'body narrow broad' }, body), btn('Open a friend’s replay', () => openText(app, again), { cls: 'flat', ic: 'link' }), 'replays'));
}
export { colour };
