// A robot of the full simulation that behaves as a few measured numbers say. The body, the drive physics, the balls and the AI driver stay those of the game;
// what is changed are the parts of the robot's data that the numbers are about, and small brakes around its mechanisms. Nothing in src/sim or src/game knows about it.
// Used by the match farm (test/lab) and by "Check it" on the page. A design is described in design.js.
import { habits } from '../game/strength.js';
import { nectarAlliance } from '../game/geom.js';
import { BANDS } from './design.js';

/** Top speed in m/s of the three bodies with their gear changed by these factors, measured with test/lab/bench.mjs --gears */
const GEARS = [0.7, 0.85, 1, 1.25, 1.6, 2.1, 2.8, 4.2], TOP = { 'vespa': [2.8,2.46,2.17,1.81,1.45,1.13,0.86,0.58], 'lambdabot': [3.05,2.85,2.62,2.25,1.86,1.47,1.14,0.78], 'wxyz-ri3d': [2.62,2.3,2.19,1.69,1.37,1.06,0.81,0.55] };
const gearFor = (id, v, own) => { const T = TOP[id]; if (!T) return own / v; if (v >= T[0]) return GEARS[0]; for (let i = 1; i < T.length; i++) if (v >= T[i]) return GEARS[i] + (GEARS[i - 1] - GEARS[i]) * (v - T[i]) / (T[i - 1] - T[i]); return GEARS.at(-1); };
const clone = o => JSON.parse(JSON.stringify(o));
/** Driver: 0 = new, 1 = practised, 2 = very practised (strength 2, 3, 4 of the game's AI drivers). What belongs to the robot (aiming, hit rate, balls held) comes from the design. */
export function driverHabits(D) {
  const s = 2 + Math.max(0, Math.min(2, D.driver)), h = habits(s), can = D.flower > 0 && D.play !== 'cells';
  return { ...h, trips: false, aimNoise: 0, aimTol: 0.026, fumble: 0, settle: D.aim, cap: D.hold, hands: Math.max(0.35, h.hands), fly: D.fly && D.turret ? 1 : 0, flowers: can, plan: s >= 2.5, margin: D.margin ?? 2, autos: [D.auto] };
}
/** The robot's data with the numbers put in. seat: 0 to 3, so that the table of shooting places of one robot is not taken for that of another. */
export function specOf(base, D, seat = 0) {
  const S = clone(base), M = base.measured || { speed: 2 }; S.id = 'lab-' + seat; delete S.variants;
  S.drive.gear = (S.drive.gear || 1) * (D.gear || gearFor(base.id, D.speed, M.speed));
  S.path.capacity = Math.max(1, Math.min(4, D.hold));
  const I = S.intake, half = D.width / 200, c = I.mouth.c[2]; I.mouth.h[2] = Math.min(I.mouth.h[2], half); if (I.roller) { I.roller.z0 = Math.max(I.roller.z0, c - half); I.roller.z1 = Math.min(I.roller.z1, c + half); }
  if (!D.turret) delete S.shooter.turret; if (S.shooter.inertia) S.shooter.inertia = 0.0009;           // the same wheel for all bodies: heavy enough not to wait between two balls
  S.shooter.feedInterval = Math.max(0.067, D.shot);
  if (D.flower > 0) { S.flower = { ...S.flower, extract: true, cycleS: Math.max(0.28, D.flower) }; if (S.flower.arm) { S.flower.arm = { ...S.flower.arm }; delete S.flower.arm.nectar; } } else S.flower = { extract: false }; // the body's own match loader, solid as it is; how fast the balls come is the team's number. Its second job, the gate for NECTAR, is not used here
  delete S.path.nectar;
  if (D.nectar) { // a second place for one NECTAR, and an arm that sets it on top of a FLOWER
    S.intake.accepts = S.shooter.accepts = ['pollen']; const p = S.path.points[0];
    S.path.nectar = { shootable: false, capacity: 1, points: [[p[0], 0.0457, 0], [0.12, 0.13, 0], [0.05, 0.26, 0]], exit: [0.05, 0.26, 0] };
    S.flower.score = { height: 0.6, cycleS: 1.5 };
  }
  return S;
}
export const bandOf = d => d < BANDS[0] ? 0 : d < BANDS[1] ? 1 : 2;
/** Puts the brakes on one robot after createSim() and before the match starts. log: counts what happened, for the farm */
export function tune(sim, i, D, log = null) {
  const r = sim.robots[i], d = sim.match.drivers[i], rng = sim.rng, now = () => sim.time, hit = D.hit;
  // --- drive: the wheels follow the stick only as fast as measured, and the turn is as quick as measured
  const mix = r.drive.mix, s = [0, 0, 0], q0 = 1.2 / D.speed / D.half, turn = Math.min(1, q0 + 0.11 * (1 - q0)) /* the rollers' drag eats a tenth of the stick */, up = 1 / Math.max(0.05, D.accel * 0.95 - 0.1); let wait = 0, n = 0;
  r.drive.mix = function (f, l, t, dt) {
    const have = r.path.items.length + (r.path.lane?.items.length || 0); if (have > n) wait = D.pick; n = have; if (wait > 0) { wait -= dt; f = l = t = 0; if (log) log.pick += dt; }     // a ball is on its way in: the robot stays with it
    const a = Math.hypot(f, l), was = Math.hypot(s[0], s[1]), dx = f - s[0], dz = l - s[1], q = Math.hypot(dx, dz), step = a > was || f * s[0] + l * s[1] < 0 ? up * dt : 9; // braking is as good as the tyres
    if (q > step) { s[0] += dx / q * step; s[1] += dz / q * step; } else { s[0] = f; s[1] = l; }
    s[2] = t * turn; return mix.call(this, s[0], s[1], s[2], dt);
  };
  // --- intake: one ball after the other
  const free = r.path.entryFree; r.path.entryFree = function (b) { return wait <= 0 && free.call(this, b); };
  if (r.path.lane) { const L = r.path.lane, f = L.entryFree, st = L.step; L.entryFree = function (b) { return wait <= 0 && nectarAlliance(b) === r.alliance && sim.match.remaining < 75 && f.call(this, b); }; L.step = function (dt, p) { return st.call(this, dt, p, false); };
    const go = r.path.step, m = r.spec.intake.mouth, sx = Math.sign(m.c[0]) || 1, front = Math.max(...r.spec.colliders.map(c => sx * c.c[0] + c.h[0])); r.path.step = function (dt, power, ...a) { // the three bodies are built for POLLEN: NECTAR that touches the front of the running intake is taken by the lab itself
      if (power > 0.1 && !L.full && wait <= 0) for (const b of sim.balls.near(r.pos, 0.42)) { if (b.state !== 'free' || !L.entryFree(b)) continue; const l = r.toLocal(b.pos.x, b.pos.y, b.pos.z); if (sx * l[0] > front - 0.05 && sx * l[0] < front + b.r + 0.012 && Math.abs(l[2] - m.c[2]) < m.h[2] && l[1] < 0.09) { L.take(b, l); break; } }
      hide = !L.items.length && sim.match.remaining >= 75; const out = go.call(this, dt, power, ...a); hide = false; for (const b of this.gripped.keys()) if (b.kind !== 'pollen') this.gripped.delete(b); return out; };
    let hide = false; Object.defineProperty(r.path, 'lane', { get: () => hide ? null : L, configurable: true }); } // as long as NECTAR is not wanted it is only pushed aside
  // --- launcher: the simulated one hardly misses, then a lot decides by the measured hit rate of that distance
  const fire = r.shooter.fire; r.drift = () => {};
  r.shooter.fire = function (ball, speed, off, k = 1) {
    const o = sim.field.hives[r.alliance].opening().center, dist = Math.hypot(r.pos.x - o.x, r.pos.z - o.z), b = bandOf(dist), miss = rng() >= hit[b] / 100;
    if (log) { log.shots[b]++; if (miss) log.missed[b]++; }
    if (!miss) return fire.call(this, ball, speed, off, k * 0.35);
    const u = rng(), side = rng() < 0.5 ? -1 : 1, tur = this.turret, hood = this.hood;                       // misses go wide (0.4 to 0.6 m), or short, or long
    if (u < 0.6) this.turret += side * Math.atan2(0.4 + 0.2 * rng(), dist); else speed *= u < 0.85 ? 0.72 : 1.35;
    fire.call(this, ball, speed, off, k); this.turret = tur; this.hood = hood;
  };
  // --- the driver knows from where this robot hits, and what it can do
  const best = Math.max(...hit), fine = q => D.from >= 0 ? bandOf(q) === D.from : hit[bandOf(q)] >= 0.8 * best;
  d.L = d.base = driverHabits(D); d.style = D.play === 'defence' ? 'defense' : 'offense'; r.bot = { ...(r.bot || {}), style: d.style, auto: D.auto }; const reset = d.reset;
  const shape = p => {
    for (const k in p.tables) { const t = p.tables[k], ok = t.ok.filter(q => fine(q.D)); if (ok.length) { const own = Object.create(t); own.ok = ok; own.build = () => {}; own.done = true; p.tables[k] = own; } }
    const snap = p.snap; if (snap) p.snap = function (up) { const o = this.openingFor(up ?? this.hive.upSide); return fine(Math.hypot(r.pos.x - o.x, r.pos.z - o.z)) ? snap.call(this, up) : false; };
    if (!D.park) p.parkTime = () => -1;
    if (r.path.lane) { p.takesNectar = false; p.accepts.add('nectar'); const u = p.usable; p.usable = function (b) { return u.call(this, b) && (b.kind === 'pollen' || sim.match.remaining < 75 && !r.path.lane.full); }; } // NECTAR only when it can soon be placed
  };
  d.reset = function () { reset.call(this); shape(this.p); }; d.reset(); d.shape = shape;
  Object.defineProperty(d, 'autoOpts', { get: () => ({ speed: Math.max(0.6, d.L.speed * 0.9), settle: Math.max(0.1, D.aim), K: d.feel?.() }) });
  if (r.path.lane) { const job = d.flowerJob; d.flowerJob = function () { return sim.match.remaining < 75 ? null : job.call(this); }; } // from then on FLOWERS are for filling, not for emptying
  if (!D.park) d.park = function () { if (this.p.held) this.shoot(); else this.collect(); };
}
/** Sets up a whole match: four designs, each with the body it stands on. `body` = name of the robot whose body is used. */
export async function labSim({ RAPIER, createSim, startPoseFor, fieldData, spec }, { seed, robots, options = {} }, log = null) {
  const list = robots.map((D, i) => { const alliance = i < 2 ? 'red' : 'blue', slot = 1 + i % 2, S = specOf(spec(D.body), D, i); return { spec: S, alliance, slot, controller: 'bot', start: startPoseFor(fieldData, alliance, slot, S), bot: { level: 'worlds', style: D.play === 'defence' ? 'defense' : 'offense', auto: D.auto } }; });
  const sim = await createSim({ RAPIER, fieldData, robots: list, mode: 'match', seed, options: { hiveCalibration: 'official', ...options } }); sim.world.mapNewSoftBodies = () => {};
  robots.forEach((D, i) => tune(sim, i, D, log?.[i])); const m = sim.match, set = m.setPhase;
  m.setPhase = function (phase, clock) { set.call(this, phase, clock); if (phase === 'auto') this.autos.forEach((a, i) => a && this.drivers[i].shape(a.pilot)); }; return sim;
}
