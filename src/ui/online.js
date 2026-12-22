// Online play. Picks the transport: a Scrimyard server when it served this page, otherwise rooms for people invited to the claude.ai page. See docs/MULTIPLAYER.md and docs/SERVER.md.
import { h, btn } from './dom.js';
import { isOnlineAvailable, DECLARATION, cleanCode } from '../net/room.js';
import { ServerSession, serverBuild, wasPlaying } from '../net/wsSession.js';
import { styles, profile, robots, top } from './online/common.js';
import { doorScreen } from './online/door.js';
import { roomScreen } from './online/room.js';
import { hubScreen } from './online/hub.js';
export { isOnlineAvailable, DECLARATION };

let session = null, beat = null, mounted = null;
export const currentSession = () => session;
export async function leaveOnline() { const s = session; session = null; clearInterval(beat); beat = null; await s?.close(); }
const keep = s => { session = s; clearInterval(beat); beat = setInterval(() => s.tick(), 100); return s; };

/** Menu module hook ({load: () => import('./online.js')}): puts the online screen up, or the current room when there is one. A started match goes to app.play({online: game}). */
export function open(app, { join = null, note = '' } = {}) { mounted?.unmount(); app.leave(); app.screen = 'mode'; app.input.active = false; const el = h('main', { class: 'screen opaque' }); app.mount(el); mounted = mountOnline(el, { app, join, note, onStart: game => app.play({ online: game }) }); }
/** Call once after the menu is up: opens online play by itself for a ?join=ABCD link, or when this page was reloaded in the middle of a match on a server. */
export function boot(app) { const url = new URL(location.href), code = cleanCode(url.searchParams.get('join')); if (!serverBuild()) return false; if (code.length === 4) { url.searchParams.delete('join'); history.replaceState(null, '', url); } if (code.length !== 4 && !wasPlaying()) return false; open(app, { join: code.length === 4 ? code : null }); return true; }

/** Fills `root` with the online screens. onStart(game) fires when a match starts. Returns {unmount}. */
export function mountOnline(root, { app, onStart, join = null, note = '' }) {
  styles(); root.classList.add('online'); let dead = false, down = null, watch = []; const show = f => { down?.(); down = f(); }, clear = () => { watch.forEach(f => f()); watch = []; down?.(); down = null; };
  const plain = (text, ...more) => { clear(); root.replaceChildren(top('Play online', () => app.go('menu')), h('div', { class: 'on-plain' }, h('p', { role: 'status' }, text), ...more)); };
  if (!serverBuild()) { // claude.ai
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
