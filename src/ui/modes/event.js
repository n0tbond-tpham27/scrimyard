// Event mode screens: new event, qualification, ALLIANCE selection, playoffs, final result.
import { h, btn, icon, segmented, show, page, sheet, scoreCard, statList, resultsWith, launch, autoSelect, seats, robotName, getSpec, allSpecs, mySpec, prefs, LEVEL, colour, other } from './common.js';
import * as E from '../../modes/event.js';
import * as Rec from '../../modes/records.js';
import { compactMatch, winnerOf } from '../../modes/summary.js';
import { withVariant } from '../../render/assets.js';

let tab = 'rank', timer = 0, chosen = null;
const setup = { size: 12, difficulty: 'regional' };
const save = ev => Rec.saveEvent(ev);
const num = t => t.number || (t.you ? '' : '?'), label = t => t.you ? 'You' : t.name;
const teamTag = (t, extra) => h('span', { class: 'team' + (t.you ? ' me' : '') }, h('b', {}, label(t)), h('small', {}, [num(t), robotName(t.robot), extra].filter(Boolean).join(', ')));

export function open(app) { const ev = Rec.loadEvent(); if (ev && ev.teams.every(t => getSpec(t.robot))) try { return home(app, ev); } catch (e) { console.warn('saved event', e); } return fresh(app); } // a damaged event must not lock the screen
/** One line for a menu: what is waiting in the saved event, or null. */
export function status() { const ev = Rec.loadEvent(); if (!ev) return null; if (ev.stage === 'quals') { const r = E.standings(ev).find(x => x.id === ev.you); return r.n ? `Ranked ${r.rank} of ${ev.teams.length}` : 'Ready for match 1'; } return { selection: 'ALLIANCE selection', playoffs: 'Playoffs', done: 'Finished' }[ev.stage]; }

function fresh(app) {
  clearTimeout(timer); const robots = allSpecs();
  const start = () => { const ev = E.createEvent({ seed: Math.random() * 2 ** 31 | 0, size: setup.size, difficulty: setup.difficulty, robots: robots.map(s => s.id), player: { number: prefs.number, robot: prefs.robot } }); ev.variant = prefs.variant[prefs.robot] || ''; save(ev); home(app, ev); };
  const pick = h('select', { onchange: () => { prefs.robot = pick.value; } }, robots.map(s => h('option', { value: s.id }, s.name))); pick.value = prefs.robot;
  return show(app, page('New event', () => app.go('menu'), h('div', { class: 'body narrow scroll' },
    h('p', { class: 'lead' }, `Five qualification matches, then ALLIANCE selection and double elimination playoffs. Expect 20 to 30 minutes of driving. You can stop and come back.`),
    h('label', { class: 'field' }, h('span', { class: 'lab' }, 'Your robot for the whole event'), pick),
    segmented('Level of the other teams', Object.entries(E.DIFFICULTY).map(([k, d]) => [k, d.name]), setup.difficulty, v => { setup.difficulty = v; }),
    segmented('Size', E.SIZES.map(n => [n, `${n} teams`]), setup.size, v => { setup.size = +v; })), btn('Start event', start, { cls: 'go big' }), 'evnew'));
}

// ---- playing --------------------------------------------------------------------------------------------------------
const specOf = (ev, t) => t.you ? withVariant(getSpec(t.robot), ev.variant) : getSpec(t.robot);
const isNow = (ev, m) => E.current(ev) === m;
const title = (ev, m) => ev.stage === 'quals' ? `Match ${m.n}` : m.round === 'Final' ? `Final ${m.n - ev.playoffs.find(x => x.round === 'Final').n + 1}` : `Playoff ${m.n}`;
/** Run the match for real, driving it or watching it. */
function run(app, ev, m) {
  while (!isNow(ev, m)) E.simulate(ev); save(ev);
  const T = E.teamsIn(ev, m), yours = E.isYours(ev, m), list = ['red', 'blue'].flatMap(a => T[a].map((id, i) => ({ id, spec: specOf(ev, ev.teams[id]), alliance: a, slot: i + 1, bot: ev.teams[id].you ? null : { level: ev.teams[id].level, style: 'offense' }, plate: ev.teams[id].number || null }))), robots = seats(list);
  launch(app, { mode: 'match', robots, seed: Math.random() * 1e9 | 0, watch: !yours, title: title(ev, m), onLeave: () => home(app, ev),
    onEnd: s => {
      const r = compactMatch(s.sim), cards = {}; for (const [i, c] of Object.entries(r.cards)) cards[robots[i].id] = c; const t = title(ev, m), res = E.record(ev, m, r, { how: yours ? 'you' : 'watched', cards }); ev.last = { t, res, yours, T }; save(ev);
      const next = btn(ev.stage === 'done' ? 'See the result' : 'Back to the event', () => home(app, ev), { cls: 'go' }); let note = '';
      if (yours) { Rec.addMatch(Rec.entryFrom(s.sim, s.me, { kind: 'event', label: t, stats: s.stats })); if (res.dq?.includes(ev.you)) note = 'Red card: this match counts as 0 for you.'; else if (m.games && !m.winner) note = 'A tie. Playoff matches are replayed until somebody wins.'; return resultsWith(app, s, [next], note); }
      return h('main', { class: 'screen results dark' }, h('div', { class: 'res one' }, scoreCard(r, names(ev, T), null), h('div', { class: 'bar' }, next)));
    } });
}
const names = (ev, T) => ({ red: T.red.map(id => label(ev.teams[id])), blue: T.blue.map(id => label(ev.teams[id])) });
const openCard = (ev, m, res) => { const T = m.red.length ? m : { red: ev.alliances[m.red].teams, blue: ev.alliances[m.blue].teams }; sheet(m.red.length ? `Match ${m.n}` : `Playoff ${m.n}`, scoreCard(res, names(ev, T), T.red.includes(ev.you) ? 'red' : T.blue.includes(ev.you) ? 'blue' : null)); };

// ---- home -----------------------------------------------------------------------------------------------------------
function home(app, ev) { clearTimeout(timer); return ({ quals, selection, playoffs, done }[ev.stage])(app, ev); }
const kill = (app, ev) => sheet('Drop this event?', h('p', {}, 'The schedule, ranking and results of this event are deleted. Your match history stays.'), [btn('Drop event', () => { Rec.dropEvent(); document.querySelector('#ui > .veil')?.remove(); fresh(app); }, { cls: 'go' })]);
const drop = (app, ev) => btn('Drop event', () => kill(app, ev), { cls: 'flat' });

const versus = (ev, T, foot) => h('div', { class: 'versus' }, ['red', 'blue'].map(a => h('div', { class: a }, h('span', { class: 'who' }, colour(a)), T[a].map(id => teamTag(ev.teams[id], !ev.teams[id].you && LEVEL[ev.teams[id].level])))), foot);
const lastLine = ev => { const l = ev.last; if (!l) return null; const a = l.yours, o = a && other(a), s = l.res; return h('p', { class: 'lastline' }, a ? [h('b', {}, `${l.t}: ${s[a].total > s[o].total ? 'won' : s[a].total < s[o].total ? 'lost' : 'tied'} ${s[a].total} to ${s[o].total}.`), ev.stage === 'quals' || l.t.startsWith('Match') ? ` ${s.dq?.includes(ev.you) ? 0 : s[a].rp} ranking points.` : ''] : `${l.t}: ${s.red.total === s.blue.total ? 'tied' : colour(winnerOf(s)) + ' won'} ${Math.max(s.red.total, s.blue.total)} to ${Math.min(s.red.total, s.blue.total)}.`); };

function rankTable(ev) {
  const rows = E.standings(ev), th = (t, full) => h('th', { scope: 'col', title: full }, t);
  return h('table', { class: 'tbl grid ranks' }, h('thead', {}, h('tr', {}, th('', 'Rank'), th('Team'), th('RS', 'Ranking score: average ranking points'), th('Points', 'Average points without fouls'), h('th', { scope: 'col', class: 'wide' }, 'Tips'), h('th', { scope: 'col', class: 'wide' }, 'AUTO'), th('W-L-T'))),
    h('tbody', {}, rows.map(r => h('tr', { class: r.id === ev.you ? 'me' : '' }, h('td', {}, String(r.rank)), h('th', { scope: 'row' }, teamTag(ev.teams[r.id])), h('td', {}, r.n ? r.rs.toFixed(2) : '0'), h('td', {}, r.n ? r.pts.toFixed(0) : '0'), h('td', { class: 'wide' }, r.n ? r.tips.toFixed(1) : '0'), h('td', { class: 'wide' }, r.n ? r.auto.toFixed(0) : '0'), h('td', {}, `${r.w}-${r.l}-${r.t}`)))));
}
function matchRow(app, ev, m) {
  const mine = [...m.red, ...m.blue].includes(ev.you), t = a => h('span', { class: `pair ${a}` }, m[a].map(id => h('i', {}, label(ev.teams[id])))), res = m.res, inner = [h('b', { class: 'no' }, String(m.n)), t('red'), h('span', { class: 'sc' }, res ? [h('b', { class: res.red.total >= res.blue.total ? 'w' : '' }, String(res.red.total)), h('b', { class: res.blue.total >= res.red.total ? 'w' : '' }, String(res.blue.total))] : 'vs'), t('blue')];
  return res ? h('button', { type: 'button', class: 'mrow' + (mine ? ' me' : ''), 'aria-label': `Match ${m.n}, red ${res.red.total}, blue ${res.blue.total}. Show the card`, onclick: () => openCard(ev, m, res) }, inner) : h('div', { class: 'mrow' + (mine ? ' me' : '') }, inner);
}
function quals(app, ev) {
  const up = E.upcoming(ev), next = up.at(-1), yours = next && E.isYours(ev, next), before = yours ? up.slice(0, -1) : [], played = ev.quals.filter(m => m.res && E.isYours(ev, m)).length;
  if (!ev.quals[0].res) tab = 'list'; else if (tab === 'list' && !ev.seen) tab = 'rank'; ev.seen = !!ev.quals[0].res; const side = h('div', { class: 'pane scroll' }); const fill = () => side.replaceChildren(segmented('Show', [['rank', 'Ranking'], ['list', 'Schedule']], tab, v => { tab = v; fill(); }), tab === 'rank' ? h('div', {}, h('p', { class: 'hint' }, 'RS is the ranking score: the average of ranking points per match.'), rankTable(ev)) : h('div', { class: 'mlist' }, ev.quals.map(m => matchRow(app, ev, m)))); fill();
  const main = h('div', { class: 'now' }, lastLine(ev),
    yours ? [h('h3', {}, `Your match ${played + 1} of ${E.ROUNDS}`), h('p', { class: 'hint' }, `Match ${next.n} of ${ev.quals.length} at this event. You are ${colour(yours)} ${next[yours].indexOf(ev.you) + 1}.`), versus(ev, next), autoSelect(app)] : [h('h3', {}, 'You are done with qualification'), h('p', { class: 'hint' }, `${up.length} ${up.length === 1 ? 'match' : 'matches'} without you to go.`)],
    before.length && yours ? h('div', { class: 'before' }, h('p', { class: 'hint' }, before.length === 1 ? 'One match comes first. Watch it, or start yours and it is played in the background.' : `${before.length} matches come first. Watch the next one, or start yours and they are played in the background.`), btn(`Watch match ${before[0].n}`, () => run(app, ev, before[0]), { cls: 'flat' })) : null);
  return show(app, page(`Event, ${E.DIFFICULTY[ev.difficulty].name}`, () => app.go('menu'), h('div', { class: 'body split' }, main, side),
    [drop(app, ev), yours ? btn('Play match ' + next.n, () => run(app, ev, next), { cls: 'go big', ic: 'play' }) : btn('Finish qualification', () => { while (ev.stage === 'quals') E.simulate(ev); ev.last = null; save(ev); home(app, ev); }, { cls: 'go big' })], 'event'));
}

// ---- ALLIANCE selection ---------------------------------------------------------------------------------------------
const allianceList = (ev, turn) => h('ol', { class: 'alliances' }, [...Array(ev.sel.n)].map((_, i) => { const a = ev.alliances[i], lead = !a && i === ev.alliances.length ? E.unpicked(ev)[0] : null; return h('li', { class: a ? '' : lead != null ? 'turn' : 'empty' }, h('b', { class: 'no' }, String(i + 1)), h('span', {}, a ? a.teams.map(id => teamTag(ev.teams[id])) : lead != null ? [teamTag(ev.teams[lead]), h('small', { class: 'wait' }, lead === ev.you ? 'Your pick' : ev.sel.invite ? `asks ${ev.sel.invite.to === ev.you ? 'you' : label(ev.teams[ev.sel.invite.to])}` : 'is choosing')] : null)); }));
function selection(app, ev) {
  const st = E.selectionState(ev), rank = id => ev.ranks.indexOf(id) + 1, last = ev.sel.log.at(-1), T = id => label(ev.teams[id]);
  const news = last && h('p', { class: 'lastline' }, last.yes ? `${T(last.to)} joined${last.from === ev.you ? ' you' : ' ' + T(last.from)}.` : `${T(last.to)} declined ${last.from === ev.you ? 'you' : T(last.from)}.`);
  let foot, right; const go = f => { f(); if (ev.stage !== 'selection') ev.last = null; save(ev); home(app, ev); };
  if (st === 'pick') {
    const can = E.canInvite(ev).sort((a, b) => ev.own[b] - ev.own[a]), rows = E.standings(ev); if (!can.includes(chosen)) chosen = can[0];
    const b = btn('', () => { const to = chosen; go(() => E.invite(ev, to)); }, { cls: 'go big' }), set = id => { chosen = id; b.lastChild.textContent = 'Invite ' + T(id); for (const x of list.children) x.setAttribute('aria-pressed', +x.dataset.id === id); };
    const list = h('div', { class: 'picklist' }, can.map(id => { const r = rows.find(x => x.id === id), t = ev.teams[id]; return h('button', { type: 'button', class: 'pickrow', 'data-id': id, onclick: () => set(id) }, h('span', { class: 'no' }, String(rank(id))), teamTag(t), h('span', { class: 'n' }, h('b', {}, ev.own[id].toFixed(0)), h('small', {}, 'own points')), h('span', { class: 'n' }, h('b', {}, r.rs.toFixed(1)), h('small', {}, 'RS'))); }));
    set(chosen); foot = b; right = [h('p', { class: 'hint' }, 'Own points: what this team seems to add to an ALLIANCE per match, worked out from every qualification score. A team that would lead its own ALLIANCE may say no.'), list];
  } else if (st === 'invited') {
    const f = ev.sel.invite.from, lead = E.unpicked(ev).indexOf(ev.you) < ev.sel.n - ev.alliances.length;
    right = h('div', { class: 'offer' }, h('h3', {}, `${T(f)} wants you`), teamTag(ev.teams[f], `ranked ${rank(f)}, ${ev.own[f].toFixed(0)} own points`), h('p', {}, lead ? 'If you decline, nobody else can invite you. You would lead your own ALLIANCE and choose a partner when it is your turn.' : 'If you decline, nobody else can invite you, and you only play on if you still move up to lead an ALLIANCE.'));
    foot = [btn('Decline', () => go(() => E.answer(ev, false)), { cls: 'flat' }), btn('Accept', () => go(() => E.answer(ev, true)), { cls: 'go big' })];
  } else { right = h('p', { class: 'hint' }, 'The lead of each ALLIANCE invites one partner, in ranking order.'); foot = btn('Skip ahead', () => go(() => { while (ev.stage === 'selection' && E.selectionState(ev) === 'bots') E.selectionStep(ev); }), { cls: 'go big' }); }
  const p = show(app, page('ALLIANCE selection', () => app.go('menu'), h('div', { class: 'body split' }, h('div', { class: 'now' }, h('p', { class: 'hint' }, `You finished ${rank(ev.you)} of ${ev.teams.length}.`), allianceList(ev), news), h('div', { class: 'pane scroll' }, right)), foot, 'event select'));
  if (st === 'bots') timer = setTimeout(() => { if (app.screen === 'mode' && document.querySelector('.mode.select')) go(() => E.selectionStep(ev)); }, 1500); return p;
}

// ---- playoffs -------------------------------------------------------------------------------------------------------
function bracket(ev) {
  const now = E.current(ev), mine = E.yourAlliance(ev), src = s => s[0] === 'A' ? `ALLIANCE ${s[1]}` : `${s[0] === 'W' ? 'Winner' : 'Loser'} of ${s[1]}`;
  const line = (m, a) => { const i = m[a], g = m.games.at(-1); return h('span', { class: `${a}${m.winner === a ? ' w' : ''}${i === mine && i != null ? ' me' : ''}` }, h('i', {}, i == null ? src(m.from[a === 'red' ? 0 : 1]) : `ALLIANCE ${i + 1}`), h('b', {}, g ? String(g[a].total) : '')); };
  const box = m => h(m.games.length ? 'button' : 'div', { class: `bm m${m.n}${m === now ? ' now' : ''}`, type: m.games.length ? 'button' : null, onclick: m.games.length ? () => openCard(ev, m, m.games.at(-1)) : null, 'aria-label': m.games.length ? `Playoff ${m.n}, show the card` : null }, h('small', {}, `${m.n}. ${m.round}${m.side ? ', ' + m.side.toLowerCase() : ''}${m.games.length > 1 ? `, game ${m.games.length}` : ''}`), line(m, 'red'), line(m, 'blue'));
  return h('div', { class: 'bracket' }, ev.playoffs.filter(m => !(m.skip && (ev.stage === 'done' || m.n === 7 && !m.games.length))).map(box));
}
function playoffs(app, ev) {
  const m = E.current(ev), yours = E.isYours(ev, m), mine = E.yourAlliance(ev), out = mine < 0 || E.placeOf(ev, mine), T = E.teamsIn(ev, m), loss = mine >= 0 && !out && ev.playoffs.some(x => x.winner && x[other(x.winner)] === mine);
  const all = () => { do E.simulate(ev); while (ev.stage === 'playoffs' && (out || !E.isYours(ev, E.current(ev)))); ev.last = null; save(ev); home(app, ev); };
  const now = h('div', { class: 'now' }, lastLine(ev), h('h3', {}, title(ev, m)), h('p', { class: 'hint' }, out ? mine < 0 ? 'Nobody picked you this time. The playoffs go on without you.' : `Your ALLIANCE is out, in place ${out}.` : yours ? loss ? 'You have lost once. Lose again and you are out.' : 'Win to stay in the upper bracket.' : 'Your ALLIANCE waits for this one.'), versus(ev, T), yours && autoSelect(app));
  return show(app, page('Playoffs', () => app.go('menu'), h('div', { class: 'body split' }, now, h('div', { class: 'pane scroll' }, bracket(ev))),
    yours ? [drop(app, ev), btn('Play ' + title(ev, m).toLowerCase(), () => run(app, ev, m), { cls: 'go big', ic: 'play' })] : [btn('Watch', () => run(app, ev, m), { cls: 'flat' }), btn(out ? 'Go to the result' : 'Play it in the background', all, { cls: 'go big' })], 'event'));
}
function done(app, ev) {
  const c = ev.alliances[ev.champion], mine = E.yourAlliance(ev), place = E.placeOf(ev, mine), r = E.standings(ev).find(x => x.id === ev.you), won = ev.champion === mine;
  const games = [...ev.quals.filter(m => m.res?.how === 'you').map(m => ({ s: m.res, a: m.red.includes(ev.you) ? 'red' : 'blue' })), ...ev.playoffs.flatMap(m => (m.games || []).filter(g => g.how === 'you').map(g => ({ s: g, a: m.red === mine ? 'red' : 'blue' })))], best = Math.max(0, ...games.map(g => g.s[g.a].total)), wins = games.filter(g => winnerOf(g.s) === g.a).length;
  return show(app, page(won ? 'You won the event' : 'Event finished', () => app.go('menu'), h('div', { class: 'body split' }, h('div', { class: 'now' },
    h('div', { class: 'champ' + (won ? ' me' : '') }, icon('cup', 44), h('div', {}, h('small', {}, `Winner, ALLIANCE ${ev.champion + 1}`), c.teams.map(id => teamTag(ev.teams[id])))),
    statList([['Your place', place ? `${place} of ${ev.sel.n}` : 'Not picked', place ? 'ALLIANCES' : ''], ['Qualification rank', `${r.rank} of ${ev.teams.length}`], ['Won', `${wins} of ${games.length}`, 'matches'], ['Best score', String(best)]])), h('div', { class: 'pane scroll' }, bracket(ev), rankTable(ev))),
    btn('New event', () => { Rec.dropEvent(); fresh(app); }, { cls: 'go big' }), 'event'));
}
