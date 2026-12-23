// What is worth looking at in a film: marks for the timeline, the five moments that moved the chance to win most, what a robot is doing, and two runs side by side. Headless.
import { outlook } from '../analysis/models.js';
import { cycles, volleys, teleop, phaseAt } from '../analysis/cycles.js';
import { clockAt, COLOUR } from '../analysis/analyse.js';
import { Reader, RATE } from './track.js';
import { DO } from './film.js';

export const SECONDS = 56, TOP = 5;                                // highlights: watching time in all, and how many
const near = (a, b, d) => Math.abs(a - b) <= d, S = t => Math.round(t * 100) / 100;
/** The robot that is "you", or -1: nobody is in a match of a friend or of bots alone. */
export const you = film => film.head.shared ? -1 : film.head.me;
export const station = (film, i) => i === you(film) ? 'You' : `${COLOUR[film.head.robots[i].a]} ${film.head.robots[i].slot}`;
const whom = (film, i) => i === you(film) ? 'you' : station(film, i);

/** Marks on the timeline: {t, type: 'tip'|'foul'|'warn'|'volley'|'turn'|'phase', a?, r?, text, clock}. o: report of the analysis, for the turning points. */
export function marks(film, o = null) {
  const { log } = film, l = [], put = (t, type, x) => l.push({ t: S(t), type, clock: clockAt(log, t), ...x }); let n = [0, 0];
  for (const [t, p] of log.phases) if (p > 0 && p < 5) put(t, 'phase', { text: ['', 'AUTO starts', 'Change-over', 'TELEOP starts', 'Time is up'][p], p });
  const T = teleop(log); if (T && T[1] - T[0] > 61) put(T[0] + 60, 'phase', { text: 'FLOWERS open', p: 6 });
  for (const t of log.tips) { const top = t.by.indexOf(Math.max(...t.by)), who = top >= 0 && t.by[top] * 2 > t.m ? top : -1; /* more than half of the weight, as in the analysis */ put(t.t, 'tip', { a: t.a, r: who, n: ++n[t.a], text: `TIP for ${COLOUR[t.a]}${who < 0 ? '' : `, mostly from ${whom(film, who)}`}` }); }
  for (const c of log.calls) if (c.pts || c.card) put(c.t, 'foul', { a: 1 - c.a, r: c.r, pts: c.pts, text: `${c.card ? `${String(c.card)[0].toUpperCase()}${String(c.card).slice(1)} card for` : 'Foul by'} ${c.r >= 0 ? whom(film, c.r) : COLOUR[1 - c.a]}${c.pts ? `, ${c.pts} points for ${COLOUR[c.a]}` : ''}${c.rule ? ` (${c.rule})` : ''}` });
  for (let r = 0; r < log.n; r++) for (const v of volleys(log.shots.filter(s => s.r === r))) { const k = v.list.filter(s => s.res === 'in').length; put(v.t0, 'volley', { a: log.robots[r].a, r, t1: v.t1, made: k, n: v.list.length, text: `${station(film, r)}: ${k} of ${v.list.length} in the CELL` }); }
  for (const t of o?.turns || []) put(t.t, 'turn', { d: t.d, t0: t.t0, text: t.text }); return l.sort((x, y) => x.t - y.t);
}
/** Chance of ALLIANCE a to win, second by second, not smoothed: [{t, p}] */
export function chances(film, a) { const { log } = film, out = []; for (let i = 0; i < log.S.length; i++) { if (log.S[i][1] === 5 && i < log.S.length - 1) continue; const p = outlook(log, i).p; out.push({ t: log.S[i][0], p: a ? 1 - p : p }); } return out; }

/** The most important moments, in the order of the match: [{t (focus), t0, t1, from, to (the chance before and after the change that chose it), d = to - from, a, text, clock, pivot: 'red'|'blue'|null}]. All of them together can be watched in under a minute. */
export function highlights(film, { a = film.head.robots[Math.max(0, film.head.me)].a, top = TOP, seconds = SECONDS } = {}) {
  const L = chances(film, a), { log } = film, W = 6, end = (film.end - film.t0) / RATE, tips = log.tips, all = marks(film).filter(m => m.type === 'tip' || m.type === 'foul' || m.type === 'volley'), cand = [];
  for (let i = 0; i + 1 < L.length; i++) { let j = i + 1; while (j < L.length - 1 && L[j].t - L[i].t < W) j++; const d = L[j].p - L[i].p, inside = tips.filter(t => t.t > L[i].t && t.t <= L[j].t + .5).length; cand.push({ i, j, t0: L[i].t, t1: L[j].t, d, s: Math.abs(d) + .006 * inside }); }
  cand.sort((x, y) => y.s - x.s); const out = [];
  for (const c of cand) { if (out.length >= top) break; const m = focus(film, all, c, a); if (out.some(o => near(o.t, m.t, 9))) continue; out.push({ ...m, d: c.d, from: L[c.i].p, to: L[c.j].p, s: c.s }); }
  out.sort((x, y) => x.t - y.t); let lead = 7; const cut = () => { let last = 0; for (const m of out) { m.t0 = S(Math.max(0, last, m.t - lead)); m.t1 = S(Math.min(end, m.t + 2.4)); last = m.t1; } return out.reduce((s, m) => s + runTime(m), 0); }; while (cut() > seconds && lead > 2.5) lead -= .25; return out;
}
/** What happened in a window in which the chance moved, and the second to look at. */
function focus(film, all, c, a) {
  const { log } = film, good = c.d >= 0 ? a : 1 - a, l = all.filter(m => (m.t1 ?? m.t) >= c.t0 - .5 && m.t <= c.t1 + .5), tip = l.filter(m => m.type === 'tip').sort((x, y) => (y.a === good) - (x.a === good))[0], foul = l.filter(m => m.type === 'foul' && m.a !== good && m.pts).sort((x, y) => y.pts - x.pts)[0], vol = l.filter(m => m.type === 'volley' && m.a === good && m.made).sort((x, y) => y.made - x.made)[0], miss = l.filter(m => m.type === 'volley' && m.a !== good && m.made < m.n).sort((x, y) => x.made / x.n - y.made / y.n)[0];
  const m = tip?.a === good ? tip : foul && (!vol || foul.pts >= 20) ? foul : vol || foul || tip || miss, t = m ? m.type === 'volley' ? Math.min(m.t1 + .5, m.t + 3) : m.t : Math.min(c.t1, (film.end - film.t0) / RATE - .5); return { t: S(t), type: m?.type || 'time', a: m ? m.a : good, r: m?.r ?? -1, clock: clockAt(log, t), text: m ? m.text : phaseAt(log, t) >= 4 ? 'The last balls are counted' : `${COLOUR[good]} got ahead`, pivot: m && m.type !== 'foul' ? m.a ? 'blue' : 'red' : null };
}
const smooth = u => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
/** Playback speed near a TIP at second `tip`: slow from a second before the beam hits its stop until it lies still. */
export const slowAt = (t, tip) => { const d = t - tip; return 1 - .68 * smooth((d + 1.15) / .4) * (1 - smooth((d - .45) / .45)); };
/** Seconds of watching. */
export function runTime(m) { if (m.type !== 'tip') return m.t1 - m.t0; let t = m.t0, s = 0; while (t < m.t1) { t += slowAt(t, m.t) / 30; s += 1 / 30; } return s; }

/** A jump to a mark starts this long before it (s); a new phase needs no run-up. */
export const LEAD = 3;
const landing = m => Math.max(0, m.t - (m.type === 'phase' ? .3 : LEAD));
/** The mark that Next (d = 1) or Previous (-1) goes to from second t: {at, m}, or null. Stops are ordered by where the jump lands, so both ways visit the same ones. While it plays, Previous goes past the stop that has only just begun. */
export function hopTo(marks, t, d, playing = false) {
  const l = []; for (const s of marks.map(m => ({ at: landing(m), m })).sort((a, b) => a.at - b.at)) if (!l.length || s.at - l.at(-1).at >= .5) l.push(s);
  return (d > 0 ? l.find(s => s.at > t + .05) : l.filter(s => s.at < t - (playing ? 1.2 : .05)).at(-1)) || null;
}

// ---- one robot ----------------------------------------------------------------------------------------------------------
/** What robot i is doing at second t, in three words. C: its loads (cycles()), v: its bits, r: robot of the stage. */
export function doing(log, C, r, t) {
  const p = phaseAt(log, t), v = r.act; if (p >= 4) return p === 4 ? 'Time is up' : 'Finished'; if (p === 2) return 'Waits for TELEOP'; if (p === 0) return 'Ready'; if (r.telemetry.jam) return 'Clears a jam';
  if (p === 3) for (const c of C.list) { if (t < c.from || t > c.t1 + .3) continue; if (t >= c.t0 - .15) return 'Shoots'; if (t >= c.t0 - c.wait) return 'Waits for the TIP'; if (t >= c.t0 - c.aim) return 'Aims'; if (t >= c.t0 - c.aim - c.drive) return 'Drives to the shot'; return v & DO.flower ? 'Empties a FLOWER' : r.telemetry.speed < .04 ? 'Stands still' : 'Collects'; }
  if (v & DO.shoot) return v & DO.ready ? 'Shoots' : 'Aims'; if (v & DO.flower) return 'Empties a FLOWER'; if (r.telemetry.speed < .04) return 'Stands still'; return v & DO.intake && r.held.length < 4 ? 'Collects' : 'Drives';
}
// ---- two runs side by side ------------------------------------------------------------------------------------------------
/** Robot i of a film as a ghost on the starting side of ALLIANCE a. The FIELD looks the same after half a turn, so a run from the other side is turned by 180 degrees. at(t): {x, z, yaw, done} for second t since AUTO began. */
export function ghostOf(film, i, a) { const R = new Reader(film.robots[i].pose), turn = film.head.robots[i].a !== a, T = teleop(film.log)?.[1] ?? 1e9; return { film, i, turn, at(t) { const p = R.at(Math.max(0, Math.min(film.end, film.t0 + t * RATE))); return turn ? { x: -p[0], z: -p[1], yaw: p[2] + Math.PI, done: t > T } : { x: p[0], z: p[1], yaw: p[2], done: t > T }; } }; }
/** Loads of both runs, one line each: {n, a, b, lead}: a, b = {t0, s (seconds), n, made} or null; lead: seconds the first is ahead when both have shot. */
export function sideBySide(A, i, B, j) { const f = (x, q) => cycles(x.log, q).list.map(c => ({ from: c.from, t0: c.t0, t1: c.t1, s: S(c.t1 - c.from), collect: c.collect, drive: c.drive, aim: c.aim, shoot: c.shoot, n: c.n, made: c.made })), a = f(A, i), b = f(B, j), start = [teleop(A.log)?.[0] ?? 0, teleop(B.log)?.[0] ?? 0]; return Array.from({ length: Math.max(a.length, b.length) }, (_, k) => ({ n: k + 1, a: a[k] || null, b: b[k] || null, lead: a[k] && b[k] ? S(b[k].t1 - start[1] - (a[k].t1 - start[0])) : null })); }
/** Balls in the CELL until second t. */
export const madeBy = (log, i, t) => { let n = 0; for (const s of log.shots) if (s.r === i && s.res === 'in' && (s.end ?? s.t) <= t) n++; return n; };
