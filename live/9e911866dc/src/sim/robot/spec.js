// RobotSpec validation. Returns {errors:[], warnings:[]}; errors = the physics cannot work as written, warnings = looks off.
import { BALL, MOTORS } from '../../shared/constants.js';
export function validateSpec(s) {
  const E = [], W = [], num = (v, n) => { if (!Number.isFinite(v)) E.push(`${n} is not a number`); }, v3 = (v, n) => { if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) E.push(`${n} is not [x,y,z]`); return Array.isArray(v); };
  if (!s || typeof s !== 'object') return { errors:['no spec'], warnings:[] };
  for (const k of ['id','name','category','mass','com','inertia','dims','colliders','drive','intake','path','shooter']) if (s[k] === undefined) E.push(`missing ${k}`);
  if (E.length) return { errors:E, warnings:W };
  num(s.mass, 'mass'); v3(s.com, 'com'); v3(s.inertia, 'inertia');
  if (s.mass < 4 || s.mass > 19.05) W.push(`mass ${s.mass} kg outside 4..19 kg`);
  const { l, w, h } = s.dims; if (Math.max(l, w) > 0.4573 || h > 0.7366) W.push(`dims ${[l,w,h].map(x=>x?.toFixed(3))} exceed 18x18 in start / 29 in tall`);
  if (l > 1 || w > 1) E.push('dims look like millimetres');
  const box = [l*l+h*h, w*w+h*h, l*l+w*w]; // reference: solid box about its centre: Ixx ~ m/12 (w2+h2), Iyy ~ m/12 (l2+w2), Izz ~ m/12 (l2+h2)
  const ref = [box[1], box[2], box[0]].map(x => s.mass*x/12); s.inertia.forEach((I, i) => { if (!(I > 0)) E.push(`inertia[${i}] <= 0`); else if (I < ref[i]*0.35 || I > ref[i]*2.5) W.push(`inertia[${i}] ${I.toFixed(3)} vs solid-box ${ref[i].toFixed(3)}`); });
  if (s.inertia[0] + s.inertia[2] < s.inertia[1]*0.98 || s.inertia[1]+s.inertia[2] < s.inertia[0]*0.98 || s.inertia[0]+s.inertia[1] < s.inertia[2]*0.98) W.push('inertia breaks the triangle inequality');
  // drive
  const ws = s.drive.wheels || [], P = s.path.points || []; if (ws.length < 4) E.push('fewer than 4 wheels');
  for (const [i, x] of ws.entries()) {
    v3(x.pos, `wheel ${i} pos`); if (!(x.r > 0.02 && x.r < 0.08)) W.push(`wheel ${i} radius ${x.r}`);
    const g = x.pos[1] - x.r; if (Math.abs(g) > 0.006) W.push(`wheel ${i} (${x.node}) bottom at y=${(g*1000).toFixed(1)} mm`);
    if (x.side && (x.side === 'L') !== (x.pos[2] < 0)) E.push(`wheel ${i} side ${x.side} but z=${x.pos[2]}`);
    if (!s.drive.motors?.[x.motor]) E.push(`wheel ${i} motor index ${x.motor} missing`);
  }
  if (!['mecanum','tank','swerve'].includes(s.drive.type)) E.push(`drive.type ${s.drive.type}`);
  for (const m of s.drive.motors || []) if (!MOTORS[m.model]) E.push(`unknown drive motor ${m.model}`);
  for (const k of ['intake','path']) if (!MOTORS[s[k].motor]) E.push(`unknown ${k} motor ${s[k].motor}`);
  const ground = ws.filter(x => Math.abs(x.pos[1]-x.r) < 0.0025), xs = ground.map(x => x.pos[0]), zs = ground.map(x => x.pos[2]);
  if (ground.length && (s.com[2] < Math.min(...zs) || s.com[2] > Math.max(...zs) || ground.length >= 4 && (s.com[0] < Math.min(...xs) || s.com[0] > Math.max(...xs)))) W.push('COM outside the wheel base');
  if (s.com[1] < 0.03 || s.com[1] > 0.3) W.push(`COM height ${s.com[1]}`);
  const m0 = MOTORS[s.drive.motors?.[0]?.model]; if (m0 && ws[0]) { const v = m0.freeRPM/60*2*Math.PI*ws[0].r/(s.drive.gear || 1); if (v < 0.8 || v > 3.2) W.push(`free drive speed ${v.toFixed(2)} m/s`); }
  // intake + path
  const M = s.intake.mouth; if (!M) E.push('no intake.mouth'); else {
    const lo = M.c[1] - M.h[1]; if (lo > BALL.pollen.r) E.push(`mouth bottom y=${lo.toFixed(3)} is above a POLLEN centre on the floor`);
    if (Math.min(M.h[2], M.h[0]) < 0.02) W.push('mouth very thin');
    if (P[0]) { const d = [0,1,2].map(i => Math.abs(P[0][i]-M.c[i]) - M.h[i]); if (Math.max(...d) > 0.03) W.push(`path[0] is ${Math.max(...d).toFixed(3)} m outside the mouth box`); }
    const front = (s.intake.side === 'back' ? -1 : 1)*M.c[0] + M.h[0], cf = Math.max(...s.colliders.map(c => (s.intake.side === 'back' ? -1 : 1)*c.c[0] + c.h[0]));
    if (front < cf - 0.04) W.push(`mouth front ${front.toFixed(3)} is behind the chassis front ${cf.toFixed(3)}: wall balls hard to reach`);
    // a ball must be able to travel floor -> path[0] without crossing a collider
    if (P[0]) for (const kind of s.intake.accepts || []) { const r = kind === 'nectar' ? BALL.nectarRed.r : BALL.pollen.r, sx = s.intake.side === 'back' ? -1 : 1, x0 = sx*(Math.max(front, cf) + r); let hit = null;
      for (let t = 0; t <= 1.0001; t += 0.05) { const q = [x0 + (P[0][0]-x0)*t, Math.max(r, r + (P[0][1]-r)*t), P[0][2]]; s.colliders.forEach((c, i) => { if (c.rotY) return; const g = [0,1,2].map(k => Math.max(0, Math.abs(q[k]-c.c[k]) - c.h[k])); const d = r - Math.hypot(...g); if (d > 0.004 && (!hit || d > hit.d)) hit = { i, d, t }; }); }
      if (hit) W.push(`${kind} on its way into the intake overlaps collider ${hit.i} by ${(hit.d*1000).toFixed(0)} mm`); }
  }
  if (P.length < 2) E.push('path needs 2+ points'); else { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(...[0,1,2].map(k => P[i][k]-P[i-1][k])); const need = (s.path.capacity-1)*2*BALL.pollen.r + BALL.pollen.r; if (L < need*0.8) W.push(`path ${L.toFixed(3)} m long, ${s.path.capacity} POLLEN in line need ${need.toFixed(3)} m (treated as staggered)`); }
  if (s.path.capacity > 4) W.push(`capacity ${s.path.capacity} > 4 (R/G limit)`);
  for (const [i, z] of (s.path.zones || []).entries()) { if (!(z.s1 > z.s0)) E.push(`path.zones[${i}] s0/s1`); if (z.driven !== false && z.motor && !MOTORS[z.motor]) E.push(`path.zones[${i}] motor ${z.motor}`); }
  if (s.path.zones?.length && !s.path.zones.some(z => z.driven !== false && z.grip !== 'none')) E.push('path.zones: nothing is driven');
  for (const w of s.path.width || []) if (w.w < 2*BALL.pollen.r - 0.004) W.push(`channel ${(w.w*1000).toFixed(0)} mm wide at s=${w.s}: narrower than a POLLEN`);
  // shooter
  const S = s.shooter; v3(S.exit, 'shooter.exit'); if (!S.elevDeg) E.push('no shooter.elevDeg'); else if (S.elevDeg.min > S.elevDeg.max || S.elevDeg.default < S.elevDeg.min - 1e-6 || S.elevDeg.default > S.elevDeg.max + 1e-6) E.push('elevDeg min/default/max out of order');
  if (S.type === 'flywheel') { if (!MOTORS[S.motor]) E.push(`unknown shooter motor ${S.motor}`); else { const f = MOTORS[S.motor].freeRPM/(S.gear || 1); if (S.maxRPM > f*1.02) W.push(`maxRPM ${S.maxRPM} above motor free speed / gear = ${f.toFixed(0)}`); }
    if (!(S.wheelR > 0.015 && S.wheelR < 0.08)) W.push(`wheelR ${S.wheelR}`); if (!(S.inertia > 2e-5 && S.inertia < 0.01)) W.push(`flywheel inertia ${S.inertia}`); }
  else if (S.type === 'catapult') { if (!S.catapult) E.push('catapult block missing'); else if (S.catapult.speed < 2 || S.catapult.speed > 12) W.push(`catapult speed ${S.catapult.speed}`); }
  if (P.length) { const d = Math.hypot(...[0,1,2].map(k => P.at(-1)[k]-S.exit[k])); if (d > 0.18) W.push(`path end is ${d.toFixed(2)} m from the exit`); }
  if (S.turret && !(S.turret.min < S.turret.max && S.turret.rateDps > 0)) E.push('turret limits');
  for (const n of s.nodes || []) if (!/^(wheel:\d+|steer:\d+|intake|path|flywheel|turret|hood|flower|catapult|nectar|elevator|zone:\d+)$/.test(n.source)) W.push(`node ${n.node}: unknown source ${n.source}`);
  return { errors:E, warnings:W };
}
