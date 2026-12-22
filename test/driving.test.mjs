// node --import ./test/loader.mjs --test test/driving.test.mjs   What a driver can expect: steering, heading hold, trims, hand aiming, firing on the turn, NECTAR, CONTROL, practice load.
import test from 'node:test'; import assert from 'node:assert/strict';
Object.assign(globalThis, { matchMedia: () => ({ matches: false }), innerWidth: 1440, innerHeight: 900, addEventListener() {}, localStorage: { getItem: () => null, setItem() {} } });
const { mk, loadSpecs, DT } = await import('./fuzz-lib.mjs'), { BALL } = await import('../src/shared/constants.js'), { Input } = await import('../src/ui/input.js'), { prefs } = await import('../src/ui/store.js');
const S = loadSpecs(), OURS = ['lambdabot', 'vespa', 'wxyz-ri3d'], D = 180 / Math.PI, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), CMD = { fwd: 0, strafe: 0, turn: 0, intake: 0, shoot: false, spin: false, autoAim: true, turret: 0, hood: 0, rpmTrim: 0, flower: false };
/** One robot, red 1. go(seconds, command) drives it as a player would. */
async function rig(id, at, { seed = 1, options, clear = false, mode } = {}) {
  const sim = await mk([{ spec: S[id], alliance: 'red', slot: 1 }], { seed, options, mode }), r = sim.robots[0], shots = []; let made = 0; if (at) r.reset(at); if (clear) for (const b of [...sim.balls.list]) if (b.state === 'free') sim.balls.remove(b);
  const go = (t, c = {}, f) => { for (let i = 0; i < Math.round(t / DT); i++) { Object.assign(r.cmd, CMD, c); sim.step(); for (const e of sim.drainEvents()) if (e.type === 'shot') shots.push(e.ball); if (i % 12 === 0) made = Math.max(made, sim.field.hives.red.contents().filter(b => shots.includes(b.id)).length); /* the HIVE may tip and pour them out */ if (f?.()) return; } };
  return { sim, r, go, shots, made: () => made, unload() { for (const b of [...r.held]) sim.balls.remove(b); r.path.clear(); r.syncHeld(); } };
}
const spun = async (id, c, load, t = 1.5) => { const w = await rig(id, { x: -1, z: 1.3, yaw: Math.PI / 2 }); if (!load) w.unload(); w.go(.3); let a = 0, y = w.r.yaw; w.go(t, c, () => { a += wrap(w.r.yaw - y); y = w.r.yaw; }); w.sim.dispose(); return Math.abs(a) * D; };
test('pre-spin never steers: the driver turns as far as without it, loaded or empty; holding Shoot with nothing on board does not steer either', async () => {
  for (const id of ['wxyz-ri3d', 'gobilda-6wd', 'lambdabot'].filter(k => S[k])) for (const load of [1, 0]) { const free = await spun(id, { turn: 1 }, load), pre = await spun(id, { turn: 1, spin: true }, load); assert.ok(free > 200 && pre > .85 * free, `${id} load ${load}: ${pre.toFixed(0)} of ${free.toFixed(0)}`); }
  assert.ok(await spun('wxyz-ri3d', { turn: 1, spin: true, shoot: true }, 0) > 200);
});
test('a fixed launcher still aims the chassis while Shoot is held, but not for a pre-spin', async () => {
  const s = structuredClone(S['wxyz-ri3d']); delete s.shooter.turret; S.fixed = s; for (const shoot of [true, false]) { const w = await rig('fixed', { x: -1, z: 1.3, yaw: 0 }); w.go(1.2, { spin: true, shoot }); const off = Math.abs(w.r.yaw) * D; assert.ok(shoot ? off > 30 : off < 3, `shoot ${shoot}: turned ${off.toFixed(0)}`); w.sim.dispose(); } delete S.fixed;
});
test('heading hold: strafing keeps the heading; a wall may still square the robot', async () => {
  for (const id of OURS) { const w = await rig(id, { x: -1.1, z: -1.35, yaw: 0 }, { clear: true }); w.unload(); let m = 0; w.go(.3); w.go(1.3, { strafe: 1 }, () => { m = Math.max(m, Math.abs(wrap(w.r.yaw))); }); assert.ok(m * D < 5, `${id} swung ${(m * D).toFixed(1)}`); w.r.reset({ x: 1.1, z: 1.2, yaw: .2 }); w.go(1.8, { fwd: .8 }); assert.ok(Math.abs(w.r.yaw) * D < 2, `${id} wall ${w.r.yaw}`); w.sim.dispose(); }
});
test('hand aiming: a tap moves the turret one or two degrees, holding speeds up, slow mode is finer', async () => {
  for (const id of OURS) { const by = async (t, k = 1) => { const w = await rig(id, { x: -1, z: 1.3, yaw: 0 }); w.go(.3, { autoAim: false }); const a = w.r.shooter.turret; w.go(t, { autoAim: false, turret: k }); w.go(.6, { autoAim: false }); const d = (w.r.shooter.turret - a) * D; w.sim.dispose(); return d; };
    const tap = await by(.083), slow = await by(.083, .4), long = await by(1.1); assert.ok(tap >= .9 && tap <= 2.2, `${id} tap ${tap}`); assert.ok(slow > .2 && slow < .6 * tap, `${id} slow ${slow}`); assert.ok(long > 45, `${id} held ${long}`); }
});
test('trims cannot spoil auto-aim: at the very end of every trim key most of the load still goes in', async () => {
  for (const id of OURS) for (const k of [1, -1]) { let made = 0; for (const seed of [1, 2, 3]) { const w = await rig(id, { x: -1.1, z: 1.3, yaw: Math.PI / 2 }, { seed }), c = { turret: k, hood: k, rpmTrim: 800 * k }; w.go(.8, c); w.go(4, { ...c, shoot: true, spin: true }); made += w.made(); w.sim.dispose(); } assert.ok(made >= 7, `${id} trim ${k}: ${made} of 12`); }
});
test('turret robots fire while they turn in slow mode, and hit', async () => {
  for (const id of ['lambdabot', 'vespa']) { let n = 0, made = 0, w0 = 9; for (const seed of [1, 2, 3]) { const w = await rig(id, { x: -1.1, z: 1.3, yaw: Math.PI / 2 }, { seed }); w.go(.8, { turn: .37 }); w0 = Math.min(w0, Math.abs(w.r.w[1])); w.go(3.6, { turn: .37, shoot: true, spin: true }); n += w.shots.length; made += w.made(); w.sim.dispose(); } assert.ok(w0 > 1.6, `${id} turns ${w0}`); assert.equal(n, 12, id); assert.ok(made >= 9, `${id} ${made} of 12`); }
});
const input = () => { const I = new Input(); I.active = true; I.resetToggles(); const hold = (a, t) => { const k = prefs.kb[a][0]; I.keys.add(k); let c; for (let i = 0; i < t * 60; i++) c = I.poll(1 / 60, { yaw: 0, heading: null }); I.keys.delete(k); return c; }; return { I, hold }; };
test('flywheel trim: small with auto-aim, gone after auto-aim off and on, free by hand', () => {
  const { I, hold } = input(); assert.ok(hold('rpmUp', 2).rpmTrim <= 60); assert.ok(I.rpmTrim > 0); I.press('aim'); assert.equal(I.rpmTrim, 0); assert.ok(hold('rpmUp', 1).rpmTrim > 300); I.press('aim'); assert.equal(I.rpmTrim, 0);
});
const zone = async (n, robots = []) => { const sim = await mk([{ spec: S.lambdabot, alliance: 'red', slot: 1 }, ...robots], { seed: 1 }), h = sim.match.humans.red, go = t => { for (let i = 0; i < t / DT; i++) sim.step(); }; go(.2); return { sim, h, go }; };
test('all five NECTAR come in without a partner, although its POLLEN lies in the LOADING ZONE', async () => {
  const { sim, h, go } = await zone(); for (let i = 0; i < 5; i++) assert.ok(sim.match.requestNectar('red')); go(14); assert.deepEqual([h.entered, h.nectarLeft, h.queue], [5, 0, 0]); sim.dispose();
});
test('why there is no NECTAR: early, on its way, none left, the robot in the way', async () => {
  const { sim, h, go } = await zone(), z = sim.field.zones.loading.red; for (let i = 0; i < 5; i++) { assert.equal(h.refusal, ''); sim.match.requestNectar('red'); } assert.equal(h.refusal, 'asked'); assert.equal(sim.match.requestNectar('red'), false);
  sim.robots[0].reset({ x: -1.52, z: (z.minZ + z.maxZ) / 2, yaw: Math.PI / 2 }); go(.1); assert.equal(h.spot(), null); assert.equal(h.by, 0); sim.robots[0].reset({ x: -.9, z: 1.2, yaw: 0 }); go(14); assert.equal(h.refusal, 'none'); sim.dispose();
  const m = await mk([{ spec: S.lambdabot, alliance: 'red', slot: 1 }], { mode: 'match' }); m.match.start(); m.match.setPhase('teleop', 120); assert.equal(m.match.humans.red.refusal, 'early'); m.dispose();
});
/** Drives through one NECTAR of the other colour with the intake running, twice. */
async function plough(id, load) {
  const w = await rig(id, null, { mode: 'match', options: { driverAuto: true } }), { sim, r } = w, m = sim.match; m.start(); m.setPhase('teleop', 120); if (!load) w.unload(); for (const b of [...sim.balls.list]) if (b.state === 'free') sim.balls.remove(b);
  for (let k = 0; k < 2; k++) { r.reset({ x: -1.2, z: 1.2, yaw: 0 }); const b = sim.balls.spawn('nectarBlue', { x: -.7, y: BALL.nectarBlue.r, z: 1.2 }); w.go(1.4, { fwd: .6, intake: 1 }); w.go(.4, { fwd: -.6 }); if (b.state === 'free') { assert.ok(b.pos.x > -.4, 'pushed'); sim.balls.remove(b); } }
  const l = m.log.filter(l => l.rule === 'G408').map(l => l.type), c = r.path.count; sim.dispose(); return { l, c };
}
test('G408: pushing the opponents\' NECTAR along is bulldozing (G407 box, D), taking it in is CONTROL', async () => {
  for (const id of ['lambdabot', 'wxyz-ri3d', 'gobilda-mecanum'].filter(k => S[k])) assert.deepEqual((await plough(id, 0)).l, [], id); assert.deepEqual((await plough('vespa', 0)).l.slice(0, 1), ['warning']);
});
test('practice load: 2 on board, the other 2 lie free ahead, 40 POLLEN in all, also after a reset; a match has 4', async () => {
  for (const alliance of ['red', 'blue']) for (const slot of [1, 2]) for (const id of Object.keys(S).filter(k => !k.includes('/'))) {
    const sim = await mk([{ spec: S[id], alliance, slot }], { options: { playerLoad: 2 } }), r = sim.robots[0]; for (let k = 0; k < 2; k++) { assert.equal(r.held.length, 2, id); for (let i = 0; i < 60; i++) sim.step(); assert.equal(sim.balls.list.filter(b => b.kind === 'pollen').length, 40); const near = sim.balls.list.filter(b => { if (b.state !== 'free' || b.pos.y > .06) return false; const l = r.toLocal(b.pos.x, b.pos.y, b.pos.z); return Math.abs(l[2]) < .05 && l[0] > .2 && l[0] < .75; }); assert.equal(near.length, 2, `${id} ${alliance} ${slot}: ${near.length} ahead`); sim.match.resetField(); } sim.dispose(); }
  const m = await mk([{ spec: S.lambdabot, alliance: 'red', slot: 1 }]); assert.equal(m.robots[0].held.length, 4); m.dispose();
});
test('average cycle: TELEOP only, as the observer has it', async () => { const { cycles } = await import('../src/modes/summary.js'); assert.deepEqual(cycles({ volleys: [5, 20, 45, 55, 67], auto: [true, true, false, false, false] }), [10, 12]); });
test('the FIELD timer counts as in Table 9-1', async () => { const { showClock } = await import('../src/ui/clock.js'); assert.deepEqual([showClock('pre', 30), showClock('auto', 30), showClock('auto', .001), showClock('auto', 0), showClock('transition', 8), showClock('teleop', 120), showClock('teleop', 0)], ['2:30', '2:30', '2:01', '2:00', '0:08', '2:00', '0:00']); });
