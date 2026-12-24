// The rules by which the game chooses the quality of its picture (src/ui/quality.js), played against devices of different speed.
import test from 'node:test'; import assert from 'node:assert/strict'; import { Quality, SHARP, PLAIN, LAST } from '../src/ui/quality.js';
/** A device: card(level) ms, script ms, a screen of hz. Returns what happened, second by second. */
function play(q, { card, script = 3, hz = 60, hold = 0, dpr = 2 }, secs = 30) {
  let t = 0, thin = 0; const log = [], V = 1000 / hz; while (t < secs * 1000) { const cap = Math.min(q.cap || 60, hold || 60), need = Math.max(card(q.ql, dpr), script), ms = Math.max(Math.ceil(need / V - 1e-6) * V, 1000 / cap); t += ms; if (ms > 1000 / (q.cap || 60) + 4) thin += ms; if (q.feed(ms, script, q.cap || 60)) log.push([+(t / 1000).toFixed(1), q.ql, q.steady]); } return { log, thin: thin / 1000 };
}
const points = (l, dpr) => Math.min(SHARP[l], dpr) ** 2, card = (k, corners) => (l, dpr) => l < PLAIN ? corners + k * points(l, dpr) : corners * .4 + k * .1 * points(l, dpr);
const phone = o => new Quality({ start: 1, mobile: true, dpr: 2, ...o });
test('a phone that keeps up keeps its picture', () => { const q = phone(), r = play(q, { card: card(4, 3) }, 120); assert.deepEqual(r.log, []); assert.equal(q.note(5), null); assert.equal(q.ql, 1); });
test('a computer that keeps up keeps its picture, one slow picture now and then does not matter', () => { const q = new Quality({ start: 0, dpr: 1 }); for (let i = 0; i < 4000; i++) q.feed(i % 70 === 0 ? 90 : 16.7, 3, 60); assert.equal(q.ql, 0); });
test('a very slow card gets the plain picture within two seconds', () => { const q = phone(), r = play(q, { card: card(22, 14) }); assert.equal(q.ql, PLAIN); assert.ok(r.log[0][0] < 2 && r.log.length <= 2, JSON.stringify(r)); assert.ok(r.thin < 5); });
test('a little too slow: a little less sharp first', () => { const q = phone(), r = play(q, { card: card(7, 3) }); assert.equal(q.ql, 2); assert.equal(q.steady, false); assert.ok(r.log[0][0] < 3); });
test('slow physics: an even 30 at once, the picture stays', () => { const q = phone(), r = play(q, { card: card(4, 3), script: 24 }); assert.deepEqual([q.ql, q.steady], [1, true]); assert.ok(r.log[0][0] < 3); });
test('the slowest of all: lowest level, 30, and it stays there', () => { const q = phone(), r = play(q, { card: card(100, 60) }, 60); assert.deepEqual([q.ql, q.steady], [LAST, true]); assert.ok(r.log.at(-1)[0] < 7, JSON.stringify(r.log)); });
test('a browser that holds 30 by itself gets its sharp picture back', () => { const q = phone(), r = play(q, { card: card(4, 3), hold: 30 }, 60); assert.equal(q.ql, 1); assert.ok(q.held && r.log.length <= 3, JSON.stringify(r.log)); assert.equal(q.note(1).ql, 1); });
test('remembered: the next visit starts there; up only at the start of a match, once, then no more', () => {
  const dev = { card: card(22, 14) }, q = phone(); play(q, dev, 100); q.begin(); play(q, dev, 100); let n = phone({ saved: JSON.parse(JSON.stringify(q.note(1000))), now: 2000 }); assert.equal(n.ql, PLAIN); const seen = [];
  for (let m = 0; m < 8; m++) { n.begin(); seen.push(n.ql); play(n, dev, 100); n = phone({ saved: n.note(3000), now: 4000 }); } assert.ok(seen.filter(l => l < PLAIN).length <= 2, seen.join()); assert.equal(seen.at(-1), PLAIN);
  assert.equal(phone({ saved: q.note(1000), now: 30 * 864e5 }).slow[1] <= 1, true); assert.equal(new Quality({ start: 0, saved: q.note(1) }).ql, 0, 'other settings: from the beginning');
});
test('a phone that was only hot once comes back', () => { const q = phone(); play(q, { card: card(22, 14) }, 20); assert.equal(q.ql, PLAIN); for (let m = 0; m < 4; m++) { q.begin(); play(q, { card: card(3, 3) }, 100); } assert.deepEqual([q.ql, q.steady], [1, false]); });
test('no hunting: at most five changes in a match on any device', () => { for (let k = 1; k < 60; k += 1.5) for (const c of [2, 8, 20, 45]) for (const script of [2, 9, 18, 40]) { const q = phone(), r = play(q, { card: card(k, c), script }, 150); assert.ok(r.log.length <= 5, JSON.stringify([k, c, script, r.log])); const late = r.log.filter(l => l[0] > 12); assert.ok(!late.length, JSON.stringify([k, c, script, r.log])); } });
test('the first guess behind the loading screen', () => { const g = c => { const q = phone(); q.probe(() => c(q.ql, 2)); return [q.ql, q.steady]; }; assert.deepEqual(g(card(4, 3)), [1, false]); assert.deepEqual(g(card(11, 5)), [2, false]); assert.deepEqual(g(card(22, 14)), [PLAIN, false]); assert.deepEqual(g(card(100, 70)), [LAST, true]); });
