// Online play. Picks the transport: a Scrimyard server when it served this page, browsers among themselves where that is switched on (net/p2p/services.js), otherwise rooms of the site that hosts the page, if it has any. See docs/MULTIPLAYER.md and docs/SERVER.md.
import { h, btn, toggle } from './dom.js';
import { isOnlineAvailable, DECLARATION, cleanCode } from '../net/room.js';
import { ServerSession, serverBuild, wasPlaying } from '../net/wsSession.js';
import { server, status, SIM, SERVED } from '../net/where.js';
import { search } from './online/search.js';
import { friendsOn } from '../net/p2p/services.js';
import { wasIn } from '../net/p2p/session.js';
import { cleanRoomCode, CODE_LENGTH } from '../net/p2p/code.js';
import { lobbyScreen } from './online/lobby.js';
import { awake } from './online/awake.js';
import { styles, profile, robots, top, mem, remember } from './online/common.js';
import { nameProblem, cleanName } from '../shared/names.js';
import { emblem } from './online/emblem.js';
import { doorScreen } from './online/door.js';
import { roomScreen } from './online/room.js';
import { hubScreen } from './online/hub.js';
export { isOnlineAvailable, DECLARATION };

let session = null, beat = null, mounted = null, lastWhy = '', stopSearch = null;
const ranked = () => session && !session.closed && session.transport === 'server';
const p2p = () => !serverBuild() && friendsOn();
export const currentSession = () => session;
/** The player goes somewhere else in the game. A search for a match goes on meanwhile (online/search.js). */
export async function leaveOnline(always = false) { if (always !== true && ranked() && (session.queue || session.offer) && !session.game) return; stopSearch?.(); stopSearch = null; const s = session; session = null; clearInterval(beat); beat = null; await s?.close(); }
const keep = s => { session = s; clearInterval(beat); beat = setInterval(() => s.tick(), 100); return s; };

/** Menu module hook ({load: () => import('./online.js')}): puts the online screen up, or the current room when there is one. A started match goes to app.play({online: game}). */
export function open(app, { join = null, note = '', friend = '', back = null, server = null, tab = '' } = {}) { mounted?.unmount(); app.leave(); app.screen = 'mode'; app.input.active = false; const el = h('main', { class: 'screen opaque' }); app.mount(el); mounted = mountOnline(el, { app, join, note, friend, back, server, tab, onStart: game => app.play({ online: game }) }); }
/** Ranked against people: on the server this page came from, or on the one named in online.json. */
export async function openRanked(app, o = {}) {
  if (session && !ranked()) await leaveOnline(true); if (ranked()) return open(app, { ...o, server: session.at }); const say = (title, text, ...more) => { mounted?.unmount(); mounted = null; app.leave(); app.screen = 'mode'; app.input.active = false; const el = h('main', { class: 'screen opaque online' }); styles(); el.append(top('Ranked', () => app.go('menu')), h('div', { class: 'on-plain ro-soon scroll' }, h('span', { class: 'ro-em', html: emblem(null, 120) }), h('h3', {}, title), h('p', {}, text), h('div', { class: 'on-row' }, more))); app.mount(el); return el; };
  const other = [btn('Climb against AI drivers', () => app.openModule({ name: 'Climb', load: () => import('./ranked/index.js') }), { cls: 'go', ic: 'chart' }), btn('Play together', () => app.openModule({ name: 'Play together', load: () => import('./together.js') }), { cls: 'flat', ic: 'link2' })];
  const wait = say('Looking for the server', 'One moment.'), at = await server(); if (!wait.isConnected) return; if (!at) return say('Online ranked is coming', 'Matches against real people near your level, with ranks, seasons and a ranking. It needs a server of our own, and that is not running yet. Until then you can climb against AI drivers, or play with friends.', ...other);
  const st = SERVED ? { state: 'up' } : await status(true); if (!wait.isConnected) return; const again = btn('Try again', () => openRanked(app, o), { cls: 'go' });
  if (st.state === 'down') return say('The ranked server is not answering', 'It may be restarting, or it is switched off right now. Your rank is safe there. Everything else in the game works without it.', again, ...other); if (st.state === 'old') return say('There is a newer version of the game', 'Reload the page, then ranked works again.', btn('Reload the page', () => location.reload(), { cls: 'go' })); if (st.state === 'updating') { const t = setInterval(() => { if (!e.isConnected) return clearInterval(t); status(true).then(s => { if (s.state !== 'updating' && e.isConnected) { clearInterval(t); openRanked(app, o); } }); }, 20000), e = say('The server is being updated', 'This page is newer than the server. It catches up by itself within a few minutes, and this page goes on as soon as it is ready.', ...other); return e; }
  if (!SERVED && !mem.ranked) return door(app, o, at); open(app, { ...o, server: at });
}
/** Before the first visit to a public server: what others see and what is kept. Until the button is pressed the server knows nothing of this player. */
function door(app, o, at) {
  mounted?.unmount(); mounted = null; app.leave(); app.screen = 'mode'; app.input.active = false; const bad = h('p', { class: 'on-bad', role: 'status' }), name = h('input', { type: 'text', value: driverName(), maxlength: '16', autocomplete: 'off', placeholder: 'For example Late Servo', oninput: () => { bad.textContent = name.value.trim() ? nameProblem(cleanName(name.value)) || '' : ''; } }), ok = toggle('I am 13 or older, or a parent or teacher said yes', false, () => { bad.textContent = ''; }), el = h('main', { class: 'screen opaque online' }); name.addEventListener('keydown', e => e.stopPropagation());
  const go = () => { const n = cleanName(name.value), p = nameProblem(n); if (p) { bad.textContent = p; return name.focus(); } if (!ok.input.checked) { bad.textContent = 'Ask a parent or teacher first, then switch this on.'; return; } remember({ nick: n, ranked: 1 }); open(app, { ...o, server: at }); };
  el.append(top('Ranked', () => app.go('menu')), h('div', { class: 'on-plain ro-soon ro-door scroll' }, h('h3', {}, 'You will play against people you do not know'), h('ul', {}, ['Others see a name you choose, your rank and your results. Do not use your real full name.', 'There is no chat, only fixed phrases. You can block and report anybody.', 'The server keeps your name, ranks, matches and what you pressed in them. No email address, no real name. You can delete it all at any time.'].map(t => h('li', {}, t))), h('label', { class: 'field' }, h('span', { class: 'lab' }, 'Your name in Ranked'), name), ok, bad, h('div', { class: 'on-row' }, btn('Go to Ranked', go, { cls: 'go' }), btn('What exactly is kept?', () => app.legal('privacy'), { cls: 'flat' })))); styles(); app.mount(el); return el;
}
/** Call once after the menu is up: opens online play by itself for a ?join=ABCD link, or when this page was reloaded in the middle of a match on a server. */
export function boot(app) { if (!SERVED && wasPlaying()) { openRanked(app); return true; } if (p2p()) return bootFriends(app); const url = new URL(location.href), code = cleanCode(url.searchParams.get('join')); if (!serverBuild()) return false; if (code.length === 4) { url.searchParams.delete('join'); history.replaceState(history.state, '', url); } if (code.length !== 4 && !wasPlaying()) return false; open(app, { join: code.length === 4 ? code : null }); return true; }

/** A link #join=CODE or #friend=..., or this page was reloaded while it was in a room. */
function bootFriends(app) {
  const take = () => { const m = /[#&](join|friend)=([\w-]+)/.exec(location.hash); if (!m) return null; const rest = location.hash.replace(m[0], '').replace(/^&/, '#'); history.replaceState(history.state, '', location.pathname + location.search + (rest === '#' ? '' : rest)); return m[1] === 'friend' ? { friend: m[2] } : cleanRoomCode(m[2]).length === CODE_LENGTH ? { join: cleanRoomCode(m[2]) } : { note: 'That link is not complete. Ask for it again, or type the code.' }; };
  const l = take(); if (session && !session.closed) { if (l) leaveOnline().then(() => open(app, l)); return !!l; } const back = wasIn(); if (!l && !back) return false; open(app, l && !(back && l.join === back.code) ? l : { back }); return true;
}
/** One session between browsers: what has to go on whatever screen is up. */
function friends(app, S) {
  awake(app, S); S.on('closed', why => { lastWhy = why || ''; if (session === S) { session = null; clearInterval(beat); } });
  S.on('start', g => { if (g.host) g.again = () => { if (S.h?.st !== 'lobby') return; const why = S.startMatch(); if (why) app.notice(why); }; let n = 0; const t = setInterval(() => { if (g.shown || S.closed || S.game !== g || ++n > 200) return clearInterval(t); if (!app.busy && app.screen !== 'mode') open(app); }, 150); }); // the next match starts while some still look at the results: take them along
}

/** Fills `root` with the online screens. onStart(game) fires when a match starts. Returns {unmount}. */
export function mountOnline(root, { app, onStart, join = null, note = '', friend = '', back = null, server: at = null, tab = '' }) {
  styles(); root.classList.add('online'); let dead = false, down = null, watch = []; const show = f => { down?.(); down = f(); }, clear = () => { watch.forEach(f => f()); watch = []; down?.(); down = null; };
  const plain = (text, ...more) => { clear(); root.replaceChildren(top('Play online', () => app.go('menu')), h('div', { class: 'on-plain' }, h('p', { role: 'status' }, text), ...more)); };
  if (!at && ranked()) at = session.at; if (!at && serverBuild()) at = { url: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`, base: location.origin };
  if (at) return atServer(root, { app, at, tab, join, note, onStart, show, clear, plain, gone: () => dead, bye: () => { dead = true; clear(); } }, f => watch.push(f));
  if (p2p()) {
    let armed = 0; const door = o => show(() => lobbyScreen(root, { app, enter: s => { friends(app, keep(s)); room(); }, ...o })), room = () => { const S = session; watch.push(S.on('closed', why => { if (why && !dead) door({ message: why }); })); show(() => roomScreen(root, S, { app, onStart, quit: async () => { if (S.isHost && S.players.length > 1 && Date.now() - armed > 5000) { armed = Date.now(); return app.notice('This closes the room for everybody. Press Back again to do it.'); } await leaveOnline(); if (!dead) door(); } })); };
    const why = lastWhy; lastWhy = ''; session && !session.closed ? room() : door({ join: join || '', friend, back, message: note || why });
  } else { // no server
    const door = message => show(() => doorScreen(root, { app, message, enter: s => { keep(s); room(); } })), room = () => { const S = session; watch.push(S.on('closed', why => { if (session === S) { session = null; clearInterval(beat); } if (why && !dead) door(why); })); show(() => roomScreen(root, S, { app, onStart, quit: async () => { await leaveOnline(); if (!dead) door(); } })); }; session && !session.closed ? room() : door();
  }
  return { unmount() { dead = true; clear(); } };
}

/** The screens of a session with a server: the ranked pages, or a room. */
function atServer(root, { app, at, tab, join, note, onStart, show, plain, gone, bye }, watch) {
  let shown = ''; const once = () => { const t = note; note = ''; return t; }, fresh = !ranked(), S = fresh ? keep(new ServerSession({ url: at.url, sim: SIM, wifi: SERVED, robots, profile: { ...profile(app), nick: driverName() } })) : session; const back = n => openRanked(app, typeof n === 'string' ? { note: n } : {}); if (fresh) { S.at = at; S.again = back; stopSearch?.(); stopSearch = search(app, S, { back }); }
  const pick = () => { if (gone() || S.closed || !S.self) return; const R = S.room, found = R && R.kind !== 'custom', want = R && !found ? 'room' + R.code : 'hub'; if (found && !root.isConnected) return; /* the match, or the screen after it */ if (found && R.st !== 'match' && S.game?.shown) S.leaveRoom(); if (want === shown) return; shown = want; show(() => want === 'hub' ? hubScreen(root, S, { app, onStart, tab, note: once() }) : roomScreen(root, S, { app, onStart, quit: () => { S.leaveRoom(); } })); };
  const lost = why => { if (session === S) { session = null; clearInterval(beat); } if (gone()) return; const page = S.need === 'page' || /Reload/i.test(why || ''); plain(why || 'You left the server.', page ? btn('Reload the page', () => location.reload(), { cls: 'go' }) : btn('Connect again', () => SERVED ? open(app) : openRanked(app), { cls: 'go' })); };
  // A match that never began has no result to show, and the search may already be running again: back to the ranked page, as soon as a page still loading its field can go.
  if (fresh) S.on('end', d => { if (d.aborted !== 'no-show' || !S.game || S.game.role !== 'driver') return; const g = S.game, text = g.sim ? 'A driver did not show up, so the match does not count.' : 'Your field took too long to load, so the match was called off.', t = setInterval(() => { if (app.busy) return; clearInterval(t); if (session !== S || S.game && S.game !== g || app.session && app.session.online !== g) return; if (S.game) S.leaveGame(); open(app, { note: text, server: at }); }, 200); });
  watch(S.on('change', pick)); watch(S.on('closed', lost)); if (S.self) pick(); else { plain(`Connecting to ${SERVED ? location.host : 'the ranked server'}`); watch(S.on('change', pick)); watch(S.on('closed', lost)); S.connect().then(() => { if (join) S.join(join); }).catch(() => {}); }
  return { unmount: bye };
}
/** The first name on a server: the one typed before, if it is fine there, otherwise one that the server makes up. */
const driverName = () => typeof mem.nick === 'string' && !nameProblem(mem.nick) ? mem.nick : '';
