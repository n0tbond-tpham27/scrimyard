// The simulation in a worker (src/aside): the same match comes out, bit for bit, and the mirror on the page answers every question like the real simulation.
import test from 'node:test'; import assert from 'node:assert/strict';
import { startOf, loadSpecs, stateHash, field, RAPIER } from './fuzz-lib.mjs';
import { Engine } from '../src/aside/engine.js';
import { createMirror } from '../src/aside/mirror.js';
import { FlowerAssist, flowerCommand, flowerPrompt } from '../src/ui/flower.js';
import { predictPath, shotEnvelope } from '../src/sim/aim.js';
import { Recorder } from '../src/ranked/replay.js';
import { Recorder as Log, pack } from '../src/analysis/recorder.js';
import { isParked, hasLeft } from '../src/game/scoring.js';
import { createSim } from '../src/sim/engine.js';
import { forgetSpots } from '../src/game/pilot.js';
import { DT } from '../src/shared/constants.js';

const S = loadSpecs(false), SL = [['red', 1], ['red', 2], ['blue', 1], ['blue', 2]], IDS = ['lambdabot', 'vespa', 'wxyz-ri3d'];
const line = ids => ids.map((id, i) => ({ spec: S[id], alliance: SL[i][0], slot: SL[i][1], controller: i ? 'bot' : 'player', ...(i ? { bot: { level: 'worlds', style: 'offense' } } : null) }));
const cmd = i => ({ fwd: Math.sin(i / 40), strafe: Math.cos(i / 55), turn: Math.sin(i / 90) * .5, intake: 1, shoot: i % 120 > 80, autoAim: true, spin: false, turret: 0, hood: 0, flower: i % 700 > 500, rpmTrim: i % 300 > 250 ? 20 : 0, pilot: false });
const dts = i => [1 / 60, 1 / 60, 1 / 58, 1 / 144, 1 / 30, .009, .0002][i * 7919 % 7];

/** What Play.step() does without a worker. */
class Near {
  constructor(sim, A, log) { Object.assign(this, { sim, A, acc: 0, log }); for (let i = 0; i < 40 && sim.match.phase === 'pre'; i++) sim.step(); sim.drainEvents(); }
  frame(c, dt, on, _, hands = true) { const { sim, A } = this; c = flowerCommand(A, c, dt, { on, driving: hands || !['auto', 'transition'].includes(sim.match.phase) }); this.cmd = c; Object.assign(sim.robots[0].cmd, c); this.acc = Math.min(this.acc + dt, .1); while (this.acc >= DT) { sim.step(); this.acc -= DT; } const ev = sim.drainEvents(); for (const e of ev) this.log.event(e); this.log.sample(); return ev; }
}
/** What link.js does with a worker, without the worker. */
class Far {
  constructor(engine, args) { this.E = engine; engine.brake = Infinity; /* or a busy computer loses steps, as it is meant to */ this.acts = []; this.sim = createMirror({ ...args, act: (...a) => this.acts.push(a) }); this.acc = 0; }
  async open(args) { const a = await this.E.open(structuredClone(args)); for (const h of Object.values(this.sim.field.hives)) h.balance = a.balance; this.sim.robots.forEach((r, i) => { r.startPose = a.starts[i]; }); this.take(a); this.log = new Log(this.sim, { me: 0 }); return this; }
  take(a) { if (a.reset) this.sim.forgetBalls(); a = structuredClone(a); if (a.F) { const F = new Float64Array(a.F); this.sim.feed(a.at.map(o => [F, o])); while (this.sim.waiting) this.sim.step(); } if (a.rare) this.sim.rare(a.rare); if (a.newLog) this.sim.match.log = []; if (a.log) this.sim.match.log.push(...a.log); if (a.tape) this.tape = a.tape; return a.ev; }
  frame(c, dt, on, every = 0, hands = true) { this.acc = Math.min(this.acc + dt, .1); let n = 0; while (this.acc >= DT) { this.acc -= DT; n++; } const m = { n, c, dt, assist: on, auto: hands, acts: this.acts, every }; this.acts = []; const ev = this.take(this.E.frame(m)); for (const e of ev) this.log.event(e); this.log.sample(); return ev; }
}
const ask = sim => { const r = sim.robots, H = sim.field.hives, m = sim.match, plain = o => JSON.parse(JSON.stringify(o)); return {
  t: [sim.steps, sim.time, m.phase, m.clock, m.elapsed, m.flowersOpen, m.remaining, m.foulsEnabled], score: plain(m.score), result: plain(m.result), log: plain(m.log), hash: stateHash(sim),
  hives: ['red', 'blue'].map(a => { const h = H[a]; return [h.angle, h.omega, h.upSide, h.stableSide, h.state, h.tips, h.load(), h.contents().map(b => b.id), h.opening()]; }), flowers: sim.field.flowers.map(f => [f.column().map(b => b.id), f.scoringBalls().map(b => b.id), f.bottomBall()?.id]),
  men: ['red', 'blue'].map(a => { const h = m.humans[a]; const at = h.spot(); return [h.nectarLeft, h.allowance, h.returned, h.queue, h.waiting, h.by, h.canEnter, h.refusal, at]; }),
  balls: sim.balls.list.map(b => [b.id, b.kind, b.state, b.holder, b.r, b.m, { ...b.pos }, { ...b.quat }, b.launchedBy, b.lastTouched, b.launchTime, b.body.isEnabled()]),
  robots: r.map(x => { const { aim, wheels, mech, jamCause, ...T } = x.telemetry, s = aim.solution; return [{ ...x.pos }, { ...x.quat }, { ...x.vel }, { ...x.angvel }, x.yaw, [...x.R], x.held.map(b => b.id), x.enabled, x.tipped, x.trimAz, x.trimEl, x.chassisErr, x.path.inMouth, { ...x.cmd }, T, plain(wheels), { ...mech }, jamCause || null, aim.locked, aim.inRange, aim.yawError, s && [s.ok, s.reason, s.yaw, s.hood, s.rpm, s.dist, s.margin], x.launchKind, x.launcher === x.shooter, x.shootable, x.launcher.liveRPM, predictPath(sim, x), isParked(x, sim.field.zones.loading[x.alliance]), hasLeft(x), x.startPose]; }) }; };

/** First the one, then the other: they share nothing, as if each had a page of its own. each(side, i) runs before a frame; what look() says about it afterwards has to be the same for both. */
async function both(ids, { seed = 3, mode = 'match', options = {}, frames, each = () => {}, look, every = 23, ranked = false }) {
  const robots = line(ids).map(r => ({ ...r, start: startOf(r.alliance, r.slot, r.spec) })), args = { fieldData: field, robots, mode, seed, options }, seen = []; let n = 0, out = null;
  for (const far of [false, true]) {
    forgetSpots(); const a = structuredClone(args), X = far ? await new Far(new Engine(RAPIER), a).open(a) : await near(a), rec = ranked && (far ? (X.acts.push(['record', { v: 1 }]), null) : new Recorder(X.sim, { v: 1 }, () => X.cmd)); let i = 0;
    for (; i < frames && (far ? i < n : X.sim.match.phase !== 'post'); i++) { const [c, dt, on] = each(X.sim, i), was = X.sim.steps, ev = X.frame(c, dt, on, i % 3 ? 0 : 4, !options.playerAuto || options.playerAuto === 'drive'), t = X.sim.steps === was ? null /* a frame too short for a step: only the command is new */ : i % every === 0 || i === frames - 1 || X.sim.match.phase === 'post' ? look(X.sim) : null, w = JSON.stringify([ev, t], (k, v) => v === Infinity ? 'inf' : v === undefined ? null : Object.is(v, -0) ? '-0' : v); if (!far) seen[i] = w; else if (w !== seen[i]) assert.deepEqual(JSON.parse(w), JSON.parse(seen[i]), 'frame ' + i); }
    if (!far) n = i; const end = { tape: far ? X.tape : rec && rec.replay(), log: pack(X.log.finish()), hash: stateHash(X.sim), score: [X.sim.match.score.red.total, X.sim.match.score.blue.total], phase: X.sim.match.phase, X }; if (!far) out = end; else { const { X: _, ...p } = end, { X: __, ...q } = out; if (!ranked) delete p.tape, delete q.tape; assert.deepEqual(p, q); return { ...end, near: out.X, frames: n }; }
  }
}
const near = async a => { const sim = await createSim({ RAPIER, ...a }); return new Near(sim, new FlowerAssist(sim, sim.robots[0]), new Log(sim, { me: 0 })); };
const all = sim => [ask(sim), flowerPrompt(new FlowerAssist(sim, sim.robots[0])), sim.robots.map(r => shotEnvelope(sim, r))];

test('with a routine in AUTO: the same on both sides, and the sticks count for nothing', async () => {
  const r = await both(['vespa', 'lambdabot'], { options: { playerAuto: 'preloads-leave' }, ranked: true, frames: 1500, look: all, each: (sim, i) => { if (!i) sim.match.start(); return [cmd(i), 1 / 60, true]; } }); assert.equal(r.phase, 'auto'); assert.ok(r.near.sim.match.autos[0], 'the routine runs');
});
test('a whole match, driven from the first second of AUTO: same poses, same score, same inputs written down, and the mirror answers alike', async () => {
  const r = await both(['vespa', 'lambdabot', 'wxyz-ri3d', 'vespa'], { ranked: true, frames: 20000, look: all, each: (sim, i) => { if (!i) sim.match.start(); if (i === 6000) sim.match.requestNectar('red'); return [cmd(i), dts(i), true]; } });
  assert.equal(r.phase, 'post'); assert.equal(r.tape.result.red, r.score[0]); console.log(`${r.frames} frames, ${r.score.join(' to ')}, tape of ${r.tape.ops.length}`);
});
test('practice with a new FIELD in between, every robot, FLOWER helper on and off', async () => {
  for (const id of IDS) await both([id, 'vespa'], { mode: 'practice', seed: 9, options: { playerLoad: 2 }, frames: 1500, every: 19, look: all, each: (sim, i) => { if (i === 700) sim.match.resetField(); return [cmd(i * 3), 1 / 60, i % 1000 > 400]; } });
});
test('played again without a word, after a worker died: the same state', async () => {
  const E = new Engine(RAPIER), log = []; let args = null; const open = E.open.bind(E), frame = E.frame.bind(E); E.open = a => { args = structuredClone(a); return open(a); }; E.frame = (m, q) => { log.push(structuredClone(m)); return frame(m, q); };
  const robots = line(['lambdabot', 'vespa']).map(r => ({ ...r, start: startOf(r.alliance, r.slot, r.spec) })), a = { fieldData: field, robots, mode: 'match', seed: 5, options: {} }, F = await new Far(E, a).open(a); F.sim.match.start(); for (let i = 0; i < 2500; i++) F.frame(cmd(i), 1 / 60, true);
  const G = new Engine(RAPIER); await G.open(args); for (const m of log) assert.equal(G.frame(m, true), null); assert.equal(stateHash(G.sim), stateHash(E.sim)); assert.equal(stateHash(F.sim), stateHash(E.sim));
});
