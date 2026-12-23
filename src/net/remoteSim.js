// Client side of a running match. Looks like the object createSim() returns, so the renderer and HUD do not care that the real simulation runs on someone else's computer.
//  - everything heard is played back about 100 ms late, between two known snapshots
//  - your own robot runs the real drivetrain model here at once and is pulled gently towards what the host says
import { DT, G, MATCH, BALL } from '../shared/constants.js';
import { Field } from '../sim/field.js';
import { Robot, newCmd } from '../sim/robot.js';
import { quatToR, rot, rotT, yawOf, wrap } from '../sim/robot/mathx.js';
import { decodeSnap, encodeInput, readEvent, seqDiff, FLAG } from './codec.js';

const DEG = Math.PI / 180, KEEP = 1.5, MAX_EXTRAP = 0.12, INPUT_HZ = 25, INPUT_IDLE = 0.2, FIX_TAU = 0.12, SNAP_POS = 0.6, SNAP_YAW = 0.9, HIST = 4;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v, V0 = () => ({ x: 0, y: 0, z: 0 });
const MECH = /^(wheel|intake|path|flywheel|turret|hood)/;
function nlerp(a, b, t, o) { const s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1; o.x = lerp(a.x, b.x * s, t); o.y = lerp(a.y, b.y * s, t); o.z = lerp(a.z, b.z * s, t); o.w = lerp(a.w, b.w * s, t); const n = Math.hypot(o.x, o.y, o.z, o.w) || 1; o.x /= n; o.y /= n; o.z /= n; o.w /= n; return o; }
const blankScore = () => ({ auto: { leave: 0, park: 0, tip: 0 }, tele: { tip: 0, cell: 0, flowerBottom: 0, flower: 0, garden: 0, park: 0 }, tips: 0, tipsAuto: 0, foulsFor: 0, fouls: 0, total: 0, rp: { swarm: false, p1: false, p2: false, win: 0, total: 0 } });

/** Another player's robot: a moving obstacle driven by snapshots. */
class Proxy {
  constructor(sim, index, cfg) {
    Object.assign(this, { sim, index, spec: cfg.spec, alliance: cfg.alliance, slot: cfg.slot, start: cfg.start, cmd: newCmd(), held: [], enabled: false }); const s = cfg.start, R = sim.RAPIER;
    this.pos = { x: s.x, y: 0, z: s.z }; this.quat = { x: 0, y: Math.sin(s.yaw / 2), z: 0, w: Math.cos(s.yaw / 2) }; this.vel = V0(); this.angvel = V0(); this.yaw = s.yaw; this.R = new Float64Array(9); this.telemetry = blankTelemetry(this.spec);
    this.body = sim.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(s.x, 0, s.z).setRotation(this.quat));
    for (const c of this.spec.colliders) { const d = R.ColliderDesc.cuboid(...c.h).setTranslation(...c.c).setFriction(0.25).setRestitution(0.05).setCollisionGroups(4 << 16 | 4); if (c.rotY) d.setRotation({ x: 0, y: Math.sin(c.rotY / 2), z: 0, w: Math.cos(c.rotY / 2) }); sim.world.createCollider(d, this.body); }
  }
  toLocal(x, y, z) { return rotT(this.R, [x - this.pos.x, y - this.pos.y, z - this.pos.z]); }
  get tipped() { return this.R[4] < 0.5; } get envelope() { return null; }
}
const blankTelemetry = spec => ({ battery: 12.6, current: 0, speed: 0, flywheelRPM: 0, targetRPM: 0, ready: false, hoodDeg: spec.shooter?.elevDeg?.default || 0, turretDeg: 0, aim: { locked: false, inRange: false, yawError: 0, solution: null }, jam: false, brownout: false, wheels: spec.drive.wheels.map(w => ({ node: w.node, angle: 0, omega: 0, slip: 0, load: 0, steer: 0 })), mech: {} });

export function createRemoteSim({ RAPIER, fieldData, robots, map, me = -1, mode = 'match', options = {}, send = () => {} }) {
  return new RemoteSim({ RAPIER, fieldData, robots, map, me, mode, options, send });
}
class RemoteSim {
  /** robots in display order (your own first); map[hostIndex] = display index; me = your display index or -1 */
  constructor({ RAPIER, fieldData, robots, map, me, mode, options, send }) {
    const world = new RAPIER.World({ x: 0, y: -G, z: 0 }); world.timestep = DT;
    Object.assign(this, { RAPIER, world, mode, options: { ...options, stage: false }, time: 0, steps: 0, events: [], paused: false, _acc: 0, remote: true, me, map, send });
    let seed = 7; this.rng = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const list = []; this.balls = { list, near: () => [], spawn() {}, remove() {}, capture() {}, release() {}, staged: () => [], count: (k, s) => list.filter(b => (!k || b.kind === k) && (!s || b.state === s)).length }; this.byId = new Map();
    this.field = new Field(this, fieldData); for (const a of ['red', 'blue']) this.field.hives[a].body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    this.robots = robots.map((r, i) => i === me ? Object.assign(new Robot(this, i, r.spec, r), { enabled: false }) : new Proxy(this, i, r)); this.robots.forEach((r, i) => { r.controller = i === me ? 'player' : 'remote'; r.name = robots[i].name; r.startPose = { ...r.start }; });
    this.inv = []; map.forEach((d, h) => { this.inv[d] = h; });
    this.snaps = []; this.T = null; this.rate = 1; this.jitter = 0.01; this.queue = []; this.lastEvent = 0; this.newest = null;
    this.L = 0; this.sent = []; this.hist = []; this.C = { x: 0, z: 0, a: 0, vx: 0, vz: 0, w: 0 }; this.fix = { x: 0, z: 0, a: 0 }; this.blend = null; this.predicting = false; this.lag = 0.15; this.err = { pos: 0, yaw: 0 }; this.inSeq = 0; this.nectar = 0; this.sinceIn = 9; this.lastIn = ''; this.scale = 1; this.owed = 0; this.over = false;
    const sim = this; this.match = { sim, mode, phase: 'pre', clock: MATCH.AUTO, elapsed: 0, score: { red: blankScore(), blue: blankScore() }, log: [], humans: { red: { nectarLeft: 5, allowance: 0, returned: 0 }, blue: { nectarLeft: 5, allowance: 0, returned: 0 } }, result: null, opts: options, foulsEnabled: mode !== 'practice', drivers: [], autos: [],
      get flowersOpen() { return this.phase === 'teleop' && this.clock <= MATCH.FLOWER_OPEN || this.phase === 'settle'; },
      get remaining() { return this.phase === 'practice' ? Infinity : this.phase === 'teleop' ? this.clock : ['pre', 'auto', 'transition'].includes(this.phase) ? MATCH.TELEOP + this.clock : 0; },
      start() {}, resetField() { sim.onReset?.(); }, updateBots() {}, requestNectar(a) { const h = this.humans[a]; if (sim.me < 0 || !(h.returned > 0 || h.nectarLeft > 0 && (this.phase === 'practice' || this.flowersOpen || h.allowance > 0))) return false; sim.nectar = sim.nectar + 1 & 255; sim.sinceIn = 9; return true; } };
  }
  emit(type, data = {}) { this.events.push({ type, t: this.time, ...data }); if (this.events.length > 300) this.events.shift(); }
  drainEvents() { const e = this.events; this.events = []; return e; }
  advance(real) { this._acc += Math.min(real, 1 / 15); let n = 0; while (this._acc >= DT) { this.step(); this._acc -= DT; n++; } return n; }
  dispose() { this.disposed = true; this.world.free(); }

  // ---- hearing the host ------------------------------------------------------------------------------------------------
  /** the host's presence {s,e}, exactly as it arrived; now in seconds (any steady clock) */
  hear(p, now) {
    if (this.disposed || this.over || !p) return false; if (Array.isArray(p.e) && p.e !== this._e) { this._e = p.e; for (const x of p.e.slice(0, 40)) { const e = readEvent(x); if (e && !this.queue.some(q => q.id === e.id) && e.id > this.lastEvent) this.queue.push(e); } this.queue.sort((a, b) => a.id - b.id); if (this.queue.length > 80) this.queue.splice(0, this.queue.length - 80); }
    if (p.s === this._s) return false; this._s = p.s; const s = decodeSnap(p.s); if (!s || s.robots.length !== this.robots.length) return false;
    const last = this.newest; if (last && (seqDiff(s.seq, last.seq) <= 0 || s.t < last.t)) return false;
    if (last && now - this.heardAt > 0.4) this.win = { w: 0, t: 0 }; // a pause or a reconnect says nothing about jitter or speed
    else if (last && s.t > last.t) { const dw = now - this.heardAt, dt = s.t - last.t; this.jitter = lerp(this.jitter, Math.min(0.2, Math.abs(dw - dt)), 0.08); if (this.win) { this.win.w += dw; this.win.t += dt; if (this.win.w > 1.5) { this.scale = clamp(lerp(this.scale, this.win.t / this.win.w, 0.6), 0.2, 1); if (this.scale > 0.95) this.scale = 1; this.win = { w: 0, t: 0 }; } } else this.win = { w: 0, t: 0 }; }
    this.heardAt = now; this.newest = s; s.robots.forEach(r => { r.yaw = yawOf(quatToR(r.q, r.R = new Float64Array(9))); }); this.snaps.push(s); while (this.snaps.length > 2 && this.snaps[1].t < s.t - KEEP) this.snaps.shift();
    for (const b of s.balls) this.hearBall(b, s.t); if (this.T === null) this.T = s.t - this.delay;
    if (this.me >= 0) this.reconcile(s, s.robots[this.inv[this.me]]); return true;
  }
  get delay() { return clamp(0.07 + 2.5 * this.jitter, 0.09, 0.3); }
  hearBall(d, t) {
    let b = this.byId.get(d.id);
    if (!b) { const pos = V0(), vel = V0(); b = { id: d.id, kind: d.kind, r: BALL[d.kind].r, m: BALL[d.kind].m, state: d.state, holder: null, pos, raw: V0(), vel, quat: { x: 0, y: 0, z: 0, w: 1 }, lastTouched: null, launchedBy: null, launchTime: -1, touchedSinceTip: false, q: [], body: { linvel: () => vel, angvel: V0, isEnabled: () => b.state === 'free', isSleeping: () => false, applyImpulse() {} /* the own robot's match loader pulls at balls that only the host moves */ }, collider: null, fresh: true }; this.byId.set(d.id, b); this.balls.list.push(b); this.balls.list.sort((x, y) => x.id - y.id); }
    const l = b.q.at(-1); if (l && l.rest && t - l.t > 0.13 && !l.gone) b.q.push({ ...l, t: t - 0.05 }); // it was resting until just now, do not creep across the gap. A ball last heard moving lost its messages: glide on
    if (d.kind !== b.kind) { b.kind = d.kind; b.r = BALL[d.kind].r; b.m = BALL[d.kind].m; } b.q.push({ ...d, t }); while (b.q.length > 2 && b.q[1].t < t - KEEP) b.q.shift(); b.live = true;
  }
  reconcile(s, r) {
    if (!this.predicting || r.stale) return; const sent = this.sent.find(x => x.seq === r.ack); if (!sent) return;
    const l = sent.l + r.age; this.lag = lerp(this.lag, this.L - l, 0.15); this.ref = { t: s.t, l }; const H = this.hist; if (!H.length || l < H[0].l) return;
    let i = H.length - 1; while (i > 0 && H[i].l > l) i--; const a = H[i], b = H[Math.min(i + 1, H.length - 1)], k = b.l > a.l ? clamp((l - a.l) / (b.l - a.l), 0, 1) : 0, C = this.C, c = a.C;
    const px = lerp(a.x, b.x, k) + C.x - c.x, pz = lerp(a.z, b.z, k) + C.z - c.z, yaw = a.yaw + wrap(b.yaw - a.yaw) * k + C.a - c.a, f = this.fix; f.x = r.x - px; f.z = r.z - pz; f.a = wrap(r.yaw - yaw); this.err = { pos: Math.hypot(f.x, f.z), yaw: Math.abs(f.a) };
    const dvx = r.vx - (lerp(a.vx, b.vx, k) + C.vx - c.vx), dvz = r.vz - (lerp(a.vz, b.vz, k) + C.vz - c.vz), dw = r.wy - (lerp(a.w, b.w, k) + C.w - c.w), me = this.robots[this.me], B = me.body, crowd = this.crowd = this.robots.some(o => o !== me && Math.hypot(o.pos.x - me.pos.x, o.pos.z - me.pos.z) < 0.7), g = crowd ? 0.6 : 0.35, // pushing matches cannot be predicted well, lean on the host
      v = B.linvel(), w = B.angvel();
    B.setLinvel({ x: v.x + dvx * g, y: v.y, z: v.z + dvz * g }, true); B.setAngvel({ x: w.x, y: w.y + dw * g, z: w.z }, true); C.vx += dvx * g; C.vz += dvz * g; C.w += dw * g;
    if (this.err.pos > SNAP_POS || this.err.yaw > SNAP_YAW || (me.R[4] < 0.8) !== (r.R[4] < 0.8)) this.place(me, r); // lost touch with reality (field reset, a tip-over): jump
  }
  place(me, r) { me.body.setTranslation({ x: r.x, y: r.y, z: r.z }, true); me.body.setRotation(r.q, true); me.body.setLinvel({ x: r.vx, y: 0, z: r.vz }, true); me.body.setAngvel({ x: 0, y: r.wy, z: 0 }, true); this.hist.length = 0; Object.assign(this.fix, { x: 0, z: 0, a: 0 }); me.read(); }

  // ---- playing it back ------------------------------------------------------------------------------------------------
  step() {
    if (this.hold) return; /* the server paused the match */ this.time += DT; this.steps++; if (this.over) return; this.sendInput(); if (this.T === null) { this.L += DT; return; }
    const N = this.newest, lead = N.t - this.T, want = this.delay; this.smooth = lerp(this.smooth ?? lead, lead, 0.02); // stretch or squeeze time slightly to hold the buffer
    if (Math.abs(lead) > 1) { this.T = N.t - want; this.smooth = want; } else this.T += DT * this.scale * clamp(1 + (this.smooth - want) * 1.2, 0.7, 1.4);
    if (this.T > N.t + MAX_EXTRAP) this.T = N.t + MAX_EXTRAP;
    const S = this.snaps; let i = S.length - 1; while (i > 0 && S[i].t > this.T) i--; const a = S[i], b = S[i + 1] || a, k = b.t > a.t ? clamp((this.T - a.t) / (b.t - a.t), 0, 1) : 0, ex = b === a ? clamp(this.T - a.t, 0, MAX_EXTRAP) : 0;
    if (a !== this.cur) { this.cur = a; this.discrete(a); } const m = this.match; if (Number.isFinite(a.clock)) m.clock = Math.max(0, ['auto', 'transition', 'teleop'].includes(a.phase) ? a.clock - (this.T - a.t) : a.clock); m.elapsed = a.elapsed + (['pre', 'post'].includes(a.phase) ? 0 : this.T - a.t);
    ['red', 'blue'].forEach((n, j) => { const h = this.field.hives[n], was = h.angle; h.angle = lerp(a.hives[j].angle, b.hives[j].angle, k); h.omega = (h.angle - was) / DT; h.body.setNextKinematicRotation({ x: -Math.sin(h.angle / 2), y: 0, z: 0, w: Math.cos(h.angle / 2) }); });
    const own = this.me >= 0 ? this.robots[this.me] : null, P = !!own && ['teleop', 'practice'].includes(N.phase) && !!(N.robots[this.inv[this.me]].flags & FLAG.enabled) && this.predictOwn !== false;
    this.robots.forEach((r, d) => { const h = this.inv[d], x = a.robots[h], y = b.robots[h]; if (r !== own) { this.follow(r, x, y, k, ex); this.obstacle(r, N.robots[h]); } else if (!P) { if (this.predicting) { this.predicting = false; this.blend = { t: 0, x: own.pos.x, z: own.pos.z }; this.hist.length = 0; } this.follow(r, x, y, k, ex); } });
    if (P && !this.predicting && !this.shown) this.place(own, N.robots[this.inv[this.me]]); if (own) this.shown = true; // joined while the match runs (a page reload): start where the robot is, not on its starting tile
    if (P) this.predict(own, a.robots[this.inv[this.me]]); else { this.L += DT; if (own) this.syncBody(own); }
    this.moveBalls(own); while (this.queue.length && this.queue[0].t <= this.T) this.fire(this.queue.shift());
    if (a.phase === 'post' && !m.result && (this.postFor = (this.postFor || 0) + DT) > 1) this.finish(); // the matchEnd message itself was lost
  }
  discrete(s) {
    const m = this.match; for (const a of ['red', 'blue']) { const h = this.field.hives[a], n = s.hives[a === 'red' ? 0 : 1], was = m.score[a].total; h.state = n.tipping ? 'tipping' : 'stable'; h.upSide = n.upSide; m.score[a] = s.score[a]; Object.assign(m.humans[a], s.humans[a]); if (was !== s.score[a].total) this.emit('score', { alliance: a, total: s.score[a].total, delta: s.score[a].total - was }); }
    if (s.phase !== m.phase) { m.phase = s.phase; m.clock = s.clock; if (s.phase !== 'pre') { this.heardPhase = s.phase; this.emit('phase', { phase: s.phase, clock: s.clock }); m.log.push({ t: s.elapsed, phase: s.phase, clock: s.clock, type: 'phase' }); } }
    this.robots.forEach((r, d) => { r.enabled = !!(s.robots[this.inv[d]].flags & FLAG.enabled); });
  }
  fire(e) {
    this.lastEvent = Math.max(this.lastEvent, e.id); if (e.type === 'phase' && !e.reset) return; for (const k of ['robot', 'pinner', 'pinned']) if (e[k] != null) e[k] = this.map[e[k]]; const { id, t, type, ...d } = e;
    if (type === 'matchEnd') return this.finish(d); if (type === 'foul' || type === 'warning' || type === 'hiveTip' || type === 'card') this.match.log.push({ t: this.match.elapsed, phase: this.match.phase, clock: this.match.clock, ...d, type: type === 'hiveTip' ? 'tip' : type }); this.emit(type, d);
  }
  finish(extra = {}) {
    const m = this.match; if (m.result) return; const R = m.score.red.total, B = m.score.blue.total; m.phase = 'post'; m.clock = 0;
    m.result = { red: R, blue: B, winner: R === B ? 'tie' : R > B ? 'red' : 'blue', rp: { red: m.score.red.rp.total, blue: m.score.blue.rp.total }, flowers: [], cards: {}, ...extra }; this.emit('matchEnd', m.result);
  }
  /** the match cannot go on (the host left): stop where it stands, with the last known score */
  abort(reason) { if (this.over || this.match.result) return; this.over = true; for (const r of this.robots) r.enabled = false; this.finish({ aborted: reason }); }

  follow(r, x, y, k, ex) {
    r.pos.x = lerp(x.x, y.x, k) + x.vx * ex; r.pos.y = lerp(x.y, y.y, k); r.pos.z = lerp(x.z, y.z, k) + x.vz * ex; nlerp(x.q, y.q, k, r.quat); r.vel.x = lerp(x.vx, y.vx, k); r.vel.z = lerp(x.vz, y.vz, k); quatToR(r.quat, r.R); r.yaw = yawOf(r.R);
    if (r === this.robots[this.me] && this.blend) { const B = this.blend, f = Math.max(0, 1 - (B.t += DT) / 0.3); if (!f) this.blend = null; else { r.pos.x = lerp(r.pos.x, B.x, f); r.pos.z = lerp(r.pos.z, B.z, f); } }
    const T = r.telemetry, s = r.spec; this.instruments(T, x); T.speed = Math.hypot(r.vel.x, r.vel.z); T.hoodDeg = lerp(x.hood, y.hood, k); T.turretDeg = x.turret + wrap((y.turret - x.turret) * DEG) / DEG * k;
    T.wheels.forEach((w, i) => { w.omega = lerp(x.wheels[i] || 0, y.wheels[i] || 0, k); w.angle += w.omega * DT; }); let e = 0; const roll = Math.max(0, s.intake?.rollerR || 0.03);
    for (const n of s.nodes || []) { const c = n.source, q = n.ratio ?? 1; let v;
      if (!MECH.test(c)) { v = lerp(x.extra[e] || 0, y.extra[e] || 0, k); e++; } else if (c.startsWith('wheel:')) v = (T.wheels[+c.slice(6)]?.angle || 0) * q; else if (c === 'turret') v = T.turretDeg * DEG * q; else if (c === 'hood') v = (T.hoodDeg - (s.shooter?.elevDeg?.default || 0)) * DEG * q;
      else if (c === 'flywheel') v = (T.mech[n.node] || 0) + T.flywheelRPM * 2 * Math.PI / 60 * DT * q; else v = (T.mech[n.node] || 0) + x.intake * 1.2 / roll * DT * q; // rollers: about 1.2 m/s of surface speed
      T.mech[n.node] = /turret|hood/.test(c) && Number.isFinite(n.min) && Number.isFinite(n.max) ? clamp(v, n.min, n.max) : v; }
  }
  instruments(T, x) { T.battery = x.battery; T.current = x.current; T.flywheelRPM = x.rpm; T.targetRPM = x.target; T.ready = !!(x.flags & FLAG.ready); T.jam = !!(x.flags & FLAG.jam); T.over = !!(x.flags & FLAG.over); T.brownout = !!(x.flags & FLAG.brownout); T.aim.locked = !!(x.flags & FLAG.locked); T.aim.inRange = !!(x.flags & FLAG.inRange); T.aim.solution = x.flags & FLAG.solving ? { ok: x.reason === 'ok', reason: x.reason, path: [] } : null; }
  /** where other robots really are by now, for bumping into them */
  obstacle(r, n) { const ex = this.predicting ? clamp(this.ref ? this.ref.t + this.L - this.ref.l - n.t : 0, 0, 0.25) : 0, a = n.wy * ex / 2, q = n.q, s = Math.sin(a), c = Math.cos(a); r.body.setNextKinematicTranslation({ x: n.x + n.vx * ex, y: n.y, z: n.z + n.vz * ex }); r.body.setNextKinematicRotation({ x: q.x * c + q.z * s, y: q.y * c + q.w * s, z: q.z * c - q.x * s, w: q.w * c - q.y * s }); }
  syncBody(r) { r.body.setTranslation(r.pos, false); r.body.setRotation(r.quat, false); r.body.setLinvel({ x: r.vel.x, y: 0, z: r.vel.z }, false); r.body.setAngvel(V0(), false); }
  predict(me, x) {
    if (!this.predicting) { this.predicting = true; this.hist.length = 0; Object.assign(this.fix, { x: 0, z: 0, a: 0 }); this.owed = 0; me.read(); }
    if ((this.owed += this.scale) < 1) { this.instruments(me.telemetry, x); return; } this.owed -= 1; // a host slower than real time slows your robot with it
    const f = this.fix, k = 1 - Math.exp(-DT / (this.crowd ? FIX_TAU / 2 : FIX_TAU)), C = this.C, B = me.body;
    if (Math.abs(f.x) + Math.abs(f.z) + Math.abs(f.a) > 1e-5) { const dx = f.x * k, dz = f.z * k, da = f.a * k, t = B.translation(), q = B.rotation(), s = Math.sin(da / 2), c = Math.cos(da / 2); f.x -= dx; f.z -= dz; f.a -= da; C.x += dx; C.z += dz; C.a += da; B.setTranslation({ x: t.x + dx, y: t.y, z: t.z + dz }, true); B.setRotation({ x: q.x * c + q.z * s, y: q.y * c + q.w * s, z: q.z * c - q.x * s, w: q.w * c - q.y * s }, true); }
    me.enabled = true; me.preStep(DT); this.world.step(); me.postStep(DT); this.L += DT; this.instruments(me.telemetry, x);
    if (this.steps % HIST === 0) { this.hist.push({ l: this.L, x: me.pos.x, z: me.pos.z, yaw: me.yaw, vx: me.vel.x, vz: me.vel.z, w: me.angvel.y, C: { ...C } }); if (this.hist.length > 150) this.hist.shift(); }
  }
  moveBalls(own) {
    const n = this.robots.map(() => 0), lead = this.predicting && this.ref ? clamp(this.ref.t + this.L - this.ref.l - this.T, 0, 0.4) : 0; for (const r of this.robots) r.held.length = 0;
    for (const b of this.balls.list) {
      if (b.live || b.fresh) { // still between two samples
        const Q = b.q; let i = Q.length - 1; while (i > 0 && Q[i].t > this.T) i--; const x = Q[i], y = Q[i + 1], old = b.state; if (b.fresh && x.t > this.T + 0.5) continue;
        b.state = x.state; const who = x.who == null ? null : this.map[x.who]; b.holder = x.state === 'held' ? who : null;
        if (x.state !== 'held') { if (who !== null && (old === 'held' || b.launchedBy !== who)) b.launchTime = this.time; b.launchedBy = who; } b.at = x;
        const same = y && y.state !== 'held' && x.state !== 'held' && Math.hypot(y.x - x.x, y.y - x.y, y.z - x.z) < 15 * Math.max(0.05, y.t - x.t), inHand = y && y.state === 'held' && x.state === 'held' && y.who === x.who, k = y ? clamp((this.T - x.t) / (y.t - x.t), 0, 1) : 0, z = same || inHand ? y : x;
        const px = lerp(x.x, z.x, k), py = lerp(x.y, z.y, k), pz = lerp(x.z, z.z, k); if (same) { const g = y.t - x.t; b.vel.x = (y.x - x.x) / g; b.vel.y = (y.y - x.y) / g; b.vel.z = (y.z - x.z) / g; } else if (!y) { if (x.rest || this.T - x.t > MAX_EXTRAP) b.vel.x = b.vel.y = b.vel.z = 0; }
        const ex = y || x.state !== 'free' ? 0 : clamp(this.T - x.t, 0, MAX_EXTRAP); if (!b.fresh && x.state === 'free' && y) this.spin(b, px - b.raw.x, pz - b.raw.z);
        b.raw.x = px + b.vel.x * ex; b.raw.y = Math.max(b.r, py + b.vel.y * ex); if (py < b.r) b.raw.y = py; b.raw.z = pz + b.vel.z * ex; b.live = !!y || this.T - x.t < 0.3; b.fresh = false;
      }
      const p = b.pos, q = b.raw; if (b.state === 'held') { const r = this.robots[b.holder]; if (!r) continue; const w = rot(r.R, [q.x, q.y, q.z]); p.x = r.pos.x + w[0]; p.y = r.pos.y + w[1]; p.z = r.pos.z + w[2]; r.held.push(b); continue; }
      p.x = q.x; p.y = q.y; p.z = q.z; // balls you are pushing: show them where they will be when your robot is really there
      if (lead && own && b.state === 'free' && q.y < 0.12) { const d = Math.hypot(q.x - own.pos.x, q.z - own.pos.z), f = clamp((0.95 - d) / 0.35, 0, 1) * lead; if (f) { p.x = clamp(p.x + b.vel.x * f, -1.75, 1.75); p.z = clamp(p.z + b.vel.z * f, -1.75, 1.75); } }
    }
    for (const r of this.robots) if (r.held.length > 1) { const pt = r.spec.path?.points?.at(-1) || [0, 0.3, 0]; r.held.sort((a, b) => dist(a.raw, pt) - dist(b.raw, pt)); } // next to be shot first
  }
  spin(b, dx, dz) { const d = Math.hypot(dx, dz); if (d < 1e-5 || d > 0.1) return; const s = Math.sin(d / b.r / 2) / d, x = dz * s, z = -dx * s, w = Math.cos(d / b.r / 2), q = b.quat, a = { ...q }; q.x = w * a.x + x * a.w - z * a.y; q.y = w * a.y + z * a.x - x * a.z; q.z = w * a.z + z * a.w + x * a.y; q.w = w * a.w - x * a.x - z * a.z; }

  // ---- telling the host -----------------------------------------------------------------------------------------------
  sendInput() {
    if (this.me < 0) return; this.sinceIn += DT; if (this.sinceIn < 1 / INPUT_HZ - 1e-6) return; const c = this.robots[this.me].cmd, body = encodeInput(0, c, this.nectar); if (body === this.lastIn && this.sinceIn < INPUT_IDLE) return;
    this.lastIn = body; this.sinceIn = 0; const seq = this.inSeq = this.inSeq + 1 & 65535; this.sent.push({ seq, l: this.L }); if (this.sent.length > 60) this.sent.shift(); this.send(encodeInput(seq, c, this.nectar));
  }
  /** seconds of silence from the host */
  silence(now) { return this.heardAt == null ? 0 : now - this.heardAt; }
}
const dist = (a, p) => Math.hypot(a.x - p[0], a.y - p[1], a.z - p[2]);
