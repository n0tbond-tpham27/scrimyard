// How the AI drivers behave: with a person as partner, on the move, and what they must never do.
import test from 'node:test'; import assert from 'node:assert/strict'; import { mk, loadSpecs, DT } from './fuzz-lib.mjs'; import { range, sum } from './moving.mjs'; import { fetch } from './bots/fetch.mjs'; import { env } from './bots/study.mjs'; import { playStudy, levelJob, table } from './bots/core.js'; import { isParked } from '../src/game/scoring.js';
const S = loadSpecs(), OURS = ['lambdabot', 'vespa', 'wxyz-ri3d'];
/** A person (red 1) and a bot (red 2), alone with the balls put down here */
async function pair({ me = 'lambdabot', bot = 'vespa', at, by, balls = [], seed = 3, level = 'worlds' }) {
  const sim = await mk([{ spec: S[me], alliance: 'red', slot: 1 }, { spec: S[bot], alliance: 'red', slot: 2, controller: 'bot', bot: { level } }], { seed }); for (const r of sim.robots) { r.path.clear(); r.syncHeld(); } for (const b of [...sim.balls.list]) sim.balls.remove(b);
  const [h, r] = sim.robots; h.reset(at); r.reset(by); const put = balls.map(([x, z]) => sim.balls.spawn('pollen', { x, y: .036, z }, null, { fresh: true })); sim.drainEvents(); return { sim, h, r, put };
}
const go = (w, s, c, f) => { for (let i = 0; i < s / DT; i++) { Object.assign(w.h.cmd, { fwd: 0, strafe: 0, turn: 0, intake: 0, shoot: false, spin: false, autoAim: false }, typeof c === 'function' ? c(i * DT) : c); w.sim.step(); if (f?.(i * DT)) return i * DT; } return null; };

test('a bot leaves the ball in front of a person alone', async () => {
  for (const seed of [1, 2, 3]) { const w = await pair({ at: { x: -1.5, z: 1.2, yaw: 0 }, by: { x: -.2, z: 1.45, yaw: 0 }, balls: [[-.75, 1.2], [1.3, 1.2], [1.3, -1.2]], seed }); let who = null;
    go(w, 3, { fwd: .45, intake: 1 }, () => { for (const e of w.sim.drainEvents()) if (e.type === 'intake' && e.ball === w.put[0].id) who = e.robot; return who !== null; }); w.sim.dispose(); assert.equal(who, 0, 'seed ' + seed); }
});
test('a bot steps out of the way of a person who drives at it', async () => {
  for (const [x, z, yaw] of [[-1.4, 1.3, 0], [-1.3, 1.2, 0]]) { const w = await pair({ at: { x, z, yaw }, by: { x: .1, z: 1.25, yaw: 1 }, balls: [] }); let touch = 0, far = -9;
    go(w, 1.6, { fwd: .6 }, () => { const d = Math.hypot(w.h.pos.x - w.r.pos.x, w.h.pos.z - w.r.pos.z); if (d < .4) touch += DT; far = Math.max(far, w.h.pos.x); }); w.sim.dispose(); assert.ok(touch < .25, `in contact for ${touch.toFixed(2)} s`); assert.ok(far > .22, `the person got only to ${far.toFixed(2)}`); }
});
test('a person who stands in front of the CELL with a load has that place', async () => {
  const w = await pair({ at: { x: -.33, z: 1.35, yaw: Math.PI / 2 }, by: { x: -1.3, z: -.2, yaw: 0 }, balls: [] }); const four = [0, 1, 2, 3].map(i => w.sim.balls.spawn('pollen', { x: 0, y: 1 + i * .1, z: 0 }, null, { fresh: true })); w.r.preload(four.slice(0, 2)); w.h.preload(four.slice(2)); let near = 9;
  go(w, 6, {}, () => { near = Math.min(near, Math.hypot(w.h.pos.x - w.r.pos.x, w.h.pos.z - w.r.pos.z)); }); assert.ok(w.r.held.length === 0, 'the bot launched from somewhere else'); w.sim.dispose(); assert.ok(near > .45, 'came as close as ' + near.toFixed(2));
});
test('launching while driving: nearly every shot that is let go scores, also when the driver changes direction', async () => {
  for (const id of OURS) for (const [pattern, min] of [['steady', .85], ['weave', .78]]) { const q = sum(await range({ id, pattern, n: 36, seed: 5 })); assert.ok(q.shots > 25, `${id} ${pattern}: only ${q.shots} shots`); assert.ok(q.hit / q.shots >= min, `${id} ${pattern}: ${q.hit} of ${q.shots}`); }
});
test('a ball that is already past the gate stays aimed, whatever the driver lets go of', async () => {
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); for (const id of OURS) { const w = await mk([{ spec: S[id], alliance: 'red', slot: 1 }], { seed: 4 }), r = w.robots[0]; r.reset({ x: -.9, z: 1.35, yaw: 1 }); let shots = 0, bad = 0; w.drainEvents();
    for (let i = 0, off = 0; i < 5 / DT; i++) { if (r.path.items[0]?.s > r.path.gate + .004 && !off) off = i; const c = off ? { shoot: false, spin: false, autoAim: false, turn: .6, strafe: .6 } : { shoot: i > 1.5 / DT, spin: true, autoAim: true, turn: 0, strafe: 0 }; Object.assign(r.cmd, c); w.step(); for (const e of w.drainEvents()) if (e.type === 'shot') { shots++; if (Math.abs(r.yawErr) > .06 || !r.solution) bad++; } if (off && i > off + 1 / DT) break; }
    w.dispose(); assert.ok(shots >= 1, id); assert.equal(bad, 0, `${id}: ${bad} of ${shots} left without aim`); }
});

/** One bot and some balls, until it has n on board; the seconds it took, or null */
async function fetchAll({ id, at, balls, n, hold = [], limit = 8, seed = 5, each }) {
  const sim = await mk([{ spec: S[id], alliance: 'red', slot: 1, controller: 'bot', bot: { level: 'worlds' } }], { seed }), r = sim.robots[0]; r.path.clear(); r.syncHeld(); for (const b of [...sim.balls.list]) sim.balls.remove(b); r.reset(at);
  if (hold.length) { const h = hold.map((k, i) => sim.balls.spawn(k, { x: 0, y: 1 + i * .1, z: 0 }, null, { fresh: true })); for (const b of h) { if (b.kind === 'pollen') r.preload([b]); else r.path.lane.take(b, r.path.lane.at(0)); } } const n0 = r.held.filter(b => b.kind === 'pollen').length;
  for (const [x, z, vx = 0, vz = 0, kind = 'pollen'] of balls) { const b = sim.balls.spawn(kind, { x, y: kind === 'pollen' ? .036 : .046, z }, null, { fresh: true }); if (vx || vz) b.body.setLinvel({ x: vx, y: 0, z: vz }, true); }
  const d = sim.match.drivers[0], own = d.decide.bind(d); d.decide = () => { const m = own(); return m === 'shoot' ? 'collect' : m; }; let t = null; for (let i = 0; i < limit / DT; i++) { sim.step(); each?.(r, sim); if (r.held.filter(b => b.kind === 'pollen').length - n0 >= n) { t = i * DT; break; } } sim.dispose(); return t;
}
test('a bot catches a ball that rolls along the wall, instead of driving behind it', async () => { for (const id of OURS) { const t = await fetchAll({ id, at: { x: -1.2, z: 1.2, yaw: 0 }, balls: [[-.6, 1.757, .55, 0]], n: 1 }); assert.ok(t !== null && t < 5, `${id}: ${t}`); } });
test('NECTAR in the way does not stop the intake of a robot that takes only POLLEN', async () => { for (const id of ['lambdabot', 'wxyz-ri3d']) { const t = await fetchAll({ id, at: { x: -1, z: .9, yaw: -Math.PI / 2 }, hold: ['pollen'], balls: [[-1, 1.757], [-.9, 1.747, 0, 0, 'nectarBlue']], n: 1 }); assert.ok(t !== null && t < 5, `${id}: ${t}`); } });
test('VESPA goes on collecting with its own NECTAR on board', async () => { const t = await fetchAll({ id: 'vespa', at: { x: -1.2, z: 1.2, yaw: 0 }, hold: ['nectarRed'], balls: [[-.7, 1.2], [-.4, 1.3]], n: 2 }); assert.ok(t !== null && t < 6, String(t)); });
test('one ball anywhere: a Hard bot gets it nearly always and without fumbling', async () => { for (const id of OURS) for (const [where, min, most] of [['floor', .85, 1.2], ['wall', .85, 1.3], ['corner', .5, 1.4]]) { const q = await fetch({ id, where, n: 14, seed: 9 }); assert.ok(q.got >= min, `${id} ${where}: ${q.miss.join(' | ')}`); assert.ok(q.extra < most, `${id} ${where}: ${q.extra.toFixed(2)} s`); } });
test('Easy, Medium and Hard are three different things, and none of them collects fouls', async () => {
  const mean = {}; let fouls = 0; for (const lv of ['rookie', 'regional', 'worlds']) { const L = []; for (const k of [901, 902]) L.push(await playStudy(levelJob(k, lv), env)); mean[lv] = table(L).total; fouls += L.reduce((s, m) => s + Object.values(m.foul).reduce((a, b) => a + b, 0), 0); }
  assert.ok(mean.rookie < 95, 'Easy ' + mean.rookie); assert.ok(mean.regional > 1.6 * mean.rookie, JSON.stringify(mean)); assert.ok(mean.worlds > mean.regional, JSON.stringify(mean)); assert.ok(fouls <= 2, fouls + ' fouls in 6 matches');
});
test('a parked bot stays parked', async () => {
  for (const id of OURS) { const sim = await mk([{ spec: S[id], alliance: 'red', slot: 1, controller: 'bot', bot: { level: 'worlds' } }], { seed: 6 }), r = sim.robots[0], d = sim.match.drivers[0], z = sim.field.zones.loading.red; r.path.clear(); r.syncHeld(); r.reset({ x: -.6, z: -1.3, yaw: 2 }); d.decide = () => 'park'; let since = null, out = 0;
    for (let i = 0; i < 7 / DT; i++) { sim.step(); const p = isParked(r, z); if (p && since === null && Math.hypot(r.vel.x, r.vel.z) < .1) since = i * DT; if (since !== null && !p) out++; } sim.dispose(); assert.ok(since !== null && since < 4, `${id} parked after ${since}`); assert.equal(out, 0, id + ' drove out of the zone again'); }
});
test('AUTO: Hard bots stay on their own side of the centre line', async () => {
  let worst = -9; for (const k of [1015, 1038]) { const j = levelJob(k, 'worlds'), sim = await mk(j.r.map(([id], i) => ({ spec: S[id], alliance: i < 2 ? 'red' : 'blue', slot: 1 + i % 2, controller: 'bot', bot: { level: 'worlds' } })), { mode: 'match', seed: j.seed }); sim.match.start();
    while (sim.match.phase === 'auto') { sim.step(); if (sim.steps % 24 === 0) for (const r of sim.robots) worst = Math.max(worst, r.pilot.overLine(r.pos.x, r.yaw)); } assert.equal(sim.match.log.filter(l => l.rule === 'G402').length, 0); sim.dispose(); }
  assert.ok(worst < .2, `reached ${worst.toFixed(2)} m over the line`);
});
test('a slow driver lets go of a pinned opponent even while thinking', async () => {
  const sim = await mk([{ spec: S.vespa, alliance: 'red', slot: 1, controller: 'bot', bot: { level: 'rookie' } }, { spec: S.lambdabot, alliance: 'blue', slot: 1 }], { seed: 8 }), [r, o] = sim.robots, d = sim.match.drivers[0]; r.reset({ x: 0, z: 1.2, yaw: 0 }); o.reset({ x: .5, z: 1.2, yaw: 0 });
  d.pause = 5; sim.match.rules.pins.push({ pinner: r, pinned: o, count: 1.2, update: () => true, step: () => true }); const p0 = r.pos.x; d.p.begin(1 / 60); d.run(1 / 60); assert.ok(Math.hypot(d.p.cmd.fwd, d.p.cmd.strafe) > .1, 'it backs off'); assert.ok(p0 !== undefined); sim.match.rules.pins.length = 0; d.leave = null; d.p.begin(1 / 60); d.run(1 / 60); assert.equal(Math.hypot(d.p.cmd.fwd, d.p.cmd.strafe), 0, 'and thinks on afterwards'); sim.dispose();
});
test('a robot with a placing arm and nothing but NECTAR on board puts it into a FLOWER', async () => {
  const sp = structuredClone(S['swyft-itkan'] || S.vespa); sp.flower.score ||= { height: .6, cycleS: 1.5 }; const sim = await mk([{ spec: sp, alliance: 'red', slot: 1, controller: 'bot', bot: { level: 'worlds' } }], { mode: 'match', seed: 3 }), r = sim.robots[0], m = sim.match; m.start(); while (m.phase !== 'teleop') sim.step(); m.clock = 58;
  r.path.clear(); r.syncHeld(); for (const b of [...sim.balls.list]) if (b.state === 'free' && b.pos.y < .1 && !sim.field.flowers.some(f => Math.hypot(f.pos.x - b.pos.x, f.pos.z - b.pos.z) < .1)) sim.balls.remove(b);
  const n = sim.balls.spawn('nectarRed', { x: 0, y: 1, z: 0 }, null, { fresh: true }); if (r.path.lane) r.path.lane.take(n, r.path.lane.at(0)); else r.preload([n]); assert.equal(r.held.length, 1); sim.drainEvents(); let t = null; for (let i = 0; i < 20 / DT && t === null; i++) { sim.step(); for (const e of sim.drainEvents()) if (e.type === 'place') t = i * DT; } sim.dispose(); assert.ok(t !== null && t < 15, String(t));
});
// before SIM 6: up to 15 s at a FLOWER, a hand's width beside it, and up to 10 s at places from which VESPA cannot shoot
test('an AI driver empties a FLOWER at the first try, from anywhere', async () => { const { task } = await import('./bots/visit.mjs'); for (const id of OURS) for (let k = 1; k < 9; k++) { const q = await task('flower', id, k, { level: k % 2 ? 'regional' : 'worlds' }); assert.ok(q.s < 6 && q.n >= 3, `${id} ${k}: ${q.s.toFixed(1)} s, ${q.n} balls`); } });
test('VESPA waits at no place where it cannot shoot', async () => { const { task } = await import('./bots/visit.mjs'); for (let k = 100; k < 120; k++) { const q = await task('shoot', 'vespa', k, { level: k % 2 ? 'regional' : 'worlds' }); assert.ok(q.s < 6, `${k}: ${q.s.toFixed(1)} s`); } });
