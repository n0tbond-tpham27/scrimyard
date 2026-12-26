// Pieces shared by the online screens: remembered name, chat, match overlay, small controls.
import { h, btn, icon } from '../dom.js';
import { prefs } from '../store.js';
import { allSpecs, getSpec, withVariant } from '../../render/assets.js';
import { LinkWords, PHRASES, SEATS } from '../../net/shared.js';
import { put } from '../lang.js';

const KEY = 'biobuzz-drive.online'; export let mem = {}; try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && typeof v === 'object' && !Array.isArray(v)) mem = v; } catch {}
export const remember = p => { Object.assign(mem, p); try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch {} };
export const nick = () => typeof mem.nick === 'string' && mem.nick || (mem.nick = 'Driver ' + (10 + Math.random() * 90 | 0));
export const seatName = i => `${SEATS[i][0] === 'red' ? 'Red' : 'Blue'} ${SEATS[i][1]}`, LEVEL = { rookie: 'Easy', regional: 'Medium', worlds: 'Hard' };
export const robots = { resolve: (id, v) => { const s = getSpec(id); return s ? withVariant(s, v) : null; }, get fallback() { return allSpecs()[0].id; }, pick: () => { const a = allSpecs(); return a[Math.random() * a.length | 0].id; } };
export const robotName = id => getSpec(id)?.name || 'Robot', robotList = () => allSpecs().map(s => [s.id, s.name]);
export const autoFor = app => { const A = app.autos || []; return (A.find(a => a.id === prefs.setup.auto) || A.find(a => a.id === 'preloads-leave') || A[0])?.id || ''; };
export const profile = app => ({ nick: nick(), robot: prefs.robot, variant: prefs.variant[prefs.robot] || '', auto: autoFor(app) });
export const top = (title, back, ...extra) => h('header', { class: 'topbar' }, btn('Back', back, { ic: 'back', cls: 'flat' }), h('h2', {}, title), h('span', { class: 'sp' }), ...extra);
let css;
export const styles = () => css ||= Promise.all([new URL('./online.css', import.meta.url), new URL('./lobby.css', import.meta.url), new URL('./career.css', import.meta.url)].map(url => new Promise(ok => {
  document.body.append(h('link', { rel: 'stylesheet', href: url.href, onload: ok, onerror: ok }));
})));
/** a select that acts and then goes back to its caption */
export function act(aria, caption, options, run) { const s = h('select', { class: 'on-act', 'aria-label': aria, onchange: () => { const v = s.value; s.value = ''; if (v) run(v); } }, h('option', { value: '' }, caption), options.map(([v, t]) => h('option', { value: v }, t))); return s; }
/** a button that asks once more */
export function sure(label, again, run, props = {}) { let t; const b = btn(label, () => { if (t) { clearTimeout(t); t = null; b.lastChild.textContent = label; return run(); } b.lastChild.textContent = again; t = setTimeout(() => { t = null; b.lastChild.textContent = label; }, 3000); }, props); return b; }

/** Other people change these screens at any moment. A redraw must not take the button away under a finger, nor close a list that is being picked from: it waits. */
export function steady(root, draw, off) {
  let down = false, pick = null, due = false, t; const go = () => { if (down || pick?.isConnected && document.activeElement === pick) due = true; else { due = false; draw(); } }, free = ms => { clearTimeout(t); t = setTimeout(() => { down = false; pick = null; if (due) go(); }, ms); };
  const L = [[root, 'pointerdown', e => { pick = e.target.closest?.('select') || null; down = !pick; free(pick ? 20000 : 3000); }], [window, 'pointerup', () => { if (down) free(80); }], [window, 'pointercancel', () => { if (down) free(0); }], [root, 'change', () => free(0)], [root, 'focusout', () => { if (pick) free(0); }]];
  for (const [e, k, f] of L) e.addEventListener(k, f, true); off.push(() => { clearTimeout(t); for (const [e, k, f] of L) e.removeEventListener(k, f, true); }); return go;
}

const covered = (S, l) => !!l.peer && !l.me && !!S.covers?.(l.peer);
/** The message of somebody you muted: a button that shows it and covers it again. Until then its text is nowhere on the page, so nothing can read it out or copy it. */
function cover(l) {
  const b = h('button', { type: 'button', class: 'on-cover', 'aria-expanded': 'false', onclick: e => { const on = b.getAttribute('aria-expanded') === 'false'; b.setAttribute('aria-expanded', String(on)); b.replaceChildren(h('span', {}, on ? l.text : COVER)); if (e.detail) b.blur(); /* or the next Space, which shoots, would press it again */ } }, h('span', {}, COVER)); return b;
}
const COVER = 'Muted message. Tap to view';

export function chatBox(S, off, compact) {
  const free = S.freeChat ?? S.transport !== 'server', log = h('div', { class: 'on-log scroll', role: 'log', 'aria-label': 'Chat' }), input = free && h('input', { type: 'text', maxlength: '160', placeholder: 'Message', 'aria-label': 'Message', autocomplete: 'off' });
  const rows = [], row = l => { const cov = covered(S, l), e = h('p', { class: l.note ? 'note' : cov ? 'cov' : '' }, !l.note && h('b', {}, l.nick + (l.me ? ' (you)' : '') + ': '), cov ? cover(l) : l.text); return { l, cov, e }; };
  const add = l => { const r = row(l); rows.push(r); log.append(r.e); while (rows.length > 60) rows.shift().e.remove(); log.scrollTop = log.scrollHeight; };
  const send = () => { if (input.value.trim() && S.say(input.value)) input.value = ''; }, quick = free ? act('Quick phrases', 'Quick phrases', PHRASES.map((p, i) => [String(i), p]), v => S.say(+v)) : h('div', { class: 'on-phr scroll', role: 'group', 'aria-label': 'Quick phrases' }, PHRASES.map((p, i) => h('button', { type: 'button', onclick: () => S.say(i) }, p)));
  if (input) for (const t of ['keydown', 'keyup']) input.addEventListener(t, e => { e.stopPropagation(); if (t === 'keydown' && e.key === 'Enter') send(); if (e.key === 'Escape') input.blur(); }); quick.addEventListener('keydown', e => e.stopPropagation());
  S.lines.slice(compact ? -4 : 0).forEach(add); off.push(S.on('chat', add), S.on('change', () => rows.forEach((r, i) => { if (covered(S, r.l) !== r.cov) { rows[i] = row(r.l); r.e.replaceWith(rows[i].e); } }))); // muting covers what is there already, unmuting shows it
  return h('aside', { class: 'on-chat' }, log, h('div', { class: 'on-say' }, input && [input, btn('Send', send, { cls: 'flat' })], quick));
}
/** Match overlay: connection line, chat, the host's buttons. The front end appends game.el to the HUD root. */
export function overlay(S, g, app) {
  const off = [], line = h('p', { class: 'on-status', role: 'status' }), box = chatBox(S, off, true); box.hidden = true; const badge = h('i', { hidden: true }), peek = h('div', { class: 'on-peek', 'aria-hidden': 'true' }), server = S.transport === 'server';
  const b = h('button', { type: 'button', class: 'ib on-tog', 'aria-label': g.host ? 'Room: chat and match' : 'Chat', 'aria-expanded': 'false', onclick: () => { box.hidden = !box.hidden; b.setAttribute('aria-expanded', !box.hidden); badge.hidden = true; peek.replaceChildren(); b.blur(); } }, h('span', {}, g.host ? 'Room' : 'Chat'), badge); // a host also finds the two match buttons there on a phone
  off.push(S.on('chat', l => { if (!box.hidden || l.me || covered(S, l)) return; /* somebody you muted: no bubble and no dot over the match, it waits in the chat */ badge.hidden = false; const p = h('p', {}, !l.note && h('b', {}, l.nick + ': '), l.text); p.line = l; peek.append(p); while (peek.children.length > 3) peek.firstChild.remove(); setTimeout(() => p.remove(), 6000); }), S.on('change', () => { for (const p of [...peek.children]) if (covered(S, p.line)) p.remove(); }));
  const end = !g.ranked && g.mode === 'match' && h('button', { type: 'button', class: 'ib', hidden: !S.isHost, onclick: () => { if (end.dataset.sure) S.endMatch(); else { end.dataset.sure = 1; end.textContent = 'Really end?'; setTimeout(() => { delete end.dataset.sure; end.textContent = 'End match'; }, 3000); } } }, 'End match'), hold = !g.ranked && server && h('button', { type: 'button', class: 'ib', hidden: !S.isHost, onclick: () => { S.pause(!S.room?.paused); hold.blur(); } }, 'Pause for all');
  const el = h('div', { class: 'on-over' }, line, peek, box, h('div', { class: 'on-btns' }, b, hold, end)); let said = 0; const count = setInterval(() => { const n = Math.ceil(S.goesIn ?? 0), s = app.session; if (S.game !== g || g.sim && g.sim.match.phase !== 'pre') { clearInterval(count); if (said && g.mode === 'practice' && s?.online === g) s.hud.say('Practice', null, 1200); return; } if (n && n < 4 && n !== said && s?.online === g) { said = n; s.hud.say(String(n), null, 0); app.audio.sfx.tick(); } }, 60); // everybody counts down with the server
  const words = new LinkWords(); let hinted = false; const t = setInterval(() => { if (S.game !== g) { clearInterval(t); off.forEach(f => f()); el.remove(); return; } if (end) end.hidden = !S.isHost; if (hold) { hold.hidden = !S.isHost; hold.textContent = S.room?.paused ? 'Resume for all' : 'Pause for all'; } b.firstChild.textContent = S.isHost && !g.ranked ? 'Room' : 'Chat'; const s = S.status(), W = !s.text && g.sim?.link && g.sim.match.phase !== 'pre' && !g.sim.match.result ? words.say(g.sim.link, performance.now()) : null; if (W?.grade === 2 && !hinted) { hinted = true; app.session?.hud?.toast('Weak connection. Being closer to the Wi-Fi router, or a cable, helps.', '', 6000); } const txt = s.text || (g.role === 'spectator' ? g.ranked ? 'Watching, 5 s behind' : 'Watching' : g.host && !server ? 'You are the host' : W ? W.text : `Delay ${s.ping} ms`); put(line, txt); line.dataset.level = s.level === 'ok' && W?.grade === 2 ? 'wait' : s.level; }, 300); return el;
}
