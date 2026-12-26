// Ranked against AI drivers with a rating that others can trust: the server hands out the match, the page plays it and sends its inputs, and the server plays them again.
// What counts is only what comes out of the server's own run. Not switched on yet (SOLO=1), see docs/SERVER.md.
import { Worker } from 'node:worker_threads';
import { createHash, randomInt } from 'node:crypto';
import * as Book from '../../src/ranked/book.js';
import { propose, chance, cfgOf } from '../../src/ranked/match.js';
import { decode, SIM, OLD } from '../../src/ranked/replay.js';
import { AUTOS } from '../../src/game/autos.js';
import { PLACEMENT, tier } from '../../src/ranked/rating.js';

export const LADDER = 'solo', LIMIT = { early: 150e3 /* ms: a match takes 158 s, nobody can send it sooner */, late: 45 * 60e3, code: 200000, waiting: 40, perHour: 40 };
const say = (code, text) => Object.assign(new Error(text), { say: true, code }), hash = s => createHash('sha256').update(s).digest('hex');

/** Plays replays again, one after the other, away from the threads that run live matches. */
export class Verifier {
  constructor({ file = new URL('../verify-worker.js', import.meta.url), patience = 180e3 } = {}) { Object.assign(this, { file, patience }); this.jobs = []; this.now = null; }
  get waiting() { return this.jobs.length + (this.now ? 1 : 0); }
  run(rep) { return new Promise((ok, no) => { this.jobs.push({ rep, ok, no }); this.next(); }); }
  spawn() { const w = this.w = new Worker(this.file); w.unref(); w.on('message', m => m.up || this.end(m.err ? 'no' : 'ok', m.err ? new Error(m.err) : m.out)); w.on('error', e => { if (this.w === w) this.w = null; this.end('no', e); }); w.on('exit', () => { if (this.w === w) this.w = null; }); }
  next() { if (this.now || !this.jobs.length) return; const j = this.now = this.jobs.shift(); if (!this.w) this.spawn(); j.t = setTimeout(() => { this.w?.terminate(); this.w = null; this.end('no', new Error('took too long')); }, this.patience); this.w.postMessage(j.rep); }
  end(how, x) { const j = this.now; if (!j) return; clearTimeout(j.t); this.now = null; j[how](x); this.next(); }
  close() { for (const j of this.jobs.splice(0)) j.no(new Error('closed')); return this.w?.terminate(); }
}

export class SoloRanked {
  /** opts: {store, content, verifier, now(), saveReplay(id, text)} */
  constructor({ store, content, verifier = new Verifier(), now = Date.now, saveReplay = () => {}, limit = {} }) { Object.assign(this, { store, content, verifier, now, saveReplay }); this.L = { ...LIMIT, ...limit }; this.tries = new Map(); this.busy = new Set(); }
  /** the account behind the device key of the online part */
  who(key) { if (typeof key !== 'string' || !/^[\w-]{32,64}$/.test(key)) throw say(401, 'Sign in first.'); const a = this.store.accountByKey(hash(key)); if (!a) throw say(401, 'This server does not know this driver.'); if (a.banned) throw say(403, 'This driver is banned from this server.'); return a.id; }
  doc(id) { return Book.mend(this.store.meta('solo:' + id)); }
  /** Saves the logbook, and the rating next to those of the other ladders, so that board() and rank() work. */
  save(id, d) { d = Book.trim(d); this.store.meta('solo:' + id, d); const S = Book.standing(d, this.now()); if (S.games) this.store.setRating(id, S.season, LADDER, { r: S.me.r, rd: S.me.rd, vol: S.me.vol, games: S.games, wins: S.now.w, losses: S.now.l, ties: S.now.t, at: S.at }); return S; }
  view(id, S = Book.standing(this.doc(id), this.now())) { const l = S.last; return { season: S.season, tier: S.tier, r: S.me.r, rd: S.me.rd, games: S.games, total: S.total, streak: S.streak, rank: S.games >= PLACEMENT ? this.store.rank(S.season, LADDER, id, PLACEMENT) : null, last: l && { id: l.id, d: l.d, p: l.p, before: l.before, after: l.after } }; }
  /** Matches whose page never came back */
  tidy(id, d) { let n = 0; for (const k of Object.keys(d.open)) if (!this.busy.has(k) && this.now() - d.open[k].at > this.L.late) { Book.orphan(d, k, this.now()); n++; } if (n) this.save(id, d); return d; }

  /** The match that is waiting for this driver. It stays the same until it is played. */
  next(id) { const d = this.tidy(id, this.doc(id)), S = Book.standing(d, this.now()); if (!d.next) { d.next = { id: 's' + randomInt(2 ** 40).toString(36) + this.now().toString(36), ...propose(S.me, { seed: randomInt(2 ** 32), games: S.total.n, robots: this.content.ids }) }; this.store.meta('solo:' + id, d); } return { match: d.next, p: chance(S.me, d.next), me: this.view(id, S) }; }
  /** From here on it counts. The robot and the AUTO routine are fixed now. */
  start(id, { match, robot, variant, auto } = {}) {
    const t = this.now(), h = (this.tries.get(id) || []).filter(x => t - x < 3600e3); if (h.length >= this.L.perHour) throw say(429, 'That is a lot of matches in one hour. Take a break.'); const d = this.tidy(id, this.doc(id)); if (Object.keys(d.open).length) throw say(409, 'A ranked match of yours is still open.'); if (!d.next || d.next.id !== match) throw say(409, 'This match is not yours any more.');
    if (typeof robot !== 'string' || !this.content.resolve(robot, variant)) throw say(400, 'This server does not have that robot.'); if (!AUTOS.some(a => a.id === auto)) throw say(400, 'Unknown AUTO routine.'); const own = this.content.resolve(robot, variant).variant; h.push(t); this.tries.set(id, h); const me = { robot, ...(own ? { variant: own } : null), auto }, m = d.next; Book.begin(d, { ...m, ...me }, t); this.store.meta('solo:' + id, d); return { cfg: cfgOf(m, me) };
  }
  leave(id, { match } = {}) { const d = this.doc(id); if (!d.open[match] || this.busy.has(match)) throw say(409, 'This match is not open.'); Book.finish(d, match, { score: 0, how: 'left' }, this.now()); return { me: this.view(id, this.save(id, d)) }; }
  /** The inputs of a finished match. Answers when the server has played it again: {ok, result, me}. */
  async finish(id, { match, code } = {}) {
    const o = this.doc(id).open[match]; if (!o || this.busy.has(match)) throw say(409, 'This match is not open.'); if (typeof code !== 'string' || code.length > this.L.code) throw say(413, 'This replay is too long.'); if (this.now() - o.at < this.L.early) throw say(425, 'A match takes longer than that.'); if (this.verifier.waiting >= this.L.waiting) throw say(503, 'The server is checking many matches. Send it again in a minute.');
    let out = null, err = null; this.busy.add(match); // from here on a second copy is refused
    try { let rep; try { rep = await decode(code); } catch (e) { throw say(400, e.message); } if (rep.sim !== SIM) throw say(409, rep.sim > SIM ? 'The server still runs an older version of the game. Try again later.' : OLD); if (JSON.stringify(rep.cfg) !== JSON.stringify(cfgOf(o, { robot: o.robot, variant: o.variant, auto: o.auto }))) throw say(400, 'This is another match.'); try { out = await this.verifier.run(rep); } catch (e) { err = e; } } finally { this.busy.delete(match); } const d = this.doc(id); if (!d.open[match]) throw say(409, 'This match is not open.'); const t = this.now();
    if (err && /closed|too long|exit/.test(err.message)) throw say(503, 'The server could not check the match. Send it again.'); // our fault: the match stays open
    if (!out?.ok) { const r = Book.orphan(d, match, t, 'differs'); return { ok: false, counted: r.counted, text: r.counted ? 'The replay does not give the same match, for the second time in ten matches. It counts as a loss.' : 'The replay does not give the same match here. It does not count. Reload the page, the game may have been updated.', me: this.view(id, this.save(id, d)) }; }
    const R = out.result, mine = o.side.startsWith('red') ? 'red' : 'blue', you = R[mine], opp = R[mine === 'red' ? 'blue' : 'red'], score = R.red0 || you < opp ? 0 : you > opp ? 1 : .5; Book.finish(d, match, { score, how: 'played', you, opp, card: !!R.red0 }, t); this.saveReplay(match, code); return { ok: true, result: { red: R.red, blue: R.blue, winner: R.winner }, score, me: this.view(id, this.save(id, d)) };
  }
  board(season, limit = 100) { const now = Book.seasonAt(this.now()), s = Number.isInteger(season) && season > 0 && season <= now ? season : now; return { season: s, rows: this.store.board(s, LADDER, { min: PLACEMENT, limit }).map((r, i) => ({ n: i + 1, name: r.name, tag: r.tag, region: r.region, rating: Math.round(r.r), rd: Math.round(r.rd), tier: tier(r.r).index, games: r.games, wins: r.wins })) }; }
  /** removing an account removes its logbook */
  forget(id) { this.store.meta('solo:' + id, null); }
}

/** HTTP: GET api/solo/next | me | board?season=n, POST api/solo/start | leave | finish. Key in the header `authorization: Bearer <device key>`. */
export function soloHandler(solo) {
  const reply = (s, code, o) => { const b = JSON.stringify(o); s.writeHead(code, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(b), 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); s.end(b); };
  const body = q => new Promise((ok, no) => { let t = '', n = 0; q.setEncoding('utf8'); q.on('error', no); q.on('data', d => { n += d.length; if (n <= LIMIT.code + 2000) t += d; }); q.on('end', () => { if (n > LIMIT.code + 2000) return no(say(413, 'Too long.')); try { const o = JSON.parse(t); if (!o || typeof o !== 'object') throw 0; ok(o); } catch { no(say(400, 'Send JSON.')); } }); });
  return async (q, s) => {
    const u = new URL(q.url, 'http://x'), what = u.pathname.slice('/api/solo/'.length), key = () => solo.who(/^Bearer ([\w-]+)$/.exec(q.headers.authorization || '')?.[1]);
    try {
      if (q.method === 'GET') { if (what === 'board') return reply(s, 200, solo.board(+u.searchParams.get('season') || 0)); if (what === 'me') return reply(s, 200, solo.view(key())); if (what === 'next') return reply(s, 200, solo.next(key())); throw say(404, 'Not found'); }
      if (q.method !== 'POST') throw say(405, 'Method not allowed'); if (!['start', 'leave', 'finish'].includes(what)) throw say(404, 'Not found'); let own = false; try { own = !q.headers.origin || new URL(q.headers.origin).host === q.headers.host; } catch {} if (!own) throw say(403, 'Forbidden'); const id = key(); if (!/^application\/json/.test(q.headers['content-type'] || '')) throw say(415, 'Send JSON.'); return reply(s, 200, await solo[what](id, await body(q)));
    } catch (e) { if (!e.say) console.error('solo', what, e); if (!s.headersSent) reply(s, e.say ? e.code : 500, { error: e.say ? e.message : 'Something went wrong.' }); }
  };
}
