// A tournament among the people in the room: plain JSON state and functions on it. No page, no storage, no clock (whoever calls gives the time). See docs/TOURNAMENT.md.
// Two kinds. 'solo' (Drive-off): everybody drives the same thing alone, the same luck in each round, the best run counts. 'duel' (Matches): a schedule, ranking points, then finals.
// Only results are stored. Ranking, bracket, stage and awards are worked out from them each time, so a result that is changed or taken out can never leave something wrong behind.
import { rngFrom, shuffle } from '../modes/rng.js';
import { standings } from '../modes/event.js';
import { other, winnerOf } from '../modes/summary.js';
import { DRILLS, drillById } from '../modes/drills.js';
import { RP } from '../shared/constants.js';
import { AI, plan, humans, choices, usual, matchesFor, secondsFor, FINAL_GAMES } from './plan.js';
export { AI, humans, other, winnerOf };

export const V = 1, MIN = 2, MAX = 16, LETTERS = 20, TIPS = 3;
export const LEVELS = ['none', 'rookie', 'regional', 'worlds'], FINALS = ['none', 'final', 'semis', 'double'];
/** What people can drive alone: the two runs of the leaderboard, and the drills. */
export const ALONE = ['race', 'full', ...DRILLS.map(d => d.id)];

// ---- names ---------------------------------------------------------------------------------------------------------------
/** A name as it is kept: one line, no invisible characters, at most 20 letters. It is only ever shown as text. */
export const cleanName = s => cutName(String(s ?? '').slice(0, 400).normalize('NFC').replace(/\ue000/g, ' ').replace(JOINT, '\ue000').replace(/[^\P{C}\ue000]|[\p{Zl}\p{Zp}]/gu, ' ').replace(/\ue000/g, '\u200d').replace(/(\p{M}{3})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim());
/** The invisible joint inside an emoji of several parts, and inside words of some Indian scripts, is part of the letter; anywhere else it goes like all that nobody sees. Three marks on a letter are enough for Thai, Hindi and Vietnamese. */
const JOINT = /(?<=[\p{M}\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}])\u200d(?=[\p{L}\p{Extended_Pictographic}])/gu;
/** At most 20 letters, and never half of one: a flag or an emoji of several parts stays whole or goes. */
export function cutName(s, most = LETTERS) { let out = '', n = 0; for (const { segment: g } of typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter().segment(s) : [...s].map(segment => ({ segment }))) { n += [...g].length; if (n > most) break; out += g; } return out.trim(); }
/** Names from a pasted list: one on each line, or with commas between. Numbers and dashes in front go. */
export const namesIn = text => String(text ?? '').slice(0, 4000).split(/[\n\r,;\t]+/).map(l => cleanName(l.replace(/^\s*(?:\d{1,2}\s*[.):]\s*|[-*•–]\s+)/, ''))).filter(Boolean);
/** The same name twice would not tell who plays: the second one gets a number. */
export function freeName(name, taken) { const has = n => taken.some(x => x.toLocaleLowerCase() === n.toLocaleLowerCase()); if (!has(name)) return name; for (let k = 2; ; k++) { const n = `${cutName(name, LETTERS - 3)} ${k}`; if (!has(n)) return n; } }

// ---- making one ----------------------------------------------------------------------------------------------------------
/** Choices with their usual values. n: how many people. */
export function options(o = {}, n = 4) {
  const size = o.size === 2 && n > 2 ? 2 : 1, each = choices(n, size), kind = o.kind === 'duel' ? 'duel' : 'solo', can = finalsFor(n, size);
  return { kind, robot: typeof o.robot === 'string' ? o.robot : '', /* '' = everybody picks one */ what: ALONE.includes(o.what) ? o.what : 'race', rounds: [1, 2, 3].includes(o.rounds) ? o.rounds : 2, game: o.game === 'tips' ? 'tips' : 'match', size, each: each.includes(o.each) ? o.each : usual(n, size),
    bots: LEVELS.includes(o.bots) ? o.bots : 'rookie', finals: can.includes(o.finals) ? o.finals : can.includes('semis') ? 'semis' : can.at(-1) };
}
/** Finals that make sense for n people: the last two or the last four (pairs, with two on a side) must be fewer than all. */
export const finalsFor = (n, size) => { const sides = Math.floor(n / size); return ['none', ...(n > 2 ? ['final'] : []), ...(n > 4 && sides >= 4 ? ['semis', 'double'] : [])]; };

/** people: [{ name, robot }], opts: options(). seed: any whole number. at: now, in ms */
export function create({ people, opts, seed = 1, at = 0 }) {
  const T = { v: V, id: 't' + at.toString(36) + (seed >>> 0).toString(36), made: at, at, seed: seed | 0, rs: seed | 0, opts: options(opts, people.length), teams: [], done: 0 }, rng = rngFrom(T);
  for (const p of people.slice(0, MAX)) enter(T, p, rng);
  if (T.opts.kind === 'solo') { const order = shuffle(T.teams.map(t => t.id), rng); T.runs = []; for (let r = 0; r < T.opts.rounds; r++) for (const p of order) T.runs.push({ p, r, res: null }); /* the same order in every round: everybody waits equally long */ }
  else { T.quals = []; T.fin = null; replan(T); } return T;
}
function enter(T, p, rng) { const t = { id: T.teams.length, name: freeName(cleanName(p.name) || `Player ${T.teams.length + 1}`, T.teams.map(t => t.name)), robot: String(p.robot || ''), in: true, dev: '', sort: rng() }; T.teams.push(t); return t; }
export const team = (T, id) => T.teams[id], here = T => T.teams.filter(t => t.in), solo = T => T.opts.kind === 'solo';
export const robotOf = (T, id) => T.opts.robot || T.teams[id]?.robot || '';

// ---- the schedule, and people who come and go ----------------------------------------------------------------------------
const over = m => !!m.res || !!m.off, counted = m => m.res && !m.off;
const got = (T, id) => T.quals.filter(m => over(m) && !m.off && humans(m).includes(id) && !m.sur?.includes(id)).length;
const wants = (T, t) => Math.max(0, Math.min(T.opts.each, t.each ?? T.opts.each) - got(T, t.id));
/** Makes the part of the schedule that has not been played anew. */
export function replan(T) {
  const past = T.quals.filter(over), rng = rngFrom(T); let n = past.reduce((a, m) => Math.max(a, m.n), 0);
  let people = here(T).map(t => ({ id: t.id, need: wants(T, t) })); const open = people.filter(p => p.need);
  if (open.length === 1) { const l = people.filter(p => !p.need).sort((a, b) => got(T, a.id) - got(T, b.id)).slice(0, open[0].need); people = [...open, ...l.map((p, i) => ({ id: p.id, need: Math.floor((open[0].need + l.length - 1 - i) / l.length), help: true }))]; } // only one person has matches left: others help out, and it does not count for them
  T.quals = [...past, ...plan(people, { size: T.opts.size, rng, past: past.filter(m => !m.off) }).map(m => ({ n: ++n, ...m, res: null }))];
}
/** Somebody comes late. In a drive-off they drive every round; in matches they get as many as the others still have, at least two. */
export function join(T, p) {
  if (T.teams.length >= MAX * 2 || here(T).length >= MAX || T.fin || T.end) return null; const rng = rngFrom(T);
  if (solo(T)) { const t = enter(T, p, rng); for (let r = 0; r < T.opts.rounds; r++) T.runs.push({ p: t.id, r, res: null }); sortRuns(T); return t; }
  const left = Math.max(0, ...here(T).map(t => wants(T, t))), t = enter(T, p, rng); t.each = Math.min(T.opts.each, Math.max(2, left)); replan(T); return t;
}
/** Somebody has to go, or is back. What they have played stays. */
export function leave(T, id, back = false) { const t = T.teams[id]; if (!t || t.in === back || back && here(T).length >= MAX) return; t.in = back; if (!solo(T) && !T.fin) replan(T); }
export function rename(T, id, name) { const t = T.teams[id], n = cleanName(name); if (t && n) t.name = freeName(n, T.teams.filter(x => x !== t).map(x => x.name)); }

// ---- what comes next -----------------------------------------------------------------------------------------------------
const sortRuns = T => { const first = new Map(); T.runs.forEach(r => { if (!first.has(r.p)) first.set(r.p, first.size); }); T.runs = T.runs.map((r, i) => [r, i]).sort(([a, i], [b, j]) => a.r - b.r || i - j).map(x => x[0]); };
const openRuns = T => T.runs.filter(r => !over(r) && T.teams[r.p].in);
/** Runs still to drive, in order. Nobody drives twice in a row while somebody else could. */
export function runsToGo(T) {
  const l = openRuns(T), out = []; let last = T.runs.filter(r => r.res).sort((a, b) => b.res.at - a.res.at)[0]?.p; while (l.length) { let i = l[0].first ? 0 : l.findIndex(r => r.p !== last); if (i < 0) i = 0; const [r] = l.splice(i, 1); out.push(r); last = r.p; } return out;
}
export const matchesToGo = T => T.quals.filter(m => !over(m));
/** 'play' | 'pick' (partners for the finals) | 'ready' (the finals can begin) | 'finals' | 'over' */
export function stage(T) {
  if (T.end) return 'over'; if (solo(T)) return openRuns(T).length ? 'play' : 'over'; if (T.fin) return T.fin.pick ? 'pick' : champion(T) == null ? 'finals' : 'over';
  if (matchesToGo(T).length) return 'play'; return finalType(T) === 'none' ? 'over' : 'ready';
}
/** What is to be played now: { run } or { m } or { s: a series of the finals }, null when nothing is. k: the one after that, and so on. */
export function next(T, k = 0) { const st = stage(T); if (st === 'finals') { const s = seriesToGo(T)[k]; return s ? { s } : null; } if (st !== 'play') return null; if (solo(T)) { const run = runsToGo(T)[k]; return run ? { run } : null; } const m = matchesToGo(T)[k]; return m ? { m } : null; }
/** Not now: it goes to the end of its round, or of the schedule. */
export function later(T, x) {
  if (x.m) { T.quals.splice(T.quals.indexOf(x.m), 1); T.quals.push(x.m); } if (!x.run) return;
  const l = T.runs, r = x.run; l.splice(l.indexOf(r), 1); delete r.first; let j = l.findLastIndex(q => !over(q) && q.r === r.r); if (j < 0) j = l.findIndex(q => !over(q)); l.splice(j < 0 ? l.length : j + 1, 0, r);
}
/** This one now. */
export function sooner(T, x) { if (x.run) { const l = T.runs; l.splice(l.indexOf(x.run), 1); for (const r of l) delete r.first; x.run.first = true; const i = l.findIndex(r => !over(r)); l.splice(i < 0 ? l.length : i, 0, x.run); } else if (x.m) { const l = T.quals; l.splice(l.indexOf(x.m), 1); const i = l.findIndex(m => !over(m)); l.splice(i < 0 ? l.length : i, 0, x.m); } }
/** The result goes, and it is played once more, now. False: somebody of that match has left, so the rest was drawn again, and the others get their match there. */
export function again(T, x) { const it = x.run || x.m; it.res = null; delete it.off; if (x.m && humans(x.m).some(id => !T.teams[id].in)) { replan(T); return false; } sooner(T, x); return true; }
/** A cancelled one counts again; when it was not played yet, as in again(). */
export function count(T, x) { const it = x.run || x.m; if (x.m && !it.res) return again(T, x); delete it.off; return true; }
/** The same run, match or series after T was read anew; null when it is not there any more or has a result. */
export function same(T, x) {
  const eq = (a, b) => String(a.red) === String(b.red) && String(a.blue) === String(b.blue); if (x.run) { const run = T.runs?.find(r => r.p === x.run.p && r.r === x.run.r); return run && !over(run) ? { run } : null; }
  if (x.m) { const m = T.quals?.find(m => m.n === x.m.n && eq(m, x.m)); return m && !over(m) ? { m } : null; } const s = seriesToGo(T).find(s => s.id === x.s.id && eq(s, x.s) && s.games.length === x.s.games.length); return s ? { s } : null;
}
/** The number that decides the luck of a run or match. In a drive-off it is the same for everybody in a round. */
export const luck = (T, k) => { const box = { rs: (T.seed ^ Math.imul(k + 1, 0x9E3779B1)) | 0 }; return Math.floor(rngFrom(box)() * 1e9); };

// ---- results -------------------------------------------------------------------------------------------------------------
/** res of a run: { v (seconds, points or what the drill counts), t (s), ok, tips, gave, d: [shots, makes, got, fouls], ft, at, hand? } */
export const addRun = (T, run, res) => { run.res = res; delete run.first; delete run.off; T.at = res.at; };
/** res of a match: { red, blue: compact scores, dq?: [ids], d: { id: [shots, makes, got, fouls] }, ft: { red, blue }, at, hand? } */
export const addMatch = (T, m, res) => { m.res = res; delete m.off; T.at = res.at; };
/** What a run is worth, smaller is better; Infinity: no result. */
export function rate(T, res) {
  if (!res) return Infinity; const w = T.opts.what; if (w === 'race') return res.ok ? res.v : 1e6 - 1e3 * (res.tips || 0); if (w === 'full') return -res.v;
  const d = drillById(w); return d.mode === 'count' ? -res.v + (res.t || 0) / 1e4 : res.ok ? res.v : 1e6 + res.v;
}
/** A result that somebody types in. old: what stood there; its extra ranking points stay. */
export function byHand(red, blue, old, at) {
  const blank = v => ({ total: v, fouls: 0, tips: 0, tipsAuto: 0, leave: 0, autoPark: 0, auto: 0, cell: 0, flower: 0, garden: 0, park: 0, swarm: 0, p1: 0, p2: 0, win: 0, rp: 0 }), res = { ...old, at, hand: true }; delete res.dq;
  for (const [a, v] of [['red', red], ['blue', blue]]) { const s = res[a] = { ...blank(0), ...old?.[a], total: v }; s.fouls = Math.min(s.fouls, v); } return points(res);
}
/** Ranking points for winning, by the manual: 3, a tie 1. */
export function points(res) { const w = winnerOf(res); for (const a of ['red', 'blue']) { const s = res[a]; s.win = w === 'tie' ? RP.TIE : w === a ? RP.WIN : 0; s.rp = s.win + s.swarm + s.p1 + s.p2; } return res; }

// ---- ranking -------------------------------------------------------------------------------------------------------------
/** Rows from first to last. solo: { id, rank, best (res), all: [res by round], n }. duel: as in modes/event.js: { id, rank, rs, rp, pts, tips, auto, w, l, t, n } */
export function ranking(T) {
  let rows; const at = r => T.teams[r.id].in ? r.n ? 0 : 1 : r.n ? 2 : 3;
  if (solo(T)) {
    rows = T.teams.map(t => { const mine = T.runs.filter(r => r.p === t.id), all = [...Array(T.opts.rounds)].map((_, k) => { const r = mine.find(r => r.r === k); return r && counted(r) ? r.res : null; }), sorted = all.filter(Boolean).sort((a, b) => rate(T, a) - rate(T, b)); return { id: t.id, all, best: sorted[0] || null, sorted, n: sorted.length }; });
    const cmp = (a, b) => { for (let k = 0; k < Math.max(a.n, b.n); k++) { const x = rate(T, a.sorted[k]), y = rate(T, b.sorted[k]); if (x !== y) return x < y ? -1 : 1; } return 0; }; // the same best run: the next one decides
    rows.sort((a, b) => at(a) - at(b) || cmp(a, b)); rows.forEach((r, i) => { r.rank = i && at(rows[i - 1]) === at(r) && !cmp(rows[i - 1], r) ? rows[i - 1].rank : i + 1; }); return rows;
  }
  // AI drivers, and people for whom a match does not count, are one team more that is left out afterwards
  const no = T.teams.length, ids = (m, a) => m[a].map(id => id === AI || m.sur?.includes(id) ? no : id); rows = standings({ teams: [...T.teams, { id: no, sort: 2 }], quals: T.quals.filter(counted).map(m => ({ red: ids(m, 'red'), blue: ids(m, 'blue'), res: m.res })) }).filter(r => r.id !== no);
  rows = rows.map((r, i) => [r, i]).sort(([a, i], [b, j]) => at(a) - at(b) || i - j).map(x => x[0]); rows.forEach((r, i) => { r.rank = i + 1; }); return rows;
}

// ---- finals --------------------------------------------------------------------------------------------------------------
// [id, round, red, blue, wins needed by red, by blue]. S1 = the first side, W1 / L1 = who won / lost series 1. Double elimination as in Table 13-4 of the manual: whoever comes to the final without a loss needs one win, the other one two.
const TREES = {
  final: { n: 2, list: [['1', 'Final', 'S1', 'S2', 2, 2]] },
  semis: { n: 4, list: [['1', 'Semifinal 1', 'S1', 'S4', 1, 1], ['2', 'Semifinal 2', 'S2', 'S3', 1, 1], ['3', 'Final', 'W1', 'W2', 2, 2]] },
  double: { n: 4, list: [['1', 'Round 1', 'S1', 'S4', 1, 1], ['2', 'Round 1', 'S2', 'S3', 1, 1], ['3', 'Round 2, lower', 'L1', 'L2', 1, 1], ['4', 'Round 2, upper', 'W1', 'W2', 1, 1], ['5', 'Round 3, lower', 'L4', 'W3', 1, 1], ['6', 'Final', 'W4', 'W5', 1, 2]] },
};
/** The finals that can really be played: people may have left since. */
export function finalType(T) { if (T.fin) return T.fin.type; const can = finalsFor(here(T).length, T.opts.size), w = T.opts.finals; return w === 'none' || can.length < 2 ? 'none' : can.includes(w) ? w : 'final'; }
const able = T => ranking(T).filter(r => T.teams[r.id].in).map(r => r.id);
/** Starts the finals. One against one the best of the ranking are in; two on a side the best ones pick their partners first (13.7.1). */
export function startFinals(T) { const type = finalType(T); if (type === 'none') return; const n = TREES[type].n, l = able(T); T.fin = { type, sides: [], games: [], ...(T.opts.size === 2 && l.length > 3 ? { pick: true } : null) }; if (!T.fin.pick) T.fin.sides = l.slice(0, n).map(id => [id]); }
/** Who may still be picked, in the order of the ranking; the first one of all that are free is the one who picks. */
export function picking(T) { const free = able(T).filter(id => !T.fin.sides.flat().includes(id)); return { by: free[0], from: free.slice(1) }; }
export function pick(T, id) { if (!T.fin?.pick) return; const { by, from } = picking(T); if (!from.includes(id)) return; T.fin.sides.push([by, id]); if (T.fin.sides.length === TREES[T.fin.type].n) delete T.fin.pick; }
/** Back to before the finals. Whoever has gone meanwhile stays gone. */
export const undoFinals = T => { const out = T.fin?.out || []; T.fin = null; delete T.end; T.done = 0; for (const id of out) leave(T, id); };
// Somebody has to go in the middle of the finals. T.fin.out: who has gone, in that order. Nothing else is stored: a side of which nobody is left loses every series that is still open or comes later, without a game (walk-over), and somebody who is back takes that back. Of two sides that have gone the one that stayed longer wins.
const gone = (T, i) => { const at = T.fin.sides[i].map(id => (T.fin.out || []).indexOf(id)); return at.includes(-1) ? -1 : Math.max(...at); };
/** Goes, or is back. While partners are still being picked the finals begin again without them. */
export function withdraw(T, id, back = false) {
  const F = T.fin; if (!F || !T.teams[id]) return; if (F.pick) { if (back) return; undoFinals(T); return leave(T, id); } const l = F.out || []; if (!F.sides.flat().includes(id) || l.includes(id) !== back) return;
  F.out = back ? l.filter(x => x !== id) : [...l, id]; if (!F.out.length) delete F.out; delete T.end; T.done = 0; prune(T);
}
/** Has this person still something to play in the finals? */
export const alive = (T, id) => series(T).some(s => !s.winner && ['red', 'blue'].some(a => s[a] != null && T.fin.sides[s[a]].includes(id)));
/** What withdraw() would do; T stays as it is. → { T: afterwards, pick: partners are picked anew, mate: who drives on with an AI partner, walks: series that are won without a game, more: they would lose another one later, lost: how many games go } */
export function foresee(T, id, back = false) {
  const c = JSON.parse(JSON.stringify(T)); withdraw(c, id, back); if (T.fin.pick) return { T: c, pick: true, mate: null, walks: [], more: false, lost: 0 }; const was = series(T), side = T.fin.sides.findIndex(s => s.includes(id)), out = gone(c, side) >= 0;
  return { T: c, pick: false, mate: back || out ? null : T.fin.sides[side].find(x => !c.fin.out.includes(x)), walks: series(c).filter((s, i) => s.walk && !was[i].walk), more: !back && out && alive(c, id), lost: T.fin.games.length - c.fin.games.length };
}
/** All series with who is in them and how they stand. walk: the side that had to go, when the series was won without its last games. A game only counts while its two sides are the ones of its series. */
export function series(T) {
  if (!T.fin || T.fin.pick) return []; const by = {}, who = s => { const x = s[0] === 'S' ? null : by[s.slice(1)]; return s[0] === 'S' ? +s.slice(1) - 1 : !x?.winner ? null : s[0] === 'W' ? x[x.winner] : x[other(x.winner)]; };
  return TREES[T.fin.type].list.map(([id, round, r, b, nr, nb]) => {
    const s = by[id] = { id, round, from: [r, b], red: who(r), blue: who(b), need: { red: nr, blue: nb }, wins: { red: 0, blue: 0 }, games: [], winner: null };
    for (const g of T.fin.games) if (g.s === id && g.red === s.red && g.blue === s.blue && !s.winner) { s.games.push(g); const w = gameWinner(T, s, g.res); if (w !== 'tie' && ++s.wins[w] >= s.need[w]) s.winner = w; }
    if (T.fin.out && !s.winner && s.red != null && s.blue != null) { const x = gone(T, s.red), y = gone(T, s.blue); if (x >= 0 || y >= 0) { s.walk = y < 0 || x >= 0 && x < y ? 'red' : 'blue'; s.winner = other(s.walk); } } return s;
  });
}
/** A RED CARD loses the game for its side (10.6). A tie is played again. */
export function gameWinner(T, s, res) { const out = a => T.fin.sides[s[a]].some(id => res.dq?.includes(id)); return out('red') !== out('blue') ? out('red') ? 'blue' : 'red' : out('red') ? 'tie' : winnerOf(res); }
export const seriesToGo = T => series(T).filter(s => !s.winner && s.red != null && s.blue != null);
export function addGame(T, s, res) { const out = (T.fin.out || []).filter(id => [s.red, s.blue].some(i => T.fin.sides[i].includes(id))); T.fin.games.push({ s: s.id, red: s.red, blue: s.blue, res, ...(out.length ? { out } : null) /* an AI driver drove for them */ }); T.at = res.at; prune(T); }
/** Games that have lost their place, because an earlier result was changed, go. */
export function prune(T) { const used = new Set(series(T).flatMap(s => s.games)); T.fin.games = T.fin.games.filter(g => used.has(g)); }
/** Index of the winning side, or null. */
export function champion(T) { const s = series(T).at(-1); return s?.winner ? s[s.winner] : null; }
/** The line-up of a match ({ m }), of a series as it would be played now ({ s }) or of a game of the finals ({ s, g } or { s: game }): ids, with an AI driver where a person is missing. */
export function lineup(T, x) { if (x.m) return { red: x.m.red, blue: x.m.blue }; const g = x.g || x.s.res && x.s, out = (g ? g.out : T.fin.out) || [], f = i => { const all = T.fin.sides[i], l = all.every(id => out.includes(id)) ? all.slice() : all.map(id => out.includes(id) ? AI : id); while (l.length < T.opts.size) l.push(AI); return l; }; return { red: f(x.s.red), blue: f(x.s.blue) }; }
/** Final order: [{ ids, place }]: the winners, then the others of the finals, then everybody by the ranking. */
export function places(T) {
  const rows = ranking(T), out = []; if (!solo(T) && T.fin && !T.fin.pick && champion(T) != null) {
    const f = series(T).at(-1), lost = f[other(f.winner)], rest = T.fin.sides.map((_, i) => i).filter(i => i !== f[f.winner] && i !== lost), out3 = T.fin.type === 'double' ? series(T).find(s => s.id === '5') : null, third = out3 && out3[other(out3.winner)];
    out.push({ ids: T.fin.sides[f[f.winner]], place: 1 }, { ids: T.fin.sides[lost], place: 2 }); if (third != null) rest.sort((a, b) => (b === third) - (a === third)); rest.forEach((i, k) => out.push({ ids: T.fin.sides[i], place: third != null ? 3 + k : 3 }));
  }
  const inFinals = new Set(out.flatMap(p => p.ids)), before = out.length; let k = inFinals.size; for (const r of rows) if (!inFinals.has(r.id) && r.n) { k++; const was = out.at(-1), same = solo(T) && was && rows.find(x => x.id === was.ids[0]).rank === r.rank; out.push({ ids: [r.id], place: same ? was.place : before ? k : r.rank }); } return out;
}

// ---- time ----------------------------------------------------------------------------------------------------------------
/** Seconds that opts will take with n people. */
export function duration(opts, n) { const o = options(opts, n); return o.kind === 'solo' ? n * o.rounds * secondsFor(o.what) : (matchesFor(n, o.each, o.size) + FINAL_GAMES[o.finals]) * secondsFor(o.game); }
/** Seconds that are left. How long it really took from one result to the next counts as soon as there are three of them. */
export function timeLeft(T) {
  const st = stage(T); if (st === 'over') return 0; const plan = secondsFor(solo(T) ? T.opts.what : T.opts.game), all = (solo(T) ? T.runs : [...T.quals, ...T.fin?.games || []]).map(x => x.res?.at).filter(Boolean).sort((a, b) => a - b), gaps = all.slice(1).map((t, i) => (t - all[i]) / 1000).filter(s => s > plan * .3 && s < plan * 3).sort((a, b) => a - b), one = gaps.length >= 3 ? gaps[gaps.length >> 1] : plan;
  const left = solo(T) ? openRuns(T).length : T.fin ? Math.max(1, FINAL_GAMES[T.fin.type] - T.fin.games.length - series(T).filter(s => s.walk).length) : matchesToGo(T).length + FINAL_GAMES[finalType(T)]; return left * one;
}

// ---- small awards: only what the match log says --------------------------------------------------------------------------
/** [{ id, who: [ids], v, more }] */
export function awards(T) {
  const out = [], best = (id, list, dir, more) => { const l = list.filter(x => x.v != null && isFinite(x.v)); if (!l.length) return; const v = l.reduce((a, x) => dir > 0 ? Math.max(a, x.v) : Math.min(a, x.v), l[0].v), who = [...new Set(l.filter(x => x.v === v).flatMap(x => x.who))]; if (who.length && who.length <= 4) out.push({ id, who, v, ...more?.(l.find(x => x.v === v)) }); };
  const games = solo(T) ? T.runs.filter(counted).map(r => ({ res: r.res, solo: r.p })) : [...T.quals.filter(counted).map(m => ({ res: m.res, m })), ...(T.fin?.games || []).map(g => ({ res: g.res, m: lineup(T, { s: g }) }))].filter(g => g.m), sides = games.filter(g => !g.solo && g.m).flatMap(g => ['red', 'blue'].map(a => ({ who: g.m[a].filter(id => id !== AI), s: g.res[a], ft: g.res.ft?.[a] })));
  const race = solo(T) && T.opts.what === 'race', full = solo(T) && T.opts.what === 'full'; if (solo(T)) for (const g of games) if (race || full) sides.push({ who: [g.solo], s: { tips: g.res.tips || 0 }, ft: g.res.ft });
  if (!race && T.opts.game !== 'tips' || full) best('tips', sides.filter(x => x.s.tips > 0).map(x => ({ who: x.who, v: x.s.tips })), 1);
  best('first', sides.map(x => ({ who: x.who, v: x.ft ?? null })), -1);
  const S = new Map(); for (const g of games) for (const [id, d] of g.solo != null ? [[g.solo, g.res.d]] : Object.entries(g.res.d || {})) { if (!d) continue; const s = S.get(+id) || { n: 0, shots: 0, makes: 0, fouls: 0 }; s.n++; s.shots += d[0]; s.makes += d[1]; s.fouls += d[3]; S.set(+id, s); }
  const most = Math.max(0, ...[...S.values()].map(s => s.n)); if (full || !solo(T) && T.opts.game === 'match') best('clean', [...S].filter(([, s]) => s.n * 2 >= most).map(([id, s]) => ({ who: [id], v: s.fouls / s.n, n: s.n })), -1, x => ({ n: x.n }));
  if (!solo(T) || race || full) best('aim', [...S].filter(([, s]) => s.shots >= 12).map(([id, s]) => ({ who: [id], v: Math.round(100 * Math.min(1, s.makes / s.shots)), shots: s.shots, makes: Math.min(s.makes, s.shots) })), 1, x => ({ shots: x.shots, makes: x.makes }));
  if (!solo(T) && T.opts.game === 'match') best('score', sides.map(x => ({ who: x.who, v: x.s.total - x.s.fouls })), 1);
  if (solo(T) && T.opts.rounds > 1) { const up = ranking(T).map(r => { const first = r.all[0], b = r.best; return first && b && first !== b && (T.opts.what === 'full' || first.ok && b.ok || drillById(T.opts.what)?.mode === 'count') ? { who: [r.id], v: Math.abs(b.v - first.v) } : null; }).filter(x => x && x.v > 0); best('up', up, 1); }
  return out;
}

// ---- reading what was saved ----------------------------------------------------------------------------------------------
const num = v => typeof v === 'number' && isFinite(v), obj = v => !!v && typeof v === 'object' && !Array.isArray(v), list = (v, f, max = 400) => Array.isArray(v) && v.length <= max && v.every(f), KEYS = ['total', 'fouls', 'tips', 'tipsAuto', 'leave', 'autoPark', 'auto', 'cell', 'flower', 'garden', 'park', 'swarm', 'p1', 'p2', 'win', 'rp'];
/** Is this a tournament that can be shown and go on? Everything is looked at; names are cleaned again. */
export function whole(T) {
  try {
    if (!obj(T) || T.v !== V || typeof T.id !== 'string' || !/^t\w{1,40}$/.test(T.id) || ![T.made, T.at, T.seed, T.rs, T.done].every(num) || !obj(T.opts) || !list(T.teams, t => obj(t) && typeof t.name === 'string' && typeof t.robot === 'string' && t.robot.length < 49 && num(t.sort), 2 * MAX) || T.teams.length < MIN || T.teams.some((t, i) => t.id !== i)) return false;
    const n = T.teams.length, o = T.opts, id = x => Number.isInteger(x) && x >= 0 && x < n, seat = x => x === AI || id(x), d = x => x == null || Array.isArray(x) && x.length <= 6 && x.every(num), kind = o.kind;
    if (!['solo', 'duel'].includes(kind) || typeof o.robot !== 'string' || o.robot.length > 48 || !ALONE.includes(o.what) || ![1, 2, 3].includes(o.rounds) || !['match', 'tips'].includes(o.game) || ![1, 2].includes(o.size) || !Number.isInteger(o.each) || o.each < 1 || o.each > 9 || !LEVELS.includes(o.bots) || !FINALS.includes(o.finals)) return false;
    for (const t of T.teams) { t.name = cleanName(t.name) || `Player ${t.id + 1}`; t.in = t.in !== false; t.dev = typeof t.dev === 'string' ? t.dev.slice(0, 90) : ''; }
    if (kind === 'solo') return list(T.runs, r => obj(r) && id(r.p) && Number.isInteger(r.r) && r.r >= 0 && r.r < o.rounds && (r.res == null || obj(r.res) && num(r.res.v) && num(r.res.at) && d(r.res.d)));
    const res = r => r == null || obj(r) && num(r.at) && ['red', 'blue'].every(a => obj(r[a]) && KEYS.every(k => num(r[a][k]))) && (r.dq == null || list(r.dq, id)) && (r.d == null || obj(r.d) && Object.entries(r.d).every(([k, v]) => id(+k) && d(v))) && (r.ft == null || obj(r.ft));
    if (!list(T.quals, m => obj(m) && num(m.n) && ['red', 'blue'].every(a => list(m[a], seat, 2) && m[a].length === o.size) && res(m.res) && (m.sur == null || list(m.sur, id)))) return false; const F = T.fin; if (F == null) return true;
    return obj(F) && Object.hasOwn(TREES, F.type) && list(F.sides, s => list(s, id, 2) && s.length > 0, 4) && (F.pick ? F.sides.length < TREES[F.type].n : F.sides.length === TREES[F.type].n) && list(F.games, g => obj(g) && typeof g.s === 'string' && Number.isInteger(g.red) && Number.isInteger(g.blue) && g.red >= 0 && g.blue >= 0 && g.red < F.sides.length && g.blue < F.sides.length && g.res && res(g.res) && (g.out == null || list(g.out, id))) && (F.out == null || list(F.out, id) && F.out.length > 0 && !F.pick);
  } catch { return false; }
}
