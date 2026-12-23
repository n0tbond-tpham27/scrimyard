// How quickly the simulated robots start and turn for each setting of the two brakes in src/lab/robot.js: prints the table DRIVE of src/lab/drive.js (mean of the three bodies, about 10 minutes).
// node --import ./test/loader.mjs test/lab/drive.mjs
import { env } from './run.mjs'; import { labSim } from '../../src/lab/robot.js'; import { GOOD } from './plan.js'; import { DT } from '../../src/shared/constants.js';
/** One robot alone, stick at the stop: t90 = seconds from standing to 90 % of top speed, half = seconds for half a turn */
export async function drive(D) {
  const N = { ...GOOD, auto: 'nothing' }, sim = await labSim(env, { seed: 5, robots: [{ ...D, auto: 'nothing' }, N, N, N] }), r = sim.robots[0], m = sim.match, o = {}; m.start(); m.drivers.fill(null); m.autos.fill(null); m.phase = 'practice'; m.clock = Infinity;
  for (const b of [...sim.balls.list]) if (b.state === 'free') sim.balls.remove(b); r.path.clear(); r.syncHeld(); sim.robots.forEach((q, i) => { q.enabled = !i; if (i) q.body.setTranslation({ x: 1.5, y: 0, z: -1.5 + (i - 1) * .6 }, true); });
  const put = (x, z) => { r.body.setTranslation({ x, y: 0, z }, true); r.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); r.body.setLinvel({ x: 0, y: 0, z: 0 }, true); r.body.setAngvel({ x: 0, y: 0, z: 0 }, true); };
  const go = (s, c, f) => { for (let i = 0; i < s / DT; i++) { Object.assign(r.cmd, { fwd: 0, strafe: 0, turn: 0, intake: 0, shoot: false, spin: false, autoAim: false, flower: false, pilot: true }, c); sim.step(); if (f?.()) return i * DT; } return null; };
  put(-1.4, 1.2); go(1, {}); const V = []; go(5, { fwd: 1 }, () => { const p = r.body.translation(); if (p.x > .9) r.body.setTranslation({ x: p.x - 2.2, y: p.y, z: 1.2 }, true); V.push(Math.hypot(r.vel.x, r.vel.z)); }); o.v = V.slice(-120).reduce((a, b) => a + b, 0) / 120; o.t90 = V.findIndex(v => v > .9 * o.v) * DT;
  put(-1, 1); go(1, {}); let a = 0; o.half = go(6, { turn: 1 }, () => (a += Math.abs(r.w[1]) * DT) >= Math.PI); sim.dispose(); return o;
}
if (process.argv[1]?.endsWith('lab/drive.mjs')) for (const speed of [.8, 1.1, 1.4, 1.7, 2, 2.3, 2.6]) {
  const A = [], H = []; for (const u of [0, 1, 2, 3, 4]) { const a0 = Math.max(.8, .6 * speed), h0 = 1.2 / speed, accel = u ? a0 + (2.5 - a0) * (u - 1) / 3 : .05, half = u ? h0 + (2 - h0) * (u - 1) / 3 : .2, L = []; for (const body of ['vespa', 'lambdabot', 'wxyz-ri3d']) L.push(await drive({ ...GOOD, body, speed, accel, half })); const av = k => +(L.reduce((s, o) => s + o[k], 0) / 3).toFixed(3); A.push([+accel.toFixed(3), av('t90')]); H.push([+half.toFixed(3), av('half')]); }
  console.log(`  ${JSON.stringify([speed, A, H])},`);
}
