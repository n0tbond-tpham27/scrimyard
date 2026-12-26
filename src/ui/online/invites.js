// Invitations of friends, wherever you are in the game. In the menus and on the results a card at the edge; while you drive Solo a small one that takes no key and no focus, and in the pause a line of the pause sheet, for the keyboard and the controller.
// In a match on the server nothing shows: the server sends the invitation when it is over (server/lib/invites.js).
import { h, btn } from '../dom.js';
import { view, rect } from '../view.js';

const GAP = 8, STEP = 8, AIR = 3;
/** The first place in list ([x, y] of a box w x h) that touches none of the boxes, else the one at the left or right edge that is nearest to the first and free, else null. */
export function room({ w, h, W, H, boxes, list, here }) {
  const free = ([x, y]) => x >= 0 && y >= 0 && x + w <= W && y + h <= H && !boxes.some(b => b.x < x + w + AIR && b.x + b.width > x - AIR && b.y < y + h + AIR && b.y + b.height > y - AIR);
  const at = list.find(free); if (at || here) return at || null; let best = null, d0 = Infinity; for (let y = GAP; y + h <= H - GAP; y += STEP) for (const x of [GAP, W - w - GAP]) { const d = Math.hypot(x - list[0][0], y - list[0][1]); if (d < d0 && free([x, y])) { d0 = d; best = [x, y]; } } return best;
}
/** What stands on the display while somebody drives, without what follows a robot and what fills the screen. */
const display = (root, toasts) => [...root.querySelectorAll('*')].filter(e => (!e.firstElementChild || e.matches('button,.stick,.toast,.gauge,.own,.clock')) && !e.closest('svg,.banner,.fmark,.tag,.pulse') && (toasts || !e.closest('.toast')) && (!e.closest('button') || e.matches('button')) && e.checkVisibility({ visibilityProperty: true })).map(rect).filter(r => r.width > 2 && r.height > 2 && r.width * r.height < view.W * view.H * .3);
const presses = T => T ? [...T.querySelectorAll('button,a[href],select,input,summary')].filter(e => !e.closest('.lb-asks') && e.checkVisibility({ visibilityProperty: true })).map(rect) : [];

/** Solo, or on one device with others: a match that this page runs by itself */
const solo = app => app.screen === 'play' && !!app.session && !app.session.online;
const ending = s => ['settle', 'post'].includes(s.sim?.match.phase);

export function inviteCards(app, S) {
  const box = h('div', { class: 'lb-asks', role: 'status' }); let sig = '', asking = null, going = null, sent = 0, there = false, told = null, sized = ''; box.addEventListener('mousedown', e => { if (box.classList.contains('drive')) e.preventDefault(); }); // no focus: Space goes on shooting
  /** What leaving costs, as a sentence, or null (cfg.stake of the mode). */
  const stake = () => { const s = app.session; return !solo(app) || ending(s) ? null : s.cfg?.stake?.() || (s.cfg?.couch ? 'This ends the game for everybody here.' : null); };
  const tell = t => { if (!t || document.querySelector('.lb:not(.lb-preview),.lb-live')) return; /* says it itself */ if (app.session?.online && app.screen === 'play') return; if (solo(app) && !app.overlay) app.session.hud.toast(t, '', 5000); else app.notice(t); };
  const join = i => { if (stake() && asking !== i) { asking = i; return draw(); } asking = null; if (S.inLobby('join', { code: i.code })) { going = i; sent = S.now(); there = false; } else tell('No connection right now. Trying again.'); draw(); };
  /** The server let them in: only now the match here ends. One that is being counted is counted first. */
  const arrive = () => {
    if (!there || app.busy) return; if (solo(app)) { const s = app.session; if (ending(s)) { if (app.overlay) app.resume(); return; } s.cfg?.quit?.(); } there = false; going = null; app.closeSettings?.(); if (!document.querySelector('.lb:not(.lb-preview)')) S.again();
  };
  const card = (i, drive) => {
    const ask = asking === i && stake(), b = (label, run, cls) => btn(label, run, { cls, ...(drive && { tabindex: '-1' }) }), pad = drive && app.input.device === 'gamepad';
    return h('div', { class: 'lb-ask' }, ask ? h('span', {}, ask) : h('span', { class: 'asker' }, h('b', { translate: 'no' }, i.n), h('i', {}, drive ? 'invites you' : 'invites you to a lobby')),
      pad ? h('small', {}, app.session.cfg?.frail?.() ? 'Answer after the run' : 'Pause to answer') : going === i ? h('small', {}, 'Joining') : ask ? [b('Leave', () => join(i), 'go'), b('Stay', () => { asking = null; draw(); }, 'flat')] : [b('Join', () => join(i), 'go'), b('Not now', () => { S.decline(i); draw(); }, 'flat')]);
  };
  /** In the match a card that finds no free place waits for one, and one that something new comes to lie on moves. */
  let at = null; const lies = () => at && !room({ ...at, W: view.W, H: view.H, boxes: display(app.session.hud.root), list: [[at.x, at.y]], here: true });
  const place = drive => {
    box.style.left = box.style.top = box.style.right = ''; const r = rect(box); if (!r.width) return; const boxes = drive ? display(app.session.hud.root, true) : presses(app.back?.top()); let list = [[r.x, r.y]];
    if (drive) { const c = [...app.session.hud.root.querySelectorAll('.corner')].map(rect).filter(q => q.width), y = c.length ? Math.max(...c.map(q => q.y + q.height)) + GAP : GAP; list = [[view.W - r.width - GAP, y], [GAP, y]]; if (c.at(-1)?.x < view.W / 2) list.reverse(); }
    const p = room({ w: r.width, h: r.height, W: view.W, H: view.H, boxes, list }) || (drive && asking && at ? [at.x, at.y] : null) /* a question does not go away */, [x, y] = p || list[0]; at = drive && p ? { x, y, w: r.width, h: r.height } : null; box.style.visibility = drive && !p ? 'hidden' : ''; box.style.right = 'auto'; box.style.left = x + 'px'; box.style.top = y + 'px';
  };
  const draw = () => {
    if (S.up && !app.busy && told !== solo(app) && S.send('solo', { on: solo(app) })) told = solo(app); arrive(); const pause = solo(app) && app.overlay?.querySelector('.sheet>.body'), drive = solo(app) && !pause;
    const l = S.closed || app.busy || there || app.screen === 'play' && !solo(app) || drive && (app.session.bare || app.endEdit) ? [] : S.asked.slice(drive ? -1 : -3); if (!l.includes(asking)) asking = null; if (going && !there && S.now() - sent > 10000) going = null; /* no answer. The list may lose the invitation before the lobby itself arrives */
    if (!l.length) { sig = ''; return box.remove(); } const home = pause || document.getElementById('ui'); if (box.parentNode !== home) { if (pause) pause.prepend(box); else home.append(box); sig = ''; }
    const k = [l.map(i => i.code + i.from + i.at), l.indexOf(asking), l.indexOf(going), drive, !!pause, drive && app.input.device === 'gamepad' && !!app.session.cfg?.frail?.(), drive && app.input.device].join(), sees = [view.W, view.H, !drive && !pause && app.back?.top()?.className].join(); if (k === sig && sees === sized && !(drive && (!at || lies()))) return; const fresh = k !== sig; sig = k; sized = sees;
    box.classList.toggle('drive', !!drive); box.classList.toggle('inpause', !!pause); if (fresh) box.replaceChildren(...l.map(i => card(i, drive))); if (pause) box.style.left = box.style.top = box.style.right = box.style.visibility = ''; else place(drive);
  };
  const t = setInterval(draw, 400), off = [S.on('invited', d => { draw(); if (!d.late && !(app.screen === 'play' && !solo(app))) try { app.audio?.sfx.tick(); } catch {} }), S.on('answer', tell), S.on('welcome', () => { told = null; }),
    S.on('change', () => { if (going && S.lobby?.code === going.code) there = true; draw(); }), S.on('refused', d => { if (!going || there || d.re !== 'lobby') return; going = null; tell(d.text); draw(); }), S.on('closed', () => { clearInterval(t); box.remove(); off.forEach(f => f()); })];
}
