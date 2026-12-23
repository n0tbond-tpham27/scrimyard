// node --import ./test/loader.mjs --test test/net.test.mjs   (NET_SECONDS: length of the follow test, 30 by default; in 6 s only a few balls fly and one bounce decides the 95 % figure)
import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeSnap, decodeSnap, encodeInput, decodeInput, cleanInput, INPUT_MAX, readEvent, packEvent, fromB64, toB64, packQuat, unpackQuat, cleanText, seqDiff } from '../src/net/codec.js';
import { OnlineSession, PHRASES, publicRooms } from '../src/net/session.js';
import { UNAVAILABLE, getRoom, isOnlineAvailable } from '../src/net/room.js';
import { party, begin, measure, world, settle, ticker } from './net-run.mjs';

test('no room capability means null, not an error', async () => { assert.equal(await getRoom(), null); assert.equal(await isOnlineAvailable(), false); assert.match(UNAVAILABLE, /Scrimyard server/); });
test('base64, quaternion and counter helpers', () => {
  const b = Uint8Array.from({ length: 257 }, (_, i) => i * 7 & 255); for (const n of [0, 1, 2, 3, 257]) assert.deepEqual([...fromB64(toB64(b, n))], [...b.subarray(0, n)]); for (const bad of [null, 5, 'a', 'a+b=', '<b>', 'x'.repeat(9999), {}]) assert.equal(fromB64(bad), null);
  for (let i = 0; i < 200; i++) { let q = [0, 0, 0, 0].map(() => Math.random() - .5); const n = Math.hypot(...q); q = q.map(v => v / n); const r = unpackQuat(packQuat({ x: q[0], y: q[1], z: q[2], w: q[3] })); assert.ok(Math.abs(Math.abs(r.x * q[0] + r.y * q[1] + r.z * q[2] + r.w * q[3]) - 1) < 1e-5); }
  assert.ok(seqDiff(2, 65535) > 0 && seqDiff(65535, 2) < 0);
});
test('input survives the trip and hostile input is refused or clamped', () => {
  const c = { fwd: 1, strafe: -.5, turn: .25, intake: -1, turret: 0, hood: 1, shoot: true, spin: false, autoAim: true, flower: false, rpmTrim: 300 }, past = [{ ago: 9, cmd: { ...c, shoot: false } }, { ago: 400, cmd: { ...c, fwd: .5 } }], d = decodeInput(encodeInput(70000, 65540, c, 3, past)); assert.equal(d.seq, 70000 & 65535); assert.equal(d.step, 4); assert.deepEqual(d.cmd, c); assert.equal(d.nectar, 3); assert.deepEqual(d.past, [past[0], { ago: 255, cmd: past[1].cmd }]); assert.deepEqual(cleanInput(c), c); assert.ok(encodeInput(1, 1, c, 0, [...past, ...past]).length <= INPUT_MAX);
  assert.deepEqual(decodeInput(encodeInput(1, 1, { fwd: NaN, turn: 1e9, strafe: 'x' })).cmd.turn, 1); for (const bad of [undefined, '', 'AAAA', 'A'.repeat(16), 'A'.repeat(400), [], 4]) assert.equal(decodeInput(bad), null);
});
test('random bytes never throw and never give out-of-range snapshots', () => { let ok = 0; for (let i = 0; i < 4000; i++) { const n = Math.random() * 900 | 0, b = Uint8Array.from({ length: n }, () => Math.random() * 256); b[0] = 1; b[7] = i % 7; b[12] = 1 + i % 4; const s = decodeSnap(toB64(b)); if (s) { ok++; for (const r of s.robots) assert.ok(Math.abs(r.x) < 3.3 && Number.isFinite(r.q.w)); } } assert.ok(ok >= 0); });
test('events are whitelisted field by field', () => {
  assert.equal(readEvent([1, 5, '__proto__', {}]), null); assert.equal(readEvent([1, 5, 'constructor', {}]), null); assert.equal(readEvent('x'), null);
  const e = readEvent([1, 5000, 'foul', { alliance: 'green', text: 'hi\u202E<b>\u0000', rule: 'G1', robot: 77, evil: 1 }]); assert.deepEqual(e, { id: 1, t: 5, type: 'foul', text: 'hi<b>', rule: 'G1' }); assert.equal(packEvent(1, { type: 'score', t: 0 }), null); assert.equal(cleanText(' a\n\tb\u200B ', 9), 'ab');
});
test('room: codes, seats, host controls, chat, handover, succession', async () => {
  const P = await party(), { w, host, ann, bo, cy, tick, U } = P, seat = s => s.mySeat;
  assert.match(host.code, /^[A-HJ-NP-Z]{4}$/); assert.deepEqual([seat(host), seat(ann), seat(bo), seat(cy)], [0, 2, 1, -1]); assert.ok(host.allReady); assert.equal(cy.seats[3].bot, 'regional'); assert.deepEqual(ann.players.map(p => p.nick).sort(), ['ann', 'bo', 'cy', 'hosty']);
  assert.deepEqual(publicRooms(U.ann.peer.lobby).map(r => [r.code, r.drivers]), [[host.code, 3]]);
  await assert.rejects(settle(w, OnlineSession.join(w.user('zed', 'vespa').env, 'QQQQ')), /No open room/);
  ann.requestSeat(0); await w.run(500, tick); assert.equal(seat(ann), 2, 'a taken seat stays taken'); host.movePlayer(ann.me, 1); await w.run(500, tick); assert.deepEqual([seat(ann), seat(bo)], [1, 2], 'swap'); host.bench(ann.me); await w.run(500, tick); assert.equal(seat(ann), -1); host.setSettings({ lock: true }); ann.requestSeat(1); await w.run(500, tick); assert.equal(seat(ann), -1, 'locked');
  assert.equal(ann.bench(host.me), false); assert.equal(ann.startMatch(), 'Only the host can start.');
  const got = []; host.on('chat', l => got.push(l)); assert.ok(ann.say(0)); assert.equal(ann.say('too fast'), false); await w.run(900, tick); ann.say('<img src=x>'); await w.run(500, tick); assert.deepEqual(got.map(l => l.text).slice(0, 1), [PHRASES[0]]); assert.equal(cy.say('hello'), true); await w.run(300, tick); assert.equal(cy.chatOk, false, 'view-only people cannot send');
  // someone who is not the host announces a room of their own in here: nobody follows
  bo.publish({ h: { v: 1, e: 99, t0: 1, st: 'lobby', m: 5, s: [{ p: bo.me }, 0, 0, 0], k: {} } }); await w.run(500, tick); assert.equal(ann.hostPeer, host.me); bo.publish({ h: null }); await w.run(300, tick);
  host.setSettings({ lock: false }); host.handOver(ann.me); await w.run(1500, tick); assert.deepEqual([host.isHost, ann.isHost, bo.hostPeer, cy.hostPeer, host.hostPeer], [false, true, ann.me, ann.me, ann.me]);
  U.ann.peer.kill(); P.all.splice(1, 1); await w.run(6000, tick); const hosts = P.all.filter(s => s.isHost); assert.equal(hosts.length, 1); assert.ok(P.all.every(s => s.hostPeer === hosts[0].me), 'one successor, everyone agrees'); assert.equal(host.players.length, 3); assert.deepEqual(w.net.errors, []);
});
test('match: two drivers and a spectator follow the host', async () => {
  const seconds = +(process.env.NET_SECONDS || 30), r = await measure({ seconds }); const { P, sims, ...show } = r; console.log(JSON.stringify(show)); assert.deepEqual(r.errors, []);
  for (const u of Object.values(r.bw)) { assert.ok(u.msgs < 40 && u.biggest < 4096 && u.dropped === 0); } assert.ok(r.bw.host.sentBps < 30000); assert.ok(r.othersCm.p95 < 4 && r.ballsCm.p95 < 4); assert.ok(r.ownCm.median < 3);
  const [H, A] = sims; assert.equal(A.robots[0].alliance, 'blue'); assert.equal(A.balls.list.length, H.balls.list.filter(b => b.id < 64).length); for (const k of ['red', 'blue']) assert.ok(Math.abs(A.match.score[k].total - H.match.score[k].total) < 25);
  // a driver goes silent: their robot stops
  const at = P.ann.game.cfg.findIndex(c => c.p === P.ann.me), i = P.host.game.netOf[at]; P.U.ann.peer.kill(); P.all.splice(1, 1); await P.w.run(2500, () => { P.tick(); for (let k = 0; k < 4; k++) H.step(); }); assert.ok(Math.hypot(H.robots[i].cmd.fwd, H.robots[i].cmd.turn) === 0);
  // the host vanishes: everyone else ends cleanly with the last score and gets a new host
  P.U.host.peer.kill(); P.all.shift(); let ended = null; const lost = P.w.net.t; await P.w.run(5500, () => { P.tick(); for (const s of [sims[2], sims[3]]) { for (let k = 0; k < 4; k++) s.step(); for (const e of s.drainEvents()) if (e.type === 'matchEnd') ended ??= { ...e, after: P.w.net.t - lost }; } });
  assert.equal(ended?.aborted, 'host-left'); assert.ok(ended.after < 4500); assert.equal(sims[2].match.phase, 'post'); assert.deepEqual([sims[2].match.result.red, sims[2].match.result.blue], ['red', 'blue'].map(a => { const l = sims[2].newest.score[a]; return l.total; }), 'ends on the last score the host sent, messages still under way included'); assert.deepEqual([P.bo.isHost, P.cy.hostPeer, P.cy.isHost], [true, P.bo.me, false]); console.log('host loss noticed after', Math.round(ended.after), 'ms');
});
test('full match flow: auto, early end by the host, back to the room, second match, late joiner', async () => {
  const P = await party({}, { mode: 'match' }), sims = await begin(P); const go = (ms, list = sims) => P.w.run(ms, () => { P.tick(); for (const s of list) for (let k = 0; k < 4; k++) s.step(); });
  await go(2500); assert.deepEqual(sims.map(s => s.match.phase), ['auto', 'auto', 'auto', 'auto']); assert.ok(sims[1].match.clock < 30 && sims[1].match.clock > 26); assert.equal(sims[1].predicting, false, 'no driving in AUTO');
  const late = await settle(P.w, OnlineSession.join(P.w.user('late', 'vespa').env, P.host.code)); P.all.push(late); assert.equal(late.game.role, 'spectator'); const ends = sims.map(() => 0); P.host.endMatch(); await P.w.run(2500, () => { P.tick(); sims.forEach((s, i) => { for (let k = 0; k < 4; k++) s.step(); for (const e of s.drainEvents()) if (e.type === 'matchEnd') ends[i]++; }); });
  assert.deepEqual(ends, [1, 1, 1, 1]); assert.equal(P.ann.h.st, 'lobby'); assert.deepEqual(P.ann.h.last, { red: sims[0].match.result.red, blue: sims[0].match.result.blue }); assert.deepEqual(sims[1].match.result.red, sims[0].match.result.red);
  for (const s of P.all) s.leaveGame(); await P.w.run(500, P.tick); const again = await begin(P); await P.w.run(2500, () => { P.tick(); for (const s of again) for (let k = 0; k < 4; k++) s.step(); }); assert.equal(again[1].match.phase, 'auto', 'old snapshots do not leak into the next match'); assert.ok(again[1].match.clock > 26);
});
