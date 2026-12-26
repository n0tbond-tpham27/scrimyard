import test from 'node:test';
import assert from 'node:assert/strict';

let requests = 0, releases = 0, refuse = false, onVis = null;
const fake = { request: async () => { requests++; if (refuse) throw new Error('NotAllowedError'); const ends = []; return { addEventListener: (_, f) => ends.push(f), release: async () => { releases++; ends.forEach(f => f()); } }; } };
const doc = { hidden: false, addEventListener: (t, f) => { if (t === 'visibilitychange') onVis = f; }, querySelector: () => null };
Object.defineProperty(globalThis, 'navigator', { value: { wakeLock: fake }, configurable: true });
globalThis.document = doc;
const { need, sync, serverWaits, handsOff } = await import('../src/ui/wake.js');
const { ServerSession } = await import('../src/net/wsSession.js');
const settle = () => new Promise(r => setImmediate(r));
const counts = async () => { await sync(); await settle(); return [requests, releases]; };
const show = hidden => { doc.hidden = hidden; onVis(); };

function session() {
  let ws; class WS { constructor() { ws = this; this.readyState = 1; } send() {} close() {} }
  const S = new ServerSession({ url: 'ws://x', WebSocket: WS, disk: { get: () => ({}), set() {} }, profile: {} });
  S.dial(); S.self = { id: 'me' }; S.up = true;
  return { S, hear: d => ws.onmessage({ data: JSON.stringify(d) }) };
}

test('a server session keeps the screen on while it waits or plays, and only then', async () => {
  requests = releases = 0;
  const { S, hear } = session(), off = need(() => serverWaits(S)); S.on('change', sync);
  assert.deepEqual(await counts(), [0, 0], 'idle in the menu');
  hear({ k: 'queue', queue: { q: ['q2'] } }); assert.deepEqual(await counts(), [1, 0], 'searching');
  hear({ k: 'found', id: 'o1' }); assert.deepEqual(await counts(), [1, 0], 'offer');
  S.offer = null; S.game = { m: 1, sim: null }; assert.deepEqual(await counts(), [1, 0], 'loading');
  S.game.sim = { match: { result: null } }; assert.deepEqual(await counts(), [1, 0], 'playing or watching');
  show(true); assert.deepEqual(await counts(), [1, 1], 'hidden');
  show(false); assert.deepEqual(await counts(), [2, 1], 'visible again');
  S.game.sim.match.result = {}; assert.deepEqual(await counts(), [2, 2], 'results');
  S.game = null;
  hear({ k: 'lobby', code: 'ABCD', people: [{ p: 'me', rdy: true }] }); assert.deepEqual(await counts(), [3, 2], 'Ready pressed');
  hear({ k: 'lobby', code: 'ABCD', people: [{ p: 'me', rdy: false }] }); assert.deepEqual(await counts(), [3, 3], 'Ready undone');
  S.game = { m: 2, sim: null }; assert.deepEqual(await counts(), [4, 3], 'next match loads');
  hear({ k: 'end', m: 2, aborted: 'no-show' }); assert.deepEqual(await counts(), [4, 4], 'called off while loading');
  S.queue = {}; await counts(); S.end(null); assert.deepEqual(await counts(), [5, 5], 'connection closed');
  off();
});

test('a solo match or a replay keeps the screen on only while nobody has to touch it', async () => {
  requests = releases = 0;
  const app = { screen: 'play', session: { paused: false, sim: { match: { phase: 'auto' } } } }, off = need(() => handsOff(app));
  assert.deepEqual(await counts(), [1, 0], 'AUTO');
  app.session.sim.match.phase = 'teleop'; assert.deepEqual(await counts(), [1, 1], 'TELEOP');
  app.screen = 'replay'; app.session = { playing: true }; assert.deepEqual(await counts(), [2, 1], 'replay runs');
  app.session.playing = false; assert.deepEqual(await counts(), [2, 2], 'replay paused');
  off();
});

test('a browser that refuses or lacks the wake lock stays silent', async () => {
  requests = releases = 0; refuse = true;
  const off = need(() => true);
  assert.deepEqual(await counts(), [1, 0]); assert.deepEqual(await counts(), [1, 0], 'not asked again and again');
  refuse = false; show(true); show(false); assert.deepEqual(await counts(), [2, 0], 'asked again after coming back');
  off(); await settle();
  globalThis.navigator.wakeLock = undefined;
  need(() => true)(); assert.deepEqual(await counts(), [2, 1]);
});
