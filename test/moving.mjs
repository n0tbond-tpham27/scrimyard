// Firing range for shots on the move: a robot with a person's controls drives a pattern in front of the open CELL and holds Shoot.
// node --import ./test/loader.mjs test/moving.mjs [volleys per cell] [robot,robot] [pattern,pattern] [--why]
// Prints how many shots go in, and where the misses come from: how far yaw, elevation and speed were off what the solver would have wanted at the very moment the ball left.
import RAPIER from 'rapier'; import fs from 'node:fs'; import { createSim } from '../src/sim/engine.js'; import { solveFrom } from '../src/sim/aim.js';
const J = p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url))), DEG = Math.PI / 180, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const rngOf = a => () => { a |= 0; a = a + 0x9E3779B9 | 0; let t = a ^ a >>> 16; t = Math.imul(t, 0x21f0aaad); t ^= t >>> 15; t = Math.imul(t, 0x735a2d97); return ((t ^ t >>> 15) >>> 0) / 4294967296; };
/** Patterns give the wanted field velocity (share of full stick) and turn at time t. R = numbers drawn for this volley */
export const PATTERNS = {
  stand: () => [0, 0, 0],
  steady: (t, R) => [Math.cos(R.dir) * R.sp, Math.sin(R.dir) * R.sp, 0],
  weave: (t, R) => { const s = Math.sin(6.283 * t / R.T + R.ph) > 0 ? 1 : -1; return [Math.cos(R.dir) * R.sp * s, Math.sin(R.dir) * R.sp * s, 0]; },   // full stick one way, then the other
  start: (t, R) => { const s = t > R.t1 ? 1 : 0; return [Math.cos(R.dir) * R.sp * s, Math.sin(R.dir) * R.sp * s, 0]; },                                  // drives off just while it fires
  stop: (t, R) => { const s = t > R.t1 ? 0 : 1; return [Math.cos(R.dir) * R.sp * s, Math.sin(R.dir) * R.sp * s, 0]; },                                    // brakes while it fires
  turn: (t, R) => [0, 0, R.turn],
  arc: (t, R) => [Math.cos(R.dir + R.turn * t) * R.sp, Math.sin(R.dir + R.turn * t) * R.sp, R.turn],
};
export async function range({ id = 'lambdabot', pattern = 'steady', n = 40, seed = 1, sp = null, over = () => {}, controller = 'player' } = {}) {
  const spec = J(`assets/robots/${id}.json`), F = J('assets/field/field.json'), rng = rngOf(seed * 7919 + 3), sim = await createSim({ RAPIER, fieldData: F, mode: 'practice', seed: 4000 + seed, options: { playerLoad: 0 }, robots: [{ spec, alliance: 'red', slot: 1, controller, start: { x: -1, z: 1.3, yaw: 0 } }] });
  sim.world.mapNewSoftBodies = () => {}; const me = sim.robots[0], out = [], drop = (x, y, z) => sim.balls.spawn('pollen', { x, y, z }, null, { fresh: true }), own = sim.field.hives.red;
  for (let k = 0; k < n; k++) {
    me.path.items.length = 0; me.syncHeld(); for (const b of [...sim.balls.list]) sim.balls.remove(b);
    const up = rng() < .5 ? 1 : -1, nb = -1; F.hive.start.red = up; F.hive.start.blue = up * nb; own.reset(); sim.field.hives.blue.reset();
    const R = { dir: rng() * 6.283, sp: sp ?? 0.35 + 0.65 * rng(), T: 0.8 + rng() * 1.2, ph: rng() * 6.283, t1: 0.6 + rng() * 0.8, turn: (rng() < .5 ? -1 : 1) * (0.2 + 0.8 * rng()) }, x = -0.32 + (rng() - .5) * 1.8, z = up * (0.95 + rng() * .45), yaw = rng() * 6.283;
    me.reset({ x, z, yaw }); me.enabled = true; const four = [0, 1, 2, 3].map(i => drop(0, .6 + .1 * i, up * 1.2)), got = me.preload(four); for (const b of four.slice(got)) sim.balls.remove(b); sim.drainEvents(); over(me);
    const T = sim.time, shots = [], P = PATTERNS[pattern]; let ready = 0;
    for (let i = 0; i < 1200; i++) {
      const t = sim.time - T, c = me.cmd; c.autoAim = t > .1; c.spin = true; c.shoot = t > .6; c.intake = 0; const [vx, vz, w] = P(Math.max(0, t - .1), R), f = [Math.cos(me.yaw), -Math.sin(me.yaw)], r = [Math.sin(me.yaw), Math.cos(me.yaw)], go = t > .1 && me.held.length + shots.filter(s => !s.over).length > 0;
      c.fwd = go ? vx * f[0] + vz * f[1] : 0; c.strafe = go ? vx * r[0] + vz * r[1] : 0; c.turn = go ? w : 0; sim.step();
      for (const e of sim.drainEvents()) if (e.type === 'shot') {
        const b = sim.balls.list.find(b => b.id === e.ball), v = b.body.linvel(), sh = me.launcher, E = [b.pos.x, b.pos.y, b.pos.z], ve = me.velAt(E), s = solveFrom(E, [ve[0], 0, ve[2]], sh, own.opening(), 'pollen', sh.hood), rx = v.x - ve[0], ry = v.y - ve[1], rz = v.z - ve[2], a = me._f || [0, 0, 0];
        shots.push({ b, t: t, n: shots.length, v: Math.hypot(me.vel.x, me.vel.z), w: me.w[1], ok: s.ok, why: s.reason, dy: wrap(Math.atan2(-rz, rx) - s.yaw) / DEG, de: (Math.atan2(ry, Math.hypot(rx, rz)) - s.hood) / DEG, ds: (Math.hypot(rx, ry, rz) / s.speed - 1) * 100, tel: me.ready, acc: Math.hypot(a[0], a[2]), dist: s.dist, x: me.pos.x, z: me.pos.z * up, margin: s.margin, tol: s.yawTol / DEG, err: me.yawErr / DEG });
      }
      if (me.ready) ready++;
      for (const s of shots) if (!s.over) { if (own.state !== 'tipping' && own.inCell(s.b.pos)) { s.in ??= t; if (t - s.in > .5) s.over = 1; } else { if (s.in) { s.in = undefined; s.out = 1; } if (own.state === 'tipping' && s.in) s.over = 1; else if (s.b.pos.y < .1 && t - s.t > .3 || t - s.t > 3) s.over = 1; } }
      if (t > 1 && !me.held.length && shots.every(s => s.over)) break; if (t > 3.2 && shots.every(s => s.over)) break;
    }
    out.push({ k, R, shots: shots.map(({ b, over, ...s }) => ({ ...s, hit: s.in !== undefined })), left: me.held.length, readyS: ready / 240 });
  }
  sim.dispose(); return out;
}
const mean = l => l.reduce((a, b) => a + b, 0) / (l.length || 1), sd = l => { const m = mean(l); return Math.sqrt(mean(l.map(x => (x - m) ** 2))); };
export const sum = r => { const s = r.flatMap(q => q.shots); return { volleys: r.length, shots: s.length, hit: s.filter(x => x.hit).length, left: r.reduce((a, q) => a + q.left, 0), s }; };
if (process.argv[1]?.endsWith('moving.mjs')) {
  const [n = 40, ids = 'lambdabot,vespa,wxyz-ri3d', pats = Object.keys(PATTERNS).join()] = process.argv.slice(2).filter(a => !a.startsWith('--')), why = process.argv.includes('--why');
  for (const id of ids.split(',')) for (const p of pats.split(',')) {
    const q = sum(await range({ id, pattern: p, n: +n })), s = q.s; const m = s.filter(x => !x.hit);
    console.log(id.padEnd(10), p.padEnd(7), `${q.hit}/${q.shots} = ${(100 * q.hit / q.shots).toFixed(0)} %, not fired ${q.left}`.padEnd(38), `v ${mean(s.map(x => x.v)).toFixed(2)} w ${mean(s.map(x => Math.abs(x.w))).toFixed(2)} acc ${mean(s.map(x => x.acc)).toFixed(1)} | off (mean, spread) yaw ${mean(s.map(x => x.dy)).toFixed(1)} ${sd(s.map(x => x.dy)).toFixed(1)} el ${mean(s.map(x => x.de)).toFixed(1)} ${sd(s.map(x => x.de)).toFixed(1)} speed ${mean(s.map(x => x.ds)).toFixed(1)} ${sd(s.map(x => x.ds)).toFixed(1)} % | n1-4 ${[0, 1, 2, 3].map(i => { const y = s.filter(x => x.n === i); return y.length ? Math.round(100 * mean(y.map(x => +x.hit))) : '-'; }).join('/')}`);
    if (why) for (const x of m.slice(0, 12)) console.log('   miss', JSON.stringify(Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(2) : v]))));
  }
}
