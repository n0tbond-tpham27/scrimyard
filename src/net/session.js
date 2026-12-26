// One online room: who is here, who sits where, who is host, and starting a match. No DOM.
import { createSim } from '../sim/engine.js';
import { newCode, cleanCode, roomName } from './room.js';
import { cleanText, PROTO } from './codec.js';
import { DRIVE, knownAuto } from '../game/autos.js';
import { HostLink } from './hostLink.js';
import { createRemoteSim } from './remoteSim.js';
import { SEATS, LEVELS, PHRASES, startPose } from './shared.js';
export { SEATS, LEVELS, PHRASES, startPose };

const GONE = 3, HOST_SILENT = 30, LOAD_WAIT = 20, CHAT_MAX = 160, isPeer = v => typeof v === 'string' && /^[\w.:-]{1,64}$/.test(v), int = (v, a, b, d) => Number.isInteger(v) && v >= a && v <= b ? v : d, str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';

const readSeat = s => s && typeof s === 'object' ? isPeer(s.p) ? { p: s.p } : LEVELS.includes(s.b) ? { b: s.b, r: str(s.r, 40) } : null : null;
/** The host's announcement, or null when it is not one. */
function readHost(h) {
  if (!h || typeof h !== 'object' || h.v !== PROTO || !Array.isArray(h.s) || h.s.length !== 4) return null;
  const o = { v: PROTO, e: int(h.e, 0, 1e6, 0), t0: int(h.t0, 0, 1e15, 0), st: h.st === 'match' ? 'match' : 'lobby', m: int(h.m, 0, 1e6, 0), s: h.s.map(readSeat), k: readSettings(h.k), to: isPeer(h.to) ? h.to : null, cfg: null, last: null };
  if (o.st === 'match') { if (!Array.isArray(h.cfg)) return null; o.cfg = h.cfg.slice(0, 4).map(c => Array.isArray(c) && Number.isInteger(c[0]) && c[0] >= 0 && c[0] < 4 ? { seat: c[0], p: isPeer(c[1]) ? c[1] : null, robot: str(c[2], 40), variant: str(c[3], 40), level: LEVELS.includes(c[4]) ? c[4] : 'regional', nick: cleanText(c[5], 16), auto: c[1] ? knownAuto(c[6]) : '' } : null); if (!o.cfg.length || o.cfg.includes(null) || new Set(o.cfg.map(c => c.seat)).size !== o.cfg.length) return null; }
  if (h.last && typeof h.last === 'object') o.last = { red: int(h.last.red, 0, 9999, 0), blue: int(h.last.blue, 0, 9999, 0) };
  return o;
}
const readSettings = k => ({ mode: k?.mode === 'practice' ? 'practice' : 'match', cal: k?.cal === 'loose' ? 'loose' : 'official', lock: k?.lock === true, pub: k?.pub === true });

export class OnlineSession {
  /** env: {room, robots:{resolve(id,variant)->spec|null, fallback:id}, now():ms, profile:{nick,robot,variant,auto}} */
  static async create(env, { pub = false } = {}) {
    for (let i = 0; i < 4; i++) { const s = new OnlineSession(env, newCode(env.random)); await s.enter(); await s.wait(() => s.findHost(), 1500); if (s.findHost()) { await s.close(); continue; } s.becomeHost({ e: 1, t0: Math.round(s.now()), st: 'lobby', m: 0, s: [null, null, null, null], k: readSettings({ pub }) }); s.setSeat(s.me, 0); return s; }
    throw new Error('Could not find a free room code. Try again.');
  }
  static async join(env, code) {
    code = cleanCode(code); if (code.length !== 4) throw new Error('A room code has four letters.');
    const s = new OnlineSession(env, code); await s.enter(); if (!await s.wait(() => s.findHost(), 5000)) { await s.close(); throw new Error(`No open room has the code ${code}.`); }
    s.adopt(s.findHost()); return s;
  }
  constructor(env, code) { Object.assign(this, { env, code, peers: new Map(), gone: new Map(), names: new Map(), byOf: new Map(), hostPeer: null, h: null, isHost: false, me: null, game: null, mine: { v: PROTO, n: '', r: '', w: null, wn: 0, rd: 0, ld: 0 }, wants: new Map(), chatOk: true, lines: [], subs: {}, closed: false, playedM: -1, spam: new Map(), offAt: null }); this.profile = { ...env.profile }; }
  now() { return this.env.now ? this.env.now() : performance.now(); }
  on(type, fn) { (this.subs[type] ||= new Set()).add(fn); return () => this.subs[type].delete(fn); }
  fire(type, arg) { for (const f of [...this.subs[type] || []]) { try { f(arg); } catch (e) { console.error(e); } } }
  sleep(ms) { return this.env.sleep ? this.env.sleep(ms) : new Promise(r => setTimeout(r, ms)); }
  async wait(test, ms) { const t = this.now(); while (this.now() - t < ms) { if (test()) return true; await this.sleep(100); } return !!test(); }

  async enter() {
    try { this.net = await this.env.room.join(roomName(this.code)); } catch (e) { throw new Error(e?.code === 'not_permitted' || e?.code === 'not_granted' ? 'This page does not let you join online rooms. Ask its owner to share it with permission to interact.' : 'Could not reach the room service. Try again in a moment.'); }
    const dead = e => this.end(e?.code === 'revoked' ? 'Your access to this page changed.' : 'The connection to the room was lost.');
    this.off = [this.net.onPeers(c => this.onPeers(c), dead), this.net.on('chat', m => this.onChat(m), () => {}), this.net.onConnection?.(c => { this.offAt = c ? null : this.now(); this.fire('change'); }, () => {})]; this.publishMe();
    if (!await this.wait(() => this.me, 8000)) { await this.close(); throw new Error('The room service did not answer. Try again in a moment.'); }
  }
  /** messages can be lost and presence is absolute, so tick() repeats it: soon after a change, then now and then */
  publish(patch) { if (!('i' in patch) && !('s' in patch) && !('b' in patch)) this.repeat = [250, 700, 1500].map(d => this.now() + d); if (!this.closed) Promise.resolve(this.net.presence(patch)).catch(e => { if (e?.code === 'invalid_argument') console.warn('room presence', e.message); }); }
  publishMe() { const p = this.profile, m = this.mine; m.n = cleanText(p.nick, 16) || 'Driver'; m.r = p.robot; m.vr = p.variant || ''; m.a = p.auto || DRIVE; this.publish({ p: { ...m } }); }

  // ---- people --------------------------------------------------------------------------------------------------------
  onPeers(c) {
    for (const p of c.peers) if (p.sameTab) this.me = p.peer; const t = this.now();
    for (const p of c.left) { if (this.peers.has(p.peer)) this.gone.set(p.peer, t); }
    for (const p of c.peers) { if (p.kind === 'agent') continue; this.gone.delete(p.peer); this.peers.set(p.peer, p); if (p.by) this.byOf.set(p.peer, p.by); const q = p.presence?.p; if (q && typeof q === 'object') { const n = cleanText(q.n, 16); if (n) this.names.set(p.peer, n); if (this.isHost) this.hostHears(p.peer, q); } }
    const hp = this.hostPeer && this.peers.get(this.hostPeer); if (hp && !this.isHost) { const h = this.hostOf(hp); if (h) this.adopt({ peer: hp.peer, h }); if (this.game?.sim && hp.presence.m === this.game.m) this.game.sim.hear?.(hp.presence, t / 1000); }
    if (this.isHost && this.game?.link) this.game.cfg.forEach((s, i) => { const q = s.p && s.p !== this.me && this.peers.get(s.p)?.presence; if (q?.i && q.im === this.game.m) this.game.link.input(this.game.netOf[i], q.i); });
    this.succeed(); const sig = c.peers.map(p => p.peer + JSON.stringify(p.presence?.p)).join(); if (sig !== this._sig) { this._sig = sig; this.fire('change'); } // not for every snapshot
  }
  hostOf(p) { const raw = p.presence?.h, k = p.peer + (raw ? JSON.stringify(raw) : ''); if (k !== this._hk) { this._hk = k; this._parsed = readHost(raw); } return this._parsed; }
  findHost() { let best = null; for (const p of this.peers.values()) { if (p.peer === this.me || this.gone.has(p.peer)) continue; const h = readHost(p.presence?.h); if (h && (!best || h.e > best.h.e || h.e === best.h.e && (h.t0 < best.h.t0 || h.t0 === best.h.t0 && p.peer < best.peer))) best = { peer: p.peer, h }; } return best; }
  /** follow this host's announcement */
  adopt({ peer, h }) {
    if (this.hostPeer === peer && this.h === h) return; const change = this.hostPeer !== peer; if (change && this.hostPeer === this.me) this.publish({ h: null }); this.hostPeer = peer; this.h = h; this.handedAt = null;
    if (h.to === this.me && h.st === 'lobby') return this.becomeHost({ ...h, e: h.e + 1, to: null });
    if (change && this.game && !this.isHost) this.game.sim?.abort?.('host-left');
    if (h.st === 'match' && h.m !== this.playedM && h.cfg) this.begin(h); else if (h.st === 'lobby' && this.game && !this.game.sim?.match?.result) this.lateEnd = this.now(); this.fire('change');
  }
  /** Someone takes over when the host is gone: the named successor, else the first seated person still here, else the first by label. Everyone works it out the same way. */
  succeed() {
    if (this.isHost || !this.hostPeer || !this.me || this.closed) return;
    const t = this.now(), left = this.gone.get(this.hostPeer), named = this.h.to; const claim = p => { const x = this.peers.get(p); if (!x || this.gone.has(p)) return null; const h = readHost(x.presence?.h); return h && h.e > this.h.e ? { peer: p, h } : null; };
    if (named && claim(named)) return this.adopt(claim(named)); if (left == null || t - left < GONE * 1000) return;
    const here = [...this.peers.keys()].filter(p => !this.gone.has(p)).sort(), order = [...this.h.s.map(s => s?.p).filter(p => here.includes(p)), ...here]; for (const p of order) { const c = p !== this.me && claim(p); if (c) return this.adopt(c); if (p === this.me) break; }
    if (this.game && !this.game.sim?.match?.result) this.game.sim?.abort?.('host-left'); if (order[0] === this.me) { const h = this.h; this.becomeHost({ ...h, e: h.e + 1, st: 'lobby', cfg: null, to: null, s: h.s.map(s => s?.p && !here.includes(s.p) ? null : s) }); this.note('The host left, so you are the host now.'); }
  }
  get players() { return [...this.peers.values()].filter(p => !this.gone.has(p.peer)).map(p => { const q = p.presence?.p || {}, seat = this.h ? this.h.s.findIndex(s => s?.p === p.peer) : -1; return { peer: p.peer, me: p.peer === this.me, host: p.peer === this.hostPeer, guest: !!p.guest, nick: this.nick(p.peer), robot: this.robotOf(p.peer), variant: str(q.vr, 40), ready: q.rd === (this.h?.m ?? 0) + 1, seat }; }); }
  nick(peer) { return this.names.get(peer) || 'Driver'; }
  robotOf(peer) { const q = this.peers.get(peer)?.presence?.p; return q && this.env.robots.resolve(str(q.r, 40), str(q.vr, 40)) ? str(q.r, 40) : this.env.robots.fallback; }
  get settings() { return this.h?.k || readSettings(); }
  get seats() { return (this.h?.s || [null, null, null, null]).map((s, i) => ({ i, alliance: SEATS[i][0], slot: SEATS[i][1], peer: s?.p || null, bot: s?.b || null, robot: s?.p ? this.robotOf(s.p) : s?.r || null, nick: s?.p ? this.nick(s.p) : '' })); }
  get mySeat() { return this.h ? this.h.s.findIndex(s => s?.p === this.me) : -1; }
  get allReady() { return this.players.every(p => p.seat < 0 || p.ready || p.host); }

  // ---- things anyone does ----------------------------------------------------------------------------------------------
  setProfile(p) { Object.assign(this.profile, p); this.publishMe(); this.fire('change'); }
  /** ask for a seat 0-3, or -1 to watch */
  requestSeat(i) { this.mine.w = i; this.mine.wn++; this.publishMe(); if (this.isHost) this.setSeat(this.me, i); }
  setReady(on) { this.mine.rd = on ? (this.h?.m ?? 0) + 1 : 0; this.publishMe(); this.fire('change'); }
  get ready() { return this.mine.rd === (this.h?.m ?? 0) + 1; }
  /** say(number) sends a quick phrase, say(string) free text */
  say(x) {
    const t = this.now(); if (this.closed || t - (this.lastSay ?? -1e9) < 700) return false; const d = Number.isInteger(x) && PHRASES[x] ? { q: x } : { t: cleanText(x, CHAT_MAX) }; if (d.t === '') return false; this.lastSay = t;
    this.line({ peer: this.me, me: true, text: d.t ?? PHRASES[d.q] }); Promise.resolve(this.net.emit('chat', d)).catch(e => { if (e?.code === 'not_permitted') { this.chatOk = false; this.note('Chat needs permission to interact with this page. You can still read it.'); } }); return true;
  }
  onChat(m) {
    if (m.sameTab || m.kind === 'agent') return; const d = m.data, text = Number.isInteger(d?.q) ? PHRASES[d.q] : cleanText(d?.t, CHAT_MAX); if (!text) return;
    const t = this.now(), r = (this.spam.get(m.peer) || []).filter(x => t - x < 6000); if (r.length >= 6) return; r.push(t); this.spam.set(m.peer, r); this.line({ peer: m.peer, me: false, text });
  }
  line(l) { l.nick = l.peer ? this.nick(l.peer) : ''; l.at = this.now(); this.lines.push(l); if (this.lines.length > 60) this.lines.shift(); this.fire('chat', l); }
  note(text) { this.line({ peer: null, note: true, text }); }

  // ---- host ----------------------------------------------------------------------------------------------------------
  becomeHost(h) { this.isHost = true; this.handedAt = null; this.seenPeers = new Set(this.peers.keys()); this.hostPeer = this.me; this.h = { v: PROTO, cfg: null, last: null, to: null, ...h }; for (const [p, x] of this.peers) this.wants.set(p, int(x.presence?.p?.wn, 0, 1e9, 0)); this.announce(); }
  announce() {
    const h = this.h, w = { v: PROTO, e: h.e, t0: h.t0, st: h.st, m: h.m, s: h.s.map(s => s || 0), k: h.k }; if (h.to) w.to = h.to; if (h.last) w.last = h.last; if (h.st === 'match') w.cfg = h.cfg.map(c => [c.seat, c.p || 0, c.robot, c.variant || '', c.level, c.nick, c.auto || '']); this.publish({ h: w });
    if (!this.env.lobby) return this.fire('change'); // the public list lives in the page-wide room
    const pub = h.k.pub ? { c: this.code, n: this.profile.nick, p: this.players.length, d: h.s.filter(s => s?.p).length, st: h.st } : null; if (JSON.stringify(pub) !== this._pub) { this._pub = JSON.stringify(pub); Promise.resolve(this.env.lobby.presence({ biobuzz: pub })).catch(() => {}); } this.fire('change');
  }
  hostHears(peer, q) {
    const wn = int(q.wn, 0, 1e9, 0); if (wn !== this.wants.get(peer)) { this.wants.set(peer, wn); if (peer !== this.me && !this.h.k.lock && Number.isInteger(q.w)) this.setSeat(peer, q.w); }
    if (this.game?.cfg) for (const c of this.game.cfg) if (c.p === peer && q.ld === this.game.m) c.loaded = true;
  }
  /** newcomers get the first free seat unless seats are locked */
  seatNewcomers() { if (this.h.st !== 'lobby' || this.h.k.lock) return; for (const p of this.peers.keys()) if (!this.seenPeers?.has(p) && !this.gone.has(p) && p !== this.me && this.peers.get(p).presence?.p) { (this.seenPeers ||= new Set()).add(p); this.note(`${this.nick(p)} joined.`); if (!this.h.s.some(s => s?.p === p)) { const i = this.h.s.findIndex(s => !s); if (i >= 0) this.setSeat(p, i); } } }
  setSeat(peer, i) {
    if (!this.isHost || this.h.st !== 'lobby' || !this.peers.has(peer) && peer !== this.me) return false; i = int(i, -1, 3, -1); const s = this.h.s.slice(), at = s.findIndex(x => x?.p === peer); if (i >= 0 && s[i]?.p) return i === at; if (at >= 0) s[at] = null; if (i >= 0) s[i] = { p: peer }; this.h = { ...this.h, s }; this.announce(); return true;
  }
  /** host: move someone to a seat; if it is taken the two swap */
  movePlayer(peer, i) { if (!this.isHost || this.h.st !== 'lobby') return; const s = this.h.s.slice(), at = s.findIndex(x => x?.p === peer), old = s[i]; if (at >= 0) s[at] = old || null; s[i] = { p: peer }; this.h = { ...this.h, s }; this.announce(); }
  bench(peer) { return this.setSeat(peer, -1); }
  setBot(i, level, robot = '') { if (!this.isHost || this.h.st !== 'lobby' || this.h.s[i]?.p) return; const s = this.h.s.slice(); s[i] = LEVELS.includes(level) ? { b: level, r: robot || this.env.robots.pick?.() || this.env.robots.fallback } : null; this.h = { ...this.h, s }; this.announce(); }
  setSettings(k) { if (!this.isHost) return; this.h = { ...this.h, k: readSettings({ ...this.h.k, ...k }) }; this.announce(); }
  handOver(peer) { if (!this.isHost || this.h.st !== 'lobby' || peer === this.me || !this.peers.has(peer)) return; this.h = { ...this.h, to: peer }; this.isHost = false; this.handedAt = this.now(); this.announceHandover(); }
  announceHandover() { const h = this.h; this.publish({ h: { v: PROTO, e: h.e, t0: h.t0, st: 'lobby', m: h.m, s: h.s.map(s => s || 0), k: h.k, to: h.to, ...(h.last ? { last: h.last } : {}) } }); if (this.env.lobby) { this._pub = 'null'; Promise.resolve(this.env.lobby.presence({ biobuzz: null })).catch(() => {}); } this.fire('change'); }
  startMatch() {
    if (!this.isHost || this.h.st !== 'lobby') return 'Only the host can start.'; const cfg = []; this.h.s.forEach((s, seat) => { if (!s) return; const q = s.p && this.peers.get(s.p)?.presence?.p || {}; cfg.push(s.p ? { seat, p: s.p, robot: this.robotOf(s.p), variant: s.p === this.me ? this.profile.variant || '' : str(q.vr, 40), level: 'regional', nick: this.nick(s.p), auto: knownAuto(s.p === this.me ? this.profile.auto : q.a) } : { seat, p: null, robot: this.env.robots.resolve(s.r) ? s.r : this.env.robots.fallback, variant: '', level: s.b, nick: '', auto: '' }); });
    if (!cfg.length) return 'Put at least one robot on the field.'; this.mine.rd = 0; this.h = { ...this.h, st: 'match', m: this.h.m + 1, cfg, last: null }; this.publishMe(); this.announce(); this.begin(this.h); return null;
  }
  endMatch() { this.game?.link?.finish(); }

  // ---- a match -------------------------------------------------------------------------------------------------------
  begin(h) {
    this.playedM = h.m; this.lateEnd = null; this.mine.rd = 0; const self = this, host = this.isHost, cfg = h.cfg.map(c => ({ ...c })), mineAt = cfg.findIndex(c => c.p === this.me), order = cfg.map((_, i) => i); if (mineAt > 0) { order.splice(mineAt, 1); order.unshift(mineAt); } // your robot is always robots[0]
    const netOf = cfg.map((_, i) => order.indexOf(i)), specs = order.map(i => { const c = cfg[i]; return { spec: this.env.robots.resolve(c.robot, c.variant) || this.env.robots.resolve(this.env.robots.fallback), alliance: SEATS[c.seat][0], slot: SEATS[c.seat][1], controller: i === mineAt ? 'player' : c.p ? 'player' : 'bot', bot: c.p ? null : { level: c.level, style: 'offense' }, auto: c.auto, name: c.p ? c.nick || 'Driver' : 'AI, ' + c.level }; });
    this.game = { m: h.m, cfg, netOf, role: mineAt >= 0 ? 'driver' : 'spectator', host, me: mineAt >= 0 ? 0 : -1, online: true, mode: h.k.mode, robots: specs, sim: null, link: null, session: this,
      /** host: everything it takes to run the match, here or in a worker (aside/link.js); then far() instead of createSim() */
      ...host && { hostArgs({ fieldData }) { specs.forEach(r => { r.start = startPose(fieldData, r); }); return { fieldData, robots: specs, mode: h.k.mode, seed: (self.env.random || Math.random)() * 1e9 | 0, options: { hiveCalibration: h.k.cal }, net: { seats: order.map(i => ({ local: i === mineAt, human: !!cfg[i].p })), hz: self.env.fast ? undefined : 20, /* what that service allows */ maxWait: LOAD_WAIT } }; },
        far(link) { this.sim = link.sim; this.link = link.hostPort({ send: x => self.publish({ m: h.m, ...x }), loaded: () => this.waitingFor().length === 0 }); self.mine.ld = h.m; self.publishMe(); return link.sim; } },
      async createSim({ RAPIER, fieldData }) {
        specs.forEach(r => { r.start = startPose(fieldData, r); }); let sim; const G = this;
        if (host) { // the wire order is the host's own robot order
          const { net, ...what } = this.hostArgs({ fieldData }); sim = await createSim({ RAPIER, ...what }); G.sim = sim; G.link = new HostLink(sim, { ...net, now: () => self.now(), send: x => self.publish({ m: h.m, ...x }), loaded: () => G.waitingFor().length === 0 });
        } else {
          const hostAt = cfg.findIndex(c => c.p === self.hostPeer), hostOrder = cfg.map((_, i) => i); if (hostAt > 0) { hostOrder.splice(hostAt, 1); hostOrder.unshift(hostAt); }
          sim = createRemoteSim({ RAPIER, fieldData, robots: specs, map: hostOrder.map(i => order.indexOf(i)), me: G.me, mode: h.k.mode, options: { hiveCalibration: h.k.cal }, send: s => self.publish({ i: s, im: h.m }) }); if (!self.env.fast) sim.inputHz = 25; G.sim = sim; const p = self.peers.get(self.hostPeer); if (p?.presence?.m === h.m) sim.hear(p.presence, self.now() / 1000);
        }
        self.mine.ld = h.m; self.publishMe(); return sim;
      },
      /** nicks of drivers whose field is still loading (host only) */
      waitingFor() { return cfg.filter(c => c.p && c.p !== self.me && !c.loaded && self.peers.has(c.p) && !self.gone.has(c.p)).map(c => c.nick); },
      status() { return self.status(); }, leave() { return self.close(); }, canPause: false };
    this.fire('change'); this.fire('start', this.game);
  }
  /** one line for the HUD: {level:'ok'|'wait'|'bad', text, ping, host} */
  status() {
    const g = this.game, t = this.now(); if (this.closed) return { level: 'bad', text: this.why || 'You left the room.' }; if (this.offAt != null && t - this.offAt > 2000) return { level: 'bad', text: 'Reconnecting' }; if (!g?.sim) return { level: 'ok', text: '' };
    if (g.host) { const w = g.sim.match.phase === 'pre' ? g.waitingFor() : []; return w.length ? { level: 'wait', text: `Waiting for ${w.join(', ')} to load`, host: true } : { level: 'ok', text: '', host: true }; }
    const s = g.sim, q = s.silence(t / 1000), ping = Math.max(0, Math.round((s.lag || 0) * 1000)); if (s.match.result) return { level: 'ok', text: '', ping }; if (s.T === null || s.match.phase === 'pre') return { level: 'wait', text: 'Waiting for everyone to load', ping }; if (q > 1.5) return { level: 'bad', text: 'Waiting for the host', ping }; return { level: 'ok', text: '', ping };
  }
  /** call about ten times a second, also when no match is running */
  tick() {
    if (this.closed) return; const t = this.now(), g = this.game; this.repeat ||= []; if (this.repeat.length ? t > this.repeat[0] : t > (this.beatAt || 0) + 3000) { this.repeat.shift(); this.beatAt = t; this.publish({ b: this.beats = (this.beats || 0) + 1 & 1023 }); }
    for (const [p, at] of this.gone) if (t - at > GONE * 1000) { if (p === this.hostPeer && !this.isHost) continue; this.gone.delete(p); this.peers.delete(p); this.seenPeers?.delete(p); if (this.isHost) { this.note(`${this.nick(p)} left.`); if (this.h.st === 'lobby' && this.h.s.some(s => s?.p === p)) { this.h = { ...this.h, s: this.h.s.map(s => s?.p === p ? null : s) }; this.announce(); } } this.fire('change'); }
    this.succeed(); if (this.handedAt && t - this.handedAt > 4000 && this.hostPeer === this.me) this.becomeHost({ ...this.h, e: this.h.e + 1, to: null }); // nobody took it
    if (this.isHost) { this.seatNewcomers(); if (g?.link) this.rejoin(g); if (g?.link?.over && this.h.st === 'match') { const m = g.sim.match; g.link.publish(); this.h = { ...this.h, st: 'lobby', cfg: null, last: { red: m.score.red.total, blue: m.score.blue.total } }; this.announce(); } else if (this._pubN !== this.peers.size) { this._pubN = this.peers.size; this.announce(); } return; }
    if (g?.sim && !g.sim.match.result) { if (g.sim.silence(t / 1000) > HOST_SILENT) g.sim.abort('host-silent'); else if (this.lateEnd && t - this.lateEnd > 4000) g.sim.abort('ended'); }
  }
  /** same person, new page load (only when the platform vouches for who they are): give them their robot back */
  rejoin(g) { for (const c of g.cfg) { if (!c.p || c.p === this.me || this.peers.has(c.p) && !this.gone.has(c.p)) continue; const by = this.byOf.get(c.p); if (!by) continue; const back = [...this.peers.keys()].find(p => p !== c.p && this.byOf.get(p) === by && !this.gone.has(p) && !g.cfg.some(x => x.p === p)); if (!back) continue; c.p = back; g.link.resetInput(g.netOf[g.cfg.indexOf(c)]); this.h = { ...this.h, cfg: this.h.cfg.map(x => x.seat === c.seat ? { ...x, p: back } : x), s: this.h.s.map((s, i) => i === c.seat ? { p: back } : s) }; this.announce(); this.note(`${c.nick} is back.`); } }
  leaveGame() { const g = this.game; this.game = null; if (!g) return; if (g.host && this.h?.st === 'match') { this.h = { ...this.h, st: 'lobby', cfg: null }; this.announce(); } this.mine.ld = 0; if (!this.closed) { this.publish({ i: null, im: null }); this.publishMe(); } }
  end(why) { if (this.closed) return; this.why = why; this.game?.sim?.abort?.('connection'); this.shut(); this.fire('closed', why); }
  shut() { this.closed = true; for (const f of this.off || []) f?.(); if (this.isHost && this.env.lobby) Promise.resolve(this.env.lobby.presence({ biobuzz: null })).catch(() => {}); }
  async close() { if (this.closed) return; this.game?.sim?.abort?.('left'); this.shut(); try { await this.net.leave(); } catch {} this.fire('closed', null); }
}
/** rooms their hosts chose to list: [{code,nick,people,drivers,playing}] from the page-wide room */
export const publicRooms = lobby => lobby.peers().map(p => p.presence?.biobuzz).filter(b => b && typeof b === 'object' && /^[A-Z]{4}$/.test(b.c)).slice(0, 40).map(b => ({ code: b.c, nick: cleanText(b.n, 16) || 'Driver', people: int(b.p, 1, 99, 1), drivers: int(b.d, 0, 4, 0), playing: b.st === 'match' }));
