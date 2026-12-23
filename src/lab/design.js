// The numbers that describe a robot: their limits, how a team measures each one on its real robot, start values of the three robots, and the short code to share a design.
import { best, brakeFor, stickFor } from './drive.js';
/** Metres on the floor from the middle of the robot to the opening of the CELL: near, middle, far. */
export const BANDS = [1.05, 1.45];
export const BODIES = ['lambdabot', 'vespa', 'wxyz-ri3d'];
export const AUTOS = ['nothing', 'leave', 'preloads-leave', 'preloads-park', 'preloads-garden', 'max-tips'];
export const AUTO_NAME = ['Does nothing', 'LEAVE only', 'Launches the preloads', 'Preloads, then PARK', 'Preloads and the GARDEN', 'As many TIPS as it can'];
export const PLAYS = ['cells', 'flowers', 'defence'];
/** key, name, unit, lowest, highest, step, how to measure. group: where it stands on the page */
export const FIELDS = [
  { k: 'speed', g: 'Drive', name: 'Top speed', unit: 'm/s', lo: .8, hi: 2.6, st: .1, how: 'Tape two lines 2 m apart. Cross the first one at full speed and time the way to the second: 2 divided by the seconds.' },
  { k: 'accel', g: 'Drive', name: 'From standing to full speed', unit: 's', lo: .3, hi: 2.5, st: .1, how: 'Film a start, or read the speed in your robot’s log. Count from the first movement until it drives at 9 tenths of its top speed.' },
  { k: 'half', g: 'Drive', name: 'Half a turn', unit: 's', lo: .5, hi: 2, st: .1, how: 'Turn on the spot 5 times without stopping. Divide the seconds by 10.' },
  { k: 'hold', g: 'Collect', name: 'Balls held', unit: 'balls', lo: 1, hi: 4, st: 1, how: 'POLLEN the robot really carries in a match. 4 is the most the rules allow.' },
  { k: 'pick', g: 'Collect', name: 'Stop at each ball', unit: 's', lo: 0, hi: 2.5, st: .1, how: 'Film 10 pick-ups. Count from the first touch until the ball is in and the robot drives on. Rolling through without a stop is 0.' },
  { k: 'width', g: 'Collect', name: 'Intake width', unit: 'cm', lo: 10, hi: 30, st: 1, how: 'Measure the width in which the intake really takes a ball, not the whole roller.' },
  { k: 'aim', g: 'Launch', name: 'Aiming time', unit: 's', lo: 0, hi: 3, st: .1, how: 'Count from the stop at the shooting place until the first ball leaves. Average of 10.' },
  { k: 'shot', g: 'Launch', name: 'Between two balls', unit: 's', lo: .1, hi: 1.5, st: .1, how: 'Film one load. Seconds from the first to the last ball, divided by the balls after the first one.' },
  { k: 'near', g: 'Launch', name: 'Hits from near', unit: '%', lo: 20, hi: 98, st: 1, how: 'Under 1 m from the robot’s middle to the opening. Launch 20 balls, count those that stay in the CELL, times 5.' },
  { k: 'mid', g: 'Launch', name: 'Hits from the middle', unit: '%', lo: 20, hi: 98, st: 1, how: 'The same from 1.0 to 1.5 m.' },
  { k: 'far', g: 'Launch', name: 'Hits from far', unit: '%', lo: 10, hi: 98, st: 1, how: 'The same from more than 1.5 m.' },
  { k: 'turret', g: 'Launch', name: 'Turret', yes: 1, how: 'The launcher turns by itself, the robot does not have to.' },
  { k: 'fly', g: 'Launch', name: 'Launches while driving', yes: 1, how: 'Only if it still hits then. Needs a turret here.' },
  { k: 'flower', g: 'FLOWERS and end', name: 'Pulls POLLEN out of FLOWERS', yes: 1, how: 'The robot gets the lowest POLLEN out of a FLOWER.' },
  { k: 'each', g: 'FLOWERS and end', name: 'Each ball from a FLOWER', unit: 's', lo: .3, hi: 3, st: .1, how: 'Empty a full FLOWER: seconds divided by its balls.' },
  { k: 'nectar', g: 'FLOWERS and end', name: 'Puts NECTAR on FLOWERS', yes: 1, how: 'In the last 60 seconds, one at a time.' },
  { k: 'park', g: 'FLOWERS and end', name: 'PARKS at the end', yes: 1, how: 'Reaches the LOADING ZONE in time, in most matches.' },
  { k: 'auto', g: 'AUTO and driver', name: 'AUTO', of: AUTO_NAME, how: 'What your AUTO really does in most matches, not what it should do.' },
  { k: 'driver', g: 'AUTO and driver', name: 'Driver', of: ['New', 'Practised', 'Very practised'], how: 'New: a few hours. Practised: a season. Very practised: hardly ever stops to think.' },
];
export const FIELD = Object.fromEntries(FIELDS.map(f => [f.k, f]));
const clip = (v, f) => { const x = Math.min(f.hi, Math.max(f.lo, +v)); return Number.isFinite(x) ? Math.round(x / f.st) * f.st : f.lo; };
/** What cannot be: a slow robot turns slowly, a fast one needs longer to reach its speed. Measured on the simulated robots with nothing but motors and tyres (drive.js). */
export const least = { accel: D => best.accel(D.speed), half: D => best.half(D.speed) };
/** A name without signs that a link or a page could stumble over: letters of every script with their marks (Hindi writes its vowels as marks), digits and a few signs. At most 24 letters, never cut through the middle of one. '' when nothing is left. */
export const nameOf = t => { const s = String(t ?? '').replace(/[^\p{L}\p{M}\p{N} .,'+#-]/gu, '').replace(/^\p{M}+/u, '').slice(0, 24).replace(/[\ud800-\udbff]$/, ''); return /[\p{L}\p{N}]/u.test(s) ? s : ''; };
/** Any object -> a design with every number inside its limits. */
export function tidy(o = {}) {
  const D = {}; for (const f of FIELDS) { const v = o[f.k] ?? MIDDLE[f.k]; D[f.k] = f.yes ? (v ? 1 : 0) : f.of ? Math.min(f.of.length - 1, Math.max(0, Math.round(+v) || 0)) : +clip(v, f).toFixed(2); }
  if (!D.turret) D.fly = 0; D.name = nameOf(o.name); return D;
}
/** The robot every comparison plays with and against: a plain robot with a practised driver. */
export const MIDDLE = { speed: 1.7, accel: 1.1, half: .8, hold: 4, pick: .5, width: 24, aim: .6, shot: .3, near: 80, mid: 75, far: 60, turret: 0, fly: 0, flower: 0, each: 1, nectar: 0, park: 1, auto: 3, driver: 1 };
/** Start values. Drive, launch and pick-up numbers come from the robots' measurements in this simulator (test/measure.mjs, test/lab/bench.mjs), hit rates from their matches. */
export const START = {
  lambdabot: { speed: 2.6, accel: 1.2, half: .6, hold: 4, pick: 0, width: 30, aim: .1, shot: .1, near: 95, mid: 93, far: 88, turret: 1, fly: 1, flower: 1, each: .3, nectar: 0, park: 1, auto: 5, driver: 1 },
  vespa: { speed: 2.2, accel: .9, half: .6, hold: 4, pick: 0, width: 28, aim: .1, shot: .1, near: 90, mid: 92, far: 85, turret: 1, fly: 1, flower: 1, each: .4, nectar: 0, park: 1, auto: 5, driver: 1 },
  'wxyz-ri3d': { speed: 2.2, accel: .9, half: .6, hold: 4, pick: 0, width: 28, aim: .1, shot: .3, near: 90, mid: 92, far: 85, turret: 1, fly: 1, flower: 0, each: 1, nectar: 0, park: 1, auto: 5, driver: 1 },
};
/** One realistic step for each number, as a change of the design; null when there is nothing left to gain. what: in words */
export const STEP = [
  { id: 'speed', what: '0.3 m/s faster', to: D => D.speed < 2.6 && { speed: D.speed + .3 } },
  { id: 'turn', what: 'turns 0.3 s quicker', to: D => D.half - .1 > Math.max(.5, least.half(D)) && { half: Math.max(least.half(D), D.half - .3) } },
  { id: 'accel', what: 'full speed 0.4 s sooner', to: D => D.accel - .1 > least.accel(D) && { accel: Math.max(least.accel(D), D.accel - .4) } },
  { id: 'hold', what: 'one more ball on board', to: D => D.hold < 4 && { hold: D.hold + 1 } },
  { id: 'pick', what: 'stops 0.5 s less at each ball', to: D => D.pick > 0 && { pick: Math.max(0, D.pick - .5) } },
  { id: 'width', what: 'intake 5 cm wider', to: D => D.width < 30 && { width: D.width + 5 } },
  { id: 'aim', what: 'aims 0.5 s faster', to: D => D.aim > 0 && { aim: Math.max(0, D.aim - .5) } },
  { id: 'shot', what: '0.2 s less between two balls', to: D => D.shot > .1 && { shot: Math.max(.1, D.shot - .2) } },
  { id: 'hit', what: '10 more hits in 100 shots', to: D => Math.max(D.near, D.mid, D.far) < 98 && { near: D.near + 10, mid: D.mid + 10, far: D.far + 10 } },
  { id: 'turret', what: 'a turret', to: D => !D.turret && { turret: 1 } },
  { id: 'fly', what: 'launches while driving', to: D => D.turret && !D.fly && { fly: 1 } },
  { id: 'flower', what: 'pulls POLLEN out of FLOWERS, 1 s a ball', to: D => !D.flower && { flower: 1, each: 1 } },
  { id: 'nectar', what: 'puts NECTAR on FLOWERS', to: D => !D.nectar && { nectar: 1 } },
  { id: 'park', what: 'PARKS in every match', to: D => !D.park && { park: 1 } },
  { id: 'auto', what: null, to: D => D.auto < 5 && { auto: D.auto < 3 ? 3 : D.auto + 1 } },
  { id: 'driver', what: 'a driver with more practice', to: D => D.driver < 2 && { driver: D.driver + 1 } },
];
// ---- share: "L1" and two letters for each number, then the name; the last letter is a check
const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const sum = s => A[[...s].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 9973, 7) % A.length];
export function encode(D) { D = tidy(D); let s = 'L1'; for (const f of FIELDS) { const n = f.yes || f.of ? D[f.k] : Math.round((D[f.k] - f.lo) / f.st); s += f.yes || f.of || f.hi - f.lo < f.st * 50 ? A[n] : A[Math.floor(n / 50)] + A[n % 50]; } if (D.name) s += '-' + encodeURIComponent(D.name).replace(/%/g, '~'); return s + sum(s); }
/** The design, or null when the text is damaged. 300: a name of 24 letters takes up to 216 signs (Chinese, Japanese and Korean letters 9 each). */
export function decode(t) {
  t = String(t).trim(); if (!/^L1[A-Za-z0-9~._'()!*-]{20,300}$/.test(t) || sum(t.slice(0, -1)) !== t.at(-1)) return null; const o = {}; let i = 2;
  for (const f of FIELDS) { const two = !(f.yes || f.of || f.hi - f.lo < f.st * 50), a = A.indexOf(t[i++]), b = two ? A.indexOf(t[i++]) : 0; if (a < 0 || b < 0) return null; const n = two ? a * 50 + b : a; o[f.k] = f.yes || f.of ? n : f.lo + n * f.st; }
  if (i < t.length - 1) { if (t[i] !== '-') return null; try { o.name = decodeURIComponent(t.slice(i + 1, -1).replace(/~/g, '%')); } catch { return null; } } return tidy(o);
}
/** A design of the page as the simulated robot wants it (robot.js). */
export const simOf = (D, body = 'vespa', play = 'flowers') => ({ body, speed: D.speed, accel: brakeFor(D.speed, D.accel), half: stickFor(D.speed, D.half), hold: D.hold, pick: D.pick, width: D.width, aim: D.aim, shot: D.shot, hit: [D.near, D.mid, D.far], turret: D.turret, fly: D.fly, flower: D.flower ? D.each : 0, nectar: D.nectar, park: D.park, auto: AUTOS[D.auto], play, driver: D.driver });
