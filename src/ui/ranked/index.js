// Climb, the ladder against AI drivers (ranked against people: ui/online/hub.js): where you stand, the next match, the graph, the robots, the logbook and the rules. One tap plays.
import { h, btn, segmented, select, page, sheet, show, styles, standCard, versus, chanceBar, graph, badge, signed, pct, day, record, outcome, how, station, tierText, TIERS, robotName, prefs, savePrefs, allSpecs, scoreCard } from './kit.js';
import * as Store from '../../ranked/store.js';
import { seasonEnd } from '../../ranked/book.js';
import { tier } from '../../ranked/rating.js';
import { chance, reasons } from '../../ranked/match.js';
import { RANGE } from '../../ranked/scale.js';
import { decode, SIM, OLD } from '../../ranked/replay.js';
import { copy, saveFile, pickFile } from '../progress/kit.js';
import { withVariant, getSpec } from '../../render/assets.js';
import { nextMatch, mine, play } from './session.js';
import { after } from './after.js';
import { share } from './card.js';

const V = { tab: 'line' };
export const status = () => { const S = Store.standing(); return S.tier.placed ? `${S.tier.rating}` : S.total.n ? `Placement ${S.tier.done} of 5` : null; };
const start = app => { styles(); play(app, { over: (o, p) => after(app, p, o, { next: () => start(app), home: () => open(app) }), back: left => open(app, left) }); };

export async function open(app, left = null) {
  const lost = await Store.sweep(), S = Store.standing(), n = nextMatch(S), me = mine(app), log = lines(S), pane = h('div', { class: 'pane scroll' });
  const news = left ? note(leftText(S, left)) : lost.length ? note(lost.some(x => x.counted) ? 'The page closed during a Climb match, for the second time in ten matches. It counts as a loss.' : 'The page closed during a Climb match. That can happen, so it does not count. If it happens again within ten matches, it counts as a loss.') : null;
  const draw = () => pane.replaceChildren(segmented('Show', [['line', 'Rating'], ['bots', 'Robots'], ['log', 'Matches'], ['rules', 'Rules']], V.tab, v => { V.tab = v; draw(); pane.scrollTop = 0; }), ...TABS[V.tab](app, S, log));
  const robot = select('Your robot', allSpecs().map(s => [s.id, s.name]), prefs.robot, v => { prefs.robot = v; savePrefs(); app.preload?.(v); side.replaceChildren(...board()); }), auto = select('Your AUTO routine', (app.autos || []).map(a => [a.id, a.name]), me.auto, v => { prefs.setup.auto = v; savePrefs(); });
  const edge = S.me.r > RANGE[1] + 40 ? 'These are the strongest AI drivers there are.' : S.me.r < RANGE[0] - 40 ? 'These are the gentlest AI drivers there are.' : null, board = () => [versus(n, { name: robotName(prefs.robot) }), chanceBar(chance(S.me, n)), edge && h('p', { class: 'hint' }, edge)].filter(Boolean), side = h('div', { class: 'rk-next' }, board()); draw();
  return show(app, page('Climb', () => app.go('menu'), h('div', { class: 'body split' }, h('section', { class: 'now' }, news, standCard(S), side, h('div', { class: 'two' }, robot, auto)), pane), btn(S.tier.placed || S.games ? 'Play the next match' : 'Play the first match', () => start(app), { cls: 'go big', ic: 'play' }), 'rank'));
}
const note = t => h('p', { class: 'rk-note', role: 'status' }, t);
const leftText = (S, id) => { const l = S.log.find(x => x.id === id); return l ? `You left, so the match counts as a loss: ${l.games < 5 ? 'one placement match' : signed(l.d) + ' points'}.` : 'You left the match.'; };
/** the log with its matches and a few words for the graph */
const lines = S => { const by = new Map(Store.get().matches.map(m => [m.id, m])); return S.log.map(l => { const m = by.get(l.id); return { ...l, m, at: m.at, what: `${outcome(m).toLowerCase()} ${m.you}-${m.opp}, ${how(m) ? how(m) + ', ' : ''}${day(m.at)}` }; }); };
const tbl = (cls, head, rows) => h('table', { class: 'tbl grid ' + cls }, h('thead', {}, h('tr', {}, head.map(t => h('th', { scope: 'col' }, t)))), h('tbody', {}, rows.map(r => h('tr', {}, r.map((c, i) => h(i ? 'td' : 'th', i ? {} : { scope: 'row' }, c))))));
const sub = t => h('h3', { class: 'rk-h' }, t);

const TABS = {
  line(app, S, log) {
    const fact = (k, v, small) => h('div', {}, h('dt', {}, k), h('dd', {}, v, small && h('small', {}, ' ' + small))), w = S.bestWin, end = day(seasonEnd(S.season) - 1, { day: 'numeric', month: 'long' });
    return [graph(log), h('dl', { class: 'mstats' }, fact('This season', record(S.now), S.now.n ? 'won-lost' : ''), fact('Wins in a row', String(S.streak), S.bestStreak > S.streak ? `best ${S.bestStreak}` : ''), S.peak != null && fact('Highest rating', String(Math.round(S.peak)), S.best.name), w && fact('Best win', `${w.you}-${w.opp}`, `against ${Math.round(w.foe)}`)),
      sub(`Season ${S.season}`), h('p', { class: 'hint' }, `It runs until ${end}. Then every rating moves a quarter of the way back to 1500 and five placement matches start the new season. Taking a break costs nothing: your rating waits for you, it only becomes less certain.`),
      S.seasons.length ? tbl('rk-tbl', ['Season', 'Rating', 'Won-lost', 'Division'], S.seasons.slice().reverse().map(s => [String(s.n), s.tier == null ? 'None' : String(s.r), record(s), s.tier == null ? 'Not placed' : TIERS[s.tier][0]])) : null].filter(Boolean);
  },
  bots(app, S) {
    const mineR = Object.entries(S.robots).sort((a, b) => b[1].n - a[1].n), vs = Object.entries(S.vs).sort((a, b) => b[1].n - a[1].n); if (!mineR.length) return [h('p', { class: 'hint' }, 'After your first match, every robot you drive gets its own rating here, and you see how you do against each robot.')];
    return [sub('You with each robot'), tbl('rk-tbl', ['Robot', 'Rating', 'Won-lost'], mineR.map(([id, r]) => [robotName(id), r.n < 5 ? `${Math.max(0, 5 - r.n)} more to rate` : `${Math.round(r.r)} \u00b1 ${Math.round(1.96 * r.rd)}`, record(r)])), h('p', { class: 'hint' }, 'A robot’s own rating counts only the matches you drove with it. It does not change your division.'), sub('You against each robot'), tbl('rk-tbl', ['Robot', 'Matches', 'Won-lost'], vs.map(([id, r]) => [robotName(id), String(r.n), record(r)]))];
  },
  log(app, S, log) {
    if (!log.length) return [h('p', { class: 'hint' }, 'Your Climb matches are listed here.')];
    return [h('div', { class: 'recs' }, log.slice().reverse().slice(0, 100).map(l => h('button', { type: 'button', class: 'rec', onclick: () => detail(app, l, S) }, h('span', { class: 'no' }, outcome(l.m)), h('span', { class: 'team' }, h('b', {}, `Against ${l.m.opps.map(o => robotName(o.robot)).join(' and ')}`), h('small', {}, [`with ${robotName(l.m.robot)}`, day(l.at), how(l.m), l.m.pace && `${pct(l.m.pace)} speed`].filter(Boolean).join(', '))), h('span', { class: 'n' }, h('b', {}, `${l.m.you}-${l.m.opp}`), h('small', {}, `expected ${pct(l.p)}`)), h('span', { class: 'n' }, h('b', {}, signed(l.d)), h('small', {}, 'points'))))), S.total.n > log.length && h('p', { class: 'hint' }, `${S.total.n - log.length} older matches are counted, but not listed.`)].filter(Boolean);
  },
  rules(app) {
    const li = (b, t) => h('li', {}, h('b', {}, b + ' '), t);
    return [h('ul', { class: 'rk-rules' }, li('Same for everybody.', 'Official HIVE balance, fouls on, full match. AUTO runs the routine you chose; you cannot skip it or drive it.'),
      li('Allowed:', 'auto-aim, the FLOWER helper, the intake that stops when full, field centric driving, every camera, keyboard, controller and touch. Real robots have these helpers too, and without them a phone would have no fair chance.'),
      li('Your opponents', 'are AI drivers with a measured strength: their ratings come from thousands of simulated matches against each other. They have good and bad days, as people do.'),
      li('Win, tie or loss', 'is all that counts, as in the real ranking. The margin does not matter, so nobody has to run up a score. A RED CARD is a loss.'),
      li('Leaving', 'counts as a loss, and you are asked first. Pausing is fine.'), li('A closed page or a crash', 'does not count, once in ten matches. After that it is a loss.'), li('A slow device:', 'below 60 % of real speed a match does not count, because slow motion is easier. Below 90 % the logbook shows the speed.'),
      li('One match is offered at a time.', 'It stays until you play it.')), sub('Where this lives'),
    h('p', { class: 'hint' }, 'Your rating is stored on this device only, and a determined person could edit it. So it is for you, not for a public list. Every match can be saved as a proof: it holds the seed and your inputs, and playing it again gives exactly the same match. Matches against real people are under Ranked, with a rank of their own.'),
    h('div', { class: 'rk-row' }, btn('Save a copy', () => saveFile('scrimyard-ranked.json', Store.copyText(), 'application/json'), { cls: 'flat' }), btn('Load a copy', () => pickFile('.json,application/json', t => { try { const n = Store.loadCopy(t); app.notice(n ? `${n} ${n === 1 ? 'match' : 'matches'} added.` : 'Nothing new in this file.'); open(app); } catch (e) { app.notice(e.message); } }), { cls: 'flat' }), btn('Check a proof', () => paste(app), { cls: 'flat' }), btn('Start over', () => wipe(app), { cls: 'flat' }))];
  },
};
function wipe(app) { const done = sheet('Delete your Climb logbook?', [h('p', {}, 'All Climb matches, ratings and seasons on this device are deleted. This cannot be undone. Save a copy first if you are not sure.')], [btn('Delete it', () => { Store.reset(); done(); open(app); }, { cls: 'flat' }), btn('Keep it', () => done(), { cls: 'go' })]); }

/** One match: what happened to the rating, and its replay. */
async function detail(app, l, S) {
  const m = l.m, code = Store.tape(m.id), T = { ...S, tier: S.tier }, before = { ...l.before }, res = h('div', { class: 'rk-check', role: 'status' });
  const film = m.how === 'played' && await app.replays?.recordButton({ at: m.at, you: m.you, opp: m.opp }, () => {}, !code).catch(() => null), watch = film || code && btn('Watch', async () => { if (res.busy) return; res.busy = true; try { const { fromTape } = await import('../replay/share.js'); let job; const gone = setInterval(() => { if (!res.isConnected) { clearInterval(gone); job?.stop(); } }, 500), f = await fromTape(app, code, res, j => { job = j; }); clearInterval(gone); if (res.isConnected) { done(); app.replays.watch(f, {}); } } catch (e) { if (!e.stopped) res.replaceChildren(h('p', {}, e.message)); } finally { res.busy = false; } }, { cls: 'go', ic: 'play' });
  const names = { [m.side.slice(0, -1)]: `${robotName(m.robot)} (you) and ${robotName(m.partner.robot)} ${m.partner.rating}`, [m.side.startsWith('red') ? 'blue' : 'red']: m.opps.map(o => `${robotName(o.robot)} ${o.rating}`).join(' and ') };
  const done = sheet(`${outcome(m)} ${m.you}-${m.opp}, ${how(m) ? how(m) + ', ' : ''}${day(m.at)}`, [h('p', {}, h('b', {}, 'Red: '), names.red, h('br'), h('b', {}, 'Blue: '), names.blue), h('p', { class: 'rk-num' }, h('strong', {}, signed(l.d)), h('span', {}, `from ${Math.round(l.before.r)} to ${Math.round(l.after.r)}`)), h('ul', { class: 'rk-why' }, reasons({ before, after: l.after, score: m.score, p: l.p, games: l.games, how: m.how, card: how(m) === 'RED CARD', m }).map(t => h('li', {}, t))), code ? h('p', { class: 'hint' }, `The proof is ${Math.round(code.length / 1000)} kB of text: seed, robots and your inputs.`) : h('p', { class: 'hint' }, m.how === 'played' ? 'The proofs of the last five matches are kept.' : 'There is no proof of a match that did not end.'), res],
    [watch, code && btn('Save the proof', () => saveFile(`scrimyard-ranked-${m.id}.txt`, code), { cls: 'flat' }), code && btn('Check it', () => check(app, code, res), { cls: 'flat' }), btn('Share', () => share({ m, line: l, T: { ...T, tier: tierAt(l) } }), { cls: watch ? 'flat' : 'go' })].filter(Boolean));
}
const tierAt = l => tier(l.after.r, l.games + 1);
function paste(app) { const t = h('textarea', { class: 'pgcode', rows: '5', 'aria-label': 'Text of the proof', placeholder: 'SR1.' }), res = h('div', { class: 'rk-check', role: 'status' }); sheet('Check a proof', [h('p', {}, 'Paste the proof of a Climb match. The match is played again on your device, and you see whether the result is real.'), t, res], [btn('Load a file', () => pickFile('.txt,text/plain', x => { t.value = x; }), { cls: 'flat' }), btn('Check it', () => check(app, t.value, res), { cls: 'go' })]); }
/** Play a match again in the background and compare. */
async function check(app, code, box) {
  if (box.busy) return; const say = (...k) => box.replaceChildren(h('p', {}, k)); let rep; try { rep = await decode(code); } catch (e) { return say(e.message); }
  if (rep.sim !== SIM) return say(rep.sim > SIM ? 'This match was played with a newer version of the game. Reload the page to get it.' : OLD);
  const specs = []; for (const r of rep.cfg.robots) { const s = withVariant(getSpec(r.robot), r.variant); if (!s) return say('This game does not have the robot of that match: ' + r.robot); specs.push([r.robot + '/' + (r.variant || ''), JSON.parse(JSON.stringify(s))]); }
  box.busy = true; const bar = h('i', { style: { width: '0%' } }); box.replaceChildren(h('p', {}, 'Playing the match again'), h('div', { class: 'rk-bar' }, bar)); let w; const end = (...k) => { box.busy = false; w?.terminate(); say(...k); };
  try { w = new Worker(new URL('../../ranked/worker.js', import.meta.url), { type: 'module' }); } catch { return end('This browser cannot play it again in the background.'); }
  w.onerror = () => end('This browser cannot play it again in the background.'); const gone = setInterval(() => { if (!box.isConnected) { clearInterval(gone); w.terminate(); } }, 1000);
  w.onmessage = ({ data: d }) => { if (d.f != null) bar.style.width = `${Math.round(d.f * 100)}%`; else if (d.err) end('It could not be played: ' + d.err); else if (d.out.ok) end(h('b', {}, 'Same match. '), `${d.out.result.red}-${d.out.result.blue}, and every robot and ball ends in the same place.`); else end(h('b', {}, 'Not the same match. '), `It gives ${d.out.result.red}-${d.out.result.blue} here instead of ${rep.result.red}-${rep.result.blue}${d.out.at ? `, and differs from second ${Math.round(d.out.at)} on` : ''}. It was changed, or this browser computes a little differently.`); };
  w.postMessage({ rep, fieldData: app.fieldData, specs, rapier: import.meta.resolve ? import.meta.resolve('rapier') : new URL('../../../vendor/rapier.mjs', import.meta.url).href });
}
