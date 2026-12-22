// Points left on the table. Every rule: what was measured, how many cases it needs, how the points are worked out, which drill trains it. No cases, no advice.
// How the points are worked out was tested, not guessed: in 440 simulated matches half of the Medium bots got one weakness by lot (src/analysis/check_advice.mjs). What each really cost,
// and how often a bot without a weakness is told something, stands in docs/ANALYSIS.md. Time is valued at the driver's own pace: seconds saved are used like all the others.
import { BALL, bestPlace, shotChance } from './models.js';
import { teleop, pose } from './cycles.js';
const sum = (l, f = x => x) => l.reduce((s, x) => s + f(x), 0), median = l => { const s = [...l].sort((a, b) => a - b), k = (s.length - 1) / 2; return s.length ? (s[Math.floor(k)] + s[Math.ceil(k)]) / 2 : null; }, f1 = v => (Math.round(v * 10) / 10).toFixed(1), pc = v => Math.round(v * 100) + '%';
export const LEAST = 3;                                             // fewer points than this are not worth a line
/** Share of the balls that is lost with loads of 1 and of 2 balls, from the experiment. */
const COST = { 1: .43, 2: .08 };
/** The seconds alone do not tell all: slow loads are also cut off by the end, a TIP or a defender. How much more they really cost, from the experiment, rounded down. */
const MORE = { aim: 2, idle: 1.3 };
/** Which way balls went wrong, in words. */
export const WHY = { rim: 'hit the edge of the opening', low: 'fell short', high: 'went over it', left: 'went past on the left', right: 'went past on the right', blocked: 'hit something on the way', tipping: 'arrived while the HIVE was tipping', wrong: 'were shot at the closed side', theirs: 'landed in the other HIVE', open: 'were still in the air at the end' };
const CAN_FLOWER = new Set(['lambdabot', 'vespa']);

const RULES = [
  /** Small loads. Measured cost of a limit of 1 ball: a third of the balls. Of 2 balls: a tenth. 3 or 4 make no difference that could be measured. */
  function load({ L, tele, T }) {
    const free = c => c.tip || c.t0 > T[1] - 12, one = L.filter(c => c.n === 1 && c.held <= 1 && !free(c)), two = L.filter(c => c.n <= 2 && c.held <= 2 && !free(c) && !one.includes(c)), n = one.length + two.length; if (L.length < 5 || n < 4 || n < L.length * .4) return; const share = (one.length * COST[1] + two.length * COST[2]) / L.filter(c => !free(c)).length;
    return { pts: tele * share / (1 - share), n, drill: 'cycle', head: () => one.length >= two.length ? 'driving with 1 ball instead of 3 or 4' : 'driving with 1 or 2 balls instead of 4', do: 'Pick up 3 or 4 before you drive to the HIVE. Go earlier only when your load finishes a TIP.',
      why: `${n} of your ${L.length} loads had ${two.length ? '1 or 2 balls' : '1 ball'} and did not finish a TIP. Each time you need ${f1(median(L.map(c => c.drive + c.aim + c.shoot)))} s to drive, aim and shoot, however few you carry.` };
  },
  /** Fewer hits than a steady driver gets from the same places. */
  function miss({ S }) {
    const K = S.filter(s => s.p != null), n = K.length, hits = K.filter(s => s.res === 'in').length, exp = sum(K, s => s.p), sd = Math.sqrt(sum(K, s => s.p * (1 - s.p))); if (n < 8 || exp - hits < Math.max(2, 1.6 * sd)) return;
    const M = K.filter(s => s.res !== 'in'), move = M.filter(s => s.v > .4).length, by = {}; for (const s of M) by[s.res] = (by[s.res] || 0) + 1; const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    return { pts: (exp - hits) * BALL, n, drill: 'accuracy', head: () => move * 2 >= M.length && move >= 3 ? 'shooting while the robot was still moving' : 'shots that a steady driver makes', do: move * 2 >= M.length && move >= 3 ? 'Let go of the sticks, wait for the green light, then shoot.' : 'Stop fully and wait until Shoot says Ready before you fire.',
      why: `${hits} of ${n} balls went in. From the same places a Medium bot makes about ${Math.round(exp)}. ${move * 2 >= M.length && move >= 3 ? `${move} of the ${M.length} misses left a moving robot.` : `Most misses (${top[1]}) ${WHY[top[0]]}.`}` };
  },
  /** Shooting from places where nobody hits well. */
  function spot({ S, o }) {
    const b = bestPlace(o.bot), bad = S.filter(s => s.p != null && b && b.p - s.p > .15); if (!b || bad.length < 6) return; const still = bad.map(s => shotChance(o.bot, { ...s, v: 0, near: 0, w: 0 })).filter(p => p != null && b.p - p > .12); if (still.length < 6) return; const lost = sum(still, p => b.p - p), d = median(bad.map(s => s.d)), side = median(bad.map(s => Math.abs(s.ang)));
    return { pts: lost * BALL, n: still.length, drill: 'accuracy', head: () => 'shooting from bad places', do: `Shoot from ${f1(b.d)} m, ${side > 35 ? 'more in front of the opening, not from the side' : 'straight in front of the opening'}.`, why: `${still.length} balls were shot from places where even a Medium bot makes only ${pc(sum(still) / still.length)} (about ${f1(d)} m away${side > 35 ? `, ${Math.round(side)}° from the side` : ''}). From the best places it is ${pc(b.p)}.` };
  },
  /** Slow parts of the cycle, against Medium bots with the same robot. */
  function aim({ L, x, B }) { if (!B) return; return slow(L.map(c => c.aim - c.wait), B.aim, x, { more: MORE.aim, drill: 'accuracy', head: () => 'waiting too long before the first shot', do: 'Hold Aim on the way, so that the flywheel is at speed when you arrive, and turn towards the HIVE while you drive.', say: (m, b, n) => `You stood ${f1(m)} s at your shooting place before the first ball left (middle of ${n} loads). Medium bots with this robot need ${f1(b)} s.` }); },
  function pick({ L, x, B, G }) {
    if (!B) return; const full = L.filter(c => c.got), wall = G.filter(g => ['wall', 'corner', 'garden'].includes(g.src)).length, w = G.length >= 8 && wall / G.length > .5; return slow(full.map(c => c.collect / c.got), B.perBall, x, { by: full.map(c => c.got), drill: w ? 'corner' : 'cycle', head: () => 'slow collecting', do: w ? 'Come in along the wall with the intake running, and take the open balls first.' : 'Plan the next two balls while you still drive to the first, and keep the intake on.', say: (m, b, n) => `One ball took you ${f1(m)} s (middle of ${n} loads), Medium bots with this robot need ${f1(b)} s.${w ? ` ${wall} of your ${G.length} balls lay at a wall or in a corner.` : ''}` });
  },
  function way({ L, x, B }) { if (!B) return; return slow(L.filter(c => c.got).map(c => c.drive), B.drive, x, { drill: 'cycle', head: () => 'a long way from the last ball to the shot', do: 'Take the last ball on the side of your open CELL, and drive straight from there.', say: (m, b, n) => `From the last ball to your shooting place you took ${f1(m)} s (middle of ${n} loads). Medium bots with this robot need ${f1(b)} s.` }); },
  /** Driving at half speed. */
  function pace({ L, x, B, o }) { const v = o.sum.speed, move = sum(L, c => c.collect + c.drive - c.still); if (!B?.speed || L.length < 4 || move < 25 || !(v < B.speed[0])) return; return { pts: gain(x, move * (1 - v / B.speed[2])), n: L.length, drill: 'cycle', head: () => 'driving slowly', do: 'Push the stick all the way on every stretch longer than half a metre, and slow down only for the last bit.', why: `Between balls and shots you drove ${v.toFixed(2)} m/s on average (${L.length} loads). Medium bots with this robot drive ${B.speed[2].toFixed(2)} m/s.` }; },
  /** Standing around: more than nine of ten Medium bots, who also stop at FLOWERS and walls. */
  function idle({ L, x, o, B }) { const s = sum(L, c => c.still), k = L.filter(c => c.still > 1.5).length; if (!B?.still || L.length < 3 || s <= B.still[3] + 2 || k < 2) return; return { pts: MORE.idle * gain(x, s - B.still[1]), n: k, drill: 'cycle', head: () => 'standing still', do: 'Always have the next ball in mind before the last shot is out.', why: `Your robot stood still for ${Math.round(s)} s in TELEOP outside its shooting place, in ${k} of ${L.length} loads. Medium bots with this robot stand ${Math.round(B.still[1])} s.` }; },
  function wait({ L, x, o, B }) { const s = o.time.wait, k = L.filter(c => c.wait >= 2).length; if (!B?.wait || s < Math.max(6, B.wait[3] + 1) || k < 2) return; return { pts: gain(x, s - B.wait[1]), n: k, drill: 'cycle', head: () => 'waiting for the HIVE to finish tipping', do: 'When the HIVE goes over, collect the balls that spill out instead of waiting.', why: `You waited ${Math.round(s)} s at your shooting place while your HIVE was tipping, ${k} times.` }; },
  /** Defence. Defenders were given to the bots' matches by lot: each cost a robot 3.5 points and kept it 16 s longer next to an opponent. */
  function guard({ L }) { const s = sum(L, c => c.near); if (L.length < 4 || s < 32) return; return { pts: (s - 20) * .21, n: L.filter(c => c.near >= 2).length, drill: 'escape', head: () => 'getting stuck next to opponents', do: 'Change direction early and put the HIVE frame between you and the defender. Do not push back.', why: `An opponent was right next to you for ${Math.round(s)} s of your loads. In a match without a defender it is about 20 s.` }; },
  // ---- exact points, no estimate
  function park({ log, o, T }) {
    const S = log.score[o.a ? 'blue' : 'red'], end = i => { const p = pose(log, i, T[1] - .05), s = o.a ? 1 : -1; return Math.hypot(Math.max(0, 1.5013 - p.x * s), Math.max(0, .6072 - p.z * s, p.z * s - 1.1836)); }, mates = log.robots.map((q, i) => i).filter(i => log.robots[i].a === o.a), order = mates.sort((x, y) => end(x) - end(y)); if (order.indexOf(o.me) < S.park / 5) return;
    return { pts: 5, exact: true, n: 1, drill: 'park', head: () => 'not parking', do: 'Start for your LOADING ZONE with 8 s left. Any part of the robot over the tape counts.', why: `At 0:00 your robot was ${end(o.me) < .45 ? 'just outside' : `about ${f1(end(o.me) - .25)} m away from`} your LOADING ZONE. PARK is worth 5 points.` };
  },
  function foul({ log, o }) {
    const F = log.calls.filter(c => c.r === o.me && c.pts), pts = sum(F, c => c.pts); if (!pts) return; const top = F.sort((a, b) => b.pts - a.pts)[0], pin = /G4(02|20|21)/.test(top.rule); return { pts, exact: true, n: F.length, drill: /G407/.test(top.rule) ? 'corner' : pin ? 'escape' : 'park', head: () => 'fouls', do: pin ? 'Back off as soon as you touch an opponent that cannot move.' : /G407/.test(top.rule) ? 'Stop the intake at 4 balls.' : 'Read the rule once more, it is in the foul list of the full score.', why: `${F.length === 1 ? 'One foul' : F.length + ' fouls'} of your robot gave the opponents ${pts} points. The biggest: ${top.rule}, ${top.text}.` };
  },
  function left({ o }) {
    const h = o.tail?.held || 0; if (h < 2) return; return { pts: h * 2, exact: true, n: h, drill: 'cycle', head: () => 'balls that were still on board at the end', do: 'Shoot your last load with about 12 s left, then park.', why: `${h} balls were on your robot at 0:00. In the CELL each would have been 2 points, or the start of another TIP.` };
  },
  function early({ L, x, o }) { const s = o.tail?.s || 0; if (!L.length || s < 25) return; return { pts: x.tele * (s - 12) / Math.max(40, x.active), n: 1, drill: 'park', head: () => 'stopping too early', do: 'One more load fits in 20 s. Practise how late you can start to park.', why: `Your last shot was ${Math.round(s)} s before the end. Bots shoot until about 12 s before the end and still park.` }; },
];
/** Points that E saved seconds would have brought at the driver's own pace while active. */
const gain = (x, E) => { const e = Math.max(0, Math.min(E, x.active * .5)); return x.tele * e / (x.active - e); };
/** Common shape of the "slower than others" rules. b: middle and spread of Medium bots, match by match. Speaks only when this match is outside what 9 of 10 of them do. by: balls behind each case. */
function slow(v, b, x, { by = v.map(() => 1), more = 1, drill, head, do: act, say }) { if (!b || v.length < 4) return; const m = median(v); if (m <= b[3] || m - b[1] < .4) return; return { pts: more * gain(x, (m - b[1]) * sum(by)), n: v.length, drill, head, do: act, why: say(m, b[1], v.length) }; }

/** Adds advice, headline and good to the report. */
export function advise(log, o) {
  const T = teleop(log), L = o.loads, S = o.shots.filter(s => s.tele && !s.k), made = S.filter(s => s.res === 'in').length, B = o.bench.regional, tele = made * BALL, active = Math.max(30, (o.T || 120) - (o.tail?.s || 0)), G = log.gets.filter(g => g.r === o.me && T && g.t >= T[0]), x = { log, o, T, L, S, B, G, tele, active }, list = []; x.x = x;
  if (T) for (const f of RULES) { const a = f(x); if (a && a.pts >= LEAST) list.push({ id: f.name, ...a, pts: Math.round(a.pts), title: a.head() , head: undefined }); }
  list.sort((p, q) => q.pts - p.pts); const top = list[0], M = o.result.margin, big = top && top.pts >= 5;
  const swing = top && !top.exact && M < 0 && top.pts >= -M;
  const few = T && L.length <= 2 && log.S.length > 100, usual = B?.perMatch?.loads?.[1];
  const headline = few ? L.length ? `Only ${L.length} load${L.length > 1 ? 's' : ''} in TELEOP: more of them is all that counts now` : 'No shots in TELEOP: that is where the points are' : big ? M > 0 ? `You left ${top.exact ? '' : 'about '}${top.pts} points behind by ${top.title}` : `You lost ${top.exact ? '' : 'about '}${top.pts} points by ${top.title}` : M > 0 ? 'A clean match, nothing big was left on the table' : 'No single habit cost you this match';
  const sub = few ? `${usual ? `Medium bots with this robot make about ${Math.round(usual)}. ` : ''}The drill Cycle time trains just that: collect, drive, shoot, again.` : big ? swing ? `You lost by ${-M}. This alone could have turned the match.` : top.do : whatElse(log, o); return { advice: list, headline, sub, good: praise(o, L, S) };
}
function whatElse(log, o) { const s = [log.score.red, log.score.blue], u = s[o.a], t = s[1 - o.a], d = t.tips - u.tips; return o.result.margin < 0 ? d > 0 ? `The other ALLIANCE made ${d} more TIP${d > 1 ? 'S' : ''} than yours.` : t.fouls > u.fouls ? `${t.fouls} points went to the others through fouls.` : 'It came down to small things: parking, the CELL and the GARDEN.' : u.tips > t.tips ? `Your ALLIANCE made ${u.tips - t.tips} more TIP${u.tips - t.tips > 1 ? 'S' : ''}.` : 'It was close all the way.'; }
/** What went well, by the same yardstick: better than the best quarter of Medium bots, or clearly more hits than expected. */
function praise(o, L, S) {
  const B = o.bench.regional, q = o.sum, out = []; if (!B) return out; if (L.length >= 4 && q.perBall != null && q.perBall < B.perBall[0]) out.push(`Fast collecting: ${f1(q.perBall)} s per ball, quicker than three of four Medium bots.`); if (L.length >= 4 && q.aim != null && q.aim < B.aim[0]) out.push(`Quick on the trigger: ${f1(q.aim)} s from arriving to the first shot.`);
  if (S.length >= 12 && q.hit >= .95) out.push(`${q.made} of ${q.shots} balls went in.`); if (L.length >= 4 && q.n >= 3.6) out.push(`Full loads: ${f1(q.n)} balls each time.`); if (q.share != null && B.perMatch?.share && q.share > B.perMatch.share[2]) out.push(`Your balls made ${Math.round(q.share)} points of TIPS, more than three of four Medium bots with this robot.`); return out.slice(0, 3);
}
