// Space held at the buzzer must not press the button that the results screen puts in focus.
import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.matchMedia ||= () => ({ matches: false, addEventListener() {} }); globalThis.innerWidth ??= 1280; globalThis.innerHeight ??= 760; const on = {}; globalThis.addEventListener ||= (t, f) => { (on[t] ||= []).push(f); }; globalThis.document ||= { activeElement: null, body: null };
const { Input } = await import('../src/ui/input.js');
test('a key held from driving does nothing on the next screen, a new press works', () => {
  const I = new Input({ part: true }); I.pads = null; const ev = (repeat = false) => ({ code: 'Space', key: ' ', repeat, target: {}, stopped: false, preventDefault() { this.stopped = true; } }), key = (down, repeat) => { const e = ev(repeat); I.key(e, down); return e.stopped; };
  I.active = true; key(true); I.active = false; assert.ok(key(true, true)); assert.ok(key(false)); assert.ok(!key(true)); assert.ok(!key(false));
});
