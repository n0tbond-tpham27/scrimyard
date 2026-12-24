// A tournament as text for a message, and as a table for a spreadsheet. what: { robot(id) } gives the name of a robot.
import { ranking, places, series, solo, team, robotOf, awards, stage, AI, winnerOf, other, lineup } from './state.js';
import { drillById } from '../modes/drills.js';

/** The value of a run in words: '34.2 s', '118', '17 of 20'. */
export function runText(T, res) {
  if (!res) return ''; const w = T.opts.what; if (w === 'race') return res.ok ? `${res.v.toFixed(2)} s` : `${res.tips || 0} of 3 tips`; if (w === 'full') return `${res.v} points`;
  const d = drillById(w); return d.mode === 'count' ? `${res.v} of ${d.of}` : res.ok ? `${res.v.toFixed(1)} s` : 'Time ran out';
}
export const KIND = { race: 'Race to 3 TIPS', full: 'Full match', tips: '3 TIPs', match: 'Full match' };
export const nameOfWhat = T => solo(T) ? KIND[T.opts.what] || drillById(T.opts.what).name : KIND[T.opts.game];
/** One award: [what it is called, its number] */
export function awardText(T, a) {
  const n = v => `${Math.round(v * 10) / 10}`; return { tips: ['Most TIPS in one match', `${a.v}`], first: ['Fastest first TIP', `${a.v.toFixed(1)} s`], clean: ['Cleanest driver', a.v ? `${n(a.v)} fouls a match` : 'no foul'], aim: ['Best aim', `${a.v} % of ${a.shots} shots`], score: ['Highest score', `${a.v} points`],
    up: ['Most improved', T.opts.what === 'full' ? `${a.v} points more` : drillById(T.opts.what)?.mode === 'count' ? `${a.v} more` : `${a.v.toFixed(1)} s faster`] }[a.id];
}
const plain = (T, ids, by = ' + ') => ids.map(id => id === AI ? 'AI' : team(T, id).name).join(by);
/** For sentences: a name written from right to left keeps to itself, or the numbers beside it would change places. */
export const names = (T, ids, by = ' + ') => ids.map(id => plain(T, [id])).map(n => /[\u0590-\u08ff\ufb1d-\ufefc]/.test(n) ? `\u2068${n}\u2069` : n).join(by);
/** What is behind a place: the best run, the ranking score, or for whoever won the final that. */
export function placeText(T, id, rows = ranking(T)) { const f = T.fin && !T.fin.pick && series(T).at(-1); if (f?.winner && T.fin.sides[f[f.winner]].includes(id)) return f.walk ? 'Final won by walk-over' : `Final won ${f.wins[f.winner]} to ${f.wins[other(f.winner)]}`; const r = rows.find(r => r.id === id); return solo(T) ? runText(T, r.best) : r.n ? `${r.rs.toFixed(2)} RS` : ''; }
export function text(T, { robot, day = '', say = x => x }) {
  const rows = ranking(T), l = [`${say('Scrimyard tournament')}${day ? ', ' + day : ''}`, say(nameOfWhat(T)) + (T.opts.robot ? `, ${robot(T.opts.robot)}` : ''), '']; for (const p of places(T)) l.push(`${p.place}. ${names(T, p.ids)}: ${say(placeText(T, p.ids[0], rows))}${T.opts.robot ? '' : ` (${p.ids.map(id => robot(robotOf(T, id))).join(', ')})`}`);
  const a = awards(T); if (a.length) l.push('', ...a.map(x => { const [t, v] = awardText(T, x); return `${say(t)}: ${names(T, x.who, ', ')} (${say(v)})`; })); return l.join('\n');
}
/** Every cell in quotes. A cell that begins like a formula gets an apostrophe, or a spreadsheet would work it out. */
const cell = v => { v = v == null ? '' : typeof v === 'number' ? String(v) : /^[=+\-@\t\r]/.test(v) ? "'" + v : v; return typeof v === 'string' && !/^-?\d+(\.\d+)?$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
export function csv(T, { robot }) {
  const L = [], add = (...c) => L.push(c.map(cell).join(',')), rows = ranking(T), place = new Map(places(T).flatMap(p => p.ids.map(id => [id, p.place])));
  if (solo(T)) { add('Place', 'Name', 'Robot', 'Best', ...[...Array(T.opts.rounds)].map((_, i) => `Run ${i + 1}`)); for (const r of rows) add(place.get(r.id) ?? '', team(T, r.id).name, robot(robotOf(T, r.id)), runText(T, r.best), ...r.all.map(x => runText(T, x)));
    add(); add('Run', 'Name', 'Value', 'Seconds', 'TIPS', 'Shots', 'In the CELL', 'Collected', 'Fouls', 'Note'); for (const r of T.runs) if (r.res) add(r.r + 1, team(T, r.p).name, r.res.v, r.res.t ?? '', r.res.tips ?? '', ...(r.res.d || ['', '', '', '']).slice(0, 4), r.off ? 'cancelled' : r.res.hand ? 'by hand' : ''); return '\ufeff' + L.join('\r\n') + '\r\n'; }
  add('Place', 'Name', 'Robot', 'Rank after qualification', 'Matches', 'Ranking score', 'Average points', 'Average TIPS', 'Average AUTO', 'Won', 'Lost', 'Tied'); const r2 = v => Math.round(v * 100) / 100;
  for (const r of rows) add(place.get(r.id) ?? '', team(T, r.id).name, robot(robotOf(T, r.id)), r.rank, r.n, r2(r.rs), r2(r.pts), r2(r.tips), r2(r.auto), r.w, r.l, r.t); add();
  add('Match', 'Red', 'Blue', 'Red points', 'Blue points', 'Red RP', 'Blue RP', 'Red TIPS', 'Blue TIPS', 'Winner', 'Note'); const line = (t, x, s) => add(t, plain(T, x.red), plain(T, x.blue), s.red.total, s.blue.total, s.red.rp, s.blue.rp, s.red.tips, s.blue.tips, winnerOf(s), [x.off && 'cancelled', s.hand && 'by hand', s.dq?.length && `RED CARD: ${plain(T, s.dq)}`].filter(Boolean).join(', '));
  for (const m of T.quals) if (m.res) line(m.n, m, m.res); for (const s of series(T)) { s.games.forEach((g, i) => line(s.games.length > 1 ? `${s.round}, game ${i + 1}` : s.round, lineup(T, { s, g }), g.res)); if (s.walk) add(s.round, plain(T, T.fin.sides[s.red]), plain(T, T.fin.sides[s.blue]), ...Array(6).fill(''), s.winner, 'walk-over'); } return '\ufeff' + L.join('\r\n') + '\r\n';
}
export const over = T => stage(T) === 'over';
