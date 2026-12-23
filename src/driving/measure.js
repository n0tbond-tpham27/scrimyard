// How somebody drives, as numbers. Each measure: what is counted, over how many cases, the seconds it cost against what the robot can do, and the moments to look at. Definitions in docs/DRIVING.md, tested with bots of known habits (src/driving/check.mjs).
import { read, legs, lying, taken, median, quant, sum, DT, MOVE, FAR, DO, RATE } from './legs.js';
import { least, BRAKE } from './plan.js';
import { shotChance } from '../analysis/models.js';
import { HEAD, SIDE } from '../analysis/recorder.js';
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), R2 = v => v == null ? null : Math.round(v * 100) / 100, hyp = Math.hypot;
export const SLOW = .35, HOP = .45, SHARE = .7, SPOT = 1.45, BRAKE_ZONE = .9; // m/s below which a robot creeps, s to line up with a ball, share of the top speed kept on a short hop, |z| of the usual shooting place, m before the goal in which braking is looked at

/** film -> numbers of one robot, in slices: the last value is {s, L, C, m}. m: name -> {v (the number itself), n (cases), secs (lost), at: [seconds of the log, worst first], ...}. null when TELEOP is missing. */
export function* measure(film, me, spec, fd) {
  const s = read(film, me, spec, fd); if (!s) return null; yield 'read'; const { L, C, gets } = legs(s); yield 'legs';
  const m = {}, top = s.f.top, U = L.filter(l => l.clean), far = U.filter(l => l.best >= FAR), moving = far.filter(l => l.secs - l.still > .2), worst = (l, f) => [...l].sort((a, b) => f(b) - f(a)), cruise = Math.max(.5, .8 * (quant(Array.from(s.v).filter(v => v > .3), .75) || 1)); m.drives = L.length; m.top = R2(top); m.dist = R2(sum(L, l => l.driven)); m.fast = R2(quant(Array.from(s.v), .95));
  // ---- 1 routes
  { const l = far, d = sum(l, x => x.driven), b = sum(l, x => x.best), bad = l.filter(x => x.extra > .4 && x.driven > 1.3 * x.best); m.direct = { v: d ? b / d : null, n: l.length, secs: sum(l, x => Math.max(0, x.extra - .06 * x.best) / cruise), bad: bad.length, more: sum(bad, x => x.extra), at: worst(bad, x => x.extra).map(x => x.t0), legs: worst(bad, x => x.extra) }; }
  m.back = yield* turnedBack(s, L.filter(l => l.free && l.best >= FAR)); yield 'back'; m.lanes = lanes(s, far); m.weave = weave(s, far); yield 'routes';
  // ---- 2 speed
  { const l = moving, p = sum(l, x => least(x.driven, top, s.v[x.i], s.v[x.j])), t = sum(l, x => x.secs - x.still); m.pace = { v: t ? p / t : null, n: l.length, secs: Math.max(0, t - p) }; for (const k of ['ball', 'shot', 'park']) { const q = l.filter(x => x.kind === k); m.pace[k] = q.length >= 2 ? sum(q, x => least(x.driven, top, s.v[x.i], s.v[x.j])) / sum(q, x => x.secs - x.still) : null; m.pace[k + 'N'] = q.length; } }
  { const l = far.filter(x => x.best >= .9), r = l.map(x => { let v = 0; for (let i = x.i; i <= x.j; i++) if (s.v[i] > v) v = s.v[i]; const d = x.driven, can = Math.min(top, Math.sqrt((2 * d + s.v[x.i] ** 2 / 2.6 + s.v[x.j] ** 2 / BRAKE) / (1 / 2.6 + 1 / BRAKE))); return { q: v / can, x, v }; }); m.peak = { v: median(r.map(x => x.q)), n: l.length, secs: 0, at: r.sort((a, b) => a.q - b.q).slice(0, 4).map(q => q.x.t0) }; }
  { const l = far.filter(x => x.best >= .8), r = l.map(x => upTo(s, x)).filter(x => x); m.launch = { v: median(r.map(x => x.t)), n: r.length, never: l.length - r.length, secs: 0 }; }
  m.brake = braking(s, far, top); m.stops = stops(s, C); m.creep = creep(s, C); m.after = afterShots(s, C); m.bumps = bumps(s, gets); yield 'speed';
  // ---- 3 smoothness
  m.hands = handwork(s); m.jerk = jerk(s, far); m.spin = spinStill(s, far); m.side = sideways(s, U); m.over = overshoot(s, L, C); m.again = secondTry(s, L); m.aim = aiming(s, C); yield 'smooth';
  // ---- 4 decisions
  yield* choices(s, L, C, m); m.part = partLoads(s, C, m); yield 'part'; m.place = places(s, C, m, cruise); m.react = react(s, C); yield 'react';
  // ---- 5 pressure, 6 the best version
  m.press = pressure(s, L, C, top); m.best = bestQuarter(far, s); m.near = R2(sum(s.near, x => x) * DT); m.active = Math.max(30, s.t1 - s.t0 - (C.tail?.s || 0)); m.tele = s.log.shots.filter(q => q.r === me && q.t >= s.t0 && q.res === 'in').length; m.loads = C.list.length; Object.assign(m, area(s, C, gets)); return { s, L, C, gets, m };
}

/** Drove away from the place he ended at by 0.6 m or more, with no opponent beside him while he did: a detour of the head, not of the route. */
function* turnedBack(s, far) {
  const at = []; let n = 0; for (const l of far) { if (++n % 3 === 0) yield 'back'; if (l.secs < 1.2) continue; const R = s.roads(l.i, l.j), end = R.spot({ x: s.x[l.j], z: s.z[l.j] }); let lo = Infinity, li = l.i, best = null; for (let i = l.i; i <= l.j; i += 3) { const d = R.far(R.spot({ x: s.x[i], z: s.z[i] }), end); if (d < lo) { lo = d; li = i; } else if (d - lo > .6 && (!best || d - lo > best.d)) best = { d: d - lo, i: li, j: i }; } if (best) for (let i = Math.max(l.i, best.i - 10); i <= best.j; i++) if (s.near[i]) { best = null; break; } if (best) { let q = best.j; const dEnd = lo; at.push({ t: s.t(best.i), d: best.d, secs: Math.min(l.secs, 2 * (q - best.i) * DT), i: best.i, at0: s.t(best.i), leg: l }); } }
  at.sort((a, b) => b.d - a.d); return { v: at.length, n: far.length, secs: sum(at, x => x.secs), at: at.map(x => x.t), more: sum(at, x => x.d), list: at };
}
/** From one side of the HIVES to the other (across the line z = 0): on the red side, between the foot bars, on the blue side. Seen from the driver's own station: own, middle, far. */
function lanes(s, far) {
  const lane = x => { x *= s.a ? 1 : -1; return x > .6 ? 0 : x > -.6 ? 1 : 2; }, other = []; let whole = 0; // drives that ended at the other side, and those of them where the shortest free way went by another lane
  for (const l of far) { const z0 = s.z[l.i], z1 = s.z[l.j]; if (z0 * z1 >= 0 || Math.min(Math.abs(z0), Math.abs(z1)) < .3) continue; whole++; let x = 0; for (let q = l.i; q < l.j; q++) if (s.z[q] < 0 !== s.z[q + 1] < 0) x = s.x[q]; const R = s.roads(l.i, l.j), W = R.way(R.spot({ x: s.x[l.i], z: z0 }), R.spot({ x: s.x[l.j], z: z1 })), k = W.findIndex((p, q) => q && p.z < 0 !== W[q - 1].z < 0); if (k < 1) continue; const a = W[k - 1], b = W[k]; if (lane(a.x + (b.x - a.x) * a.z / (a.z - b.z)) !== lane(x) && l.extra > .25) other.push(l); }
  const n = [0, 0, 0], at = [[], [], []]; let side = 0, cross = null; for (let i = 1; i < s.n; i++) { if (s.z[i - 1] < 0 !== s.z[i] < 0) cross = { x: s.x[i], i }; const now = s.z[i] > .3 ? 1 : s.z[i] < -.3 ? -1 : 0; if (now && now !== side) { if (side && cross) { const k = lane(cross.x); n[k]++; at[k].push(s.t(cross.i)); } side = now; } }
  const k = n.indexOf(Math.max(...n)), all = n[0] + n[1] + n[2]; return { v: all ? n[k] / all : null, n: all, k, by: n, whole, other: other.length, secs: 0, at: other.length ? other.map(l => l.t0) : at[k] };
}
/** Bends to the left and to the right in turn, 20 degrees and more each, per 10 m. A detour round something has one or two. */
function weave(s, far) {
  let m = 0, n = 0, extra = 0; const at = []; for (const l of far) { if (l.best < .8) continue; const c = []; let i = l.i; while (i < l.j) { let j = i + 1, d = 0; while (j < l.j && (d = hyp(s.x[j] - s.x[i], s.z[j] - s.z[i])) < .16) j++; if (d >= .16) c.push([Math.atan2(s.z[j] - s.z[i], s.x[j] - s.x[i]), i]); i = j; } let dir = 0, turn = 0, k = 0; for (let q = 1; q < c.length; q++) { const e = wrap(c[q][0] - c[q - 1][0]); if (Math.sign(e) === Math.sign(turn) || Math.abs(e) < .06) turn += e; else turn = e; if (Math.abs(turn) > .35 && Math.sign(turn) !== dir) { if (dir) k++; dir = Math.sign(turn); } } m += l.driven; n += k; if (k >= 2) { at.push({ t: l.t0, k }); extra += l.extra; } }
  return { v: m > 5 ? n / m * 10 : null, n: far.length, count: n, secs: 0, extra, at: at.sort((a, b) => b.k - a.k).map(x => x.t) };
}
/** Seconds from a standing start to 70 % of what the robot can reach. */
function upTo(s, l) { let i = l.i; while (i < l.j && s.v[i] < .15) i++; if (i > l.i + 1 / DT * 3 || s.v[l.i] > .4) return null; const v = .7 * s.f.top; for (let q = i; q <= l.j; q++) if (s.v[q] >= v) return { t: (q - i) * DT }; return null; }
/** The last 0.9 m before a goal against braking as late as the TILES allow. */
function braking(s, far, top) {
  const r = []; for (const l of far) { if (l.best < 1) continue; let i = l.j, d = 0; while (i > l.i && d < BRAKE_ZONE) { i--; d += hyp(s.x[i + 1] - s.x[i], s.z[i + 1] - s.z[i]); } let v = 0; for (let q = l.i; q <= i; q++) v = Math.max(v, s.v[q]); if (v < .4) continue; let still = 0; for (let q = i; q < l.j; q++) if (s.v[q] < MOVE) still++; const t = (l.j - i - still) * DT, can = least(d, Math.max(v, s.v[l.j]), Math.min(v, s.v[i] + .4), s.v[l.j]); r.push({ t: l.t0, late: t - can, kind: l.kind, l }); }
  const b = r.filter(x => x.late > .45); return { v: median(r.map(x => x.late)), n: r.length, bad: b.length, secs: sum(r, x => Math.max(0, x.late - .3)), at: b.sort((p, q) => q.late - p.late).map(x => x.l.t1 - 1.5) };
}
/** Standing for 0.6 s or more with nothing to wait for: not at the shooting place, not at a FLOWER, not held up, not at the end. */
function stops(s, C) {
  const busy = C.list.map(c => [c.t0 - c.aim - .25, c.t1 + .35]), end = C.tail ? Math.max(C.tail.from + .1, s.t1 - 6) : s.t1 - 6, wait = t => busy.some(b => t >= b[0] && t <= b[1]), out = [], home = q => s.t(q) > (C.tail?.from ?? 1e9) && part9(s, s.x[q], s.z[q]) === 0 && s.x[q] * (s.a ? 1 : -1) > 1.2; let i = 0; // home: parked early
  while (i < s.n) { if (s.v[i] >= MOVE || Math.abs(s.w[i]) > .4) { i++; continue; } let j = i; while (j < s.n && s.v[j] < MOVE && Math.abs(s.w[j]) <= .4) j++; let ok = 0, from = null; for (let q = i; q < j; q++) { const t = s.t(q); if (!wait(t) && t < end && !s.near[q] && s.doing(q, DO.on) && !s.doing(q, DO.flower) && !s.doing(q, DO.jam) && !blocked(s, q) && !home(q)) { ok++; from ??= t; } } if (ok * DT >= .6) out.push({ t: from, secs: ok * DT, x: s.x[i], z: s.z[i], shot: C.list.some(c => c.t1 > s.t(i) - .7 && c.t1 < s.t(j)) }); i = j; }
  const l = out.filter(o => !o.shot); return { v: l.length, n: l.length, secs: sum(l, x => x.secs), at: [...l].sort((a, b) => b.secs - a.secs).map(x => x.t), list: l };
}
/** Driving slower than a slow walk (0.06 to 0.35 m/s) for 0.6 s and more at a time: not at the shooting place, not at a FLOWER, not beside an opponent, not while turning. Braking and starting pass through this in a quarter of a second. */
function creep(s, C) {
  const busy = C.list.map(c => [c.t0 - c.aim - .25, c.t1 + .35]), out = [], end = C.tail ? Math.max(C.tail.from + .1, s.t1 - 6) : s.t1 - 6; let i = 0; while (i < s.n) { if (s.v[i] >= SLOW) { i++; continue; } let j = i, n = 0; const t = s.t(i); while (j < s.n && s.v[j] < SLOW) { const u = s.t(j); if (s.v[j] >= MOVE && Math.abs(s.w[j]) < .7 && u < end && !s.near[j] && s.doing(j, DO.on) && !s.doing(j, DO.flower) && !s.doing(j, DO.jam) && !busy.some(b => u >= b[0] && u <= b[1])) n++; j++; } if (n * DT >= .6) out.push({ t, secs: n * DT }); i = j; }
  return { v: sum(out, x => x.secs), n: out.length, secs: sum(out, x => x.secs), at: [...out].sort((a, b) => b.secs - a.secs).map(x => x.t), list: out };
}
/** Pushing against something: the drive stick is pressed, the robot does not move. Only known when the hands were filmed. */
function blocked(s, i) { if (!s.hands) return false; const p = push(s, i); return p != null && p > .3; }
/** How far the drive stick is pushed at index i, 0 to 1. */
export function push(s, i) { const h = s.hands; if (!h) return null; const k = s.k(i); let lo = 0, hi = h.K.length; if (!hi || h.K[0] > k) return null; while (hi - lo > 1) { const m = lo + hi >> 1; if (h.K[m] <= k) lo = m; else hi = m; } return Math.min(1, hyp(h.X[lo], h.Z[lo])); }
/** The sticks themselves, in TELEOP: full: share of the pushing time with the drive stick (nearly) all the way; both: share of the turning time in which he also drove; swings: times the drive stick moved to a direction 45 degrees and more away without a rest. */
function handwork(s) {
  if (!s.hands) return null; const h = s.hands, a = s.k(0), b = s.k(s.n - 1); let push = 0, full = 0, turn = 0, both = 0, swings = 0, dir = null, rest = 0;
  for (let i = 0; i < h.K.length; i++) { const k0 = Math.max(a, h.K[i]), k1 = Math.min(b, h.K[i + 1] ?? b); if (k1 <= k0) continue; const t = (k1 - k0) / RATE, p = hyp(h.X[i], h.Z[i]), w = Math.abs(h.T[i]) > .2; if (p > .2) { push += t; if (p > .9) full += t; const d = Math.atan2(h.Z[i], h.X[i]); if (dir !== null && rest < .3) { if (Math.abs(wrap(d - dir)) > Math.PI / 4) { swings++; dir = d; } } else dir = d; rest = 0; } else rest += t; if (w) { turn += t; if (p > .2) both += t; } }
  return push > 10 ? { full: full / push, both: turn > 3 ? both / turn : null, swings, push, turn } : null;
}
/** From the last ball of a load to driving again, without the time in which he turned: that is `spin`. */
function afterShots(s, C) { const r = []; C.list.forEach((c, q) => { const next = C.list[q + 1], stop = next ? next.on ? 0 : next.t0 : s.t1 - 8; if (c.t1 > stop - 2) return; let i = s.at(c.t1), near = 0; if (s.v[i] > .3) return; const a = i; let stood = 0; while (i < s.n - 1 && s.v[i] < .3 && (i - a) * DT < 8) { near += s.near[i]; if (Math.abs(s.w[i]) < .7) stood++; i++; } if (near * DT > .3) return; r.push({ t: c.t1, secs: stood * DT }); }); return { v: median(r.map(x => x.secs)), n: r.length, secs: sum(r, x => Math.max(0, x.secs - .5)), at: [...r].sort((a, b) => b.secs - a.secs).map(x => x.t), list: r }; }
/** gets: his pickups. Sudden stops: 0.7 m/s gone within a tenth of a second is no braking, it is a wall, a bar or another robot. */
function bumps(s, gets) {
  const out = [], e = s.f.ext, H = s.S.half; let quiet = -9; const P = (i, j) => hyp(s.x[j] - s.x[i], s.z[j] - s.z[i]) / DT / (j - i);
  for (let i = 3; i < s.n - 3; i++) { const v = P(i - 2, i), u = P(i + 1, i + 3); if (v - u < .7 || s.t(i) - quiet < 1 || s.doing(i, DO.flower) || gets.some(g => g.t > s.t(i) - .4 && g.t < s.t(i) + .6)) continue; /* pressing a ball against the wall is how one gets it */ const c = Math.cos(s.yaw[i]), q = Math.sin(s.yaw[i]); let wall = 9, bar = 9, bot = 9; for (const [a, b] of [[e.x1, e.z0], [e.x1, e.z1], [e.x0, e.z1], [e.x0, e.z0]]) { const x = s.x[i] + a * c + b * q, z = s.z[i] - a * q + b * c; wall = Math.min(wall, H - Math.abs(x), H - Math.abs(z)); }
    for (const [bx, bz, hx, hz] of s.S.bars) bar = Math.min(bar, hyp(Math.max(0, Math.abs(s.x[i] - bx) - hx), Math.max(0, Math.abs(s.z[i] - bz) - hz)) - e.radius); for (let r = 0; r < s.N; r++) if (r !== s.me) bot = Math.min(bot, hyp(s.all[r][0][i] - s.x[i], s.all[r][1][i] - s.z[i]));
    const what = bot < .52 ? 'robot' : wall < .06 ? 'wall' : bar < .02 ? 'bar' : null; if (!what) continue; quiet = s.t(i); out.push({ t: s.t(i), what, v, x: s.x[i], z: s.z[i] }); }
  const l = out.filter(b => b.what !== 'robot'); return { v: l.length, n: l.length, robots: out.length - l.length, secs: l.length * .5, at: [...l].sort((a, b) => b.v - a.v).map(x => x.t), list: out };
}
/** The robot turns to and fro while it drives: changes of the turning direction of 25 degrees a second and more to both sides, per second of driving. */
function jerk(s, far) { let n = 0, t = 0; const at = []; for (const l of far) { let dir = 0, k = 0, d = 0; for (let i = l.i; i < l.j; i++) { if (s.v[i] < .25) continue; d++; const w = s.w[i]; if (Math.abs(w) > .45 && Math.sign(w) !== dir) { if (dir) k++; dir = Math.sign(w); } } n += k; t += d * DT; if (k >= 3) at.push({ t: l.t0, k }); } return { v: t > 6 ? n / t : null, n: far.length, count: n, secs: 0, at: at.sort((a, b) => b.k - a.k).map(x => x.t) }; }
/** Turning on the spot in the middle of a drive, where the robot could have turned while it drove. */
function spinStill(s, far) { let t = 0, turn = 0, all = 0; const at = []; for (const l of far) { let d = 0; for (let i = l.i; i < l.j; i++) { const w = Math.abs(s.w[i]); if (w > .3) all += w * DT; if (w > .7 && s.v[i] < .18) { d++; turn += w * DT; } } if (d * DT > .3) at.push({ t: l.t0, d }); t += d * DT; } return { v: all > 3 ? turn / all : null, n: at.length, of: far.length, secs: t, at: at.sort((a, b) => b.d - a.d).map(x => x.t) }; }
/** Share of the metres driven at more than 30 degrees to the robot's own long axis. */
function sideways(s, L) { let a = 0, d = 0; for (const l of L) for (let i = l.i; i < l.j; i++) { if (s.v[i] < .3) continue; const x = s.x[i + 1] - s.x[i], z = s.z[i + 1] - s.z[i], m = hyp(x, z), e = wrap(Math.atan2(-z, x) - s.yaw[i]); d += m; if (Math.abs(Math.sin(e)) > .5) a += m; } return { v: d > 8 ? a / d : null, n: L.length, secs: 0, tank: s.f.tank }; }
/** Past the shooting place and back again, with no opponent beside him. */
function overshoot(s, L, C) {
  const out = []; let n = 0; for (const l of L) {
    if (l.kind !== 'shot' || l.best < FAR) continue; n++; const c = C.list[l.load], e = s.at(c.t0), X = s.x[e], Z = s.z[e], D = i => hyp(s.x[i] - X, s.z[i] - Z); let lo = Infinity, inn = -1, most = 0; for (let i = l.i; i < e; i++) { const d = D(i); if (most && d > most) most = d; if (most) continue; if (d < lo) { lo = d; inn = i; } else if (lo < .35 && d - lo > .3) most = d; } if (!most) continue;
    let back = inn, foe = 0; for (let q = inn; q < e; q++) if (D(q) > Math.max(lo, .22)) back = q; for (let q = inn; q <= back; q++) foe += s.near[q]; if (!foe) out.push({ t: s.t(inn), secs: (back - inn) * DT, d: most, x: X, z: Z }); }
  return { v: n ? out.length / n : null, n, bad: out.length, secs: sum(out, x => x.secs), at: out.sort((a, b) => b.secs - a.secs).map(x => x.t), list: out };
}
/** Close to a ball, away from it again, and back: it needed a second try. */
function secondTry(s, L) { const out = []; let n = 0; for (const l of L) { if (l.kind !== 'ball' || !l.clean || l.secs < .8) continue; n++; let inn = -1, away = false; const X = s.x[l.j], Z = s.z[l.j]; for (let i = l.i; i < l.j; i++) { const d = hyp(s.x[i] - X, s.z[i] - Z); if (inn < 0) { if (d < .25 && i > l.i + 4) inn = i; else if (d < .25) inn = -2; } else if (d > .42) away = true; if (inn === -2 && d > .42) inn = -1; } if (inn >= 0 && away) out.push({ t: s.t(inn), secs: (l.j - inn) * DT, x: X, z: Z }); } return { v: n ? out.length / n : null, n, bad: out.length, secs: sum(out, x => x.secs), at: out.sort((a, b) => b.secs - a.secs).map(x => x.t), list: out }; }
/** The seconds at the shooting place: still rolling, turning, waiting with everything ready, trigger pressed but no ball yet. Without the time in which the HIVE tipped. */
function aiming(s, C) {
  const r = []; for (const c of C.list) { if (c.on || c.wait > 0 || c.aim < .05) continue; const a = s.at(c.t0 - c.aim), b = s.at(c.t0); let fire = b; while (fire > a && s.doing(fire - 1, DO.shoot)) fire--; const p = { roll: 0, turn: 0, hold: 0, spin: (b - fire) * DT, t: s.t(a) }; for (let i = a; i < fire; i++) p[s.v[i] > .12 ? 'roll' : Math.abs(s.w[i]) > .3 ? 'turn' : 'hold'] += DT; r.push(p); }
  const f = k => median(r.map(x => x[k])); return { v: median(r.map(x => x.roll + x.turn + x.hold + x.spin)), n: r.length, roll: f('roll'), turn: f('turn'), hold: f('hold'), spin: f('spin'), secs: sum(r, x => Math.max(0, x.hold - .3)), at: [...r].sort((x, y) => y.hold - x.hold).map(x => x.t) };
}

// ---- decisions ------------------------------------------------------------------------------------------------------------------------------
/** Price of a ball beyond the way to it, in seconds: at a wall, in a corner, next to a robot. */
function price(s, i, q) { const H = s.S.half, x = H - Math.abs(q.x), z = H - Math.abs(q.z); let p = Math.max(x, z) < .15 ? 1.5 : Math.min(x, z) < .12 ? .6 : 0; for (let r = 0; r < s.N; r++) if (r !== s.me && hyp(s.all[r][0][i] - q.x, s.all[r][1][i] - q.z) < .4) p += 2.5; return p; }
const hop = (s, d) => HOP + d / (SHARE * s.f.top);
/** Which way up the own HIVE is at second t: +1 = CELL towards the audience. */
const upAt = (s, t) => { const c = HEAD.length + s.a * SIDE.length + SIDE.indexOf('up'); let u = 1; for (const r of s.log.S) { if (r[0] > t) break; u = r[c]; } return u; };
/** At every ball: how long until as many balls as he then collected are on board and at the shooting place, starting with his ball, against the best start. Both by the same rules, so only the choice counts. */
function* choices(s, L, C, m) {
  const out = []; let n = 0, near = 0; m.pick = { v: null, n: 0, secs: 0, at: [], list: out };
  for (let q = 0; q < L.length; q++) {
    const l = L[q]; if (l.kind !== 'ball' || l.g.k || !l.clean || l.g.src === 'flower' || l.load < 0 || l.secs < .5) continue; const B = lying(s, l.i), id = taken(s, l.g.t), mine = B.find(b => b.b === id); if (!mine || B.length < 3 || hyp(mine.x - l.g.x, mine.z - l.g.z) > .35) continue;
    let more = 0; for (let p = q + 1; p < L.length && L[p].load === l.load && L[p].kind === 'ball'; p++) more++; const depth = Math.min(3, more), R = s.roads(l.i, l.i), up = upAt(s, C.list[l.load].t0), goal = R.spot({ x: (s.a ? 1 : -1) * .324, z: up * SPOT }), at = R.spot({ x: s.x[l.i], z: s.z[l.i] }), P = B.map(b => ({ ...b, sp: R.spot(b), c: price(s, l.i, b) })), D = P.map(() => new Float32Array(P.length).fill(-1)), way = (a, b) => D[a][b] < 0 ? D[a][b] = D[b][a] = R.far(P[a].sp, P[b].sp) : D[a][b], home = P.map(p => R.far(p.sp, goal)), first = P.map(p => R.far(at, p.sp));
    const rest = (a, k, used, cap) => { if (!k) return home[a] / (SHARE * s.f.top); let best = Infinity; const o = []; for (let b = 0; b < P.length; b++) if (!used.includes(b)) o.push([hop(s, way(a, b)) + P[b].c, b]); o.sort((x, y) => x[0] - y[0]); for (const [t, b] of o.slice(0, cap)) { const v = t + rest(b, k - 1, [...used, b], cap - 1); if (v < best) best = v; } return best; };
    const plan = a => hop(s, first[a]) + P[a].c + rest(a, Math.min(depth, P.length - 1), [a], 3), me = B.indexOf(mine), mineT = plan(me); let best = mineT, bi = me; for (let a = 0; a < P.length; a++) { if (a === me || hop(s, first[a]) + P[a].c >= best) continue; const v = plan(a); if (v < best) { best = v; bi = a; } }
    n++; const lost = mineT - best; if (first.every((d, a) => a === me || d >= first[me] - .05)) near++; out.push({ t: l.t0, lost, x: mine.x, z: mine.z, bx: P[bi].x, bz: P[bi].z, far: first[me], bfar: first[bi], i: l.i }); if (n % 4 === 0) yield 'pick';
  }
  out.sort((a, b) => b.lost - a.lost); const bad = out.filter(o => o.lost > .8); m.pick = { v: n ? sum(out, o => o.lost) / n : null, n, bad: bad.length, nearest: n ? near / n : null, secs: sum(out, o => Math.max(0, o.lost - .15)), at: bad.sort((a, b) => b.lost - a.lost).map(o => o.t), list: out }; yield 'picked';
}
/** Left with room on board although one more ball would have cost less time than a ball costs him on average. */
function partLoads(s, C, m) {
  const D = C.list.filter(c => !c.on && c.got), balls = sum(C.list, c => c.n), per = balls ? (C.list.at(-1).t1 - s.t0) / balls : null, out = []; let n = 0; if (!per) return { v: null, n: 0, secs: 0, at: [] };
  for (const c of C.list) { if (c.on || c.t0 > s.t1 - 18) continue; const held = Math.max(c.n, c.held), t = c.t0 - c.aim - c.drive; n++; if (held >= s.f.cap || c.tip) continue; const i = s.at(t), R = s.roads(i, i), at = R.spot({ x: s.x[i], z: s.z[i] }), goal = R.spot({ x: c.x, z: c.z }), straight = R.far(at, goal); let used = [], cur = at, saved = 0, k = held; while (k < s.f.cap) { let best = null; for (const b of lying(s, i)) { if (used.includes(b.b)) continue; const p = R.spot(b), e = HOP + (R.far(cur, p) + R.far(p, goal) - R.far(cur, goal)) / (SHARE * s.f.top) + price(s, i, b); if (!best || e < best.e) best = { e, b, p }; } if (!best || best.e > .75 * per) break; saved += per - best.e; if (!used.length) used.first = best; used.push(best.b.b); cur = best.p; k++; } if (used.length) out.push({ t, held, room: used.length, saved, e: used.first.e, x: s.x[i], z: s.z[i], bx: used.first.b.x, bz: used.first.b.z }); }
  return { v: n ? out.length / n : null, n, bad: out.length, per, secs: sum(out, o => o.saved), at: [...out].sort((a, b) => b.saved - a.saved).map(o => o.t), list: out };
}
/** Shooting places that lie further away than one that is just as good. */
function places(s, C, m, cruise) {
  const bot = s.log.robots[s.me].id, out = []; let n = 0; for (const c of C.list) { if (c.on || !c.got || c.drive < .3) continue; const q = c.shots[0], p0 = shotChance(bot, { d: q.d, ang: q.ang, v: 0, load: q.load }); if (p0 == null) continue; n++; const i = s.at(c.t0 - c.aim - c.drive), R = s.roads(i, i), at = R.spot({ x: s.x[i], z: s.z[i] }), used = R.far(at, R.spot({ x: c.x, z: c.z })), sx = s.a ? 1 : -1, ox = c.x - q.d * Math.sin(q.ang * Math.PI / 180) * q.up, oz = q.up * .456; let best = used, bx = c.x, bz = c.z;
    for (let ang = -75; ang <= 75; ang += 15) for (let d = .8; d <= 2.2; d += .2) { const r = ang * Math.PI / 180, x = sx * .324 + d * Math.sin(r), z = oz + q.up * d * Math.cos(r); if (Math.abs(x) > 1.52 || Math.abs(z) > 1.52) continue; const p = shotChance(bot, { d, ang, v: 0, load: q.load }); if (p == null || p < p0 - .02) continue; const g = hyp(s.x[i] - x, s.z[i] - z); if (g >= best || s.all.some(([X, Z], r) => r !== s.me && hyp(X[i] - x, Z[i] - z) < .6)) continue; const f = R.far(at, R.spot({ x, z })); if (f < best) { best = f; bx = x; bz = z; } } out.push({ t: c.t0 - c.aim - c.drive, more: used - best, x: c.x, z: c.z, bx, bz, i }); }
  const bad = out.filter(o => o.more > .5); return { v: n ? sum(out, o => o.more) / n : null, n, bad: bad.length, secs: sum(out, o => Math.max(0, o.more - .15)) / cruise, at: bad.sort((a, b) => b.more - a.more).map(o => o.t), list: out };
}
/** The own HIVE begins to tip while he stands beside it with nothing left to shoot there: how long until he drives. */
function react(s, C) {
  const out = []; for (const q of s.log.tips) { if (q.a !== s.a || q.t < s.t0 + 2 || q.t > s.t1 - 8) continue; let k = s.film.t0 + q.t * RATE; const ang = x => s.hive.at(x)[0]; const lim = k - 7 * RATE; let still = 0; k -= .3 * RATE; while (k > lim && still < 4) { still = Math.abs(ang(k) - ang(k - 6)) < .012 ? still + 1 : 0; k -= 6; } const t = (k + 24 - s.film.t0) / RATE, i = s.at(t); if (s.v[i] > .15 || Math.abs(Math.abs(s.x[i]) - .324) > 1.6 || s.x[i] * (s.a ? 1 : -1) < -1 || Math.abs(s.z[i]) > 1.75) continue; const last = s.log.shots.filter(x => x.r === s.me && x.t > t && x.t < t + 3).at(-1), a = last ? s.at(last.t) : i; let j = a, near = 0; while (j < s.n - 1 && s.v[j] < .3 && (j - a) * DT < 8) { near += s.near[j]; j++; } if (near * DT > .3) continue; out.push({ t: s.t(a), secs: (j - a) * DT }); }
  return { v: median(out.map(x => x.secs)), n: out.length, secs: sum(out, x => Math.max(0, x.secs - .5)), at: [...out].sort((a, b) => b.secs - a.secs).map(x => x.t), list: out };
}

// ---- pressure, and the driver against himself -----------------------------------------------------------------------------------------------
/** The same numbers in hard moments and in all others: {name: {hard: [share of the possible speed per drive], easy: [...], hit: [made, shots], hitEasy: [made, shots]}} */
function pressure(s, L, C, top) {
  const D = L.filter(l => l.best >= FAR && !(l.g?.src === 'flower') && l.secs > .3).map(l => ({ l, e: Math.min(1.1, l.least / Math.max(.05, l.secs)) })), S = s.log.shots.filter(q => q.r === s.me && q.t >= s.t0), col = HEAD.length + s.a * SIDE.length, foe = HEAD.length + (1 - s.a) * SIDE.length, row = t => { let r = s.log.S[0]; for (const q of s.log.S) { if (q[0] > t) break; r = q; } return r; };
  const missed = C.list.filter(c => c.made * 2 <= c.n && c.n > 1).map(c => c.t1), fouls = s.log.calls.filter(c => c.r === s.me && c.pts).map(c => c.t), soon = (l, t, d) => l.some(x => t >= x - .05 && t < x + d);
  const when = { defended: (t, u) => { let n = 0; const i = s.at(t), j = s.at(u); for (let q = i; q <= j; q++) n += s.near[q]; return n / (j - i + 1) > .4; }, miss: t => soon(missed, t, 12), foul: t => soon(fouls, t, 15), behind: t => { const r = row(t); return r[col] - r[foe] <= -20; }, late: t => t > s.t1 - 30 }, o = {};
  for (const k in when) { const f = when[k], h = D.filter(d => f(d.l.t0, d.l.t1)), e = D.filter(d => !f(d.l.t0, d.l.t1)), hs = S.filter(q => f(q.t - .5, q.t)), es = S.filter(q => !f(q.t - .5, q.t)), made = l => l.filter(q => q.res === 'in').length; o[k] = { hard: h.map(d => R2(d.e)), easy: e.map(d => R2(d.e)), hit: [made(hs), hs.length], hitEasy: [made(es), es.length], at: h.sort((a, b) => a.e - b.e).map(d => d.l.t0) }; } return o;
}
/** His own quickest quarter of drives. e: time the way takes at least / time he took. */
function bestQuarter(far, s) { const l = far.filter(x => x.kind !== 'park' && x.secs > .3).map(x => ({ e: Math.min(1.1, x.least / x.secs), x })).sort((a, b) => b.e - a.e); if (l.length < 8) return null; const q = l[Math.floor(l.length / 4)].e, mid = median(l.map(x => x.e)); return { n: l.length, best: q, mid, secs: sum(l, ({ e, x }) => Math.max(0, x.secs - x.least / Math.max(e, q))), top: l.slice(0, 3).map(y => y.x), low: l.slice(-3).map(y => y.x), kinds: ['ball', 'shot'].map(k => { const g = l.filter(y => y.x.kind === k).map(y => y.e); return g.length >= 4 ? { k, n: g.length, best: quant(g, .75), mid: median(g) } : null; }).filter(Boolean) }; }
/** FIELD in nine parts seen from the driver's station: 0 to 2 the own third from left to right, 3 to 5 the middle, 6 to 8 the far third. */
export const part9 = (s, x, z) => { const e = s.a ? -1 : 1, d = x * e, r = z * e; return (d < -.6 ? 0 : d < .6 ? 3 : 6) + (r < -.6 ? 0 : r < .6 ? 1 : 2); };
/** Where the time went: secs in each ninth, balls that lay there on average, first ball after each load (own side or far side, same end or other end as the shot), and a small map of 12 by 12 squares. */
function area(s, C, gets) {
  const secs = new Array(9).fill(0), balls = new Array(9).fill(0), grid = new Array(144).fill(0); let n = 0; for (let i = 0; i < s.n; i++) { secs[part9(s, s.x[i], s.z[i])] += DT; const c = v => Math.max(0, Math.min(11, Math.floor((v + 1.8) / .3))), e = s.a ? -1 : 1; grid[c(s.x[i] * e) * 12 + c(s.z[i] * e)] += DT; if (i % 100 === 50) { n++; for (const b of lying(s, i)) balls[part9(s, b.x, b.z)]++; } }
  const next = [0, 0, 0, 0, 0, 0]; for (const c of C.list) { const g = gets.find(g => g.t > c.t1 && g.t < c.t1 + 12); if (!g || !c.shots.length) continue; const d = g.x * (s.a ? -1 : 1), up = Math.sign(c.shots[0].z) || 1; next[(d < -.6 ? 0 : d < .6 ? 1 : 2) + (g.z * up > 0 ? 0 : 3)]++; } return { ninth: secs.map(R2), lay: balls.map(b => R2(b / Math.max(1, n))), next, grid };
}
/** All at once, for tests. */
export function measured(...a) { const g = measure(...a); for (;;) { const r = g.next(); if (r.done) return r.value; } }
