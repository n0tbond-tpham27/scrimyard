// Independent physics audit: compares the running sim with published data and with hand derivations written here (no sim formulas reused).
// node --import ./test/loader.mjs test/audit-physics.test.mjs [section ...]      sections: motor drive ball hive shoot num dt
// AUDIT_HZ=480 node ... runs everything at another step rate (used by section "dt").
import { register } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const HZ = +(process.env.AUDIT_HZ || 240), want = process.argv.slice(2), on = s => !want.length || want.includes(s);
if (HZ !== 240) register('data:text/javascript,' + encodeURIComponent(`export async function load(u,c,n){ const r=await n(u,c); if(u.endsWith('/shared/constants.js')) return {...r, source:String(r.source).replace('DT = 1/240','DT = 1/${HZ}')}; return r; }`));
const H = await import('./robot.helpers.mjs'), { make, loadSpecs, miniSim } = H, { MOTORS, BALL, G, DT } = await import('../src/shared/constants.js');
const { Motor, Battery } = await import('../src/sim/robot/motor.js'); const { ballAccel } = await import('../src/sim/balls.js');
if (Math.abs(DT*HZ - 1) > 1e-9) throw new Error('step rate not applied');
const run = (sim, sec, each) => { const n = Math.round(sec*HZ); for (let i = 0; i < n; i++) { if (each?.(i/HZ) === false) return; sim.step(); } };
const specs = loadSpecs(), by = id => structuredClone(specs.find(s => s.id === id)), IN = 0.0254, rows = [], out = process.env.AUDIT_JSON;
/** ref = number or [lo,hi]; tol = allowed relative error beyond the reference */
function row(name, sim, ref, tol, unit = '', src = '') {
  const [lo, hi] = Array.isArray(ref) ? ref : [ref, ref], e = sim < lo ? sim/lo - 1 : sim > hi ? sim/hi - 1 : 0, ok = Math.abs(e) <= tol;
  rows.push({ name, sim, ref, err:e, ok, unit, src }); if (!out) console.log(ok ? 'ok  ' : 'OFF ', name.padEnd(58), String(+sim.toPrecision(4)).padStart(9), unit.padEnd(6), 'ref', [lo, hi].map(x => +x.toPrecision(4)).join('..'), `err ${(e*100).toFixed(1)}%`, src);
}
const KGCM = 0.0980665, median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

if (on('motor')) { // published stall torque (kg cm), free rpm
  const P = { 'gobilda-1':[1.47,6000], 'gobilda-3.7':[5.4,1620], 'gobilda-5.2':[7.9,1150], 'gobilda-13.7':[18.7,435], 'gobilda-19.2':[24.3,312], 'gobilda-26.9':[38,223], 'gobilda-50.9':[68.4,117] };
  for (const k in P) { row(`${k} stall torque`, MOTORS[k].stallNm, P[k][0]*KGCM, 0.03, 'Nm', 'goBILDA'); row(`${k} free speed`, MOTORS[k].freeRPM, P[k][1], 0.03, 'rpm', 'goBILDA'); }
  row('NeveRest stall torque (motor only)', MOTORS['am-neverest'].stallNm, 0.062, 0.1, 'Nm', 'AndyMark am-3104'); row('NeveRest free speed', MOTORS['am-neverest'].freeRPM, [5400, 6600], 0.02, 'rpm', 'AndyMark am-3104');
  const b = new Battery(); row('pack resistance incl. wiring', b.R, [0.06, 0.16], 0, 'ohm', 'goBILDA analyzer page: replace above 0.13..0.20');
}

const wheelRobot = async (s, st) => { const sim = await make([s], { starts:[st] }); run(sim, 0.4); return [sim, sim.robots[0]]; };
async function straight(s, strafe, voc = null) { // top speed over a long run: the walls are moved out of the way by teleporting back while keeping speed
  const [sim, r] = await wheelRobot(s, { x:0, z:1.3, yaw:strafe ? Math.PI/2 : 0 }); if (voc) { while (r.battery.voc > voc) r.battery.used += 0.001; } r.cmd[strafe ? 'strafe' : 'fwd'] = 1; let v = 0, t63 = 0, L = [];
  run(sim, 2.5, t => { if (Math.abs(r.pos.x) > 0.9) { r.body.setTranslation({ x:-Math.sign(r.pos.x)*0.85, y:r.pos.y, z:1.3 }, true); r.read(); } L.push([t, Math.hypot(r.vel.x, r.vel.z)]); });
  v = L.at(-1)[1]; t63 = L.find(q => q[1] > 0.632*v)[0]; const a = 0.5*v/(L.find(q => q[1] > 0.5*v)[0] - L.find(q => q[1] > 0.02)[0]); return { v, t63, a, sim, r, i:r.battery.i, vb:r.battery.v };
}
function coast(sim, r, v0 = 30*IN) { // Pedro ForesightTuner "natural deceleration": full power, FLOAT at 30 in/s, mean deceleration to 1 in/s
  r.drive.brake = false; Object.assign(r.cmd, { fwd:0, strafe:0, turn:0 }); const sp = () => Math.hypot(r.vel.x, r.vel.z); let t0 = null, v1 = 0, a = 0;
  run(sim, 4, t => { if (Math.abs(r.pos.x) > 0.95) { r.body.setTranslation({ x:-Math.sign(r.pos.x)*0.85, y:r.pos.y, z:1.3 }, true); r.read(); } const s = sp(); if (t0 === null && s < v0) { t0 = t; v1 = s; } if (t0 !== null && s < IN) { a = (v1 - s)/(t - t0); return false; } });
  return a;
}
if (on('drive')) {
  const m = by('mona-shores'), f = await straight(m, false, 12.4), s = await straight(m, true, 12.4);
  row('Mona Shores top speed forward', f.v, 71.1*IN, 0.05, 'm/s', 'measured on 20245 + 19429, 12.4 V pack'); row('Mona Shores top speed strafing', s.v, [49.5*IN, 53.3*IN], 0.05, 'm/s', 'measured, robots 19429, 20245');
  row('strafe / forward speed ratio', s.v/f.v, [0.696, 0.804], 0.02, '', '19429 0.696, 20245 0.750, FTC 10158 0.804');
  row('coast-down forward (float)', coast(f.sim, f.r), [32.2*IN, 43.1*IN], 0.1, 'm/s2', '20245 32.2, 10158 34.6, 19429 43.1 in/s2'); row('coast-down sideways (float)', coast(s.sim, s.r), [78.2*IN, 82.8*IN], 0.1, 'm/s2', '10158 78.2, 20245 82.4, 19429 82.8 in/s2');
  row('mean acceleration 0-50 % of top speed', f.a, [63*IN, 0.95*G], 0.05, 'm/s2', '20245 log 63..71 in/s2 (not full power) up to traction');
  // pushing against a wall at full power, wheel by wheel: each wheel gives the least of its motor share (after gear friction and rolling loss) and its grip
  // on the load it carries there. Mecanum rollers hold only along their axle (cos45), plus the rollers' own drag. Sliding grip 0.85..1 of mu.
  for (const id of ['cameron-37081','gobilda-mecanum','gobilda-6wd']) { const q = by(id); if (!q) continue; const [sim, r] = await wheelRobot(q, { x:1.45, z:1.0, yaw:0 }); r.cmd.fwd = 1; let F = 0, n = 0, V = 0, I = 0; const N = q.drive.wheels.map(() => 0); run(sim, 1.4, t => { if (t > 0.9) { F += r.drive.imp[0]*HZ; n++; V += r.battery.v; I += r.battery.i; r.telemetry.wheels.forEach((w, i) => { N[i] += w.load; }); } }); F /= n; V /= n; I /= n;
    const M = MOTORS[q.drive.motors[0].model], k = q.drive.motors.length, mu = q.drive.mu.long, mec = q.drive.type === 'mecanum', driven = q.drive.wheels.map((w, i) => ({ w, N:N[i]/n })).filter(o => o.w.driven !== false), side = s => driven.filter(o => (o.w.side === s));
    const lim = kin => { let f = 0; const grip = o => mu*kin*o.N*(mec ? Math.SQRT1_2 : 1) + (mec ? 0.12*o.N*Math.SQRT1_2 : 0), mot = V/12*M.stallNm*q.drive.gear - M.stallNm*M.freeA/M.stallA*q.drive.gear; if (mec) for (const o of driven) f += Math.min(mot/o.w.r - 0.1*o.N, grip(o)); else for (const S of ['L','R']) { const g = side(S); f += Math.min(mot*k/2/g[0].w.r - 0.1*g.reduce((a, o) => a + o.N, 0), g.reduce((a, o) => a + grip(o), 0)); } return f; };
    row(`${id} pushing force at the wall`, F, [lim(0.85), lim(1)], 0.12, 'N', `own wheel-by-wheel statics at ${V.toFixed(1)} V, ${I.toFixed(0)} A; loads ${N.map(x => (x/n).toFixed(0)).join('/')} N; mu ${mu} itself is unverified`); row(`${id} sag while pushing`, V, 13.08 - 0.115*I, 0.02, 'V', 'own Ohm\'s law'); }
  for (const id of ['gobilda-mecanum','cameron-37081','gobilda-6wd','robits']) { const q = by(id); if (!q) continue; const o = await straight(q, false);
    // steady state by hand: motor torque = rolling loss. Coast-down data give the loss; back-EMF line and battery sag from data sheets.
    const M = MOTORS[q.drive.motors[0].model], g = q.drive.gear, n = q.drive.motors.length, r = q.drive.wheels.at(-1).r, w0 = M.freeRPM*Math.PI/30, F = 0.095*q.mass*G; let v = 1, Vb = 12.5;
    for (let i = 0; i < 60; i++) { const T = F*r/g/n, I = M.freeA + T/(M.stallNm/M.stallA); Vb = 13.1 - 0.1*(n*I + 1); v = w0*(Vb/12 - T/M.stallNm)/g*r; }
    row(`${id} top speed vs hand calc`, o.v, v, 0.1, 'm/s', 'own steady-state calc, loss 0.095 mg'); }
}

const aer = (kind, v, w, Cd) => { const b = BALL[kind], A = Math.PI*b.r**2, s = Math.hypot(v[0], v[1]), k = 0.5*1.2*A/b.m, S = b.r*w/Math.max(s, 1e-6), Cl = S > 0 ? S/(2*S + 1) : 0; return [-k*Cd*s*v[0] - k*Cl*s*v[1], -G - k*Cd*s*v[1] + k*Cl*s*v[0]]; };
function flight(kind, sp, el, w, T, Cd = 0.47, h = 2e-4) { let x = 0, y = 0, v = [sp*Math.cos(el), sp*Math.sin(el)]; for (let t = 0; t < T - h/2; t += h) { const a = aer(kind, v, w, Cd), m = [v[0] + a[0]*h/2, v[1] + a[1]*h/2], b = aer(kind, m, w, Cd); x += m[0]*h; y += m[1]*h; v = [v[0] + b[0]*h, v[1] + b[1]*h]; } return [x, y]; }
if (on('ball')) {
  row('POLLEN mass', BALL.pollen.m, 0.055*0.45359, 0.01, 'kg', 'AndyMark 0.055 lb'); row('NECTAR mass', BALL.nectarRed.m, 0.091*0.45359, 0.01, 'kg', 'AndyMark 0.091 lb');
  const a = ballAccel('pollen', { x:7, y:0, z:0 }, null, {}), A = Math.PI*0.0355**2; row('drag coefficient', -a.x*2*0.0249/(1.2*A*49), [0.30, 0.45], 0.05, '', 'pickleball tests: 0.30, 0.33 (40 hole), 0.45 (26 hole)');
  const sim = await make([], {}), kill = () => { for (const b of [...sim.balls.list]) sim.balls.remove(b); };
  for (const [kind, sp, w] of [['pollen',6.5,0],['nectarRed',6.5,60]]) { kill(); const b = sim.balls.spawn(kind, { x:-1.5, y:0.4, z:1.55 }, { x:sp*Math.cos(1), y:sp*Math.sin(1), z:0 }, { fresh:true }); b.body.setAngvel({ x:0, y:0, z:w }, true); run(sim, 0.7); const [x, y] = flight(kind, sp, 1, w*(1 - 0.35*0.35), 0.7); row(`${kind} flight error after 0.7 s vs own integrator`, Math.hypot(b.pos.x + 1.5 - x, b.pos.y - 0.4 - y)*1000, [0, 15], 0, 'mm', 'independent midpoint integration, same Cd'); }
  for (const kind of ['pollen','nectarRed']) { kill(); const b = sim.balls.spawn(kind, { x:1, y:1 + BALL[kind].r, z:1 }, null, { fresh:true }); let low = false, top = 0; run(sim, 1.4, () => { const v = b.body.linvel().y; if (v > 0) low = true; if (low) { top = Math.max(top, b.pos.y - b.r); if (v < 0 && top > 0.02) return false; } }); row(`${kind} rebound from a 1 m drop on the tile`, top, [0.14, 0.27], 0.1, 'm', 'no POLLEN data: 0.4 on foam (Mona Shores drop) .. pickleball 0.64 less foam loss'); }
  for (const [kind, lo, hi] of [['pollen',3,4],['nectarRed',0.5,3]]) { kill(); const v0 = 0.6, b = sim.balls.spawn(kind, { x:-1.2, y:BALL[kind].r, z:1.2 }, { x:v0, y:0, z:0 }, { fresh:true }); b.body.setAngvel({ x:0, y:0, z:-v0/b.r }, true); run(sim, 0.3); const v1 = b.body.linvel().x; run(sim, 0.7); row(`${kind} rolling deceleration on tile`, (v1 - b.body.linvel().x)/0.7, [lo*IN, hi*IN], 0.2, 'm/s2', 'match film, Mona Shores FieldSim'); }
  kill(); const p = sim.balls.spawn('pollen', { x:-0.6, y:0.6, z:1.4 }, { x:3, y:0, z:0 }, { fresh:true }), q = sim.balls.spawn('nectarRed', { x:0, y:0.62, z:1.4 }, { x:-2, y:0, z:0 }, { fresh:true }); let m0, m1, k0; run(sim, 0.2, () => { const u = p.body.linvel(), v = q.body.linvel(), P = p.m*u.x + q.m*v.x, d = q.pos.x - p.pos.x; if (d > 0.09) { m0 = P; k0 = u.x - v.x; } m1 = P; }); row('ball-ball momentum change', Math.abs(m1 - m0)/(p.m*3 + q.m*2)*100, [0, 1.5], 0, '%', 'conservation (drag included)');
}

// --- HIVE: own statics. Balls against the back skin at 30 deg: lever = z cos30 - y sin30, 7 POLLEN fit in the back row (0.512/0.071), the 8th lies in front.
const lever = (r, zb, yf) => (zb + r)*Math.cos(Math.PI/6) - (yf + r)*0.5;
async function hiveSim() { const sim = await make([], {}); return [sim, sim.field.hives.red]; }
async function load(sim, h, kinds, gentle = true, gap = 0.35) { // put balls into the up CELL near the back skin, one after the other
  const C = h.H.cell, bs = []; for (const [i, k] of kinds.entries()) { const r = BALL[k].r, x = ((i*0.37) % 1 - 0.5)*2*(C.xHalf - r - 0.01), p = h.toWorld({ x, y:C.yFloor + r + 0.02, z:h.upSide*(C.zBack + r + (gentle ? 0.05 : 0.12)) }); bs.push(sim.balls.spawn(k, p, gentle ? null : { x:0, y:-0.8, z:-h.upSide*1.2 }, { fresh:true })); run(sim, gap); if (h.tips) break; } return bs; }
if (on('hive')) {
  { const [sim, h] = await hiveSim(), H0 = h.H; row('HIVE mass', H0.mass, 2.46, 0.05, 'kg', 'own mesh integration of the official STEP x densities'); row('HIVE inertia about the pivot', H0.ixxPivot, 0.381, 0.05, 'kg m2', 'same');
    const L = (r) => lever(r, H0.cell.zBack, H0.cell.yFloor), p = BALL.pollen, n = BALL.nectarRed, hold = Math.max(7*p.m*L(p.r), (3*n.m*L(n.r) + 2*p.m*L(p.r))), tip = Math.min(3*n.m*L(n.r) + 3*p.m*L(p.r), 7*p.m*L(p.r) + p.m*(L(p.r) + 0.05)); row('tip threshold moment', h.balance, [hold, tip], 0, 'kg m', 'own statics of the official calibration rows'); }
  const P = 'pollen', N = 'nectarRed'; let good = 0; const res = [];
  for (const [l, g, exp] of [[[N,N,N,P,P],0,0],[[N,N,N,P,P,P],1,1],[[N,N,N,P,P,P],0,1],[Array(7).fill(P),0,0],[Array(8).fill(P),1,1],[Array(8).fill(P),0,1]]) { const [sim, h] = await hiveSim(); await load(sim, h, l.slice(0, -1), true); const early = h.tips; await load(sim, h, l.slice(-1), !!g); run(sim, 7); const t = h.tips - early > 0 ? 1 : 0; if (t === exp && !early) good++; res.push(`${l.filter(k => k === N).length}N+${l.filter(k => k === P).length}P ${g ? 'placed' : 'tossed'}:${t ? 'tip' : 'hold'}`); }
  row('official calibration rows passed (of 6)', good, 6, 0, '', res.join(' '));
  // films: last ball LEAVES the robot -> CELL settled. Same thing here: Mona Shores robot fires 4 POLLEN from 42 in into a CELL that already holds `l`.
  for (const [name, l, ref] of [['3 NECTAR + 4 POLLEN',[N,N,N],[3.4,6.5]],['8 POLLEN',Array(4).fill(P),[3.4,6.5]],['3 NECTAR + 6 POLLEN',[N,N,N,P,P],[2.2,2.5]],['10 POLLEN',Array(6).fill(P),[2.2,2.5]]]) { const lag = [], swing = [], S = Array.from({ length:out ? 3 : 14 }, (_, i) => i + 1); for (const seed of S) { // 14 seeds: with 3 or 7 the verdict depended on the seeds; the dt section compares runs seed by seed and needs only 3
    const sim = await make([by('mona-shores')], { seed, starts:[{ x:1.2, z:1.4, yaw:0 }] }), r = sim.robots[0], h = sim.field.hives.red; await load(sim, h, l, true, 0.2); run(sim, 0.8); const c = h.opening().center, side = h.upSide; r.reset({ x:c.x, z:c.z + side*1.08, yaw:side*Math.PI/2 });
    r.preload([0,1,2,3].map(() => sim.balls.spawn(P, { x:0, y:3, z:0 }, null, { fresh:true }))); Object.assign(r.cmd, { autoAim:true, shoot:true }); let last = 0, tm = 0, ts = 0; sim.drainEvents(); run(sim, 12, () => { for (const e of sim.drainEvents()) if (e.type === 'shot') last = sim.time; if (!tm && Math.abs(h.angle) < h.stop - 5/57.3) tm = sim.time; if (h.stableSide !== side) { ts = sim.time; return false; } }); if (ts) { lag.push(ts - last); swing.push(ts - tm); } }
    row(`TIP lag, ${name} (${lag.length}/${S.length} tipped)`, lag.length ? median(lag) : 99, ref, 0.05, 's', 'films + logs of two events, Mona Shores timing-terms.md'); if (lag.length) row(`  fast part of the swing, ${name}`, median(swing), [1.1, 2.0], 0.15, 's', 'same films'); }
}

if (on('shoot')) {
  const { solveFrom } = await import('../src/sim/aim.js'); const s = by('mona-shores'), sim = await make([s], { starts:[{ x:1.2, z:1.4, yaw:0 }] }), r = sim.robots[0], op = sim.field.hives.red.opening(), sh = r.shooter, c = op.center, tick = 28*2.625/60;
  // team table: turret-axis range (in) -> scoring wheel speed, motor ticks/s
  for (const [d, t] of [[42.4,1520],[45.7,1560],[53.9,1600],[58.8,1635]]) { const q = solveFrom([c.x, 0.394, c.z + Math.sign(op.normal.z)*d*IN], [0,0,0], sh, op, 'pollen'); row(`Mona Shores wheel speed at ${d} in`, q.rpm*tick, t, 0.04, 'tick/s', `measured scoring speed (${q.ok ? 'ok' : q.reason})`); }
  const w = 1600/tick*Math.PI/30, v = sh.speedAt(1600/tick), dip = sh.drop(w, 0.0249, v)*30/Math.PI*tick; row('Mona Shores speed dip per POLLEN', dip, [60, 100], 0, 'tick/s', 'measured, Fruitport/Belding logs');
  // recovery: hold target, take one dip, time back within 1 %
  sh.shaft.w = w; const aim = { turret:0, hood:sh.hood, rpm:1600/tick }; let t = 0; run({ step(){ sh.step(DT, aim, true, 12.3, true); } }, 1.5); sh.shaft.w -= sh.drop(sh.shaft.w, 0.0249, v); sh.settle = 0; sh.ready = false; while (!sh.ready && t < 2) { sh.step(DT, aim, true, 12.3, true); t += DT; } row('Mona Shores back at speed after a shot', t, [0.15, 0.30], 0.05, 's', 'measured median 0.22 s with tuned PIDF (0.7 s with hub defaults)');
  sh.shaft.w = 0; sh.meas = 0; t = 0; while (sh.liveRPM < 1540/tick && t < 4) { sh.step(DT, aim, true, 12.3, true); t += DT; } row('Mona Shores spin-up to 1540 tick/s', t, [0.26, 0.8], 0.1, 's', 'measured: 1000 at 0.15 s, band by 0.26 s; 0.4..1.4 s at PLAY');
  const g = by('gobilda-6wd'), s2 = await make([g], {}), e = s2.robots[0].shooter, D = [0.9, 1.1, 1.3].map(d => solveFrom([c.x, g.shooter.exit[1], c.z + Math.sign(op.normal.z)*d], [0,0,0], e, op, 'pollen').rpm); row('StarterBot wheel speed at 0.9..1.3 m', median(D), 2678, 0.08, 'rpm', 'goBILDA example code 1250 tick/s');
}

if (on('num')) {
  // two robots collide in free space (no gravity, no floor): linear and angular momentum, kinetic energy
  const a = by('gobilda-mecanum'), b = by('gobilda-6wd'), sim = await make([a, b], { starts:[{ x:-0.6, z:1.3, yaw:0 }, { x:0.1, z:1.38, yaw:0.5 }] }); sim.world.gravity = { x:0, y:0, z:0 }; for (const r of sim.robots) { const t = r.body.translation(); r.body.setTranslation({ x:t.x, y:1.8, z:t.z }, true); } sim.robots[0].body.setLinvel({ x:1.6, y:0, z:0 }, true); for (const r of sim.robots) { r.enabled = false; r.body.setAngularDamping(0); }
  const st = () => { let P = [0,0,0], L = [0,0,0], K = 0; for (const r of sim.robots) { r.read(); const m = r.mass, v = r.v, c = r.comW, w = r.w, iw = (() => { const R = r.R, l = [0,1,2].map(i => (R[i]*w[0] + R[3+i]*w[1] + R[6+i]*w[2])/r.invI[i]); return [0,1,2].map(i => R[i*3]*l[0] + R[i*3+1]*l[1] + R[i*3+2]*l[2]); })(); for (let i = 0; i < 3; i++) { P[i] += m*v[i]; K += 0.5*m*v[i]**2 + 0.5*w[i]*iw[i]; L[i] += iw[i]; } L[0] += m*(c[1]*v[2] - c[2]*v[1]); L[1] += m*(c[2]*v[0] - c[0]*v[2]); L[2] += m*(c[0]*v[1] - c[1]*v[0]); } return { P, L, K }; };
  const s0 = st(); run(sim, 0.6); const s1 = st(), d = (x, y) => Math.hypot(...x.map((q, i) => q - y[i])); row('robot-robot collision: momentum error', d(s0.P, s1.P)/Math.hypot(...s0.P)*100, [0, 0.5], 0, '%', 'conservation'); row('robot-robot collision: angular momentum error', d(s0.L, s1.L)/Math.hypot(...s0.L)*100, [0, 1.5], 0, '%', 'conservation'); row('robot-robot collision: energy after / before', s1.K/s0.K, [0.3, 1.0], 0, '', 'must not grow'); row('robot-robot collision: did they touch', s0.P[0] - sim.robots[0].mass*sim.robots[0].v[0] > 0.5 ? 1 : 0, 1, 0);
  const sig = async () => { const q = by('mona-shores'), sim = await make([q, by('gobilda-6wd')], { seed:7, clear:false, starts:[{ x:-0.4, z:1.3, yaw:Math.PI/2 }, { x:1.0, z:1.2, yaw:2.5 }] }), r = sim.robots[0]; r.preload([0,1,2,3].map(() => sim.balls.spawn('pollen', { x:0, y:3, z:0 }, null, { fresh:true }))); Object.assign(r.cmd, { autoAim:true, shoot:true, strafe:0.2 }); Object.assign(sim.robots[1].cmd, { fwd:0.8, turn:0.3, intake:1 }); run(sim, 4); let s = ''; for (const o of [...sim.robots, ...sim.balls.list]) s += `${o.pos.x},${o.pos.y},${o.pos.z};`; return s; };
  row('determinism: identical repeat run', await sig() === await sig() ? 1 : 0, 1, 0, '', '4 s, 2 robots, shots, HIVE');
}

if (on('dt') && HZ === 240) { // time-step convergence: the same rows at 240 / 480 / 960 Hz
  const all = {}; for (const hz of [240, 480, 960]) { const p = spawnSync(process.execPath, ['--import', './test/loader.mjs', fileURLToPath(import.meta.url), 'drive', 'ball', 'hive'], { env:{ ...process.env, AUDIT_HZ:String(hz), AUDIT_JSON:'1' }, encoding:'utf8', maxBuffer:1e8 }); try { for (const q of JSON.parse(p.stdout.trim().split('\n').at(-1))) (all[q.name] ||= {})[hz] = q.sim; } catch { console.log('dt run failed', hz, p.stderr.slice(-600)); } }
  for (const [n, v] of Object.entries(all)) if (v[960] !== undefined && !/mass|inertia|threshold|coefficient|flight|momentum/.test(n)) row(`240 vs 960 Hz: ${n}`, v[240], v[960] || 1e-9, 0.1, '', `480 Hz ${(+v[480]).toPrecision(4)}`);
}
if (out) console.log(JSON.stringify(rows)); else { const bad = rows.filter(q => !q.ok); console.log(`\n${rows.length - bad.length} of ${rows.length} within tolerance`); process.exitCode = bad.length ? 1 : 0; }
