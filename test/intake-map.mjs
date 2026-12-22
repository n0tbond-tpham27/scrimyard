// node --import ./test/loader.mjs test/intake-map.mjs [robot...]   Where does the intake take a POLLEN? Rows: distance ahead of the roller axis, columns: across the front.
// Digit = tenths of a second until it is on board (9 = 0.9 s or more), "." = not within 2 s, "#" = the ball cannot be there.
import { make, loadSpecs } from './robot.helpers.mjs'; import { DT, BALL } from '../src/shared/constants.js';
const want = process.argv.slice(2), V = +(process.env.V || 0), VS = +(process.env.VS || 0), kind = process.env.KIND || 'pollen';
for (const s of loadSpecs()) { if (s.id.startsWith('placeholder') || want.length && !want.includes(s.id)) continue; const M = s.intake.mouth, A = s.intake.roller, W = s.dims.w / 2; const zs = []; for (let z = -Math.ceil(W / .03) * .03; z <= W + .001; z += .03) zs.push(z);
  console.log('\n' + s.id, 'roller', ((A.z1 - A.z0) * 1000).toFixed(0), 'mm of', (W * 2000).toFixed(0), 'mm; |z| columns 30 mm', V ? `driving ${V}` : 'standing'); let ok = 0, all = 0;
  for (const ahead of V ? [.12] : [.09, .06, .03, 0, -.03, -.06]) { let row = '';
    for (const z of zs) { const sim = await make([s], { starts: [{ x: -.9, z: 1.0, yaw: 0 }] }), r = sim.robots[0]; for (let i = 0; i < 60; i++) { r.cmd.intake = 1; sim.step(); }
      const b = sim.balls.spawn(kind, { x: r.pos.x + (V ? M.c[0] + M.h[0] : A.x) + ahead, y: BALL[kind].r + .001, z: r.pos.z + z }); let t = 0, x0 = b.pos.x; for (; t < 2; t += DT) { r.cmd.intake = 1; r.cmd.fwd = V; r.cmd.strafe = VS; sim.step(); if (r.held.includes(b)) break; }
      const jumped = t < .02 && Math.abs(b.pos.x - x0) > .03; const c = r.held.includes(b) ? Math.min(9, Math.floor(t * 10)) : '.'; if (z >= A.z0 + .02 && z <= A.z1 - .02) { all++; if (c !== '.') ok++; } row += c; sim.world.free?.(); }
    console.log((ahead * 1000).toFixed(0).padStart(5), row, zs.map(z => z >= A.z0 + .02 && z <= A.z1 - .02 ? '=' : ' ').join('')); }
  console.log('under the roller:', ok, 'of', all); }
process.exit(0);
