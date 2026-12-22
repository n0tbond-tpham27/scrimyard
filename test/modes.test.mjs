import test from 'node:test'; import assert from 'node:assert/strict';
import * as E from '../src/modes/event.js'; import { fastMatch } from '../src/modes/model.js'; import * as D from '../src/modes/draft.js'; import * as Rec from '../src/modes/records.js'; import { rngFrom } from '../src/modes/rng.js';
import { DRILLS, medalFor, better } from '../src/modes/drills.js';
const robots = ['lambdabot', 'vespa', 'wxyz-ri3d', 'gobilda-6wd', 'gobilda-mecanum', 'robits', 'robits-mecanum', 'swyft-itkan'], player = { robot: 'lambdabot' };
const side = (o = {}) => ({ total: 100, fouls: 0, tips: 4, tipsAuto: 1, leave: 6, autoPark: 5, auto: 31, cell: 4, flower: 0, garden: 0, park: 5, swarm: 0, p1: 1, p2: 0, win: 0, rp: 1, ...o });
const clone = x => JSON.parse(JSON.stringify(x));

test('schedule: 5 matches each, once per round, no back-to-back, partners never repeat', () => {
  for (const n of E.SIZES) for (let seed = 1; seed <= 4; seed++) {
    const s = E.schedule(n, 5, rngFrom({ rs: seed })), cnt = Array(n).fill(0), last = Array(n).fill(-9), ally = new Set(); let rep = 0; assert.equal(s.length, n * 5 / 4);
    s.forEach((m, i) => { const all = [...m.red, ...m.blue]; assert.equal(new Set(all).size, 4); for (const t of all) { cnt[t]++; assert.ok(i - last[t] > 1, `back-to-back n=${n} seed=${seed}`); last[t] = i; } for (const p of [m.red, m.blue]) { const k = p.slice().sort().join(); if (ally.has(k)) rep++; ally.add(k); } });
    assert.ok(cnt.every(c => c === 5)); assert.equal(rep, 0, 'repeat partners');
  }
});
test('ranking uses Table 13-1 in order and leaves fouls out', () => {
  const ev = E.createEvent({ seed: 3, robots, player }), q = ev.quals[0]; ev.teams.forEach(t => { t.sort = t.id / 100; });
  E.record(ev, q, { red: side({ rp: 4, total: 130, fouls: 40 }), blue: side({ rp: 4, total: 100, fouls: 0, tips: 3 }) });
  const r = E.standings(ev); assert.deepEqual(new Set(r.slice(0, 2).map(x => x.id)), new Set(q.blue), 'blue has more points without fouls'); assert.equal(r[0].pts, 100); assert.equal(r[2].pts, 90);
  const ev2 = E.createEvent({ seed: 3, robots, player }); E.record(ev2, ev2.quals[0], { red: side({ rp: 4, tips: 5 }), blue: side({ rp: 4, tips: 4, auto: 60 }) }); assert.ok(ev2.quals[0].red.includes(E.standings(ev2)[0].id), 'tips before AUTO points');
});
test('cards: second yellow disqualifies, 0 in every criterion, partner unaffected', () => {
  const ev = E.createEvent({ seed: 5, robots, player }), t = ev.quals[0].red[0], mate = ev.quals[0].red[1]; E.record(ev, ev.quals[0], { red: side({ rp: 4 }), blue: side() }, { cards: { [t]: 1 } }); assert.equal(E.standings(ev).find(r => r.id === t).rp, 4);
  let m; while (!(m = E.current(ev)).red.concat(m.blue).includes(t)) E.simulate(ev); E.record(ev, m, { red: side({ rp: 4 }), blue: side({ rp: 4 }) }, { cards: { [t]: 1 } });
  const r = E.standings(ev).find(x => x.id === t); assert.equal(r.rp, 4); assert.equal(r.n, 2); assert.deepEqual(m.res.dq, [t]); assert.equal(E.standings(ev).find(x => x.id === mate).rp >= 4, true);
});
const toSelection = seed => { const ev = E.createEvent({ seed, robots, player }); while (ev.stage === 'quals') E.simulate(ev); return ev; };
test('ALLIANCE selection: leads in rank order, accepted lead promotes the next, declined teams are out', () => {
  assert.deepEqual([4, 10, 11, 20, 21, 40, 41, 64].map(E.allianceCount), [2, 2, 4, 4, 6, 6, 8, 8]);
  const ev = toSelection(7); ev.you = -1; const [a, b, c, d, e] = ev.ranks;
  E.invite(ev, c); E.answer(ev, false); assert.ok(!E.canInvite(ev).includes(c)); assert.equal(E.unpicked(ev)[0], a, 'same lead asks again');
  E.invite(ev, b); E.answer(ev, true); assert.equal(E.unpicked(ev)[0], c, 'a declined lead still leads'); E.invite(ev, e); E.answer(ev, true); assert.equal(E.unpicked(ev)[0], d);
  while (ev.stage === 'selection') E.selectionStep(ev); assert.equal(ev.alliances.length, 4); assert.equal(new Set(ev.alliances.flatMap(x => x.teams)).size, 8); assert.equal(ev.stage, 'playoffs');
});
test('double elimination: every bracket path ends with one unbeaten-twice champion, ties are replayed', () => {
  for (let s = 0; s < 128; s++) {
    const ev = toSelection(9); ev.you = -1; while (ev.stage === 'selection') E.selectionStep(ev); let n = 0, bits = s; const lost = [0, 0, 0, 0];
    const first = E.current(ev); assert.deepEqual([first.red, first.blue], [0, 3]); E.record(ev, first, { red: side(), blue: side() }); assert.equal(E.current(ev), first, 'tie: play again');
    while (ev.stage === 'playoffs') { const m = E.current(ev), red = bits & 1; bits >>= 1; assert.ok(m && lost[m.red] < 2 && lost[m.blue] < 2 && m.red !== m.blue); lost[red ? m.blue : m.red]++; E.record(ev, m, { red: side({ total: red ? 120 : 80 }), blue: side() }); n++; }
    assert.ok(n === 6 || n === 7); assert.ok(lost[ev.champion] < 2); assert.equal(lost.filter(x => x === 2).length, 3); if (lost[ev.champion] === 1 && n === 6) assert.equal(ev.playoffs[5].red === ev.champion, false);
    assert.deepEqual([0, 1, 2, 3].map(a => E.placeOf(ev, a)).sort(), [1, 2, 3, 4]);
  }
});
test('playoff DISQUALIFICATION loses the match whatever the score', () => { const ev = toSelection(11); ev.you = -1; while (ev.stage === 'selection') E.selectionStep(ev); const m = E.current(ev), t = ev.alliances[m.red].teams; E.record(ev, m, { red: side({ total: 300 }), blue: side() }, { cards: { [t[0]]: 1, [t[1]]: 1 } }); assert.equal(m.winner, 'blue'); });
test('an event survives a round trip through JSON at every step', () => {
  let a = E.createEvent({ seed: 21, robots, player }), b = clone(a), n = 0; const go = e => e.stage === 'selection' ? E.selectionState(e) === 'pick' ? E.invite(e, E.canInvite(e)[0]) : E.selectionState(e) === 'invited' ? E.answer(e, true) : E.selectionStep(e) : E.simulate(e);
  while (a.stage !== 'done' && n++ < 200) { go(a); b = clone(b); go(b); assert.deepEqual(clone(a), clone(b)); } assert.equal(a.stage, 'done');
});
test('fast model: totals add up and better teams win more', () => {
  const rng = rngFrom({ rs: 1 }); let w = 0; for (let i = 0; i < 400; i++) { const r = fastMatch({ red: [{ robot: 'vespa', level: 'worlds' }, { robot: 'lambdabot', level: 'worlds' }], blue: [{ robot: 'vespa', level: 'rookie' }, { robot: 'lambdabot', level: 'rookie' }] }, rng); for (const s of [r.red, r.blue]) { assert.equal(s.total, s.auto + 20 * (s.tips - s.tipsAuto) + s.cell + s.garden + s.flower + s.park + s.fouls); assert.ok(s.total >= 0 && s.rp <= 6); } w += r.red.total > r.blue.total; } assert.ok(w > 300, `worlds wins ${w}/400`);
});
test('draft: two bans, four different robots', () => { for (let s = 1; s < 30; s++) { const d = D.createDraft({ seed: s, robots, you: s % 4 }); D.vote(d, 'robits'); assert.equal(d.banned.length, 2); while (d.stage === 'pick') D.turn(d) === d.you ? D.pick(d, D.free(d)[0]) : D.botPick(d); assert.equal(new Set(d.picks).size, 4); assert.ok(d.picks.every(p => !d.banned.includes(p))); } });
test('records: boards, personal bests, 50 match limit', () => {
  Rec.clearRecords(); const e = (you, opp, o = {}) => ({ at: Date.now(), robot: 'vespa', alliance: 'red', legal: true, you, opp, margin: you - opp, red: side({ total: you }), blue: side({ total: opp }), partner: { robot: 'robits' }, opps: [{ robot: 'robits' }], ...o });
  assert.deepEqual(Rec.addMatch(e(100, 90)).best, []); assert.deepEqual(Rec.addMatch(e(105, 100)).best, ['score']); assert.deepEqual(Rec.addMatch(e(90, 20)).best, ['margin']); Rec.addMatch(e(300, 0, { legal: false })); Rec.addMatch(e(80, 0, { partner: null }));
  assert.deepEqual(Rec.board('duo', 'margin').map(x => x.margin), [70, 10, 5]); assert.equal(Rec.board('duo', 'score')[0].you, 105); assert.equal(Rec.board('solo', 'margin').length, 1); assert.equal(Rec.robotBests()[0].n, 4);
  for (let i = 0; i < 60; i++) Rec.addMatch(e(50, 60)); assert.equal(Rec.history().length, 50); assert.equal(Rec.board('duo', 'margin')[0].margin, 70, 'the best stays after 50 newer matches');
  const d = DRILLS.find(x => x.mode === 'time'); assert.equal(Rec.addDrill(d.id, 'vespa', { value: 30, time: 30 }, better(d)), true); assert.equal(Rec.addDrill(d.id, 'vespa', { value: 40, time: 40 }, better(d)), false); assert.equal(Rec.drillBest(d.id).value, 30); Rec.clearRecords();
});
test('medals', () => { const c = DRILLS.find(d => d.mode === 'count'); assert.equal(medalFor(c, c.medals.gold), 'gold'); assert.equal(medalFor(c, 0), null); const t = DRILLS.find(d => d.mode === 'time'); assert.equal(medalFor(t, t.medals.silver), 'silver'); assert.equal(medalFor(t, 999), null); });
test('draft with three robots: everybody gets one, a robot comes back only after all have been taken', async () => {
  const D = await import('../src/modes/draft.js'); for (let you = 0; you < 4; you++) for (let seed = 1; seed < 20; seed++) { const d = D.createDraft({ seed, robots: ['lambdabot', 'vespa', 'wxyz-ri3d'], you }); assert.equal(d.stage, 'pick'); while (d.stage === 'pick') D.turn(d) === you ? D.pick(d, D.free(d)[0]) : D.botPick(d); assert.equal(d.picks.length, 4); assert.equal(new Set(d.picks.slice(0, 3)).size, 3); }
});
