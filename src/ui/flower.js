// One button for the FLOWER: press it near one and the robot lines up, drives in gently, takes the POLLEN (or places its NECTAR) and stops by itself.
// It only writes the driver's own command, so the simulation and online play know nothing about it. A clear push on a stick wins on that axis; letting go gives everything back at once.
import { armRoom } from '../sim/robot/arm.js';
import { clamp, dist2, forward, isNectar, nectarAlliance, right, sideOf, wrap, yawTo } from '../game/geom.js';

export const REACH = 1.05, LIMIT = 4;                    // m between robot and FLOWER from which it helps; balls in CONTROL (G407)
const STAND = 0.14, STAND_TANK = 0.34;                   // m short of the FLOWER at which it lines up
const TURN = { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 }, STICK = 0.2, STICK_T = 0.15, MISS = 0.6, SKEW = 0.5; // s without a shot from here before a full robot backs out; rad
export const canEmpty = s => !!s?.flower?.extract, canPlace = s => !!s?.flower?.score;
/** NECTAR goes into a channel of its own that has no launcher: the same button lets it out at the front. */
export const dropsNectar = s => !!s?.path?.nectar && !s.path.nectar.shooter;
const nectarOn = me => dropsNectar(me.spec) && me.held.some(isNectar);
/** What the FLOWER button is called on this robot; '' = it has no use. */
export const buttonName = s => canEmpty(s) || canPlace(s) ? dropsNectar(s) ? 'FLOWER / drop NECTAR' : 'FLOWER' : dropsNectar(s) ? 'Drop NECTAR' : '';

export class FlowerAssist {
  constructor(sim, me) {
    Object.assign(this, { sim, me, job: null, done: '', was: false }); const s = me.spec, F = s.flower || {}, M = s.intake?.mouth, back = s.intake?.side === 'back', d = s.drive;
    this.tank = d?.type === 'tank'; this.vmax = 1.6;
    this.room = s.flower?.arm ? armRoom(s) - F.tip[0] + 0.006 : 0;   // m the robot has to stand back from the FLOWER for its match loader to swing down or up
    const side = t => F.side || (Math.abs(t[2]) > (s.dims?.w || 0.4) * 0.4 && Math.abs(t[2]) > Math.abs(t[0]) ? (t[2] > 0 ? 'right' : 'left') : t[0] < 0 ? 'back' : 'front');
    const tips = F.tips || [F.tip || F.pos || (M ? [M.c[0] + (back ? -1 : 1) * M.h[0], 0.04, M.c[2]] : [0.24, 0.04, 0])];
    this.tools = canEmpty(s) ? tips.map(p => ({ p, side: side(p) })) : canPlace(s) ? [F.score.tip || [0.3, 0, 0]].map(p => ({ p, side: F.score.side || side(p) })) : [];
    this.place = canPlace(s) && !canEmpty(s); this.sideways = ['left', 'right'].includes(this.tools[0]?.side); this.swing = this.sideways && this.tank; this.turns = !s.shooter?.turret?.continuous && !this.tank && !this.sideways; // cannot slide in sideways: backs in along the wall, like into a parking space
  }
  /** The FIELD is laid out anew: the job is over, whatever it had counted is gone. */
  reset() { this.job = null; this.done = this.note = ''; this.was = this.fire = false; }
  get held() { return this.me.held.length; }
  get nectar() { return this.me.held.filter(isNectar).length; }
  /** NECTAR in a FLOWER is a foul until the last 60 s (G410). */
  get early() { const m = this.sim.match; return this.place && this.nectar > 0 && m?.phase !== 'practice' && !m?.flowersOpen; }
  /** Full, in the FLOWER, and it can launch from there: it waits for Shoot */
  get waits() { return !!this.job && !this.place && this.held >= LIMIT && this.hits(this.me.cmd || {}); }
  /** Can it launch from where it stands? Then it need not leave the FLOWER to make room. With auto-aim the solution says so; whoever aims by hand decides by pressing Shoot. */
  hits(c) { return c.autoAim ? !!this.me.telemetry?.aim?.inRange && !this.askew : !!c.shoot; }
  /** A launcher whose turret does not reach round (or that has none) has to turn the whole robot: a little goes with the nose in the FLOWER, more does not. */
  get askew() { return !!this.job && Math.abs(this.skew) > SKEW; }
  /** How far from square to the FLOWER the robot has to stand for the shot */
  get skew() { const J = this.job; return wrap(this.me.yaw + (this.me.chassisErr || 0) - J.q.yaw + (J.skew || 0)); }
  /** Something for this robot to do at this FLOWER right now? */
  useful(f) {
    const m = this.sim.match; if (m?.phase === 'auto' && f.pos.x * sideOf(this.me.alliance) < 0) return false;
    if (this.place) return this.held > 0 && !this.early && f.column().length < 8;
    const b = f.bottomBall(); return (this.hits(this.me.cmd || {}) || this.held - (nectarOn(this.me) ? this.nectar : 0) < LIMIT) && !!b && !isNectar(b);   // NECTAR that it lets go of first makes room
  }
  /** Where the robot has to stand for this tool to sit on the FLOWER's axis, that side square to the wall. */
  pose(f, t, skew = 0) { const n = f.normal, yaw = yawTo(-n.x, -n.z) + TURN[t.side] + skew, a = forward(yaw), b = right(yaw); return { x: f.pos.x - t.p[0] * a.x - t.p[2] * b.x, z: f.pos.z - t.p[0] * a.z - t.p[2] * b.z, yaw: wrap(yaw) }; }
  /** The nearest FLOWER worth the button, or null. */
  find(far = REACH) {
    if (!this.tools.length) return null; const p = this.me.pos; let best = null;
    for (const f of this.sim.field.flowers || []) { const d = dist2(p.x, p.z, f.pos.x, f.pos.z), in_ = (p.x - f.pos.x) * f.normal.x + (p.z - f.pos.z) * f.normal.z; if (d > far || in_ < 0.15 || best && d >= best.d || !this.useful(f)) continue;
      const tool = this.tools.map(t => ({ t, q: this.pose(f, t) })).sort((a, b) => dist2(a.q.x, a.q.z, p.x, p.z) - dist2(b.q.x, b.q.z, p.x, p.z))[0]; best = { f, d, tool: tool.t, q: tool.q }; }
    return best;
  }
  /** Any FLOWER close by, useful or not */
  close(far = REACH, ok) { const p = this.me.pos; return (this.sim.field.flowers || []).some(f => dist2(p.x, p.z, f.pos.x, f.pos.z) < far && (!ok || ok(f))); }
  /** A full robot: the arm goes down, but never into a FLOWER, where it would pull out a fifth ball. */
  fifth(c) { return c.flower && canEmpty(this.me.spec) && this.held >= LIMIT && !(dropsNectar(this.me.spec) && this.nectar) && this.close(0.65) ? { ...c, flower: false } : c; }
  /** c: the driver's command. Returns the command to send. this.note = something to tell the driver, once. */
  drive(c, dt) {
    this.note = ''; if (!c.flower || this.me.enabled === false || this.me.tipped) { this.job = null; this.done = ''; this.fire = false; this.was = !!c.flower; return c; }
    const fresh = !this.was; this.was = true; this.fire = this.hits(c);
    if (!this.job && !this.done) { const j = this.find(); if (j) this.job = { ...j, n0: j.f.column().length, had: this.nectar > 0, t: 0, idle: 0, tries: 0, back: 0, lined: false, I: 0, seen: new Set(), out: new Map() }; else if (this.place && this.early && this.close()) { if (fresh) this.note = 'NECTAR may go into a FLOWER only in the last 60 seconds.'; return { ...c, flower: false }; } }
    if (!this.job && !this.done && nectarOn(this.me)) { const o = this.room4nectar(c); if (o) return o; }
    if (this.done) return { ...c, flower: false, intake: this.held >= LIMIT ? Math.min(0, c.intake) : c.intake };
    return this.job ? this.place ? this.put(c, dt) : this.empty(c, dt) : this.fifth(c);
  }
  /** NECTAR on board that has no room to roll out, because a FLOWER is right in front and there is nothing else to do at it: a little back. Null when it is far enough. */
  room4nectar(c) {
    const me = this.me, f = (this.sim.field.flowers || []).find(f => { const l = me.toLocal(f.pos.x, 0, f.pos.z); return l[0] > 0 && l[0] < this.tools[0]?.p[0] + 0.24 && Math.abs(l[2]) < 0.3; }); if (!f || Math.abs(c.fwd) > STICK && c.fwd < 0 || Math.hypot(c.strafe, c.turn) > STICK) return null;
    const n = f.normal; if (this.behind({ n, t: { x: -n.z, z: n.x } })) { this.done = 'done'; this.note = 'No room to back up, so the NECTAR stays on board.'; return { ...c, flower: false }; } return { ...c, fwd: -0.35, intake: Math.min(0, c.intake) };
  }
  end(note = '') { this.job = null; this.done = 'done'; this.note = note; }

  // ---- emptying ------------------------------------------------------------------------------------------------------
  empty(c, dt) {
    const J = this.job, { f } = J, me = this.me, col = f.column(), low = f.bottomBall();
    if (this.turns && c.autoAim && this.fire && Math.abs(me.chassisErr) > 0.01) { const to = this.skew; J.skew = (J.skew || 0) + clamp(to - (J.skew || 0), -1.5 * dt, 1.5 * dt); J.q = this.pose(f, J.tool, J.skew); }   // no turret, or one that does not get round that far: it stands in the FLOWER turned as the shot wants it
    const e = this.error(J.q, f); J.t += dt;
    if (dist2(me.pos.x, me.pos.z, f.pos.x, f.pos.z) > REACH + 0.35) { this.job = null; return c; }                          // the driver took it elsewhere
    const room = this.room, down = me.flowerArm >= 1, v = -(me.vel.x * e.n.x + me.vel.z * e.n.z); J.guard = false; if (J.leave !== undefined) return this.leave(c, e, dt);
    const seen = c.autoAim && !!me.telemetry?.aim?.inRange, there = J.lined && e.out < 0.1; // seen: a shot, but maybe only after a turn
    if (c.shoot && c.autoAim && !this.fire) { if (this.held && seen && there) return this.finish('', c, e, dt); /* it has to turn too far for it: out first */ c = { ...c, shoot: false, spin: true }; }   // no shot from here: only the wheel runs, and the robot does not turn towards the HIVE in the middle of the job
    if (room && nectarOn(me)) return this.shed(c, e, dt);
    // balls on their way from the FLOWER into the robot count as if they were on board, so that no fifth one follows
    for (const b of col) J.seen.add(b); for (const b of J.seen) if (!col.includes(b)) { J.seen.delete(b); if (b.state === 'free') J.out.set(b, 0); }
    const got = this.sideways ? -col.length : this.held; if (got < J.top && c.shoot) J.top = got; /* launched, not lost */ if (!(got <= J.top)) { J.top = got; J.idle = 0; J.tries = J.nudge = 0; }
    for (const [b, t] of J.out) if (b.state !== 'free' || t > 6 || col.includes(b) || dist2(b.pos.x, b.pos.z, me.pos.x, me.pos.z) > 0.45) J.out.delete(b); else J.out.set(b, t + dt);
    const way = this.sideways ? 0 : J.out.size, full = this.held + way >= LIMIT;
    // Full, but it can launch from here and there is more to take: it stays in the FLOWER, and every ball that leaves makes room for the next. A HIVE that tips is out of reach for a moment.
    J.miss = this.fire || seen && !there ? 0 : (J.miss ?? 9) + dt; const wait = this.held >= LIMIT && col.some(b => !isNectar(b)) && !(low && isNectar(low)) && J.miss < MISS; if (this.held >= LIMIT && !wait) return this.finish('Full: 4 on board', c, e, dt);
    if (!full && low && isNectar(low)) return this.finish('NECTAR is lowest in this FLOWER. It stays there.', c, e, dt);
    J.none = col.some(b => !isNectar(b)) ? 0 : (J.none || 0) + dt; if (J.none > 0.5 && !way) return this.finish('FLOWER empty', c, e, dt);
    const loose = [...J.out].find(x => x[1] > 0.5)?.[0]; if (way && loose && (full || J.none > 0.3 || J.out.get(loose) > 1.2)) { if ((J.fetch = (J.fetch || 0) + dt) > 4) { J.fetch = 0; J.out.clear(); if (J.none > 0.3) return this.finish('FLOWER empty', c, e, dt); } else return this.fetch({ ...c, flower: false, intake: this.foe() ? 0 : 1 }, c, loose, dt); }
    const at = this.swing ? J.leg === 4 : e.out < (this.sideways ? 0.065 : 0.05), nectar = dropsNectar(me.spec) && this.nectar > 0, arm = room ? down || e.out > room - 0.004 || me.flowerArm > 0.5 && !me.loaderStop : !full && (!nectar || at) && way < 2;  // down at once, up while a ball is on its way in, so that they come one by one; with NECTAR on board the flap waits until the FLOWER keeps it from rolling off
    if (room && !down) { J.guard = e.out < room + 0.05 + Math.max(0, v) * 0.3; J.hold = room + 0.012; if (this.stuckBack(e, dt)) return c; } else J.hold = wait && e.out > 0.06 ? 0.13 : 0; // Arrived full: it waits right in front until there is room, then goes in with a swing (leaning on a tall stack only wedges it). Too close for the match loader to swing down: back up just that far, lower it, then in
    // a ball that stopped between the feed gate and the wheel keeps the launcher waiting for good: the belts run back for a moment, as a driver would do it
    const top = me.path?.items?.[0]; J.stall = c.shoot && this.fire && top?.s > me.path.gate + 0.003 ? (J.stall || 0) + dt : 0; if (J.stall > 1) { J.stall = 0; J.clear = 0.12; } J.clear = Math.max(0, (J.clear || 0) - dt);
    const o = { ...c, flower: arm, intake: J.clear ? -0.5 : c.intake < 0 ? c.intake : this.sideways || wait ? 0 : this.foe() ? 0 : e.out < 0.32 && J.lined || way ? 1 : Math.max(0, c.intake) };
    if (wait) J.idle = 0; else if ((at && J.lined || col.length && !low) && (!room || down)) J.idle += dt * (low ? 1 : 2.5); if (J.idle > Math.max(1.6, (me.spec.flower.cycleS || 0) * 2.2)) { J.idle = 0; J.back = 0.45; if (++J.tries > (this.swing ? 12 : 4)) return this.finish('It does not come loose here. Try again from a little further back.', c, e, dt); } // stuck: a short step back, then in again
    if (J.back > 0) J.back -= dt; if (this.swing) return this.parkIn(o, c, e, full || J.none > 0.3, dt); return this.steer(o, c, e, dt, (full && !wait) || J.none > 0.3 ? 'stay' : J.back > 0 || room && !down && e.out < room ? this.behind(e) ? 'stay' : 'back' : 'in');
  }
  /** Done here. A match loader that lies under the FLOWER's middle ring cannot come up: back out first, then it is raised. */
  finish(note, c, e, dt) { const J = this.job; if (this.room && this.me.flowerArm >= 1 && e.out < this.room) { J.leave = 0; J.far = e.out; this.note = note; return this.leave(c, e, dt); } this.end(note); return this.drive(c, 0); }
  leave(c, e, dt) {
    const J = this.job; if (e.out > J.far + 0.004) { J.far = e.out; J.leave = 0; } else J.leave += dt; J.guard = true; const o = { ...c, flower: true, intake: this.held >= LIMIT ? Math.min(0, c.intake) : c.intake };
    if (e.out > this.room || J.leave > 1) { this.end(this.note); return this.drive(c, 0); } return this.steer(o, c, e, dt, this.behind(e) ? 'stay' : 'back');
  }
  /** A robot stands right behind this one: it is not pushed away */
  behind(e) { const p = this.me.pos, L = (this.me.spec.dims?.l || 0.42) / 2; return this.sim.robots.some(r => { if (r === this.me) return false; const x = r.pos.x - p.x, z = r.pos.z - p.z, a = x * e.n.x + z * e.n.z; return a > 0 && a < L + (r.spec?.dims?.l || 0.42) / 2 + 0.03 && Math.abs(x * e.t.x + z * e.t.z) < 0.36; }); }
  /** No way back (a wall, a robot)? Says so and gives up instead of forcing it. */
  stuckBack(e, dt) {
    const J = this.job, s = this.me.loaderStop, wait = e.out < this.room; if (!wait && !s || !(e.out < (J.far ?? -1) + 0.004)) { if (!s) J.wait = 0; J.far = e.out; } if (wait || s) J.wait = (J.wait || 0) + dt; if (J.wait < 1) return false;
    this.end(s === 'robot' ? 'A robot is in the way of the match loader.' : s === 'wall' ? 'The match loader has no room to swing down here.' : 'No room to back up, so the match loader cannot swing down.'); return true;
  }
  /** NECTAR on board rolls out as soon as the flap opens: let it go beside the FLOWER, not in front of it. */
  shed(c, e, dt) {
    const J = this.job; J.side ??= e.yaw > 0 ? -1 : 1; e.yaw = wrap(e.yaw + J.side * 0.95); J.hold = 0.3; const there = e.out > 0.24 && Math.abs(e.yaw) < 0.15; J.shed = (J.shed || 0) + dt;
    if (J.shed > 5) { this.end('The NECTAR on board is in the way. Drop it first, a little further back.'); return this.drive(c, 0); } const o = this.steer({ ...c, flower: there || this.me.flowerArm > 0.3, intake: Math.min(0, c.intake) }, c, e, dt, there ? 'stay' : e.out < 0.24 ? 'back' : 'in'); J.lined = false; return o;
  }
  /** Tank drive with the tool on its side: ahead of the FLOWER along the wall, then backwards with the tail turned in until the FLOWER sits between the wheels, then straight. */
  parkIn(o, c, e, stay, dt) {
    const J = this.job, me = this.me, q = J.q, a = forward(q.yaw), w = me.angvel?.y || 0, x = me.pos.x - q.x, z = me.pos.z - q.z, along = x * a.x + z * a.z; J.lined = J.leg === 4;
    if (J.back > 0) { J.back = 0; if (J.tries % 3 === 0) J.leg = 1; else J.nudge = J.tries % 3 === 1 ? 0.06 : -0.06; } J.leg ??= e.out < 0.06 && Math.abs(e.lat) < 0.06 && Math.abs(e.yaw) < 0.2 ? 4 : 1;
    const turnTo = (d, k = 3) => clamp(k * d - 0.2 * w + (Math.abs(d) > 0.03 && Math.abs(w) < 0.2 ? 0.1 * Math.sign(d) : 0), -1, 1); let fwd = 0, turn = 0;
    if (stay) return this.give(o, c, 0, 0, 0);
    if (J.leg === 1) { const tx = q.x + a.x * 0.48 + e.n.x * 0.15 - me.pos.x, tz = q.z + a.z * 0.48 + e.n.z * 0.15 - me.pos.z, d = Math.hypot(tx, tz); let h = wrap(yawTo(tx, tz) - me.yaw), g = 1; if (Math.abs(h) > Math.PI / 2) { h = wrap(h + Math.PI); g = -1; } if (d < 0.07 || d < 0.16 && Math.abs(h) > 0.7) J.leg = 2; else { fwd = g * clamp(1.6 * d, 0.18, 0.6) * Math.max(0, Math.cos(h)) ** 3; turn = turnTo(h); } }
    if (J.leg === 2) { turn = turnTo(e.yaw); if (Math.abs(e.yaw) < 0.08) J.leg = 3; }
    if (J.leg === 3) { const tail = 0.3 + clamp(3 * (e.out - 0.3 * Math.max(0, along) - 0.02), -0.2, 0.25); turn = turnTo(e.yaw + tail); fwd = Math.abs(e.yaw + tail) < 0.25 || along < 0.4 ? -0.55 : -0.2; if (along < 0.06) J.leg = 4; }
    if (J.leg === 4) { turn = turnTo(e.yaw); fwd = clamp(-3 * (along - (J.nudge || 0)), -0.5, 0.5); if (e.out > 0.075 && Math.abs(e.yaw) < 0.06) J.leg = 1; }
    return this.give(o, c, fwd, 0, turn);
  }
  /** The last ball rolled out but not under the roller: go and get it. */
  fetch(o, c, b, dt) {
    const J = this.job, me = this.me, M = me.spec.intake.mouth, sx = me.spec.intake.side === 'back' ? -1 : 1, a = forward(me.yaw), k = right(me.yaw), x = b.pos.x - me.pos.x, z = b.pos.z - me.pos.z, lx = (x * a.x + z * a.z) * sx, lz = x * k.x + z * k.z - M.c[2], front = Math.abs(M.c[0]) + M.h[0], off = Math.abs(lz) > Math.min(0.09, M.h[2] * 0.6), w = me.angvel?.y || 0;
    if (off) J.shy = lx < front + (J.shy ? 0.1 : 0.05); else J.shy = false; let fwd = J.shy ? -0.35 : off ? 0 : 0.3, side = off && lx > front + 0.03 ? clamp(4 * lz, -0.5, 0.5) : 0, turn = 2.6 * wrap(J.q.yaw - me.yaw) - 0.25 * w;
    if (J.away > 0) { J.away -= dt; fwd = -0.4; side = 0; } else if (!off && Math.abs((me.vel.x * a.x + me.vel.z * a.z) * sx) < 0.03) { if ((J.still = (J.still || 0) + dt) > 0.6) { J.still = 0; J.away = 0.4; } } else J.still = 0; // pinned between roller and FLOWER: a short step back frees it
    if (this.tank && off) { turn = J.shy ? 0 : clamp(-2.6 * sx * Math.atan2(lz, lx) , -0.6, 0.6); side = 0; }
    const v = me.vel, mf = (v.x * a.x + v.z * a.z) * sx, ms = v.x * k.x + v.z * k.z; J.I = clamp(J.I + (fwd - mf) * dt * 0.8, -0.2, 0.2); J.S = clamp((J.S || 0) + (side - ms) * dt * 0.8, -0.2, 0.2);
    return this.give(o, c, (fwd / this.vmax + 0.3 * (fwd - mf) + J.I) * sx, side / this.vmax + 0.3 * (side - ms) + J.S, turn);
  }
  /** The opponents' NECTAR in front of the intake: touching it with the rollers on would be a foul (G408). */
  foe() { const me = this.me, a = forward(me.yaw), b = right(me.yaw), M = me.spec.intake.mouth, sx = me.spec.intake.side === 'back' ? -1 : 1; return this.sim.balls.list.some(q => { if (q.state !== 'free' || q.pos.y > 0.15) return false; const w = nectarAlliance(q); if (!w || w === me.alliance) return false; const x = q.pos.x - me.pos.x, z = q.pos.z - me.pos.z, l = (x * a.x + z * a.z) * sx, k = x * b.x + z * b.z; return l > 0 && l < Math.abs(M.c[0]) + M.h[0] + 0.14 && Math.abs(k - M.c[2]) < M.h[2] + 0.06; }); }

  // ---- placing -------------------------------------------------------------------------------------------------------
  put(c, dt) {
    const J = this.job, { f } = J, me = this.me, e = this.error(J.q, f), d = Math.hypot(e.out, e.lat); J.t += dt;
    if (dist2(me.pos.x, me.pos.z, f.pos.x, f.pos.z) > REACH + 0.35) { this.job = null; return c; }
    if (!this.held || J.had && !this.nectar) { this.end('Placed'); return this.drive(c, 0); } if (!this.useful(f)) { this.end('This FLOWER is full'); return this.drive(c, 0); }
    J.idle = d < 0.045 ? 0 : J.idle + dt; if (J.idle > 12) { this.end('It does not fit here. Try again from a little further back.'); return this.drive(c, 0); }
    return this.steer({ ...c, intake: 0, flower: d < 0.045 && Math.abs(e.yaw) < 0.1 }, c, e, dt, 'in');
  }

  // ---- driving -------------------------------------------------------------------------------------------------------
  /** out: metres still to go towards the FLOWER, lat: metres to the side along the wall, yaw: turn still needed */
  error(q, f) { const p = this.me.pos, n = f.normal, x = p.x - q.x, z = p.z - q.z; return { n, t: { x: -n.z, z: n.x }, out: x * n.x + z * n.z, lat: -x * n.z + z * n.x, yaw: wrap(q.yaw - this.me.yaw) }; }
  steer(o, c, e, dt, way) {
    const J = this.job, me = this.me, a = forward(me.yaw), b = right(me.yaw), v = me.vel, w = me.angvel?.y || 0, stand = Math.max(this.tank ? STAND_TANK : STAND, J.hold > STAND ? J.hold : 0);
    const blocked = this.sim.robots.some(r => r !== me && dist2(r.pos.x, r.pos.z, J.q.x, J.q.z) < 0.42); J.blocked = blocked; if (blocked) way = 'stay'; // never push another robot out of the way
    const near = J.lined; J.lined = Math.abs(e.lat) < (near ? 0.055 : 0.022) && Math.abs(e.yaw) < (near ? 0.2 : 0.07);
    let turn = clamp(2.6 * e.yaw - 0.25 * w + (Math.abs(e.yaw) > 0.02 && Math.abs(w) < 0.2 ? 0.06 * Math.sign(e.yaw) : 0), -0.8, 0.8), fwd = 0, strafe = 0;
    const to = J.lined ? this.place ? -0.04 : this.sideways ? 0.045 : J.hold || (this.room ? -0.03 : 0) : stand; // m from the FLOWER to aim for
    let vn = clamp(3 * (to - e.out), J.lined ? (e.out < 0.06 ? -0.3 : -0.85) : -1.2, 0.5), vt = clamp(-3.6 * e.lat, -1, 1);
    if (way === 'back') vn = J.hold ? clamp(3.5 * (J.hold - e.out) + 0.08, 0.1, 0.5) : 0.5; if (way === 'stay') vn = vt = turn = 0;
    if (!this.tank) {
      const x = vn * e.n.x + vt * e.t.x, z = vn * e.n.z + vt * e.t.z;
      const f = x * a.x + z * a.z, s = x * b.x + z * b.z, kick = (q, k) => Math.abs(q) > 0.015 ? k * Math.sign(q) : 0, mf = v.x * a.x + v.z * a.z, ms = v.x * b.x + v.z * b.z; // friction has to be overcome before anything moves
      J.I = clamp(J.I + (f - mf) * dt * 0.8, -0.2, 0.2); J.S = clamp((J.S || 0) + (s - ms) * dt * 0.8, -0.2, 0.2); if (way === 'stay') J.I = J.S = 0;
      fwd = f / this.vmax + 0.3 * (f - mf) + J.I + kick(f, 0.04); strafe = s / this.vmax + 0.3 * (s - ms) + J.S + kick(s, 0.08);
    } else if (way !== 'stay') { // no sideways wheels: come in on a curve that ends on the line; too close for that means back out first
      const need = Math.abs(e.lat) * 1.6 + Math.abs(e.yaw) * 0.12; if (!J.lined && e.out < Math.min(0.12 + need, 0.34) && (Math.abs(e.lat) > 0.022 || Math.abs(e.yaw) > 0.12)) J.rev = true; if (J.rev && (e.out > Math.min(0.2 + 2.2 * need, 0.62) || J.lined && e.out > 0.1)) J.rev = false;
      const sd = e.lat * (J.rev ? -1 : 1), bend = clamp(3.2 * sd, -0.75, 0.75), want = wrap(J.q.yaw - this.me.yaw + bend * this.hand(e)); turn = clamp(2.8 * want - 0.25 * w + (Math.abs(want) > 0.03 && Math.abs(w) < 0.2 ? 0.1 * Math.sign(want) : 0), -0.8, 0.8);
      const go = way === 'back' || J.rev ? -0.4 : J.lined ? (e.out < 0.06 ? 0.22 : 0.4) : 0.4, vf = go * Math.max(0, Math.cos(want)) ** 4, mf = v.x * a.x + v.z * a.z; J.I = clamp(J.I + (vf - mf) * dt * 0.8, -0.2, 0.2); fwd = vf / this.vmax + 0.3 * (vf - mf) + J.I;
    }
    return this.give(o, c, fwd, strafe, turn);
  }
  /** What the driver does with the sticks wins, axis by axis. Only a push towards the FLOWER does not count for the moment in which the match loader needs room (J.guard): pushing on is what everybody does there, and it would drive the flap against the FLOWER. */
  give(o, c, fwd, strafe, turn) {
    let f = c.fwd, s = c.strafe; if (this.job?.guard) { const n = this.job.f.normal, a = forward(this.me.yaw), b = right(this.me.yaw), an = a.x * n.x + a.z * n.z, bn = b.x * n.x + b.z * n.z, to = f * an + s * bn; if (to < 0) { f -= to * an; s -= to * bn; } }
    o.fwd = Math.abs(f) > STICK ? f : clamp(fwd, -0.8, 0.8); o.strafe = Math.abs(s) > STICK ? s : clamp(strafe, -0.8, 0.8); o.turn = Math.abs(c.turn) > STICK_T ? c.turn : clamp(turn, -0.8, 0.8); return o;
  }
  /** Which way to turn so that driving forward takes the robot back towards the line. */
  hand(e) { const f = forward(this.job.q.yaw + 0.1); return f.x * e.t.x + f.z * e.t.z > 0 ? -1 : 1; }
}
/**
 * One press of the FLOWER button does the whole job, and a new push on a stick or a driving key ends it, as does a second press. Shoot does not: the robot launches while it takes. Holding the button works as well: then the sticks only correct, and
 * nothing ends before the button is let go. Without the helper there is no job, so the button only counts while it is held.
 */
export class OnePress {
  constructor() { this.reset(); }
  /** A button that is still down does not count as a new press: it has to be let go first. */
  reset() { this.mute = this.was = !!this.was; this.go = this.seen = this.pushing = false; this.t = 0; }
  /** down: the button; c: the driver's command; on: the helper is switched on. Returns whether the button counts as held. */
  step(A, dt, { down, c, on }) {
    const push = Math.hypot(c.fwd, c.strafe) > (this.pushing ? 0.12 : 0.25) || Math.abs(c.turn) > (this.pushing ? 0.08 : 0.2), fresh = push && !this.pushing; this.pushing = push; const first = down && !this.was; this.was = down;
    if (!on || !A) { this.go = this.mute = false; return down; } if (first) { if (this.go && A.job) { this.go = false; this.mute = true; } else { this.go = true; this.seen = false; this.t = 0; } } else this.t += dt;
    if (this.mute) { if (!down) this.mute = false; return false; } if (A.job) this.seen = true; if (down) return true; if (!this.go) return false;
    const drop = !A.job && !this.seen && nectarOn(A.me) && this.t < 4; if (fresh || A.done || (this.seen ? !A.job : !drop && this.t > 0.3)) this.go = false; return this.go;
  }
}
/** What the FLOWER button makes of the driver's command, once a frame. on: the helper is switched on; driving: the player drives, not the AUTO routine. Also runs in the worker (aside/engine.js). */
export function flowerCommand(A, c, dt, { on, driving }) {
  const me = A.me; if (!driving) return c; if (me.enabled === false || on) return A.drive(c, dt); if (!c.flower) return c; const o = A.fifth(c);
  return o.flower && !o.intake && canEmpty(me.spec) && me.held.length < (me.spec.path?.capacity || 4) && !A.nectar ? { ...o, intake: 1 } : o;
}
/** What to tell the driver right now: '{flower}' stands for the button. '' = nothing. */
export function flowerPrompt(A) {
  const me = A.me; if (me.enabled === false || A.job || A.done) return ''; const nectar = A.nectar > 0;
  if (A.find()) return A.place ? `Press {flower}: put ${nectar ? 'NECTAR' : 'POLLEN'} in the FLOWER` : 'Press {flower}: empty the FLOWER';
  if (dropsNectar(me.spec) && nectar) return 'Press {flower}: drop NECTAR'; return canEmpty(me.spec) && A.held >= LIMIT && A.close(0.8, f => { const b = f.bottomBall(); return b && !isNectar(b); }) ? 'Full: shoot first. Then {flower} here takes the POLLEN out' : '';
}
/** The button was pressed and there is nothing to do: say why. */
export function flowerWhy(A) {
  const s = A.me.spec, near = A.close(), stop = A.me.loaderStop; if (!A.job && stop !== 'robot' && dropsNectar(s) && A.nectar && A.me.flowerArm > 0.1 && A.close(0.5)) return 'Too close: back up a little, then the NECTAR can roll out.'; if (stop && !A.job) return stop === 'flower' ? 'Too close: back up a little, then the match loader can swing down.' : stop === 'robot' ? 'A robot is in the way of the match loader.' : 'No room here: back up, then the match loader can swing down.'; if (A.job || dropsNectar(s) && A.nectar) return ''; if (!A.tools.length) return dropsNectar(s) ? 'No NECTAR on board.' : 'This robot has no match loader, so it cannot empty a FLOWER.';
  if (!A.place && A.held >= LIMIT) return 'Full: 4 on board. Shoot first, then the match loader takes POLLEN.'; if (!near) return 'No FLOWER here. Drive up to one, then press {flower}.'; if (A.place) return A.held ? '' : 'Nothing on board to put into the FLOWER.';
  return A.find() ? '' : 'No POLLEN to take at the bottom of this FLOWER.';
}
