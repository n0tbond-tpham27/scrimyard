// What happened in a match, for one robot, as plain facts, and whom a text is about. Decided once, here: the headline, the advice, the praise and the screens all read these facts,
// so a sentence appears only when it is true for this match and two pages cannot contradict each other. Headless. Checked by test/analysis-words.test.mjs.
import { verdict } from '../shared/verdict.js';
import { COLS, HZ, FLAG } from './recorder.js';
import { teleop } from './cycles.js';
const sum = (l, f = x => x) => l.reduce((s, x) => s + f(x), 0), COLOUR = ['Red', 'Blue'];
export const WHOLE = 100, FEW = 4, MOVED = 1, GUARD = 32;           // s of TELEOP from which a match counts as a whole one; loads that a habit needs at least; m below which a robot "did not move"; s next to opponents that are more than chance

/** How far the robot drove in TELEOP, and who looked for contact: metres driven towards the nearest opponent while next to it, and metres that opponent drove towards this robot. */
export function moves(log, me) {
  const T = teleop(log), { F, n } = log, w = n * COLS, o = { dist: 0, mine: 0, theirs: 0 }; if (!T) return o; const last = Math.min(F.length / w - 1, Math.floor(T[1] * HZ));
  for (let k = Math.ceil(T[0] * HZ); k < last; k++) {
    const r = k * w, p = r + me * COLS, dx = F[p + w] - F[p], dz = F[p + w + 1] - F[p + 1], m = Math.hypot(dx, dz) / 1000; if (m >= .01) o.dist += m; if (!(F[p + 4] & FLAG.near)) continue;
    let q = -1, d = Infinity; for (let i = 0; i < n; i++) if (log.robots[i].a !== log.robots[me].a) { const c = r + i * COLS, e = Math.hypot(F[c] - F[p], F[c + 1] - F[p + 1]); if (e < d) { d = e; q = c; } } if (q < 0 || !d) continue;
    const x = (F[q] - F[p]) / d, z = (F[q + 1] - F[p + 1]) / d; o.mine += Math.max(0, dx * x + dz * z) / 1000; o.theirs += Math.max(0, -(F[q + w] - F[q]) * x - (F[q + w + 1] - F[q + 1]) * z) / 1000;
  } return o;
}
/** Points by source for red and blue. */
export function sources(log) { const f = s => ({ 'AUTO': s.auto, 'TIPS in TELEOP': 20 * (s.tips - s.tipsAuto), 'left in the CELL': s.cell, 'FLOWERS': s.flower, 'GARDEN': s.garden, 'parking': s.park, 'fouls of the others': s.fouls }); return [f(log.score.red), f(log.score.blue)]; }

/** o: the report so far (me, a, loads, tail, time, T). play: what this robot did in TELEOP:
 *  'cut' the match was stopped early, 'still' never moved, 'none' no shot, 'missed' shots but no hit, 'few' fewer than FEW loads, 'normal'. */
export function story(log, o) {
  const { me, a } = o, r = log.robots[me], S = [log.score.red, log.score.blue], own = S[a], opp = S[1 - a], C = log.calls.filter(c => c.r === me), red = C.filter(c => c.card === 'red').at(-1) || null, T = teleop(log), M = moves(log, me);
  const count = l => ({ shots: l.length, made: l.filter(s => s.res === 'in').length }), mine = log.shots.filter(s => s.r === me), late = T ? mine.filter(s => s.t >= T[0]) : [], got = log.gets.filter(g => g.r === me && T && g.t >= T[0]), secs = T ? T[1] - T[0] : 0, near = o.time?.near || 0;
  const v = verdict({ you: own.total, opp: opp.total, card: red }), clean = own.total - own.fouls - opp.total + opp.fouls, src = sources(log), up = own.total >= opp.total ? 1 : -1, gap = Object.keys(src[0]).map(k => [k, src[a][k], src[1 - a][k]]).sort((x, y) => up * (y[1] - y[2] - x[1] + x[2]))[0];
  const s = { me, a, mine: me === log.me, name: `${COLOUR[a]} ${r.slot}`, us: COLOUR[a], them: COLOUR[1 - a], ...v, you: own.total, opp: opp.total, margin: own.total - opp.total, red: red && { rule: red.rule, text: red.text }, calls: C.length,
    fouls: own.fouls, gave: opp.fouls, without: clean, byFouls: Math.sign(clean) !== Math.sign(own.total - opp.total), gap: gap && (gap[1] - gap[2]) * up > 0 ? { name: gap[0], own: gap[1], opp: gap[2] } : null,
    secs: Math.round(secs), all: count(mine), tele: count(late), got: got.length, flower: got.filter(g => g.src === 'flower').length, placed: log.more.filter(m => m[1] === 'place' && m[2] === me && T && m[0] >= T[0]).length, dist: M.dist, near, loads: o.loads.length };
  s.guard = near >= GUARD && M.mine > M.theirs && o.loads.length < 6;  // it went to the opponents, not they to it (defending bots 1.1 to 2.2 times, defended ones 0.5 to 0.9)
  s.flowers = !!s.placed || s.flower > 0 && s.flower * 2 >= s.got;   // busy with FLOWERS
  s.play = secs < WHOLE ? 'cut' : !late.length ? M.dist < MOVED ? 'still' : 'none' : !s.tele.made ? 'missed' : o.loads.length < FEW ? 'few' : 'normal'; return s;
}

// ---- whom a text is about --------------------------------------------------------------------------------------------------------------------------------------------
/** Fills {You}, {you}, {Your}, {your}, {were}, {s}, {robot}, {Robot}, {Team}, {team}: "You" for the player's own robot, otherwise "Blue 1" and "it". */
export function voice(s) {
  const W = s.mine ? { You: 'You', you: 'you', Your: 'Your', your: 'your', were: 'were', s: '', robot: 'your robot', Robot: 'Your robot', Team: 'Your ALLIANCE', team: 'your ALLIANCE' } : { You: s.name, you: 'it', Your: `${s.name}’s`, your: 'its', were: 'was', s: 's', robot: s.name, Robot: s.name, Team: s.us, team: s.us };
  return t => t.replace(/\{(\w+)\}/g, (all, k) => W[k] ?? all);
}
/** The controls as this player has them. k: {device, drive, shoot, spin} with names of keys or buttons, null without a player (tests, spectators). */
export function controls(k) {
  const key = k?.shoot, hold = !key ? 'shoot' : k.device === 'touch' ? 'tap Shoot' : `hold ${key}`;
  return { drive: !k?.drive ? 'drive' : k.device === 'touch' ? 'drag on the left to drive' : `drive with ${k.drive}`, shoot: hold, spin: k?.spin ? `${k.device === 'touch' ? 'Tap' : 'Press'} ${k.spin} once on the way: then the flywheel is at speed when you arrive. ` : '' };
}
/** How it ended and why, in one or two sentences that are true for every result. */
export function ending(s) {
  const score = `${s.you} to ${s.opp}`, m = Math.abs(s.margin), first = `{Team} ${s.points === 'tied' ? 'tied' : s.points} ${score}.`;
  if (s.byFouls) { const c = s.without; return `${first} Without the points from fouls {team} would have ${c > 0 ? 'won' : c < 0 ? 'lost' : 'tied'}.`; }
  return first + (s.points === 'tied' ? '' : m <= 10 ? ` It was close: ${m} point${m === 1 ? '' : 's'}.` : s.gap ? ` The biggest gap: ${s.gap.name}, ${s.gap.own} to ${s.gap.opp} points.` : '');
}
