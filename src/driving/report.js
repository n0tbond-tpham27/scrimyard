// From the numbers of measure.js to what the screen says: habits with their price, what is good, a description, comparisons under pressure. No sentence without a number behind it; test/driving-words.test.mjs works every one out again.
import { REF, PRICE } from './ref.js';
import { BALL } from '../analysis/models.js';
import { measure } from './measure.js';
import { sum, median } from './legs.js';
const f1 = v => (Math.round(v * 10) / 10).toFixed(1), pc = v => Math.round(v * 100) + '%', many = (n, w, p = w + 's') => `${n} ${n === 1 ? w : p}`;
export const LEAST = 3, OUT = 1.2, CLEAR = 1.3, V = 1;              // OUT: how far beyond the bots (see beyond) a number has to be; CLEAR: so far that it is said even when it costs little; points from which a habit is worth a line; version of the kept numbers
/** Every habit: get(m) -> the number, n(m) -> cases, few: cases it needs, up: more is worse, least: smallest difference to the middle bot that a driver can do something about. secs(m): seconds it cost above what bots lose too. */
export const HABITS = {
  back: { up: 1, few: 6, name: 'driving the wrong way first', get: m => m.back.v, n: m => m.back.n, drill: 'cycle', do: 'Choose the next ball while you still shoot. Then go, and do not look back.',
    say: m => `On ${m.back.v} of ${m.back.n} longer drives you first went away from the place you ended at, ${f1(m.back.more)} m in all.` },
  weave: { up: 1, few: 6, name: 'swinging left and right', get: m => m.weave.v, n: m => m.weave.n, drill: 'cycle', do: 'Pick a point on the TILES, push the stick once towards it and hold it still.',
    say: m => `You changed from a left bend to a right bend or back ${m.weave.count} times, about ${Math.round(m.weave.v)} times in 10 m. Bots do it about ${Math.round(REF.weave[0])} times.` },
  direct: { up: -1, few: 8, name: 'long ways round', get: m => m.direct.v, n: m => m.direct.n, drill: 'cycle', do: 'Before you go, find the straight line. Pass close to the HIVE frame, not along the wall.',
    say: m => `${m.direct.bad} of ${m.direct.n} longer drives were much longer than the shortest free way, together ${f1(m.direct.more)} m more.` },
  peak: { up: -1, few: 5, name: 'not using the full speed', get: m => m.peak.v, n: m => m.peak.n, drill: 'cycle', do: 'On every drive longer than two TILES push the stick all the way.',
    say: m => `On long drives you reached ${pc(m.peak.v)} of the speed that is possible there (middle of ${m.peak.n} drives). Bots reach ${pc(REF.peak[0])}.` },
  brake: { up: 1, few: 3, least: .2, name: 'braking too early', get: m => m.brake.v, n: m => m.brake.n, drill: 'park', do: 'Stay fast until one TILE before the goal, then let go of the stick.',
    say: m => `The last 0.9 m took you ${f1(m.brake.v)} s longer than the robot needs to brake (middle of ${m.brake.n} drives).` },
  stops: { up: 1, few: 1, name: 'standing still for no reason', get: m => m.stops.secs, n: m => m.stops.n, drill: 'cycle', do: 'Never stop to think. Drive towards the balls and decide on the way.',
    say: m => `You stood still ${m.stops.n === 1 ? 'once' : m.stops.n + ' times'} with nothing to wait for, ${f1(m.stops.secs)} s in all.` },
  creep: { up: 1, few: 3, name: 'creeping along', get: m => m.creep.v, n: m => m.creep.n, drill: 'corner', do: 'Line up with the ball while you are still far away. Then drive through it without slowing down.',
    say: m => `You crept along for ${f1(m.creep.v)} s, slower than 0.35 m/s, with no opponent near and not at the shooting place.` },
  after: { up: 1, few: 4, least: .2, name: 'a slow start after shooting', get: m => m.after.v, n: m => m.after.n, drill: 'cycle', do: 'Hold the stick towards the next ball while the last ball leaves the robot.',
    say: m => `After the last ball was out you stood still for ${f1(m.after.v)} s (middle of ${m.after.n} loads). Bots stand ${f1(REF.after[0])} s.` },
  bumps: { up: 1, few: 1, name: 'hitting walls and bars', get: m => m.bumps.v, n: m => m.bumps.n, drill: 'corner', do: 'Look one TILE ahead of the robot. Let go of the stick before a wall.',
    say: m => `You hit a wall or a bar of the HIVE frame ${many(m.bumps.v, 'time')} at speed.` },
  jerk: { up: 1, few: 6, name: 'turning to and fro while driving', get: m => m.jerk.v, n: m => m.jerk.n, drill: 'accuracy', do: 'Turn once, then leave the turn stick alone until you arrive.',
    say: m => `On your drives the robot changed its turning direction ${m.jerk.count} times.` },
  spin: { up: 1, few: 2, least: .1, name: 'stopping to turn', get: m => m.spin.v, n: m => m.spin.n, drill: 'accuracy', do: 'Use both thumbs at once: drive and turn at the same time.',
    say: m => `On ${m.spin.n} of ${m.spin.of} longer drives you turned on the spot, ${f1(m.spin.secs)} s in all.` },
  side: { up: -1, few: 8, name: 'never driving sideways', get: m => m.side.tank ? null : m.side.v, n: m => m.side.n, drill: 'accuracy', do: 'This robot can drive sideways. Slide to the next ball instead of turning first.',
    say: m => `Only ${pc(m.side.v)} of your metres went sideways. This robot can do it, and bots do it on ${pc(REF.side[0])}.` },
  over: { up: 1, few: 3, name: 'driving past the shooting place', get: m => m.over.bad >= 2 ? m.over.v : 0, n: m => m.over.n, drill: 'accuracy', do: 'Let go of the stick half a TILE before the place. The robot rolls the rest.',
    say: m => `On ${m.over.bad} of ${m.over.n} ways to the shot you drove past your place and came back, ${f1(m.over.secs)} s in all.` },
  again: { up: 1, few: 6, name: 'a second try at the ball', get: m => m.again.bad >= 2 ? m.again.v : 0, n: m => m.again.n, drill: 'corner', do: 'Line up half a TILE before the ball, then drive straight through it.',
    say: m => `${m.again.bad} of ${m.again.n} balls needed a second try, ${f1(m.again.secs)} s in all.` },
  hold: { up: 1, few: 4, least: .2, name: 'waiting before you shoot', get: m => m.aim.hold, n: m => m.aim.n, drill: 'accuracy', do: 'Hold the Shoot button while you arrive. The robot fires as soon as it can.',
    say: m => `The robot stood still at the shooting place, and you waited ${f1(m.aim.hold)} s before you pressed Shoot (middle of ${m.aim.n} loads).` },
  pick: { up: 1, few: 4, name: 'going to the wrong ball', get: m => m.pick.v, n: m => m.pick.n, drill: 'cycle', do: 'Take the ball that lies on the way to more balls and to the HIVE.',
    say: m => `For ${m.pick.bad} of ${m.pick.n} balls another ball was the better start: about ${Math.round(m.pick.secs)} s in all.` },
  part: { up: 1, few: 5, name: 'leaving with room for more', get: m => m.part.bad >= 2 ? m.part.v : 0, n: m => m.part.n, drill: 'cycle', do: 'Leave with a full robot when a ball lies on your way to the HIVE.',
    say: m => `${m.part.bad} times you went to shoot with room on board and a ball close by. One more took about ${f1(median(m.part.list.map(o => o.e)))} s, and a ball costs you ${f1(m.part.per)} s on average.` },
  place: { up: 1, few: 4, name: 'far shooting places', get: m => m.place.v, n: m => m.place.n, drill: 'accuracy', do: 'Shoot from the first good place you reach, not always from the same one.',
    say: m => `${m.place.bad} of ${m.place.n} times a place that is just as good was more than 0.5 m closer.` },
  react: { up: 1, few: 2, name: 'watching the HIVE tip', get: m => m.react.v, n: m => m.react.n, drill: 'cycle', do: 'The HIVE goes over by itself. Drive to the next balls as soon as it moves.',
    say: m => `When your HIVE began to tip you stood ${f1(m.react.v)} s before you drove on (middle of ${m.react.n} TIPS). Bots stand ${f1(REF.react[0])} s.` },
};
const COST = { back: m => m.back.secs, weave: m => m.weave.extra / Math.max(.6, m.fast * .6), direct: m => m.direct.secs, peak: m => m.pace.v ? m.pace.secs : 0, brake: m => m.brake.secs, stops: m => m.stops.secs, creep: m => m.creep.secs, after: m => m.after.secs, bumps: m => m.bumps.secs, spin: m => m.spin.secs, over: m => m.over.secs, again: m => m.again.secs, hold: m => m.aim.secs, pick: m => m.pick.secs, part: m => m.part.secs, place: m => m.place.secs, react: m => m.react.secs };
/** Seconds that a habit cost beyond the middle bot. */
export const costOf = (id, m, all = false) => COST[id] ? Math.max(0, COST[id](m) - (all ? 0 : REF.secs[id]?.[0] || 0)) : 0;
/** How far beyond the bots a number is: 0 = like the middle one, 1 = like the worst one in ten. */
export const beyond = (id, v) => { const r = REF[id], h = HABITS[id]; if (v == null || !r) return null; return (v - r[0]) * h.up / Math.max(1e-6, Math.abs(r[1] - r[0])); };

/** Cases enough to speak of a habit. A very clear one needs fewer. */
export const enough = (id, v, n) => n >= HABITS[id].few || n >= Math.max(2, HABITS[id].few * .6) && beyond(id, v) > 2.4;

/** What a habit costs: [points, lowest, highest], or null when it cost bots nothing that could be measured. Bots were given each habit by turns; the share of their points that was missing is scaled to how strongly this driver has it, and to his own points. */
export const price = (id, v, m) => { const P = PRICE[id]; if (!P) return null; const d = Math.max(0, Math.min(1.2, (v - REF[id][0]) / (P[0] - REF[id][0]))), own = m.tele * BALL; return P.slice(1).map(s => { const x = Math.min(.6, s * d); return own * x / (1 - x); }); };

/** m -> {list: habits that stand out, dearest first, good: [...], style, lanes, press, best} */
export function judge(m) {
  const list = []; for (const id in HABITS) { const h = HABITS[id], v = h.get(m), n = h.n(m); if (v == null || !enough(id, v, n)) continue; const z = beyond(id, v); if (z < OUT) continue; const secs = costOf(id, m), [pts, lo, hi] = price(id, v, m) || [0, 0, 0]; if (pts < LEAST && z < CLEAR) continue; list.push({ id, z, secs, pts, lo, hi, n, name: h.name, say: h.say(m), do: h.do, drill: h.drill, at: at(id, m) }); }
  list.sort((a, b) => b.pts - a.pts || b.z - a.z); return { list, good: good(m), style: style(numbers(m)), lane: laneText(m), unused: unused(m.ninth, m.lay), press: pressText(m), best: bestText(m), enough: m.drives >= 4 && m.dist > 10 };
}
/** habit -> [number, cases, seconds] */
export const numbers = m => { const h = {}; for (const id in HABITS) { const v = HABITS[id].get(m); if (v != null) h[id] = [v, HABITS[id].n(m), costOf(id, m)]; } return h; };
const at = (id, m) => (id === 'hold' ? m.aim : id === 'side' ? { at: [] } : m[id]).at || [];
/** Stood about after shooting or before it: that is said among the habits, so nobody is praised for never standing still. */
const waited = m => (m.after.list || []).some(x => x.secs > 1) || ['after', 'hold'].some(id => { const v = HABITS[id].get(m); return v != null && beyond(id, v) >= OUT; });
/** What went better than for three of four bots. */
function good(m) {
  const o = [], b = (id, few = HABITS[id].few) => { const v = HABITS[id].get(m); return v != null && HABITS[id].n(m) >= few && beyond(id, v) < -.4; };
  if (b('direct')) o.push(`Straight ways: ${pc(m.direct.v)} of what you drove was needed. Bots: ${pc(REF.direct[0])}.`); if (b('peak')) o.push(`Full speed: ${pc(m.peak.v)} of what is possible on long drives. Bots: ${pc(REF.peak[0])}.`); if (b('after')) o.push(`Off at once: you stood only ${f1(m.after.v)} s after the last shot. Bots: ${f1(REF.after[0])} s.`); if (b('pick')) o.push(`Good choice of balls: only ${f1(m.pick.v)} s lost at each. Bots: ${f1(REF.pick[0])} s.`);
  if (!m.stops.n && m.drives >= 10 && !waited(m)) o.push('You never stood still without a reason.'); if (!m.bumps.v && m.drives >= 10) o.push('You hit no wall and no bar at speed.'); return o.slice(0, 3);
}
/** How it looks from outside, in plain words: speed, ways, turning. Only what is measured. h: habit -> [number, cases]. */
export function style(h) {
  const v = id => h[id] && h[id][0] != null && h[id][1] >= HABITS[id].few ? h[id][0] : null, z = id => v(id) == null ? null : beyond(id, v(id)), o = [], p = z('peak'), d = z('direct'); if (p != null) o.push(p > 1 ? 'slow' : p > .4 ? 'calm' : 'fast'); if (d != null) o.push(d > 1 ? 'with long ways round' : d < -.4 ? 'on straight ways' : 'on ordinary ways'); const t = h.spin && h.spin[0] != null ? h.spin[0] > REF.spin[1] ? 'You stop to turn.' : 'You turn while you drive.' : null, s = z('side') > 1 ? 'You hardly ever go sideways.' : null;
  return [o.length ? `You drive ${o.join(' ')}.` : null, t, s].filter(Boolean);
}
export const LANES = ['in front of the HIVES, on your own side', 'between the bars, under the HIVES', 'behind the HIVES, on the far side'];
function laneText(m) { const l = m.lanes; if (l.n < 4) return null; const top = l.by[l.k]; return { k: l.k, n: l.n, top, always: l.n >= 6 && top / l.n >= .85, at: l.at, text: `From one side of the HIVES to the other you drove ${l.n} times: ${top} of them ${LANES[l.k]}.${l.other >= 2 ? ` On ${l.other} of ${l.whole} such drives another way was shorter.` : ''}` }; }
export const PARTS = ['near left', 'near middle', 'near right', 'middle left', 'middle', 'middle right', 'far left', 'far middle', 'far right'];
/** A part of the FIELD where balls lay and he hardly ever was. secs, lay: per match. */
export function unused(secs, lay) { let b = -1; for (let i = 0; i < 9; i++) if (secs[i] < 3 && lay[i] >= 2 && (b < 0 || lay[i] > lay[b])) b = i; return b < 0 ? null : { i: b, text: `You were in the ${PARTS[b]} part of the FIELD for only ${Math.round(secs[b])} s, though about ${Math.round(lay[b])} balls lay there at a time.` }; }
const HARD = { defended: 'with an opponent next to you', miss: 'in the 12 s after a load that mostly missed', foul: 'in the 15 s after a foul of yours', behind: 'when 20 points or more behind', late: 'in the last 30 s' };
/** An opponent slows everybody down, not only this driver. */
export const slowed = () => `Bots get slower too with an opponent next to them: ${pc(REF.defended[1])} instead of ${pc(REF.defended[0])}.`;
/** Chance that a difference like this comes by luck: the two groups mixed 400 times. Fixed order of draws, so the same match says the same. */
export function luck(a, b) { const all = [...a, ...b], d = Math.abs(median(a) - median(b)); let s = 7, k = 0; const U = () => (s = s * 48271 % 2147483647) / 2147483647; for (let q = 0; q < 400; q++) { const l = [...all]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(U() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } if (Math.abs(median(l.slice(0, a.length)) - median(l.slice(a.length))) >= d - 1e-9) k++; } return (k + 1) / 401; }
/** How likely a difference like this between a of n and b of m comes by luck (Fisher's exact test, both sides). */
export function odds(a, n, b, m) { const L = k => { let s = 0; for (let i = 2; i <= k; i++) s += Math.log(i); return s; }, C = (n, k) => L(n) - L(k) - L(n - k), k = a + b, P = x => Math.exp(C(n, x) + C(m, k - x) - C(n + m, k)), p0 = P(a) * (1 + 1e-7); let p = 0; for (let x = Math.max(0, k - m); x <= Math.min(n, k); x++) { const q = P(x); if (q <= p0) p += q; } return Math.min(1, p); }
/** Shots in hard moments against all others, as a sentence, or ''. */
export const shotText = ([a, n], [b, m], sure = .05) => n < 5 || m < 5 ? '' : ` Shots in: ${a} of ${n}, otherwise ${b} of ${m}${odds(a, n, b, m) < sure ? a / n < b / m ? '. You miss more then.' : '. You hit more then.' : ' (can be luck).'}`;
export function pressText(m) {
  const out = []; for (const k in HARD) { const p = m.press[k], n = p.hard.length, h = p.hit, e = p.hitEasy; if (n < 1 && !h[1]) continue; const enough = n >= 5 && p.easy.length >= 5, a = median(p.hard), b = median(p.easy), sure = enough && luck(p.hard, p.easy) < .05; out.push({ k, n, enough, sure, a, b, hit: h, hitEasy: e, name: HARD[k], at: p.at, text: !enough ? `Too few drives ${HARD[k]} to say anything: ${n}.` : `${n} drives ${HARD[k]}: ${pc(a)} of the possible speed, otherwise ${pc(b)}. ${sure ? a < b ? 'You get slower.' : 'You get faster.' : 'That can be luck.'}` }); out.at(-1).text += shotText(h, e); } return out;
}
function bestText(m) { const b = m.best; if (!b) return null; return { ...b, text: `On your quickest quarter of drives you used ${pc(b.best)} or more of what is possible, usually ${pc(b.mid)}.`, gain: `If every slower drive were like the last of these, you would save about ${Math.round(b.secs)} s in a match.` }; }

/** Sentences about the sticks, only for matches in which they were filmed. */
export function handsText(m) { const h = m.hands; if (!h) return []; return [`While you drove, the drive stick was all the way out ${pc(h.full)} of the time.`, h.both != null && `Of the time in which you turned, you also drove ${pc(h.both)}.`, `You swung the drive stick to another direction ${h.swings} times, without letting go in between.`].filter(Boolean); }

/** What is kept of a match when its film is gone: about 900 characters. list: the habits that stood out; of each the second worth watching is kept (w). */
export function brief(m, list = []) { const r = v => v == null ? null : +v.toPrecision(3), r1 = v => Math.round(v * 10) / 10, o = { v: V, tele: m.tele, act: Math.round(m.active), d: m.drives, m: Math.round(m.dist), near: Math.round(m.near), h: {}, ln: m.lanes.by, nx: m.next, ni: m.ninth.map(r), la: m.lay.map(r), g: m.grid.map(v => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[Math.min(25, Math.round(4 * Math.sqrt(v)))]).join(''), pr: {} }; const h = numbers(m); for (const id in h) o.h[id] = h[id].map(r); if (m.best) o.b = [r(m.best.best), r(m.best.mid), r(m.best.secs)]; for (const k in m.press) { const p = m.press[k]; if (p.hard.length) o.pr[k] = [p.hard.length, r(sum(p.hard)), p.easy.length, r(sum(p.easy)), ...p.hit, ...p.hitEasy]; } o.w = {}; for (const a of list) if (a.at.length) o.w[a.id] = r1(a.at[0]); return o; }

/** Everything for the screen, in slices: {s, L, C, m, ...judge} */
export function* driving(film, me, spec, fd) { const r = yield* measure(film, me, spec, fd); if (!r) return null; yield 'judge'; return { ...r, ...judge(r.m) }; }
export async function softly(g, { ms = 6, alive = () => true } = {}) { for (;;) { const t = performance.now(); do { const s = g.next(); if (s.done) return s.value; } while (performance.now() - t < ms); await new Promise(r => setTimeout(r, 0)); if (!alive()) return null; } }
