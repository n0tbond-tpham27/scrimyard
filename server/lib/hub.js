// People, rooms, queues, ratings and moderation. Every message from outside is checked here; nothing a client says about a match result counts.
import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { SEATS, LEVELS, PHRASES } from '../../src/net/shared.js';
import { DRIVE, knownAuto } from '../../src/game/autos.js';
import { cleanText, INPUT_MAX } from '../../src/net/codec.js';
import { Matchmaker, QUEUES } from './matchmaker.js';
import { WIRE, WIRE_MIN } from '../../src/net/wire.js';
import { START, rateMatch, expected, team as teamOf, idle, softReset } from './rating.js';
import { rankOf, rankName, move, moment, home, repeatWeight, leadOf, proven, seasonOf, seasonStart, FIRST_SEASON } from '../../src/ranked/points.js';
import { Pulse, nextNight } from './pulse.js';
import { AUTH, ACCOUNT } from './accounts.js';
import { LOBBY, LOBBY_ON } from './lobby.js';
import { OUTAGE } from './outage.js';
import { career } from './career.js';
import { winnerOf, scoreOf } from '../../src/shared/verdict.js';
import { STOPPED, stopped } from './stopped.js';
import { anonymous } from './store.js';
import { cleanLook, isPlainLook } from '../../src/progress/looks.js';
import { nameProblem, cleanName, randomName, badWord } from './names.js';

export { WIRE };
export const REGIONS = ['am', 'eu', 'as', 'oc', 'af'], REASONS = ['name', 'chat', 'unfair', 'left'];
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', WEEK = 7 * 864e5, T = { reconnect: 30, queueGrace: 10, accept: 15, load: 45, count: 3.6, vote: 40, again: 25, versus: 3, delay: 5, reportGap: 30, own: 1200, pause: 180 }; // own, pause: s that a private match of the public server may take and stand still, because every match keeps a field from the others
const day = t => Math.floor(t / 864e5);
const int = (v, a, b, d = null) => Number.isInteger(v) && v >= a && v <= b ? v : d, one = (v, list, d) => list.includes(v) ? v : d, newId = n => randomBytes(n).toString('base64url').replace(/[-_]/g, 'x'), hash = s => createHash('sha256').update(s).digest('hex');
const SETTINGS = { format: '2v2', mode: 'match', cal: 'official', fouls: true, robots: 'any', chat: 'quick', lock: false, pub: false };
class Say extends Error {} // a sentence for the person
const no = t => { throw new Say(t); };

export class Hub {
  home = new Map(); // lobbies kept for people who are away (kept.js)
  constructor({ store, pool, content, build, log = () => {}, now = Date.now, urls = [], opts = {} }) {
    Object.assign(this, { store, pool, content, build, log, now, urls }); this.opts = { freeChat: false, keepDays: 400, sim: null, maxOnline: 500, accountsPerHour: 60, saveReplay: () => {}, rngCode: () => randomInt(LETTERS.length), ...opts }; if (this.opts.publicMultiplayer) this.opts.freeChat = false; this.t = { ...T, ...opts.t };
    this.people = new Map(); this.rooms = new Map(); this.matches = new Map(); this.parties = new Map(); this.lobbies = new Map(); this.dirtyLobby = new Set(); this.offers = new Map(); this.watchers = new Set(); this.mm = new Matchmaker(); this.pulse = new Pulse(store); this.closing = null; this.boards = new Map(); this.tries = new Map(); this.dirty = new Set(); this.season();
  }
  // ---- seasons ----
  season() {
    const s = Math.max(FIRST_SEASON, seasonOf(this.now())); if (s === this.s) return; this.s = s; this.seasonEnds = seasonStart(s + 1); this.boards.clear();
    const old = this.store.meta('season'); if (old?.n) { this.store.adoptSeason(old.n, s); this.store.meta('season', null); } // from before seasons had years: ten weeks each, six ranks
  }
  /** current rating record; carried over (soft reset) from the last season played */
  rating(id, ladder) { const x = this.store.rating(id, this.s, ladder); if (x) return { ...x, ...idle(x, (this.now() - x.at) / WEEK) }; for (let s = this.s - 1; s > 0 && s > this.s - 4; s--) { const o = this.store.rating(id, s, ladder); if (o) return { ...softReset(o), pts: null, peak: null, games: 0, wins: 0, losses: 0, ties: 0, at: this.now() }; } return { ...START, pts: null, peak: null, games: 0, wins: 0, losses: 0, ties: 0, at: this.now() }; }
  /** progress on the ladder. Drivers from before there was any get what fits their rating */
  points(x) { return x.pts ?? (x.games ? home(x.r) : null); }
  /** the rank everybody sees */
  rankFor(x) { return rankOf(this.points(x), x.games); }
  nights() { return { night: nextNight(this.store.meta('nights'), this.now()), busy: this.pulse.best(this.now()) }; }
  card(id) { return Object.fromEntries(['r1', 'r2'].map(l => { const x = this.rating(id, l); return [l, { k: this.rankFor(x), peak: x.peak == null ? null : rankOf(x.peak), games: x.games, wins: x.wins, losses: x.losses, ties: x.ties, rank: x.games ? this.store.rank(this.s, l, id, 1) : null }]; })); }

  // ---- connections ----
  /** conn: {send(text), close(code, why), ip, buffered()} */
  open(conn) { conn.person = null; conn.from = this.now(); conn.tok = { m: 60, i: 120, at: this.now(), bad: 0 }; }
  /** returns false when the message was dropped for coming too fast */
  budget(c, input) { const t = c.tok, n = this.now(), dt = Math.max(0, n - t.at) / 1000; t.at = n; t.m = Math.min(60, t.m + dt * 20); t.i = Math.min(120, t.i + dt * 80); t.bad = Math.max(0, t.bad - dt * 10); const k = input ? 'i' : 'm'; if (t[k] < 1) { if (++t.bad > 200) c.close(1008, 'too many messages'); return false; } t[k]--; return true; }
  message(c, text) {
    c.heard = this.now(); let d; try { d = JSON.parse(text); } catch { return this.bad(c); } if (!d || typeof d !== 'object' || Array.isArray(d) || typeof d.k !== 'string') return this.bad(c); if (!this.budget(c, d.k === 'i')) return;
    const wrong = e => { if (e instanceof Say || e.say) this.tell(c, { k: 'err', re: d.k, text: e.message }); else { console.error('message', d.k, e); this.tell(c, { k: 'err', re: d.k, text: 'That did not work.' }); } }
    const pub = this.opts.publicMultiplayer, go = f => { try { const x = f(); x?.catch?.(wrong); } catch (e) { wrong(e); } };
    if (!c.person && c.auth && Object.hasOwn(AUTH, d.k)) return go(() => AUTH[d.k].call(this, c, d)); // not logged in: only this
    if (!c.person && d.k !== 'hello') return this.bad(c); const on = pub && Object.hasOwn(PUBLIC, d.k) ? PUBLIC[d.k] : Object.hasOwn(ON, d.k) ? ON[d.k] : null; if (!on) return this.bad(c); go(() => on.call(this, c.person, d, c));
  }
  bad(c) { if ((c.tok.bad += 10) > 200) c.close(1008, 'bad messages'); }
  tell(c, o) { c?.send(typeof o === 'string' ? o : JSON.stringify(o)); }
  to(p, o) { if (p.conn) this.tell(p.conn, o); }
  closed(c) { c.dead = true; const p = c.person; if (!p || p.conn !== c) return; p.conn = null; p.lost = this.now(); this.noteLoss(p, c); this.watchers.delete(p); this.touch(p.room); if (p.room?.run) this.log(`${p.name} lost the connection`); }

  // ---- accounts ----
  login(c, d) {
    if (!Number.isInteger(d.v) || d.v < WIRE_MIN || d.v > WIRE) { const page = !(d.v > WIRE); this.tell(c, { k: 'old', who: page ? 'page' : 'server', text: page ? 'The game was updated. Reload the page.' : 'This server is being updated. Try again in a few minutes.' }); return c.close(4001, 'version'); }
    if (this.opts.publicMultiplayer && c.secure === false) { this.tell(c, { k: 'old', who: 'server', text: 'Online play needs a secure address (https), because passwords travel over it.' }); return c.close(4001, 'https'); } c.sim = typeof d.sim === 'string' ? d.sim.slice(0, 20) : '';
    if (typeof d.key !== 'string' || !/^[\w-]{32,64}$/.test(d.key)) return this.bad(c); const h = c.key = hash(d.key); let a = this.store.accountByKey(h); if (this.crowded(c, a?.id)) return;
    if (this.opts.publicMultiplayer && !a?.banned && !(a?.username && !a.temp)) { c.auth = { guest: a && !a.username ? a.id : null }; return this.tell(c, { k: 'auth', guest: c.auth.guest ? a.name : null, must: false }); }
    if (!a) { this.limit('new:' + c.ip, this.opts.accountsPerHour, 3600, 'Too many new drivers from this network. Try again later.'); const want = cleanName(d.name), name = want && !nameProblem(want) ? want : randomName(); a = this.create(name, h); }
    if (a.banned) { this.tell(c, { k: 'banned', text: a.note || 'This driver is banned from this server.' }); return c.close(4003, 'banned'); } this.store.setAccount(a.id, { seen: this.now() }); this.attach(c, a);
  }
  /** Full, and this is not somebody whose place is still held. */
  crowded(c, id) { if (this.people.has(id) || this.people.size < this.opts.maxOnline) return false; this.tell(c, { k: 'full', text: 'The ranked server is full right now. Try again in a few minutes.' }); c.close(4005, 'full'); return true; }
  create(name, h) { for (let i = 0; i < 30; i++) { try { const a = { id: newId(9), name, tag: String(randomInt(1000, 10000)), region: null, created: this.now() }; this.store.addAccount(a); this.store.addKey(h, a.id); return this.store.account(a.id); } catch (e) { if (!/UNIQUE/.test(e.message)) throw e; } } return no('That name is too popular. Choose another.'); }
  attach(c, a) {
    let p = this.people.get(a.id); if (!p) this.people.set(a.id, p = { id: a.id, room: null, conn: null, prof: { robot: this.content.ids[0], variant: '', auto: DRIVE }, party: null, said: [], lost: null }); Object.assign(p, { name: a.name, tag: a.tag, region: a.region ?? null, country: a.country ?? null, team: a.team ?? null, locked: !!a.pass }); if (p.conn && p.conn !== c) { this.tell(p.conn, { k: 'elsewhere', text: 'You opened the game somewhere else.' }); const old = p.conn; p.conn = null; old.person = null; /* late messages on the old line must not drive the robot */ old.close(4002, 'elsewhere'); }
    this.lineBack(p); p.conn = c; c.person = p; p.lost = null; c.auth = null; if (this.opts.publicMultiplayer) { p.friends = this.store.friends(p.id); p.friendsSent = ''; if (!p.lobby) this.homeLobby(p); } this.to(p, { k: 'welcome', me: this.self(p), build: this.build, urls: this.urls, freeChat: this.opts.freeChat, regions: REGIONS, other: !!(this.opts.sim && c.sim && c.sim !== this.opts.sim), closing: !!this.closing, ...this.nights(), party: this.partyOf(p), queue: this.queueOf(p), ...this.searchMissed(p) }); if (p.lobby) { this.to(p, this.lobbyState(p.lobby)); this.friendSend(p, true); this.dirtyLobby.add(p.lobby); } for (const o of this.offers.values()) if (o.ids.includes(p.id)) this.offerSend(o); /* the Accept button is back too */ this.tellNews(p); if (!p.room) this.rejoin(p); const r = p.room; if (!r) return; if (r.kind === 'custom') r.host ||= p.id; this.touch(r); this.to(p, this.roomState(r, p)); if (r.missed?.has(p.id)) { for (const t of r.missed.get(p.id)) if (t) this.to(p, t); /* the last picture with the final score, then the end */ r.missed.delete(p.id); } if (r.run) { const i = r.run.cfg.findIndex(x => x.p === p.id); if (i >= 0) { r.run.loaded.delete(p.id); if (!r.run.going) (r.run.again ||= new Map()).set(p.id, this.now()); this.pool.op(r.run.id, 're', i); if (r.run.bots.has(i) && !r.run.ranked) { r.run.bots.delete(i); this.pool.op(r.run.id, 'man', i); this.note(r, `${p.name} is back.`); } } this.to(p, r.run.start); this.pool.send(r.run.id, 'refresh'); }
  }
  self(p) { const ladders = this.card(p.id); p.ranks = { r1: ladders.r1.k, r2: ladders.r2.k }; return { id: p.id, name: p.name, tag: p.tag, region: p.region, country: p.country, team: p.team, locked: p.locked, best: (b => b == null ? null : rankOf(b).i)(this.store.peaks(p.id)), muted: this.store.mutes(p.id).map(i => this.store.account(i)).filter(Boolean).map(a => ({ p: a.id, n: a.name })), prof: p.prof, season: this.s, seasonEnds: this.seasonEnds, ladders, penalty: this.mm.blocked(p.id, this.now() / 1000) }; }
  limit(key, n, secs, text) { const t = this.now(), l = (this.tries.get(key) || []).filter(x => t - x < secs * 1000); if (l.length >= n) no(text); l.push(t); this.tries.set(key, l); }

  // ---- rooms ----
  code() { for (let i = 0; i < 200; i++) { const c = Array.from({ length: 4 }, () => LETTERS[this.opts.rngCode()]).join(''); if (!this.rooms.has(c) && !this.parties.has(c) && !this.lobbies.has(c) && !badWord(c)) return c; } return no('No free room code right now.'); }
  newRoom(kind, set) { const r = { code: this.code(), kind, set: { ...SETTINGS, ...set }, host: null, seats: [null, null, null, null], people: new Set(), ready: new Set(), votes: new Set(), muted: new Set(), kicked: new Set(), m: 0, run: null, last: null, paused: false, at: this.now(), voteEnds: null }; this.rooms.set(r.code, r); return r; }
  usable(r, i) { return r.set.format === '2v2' || SEATS[i][1] === 1; } // 1v1 uses the two first seats
  enter(p, r, seat = true) {
    if (p.room === r) return; if (r.kicked.has(p.id)) no('The host removed you from this room.'); if (r.people.size >= 40) no('This room is full.'); if (p.room) this.exit(p); this.unqueue(p, 'went into a room'); p.room = r; r.people.add(p); if (r.kind === 'custom' && !r.host) r.host = p.id; if (seat && r.kind === 'custom' && !r.run && !(r.set.lock && r.host !== p.id)) { const i = r.seats.findIndex((s, i) => !s && this.usable(r, i)); if (i >= 0) r.seats[i] = { p: p.id }; }
    this.touch(r); this.to(p, this.roomState(r, p)); if (r.run) this.to(p, r.run.start); if (r.run) this.pool.send(r.run.id, 'refresh'); this.lobby();
  }
  exit(p, why = 'left') {
    const r = p.room; if (!r) return; if (r.kind === 'ranked' && !r.run && r.seats.some(s => s?.p === p.id)) r.voteEnds = null; /* a ranked rematch needs everybody */ p.room = null; r.people.delete(p); r.ready.delete(p.id); r.votes.delete(p.id); if (r.run) this.dropDriver(r, p.id, why); r.seats = r.seats.map(s => s?.p === p.id && !r.run ? null : s); if (r.host === p.id && r.paused) this.unpause(r); if (r.host === p.id) r.host = [...r.people].find(x => x.conn)?.id ?? null; this.to(p, { k: 'room', code: null }); if (r.people.size && (r.kind === 'custom' || r.run)) this.note(r, `${p.name} left.`); this.reap(r); this.touch(r); this.lobby();
  }
  /** back after the seat was given up: the match still runs and is not ranked, so the robot is theirs again (attach does the rest) */
  rejoin(p) { for (const r of this.rooms.values()) { const run = r.run; if (!run || run.ranked || run.void || run.left.get(p.id) !== 'lost') continue; run.left.delete(p.id); p.room = r; r.people.add(p); this.lobby(); return; } }
  /** whoever paused is gone: nobody has to sit and wait */
  unpause(r) { r.paused = false; r.pausedAt = null; if (!r.run) return; this.pool.send(r.run.id, 'pause', false); this.note(r, 'The host left, so the match goes on.'); }
  reap(r) { if ([...r.people].some(p => p.room === r)) return; if (r.run) this.pool.send(r.run.id, 'kill', 'ended'); this.rooms.delete(r.code); }
  touch(r) { if (r) this.dirty.add(r); }
  roomState(r, p) {
    const inRun = r.run?.cfg, seats = r.seats.map((s, i) => !this.usable(r, i) ? { x: 1 } : !s ? 0 : s.p ? { p: s.p } : { b: s.b, r: s.r });
    return { k: 'room', code: r.code, kind: r.kind, host: r.host, st: r.run ? 'match' : 'lobby', m: r.m, set: r.set, seats, paused: r.paused, last: r.last, voteEnds: r.voteEnds && Math.max(0, (r.voteEnds - this.now()) / 1000), delayed: this.delayed(r, p),
      people: [...r.people].map(x => ({ p: x.id, n: x.name, tag: x.tag, r: x.prof.robot, vr: x.prof.variant, rdy: r.ready.has(x.id), vote: r.votes.has(x.id), on: !!x.conn, mute: r.muted.has(x.id), ...(r.kind === 'ranked' ? { tier: rankName(this.rankFor(this.rating(x.id, r.set.format === '1v1' ? 'r1' : 'r2'))) } : {}) })), go: r.run && !r.run.going && r.run.goAt != null ? Math.max(0, (r.run.goAt - this.now()) / 1000) : null, wait: r.run && !r.run.going ? inRun.filter(c => c.p && !r.run.loaded.has(c.p)).map(c => c.nick) : [] };
  }
  /** what the others see of a driver before a match: name, number, team, place, rank, the last results, delay */
  face(id, format) { const a = this.store.account(id), p = this.people.get(id), L = format === '1v1' ? 'r1' : 'r2', x = this.rating(id, L); return a && { p: id, n: a.name, tag: a.tag, team: a.team ?? null, country: a.country ?? null, region: a.region ?? null, k: this.rankFor(x), w: x.wins, l: x.losses, t: x.ties, form: this.form(id, 5), lag: p?.lag ?? null }; }
  /** the last ranked results, newest first: 'WLT' */
  form(id, n) { return this.store.matches(id, 20).filter(m => m.kind === 'ranked' && m.winner).slice(0, n).map(m => { const x = m.players.find(q => q.id === id); return !x ? '' : { 1: 'W', .5: 'T', 0: 'L' }[scoreOf(m, x)]; }).join(''); }
  delayed(r, p) { return r.kind === 'ranked' && !r.run?.cfg.some(c => c.p === p.id); }
  flush() { if (this.opts.publicMultiplayer) this.lobbyFlush(); for (const r of this.dirty) if (this.rooms.has(r.code)) for (const p of r.people) this.to(p, this.roomState(r, p)); this.dirty.clear(); if (this.lobbyDirty && this.now() - (this.lobbyAt || 0) > 900) { this.lobbyDirty = false; this.lobbyAt = this.now(); const l = this.list(); for (const p of this.watchers) this.to(p, l); } }
  lobby() { this.lobbyDirty = true; } roomSettings(x) { return settings(this, x); }
  list() { const rooms = [], live = []; for (const r of this.rooms.values()) { const seated = r.seats.filter(s => s?.p).length; if (r.kind === 'custom' && r.set.pub) rooms.push({ code: r.code, host: this.people.get(r.host)?.name || '', format: r.set.format, mode: r.set.mode, people: r.people.size, drivers: seated, open: r.seats.filter((s, i) => !s && this.usable(r, i)).length, playing: !!r.run }); if (r.run && r.kind !== 'custom' && !this.opts.publicMultiplayer) live.push({ code: r.code, kind: r.kind, format: r.set.format, names: r.run.cfg.filter(c => c.p).map(c => c.nick), watching: r.people.size - seated }); } return { k: 'list', rooms: rooms.slice(0, 60), live: live.slice(0, 30), online: [...this.people.values()].filter(p => p.conn).length, queues: this.mm.waiting(), searching: this.mm.tickets.size, ...this.nights() }; }
  note(r, text) { for (const p of r.people) this.to(p, { k: 'chat', note: true, text }); }
  host(p) { const r = p.room; if (!r || r.host !== p.id) no('Only the host can do that.'); return r; }
  idleHost(p) { const r = this.host(p); if (r.run) no('Wait until the match is over.'); return r; }
  member(r, id) { return typeof id === 'string' ? [...r.people].find(x => x.id === id) || no('That driver is not here.') : no('That driver is not here.'); }

  // ---- matches ----
  robotFor(r, p) { const { content: C } = this, mine = C.specs.has(p.prof.robot) ? p.prof.robot : C.ids[0]; if (r.set.robots === 'starter' && !C.starters.includes(mine)) return [C.starters[0], '']; if (r.set.robots === 'same' && r.host && r.host !== p.id) { const h = this.people.get(r.host); if (h) return [h.prof.robot, h.prof.variant]; } return [mine, p.prof.variant]; }
  begin(r) {
    if (r.run) return; const ranked = r.kind === 'ranked', cfg = []; r.seats.forEach((s, seat) => { if (!s || !this.usable(r, seat)) return; if (s.p) { const p = this.people.get(s.p); if (!p) return; const [robot, variant] = this.robotFor(r, p); cfg.push({ seat, p: p.id, robot, variant, level: 'regional', nick: p.name, auto: p.prof.auto, look: p.prof.look }); } else cfg.push({ seat, p: null, robot: this.content.specs.has(s.r) ? s.r : this.content.ids[randomInt(this.content.ids.length)], variant: '', level: s.b, nick: '', auto: '' }); });
    if (!cfg.length) no('Put at least one robot on the field.'); r.m++; const S = r.set, run = { id: newId(9), cfg, ranked, m: r.m, loaded: new Set(), bots: new Set(), left: new Map(), going: false, goAt: null, made: this.now(), delay: [] };
    const options = { hiveCalibration: ranked ? 'official' : S.cal, foulsOff: ranked ? false : !S.fouls, practiceFouls: !!S.fouls };
    const ok = this.pool.start(run.id, { id: run.id, m: r.m, seed: randomInt(2 ** 31), mode: ranked ? 'match' : S.mode, options, robots: cfg.map(c => ({ robot: c.robot, variant: c.variant, alliance: SEATS[c.seat][0], slot: SEATS[c.seat][1], human: !!c.p, level: c.level, auto: c.auto })) }); if (!ok) { r.m--; no('Every field on this server is in use. Try again in a minute.'); }
    run.start = { k: 'start', m: r.m, id: run.id, ranked, mode: ranked ? 'match' : S.mode, cal: options.hiveCalibration, kind: r.kind, format: S.format, cfg: cfg.map(c => [c.seat, c.p || 0, c.robot, c.variant, c.level, c.nick, c.auto, ...(c.look ? [c.look] : [])]), ...(r.kind !== 'custom' ? { who: cfg.filter(c => c.p).map(c => this.face(c.p, S.format)) } : {}) }; r.run = run; r.missed = null; r.paused = false; r.voteEnds = null; r.ready.clear(); r.votes.clear(); this.matches.set(run.id, r); for (const p of r.people) this.to(p, run.start); this.touch(r); this.lobby(); this.log(`match ${run.id} starts, ${r.kind} ${S.format}, ${cfg.filter(c => c.p).map(c => c.nick).join(', ')}`);
  }
  /** a driver is gone for good */
  dropDriver(r, id, why) {
    const run = r.run, i = run.cfg.findIndex(c => c.p === id); if (i < 0 || run.left.has(id) || this.nobody(run)) return; run.left.set(id, why); if (run.ranked) this.goneFor(id, run, why); run.bots.add(i); this.pool.op(run.id, 'bot', i); const side = c => SEATS[c.seat][0], here = c => c.p && !run.left.has(c.p); if (run.ranked) { this.mm.penalise(id, this.now() / 1000); const p = this.people.get(id); if (p) this.to(p, { k: 'me', me: this.self(p) }); if (!run.going) return this.voidRun(r, 'no-show'); }
    if (!run.cfg.some(here)) return void this.pool.send(run.id, 'kill', 'left'); if (run.ranked) { const a = side(run.cfg[i]); if (!run.cfg.some(c => side(c) === a && here(c))) { run.forfeit = a; this.pool.op(run.id, 'end'); } }
  }
  voidRun(r, why) { r.run.void = why; this.pool.send(r.run.id, 'kill', why); }
  snap(id, text) { const r = this.matches.get(id); if (!r) return; r.run.snap = text; for (const p of r.people) { if (!p.conn) continue; if (this.delayed(r, p)) continue; if (p.conn.buffered() < 200e3) p.conn.send(text); } if (r.kind === 'ranked') { r.run.delay.push([this.now(), text]); this.drain(r); } }
  drain(r) { const d = r.run?.delay; if (!d) return; while (d.length && this.now() - d[0][0] >= this.t.delay * 1000) { const [, text] = d.shift(); for (const p of r.people) if (p.conn && this.delayed(r, p) && p.conn.buffered() < 200e3) p.conn.send(text); } }
  ended(id, { result, replay }) {
    this.awake();
    const r = this.matches.get(id); this.matches.delete(id); if (!r?.run || r.run.id !== id) return; const run = r.run; run.over = true; const side = c => SEATS[c.seat][0]; let winner = result.winner, aborted = run.void || (run.forfeit && result.red ? null : result.aborted) || null; if (run.forfeit) winner = run.forfeit === 'red' ? 'blue' : 'red'; const cards = aborted ? [] : result.disqualified || []; winner = winnerOf(winner, run.cfg.map((c, i) => ({ side: side(c), card: cards.includes(i), left: run.left.has(c.p) })));
    const base = { id, at: this.now(), kind: r.kind, format: r.set.format, mode: run.start.mode, season: this.s, build: this.build, winner: aborted ? null : winner, forfeit: run.forfeit || null, aborted, red: result.red, blue: result.blue, players: run.cfg.map((c, i) => ({ id: c.p, name: c.nick || 'AI driver', side: side(c), robot: c.robot, left: c.p ? run.left.has(c.p) : undefined, card: cards.includes(i) || undefined, ...(c.p ? { team: this.people.get(c.p)?.team ?? undefined } : {}) })) }; let changes = {}; const gone = run.cfg.map(c => c.p).filter(p => p && !this.store.account(p)); // deleted during the match: nothing about them is written down again
    try { if (!aborted) this.store.tx(() => { if (run.ranked && winner) changes = this.rate(r, base); for (const [p, why] of run.left) if (why === 'lost' && changes[p]) changes[p].away = true; for (const g of gone) delete changes[g]; if (run.start.mode === 'match') this.store.addMatch(gone.reduce(anonymous, { ...base, changes }), run.cfg.map(c => c.p).filter(p => p && !gone.includes(p))); }); } catch (e) { console.error('match not saved', id, e); changes = {}; aborted = 'server'; this.boards.clear(); }
    r.last = aborted ? { aborted } : { red: result.red.total, blue: result.blue.total, winner, forfeit: run.forfeit || null, changes, id };
    if (replay && !aborted) this.opts.saveReplay(id, replay); this.log(`match ${id} over: ${aborted || `${result.red.total} : ${result.blue.total}`}`);
    const late = run.delay; r.run = null; for (const p of r.people) { const at = run.cfg.findIndex(c => c.p === p.id), mine = at >= 0, msg = { k: 'end', m: run.m, aborted, winner, forfeit: run.forfeit || null, id, cards, left: run.cfg.flatMap((c, i) => run.left.has(c.p) ? [i] : []), score: mine && base.winner ? scoreOf(base, base.players[at]) : null, change: changes[p.id] || null, ladders: run.ranked && mine ? this.card(p.id) : undefined }; if (!p.conn) (r.missed ||= new Map()).set(p.id, [run.snap, JSON.stringify(msg)]); /* told when they are back */ if (mine || r.kind !== 'ranked') { this.to(p, msg); if (run.ranked) this.to(p, { k: 'me', me: this.self(p) }); /* a penalty shows at once */ } else setTimeout(() => this.to(p, msg), this.t.delay * 1000).unref?.(); }
    this.lateResult(r, run, { k: 'end', m: run.m, aborted, winner, forfeit: run.forfeit || null, id, cards, left: run.cfg.flatMap((c, i) => run.left.has(c.p) ? [i] : []) }, changes, pid => base.winner ? scoreOf(base, base.players[run.cfg.findIndex(c => c.p === pid)]) : null);
    if (late.length) { const flush = () => { while (late.length && this.now() - late[0][0] >= this.t.delay * 1000) { const [, x] = late.shift(); for (const p of r.people) if (!run.cfg.some(c => c.p === p.id)) this.to(p, x); } if (late.length) setTimeout(flush, 50).unref?.(); }; flush(); }
    if (run.ranked && !aborted) for (const [pid] of run.left) { const p = this.people.get(pid); if (p && p.room !== r) this.to(p, { k: 'me', me: this.self(p) }); } // whoever left sees what it cost
    for (const [pid] of run.left) r.seats = r.seats.map(s => s?.p === pid ? null : s); if (r.kind !== 'custom') { r.voteEnds = r.kind === 'casual' ? this.closing ? null : this.now() + this.t.vote * 1000 : !aborted && !run.left.size && !this.closing ? this.now() + this.t.again * 1000 : null; if (r.kind === 'ranked' && run.void === 'no-show') this.requeue(r, run); } this.reap(r); this.touch(r); this.lobby();
  }
  /** The two numbers of everybody in a ranked match: hidden rating and points. Also for the robot each one drove, which has a ladder of its own. */
  rate(r, base) {
    const L = r.set.format === '1v1' ? 'r1' : 'r2', out = {}, s = base.winner === 'tie' ? 0.5 : base.winner === 'red' ? 1 : 0, P = base.players.filter(p => p.id), left = new Set(P.filter(p => p.left).map(p => p.side)), past = this.met(P, base), met = past.length, lead = id => leadOf(past, id), W = new Map(), half = new Set(), side = a => P.filter(p => p.side === a);
    for (const p of P) { const lost = base.winner !== 'tie' && base.winner !== p.side; if (left.has(p.side) && !p.left && !p.card && lost) half.add(p.id); W.set(p.id, p.left ? 1 : repeatWeight(lead(p.id)) * (half.has(p.id) ? 0.5 : 1)); } // your partner left: half the loss
    const teams = { red: teamOf(side('red').map(p => this.rating(p.id, L))), blue: teamOf(side('blue').map(p => this.rating(p.id, L))) }, chance = expected(teams.red, teams.blue), total = base.red.total + base.blue.total, gap = base.red.total - base.blue.total, margin = base.forfeit || !(total > 0) || base.winner === (gap > 0 ? 'blue' : 'red') /* a RED CARD decided, not the score */ ? 0 : Math.abs(gap) / total; base.met = met; const nets = new Set(P.map(p => this.people.get(p.id)?.conn?.ip || p.id)); if (nets.size === 1) base.near = 1; // all from one network: a school, or one person with two devices. Only the admin tool shows it
    const shown = new Map(P.map(p => [p.id, proven(this.rating(p.id, L))])), level = a => side(a).reduce((x, p) => x + shown.get(p.id), 0) / side(a).length, over = p => { const o = level(p.side === 'red' ? 'blue' : 'red'); return { lead: level(p.side) - o, own: shown.get(p.id) - o }; }, ahead = new Map(P.map(p => [p.id, over(p)])); // before anything is written: the ladders of the robots use the same
    for (const [ladder, only] of [[L, null], ...[...new Set(P.map(p => p.robot))].map(b => [`${L}:${b}`, b])]) { const rec = p => ({ id: p.id, rating: this.rating(p.id, ladder === L || p.robot === only ? ladder : L) }), all = s => rateMatch(side('red').map(rec), side('blue').map(rec), s, W), n = all(s);
      for (const p of P) { if (only && p.robot !== only) continue; const score = scoreOf(base, p), won = score === 1, tie = score === .5; let x = (p.card && !score ? all(p.side === 'red' ? 0 : 1) /* lost, even when the partner won */ : n).get(p.id); const o = this.rating(p.id, ladder), games = o.games + 1; if (p.left && x.r >= o.r) x = { ...x, r: Math.min(o.r - 8, 2 * o.r - x.r) }; // leaving is never worth points
        const was = this.points(o), m = move(was ?? 0, { score, foes: teams[p.side === 'red' ? 'blue' : 'red'].r, margin: p.card && !score ? 1 /* 0 points: no close score */ : margin, weight: W.get(p.id), left: p.left, first: !o.games || day(o.at) < day(base.at), best: Math.max(o.peak ?? 0, was ?? 0), ...ahead.get(p.id) }), peak = Math.max(o.peak ?? 0, was ?? 0, m.pts);
        if (this.store.account(p.id)) this.store.setRating(p.id, this.s, ladder, { r: x.r, rd: x.rd, vol: x.vol, games, wins: o.wins + won, ties: o.ties + tie, losses: o.losses + (!won && !tie ? 1 : 0), at: this.now(), pts: m.pts, peak });
        if (!only) { const a = rankOf(was, o.games), b = rankOf(m.pts, games); out[p.id] = { by: m.by, dr: +(x.r - o.r).toFixed(2), before: a, after: b, moment: moment(a, b), parts: m.parts, fair: +m.fair.toFixed(3), kept: m.kept, score, p: +(p.side === 'red' ? chance : 1 - chance).toFixed(3), weight: W.get(p.id), lead: lead(p.id), left: p.left || undefined, card: p.card && !score || undefined, partnerLeft: half.has(p.id) || undefined }; } } } this.boards.clear(); return out;
  }
  /** the ranked matches that exactly these people played with each other within a day */
  met(P, base) { const key = m => m.players.filter(p => p.id).map(p => p.id).sort().join(), k = P.map(p => p.id).sort().join(); return this.store.matchesSince(P[0].id, base.at - 864e5 + 1).filter(m => m.kind === 'ranked' && m.format === base.format && !m.aborted && key(m) === k); }

  // ---- queue, party ----
  partyOf(p) { return p.party ? { code: p.party.code, people: p.party.members.map(x => ({ p: x.id, n: x.name, on: !!x.conn })) } : null; }
  partySend(y) { for (const x of y.members) this.to(x, { k: 'party', party: this.partyOf(x) }); }
  partyLeave(p) { const y = p.party; if (!y) return; this.unqueue(p, 'left the party'); p.party = null; y.ready?.delete(p.id); y.members = y.members.filter(x => x !== p); this.to(p, { k: 'party', party: null }); if (y.members.length) this.partySend(y); else this.parties.delete(y.code); }
  queueOf(p) { const t = this.mm.tickets.get(p.id); const s = this.now() / 1000; return t ? { q: t.queue, qs: t.all.map(x => x.queue), for: Math.max(0, s - t.since), window: Math.round(this.mm.window(t, s)), party: t.players.length, ...this.mm.outlook(t, s), ...(this.full() ? { full: this.pool.total, before: this.before(t) } : {}), online: this.online(), ...(this.closing ? { closing: true } : {}) } : null; }
  /** every field is in use or on offer */
  full() { return this.pool.spare() - this.offers.size <= 0; }
  /** how many people have waited longer than this ticket */
  before(t) { const seen = new Set(); for (const x of this.mm.tickets.values()) if (x.since < t.since) for (const p of x.players) seen.add(p.id); return seen.size; }
  online() { let n = 0; for (const p of this.people.values()) if (p.conn) n++; return n; }
  /** these people search together in the queues qs */
  seek(mates, qs, p = mates[0]) {
    if (qs.some(q => mates.length > QUEUES[q].size)) no('1v1 is for one driver. Leave your duo first.'); for (const x of mates) if (!x.conn) no(`${x.name} is offline.`); else if (x !== p && x.room?.run) no(`${x.name} is still in a match.`); else if (x !== p && qs.some(q => QUEUES[q].ranked) && this.mm.blocked(x.id, this.now() / 1000)) no(`${x.name} left a match or did not accept one, so Ranked is closed for ${x.name} for a while.`);
    this.mm.joinAll(qs.map(q => ({ queue: q, players: mates.map(x => this.ticket(x.id, q)) })), this.now() / 1000); this.pulse.seen(this.now()); for (const x of mates) { this.exit(x); this.to(x, { k: 'queue', queue: this.queueOf(x) }); } this.lobby();
  }
  /** p's search ends for everybody in it. by did it and hears no reason; `gone` hears one elsewhere. A match on offer counts as refused by p. */
  unqueue(p, what = 'stopped the search.', { by = p, more = 0, gone = null } = {}) { const t = this.mm.leave(p.id); if (t) { for (const { id } of t.players) this.searchOver(this.people.get(id), id === by.id || id === gone?.id ? '' : stopped(by.name, what), more); this.lobby(); } for (const o of this.offers.values()) if (o.ids.includes(p.id) && !o.done) this.settle(o, p.id, what); }
  ticket(id, q) { const x = this.rating(id, q.endsWith('1') ? 'r1' : 'r2'); return { id, rating: { r: x.r, rd: x.rd } }; }
  pair() {
    const now = this.now() / 1000; if (this.closing) return; const fields = this.pool.spare() - this.offers.size; if (fields <= 0) return; // nobody is called to a field that is not free, and a field that is on offer is not free either
    for (const m of this.mm.tick(now, fields)) {
      const Q = QUEUES[m.queue], teams = [m.red, m.blue].map(ts => ts.flatMap(t => t.players.map(p => p.id))); if (!Q.ranked) { try { this.seatMatch(m.queue, teams); } catch (e) { console.error('no match', e); for (const t of [...m.red, ...m.blue]) this.back(t, 'The match did not start. You are first in line again.'); } continue; }
      const o = { id: newId(6), queue: m.queue, teams, tickets: [...m.red, ...m.blue], ids: teams.flat(), yes: new Set(), ends: this.now() + this.t.accept * 1000, gap: Math.round(m.gap) }; this.offers.set(o.id, o); this.offerSend(o);
    }
  }
  offerSend(o) { for (const id of o.ids) this.to(this.people.get(id), { k: 'found', id: o.id, q: o.queue, secs: Math.max(0, (o.ends - this.now()) / 1000), yes: o.yes.size, of: o.ids.length, mine: o.yes.has(id), len: this.t.accept }); }
  /** the offer is over: everybody accepted, or `quitter` did not */
  settle(o, quitter = null, what = '') {
    if (o.done) return; o.done = true; this.offers.delete(o.id); const now = this.now() / 1000; if (!quitter && o.yes.size === o.ids.length) { try { return this.seatMatch(o.queue, o.teams); } catch { quitter = '-'; } }
    const guilty = quitter === '-' ? [] : quitter ? [quitter] : o.ids.filter(i => !o.yes.has(i)); for (const g of guilty) { if (o.ids.some(i => this.people.get(i)?.conn)) /* all offline at once: the line, not a person */ this.mm.penalise(g, now); const p = this.people.get(g), text = 'You did not accept the match, so ranked is closed for you for a moment.'; if (p && !p.conn) p.missed = text; if (p) this.to(p, { k: 'queue', queue: null, text, me: this.self(p) }); }
    for (const t of o.tickets) if (!t.players.some(p => guilty.includes(p.id))) this.back(t, quitter !== '-' ? undefined : this.closing ? 'The match did not start, because the server updates itself.' : 'The match did not start. You are first in line again.'); else { const g = this.people.get(t.players.find(p => guilty.includes(p.id)).id); for (const p of t.players) if (!guilty.includes(p.id)) this.searchOver(this.people.get(p.id), stopped(g?.name || 'Your partner', what || (g && !g.conn ? 'lost the connection' : 'did not accept the match'))); }
  }
  back(t, text = 'Someone did not accept. You are first in line again.') { try { this.mm.joinAll(t.all.map(x => ({ queue: x.queue, players: x.players })), this.now() / 1000, t.since); for (const p of t.players) { const x = this.people.get(p.id); if (x) this.to(x, { k: 'queue', queue: this.queueOf(x), text }); } } catch {} }
  requeue(r, run) { if (this.closing && this.opts.publicMultiplayer) return; for (const c of run.cfg) { const p = this.people.get(c.p); if (!p || run.left.has(c.p) || !p.conn) continue; this.exit(p); const group = p.lobby?.members || p.party?.members || [p]; if (group.some(x => run.left.has(x.id))) continue; const q = r.set.format === '1v1' ? 'ranked1' : 'ranked2', mates = q === 'ranked2' ? group : [p]; if (p.lobby && group.some(x => !run.cfg.some(c => c.p === x.id))) continue; /* a friend came in meanwhile: the leader decides */ if (p.lobby && (p.lobby.mode !== 'ranked' || ![r.set.format, 'any'].includes(p.lobby.format))) continue; try { this.mm.joinAll((p.lobby?.format === 'any' ? ['ranked1', 'ranked2'] : [q]).map(q => ({ queue: q, players: mates.map(x => this.ticket(x.id, q)) })), this.now() / 1000, this.now() / 1000 - 30); } catch { continue; } for (const x of mates) this.to(x, { k: 'queue', queue: this.queueOf(x), text: 'A driver did not show up. Looking again.' }); } }
  seatMatch(queue, teams) {
    const Q = QUEUES[queue], r = this.newRoom(Q.ranked ? 'ranked' : 'casual', { format: Q.size === 1 ? '1v1' : '2v2' }); teams.forEach((ids, k) => ids.forEach((id, i) => { r.seats[k * 2 + i] = { p: id }; })); r.seats.forEach((s, i) => { if (!s && this.usable(r, i)) r.seats[i] = { b: 'regional', r: this.content.ids[randomInt(this.content.ids.length)] }; });
    for (const id of teams.flat()) { const p = this.people.get(id); if (p) { this.to(p, { k: 'queue', queue: null }); this.enter(p, r, false); } } try { this.begin(r); } catch (e) { for (const p of [...r.people]) { this.to(p, { k: 'err', text: e.message }); this.exit(p); } throw e; }
  }

  // ---- the clock: call about 20 times a second ----
  tick() {
    this.awake(); const n = this.now(), s = n / 1000; this.pair(); for (const o of [...this.offers.values()]) if (n >= o.ends) this.settle(o);
    for (const p of [...this.people.values()]) { if (p.conn || p.lost == null) continue; const gone = (n - p.lost) / 1000; if (gone > this.t.queueGrace && this.mm.tickets.has(p.id)) { this.unqueue(p, 'lost the connection'); p.missed = 'You lost the connection, so the search stopped.'; } if (gone > this.t.reconnect && this.outage(p.room) !== 'wait') { if (p.room) this.exit(p, 'lost'); this.partyLeave(p); this.lobbyLeave(p, { fresh: false, keep: 'lost' }); this.people.delete(p.id); } }
    for (const r of [...this.rooms.values()]) {
      const run = r.run; if (run) {
        if (!run.going) { const missing = run.cfg.filter(c => c.p && !run.loaded.has(c.p) && !run.left.has(c.p)); if (!missing.length) { if (run.goAt == null) { run.goAt = n + (this.t.count + (r.kind === 'custom' ? 0 : this.t.versus)) * 1000; /* time to read who plays */ this.touch(r); } } else { run.goAt = null; if (n > Math.max(...missing.map(c => this.loadsUntil(run, c.p)))) { if (run.ranked) { for (const c of missing) { run.left.set(c.p, 'no-show'); this.mm.penalise(c.p, s); } this.voidRun(r, 'no-show'); run.going = true; continue; } for (const c of missing) this.note(r, `${c.nick} is still loading. The match starts without waiting.`); run.goAt = n; } } if (run.goAt != null && n >= run.goAt) { run.going = true; this.pool.op(run.id, 'go'); this.touch(r); } }
        if (this.opts.publicMultiplayer && r.kind === 'custom' && run.going) {
          if (!r.paused) r.pausedAt = null; else if (n - (r.pausedAt ??= n) > this.t.pause * 1000) { r.paused = false; r.pausedAt = null; this.pool.send(run.id, 'pause', false); this.note(r, 'The pause was long, so the match goes on.'); this.touch(r); }
          if (!run.stopped && n - run.made > this.t.own * 1000) { run.stopped = true; this.note(r, `Private matches end after ${Math.round(this.t.own / 60)} minutes, so that others can play too.`); if (r.paused) { r.paused = false; this.pool.send(run.id, 'pause', false); } this.pool.op(run.id, 'end'); }
        }
        this.drain(r);
      } else if (r.voteEnds && n > r.voteEnds) { r.voteEnds = null; const yes = r.seats.filter(x => x?.p && r.votes.has(x.p)); if (yes.length >= 2 && r.kind === 'casual') this.rematch(r); else this.touch(r); }
    }
    if (n - (this.told || 0) > 2000) { this.told = n; for (const p of this.people.values()) if (p.conn && this.mm.tickets.has(p.id)) this.to(p, { k: 'queue', queue: this.queueOf(p) }); }
    if (this.opts.publicMultiplayer && n - (this.checked || 0) > 5000) { this.checked = n; for (const p of [...this.people.values()]) { if (!p.conn) continue; const c = p.conn, a = this.store.accountByKey(c.key), same = a?.id === p.id; if (same && !a.banned) continue; this.tell(c, same ? { k: 'banned', text: a.note || 'This driver is banned from this server.' } : { k: 'auth', guest: null, must: false }); ACCOUNT.logout.call(this, p, {}, c); if (same) this.store.addKey(c.key, p.id); /* the page keeps hearing why */ } } // the admin gave a new password, deleted or banned the account
    if (this.closing && (!this.matches.size || n > this.closing.by)) { const f = this.closing.done; this.closing.done = null; f?.(); }
    if (n - (this.slow || 0) > 60000) { this.slow = n; this.season(); this.pulse.save(); this.tidy(n); for (const [k, l] of this.tries) if (!l.some(x => n - x < 3600e3)) this.tries.delete(k); } this.flush();
  }
  /** Until when a driver may load the field. After a broken connection they get the 30 seconds that the rules promise, but nobody can hold up the others with that for ever. */
  loadsUntil(run, id) { const end = run.made + this.t.load * 1000, p = this.people.get(id), more = this.t.reconnect * 1000; return Math.min(end + 2 * more, Math.max(end, (run.again?.get(id) ?? 0) + more, p && !p.conn && p.lost != null ? p.lost + more : 0)); }
  rematch(r) { if (this.closing) return; r.seats = r.seats.map((s, i) => !this.usable(r, i) ? null : s?.p && r.votes.has(s.p) || s?.b ? s : { b: 'regional', r: this.content.ids[randomInt(this.content.ids.length)] }); for (const p of [...r.people]) if (!r.seats.some(s => s?.p === p.id)) this.to(p, { k: 'chat', note: true, text: this.opts.publicMultiplayer ? 'The rematch started without you.' : 'The rematch started without you. You are watching.' }); if (this.opts.publicMultiplayer) for (const p of [...r.people]) if (!r.seats.some(s => s?.p === p.id)) this.exit(p); /* back in the lobby, nobody has to wait for them */ r.voteEnds = null; try { this.begin(r); } catch (e) { this.note(r, e.message); } }
  fromPool({ k, id, x }) { if (k === 's') this.snap(id, x); else if (k === 'end') this.ended(id, x); }
  /** Drivers nobody has seen for a long time are deleted, once a day. */
  tidy(n) { if (!this.opts.keepDays || n - (this.tidied || 0) < 864e5) return; this.tidied = n; const l = this.store.stale(n - this.opts.keepDays * 864e5).filter(id => !this.people.has(id)); for (const id of l) this.store.removeAccount(id); if (l.length) this.log(`${l.length} drivers deleted, not seen for ${this.opts.keepDays} days`); }
  /** Before an update: running matches end, no new ones begin. done() is called when the field is empty, or after `secs`. */
  close(done, secs = 420) { if (this.closing) return; this.closing = { by: this.now() + secs * 1000, done }; for (const o of [...this.offers.values()]) this.settle(o, '-'); for (const r of this.rooms.values()) if (r.voteEnds) { r.voteEnds = null; this.touch(r); } const over = this.opts.publicMultiplayer ? [...this.mm.tickets.keys()] : []; /* lobbies do not outlive the restart, so nobody keeps a place */ for (const id of over) { this.mm.leave(id); this.searchOver(this.people.get(id)); } for (const p of this.people.values()) this.to(p, { k: 'closing', text: over.includes(p.id) ? 'The server updates itself, so the search stopped. Press Play again in a few minutes.' : 'The server updates itself as soon as the running matches are over. ' + (this.opts.publicMultiplayer ? 'Press Play again after that.' : 'You keep your place in the search.') }); }
  /** for the page: who is there, without any names */
  status() { return { wire: [WIRE_MIN, WIRE], sim: this.opts.sim, online: this.online(), searching: this.mm.tickets.size, playing: [...this.matches.values()].reduce((s, r) => s + r.run.cfg.filter(c => c.p).length, 0), season: this.s, seasonEnds: this.seasonEnds, closing: !!this.closing, fields: this.pool.total, full: this.full(), ...this.nights() }; }
  shutdown() { this.pulse.save(); for (const p of this.people.values()) { this.to(p, { k: 'bye', text: 'The server is restarting. Come back in a minute.' }); p.conn?.close(1012, 'restart'); } }
}

// ---- what people can say -------------------------------------------------------------------------------------------------
const ON = {
  hello(p, d, c) { if (p || c.auth || c.busy) return; this.login(c, d); }, ping(p, d) { p.lag = int(d.l, 0, 5000, p.lag ?? null); this.to(p, { k: 'pong', t: Number.isFinite(d.t) ? d.t : 0 }); },
  i(p, d) { const r = p.room, run = r?.run; if (!run || d.m !== run.m || typeof d.s !== 'string' || d.s.length > INPUT_MAX) return; const i = run.cfg.findIndex(c => c.p === p.id); if (i >= 0 && !run.bots.has(i)) this.pool.op(run.id, 'i', i, d.s); },
  loaded(p, d) { const run = p.room?.run; if (run && d.m === run.m && run.cfg.some(c => c.p === p.id)) { run.loaded.add(p.id); this.touch(p.room); } },
  profile(p, d) {
    if (d.name !== undefined) { const n = cleanName(d.name), bad = nameProblem(n); if (bad) no(bad); if (n !== p.name) { this.limit('name:' + p.id, 5, 3600, 'You changed your name often. Try again later.'); let tag = p.tag; for (let i = 0; this.store.accountByTag(n, tag) && this.store.accountByTag(n, tag).id !== p.id; i++) { if (i > 20) no('That name is too popular. Choose another.'); tag = String(randomInt(1000, 10000)); } this.store.setAccount(p.id, { name: n, tag }); p.name = n; p.tag = tag; } }
    if (d.region !== undefined) { p.region = one(d.region, REGIONS, null); this.store.setAccount(p.id, { region: p.region }); }
    if (d.country !== undefined) { p.country = typeof d.country === 'string' && /^[A-Z]{2}$/.test(d.country) ? d.country : null; this.store.setAccount(p.id, { country: p.country }); this.boards.clear(); }
    if (d.team !== undefined) { const t = int(d.team, 1, 99999); if (t !== p.team) { this.limit('team:' + p.id, 5, 86400, 'You changed your team often. Try again tomorrow.'); p.team = t; this.store.setAccount(p.id, { team: t }); this.boards.clear(); } }
    if (typeof d.robot === 'string' && this.content.specs.has(d.robot)) { const v = typeof d.variant === 'string' ? d.variant.slice(0, 40) : ''; p.prof = { robot: d.robot, variant: this.content.specs.get(d.robot).variants?.some(x => x.id === v) ? v : '', auto: p.prof.auto, ...(p.prof.look && { look: p.prof.look }) }; } if (d.look && typeof d.look === 'object') p.prof.look = isPlainLook(d.look) ? undefined : cleanLook(d.look) /* known ids only, nothing typed by a player */; if (typeof d.auto === 'string') p.prof.auto = knownAuto(d.auto); this.to(p, { k: 'me', me: this.self(p) }); this.touch(p.room);
  },
  me(p) { this.to(p, { k: 'me', me: this.self(p) }); },
  list(p, d) { if (d.on === false) this.watchers.delete(p); else { this.watchers.add(p); this.to(p, this.list()); } },
  create(p, d) { if (this.mm.tickets.has(p.id)) this.unqueue(p, 'went into a room'); this.limit('room:' + p.id, 12, 600, 'You opened many rooms. Wait a few minutes.'); const r = this.newRoom('custom', settings(this, d.set)); this.enter(p, r); },
  join(p, d) { const code = typeof d.code === 'string' ? d.code.toUpperCase() : '', r = /^[A-Z]{4}$/.test(code) && this.rooms.get(code); if (!r) { this.limit('code:' + p.id, 20, 60, 'Too many tries. Wait a minute.'); no(`No open room has the code ${/^[A-Z]{1,4}$/.test(code) ? code : 'you typed'}.`); } this.enter(p, r, !d.watch); },
  leave(p) { this.exit(p); }, resume(p) { const r = p.room; if (r?.run) { this.to(p, r.run.start); this.pool.send(r.run.id, 'refresh'); } },
  seat(p, d) { const r = p.room; if (!r || r.kind !== 'custom' || r.run) return; if (r.set.lock && r.host !== p.id) no('The host moves players in this room.'); const i = int(d.i, -1, 3, -1); if (i >= 0 && (r.seats[i]?.p || !this.usable(r, i))) return; r.seats = r.seats.map(s => s?.p === p.id ? null : s); if (i >= 0) r.seats[i] = { p: p.id }; else r.ready.delete(p.id); this.touch(r); this.lobby(); },
  ready(p, d) { const r = p.room; if (!r || r.run) return; if (d.on) r.ready.add(p.id); else r.ready.delete(p.id); this.touch(r); },
  vote(p, d) { const r = p.room; if (!r || r.run || r.kind === 'custom' || !r.voteEnds) return; if (d.on) r.votes.add(p.id); else r.votes.delete(p.id); const seated = r.seats.filter(s => s?.p); if (seated.length && seated.every(s => r.votes.has(s.p))) this.rematch(r); this.touch(r); },
  move(p, d) { const r = this.idleHost(p), who = this.member(r, d.p), i = int(d.i, -1, 3, -1), at = r.seats.findIndex(s => s?.p === who.id); if (i >= 0 && !this.usable(r, i)) return; const old = i >= 0 ? r.seats[i] : null; if (at >= 0) r.seats[at] = i >= 0 ? old : null; if (i >= 0) r.seats[i] = { p: who.id }; this.touch(r); },
  bot(p, d) { const r = this.idleHost(p), i = int(d.i, 0, 3); if (i == null || r.seats[i]?.p || !this.usable(r, i)) return; r.seats[i] = LEVELS.includes(d.level) ? { b: d.level, r: this.content.specs.has(d.r) ? d.r : this.content.ids[randomInt(this.content.ids.length)] } : null; this.touch(r); this.lobby(); },
  set(p, d) { const r = this.idleHost(p); r.set = settings(this, { ...r.set, ...(d.set && typeof d.set === 'object' ? d.set : {}) }); r.seats = r.seats.map((s, i) => this.usable(r, i) ? s : null); this.touch(r); this.lobby(); },
  give(p, d) { const r = this.host(p), x = this.member(r, d.p); r.host = x.id; this.note(r, `${x.name} is the host now.`); this.touch(r); },
  start(p) { this.begin(this.idleHost(p)); }, end(p) { const r = this.host(p); if (r.run) this.pool.op(r.run.id, 'end'); }, reset(p) { const r = this.host(p); if (r.run) this.pool.op(r.run.id, 'field'); },
  pause(p, d) { const r = this.host(p); if (!r.run?.going) return; r.paused = !!d.on; this.pool.send(r.run.id, 'pause', r.paused); this.touch(r); },
  kick(p, d) { const r = this.host(p), x = this.member(r, d.p); if (x === p) return; r.kicked.add(x.id); this.to(x, { k: 'kicked', text: 'The host removed you from the room.' }); this.exit(x, 'kicked'); }, mute(p, d) { const r = this.host(p), x = this.member(r, d.p); if (d.on) r.muted.add(x.id); else r.muted.delete(x.id); this.touch(r); },
  say(p, d) {
    const r = p.room; if (!r) return; const n = this.now(); p.said = p.said.filter(t => n - t < 6000); if (r.muted.has(p.id)) no('The host muted you.'); if (d.q === undefined && r.set.chat !== 'text') no('This room uses quick phrases only.'); if (p.said.length >= 5 || n - (p.said.at(-1) ?? 0) < 600) return; let text;
    if (int(d.q, 0, PHRASES.length - 1) != null) text = PHRASES[d.q]; else { if (r.set.chat !== 'text') return; text = cleanText(d.t, 160); if (!text) return; if (badWord(text)) no('That message was not sent.'); } p.said.push(n); const msg = { k: 'chat', p: p.id, n: p.name, text }; for (const x of r.people) if (x !== p) this.to(x, msg); // also to somebody who muted them: that page covers the message until it is tapped
  },
  queue(p, d) {
    const qs = [...new Set(Array.isArray(d.q) ? d.q.slice(0, 4) : [d.q])]; if (!qs.length || qs.some(q => !Object.hasOwn(QUEUES, q))) no('Unknown queue.'); if (this.closing) no('The server is about to update. Try again in a few minutes.'); if (p.room?.run && !p.room.run.left.has(p.id) && p.room.run.cfg.some(c => c.p === p.id)) no('Finish your match first.'); this.seek(p.party && p.party.members.length > 1 ? p.party.members : [p], qs, p);
  },
  unqueue(p) { if (this.mm.tickets.has(p.id)) this.unqueue(p); }, // only a search: a match found in the same moment is not refused by a press that was meant for the search
  accept(p, d) { const o = typeof d.id === 'string' && this.offers.get(d.id); if (!o || !o.ids.includes(p.id)) return; if (!d.on) return this.settle(o, p.id); o.yes.add(p.id); if (o.yes.size === o.ids.length) this.settle(o); else this.offerSend(o); },
  party(p, d) {
    if (d.do === 'leave') return this.partyLeave(p); if (d.do === 'create') { if (p.party) return; const y = { code: this.code(), members: [p] }; this.parties.set(y.code, y); p.party = y; return this.partySend(y); }
    if (d.do === 'join') { const y = typeof d.code === 'string' && this.parties.get(d.code.toUpperCase()); if (!y) { this.limit('code:' + p.id, 20, 60, 'Too many tries. Wait a minute.'); no('No duo has that code.'); } if (y.members.includes(p)) return; if (y.members.length > 1) no('That duo is complete.'); this.unqueue(p); this.unqueue(y.members[0], 'joined', { by: p }); this.partyLeave(p); y.members.push(p); p.party = y; this.partySend(y); }
  },
  /** The ranking: drivers (all, one robot, a region, a country, a team) or teams. A team's score is the sum of its best three drivers. */
  board(p, d) {
    const l = one(d.l, ['r1', 'r2'], 'r2'), robot = this.content.specs.has(d.robot) ? d.robot : null, region = one(d.region, REGIONS, null), country = typeof d.country === 'string' && /^[A-Z]{2}$/.test(d.country) ? d.country : null, team = int(d.team, 1, 99999), teams = d.what === 'teams', s = int(d.season, FIRST_SEASON, this.s, this.s), ladder = robot ? `${l}:${robot}` : l, key = [ladder, region, country, team, teams, s].join(), c = this.boards.get(key); let rows = c && this.now() - c.at < 10000 ? c.rows : null;
    if (!rows) { const all = this.store.board(s, ladder, { min: 1, region, country, team, limit: teams ? 5000 : 100 }).map(x => ({ ...x, pts: this.points(x) }));
      if (teams) { const by = new Map(); for (const x of all) if (x.team) (by.get(x.team) || by.set(x.team, []).get(x.team)).push(x); rows = [...by].map(([t, m]) => ({ team: t, pts: Math.round(m.slice(0, 3).reduce((a, x) => a + x.pts, 0)), of: m.length, top: m.slice(0, 3).map(x => ({ p: x.id, name: x.name, k: rankOf(x.pts) })) })).sort((a, b) => b.pts - a.pts).slice(0, 100).map((x, i, q) => ({ n: q.findIndex(y => y.pts === x.pts) + 1, ...x })); }
      else rows = all.map((x, i, q) => ({ n: q.findIndex(y => y.pts === x.pts) + 1, p: x.id, name: x.name, tag: x.tag, team: x.team, region: x.region, country: x.country, games: x.games, wins: x.wins, losses: x.losses, ties: x.ties, k: rankOf(x.pts) })); if (this.boards.size > 200) this.boards.clear(); this.boards.set(key, { at: this.now(), rows }); }
    this.to(p, { k: 'board', what: teams ? 'teams' : 'drivers', l, robot, region, country, team, season: s, seasons: this.s, rows, rank: teams || region || country || team ? null : this.store.rank(s, ladder, p.id, 1) });
  },
  /** the Rank page: every season with its ranks and stats */
  career(p) { this.limit('career:' + p.id, 30, 60, 'Slow down a little.'); this.to(p, { k: 'career', ...career(this, p.id) }); },
  history(p) { this.to(p, { k: 'history', rows: this.store.matches(p.id, 50).map(m => { const me = m.players.find(x => x.id === p.id), c = m.changes?.[p.id]; return { id: m.id, at: m.at, kind: m.kind, format: m.format, season: m.season, red: m.red?.total, blue: m.blue?.total, winner: m.winner, forfeit: m.forfeit, side: me?.side, left: me?.left || undefined, score: me && m.winner ? scoreOf(m, me) : null, by: c?.by ?? null, c: c || null, players: m.players.map(x => ({ p: x.id, name: x.name, side: x.side, robot: x.robot, team: x.team, left: x.left || undefined, card: x.card || undefined, k: m.changes?.[x.id]?.before ?? null })) }; }) }); },
  /** a driver's card */
  who(p, d) { if (typeof d.p !== 'string') return; this.limit('who:' + p.id, 60, 60, 'Slow down a little.'); const a = this.store.account(d.p); if (!a || a.banned) no('This driver is not here any more.'); const ms = this.store.matches(a.id, 50).filter(m => m.kind === 'ranked' && m.winner), n = {}; for (const m of ms) { const r = m.players.find(x => x.id === a.id)?.robot; if (r) n[r] = (n[r] || 0) + 1; } const v = { w: 0, l: 0 }; for (const m of ms) { const x = m.players.find(q => q.id === a.id), y = m.players.find(q => q.id === p.id); if (y && x.side !== y.side && m.winner !== 'tie') v[m.winner === y.side && !y.card ? 'w' : 'l']++; }
    this.to(p, { k: 'who', p: a.id, me: a.id === p.id, name: a.name, tag: a.tag, team: a.team ?? null, region: a.region ?? null, country: a.country ?? null, since: a.created, ladders: this.card(a.id), best: (b => b == null ? null : rankOf(b))(this.store.peaks(a.id)), form: this.form(a.id, 10), robot: Object.entries(n).sort((x, y) => y[1] - x[1])[0]?.[0] ?? null, against: v }); },
  /** Mute somebody for yourself: your page covers their messages until you tap them. Nothing else changes, not friends, invitations or partners, and they are not told. (`mute` is the host's: silence for the whole room.) */
  cover(p, d) { if (typeof d.p !== 'string' || d.p === p.id || !this.store.account(d.p)) return; if (d.on && this.store.mutes(p.id).length >= 200) no('You have muted 200 players. Unmute one first.'); this.store.mute(p.id, d.p, !!d.on); this.to(p, { k: 'me', me: this.self(p), text: d.on ? 'Muted. Their messages are hidden until you tap them.' : 'Unmuted. You see their messages again.' }); },
  pass(p, d) { if (typeof d.pass !== 'string' || d.pass.length < 10 || d.pass.length > 200) no('Use at least 10 characters, for example four random words.'); this.limit('pass:' + p.id, 5, 3600, 'Try again later.'); const salt = randomBytes(16).toString('hex'); this.store.setAccount(p.id, { salt, pass: scryptSync(d.pass, salt, 32).toString('hex') }); p.locked = true; this.to(p, { k: 'me', me: this.self(p), text: `Saved. To play as you on another device, type ${p.name}#${p.tag} and your passphrase there.` }); },
  recover(p, d, c) {
    const m = typeof d.who === 'string' && d.who.trim().match(/^(.{3,16})#(\d{4})$/u), bad = 'That name and passphrase do not match.'; this.limit('rec:' + c.ip, 8, 900, 'Too many tries. Wait a quarter of an hour.'); if (!m || typeof d.pass !== 'string' || d.pass.length > 200) no(bad); this.limit('rec:' + m[1].toLowerCase() + m[2], 8, 900, 'Too many tries. Wait a quarter of an hour.');
    const a = this.store.accountByTag(cleanName(m[1]), m[2]), got = scryptSync(d.pass, a?.salt || 'none', 32); if (!a?.pass || !timingSafeEqual(got, Buffer.from(a.pass, 'hex'))) no(bad); if (a.banned) no('This driver is banned from this server.'); if (p.id === a.id) return; if (typeof d.key !== 'string' || !/^[\w-]{32,64}$/.test(d.key)) no(bad); this.exit(p); this.partyLeave(p); this.unqueue(p); this.store.addKey(hash(d.key), a.id); this.watchers.delete(p); p.conn = null; p.lost = this.now(); c.person = null; this.attach(c, a);
  },
  /** delete the account and unlink its matches */
  erase(p, d) { if (d.sure !== p.name) no('Type your name to confirm.'); this.exit(p); this.partyLeave(p); this.lobbyLeave(p, { fresh: false }); const friends = (p.friends || []).map(f => f.id); this.unqueue(p); this.store.removeAccount(p.id); this.boards.clear(); this.people.delete(p.id); const c = p.conn; p.conn = null; this.tell(c, { k: 'erased', text: this.opts.publicMultiplayer ? 'Your account, ratings and password are deleted.' : 'Your driver, ratings and passphrase are deleted.' }); c.close(4004, 'erased'); for (const id of friends) this.friendLoad(id); },
  report(p, d) { const why = one(d.why, REASONS, null); if (!why || typeof d.p !== 'string' || d.p === p.id) return; const a = this.store.account(d.p); if (!a) return; this.limit('rep:' + p.id, 6, 3600, 'You sent many reports. Try again later.'); this.store.addReport({ at: this.now(), by: p.id, about: a.id, name: `${a.name}#${a.tag}`, why, match: typeof d.m === 'string' && /^\w{1,20}$/.test(d.m) ? d.m : null }); this.to(p, { k: 'thanks', text: 'Thank you. The people who run this server will look at it.' }); },
};
const off = () => no('This server plays from the lobby. Reload the page.');
/** A public server: lobbies instead of open rooms and parties, usernames that stay. */
const PUBLIC = { ...LOBBY_ON, ...ACCOUNT, create: off, join: off, party: off, queue: off, pass: off, recover: off, seat: off, ready: off, move: off, bot: off, set: off, start: off, profile(p, d) { return ON.profile.call(this, p, { ...d, name: undefined }); } };
Object.assign(Hub.prototype, LOBBY, OUTAGE, STOPPED);
function settings(hub, s) { s = s && typeof s === 'object' ? s : {}; return { format: one(s.format, ['1v1', '2v2'], '2v2'), mode: one(s.mode, ['match', 'practice'], 'match'), cal: one(s.cal, ['official', 'loose'], 'official'), fouls: s.fouls !== false, robots: one(s.robots, ['any', 'starter', 'same'], 'any'), chat: hub.opts.freeChat && s.chat === 'text' ? 'text' : 'quick', lock: s.lock === true, pub: !hub.opts.publicMultiplayer && s.pub === true }; }
