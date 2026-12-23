// The leaderboards of every robot: the list, your own best beside it, the best runs to watch, the rules. Opened from Compete and from the garage; asks GitHub only now.
import { h, btn, icon, segmented, select, page, sheet, show as mount, styles, day, nth, out, robotName, getSpec, allSpecs, prefs, savePrefs } from './kit.js';
import { BOARDS, LIMITS, TIPS, boardOf, roundOf, show } from '../../board/rules.js';
import * as Book from '../../board/book.js'; import * as Store from '../../board/store.js'; import * as Net from '../../board/net.js';
import { play, autoOf } from './run.js'; import { after } from './after.js'; import { send } from './send.js'; import { share } from './card.js';

const V = { board: 'full', tab: 'list', round: 0 };
const start = async (app, b) => {
  if (b.disabled) return; const t = b.querySelector('span') || b, was = t.textContent, wait = setTimeout(() => { t.textContent = 'Loading'; }, 80); b.disabled = true; b.setAttribute('aria-busy', 'true'); styles(); await Net.config(); /* here already, or a moment: which season is it? */ clearTimeout(wait);
  if (!b.isConnected) return; /* gone back in the meantime */ b.disabled = false; b.removeAttribute('aria-busy'); t.textContent = was; play(app, V.board, { back: () => open(app), over: (o, p, again) => after(app, p, o, { again, home: () => open(app) }) });
};
const place = (l, run) => { const i = l.findIndex(e => e.r === run.id); return i >= 0 ? { n: i + 1, on: true } : { n: Book.placeOf(l.filter(e => !Store.mine().has(e.r)), run.board, run.v), on: false }; };

export async function open(app) {
  V.round = 0; const side = h('section', { class: 'now' }), pane = h('div', { class: 'pane scroll' }); let conf = { open: false, season: Store.get().season, repo: '-' }, L = Net.known(prefs.robot), turn = 0;
  const round = () => V.round || roundOf(prefs.robot, conf.season), entries = () => L ? Book.listOf(L.d, round(), V.board) : [];
  const draw = () => { side.replaceChildren(...left()); pane.replaceChildren(...right()); };
  const load = async () => { const n = ++turn, id = prefs.robot; L = Net.known(id); draw(); conf = await Net.config(); const l = await Net.list(id); if (n !== turn || !pane.isConnected) return; L = l; draw(); };
  const watch = async (e, b) => { if (b.dataset.busy) return; b.dataset.busy = 1; const t = b.querySelector('.go2'), was = t.textContent; t.textContent = 'Loading'; try { const f = await Net.film(e); f.head.at = Date.parse(e.d + 'T12:00'); /* noon here: the same day in every time zone */ if (b.isConnected) await app.replays.watch(f, { back: () => open(app) }); } catch (x) { app.notice(/robot|replay/i.test(x.message) || /GitHub/.test(x.message) ? x.message : 'This run cannot be shown.'); } finally { delete b.dataset.busy; t.textContent = was; } };

  const left = () => {
    const B = boardOf(V.board), l = entries(), now = roundOf(prefs.robot, conf.season), run = Store.best(prefs.robot, V.board, now), old = !run && Store.older(prefs.robot, V.board, now), p = run && L ? place(V.round ? Book.listOf(L.d, now, V.board) : l, run) : null, u = V.board === 'full' ? ' points' : '';
    const mine = h('div', { class: 'bdmine' }, h('small', {}, `Your best with ${robotName(prefs.robot)}`), run ? [h('b', {}, show(V.board, run.v), u && h('i', {}, u)), h('p', {}, p?.on ? `${nth(p.n)} on the leaderboard` : run.sent ? `Sent on ${day(run.sent)}. The answer is on GitHub, the list follows within 10 minutes.` : L && L.state !== 'off' && (l.length || L.state === 'none') ? l.length ? `Not sent. It would be ${nth(p.n)}.` : 'Not sent. It would be the first.' : `${day(run.at)}, kept on this device`),
      h('div', { class: 'bdrow' }, conf.open && !p?.on && run.code && btn(run.sent ? 'Send again' : 'Send it', () => send(app, run, draw), { cls: run.sent ? 'flat' : '' }), btn('Share', () => share({ ...run, best: true }), { cls: 'flat' }))]
      : [h('b', { class: 'none' }, 'No run yet'), h('p', {}, old ? `Before the last new round: ${show(V.board, old.v)}${u}.` : V.board === 'full' ? 'Two and a half minutes, alone on the field.' : 'About a minute, alone on the field.')]);
    const auto = V.board === 'full' && select('Your AUTO routine', (app.autos || []).map(a => [a.id, a.name]), autoOf(app), v => { prefs.setup.auto = v; savePrefs(); });
    return [h('div', { class: 'two' }, select('Robot', allSpecs().map(s => [s.id, s.name]), prefs.robot, v => { prefs.robot = v; V.round = 0; savePrefs(); app.preload?.(v); load(); }), auto || h('span', {})), segmented('Board', BOARDS.map(b => [b.id, b.name]), V.board, v => { V.board = v; draw(); }), h('p', { class: 'hint' }, B.line), mine].filter(Boolean);
  };
  const right = () => [segmented('Show', [['list', 'Leaderboard'], ['rules', 'Rules']], V.tab, v => { V.tab = v; draw(); pane.scrollTop = 0; }), ...(V.tab === 'rules' ? rules(app, conf) : table())];
  const table = () => {
    if (!L) return [h('p', { class: 'hint', role: 'status' }, 'Asking GitHub for the list')]; const l = entries().slice(0, LIMITS.shown), all = Object.keys(L.d.rounds).filter(k => k !== String(roundOf(prefs.robot, conf.season)) && L.d.rounds[k][V.board].length).sort((a, b) => b - a), ids = Store.mine();
    const pick = all.length > 0 && select('Round', [['0', 'This round'], ...all.map(k => [k, `Earlier round, from ${day(L.d.rounds[k].from, { day: 'numeric', month: 'short', year: 'numeric' })}`])], String(V.round), v => { V.round = +v; draw(); });
    const news = L.state === 'old' ? `GitHub does not answer. This is the list from ${day(L.at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.` : L.state === 'off' ? 'GitHub does not answer. Some schools block it. You can still drive, and your best runs are kept on this device.' : '';
    const row = (e, i) => { const can = !!(e.f && app.replays), me = ids.has(e.r), b = h(can ? 'button' : 'div', { class: `bdline${me ? ' me' : ''}`, ...(can && { type: 'button', 'aria-label': `Watch the run of ${e.n}: ${show(V.board, e.v)}` }) }, h('span', { class: 'no' }, String(i + 1)), h('span', { class: 'team' }, h('b', {}, e.n, me && ' (you)'), h('small', {}, [e.t && `Team ${e.t}`, day(e.d)].filter(Boolean).join(', '))), h('span', { class: 'v' }, show(V.board, e.v)), can ? h('span', { class: 'go2' }, icon('play', 18), 'Watch') : h('span', {})); if (can) b.addEventListener('click', () => watch(e, b)); return b; };
    return [pick, news && h('p', { class: 'bdnote', role: 'status' }, news), l.length ? h('div', { class: 'bdlist' }, l.map(row)) : L.state !== 'off' && h('div', { class: 'blank' }, h('p', {}, V.round ? 'Nobody was on this list.' : !conf.repo && !conf.off ? 'This copy of the game has no public leaderboard. Your best runs are kept on this device.' : conf.open ? 'Nobody yet: be the first.' : 'Nobody yet. Sending runs opens soon, your best runs are kept on this device until then.'), h('p', { class: 'hint' }, V.board === 'full' ? 'Drive a full match and send it.' : `Tip your HIVE ${TIPS} times and send the run.`)), entries().length > l.length && h('p', { class: 'hint' }, `The first ${l.length} of ${entries().length}. Your own place is counted among all of them.`), l.some(e => e.f) && h('p', { class: 'hint' }, 'The best ten can be watched from every side, with what the robot does second by second.')].filter(Boolean);
  };
  await mount(app, page('Leaderboard', () => app.go('menu'), h('div', { class: 'body split' }, side, pane), btn('Drive a run', e => start(app, e.currentTarget), { cls: 'go big', ic: 'play' }), 'boards')); if (!getSpec(prefs.robot)) prefs.robot = allSpecs()[0].id; return load();
}

function rules(app, conf) {
  const li = (b, t) => h('li', {}, h('b', {}, b + ' '), t);
  return [h('ul', { class: 'bdrules' }, li('Each robot has its own lists.', 'You are on each of them once, with your best run.'), li('The same for everybody:', 'you drive alone, from the same place, on the same field, with the same luck. Official HIVE balance, fouls on.'),
    li('Full match:', 'AUTO runs the routine you chose, then you drive for two minutes. Your points count. Points that your fouls would give to the other side are taken off.'), li(`Race to ${TIPS} TIPS:`, 'no AUTO. The clock runs from the start signal until your HIVE has tipped for the third time. Every foul point costs one second.'),
    li('Allowed:', 'auto-aim, the FLOWER helper, field centric driving, every camera, keyboard, controller and touch.'), li('Does not count:', 'a run with a pause, a RED CARD, or on a device that is too slow and plays in slow motion (below 95 % of real speed).'),
    li('A new round', 'starts when an update changes how robots drive, or with a new season. The old lists stay readable.')), h('h3', { class: 'bdh' }, 'Is it fair?'),
  h('p', {}, 'Every run that is sent is played again from its inputs before it gets on a list. So every result is really possible, and nobody can type one in. What this cannot show is who gave the inputs: a program could have, or a page that was changed to run slowly. If a run looks wrong to you, watch it and tell us.'),
  h('h3', { class: 'bdh' }, 'What is public'), h('p', {}, 'Runs are sent as a post on GitHub. Your GitHub name, the robot, the result, the date, your inputs and the team number you typed can be seen by everybody. Without a GitHub account your best runs stay on this device.'), conf.repo.length > 1 && h('p', {}, out(Net.answers(conf), 'Answers to your runs'), ' and ', out(Net.removal(conf), 'take my runs off the lists'), ', both on GitHub.')].filter(Boolean);
}
