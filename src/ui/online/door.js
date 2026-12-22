// Rooms for people invited to the claude.ai page: name, code, open rooms, and how to get the rest.
import { h, btn, toggle } from '../dom.js';
import { getRoom, UNAVAILABLE, cleanCode } from '../../net/room.js';
import { OnlineSession, publicRooms } from '../../net/session.js';
import { mem, remember, nick, robots, profile, top } from './common.js';
import { NAME } from '../brand.js';

export const needServer = () => h('section', { class: 'on-need' }, h('h3', {}, `Ranked and LAN need the ${NAME} server`), h('ol', {}, h('li', {}, `On one laptop, download the ${NAME} server folder and run npm install, then npm start.`), h('li', {}, 'On the same Wi-Fi, open the address it prints, or scan its QR code.')), h('p', { class: 'hint' }, 'This page cannot reach other computers by itself, so those modes only appear there.'));
/** ctx: {app, enter(session)}; returns a function that takes the screen down */
export function doorScreen(root, { app, enter, message = '' }) {
  let dead = false, lobby = null; const off = [], back = () => app.go('menu'); root.replaceChildren(top('Play online', back), h('div', { class: 'on-plain' }, h('p', { role: 'status' }, 'Connecting to online play')));
  const draw = (message = '') => {
    off.splice(0).forEach(f => f()); const err = h('p', { class: 'on-err', role: 'alert' }, message), name = h('input', { type: 'text', value: nick(), maxlength: '16', autocomplete: 'off', oninput: () => remember({ nick: name.value.trim() }) }), env = () => ({ room: lobby, lobby, robots, now: () => performance.now(), profile: profile(app) });
    const code = h('input', { type: 'text', class: 'on-code', maxlength: '4', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'ABCD', 'aria-label': 'Room code', oninput: () => { code.value = cleanCode(code.value); }, onkeydown: e => { if (e.key === 'Enter') join(code.value); } });
    const busy = async (text, f) => { err.textContent = text; root.querySelectorAll('button').forEach(b => { b.disabled = true; }); try { const s = await f(); if (dead) return s.close(); enter(s); } catch (e) { if (!dead) draw(e.message); } }, join = c => busy('Looking for the room', () => OnlineSession.join(env(), c)), list = h('div', { class: 'on-list' });
    const drawList = () => { const r = publicRooms(lobby); list.replaceChildren(...(r.length ? r.map(x => h('button', { type: 'button', class: 'on-room', onclick: () => join(x.code) }, h('b', {}, x.code), h('span', {}, `${x.nick}’s room`), h('small', {}, `${x.drivers} of 4 driving${x.playing ? ', match running' : ''}`))) : [h('p', { class: 'hint' }, 'No listed rooms right now. Create one and share its code.')])); };
    root.replaceChildren(top('Play online', back), h('div', { class: 'on-door scroll' },
      h('section', { class: 'grp' }, h('label', { class: 'field' }, h('span', { class: 'lab' }, 'Your name in the room'), name), h('h3', {}, 'Join with a code'), h('div', { class: 'on-row' }, code, btn('Join', () => join(code.value), { cls: 'go' })), err, h('h3', {}, 'Start your own'), h('div', { class: 'on-row' }, btn('Create a room', () => busy('Opening a room', () => OnlineSession.create(env(), { pub: !!mem.pub })), { cls: 'big' })), toggle('Show it in the list', !!mem.pub, v => remember({ pub: v }), 'Otherwise people need the code')),
      h('section', { class: 'grp' }, h('h3', {}, 'Open rooms'), list, h('p', { class: 'hint' }, 'You only see people who have this page open right now. The host’s computer runs the match, so the host should have the fastest one and keep this tab in front.'), needServer()))); off.push(lobby.onPeers(drawList, () => {})); drawList();
  };
  getRoom().then(r => { if (dead) return; lobby = r; if (r) draw(message); else root.replaceChildren(top('Play online', back), h('div', { class: 'on-plain scroll' }, h('p', {}, UNAVAILABLE), btn('Play against the AI', () => app.go('setup', 'match'), { cls: 'go', ic: 'play' }), needServer())); });
  return () => { dead = true; off.forEach(f => f()); };
}
