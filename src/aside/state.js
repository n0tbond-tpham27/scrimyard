// What one moment of a match looks like as plain numbers: written from the real simulation, read into the mirror on the page. Every number arrives exactly as it was (64 bits).
// Writing and reading stand side by side and must name the same things in the same order: test/aside.test.mjs compares everything the page looks at.
export const PHASES = ['pre', 'auto', 'transition', 'teleop', 'settle', 'post', 'practice'], KINDS = ['pollen', 'nectarRed', 'nectarBlue'], STATES = ['free', 'held', 'staged', 'out'];
export const REASONS = ['', 'ok', 'wrong-side', 'angle', 'too-far', 'too-close', 'blocked', 'moving', 'margin', 'low', 'high', 'tipping', 'no-hive'], SIDES = ['red', 'blue'];
const BALL = 13, HEAD = 8, HIVE = 5, none = v => v == null ? -1 : v, one = v => v < 0 ? null : v;
const STOPS = ['', 'flower', 'wall', 'robot'];
const bits = (...l) => { let n = 0; for (let i = 0; i < l.length; i++) if (l[i]) n += 2 ** i; return n; };
/** Names of the moving parts of a robot, in a fixed order. */
export const partsOf = spec => [...new Set((spec.nodes || []).map(n => n.node))];
const wheelsOf = spec => spec.drive.wheels.length;
/** How many numbers one moment takes. */
export const sizeOf = (sim, parts) => HEAD + 2 * HIVE + sim.robots.reduce((n, r, i) => n + 64 + wheelsOf(r.spec) * 5 + parts[i].length + 2 * r.held.length, 0) + 1 + sim.balls.list.length * BALL;

export function write(sim, F, o, parts) {
  const m = sim.match, H = sim.field.hives; F[o++] = sim.steps; F[o++] = sim.time; F[o++] = PHASES.indexOf(m.phase); F[o++] = m.clock; F[o++] = m.elapsed; o += 3;
  for (const a of SIDES) { const h = H[a]; F[o++] = h.angle; F[o++] = h.omega; F[o++] = h.upSide; F[o++] = h.stableSide; F[o++] = h.state === 'tipping' ? 1 : 0; }
  for (let i = 0; i < sim.robots.length; i++) {
    const r = sim.robots[i], p = r.pos, q = r.quat, v = r.vel, w = r.angvel, T = r.telemetry, A = T.aim, S = A.solution, c = r.cmd, R = r.R, s = r.shooter, s2 = r.shooter2;
    F[o++] = p.x; F[o++] = p.y; F[o++] = p.z; F[o++] = q.x; F[o++] = q.y; F[o++] = q.z; F[o++] = q.w; F[o++] = v.x; F[o++] = v.y; F[o++] = v.z; F[o++] = w.x; F[o++] = w.y; F[o++] = w.z; F[o++] = r.yaw;
    for (let k = 0; k < 9; k++) F[o++] = R[k]; for (let k = 0; k < 3; k++) { F[o++] = r.v[k]; F[o++] = r.comW[k]; }
    F[o++] = c.fwd; F[o++] = c.strafe; F[o++] = c.turn; F[o++] = c.intake; F[o++] = c.turret; F[o++] = c.hood; F[o++] = c.rpmTrim ?? 0;
    F[o++] = bits(r.enabled, c.shoot, c.spin, c.autoAim, c.flower, c.pilot, T.ready, T.jam, T.over, T.brownout, A.locked, A.inRange, S, S?.ok, r.ready);
    F[o++] = T.battery; F[o++] = T.current; F[o++] = T.speed; F[o++] = T.flywheelRPM; F[o++] = T.targetRPM; F[o++] = T.hoodDeg; F[o++] = T.turretDeg; F[o++] = A.yawError;
    F[o++] = S ? Math.max(0, REASONS.indexOf(S.reason)) : 0; F[o++] = S ? S.yaw : 0; F[o++] = S ? S.hood : 0; F[o++] = S ? S.rpm : 0; F[o++] = S ? S.dist : 0; F[o++] = S ? S.margin : 0;
    F[o++] = r.trimAz; F[o++] = r.trimEl; F[o++] = r.chassisErr; F[o++] = r.path.inMouth; F[o++] = r.flowerArm || 0; F[o++] = STOPS.indexOf(r.loaderStop || '');
    F[o++] = s.turret; F[o++] = s.hood; F[o++] = s.shaft ? s.shaft.w : 0; F[o++] = s2 ? s2.turret : 0; F[o++] = s2 ? s2.hood : 0; F[o++] = s2?.shaft ? s2.shaft.w : 0;
    for (const x of T.wheels) { F[o++] = x.angle; F[o++] = x.omega; F[o++] = x.slip; F[o++] = x.load; F[o++] = x.steer; } for (const k of parts[i]) F[o++] = T.mech[k] ?? 0;
    const L = r.path.lane, held = r.held; F[o++] = held.length; for (const b of held) { F[o++] = b.id; F[o++] = r.carry?.it.ball === b ? 2 : L && L.items.some(x => x.ball === b) ? 1 : 0; }
  }
  const B = sim.balls.list; F[o++] = B.length;
  for (const b of B) { const p = b.pos, q = b.quat; F[o++] = b.id; F[o++] = KINDS.indexOf(b.kind); F[o++] = STATES.indexOf(b.state) + (b.body?.isEnabled() ? 4 : 0); F[o++] = none(b.holder); F[o++] = p.x; F[o++] = p.y; F[o++] = p.z; F[o++] = q.x; F[o++] = q.y; F[o++] = q.z; F[o++] = q.w; F[o++] = none(b.launchedBy) + 1 + (none(b.lastTouched) + 1) * 16; F[o++] = b.launchTime; }
  return o;
}

/** The other way round. sim is a mirror (mirror.js), which hands out its balls by number. */
export function read(sim, F, o, parts) {
  const m = sim.match, H = sim.field.hives; sim.steps = F[o++]; sim.time = F[o++]; m.phase = PHASES[F[o++]]; m.clock = F[o++]; m.elapsed = F[o++]; o += 3;
  for (const a of SIDES) { const h = H[a]; h.angle = F[o++]; h.omega = F[o++]; h.upSide = F[o++]; h.stableSide = F[o++]; h.state = F[o++] ? 'tipping' : 'stable'; }
  for (let i = 0; i < sim.robots.length; i++) {
    const r = sim.robots[i], p = r.pos, q = r.quat, v = r.vel, w = r.angvel, T = r.telemetry, A = T.aim, c = r.cmd, R = r.R, s = r.shooter, s2 = r.shooter2;
    r.p[0] = p.x = F[o++]; r.p[1] = p.y = F[o++]; r.p[2] = p.z = F[o++]; q.x = F[o++]; q.y = F[o++]; q.z = F[o++]; q.w = F[o++]; v.x = F[o++]; v.y = F[o++]; v.z = F[o++]; r.w[0] = w.x = F[o++]; r.w[1] = w.y = F[o++]; r.w[2] = w.z = F[o++]; r.yaw = F[o++];
    for (let k = 0; k < 9; k++) R[k] = F[o++]; for (let k = 0; k < 3; k++) { r.v[k] = F[o++]; r.comW[k] = F[o++]; }
    c.fwd = F[o++]; c.strafe = F[o++]; c.turn = F[o++]; c.intake = F[o++]; c.turret = F[o++]; c.hood = F[o++]; c.rpmTrim = F[o++];
    const f = F[o++]; r.enabled = !!(f & 1); c.shoot = !!(f & 2); c.spin = !!(f & 4); c.autoAim = !!(f & 8); c.flower = !!(f & 16); c.pilot = !!(f & 32); T.ready = !!(f & 64); T.jam = !!(f & 128); T.over = !!(f & 256); T.brownout = !!(f & 512); A.locked = !!(f & 1024); A.inRange = !!(f & 2048); r.ready = !!(f & 16384);
    T.battery = F[o++]; T.current = F[o++]; T.speed = F[o++]; T.flywheelRPM = F[o++]; T.targetRPM = F[o++]; T.hoodDeg = F[o++]; T.turretDeg = F[o++]; A.yawError = F[o++];
    if (f & 4096) { const S = r._sol ||= { path: [] }; S.ok = !!(f & 8192); S.reason = REASONS[F[o++]]; S.yaw = F[o++]; S.hood = F[o++]; S.rpm = F[o++]; S.dist = F[o++]; S.margin = F[o++]; A.solution = r.solution = S; } else { A.solution = r.solution = null; o += 6; }
    r.trimAz = F[o++]; r.trimEl = F[o++]; r.chassisErr = F[o++]; r.path.inMouth = F[o++]; r.flowerArm = F[o++]; r.loaderStop = STOPS[F[o++]] || '';
    s.turret = F[o++]; s.hood = F[o++]; if (s.shaft) s.shaft.w = F[o]; o++; if (s2) { s2.turret = F[o]; s2.hood = F[o + 1]; if (s2.shaft) s2.shaft.w = F[o + 2]; } o += 3;
    for (const x of T.wheels) { x.angle = F[o++]; x.omega = F[o++]; x.slip = F[o++]; x.load = F[o++]; x.steer = F[o++]; } for (const k of parts[i]) T.mech[k] = F[o++];
    r._at = o; o += 1 + 2 * F[o]; // the balls on board: below, when all balls are there
  }
  const n = F[o++], L = sim.balls.list; for (let i = 0; i < n; i++) {
    const id = F[o++], kind = F[o++], st = F[o++], b = sim.ball(id, KINDS[kind]), p = b.pos, q = b.quat; b.on = st >= 4; b.state = STATES[st & 3]; b.holder = one(F[o++]); p.x = F[o++]; p.y = F[o++]; p.z = F[o++]; q.x = F[o++]; q.y = F[o++]; q.z = F[o++]; q.w = F[o++];
    const by = F[o++]; b.launchedBy = one((by & 15) - 1); b.lastTouched = one((by >> 4) - 1); b.launchTime = F[o++]; if (L[i] !== b) L[i] = b;
  }
  L.length = n;
  for (const r of sim.robots) { let k = r._at; const c = F[k++], P = r.path.items, Q = r.path.lane?.items; P.length = r.held.length = 0; if (Q) Q.length = 0; r.carry = null; for (let j = 0; j < c; j++) { const b = sim.ball(F[k++]), at = F[k++], it = { ball: b, s: 0 }; r.held.push(b); if (at === 2) r.carry = { it }; else (at === 1 && Q ? Q : P).push(it); } }
  return o;
}

// ---- places only: what the picture is drawn from ----
/** One moment for drawing: 7 numbers a robot, the two HIVES, then for each ball its state and place, found by its number. */
export class Places {
  constructor(robots) { this.step = -1; this.r = new Float64Array(robots * 7); this.h = [0, 0]; this.b = new Float64Array(64 * 4).fill(-1); }
  take(sim) {
    this.step = sim.steps; const { r } = this; let o = 0; for (const x of sim.robots) { const p = x.pos, q = x.quat; r[o++] = p.x; r[o++] = p.y; r[o++] = p.z; r[o++] = q.x; r[o++] = q.y; r[o++] = q.z; r[o++] = q.w; } this.h[0] = sim.field.hives.red.angle; this.h[1] = sim.field.hives.blue.angle;
    let B = this.b; B.fill(-1); for (const b of sim.balls.list) { const k = b.id * 4; if (k >= B.length) { const n = new Float64Array(k * 2).fill(-1); n.set(B); B = this.b = n; } B[k] = STATES.indexOf(b.state); B[k + 1] = b.pos.x; B[k + 2] = b.pos.y; B[k + 3] = b.pos.z; } return this;
  }
}
