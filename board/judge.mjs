// Decides what happens with one issue. Knows the lists and the rules, but neither GitHub nor git: test/board.test.mjs asks it directly.
// Nothing from an issue is ever repeated in an answer, used as a file name or run: only numbers and names from our own lists, and the GitHub name after a check.
import * as Book from '../src/board/book.js';
import { LIMITS, boardOf, goodTeam, show, worth } from '../src/board/rules.js';
import { find } from '../src/board/run.js';
import { sketch, alike, ALIKE } from '../src/board/same.js';
import { badWord } from '../src/shared/names.js';

export const OFF = /- \[[xX]\] Take all my runs off the leaderboards/, HINT = 'SB1.';
const day = t => new Date(t).toISOString().slice(0, 10), NAME = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/;
/** The team number from the form ("### FTC team number" and the line below), or null. */
export const teamIn = body => { const m = /^### FTC team number[^\n]*\n+\s*(\d{1,5})\s*$/m.exec(body.replace(/\r/g, '').slice(0, 70000)); return m && goodTeam(m[1]); };
/** Is this issue ours? 'run', 'off' (take me off the list) or null. */
export function kindOf(x) { if (!x || x.pull_request || x.state !== 'open' || x.user?.type !== 'User' || !Number.isInteger(x.user.id) || typeof x.body !== 'string') return null; return OFF.test(x.body) ? 'off' : x.body.includes(HINT) ? 'run' : null; }

/** issue: from GitHub. S: the store (store.mjs). checker: {run(text)}. Returns {ok, text} for the answer; changes S when the run counts. quiet: close without words (somebody floods). */
export async function judge(x, S, checker, { now = Date.now(), robots, names = {}, links = {} }) {
  const u = x.user.id, today = day(now), tail = links.off ? `\n\n<sub>This answer comes from a program. [Take my runs off the list](${links.off})</sub>` : '', no = text => ({ ok: false, text: text + tail });
  if (kindOf(x) === 'off') { const n = S.forget(u); return { ok: true, off: true, text: n ? `Done: ${n} ${n === 1 ? 'entry' : 'entries'} of yours taken off, together with the stored runs. The game shows it within 10 minutes. Your issues here stay until the owner of this page deletes them.` : 'There is no entry of yours on the leaderboards.' }; }
  if (S.blocked(u)) return { ok: false, quiet: true }; const n = S.count(today, u); if (n > LIMITS.perDay) return n > LIMITS.perDay + 3 ? { ok: false, quiet: true } : no(`That is more than ${LIMITS.perDay} runs today. Tomorrow you can send again; your best runs stay in your game until then.`);
  if (x.body.length > 70000) return no('This text is too long to be a run from the game.'); const code = find(x.body); if (!code || code.length > LIMITS.text) return no('There is no complete run in this text. In the game, press **Send to the leaderboard** again and paste the whole text.');
  const c = await checker.run(code); if (c.say) return no(c.say); if (c.err) { S.log?.(`#${x.number}: ${c.err}`); return no('This run could not be played again here. If it happens twice with a fresh run, please open an ordinary issue and tell us.'); }
  const { rep, result: r } = c, { board, robot, round } = rep.cfg, B = boardOf(board), value = worth(board, r); if (!robots.includes(robot)) return no('This robot has no leaderboard.');
  if (!c.ok || value == null) return no(`Played again here, this run ends differently (${r.you} points, ${r.tips} TIPS). It was changed, or the browser computes a little differently. It does not count.`);
  const k = sketch(rep.ops), other = S.seen().find(s => s.u !== u && alike(k, s.k) >= ALIKE); if (other) return no('The inputs of this run are the same as in a run that somebody else sent before. Only runs that you drove yourself count.');
  const e = { n: NAME.test(x.user.login) ? x.user.login : 'driver', u, v: value, d: today, i: x.number, r: rep.id }, t = teamIn(x.body); if (t) e.t = t; if (badWord(e.n)) e.n = 'driver';
  S.remember({ u, i: x.number, k }); const p = S.add(robot, round, board, e, { code, film: c.film }), what = `${names[robot] || robot}, ${B.name}`;
  if (!p.kept) return { ok: true, text: `The run is real: **${show(board, value)}** (${what}). ${p.before && p.place ? `Your entry stays ${show(board, p.before.v)}, place ${p.place} of ${p.of}, because that one is ${B.better > 0 ? 'higher' : 'faster'} or came first.` : `The list holds the best ${LIMITS.kept}, and this was not among them.`}${tail}` };
  return { ok: true, listed: true, text: `On the list: **${show(board, value)}**, place **${p.place}** of ${p.of} (${what}).${p.before ? ` Before: ${show(board, p.before.v)}.` : ''} The game shows it within 10 minutes.${tail}` };
}
