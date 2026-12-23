// From a log to everything the analysis screen shows. Works in small steps, so that a phone never stops for it: for (const _ of analysis(log)) ...; the last value is the report.
// Everything said about a driver is measured in this match, compared with the trained models or with bots that drove the same robot, and needs a minimum number of cases.
import { COLS, HZ, FLAG, stateOf } from './recorder.js';
import { cycles, teleop, pose, volleys } from './cycles.js';
import { outlook, shotChance, bench, BALL } from './models.js';
import { place } from './features.js';
import { advise } from './advice.js';
import { words } from './words.js';
import { story, sources } from './story.js';
export { sources };

export const COLOUR = ['Red', 'Blue'], sum = (l, f = x => x) => l.reduce((s, x) => s + f(x), 0), median = l => { if (!l.length) return null; const s = [...l].sort((a, b) => a - b), k = (s.length - 1) / 2; return (s[Math.floor(k)] + s[Math.ceil(k)]) / 2; };
const R1 = v => v == null ? null : Math.round(v * 10) / 10, PH = ['Ready', 'AUTO', 'Change-over', 'TELEOP', 'Counting', 'Final'];
/** Match clock as the drivers see it. */
export const clockAt = (log, t) => { const p = log.phases.filter(q => q[0] <= t + .02).at(-1), left = { 1: 30, 2: 8, 3: 120 }[p?.[1]]; if (left == null) return p?.[1] >= 4 ? '0:00' : '2:30'; const s = Math.max(0, Math.ceil(left - (t - p[0]) - .02)) + (p[1] === 1 ? 120 : 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const canShow = log => !!log && log.S.length > 20 && log.phases.some(p => p[1] === 3);

/** log: needs shots as well as frames and states. me: robot to look at (default: the player's, else robot 0). keys: the player's controls by name, see controls() in story.js. */
export function* analysis(log, { me = log.me >= 0 ? log.me : 0, names = null, keys = null } = {}) {
  const a = log.robots[me].a, bot = log.robots[me].id, o = { v: 1, me, a, bot, names: names || log.robots.map(r => r.id), result: { you: log.score[a ? 'blue' : 'red'].total, opp: log.score[a ? 'red' : 'blue'].total } }; o.result.margin = o.result.you - o.result.opp;
  o.line = []; for (let i = 0; i < log.S.length; i++) { const q = outlook(log, i), r = log.S[i]; if (r[1] === 5 && i < log.S.length - 1) continue; o.line.push({ t: r[0], ph: r[1], p: a ? 1 - q.p : q.p, you: a ? q.blue : q.red, opp: a ? q.red : q.blue }); if (i % 40 === 39) yield 'line'; }
  { const q = o.line, p = q.map(l => l.p); for (let i = 1; i < q.length - 2; i++) q[i].p = (p[i - 1] + p[i] + p[i + 1]) / 3; } // three seconds together: a ball that drops in is no turning point
  const C = cycles(log, me); o.loads = C.list; o.tail = C.tail; o.T = C.T; o.time = budget(log, me, C); o.story = story(log, o); yield 'cycles';
  o.turns = turning(log, o.line, a, o.story.mine ? me : -1); yield 'turns';
  o.shots = log.shots.filter(s => s.r === me).map(s => ({ ...s, ...mirror(s, a), p: s.k ? null : shotChance(bot, s), tele: s.t >= (teleop(log)?.[0] ?? 0) })); o.heat = heat(log, me); yield 'shots';
  o.bench = { rookie: bench(bot, 'rookie'), regional: bench(bot, 'regional'), worlds: bench(bot, 'worlds') }; o.sum = numbers(log, me, o); yield 'numbers';
  o.team = log.robots.map((r, i) => ({ i, a: r.a, id: r.id, level: r.level, by: r.by, ...output(log, i) })); yield 'team';
  Object.assign(o, advise(log, o, { keys })); o.words = words(log, o); return o;
}
/** All at once, for tests and small jobs. */
export function analyse(log, opts) { const g = analysis(log, opts); for (;;) { const s = g.next(); if (s.done) return s.value; } }
/** In slices of about `ms` milliseconds between two pictures. alive(): false stops it. */
export async function analyseSoftly(log, opts, { ms = 5, alive = () => true } = {}) { const g = analysis(log, opts), rest = () => new Promise(r => setTimeout(r, 0)); for (;;) { const t = performance.now(); do { const s = g.next(); if (s.done) return s.value; } while (performance.now() - t < ms); await rest(); if (!alive()) return null; } }

const mirror = (s, a) => { const p = place(s, a); return { mx: p.x, mz: p.z }; };
/** What this robot brought in: its share of every TIP by the weight of the balls it launched. */
export function output(log, i) {
  const a = log.robots[i].a, S = log.shots.filter(s => s.r === i), T = teleop(log), own = log.tips.filter(t => t.a === a); return { shots: S.length, made: S.filter(s => s.res === 'in').length, got: log.gets.filter(g => g.r === i).length, tips: own.length, share: R1(sum(own, t => 20 * t.by[i] / (t.m || 1))), fouls: sum(log.calls.filter(c => c.r === i), c => c.pts), loads: volleys(S.filter(s => T && s.t >= T[0]), log.gets.filter(g => g.r === i)).length };
}
/** Where the seconds of TELEOP went. Without a single shot there are no loads and no "after the last shot": only driving around (free) and standing. */
function budget(log, i, C) {
  const L = C.list, move = sum(L, c => c.collect + c.drive), still = Math.min(move, sum(L, c => c.still)), q = move ? 1 - still / move : 0, end = C.tail?.s || 0, idle = Math.min(end, C.tail?.still || 0), t = L.length ? { collect: sum(L, c => c.collect) * q, drive: sum(L, c => c.drive) * q, aim: sum(L, c => c.aim - c.wait), wait: sum(L, c => c.wait), shoot: sum(L, c => c.shoot), idle: still, free: 0, end } : { collect: 0, drive: 0, aim: 0, wait: 0, shoot: 0, idle, free: end - idle, end: 0 };
  const T = teleop(log); let near = 0; if (T) for (let k = Math.ceil(T[0] * HZ); k < T[1] * HZ; k++) if (pose(log, i, k / HZ).flags & FLAG.near) near++; for (const k in t) t[k] = R1(t[k]); t.near = R1(near / HZ); return t;
}
/** Robot positions of TELEOP on a grid of 15 cm: seconds per square, x and z as on the field. */
export const CELLS = 24, WIDE = 1.8;
function heat(log, i) { const g = new Float32Array(CELLS * CELLS), T = teleop(log); if (T) for (let k = Math.ceil(T[0] * HZ); k < T[1] * HZ; k++) { const p = pose(log, i, k / HZ), x = Math.floor((p.x + WIDE) / (2 * WIDE) * CELLS), z = Math.floor((p.z + WIDE) / (2 * WIDE) * CELLS); if (x >= 0 && z >= 0 && x < CELLS && z < CELLS) g[z * CELLS + x] += 1 / HZ; } return g; }

/** The numbers that are kept to compare matches with each other. shots, made, hit: TELEOP. cell, fired, cellHit: the whole match, as bots are counted too. */
function numbers(log, i, o) {
  const L = o.loads, D = L.filter(c => !c.on), S = o.shots.filter(s => s.tele), full = D.filter(c => c.got), known = S.filter(s => s.p != null), made = S.filter(s => s.res === 'in').length, all = output(log, i);
  return { loads: L.length, driven: D.length, n: L.length ? R1(sum(L, c => c.n) / L.length) : null, small: L.filter(c => c.n <= 2).length, perBall: R1(median(full.map(c => c.collect / c.got))), drive: R1(median(full.map(c => c.drive))), aim: R1(median(D.map(c => c.aim - c.wait))), shoot: R1(median(D.filter(c => c.n > 1).map(c => c.shoot))), shots: S.length, made, hit: S.length ? Math.round(made / S.length * 1000) / 1000 : null, expect: known.length >= 6 ? Math.round(sum(known, s => s.p) / known.length * 1000) / 1000 : null,
    got: log.gets.filter(g => g.r === i && g.t >= (teleop(log)?.[0] ?? 0)).length, still: R1(sum(L, c => c.still)), speed: Math.round(sum(L, c => c.dist) / Math.max(1, sum(L, c => c.collect + c.drive - c.still)) * 100) / 100, rate: o.T ? Math.round(made * BALL / o.T * 100) / 100 : 0, idle: o.time.idle, near: o.time.near, share: all.share, cell: all.made, fired: all.shots, cellHit: all.shots ? Math.round(all.made / all.shots * 1000) / 1000 : null };
}

// ---- turning points --------------------------------------------------------------------------------------------------------------------------------------------------
const SWING = .12;                                                 // smaller moves of the chance to win are noise
/** Cuts the line into rises and falls of at least SWING and says what happened in each. */
function turning(log, line, a, you) {
  if (line.length < 5) return []; const piv = [0]; let hi = 0, lo = 0, dir = 0;
  for (let i = 1; i < line.length; i++) { if (line[i].p > line[hi].p) hi = i; if (line[i].p < line[lo].p) lo = i; if (dir >= 0 && line[hi].p - line[i].p >= SWING) { if (hi !== piv.at(-1)) piv.push(hi); dir = -1; lo = i; hi = i; } else if (dir <= 0 && line[i].p - line[lo].p >= SWING) { if (lo !== piv.at(-1)) piv.push(lo); dir = 1; hi = i; lo = i; } }
  piv.push(line.length - 1); const out = [];
  for (let k = 1; k < piv.length; k++) {
    let i = piv[k - 1], j = piv[k]; const d = line[j].p - line[i].p; if (Math.abs(d) < SWING) continue; const s = Math.sign(d); while (i < j && (line[i + 1].p - line[i].p) * s < .004) i++; while (j > i + 1 && (line[j].p - line[j - 1].p) * s < .004) j--; // only the stretch in which it really moves
    let at = i, m = 0; for (let q = i; q < j; q++) { const v = Math.abs(line[Math.min(j, q + 3)].p - line[q].p); if (v > m) { m = v; at = q; } }
    const t0 = line[i].t, t1 = line[j].t, tips = [0, 1].map(x => log.tips.filter(t => t.a === x && t.t >= t0 - 1 && t.t <= t1 + .5)), pts = [0, 1].map(x => sum(log.calls.filter(c => c.pts && c.a === x && c.t >= t0 - 1 && c.t <= t1 + .5), c => c.pts)); out.push({ t0, t1, t: line[Math.min(j, at + 1)].t, i, j, d: line[j].p - line[i].p, p: line[j].p, tips: tips.map(l => l.length), clock: clockAt(log, line[Math.min(j, at + 1)].t), text: name(log, a, s, t0, t1, tips, pts, you) });
  }
  return out.sort((x, y) => Math.abs(y.d) - Math.abs(x.d)).slice(0, 5).sort((x, y) => x.t - y.t);
}
const many = (n, w) => n === 1 ? `1 ${w}` : `${n} ${w}S`;
/** What an ALLIANCE had at time t, from the state table. */
const at = (log, t, a) => { let r = log.S[0]; for (const q of log.S) { if (q[0] > t + .02) break; r = q; } return stateOf(r).side[a]; };
const END = { park: 'parking', cell: 'what stayed in the CELL', flower: 'the FLOWERS', garden: 'the GARDEN' };
/** One stretch in words. Every branch says only what the log shows for exactly this stretch. you: number of the player's robot when the text is for that player, else -1. */
function name(log, a, s, t0, t1, tips, pts, you) {
  const good = s > 0 ? a : 1 - a, bad = 1 - good, G = COLOUR[good], B = COLOUR[bad], len = Math.round(t1 - t0), n = tips[good].length, m = tips[bad].length, who = i => i === you ? 'you' : `${COLOUR[good]} ${log.robots[i].slot}`;
  const both = !m ? '' : n === m ? 'Both made a TIP' + (n > 1 ? ` (${n} each)` : '') + ', but ' : `${B} made ${m > 1 ? m + ' TIPS' : 'a TIP'}${n ? `, ${G} ${n}` : ''}, but `, bads = m && !n ? both : `${both}${B} `; // for what the losing side did wrong
  if (pts[bad] >= 20) { const gave = `gave away ${pts[bad]} foul points`; if (n <= m) return bads + gave; if (n === 1) return `${B} ${gave}, and ${G} made a TIP`; }
  if (n > m) { const by = new Array(log.n).fill(0); for (const t of tips[good]) t.by.forEach((w, i) => { by[i] += w; }); const top = by.indexOf(Math.max(...by)); return `${many(n, 'TIP')} for ${G}${m ? `, ${m} for ${B}` : n > 1 ? ` in ${len} s` : ''}${by[top] * 2 > sum(tips[good], t => t.m) ? `, mostly from ${who(top)}` : ''}${pts[bad] >= 20 ? `. ${B} gave away ${pts[bad]} foul points` : ''}`; }
  if (t0 >= (log.phases.find(p => p[1] === 4)?.[0] ?? 1e9) - 15) { const more = Object.keys(END).filter(k => at(log, t1, good)[k] - at(log, t0, good)[k] > at(log, t1, bad)[k] - at(log, t0, bad)[k]).map(k => END[k]); return `The last seconds went to ${G}${more.length ? `: ${more.length > 1 ? more.slice(0, -1).join(', ') + ' and ' + more.at(-1) : more[0]}` : ''}`; }
  const S = [0, 1].map(x => log.shots.filter(q => log.robots[q.r].a === x && q.t >= t0 - 1.5 && q.t <= t1)), hit = S.map(l => l.filter(q => q.res === 'in').length), miss = S.map((l, x) => l.length - hit[x]), one = side => { const c = new Array(log.n).fill(0); for (const q of S[side]) if (q.res === 'in') c[q.r]++; const i = c.indexOf(Math.max(...c)); return c[i] * 2 > hit[side] && log.robots.filter(r => r.a === side).length > 1 ? `, ${c[i] === hit[side] ? 'all' : 'most'} from ${who(i)}` : ''; };
  if (hit[good] >= hit[bad] + 2) return `${both}${G} put ${hit[good]} balls into the CELL${one(good)}${hit[bad] ? `. ${B}: ${hit[bad]}` : `, ${B} none`}`; if (miss[bad] >= 3) return `${bads}missed ${miss[bad]} of ${S[bad].length} shots`;
  if (both) { const g = at(log, t1, good), b = at(log, t1, bad); return both + (!g.tipping && !b.tipping && g.load > b.load ? `${G} already had more in the next CELL` : `the chance still moved to ${G}`); }
  return len < 8 ? `${G} got away a little` : `${len} s without a TIP for ${B}`;
}
export { PH, stateOf, COLS };
