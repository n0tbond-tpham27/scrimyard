// The AUTO routine "4 TIPS": a fixed order of trips for one robot, found by trying orders and places in the simulation (docs/GAME.md). What it does at each stop reacts to what is really there.
// All places are written for Red (x < 0); Blue is the same turned by 180 degrees. When the plan cannot be finished any more, or is done, it goes on as "Max tips".
import { MATCH } from '../shared/constants.js';
import { FlowerVisit, maxTips, landed, warm, free, leg, floor } from './maxtips.js';
import { TIP_MASS, launcherFor, upperOpening } from './pilot.js';
import { solveFrom } from '../sim/aim.js';
import { clamp, dist2, isNectar, toLocal, wrap } from './geom.js';
import { PLANS } from './fourplans.js';

const LAST = MATCH.AUTO - 0.3, ONE = 0.125;             // ONE: share of a TIP that a POLLEN brings
const trace = (p, what) => { p.trail?.push([p.t, what, p.held, p.robot.pos.x, p.robot.pos.z, p.robot.yaw, landed(p)]); };
/** Stage k works for the k-th TIP. The TIP before that one is still going on: */
const early = p => p.hive.tips < p.stage - 1 || p.hive.tips === p.stage - 1 && p.hive.state === 'tipping' && p.hive._counted;
const live = p => p.hive.tips === p.stage - 1 && p.hive.state !== 'tipping';
/** Enough is in the CELL, balls in the air counted, or it moves already */
const done = p => p.hive.tips >= p.stage || p.hive.tips === p.stage - 1 && !p.hive._counted && (p.hive.state === 'tipping' || soon(p) >= p.fill && p.fullFor < 1.3);
/** Weight in the CELL with the balls that are in the air, as a share of a TIP. By weight, because a ball that has not come to rest yet has another lever */
function soon(p) { const h = p.hive, t = p.sim.time; let m = 0; for (const b of p.sim.balls.list) if (b.state === 'free' && (h.inCell(b.pos) || b.launchedBy === p.robot.index && b.pos.y > 0.3 && t - b.launchTime < 1.3)) m += b.m; return m / TIP_MASS; }
const upNow = p => p.hive.H.start[p.hive.alliance] * (p.stage % 2 ? 1 : -1);
/** Launch from right here if the shot is good. While the HIVE tips the turret already follows the CELL that comes up. */
function fire(p) {
  if (!p.held) return false; const c = p.cmd; c.spin = true;
  if (!live(p)) { if (early(p) && p.hive.upSide === upNow(p) && Math.abs(p.hive.angle) > 0.3) c.autoAim = true; return false; }
  const on = p.snap(upNow(p)); if (on && p.fill > 1 && !c.shoot && soon(p) < p.fill) { const a = p.robot.telemetry.aim, q = a.solution; c.shoot = !!q?.ok && q.margin > p.K.flyM && p.speedNow < p.K.flyV && Math.abs(a.yawError) < Math.max(p.aimTol, q.yawTol); } return on;       // a fuller CELL tips sooner
}
/** Wheel speed for a shot from there into the CELL of this stage once it is up */
function rpmAt(p, x, z) {
  const o = p.ups[upNow(p)], sh = launcherFor(p.robot, 'pollen'), e = sh.s.exit, y = p.robot.yaw, s = solveFrom([x + e[0] * Math.cos(y), e[1], z - e[0] * Math.sin(y)], [0, 0, 0], sh, o, 'pollen'); return s.ok ? s.rpm : 0;
}
/** On the way to a launch the wheel is brought to the speed that it needs there, a little below: it speeds up quickly but cannot brake */
function wheel(p, rpm) { p.cmd.rpmTrim = 0; const r = p.robot, base = r.baseRPM; if (!rpm || !base || p.cmd.autoAim && live(p)) return; p.cmd.spin = true; p.cmd.rpmTrim = clamp((rpm * p.under / base - 1) / 0.2, -0.99, 0.99); if (r.telemetry.flywheelRPM > rpm * p.under * 1.01) p.cmd.spin = false; }
const DO = {
  /** ['shoot', x, z, yaw | null, exit]: to a place, launching as soon as it works, until nothing is left */
  *shoot(p, x, z, yaw = null, exit = 0.3, ...via) {
    let slow = 0; const rpm = rpmAt(p, p.M * x, p.M * z);
    for (const [a, b] of via) while (p.held && p.t < LAST && !done(p) && dist2(p.robot.pos.x, p.robot.pos.z, p.M * a, p.M * b) > 0.2) { p.drive(p.M * a, p.M * b, yaw === null ? null : p.Y(yaw), { through: true, direct: true }); p.intake(1); fire(p); wheel(p, rpm); yield; }
    while (p.held && p.t < LAST && !done(p)) {
      const there = p.drive(p.M * x, p.M * z, yaw === null ? null : p.Y(yaw), { tol: 0.08, yawTol: 0.3, exit }); p.intake(1); fire(p); wheel(p, rpm);
      if (live(p) && (there || p.speedNow < 0.15) && !p.cmd.shoot && (slow += p.dt) > 0.5) return yield* launch(p);
      yield;
    }
  },
  /** ['flower', id, most s]: empty it, and launch meanwhile if that works from there */
  *flower(p, id, most = 6) {
    const f = p.sim.field.flowers.find(f => f.id === p.F(id)), end = p.t + most; if (p.partnerFlowers().includes(f.id)) return;
    while (p.t < end && !(done(p) && p.held)) {
      const v = new FlowerVisit(p, f); while (p.t < end && v.tick()) { fire(p); yield; } p.flowerId = null;
      if (v.why || !f.column().some(b => !isNectar(b))) return;
      let t = 0; while (p.held >= p.cap && live(p) && !done(p) && (t += p.dt) < 0.5) { p.cmd.flower = true; if (fire(p) && p.cmd.shoot) t = 0; yield; }
      if (p.held >= p.cap) return;
    }
  },
  /** ['run', [x, z, yaw, share of top speed, s to stay], ...]: through these poses with the intake on; ends early with 4 on board */
  *run(p, ...via) {
    const acc = p.acc; p.acc = p.accRun;
    for (const [i, [x, z, yaw, v = 1, stay = 0]] of via.entries()) {
      const last = i === via.length - 1; let still = 0, t = 0;
      while (p.held < p.cap && p.t < LAST) {
        p.intake(1); const at = p.drive(p.M * x, p.M * z, yaw === null ? null : p.Y(yaw), { tol: last ? 0.03 : 0.1, yawTol: 0.35, speed: v, direct: v < 1, exit: last ? 0 : 0.6 }); fire(p); t += p.dt;
        if (at || !last && dist2(p.robot.pos.x, p.robot.pos.z, p.M * x, p.M * z) < 0.12) { if (!last || (still += p.dt) > stay) break; } else if (last && p.speedNow < 0.06 && t > 0.5 && (still += p.dt) > Math.max(stay, 0.2)) break;
        p.stuck = 0; yield;
      }
    }
    p.acc = acc;
  },
  /** ['balls', n, side, most s]: from the TILES until n are on board: the first ball of the quickest chain that ends near the next launch. side: 1 audience half, -1 rear half, 0 all, as seen from Red */
  *balls(p, n, side = 0, most = 6) {
    const end = p.t + most, up = upNow(p), to = { x: p.M * -0.6, z: up * 1.2 }; let b = null, idle = 0;
    while (p.held < n && p.t < end && p.t < LAST && !done(p)) {
      if (!b) {
        const need = n - p.held, ok = q => !side || q.z * side * p.M > -0.1; let best = null;
        for (const c of floor(p)) if (c.n <= need && ok(c.b.pos) && ok(c.at)) { c.s = (c.t + leg(p, c.at, to) + 0.5) / c.n; if (!best || c.s < best.s) best = c; } b = best?.b;
        if (!b) { if ((idle += p.dt) > 0.8) return; p.drive(to.x, to.z, null, { tol: 0.15 }); p.intake(1); fire(p); yield; continue; } idle = 0;
      }
      const s = p.collect(b); fire(p); if (s) b = null; yield;
    }
    p.target = null;
  },
};
/** Launch what is on board from the nearest good place */
function* launch(p) { p.goal = 'Launch'; let t = 0; while (p.held && p.t < LAST && !done(p) && (t += p.dt) < 5) { if (early(p)) { p.drive(p.robot.pos.x, p.robot.pos.z, null, { direct: true, tol: 0.2 }); fire(p); } else if (p.shootAll({ up: upNow(p), claimed: p.partnerSpots() })) break; yield; } p.spot = null; }
/** Whatever the CELL still lacks, from the TILES */
function* rest(p) {
  while (!done(p) && p.t < LAST) {
    if (early(p) ? p.held >= p.cap : p.held && p.cellLoad() + p.ammo > 0.99 || p.held >= p.cap) yield* launch(p); else { const n = p.held; p.goal = 'Collect'; yield* DO.balls(p, early(p) ? p.cap : clamp(Math.ceil((0.99 - p.cellLoad()) / ONE), 1, p.cap), 0); if (p.held && p.held <= n) yield* launch(p); }
    if (p.t > p.giveUp && p.cellLoad() + p.ammo < 0.985) return; yield;
  }
}
/** The quickest order for the balls that are still needed: all ways to fetch the first load, each with the quickest second load after it. Seconds, from how long the robot really takes for such legs */
function trips(p, need, keep = null) {
  const { V = 1.35, STOP = 0.25, TURN = 0.15, WALL = 0.15, CORNER = 0.6, NECT = 0.5, KEEP = 0.8 } = p.trip;
  const { M } = p, r = p.robot, up = upNow(p), wall = b => { const x = p.half - Math.abs(b.x), z = p.half - Math.abs(b.z); return x < 0.15 && z < 0.4 || z < 0.15 && x < 0.4 ? CORNER : Math.min(x, z) < 0.12 ? WALL : 0; }, claimed = p.partnerTargets();
  const L = p.sim.balls.list.filter(b => p.usable(b) && !claimed.has(b)).map(b => { const v = b.body?.linvel(), h = p.half - 0.036, k = 0.5; return { b, x: clamp(b.pos.x + (v?.x || 0) * k, -h, h), z: clamp(b.pos.z + (v?.z || 0) * k, -h, h), c: 0 }; }).filter(b => b.x * p.side > (p.over ? 0.08 : 0.18));
  for (const b of L) { b.c = wall(b); for (const o of p.sim.balls.list) if (o.state === 'free' && isNectar(o) && o.pos.y < 0.1 && dist2(o.pos.x, o.pos.z, b.x, b.z) < 0.16) b.c += NECT; for (const o of p.sim.robots) if (o !== r && dist2(o.pos.x, o.pos.z, b.x, b.z) < 0.4) b.c += 1.5; }
  L.sort((a, b) => dist2(a.x, a.z, r.pos.x, r.pos.z) - dist2(b.x, b.z, r.pos.x, r.pos.z)); L.length = Math.min(L.length, 11);
  // from one half of the FIELD to the other the way leads around the HIVE frame, through the lane beside it
  const LANE = p.side * 1.0, far = (ax, az, bx, bz) => az * bz < 0 && Math.abs(az) + Math.abs(bz) > 0.5 && (ax * p.side < 0.95 || bx * p.side < 0.95) ? dist2(ax, az, LANE, 0.5 * Math.sign(az)) * (Math.abs(az) > 0.5 ? 1 : 0.5) + dist2(bx, bz, LANE, 0.5 * Math.sign(bz)) * (Math.abs(bz) > 0.5 ? 1 : 0.5) + 0.8 : dist2(ax, az, bx, bz);
  const go = (ax, az, h, b) => { const d = far(ax, az, b.x, b.z); return (d < 0.12 ? 0.1 : d / V + STOP + TURN * Math.abs(wrap(Math.atan2(-(b.z - az), b.x - ax) - h))) + b.c; };
  const spot = (x, z) => { const q = { x: M * clamp(M * x, -1.3, -0.5), z: up * clamp(z * up, 0.95, 1.35) }; q.t = far(x, z, q.x, q.z) / V; return q; };
  const wait = early(p) ? Math.max(0, 3.3 - p.tipFor - (p.hive.state === 'tipping' ? 0 : -1)) : 0, n1 = Math.min(need, p.cap) - p.held, n2 = Math.max(0, need - p.cap); let best = null;
  const second = (from, used) => { let { x, z } = from, h = from.h, t = 0, n = n2; const U = new Set(used); while (n--) { let b = null, c = 9; for (const q of L) if (!U.has(q)) { const k = go(x, z, h, q); if (k < c) { c = k; b = q; } } if (!b) return t + 4 * (n + 1); U.add(b); t += c; h = Math.atan2(-(b.z - z), b.x - x); x = b.x; z = b.z; } return t + spot(x, z).t; };
  const walk = (x, z, h, t, used) => {
    if (best && t >= best.t) return;
    if (used.length === n1 || used.length === L.length) { const q = spot(x, z); q.h = h; let T = Math.max(t + q.t, wait) + 0.4 + 4 * (n1 - used.length); if (n2) T += second(q, used); if (!best || T < best.t) best = { t: T, b: used[0]?.b }; return; }
    for (const b of L) if (!used.includes(b)) { const c = go(x, z, h, b) - (!used.length && b.b === keep ? KEEP : 0); walk(b.x, b.z, Math.atan2(-(b.z - z), b.x - x), t + c, [...used, b]); }
  };
  if (n1 > 0) walk(r.pos.x, r.pos.z, r.yaw, 0, []); return best;
}
/** In front of the whole roller, which is wider than the mouth */
function ahead(p, b) { const l = toLocal(p.robot, b.pos), x = l.x * p.front - p.mouthX; return x > -0.1 && x < 0.18 && Math.abs(l.z) < p.ext.halfW + 0.04; }
/** To the other half of the FIELD: through the lane beside the HIVE at full speed, nose or tail first (sideways is slower). False when it is not in the way */
function across(p, z, to = null) {
  const r = p.robot, s = Math.sign(r.pos.z), x = p.side * p.laneX; if (z * r.pos.z >= 0 || Math.abs(z) < 0.35 || p.sim.robots.some(o => o !== r && Math.abs(o.pos.x - x) < 0.5 && Math.abs(o.pos.z) < 0.9)) return false;
  const q = r.pos.x * p.side, out = Math.abs(r.pos.z) > 0.62 && q < p.laneX - 0.12, a = out ? 0.45 * s : -0.75 * s, yaw = to ?? (Math.abs(wrap(r.yaw - Math.PI / 2)) < Math.PI / 2 ? Math.PI / 2 : -Math.PI / 2);
  p.route = null; p.drive(x, a, yaw, { through: true, direct: true }); p.stuck = p.free = 0; p.intake(1); return true;
}
/** The last loads from the TILES: always the quickest plan for all that is still needed, thought through again after every ball */
DO.loads = function* (p, most = 99) {
  const end = p.t + most, acc = p.acc; let idle = 0, b = null, h = p.held, think = 0; p.acc = p.trip.ACC || acc; p.K = { ...p.K, ...p.trip.K };
  while (!done(p) && p.t < LAST && p.t < end) {
    p.over = p.lean && !p.sim.robots.some(o => o.alliance !== p.robot.alliance && Math.abs(o.pos.x) < 0.9 && dist2(o.pos.x, o.pos.z, p.robot.pos.x, p.robot.pos.z) < 1.3) ? p.lean : 0;
    const need = Math.max(1, Math.ceil((p.fill - (early(p) ? 0 : soon(p))) / 0.1254 - 0.02)), n = Math.min(p.cap, need);
    // the last moment to go and launch what is on board. Seven balls tip the HIVE about one time in three
    const x0 = p.M * p.robot.pos.x, z0 = p.robot.pos.z * upNow(p), way = dist2(x0, z0, clamp(x0, -1.3, -0.5), Math.max(z0, 0.85)) + (z0 < 0 && x0 > -0.75 ? 0.6 : 0), late = p.held && !early(p) && p.t + way / 1.5 + (way > 0.1 ? 0.45 : 0.15) > LAST;
    if (late && soon(p) + p.ammo < 0.85) return; if (p.t > 24 && !late && soon(p) + p.ammo < 0.85 && p.quit && p.t + p.quit * Math.max(1, need - 1 - p.held) + way / 1.5 > LAST) return;
    if (p.held >= n || late) { trace(p, '   launch'); p.goal = 'Launch'; b = null; const up = upNow(p); while (p.laneX && p.held && !done(p) && p.t < LAST && across(p, up)) { fire(p); yield; } yield* DO.shoot(p, clamp(p.M * p.robot.pos.x, -1.25, -0.55), p.M * up * clamp(p.robot.pos.z * up, 0.95, 1.35), null, 0.5); if (p.held && !done(p)) yield* launch(p); h = p.held; yield; continue; }
    p.goal = 'Collect'; if (p.held !== h) { h = p.held; b = null; }
    if (!b || (think -= p.dt) < 0) {
      const a = trips(p, need, b); think = p.trip.THINK || 0.3;
      if (a?.b && a.b !== b) { b = a.b; trace(p, `   to ${(p.M * b.pos.x).toFixed(2)},${(p.M * b.pos.z).toFixed(2)} need ${need} est ${(p.t + a.t).toFixed(1)}`); }
      if (!a?.b) { b = null; if (p.held && !early(p)) { yield* launch(p); h = p.held; yield; continue; } p.drive(p.M * -0.7, upNow(p) * 1.1, null, { tol: 0.15 }); p.intake(1); fire(p); if ((idle += p.dt) > 6) return; yield; continue; }
    }
    if (p.laneX && Math.abs(b.pos.z) > 0.45 && across(p, b.pos.z, b.pos.z > 0 ? -Math.PI / 2 : Math.PI / 2)) { fire(p); yield; continue; }
    const s = p.collect(b); fire(p); if (s) { trace(p, '   ' + s); b = null; }
    if (p.over && p.sim.balls.list.some(q => q.state === 'free' && q.pos.x * p.side < 0.03 && q.pos.y < 0.2 && ahead(p, q))) p.cmd.intake = 0; yield;       // a ball that lies on the other side stays there (G402)
  }
  p.target = null; p.over = 0; p.acc = acc;
};
export function* fourTips(p) {
  const plan = p.plan || PLANS[p.spec.id]; const S = plan?.start, far = S && dist2(S.x, S.z, -p.side * p.robot.pos.x, -p.side * p.robot.pos.z) > 1.2 && !p.plan;
  if (!plan || far || p.mates().length) return yield* maxTips(p);      // the plan needs the balls of the whole half, and a start near the GARDEN
  p.M = -p.side; p.Y = y => p.M > 0 ? y : wrap(y + Math.PI); p.F = id => p.M > 0 ? id : ({ F_red: 'F_blue', F_rear: 'F_audience' })[id]; p.fill = 0.985; p.giveUp = plan.giveUp || 27;
  p.speed = 1; p.exact = p.places = true; p.settle = Math.min(p.settle, 0.08); p.K = { ...p.K, push: 1, tol: 0.04, ...plan.K }; p.outV = 0.9; p.fullFor = p.tipFor = 0; p.pace = 0.14; p.outAt = -9; p.spot = null; p.slide = plan.slide || 2.5; p.acc = plan.acc || 0; p.accRun = plan.accRun || p.acc; p.under = plan.under || 0.985; p.trip = plan.trip || {}; p.lean = plan.lean ?? 0.14; p.quit = plan.quit ?? 0.7; p.laneX = plan.laneX ?? 1.08; p.over = 0; p.ups = {}; for (const u of [1, -1]) { const o = upperOpening(p.hive, u); p.ups[u] = { ...o, polygon: o.polygon.map(q => ({ ...q, z: u * Math.abs(q.z) })) }; }
  const run = steps(p, plan);
  for (;;) {
    p.fullFor = p.hive.state !== 'tipping' && landed(p) >= 0.985 ? p.fullFor + p.dt : 0; p.tipFor = p.hive.state === 'tipping' ? p.tipFor + p.dt : 0;
    p.cmd.rpmTrim = 0; if (run.next().done) break; warm(p); free(p); yield;
  }
  trace(p, 'max-tips'); p.spot = null; p.slide = p.acc = p.over = 0; p.cmd.rpmTrim = 0; yield* maxTips(p);
}
/** The CELL of the stage before did not get enough after all: a ball missed, or it is just short of tipping */
function short(p) {
  if (p.stage < 2 || p.hive.tips !== p.stage - 2 || p.hive.state === 'tipping') { p.calm = 0; return false; }
  const m = soon(p); p.calm = m < 0.985 ? p.calm + 10 * p.dt : p.sim.time - (p.lastOut || 0) > 1.6 && landed(p) < 1 ? p.calm + p.dt : 0; return p.calm > 1;
}
function* steps(p, plan) {
  for (const [i, stage] of plan.stages.entries()) {
    const begin = () => { p.stage = i + 1; p.fill = plan.fill?.[i] || 0.985; }; begin();
    for (let k = 0; k <= stage.length; k++) {
      const [what, ...a] = stage[k] || ['rest']; if (what === 'rest' && i === 3) break; if (done(p)) break; trace(p, `${p.stage} ${what} ${a[0] ?? ''}`); p.goal = { shoot: 'Launch', flower: 'Empty FLOWER', run: 'Collect', loads: 'Collect', balls: 'Collect', rest: 'Collect' }[what];
      const g = what === 'rest' ? rest(p) : DO[what](p, ...a); let n = p.held;
      while (!g.next().done) {
        if (p.held < n) p.lastOut = p.sim.time; n = p.held;
        if (short(p)) { p.flowerId = null; p.target = null; p.stage--; p.fill = soon(p) < 0.985 ? 0.985 : 1.1; trace(p, `${p.stage} again`); yield; yield* rest(p); begin(); p.calm = 0; k--; break; }
        yield;
      }
    }
    if (!done(p)) return;
  }
}
