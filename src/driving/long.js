// Many matches: what comes back, what gets better or worse, how easy the driver is to guess, and the one habit that is worth most. Works on the kept lines alone. Few matches give wide ranges, and the text says so.
import { HABITS, beyond, price, style, unused, LEAST, OUT, CLEAR, LANES, shotText, enough } from './report.js';
import { median, quant, sum } from './legs.js';
export const FEW = 3, TREND = 7;                                   // matches from which something is said at all, and from which a change over time is looked for
const pc = v => Math.round(v * 100) + '%';
/** Range of a share k of n that fits the count, 90 % (Wilson). */
export function range(k, n, z = 1.645) { if (!n) return [0, 1]; const p = k / n, d = 1 + z * z / n, m = (p + z * z / 2 / n) / d, w = z * Math.sqrt(p * (1 - p) / n + z * z / 4 / n / n) / d; return [Math.max(0, m - w), Math.min(1, m + w)]; }
const rng = () => { let s = 11; return () => (s = s * 48271 % 2147483647) / 2147483647; };
/** 90 % range of the mean over matches: the matches drawn again 500 times. */
export function spread(l) { const U = rng(), m = []; for (let q = 0; q < 500; q++) { let a = 0; for (let i = 0; i < l.length; i++) a += l[Math.floor(U() * l.length)]; m.push(a / l.length); } return [quant(m, .05), quant(m, .95)]; }
/** Does a row (oldest first) rise or fall? tau: -1 to 1; p: how often a row in random order is as steep. */
export function trend(l) { const S = r => { let t = 0; for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) t += Math.sign(r[j] - r[i]); return t; }, n = l.length, t = S(l), U = rng(); let k = 0; for (let q = 0; q < 600; q++) { const r = [...l]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(U() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } if (Math.abs(S(r)) >= Math.abs(t)) k++; } return { tau: t / (n * (n - 1) / 2 || 1), p: (k + 1) / 601 }; }

const cost = (id, v, l) => price(id, v, { active: l.b.act, tele: l.b.tele }) || [0, 0, 0];
/** lines: newest first. -> {n, habits: [{id, name, k, n, pts, lo, hi, now, was, dir}], top, better, worse, style, guess, best, press} */
export function over(lines) {
  const n = lines.length, o = { n, few: n < FEW, habits: [], lines }; if (!n) return o;
  for (const id in HABITS) { const H = HABITS[id], L = lines.filter(l => l.b.h[id] && enough(id, l.b.h[id][0], l.b.h[id][1])); if (!L.length) continue; const v = L.map(l => l.b.h[id][0]), hit = L.filter(l => { const [x] = l.b.h[id]; return beyond(id, x) >= OUT && (beyond(id, x) >= CLEAR || cost(id, x, l)[0] >= LEAST); }).length, Q = L.map(l => cost(id, l.b.h[id][0], l)), P = Q.map(q => q[0]), lo = spread(Q.map(q => q[1]))[0], hi = spread(Q.map(q => q[2]))[1], r = { id, name: H.name, do: H.do, drill: H.drill, k: hit, n: L.length, share: range(hit, L.length), pts: sum(P) / P.length, lo, hi, v, mid: median(v), see: L.filter(l => l.b.w?.[id] != null).map(l => ({ id: l.id, t: l.b.w[id] })) };
    if (L.length >= TREND && new Set(v).size > 2) { const t = trend([...v].reverse()), h = Math.floor(L.length / 2); if (t.p < .02) { r.dir = Math.sign(t.tau) * H.up < 0 ? 1 : -1; r.now = median(v.slice(0, h)); r.was = median(v.slice(-h)); } } o.habits.push(r); }
  const back = o.habits.filter(h => h.k >= 2 && h.k * 2 >= h.n && h.n >= FEW); o.back = back.sort((a, b) => b.pts - a.pts || b.k / b.n - a.k / a.n); o.top = back.find(h => h.pts >= LEAST) || null; o.better = o.habits.filter(h => h.dir > 0); o.worse = o.habits.filter(h => h.dir < 0);
  const mid = {}; for (const id of ['peak', 'direct', 'spin', 'side']) { const h = o.habits.find(h => h.id === id); if (h) mid[id] = [h.mid, 99]; } o.style = n >= FEW ? style(mid) : [];
  const each = k => lines[0].b[k].map((_, i) => sum(lines, l => l.b[k][i]) / n); o.unused = n >= FEW ? unused(each('ni'), each('la')) : null; o.guess = guess(lines); o.press = press(lines); const B = lines.filter(l => l.b.b); if (B.length) o.best = { best: median(B.map(l => l.b.b[0])), mid: median(B.map(l => l.b.b[1])), secs: sum(B, l => l.b.b[2]) / B.length, n: B.length };
  return o;
}
const ENDS = ['on your own side', 'in the middle', 'on the far side'];
/** What a defender who knows the last matches can expect. The guess for each match is made from the other matches only. */
export function guess(lines) {
  const one = (key, names) => { let hit = 0, all = 0; const S = lines.map(l => l.b[key]), T = S[0].map((_, i) => sum(S, s => s[i])); for (const s of S) { const rest = T.map((v, i) => v - s[i]), g = rest.indexOf(Math.max(...rest)); if (!sum(rest)) continue; hit += s[g]; all += sum(s); } const k = T.indexOf(Math.max(...T)); return all >= 10 ? { hit, all, p: hit / all, range: range(hit, all), k, name: names(k), T } : null; }; if (lines.length < FEW) return {};
  return { lane: one('ln', k => LANES[k]), next: one('nx', k => `${ENDS[k % 3]}, at ${k < 3 ? 'the end where you shot' : 'the other end'}`) };
}
/** Hard moments against all others over the matches: the difference of the mean share of speed, match by match. */
export function press(lines) { const o = {}; for (const k of ['defended', 'miss', 'foul', 'behind', 'late']) { const L = lines.map(l => l.b.pr[k]).filter(p => p && p[0] && p[2]), n = sum(L, p => p[0]); if (L.length < FEW || n < 10) continue; const d = L.map(p => p[1] / p[0] - p[3] / p[2]), w = []; L.forEach((p, i) => { for (let q = 0; q < Math.min(8, p[0]); q++) w.push(d[i]); }); const [lo, hi] = spread(d), a = sum(L, p => p[1]) / n, b = sum(L, p => p[3]) / sum(L, p => p[2]), hit = [sum(L, p => p[4]), sum(L, p => p[5])], easy = [sum(L, p => p[6]), sum(L, p => p[7])]; o[k] = { n, m: L.length, a, b, lo, hi, sure: L.length >= 5 && (lo > .02 || hi < -.02), hit, easy }; } return o; }

export const WHEN = { defended: 'With an opponent next to you', miss: 'After a load that mostly missed', foul: 'After a foul of yours', behind: '20 points or more behind', late: 'In the last 30 s' };
const near = g => `${g.hit} of ${g.all} times (${pc(g.range[0])} to ${pc(g.range[1])})`;
/** The sentences of the page. name: of the robot. Each is worked out again in test/driving-words.test.mjs. */
export function words(o, name) {
  const t = o.top, G = o.guess; return { head: t ? `Work on this first: ${t.name}.` : 'No habit costs you much in most of your matches.', lead: [...o.style, `${o.n} matches with ${name}.`].join(' '), habit: h => `In ${h.k} of ${h.n} matches.${h.pts >= 1 ? ` About ${Math.round(h.lo)} to ${Math.round(h.hi)} points a match.` : ''}`,
    lane: G.lane && `A defender who knows your other matches and always waits ${G.lane.name} is right ${near(G.lane)}.`, next: G.next && (G.next.range[0] > 1 / G.next.T.length ? `After a load your next ball is most often ${G.next.name}: guessed right ${near(G.next)}.` : `Where you go after a load is hard to guess: right ${near(G.next)}.`), best: o.best && `If every slower drive were like the last of your quickest quarter, you would save about ${Math.round(o.best.secs)} s in a match.`,
    unused: o.unused?.text.replace('You were', 'In a usual match you are').replace('lay there', 'lie there'), press: Object.entries(o.press).map(([k, p]) => ({ k, sure: p.sure, text: `${WHEN[k]}: ${pc(p.a)} of the possible speed, otherwise ${pc(p.b)}, in ${p.m} matches. ${p.sure ? p.hi < 0 ? 'You get slower.' : 'You get faster.' : 'That can be luck.'}${shotText(p.hit, p.easy, .01)}` })) };
}
