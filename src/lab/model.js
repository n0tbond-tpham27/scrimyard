// The cycle model: from the numbers of four robots to the points of an ALLIANCE. Seconds per ball and per load give balls in the CELL, balls give points.
// Its factors were fitted to thousands of full matches of the simulation (test/lab/mech.py, docs/LAB.md) and stand in data.js; nothing here is simulated while you wait.
// Every answer comes from the best fit, and its range from 60 further fits on matches drawn again by lot (bootstrap) plus the error found on robots the model had not seen.
// That error was measured with big steps (test/lab/plan.js, STEPS); a step half as big is taken to be half as wrong.
import { DATA } from './data.js';
import { tidy, least, MIDDLE, STEP, FIELD, FIELDS } from './design.js';

const Z = 1.645;                                             // 9 out of 10
const unpackSets = d => { const n = d.names.length, b = Uint8Array.from(atob(d.boot), c => c.charCodeAt(0)), sets = []; for (let k = 0; k + n <= b.length; k += n) sets.push(d.names.map((_, i) => d.best[i] + (b[k + i] - 127.5) / 127.5 * d.span[i])); return sets; };
const name = (d, v) => Object.fromEntries(d.names.map((k, i) => [k, v[i]]));
const BEST = name(DATA.fit, DATA.fit.best), SETS = unpackSets(DATA.fit).map(v => name(DATA.fit, v));
/** Hit rate that counts: this robot launches from where it hits well (robot.js does the same) */
export const hitOf = D => { const h = [D.near, D.mid, D.far], m = Math.max(...h), l = h.filter(x => x >= .8 * m); return l.reduce((a, b) => a + b, 0) / l.length / 100; };
/** What the model needs to know about one robot. play: flowers (it uses them when it can), cells (it leaves them alone), defence */
function prep(D, play = 'flowers') {
  const lazy = 2 - D.driver, accel = Math.max(D.accel, least.accel(D)), half = Math.max(D.half, least.half(D)), fl = D.flower && play !== 'cells' ? 1 : 0;
  return { D, lazy, accel, half, fl, H: hitOf(D), def: play === 'defence' ? 1 : 0, fly: D.fly && D.turret ? 1 : 0 };
}
/** Metres to full speed beyond those that cost nothing: what makes a fast robot slow on short ways */
const runup = (q, r) => Math.max(0, r.D.speed * (r.accel - .3 * least.accel(r.D)) / 2 - q.free); // the part that no motor can avoid counts less
/** Seconds for one ball and for one load, balls per load, and balls launched into the CELL in TELEOP if nobody else were there */
function cycle(q, r) {
  const { D, lazy } = r, v = D.speed * (1 - Math.min(q.v0, .4) * lazy), n = 1 + (D.hold - 1) * Math.min(q.load, 1), far = runup(q, r);
  const more = 1 + r.fl * (q.flS * D.each + q.flR * far - q.fl0), ball = (q.c0 + q.cv / v + q.cp * D.pick + q.cw * Math.max(0, 28 - D.width) / 18 + q.cr * far + q.ch * (r.half - .6) + q.cd * lazy) * more;
  const aim = q.da * D.aim * (1 - Math.min(q.df, .9) * r.fly) + (1 - D.turret) * (q.dh * r.half + q.dt), shoot = q.ds * D.shot * (n - 1), way = q.d0 + q.dv / v + q.dr * far + q.dd * lazy, load = way + aim + shoot;
  return { ball, load, n, aim, shoot, way, launched: n / (n * ball + load) * 120 * (1 - Math.min(q.def, .99) * r.def) * (1 - Math.min(q.nt, .9) * D.nectar) };
}
/** Points from FLOWERS: NECTAR robots fill them one after the other, opponents put theirs on top, and robots that take the POLLEN out leave less */
function flowers(q, own, foes) {
  const g = l => l.reduce((s, r) => s + r.D.nectar * Math.max(0, q.nec - q.necr * runup(q, r) + q.necd * (r.D.driver - 1) - q.necp * (r.D.pick - .5)) * (1 - .5 * r.def), 0), a = g(own), b = g(foes);
  return q.FM * (1 - Math.exp(-a / q.FM)) * (1 - Math.min(q.st, .95) * b / (a + b + 1e-9)) / (1 + q.em * [...own, ...foes].reduce((s, r) => s + r.fl, 0) ** .8);
}
/** Points of the first pair against the second, for one set of factors */
function points(q, own, foes) {
  const C = [...own, ...foes].map(r => cycle(q, r)), tot = C.reduce((s, c) => s + c.launched, 0), feed = 1 + q.feed * [...own, ...foes].reduce((s, r) => s + r.fl, 0) ** .8 /* POLLEN out of FLOWERS lies there for everybody */, out = { balls: [], pts: q.p0 + flowers(q, own, foes), cycle: C[0] }, dn = foes[0].def + foes[1].def;
  own.forEach((r, i) => {
    const b = C[i].launched * feed * Math.pow(r.H, q.hx) * (1 - q.defo * dn) / (1 + q.sup * (tot / 80) ** 6), a = r.D.auto; out.balls.push(b);
    out.pts += q.w * b + (a ? q['A' + a] : 0) + (a > 1 ? q.Ah * (r.H - .7) : 0) - (a === 5 ? q.Aq * (r.accel - 1.4) + q.Aa * (r.D.aim - 1) : 0) + (r.D.park ? q.park : 0);
  });
  return out;
}
const mid = tidy(MIDDLE);
const seat = (D, o = {}) => [[prep(D, o.play), prep(tidy(o.mate || mid), o.matePlay)], (o.foes || [mid, mid]).map(f => prep(tidy(f)))];
const sdOf = l => { const m = l.reduce((a, b) => a + b, 0) / l.length; return Math.sqrt(l.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, l.length - 1)); };
const E = DATA.error;                                        // from robots the model had not seen: error of a level, and of a difference as big as the steps of the check
const BIG = { speed: .8, accel: .8, half: .6, hold: 2, pick: 1, width: 12, aim: 1.2, shot: .7, turret: 1, fly: 1, flower: 1, each: 1.5, nectar: 1, park: 1, auto: 2, driver: 1 };
/** How far two ways of playing are apart, in steps of the check */
const is = (D, k) => least[k] ? Math.max(D[k], least[k](D)) : D[k], apart = (D1, o1, D2, o2) => { let s = ['play', 'matePlay', 'mate'].some(k => (o1?.[k] || 0) !== (o2?.[k] || 0)) ? 1 : 0; for (const k in BIG) { const off = k === 'each' && !(D1.flower && D2.flower); if (!off) s += ((is(D1, k) - is(D2, k)) / BIG[k]) ** 2; } return Math.sqrt(s + ((hitOf(D1) - hitOf(D2)) / .2) ** 2); };
const wrong = (f, far) => Math.hypot(sdOf(SETS.map(f)), E.off * far);
/** Points per match of an ALLIANCE: v, and the range that holds the true average 9 times out of 10. one: spread of single matches */
export function level(D, o) { const [a, b] = seat(tidy(D), o), v = points(BEST, a, b), s = Math.hypot(sdOf(SETS.map(q => points(q, a, b).pts)), E.level); return { v: v.pts, lo: v.pts - Z * s, hi: v.pts + Z * s, balls: v.balls, one: E.match }; }
/** Points that the second way of doing it brings more than the first; p: chance that it is better at all */
export function gain(D1, o1, D2, o2 = o1) {
  const x = seat(tidy(D1), o1), y = seat(tidy(D2), o2), f = q => points(q, ...y).pts - points(q, ...x).pts, v = f(BEST), s = wrong(f, apart(tidy(D1), o1, tidy(D2), o2)); return { v, lo: v - Z * s, hi: v + Z * s, s };
}
/** The same for the points the opponents make: what defence takes away */
export function harm(D1, o1, D2, o2 = o1) { const flip = (D, o) => { const [a, b] = seat(tidy(D), o); return [b, a]; }, x = flip(D1, o1), y = flip(D2, o2), f = q => points(q, ...y).pts - points(q, ...x).pts, v = f(BEST), s = wrong(f, apart(tidy(D1), o1, tidy(D2), o2)); return { v, lo: v - Z * s, hi: v + Z * s, s }; }
/** Every realistic step for this robot, best first. sure: the whole range is above 0 */
export function upgrades(D, o) { D = tidy(D); return STEP.map(s => { const c = s.to(D); if (!c) return null; const to = tidy({ ...D, ...c }), g = gain(D, o, to); return { id: s.id, to, change: c, ...g, sure: g.lo > 0 }; }).filter(Boolean).sort((a, b) => b.v - a.v); }
/** The value the model counts with: a team may type a start or a turn that no motor makes at this top speed */
export const counted = (D, k) => is(tidy(D), k);
/** Points against one number, everything else as it is */
export function curve(D, k, o, n = 24) { D = tidy(D); const f = FIELD[k], a = least[k] ? Math.max(f.lo, least[k](D)) : f.lo, L = [], steps = f.st === 1 && f.hi - f.lo < 10 ? f.hi - f.lo : n; for (let i = 0; i <= steps; i++) { const x = a + (f.hi - a) * i / steps, to = { ...D, [k]: x }; L.push({ x, ...delta(D, to, o) }); } return L; }
function delta(D, to, o) { const x = seat(D, o), y = seat({ ...to }, o), f = q => points(q, ...y).pts - points(q, ...x).pts, v = f(BEST), s = wrong(f, apart(D, o, to, o)); return { v, lo: v - Z * s, hi: v + Z * s }; }
/** Where the seconds of TELEOP go, as shares of 1: a straight line through what the simulated robots did */
export function time(D, o) {
  D = tidy(D); const T = DATA.time, r = prep(D, o?.play), x = [D.speed, r.accel, r.half, D.hold, D.pick, D.width, D.aim, D.shot, r.H * 100, D.turret, r.fly, r.fl, r.fl * D.each, D.nectar, D.park, r.def, D.driver]; const out = {}; let sum = 0;
  T.keys.forEach((k, i) => { let v = T.b[i][0]; x.forEach((q, j) => { v += T.b[i][j + 1] * (q - T.mid[j]); }); out[k] = k === 'flower' && !r.fl && !D.nectar ? 0 : Math.max(0, v); sum += out[k]; }); for (const k in out) out[k] /= sum || 1; return out;
}
/** Kinds of partner to try, by what they can do */
export const MATES = [
  { id: 'fast', name: 'A strong scorer', D: { ...MIDDLE, speed: 2.2, accel: 1, half: .6, pick: .1, width: 28, aim: .2, shot: .1, near: 90, mid: 90, far: 85, turret: 1, auto: 5, driver: 2 } },
  { id: 'nectar', name: 'A NECTAR robot', D: { ...MIDDLE, nectar: 1, flower: 1, each: .6 } },
  { id: 'middle', name: 'A plain robot', D: { ...MIDDLE } },
  { id: 'guard', name: 'A defender', D: { ...MIDDLE, near: 60, mid: 50, far: 30, speed: 2 }, play: 'defence' },
  { id: 'new', name: 'A new team', D: { ...MIDDLE, speed: 1.3, accel: 1.4, half: 1.2, hold: 2, pick: 1.2, width: 18, aim: 1.6, shot: .8, near: 60, mid: 50, far: 25, auto: 1, driver: 0 } },
];
export const PLAY = [['flowers', 'Cycles, and FLOWERS on the way'], ['cells', 'Only cycles from the floor'], ['defence', 'Defence between own cycles']];
export { DATA, FIELDS, tidy };
