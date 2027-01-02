// node --import ./test/loader.mjs --test test/flower-assist.test.mjs   Holding only the FLOWER button near a FLOWER does the whole job, with every robot that has a tool for it.
// TABLE=1: all start places (distance .5 to 1 m, up to 60 deg off, up to 30 cm to the side) and a table robot x success x time.
import test from 'node:test'; import assert from 'node:assert/strict';
import { make, loadSpecs } from './robot.helpers.mjs'; import { newCmd } from '../src/sim/robot.js'; import { DT } from '../src/shared/constants.js'; import { FlowerAssist, flowerPrompt, flowerWhy } from '../src/ui/flower.js';
const specs = loadSpecs().filter(s => !/^placeholder|\//.test(s.id)), get = id => specs.find(s => s.id === id), FR = 4; // the command changes 60 times a second
async function field(s, { d = .7, ang = 0, off = 0, balls = 4, load = 0, nectar = 0, match = { phase: 'practice', flowersOpen: true }, at = 0 } = {}) {
  const sim = await make([s]), r = sim.robots[0], f = sim.field.flowers[at], n = f.normal, tx = -n.z, tz = n.x, dn = Math.sqrt(d * d - off * off); sim.match = match; const A = new FlowerAssist(sim, r);
  for (let i = 0; i < balls; i++) sim.balls.spawn('pollen', { x: f.pos.x, y: .0356 + i * .0716, z: f.pos.z }); r.reset({ x: f.pos.x + n.x * dn + tx * off, z: f.pos.z + n.z * dn + tz * off, yaw: Math.atan2(n.z, -n.x) + ang / 57.3 }); for (let i = 0; i < 60; i++) sim.step();
  for (let i = 0; i < load; i++) r.path.preload(sim.balls.spawn('pollen', { x: 0, y: .05, z: 0 })); for (let i = 0; i < nectar; i++) { r.path.lane.take(sim.balls.spawn('nectarRed', { x: 0, y: .05, z: 0 }), [0, 0, 0]); r.path.lane.items.at(-1).off = [0, 0, 0]; }
  let most = 0; const go = (t, c = {}, stop) => { let u = 0; for (; u < t && !stop?.(); u += DT * FR) { Object.assign(r.cmd, A.drive({ ...newCmd(), ...c }, DT * FR)); for (let k = 0; k < FR; k++) sim.step(); most = Math.max(most, r.path.count); } return u; }; return { sim, r, f, A, go, get most() { return most; } };
}
const ALL = []; for (const d of [.5, .7, 1]) for (const ang of [-60, -25, 0, 25, 60]) for (const off of d < .6 ? [0] : [-.3, 0, .3]) ALL.push({ d, ang, off });
const SOME = [{ d: .6, ang: 25, off: 0 }, { d: .9, ang: -50, off: .3 }, { d: 1, ang: 15, off: -.25 }];
async function run(s, p) {
  const slow = s.drive.type === 'tank' && s.flower.side, put = !s.flower.extract, w = await field(s, { ...p, nectar: put ? 1 : 0 }), n0 = w.f.column().length, t = w.go(slow ? 30 : 16, { flower: true }, () => w.A.done); w.go(1, { flower: true });
  const left = w.f.column().length, ok = put ? left === n0 + 1 : left === 0 && (!!s.flower.side || w.r.held.length === 4); return { ok: ok && w.most <= 4, t, most: w.most, held: w.r.held.length, left };
}
test('one button empties the FLOWER (or places the NECTAR), from wherever the robot stands, and never takes a fifth ball', async () => {
  for (const s of specs) { if (!s.flower?.extract && !s.flower?.score) continue; const L = process.env.TABLE ? ALL : SOME; let ok = 0, T = 0, max = 0; const bad = []; for (const p of L) { const q = await run(s, p); if (q.ok) { ok++; T += q.t; max = Math.max(max, q.t); } else bad.push(`${p.d} m ${p.ang} deg ${p.off}: held ${q.held} left ${q.left} most ${q.most}`); }
    if (process.env.TABLE) console.log(s.id.padEnd(18), `${ok}/${L.length}`.padStart(6), `mean ${(T / ok).toFixed(1)} s, longest ${max.toFixed(1)} s`, bad.join('; ')); assert.ok(ok >= L.length * .9, `${s.id}: ${bad.join('; ')}`); }
});
test('it stops at four in CONTROL', async () => { for (const id of ['vespa', 'lambdabot', 'wxyz-ri3d', 'everybot-118', 'mona-shores'].filter(get)) for (const load of [2, 3]) { const w = await field(get(id), { load }); w.go(8, { flower: true }); assert.equal(w.r.held.length, 4, id); assert.equal(w.most, 4, id); assert.ok(w.f.column().length >= load - 1, `${id} pulled more than it can hold`); } });
test('VESPA with NECTAR on board: it lets the NECTAR go beside the FLOWER, then takes four POLLEN', async () => { for (const ang of [-15, 15]) { const w = await field(get('vespa'), { nectar: 1, ang }), b = w.r.path.lane.items[0].ball, t = w.go(9, { flower: true }, () => w.A.done); assert.equal(w.r.path.lane.items.length, 0); assert.equal(w.r.path.items.length, 4); assert.ok(w.most <= 4); assert.ok(t < 6, `${t}`); assert.ok(Math.hypot(b.pos.x - w.f.pos.x, b.pos.z - w.f.pos.z) > .2); } });
test('VESPA with POLLEN and NECTAR close to a FLOWER: it backs up, the NECTAR goes, and what fits is taken', async () => {
  for (const d of [.33, .38, .42, .45, .55]) for (const load of [1, 2, 3]) { const w = await field(get('vespa'), { d, load, nectar: 1 }); assert.match(flowerPrompt(w.A), /empty the FLOWER/); const t = w.go(9, { flower: true }, () => w.A.done && w.r.flowerArm === 0); assert.equal(w.r.path.lane.items.length, 0, `${d} ${load}`); assert.equal(w.r.path.items.length, 4, `${d} ${load}`); assert.ok(w.most <= 4 && t < 7, `${d} ${load}: ${t}`); }
  // full of POLLEN, or nothing to take: only the NECTAR goes, and it backs up for that
  for (const [d, load, balls] of [[.38, 3, 0], [.42, 1, 0], [.45, 3, 0]]) { const w = await field(get('vespa'), { d, load, balls, nectar: 1 }), t = w.go(6, { flower: true }, () => !w.r.path.lane.items.length); assert.equal(w.r.path.lane.items.length, 0, `${d} ${load}, FLOWER empty`); assert.equal(w.r.path.items.length, load); assert.ok(t < 3, `${t}`); }
  // without the helper the driver is told
  const w = await field(get('vespa'), { d: .42, load: 3, nectar: 1 }); for (let i = 0; i < 240; i++) { Object.assign(w.r.cmd, newCmd(), { flower: true }); w.sim.step(); } assert.equal(w.r.path.lane.items.length, 1); assert.match(flowerWhy(w.A), /back up/);
});
test('a stick that goes on pushing at the FLOWER does not keep the match loader from coming down, a clear pull away wins', async () => {
  for (const id of ['vespa', 'lambdabot', 'wxyz-ri3d'].filter(get)) for (const fwd of [.4, 1]) { const w = await field(get(id), { d: .62 }); let up = 0; const t = w.go(8, { flower: true, fwd }, () => { up = Math.max(up, w.r.pos.y); return w.A.done || w.r.held.length === 4; }); assert.equal(w.r.held.length, 4, `${id} ${fwd}`); assert.ok(t < 4.5, `${id} ${fwd}: ${t}`); assert.ok(up < .015, `${id} up ${up}`);
    const q = await field(get(id), { d: .4 }); q.go(.05, { flower: true }); assert.equal(q.A.drive({ ...newCmd(), flower: true, fwd: -.6 }, DT).fwd, -.6); assert.ok(q.A.drive({ ...newCmd(), flower: true, fwd: .9 }, DT).fwd < .1); assert.equal(q.A.drive({ ...newCmd(), flower: true, strafe: .8 }, DT).strafe.toFixed(1), '0.8'); }
});
test('sticks win on their axis, and letting go gives everything back at once', async () => {
  const w = await field(get('lambdabot')); w.go(.3, { flower: true }); const c = w.A.drive({ ...newCmd(), flower: true, fwd: -.9 }, DT); assert.equal(c.fwd, -.9); assert.notEqual(w.A.drive({ ...newCmd(), flower: true, turn: .5 }, DT).fwd, 0); assert.equal(w.A.drive({ ...newCmd(), flower: true, turn: .5 }, DT).turn, .5);
  const own = { ...newCmd(), strafe: .1 }; assert.equal(w.A.drive(own, DT), own); assert.equal(w.A.job, null);
});
test('no FLOWER within reach: the button only moves the arm', async () => { const w = await field(get('vespa'), { d: 1.4 }), c = { ...newCmd(), flower: true }; assert.equal(w.A.drive(c, DT), c); assert.match(flowerWhy(w.A), /Drive up/); });
test('NECTAR is not placed before the FLOWERS open (G410)', { skip: !get('swyft-itkan') }, async () => { const w = await field(get('swyft-itkan'), { nectar: 1, match: { phase: 'teleop', flowersOpen: false } }), c = w.A.drive({ ...newCmd(), flower: true }, DT); assert.equal(c.flower, false); assert.match(w.A.note, /last 60/); });
test('it does not push another robot away from a FLOWER', async () => { const w = await field(get('vespa')); w.sim.robots.push({ pos: { x: w.f.pos.x + w.f.normal.x * .35, z: w.f.pos.z + w.f.normal.z * .35 } }); const c = w.A.drive({ ...newCmd(), flower: true }, DT); w.sim.robots.pop(); assert.ok(Math.hypot(c.fwd, c.strafe) < .02); });
test('what the driver reads', async () => {
  assert.equal(flowerPrompt((await field(get('vespa'))).A), 'Press {flower}: empty the FLOWER'); assert.equal(flowerPrompt((await field(get('vespa'), { d: 1.4, nectar: 1 })).A), 'Press {flower}: drop NECTAR'); if (get('swyft-itkan')) assert.equal(flowerPrompt((await field(get('swyft-itkan'), { nectar: 1 })).A), 'Press {flower}: put NECTAR in the FLOWER');
  assert.equal(flowerPrompt((await field(get('wxyz-ri3d'))).A), 'Press {flower}: empty the FLOWER'); const none = structuredClone(get('wxyz-ri3d')); none.flower = { extract: false }; const w = await field(none); assert.equal(flowerPrompt(w.A), ''); assert.equal(flowerWhy(w.A), 'This robot has no match loader, so it cannot empty a FLOWER.');
});
test('a full robot: the arm goes down in the open, but never into a FLOWER, and the display says to shoot first', async () => {
  for (const id of ['vespa', 'lambdabot', 'wxyz-ri3d'].filter(get)) { const far = await field(get(id), { d: 1.4, load: 4 }); far.go(.5, { flower: true }); assert.ok(far.r.flowerArm > .9, id); assert.match(flowerWhy(far.A), /Full.*Shoot first/); const w = await field(get(id), { d: .6, load: 4 }); assert.match(flowerPrompt(w.A), /shoot first/); w.go(5, { flower: true, fwd: .4 }); assert.equal(w.f.column().length, 4, id); assert.equal(w.most, 4, id); }
});
/** Red robot at a FLOWER from which its HIVE is in reach (at: 3) or not (at: 0), auto-aim on. */
const PUBLIC = ['lambdabot', 'vespa', 'wxyz-ri3d', 'carvoeiros', 'hailstorm', 'flaming-tacos', 'night-light'].filter(get), aim = { flower: true, autoAim: true, intake: 1 }, TURRET = PUBLIC.filter(id => get(id).shooter.turret); // the others have to turn the whole robot, which does not go with the nose in a FLOWER
test('Shoot held at a FLOWER: it launches while it takes, all eight, without leaving', async () => {
  for (const id of TURRET) { const w = await field(get(id), { at: 3, balls: 8 }); let inside = false, far = 0; const t = w.go(14, { ...aim, shoot: true }, () => { const e = w.A.job && w.A.error(w.A.job.q, w.f); if (e) { inside ||= e.out < .03; if (inside && w.f.column().length) far = Math.max(far, e.out); } return w.A.done; }); w.go(1.5, { ...aim, shoot: true });
    assert.equal(w.f.column().length, 0, id); assert.equal(w.r.held.length, 0, id); assert.ok(w.most <= 4, id); assert.ok(far < .06, `${id} backed out ${far}`); assert.ok(t < 10, `${id} ${t}`); }
});
test('full, and a shot is possible: it stays in the FLOWER, and goes on by itself after Shoot', async () => {
  for (const id of TURRET) { const w = await field(get(id), { at: 3, balls: 8, load: 1 }); w.go(5, aim); assert.equal(w.r.held.length, 4, id); assert.ok(w.A.job && w.A.waits, id); assert.ok(w.A.error(w.A.job.q, w.f).out < .05, id); const n = w.f.column().length; w.go(12, { ...aim, shoot: true }, () => w.A.done); assert.ok(n >= 4); assert.equal(w.f.column().length, 0, id); assert.ok(w.most <= 4, id); }
});
test('no turret and the HIVE is behind it: full, out again, and then Shoot turns the robot and empties it', async () => {
  const w = await field(get('hailstorm'), { at: 3, balls: 8 }); w.go(8, aim, () => w.A.done); assert.equal(w.r.held.length, 4); assert.equal(w.A.done, 'done'); assert.equal(w.f.column().length, 4); w.go(.5); w.go(6, { autoAim: true, shoot: true }, () => !w.r.held.length); assert.equal(w.r.held.length, 0);
});
test('full, and no shot from there: it backs out as before, and Shoot does not turn it in the FLOWER', async () => {
  for (const id of PUBLIC) { const w = await field(get(id), { at: 0, balls: 8 }); w.go(8, { ...aim, shoot: true }, () => w.A.done); assert.equal(w.r.held.length, 4, id); assert.equal(w.A.done, 'done', id); w.go(.8, aim); assert.equal(w.r.flowerArm, 0, id); assert.ok(w.most <= 4, id); }
});
