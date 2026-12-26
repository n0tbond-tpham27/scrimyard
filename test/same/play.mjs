// The matches and practice runs of test/same.test.mjs, and the fingerprint that is taken of them. Runs in Node and in a page, with any copy of the simulation: env = {RAPIER, createSim, startPoseFor, forgetSpots, MATCH, fieldData, spec(id)}.
// One mark = everything that decides how a match goes on: bodies as the physics library has them, balls, robots with motors, ball path and launcher, AI drivers, referee, score, number of random draws, events.
const rngOf = a => () => { a |= 0; a = a + 0x9E3779B9 | 0; let t = a ^ a >>> 16; t = Math.imul(t, 0x21f0aaad); t ^= t >>> 15; t = Math.imul(t, 0x735a2d97); return ((t ^ t >>> 15) >>> 0) / 4294967296; };
// ---- people who hold random sticks. wild: anything for 0.1 to 1.5 s; ram: straight into whatever is there; play: collects and launches like somebody who tries
const DRIVE = {
  wild: rnd => { let until = 0, c = {}; const a = () => rnd() < .3 ? 0 : rnd() < .5 ? (rnd() < .5 ? -1 : 1) : rnd() * 2 - 1; return (r, t) => { if (t >= until) { until = t + .1 + rnd() * 1.4; c = { fwd: a(), strafe: a(), turn: a() * (rnd() < .5 ? .3 : 1), intake: rnd() < .6 ? 1 : rnd() < .3 ? -1 : 0, shoot: rnd() < .4, spin: rnd() < .3, autoAim: rnd() < .6, turret: rnd() < .2 ? a() : 0, hood: rnd() < .2 ? a() : 0, flower: rnd() < .3, rpmTrim: rnd() < .1 ? a() : 0 }; } Object.assign(r.cmd, c); }; },
  ram: rnd => { let until = 0, c = {}; return (r, t) => { if (t >= until) { until = t + 1.5 + rnd() * 3; const q = rnd(); c = { fwd: q < .5 ? 1 : q < .75 ? -1 : 0, strafe: q >= .75 ? (rnd() < .5 ? 1 : -1) : 0, turn: rnd() < .3 ? (rnd() - .5) * 2 : 0, intake: 1, shoot: rnd() < .3, spin: false, autoAim: rnd() < .3, turret: 0, hood: 0, flower: rnd() < .5, rpmTrim: 0 }; } Object.assign(r.cmd, c); }; },
  hunt: rnd => { let until = 0, foe = null; return (r, t, sim) => { if (t >= until) { until = t + 3 + rnd() * 5; const l = sim.robots.filter(o => o !== r); foe = l[Math.floor(rnd() * l.length)]; } if (!foe) return; const e = Math.atan2(-(foe.pos.z - r.pos.z), foe.pos.x - r.pos.x) - r.yaw, d = Math.atan2(Math.sin(e), Math.cos(e)); Object.assign(r.cmd, { fwd: Math.cos(d), strafe: r.spec.drive.type === 'tank' ? 0 : -Math.sin(d), turn: Math.max(-1, Math.min(1, 2 * d)), intake: 0, shoot: false, spin: false, autoAim: false, turret: 0, hood: 0, flower: false, rpmTrim: 0 }); }; },
  // match loader: backs up in front of a FLOWER, holds the button, pushes in, stays, backs off; sometimes too close or beside it, so that the flap meets the FLOWER, a wall or a robot; then empties what it has
  load: rnd => { let k = 0, t0 = 0, off = 0, T = 0; return (r, t, sim) => { if (t >= t0 + T) { k = Math.floor(rnd() * 4); t0 = t; T = 7; off = rnd() < .3 ? (rnd() - .5) * .3 : 0; } const f = sim.field.flowers[k], n = f.normal, u = t - t0, back = u < 3 ? .62 : u < 3.6 ? .45 : u < 6 ? .2 : .7, x = f.pos.x + n.x * back + n.z * off, z = f.pos.z + n.z * back + n.x * off, dx = x - r.pos.x, dz = z - r.pos.z, C = Math.cos(r.yaw), S = Math.sin(r.yaw), e = Math.atan2(n.z, -n.x) - r.yaw, a = Math.atan2(Math.sin(e), Math.cos(e)), lim = v => Math.max(-1, Math.min(1, v));
    Object.assign(r.cmd, { fwd: lim(3 * (dx * C - dz * S)), strafe: lim(3 * (dx * S + dz * C)), turn: lim(3 * a), intake: u > 3 ? 1 : 0, shoot: false, spin: false, autoAim: false, turret: 0, hood: 0, flower: u > 2.6 && u < 6, rpmTrim: 0 }); if (r.held.length > 3 && u < 2.6) r.cmd.intake = -1; }; },
  play: rnd => { let until = 0, b = null, firing = 0; return (r, t, sim) => {
    if (r.held.length >= 3 || firing > t) { if (r.held.length >= 3) firing = t + 4; const c = sim.field.hives[r.alliance], z = c.upSide * 1.35, x = (r.alliance === 'red' ? -1 : 1) * .35, dx = x - r.pos.x, dz = z - r.pos.z, C = Math.cos(r.yaw), S = Math.sin(r.yaw), f = dx * C - dz * S, s = dx * S + dz * C; Object.assign(r.cmd, { fwd: Math.max(-1, Math.min(1, 2 * f)), strafe: Math.max(-1, Math.min(1, 2 * s)), turn: 0, intake: 0, shoot: true, spin: true, autoAim: true, turret: 0, hood: 0, flower: false, rpmTrim: 0 }); return; }
    if (t >= until || !b || b.state !== 'free') { until = t + 2.5; let best = 9; b = null; for (const o of sim.balls.list) { const d = Math.hypot(o.pos.x - r.pos.x, o.pos.z - r.pos.z) + rnd() * .4; if (o.state === 'free' && o.pos.y < .06 && o.kind === 'pollen' && d < best) { best = d; b = o; } } }
    if (!b) { r.cmd.turn = .3; return; } const e = Math.atan2(-(b.pos.z - r.pos.z), b.pos.x - r.pos.x) - r.yaw + (r.spec.intake.side === 'back' ? Math.PI : 0), d = Math.atan2(Math.sin(e), Math.cos(e)), k = r.spec.intake.side === 'back' ? -1 : 1; Object.assign(r.cmd, { fwd: k * Math.max(0, Math.cos(d)) * .7, strafe: 0, turn: Math.max(-1, Math.min(1, 3 * d)), intake: 1, shoot: false, spin: false, autoAim: false, turret: 0, hood: 0, flower: false, rpmTrim: 0 }); }; },
};
// ---- things that happen in a scene at a given time
const quat = (x, y, z, a) => { const n = Math.hypot(x, y, z), s = Math.sin(a / 2) / n; return { x: x * s, y: y * s, z: z * s, w: Math.cos(a / 2) }; }, O = { x: 0, y: 0, z: 0 };
const DO = {
  skip: (sim, _, env) => { sim.match.scoring.assessAuto(); sim.match.setPhase('teleop', env.MATCH.TELEOP); },
  reset: sim => sim.match.resetField(),
  nectar: (sim, [a, force]) => sim.match.requestNectar(a, force ? { force: true } : undefined),
  over: (sim, [i, x, z, axis, angle]) => { const b = sim.robots[i].body; b.setTranslation({ x, y: .25, z }, true); b.setRotation(quat(...axis, angle), true); b.setLinvel(O, true); b.setAngvel(O, true); },                    // put down on its side or roof
  put: (sim, [i, x, z, yaw, y = 0]) => { const b = sim.robots[i].body; b.setTranslation({ x, y, z }, true); b.setRotation(quat(0, 1, 0, yaw), true); b.setLinvel(O, true); b.setAngvel(O, true); },
  volley: (sim, [n, side]) => { const L = sim.balls.list.filter(b => b.state === 'free' && b.pos.y < .1).slice(0, n); L.forEach((b, k) => { const s = k % 2 ? 1 : -1; b.body.setTranslation({ x: s * (.25 + .02 * (k % 5)), y: .5 + .09 * (k >> 2), z: side * (1.2 + .1 * (k % 4)) }, true); b.body.setLinvel({ x: 0, y: 5.4, z: -side * 2 }, true); b.body.setAngvel({ x: side * 60, y: 3, z: 0 }, true); }); },  // many balls in the air at once
  auto: (sim, [i]) => { sim.robots[i].controller = 'bot'; },
};
const bot = (id, level, more = {}) => ({ id, controller: 'bot', bot: typeof level === 'number' ? { strength: level, ...more } : { level, ...more } }), man = (id, drive) => ({ id, controller: 'player', drive });
/** at: [seconds, what, ...values]; T: s to play (without: until the match is over) */
export const SCENES = [
  { name: 'three public robots, Hard', seed: 101, robots: [bot('lambdabot', 'worlds'), bot('vespa', 'worlds'), bot('wxyz-ri3d', 'worlds'), bot('vespa', 'worlds')] },
  { name: 'Medium and Easy, AUTO skipped', seed: 102, robots: [bot('wxyz-ri3d', 'regional'), bot('lambdabot', 'rookie'), bot('vespa', 'regional'), bot('lambdabot', 'regional')], at: [[3, 'skip']] },
  { name: 'strengths in between, two defenders, varied HIVE', seed: 103, options: { hiveCalibration: 'varied' }, robots: [bot('vespa', 2.4), bot('wxyz-ri3d', 3.6, { style: 'defense' }), bot('lambdabot', 1.3), bot('vespa', 3.9, { style: 'defense' })], at: [[8, 'skip']] },
  { name: 'arms and NECTAR', seed: 104, robots: [bot('cameron-37081', 'worlds'), bot('swyft-itkan', 'worlds'), bot('mona-shores', 'worlds'), bot('everybot-118', 'worlds')], at: [[20, 'skip'], [30, 'nectar', 'red', 1], [31, 'nectar', 'blue', 1]] },
  { name: 'tanks, a catapult and strafing', seed: 105, robots: [bot('gobilda-6wd', 'worlds'), bot('robits', 'worlds'), bot('robits-mecanum', 'worlds'), bot('gobilda-mecanum', 'worlds')], at: [[20, 'skip']] },
  { name: 'a person who tries, three AI drivers', seed: 106, robots: [man('vespa', 'play'), bot('wxyz-ri3d', 'worlds'), bot('lambdabot', 'worlds'), bot('mona-shores', 'regional')], options: { playerAuto: 'max-tips' } },
  { name: 'four people without sense', seed: 107, robots: [man('lambdabot', 'wild'), man('cameron-37081', 'ram'), man('vespa', 'wild'), man('robits', 'ram')], options: { playerAuto: 'preloads-leave' }, at: [[2, 'skip'], [25, 'nectar', 'red', 1], [26, 'nectar', 'red', 1], [40, 'nectar', 'blue', 1]] },
  { name: 'fouls: opponents hunted and pinned', seed: 108, robots: [man('wxyz-ri3d', 'hunt'), bot('vespa', 'worlds'), bot('lambdabot', 'worlds'), man('gobilda-6wd', 'hunt')], options: { playerAuto: 'drive' }, T: 75, at: [[12, 'skip']] },
  { name: 'flipped, wedged on the HIVE frame, put on balls', seed: 109, robots: [man('lambdabot', 'wild'), bot('vespa', 'worlds'), bot('wxyz-ri3d', 'worlds'), man('swyft-itkan', 'ram')], options: { playerAuto: 'preloads-leave' }, T: 60, at: [[1.5, 'skip'], [5, 'over', 0, .2, 1.2, [1, 0, 0], 3.1], [9, 'over', 1, -1, 1, [0, 0, 1], 1.6], [14, 'put', 0, .6, .45, .4, .05], [20, 'put', 3, -.6, -.4, 1.1, .08], [28, 'over', 2, .4, -1.3, [1, 0, 1], 2], [36, 'put', 3, .62, 0, 0, .12], [45, 'over', 3, .75, .2, [0, 0, 1], .9]] },
  { name: 'volleys and TIPS', seed: 110, robots: [bot('vespa', 'worlds'), bot('vespa', 'worlds'), bot('lambdabot', 'worlds'), bot('wxyz-ri3d', 'worlds')], T: 60, at: [[2, 'skip'], [6, 'volley', 16, 1], [12, 'volley', 16, -1], [20, 'volley', 20, 1], [30, 'volley', 20, -1], [42, 'volley', 24, 1]] },
  { name: 'practice alone, resets, NECTAR, fouls on', seed: 111, mode: 'practice', robots: [man('vespa', 'play')], options: { practiceFouls: true }, T: 60, at: [[10, 'nectar', 'red'], [12, 'nectar', 'red'], [22, 'reset'], [30, 'nectar', 'blue'], [38, 'reset'], [39, 'nectar', 'red']] },
  { name: 'practice with a partner and an opponent, two balls on board', seed: 112, mode: 'practice', robots: [man('wxyz-ri3d', 'wild'), bot('lambdabot', 'worlds'), bot('vespa', 'regional')], options: { playerLoad: 2 }, T: 50, at: [[15, 'nectar', 'red'], [25, 'reset']] },
  { name: 'practice in every other robot', seed: 113, mode: 'practice', robots: [man('mona-shores', 'play'), man('everybot-118', 'play'), man('robits-mecanum', 'wild'), man('gobilda-mecanum', 'play')], T: 50, at: [[12, 'nectar', 'red'], [13, 'nectar', 'blue'], [30, 'reset']] },
  { name: 'FLOWERS: everybody pulls and places', seed: 114, robots: [bot('swyft-itkan', 'worlds'), bot('cameron-37081', 'worlds'), bot('cameron-37081', 'regional'), bot('mona-shores', 'worlds')], at: [[1, 'skip'], [2, 'nectar', 'red', 1], [3, 'nectar', 'blue', 1], [6, 'nectar', 'red', 1], [8, 'nectar', 'blue', 1]] },
  { name: 'match loaders at the FLOWERS, driven by people', seed: 115, mode: 'practice', robots: [man('lambdabot', 'load'), man('vespa', 'load'), man('wxyz-ri3d', 'load'), man('vespa', 'load')], options: { playerLoad: 0 }, T: 60, at: [[5, 'nectar', 'red'], [6, 'nectar', 'blue'], [30, 'reset']] },
];

// ---- fingerprint -------------------------------------------------------------------------------------------------------
const F = new Float64Array(1), U = new Uint32Array(F.buffer);
class Print {
  constructor() { this.h = 2166136261 | 0; }
  add(x) {
    let h = this.h; if (typeof x === 'number') { F[0] = x === x ? x : NaN; h = Math.imul(h ^ U[0], 16777619); h = Math.imul(h ^ h >>> 15 ^ U[1], 16777619); } else if (typeof x === 'string') { h = Math.imul(h ^ 7, 16777619); for (let i = 0; i < x.length; i++) h = Math.imul(h ^ x.charCodeAt(i), 16777619); }
    else h = Math.imul(h ^ (x === true ? 11 : x === false ? 12 : x === null ? 13 : 14), 16777619); this.h = h; return this;
  }
  all(...l) { for (const x of l) this.add(x); return this; }
  list(l) { this.add(l.length); for (const x of l) this.add(x); return this; }
  vec(v) { return v ? this.all(v.x, v.y, v.z, v.w ?? 0) : this.add(null); }
  fields(o) { if (!o) return this.add(null); for (const k of Object.keys(o).sort()) { const v = o[k]; if (typeof v !== 'object' && typeof v !== 'function') this.add(k).add(v); } return this; }
  get text() { return (this.h >>> 0).toString(16).padStart(8, '0'); }
}
const body = (P, b) => { P.all(b.isEnabled(), b.isSleeping()); P.vec(b.translation()).vec(b.rotation()).vec(b.linvel()).vec(b.angvel()); };
const shaft = (P, s) => P.all(s.w, s.angle, s.duty, s.amps), item = (P, x) => { P.all(x.ball.id, x.s, x.v, x.roll, x.side ?? null, x.z ?? null, !!x.atWheel); P.list(x.off).list(x.local); };
const place = (P, s) => s ? P.all(s.x, s.z, s.yaw ?? null) : P.add(null);
export const PARTS = ['bodies', 'balls', 'robots', 'drivers', 'field', 'referee', 'score', 'chance'];
/** One mark: a short hash for each of PARTS */
export function mark(sim, draws) {
  const out = [], next = () => { const P = new Print(); out.push(P); return P; }; let P = next();
  for (const b of sim.balls.list) body(P, b.body); for (const r of sim.robots) body(P, r.body); for (const a of ['red', 'blue']) body(P, sim.field.hives[a].body);
  P = next(); for (const b of sim.balls.list) P.all(b.id, b.kind, b.state, b.holder, b.lastTouched, b.launchedBy, b.launchTime, b.touchedSinceTip, b.outTime, b._ignore || 0, b._trap || 0).vec(b.pos).vec(b.quat).vec(b.outPos).vec(b.good);
  P = next(); for (const r of sim.robots) {
    P.fields(r.cmd).fields(r.active).fields(r.pending).vec(r.pos).vec(r.quat).vec(r.vel).vec(r.angvel).list(r.R).list(r.vPrev).list(r.acc).list(r.poseErr).list(r.held.map(b => b.id)).list(r.com).list(r.invI);
    P.all(r.yaw, r.mass, r.tick, r.feeding, !!r.feeding2, r.aimI, r.holdYaw, r.holdT, r.flowerArm, r.scoreArm, r.trimAz, r.trimEl, r.keyT, r.keyH, r.leanT, r.baseRPM, r.manualHood, r.manualTurret, r.chassisErr, r.yawErr, r.ready, r.flowerBusy, r.hooked ? r.hooked.id : null, r.enabled, r.gateOpen, r.flipT || 0, r.lastYaw ?? null, r.control ?? null);
    P.fields(r.solution).fields(r.solution?.track).fields(r.aimT).fields(r.battery).list(r._pass.flatMap(q => [q.ball.id, q.t])); const T = r.telemetry; P.fields({ ...T, jamCause: null }).add(T.jamCause || null).fields(T.aim).fields(T.mech); for (const w of T.wheels) P.fields(w);
    for (const s of r.drive.shafts) P.all(s.w, s.duty, s.amps); for (const o of r.drive.rows) P.add(o.l); const p = r.path; for (const s of [p.roller, ...p.shafts]) shaft(P, s); for (const x of p.items) item(P, x); if (p.lane) { P.add(p.lane.open); for (const x of p.lane.items) item(P, x); }
    P.all(p.jam, p.jamRev, p.pairT, p.inMouth, p.gateOpen, p.sent, p.press || 0, p.lastPass, p.fireAt, p.stuck ? p.stuck.ball.id : null); for (const m of [p.eject, p.gripped]) P.list([...m].flatMap(([b, t]) => [b.id, t])); P.list([...p.rub].flatMap(([b, f]) => [b.id, ...f]));
    if (r.arm) P.all(r.arm.at, r.arm.stop, r.arm.stopT, r.arm.down, !!r.arm.took, r.hookT ?? null, r.loaderStop).list(r.arm.out.flatMap(o => [o.b.id, o.t]));
    for (const s of [r.shooter, r.shooter2]) if (s) { P.all(s.turret, s.turretV, s.hood, s.hoodCmd, s.meas, s.duty, s.settle, s.target, s.ready, s.shots, s.lastShot, s.arm ?? null, s.phase ?? null); if (s.shaft) shaft(P, s.shaft); }
  }
  P = next(); sim.robots.forEach((r, i) => { const p = r.pilot, d = sim.match.drivers[i]; if (d) P.all(d.mode, d.t, d.next, d.pause, d.up, d.touch, d.backOff, d.aside, r.bot?.goal ?? null, d.want ? d.want.id : null, d.mark ? d.mark.index : null, d.leave ? d.leave.index : null); if (!p) return P.add(null);
    P.fields(p.cmd).all(p.now, p.stuck, p.free, p.replan, p.vain ?? null, p.chase ?? null, p.bestD ?? null, p.aimed ?? null, p.spotT ?? null, p.tries ?? null, p.firing ?? null, p.goal, p.capMax, p.target ? p.target.id : null, p.flowerId ?? null, p.lastA ?? null, p.lastYaw ?? null, p.badSpots.length); place(P, p.spot); place(P, p.lastSpot); P.list([...p.blocked].flatMap(([b, t]) => [b.id, t])); if (p.route) { P.add(p.route.length); for (const q of p.route) place(P, q); } if (p.way) P.list([...p.way.u, p.way.off, p.way.t]); });
  P = next(); for (const a of ['red', 'blue']) { const h = sim.field.hives[a]; P.all(h.angle, h.omega, h.upSide, h.stableSide, h.state, h.tips, h.tipStart, h._calm ?? null, h.load()); P.list(h.contents().map(b => b.id)); } for (const f of sim.field.flowers) P.list(f.column().map(b => b.id)).list(f.scoringBalls().map(b => b.id)).add(f.bottomBall()?.id ?? null);
  P = next(); const m = sim.match, R = m.rules; P.all(m.phase, m.clock, m.elapsed, m.quiet ?? null, m.log.length, m.remaining, m.flowersOpen); for (const p of R.pins) P.all(p.pinner.index, p.pinned.index, p.count, p.apart, p.moved, p.gap ?? null); for (const s of R.squeeze.values()) P.all(s.t, s.miss || 0); for (const k of [R.tally, R.trying, R.lean]) P.list([...k.values()]); P.list([...R.warned].concat([...R.once])).fields(R.cards).all(R.red.size, R.down.size, R.gripTold.size, R.charged.size, R.spill.red.size, R.spill.blue.size); for (const x of R.over.values()) P.fields(x); for (const x of R.onTop.values()) P.list([...x].flatMap(([b, t]) => [b.id, t])); for (const a of ['red', 'blue']) P.fields(m.humans[a]); P.list(m.humans.falling.flatMap(f => [f.ball.id, f.t])).list(m.humans.outside.flatMap(f => [f.ball.id, f.t]));
  P = next(); P.add(JSON.stringify(m.score)).add(JSON.stringify(m.scoring.flowers)).add(JSON.stringify(m.result));
  P = next(); P.all(sim.steps, sim.time, draws.n, draws.last, draws.events); return out.map(p => p.text);
}
/** Play one scene. each(mark, steps, sim) gets a mark every `every` steps. Returns {steps, score, events}. */
export async function play(scene, env, { every = 8, each = () => {}, before = null } = {}) {
  env.forgetSpots(); const L = scene.robots.map((r, i) => { const S = env.spec(r.id), n = scene.robots.slice(0, i).length, alliance = n < 2 ? 'red' : 'blue', slot = 1 + n % 2; return { spec: S, alliance, slot, controller: r.controller, bot: r.bot ? { ...r.bot } : null, start: env.startPoseFor(env.fieldData, alliance, slot, S) }; });
  const sim = await env.createSim({ RAPIER: env.RAPIER, fieldData: env.fieldData, robots: L, mode: scene.mode || 'match', seed: scene.seed, options: { ...scene.options } }), rng = sim.rng, draws = { n: 0, last: 0, events: 0 }; before?.(sim); let P = new Print(); sim.rng = () => { draws.n++; return draws.last = rng(); };
  const hands = scene.robots.map((r, i) => r.drive ? DRIVE[r.drive](rngOf(scene.seed * 31 + i)) : null), at = [...scene.at || []], kinds = {}, m = sim.match; m.start();
  while (scene.T ? sim.time < scene.T : m.phase !== 'post') {
    while (at.length && sim.time >= at[0][0] - 1e-9) { const [, what, ...v] = at.shift(); DO[what](sim, v, env); } if (sim.steps % 4 === 0) hands.forEach((h, i) => h?.(sim.robots[i], sim.time, sim));
    sim.step(); for (const e of sim.drainEvents()) { kinds[e.type] = (kinds[e.type] || 0) + 1; P.add(JSON.stringify(e, (k, v) => k === 'seen' ? undefined : v)); } draws.events = P.h; if (sim.steps % every === 0) each(mark(sim, draws), sim.steps, sim); if (sim.steps > 60000) break;
  }
  const end = mark(sim, draws); each(end, sim.steps, sim); const out = { steps: sim.steps, score: [m.score.red.total, m.score.blue.total], events: kinds, end: end.join('') }; sim.dispose(); return out;
}
