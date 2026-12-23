// One robot's match cut into loads: collect, drive, aim, shoot. Judged only from poses, pickups and shots, so bots and people are measured in the same way. Headless.
import { COLS, HZ, FLAG, HEAD, SIDE } from './recorder.js';

export const GAP = 3, HERE = 0.3, TELE = 3;                        // s between two shots that starts a new volley (as in the statistics); m around the shooting place that counts as "there"; phase number of TELEOP
const R = v => Math.round(v * 100) / 100, TIPPING = SIDE.indexOf('tipping'), W = SIDE.length;
export const phaseAt = (log, t) => { let p = 0; for (const [s, k] of log.phases) if (s <= t + 0.02) p = k; return p; };
/** Start and end of TELEOP in log time. */
export function teleop(log) { const s = log.phases.find(p => p[1] === TELE), e = log.phases.find(p => p[1] > TELE); return s ? [s[0], e ? e[0] : log.S.at(-1)?.[0] ?? s[0]] : null; }
export const pose = (log, i, t) => { const { F, n } = log, k = Math.max(0, Math.min(F.length / (n * COLS) - 1, Math.round(t * HZ))) * n * COLS + i * COLS; return { x: F[k] / 1000, z: F[k + 1] / 1000, yaw: F[k + 2] / 100, held: F[k + 3], flags: F[k + 4] }; };

export const FULL = 4;                                            // balls a robot may hold (G407)
/** Shots less than GAP seconds apart are one load. gets: pickups of the same robot. Somebody who collects while shooting fires more than a robot can hold in one go:
 *  such a row is cut at the longest pause in which a ball was picked up, until no load has more than FULL balls. on: a load that was shot on the spot, right after the one before it. */
export function volleys(shots, gets = []) {
  const v = []; for (const s of shots) { const g = v.at(-1); if (g && s.t - g.at(-1).t <= GAP) g.push(s); else v.push([s]); }
  const cut = l => {
    if (l.length <= FULL) return [l]; let k = 0, best = 0; for (let i = 1; i < l.length; i++) { const p = l[i].t - l[i - 1].t; if (p > best && gets.some(g => g.t > l[i - 1].t && g.t <= l[i].t)) { best = p; k = i; } }
    k ||= FULL; return [...cut(l.slice(0, k)), ...cut(l.slice(k))];
  };
  return v.flatMap(l => cut(l).map((q, i) => ({ t0: q[0].t, t1: q.at(-1).t, list: q, on: i ? 1 : 0 })));
}

/** All loads of robot i in TELEOP. {t0, t1, on, n, made, got, collect, drive, aim, wait, shoot, near, dist, x, z, held} with times in seconds. wait: part of aim in which the own HIVE was tipping. */
export function cycles(log, i) {
  const T = teleop(log); if (!T) return { list: [], tail: null, T: 0 }; if (log.cyc) return { ...log.cyc[i], list: log.cyc[i].list.map(c => ({ gaps: [], src: [], ...c, shots: log.shots.filter(s => s.r === i && s.t >= c.t0 && s.t <= c.t1) })), T: R(T[1] - T[0]) }; /* compact logs of the training data bring them along */ const a = log.robots[i].a, gets = log.gets.filter(g => g.r === i), V = volleys(log.shots.filter(s => s.r === i && s.t >= T[0]), gets), list = []; let from = T[0];
  for (const v of V) {
    const mine = gets.filter(g => g.t > from && g.t <= v.t0), last = mine.length ? mine.at(-1).t : from, x = v.list[0].x, z = v.list[0].z; let k = Math.round(v.t0 * HZ); const k0 = Math.round(last * HZ); while (k > k0) { const p = pose(log, i, (k - 1) / HZ); if (Math.hypot(p.x - x, p.z - z) > HERE) break; k--; }
    const arrive = Math.max(last, Math.min(v.t0, k / HZ)); let near = 0, dist = 0, still = 0, p = pose(log, i, from); for (let q = Math.round(from * HZ) + 1; q <= Math.round(v.t0 * HZ); q++) { const c = pose(log, i, q / HZ), m = Math.hypot(c.x - p.x, c.z - p.z); dist += m; if (c.flags & FLAG.near) near += 1 / HZ; if (m < 0.01 && q / HZ < arrive) still += 1 / HZ; p = c; }
    let wait = 0; for (const s of log.S) if (s[0] > arrive && s[0] <= v.t0 && s[HEAD.length + a * W + TIPPING]) wait++;
    const firsts = mine.length > 1 ? mine.slice(1).map((g, j) => g.t - mine[j].t) : [];
    list.push({ on: v.on, from: R(from), t0: v.t0, t1: v.t1, n: v.list.length, made: v.list.filter(s => s.res === 'in').length, got: mine.length, collect: R(last - from), drive: R(arrive - last), aim: R(v.t0 - arrive), wait: Math.min(wait, R(v.t0 - arrive)), shoot: R(v.t1 - v.t0), near: R(near), still: R(still), dist: R(dist), x, z, held: pose(log, i, v.t0 - 0.2).held, first: mine.length ? R(mine[0].t - from) : null, gaps: firsts.map(R), tip: log.tips.some(q => q.a === a && q.t >= v.t0 && q.t < v.t1 + 3) ? 1 : 0, src: mine.map(g => g.src), shots: v.list });
    from = v.t1;
  }
  const end = pose(log, i, T[1] - 0.1); let idle = 0, p = pose(log, i, from); for (let q = Math.round(from * HZ) + 1; q <= Math.round(T[1] * HZ); q++) { const c = pose(log, i, q / HZ); if (Math.hypot(c.x - p.x, c.z - p.z) < 0.01) idle += 1 / HZ; p = c; }
  return { list, tail: { still: R(idle), from: R(from), s: R(T[1] - from), got: gets.filter(g => g.t > from && g.t <= T[1]).length, held: end.held }, T: R(T[1] - T[0]) };
}
