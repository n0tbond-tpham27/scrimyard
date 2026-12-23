// Online play. Picks the transport: a Scrimyard server when it served this page, browsers among themselves where that is switched on (net/p2p/services.js), otherwise rooms of the site that hosts the page, if it has any. See docs/MULTIPLAYER.md and docs/SERVER.md.
import { h, btn } from './dom.js';
import { isOnlineAvailable, DECLARATION, cleanCode } from '../net/room.js';
import { ServerSession, serverBuild, wasPlaying } from '../net/wsSession.js';
import { friendsOn } from '../net/p2p/services.js';
import { wasIn } from '../net/p2p/session.js';
import { cleanRoomCode, CODE_LENGTH } from '../net/p2p/code.js';
import { lobbyScreen } from './online/lobby.js';
import { awake } from './online/awake.js';
import { styles, profile, robots, top } from './online/common.js';
import { doorScreen } from './online/door.js';
import { roomScreen } from './online/room.js';
import { hubScreen } from './online/hub.js';
export { isOnlineAvailable, DECLARATION };

let session = null, beat = null, mounted = null, lastWhy = '';
const p2p = () => !serverBuild() && friendsOn();
export const currentSession = () => session;
export async function leaveOnline() { const s = session; session = null; clearInterval(beat); beat = null; await s?.close(); }
const keep = s => { session = s; clearInterval(beat); beat = setInterval(() => s.tick(), 100); return s; };

/** Menu module hook ({load: () => import('./online.js')}): puts the online screen up, or the current room when there is one. A started match goes to app.play({online: game}). */
export function open(app, { join = null, note = '', friend = '', back = null } = {}) { mounted?.unmount(); app.leave(); app.screen = 'mode'; app.input.active = false; const el = h('main', { class: 'screen opaque' }); app.mount(el); mounted = mountOnline(el, { app, join, note, friend, back, onStart: game => app.play({ online: game }) }); }
/** Call once after the menu is up: opens online play by itself for a ?join=ABCD link, or when this page was reloaded in the middle of a match on a server. */
export function boot(app) { if (p2p()) return bootFriends(app); const url = new URL(location.href), code = cleanCode(url.searchParams.get('join')); if (!serverBuild()) return false; if (code.length === 4) { url.searchParams.delete('join'); history.replaceState(null, '', url); } if (code.length !== 4 && !wasPlaying()) return false; open(app, { join: code.length === 4 ? code : null }); return true; }

/** A link #join=CODE or #friend=..., or this page was reloaded while it was in a room. */
function bootFriends(app) {
  const take = () => { const m = /[#&](join|friend)=([\w-]+)/.exec(location.hash); if (!m) return null; const rest = location.hash.replace(m[0], '').replace(/^&/, '#'); history.replaceState(null, '', location.pathname + location.search + (rest === '#' ? '' : rest)); return m[1] === 'friend' ? { friend: m[2] } : cleanRoomCode(m[2]).length === CODE_LENGTH ? { join: cleanRoomCode(m[2]) } : { note: 'That link is not complete. Ask for it again, or type the code.' }; };
  const l = take(); if (session && !session.closed) { if (l) leaveOnline().then(() => open(app, l)); return !!l; } const back = wasIn(); if (!l && !back) return false; open(app, l && !(back && l.join === back.code) ? l : { back }); return true;
}
/** One session between browsers: what has to go on whatever screen is up. */
function friends(app, S) {
  awake(app, S); S.on('closed', why => { lastWhy = why || ''; if (session === S) { session = null; clearInterval(beat); } });
  S.on('start', g => { if (g.host) g.again = () => { if (S.h?.st !== 'lobby') return; const why = S.startMatch(); if (why) app.notice(why); }; let n = 0; const t = setInterval(() => { if (g.shown || S.closed || S.game !== g || ++n > 200) return clearInterval(t); if (!app.busy && app.screen !== 'mode') open(app); }, 150); }); // the next match starts while some still look at the results: take them along
}

/** Fills `root` with the online screens. onStart(game) fires when a match starts. Returns {unmount}. */
export function mountOnline(root, { app, onStart, join = null, note = '', friend = '', back = null }) {
  styles(); root.classList.add('online'); let dead = false, down = null, watch = []; const show = f => { down?.(); down = f(); }, clear = () => { watch.forEach(f => f()); watch = []; down?.(); down = null; };
  const plain = (text, ...more) => { clear(); root.replaceChildren(top('Play online', () => app.go('menu')), h('div', { class: 'on-plain' }, h('p', { role: 'status' }, text), ...more)); };
  if (p2p()) {
    let armed = 0; const door = o => show(() => lobbyScreen(root, { app, enter: s => { friends(app, keep(s)); room(); }, ...o })), room = () => { const S = session; watch.push(S.on('closed', why => { if (why && !dead) door({ message: why }); })); show(() => roomScreen(root, S, { app, onStart, quit: async () => { if (S.isHost && S.players.length > 1 && Date.now() - armed > 5000) { armed = Date.now(); return app.notice('This closes the room for everybody. Press Back again to do it.'); } await leaveOnline(); if (!dead) door(); } })); };
    const why = lastWhy; lastWhy = ''; session && !session.closed ? room() : door({ join: join || '', friend, back, message: note || why });
  } else if (!serverBuild()) { // no server
    const door = message => show(() => doorScreen(root, { app, message, enter: s => { keep(s); room(); } })), room = () => { const S = session; watch.push(S.on('closed', why => { if (session === S) { session = null; clearInterval(beat); } if (why && !dead) door(why); })); show(() => roomScreen(root, S, { app, onStart, quit: async () => { await leaveOnline(); if (!dead) door(); } })); }; session && !session.closed ? room() : door();
  } else {
    let shown = ''; const once = () => { const t = note; note = ''; return t; }, S = session && !session.closed ? session : keep(new ServerSession({ url: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`, build: serverBuild(), robots, profile: profile(app) }));
    const pick = () => { if (dead || S.closed || !S.self) return; const R = S.room, ranked = R?.kind === 'ranked', want = R && !ranked ? 'room' + R.code : 'hub'; if (ranked && R.st !== 'match' && S.game?.shown) S.leaveRoom(); if (want === shown) return; shown = want; show(() => want === 'hub' ? hubScreen(root, S, { app, onStart, note: once() }) : roomScreen(root, S, { app, onStart, quit: () => { S.leaveRoom(); } })); };
    const lost = why => { if (dead) return; if (session === S) { session = null; clearInterval(beat); } plain(why || 'You left the server.', /updated|Reload/i.test(why || '') ? btn('Reload the page', () => location.reload(), { cls: 'go' }) : btn('Connect again', () => open(app), { cls: 'go' })); };
    // A ranked match that never began has no result to show, and the search may already be running again: back to the hub, as soon as a page still loading its field can go.
    const voided = d => { if (d.aborted !== 'no-show' || !S.game || S.game.role !== 'driver') return; const g = S.game, text = g.sim ? 'A driver did not show up, so the match does not count.' : 'Your field took too long to load, so the match was called off.', t = setInterval(() => { if (app.busy) return; clearInterval(t); if (session !== S || S.game && S.game !== g || app.session && app.session.online !== g) return; if (S.game) S.leaveGame(); open(app, { note: text }); }, 200); };
    watch.push(S.on('end', voided), S.on('change', pick), S.on('closed', lost)); if (S.self) pick(); else { plain(`Connecting to ${location.host}`); watch.push(S.on('end', voided), S.on('change', pick), S.on('closed', lost)); S.connect().then(() => { if (join) S.join(join); }).catch(() => {}); }
  }
  return { unmount() { dead = true; clear(); } };
}
