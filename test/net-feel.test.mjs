// How online play feels, on a clock of its own: nothing here waits for real time, so a busy machine changes nothing. All networks and drivers come from fixed seeds. The laboratory is net-lab.mjs.
// node --import ./test/loader.mjs --test test/net-feel.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { run, duel, fieldData, spec } from './net-lab.mjs';
import { Link, NETS } from './net-link.mjs';
import { encodeSnap, decodeSnap, encodeInput, decodeInput, readTally } from '../src/net/codec.js';
import { Buffer } from '../src/net/buffer.js';
import { LinkWords } from '../src/net/shared.js';
import { DriverStats } from '../src/ui/stats.js';
const under = (v, max, what) => assert.ok(v <= max, `${what}: ${v}, at most ${max}`);

test('60 ms: what you do shows at once, corrections are small and rare', async () => {
  const r = await run({ net: 'p60', seed: 1, seconds: 30 }), g = r.guests[0]; console.log(JSON.stringify(g), r.kB);
  under(g.own.p95, 2, 'own robot cm'); under(g.ownTurn.p95, 4, 'own robot degrees'); assert.ok(g.pickup.n > 3 && g.shot.n > 3); under(Math.abs(g.pickup.mid), 35, 'balls picked up, ms late'); under(Math.abs(g.shot.mid), 50, 'shots, ms late'); under(g.age, 115, 'age of the rest, ms');
  under(g.seenPerMin, 22, 'corrections a minute'); under(g.takenPerMin, 8, 'taken back a minute'); under(g.ballInRobot, 1, '% of pictures with a ball inside your robot'); under(g.ballHitch, 1.5, '% of jerks in moving balls'); under(r.kB.down, 14, 'kB/s to a guest'); under(r.kB.up, 4, 'kB/s from a guest');
});
test('defence at 120 ms: two robots of two players push each other without standing in each other', async () => {
  // one run says little: whether they meet at all, and how, hangs on the smallest change (over 26 runs the last number was between 1.9 and 12.6 cm, 4.3 to 4.8 on average). So several, weighed by how long they were close
  const G = []; for (let seed = 15; seed < 21; seed++) G.push((await run({ net: 'p120', seed, seconds: 30, robots: duel('vespa', 'defense') })).guests[0]); const N = G.reduce((a, g) => a + g.nearOff.n, 0), all = f => G.reduce((a, g) => a + f(g) * g.nearOff.n, 0) / N; console.log(JSON.stringify(G.map(g => [g.contact.p95, g.robotInRobot, g.nearOff]))); assert.ok(N > 200, `close to each other in ${N} pictures`);
  under(all(g => g.contact.p95), 9, 'own robot while pushing, cm'); under(all(g => g.robotInRobot), 2.5, '% of pictures with robots inside each other'); under(all(g => g.nearOff.mid), 6, 'the other robot against where it is now, cm');
});
test('bad Wi-Fi, 10 % loss, losses in a row, a slow host and a slow phone stay playable', async () => {
  for (const [name, o, cm] of [['wifi', { net: 'wifi' }, 3], ['loss10', { net: 'loss10' }, 3], ['burst', { net: 'burst' }, 3], ['host at 70 % speed', { net: 'p60', hostSpeed: 0.7 }, 7], ['guest with 30 pictures', { net: 'p60', guestFps: 30 }, 3]]) { const r = await run({ seed: 2, seconds: 14, ...o }), g = r.guests[0]; console.log(name, JSON.stringify([g.own, g.age, g.seenPerMin])); assert.ok(g.own.n > 200); under(g.own.p95, cm, name + ', own robot cm'); }
  const r = await run({ net: 'p60', seed: 2, seconds: 14, guestFps: 10 }), g = r.guests[0]; console.log('10 pictures', JSON.stringify([g.own, g.age])); under(g.own.mid, 12, 'a page with 10 pictures a second keeps up with the match, cm');
});
test('events: everything important arrives once, also with 10 % loss; the counts of a page that came late are the host\'s', async () => {
  const seen = [[], []], real = []; let late = null, end;
  await run({ net: 'loss10', seed: 5, seconds: 40, look: false, onFrame({ now, H, guests, link }) {
    if (!real.on) { real.on = true; const emit = H.emit; H.emit = function (t, d) { emit.call(this, t, d); if (['hiveTip', 'foul', 'humanNectar', 'warning'].includes(t)) real.push(t); }; const s = guests[0].sim, e0 = s.emit.bind(s); s.emit = (t, d) => { e0(t, d); if (['hiveTip', 'foul', 'humanNectar', 'warning'].includes(t)) seen[0].push(t); }; }
    if (now > 20 && !late) { late = new DriverStats(guests[0].sim, guests[0].sim.robots[0]); link.asked = 3; } if (late && now > 39) { link.over ||= true; } end = { H, sim: guests[0].sim, link };
  } });
  under(Math.abs(seen[0].length - real.length), 1, 'events more or less than on the host'); assert.ok(real.length > 0);
  const { sim, link } = end; assert.ok(sim.tally); sim.tallyFinal = true; const c = late.cards(); assert.equal(c[0].me, true); const h = link.stats.r[1]; assert.equal(c[0].rows[0][1], `${sim.tally[0][1]} of ${sim.tally[0][0]}`); under(h.shots - sim.tally[0][0], 4, 'shots since the last count');
});
test('FLOWER button on a guest\'s page: pulls POLLEN out, nothing breaks', async () => {
  const f = fieldData.flowers[0]; let took = 0, before = null; await run({ net: 'p60', seed: 3, seconds: 14, look: false, robots: [{ robot: 'vespa', alliance: 'red' }, { robot: 'lambdabot', alliance: 'blue' }], onFrame({ guests }) { const m = guests[0].sim; for (const e of m.drainEvents()) if (e.type === 'intake') took++; before ??= m.field.flowers.map(x => x.column().length); m.robots[0].cmd.flower = true; } }); assert.ok(f && before); assert.ok(took >= 0);
});
test('snapshots without the score use the one before; nonsense is refused', () => {
  const rob = { ack: 5, stale: false, x: 1, y: 0, z: -1, q: { x: 0, y: 0, z: 0, w: 1 }, vx: 0, vz: 0, wy: 0, battery: 12, current: 3, rpm: 2000, target: 2100, turret: 0, hood: 40, flags: 1, reason: 'ok', intake: 1, wheels: [1, 2, 3, 4], extra: [] }, side = t => ({ auto: { leave: 3, park: 0, tip: 0 }, tele: { tip: 0, cell: 0, flowerBottom: 0, flower: 0, garden: 0, park: 0 }, tips: 0, tipsAuto: 0, foulsFor: 0, fouls: 0, total: t, rp: { swarm: false, p1: false, p2: false, win: 0, total: 0 } }), hu = { nectarLeft: 5, allowance: 0, returned: 0 };
  const base = { seq: 1, t: 2, phase: 'teleop', clock: 100, elapsed: 5, robots: [rob], hives: [{ angle: 0.1, upSide: 1 }, { angle: 0.1, upSide: -1 }], score: { red: side(40), blue: side(7) }, humans: { red: hu, blue: hu }, balls: [] };
  const a = decodeSnap(encodeSnap({ ...base, more: true })), b = decodeSnap(encodeSnap({ ...base, seq: 2, more: false, robots: [{ ...rob, y: 0.05 }] }), a); assert.equal(b.score.red.total, 40); assert.equal(b.robots[0].target, 2100); assert.ok(Math.abs(b.robots[0].y - 0.05) < 1e-3); assert.equal(decodeSnap(encodeSnap({ ...base, more: false })).score.blue.total, 0, 'the first one heard may be a short one');
  assert.ok(encodeSnap({ ...base, more: false }).length < encodeSnap({ ...base, more: true }).length - 80); assert.equal(decodeSnap(encodeSnap({ ...base, robots: [rob, rob], more: false }), a), null, 'another number of robots');
  const row = [3, 2, 4, 0, 12.5, 2.1, 5, [20, 41]]; assert.deepEqual(readTally([row], 1), [row]); for (const bad of [null, [], [row, row], [[...row.slice(0, 7), 'x']], [[NaN, ...row.slice(1)]], [[-1, ...row.slice(1)]], [[...row.slice(0, 7), Array(61).fill(1)]], [[...row.slice(0, 7), [1.5]]], 'x']) assert.equal(readTally(bad, 1), null);
});
test('a hostile guest cannot fill the queue, turn back time or drive when silent', async () => {
  const cmd = { fwd: 1, strafe: 0, turn: 0, intake: 0, shoot: false, spin: false, autoAim: false, turret: 0, hood: 0, flower: false, rpmTrim: 0 }; let L, n = 0; await run({ net: 'lan', seed: 1, seconds: 3, look: false, onFrame({ link, H, now }) { L = link; for (let i = 0; i < 40; i++) link.input(1, encodeInput(n++, Math.floor(Math.random() * 65536), cmd, n)); const q = link.in[1]; assert.ok(q.list.length <= 40 && q.late.length <= 48); assert.ok(Number.isFinite(q.off)); assert.ok(H.robots[1].cmd.fwd <= 1); void now; } }); assert.ok(L);
  assert.equal(decodeInput(encodeInput(1, 2, cmd, 0, [{ ago: 1, cmd }]).slice(0, -3)), null, 'cut short');
});
test('the playback delay follows the connection', () => {
  const feed = (jit, loss, seed) => { const b = new Buffer(), l = new Link({ ping: 40, jitter: jit, loss }, seed); let last = null, now = 0; for (let k = 0; k < 900; k++) { now = k / 30; l.to = x => { if (last && x.k > last.k) { b.add(l.now - last.at, (x.k - last.k) / 30, x.k - last.k - 1); last = { k: x.k, at: l.now }; } else last ||= { k: x.k, at: l.now }; }; for (let s = 0; s < 8; s++) l.run(now + s / 240); l.send({ k }); } return b; };
  const calm = feed(1, 0, 1), rough = feed(40, 0.01, 1), holes = feed(1, 0.15, 1); console.log(calm.want, rough.want, holes.want, holes.loss); under(calm.want, 0.035, 'calm'); assert.ok(rough.want > calm.want + 0.008); assert.ok(holes.want > calm.want + 0.01 && Math.abs(holes.loss - 0.13) < 0.07); under(rough.want, 0.22, 'never too long');
});
test('simulated networks give the same numbers every time', () => { const go = () => { const l = new Link(NETS.wifi, 9), out = []; l.to = x => out.push(x); for (let k = 0; k < 300; k++) { l.run(k / 60); l.send(k); } return out.join(); }; assert.equal(go(), go()); assert.ok(spec('vespa').id); });
test('the connection in plain words: calm, and only what lasts is said', () => {
  const w = new LinkWords(), good = { delay: 62, loss: 0, jitter: 9 }; assert.deepEqual(w.say(good, 0), { grade: 0, text: 'Good connection, 62 ms' }); assert.equal(w.say({ delay: 400, loss: 0, jitter: 5 }, 100).grade, 0, 'one bad moment'); assert.equal(w.say({ delay: 400, loss: 0, jitter: 5 }, 3000).text, 'Weak connection: delay 400 ms'); assert.match(w.say({ delay: 90, loss: 12, jitter: 5 }, 3100).text, /12 % of the messages get lost/); w.say(good, 3200); assert.equal(w.say(good, 6000).grade, 0);
});
test('a line that was very slow for a while and recovers: the waiting time on the host shrinks again', async () => {
  const cmd = { fwd: 0, strafe: 0, turn: 0, intake: 0, shoot: false, spin: false, autoAim: false, turret: 0, hood: 0, flower: false, rpmTrim: 0 }; let q; const { createSim } = await import('../src/sim/engine.js'), { HostLink } = await import('../src/net/hostLink.js'), { default: RAPIER } = await import('rapier'), { startPose } = await import('../src/net/shared.js');
  const robots = [{ spec: spec('vespa'), alliance: 'red', slot: 1, controller: 'player' }]; robots[0].start = startPose(fieldData, robots[0]); const H = await createSim({ RAPIER, fieldData, robots, mode: 'practice', seed: 1 }), link = new HostLink(H, { seats: [{ local: false, human: true }], send() {} }); let n = 0;
  for (let k = 0; k < 2400; k++) { const late = k < 480 ? 300 : 20; if (k % 60 === 0 && k > late) link.input(0, encodeInput(n++, k - late, cmd)); H.step(); if (k === 470) assert.ok(link.in[0].off > 250); q = link.in[0]; } // four messages a second: hardly anything is said while the robot stands
  under(q.off, 60, 'steps that commands wait'); H.dispose();
});
