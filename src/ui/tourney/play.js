// Starts what is next in a tournament, and shows its result. The sessions are the ones of the game: the race and the match of the leaderboard, the drills, and Play together (ui/couch/) for people against each other.
// Whoever drives is not the owner of this device: `guest` keeps it out of records, licence, "Your driving" and the replays. Only the finals are kept as replays.
import { h, btn, prefs, seats, scoreCard, colour } from '../modes/common.js';
import { withVariant } from '../../render/assets.js';
import { compactMatch } from '../../modes/summary.js';
import { drillById, needsOpponent, medalFor } from '../../modes/drills.js';
import { seededDrill } from '../../progress/seeded.js';
import { stage as drillStage } from '../modes/drills.js';
import { raceClock } from '../raceClock.js';
import { redCard } from '../stats.js';
import { mountMark } from '../brand.js';
import { COLOURS } from '../../couch/crew.js';
import { GAMES } from '../../couch/games.js';
import { makePlay } from '../couch/play.js';
import { halves } from '../couch/keys.js';
import { table as driverTable, analyse } from '../couch/results.js';
import * as Couch from '../couch/store.js';
import * as S from '../../tourney/state.js';
import * as Store from '../../tourney/store.js';
import { runText } from '../../tourney/text.js';
import { nm, nms, roundOf, specOf } from './words.js';

const { AI } = S, spec = id => withVariant(specOf(id), prefs.variant[specOf(id).id]), tell = (app, T) => { if (!Store.save(T)) app.notice('This browser does not let the game save anything. The tournament lasts until you close the page.'); };
/** At the end of a run or match: x again, if another tab has changed the tournament meanwhile. Null: there is no place for this result any more. */
const place = (app, T, x) => { if (!Store.renew(T)) return x; const y = S.same(T, x); if (!y) app.notice('This tournament was changed in another tab meanwhile. The result does not fit in any more.'); return y; };
/** The first TIP after the drivers took over, in seconds. from: when that was */
const firstTip = (m, a, from) => { const l = m.log.find(e => e.type === 'tip' && e.alliance === a && !e.auto && e.t >= from); return l ? Math.round((l.t - from) * 100) / 100 : null; };
const teleop = m => m.log.find(e => e.type === 'phase' && e.phase === 'teleop')?.t ?? 0, digest = st => st ? [st.shots, Math.min(st.makes, st.shots), st.got, st.fouls] : null;

/** When the race was over: the time of the last TIP that was needed, exact to one step of the physics. */
const thirdTip = m => m.log.filter(e => e.type === 'tip' && e.alliance === 'red')[S.TIPS - 1]?.t ?? null;
/** x: next(T). who: Map id → device. go: { home(tab), next() } */
export const start = (app, T, x, who, go) => { if (Store.renew(T)) return go.home(); /* another tab has gone on and nobody told this page, as after the browser's Back button: first show how things stand */ return x.run ? alone(app, T, x.run, go) : together(app, T, x, who, go); };

// ---- one person alone ------------------------------------------------------------------------------------------------------
function alone(app, T, run, go) {
  const w = T.opts.what, me = spec(S.robotOf(T, run.p)), seed = S.luck(T, run.r), base = { guest: true, title: 'Tournament', noRestart: true, seed, leaveLabel: 'Stop this run', onLeave: () => go.home() }; run.starts = (run.starts || 0) + 1; tell(app, T);
  const end = res => { const x = place(app, T, { run }); if (!x) return void go.home(); run = x.run; S.addRun(T, run, { ...res, at: Date.now() }); tell(app, T); return soloResult(app, T, run, go); };
  if (w === 'race' || w === 'full') return app.play({ ...base, mode: 'match', robots: [{ spec: me, alliance: 'red', slot: 1, controller: 'player' }], options: { hiveCalibration: 'official', driverAuto: false, ...(w === 'race' ? { race: { alliance: 'red', tips: S.TIPS } } : { playerAuto: prefs.setup.auto || 'preloads-leave' }) }, onReady: p => { if (w === 'race') raceClock(p, S.TIPS, () => thirdTip(p.sim.match) ?? (p.sim.match.phase === 'post' ? p.sim.match.elapsed : null)); },
    onEnd: p => { const m = p.sim.match, s = m.score.red, gave = m.score.blue.foulsFor, d = digest(p.stats.r[0]), card = redCard(p.sim, p.me), from = teleop(m), tips = s.tips, third = thirdTip(m), ft = firstTip(m, 'red', from);
      if (w === 'full') return end({ v: card ? 0 : Math.max(0, s.total - gave), ok: !card, t: 120, tips: s.tips, gave, card, d, ft }); const t = Math.round((third ?? m.elapsed) * 100) / 100, ok = third != null && !card; return end({ v: t + gave, ok, t, tips, gave, card, d, ft }); } }); // every point given away costs a second, as on the leaderboard
  const d = drillById(w), robots = [{ spec: me, alliance: 'red', slot: 1 }]; if (needsOpponent(d)) robots.push({ spec: specOf('gobilda-mecanum'), alliance: 'blue', slot: 1, bot: { level: d.defender ? 'worlds' : 'regional', style: 'defense' } }); let last = null;
  return app.play({ ...base, mode: 'practice', noReset: true, progress: 'drill', robots: seats(robots), options: { stage: false }, onReady: s => drillStage(app, s, seededDrill(d, seed) /* the same places for everybody in a round, whatever they did before */, r => { last = r; }), onEnd: s => { const r = last || s.drill.result(); return end({ v: r.value, t: r.time, ok: r.splits.every(x => x.ok) || d.mode === 'count', medal: medalFor(d, r.value), d: digest(s.stats.r[0]) }); } });
}
const bot = (kind, size = 90) => { const e = h('span', { class: 'chomp' }), k = mountMark(e, { size, variant: 'dark' }); setTimeout(() => k.play(kind).catch?.(() => {}), 350); return e; };
/** Buttons at the end: again, table, and on. */
const bar = (T, go, again) => h('div', { class: 'bar tnend' }, btn('Play it again', again, { ic: 'reset', cls: 'flat' }), btn('Table', () => go.home('table'), { cls: 'flat' }), btn(S.stage(T) === 'over' ? 'See the winner' : 'Next up', () => go.home('next'), { cls: 'go', ic: 'play' }));
const nth = n => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
function soloResult(app, T, run, go) {
  const res = run.res, rows = S.ranking(T), mine = rows.find(r => r.id === run.p), lead = rows[0], n = rows.filter(r => r.n).length, best = mine.best === res, first = lead.id === run.p;
  return h('main', { class: 'screen results dark' }, h('div', { class: 'res tnsolo' }, h('div', { class: 'tnbig' }, bot(first && best ? 'win' : 'chomp'), h('div', {}, nm(T, run.p, 'tnname'), h('strong', {}, res.card ? 'RED CARD' : runText(T, res)), res.card ? h('p', {}, 'A run with a RED CARD does not count.') : h('p', {}, T.opts.rounds > 1 && mine.n > 1 && !best ? `The best run is still ${runText(T, mine.best)}.` : mine.n > 1 ? 'The best run so far.' : '', ` ${nth(mine.rank)} of ${n} now.`))),
    h('div', { class: 'tnfacts' }, !first && lead.best && h('p', {}, 'In front: ', nm(T, lead.id), `, ${runText(T, lead.best)}`), res.gave > 0 && h('p', {}, T.opts.what === 'race' ? `Fouls cost ${res.gave} seconds.` : `Fouls cost ${res.gave} points.`)), bar(T, go, () => { run.res = null; S.sooner(T, { run }); tell(app, T); go.home('next'); })));
}

// ---- people against each other ---------------------------------------------------------------------------------------------
const together = (app, T, x, who, go) => {
  const L = S.lineup(T, x), tips = T.opts.game === 'tips', O = Couch.load(), H = halves(O.keys), robots = [], crews = [], bots = [], ids = [], level = T.opts.bots === 'none' ? 'rookie' : T.opts.bots, k = x.m ? x.m.n * 10 + (x.m.starts || 0) : 5000 + 10 * +x.s.id + x.s.games.length;
  const all = ['red', 'blue'].flatMap(a => L[a].filter(id => id !== AI)), helper = T.opts.robot || S.robotOf(T, all[S.luck(T, k + 1) % all.length]); // AI drivers get the same robot on both sides
  for (const a of ['red', 'blue']) { const seat = L[a].slice(); if (T.opts.size === 1 && T.opts.bots !== 'none') seat.push(AI); seat.forEach((id, i) => { if (id === AI) return bots.push({ spec: spec(helper), alliance: a, slot: i + 1, controller: 'bot', bot: { level, style: 'offense' } }); robots.push({ spec: spec(S.robotOf(T, id)), alliance: a, slot: i + 1, controller: 'player' }); ids.push(id); }); }
  ids.forEach((id, i) => { const d = who.get(id); crews.push({ players: [{ id, name: S.team(T, id).name, colour: COLOURS[i], dev: d.kind === 'pad' ? { kind: 'pad', index: d.index, id: d.id } : { kind: d.kind }, kb: d.kind === 'keys' && !d.alone ? H[d.half] : null, as: 'own', intake: 'score', turns: d.kind === 'keys' }] }); });
  if (x.m) x.m.starts = (x.m.starts || 0) + 1; for (const [id, d] of who) if (d) S.team(T, id).dev = d.key; tell(app, T);
  return app.play({ make: makePlay, near: true, fixed: true, guest: !x.s, mode: tips ? 'practice' : 'match', noReset: true, noRestart: true, title: 'Tournament', robots: [...robots, ...bots], seed: S.luck(T, k), options: { driverAuto: false, playerAuto: prefs.setup.auto }, couch: { robots: crews.length, sharp: crews.length < 3 ? crews.length : 0, crews, split: O.split, game: tips ? 'tips' : 'match', onSplit: v => Couch.store({ split: v }) },
    leaveLabel: 'Stop this match', onLeave: () => go.home(), more: a => [btn(a.session.split ? 'One picture for all' : 'Split screen', () => { a.session.setSplit(!a.session.split); a.resume(); }, { ic: 'split' }), x.s && go.ask && btn('Somebody has to go', () => go.ask(), { cls: 'flat' })], onEnd: s => finished(app, T, x, s, ids, go) });
};
function finished(app, T, x, s, ids, go) {
  const m = s.sim.match, sc = compactMatch(s.sim), R = s.race?.result, from = R ? m.elapsed - R.time : teleop(m), res = { red: sc.red, blue: sc.blue, at: Date.now(), d: Object.fromEntries(ids.map((id, i) => [id, digest(s.stats.r[i])])), ft: { red: firstTip(m, 'red', from), blue: firstTip(m, 'blue', from) } };
  if (R) { for (const a of ['red', 'blue']) Object.assign(res[a], { total: R.n[a], tips: R.n[a], fouls: 0, auto: 0, swarm: 0, p1: 0, p2: 0 }); res.t = R.time; S.points(res); } else { const dq = ids.filter((_, i) => redCard(s.sim, s.sim.robots[i])); if (dq.length) res.dq = dq; }
  const L = S.lineup(T, x); x = place(app, T, x); if (!x) return void go.home(); const title = titleOf(T, x); if (x.m) S.addMatch(T, x.m, res); else S.addGame(T, x.s, res); tell(app, T); return duelResult(app, T, x, res, L, title, s, go);
}
/** 'Match 4', 'Semifinal 1', 'Final, game 2' */
export const titleOf = (T, x) => x.m ? `Match ${x.m.n}` : x.s.need.red + x.s.need.blue > 2 ? `${x.s.round}, game ${x.s.games.length + 1}` : roundOf(x.s);
function duelResult(app, T, x, res, L, title, s, go) {
  const w = S.winnerOf(res), final = x.s && S.series(T).find(q => q.id === x.s.id), decided = final?.winner, won = decided && T.fin.sides[final[decided]], tips = T.opts.game === 'tips', side = a => h('div', { class: a[0] }, h('b', {}, String(res[a].total)), h('span', {}, colour(a), h('small', {}, nms(T, L[a])))), points = a => L[a].filter(id => id !== AI && !x.m?.sur?.includes(id)), rp = id => res.dq?.includes(id) ? 0 : res[L.red.includes(id) ? 'red' : 'blue'].rp;
  let news; if (x.m) news = [...points('red'), ...points('blue')].flatMap((id, i) => [i ? ', ' : '', nm(T, id), ` +${rp(id)} RP`]); else news = decided ? [nms(T, won), ' ', final.round === 'Final' ? won.length > 1 ? 'win the tournament.' : 'wins the tournament.' : won.length > 1 ? 'go on.' : 'goes on.'] : [w === 'tie' ? 'A tie. The game is played again.' : `Wins so far: ${final.wins.red} to ${final.wins.blue}. The final goes on.`];
  const all = s.stats.cards(), cards = s.seats.map(q => all.find(c => c.station === `${colour(q.me.alliance)} ${q.me.slot}`)), again = () => { if (x.m) { x.m.res = null; S.sooner(T, x); } else { T.fin.games = T.fin.games.filter(g => g.res !== res); S.prune(T); } T.done = 0; tell(app, T); go.home('next'); };
  const el = h('main', { class: 'screen results dark' }, h('div', { class: 'res cpres' }, h('div', { class: 'final' }, side('red'), h('div', { class: 'v' }, bot(w === 'tie' ? 'chomp' : 'win'), h('strong', {}, w === 'tie' ? 'Tie' : `${colour(w)} wins`)), side('blue')), h('p', { class: 'say' }, h('b', {}, title), '. ', res.dq?.length ? ['RED CARD for ', nms(T, res.dq, ', '), '. '] : '', news),
    h('div', { class: 'cols scroll' }, h('div', { class: 'cpleft' }, driverTable(s, cards), !tips && s.analysis && h('div', { class: 'cpan' }, s.seats.map(q => btn(h('span', {}, 'Analysis: ', h('span', { translate: 'no' }, q.crew.players[0].name)), () => analyse(app, s, q, el), { ic: 'chart', cls: 'flat' })))), tips ? null : h('div', { class: 'cpscore' }, scoreCard(res, { red: [], blue: [] }, null, ' '))), bar(T, go, again))); return el;
}
