// Reads the leaderboards from GitHub: files on the branch "leaderboard", handed out by raw.githubusercontent.com. It lets every page read them and keeps an answer for five minutes, so a new entry shows after ten at most.
// Nothing here runs before the player opens a leaderboard. Sending is done by the player on GitHub's own page, never from here.
import * as Book from './book.js'; import * as Store from './store.js'; import { LIMITS } from './rules.js'; import { SERVED, PUBLIC_MULTIPLAYER } from '../net/where.js';
const REPO = /^[\w.-]{1,40}\/[\w.-]{1,100}$/, quick = (url, ms) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); return fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: c.signal }).finally(() => clearTimeout(t)); };
let conf = null;
/** {open, season, repo}. From board.json beside index.html, which the owner can change without publishing a version. Without a connection: what was known last. */
export function config() { return conf ||= (async () => { if (SERVED && !PUBLIC_MULTIPLAYER) return { open: false, season: Store.get().season, repo: '' }; /* a copy from somebody's own server, mostly without internet */ try { const c = new AbortController(), t = setTimeout(() => c.abort(), 5000), d = await fetch('./board.json', { cache: 'no-store', signal: c.signal }).then(r => { if (!r.ok) throw 0; return r.json(); }).finally(() => clearTimeout(t)), season = Number.isInteger(d.season) && d.season > 0 && d.season < 9000 ? d.season : 1; if (Store.get().season !== season) Store.change(s => { s.season = season; }); return { open: d.open === true && REPO.test(d.repo), season, repo: REPO.test(d.repo) ? d.repo : '' }; } catch { conf = null; return { open: false, season: Store.get().season, repo: '', off: true }; } })(); }
export const raw = (c, file) => `https://raw.githubusercontent.com/${c.repo}/leaderboard/${file}`;
const parse = (t, robot) => { try { return Book.mend(JSON.parse(t), robot); } catch { return null; } }, got = new Map();
/** The lists of one robot: {d (book.js), at, state: 'new' | 'none' (nobody yet) | 'old' (GitHub did not answer, this is from `at`) | 'off' (never got one)} */
export async function list(robot) {
  const c = await config(), k = got.get(robot); if (k && Date.now() - k.at < 60000) return k; const old = () => { const o = Store.lists()[robot], d = o && parse(o.text, robot); return d ? { d, at: o.at, state: 'old' } : { d: Book.blank(robot), at: 0, state: 'off' }; }; if (!c.repo) return c.off ? old() : { d: Book.blank(robot), at: Date.now(), state: 'none' };
  try { const r = await quick(raw(c, `lists/${robot}.json`), 8000); if (r.status === 404) { const n = { d: Book.blank(robot), at: Date.now(), state: 'none' }; got.set(robot, n); return n; } if (!r.ok) throw 0; const text = await r.text(), d = text.length < 2e6 && parse(text, robot); if (!d) throw 0; const n = { d, at: Date.now(), state: 'new' }; got.set(robot, n); /* d keeps every entry, so that places after the last one shown are right; on the device, older rounds are cut */ const now = Math.max(...Object.keys(d.rounds).map(Number)), cut = l => l.slice(0, LIMITS.shown); Store.keepList(robot, JSON.stringify({ ...d, rounds: Object.fromEntries(Object.entries(d.rounds).map(([k, R]) => [k, +k === now ? R : { ...R, full: cut(R.full), race: cut(R.race) }])) })); return n; } catch { return old(); }
}
/** What was read last, without asking again. */
export const known = robot => got.get(robot) || null;
/** The film of an entry, ready for the viewer. */
export async function film(e) { const [c, { decode }] = await Promise.all([config(), import('../replay/code.js')]), r = await quick(raw(c, `films/${e.i}.txt`), 20000).catch(() => null); if (!r?.ok) throw new Error('This run did not arrive from GitHub. Try again in a moment.'); return decode(await r.text()); }

// ---- sending: a link that opens GitHub's form with everything filled in. GitHub refuses links of more than about 8,000 characters (measured on 23 December 2026), and signing in needs some room.
export const MAX_LINK = 7600;
export function link(c, code, team) { const q = `https://github.com/${c.repo}/issues/new?template=leaderboard-run.yml${team ? '&team=' + team : ''}`, all = `${q}&run=${code}`; return all.length <= MAX_LINK ? { url: all, whole: true } : { url: q, whole: false }; }
export const answers = c => `https://github.com/${c.repo}/issues?q=${encodeURIComponent('is:issue author:@me label:leaderboard')}`, removal = c => `https://github.com/${c.repo}/issues/new?template=leaderboard-remove.yml`;
