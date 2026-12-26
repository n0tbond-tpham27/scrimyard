// A whole online match, AUTO included, as the guest's page sees it: analysis, replay, statistics and result must come out like those of the host.
// node --import ./test/loader.mjs --test test/net-match.test.mjs   (about a minute of computing, no real time)
import test from 'node:test';
import assert from 'node:assert/strict';
import { run, duel } from './net-lab.mjs';
import { Recorder } from '../src/analysis/recorder.js';
import { analyse, canShow } from '../src/analysis/analyse.js';
import { film } from '../src/replay/film.js';
import { headOf, save, load } from '../src/replay/code.js';
import { DriverStats } from '../src/ui/stats.js';

test('analysis, replay, statistics and result of a guest', async () => {
  const P = {}; let end; const page = (sim, me) => ({ sim, rec: new Recorder(sim, { me }), cam: film(sim), stats: new DriverStats(sim, sim.robots[me]), ends: 0 });
  await run({ net: 'p60', seed: 4, mode: 'match', auto: true, look: false, robots: duel('vespa').map(r => ({ ...r, level: 'regional' })),
    onStart({ H, guests }) { P.host = page(H, 0); P.guest = page(guests[0].sim, 0); },
    onEvent(who, e) { const p = P[who]; if (!p || e.type === 'intake' && e.t < 0.1 /* the pre-loads: the page has not begun to listen */) return; p.rec.event(e); p.stats.event(e); if (e.type === 'matchEnd') p.ends++; },
    onFrame({ now, H, guests }) { if (!P.late && guests[0].sim.match.phase === 'teleop' && guests[0].sim.match.clock < 60) { P.late = page(guests[0].sim, 0); } for (const p of Object.values(P)) { p.rec.sample(); if (p.n = (p.n || 0) + 1, p.n % 3 === 0) p.stats.sample(0.05); } end = { H, G: guests[0].sim, now }; } });
  const { H, G } = end, h = P.host.rec.finish(), g = P.guest.rec.finish(); assert.equal(P.guest.ends, 1); assert.deepEqual([G.match.result.red, G.match.result.blue, G.match.result.winner], [H.match.result.red, H.match.result.blue, H.match.result.winner]); assert.deepEqual(G.match.score.red.tele, H.match.score.red.tele);
  const n = l => ({ shots: l.shots.length, in: l.shots.filter(s => s.res === 'in').length, gets: l.gets.length, tips: l.tips.length, calls: l.calls.length, phases: l.phases.length, rows: l.S.length, frames: l.F.length }); console.log(n(h), n(g)); const a = n(h), b = n(g);
  assert.equal(b.tips, a.tips); assert.equal(b.calls, a.calls); assert.equal(b.phases, a.phases); for (const [k, d] of [['shots', 5], ['in', 6], ['gets', Math.max(5, a.gets * .08)] /* a page shows a pick-up at once, and the host sometimes sees none: 1 to 4 in 50 to 70, as before people drove in AUTO */, ['rows', 3]]) assert.ok(Math.abs(a[k] - b[k]) <= d, `${k}: ${a[k]} on the host, ${b[k]} here`); assert.equal(g.robots[0].a, 1); assert.ok(g.done && canShow(g)); const o = analyse(g); assert.ok(o.headline, 'the analysis has something to say');
  // statistics: the last word is the host's
  const S = P.guest.stats.cards(), T = P.host.stats; assert.equal(S[0].rows[0][1], `${T.r[1].makes} of ${T.r[1].shots}`); assert.equal(S[0].rows[1][1], String(T.r[1].got)); assert.equal(S[1].rows[0][1], `${T.r[0].makes} of ${T.r[0].shots}`);
  P.late.sim = G; const late = new DriverStats(G, G.robots[0]).cards(); assert.equal(late[0].rows[0][1], S[0].rows[0][1], 'also for a page that was loaded again in between');
  // replay
  const F = P.guest.cam.finish(), out = Object.assign(F, { log: g, head: headOf(G, { me: 0, id: 'f1', at: 1, kind: 'online', seed: 1, names: G.robots.map(r => r.spec.name), plates: ['1', '2'] }) }), bytes = await save(out), back = await load(bytes); assert.ok(bytes.byteLength < 200000 && back.robots.length === 2 && back.balls.length >= 40); console.log('film', bytes.byteLength, 'bytes'); assert.ok(!P.guest.cam.broken, String(P.guest.cam.broken)); assert.equal(back.head.kind, 'online');
});
