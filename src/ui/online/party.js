// The lobby: you and your friends side by side as robots, what you are going to play, Ready, and the friends list. Everything shown here comes from the server (server/lib/lobby.js); the robots stand in render/lobbyStage.js.
import { h, btn, icon, segmented, toggle } from '../dom.js';
import { prefs, save, reducedMotion } from '../store.js';
import { LEVELS } from '../../net/shared.js';
import { LobbyStage } from '../../render/lobbyStage.js';
import { cleanCode } from '../../net/room.js';
import { giver } from './invite.js';
import { act, LEVEL, robotName, robots, seatName, steady, sure } from './common.js';
import { badge, driverCard, mmss, rankName, sheet } from './kit.js';
import { outlook } from './search.js';
import { lobbyHeader } from './navigation.js';
import { pt, view } from '../view.js';

const MODES = [['ranked', 'Ranked', 'cup', 'Climb from Bronze to Royal. Real players only.'], ['quick', 'Quick Play', 'play', 'Unranked. AI drivers fill empty places after 20 seconds.'], ['private', 'Private', 'link2', 'Your friends, your teams, your rules. Unranked.']], MODE = Object.fromEntries(MODES.map(m => [m[0], m]));
const LADDER = { '1v1': 'r1', '2v2': 'r2', any: 'r1' }, SIZES = { '1v1': '1v1', '2v2': '2v2', any: '1v1 or 2v2' }, room = (mode, format) => mode === 'private' ? 4 : +format[0] || 1, rank = k => k ? rankName(k) : '', link = S => { S.sharedAt = S.now(); const u = new URL('/', S.at.base); u.searchParams.set('join', S.lobby.code); return u.href; };
const field = (props, run) => { const i = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', ...props }); i.addEventListener('keydown', e => { if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); if (e.key === 'Enter') run(); }); return i; };

/** A sheet whose content follows the server. draw(close) gives the nodes; `fixed` stays as it is, so that nobody loses what they are typing. */
function live(S, title, draw, { fixed = [], cls = '', offline = false, side = false, rail = null, bye = null } = {}) {
  const off = [], box = h('div', { class: 'lb-live' }), say = h('p', { class: 'hint', role: 'status' }); let sig = '', close = () => {};
  const paint = () => { if (!offline && (!S.lobby || S.closed)) return close(); const list = draw(() => close()).flat(3).filter(Boolean); const wrap = h('div', { class: 'lb-live' }, list), html = wrap.innerHTML + [...wrap.querySelectorAll('input,select')].map(x => `${x.value}|${x.checked}`); if (html === sig) return; sig = html; const y = box.closest('.scroll')?.scrollTop, had = box.contains(document.activeElement) ? [...box.querySelectorAll('button,select,input')].indexOf(document.activeElement) : -1; box.replaceChildren(...wrap.childNodes); if (had >= 0) (box.querySelectorAll('button,select,input')[had] || box.querySelector('button'))?.focus({ preventScroll: true }); if (y) box.closest('.scroll').scrollTop = y; };
  const done = sheet(title, h('div', { class: 'lb-sheet ' + cls }, fixed, say, box), null, () => { off.forEach(f => f()); bye?.(); }, { side, rail }); close = done; done.paint = paint;
  off.push(S.on('change', steady(box, paint, off)), S.on('error', t => { say.textContent = t; }), S.on('info', t => { say.textContent = t; }), S.on('start', () => done()), S.on('closed', () => done())); paint(); return done;
}

/** What can be done with a person: card, friend, mute, leader, remove. */
function personSheet(S, p) {
  live(S, p.n, close => { const x = S.lobby.people.find(q => q.p === p.p), f = S.friends?.list.some(q => q.p === p.p), asked = S.friends?.out.some(q => q.p === p.p); return [h('div', { class: 'lb-acts' }, btn('Driver card', () => { close(); driverCard(S, p.p); }, { cls: 'flat', ic: 'person' }), !f && btn(asked ? 'Request sent' : 'Add friend', () => S.friend('add', { name: p.n }), { cls: 'flat', disabled: asked }), btn(S.covers(p.p) ? 'Unmute' : 'Mute', () => S.cover(p.p, !S.covers(p.p)), { cls: 'flat', ic: 'mute' }), S.leads && x && btn('Make leader', () => { S.inLobby('lead', { p: p.p }); close(); }, { cls: 'flat' }), S.leads && x && sure('Remove from the lobby', 'Really remove?', () => { S.inLobby('kick', { p: p.p }); close(); }, { cls: 'flat' }))]; });
}
/** The drawer from the left, opened by the menu button of the lobby: the friends list (requests on top), Add (username, code, link) and Settings. Without an account only Settings works. */
export function friendsSheet(S, { app, to, tab = 'list' } = {}) {
  let from = null; const add = () => { const n = name.value.trim(); if (n) { S.friend('add', { name: n }); name.value = ''; } }, name = field({ maxlength: '16', placeholder: 'Username', 'aria-label': 'Username of a friend' }, add), enter = () => { if (code.value.length !== 4) return code.focus(); from = S.lobby.code; S.inLobby('join', { code: code.value }); }, code = field({ class: 'on-code small', maxlength: '4', placeholder: 'ABCD', 'aria-label': 'Lobby code', oninput: () => { code.value = cleanCode(code.value); } }, enter);
  const WORD = { on: 'Online', search: 'Searching', match: 'In a match', off: 'Offline' }, F0 = S.friends;
  const signed = () => !!(S.self && S.lobby && !S.closed), TITLE = { list: 'Friends', add: 'Friends', set: 'Settings' };
  if (tab === 'list' && signed() && F0 && !F0.list.length && !F0.inn.length) tab = 'add';
  let done, pane = null; const settings = h('div', { class: 'lb-set' });
  const bar = (t, n) => h('h3', { class: 'lb-bar' }, h('span', {}, t), n != null && h('small', {}, icon('person', 16), String(n)));
  const face = f => h('span', { class: 'lb-face ' + f.st }, icon('person', 26));
  const chips = (...t) => h('span', { class: 'lb-chips' }, t.filter(Boolean).map(x => h('i', {}, x)));
  const fixed = h('div', { class: 'lb-add' }, bar('Add a friend'), h('div', { class: 'on-row' }, name, btn('Add friend', add, { cls: 'go' })), bar('Join a lobby'), h('div', { class: 'on-row' }, code, btn('Join with code', enter, { cls: 'flat' }), giver('Copy invite link', () => link(S), 'Join my lobby')));
  const go = t => {
    tab = t; for (const b of rail.querySelectorAll('[data-t]')) b.setAttribute('aria-current', b.dataset.t === t ? 'page' : 'false');
    fixed.hidden = t !== 'add' || !signed(); settings.hidden = t !== 'set'; if (t === 'set' && !pane) settings.append(pane = app.screens.settingsPane(app, app.input.device === 'gamepad' ? 'pad' : undefined));
    const title = rail.parentElement?.querySelector('header h2'); if (title) title.textContent = TITLE[t]; done?.paint();
  };
  const count = h('i', { hidden: true }), rail = h('nav', { class: 'lb-rail', 'aria-label': 'Friends' }, [['list', 'Friends', 'link2'], ['add', 'Add', 'addPerson'], ['set', 'Settings', 'gear']].map(([t, label, ic]) => h('button', { type: 'button', 'data-t': t, onclick: () => go(t) }, icon(ic, 26), h('span', {}, label), t === 'list' && count)));
  done = live(S, 'Friends', close => {
    if (tab === 'set') return [];
    if (!signed()) return [h('p', { class: 'lb-none' }, 'Log in to see your friends and add new ones.', ' ', to && btn('Log in or sign up', () => { close(); to('me'); }, { cls: 'go' }))];
    if (from && S.lobby.code !== from) { close(); return []; } // the code worked
    const F = S.friends || { list: [], inn: [], out: [] }, order = { on: 0, search: 1, match: 2, off: 3 }, list = [...F.list].sort((a, b) => order[a.st] - order[b.st] || a.n.localeCompare(b.n)), full = S.lobby.people.length >= 4, on = list.filter(f => f.st !== 'off');
    count.hidden = !F.inn.length; count.textContent = F.inn.length;
    if (tab === 'add') return [S.leads && [bar('Your lobby'), h('div', { class: 'on-row lb-code' }, h('span', {}, 'Code ', h('b', {}, S.lobby.code)), sure('New code', 'Old one stops working. Sure?', () => S.inLobby('newcode'), { cls: 'flat' }))]];
    const row = f => h('div', { class: 'lb-friend ' + f.st }, face(f), h('b', {}, f.n), chips(f.here ? 'In your lobby' : WORD[f.st], !f.here && f.size > 1 && `Lobby of ${f.size}`), h('div', {}, f.join && btn('Join', () => { S.inLobby('friend', { p: f.p }); close(); }, { cls: 'flat', 'aria-label': 'Join ' + f.n }), !f.here && ['on', 'search'].includes(f.st) && !full && btn('Invite', () => S.call('invite', { p: f.p }), { cls: 'go', 'aria-label': 'Invite ' + f.n }), act(`More about ${f.n}`, 'More', [['card', 'Driver card'], ['mute', S.covers(f.p) ? 'Unmute' : 'Mute'], ['end', 'Remove friend']], v => { if (v === 'card') { close(); driverCard(S, f.p); } else if (v === 'end') S.friend('remove', { p: f.p }); else S.cover(f.p, !S.covers(f.p)); })));
    return [F.inn.length > 0 && [bar('Requests', F.inn.length), F.inn.map(f => h('div', { class: 'lb-friend new' }, face(f), h('b', {}, f.n), chips('Wants to be your friend'), h('div', {}, btn('Accept', () => S.friend('yes', { p: f.p }), { cls: 'go' }), btn('Decline', () => S.friend('remove', { p: f.p }), { cls: 'flat' }))))],
      bar('Online', on.length), on.length ? on.map(row) : h('p', { class: 'lb-none' }, list.length ? 'Nobody online right now.' : 'No friends here yet.', ' ', btn('Add somebody', () => go('add'), { cls: 'flat' })),
      list.length > on.length && [bar('Offline', list.length - on.length), list.filter(f => f.st === 'off').map(row)],
      F.out.length > 0 && [bar('Waiting for an answer', F.out.length), F.out.map(f => h('div', { class: 'lb-friend off' }, face({ st: 'off' }), h('b', {}, f.n), chips('Request sent'), h('div', {}, btn('Take back', () => S.friend('remove', { p: f.p }), { cls: 'flat' }))))]];
  }, { cls: 'lb-friends', side: true, rail, fixed: [fixed, settings], offline: !signed(), bye: () => { app.input.capture = null; } });
  go(tab); return done;
}
/** set(mode, format) does it. solo: that is the mode now. Works without a login too. */
function modeSheet(S, set, solo = false) {
  live(S, 'What do you want to play?', close => {
    const L = S.lobby, on = !!S.self && !!L && !S.closed, n = on ? L.people.length : 1, may = !on || S.leads, go = (id, f) => { close(); set(id, f); }, now = (id, f) => !solo && on && L.mode === id && (!f || L.format === f);
    const small = id => !may ? 'The leader chooses.' : id === 'private' ? '' : n > 2 ? 'For one or two players.' : n > 1 ? '1v1 is for one player.' : id === 'ranked' && on ? `1v1: ${rank(S.self.ladders.r1.k)}. 2v2: ${rank(S.self.ladders.r2.k)}.` : '';
    return [solo && !may && btn('Back to the lobby', () => go(L.mode, L.format), { cls: 'go', ic: 'back' }), h('div', { class: 'lb-modes' }, MODES.map(([id, name, ic, text]) => h('section', { class: now(id) ? 'on' : '' }, icon(ic, 34), h('h3', {}, name), h('p', {}, text), h('div', { class: 'on-row' }, ['1v1', '2v2', ...(id === 'ranked' ? ['any'] : [])].map(f => btn(f === 'any' ? 'Either' : f, () => go(id, f), { cls: now(id, f) ? 'go' : '', disabled: !may || n > room(id, f), 'aria-pressed': String(now(id, f)), title: n > room(id, f) ? 'Too many players in the lobby' : null }))), h('small', {}, small(id)))),
      h('section', { class: solo ? 'on' : '' }, icon('wheel', 34), h('h3', {}, 'Solo'), h('p', {}, 'Just you: against AI drivers, or practice. No account needed.'), h('div', { class: 'on-row' }, btn('Solo', () => go('solo'), { cls: solo ? 'go' : '', 'aria-pressed': String(solo) }))),
      h('section', {}, icon('draft', 34), h('h3', {}, 'Lessons'), h('p', {}, 'Learn to drive, shoot, collect and tip a HIVE in 40 seconds.'),
        h('div', { class: 'on-row' }, btn('Start lesson', () => go('lesson')))))];
  }, { offline: true });
}
const modeButton = (ic, name, format, run) => h('button', { type: 'button', class: 'lb-mode', onclick: run, 'aria-label': `${name}${format ? ' ' + format : ''}. Change mode` }, icon(ic, 26), h('b', {}, name), h('span', {}, format), h('small', {}, 'Change'));
function privateSheet(S) {
  live(S, 'Teams and rules', () => {
    const L = S.lobby, set = L.set, on = (k, f = v => v) => v => S.inLobby('set', { set: { [k]: f(v) } }), who = id => L.people.find(p => p.p === id), beside = L.people.filter(p => !L.seats.some(s => s?.p === p.p)), lead = S.leads;
    const place = (s, i) => s?.x ? null : h('div', { class: 'lb-seat ' + (i < 2 ? 'red' : 'blue') }, h('small', {}, seatName(i)), h('b', {}, s?.p ? who(s.p)?.n || '' : s ? `AI driver, ${LEVEL[s.b]}` : 'Empty'), s && h('span', {}, robotName(s.p ? who(s.p)?.r : s.r)),
      lead && (s?.p ? act(`Move ${who(s.p)?.n}`, 'Move', [...L.seats.map((x, j) => x?.x || j === i ? null : [String(j), seatName(j)]).filter(Boolean), ['-1', 'Watch']], v => S.inLobby('seat', { p: s.p, i: +v })) : act(`${seatName(i)}, who drives`, 'Choose', [...beside.map(p => ['p' + p.p, p.n]), ...LEVELS.map(l => ['b' + l, `AI driver, ${LEVEL[l]}`]), ...(s ? [['none', 'Empty']] : [])], v => v[0] === 'p' ? S.inLobby('seat', { p: v.slice(1), i }) : S.inLobby('bot', { i, level: v === 'none' ? null : v.slice(1), r: s?.r }))));
    const rules = [set.mode === 'practice' ? 'Practice without a clock' : 'Full 2:30 match', set.fouls ? 'fouls on' : 'no fouls', set.cal === 'loose' ? 'loose HIVES' : 'official HIVES', { any: 'any robot', starter: 'starter bots only', same: 'everybody drives the leader’s robot' }[set.robots]].join(', ');
    return [h('div', { class: 'lb-seats' }, L.seats.map(place)), beside.length > 0 && h('p', {}, h('b', {}, 'Watching: '), beside.map(p => p.n).join(', ')),
      lead ? h('div', { class: 'grp' }, segmented('Size', [['1v1', '1v1'], ['2v2', '2v2']], L.format, v => S.inLobby('mode', { mode: 'private', format: v })), segmented('Game', [['match', 'Full match'], ['practice', 'Practice']], set.mode, on('mode')), segmented('Robots', [['any', 'Any'], ['starter', 'Starter bots'], ['same', 'All the same']], set.robots, on('robots')), segmented('HIVE balance', [['official', 'Official'], ['loose', 'Loose']], set.cal, on('cal')), toggle('Call fouls', set.fouls, on('fouls'))) : h('p', { class: 'hint' }, rules + '. The leader decides.')];
  });
}
function bindRobotClick(root, stage, to) {
  const openLocker = event => {
    if (event.target !== root) return;
    const { x, y } = pt(event);
    if (stage.hitsOwnRobot(x, y, view.W, view.H)) to('robots');
  };
  root.addEventListener('click', openLocker);
  return () => root.removeEventListener('click', openLocker);
}

/** Invitations, wherever you are in the game except on the field. Lives as long as the session. */
export function inviteCards(app, S) {
  const box = h('div', { class: 'lb-asks', role: 'status' }); let sig = ''; const draw = () => {
    const l = S.closed || app.screen === 'play' || app.busy ? [] : S.asked, k = l.map(i => i.code + i.from + i.at).join(); if (l.length && !box.isConnected) document.getElementById('ui').append(box); if (k === sig) return; sig = k; if (!l.length) return box.remove();
    box.replaceChildren(...l.slice(-3).map(i => { const drop = () => { S.invites = S.invites.filter(x => x !== i); draw(); }; return h('div', { class: 'lb-ask' }, h('span', {}, h('b', {}, i.n), ' invites you to a lobby'), btn('Join', () => { S.inLobby('join', { code: i.code }); drop(); if (!document.querySelector('.lb:not(.lb-preview)')) S.again(); }, { cls: 'go' }), btn('Not now', drop, { cls: 'flat' })); }));
  }, t = setInterval(draw, 400), off = [S.on('invited', () => { draw(); try { app.audio?.sfx.tick(); } catch {} }), S.on('closed', () => { clearInterval(t); box.remove(); off.forEach(f => f()); })];
}

/** ctx: {app, to(tab), note}; returns a function that takes the screen down */
export function partyScreen(root, S, { app, to, setMode, note = '' }) {
  const off = [], say = h('p', { class: 'on-err', role: 'alert' }, note), free = h('div', { 'data-stage': '', class: 'lb-stage' }), tags = h('div', { class: 'lb-tags' }), card = h('section', { class: 'lb-play', 'aria-label': 'Match' }), side = h('section', { class: 'lb-side', 'aria-label': 'Your lobby' }), header = lobbyHeader(S, 'play', to); let dead = false, pressed = -1e9, timer = note && setTimeout(() => { say.textContent = ''; }, 8000), sig = '';
  const tell = t => { if (document.querySelector('.lb-live')) return; /* the open sheet says it */ say.textContent = t; clearTimeout(timer); timer = setTimeout(() => { say.textContent = ''; }, 6000); }, stage = app.lobbyStage ||= new LobbyStage(app.renderer, { mobile: app.mobile, still: reducedMotion() || app.testMode });
  root.classList.remove('opaque'); root.classList.add('lb'); root.replaceChildren(header, say, tags, free, h('div', { class: 'lb-low' }, card, side)); const name = [0, 1, 2, 3].map(() => h('button', { type: 'button', class: 'lb-tag' })); tags.append(...name);
  off.push(bindRobotClick(root, stage, to));
  const calm = f => () => { const t = performance.now(); if (t - pressed < 500) return; pressed = t; f(); }; // the next button lies where this one was: a double tap is one tap
  // you first, the others in the order they came
  const order = () => { const l = S.lobby.people, m = l.find(p => p.p === S.me); return [m, ...l.filter(p => p !== m)]; };
  stage.labels = at => { // from left to right; a name that would lie on the one before it goes above
    const W = root.clientWidth, put = []; for (const i of [1, 0, 2, 3]) { const e = name[i], w = e.offsetWidth, hgt = e.offsetHeight, x = Math.round(Math.max(6, Math.min(W - w - 6, at[i][0] - w / 2))); let y = Math.round(at[i][1] - hgt); for (const q of put) if (x < q.x + q.w + 4 && y < q.y + hgt + 4 && y + hgt + 4 > q.y) y = q.y - hgt - 4; put.push({ x, y, w }); e.style.transform = `translate(${x}px,${y}px)`; }
  };
  const draw = () => {
    if (dead || S.closed || !S.lobby || !S.self) return;
    header.refresh(); const L = S.lobby, l = order(), lad = LADDER[L.format], mine = l[0], q = S.queue, k = JSON.stringify([L, !!q, S.penalty > 1, S.closing, S.up, S.profile.robot]); if (k === sig) return; sig = k;
    if (q) root.padBack = () => S.inLobby('cancel'); else delete root.padBack; app.back.sync(); // Back stops a search, it does not leave the site
    stage.show(l.map((p, i) => { const id = i ? p.r : S.profile.robot, v = i ? p.vr : S.profile.variant; return { spec: robots.resolve(id, v) || robots.resolve(robots.fallback), ready: p.rdy || q || L.st === 'found' }; }));
    name.forEach((e, i) => {
      const p = l[i]; e.className = 'lb-tag' + (!p ? ' free' : i ? '' : ' me'); if (!p) { e.replaceChildren('+'); e.setAttribute('aria-label', 'Invite somebody'); e.onclick = () => friendsSheet(S, { app, to }); return; }
      const lead = p.p === L.leader, st = !p.on ? 'Reconnecting' : p.busy ? 'In a match' : q ? 'Searching' : p.rdy ? 'Ready' : lead ? 'Leader' : 'Not ready'; e.removeAttribute('aria-label'); e.replaceChildren(p.k ? badge(p.k[lad], 30) : '', h('span', {}, h('b', {}, p.n), h('small', { class: p.rdy ? 'ok' : '' }, st))); e.onclick = () => i ? personSheet(S, p) : to('robots'); e.title = i ? '' : 'Open Robots';
    });
    const M = MODE[L.mode], lead = S.leads, pen = L.mode === 'ranked' && S.penalty > 1, one = L.people.length === 1, kids = [modeButton(M[2], M[1], SIZES[L.format], () => modeSheet(S, setMode))];
    if (q) kids.push(h('p', { class: 'lb-why', role: 'timer' }, S.up ? '' : 'Connection lost. Reconnecting.'), btn('Cancel search', calm(() => S.inLobby('cancel')), { cls: 'big' }));
    else {
      if (L.mode === 'private') kids.push(btn('Teams and rules', () => privateSheet(S), { cls: 'flat', ic: 'gear' })); const gone = L.away?.length ? `Away right now: ${L.away.join(', ')}. You can wait here or play.` : '', why = !S.up ? 'Connection lost. Reconnecting.' : !lead && !mine.rdy && /^Waiting for /.test(L.why) ? 'Press Ready when you are.' : L.why || (S.closing ? 'The server is updating itself.' : gone ? gone : one && L.mode !== 'private' && L.format === '2v2' ? 'We find you a teammate.' : L.format === 'any' ? 'You play the first match that comes.' : ''); kids.push(h('p', { class: 'lb-why', role: pen ? 'timer' : 'status' }, pen && S.up ? '' : why));
      kids.push(lead ? btn('Play', calm(() => S.inLobby('play')), { cls: 'go big', ic: 'play', disabled: !S.up || !!L.why || pen || L.st !== 'idle' }) : btn(mine.rdy ? 'Ready. Tap to undo' : 'Ready', calm(() => S.inLobby('ready', { on: !mine.rdy })), { cls: mine.rdy ? 'big' : 'go big', disabled: !S.up || mine.busy }));
    }
    keep(card, kids); keep(side, [h('div', { class: 'lb-code' }, h('small', {}, 'Code'), h('b', { 'aria-label': L.code.split('').join(' ') }, L.code)), giver('Copy invite link', () => link(S), 'Join my lobby'), lead && toggle('Invite only', L.closed, v => S.inLobby('closed', { on: v })), (!one || L.away) && sure('Leave lobby', 'Really leave?', () => S.inLobby('leave'), { cls: 'flat' })]); clock(); app.layout();
  };
  /** new content, and the keyboard or controller stays on the same button */
  const keep = (el, kids) => { const at = [...el.querySelectorAll('button,input')].indexOf(document.activeElement); el.replaceChildren(...kids.filter(Boolean)); if (at >= 0) (el.querySelectorAll('button,input')[at] || el.querySelector('button'))?.focus({ preventScroll: true }); };
  const clock = () => { const q = S.queue, p = card.querySelector('.lb-why'); if (q && p && S.up) { const w = q.for + (S.now() - q.at) / 1000, t = `${mmss(w)}  ${outlook(q, w)}`; if (p.textContent !== t) p.textContent = t; } else if (p && S.up && S.lobby?.mode === 'ranked' && S.penalty > 1) p.textContent = `Ranked opens again in ${mmss(S.penalty)}, because you left or did not accept a match.`; else if (p && /^Ranked opens/.test(p.textContent)) { sig = ''; draw(); } };
  const beat = setInterval(() => root.isConnected ? clock() : down(), 250); off.push(S.on('change', steady(root, draw, off)), S.on('error', tell), S.on('info', tell)); draw(); app.layout();
  /* also when another screen or a match took the place: up to four robots would be drawn on */
  function down() { if (dead) return; dead = true; clearInterval(beat); clearTimeout(timer); off.forEach(f => f()); stage.labels = null; stage.clear(); delete root.padBack; root.classList.remove('lb'); root.classList.add('opaque'); }
  return down;
}

export function previewScreen(root, S, { app, to, setMode, tab, note, signIn }) {
  const solo = tab === 'solo', header = lobbyHeader(S, 'play', to);
  const stage = app.lobbyStage ||= new LobbyStage(app.renderer, { mobile: app.mobile, still: reducedMotion() || app.testMode });
  const draw = () => { header.refresh(); stage.show([{ spec: app.mySpec(), ready: false }]); };
  const match = () => { prefs.setup.mode = 'match'; save(); app.launch(); };
  const card = h('section', { class: 'lb-play', 'aria-label': solo ? 'Solo play' : 'Online play' },
    solo ? [modeButton('wheel', 'Solo', '', () => modeSheet(S, setMode, true)), btn('Play vs AI', match, { cls: 'go', ic: 'play' }), btn('Practice', () => app.drive(), { cls: 'flat', ic: 'wheel' })] :
      [modeButton('play', 'Online', '', () => modeSheet(S, setMode)), h('p', { class: 'lb-why' }, S.closed ? note : note || 'Log in to play online.'), btn(S.need === 'page' ? 'Reload the page' : S.closed ? 'Connect again' : 'Log in or sign up', signIn, { cls: 'go', ic: 'person' })]);
  const side = solo && h('section', { class: 'lb-side', 'aria-label': 'Solo options' }, btn('Match settings', () => app.openSetup(), { cls: 'flat', ic: 'gear' }), btn('More modes', () => to('compete'), { cls: 'flat', ic: 'cup' }));
  root.classList.remove('opaque'); root.classList.add('lb', 'lb-preview');
  root.replaceChildren(header, h('div', { 'data-stage': '', class: 'lb-stage' }), h('div', { class: 'lb-low' }, card, side));
  root.setRobot = draw;
  if (solo) root.padBack = () => to('play');
  const off = S.on('change', () => { if (root.isConnected) header.refresh(); });
  const unbind = bindRobotClick(root, stage, to);
  draw(); app.layout();
  return () => { off(); unbind(); stage.clear(); root.classList.remove('lb', 'lb-preview'); root.classList.add('opaque'); delete root.setRobot; delete root.padBack; };
}
