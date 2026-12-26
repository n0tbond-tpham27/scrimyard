// A line that dies without a close event: fake clock, fake socket, fake window.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { ServerSession } from '../src/net/wsSession.js';

mock.timers.enable({ apis: ['setTimeout'] }); // the dial and retry timers run on the same fake clock

function world() {
  const w = { t: 1000, socks: [], alive: true, rtt: 50, q: [] };
  class Sock {
    constructor() { this.readyState = 0; this.dead = false; this.sent = []; w.socks.push(this); w.q.push({ at: w.t + w.rtt, f: () => { if (this.readyState || !w.alive) return; this.readyState = 1; this.onopen(); } }); }
    send(s) { const d = JSON.parse(s); this.sent.push(d.k); if (!w.alive || this.dead) return; const say = o => w.q.push({ at: w.t + w.rtt, f: () => { if (!this.dead && this.readyState === 1) this.onmessage({ data: JSON.stringify(o) }); } }); if (d.k === 'hello') say({ k: 'welcome', me: { id: 'me', name: 'Ann' } }); if (d.k === 'ping') say({ k: 'pong', t: d.t }); }
    close() { this.readyState = 2; } // a dead line: no close event
  }
  const bus = () => { const l = {}; return { hidden: false, addEventListener: (k, f) => (l[k] ||= new Set()).add(f), removeEventListener: (k, f) => l[k]?.delete(f), emit: k => l[k]?.forEach(f => f()), count: () => Object.values(l).reduce((n, s) => n + s.size, 0) }; };
  w.win = bus(); w.doc = bus();
  w.S = new ServerSession({ url: 'ws://x', WebSocket: Sock, window: w.win, document: w.doc, now: () => w.t, profile: { nick: 'Ann' }, disk: { get: () => ({}), set() {} }, robots: {} });
  w.deliver = () => { for (const e of w.q.filter(e => e.at <= w.t)) { w.q.splice(w.q.indexOf(e), 1); e.f(); } };
  /** time passes; the page's timer fires every `step` ms */
  w.run = (ms, step = 100) => { for (const end = w.t + ms; w.t < end;) { w.t += Math.min(step, end - w.t); mock.timers.tick(Math.min(step, 1000)); w.deliver(); w.S.tick(); } };
  /** the current socket goes silent for good */
  w.cut = () => { w.S.ws.dead = true; };
  w.S.dial(); w.run(1000); assert.equal(w.S.up, true);
  return w;
}
const end = w => w.S.end(null);

test('silence: dropped after about 6 s and dialled again at once', () => {
  const w = world(); w.run(60000); assert.equal(w.socks.length, 1); const at = w.t; w.cut(); while (w.socks.length === 1 && w.t - at < 20000) w.run(100);
  assert.ok(w.t - at > 3000 && w.t - at <= 9000, `after ${w.t - at} ms`); assert.equal(w.S.up, false); assert.equal(w.socks[0].readyState, 2); assert.match(w.S.status().text, /^Reconnecting/);
  w.run(500); assert.equal(w.S.up, true); w.run(30000); assert.equal(w.socks.length, 2); end(w); assert.equal(w.win.count() + w.doc.count(), 0);
});
test('recovery: nothing answers for a while, attempts go on one at a time, then it is back', () => {
  const w = world(); w.alive = false; w.run(40000); assert.equal(w.S.closed, false); assert.ok(w.socks.length > 2 && w.socks.length < 8, `${w.socks.length} sockets`); assert.ok(w.socks.slice(0, -1).every(s => s.readyState === 2));
  w.alive = true; w.run(14000); assert.equal(w.S.up, true); const n = w.socks.length; w.run(20000); assert.equal(w.socks.length, n); end(w);
});
test('throttled tab: a healthy line is never dropped, and a hidden dead one does not dial for ever', () => {
  const w = world(); w.doc.hidden = true; w.run(30000, 1000); w.run(600000, 60000); assert.equal(w.socks.length, 1); assert.equal(w.S.up, true);
  w.cut(); w.run(30000, 60000); assert.equal(w.socks.length, 1); w.doc.hidden = false; w.doc.emit('visibilitychange'); w.run(2000); assert.equal(w.socks.length, 1); w.run(5000); assert.equal(w.socks.length, 2); assert.equal(w.S.up, true); end(w);
});
test('loading stall: a page blocked for some seconds asks first and keeps the line', () => {
  const w = world(); for (let i = 0; i < 5; i++) { w.t += 12000; w.S.tick(); w.run(1000); } // the timer runs before the waiting messages are read
  assert.equal(w.socks.length, 1); assert.equal(w.S.up, true); end(w);
});
test('sleep and network change: checked at once, short answer time', () => {
  for (const wake of [w => w.run(100), w => w.win.emit('pageshow'), w => w.win.emit('online')]) {
    const w = world(); w.cut(); w.t += 3600000; const at = w.t; wake(w); while (w.socks.length === 1 && w.t - at < 20000) w.run(100); assert.ok(w.t - at <= 4000, `after ${w.t - at} ms`); w.run(500); assert.equal(w.S.up, true); end(w);
  }
  const w = world(); w.alive = false; w.run(30000); w.alive = true; const n = w.socks.length; w.win.emit('online'); assert.equal(w.socks.length, n + 1); w.run(500); assert.equal(w.S.up, true); end(w);
});
