// A single-player FTC event as plain JSON state plus functions on it. Rules: Competition Manual TU14, section 13 and 10.6.
import { rngFrom, pickOne, shuffle } from './rng.js';
import { fastMatch } from './model.js';
import { other, winnerOf } from './summary.js';

export const ROUNDS = 5;                                  // 13.6.1: 5 or 6 qualification matches per team
export const SIZES = [12, 16];
export const DIFFICULTY = {
  local:    { name: 'Local meet', mix: { rookie: .6, regional: .4, worlds: 0 } },
  regional: { name: 'Regional', mix: { rookie: .25, regional: .55, worlds: .2 } },
  worlds:   { name: 'Worlds', mix: { rookie: 0, regional: .4, worlds: .6 } },
};
// Invented team names. Numbers start at 90000, far above any number FIRST has given out.
const NAMES = ['Gear Herons', 'Torque Tides', 'Lantern Logic', 'Copper Comets', 'Static Otters', 'Northbound Bolts', 'Paper Rockets', 'Velvet Voltage', 'Second Stage', 'Quiet Thunder', 'Mango Mechanics', 'Rust Belt Robins', 'Hexa Harbor', 'Loose Screws Club', 'Tidal Drive', 'Pixel Foxes', 'Granite Gears', 'Moonshot Mules', 'Cedar Circuits', 'Blue Kettle', 'Overdrive Owls', 'Sixth Bearing', 'Snap Ring Society', 'Kite and Key', 'Cardinal Clamp', 'Dune Runners', 'Magnet Magpies', 'Half Hitch', 'Solder Swans', 'Tin Can Alley', 'Riverside Ratchets', 'Zero Backlash'];

/** Number of playoff ALLIANCES, Table 13-2. */
export const allianceCount = n => n <= 10 ? 2 : n <= 20 ? 4 : n <= 40 ? 6 : 8;
export const teamOf = (ev, id) => ev.teams[id];
export const you = ev => ev.teams[ev.you];

export function createEvent({ seed = 1, size = 12, difficulty = 'regional', robots, player }) {
  const ev = { v: 1, seed, rs: seed | 0, size, difficulty, you: 0, stage: 'quals', teams: [], quals: [], sel: null, alliances: [], playoffs: [], made: Date.now() };
  const rng = rngFrom(ev), names = shuffle(NAMES, rng), nums = new Set(), mix = DIFFICULTY[difficulty].mix;
  const wanted = ['worlds', 'regional'].flatMap(l => Array(Math.round(mix[l] * (size - 1))).fill(l)), levels = shuffle([...wanted, ...Array(size).fill('rookie')].slice(0, size - 1), rng);
  let bag = [];
  for (let i = 0; i < size; i++) {
    let number; do number = 90000 + Math.floor(rng() * 9999); while (nums.has(number)); nums.add(number);
    if (!bag.length) bag = shuffle(robots, rng);
    ev.teams.push(i === 0 ? { id: 0, name: player.name || 'You', number: player.number || '', robot: player.robot, level: 'regional', you: true, sort: rng() }
      : { id: i, name: names[i - 1], number: String(number), robot: bag.pop(), level: levels[i - 1], sort: rng() });
  }
  ev.quals = schedule(size, ROUNDS, rng); return ev;
}

/** One ALLIANCE partner per match, each team once per round. Criteria in the manual's order (13.6.2): rest, partners, opponents, colour. */
export function schedule(n, rounds, rng) {
  if (n % 4) throw new Error('team count must be a multiple of 4');
  const per = n / 4, ids = [...Array(n).keys()], order = [];
  for (let r = 0; r < rounds; r++) order.push(...shuffle(ids, rng));
  const cost = () => {
    const last = Array(n).fill(-9), ally = {}, opp = {}, col = Array(n).fill(0); let c = 0;
    for (let m = 0; m < per * rounds; m++) {
      const q = order.slice(m * 4, m * 4 + 4);
      for (let i = 0; i < 4; i++) {
        const t = q[i]; if (m - last[t] === 1) c += 1000; else if (m - last[t] === 2) c += 3; last[t] = m; col[t] += i < 2 ? 1 : -1;
        for (let j = i + 1; j < 4; j++) { const k = Math.min(t, q[j]) * n + Math.max(t, q[j]), same = (i < 2) === (j < 2), b = same ? ally : opp; c += (same ? 120 : 12) * (b[k] || 0); b[k] = (b[k] || 0) + 1; }
      }
    }
    for (const v of col) if (Math.abs(v) > 1) c += 2 * (Math.abs(v) - 1); return c;
  };
  let best = cost();
  for (let k = 0; k < 2600 && best > 0; k++) {
    const r = Math.floor(rng() * rounds) * n, i = r + Math.floor(rng() * n), j = r + Math.floor(rng() * n); if (i === j) continue;
    [order[i], order[j]] = [order[j], order[i]]; const c = cost(), heat = 30 * (1 - k / 2600) ** 2;
    if (c <= best || rng() < Math.exp((best - c) / (heat + 1e-6))) best = c; else [order[i], order[j]] = [order[j], order[i]];
  }
  return [...Array(per * rounds)].map((_, m) => ({ n: m + 1, red: order.slice(m * 4, m * 4 + 2), blue: order.slice(m * 4 + 2, m * 4 + 4), res: null }));
}

// ---- ranking (13.6.3, Table 13-1) -----------------------------------------------------------------------------------
/** Sorted rows: RANKING SCORE, average points without fouls, average TIPS, average AUTO points, random. */
export function standings(ev) {
  const rows = ev.teams.map(t => ({ id: t.id, rp: 0, pts: 0, tips: 0, auto: 0, n: 0, w: 0, l: 0, t: 0, sort: t.sort }));
  for (const m of ev.quals) if (m.res) for (const a of ['red', 'blue']) for (const id of m[a]) {
    const s = m.res[a], o = m.res[other(a)], r = rows[id]; r.n++;
    if (m.res.dq?.includes(id)) { r.l++; continue; }       // a DISQUALIFIED team gets 0 in every criterion
    r.rp += s.rp; r.pts += s.total - s.fouls; r.tips += s.tips; r.auto += s.auto; r[s.total > o.total ? 'w' : s.total < o.total ? 'l' : 't']++;
  }
  for (const r of rows) { const n = r.n || 1; r.rs = r.rp / n; r.pts /= n; r.tips /= n; r.auto /= n; }
  rows.sort((a, b) => b.rs - a.rs || b.pts - a.pts || b.tips - a.tips || b.auto - a.auto || a.sort - b.sort); rows.forEach((r, i) => { r.rank = i + 1; }); return rows;
}
/** Points each team seems to add by itself: least squares over ALLIANCE points without fouls (what scouts call OPR), lightly damped. */
export function ownPoints(ev) {
  const n = ev.teams.length, A = [...Array(n)].map((_, i) => { const r = Array(n + 1).fill(0); r[i] = .35; return r; }), rows = [];
  for (const m of ev.quals) if (m.res) for (const a of ['red', 'blue']) rows.push([m[a], m.res[a].total - m.res[a].fouls]);
  const avg = rows.length ? rows.reduce((s, r) => s + r[1], 0) / rows.length / 2 : 0; for (let i = 0; i < n; i++) A[i][n] = .35 * avg;
  for (const [t, y] of rows) for (const i of t) { A[i][n] += y; for (const j of t) A[i][j]++; }
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) if (k !== i) { const f = A[k][i] / A[i][i]; for (let j = i; j <= n; j++) A[k][j] -= f * A[i][j]; }
  return A.map((r, i) => r[n] / r[i]);
}

// ---- results --------------------------------------------------------------------------------------------------------
const lineup = (ev, m) => ev.stage === 'quals' ? { red: m.red, blue: m.blue } : { red: ev.alliances[m.red].teams, blue: ev.alliances[m.blue].teams };
export const teamsIn = (ev, m) => lineup(ev, m);
export const isYours = (ev, m) => { const t = lineup(ev, m); return t.red.includes(ev.you) ? 'red' : t.blue.includes(ev.you) ? 'blue' : null; };

/** The match to be played now, or null when the current stage needs something else. */
export function current(ev) {
  if (ev.stage === 'quals') return ev.quals.find(m => !m.res) || null;
  if (ev.stage === 'playoffs') return ev.playoffs.find(m => !m.winner && m.red != null && m.blue != null) || null;
  return null;
}
/** Matches still to come up to and including your next one. Empty list of yours = you have no more matches in this stage. */
export function upcoming(ev) {
  if (ev.stage === 'playoffs') { const m = current(ev); return m ? [m] : []; }
  const left = ev.quals.filter(m => !m.res), i = left.findIndex(m => isYours(ev, m)); return i < 0 ? left : left.slice(0, i + 1);
}
/** Cards by team id for this match: 1 = yellow, 2 or more = red. Yellows carry over and add up (10.6.1, 10.6.3). */
function applyCards(ev, m, res, cardsByTeam) {
  const dq = [], T = lineup(ev, m);
  if (ev.stage === 'quals') { for (const [id, c] of Object.entries(cardsByTeam)) { const t = ev.teams[id]; if (c >= 2 || t.yellow) dq.push(+id); t.yellow = true; } }
  else for (const a of ['red', 'blue']) { const c = T[a].reduce((s, id) => s + (cardsByTeam[id] || 0), 0), A = ev.alliances[m[a]]; if (!c) continue; if (c >= 2 || A.yellow) dq.push(...T[a]); A.yellow = true; }
  if (dq.length) res.dq = dq; if (Object.keys(cardsByTeam).length) res.carded = Object.keys(cardsByTeam).map(Number);
}
/** Store the result of `m` (current(ev)). res = {red, blue} compact scores. how: 'you' | 'watched' | 'fast'. */
export function record(ev, m, { red, blue }, { how = 'fast', cards = {} } = {}) {
  const res = { red, blue, how }; applyCards(ev, m, res, cards);
  if (ev.stage === 'quals') { m.res = res; if (ev.quals.every(q => q.res)) endQuals(ev); return res; }
  (m.games ||= []).push(res); const T = lineup(ev, m), out = a => T[a].some(id => res.dq?.includes(id));
  let w = winnerOf(res); if (out('red') !== out('blue')) w = out('red') ? 'blue' : 'red'; else if (out('red')) w = 'tie';
  if (w !== 'tie') { m.winner = w; advance(ev, m); }       // 13.7.2: ties play another match
  return res;
}
/** Decide the current match with the fast model. */
export function simulate(ev) {
  const m = current(ev); if (!m) return null; const T = lineup(ev, m), t = a => T[a].map(id => ev.teams[id]);
  record(ev, m, fastMatch({ red: t('red'), blue: t('blue') }, rngFrom(ev))); return m;
}

// ---- ALLIANCE selection (13.7.1) ------------------------------------------------------------------------------------
function endQuals(ev) {
  for (const t of ev.teams) t.yellow = false;               // yellow cards are cleared after qualification
  ev.ranks = standings(ev).map(r => r.id); ev.own = ownPoints(ev); ev.stage = 'selection'; ev.sel = { n: allianceCount(ev.teams.length), declined: [], invite: null, log: [] };
}
const taken = ev => new Set(ev.alliances.flatMap(a => a.teams));
/** Teams without an ALLIANCE in rank order. The first one is the lead whose turn it is: picking a lead promotes everyone below. */
export const unpicked = ev => { const s = taken(ev); return ev.ranks.filter(id => !s.has(id)); };
export const canInvite = ev => unpicked(ev).slice(1).filter(id => !ev.sel.declined.includes(id));
/** 'pick' = you choose, 'invited' = you answer, 'bots' = call selectionStep, 'over' = ALLIANCES are complete. */
export function selectionState(ev) {
  if (ev.stage !== 'selection') return 'over'; const lead = unpicked(ev)[0];
  return ev.sel.invite ? (ev.sel.invite.to === ev.you ? 'invited' : 'bots') : lead === ev.you ? 'pick' : 'bots';
}
export function invite(ev, to) { const from = unpicked(ev)[0]; if (!canInvite(ev).includes(to)) throw new Error('that team cannot be invited'); ev.sel.invite = { from, to }; }
export function answer(ev, yes) {
  const { from, to } = ev.sel.invite, no = ev.alliances.length + 1; ev.sel.invite = null; ev.sel.log.push({ no, from, to, yes });
  if (!yes) { ev.sel.declined.push(to); if (canInvite(ev).length) return; ev.alliances.push({ no, teams: [from] }); }   // nobody left to ask: incomplete ALLIANCE
  else ev.alliances.push({ no, teams: [from, to] });
  if (ev.alliances.length === ev.sel.n) startPlayoffs(ev);
}
/** One bot action: invite the strongest free team, or answer an invitation. */
export function selectionStep(ev) {
  const free = unpicked(ev), own = ev.own;
  if (!ev.sel.invite) return invite(ev, canInvite(ev).reduce((a, b) => own[b] > own[a] ? b : a));
  const { from, to } = ev.sel.invite, leadsAfter = ev.sel.n - ev.alliances.length - 1, place = free.indexOf(to) - 1;      // would this team lead an ALLIANCE itself?
  if (place >= leadsAfter) return answer(ev, true);
  const others = free.filter(id => id !== from && id !== to).sort((a, b) => own[b] - own[a]);                             // roughly who is left on its own turn
  answer(ev, own[from] * 1.05 >= (own[others[Math.min(others.length - 1, place * 2 + 1)]] ?? 0));
}

// ---- playoffs (13.7.2 to 13.7.4) ------------------------------------------------------------------------------------
// [match, round, bracket, red, blue]. A1 = ALLIANCE 1, W1/L1 = winner/loser of match 1. Tables 13-3 and 13-4.
const BRACKET = {
  2: [[1, 'Final', '', 'A1', 'A2'], [2, 'Final', '', 'A1', 'A2'], [3, 'Final', '', 'A1', 'A2']],
  4: [[1, 'Round 1', 'Upper', 'A1', 'A4'], [2, 'Round 1', 'Upper', 'A2', 'A3'], [3, 'Round 2', 'Lower', 'L1', 'L2'], [4, 'Round 2', 'Upper', 'W1', 'W2'], [5, 'Round 3', 'Lower', 'L4', 'W3'], [6, 'Final', '', 'W4', 'W5'], [7, 'Final', '', 'W4', 'W5']],
};
function startPlayoffs(ev) {
  ev.stage = 'playoffs'; ev.playoffs = BRACKET[ev.sel.n].map(([n, round, side, r, b]) => ({ n, round, side, from: [r, b], red: null, blue: null, games: [], winner: null })); fill(ev);
}
const losses = (ev, a) => ev.playoffs.filter(m => m.winner && m[other(m.winner)] === a).length;
function fill(ev) {
  const at = s => { const k = +s.slice(1), m = ev.playoffs[k - 1]; return s[0] === 'A' ? k - 1 : !m.winner ? null : s[0] === 'W' ? m[m.winner] : m[other(m.winner)]; };
  for (const m of ev.playoffs) { if (m.n > 1 && needless(ev, m)) { m.skip = true; continue; } m.red = at(m.from[0]); m.blue = at(m.from[1]); }
}
/** The last final is only played when both finalists have lost once. */
const needless = (ev, m) => { const f = ev.playoffs.filter(x => x.round === 'Final'); if (m !== f.at(-1)) return false; return !f.slice(0, -1).every(x => x.winner) || [0, 1, 2, 3].some(a => ev.alliances[a] && losses(ev, a) === 0); };
function advance(ev, m) {
  for (const x of ev.playoffs) delete x.skip; fill(ev);
  const beaten = m[other(m.winner)]; if (losses(ev, beaten) >= 2) ev.alliances[beaten].out = m.n;
  const alive = ev.alliances.map((a, i) => i).filter(i => losses(ev, i) < 2);
  if (alive.length === 1) { ev.stage = 'done'; ev.champion = alive[0]; for (const x of ev.playoffs) if (!x.winner) x.skip = true; }
}
export const yourAlliance = ev => ev.alliances.findIndex(a => a.teams.includes(ev.you));
/** 1 = winner, 2 = finalist, then in the order of leaving. null while it can still change or without an ALLIANCE. */
export function placeOf(ev, a) {
  if (ev.champion === a) return 1; if (a < 0 || losses(ev, a) < 2) return null;
  return 1 + ev.alliances.filter((x, i) => i !== a && (i === ev.champion || losses(ev, i) < 2 || x.out > ev.alliances[a].out)).length;
}
/** Is this a saved event that can go on? Also drops a last result that cannot be shown. */
export function whole(ev) {
  const obj = v => !!v && typeof v === 'object' && !Array.isArray(v), num = v => typeof v === 'number' && isFinite(v), list = (v, f) => Array.isArray(v) && v.every(f); if (!obj(ev) || ev.v !== 1 || !Object.hasOwn(DIFFICULTY, ev.difficulty) || !num(ev.rs)) return false;
  const n = Array.isArray(ev.teams) ? ev.teams.length : 0, team = id => Number.isInteger(id) && id >= 0 && id < n, score = r => obj(r) && ['red', 'blue'].every(a => obj(r[a]) && ['total', 'fouls', 'tips', 'auto', 'rp'].every(k => num(r[a][k]))), side = i => i === null || Number.isInteger(i) && i >= 0 && i < ev.alliances.length;
  if (n < 4 || !ev.teams.every((t, i) => obj(t) && t.id === i && typeof t.robot === 'string' && typeof t.name === 'string' && num(t.sort)) || !team(ev.you) || !ev.teams[ev.you].you) return false;
  if (!list(ev.quals, m => obj(m) && num(m.n) && ['red', 'blue'].every(a => list(m[a], team) && m[a].length === 2) && (m.res === null || score(m.res))) || !ev.quals.length || !list(ev.alliances, a => obj(a) && list(a.teams, team) && a.teams.length)) return false;
  if (ev.last && !(obj(ev.last) && typeof ev.last.t === 'string' && score(ev.last.res))) ev.last = null; if (ev.stage === 'quals') return ev.quals.some(m => !m.res);
  const S = ev.sel; if (ev.quals.some(m => !m.res) || !list(ev.ranks, team) || ev.ranks.length !== n || !list(ev.own, num) || ev.own.length !== n || !obj(S) || !BRACKET[S.n] || !list(S.declined, team) || !list(S.log, l => obj(l) && team(l.from) && team(l.to)) || S.invite && !(obj(S.invite) && team(S.invite.from) && team(S.invite.to))) return false;
  if (ev.stage === 'selection') return ev.alliances.length < S.n; if (!['playoffs', 'done'].includes(ev.stage) || ev.alliances.length !== S.n || !list(ev.playoffs, m => obj(m) && num(m.n) && list(m.from, s => typeof s === 'string') && side(m.red) && side(m.blue) && list(m.games, score) && [null, 'red', 'blue'].includes(m.winner)) || ev.playoffs.length !== BRACKET[S.n].length) return false;
  return ev.stage === 'done' ? !!ev.alliances[ev.champion] : !!current(ev);
}
