// The browser's side of a Scrimyard server: one connection with automatic reconnect, and the current room in the same shape as OnlineSession (session.js), so the screens do not care which one they show.
import { createRemoteSim } from './remoteSim.js';
import { SEATS, PHRASES, startPose } from './shared.js';
import { cleanText } from './codec.js';
import { WIRE } from './wire.js';
import { knownAuto } from '../game/autos.js';
import { wearing, cleanLook, onChange } from '../progress/looks.js';
import { checkLine, dropLine, ping, watchLine } from './lineWatch.js';

const KEY = 'biobuzz-drive.server', HOLD = 28; // s: the server keeps a seat for 30
const int = (v, a, b, d) => Number.isInteger(v) && v >= a && v <= b ? v : d, text = (v, n = 200) => cleanText(v, n);
export const serverBuild = () => globalThis.document?.querySelector('meta[name=scrimyard-server]')?.content || null;
const newKey = () => { const b = crypto.getRandomValues(new Uint8Array(32)); return Array.from(b, x => x.toString(16).padStart(2, '0')).join(''); };
const disk = { get() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, set(p) { try { localStorage.setItem(KEY, JSON.stringify({ ...this.get(), ...p })); } catch {} } };

export class ServerSession {
  /** env: {url, sim (number of the simulation, may be empty), robots:{resolve,fallback}, profile:{nick,robot,variant,auto}, now?, WebSocket?, disk?} */
  constructor(env) {
    Object.assign(this, { env, subs: {}, self: null, room: null, queue: null, offer: null, party: null, game: null, lines: [], list: null, last: null, closed: false, up: false, auth: null, lobby: null, friends: null, invites: [], tries: 0, lag: 0, why: null, transport: 'server', playedM: null, outcome: null, closing: false, need: null }); this.disk = env.disk || disk; watchLine(this); this.profile = { ...env.profile }; this.key = this.disk.get().key; if (!/^[\w-]{32,64}$/.test(this.key || '')) this.disk.set({ key: this.key = newKey() });
  }
  set self(v) { this._self = v; this.selfAt = v ? this.now() : 0; } get self() { return this._self; }
  /** seconds until ranked opens again */
  get penalty() { return this._self ? Math.max(0, (this._self.penalty || 0) - (this.now() - this.selfAt) / 1000) : 0; }
  now() { return this.env.now ? this.env.now() : performance.now(); }
  on(t, f) { (this.subs[t] ||= new Set()).add(f); return () => this.subs[t].delete(f); }
  fire(t, a) { for (const f of [...this.subs[t] || []]) { try { f(a); } catch (e) { console.error(e); } } }
  send(k, o = {}) { if (this.up && this.ws?.readyState === 1) { this.ws.send(JSON.stringify({ k, ...o })); return true; } return false; }
  /** resolves when the server said welcome, rejects with a sentence */
  connect() { return new Promise((ok, bad) => { const off = [this.on('welcome', () => { off.forEach(f => f()); ok(this); }), this.on('closed', why => { off.forEach(f => f()); bad(new Error(why || 'The server is not answering.')); })]; this.dial(); }); }
  dial() {
    if (this.closed) return; const W = this.env.WebSocket || globalThis.WebSocket; let ws; try { ws = new W(this.env.url); } catch { return this.retry(); } this.ws = ws; const t = setTimeout(() => dropLine(this, ws), 8000);
    ws.onopen = () => { ws.send(JSON.stringify({ k: 'hello', v: WIRE, sim: this.env.sim || '', key: this.key, name: this.profile.nick })); };
    ws.onmessage = e => { if (typeof e.data !== 'string' || ws !== this.ws) return; this.heard = this.now(); this.unanswered = null; let d; try { d = JSON.parse(e.data); } catch { return; } if (d && typeof d === 'object' && Object.hasOwn(HEAR, d.k)) { clearTimeout(t); HEAR[d.k].call(this, d); } };
    ws.onclose = e => { clearTimeout(t); if (ws !== this.ws) return; const was = this.up; this.up = false; if (was) this.offAt = this.now(); if (this.final || [4001, 4002, 4003, 4004, 4005, 4006].includes(e.code)) return this.end(this.final || 'The server closed the connection.'); this.retry(); this.fire('change'); }; ws.onerror = () => {};
  }
  retry() { if (this.closed) return; if (!this.self && !this.auth && this.tries >= 2) return this.end(this.env.wifi ? 'The server is not answering. Check that you are on its Wi-Fi.' : 'The online server is not answering right now.'); const d = Math.min(4000, 300 * 2 ** this.tries++) * (0.7 + Math.random() * 0.6); clearTimeout(this.rt); this.rt = setTimeout(() => this.dial(), d); }
  end(why) { if (this.closed) return; this.closed = true; this.offLooks?.(); this.why = why; clearTimeout(this.rt); this.game?.sim?.abort?.('connection'); try { this.ws?.close(); } catch {} this.fire('closed', why); this.fire('change'); }
  /** The looks changed: the others get them at the next match. */
  watchLooks() { this.offLooks ||= onChange(() => { if (!this.closed && this.self) this.setProfile({}); }); }
  async close() { this.final = null; this.leaveRoom(); await new Promise(r => setTimeout(r, 30)); this.end(null); }
  // ---- account, lobby and friends (public server)
  // Every login brings a new key for this device; it counts from `welcome` on. The key of a guest driver who did not move to the account stays on this device and is back after logging out.
  signup(name, pass, old) { this.claim = true; return this.call('signup', { name, pass, old, key: this.next ||= newKey() }); } login(name, pass) { this.claim = false; return this.call('login', { name, pass, key: this.next ||= newKey() }); } newPassword(pass) { return this.call('newpass', { pass, key: this.next ||= newKey() }); }
  forget() { this.disk.set({ key: this.key = this.disk.get().guest || newKey(), guest: null, match: 0 }); }
  logout() { this.loggedOut = true; this.final = 'You are logged out.'; this.leaveGame(); const told = this.send('logout'); this.forget(); if (!told) this.end(this.final); }
  inLobby(what, o = {}) { return this.call('lobby', { do: what, ...o }); } friend(what, o = {}) { return this.call('friend', { do: what, ...o }); } get leads() { return !!this.lobby && this.lobby.leader === this.me; }
  /** invitations that still count, newest last */
  get asked() { const t = this.now(); return this.invites = this.invites.filter(i => t - i.at < i.secs * 1000 && i.code !== this.lobby?.code); }
  /** 'Not now': the person who invited hears it */
  decline(i) { this.invites = this.invites.filter(x => x !== i); this.send('decline', { p: i.from }); this.fire('change'); }
  call(k, o) { return this.send(k, o) || (this.fire('error', 'No connection right now. Trying again.'), false); }

  // ---- the shape of OnlineSession ------------------------------------------------------------------------------------
  get me() { return this.self?.id; } get code() { return this.room?.code || ''; } get isHost() { return !!this.room && this.room.host === this.me; } get chatOk() { return true; } get freeChat() { return this.room?.set.chat === 'text'; }
  get h() { return this.room && { st: this.room.st, m: this.room.m, last: this.room.last && !this.room.last.aborted ? this.room.last : null }; } get settings() { return this.room?.set || {}; } get kind() { return this.room?.kind || null; }
  get players() { const R = this.room; return R ? R.people.map(x => ({ peer: x.p, me: x.p === this.me, host: x.p === R.host, nick: x.n, tag: x.tag, robot: x.r, variant: x.vr, ready: x.rdy, vote: x.vote, on: x.on, muted: x.mute, tier: x.tier, seat: R.seats.findIndex(s => s?.p === x.p) })) : []; }
  get seats() { const R = this.room; return R ? R.seats.map((s, i) => { const x = s?.p && R.people.find(q => q.p === s.p); return { i, alliance: SEATS[i][0], slot: SEATS[i][1], closed: !!s?.x, peer: s?.p || null, bot: s?.b || null, robot: x ? x.r : s?.r || null, nick: x ? x.n : s?.p ? 'Left' : '' }; }) : []; }
  get mySeat() { return this.room ? this.room.seats.findIndex(s => s?.p === this.me) : -1; } get ready() { return !!this.players.find(p => p.me)?.ready; } get allReady() { return this.players.every(p => p.seat < 0 || p.ready || p.host); }
  setProfile(p) { Object.assign(this.profile, p); const { nick, robot, variant, auto } = this.profile; this.send('profile', { ...(p.nick !== undefined ? { name: nick } : {}), robot, variant, auto, look: wearing(), ...Object.fromEntries(['region', 'country', 'team'].filter(k => p[k] !== undefined).map(k => [k, p[k]])) }); for (const k of ['region', 'country', 'team']) delete this.profile[k]; }
  requestSeat(i) { this.call('seat', { i }); } setReady(on) { this.call('ready', { on }); } vote(on) { this.call('vote', { on }); }
  say(x) { const d = Number.isInteger(x) ? { q: x } : { t: text(x, 160) }, t = this.now(); if (d.t === '' || d.q === undefined && !this.freeChat || t - (this.lastSay ?? -1e9) < 700) return false; this.lastSay = t; if (!this.call('say', d)) return false; this.line({ peer: this.me, me: true, nick: this.self.name, text: d.t ?? PHRASES[d.q] }); return true; }
  line(l) { l.at = this.now(); this.lines.push(l); if (this.lines.length > 60) this.lines.shift(); this.fire('chat', l); } note(t) { this.line({ note: true, text: t }); }
  movePlayer(p, i) { this.call('move', { p, i }); } bench(p) { this.call('move', { p, i: -1 }); } handOver(p) { this.call('give', { p }); } kick(p) { this.call('kick', { p }); } mute(p, on) { this.call('mute', { p, on }); } setBot(i, level, r = '') { this.call('bot', { i, level, r }); } setSettings(set) { this.call('set', { set }); }
  startMatch() { this.call('start'); return null; } endMatch() { this.call('end'); } pause(on) { this.call('pause', { on }); } report(p, why) { this.call('report', { p, why, m: this.outcome?.id || '' }); }
  create(set) { this.call('create', { set }); } join(code, watch = false) { this.call('join', { code, watch }); } leaveRoom() { this.leaveGame(); if (this.room) { this.send('leave'); this.room = null; this.lines.length = 0; this.fire('change'); } }
  /** back into a running match, for spectators */
  resume() { this.call('resume'); }
  /** q: one queue or several at the same time; the first match counts */
  /** back after a broken connection: had = there was a search before, why = the server's reason that it is gone (a server that restarted knows none) */
  searchLost(had, why) { if (!this.want && (had || why)) setTimeout(() => { if (this.up && !this.queue && !this.offer && !this.room && !this.game) this.fire('info', why || 'The connection was lost, so the search stopped. Press Play again.'); }, 600); }
  find(q) { this.outcome = null; this.want = this.call('queue', { q }) ? { q, at: this.now() } : null; } stopFinding() { this.want = null; this.call('unqueue'); this.queue = null; this.fire('change'); }
  /** mute somebody for yourself: their messages stay covered in the chat until you tap them. mute() is the host's, for the whole room */
  cover(p, on) { this.call('cover', { p, on }); } covers(p) { return !!this.self?.muted?.some(x => x.p === p); } accept(on) { if (this.offer) { this.call('accept', { id: this.offer.id, on }); if (!on) this.offer = null; this.fire('change'); } }
  // ---- a match ---------------------------------------------------------------------------------------------------------
  begin(d) {
    const cfg = Array.isArray(d.cfg) ? d.cfg.slice(0, 4).map(c => ({ seat: int(c[0], 0, 3, 0), p: c[1] || null, robot: String(c[2]), variant: String(c[3] || ''), level: String(c[4]), nick: text(c[5], 16), auto: c[1] ? knownAuto(c[6]) : '', ...(c[7] && { look: cleanLook(c[7]) }) })) : []; if (!cfg.length) return; const mode = d.mode === 'practice' ? 'practice' : 'match';
    if (this.game && this.game.m === d.m && this.game.id === d.id) { if (this.game.sim) this.send('loaded', { m: d.m }); return; } // back after a short break, the same match goes on
    const self = this, mineAt = cfg.findIndex(c => c.p === this.me), order = cfg.map((_, i) => i); if (mineAt > 0) { order.splice(mineAt, 1); order.unshift(mineAt); } const R = this.env.robots;
    const specs = order.map(i => { const c = cfg[i]; return { spec: R.resolve(c.robot, c.variant) || R.resolve(R.fallback), alliance: SEATS[c.seat][0], slot: SEATS[c.seat][1], controller: c.p ? 'player' : 'bot', bot: c.p ? null : { level: c.level, style: 'offense' }, auto: c.auto, name: c.p ? c.nick || 'Driver' : 'AI, ' + c.level, ...(c.look && { look: c.look }) }; });
    this.outcome = null; this.want = null; this.game = { m: d.m, id: d.id, kind: d.kind || 'custom', format: d.format, who: Array.isArray(d.who) ? d.who : [], cfg, order, role: mineAt >= 0 ? 'driver' : 'spectator', host: this.isHost && !d.ranked, ranked: !!d.ranked, me: mineAt >= 0 ? 0 : -1, online: true, mode, robots: specs, sim: null, session: this, canPause: false, counted: true, // the server says when it starts, see goesIn
     
      async createSim({ RAPIER, fieldData }) { specs.forEach(r => { r.start = startPose(fieldData, r); }); const sim = createRemoteSim({ RAPIER, fieldData, robots: specs, map: cfg.map((_, i) => order.indexOf(i)), me: this.me, mode, options: { hiveCalibration: d.cal }, send: s => self.send('i', { m: d.m, s }) }); sim.onReset = () => self.call('reset'); this.sim = sim; if (this.pre) sim.hear(this.pre, self.now() / 1000); self.send('loaded', { m: d.m }); if (self.outcome?.id === d.id) setTimeout(() => sim.abort(self.outcome?.aborted || 'ended'), 300); /* it was over before this page had the field up */ return sim; },
      status: () => this.status(), leave: () => this.leaveRoom() }; this.disk.set({ match: Date.now() }); this.fire('change'); this.fire('start', this.game);
  }
  /** seconds until the server starts the match, null when it is still waiting for somebody or already running */
  get goesIn() { return this.goAt != null && this.game?.sim?.match.phase === 'pre' ? Math.max(0, (this.goAt - this.now()) / 1000) : null; }
  status() {
    const g = this.game, s = g?.sim, t = this.now(); if (this.closed) return { level: 'bad', text: this.why || 'Not connected' }; if (!this.up) { const left = Math.ceil(HOLD - (t - this.offAt) / 1000); return { level: 'bad', text: left > 0 ? `Reconnecting, your seat is held for ${left} s` : 'Reconnecting' }; }
    if (!s || s.match.result) return { level: 'ok', text: '', ping: this.lag }; if (this.room?.paused) return { level: 'wait', text: 'The host paused the match' }; if (s.match.phase === 'pre') { const w = this.room?.wait || []; return { level: 'wait', text: w.length ? `Waiting for ${w.join(', ')} to load` : 'Starting', ping: this.lag }; }
    return s.silence(t / 1000) > 1.5 ? { level: 'bad', text: 'Waiting for the server' } : { level: 'ok', text: '', ping: Math.max(this.lag, s.me >= 0 ? Math.round(s.lag * 1000) : 0) };
  }
  leaveGame() { const g = this.game; this.game = null; if (g && this.room?.st === 'match' && g.role === 'driver' && !g.sim?.match.result) { this.send('leave'); this.room = null; this.lines.length = 0; } this.disk.set({ match: 0 }); }
  tick() { const t = this.now(); if (!this.up && !this.game && t - (this.ticked ?? t) > 5000) this.offAt = t; /* the page slept, on a phone for example: try again now, do not give up at once */ checkLine(this, t); /* notes the time of this tick */ if (this.up && this.self && t - (this.pinged || -1e9) > 2500) ping(this, t); if (this.game?.sim) this.game.sim.hold = !!this.room?.paused || (!this.up && t - this.offAt > 700); if (!this.up && this.offAt != null && this.self && t - this.offAt > (this.closing ? 240000 : 60000)) this.end('The connection to the server was lost.'); }
}
const HEAR = {
  /** not logged in: guest = name of the driver this browser had before there were accounts; must = the password came from the admin, choose a new one */
  auth(d) { if (this.self) { this.loggedOut = true; this.final = 'You were logged out. Log in again.'; this.forget(); return this.end(this.final); } if (d.guest) this.guestHere = true; this.auth = { guest: d.guest || null, must: !!d.must }; this.up = true; this.offAt = null; this.tries = 0; this.fire('auth', this.auth); this.fire('change'); },
  lobby(d) { this.lobby = d; this.fire('change'); }, friends(d) { this.friends = d; this.fire('friends', d); this.fire('change'); }, info(d) { this.fire('info', text(d.text)); if (d.re === 'invite') this.fire('answer', text(d.text)); },
  /** all invitations that count: the server keeps the time, so they stay as long as it says */
  asks(d) { if (Array.isArray(d.list)) this.invites = d.list.map(x => { const i = this.invites.find(i => i.from === x.from); return Object.assign(i || { from: x.from, at: this.now() }, { n: text(x.n, 16), code: x.code, secs: Infinity }); }); this.fire('change'); },
  invited(d) { this.invites = [...this.invites.filter(i => i.from !== d.from), { from: d.from, n: text(d.n, 16), code: d.code, secs: d.secs, at: this.now() }]; this.fire('invited', d); this.fire('change'); },
  welcome(d) { const had = !!(this.queue || this.offer); if (this.next) { this.disk.set({ key: this.next, ...(this.guestHere ? { guest: this.claim ? null : this.key } : {}) }); this.key = this.next; this.next = null; this.guestHere = false; } const again = !!this.self; this.watchLooks(); this.auth = null; this.self = d.me; this.up = true; this.offAt = null; this.tries = 0; this.closing = !!d.closing; this.info = { urls: d.urls || [], freeChat: !!d.freeChat, regions: d.regions || [], other: !!d.other, night: d.night || null, busy: d.busy || null }; this.party = d.party; this.queue = d.queue && { ...d.queue, at: this.now() }; this.offer = null; if (!d.room && again) this.maybeGone = true; const { robot, variant, auto } = this.profile; this.send('profile', { robot, variant, auto, look: wearing() }); this.fire('welcome', d); this.searchLost(had, text(d.missed)); if (this.want && !this.queue && !d.room && !this.game) setTimeout(() => { if (this.up && this.want && !this.queue && !this.game && !this.offer) this.send('queue', { q: this.want.q }); }, 400); /* the server forgot the search, for example after an update: search again */ this.fire('change'); setTimeout(() => { if (this.maybeGone && this.up) { this.maybeGone = false; if (this.room) { this.game?.sim?.abort?.('connection'); this.room = null; this.note('You were away too long, so an AI driver took over.'); this.fire('change'); } } }, 1500); },
  me(d) { this.self = d.me; if (d.text) this.fire('info', d.text); this.fire('change'); }, room(d) { this.maybeGone = false; if (d.code === null) { this.room = null; this.game?.sim?.abort?.('left'); } else { if (d.kind === 'custom') this.want = null; if (this.room?.code !== d.code) this.lines.length = 0; this.room = d; this.goAt = d.go == null ? null : this.now() + d.go * 1000; } this.fire('change'); },
  start(d) { this.queue = this.offer = null; this.begin(d); }, s(d) { const g = this.game; if (!g || g.m !== d.m) return; if (g.sim) g.sim.hear(d, this.now() / 1000); else g.pre = d; },
  end(d) { this.outcome = d; d.at = Date.now(); this.disk.set({ match: 0 }); if (d.ladders && this.self) this.self.ladders = d.ladders; const s = this.game?.m === d.m && this.game.sim; if (s && d.aborted) s.abort(d.aborted); else if (s) setTimeout(() => { if (!s.match.result) s.finish(); }, 1500); this.fire('end', d); this.fire('change'); },
  queue(d) { this.queue = d.queue && { ...d.queue, at: this.now() }; if (!d.queue && d.text) this.want = null; this.offer = null; if (d.me) this.self = d.me; if (d.text) this.fire('info', d.text); this.fire('change'); }, found(d) { const first = this.offer?.id !== d.id; this.queue = null; this.offer = { ...d, at: this.now() }; if (first) this.fire('found', this.offer); this.fire('change'); }, who(d) { this.fire('who', d); }, closing(d) { this.closing = true; this.fire('info', text(d.text)); this.fire('change'); }, party(d) { this.party = d.party; this.fire('change'); },
  chat(d) { const t = text(d.text, 160); if (t) this.line(d.note ? { note: true, text: t } : { peer: d.p, me: false, nick: text(d.n, 16), text: t }); }, list(d) { this.list = d; this.fire('list', d); }, board(d) { this.fire('board', d); }, history(d) { this.fire('history', d); }, career(d) { this.fire('career', d); }, pong(d) { this.lag = Math.max(0, Math.round(this.now() - d.t)); },
  err(d) { if (d.re === 'queue') this.want = null; this.fire('error', text(d.text)); this.fire('refused', { re: d.re, text: text(d.text) }); }, thanks(d) { this.fire('info', text(d.text)); }, kicked(d) { this.fire('info', text(d.text)); }, bye(d) { this.closing = true; this.fire('info', text(d.text)); }, old(d) { this.need = d.who === 'server' ? 'server' : 'page'; this.final = text(d.text) || 'Reload the page.'; }, full(d) { this.need = 'later'; this.final = text(d.text); }, banned(d) { this.final = text(d.text); }, elsewhere(d) { this.final = text(d.text); }, erased(d) { this.loggedOut = true; this.forget(); this.final = text(d.text); },
};
/** true when a match was running a moment ago (page reload), so the game should reconnect by itself */
export const wasPlaying = () => Date.now() - (disk.get().match || 0) < 240000;
