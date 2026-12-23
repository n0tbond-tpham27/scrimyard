// Shot solver: drag + Magnus trajectory (same ballAccel as the world) into the upward CELL opening of the robot's own HIVE,
// with moving-shot lead. solveShot() is what auto-aim uses; shotEnvelope() tells where a robot can score from; predictPath() draws the preview.
import { G, BALL } from '../shared/constants.js';
import { ballAccel, BALL_PHYS } from './balls.js';
import { clamp, wrap, DEG, rot } from './robot/mathx.js';

const H = 1/60;
const LOW = 0.04, KEEP = 0.03;            // m, aim below the middle of the opening / margin that must be left (from make-rate runs)
// Drag and lift constants are read back from ballAccel so the solver can use a fast inlined copy of the same law (checked in test/robot.test.mjs).
const K = {};
for (const kind in BALL) {
  const r = BALL[kind].r, a = ballAccel(kind, { x:10, y:0, z:0 }, null, {}), b = ballAccel(kind, { x:10, y:0, z:0 }, { x:0, y:0, z:100 }, {});
  K[kind] = { drag:-a.x/100, lift:(b.y - a.y)*(2 + 10/(r*100))/100, r };
}
const out = { y:0, t:0, vx:0, vy:0, ok:false };
/** planar flight: height when horizontal distance D is reached. spin = backspin rad/s (midpoint rule) */
export function fly(kind, el, sp, spin, D, rec) {
  const { drag, lift, r } = K[kind]; let x = 0, y = 0, vx = sp*Math.cos(el), vy = sp*Math.sin(el), t = 0, w = spin;
  for (let i = 0; i < 150; i++) {
    let s = Math.sqrt(vx*vx + vy*vy), aw = Math.abs(w), m = aw > 1 ? lift*s/(aw*(2 + s/(r*aw)))*w : 0;
    let ax = -drag*s*vx - m*vy, ay = -G - drag*s*vy + m*vx; const hx = vx + ax*H/2, hy = vy + ay*H/2;
    s = Math.sqrt(hx*hx + hy*hy); m = aw > 1 ? lift*s/(aw*(2 + s/(r*aw)))*w : 0; ax = -drag*s*hx - m*hy; ay = -G - drag*s*hy + m*hx;
    if (rec) rec.push(x, y);
    const nx = x + hx*H;
    if (nx >= D) { const f = (D - x)/(nx - x); out.y = y + (vy + ay*H*f/2)*H*f; out.t = t + H*f; out.vx = vx + ax*H*f; out.vy = vy + ay*H*f; out.ok = true; return out; }
    x = nx; y += hy*H; vx += ax*H; vy += ay*H; t += H; w *= 1 - BALL_PHYS.spinDecay*H;
    if (vx < 0.2 || y < -3) break;
  }
  out.ok = false; out.y = -9; out.t = t; return out;
}
/** launch speed that passes through (D, dh) at elevation el */
function speedFor(kind, el, D, dh, spinK, guess) {
  const k = D*Math.tan(el) - dh; if (k <= 0.02) return 0;
  let v0 = guess || Math.sqrt(G*D*D/(2*(Math.cos(el)*Math.cos(el))*k))*1.06, e0 = fly(kind, el, v0, spinK*v0, D).y - dh, v1 = v0*(1 + clamp(-e0*0.3, -0.08, 0.08) + (Math.abs(e0) < 1e-4 ? 1e-3 : 0));
  for (let i = 0; i < 7; i++) {
    const e1 = fly(kind, el, v1, spinK*v1, D).y - dh; if (Math.abs(e1) < 0.0015) return out.ok ? v1 : 0;
    const s = (e1 - e0)/(v1 - v0 || 1e-9); v0 = v1; e0 = e1; v1 = clamp(s > 0.02 ? v1 - e1/s : v1*(e1 < 0 ? 1.12 : 0.93), 0.75*v1, 1.35*v1);
    if (v1 > 25) return 0;
  }
  return Math.abs(e0) < 0.02 ? v1 : 0;
}
const spinOf = s => s.type === 'catapult' ? 0 : (s.dual ? (s.spin === 'none' ? 0 : 0.12) : 0.8) * (s.spin === 'top' ? -1 : s.spin === 'none' ? 0 : 1);

/** The CELL opening is a "house" pentagon: find the largest inscribed circle on its centre line -> aim offset above the centre + clear radius. */
function aperture(op, ux, uy, uz, cx, cy, cz) {
  if (!op.polygon) return { off:0, half:op.height/2 };
  let lo = 9, hi = -9, hiW = 0, eave = -9; const pts = op.polygon.map(p => ({ b:(p.x-cx)*ux + (p.y-cy)*uy + (p.z-cz)*uz, a:Math.hypot(p.x-cx, p.z-cz) }));
  for (const p of op.polygon) { const b = (p.x-cx)*ux + (p.y-cy)*uy + (p.z-cz)*uz; if (b < lo) lo = b; if (b > hi) hi = b; }
  for (const p of pts) if (p.b > lo + 0.02 && p.b < hi - 0.02 && p.b > eave) eave = p.b;
  if (eave > -9) hiW = Math.cos(Math.atan2(hi - eave, op.width/2)); else hiW = 1;
  const off = (hi*hiW + lo)/(1 + hiW); return { off, half:off - lo };
}
// The neighbouring HIVE can be in the way of an oblique shot. Cell outlines per side from the field CAD (rib extents, metres): [zMin,zMax,yMin,yMax], x half-range 0.057..0.591
const UP_CELL = [[0.04,0.289,1.17,1.533],[0.287,0.51,1.298,1.677]], LOW_CELL = [[0.17,0.392,0.905,1.285],[0.39,0.638,0.778,1.14]];
function obstacles(sim, alliance) {
  const o = sim.field.hives[alliance === 'red' ? 'blue' : 'red'], s = alliance === 'red' ? 1 : -1, list = []; if (!o) return list;
  for (const [cells, side] of [[UP_CELL, o.upSide], [LOW_CELL, -o.upSide]]) for (const c of cells) list.push([s > 0 ? 0.057 : -0.591, s > 0 ? 0.591 : -0.057, c[2], c[3], side > 0 ? c[0] : -c[1], side > 0 ? c[1] : -c[0]]);
  return list;
}
const _rec = [];
function blocked(obs, E, bx, bz, r) {
  for (const b of obs) for (let i = 0; i < _rec.length; i += 2) { const s = _rec[i], h = _rec[i+1], x = E[0]+bx*s, y = E[1]+h, z = E[2]+bz*s, q = r + 0.03; if (x > b[0]-q && x < b[1]+q && y > b[2]-q && y < b[3]+q && z > b[4]-q && z < b[5]+q) return true; }
  return false;
}
/** The launch (relative to the moving robot) that gives the ball the path wanted over ground: k = what solveFrom found, n = rounds. False when there is none. */
function lead(k, E, ve, n) {
  const dx = k.cx - E[0], dz = k.cz - E[2], D = Math.hypot(dx, dz), bx = dx/D, bz = dz/D, { lo, hi } = k;
  for (let i = 0; i < n; i++) {
    const vw = speedFor(k.kind, k.el, D, k.dh - E[1], k.spinK, k.v); if (!(vw > 0)) return false; k.v = vw; k.tof = out.t;
    const c = vw*Math.cos(k.el), rx = c*bx - ve[0], ry = vw*Math.sin(k.el) - ve[1], rz = c*bz - ve[2], h = Math.hypot(rx, rz);
    k.rel = Math.hypot(h, ry); k.relEl = Math.atan2(ry, h); k.yaw = Math.atan2(-rz, rx);
    if (i < n - 1) k.el += clamp(clamp(k.relEl, lo, hi) - k.relEl, -0.3, 0.3);
  }
  return true;
}
/** Core. E exit point (world), ve its velocity, sh = Shooter, op = opening(). Returns best solution. */
export function solveFrom(E, ve, sh, op, kind, hoodNow = null, obs = null) {
  const c = op.center, n = op.normal, r = BALL[kind].r, m = BALL[kind].m, spinK = spinOf(sh.s)/r;
  let cx = c.x ?? c[0], cy = c.y ?? c[1], cz = c.z ?? c[2]; const nx = n.x ?? n[0], ny = n.y ?? n[1], nz = n.z ?? n[2];
  const nh = Math.hypot(nx, nz) || 1, ux = -nx/nh*ny, uy = nh, uz = -nz/nh*ny;          // "up" direction inside the opening plane
  const res = { ok:false, reason:'', yaw:0, hood:sh.hood, rpm:0, speed:0, tof:0, margin:0, dist:0, yawTol:1*DEG, lo:0.02, hi:0.02 };
  const ap = op._ap || aperture(op, ux, uy, uz, cx, cy, cz); cx += ux*ap.off; cy += uy*ap.off; cz += uz*ap.off; res.yaw = Math.atan2(-(cz-E[2]), cx-E[0]); res.dist = Math.hypot(cx-E[0], cz-E[2]);
  const front = (E[0]-cx)*nx + (E[2]-cz)*nz;                                              // must be on the open side
  if (front < 0.12) { res.reason = 'wrong-side'; return res; }
  const halfH = ap.half - r, dx = cx - E[0], dz = cz - E[2], D = Math.hypot(dx, dz), dh = cy - E[1], bx = dx/D, bz = dz/D;
  const cosInc = Math.abs(bx*nx + bz*nz)/nh; if (cosInc < 0.35) { res.reason = 'angle'; return res; }
  const uh = ux*bx + uz*bz; // in-plane offset (m, + = high) for a height error dy at the plane
  const offs = dy => { const q = uh*out.vy - uy*out.vx; return Math.abs(q) > 1e-6 ? -dy*out.vx/q : 9; };
  const fixed = sh.cat ? sh.c.speed : 0, vMax = sh.cat ? 0 : sh.speedAt(sh.maxRPM*0.985, m);
  // room left for a fixed-speed throw: a rising ball (el0 > 0) has to clear the lower lip early, a diving one the roof
  const fit = (b, e) => Math.min(halfH - b + Math.min(0, e), halfH + b - Math.max(0, e));
  let best = null; const lo = sh.hoodMin, hi = sh.hoodMax, N = hi - lo < 0.5*DEG ? 0 : fixed ? 10 : 6;
  // radial closing speed shifts what "elevation" the ball has over ground; handled in the refinement below
  for (let i = 0; i <= N; i++) {
    const el = N ? lo + (hi-lo)*i/N : lo; let v, b0 = 0;
    if (fixed) { v = fixed; fly(kind, el, v, spinK*v, D); if (!out.ok) continue; b0 = offs(out.y - dh); }
    else { v = speedFor(kind, el, D, dh, spinK); if (!(v > 0.5) || v > vMax) { if (v > vMax) res.reason = 'too-far'; continue; } fly(kind, el, v, spinK*v, D); }
    // The rib around the opening stands ~4.5 cm proud of the plane: a rising ball meets the lower lip early, a diving one the roof.
    // Shift the crossing point by half of that and charge the rest to the margin.
    const early = () => 0.045*(out.vx*uh + out.vy*uy)/Math.max(0.05, out.vx*cosInc*nh - out.vy*ny); let el0 = early(), dhi = dh;
    if (!fixed && Math.abs(el0) > 0.008) { const per = offs(1); if (Math.abs(per) > 0.05) { dhi = dh + clamp(el0/2/per, -0.06, 0.06); const v2 = speedFor(kind, el, D, dhi, spinK, v); if (v2 > 0.5 && v2 < vMax) { v = v2; fly(kind, el, v, spinK*v, D); } else dhi = dh; } }
    const tof = out.t, vy = out.vy, vx = out.vx, vi = Math.hypot(vx, vy);
    const dive = (vx*cosInc*nh - vy*ny)/vi;                                               // cos of angle to the inward normal
    if (dive < (fixed ? 0.15 : 0.3)) { res.reason = 'angle'; continue; }
    if (obs) { _rec.length = 0; fly(kind, el, v, spinK*v, D, _rec); if (blocked(obs, E, bx, bz, r)) { res.reason = 'blocked'; continue; } }
    fly(kind, el, v*1.02, spinK*v, D); const b1 = offs(out.y - dhi); fly(kind, el + 0.8*DEG, v, spinK*v, D); const b2 = offs(out.y - dhi);
    const margin = halfH - Math.max(Math.abs(b1), Math.abs(b0)) - 0.6*Math.abs(b2 - (fixed ? b0 : 0)) - 0.5*Math.abs(el0);
    const score = (fixed ? fit(b0, el0) : margin) - 0.012*tof - 0.004*Math.max(0, vi - 5) - (hoodNow !== null ? 0.02*Math.abs(el - hoodNow) : 0) - (vy > 0 ? 0.05 + 0.02*vy : 0);
    if (!best || score > best.score) best = { score, margin: fixed ? fit(b0, el0) : margin, el, v, tof, b0, el0, dh:dhi, per:Math.abs(b1 - b0)/0.02 };
  }
  if (!best) { res.reason = res.reason || (D < 0.9 ? 'too-close' : 'too-far'); return res; }
  // A backspinning ball that hits the back skin high up runs back out of the CELL; a low one stays in. As a team tuning on scored shots would, aim lower
  // (up to LOW at the full backspin of a one-wheel hood), but only by the margin this shot can spare, so the scoring range is unchanged. best.margin stays that of the middle.
  const low = Math.min(LOW*clamp(spinK*r/0.8, 0, 1), best.margin - KEEP), room = halfH - 0.5*Math.abs(best.el0); if (!fixed) { res.lo = Math.max(0, room - Math.max(0, low))/best.per; res.hi = (room + Math.max(0, low))/best.per; } // how much too slow or too fast (share of the speed) still goes in
  if (!fixed && low > 0.002) { fly(kind, best.el, best.v, spinK*best.v, D); const per = offs(1);
    if (Math.abs(per) > 0.05) { const h = best.dh - low/per, v2 = speedFor(kind, best.el, D, h, spinK, best.v); if (v2 > 0.5 && v2 < vMax) { best.v = v2; best.dh = h; best.tof = out.t; } } }
  // refine with robot motion: world velocity needed = hood/speed vector + exit-point velocity
  let { el, v, tof } = best, yaw = res.yaw, rel = v, relEl = el; const k = res.track = fixed ? null : { kind, spinK, lo, hi, el, v, tof, dh:best.dh + E[1], y:E[1], cx, cz, rel:v, relEl:el, yaw };
  const moving = Math.hypot(ve[0], ve[1], ve[2]) > 0.03;
  if (moving && !fixed) { if (!lead(k, E, ve, 4)) { res.reason = 'moving'; return res; } ({ v, tof, rel, relEl, yaw } = k); }
  else if (moving) { // fixed speed: lead by time of flight
    const tx = dx - ve[0]*tof, tz = dz - ve[2]*tof; yaw = Math.atan2(-tz, tx);
    fly(kind, el, v, spinK*v, Math.hypot(tx, tz)); if (out.ok) { best.b0 = offs(out.y + ve[1]*tof - dh); best.margin = fit(best.b0, best.el0); }
  }
  res.yaw = yaw; res.hood = clamp(relEl, lo, hi); res.speed = rel; res.tof = tof; res.margin = best.margin; res.rpm = sh.cat ? 0 : sh.rpmFor(rel, m);
  res.yawTol = clamp(Math.atan(Math.max(0.02, op.width/2 - r - 0.05)*cosInc/D)*0.4, 0.4*DEG, 4*DEG);
  if (!sh.cat && best.margin < 0) { res.reason = D < 1 ? 'too-close' : 'margin'; return res; }
  if (!sh.cat && res.rpm > sh.maxRPM) { res.rpm = sh.maxRPM; res.reason = 'too-far'; return res; }
  if (sh.cat && best.margin < -0.02) { res.reason = best.b0 < 0 ? 'low' : 'high'; return res; }
  if (Math.abs(relEl - res.hood) > 1.2*DEG) { res.reason = 'moving'; return res; }
  res.ok = true; res.reason = 'ok'; return res;
}

/** Contract API. Uses the current pose, led by the control latency. `path` is only built when opts.path is set. */
export function solveShot(sim, robot, opts = {}) {
  const hv = sim.field?.hives?.[robot.alliance]; if (!hv) return { ok:false, reason:'no-hive', yaw:robot.yaw, hood:robot.launcher.hood, rpm:0, path:[] };
  const op = hv.opening(), sh = robot.launcher, kind = opts.kind || robot.launchKind, lead = opts.lead ?? 0.03;
  const E = robot.toWorld(sh.exitLocal()), ve = robot.velAt(E, robot._ve2 || (robot._ve2 = [0,0,0]));
  const pe = robot.poseErr || [0,0,0];                                                     // where the robot thinks it is
  E[0] += ve[0]*lead + pe[0]; E[2] += ve[2]*lead + pe[1];
  const v = Math.hypot(ve[0], ve[2]) < 0.04 ? [0,0,0] : [ve[0], 0, ve[2]];                // ignore suspension jitter
  const s = solveFrom(E, v, sh, op, kind, sh.hood, obstacles(sim, robot.alliance));
  if (hv.state === 'tipping' && s.ok) { s.ok = false; s.reason = 'tipping'; }
  s.yaw += pe[2];
  s.path = opts.path ? predictPath(sim, robot, s) : [];
  return s;
}

/** Between two full solutions: the same shot for where the robot is and how fast it moves right now. A tenth of the work, so it runs in every loop of the robot's code while it drives. */
export function followShot(robot, s) {
  const k = s.track; if (!k || !s.ok) return false; const sh = robot.launcher, E = robot.toWorld(sh.exitLocal(), robot._E || (robot._E = [0,0,0])), ve = robot.velAt(E, robot._ve2 || (robot._ve2 = [0,0,0])), pe = robot.poseErr || [0,0,0]; if (Math.hypot(ve[0], ve[2]) < 0.04) return false;
  E[0] += pe[0]; E[2] += pe[1]; E[1] = k.y; if (!lead(k, E, [ve[0], 0, ve[2]], 2) || Math.abs(k.relEl - clamp(k.relEl, k.lo, k.hi)) > 1.2*DEG) return false;
  s.yaw = k.yaw + pe[2]; s.hood = clamp(k.relEl, k.lo, k.hi); s.speed = k.rel; s.tof = k.tof; s.rpm = Math.min(sh.maxRPM, sh.rpmFor(k.rel, BALL[k.kind].m)); return true;
}

/** Trajectory points [{x,y,z}] of the shot the robot would take right now (or of a given solution). */
export function predictPath(sim, robot, sol = null) {
  const sh = robot.launcher, kind = robot.launchKind, E = robot.toWorld(sh.exitLocal()), ve = robot.velAt(E);
  const sp = sol ? sol.speed : sh.cat ? sh.c.speed : sh.speedAt(sh.liveRPM > 500 ? sh.liveRPM : (robot.solution?.rpm || sh.maxRPM*0.6), BALL[kind].m);
  let d; if (sol) { const c = Math.cos(sol.hood); d = [c*Math.cos(sol.yaw), Math.sin(sol.hood), -c*Math.sin(sol.yaw)]; } else d = rot(robot.R, sh.dirLocal());
  const v = { x:d[0]*sp+ve[0], y:d[1]*sp+ve[1], z:d[2]*sp+ve[2] }, k = spinOf(sh.s)*sp/BALL[kind].r, h = Math.hypot(d[0], d[2]) || 1, w = { x:-d[2]/h*k, y:0, z:d[0]/h*k };
  const p = { x:E[0], y:E[1], z:E[2] }, pts = [{ ...p }], a = {}, dt = 1/60, op = sim.field?.hives?.[robot.alliance]?.opening();
  const g = (o, k2, i) => o[k2] ?? o[i];
  for (let i = 0; i < 120; i++) {
    ballAccel(kind, v, w, a); v.x += a.x*dt; v.y += a.y*dt; v.z += a.z*dt; const q = { x:p.x + (v.x - a.x*dt/2)*dt, y:p.y + (v.y - a.y*dt/2)*dt, z:p.z + (v.z - a.z*dt/2)*dt };
    pts.push(q); 
    if (op) { const s = o => (o.x-g(op.center,'x',0))*g(op.normal,'x',0) + (o.y-g(op.center,'y',1))*g(op.normal,'y',1) + (o.z-g(op.center,'z',2))*g(op.normal,'z',2);
      if (s(p) > 0 && s(q) <= 0 && Math.abs(q.x-g(op.center,'x',0)) < op.width/2 && Math.abs(q.y-g(op.center,'y',1)) < op.height/2) break; }
    p.x = q.x; p.y = q.y; p.z = q.z; if (q.y < 0.03) break;
  }
  return pts;
}

/** Where (straight in front of the opening) a robot can score when standing still: {min,max,best} horizontal distance in m from the
 *  robot centre to the opening centre, or null. Cached per robot. Bots and the HUD use it. */
export function shotEnvelope(sim, robot, kind = 'pollen') {
  const key = '_env_' + kind; if (robot[key] !== undefined) return robot[key];
  const hv = sim.field?.hives?.[robot.alliance]; if (!hv || hv.state === 'tipping') return null;
  const op = hv.opening(), c = op.center, n = op.normal, sh = robot.shooter, g = (o, k, i) => o[k] ?? o[i], nx = g(n,'x',0), nz = g(n,'z',2), nh = Math.hypot(nx, nz) || 1;
  const e = sh.s.exit, back = sh.s.turret ? sh.pivot[0] : e[0]*Math.cos(sh.az) - e[2]*Math.sin(sh.az); let min = null, max = null, best = null, bm = -9;
  for (let d = 0.3; d <= 3.2; d += sh.cat ? 0.02 : 0.05) {
    const D = d - back, s = solveFrom([g(c,'x',0) + nx/nh*D, e[1], g(c,'z',2) + nz/nh*D], [0,0,0], sh, op, kind);
    if (!s.ok || s.margin < (sh.cat ? 0 : 0.02)) continue; if (min === null) min = d; max = d; const q = s.margin - 0.02*s.tof; if (q > bm) { bm = q; best = d; }
  }
  return robot[key] = min === null ? null : { min, max, best };
}
export { wrap };
