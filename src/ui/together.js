// "Play together": the one way in for playing with other people. Two halves: on this device (ui/couch/), and online (ui/online/friends.js).
// A half is a module with: name, line (what it is, in one sentence), ready() (false = greyed out, with why() as the reason), open(app). status() is optional: a short text on the right.
import { h, btn, icon } from './dom.js';
import { show, page } from './modes/common.js';
import * as here from './couch/index.js';
import * as online from './online/friends.js';
import { PUBLIC_MULTIPLAYER } from '../net/where.js';

export const HALVES = PUBLIC_MULTIPLAYER ? [here] : [here, online]; // on the public server the lobby is where people meet online
/** The page with both halves. note: one line at the top, for example why a connection ended. */
export function open(app, { note = '' } = {}) {
  const card = m => { const on = m.ready?.() !== false; return h('button', { type: 'button', class: 'tgcard', 'data-id': m.id, disabled: !on, onclick: () => m.open(app) }, h('span', { class: 'hx' }, icon(m.ic, 40)), h('b', {}, m.name), h('span', { class: 'tx' }, on ? m.line : m.why?.() || m.line), m.status?.() ? h('em', {}, m.status()) : null); };
  return show(app, page('Play together', () => app.go('menu'), h('div', { class: 'body tgpick scroll' }, note && h('p', { class: 'note', role: 'status' }, note), h('div', { class: 'tgcards' }, HALVES.map(card))), null, 'tg'));
}
