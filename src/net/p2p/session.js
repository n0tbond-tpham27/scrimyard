// An online room between browsers: OnlineSession (net/session.js) on top of the star in net.js, plus what friends need: names that were checked, bots for empty seats, remove and mute,
// a seat that waits, a bot that takes over, and a room that survives a reload of the host's page.
import { OnlineSession, PHRASES } from '../session.js';
import { HostNet, GuestNet, sorry, HOLD } from './net.js';
import { newRoomCode, cleanRoomCode, showCode, CODE_LENGTH, bytes, hex } from './code.js';
import { services } from './services.js';
import { safeName } from '../../shared/names.js';

const KEY = 'biobuzz-drive.friends', FRESH = 90000, BACK = 4 * 3600000; // sessionStorage: this tab only
export const tab = { get() { try { const v = JSON.parse(sessionStorage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }, set(v) { try { v ? sessionStorage.setItem(KEY, JSON.stringify(v)) : sessionStorage.removeItem(KEY); } catch {} } };
/** The room this tab was in when it was reloaded, or null: {code, host, ...} */
export const wasIn = () => { const v = tab.get(); return typeof v.code === 'string' && cleanRoomCode(v.code).length === CODE_LENGTH && Date.now() - v.at < (v.host ? FRESH : BACK) ? v : null; };
const token = code => { const v = tab.get(); return v.code === code && /^[0-9a-f]{32}$/.test(v.tok) ? v.tok : hex(bytes(16)); };

export class P2PSession extends OnlineSession {
  /** env as for OnlineSession, without room. on.state(x): how far the connection is */
  static async host(env, { kept = null, state = () => {} } = {}) {
    const code = kept?.code || newRoomCode(), net = new HostNet({ services: services(), ...env.net }, code, kept), s = new P2PSession({ ...env, room: { join: async () => net }, lobby: null, fast: true }, code, net); net.heard.state = state; await s.enter();
    s.becomeHost({ e: (kept?.e || 0) + 1, t0: 1, st: 'lobby', m: kept?.m || 0, s: [null, null, null, null], k: { mode: 'match', cal: 'official', lock: false, pub: false, ...kept?.k } }); s.setSeat(s.me, kept?.seat ?? 0); if (kept) s.fill = kept.fill; net.open().catch(e => console.warn('meeting points', e)); s.save(); return s;
  }
  static async join(env, code, { again = false, state = () => {} } = {}) {
    code = cleanRoomCode(code); if (code.length !== CODE_LENGTH) throw new Error(`A room code has ${CODE_LENGTH} letters and digits.`); const tok = token(code), net = new GuestNet({ services: services(), ...env.net }, code, tok, { again }); net.heard.state = state; const s = new P2PSession({ ...env, room: { join: async () => net }, lobby: null, fast: true }, code, net); s.tok = tok;
    env.cancel?.(() => net.leave()); await net.connect(again ? 25000 : undefined); return s.arrive();
  }
  /** The other way in: `code` goes back to the host by chat, `session` settles when the host has entered it. */
  static async byHand(env, text, { state = () => {} } = {}) {
    const tok = hex(bytes(16)), net = new GuestNet({ services: services(), ...env.net }, '', tok); net.heard.state = state; const s = new P2PSession({ ...env, room: { join: async () => net }, lobby: null, fast: true }, '', net); s.tok = tok; env.cancel?.(() => net.leave());
    const { code, done } = await net.answerTo(text); return { code, session: done.then(() => s.arrive()) };
  }
  constructor(env, code, net) { super(env, code); Object.assign(this, { transport: 'p2p', freeChat: false, p2p: net, fill: 'regional', faults: 0 }); this.spare = new Map(); net.heard.over = (text, why) => this.finish(text, why); net.heard.back = (id, fresh) => this.welcomeBack(id, fresh); net.heard.note = t => { if (t !== this.lastNote || this.now() - this.lastNoteAt > 60000) { this.lastNote = t; this.lastNoteAt = this.now(); this.note(t); } }; net.heard.away = () => { this.game?.sim?.abort?.('host-left'); }; }
  async arrive() { await this.enter(); if (!await this.wait(() => this.findHost(), 5000)) { await this.close(); throw sorry('lost'); } this.adopt(this.findHost()); this.save(); return this; }
  get showCode() { return this.code ? showCode(this.code) : ''; }
  save() { if (!this.code || this.closed) return; const h = this.h; tab.set(this.isHost ? { code: this.code, host: true, at: Date.now(), e: h.e, m: h.m, k: h.k, seat: this.mySeat, fill: this.fill, guests: [...this.p2p.known].slice(-20) } : { code: this.code, tok: this.tok, at: Date.now() }); }
  finish(text, why) { if (this.closed) return; this.why = text; this.ended = why; const s = this.game?.sim; s?.abort?.(why === 'host-left' ? 'host-left' : 'connection'); this.shut(); tab.set(null); this.fire('closed', text); this.fire('change'); }
  async close() { if (!this.closed) tab.set(null); return super.close(); }

  // ---- people
  nick(id) { const raw = this.names.get(id) || ''; let n = this.spare.get(raw); if (!n) { if (this.spare.size > 200) this.spare.clear(); this.spare.set(raw, n = safeName(raw, '')); } return n || 'Driver ' + (id === 'host' ? 'H' : String(id || '').slice(1, 3).toUpperCase()); }
  get players() { return super.players.map(p => ({ ...p, on: this.peers.get(p.peer)?.on !== false, muted: this.isHost && this.p2p.muted.has(p.peer) })); }
  get door() { return this.p2p.door; } set door(v) { this.p2p.door = !!v; this.fire('change'); }
  kick(id) { if (!this.isHost || id === this.me) return; const n = this.nick(id); this.p2p.kick(id); this.gone.set(id, -1e9); this.note(`${n} was removed. The room is closed for new people until you open it again.`); this.fire('change'); }
  mute(id, on) { if (this.isHost) { on ? this.p2p.muted.add(id) : this.p2p.muted.delete(id); this.fire('change'); } }
  handOver() {} // the match and the connections live in the host's page
  say(x) { return Number.isInteger(x) && PHRASES[x] ? super.say(x) : false; }
  /** Nobody can take over a star without its middle: GuestNet decides when it is over. */
  succeed() {}
  onPeers(c) { for (const p of c.peers) this.peers.set(p.peer, p); super.onPeers(c); const on = c.peers.map(p => p.on ? 1 : 0).join(''); if (on !== this._on) { this._on = on; this.fire('change'); } }

  // ---- somebody is back, somebody is not
  at(id) { return this.game?.link ? this.game.cfg.findIndex(c => c.p === id) : -1; }
  welcomeBack(id, fresh) { const i = this.at(id); if (i < 0) return; const n = this.game.netOf[i]; if (this.bots?.delete(id)) { this.game.link.toHuman(n); this.note(`${this.nick(id)} is back and drives again.`); } else if (fresh) this.game.link.resetInput(n); }
  tick() {
    super.tick(); if (this.closed) return; if (!this.isHost) return; const g = this.game;
    if (g?.link && !g.link.over) for (const c of g.cfg) if (c.p && c.p !== this.me && !this.p2p.guests.has(c.p) && !this.bots.has(c.p)) { this.bots.add(c.p); g.link.toBot(g.netOf[g.cfg.indexOf(c)], this.fill || 'regional'); this.note(`${c.nick || 'A driver'} is gone, so a bot drives their robot.`); }
    const t = this.now(); if (!(t - this.savedAt < 3000)) { this.savedAt = t; this.save(); }
  }

  // ---- the match
  /** level of the bots in empty seats, or null for none */
  setFill(level) { if (!this.isHost) return; this.fill = level; this.fire('change'); }
  startMatch() {
    if (!this.isHost || this.h.st !== 'lobby') return super.startMatch(); const seats = this.h.s; if (this.fill) this.h = { ...this.h, s: seats.map(s => s || { b: this.fill, r: this.env.robots.pick?.() || this.env.robots.fallback }) }; const why = super.startMatch(); this.h = { ...this.h, s: seats }; if (!why) { this.announce(); this.save(); } return why;
  }
  begin(h) { this.bots = new Set(); super.begin({ ...h, cfg: h.cfg.map(c => ({ ...c, nick: c.p ? safeName(c.nick, 'Driver') : c.nick })) }); }
  status() {
    if (this.closed || this.isHost) return super.status(); const s = super.status(), L = this.p2p.L; if (!this.p2p.up) return { level: 'bad', text: `Reconnecting, your seat is held for ${HOLD} s` }; return s.ping !== undefined && L?.rtt ? { ...s, ping: Math.max(s.ping, Math.round(L.rtt)) } : s;
  }
}
