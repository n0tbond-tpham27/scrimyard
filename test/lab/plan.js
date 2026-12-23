// The matches of the study, made from numbers alone: the same number is the same match everywhere.
import { AUTOS, BODIES } from '../../src/lab/design.js';
export const rngOf = a => () => { a |= 0; a = a + 0x9E3779B9 | 0; let t = a ^ a >>> 16; t = Math.imul(t, 0x21f0aaad); t ^= t >>> 15; t = Math.imul(t, 0x735a2d97); return ((t ^ t >>> 15) >>> 0) / 4294967296; };
export const GOOD = { body: 'vespa', speed: 2.1, accel: 0.9, half: 0.6, hold: 4, pick: 0.1, width: 28, aim: 0.1, shot: 0.1, hit: [95, 92, 88], fly: 1, turret: 1, flower: 0.4, nectar: 0, park: 1, auto: 'max-tips', play: 'flowers', driver: 1.5 };
const base = o => ({ ...GOOD, ...o });
/** look: a strong and a weak pair, by hand */
export const look = k => ({ k, seed: 100 + k, r: [base({}), base({ body: 'lambdabot', nectar: 1 }), base({ body: 'wxyz-ri3d', pick: 1, aim: 1, speed: 1.4, hit: [80, 70, 50], fly: 0, turret: 0, shot: .6, driver: 1, width: 20, auto: 'preloads-park' }), base({ hold: 2, play: 'defence', speed: 1.8 })] });
const r2 = v => Math.round(v * 100) / 100, pickOf = (r, L) => { let u = r(); for (const [v, p] of L) if ((u -= p) <= 0) return v; return L[0][0]; };
/** One robot drawn from everything a team might build: every number on its own, so that no two of them go together by chance. */
export function draw(r) {
  const u2 = (a, b) => { const u = r(); return r2(a + (b - a) * u * u); }, u1 = (a, b) => r2(a + (b - a) * r()), clip = (v, a, b) => Math.round(Math.min(b, Math.max(a, v)));
  const speed = u1(.8, 2.6), mid = u1(35, 98), turret = r() < .6 ? 1 : 0, can = r() < .62, D = { body: BODIES[r() * 3 | 0], speed, accel: r2(Math.max(.6 * speed, u2(.8, 2.5))), half: r2(Math.max(1.2 / speed, u2(.5, 2))), hold: pickOf(r, [[4, .52], [3, .2], [2, .18], [1, .1]]), pick: u2(0, 2.5), width: u1(10, 30), aim: u2(0, 3), shot: u2(.07, 1.5) };
  D.hit = [clip(mid + u1(-10, 20), 20, 98), Math.round(mid), clip(mid - u1(-5, 45), 10, 98)]; D.turret = turret; D.fly = turret && r() < .55 ? 1 : 0; D.flower = can ? u2(.28, 3) : 0; D.nectar = r() < .3 ? 1 : 0; D.park = r() < .85 ? 1 : 0;
  D.auto = pickOf(r, [['max-tips', .27], ['preloads-garden', .16], ['preloads-park', .18], ['preloads-leave', .17], ['leave', .14], ['nothing', .08]]); D.play = r() < .13 ? 'defence' : can && r() < .7 ? 'flowers' : 'cells'; D.driver = u1(0, 2);
  const f = r(), m = r(); if (f < .3) D.from = f * 10 | 0; if (m < .3) D.margin = r2(m * 40); return D;     // some are told where to launch from, and how many seconds to keep for the way to the LOADING ZONE
}
/** The study: four robots drawn by lot. Every match says something about every number. */
export const study = k => { const r = rngOf(41e6 + k); return { k, seed: 7000000 + k, r: [draw(r), draw(r), draw(r), draw(r)] }; };
/** Quick starts: the study draws brakes of 0.6 s for each m/s and more, but a real drive with strong motors starts quicker than that. The same robots, with every start between "as the motors can" and there. */
export const quick = k => { const r = rngOf(45e6 + k), L = [draw(r), draw(r), draw(r), draw(r)]; for (const D of L) D.accel = r2(.05 + (.6 * D.speed + .15) * r()); return { k, seed: 9000000 + k, r: L }; };
/** Which gear? The same strong robot in all four seats with 1.7, 2.0, 2.3 and 2.6 m/s, each starting as quickly as motors allow. Not part of the fit. */
export const gear = k => { const V = [1.7, 2, 2.3, 2.6], o = k >> 2, at = i => (i + k + o + (i & 1) * (o % 2) * 2) % 4, whole = new Set([0, 1, 2, 3].map(at)).size === 4; return { k, seed: 61e5 + k, r: [0, 1, 2, 3].map(i => ({ body: BODIES[[1, 0, 2][(k + i) % 3]], speed: V[whole ? at(i) : (i + k % 4) % 4], accel: .05, half: .2, hold: 4, pick: .1, width: 26, aim: .3, shot: .15, hit: [88, 85, 78], fly: 0, turret: 1, flower: 0, nectar: 0, park: 1, auto: 'preloads-garden', play: 'cells', driver: 1.5 })) }; };
/** The check: 40 robots that a team might have (h), as they are (even k) and with one number clearly better (odd k), in the same matches: same seed, same partner, same opponents. Big steps, because a small one drowns in the luck of the matches. */
const less = (k, by, lo) => D => D[k] >= lo + by && { [k]: r2(D[k] - by) };
export const STEPS = { speed: D => D.speed <= 1.7 && { speed: r2(D.speed + .8) }, pick: less('pick', 1, 0), hold: D => D.hold <= 2 && { hold: D.hold + 2 }, aim: less('aim', 1.2, 0), shot: less('shot', .7, .07), hit: D => D.hit[1] <= 75 && { hit: D.hit.map(h => Math.min(98, h + 20)) }, auto: D => D.auto !== 'max-tips' && { auto: 'max-tips' }, flower: D => !D.flower && { flower: .5, play: 'flowers' }, nectar: D => !D.nectar && { nectar: 1 }, driver: D => D.driver <= 1 && { driver: r2(D.driver + 1) } };
export function check(k) {
  const pair = k >> 1, h = pair % 40, a = rngOf(43e6 + h), keys = Object.keys(STEPS), key = keys[h % keys.length]; let D, up; do { D = draw(a); D.play = D.flower && D.play !== 'cells' ? 'flowers' : 'cells'; delete D.from; delete D.margin; up = STEPS[key](D); } while (!up);
  const r = rngOf(47e6 + pair); return { k, seed: 8000000 + pair, h, key, r: [k & 1 ? { ...D, ...up } : D, draw(r), draw(r), draw(r)] };
}
