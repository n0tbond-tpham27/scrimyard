// Points left on the table. Every rule: what was measured, how many cases it needs, how the points are worked out, which drill trains it. No cases, no advice.
// Texts are written once, with {You}, {your} ... for the driver: story.js decides what the match was and fills in "You" or "Blue 1". Every sentence has its check in test/analysis-words.test.mjs: a new sentence needs one too.
// How the points are worked out was tested, not guessed: in 440 simulated matches half of the Medium bots got one weakness by lot (src/analysis/check_advice.mjs). What each really cost,
// and how often a bot without a weakness is told something, stands in docs/ANALYSIS.md. Time is valued at the driver's own pace: seconds saved are used like all the others.
import { BALL, bestPlace, shotChance } from './models.js';
import { teleop, pose } from './cycles.js';
import { story, voice, controls, ending, FEW, GUARD } from './story.js';
const sum = (l, f = x => x) => l.reduce((s, x) => s + f(x), 0), median = l => { const s = [...l].sort((a, b) => a - b), k = (s.length - 1) / 2; return s.length ? (s[Math.floor(k)] + s[Math.ceil(k)]) / 2 : null; }, f1 = v => (Math.round(v * 10) / 10).toFixed(1), pc = v => Math.round(v * 100) + '%';
export const LEAST = 3;                                             // fewer points than this are not worth a line
/** Share of the balls that is lost with loads of 1 and of 2 balls, from the experiment. */
const COST = { 1: .43, 2: .08 };
/** The seconds alone do not tell all: slow loads are also cut off by the end, a TIP or a defender. How much more they really cost, from the experiment, rounded down. */
const MORE = { aim: 2, idle: 1.3 };
/** Which way balls went wrong, in words. */
export const WHY = { rim: 'hit the edge of the opening', low: 'fell short', high: 'went over the opening', left: 'went past on the left', right: 'went past on the right', blocked: 'hit something on the way', tipping: 'arrived while the HIVE was tipping', wrong: 'were shot at the closed side', theirs: 'landed in the other HIVE', open: 'were still in the air at the end' };

/** What the misses have in common, and what to do about it. */
function misses(S, bot, C) {
  const M = S.filter(s => s.res !== 'in'), move = M.filter(s => s.v > .4).length, by = {}; for (const s of M) by[s.res] = (by[s.res] || 0) + 1; const [res, n] = Object.entries(by).sort((a, b) => b[1] - a[1])[0] || [null, 0], half = n * 2 >= M.length, moving = move * 2 >= M.length && move >= 3, b = bestPlace(bot);
  const kind = half && res === 'wrong' ? 'wrong' : half && res === 'tipping' ? 'tipping' : moving ? 'moving' : 'aim', stop = `about ${b ? f1(b.d) + ' m from' : '1.5 m from'} the opening${!b || b.ang < 15 ? ', straight in front of it' : ''}`;
  return { kind, title: { wrong: 'shooting at the closed side of the HIVE', tipping: 'shooting while the HIVE was tipping', moving: 'shooting while the robot was still moving', aim: 'missing shots that a steady driver makes' }[kind],
    say: kind === 'moving' ? `${move === M.length ? 'All' : move + ' of the'} ${M.length} misses left a moving robot.` : n > 1 ? `${n === M.length ? 'All' : n + ' of the'} ${M.length} misses ${WHY[res]}.` : '', first: { wrong: 'drive round to the open side', tipping: 'wait until the HIVE stands still', moving: 'stop, then shoot', aim: 'stop in front of the opening, then shoot' }[kind],
    do: { wrong: `Drive round the HIVE to the open side first. Stop there, then ${C.shoot}.`, tipping: `Wait until the HIVE stands still again, then ${C.shoot}.`, moving: `Stop first, then ${C.shoot}. Do not drive until the last ball is out.`, aim: `Stop ${stop}, then ${C.shoot}. Do not drive until the last ball is out.` }[kind] };
}
export const went = t => `In TELEOP ${t.made} of ${t.shots} balls went in.`;
/** The same against Medium bots, or null with fewer than 6 shots that can be compared. S: shots of TELEOP, t: how many of them went in. The numbers of all shots and of the compared ones are both named, never one for the other. */
export function rivals(S, t) { const K = S.filter(s => s.p != null), n = K.length, exp = Math.round(sum(K, s => s.p)); if (n < 6) return null; return `${went(t)} ${n === t.shots ? `From the same places a Medium bot makes about ${exp}.` : `${n} of them came from places that can be compared: {you} made ${K.filter(s => s.res === 'in').length}, a Medium bot makes about ${exp}.`}`; }

const RULES = [
  /** Small loads. Measured cost of a limit of 1 ball: a third of the balls. Of 2 balls: a tenth. 3 or 4 make no difference that could be measured. */
  function load({ L, tele, T }) {
    const free = c => c.tip || c.on || c.t0 > T[1] - 12, one = L.filter(c => c.n === 1 && c.held <= 1 && !free(c)), two = L.filter(c => c.n <= 2 && c.held <= 2 && !free(c) && !one.includes(c)), n = one.length + two.length; if (L.length < 5 || n < 4 || n < L.length * .4) return; const share = (one.length * COST[1] + two.length * COST[2]) / L.filter(c => !free(c)).length;
    return { pts: tele * share / (1 - share), n, drill: 'cycle', title: one.length >= two.length ? 'driving with 1 ball instead of 3 or 4' : 'driving with 1 or 2 balls instead of 4', do: 'Pick up 3 or 4 before you drive to the HIVE. Go earlier only when your load finishes a TIP.',
      why: `${n} of {your} ${L.length} loads had ${two.length ? '1 or 2 balls' : '1 ball'} and did not finish a TIP. Each time {you} need{s} ${f1(median(L.map(c => c.drive + c.aim + c.shoot)))} s to drive, aim and shoot, with few balls or many.` };
  },
  /** Fewer hits than a steady driver gets from the same places. Only shots from distances that were tried can be compared; the text says how many. */
  function miss({ S, o, C, s: { tele: t } }) {
    const K = S.filter(s => s.p != null), n = K.length, hits = K.filter(s => s.res === 'in').length, exp = sum(K, s => s.p), sd = Math.sqrt(sum(K, s => s.p * (1 - s.p))); if (n < 8 || exp - hits < Math.max(2, 1.6 * sd)) return;
    const m = misses(S, o.bot, C); return { pts: (exp - hits) * BALL, n, drill: 'accuracy', title: m.title, do: m.do, why: `${rivals(S, t)} ${m.say}`.trim() };
  },
  /** Shooting from places where nobody hits well. ang: 0 = straight in front of the opening, 90 = level with it, more = behind it. */
  function spot({ S, o }) {
    const b = bestPlace(o.bot); if (!b) return; const bad = S.filter(s => s.p != null && b.p - s.p > .15).map(s => ({ d: s.d, side: Math.abs(s.ang), p: shotChance(o.bot, { ...s, v: 0, near: 0, w: 0 }) })).filter(s => s.p != null && b.p - s.p > .12); if (bad.length < 6) return; const d = median(bad.map(s => s.d)), side = median(bad.map(s => s.side));
    return { pts: sum(bad, s => b.p - s.p) * BALL, n: bad.length, drill: 'accuracy', title: side > 90 ? 'shooting from behind the opening' : 'shooting from bad places', do: side > 90 ? `Drive round the HIVE first, then shoot from ${f1(b.d)} m in front of the opening.` : `Shoot from ${f1(b.d)} m, ${side > 35 ? 'more in front of the opening, not from the side' : 'straight in front of the opening'}.`,
      why: `${bad.length} balls were shot from places where even a Medium bot makes only ${pc(sum(bad, s => s.p) / bad.length)}: about ${f1(d)} m away${side > 90 ? ', behind the opening' : side > 35 ? ', far to the side of the opening' : ''}. From the best place it is ${pc(b.p)}.` };
  },
  /** Slow parts of the cycle, against Medium bots with the same robot. */
  function aim({ D, x, B, C }) { if (!B) return; return slow(D.map(c => c.aim - c.wait), B.aim, x, { more: MORE.aim, drill: 'accuracy', title: 'waiting too long before the first shot', do: `${C.spin}Turn towards the HIVE while you still drive.`, say: (m, b, n) => `{You} stood ${f1(m)} s at {your} shooting place before the first ball left (middle of ${n} loads). Medium bots with this robot need ${f1(b)} s.` }); },
  function pick({ D, x, B, G }) {
    if (!B) return; const full = D.filter(c => c.got), wall = G.filter(g => ['wall', 'corner', 'garden'].includes(g.src)).length, w = G.length >= 8 && wall / G.length > .5; return slow(full.map(c => c.collect / c.got), B.perBall, x, { by: full.map(c => c.got), drill: w ? 'corner' : 'cycle', title: 'slow collecting', do: w ? 'Come in along the wall with the intake running, and take the open balls first.' : 'Plan the next two balls while you still drive to the first, and keep the intake on.', say: (m, b, n) => `One ball took {you} ${f1(m)} s (middle of ${n} loads). Medium bots with this robot need ${f1(b)} s.${w ? ` ${wall} of {your} ${G.length} balls lay at a wall, in a corner or in a GARDEN.` : ''}` });
  },
  function way({ D, x, B }) { if (!B) return; return slow(D.filter(c => c.got).map(c => c.drive), B.drive, x, { drill: 'cycle', title: 'a long way from the last ball to the shot', do: 'Take the last ball on the side of your open CELL, and drive straight from there.', say: (m, b, n) => `From the last ball to {your} shooting place {you} took ${f1(m)} s (middle of ${n} loads). Medium bots with this robot need ${f1(b)} s.` }); },
  /** Driving at half speed. */
  function pace({ L, x, B, o }) { const v = o.sum.speed, move = sum(L, c => c.collect + c.drive - c.still); if (!B?.speed || L.length < FEW || move < 25 || !(v < B.speed[0])) return; return { pts: gain(x, move * (1 - v / B.speed[2])), n: L.length, drill: 'cycle', title: 'driving slowly', do: 'Push the stick all the way on every stretch longer than half a metre, and slow down only for the last bit.', why: `Between balls and shots {you} drove ${v.toFixed(2)} m/s on average (${L.length} loads). Medium bots with this robot drive ${B.speed[2].toFixed(2)} m/s.` }; },
  /** Standing around: more than nine of ten Medium bots, who also stop at FLOWERS and walls. The same seconds as "Stand still" in Cycles. */
  function idle({ L, x, o, B }) { const s = o.time.idle, k = L.filter(c => c.still > 1.5).length; if (!B?.still || L.length < 3 || s <= B.still[3] + 2 || k < 2) return; return { pts: MORE.idle * gain(x, s - B.still[1]), n: k, drill: 'cycle', title: 'standing still', do: 'Always have the next ball in mind before the last shot is out.', why: `Between {your} shots {robot} stood still for ${Math.round(s)} s, not counting the time at {your} shooting place. ${k} of {your} ${L.length} loads had more than 1.5 s of it. Medium bots with this robot stand ${Math.round(B.still[1])} s.` }; },
  function wait({ L, x, o, B }) { const s = o.time.wait, k = L.filter(c => c.wait >= 2).length; if (!B?.wait || s < Math.max(6, B.wait[3] + 1) || k < 2) return; return { pts: gain(x, s - B.wait[1]), n: k, drill: 'cycle', title: 'waiting for the HIVE to finish tipping', do: 'When the HIVE goes over, collect the balls that spill out instead of waiting.', why: `{You} waited ${Math.round(s)} s at {your} shooting place while {your} HIVE was tipping. ${k} times it was 2 s or more.` }; },
  /** Defence. Defenders were given to the bots' matches by lot: each cost a robot 3.5 points and kept it 16 s longer next to an opponent. Not for somebody who defends. */
  function guard({ L, s }) { const n = sum(L, c => c.near); if (L.length < FEW || n < GUARD || s.guard) return; return { pts: (n - 20) * .21, n: L.filter(c => c.near >= 2).length, drill: 'escape', title: 'getting stuck next to opponents', do: 'Change direction early and put the HIVE frame between you and the defender. Do not push back.', why: `For ${Math.round(s.near)} s of TELEOP an opponent was right next to {you}. In a match without a defender it is about 20 s.` }; },
  // ---- exact points, no estimate
  function park({ log, o, T }) {
    const S = log.score[o.a ? 'blue' : 'red'], end = i => { const p = pose(log, i, T[1] - .05), s = o.a ? 1 : -1; return Math.hypot(Math.max(0, 1.5013 - p.x * s), Math.max(0, .6072 - p.z * s, p.z * s - 1.1836)); }, mates = log.robots.map((q, i) => i).filter(i => log.robots[i].a === o.a), order = mates.sort((x, y) => end(x) - end(y)); if (order.indexOf(o.me) < S.park / 5) return;
    return { pts: 5, exact: true, n: 1, drill: 'park', title: 'not parking', do: 'Start for your LOADING ZONE with 8 s left. Any part of the robot over the tape counts.', why: `At 0:00 {robot} was ${end(o.me) < .45 ? 'just outside' : `about ${f1(end(o.me) - .25)} m away from`} {your} LOADING ZONE. PARK is worth 5 points.` };
  },
  function foul({ log, o }) {
    const F = log.calls.filter(c => c.r === o.me && c.pts), pts = sum(F, c => c.pts); if (!pts) return; const top = F.sort((a, b) => b.pts - a.pts)[0]; return { pts, exact: true, n: F.length, ...fair(top.rule), title: 'fouls', why: `${F.length === 1 ? 'One foul' : F.length + ' fouls'} of {robot} gave the opponents ${pts} points. ${F.length === 1 ? 'It was' : 'The biggest:'} ${top.rule}, ${top.text}.` };
  },
  function left({ o }) {
    const h = o.tail?.held || 0; if (h < 2) return; return { pts: h * 2, exact: true, n: h, drill: 'cycle', title: 'keeping balls on board at the end', do: 'Shoot your last load with about 12 s left, then park.', why: `${h} balls were on {robot} at 0:00. In the CELL each would have been 2 points, or the start of another TIP.` };
  },
  function early({ L, x, o, s: { guard } }) { const s = o.tail?.s || 0; if (!L.length || s < 25 || guard) return; return { pts: x.tele * (s - 12) / Math.max(40, x.active), n: 1, drill: 'park', title: 'stopping too early', do: 'One more load fits in 20 s. Practise how late you can start to park.', why: `{Your} last shot was ${Math.round(s)} s before the end. Bots shoot until about 12 s before the end and still park.` }; },
];
/** What helps against a foul, and the drill for it. */
const fair = rule => { const pin = /G4(02|20|21)/.test(rule), over = /G407/.test(rule); return { drill: over ? 'corner' : pin ? 'escape' : 'park', do: pin ? 'Back off as soon as you touch an opponent that cannot move.' : over ? 'Stop the intake at 4 balls.' : `Read rule ${rule} once more before the next match.` }; };
/** Points that E saved seconds would have brought at the driver's own pace while active. */
const gain = (x, E) => { const e = Math.max(0, Math.min(E, x.active * .5)); return x.tele * e / (x.active - e); };
/** Common shape of the "slower than others" rules. b: middle and spread of Medium bots, match by match. Speaks only when this match is outside what 9 of 10 of them do. by: balls behind each case. */
function slow(v, b, x, { by = v.map(() => 1), more = 1, say, ...rest }) { if (!b || v.length < FEW) return; const m = median(v); if (m <= b[3] || m - b[1] < .4) return; return { pts: more * gain(x, (m - b[1]) * sum(by)), n: v.length, ...rest, why: say(m, b[1], v.length) }; }

/** Adds to the report: story (the facts), advice, first (what comes before any habit), headline, sub, good, calm (what to say when there is no advice). keys: names of the player's keys or buttons, see controls(). */
export function advise(log, o, { keys = null } = {}) {
  const s = o.story ||= story(log, o), W = voice(s), C = controls(keys), T = teleop(log), L = o.loads, S = o.shots.filter(q => q.tele), B = o.bench.regional, tele = s.tele.made * BALL, active = Math.max(30, (o.T || 120) - (o.tail?.s || 0)), G = log.gets.filter(g => g.r === o.me && T && g.t >= T[0]), x = { log, o, s, C, T, L, D: L.filter(c => !c.on) /* driven for, not shot on the spot after the load before */, S, B, G, tele, active }, list = []; x.x = x;
  if (s.play !== 'cut') for (const f of RULES) { const a = f(x); if (a && a.pts >= LEAST) list.push({ id: f.name, ...a, pts: Math.round(a.pts) }); }
  list.sort((p, q) => q.pts - p.pts); const first = begin(x, list), say = a => ({ ...a, title: W(a.title), why: W(a.why), do: W(a.do) }), judged = s.play === 'normal' && !!B;
  const { headline, sub } = head(x, list), calm = s.play === 'cut' ? ['Too short to judge', 'Play a whole match to see what to work on.'] : B ? ['Nothing big to fix', `No habit in this match cost {you} ${LEAST} points or more, as far as the numbers can tell. Compare shows where faster drivers are ahead.`] : ['Nothing found', 'There are no bot matches with this robot yet, so shots and speed could not be checked. Loads, fouls and parking were.'];
  return { advice: list.map(say), first: first.map(say), headline: W(headline), sub: W(sub), good: praise(o, s, L).map(W), calm: calm.map(W), judged };
}
/** What has to come first, before any habit is worth a thought: a RED CARD, not driving, not shooting, not hitting, hardly any load. */
function begin({ s, C, L, S, B, o }, list) {
  const out = [], shoot = `Pick up 4 balls, stop in front of your open CELL, then ${C.shoot}.`; if (s.red) out.push({ id: 'red', title: 'the RED CARD', ...fair(s.red.rule), why: `${s.red.rule}, ${s.red.text}. A team with a RED CARD is DISQUALIFIED.` });
  if (s.play === 'still') out.push({ id: 'still', drill: 'cycle', title: 'driving', why: `{Robot} stood still for all ${s.secs} s of TELEOP.`, do: `${C.drive[0].toUpperCase() + C.drive.slice(1)}. ${shoot}` });
  if (s.play === 'none') out.push({ id: 'none', drill: 'cycle', title: 'shooting', do: shoot, why: s.guard ? `{You} {were} next to an opponent for ${Math.round(s.near)} s. In bot matches a defender costs the other robot about 4 points, and one full load in the CELL brings about ${Math.round(4 * BALL)}.` : s.placed ? `{You} put ${s.placed} NECTAR into FLOWERS and shot no ball.` : s.flowers ? `{You} took ${s.flower} ball${s.flower > 1 ? 's' : ''} out of FLOWERS and shot none.` : s.got ? `{You} picked up ${s.got} ball${s.got > 1 ? 's' : ''} in TELEOP and shot none.` : `{You} drove ${Math.round(s.dist)} m in TELEOP, but picked up no ball.` });
  if (s.play === 'missed' && !list.some(a => a.id === 'miss')) { const m = misses(S, o.bot, C); out.push({ id: 'missed', drill: 'accuracy', title: 'hitting the CELL', do: m.do, why: `${went(s.tele)} ${m.say}`.trim() }); }
  if (s.play === 'few') { const usual = B?.perMatch?.loads?.[1]; out.push({ id: 'few', drill: 'cycle', title: 'more loads', do: 'Shoot, then drive to the next 4 balls at once.', why: `{You} brought ${L.length} load${L.length > 1 ? 's' : ''} in TELEOP.${usual ? ` Medium bots with this robot bring about ${Math.round(usual)}.` : ''}${s.guard ? ` {You} {were} next to an opponent for ${Math.round(s.near)} s.` : ''}` }); }
  return out;
}
function head(x, list) {
  const { s, L, S, C, o, B } = x, top = list[0], big = top && top.pts >= 5, end = ending(s);
  if (s.red) return { headline: `RED CARD: {your} team gets 0 points`, sub: s.points === 'won' ? `On the field {team} won ${s.you} to ${s.opp}. {Your} team gets nothing for it, a partner keeps the result.` : end };
  if (s.play === 'cut') return { headline: `This match was stopped after ${s.secs} s of TELEOP`, sub: `That is too short to judge the driving.${s.tele.shots ? ' ' + went(s.tele) : ''}` };
  if (s.play === 'still') return { headline: s.mine ? `Your robot did not move in TELEOP. First: ${C.drive}` : `{You} did not move in TELEOP`, sub: end };
  if (s.play === 'none') return { headline: s.mine ? `No shots in TELEOP${s.guard ? ', only defence' : s.flowers ? ', only FLOWERS' : ''}. First: take 4 balls to the HIVE and shoot` : `{You} took no shots in TELEOP`, sub: end };
  if (s.play === 'missed') return { headline: `No ball went in: 0 of ${s.tele.shots} in TELEOP${s.mine ? `. First: ${misses(S, o.bot, C).first}` : ''}`, sub: end };
  if (s.play === 'few') return { headline: `Only ${L.length} load${L.length > 1 ? 's' : ''} in TELEOP${s.guard ? ', the rest was defence' : ''}${s.mine ? '. First: bring more loads' : ''}`, sub: end };
  if (big) return { headline: `{You} ${s.margin > 0 ? 'left' : 'lost'} ${top.exact ? '' : 'about '}${top.pts} points ${s.margin > 0 ? 'behind ' : ''}by ${top.title}`, sub: !s.mine || top.id === 'foul' && s.byFouls ? end : !top.exact && s.margin < 0 && top.pts > -s.margin ? `You lost by ${-s.margin}. This alone could have turned the match.` : top.do };
  if (s.byFouls && s.margin) return { headline: s.margin > 0 ? `{Team} won because of fouls: ${s.fouls} points from the others` : `{Team} lost because of fouls: ${s.gave} points to the others`, sub: end };
  if (!B) return { headline: s.margin ? `{Team} ${s.points} ${s.you} to ${s.opp}` : `A tie: ${s.you} to ${s.opp}`, sub: s.byFouls || s.gap ? end : 'There are no bot matches with this robot to compare with yet.' };
  return { headline: s.margin > 0 ? s.calls || list.length ? '{You} won, and no habit cost {you} much' : 'A clean match, nothing big was left on the table' : s.margin < 0 ? s.mine ? 'No single habit cost you this match' : '{You} lost, but not by one single habit' : 'A tie, and no single habit stands out', sub: end };
}
/** What went well, by the same yardstick: better than the best quarter of Medium bots, or clearly more hits than expected. Only for a match in which most balls went in. */
function praise(o, s, L) {
  const B = o.bench.regional, q = o.sum, out = []; if (!B || s.red || s.play !== 'normal' || s.tele.made < s.tele.shots * .6) return out; if (q.perBall != null && q.perBall < B.perBall[0]) out.push(`Fast collecting: ${f1(q.perBall)} s per ball, quicker than three of four Medium bots.`); if (q.aim != null && q.aim < B.aim[0]) out.push(`Quick on the trigger: ${f1(q.aim)} s from arriving to the first shot.`);
  if (s.tele.shots >= 12 && s.tele.made / s.tele.shots >= .95) out.push(went(s.tele)); if (q.n >= 3.6) out.push(`Full loads: ${f1(q.n)} balls on average.`); if (q.share != null && B.perMatch?.share && q.share > B.perMatch.share[2]) out.push(`{Your} balls made ${Math.round(q.share)} points of TIPS, more than three of four Medium bots with this robot.`); return out.slice(0, 3);
}
