import { h, icon } from '../dom.js';
import { badge, rankName } from './kit.js';

const TABS = [['play', 'Play', 'play'], ['robots', 'Robots', 'wrench'], ['rank', 'Career', 'cup'], ['you', 'Extras', 'star']];

export function lobbyHeader(S, tab, to) {
  if (tab === 'board' || tab === 'log') tab = 'rank'; // the leaderboard and your matches belong to Career
  const count = h('i', { hidden: true }), on = h('b'), people = h('span', { class: 'lb-on', hidden: true }, icon('person', 16), on);
  const menu = h('button', { type: 'button', class: 'lb-menu', 'aria-label': 'Friends and settings', onclick: () => to('friends') }, icon('menu', 26), count, people);
  const account = h('button', { type: 'button', class: 'lb-me', onclick: () => to('me'), 'aria-current': tab === 'me' ? 'page' : null });
  const nav = h('nav', { class: 'lb-nav', 'aria-label': 'Main' }, TABS.map(([id, label, picture]) =>
    h('button', { type: 'button', 'aria-current': id === tab ? 'page' : null, onclick: () => to(id === 'play' ? 'home' : id) }, icon(picture, 20), h('span', {}, label))));
  const header = h('header', { class: 'lb-top' }, menu, h('span', { class: 'lb-mark' }, 'Scrimyard'), nav, account);
  let previous = '';
  header.refresh = () => {
    const n = S.friends?.inn.length || 0;
    count.hidden = !n;
    count.textContent = n;
    const F = S.self && !S.closed && S.friends;
    people.hidden = !F; on.textContent = F ? F.list.filter(f => f.st !== 'off').length : '';
    menu.setAttribute('aria-label', 'Friends and settings' + (n ? `, ${n} new request${n > 1 ? 's' : ''}` : ''));
    const driver = S.self, k = driver?.ladders?.[S.lobby?.format === '2v2' ? 'r2' : 'r1']?.k;
    const rank = k && `${S.lobby?.format === '2v2' ? '2v2' : '1v1'} ${rankName(k)}`;
    const state = JSON.stringify([driver?.name, rank, k]);
    if (state === previous) return;
    previous = state;
    account.setAttribute('aria-label', driver ? `${driver.name}, your account` : 'Log in');
    account.replaceChildren(k ? badge(k, 34) : icon('person', 20), h('span', {}, h('b', {}, driver?.name || 'Log in'), rank && h('small', {}, rank)));
  };
  header.refresh();
  return header;
}
