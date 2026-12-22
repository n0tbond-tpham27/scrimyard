// Prints the numbers quoted in docs/ROBOT_PHYSICS.md. usage: node --import ./test/loader.mjs test/robot.bench.mjs [drive|shoot] [id] [seeds]
import { make, run, loadSpecs, DEG } from './robot.helpers.mjs';
import { probe } from './robot.probe.mjs';
import { validateSpec } from '../src/sim/robot/spec.js';
const [,, what = 'all', id, K = 4] = process.argv, specs = loadSpecs().filter(s => !id || id === 'all' || s.id === id);
if (what !== 'shoot') for (const s of specs) {
  const sim = await make([s], { starts:[{ x:-1.45, z:1.3, yaw:0 }] }), r = sim.robots[0]; run(sim, 0.5); let v = 0, t90 = 0, vmin = 99, ip = 0, L = [];
  const top = s.drive.motors.length && r.drive.shafts[0].m.wFree/r.drive.gear*r.drive.wheels[0].r;
  r.cmd.fwd = 1; run(sim, 1.6, t => { L.push([t, r.telemetry.speed]); v = Math.max(v, r.telemetry.speed); vmin = Math.min(vmin, r.battery.v); ip = Math.max(ip, r.battery.i); if (r.pos.x > 1.2) r.cmd.fwd = 0; });
  t90 = L.find(q => q[1] > 0.9*v)[0]; let st = 0, w = 0;
  if (s.drive.type !== 'tank') { r.reset({ x:-1.45, z:1.3, yaw:Math.PI/2 }); run(sim, 0.3); r.cmd = { ...r.cmd, fwd:0, strafe:1 }; run(sim, 1.6, () => { st = Math.max(st, r.telemetry.speed); if (r.pos.x > 1.2) r.cmd.strafe = 0; }); }
  r.reset({ x:0, z:1.2, yaw:0 }); run(sim, 0.3); r.cmd = { ...r.cmd, fwd:0, strafe:0, turn:1 }; run(sim, 1.2, () => { w = Math.max(w, Math.abs(r.w[1])); });
  console.log(s.id.padEnd(20), `free ${top.toFixed(2)} fwd ${v.toFixed(2)} m/s, 0-90% ${t90.toFixed(2)} s, strafe ${st.toFixed(2)} (${(st/v).toFixed(2)}), spin ${(w*DEG).toFixed(0)} dps, min ${vmin.toFixed(1)} V, peak ${ip.toFixed(0)} A`, validateSpec(s).errors.join('; '));
}
if (what !== 'drive') for (const s of specs) {
  const row = []; let env, T = 0, M = 0;
  for (const [d, a] of [[0.7,0],[0.85,0],[1.0,0],[1.1,0],[1.2,30],[1.4,45],[1.6,48],[1.9,-55]]) { let m = 0, n = 0; const why = {};
    for (let k = 0; k < K; k++) { const o = await probe(s, { d, ang:(a > 40 ? -a : a < 0 ? -a : k % 2 ? a : -a)/DEG, seed:11*k + 5, sec:s.shooter.type === 'catapult' ? 6 : 4.5, yawOff:0.25*(k - 1.5) }); m += o.made; n += o.shots; env = o.env; if (!o.shots) why[o.reason] = 1; o.sim.world.free(); }
    T += n; M += m; row.push(`${d}m/${a}deg ${n ? Math.round(100*m/n) + '%' : '-' + Object.keys(why)}`); }
  console.log(s.id.padEnd(20), env ? `window ${env.min.toFixed(2)}-${env.max.toFixed(2)} best ${env.best.toFixed(2)}` : 'cannot score', '|', row.join(' | '), `| all ${M}/${T}`);
}
