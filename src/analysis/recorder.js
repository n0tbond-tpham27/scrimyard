// Match recorder: turns any match, driven by bots or people, into one compact log. Headless, reads public state and events only, changes nothing.
// Use: const rec = new Recorder(sim, { me }); per frame: for (const e of sim.drainEvents()) rec.event(e); rec.sample(); at the end: rec.finish().
// Frames of poses come 5 times a second, the state of the match once a second, balls in flight are followed 20 times a second. See docs/ANALYSIS.md.
import { compactScore } from '../modes/summary.js';

export const LOG_V = 1, HZ = 5, NEAR = 0.72;                       // NEAR: m between robot centres that counts as "a defender on you" (same as progress/observer.js)
export const COLS = 5;                                            // numbers per robot and frame: x mm, z mm, yaw 1/100 rad, balls on board, flags
export const FLAG = { on: 1, near: 2, shoot: 4, spin: 8, locked: 16, range: 32, intake: 64, jam: 128, flower: 256 };
export const PHASE = ['pre', 'auto', 'transition', 'teleop', 'settle', 'post', 'practice'];
/** What became of a shot. 0 is a hit; the order is the priority of the explanation. */
export const RES = ['in', 'rim', 'low', 'high', 'left', 'right', 'blocked', 'tipping', 'wrong', 'theirs', 'open'];
/** Where a ball was picked up. */
export const SRC = ['floor', 'wall', 'corner', 'garden', 'loading', 'flower', 'spill'];
/** One row of the state table: these, then SIDE for red, then SIDE for blue. */
export const HEAD = ['t', 'phase', 'rem', 'floorRed', 'floorBlue', 'fl0', 'fl1', 'fl2', 'fl3'];
export const SIDE = ['total', 'auto', 'tip', 'cell', 'garden', 'park', 'flower', 'fouls', 'load', 'up', 'tipping', 'tips', 'nectar', 'allow', 'free'];
const STEP = 0.05, FRAME = 1 / HZ, FLIGHT = 3, R2 = v => Math.round(v * 100) / 100, R3 = v => Math.round(v * 1000) / 1000, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export class Recorder {
  /** me: index of the player's robot, or -1 when only bots play. info: anything worth keeping with the log (seed, balance, kind ...). */
  constructor(sim, { me = -1, ...info } = {}) {
    const n = sim.robots.length; Object.assign(this, { sim, me, info, n, last: -9, nextS: 0, t0: null, over: false });
    this.F = new Int16Array(1000 * (n * COLS)); this.nf = 0; this.S = []; this.shots = []; this.gets = []; this.tips = []; this.calls = []; this.more = []; this.phases = [];
    this.fly = []; this.latest = new Map(); this.inside = []; this.inFlower = new Map(); this.spill = new Map(); this.load = { red: null, blue: null }; this.nearAt = new Float64Array(n).fill(-99);
  }
  get t() { return this.t0 === null ? 0 : this.sim.time - this.t0; }
  ball(id) { for (const b of this.sim.balls.list) if (b.id === id) return b; return null; }

  // ---- while the match runs --------------------------------------------------------------------------------------------
  event(e) {
    const { sim } = this, i = e.robot ?? e.index ?? -1, r = sim.robots[i];
    if (e.type === 'phase') { if (e.phase === 'auto' || this.t0 === null && e.phase !== 'pre') this.t0 = e.t; this.phases.push([R2(e.t - (this.t0 ?? e.t)), PHASE.indexOf(e.phase)]); return; }
    if (this.t0 === null) return; const t = R2(e.t - this.t0);
    if (e.type === 'shot' && r) this.shot(e, r, i, t);
    else if (e.type === 'intake' && r) this.got(e, r, i, t);
    else if (e.type === 'hiveTip') this.tipped(e, t);
    else if (e.type === 'foul') this.calls.push({ t, rule: e.rule, a: e.alliance === 'red' ? 0 : 1, r: i, pts: e.points || 0, text: e.text || '' });
    else if (e.type === 'warning' || e.type === 'card') this.calls.push({ t, rule: e.rule, a: e.alliance === 'red' ? 0 : 1, r: i, pts: 0, text: e.text || '', [e.type]: e.color || 1 });
    else if (e.type === 'humanNectar') this.more.push([t, 'nectar', e.alliance === 'red' ? 0 : 1]);
    else if (e.type === 'place') this.more.push([t, 'place', i, e.kind === 'pollen' ? 0 : 1]);
    else if (e.type === 'eject' || e.type === 'righted') this.more.push([t, e.type, i]);
    else if (e.type === 'pin') this.more.push([t, 'pin', e.pinner, e.pinned, e.count]);
  }
  shot(e, r, i, t) {
    const h = this.sim.field.hives[r.alliance], s = h.upSide, o = h.opening(), dx = r.pos.x - o.center.x, dz = r.pos.z - o.center.z, tel = r.telemetry || {}, sol = tel.aim?.solution, b = this.ball(e.ball), l = b && h.toLocal(b.pos);
    const shot = { t, r: i, k: e.kind === 'pollen' ? 0 : 1, x: R3(r.pos.x), z: R3(r.pos.z), up: s, v: R2(Math.hypot(r.vel.x, r.vel.z)), d: R3(Math.hypot(dx, dz)), ang: Math.round(Math.atan2(dx * s, dz * s) * 573) / 10, // 0 = straight in front of the opening, + = to the right of it seen from the CELL
      load: R3(h.load()), tip: h.state === 'tipping' ? 1 : 0, near: this.sim.time - this.nearAt[i] < 1 ? 1 : 0, w: R2(Math.abs(r.angvel?.y || 0)), ok: sol ? sol.ok ? 1 : 0 : -1, err: Math.round((tel.aim?.yawError || 0) * 573) / 10, auto: r.cmd?.autoAim ? 1 : 0, res: 'open', end: null };
    this.shots.push(shot); this.latest.set(e.ball, shot);
    if (b) this.fly.push({ shot, id: e.ball, h, s, C: h.H.cell, d: l.z * s - h.H.cell.zOpen, x: l.x, y: l.y, p: { ...b.pos }, v: null, at: this.sim.time, born: e.t, side: r.pos.z * s < 0.3 /* not in front of the open CELL */, why: shot.tip ? 'tipping' : null });
  }
  got(e, r, i, t) {
    const b = this.ball(e.ball), x = b ? b.pos.x : r.pos.x, z = b ? b.pos.z : r.pos.z, H = this.sim.fieldBounds?.half || 1.7938, wx = H - Math.abs(x), wz = H - Math.abs(z), Z = this.sim.field.zones, inZ = q => x > q.minX - 0.12 && x < q.maxX + 0.12 && z > q.minZ - 0.12 && z < q.maxZ + 0.12, f = this.inFlower.get(e.ball), sp = this.spill.get(e.ball);
    const src = f && this.sim.time - f[1] < 1.6 ? 'flower' : sp !== undefined && this.sim.time - sp < 5 ? 'spill' : inZ(Z.garden.red) || inZ(Z.garden.blue) ? 'garden' : Math.max(wx, wz) < 0.35 ? 'corner' : inZ(Z.loading.red) || inZ(Z.loading.blue) ? 'loading' : Math.min(wx, wz) < 0.17 ? 'wall' : 'floor';
    this.gets.push({ t, r: i, k: e.kind === 'pollen' ? 0 : 1, x: R3(x), z: R3(z), src, ...(src === 'flower' ? { f: f[0] } : {}) });
  }
  tipped(e, t) {
    const a = e.alliance, L = this.load[a] || { by: new Array(this.n).fill(0), other: 0, n: 0, m: 0 };
    this.tips.push({ t, a: a === 'red' ? 0 : 1, by: L.by.map(R3), other: R3(L.other), n: L.n, m: R3(L.m) }); this.load[a] = null; for (const id of L.ids || []) this.spill.set(id, this.sim.time);
  }
  /** Call as often as you like; it does its work 20 times a second of match time. */
  sample() {
    const { sim } = this, now = sim.time, m = sim.match, ph = PHASE.indexOf(m.phase); if (this.t0 === null || this.over || now - this.last < STEP - 1e-6) return; this.last = now;
    const inn = this.inside; inn.length = 0;
    for (const a of ['red', 'blue']) {
      const h = sim.field.hives[a], c = h.contents(); for (const b of c) inn.push(b.id, a === 'red' ? 0 : 1);
      if (h.state !== 'tipping') this.load[a] = null; else if (!this.load[a]) this.load[a] = this.weigh(c);        // what was in the CELL when it began to move
    }
    if (this.fly.length) this.follow(now, inn);
    for (let k = 0; k < inn.length; k += 2) { const s = this.latest.get(inn[k]); if (s && s.res !== 'in' && inn[k + 1] === (sim.robots[s.r].alliance === 'red' ? 0 : 1) && this.ball(inn[k])?.launchedBy === s.r) { s.res = 'in'; s.end = R2(this.t); } } // in the CELL is in the CELL, also after a long way round: the same count as the statistics
    // Frame k belongs to second k / HZ, whatever the rhythm of the pictures: at 50 pictures a second "0.2 s after the last one" would be 0.24 s, and half a minute wrong at the end of a match.
    const t = now - this.t0; if (t >= this.nf * FRAME - 1e-6) { this.stacks(now); do this.frame(now); while (t >= this.nf * FRAME - 1e-6); }
    if (t >= this.nextS - 1e-6) { this.nextS = Math.floor(t + 1e-6) + 1; this.state(ph, m); }
    if (m.phase === 'post') this.over = true;
  }
  weigh(c) { const L = { by: new Array(this.n).fill(0), other: 0, n: c.length, m: 0, ids: c.map(b => b.id) }; for (const b of c) { L.m += b.m; if (b.launchedBy != null && L.by[b.launchedBy] !== undefined) L.by[b.launchedBy] += b.m; else L.other += b.m; } return L; }
  /** Where does each launched ball cross the plane of the opening it was meant for? */
  follow(now, inn) {
    const G = 9.81; let k = 0;
    for (const f of this.fly) {
      const s = f.shot, b = this.ball(f.id), at = b ? inn.indexOf(b.id) : -1, own = this.sim.robots[s.r].alliance === 'red' ? 0 : 1; let done = !b || b.state !== 'free' || now - f.born > FLIGHT;
      if (at >= 0 && at % 2 === 0 && s.res !== 'in') { const mine = inn[at + 1] === own; s.res = mine ? 'in' : 'theirs'; s.end = R2(now - this.t0); f.inAt = now; if (!mine) done = true; }
      if (s.res === 'in') { if (at < 0 && b && f.h.state !== 'tipping' && f.h.upSide === f.s && !s.out) { s.out = 1; done = true; } else if (now - f.inAt > 1.2 || f.h.state === 'tipping') done = true; if (!done) this.fly[k++] = f; continue; }
      if (b && !f.why) {
        if (f.h.state === 'tipping' || f.h.upSide !== f.s) f.why = 'tipping';
        else {
          const l = f.h.toLocal(b.pos), d = l.z * f.s - f.C.zOpen, dt = now - f.at, p = b.pos;
          if (f.v && dt > 0 && dt < 0.12) { const ex = f.p.x + f.v.x * dt - p.x, ey = f.p.y + f.v.y * dt - G * dt * dt - p.y, ez = f.p.z + f.v.z * dt - p.z; if (Math.hypot(ex, ey, ez) > 0.08 + 0.5 * dt) f.why = Math.min(d, f.d) > 0.22 ? p.y < 0.1 ? 'low' : 'blocked' : 'rim'; } // not where a flying ball would be: it hit something
          if (d <= 0 && f.d > 0) { const u = f.d / (f.d - d), x = f.x + (l.x - f.x) * u, y = f.y + (l.y - f.y) * u, r = b.r * 0.6, C = f.C, roof = C.yRidge - Math.abs(x) * (C.yRidge - C.yWallTop) / C.xHalf; // the crossing decides, unless it had hit something out in the field before
            if (f.why !== 'blocked') f.why = y > roof - r && Math.abs(x) < C.xHalf + 0.1 ? 'high' : y < C.yFloor + r ? 'low' : Math.abs(x) > C.xHalf - r ? x * f.s > 0 ? 'right' : 'left' : 'rim'; }
          else if (!f.why && p.y < 0.12 && now - f.born > 0.3) f.why = 'low';
          if (dt > 0) f.v = { x: (p.x - f.p.x) / dt, y: (p.y - f.p.y) / dt, z: (p.z - f.p.z) / dt };
          f.p = { x: p.x, y: p.y, z: p.z }; f.d = d; f.x = l.x; f.y = l.y; f.at = now;
        }
      }
      if (!done && b && b.pos.y < 0.1 && now - f.born > 0.3) done = true;                                          // on the TILES: it will not go in any more
      if (done) { s.res = f.side && f.why !== 'tipping' ? 'wrong' : f.why || 'rim'; s.end = R2(now - this.t0); } else this.fly[k++] = f;
    }
    this.fly.length = k;
  }
  frame(now) {
    const { sim, n } = this, w = n * COLS, o = this.nf * w; if (o + w > this.F.length) { const F = new Int16Array(this.F.length * 2); F.set(this.F); this.F = F; } const F = this.F;
    for (let i = 0; i < n; i++) {
      const r = sim.robots[i], c = r.cmd || {}, T = r.telemetry || {}, k = o + i * COLS; let f = r.enabled ? 1 : 0;
      for (const q of sim.robots) if (q.alliance !== r.alliance && Math.hypot(q.pos.x - r.pos.x, q.pos.z - r.pos.z) < NEAR) { f |= 2; this.nearAt[i] = now; }
      if (c.shoot) f |= 12; else if (c.spin) f |= 8; if (T.aim?.locked) f |= 16; if (T.aim?.inRange) f |= 32; if (c.intake > 0) f |= 64; if (T.jam) f |= 128; if (c.flower) f |= 256;
      F[k] = Math.round(r.pos.x * 1000); F[k + 1] = Math.round(r.pos.z * 1000); F[k + 2] = Math.round(wrap(r.yaw) * 100); F[k + 3] = r.held.length; F[k + 4] = f;
    }
    this.nf++;
  }
  stacks(now) { for (const f of this.sim.field.flowers) for (const b of f.column()) { const e = this.inFlower.get(b.id); if (e) { e[0] = f.id; e[1] = now; } else this.inFlower.set(b.id, [f.id, now]); } }
  state(ph, m) {
    const { sim } = this; let fr = 0, fb = 0, nr = 0, nb = 0; for (const b of sim.balls.list) if (b.state === 'free') { if (b.kind === 'nectarRed') nr++; else if (b.kind === 'nectarBlue') nb++; else if (b.pos.y < 0.1) b.pos.x < 0 ? fr++ : fb++; }
    const fl = [0, 0, 0, 0]; sim.field.flowers.forEach((f, i) => { fl[i] = f.column().length; }); const row = [R2(this.t), ph, isFinite(m.remaining) ? R2(m.remaining) : 0, fr, fb, ...fl];
    for (const a of ['red', 'blue']) { const s = m.score[a], h = sim.field.hives[a], u = m.humans?.[a] || {}; row.push(s.total, s.auto.leave + s.auto.park + s.auto.tip, s.tele.tip, s.tele.cell, s.tele.garden, s.tele.park, s.tele.flower + s.tele.flowerBottom, s.foulsFor, R3(h.load()), h.upSide, h.state === 'tipping' ? 1 : 0, s.tips, (u.nectarLeft || 0) + (u.returned || 0), u.allowance || 0, a === 'red' ? nr : nb); }
    this.S.push(row);
  }

  // ---- afterwards ---------------------------------------------------------------------------------------------------------
  /** The log: plain data, ready for analyse(), pack() or JSON. */
  finish() {
    const { sim, n } = this, m = sim.match, w = n * COLS; if (this.t0 !== null && m.phase === 'post') this.state(5, m); for (const f of this.fly) if (f.shot.res !== 'in') { f.shot.res = f.why || 'open'; f.shot.end ??= R2(this.t); } this.fly.length = 0; this.over = true;
    return { v: LOG_V, ...this.info, me: this.me, n, hz: HZ, robots: sim.robots.map(r => ({ id: r.spec.id, ...(r.spec.variant ? { variant: r.spec.variant } : {}), a: r.alliance === 'red' ? 0 : 1, slot: r.slot, by: r.controller, ...(r.controller === 'bot' ? { level: r.bot?.level, style: r.bot?.style } : {}) })),
      phases: this.phases, F: this.F.slice(0, this.nf * w), S: this.S, shots: this.shots, gets: this.gets, tips: this.tips, calls: this.calls, more: this.more, score: { red: compactScore(m.score.red), blue: compactScore(m.score.blue) }, done: m.phase === 'post' };
  }
}

// ---- one string per match, for storage ------------------------------------------------------------------------------------
const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', D = Object.fromEntries([...B].map((c, i) => [c, i]));
/** Whole numbers as differences to the row before, 5 bits per character: straight driving costs one character per number. */
export function squeeze(get, rows, cols) { let s = ''; for (let c = 0; c < cols; c++) { let p = 0; for (let r = 0; r < rows; r++) { const v = get(r, c); let d = v - p; p = v; d = d < 0 ? -d * 2 - 1 : d * 2; while (d > 31) { s += B[d & 31 | 32]; d = Math.floor(d / 32); } s += B[d]; } } return s; }
export function* unsqueeze(s) { let i = 0; while (i < s.length) { let v = 0, f = 1, c; do { c = D[s[i++]]; if (c === undefined) throw Error('damaged'); v += (c & 31) * f; f *= 32; } while (c > 31 && i <= s.length); yield v & 1 ? -(v + 1) / 2 : v / 2; } }
export function pack(log) {
  const { F, S, ...rest } = log, w = log.n * COLS, sw = S[0]?.length || 0; return JSON.stringify({ ...rest, fn: F.length / w, f: squeeze((r, c) => F[r * w + c], F.length / w, w), sn: S.length, sw, s: squeeze((r, c) => Math.round(S[r][c] * 1000), S.length, sw) });
}
/** The log again, or null when the text is damaged. */
export function unpack(text) {
  try {
    const { fn, f, sn, sw, s, ...rest } = JSON.parse(text); if (rest.v !== LOG_V || !(rest.n > 0 && rest.n < 9) || !(fn >= 0 && fn < 20000) || !(sn >= 0 && sn < 4000) || sw !== HEAD.length + 2 * SIDE.length) return null; const w = rest.n * COLS, F = new Int16Array(fn * w), S = Array.from({ length: sn }, () => new Array(sw));
    let i = 0, p = 0; for (const v of unsqueeze(f)) { const k = i % fn; p = k ? p + v : v; F[k * w + (i - k) / fn] = p; i++; } if (i !== fn * w) return null; i = 0; for (const v of unsqueeze(s)) { if (i >= sn * sw) return null; const k = i % sn; p = k ? p + v : v; S[k][(i - k) / sn] = p / 1000; i++; } if (i !== sn * sw) return null; return { ...rest, F, S };
  } catch { return null; }
}
/** Named view of a state row: {t, phase, rem, ..., side:[{total,...},{...}]} */
export function stateOf(row) { const o = { side: [{}, {}] }; HEAD.forEach((k, i) => { o[k] = row[i]; }); for (const a of [0, 1]) SIDE.forEach((k, i) => { o.side[a][k] = row[HEAD.length + a * SIDE.length + i]; }); return o; }
