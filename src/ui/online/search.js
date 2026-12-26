// The search for a match goes on while you do something else: practise, look at a robot, read. This file belongs to a session with a server (net/wsSession.js), not to a screen: it shows a small line while you search,
// asks when a match is found, wherever you are, shows who plays while the field loads, and starts the match.
import { h, btn, icon } from '../dom.js';
import { overlay } from './common.js';
import { emblem, rankName, robotPic, robotName, place, comb, mmss, about, form } from './kit.js';
import { after, askLeave } from './after.js';
import { PUBLIC_MULTIPLAYER } from '../../net/where.js';
import { say } from '../lang.js';

const ui = () => document.getElementById('ui'), QN = { ranked1: 'Ranked 1v1', ranked2: 'Ranked 2v2', casual1: 'Quick play 1v1', casual2: 'Quick play 2v2' };
export const queueName = q => q.length > 1 ? 'Ranked, 1v1 or 2v2' : QN[q[0]] || 'Search';
/** What to expect, in one sentence. q = S.queue */
export function outlook(q, w = q.for) {
  if (q.closing) return 'The server updates itself in a moment. You keep your place.'; if (q.full) return `The server plays ${q.full === 1 ? 'one match' : q.full + ' matches'} at a time, and all fields are in use. ${q.before ? `${q.before} ${q.before === 1 ? 'person waits' : 'people wait'} before you.` : 'You are next.'} You keep your place.`; const n = q.near, left = q.wait == null ? null : Math.max(0, q.wait - (w - q.for)), who = n === 0 ? 'Nobody else is searching right now' : `${n + (q.party || 1)} people searching`;
  if (q.why === 'ai') return left > 0 ? `${who}. In ${about(left)} AI drivers fill the empty places.` : 'AI drivers fill the empty places.'; if (left != null) return `${who}, about ${about(left)}.`; return n ? `${who}. ${n + (q.party || 1) <= need(q) ? 'A 2v2 match needs four.' : 'The longer you wait, the wider the search.'}` : `${who}. ${w > 60 ? 'Stay while you practise, or come back when more people are here.' : 'Your place is kept while you practise.'}`;
}
const need = q => Math.min(...(q.qs || [q.q]).map(x => x.endsWith('1') ? 1 : 3));

/** ctx: {app, back(note, kind)}: back() returns to the corresponding matchmaking screen */
export function search(app, S, { back }) {
  const off = []; let line = null, ask = null, held = null, vs = null, dead = false, lately = -1e9; const home = () => !!document.querySelector('.ro-hub,.lb');
  // ---- the small line
  const text = h('span', {}), clock = h('b', {}), draw = () => {
    if (dead) return; const q = S.queue; if (q || S.offer) lately = S.now(); if (q && app.session?.cfg?.ranked && !app.session.cfg.online) { S.stopFinding(); app.notice('This match counts in the Climb, so the search for a ranked match stopped.'); return; } const want = !!q && !home() && !ask; if (want && !line) { line = h('div', { class: 'ro-pill', role: 'group', 'aria-label': 'Search for a match' }, clock, text, btn('Open', () => leaveFor(() => back()), { cls: 'flat' }), btn('Stop', () => S.stopFinding(), { cls: 'flat' })); ui().append(line); } if (!want) { line?.remove(); line = null; return; }
    if (line.parentNode?.lastElementChild !== line && !document.querySelector('#ui>.veil')) ui().append(line); const w = q.for + (S.now() - q.at) / 1000; clock.textContent = mmss(w); text.textContent = q.near ? `${q.near + (q.party || 1)} searching${q.wait != null ? `, about ${about(Math.max(0, q.wait - (w - q.for)))}` : ''}` : 'Searching'; line.classList.toggle('play', app.screen === 'play');
  };
  /** end what runs here (practice, a match against AI drivers), then go on */
  const leaveFor = f => { const t = setInterval(() => { if (app.busy) return; clearInterval(t); f(); }, 50); };
  // ---- a match is found
  const found = o => {
    if (ask) ask.remove(); const s = app.session; if (s && !s.online && !s.paused && app.screen === 'play') { s.paused = true; app.input.active = false; app.audio.hush(true); held = s; } line?.remove(); line = null; const n = h('b', { class: 'ro-count' }), say = h('p', {}), row = h('div', { class: 'on-row' }), cells = h('div', {}); let mine = false;
    ask = h('div', { class: 'veil ro-found' }, h('div', { class: 'sheet small', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Match found' }, h('header', {}, h('h2', {}, 'Match found')), h('div', { class: 'body' }, h('p', { class: 'ro-what' }, QN[o.q]), n, cells, say, row))); ui().append(ask); try { app.audio?.unlock?.(); app.audio?.sfx.ring(); navigator.vibrate?.([200, 90, 200]); } catch {} if (document.hidden) title(true);
    const yes = btn('Accept', () => { mine = true; S.accept(true); show(); }, { cls: 'go big' }), no = btn('Decline', () => S.accept(false), { cls: 'flat' }), show = () => { const f = S.offer; if (!ask) return; if (!f) return; cells.replaceChildren(h('div', { class: 'ro-comb', role: 'img', 'aria-label': `${f.yes} of ${f.of} are ready` }, [...Array(f.of)].map((_, i) => h('i', { class: i < f.yes ? 'on' : '' })))); const left = Math.max(0, Math.ceil(f.secs - (S.now() - f.at) / 1000)); n.textContent = left; if (mine || f.mine) { say.textContent = 'Waiting for the others.'; row.replaceChildren(); } else if (!row.firstChild) { say.textContent = held ? 'Your practice ends when you accept.' : o.q.startsWith('ranked') ? 'Declining closes ranked for a minute, longer each time.' : ''; row.replaceChildren(yes, no); yes.focus({ preventScroll: true }); } };
    ask.stays = true; ask.show = show; ask.keydown = e => { if (e.code === 'KeyP') { e.stopImmediatePropagation(); e.preventDefault(); } }; addEventListener('keydown', ask.keydown, true); show();
  };
  const noAsk = () => { if (!ask) return; removeEventListener('keydown', ask.keydown, true); ask.remove(); ask = null; title(false); };
  const goOn = () => { const s = held; held = null; if (s && app.session === s && !app.overlay) { s.paused = false; app.input.active = true; } };
  let was = null; const title = on => { if (on) { was ??= document.title; document.title = say('Match found'); } else if (was != null) { document.title = was; was = null; } };
  // ---- who plays, over the loading screen, until the last three seconds
  const versus = g => {
    vs?.remove(); const rows = a => g.cfg.map((c, i) => ({ c, i })).filter(x => (x.c.seat < 2 ? 'red' : 'blue') === a).map(({ c }) => { const f = g.who.find(w => w.p === c.p), me = c.p === S.me; return h('div', { class: 'ro-face' + (me ? ' me' : '') }, robotPic(c.robot), h('div', {}, h('b', {}, f ? f.n : 'AI driver', me && h('em', {}, 'you')), h('span', {}, [robotName(c.robot), f?.team && `FTC ${f.team}`, f && place(f), f?.lag != null && `${f.lag} ms`].filter(Boolean).join(', ')), f && form(f.form)), f && g.kind === 'ranked' && h('div', { class: 'ro-r' }, h('span', { html: emblem(f.k, 58) }), h('small', {}, rankName(f.k)))); });
    const status = h('p', { role: 'status' }, 'Loading the field'); vs = h('div', { class: 'ro-vs', role: 'dialog', 'aria-label': 'Who plays' }, h('div', { class: 'red' }, h('h3', {}, 'Red'), rows('red')), h('div', { class: 'mid' }, h('strong', {}, 'vs'), h('span', {}, g.kind === 'ranked' ? 'Ranked' : 'Quick play')), h('div', { class: 'blue' }, h('h3', {}, 'Blue'), rows('blue')), status); document.body.append(vs); const mineEl = vs, t0 = performance.now();
    const t = setInterval(() => { const over = S.game !== g || S.closed || g.sim && g.sim.match.phase !== 'pre' || S.goesIn != null && S.goesIn <= 3.1 && app.screen === 'play'; const w = S.room?.wait || []; status.textContent = S.goesIn != null ? 'Starting' : g.sim && w.length ? `Waiting for ${w.join(', ')}` : 'Loading the field'; if (over || performance.now() - t0 > 90000) { clearInterval(t); mineEl.remove(); if (vs === mineEl) vs = null; } }, 100);
  };
  const start = g => { const own = g.kind === 'custom'; if (g.shown || (own ? !PUBLIC_MULTIPLAYER : g.role !== 'driver')) return; /* a private match of the lobby starts from here too, wherever its people are */ g.shown = true; noAsk(); for (const b of document.querySelectorAll('.veil>.sheet>header>button')) if (b.textContent.trim() === 'Close') b.click(); /* no dialog over the field */ held = null; line?.remove(); line = null; if (document.hidden) title(true); g.el = overlay(S, g, app); const backToMode = note => back(note, g.kind); if (!own) g.onEnd = p => after(app, S, g, p, { back: backToMode }); g.onLeave = () => askLeave(app, S, g, backToMode); if (!own) versus(g); leaveFor(() => { if (S.game === g) app.play({ online: g }); }); };
  off.push(S.on('found', found), S.on('start', start), S.on('change', () => { if (ask) { if (!S.offer) { noAsk(); if (!S.game) goOn(); } else ask.show(); } draw(); }), S.on('info', t => { if (t && !document.querySelector('.ro-hub,.lb:not(.lb-preview)') && (ask || S.queue || held || S.now() - lately < 3000)) app.notice(t, 9000); /* also why a search has just ended, long enough for somebody who drives */ }), S.on('closed', () => stop()));
  let seen = null; off.push(S.on('change', () => { const L = S.lobby; if (!L) return; const ids = L.people.map(p => p.p), came = seen?.code === L.code && !S.game && !home() ? L.people.filter(p => p.p !== S.me && !seen.ids.includes(p.p)) : []; seen = { code: L.code, ids }; for (const p of came) app.notice(`${p.n} is in your lobby.`); })); // the friend with the link came while you play Solo
  let idle = 0; const t = setInterval(() => { draw(); ask?.show(); if (!document.hidden) title(false); idle = S.queue || S.offer || S.room || S.game || S.want || S.lobby?.people.length > 1 || S.now() - (S.sharedAt ?? -1e9) < 900e3 /* somebody may come with the link */ || document.querySelector('.online') || !S.up ? 0 : idle + 1; if (idle > 240) S.close(); /* nobody has looked for a minute */ }, 250), stop = () => { if (dead) return; dead = true; clearInterval(t); off.forEach(f => f()); noAsk(); goOn(); line?.remove(); vs?.remove(); title(false); }; return stop;
}
export { need, comb };
