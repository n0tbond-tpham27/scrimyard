// Diagnostic: where each shot crosses the CELL opening plane (a = across, b = up in the plane, metres from the solver's aim point) and whether it stays in.
import { make, run, DEG } from './robot.helpers.mjs';
export async function probe(spec, { d, ang, seed = 1, n = 4, kind = 'pollen', sec = 5, before, yawOff = 0.2, vel = 0 }) {
  const sim = await make([spec], { seed, starts:[{ x:1.2, z:1.4, yaw:0 }] }), r = sim.robots[0], hv = sim.field.hives.red, op = hv.opening(), c = op.center, N = op.normal, U = op.up;
  const x = c.x + d*Math.sin(ang), z = c.z + d*Math.cos(ang), yaw = Math.atan2(z-c.z, c.x-x) - r.shooter.az + yawOff;
  r.reset({ x, z, yaw }); r.preload(Array.from({ length:Math.min(n, r.capacity) }, () => sim.balls.spawn(kind, { x:0, y:3, z:0 }, null, { fresh:true })));
  before?.(sim, r); r.cmd.autoAim = true; r.cmd.shoot = true; const cross = new Map(), prev = new Map();
  run(sim, sec, () => { for (const b of sim.balls.list) if (b.state === 'free' && b.launchedBy === 0 && !cross.has(b)) { const s = (b.pos.x-c.x)*N.x + (b.pos.y-c.y)*N.y + (b.pos.z-c.z)*N.z, p = prev.get(b); if (p > 0 && s <= 0) cross.set(b, { a:+(b.pos.x-c.x).toFixed(3), b:+((b.pos.y-c.y)*U.y + (b.pos.z-c.z)*U.z).toFixed(3) }); prev.set(b, s); } });
  const inn = new Set(hv.contents()), shots = sim.events.filter(e => e.type === 'shot').length, o = { shots, made:inn.size, reason:r.solution?.reason, margin:r.solution?.margin, tof:r.solution?.tof, env:r.envelope, cross:[...cross].map(([b, v]) => ({ ...v, in:inn.has(b) })), sim, r };
  return o;
}
