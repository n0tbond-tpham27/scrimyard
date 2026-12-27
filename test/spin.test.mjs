// node --import ./test/loader.mjs --test test/spin.test.mjs   Spin up and the FLOWER button: by itself, one press, two presses, held; the same on keyboard, controller, touch and in a crew of two; settings of earlier players.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const mem = {}; Object.assign(globalThis, { matchMedia: () => ({ matches: false }), innerWidth: 1440, innerHeight: 900, document: { body: {}, activeElement: null }, addEventListener() {}, localStorage: { getItem: k => mem[k] ?? null, setItem(k, v) { mem[k] = v; } } });
let list = [null]; Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => list }, configurable: true });
const { SpinUp, wheelState, hasWheel, TAP, AWAY } = await import('../src/ui/spin.js'), { OnePress } = await import('../src/ui/flower.js'), { mend, renew } = await import('../src/ui/saved.js'), { prefs: D, KB_DEFAULT, GP_DEFAULT, ACTIONS } = await import('../src/ui/store.js'), { Input, keyName } = await import('../src/ui/input.js'), { SeatInput, CrewInput } = await import('../src/ui/couch/inputs.js'), { Router } = await import('../src/ui/couch/router.js');
const clone = v => JSON.parse(JSON.stringify(v)), fly = { shooter: { type: 'flywheel' } }, spec = id => JSON.parse(fs.readFileSync(new URL(`../assets/robots/${id}.json`, import.meta.url)));
const run = (u, s, o) => { let on; for (let i = 0; i < Math.round(s * 60); i++) on = u.step(1 / 60, { by: false, ...o }); return on; };

test('one press: up at once, through the drive, until the load is out', () => {
  const u = new SpinUp(fly); assert.equal(run(u, 1, { held: 4 }), false); assert.equal(run(u, .05, { held: 4, down: true }), true); assert.equal(run(u, 8, { held: 4 }), true); assert.equal(run(u, .3, { held: 1 }), true); assert.equal(run(u, .02, { held: 0 }), false);
  run(u, .05, { down: true }); assert.equal(run(u, 5, {}), true, 'pressed with nothing on board: ready for the next load'); assert.equal(run(u, 3, { held: 2 }), true); assert.equal(run(u, .1, {}), false);
});
test('a second short press stops it; holding, or pressing again for long, never does', () => {
  const u = new SpinUp(fly), press = s => { run(u, s, { held: 4, down: true }); return run(u, .1, { held: 4 }); }; assert.equal(press(.1), true); assert.equal(press(.1), false); assert.equal(press(1), true, 'held'); assert.equal(press(TAP + .3), true, 'held once more on arrival'); assert.equal(press(.1), false);
  run(u, 1, { held: 4, down: true }); assert.equal(run(u, .1, { held: 0, down: true }), true, 'still held: still up'); 
});
test('by itself: full, or a ball and a shot from here; not for the last look back, not in AUTO, not when switched off', () => {
  const by = true, u = new SpinUp(fly); assert.equal(run(u, 1, { by, held: 3 }), false); assert.equal(run(u, .1, { by, held: 4 }), true); assert.equal(run(u, .1, { by, held: 0 }), false); assert.equal(run(u, .1, { by, held: 1, inRange: true }), true); assert.equal(run(u, AWAY - .3, { by, held: 1 }), true, 'a short way out of range'); assert.equal(run(u, .5, { by, held: 1 }), false);
  assert.equal(run(u, 1, { by, held: 0, inRange: true }), false); assert.equal(run(u, 1, { by, held: 4, idle: true }), false); assert.equal(run(u, 1, { held: 4, inRange: true }), false); run(u, .1, { by, held: 4, down: true }); assert.equal(run(u, .1, { by, held: 4 }), true); run(u, .1, { by, held: 4, down: true }); assert.equal(run(u, 1, { by, held: 4 }), true, 'a press on arrival cannot stop what runs by itself');
});
test('robots without a flywheel never spin, the display knows three states', () => {
  assert.ok(!hasWheel(spec('robits'))); for (const id of ['lambdabot', 'vespa', 'wxyz-ri3d']) assert.ok(hasWheel(spec(id))); const u = new SpinUp(spec('robits')); assert.equal(run(u, 1, { by: true, held: 4, inRange: true, down: true }), false);
  assert.deepEqual([wheelState({ targetRPM: 3000, flywheelRPM: 3000 }, false), wheelState({ targetRPM: 3000, flywheelRPM: 1500 }, true), wheelState({ targetRPM: 3000, flywheelRPM: 2960 }, true), wheelState({ targetRPM: 0 }, true), wheelState(null, true)], ['rest', 'up', 'ready', 'rest', 'rest']);
});

const calm = { fwd: 0, strafe: 0, turn: 0, shoot: false }, W = { ...calm, fwd: 1 };
/** A FLOWER helper made of paper: it has a job from the moment on that the button counts, for `s` seconds. */
const paper = (s = 5) => { const A = { job: null, done: '', me: { spec: {}, held: [] }, near: true }, P = new OnePress(); let left = s; return { A, P, go(t, o = {}) { let f; for (let i = 0; i < Math.round(t * 60); i++) { f = P.step(A, 1 / 60, { down: false, c: calm, on: true, ...o }); if (!f) { A.job = null; A.done = ''; } else if (!A.done && A.near) { A.job = {}; if ((left -= 1 / 60) <= 0) { A.job = null; A.done = 'done'; } } } return f; } }; };
test('FLOWER: one tap does the whole job, holding it as well', () => { let p = paper(3); p.go(.02, { down: true }); assert.equal(p.go(2.5), true); assert.equal(p.go(1), false); p = paper(3); assert.equal(p.go(5, { down: true }), true); assert.equal(p.go(.1), false); p = paper(3); p.A.near = false; p.go(.1, { down: true }); assert.equal(p.go(.5), false, 'nothing here: it does not wait for a FLOWER to come by'); });
test('FLOWER: a new push or a second press ends it; Shoot and what was pushed before do not', () => {
  for (const c of [W, { ...calm, turn: -.8 }, { ...calm, strafe: .5 }]) { const p = paper(); p.go(.05, { down: true }); assert.equal(p.go(1), true); assert.equal(p.go(.05, { c }), false); assert.equal(p.go(1), false); }
  let p = paper(); p.go(.05, { down: true }); assert.equal(p.go(1, { c: { ...calm, shoot: true } }), true, 'it launches while it takes');
  p = paper(); p.go(.5, { c: W }); p.go(.05, { down: true, c: W }); assert.equal(p.go(.4, { c: W }), true, 'still on the key from driving up'); p.go(.2); assert.equal(p.go(.05, { c: W }), false);
  p = paper(); p.go(.05, { down: true }); p.go(1); p.go(.1, { down: true }); assert.equal(p.go(.5), false); p = paper(); assert.equal(p.go(2, { down: true, c: W }), true, 'held: the sticks only correct'); p = paper(); p.go(.1, { down: true, on: false }); assert.equal(p.go(.1, { on: false }), false, 'helper off: only while held');
});

const ev = (code, key = '') => ({ code, key, target: {}, preventDefault() {} }), CTX = { yaw: 0, heading: null, full: false };
const pad = () => list = [{ id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] }], put = (i, v) => { list[0].buttons[i] = { pressed: v > .5, value: v }; };
test('keyboard, controller and touch: a tap shorter than one picture arrives, once', () => {
  list = [null]; const I = new Input(); I.active = true; for (const [k, a] of [['KeyR', 'spin'], ['KeyX', 'spin'], ['KeyF', 'flower']]) { I.key(ev(k), true); I.key(ev(k), false); assert.equal(I.down(a), true, k); assert.equal(I.down(a), false); I.key(ev(k), true); assert.ok(I.down(a) && I.down(a)); I.key(ev(k), false); assert.equal(I.down(a), false); }
  I.key(ev('KeyF'), true); I.key(ev('KeyF'), false); assert.equal(I.poll(1 / 60, CTX).flower, true); assert.equal(I.poll(1 / 60, CTX).flower, false); assert.ok(I.toggles.intake, 'F no longer stops the intake'); I.press('flower'); I.resetToggles(); assert.equal(I.down('flower'), false);
  pad(); const G = new Input(); G.active = true; G.poll(1 / 60, CTX); G.poll(1 / 60, CTX); put(6, 1); let c = G.poll(1 / 60, CTX); assert.ok(G.down('spin')); assert.equal(c.shoot, false); assert.equal(c.intake, 1); put(6, 0); G.poll(1 / 60, CTX); assert.equal(G.down('spin'), false); put(7, 1); c = G.poll(1 / 60, CTX); assert.ok(c.shoot && c.spin, 'Shoot alone does everything'); list = [null];
});
test('two on one robot: the operator spins up, the driver cannot', () => {
  list = [null]; const I = new Input(), kb = KB_DEFAULT, a = new SeatInput(I, { dev: { kind: 'keys' }, kb: { ...clone(kb), spin: ['KeyJ'], flower: [] }, as: 'drive', no: 0 }), b = new SeatInput(I, { dev: { kind: 'keys' }, kb: { spin: ['KeyK'], flower: ['KeyL'] }, as: 'score', no: 1 }), C = new CrewInput(I, [a, b]); new Router({ input: I, pause() {} }, [a, b]).start(); I.active = true;
  I.key(ev('KeyJ'), true); I.key(ev('KeyJ'), false); assert.equal(C.down('spin'), false); I.key(ev('KeyK'), true); I.key(ev('KeyK'), false); assert.equal(C.down('spin'), true); assert.equal(C.down('spin'), false); I.key(ev('KeyL'), true); I.key(ev('KeyL'), false); assert.equal(C.poll(1 / 60, CTX).flower, true);
});

const OLD = { kb: { ...clone(KB_DEFAULT), spin: ['KeyX'], flower: ['KeyR'], intake: ['KeyF'], telemetry: ['KeyI'] }, gp: { ...clone(GP_DEFAULT), spin: 'b11', intakeHold: 'b6' } }, was = o => { const s = clone(D); delete s.keys; delete s.oldPlaces; delete s.autoSpin; delete s.keyHints; return Object.assign(s, clone(OLD), o); };
test('settings of before: whoever never changed a key gets the new ones, once', () => {
  let m = mend(was({ robot: 'vespa', expo: .5 }), D); assert.deepEqual(m.kb, KB_DEFAULT); assert.deepEqual(m.gp, GP_DEFAULT); assert.equal(m.robot, 'vespa'); assert.equal(m.expo, .5); assert.equal(m.keys, 2); assert.equal(m.autoSpin, true); assert.equal(m.oldPlaces, false);
  Object.assign(m.kb, clone(OLD.kb)); Object.assign(m.gp, OLD.gp); const again = mend(clone(m), D); assert.deepEqual(again.kb, OLD.kb, 'chosen afterwards: the old keys stay'); assert.deepEqual(again.gp, OLD.gp);
  m = mend(was({ kb: { ...clone(OLD.kb), slow: ['Digit1', 'ShiftLeft', 'ShiftRight'] } }), D); assert.deepEqual(m.kb, { ...clone(KB_DEFAULT), slow: ['Digit1', 'ShiftLeft', 'ShiftRight'] }, 'the 1 that the game had added by itself');
});
test('settings of before: whoever changed one keeps all of them; keyboard and controller are looked at one by one', () => {
  const kb = { ...clone(OLD.kb), shoot: ['Enter'] }; let m = mend(was({ kb }), D); assert.deepEqual(m.kb, kb); assert.deepEqual(m.gp, GP_DEFAULT); const gp = { ...OLD.gp, reverse: 'b5', slow: 'b4' }; m = mend(was({ gp }), D); assert.deepEqual(m.kb, KB_DEFAULT); assert.deepEqual(m.gp, gp);
  const maps = { 'Pad (Vendor: 1)': { gp: { shoot: 'b0', spin: 'b3' } } }; m = mend(was({ pad: { ...clone(D.pad), maps } }), D); assert.deepEqual(m.pad.maps, maps); m = mend(was({ layout: { shoot: [.1, 0] } }), D); assert.equal(m.oldPlaces, true); assert.deepEqual(m.layout, { shoot: [.1, 0] });
  for (const x of [null, 5, 'x', [], {}, { kb: 5, gp: [] }, { kb: null, layout: 7 }]) { assert.deepEqual(mend(x, D), D); renew(x); }
});
test('defaults: no key twice, and none that the browser takes', () => { const l = Object.values(KB_DEFAULT).flat(); assert.equal(new Set(l).size, l.length); for (const a in KB_DEFAULT) assert.ok(ACTIONS[a], a); assert.ok(l.every(c => !/^(F\d|Tab|Meta|Control|Alt)/.test(c))); const b = Object.values(GP_DEFAULT).filter(Boolean); assert.equal(new Set(b).size, b.length); });
test('a French keyboard: the key in the place of Q says A', () => { const I = new Input(); assert.equal(keyName('KeyQ'), 'Q'); I.key(ev('KeyQ', 'a'), true); assert.equal(keyName('KeyQ'), 'A'); I.key(ev('KeyQ', 'q'), true); assert.equal(keyName('KeyQ'), 'Q'); I.key(ev('KeyW', 'ц'), true); assert.equal(keyName('KeyW'), 'W'); });
