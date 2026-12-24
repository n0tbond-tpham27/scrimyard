// node --import ./test/loader.mjs --test test/tourney.test.mjs   Tournament: schedule, ranking, people who come and go, corrections, finals, saving.
import test from 'node:test'; import assert from 'node:assert/strict';
const mem = {}; globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem(k, v) { mem[k] = String(v); }, removeItem(k) { delete mem[k]; } };
import * as S from '../src/tourney/state.js'; import { plan, choices, usual, matchesFor, humans, AI } from '../src/tourney/plan.js'; import { rngFrom } from '../src/modes/rng.js';
const people = n => [...Array(n)].map((_, i) => ({ name: 'P' + (i + 1), robot: 'vespa' })), make = (n, opts, seed = 7) => S.create({ people: people(n), opts, seed, at: 1e12 });
const K = ['total', 'fouls', 'tips', 'tipsAuto', 'leave', 'autoPark', 'auto', 'cell', 'flower', 'garden', 'park', 'swarm', 'p1', 'p2', 'win', 'rp'], side = o => ({ ...Object.fromEntries(K.map(k => [k, 0])), ...o });
const res = (r, b, more = {}) => S.points({ red: side({ total: r, tips: Math.floor(r / 20) }), blue: side({ total: b, tips: Math.floor(b / 20) }), at: more.at ?? 1e12, ...more });
/** Plays everything; the one with the smaller id is the better driver. */
let clock = 1e12; const win = l => { const v = a => l[a].reduce((s, id) => s + (id === AI ? .5 : 2 ** (16 - id)), 0); return res(v('red'), v('blue'), { at: clock += 1e5 }); };
const play = (T, stop = 999) => { while (stop--) { const x = S.next(T); if (x) { if (x.run) S.addRun(T, x.run, { v: 30 + x.run.p + x.run.r / 10, ok: true, t: 30, tips: 3, d: [10, 8, 9, 0], at: clock += 1e5 }); else if (x.m) S.addMatch(T, x.m, win(S.lineup(T, x))); else S.addGame(T, x.s, win(S.lineup(T, x))); continue; } const st = S.stage(T); if (st === 'ready') S.startFinals(T); else if (st === 'pick') S.pick(T, S.picking(T).from[0]); else break; } return T; };
const check = (T, n) => { for (const m of T.quals) { const h = humans(m); assert.equal(new Set(h).size, h.length, 'nobody twice in one match'); } };

test('schedule: every number of people from 2 to 16, everybody equally often, on both sides, with short waits', () => {
  for (const size of [1, 2]) for (let n = size + 1; n <= 16; n++) for (const each of choices(n, size)) {
    const L = plan([...Array(n).keys()].map(id => ({ id, need: each })), { size, rng: rngFrom({ rs: n * 31 + each }) }), at = i => L.map((m, k) => humans(m).includes(i) ? k : -1).filter(k => k >= 0), t = `${n} people, ${each} each, ${size} on a side`;
    assert.equal(L.length, matchesFor(n, each, size), t); for (const m of L) { assert.equal(m.red.length, size); assert.equal(m.blue.length, size); assert.equal(new Set(humans(m)).size, humans(m).length, t); assert.ok(m.red.some(i => i !== AI) && m.blue.some(i => i !== AI), t + ': a person on both sides'); assert.ok(!m.sur, t); if (size === 1) assert.ok(!humans(m).includes(AI)); }
    const ideal = n / (2 * size); for (let i = 0; i < n; i++) { const a = at(i); assert.equal(a.length, each, t); const gaps = a.slice(1).map((k, j) => k - a[j]); assert.ok(Math.max(0, ...gaps) <= Math.floor(ideal * 1.5 + 2), `${t}: waits ${gaps}`); const red = L.filter(m => m.red.includes(i)).length; assert.ok(Math.abs(2 * red - each) <= 3, `${t}: sides ${red} of ${each}`); if (n > 4 * size) assert.ok(!gaps.includes(1), t + ': no two matches in a row'); }
    const opp = {}, ally = {}, k = (a, b) => [a, b].sort().join(); for (const m of L) { for (const a of m.red) for (const b of m.blue) opp[k(a, b)] = (opp[k(a, b)] || 0) + 1; if (size === 2) for (const q of [m.red, m.blue]) ally[k(...q)] = (ally[k(...q)] || 0) + 1; }
    if (size === 1 && each <= n - 1) assert.equal(Math.max(...Object.values(opp)), 1, t + ': never the same opponent twice'); if (size === 2 && each <= n - 2 && n > 7) assert.equal(Math.max(...Object.values(ally)), 1, t + ': always a new partner');
  }
});
test('the usual number of matches is one that comes out even and stays short', () => { for (let n = 2; n <= 16; n++) for (const size of [1, 2]) { if (size === 2 && n < 3) continue; const e = usual(n, size); assert.ok(choices(n, size).includes(e), `${n} ${size}`); assert.ok(e >= 2 && matchesFor(n, e, size) <= 16, `${n} ${size} ${e}`); } });

test('names: any text becomes one short line, lists are split, no name twice', () => {
  assert.equal(S.cleanName('  Nguyễn\u0000  Văn\n An\u202e '), 'Nguyễn Văn An'); assert.equal(S.cleanName('<b>x</b>'), '<b>x</b>'); assert.equal([...S.cleanName('x'.repeat(99))].length, S.LETTERS); assert.equal(S.cleanName(null), ''); assert.ok(S.cleanName('a' + '\u0301'.repeat(50)).length < 6); for (const n of ['👨‍👩‍👧 Bond', '🏳️‍🌈', 'सिंह', 'ที่น้ำ']) assert.equal(S.cleanName(n), n, 'a letter or picture of several parts stays whole'); assert.equal(S.cleanName('Li\u200dnh'), 'Li nh'); assert.equal(S.cleanName('x'.repeat(19) + '🇻🇳'), 'x'.repeat(19)); assert.equal(S.freeName('🇻🇳'.repeat(10), ['🇻🇳'.repeat(10)]), '🇻🇳'.repeat(8) + ' 2');
  assert.deepEqual(S.namesIn('1. Linh\n2) Nam\r\n- Mai, Tuấn;\tÂu\n\n  \n10: Bee'), ['Linh', 'Nam', 'Mai', 'Tuấn', 'Âu', 'Bee']); assert.deepEqual(S.namesIn('4WD\n2 Fast'), ['4WD', '2 Fast']);
  assert.equal(S.freeName('Linh', ['linh', 'Linh 2']), 'Linh 3'); const T = S.create({ people: [{ name: 'A' }, { name: 'a' }, { name: '' }], opts: {}, seed: 1, at: 1 }); assert.deepEqual(T.teams.map(t => t.name), ['A', 'a 2', 'Player 3']);
});

test('drive-off: the same luck in a round, everybody waits equally long, best run counts', () => {
  const T = make(5, { kind: 'solo', what: 'race', rounds: 3 }), l = S.runsToGo(T); assert.equal(l.length, 15); assert.deepEqual(l.slice(0, 5).map(r => r.p), l.slice(5, 10).map(r => r.p)); assert.equal(new Set([0, 1, 2].map(k => S.luck(T, k))).size, 3); assert.equal(S.luck(T, 1), S.luck(T, 1));
  play(T); assert.equal(S.stage(T), 'over'); const R = S.ranking(T); assert.deepEqual(R.map(r => r.id), [0, 1, 2, 3, 4]); assert.equal(R[0].best.v, 30); assert.deepEqual(R.map(r => r.rank), [1, 2, 3, 4, 5]); assert.equal(S.places(T)[0].place, 1);
});
test('drive-off: what is better, for each thing to drive', () => {
  const r = (what, a, b) => { const T = make(2, { kind: 'solo', what }); return S.rate(T, a) < S.rate(T, b); };
  assert.ok(r('race', { ok: true, v: 80 }, { ok: false, v: 120, tips: 2 })); assert.ok(r('race', { ok: false, v: 120, tips: 2 }, { ok: false, v: 120, tips: 1 })); assert.ok(r('full', { v: 90 }, { v: 80 })); assert.ok(r('accuracy', { v: 18, t: 40 }, { v: 18, t: 41 })); assert.ok(r('accuracy', { v: 19, t: 60 }, { v: 18, t: 4 })); assert.ok(r('cycle', { v: 30, ok: true }, { v: 31, ok: true })); assert.ok(r('cycle', { v: 170, ok: true }, { v: 180, ok: false }));
});
test('drive-off: equal best runs, then the next one, then the same place', () => {
  const T = make(3, { kind: 'solo', what: 'full', rounds: 2 }), V = { 0: [50, 40], 1: [50, 45], 2: [50, 40] }; for (const r of T.runs) S.addRun(T, r, { v: V[r.p][r.r], ok: true, at: 1 }); assert.deepEqual(S.ranking(T).map(r => r.rank), [1, 2, 2]); assert.equal(S.ranking(T)[0].id, 1); assert.deepEqual(S.places(T).map(p => p.place), [1, 2, 2]);
});

test('ranking of matches: as the manual says, averages, a RED CARD counts 0, a SURROGATE and AI drivers are left out', () => {
  const T = make(4, { kind: 'duel', each: 3, finals: 'none' }); T.quals = [{ n: 1, red: [0], blue: [1], res: res(100, 50) }, { n: 2, red: [2], blue: [3], res: res(60, 60) }, { n: 3, red: [0], blue: [2], res: res(10, 20, { dq: [2] }) }, { n: 4, red: [3], blue: [1], sur: [1], res: res(5, 90) }];
  const R = Object.fromEntries(S.ranking(T).map(r => [r.id, r])); assert.equal(R[0].rs, 1.5); assert.equal(R[1].n, 1, 'the match as SURROGATE does not count'); assert.equal(R[1].rs, 0); assert.equal(R[2].rs, .5, 'tie, then a RED CARD'); assert.equal(R[3].rs, .5); assert.equal(S.ranking(T)[0].id, 0); assert.equal(S.ranking(T)[1].id, 3, 'same RS: more points');
});
test('matches: played to the end, the best driver wins, for every size of group and all finals', () => {
  for (const size of [1, 2]) for (let n = 2; n <= 16; n++) for (const finals of S.finalsFor(n, n > 2 ? size : 1)) {
    const T = play(make(n, { kind: 'duel', size, finals })); check(T); assert.equal(S.stage(T), 'over', `${n} ${size} ${finals}`); const P = S.places(T); assert.ok(P[0].ids.includes(0), `${n} ${size} ${finals}: ${JSON.stringify(P[0])}`); assert.equal(P.flatMap(p => p.ids).length, n); assert.equal(new Set(P.flatMap(p => p.ids)).size, n); if (T.fin) assert.equal(P[1].place, 2);
    const got = T.teams.map(t => T.quals.filter(m => humans(m).includes(t.id)).length); assert.equal(Math.min(...got), Math.max(...got)); assert.ok(S.whole(JSON.parse(JSON.stringify(T))));
  }
});

test('somebody comes late', () => {
  for (const n of [3, 4, 7, 10]) for (const size of [1, 2]) for (const done of [0, 2, 5, 99]) {
    const T = make(n, { kind: 'duel', size, finals: 'none' }); for (let i = 0; i < done && S.stage(T) === 'play'; i++) play(T, 1); const before = JSON.stringify(T.quals.filter(m => m.res)), t = S.join(T, { name: 'Late' }); assert.ok(t); assert.equal(JSON.stringify(T.quals.filter(m => m.res)), before, 'what is played stays');
    check(T); play(T); const real = id => T.quals.filter(m => humans(m).includes(id) && !m.sur?.includes(id)).length; assert.ok(real(t.id) >= Math.min(2, T.opts.each), `${n} ${size} ${done}: ${real(t.id)}`); for (const q of T.teams) if (q !== t) assert.equal(real(q.id), T.opts.each, `${n} ${size} ${done} P${q.id}`); assert.equal(new Set(T.quals.map(m => m.n)).size, T.quals.length, 'numbers of matches stay different');
  }
  const D = make(4, { kind: 'solo', rounds: 2 }); play(D, 5); const t = S.join(D, { name: 'Late' }); play(D); assert.equal(D.runs.filter(r => r.p === t.id && r.res).length, 2); assert.equal(S.ranking(D).length, 5);
  let last = null; const E = make(3, { kind: 'solo', rounds: 2 }); play(E, 4); S.join(E, { name: 'Late' }); for (const r of S.runsToGo(E)) { assert.notEqual(r.p, last); last = r.p; }
});
test('somebody has to leave, and comes back', () => {
  for (const n of [3, 4, 5, 8]) for (const size of [1, 2]) { const T = make(n, { kind: 'duel', size }); play(T, 2); S.leave(T, 1); assert.ok(!S.matchesToGo(T).some(m => humans(m).includes(1))); check(T); const R = S.ranking(T); assert.equal(R.at(-1).id, 1, 'at the end of the table'); play(T); assert.equal(S.stage(T), 'over'); if (T.fin) assert.ok(!T.fin.sides.flat().includes(1)); }
  const T = make(6, { kind: 'duel' }); play(T, 3); S.leave(T, 2); play(T, 1); S.leave(T, 2, true); play(T); assert.equal(T.quals.filter(m => humans(m).includes(2) && !m.sur?.includes(2)).length, T.opts.each);
  const two = make(2, { kind: 'duel' }); play(two, 1); S.leave(two, 0); assert.equal(S.stage(two), 'over'); const D = make(3, { kind: 'solo' }); play(D, 1); S.leave(D, D.runs[1].p); play(D); assert.equal(S.stage(D), 'over');
});
test('not now, or this one first', () => {
  const T = make(6, { kind: 'duel' }), a = S.next(T), b = S.next(T, 1); S.later(T, a); assert.equal(S.next(T).m, b.m); assert.equal(S.matchesToGo(T).at(-1), a.m); S.sooner(T, a); assert.equal(S.next(T).m, a.m);
  const D = make(4, { kind: 'solo', rounds: 2 }), x = S.next(D), y = S.next(D, 1); S.later(D, x); assert.equal(S.next(D).run, y.run); assert.equal(S.runsToGo(D)[3], x.run, 'end of the round'); S.sooner(D, x); assert.equal(S.next(D).run, x.run); play(D, 1); assert.notEqual(S.next(D).run.p, x.run.p); play(D, 5); const l = S.next(D); S.later(D, l); assert.notEqual(S.next(D).run, l.run); S.later(D, S.next(D)); play(D); assert.equal(S.stage(D), 'over'); assert.equal(D.runs.filter(r => r.res).length, 8);
});

test('a result is changed by hand, taken out, played again', () => {
  const T = make(4, { kind: 'duel', finals: 'none' }); play(T); const m = T.quals.find(m => m.red.includes(0) || m.blue.includes(0)), old = m.res; old.red.p1 = old.blue.p1 = 1; S.points(old); m.res = S.byHand(0, 77, old, 5); assert.equal(m.res.blue.rp, 4, '3 for the win, 1 stays'); assert.equal(m.res.red.rp, 1); assert.ok(m.res.hand);
  const n = S.ranking(T).find(r => r.id === m.red[0]).n; m.off = true; assert.equal(S.ranking(T).find(r => r.id === m.red[0]).n, n - 1); assert.equal(S.stage(T), 'over', 'a cancelled match is not played'); delete m.off; m.res = null; assert.equal(S.stage(T), 'play'); assert.equal(S.next(T).m, m); play(T); assert.equal(S.stage(T), 'over');
});
test('finals: a changed result moves the bracket, games that lost their place go', () => {
  const T = play(make(6, { kind: 'duel', finals: 'semis' })); assert.equal(S.champion(T), 0); const [s1, , f] = S.series(T); assert.equal(f.games.length, 2); const g = s1.games[0]; [g.res.red.total, g.res.blue.total] = [1, 99]; S.points(g.res); S.prune(T); assert.equal(S.stage(T), 'finals'); assert.equal(T.fin.games.length, 2, 'only the two semifinals are left'); assert.equal(S.next(T).s.round, 'Final'); assert.equal(S.next(T).s.red, 3, 'the other one is in the final'); play(T); assert.equal(S.stage(T), 'over');
});
test('finals: ties are played again, a RED CARD loses, the last two wins of a double elimination', () => {
  const T = make(5, { kind: 'duel', finals: 'double' }); while (S.stage(T) === 'play') play(T, 1); S.startFinals(T); const go = (r, b, more) => { const x = S.next(T); S.addGame(T, x.s, res(r, b, more)); return x.s; }; go(10, 10); assert.equal(S.next(T).s.id, '1'); const s = go(90, 10, { dq: [T.fin.sides[0][0]] }); assert.equal(S.series(T)[0].winner, s.red === 0 ? 'blue' : 'red'); go(5, 1); go(5, 1); go(5, 1); go(5, 1); assert.equal(S.next(T).s.id, '6'); go(1, 5); assert.equal(S.stage(T), 'finals', 'the side without a loss has to be beaten twice'); go(1, 5); assert.equal(S.stage(T), 'over'); const P = S.places(T); assert.deepEqual(P.slice(0, 4).map(p => p.place), [1, 2, 3, 4]);
});
test('two on a side: the best ones pick their partners in the order of the ranking', () => {
  const T = make(8, { kind: 'duel', size: 2, finals: 'semis' }); while (S.stage(T) === 'play') play(T, 1); assert.equal(S.stage(T), 'ready'); S.startFinals(T); assert.equal(S.stage(T), 'pick'); const rank = S.ranking(T).map(r => r.id), a = S.picking(T); assert.equal(a.by, rank[0]); assert.equal(a.from.length, 7); S.pick(T, rank[1]); assert.equal(S.picking(T).by, rank[2], 'who was picked moves the others up'); S.pick(T, rank[0]); assert.equal(T.fin.sides.length, 1, 'taken people cannot be picked'); while (T.fin.pick) S.pick(T, S.picking(T).from.at(-1)); assert.equal(T.fin.sides.length, 4); assert.equal(S.stage(T), 'finals'); S.undoFinals(T); assert.equal(S.stage(T), 'ready'); play(T); assert.equal(S.stage(T), 'over');
});
const fin = (n, opts) => { const T = make(n, { kind: 'duel', ...opts }); while (S.stage(T) === 'play') play(T, 1); S.startFinals(T); while (T.fin.pick) S.pick(T, S.picking(T).from[0]); return T; }, beat = (T, a = 'red') => { const x = S.next(T); S.addGame(T, x.s, a === 'red' ? res(50, 10) : res(10, 50)); return x.s; };
test('walk-over: whoever has to go in the finals loses what is open, and "is back" takes it back', () => {
  const X = JSON.stringify, T = fin(6, { finals: 'semis' }), [a, b, c, d] = T.fin.sides.flat(), was = X(T); const f = S.foresee(T, a); assert.equal(X(T), was, 'looking ahead changes nothing'); assert.deepEqual([f.walks.map(s => s.id), f.more, f.mate, f.lost], [['1'], false, null, 0]);
  S.withdraw(T, a); let s = S.series(T); assert.deepEqual([s[0].walk, s[0].winner], ['red', 'blue']); assert.equal(s[2].red, 3, 'the other one is in the final'); assert.equal(S.next(T).s.id, '2'); assert.ok(S.whole(JSON.parse(X(T)))); assert.deepEqual(S.lineup(T, { s: s[0] }), { red: [a], blue: [d] }, 'both names are shown');
  beat(T); beat(T); assert.equal(S.series(T)[2].games.length, 1); assert.equal(S.foresee(T, a, true).lost, 1, 'the game of the final would go'); const U = JSON.parse(X(T)); S.withdraw(U, a, true); assert.equal(U.fin.out, undefined); assert.equal(S.next(U).s.id, '1'); assert.equal(U.fin.games.length, 1);
  assert.ok(S.alive(T, d) && !S.alive(T, c) && !S.alive(T, a)); S.withdraw(T, d); assert.equal(S.stage(T), 'over', 'in the middle of the final'); assert.equal(S.champion(T), 1); assert.deepEqual(S.places(T).slice(0, 2).map(p => p.ids[0]), [b, d]); S.withdraw(T, d, true); assert.equal(S.stage(T), 'finals'); assert.equal(S.series(T)[2].games.length, 1, 'what was played stays'); });
test('walk-over in a double elimination: out in the upper half, then out in the lower one, and everybody gone', () => {
  const T = fin(5, { finals: 'double' }), [a, b, c, d] = T.fin.sides.flat(); let f = S.foresee(T, a); assert.deepEqual([f.walks.map(s => s.id), f.more], [['1'], true], 'the second loss comes when the opponent is known'); S.withdraw(T, a); assert.equal(S.next(T).s.id, '2'); beat(T); let s = S.series(T); assert.deepEqual([s[2].walk, s[2].winner], ['red', 'blue'], 'lost again without a game'); assert.equal(S.next(T).s.id, '4'); beat(T); assert.equal(S.next(T).s.id, '5'); beat(T); assert.equal(S.next(T).s.id, '6');
  S.withdraw(T, T.fin.sides[S.next(T).s.red][0]); assert.equal(S.stage(T), 'over', 'without a loss before, but gone'); assert.equal(S.series(T)[5].winner, 'blue'); assert.equal(new Set(S.places(T).map(p => p.ids[0])).size, 5);
  const U = fin(5, { finals: 'double' }), l = U.fin.sides.flat(); for (const id of l) S.withdraw(U, id); assert.equal(S.stage(U), 'over'); assert.equal(S.champion(U), 3, 'who stayed longest'); assert.equal(S.places(U).length, 5); });
test('walk-over with two on a side: the partner goes on with an AI driver, what was played keeps its names', async () => {
  const { csv, placeText } = await import('../src/tourney/text.js'), T = fin(8, { size: 2, finals: 'semis' }), [a, b] = T.fin.sides[0]; const f = S.foresee(T, a); assert.deepEqual([f.mate, f.walks.length, f.more], [b, 0, false]); S.withdraw(T, a); assert.deepEqual(S.lineup(T, S.next(T)).red, [S.AI, b]); beat(T); const g = T.fin.games[0]; assert.deepEqual(g.out, [a]); S.withdraw(T, a, true); assert.deepEqual(S.lineup(T, { s: S.series(T)[0], g }).red, [S.AI, b]); assert.deepEqual(S.lineup(T, { s: g }).red, [S.AI, b]); beat(T); assert.deepEqual(S.lineup(T, S.next(T)).red, [a, b]);
  S.withdraw(T, a); S.withdraw(T, b); assert.equal(S.stage(T), 'over'); assert.match(placeText(T, T.fin.sides[S.champion(T)][0]), /walk-over/); assert.match(csv(T, { robot: x => x }), /"Final",.*"walk-over"/); assert.ok(S.whole(JSON.parse(JSON.stringify(T)))); });
test('walk-over while partners are picked: picked again without them. Back to the matches: gone stays gone', () => {
  const T = make(9, { kind: 'duel', size: 2, finals: 'semis' }); while (S.stage(T) === 'play') play(T, 1); S.startFinals(T); S.pick(T, S.picking(T).from[0]); const id = T.fin.sides[0][1]; assert.ok(S.foresee(T, id).pick); S.withdraw(T, id); assert.equal(T.fin, null); assert.equal(T.teams[id].in, false); assert.equal(S.stage(T), 'ready'); const U = fin(6, { finals: 'semis' }), x = U.fin.sides[2][0]; S.withdraw(U, x); S.undoFinals(U); assert.equal(U.teams[x].in, false); S.startFinals(U); assert.ok(!U.fin.sides.flat().includes(x)); });
test('fewer people than planned for the finals: a smaller final, or none', () => {
  const T = make(6, { kind: 'duel', finals: 'semis' }); while (S.stage(T) === 'play') play(T, 1); S.leave(T, 4); S.leave(T, 5); assert.equal(S.finalType(T), 'final'); S.leave(T, 3); S.leave(T, 2); assert.equal(S.stage(T), 'over');
});

test('awards come from the log', () => {
  const T = make(3, { kind: 'duel', finals: 'none' }); T.quals = [{ n: 1, red: [0], blue: [1], res: { ...res(100, 20), d: { 0: [20, 18, 0, 0], 1: [20, 10, 0, 2] }, ft: { red: 12.5, blue: 30 } } }, { n: 2, red: [2], blue: [1], res: { ...res(40, 20), d: { 2: [5, 5, 0, 1], 1: [2, 2, 0, 0] }, ft: { red: null, blue: 9 } } }];
  const A = Object.fromEntries(S.awards(T).map(a => [a.id, a])); assert.deepEqual([A.tips.who, A.tips.v], [[0], 5]); assert.deepEqual([A.first.who, A.first.v], [[1], 9]); assert.deepEqual([A.clean.who, A.clean.v], [[0], 0]); assert.deepEqual([A.aim.who, A.aim.v], [[0], 90]); assert.deepEqual(A.score.who, [0]);
  const D = make(2, { kind: 'solo', what: 'race', rounds: 2 }); for (const r of D.runs) S.addRun(D, r, { v: r.p ? 50 : 60 - 20 * r.r, ok: true, tips: 3, ft: 10 + r.p, d: [12, 9, 3, 0], at: 1 }); const B = Object.fromEntries(S.awards(D).map(a => [a.id, a])); assert.deepEqual([B.up.who, B.up.v], [[0], 20]); assert.deepEqual(B.first.who, [0]); assert.ok(!B.clean && !B.tips);
});
test('time: said before the start, corrected while it goes on', () => { assert.ok(S.duration({ kind: 'solo', what: 'race', rounds: 2 }, 6) / 60 > 10); assert.ok(S.duration({ kind: 'duel', game: 'tips' }, 8) < S.duration({ kind: 'duel', game: 'match' }, 8)); const T = make(6, { kind: 'duel', finals: 'none' }), a = S.timeLeft(T); play(T, 5); assert.ok(S.timeLeft(T) < a); play(T); assert.equal(S.timeLeft(T), 0); });

test('saving: comes back as it was, damaged ones are left out, finished ones are limited', async () => {
  const St = await import('../src/tourney/store.js'), T = make(5, { kind: 'duel' }); play(T, 3); assert.ok(St.save(T)); St.forget(); const U = St.get(T.id); assert.notEqual(U, T); assert.deepEqual(U, JSON.parse(JSON.stringify(T))); assert.equal(S.next(U).m.n, S.next(T).m.n); play(U); S.stage(U); U.done = 5; St.save(U);
  const doc = JSON.parse(mem[St.KEY]); doc.list.push({ v: 1, id: 'tbad' }, null, { ...doc.list[0], id: 'tx', teams: 'no' }); mem[St.KEY] = JSON.stringify(doc); St.forget(); assert.equal(St.all().length, 1); mem[St.KEY] = '{"list":7'; St.forget(); assert.equal(St.all().length, 0);
  for (let i = 0; i < 30; i++) { const X = S.create({ people: people(3), opts: { kind: 'solo' }, seed: i, at: 2e12 + i }); X.done = i === 0 ? 0 : 1; St.save(X); } assert.equal(St.all().length, St.KEEP + 1, 'an open one is never thrown away for a finished one'); assert.ok(St.all().some(x => !x.done)); St.drop(St.all()[0].id); assert.equal(St.all().length, St.KEEP);
});
test('two tabs with the same tournament: nothing that was played is lost', async () => {
  const St = await import('../src/tourney/store.js'), T = make(4, { kind: 'duel' }); play(T, 1); St.save(T); const U = JSON.parse(JSON.stringify(T)), x = S.next(T); assert.equal(St.renew(T), false); play(U, 1); St.save(U); // the other tab played the same match
  assert.equal(St.renew(T), true); assert.equal(T.quals.filter(m => m.res).length, 2); assert.equal(S.same(T, x), null, 'it has a result already'); const y = S.next(T); St.save(T); const V = JSON.parse(JSON.stringify(T)); S.addMatch(V, S.next(V, 1).m, res(9, 5)); St.save(V); St.renew(T); assert.equal(S.same(T, y).m, S.next(T).m); play(T); St.save(T); assert.equal(S.stage(St.get(T.id)), 'over');
  const D = make(3, { kind: 'solo' }), r = S.next(D); St.save(D); assert.equal(S.same(D, r).run, r.run); St.drop(D.id); assert.equal(St.renew(D), null); const F = make(5, { kind: 'duel', finals: 'semis' }); while (S.stage(F) === 'play') play(F, 1); S.startFinals(F); const s = S.next(F); assert.equal(S.same(F, s).s.id, s.s.id); play(F, 1); assert.equal(S.same(F, s), null);
});
test('played again after somebody has left: the match is drawn again, and never one person alone against AI drivers', () => {
  const T = make(5, { kind: 'duel', size: 2, each: 4 }); play(T, 2); const m = T.quals[0], gone = humans(m)[0]; S.leave(T, gone); assert.equal(S.again(T, { m }), false); assert.ok(S.matchesToGo(T).every(m => !humans(m).includes(gone))); assert.ok(!T.quals.includes(m)); m.off = true; play(T); assert.equal(S.stage(T), 'over');
  for (const need of [[4, 1], [5, 2, 1], [3, 0, 1], [6, 1, 1, 1]]) for (let k = 0; k < 6; k++) for (const m of plan(need.map((need, id) => ({ id, need })), { size: 2, rng: rngFrom({ rs: k }) })) assert.ok(humans(m).length > 1, `${need}: ${JSON.stringify(m)}`);
});
test('texts: table and CSV hold everything, names cannot become formulas', async () => {
  const X = await import('../src/tourney/text.js'), T = play(S.create({ people: [{ name: '=1+1' }, { name: 'A "B", C' }, { name: '@x' }, { name: 'Nam' }], opts: { kind: 'duel' }, seed: 3, at: 1e12 })), o = { robot: id => id || 'Bee' }, c = X.csv(T, o); assert.ok(c.startsWith('\ufeff')); assert.ok(c.includes("\"'=1+1\"")); assert.ok(c.includes('"A ""B"", C"')); assert.ok(c.includes("\"'@x\"")); assert.ok(!/(^|,)=/m.test(c)); const t = X.text(T, o); assert.ok(t.includes('1. =1+1')); assert.ok(t.length < 1500);
  const D = play(make(3, { kind: 'solo', what: 'full' })); assert.equal(X.csv(D, o).split('\r\n').length > 8, true);
});

test('anything in any order: 250 tournaments with random people, results, corrections, leaving and coming back never break', async () => {
  const X = await import('../src/tourney/text.js'), o = { robot: id => id || 'Bee' }; for (let seed = 1; seed <= 250; seed++) {
    const r = rngFrom({ rs: seed * 7919 }), R = n => Math.floor(r() * n), n = 2 + R(15); let T = S.create({ people: people(n), opts: { kind: R(3) ? 'duel' : 'solo', size: 1 + R(2), what: S.ALONE[R(S.ALONE.length)], rounds: 1 + R(3), game: R(2) ? 'match' : 'tips', finals: S.FINALS[R(4)], bots: S.LEVELS[R(4)], each: 1 + R(4) }, seed, at: 1e12 }), did = [];
    const score = () => { const x = res(R(9) * 10, R(9) * 10, { at: clock += 1e5 }); if (!R(9)) x.dq = [R(T.teams.length)]; x.d = { [R(T.teams.length)]: [20, 10, 3, R(3)] }; x.ft = { red: R(2) ? R(50) : null, blue: null }; return x; };
    try { for (let k = 0; k < 45; k++) { const st = S.stage(T), x = S.next(T), a = R(16); did.push(st + a);
      if (a < 7 && x) { if (x.run) S.addRun(T, x.run, { v: R(90), ok: R(3) > 0, t: 9, tips: R(4), d: [5, 4, 3, R(2)], ft: R(2) ? R(30) : null, at: clock += 1e5 }); else if (x.m) S.addMatch(T, x.m, score()); else S.addGame(T, x.s, score()); } else if (st === 'ready' && a < 11) S.startFinals(T); else if (st === 'pick' && a < 11) S.pick(T, S.picking(T).from[R(3)] ?? S.picking(T).from[0]);
      else if (a === 7 && !T.fin) S.leave(T, R(T.teams.length)); else if (a === 8 && !T.fin) S.leave(T, R(T.teams.length), true); else if (a === 9) S.join(T, { name: 'late', robot: '' }); else if (a === 10 && x && !x.s) (R(2) ? S.later : S.sooner)(T, S.next(T, R(4)) || x);
      else if (a === 11) { const l = S.solo(T) ? T.runs : T.quals, q = l[R(l.length)]; if (q) { if (R(2)) q.off = !q.off; else q.res = null; } } else if (a === 12 && T.fin?.games.length) { T.fin.games[R(T.fin.games.length)].res = score(); S.prune(T); } else if (a === 13 && !R(4)) S.undoFinals(T); else if (a > 13 && T.fin) { const id = R(T.teams.length), b = R(3) === 0; if (T.fin.pick || T.fin.sides.flat().includes(id)) { const c = JSON.stringify(T), f = S.foresee(T, id, b); assert.equal(JSON.stringify(T), c); S.withdraw(T, id, b); assert.equal(JSON.stringify(T), JSON.stringify(f.T)); } }
      S.stage(T); S.next(T); S.next(T, 1); const rows = S.ranking(T), P = S.places(T); S.awards(T); S.timeLeft(T); S.series(T); X.text(T, o); X.csv(T, o); for (const p of P) for (const id of p.ids) X.placeText(T, id, rows); if (S.stage(T) === 'finals' || S.stage(T) === 'play') assert.ok(S.next(T)); if (T.fin && !T.fin.pick) assert.ok(T.fin.sides.flat().every(id => id >= 0)); if (S.stage(T) === 'ready') assert.notEqual(S.finalType(T), 'none'); if (S.stage(T) === 'pick') assert.ok(S.picking(T).from.length);
      if (!S.solo(T)) check(T); const c = JSON.parse(JSON.stringify(T)); assert.ok(S.whole(c), 'can be saved'); if (!R(5)) T = c; } } catch (e) { e.message = `seed ${seed}, ${did.join(' ')}: ${e.message}`; throw e; }
  }
});
