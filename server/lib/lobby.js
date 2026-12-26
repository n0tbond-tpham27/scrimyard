// Lobbies and friends, only on a public server. Everybody who is online stands in exactly one lobby of one to four people; it lasts from match to match. The lobby decides who plays what, the hub plays it:
// Quick Play and Ranked go to its queue, a private match is a room of the kind 'custom' that starts at once. Functions run with the hub as `this`.
import { randomInt } from 'node:crypto';
import { SEATS, LEVELS } from '../../src/net/shared.js';
import { KEPT } from './kept.js';
import { INVITES, INVITES_ON } from './invites.js';

const no = t => { throw Object.assign(new Error(t), { say: true }); }, MODES = ['quick', 'ranked', 'private'], FORMATS = ['1v1', '2v2', 'any']; // any: ranked alone, in both queues at once
export const CAP = 4, FRIENDS = 100, OPEN = 50, SIZE = { '1v1': 1, '2v2': 2, any: 1 }, NAME = { quick: 'Quick Play', ranked: 'Ranked', private: 'Private' };
const usable = (y, i) => y.format === '2v2' || SEATS[i][1] === 1;

export const LOBBY = {
  ...KEPT,
  ...INVITES,
  // ---- lobbies
  newLobby(p) { const y = { code: this.code(), leader: p.id, members: [p], mode: 'quick', format: '2v2', ready: new Set(), closed: false, kicked: new Set(), bench: new Set(), invited: new Map(), away: new Map(), set: this.roomSettings({}), seats: [null, null, null, null], sent: '' }; this.lobbies.set(y.code, y); p.lobby = y; this.seatFree(y); this.dirtyLobby.add(y); return y; }, // 2v2: Quick Play fills up with AI, so the first press of Play always leads to a match
  /** is this person driving or watching a match that still runs? */
  playing(p) { return !!p.room?.run && !p.room.run.left.has(p.id); },
  offered(y) { return [...this.offers.values()].some(o => !o.done && y.members.some(p => o.ids.includes(p.id))); },
  searching(y) { return y.members.some(p => this.mm.tickets.has(p.id)); },
  /** Something about the lobby changes: a search ends and everybody has to be ready again. While a found match waits for its Accept nothing may change, or somebody would pay for it. */
  shake(y, by, what, how) { if (this.offered(y)) no('A match was just found. Try again in a moment.'); for (const p of y.members) if (this.mm.tickets.has(p.id)) this.unqueue(p, what, { by, ...how }); y.ready.clear(); this.dirtyLobby.add(y); },
  /** everybody without a seat takes a free one, except those whom the leader put beside the field */
  seatFree(y) { y.seats = y.seats.map((s, i) => s && usable(y, i) && (!s.p || y.members.some(p => p.id === s.p)) ? s : null); for (const p of y.members) if (!y.bench.has(p.id) && !y.seats.some(s => s?.p === p.id)) { const order = [0, 2, 1, 3], i = order.find(i => usable(y, i) && !y.seats[i]); if (i != null) y.seats[i] = { p: p.id }; } },
  lobbyJoin(p, y) {
    if (p.lobby === y) return; const invited = (y.invited.get(p.id) || 0) > this.now(); if (y.kicked.has(p.id) && !invited) no('The leader removed you. You need a new invitation.'); if (y.members.length >= CAP) no('That lobby is full.');
    if (this.playing(p)) no('Finish your match first.'); if (p.lobby && this.offered(p.lobby)) no('A match was just found. Try again in a moment.'); this.shake(y, p, 'joined', { more: 1 }); const back = y.away.get(p.id); if (back) { y.away.delete(p.id); this.home.delete(p.id); } this.lobbyLeave(p, { fresh: false, keep: 'empty' }); this.exit(p); y.invited.delete(p.id); y.kicked.delete(p.id); y.members.push(p); if (y.format === 'any' && y.members.length > 1) y.format = '2v2'; if (back?.lead || y.members.length === 1) y.leader = p.id; p.lobby = y; y.sent = ''; /* also when it looks as it did when they left */ this.seatFree(y); for (const x of y.members) if (x !== p) this.to(x, { k: 'chat', note: true, text: `${p.name} joined.` });
  },
  /** fresh: into a new lobby of their own; false when they go somewhere else or offline. keep: the lobby waits for them (kept.js), 'empty': only when nobody else is in it */
  lobbyLeave(p, { fresh = true, text = '', keep = null } = {}) {
    const y = p.lobby; if (!y) return; p.lobby = null; y.members = y.members.filter(x => x !== p); y.bench.delete(p.id); y.ready.clear(); if (keep === 'lost' || keep && !y.members.length && !y.away.size) this.keep(p, y); else if (!fresh && !keep) this.forget(p.id);
    if (!y.members.length) { if (!y.away.size) this.lobbies.delete(y.code); } else { if (y.leader === p.id) y.leader = (y.members.find(x => x.conn) || y.members[0]).id; this.seatFree(y); this.dirtyLobby.add(y); } this.unqueue(p, 'left the lobby'); if (fresh) { this.homeLobby(p); if (text) this.to(p, { k: 'info', text }); }
  },
  /** Why the leader cannot start now, as a sentence, or null. */
  lobbyWhy(y) {
    const n = y.members.length, max = y.mode === 'private' ? CAP : SIZE[y.format]; if (n > max) return `${NAME[y.mode]} ${y.format} is for ${max === 1 ? 'one player' : `up to ${max}`}. You are ${n}.`;
    if (this.closing) return 'The server is about to update. Try again in a few minutes.'; const off = y.members.find(p => !p.conn); if (off) return `${off.name} is reconnecting.`; const busy = y.members.find(p => this.playing(p)); if (busy) return `${busy.name} is still in a match.`;
    if (y.mode === 'private' && !y.seats.some(s => s?.p)) return 'Put at least one player on the field.'; const w = y.members.filter(p => p.id !== y.leader && !y.ready.has(p.id)); return w.length ? `Waiting for ${w.map(p => p.name).join(', ')} to be ready.` : null;
  },
  lobbyState(y) {
    return { k: 'lobby', code: y.code, ...(y.away.size ? { away: [...y.away.values()].map(a => a.n) } : {}), leader: y.leader, mode: y.mode, format: y.format, closed: y.closed, set: y.set, seats: y.seats.map((s, i) => usable(y, i) ? s || 0 : { x: 1 }), why: this.lobbyWhy(y), st: this.offered(y) ? 'found' : this.searching(y) ? 'search' : 'idle',
      people: y.members.map(p => ({ p: p.id, n: p.name, r: p.prof.robot, vr: p.prof.variant, rdy: y.ready.has(p.id), on: !!p.conn, busy: this.playing(p), k: p.ranks, ...(p.prof.look && { look: p.prof.look }) })) };
  },
  lobbyPlay(p) {
    const y = p.lobby, why = this.lobbyWhy(y); if (why) no(why); if (this.offered(y) || this.searching(y)) return;
    if (y.mode !== 'private') this.seek(y.members, y.format === 'any' ? ['ranked1', 'ranked2'] : [(y.mode === 'ranked' ? 'ranked' : 'casual') + SIZE[y.format]], p);
    else { if (this.full() || this.pool.total > 1 && this.pool.spare() - this.offers.size <= 1) /* the last field is for the search */ no('Every field on this server is in use. Try again in a minute.'); const r = this.newRoom('custom', { ...y.set, format: y.format }), l = [...y.members]; r.host = y.leader; try { for (const x of l) this.enter(x, r, false); r.seats = y.seats.map(s => s && { ...s }); this.begin(r); } catch (e) { for (const x of l) this.exit(x); throw e; } }
    y.ready.clear(); this.dirtyLobby.add(y);
  },
  /** Who changed? Called with every tick. */
  lobbyFlush() {
    const n = this.now(), all = n - (this.swept || 0) > 500; if (all) { this.swept = n; this.keptSweep(n); this.askSweep(); } // readiness, connections, matches and ranks change in many places; looking twice a second is simpler than remembering each of them
    for (const y of all ? this.lobbies.values() : this.dirtyLobby) { if (this.lobbies.get(y.code) !== y || !y.members.length) continue; const s = this.lobbyState(y), t = JSON.stringify(s); if (t === y.sent) continue; y.sent = t; for (const p of y.members) this.tell(p.conn, t); } this.dirtyLobby.clear();
    // ponytail: every friends list is put together every 2 s, about 50,000 look-ups at 500 people with 100 friends each; send changes only when a server gets that full
    if (n - (this.looked || 0) > 2000) { this.looked = n; for (const p of this.people.values()) if (p.conn && p.friends) this.friendSend(p); }
  },

  // ---- friends
  friendLoad(id) { const p = this.people.get(id); if (p) { p.friends = this.store.friends(id); this.friendSend(p, true); } },
  friendSend(p, force = false) { const t = JSON.stringify(this.friendState(p)); if (!force && t === p.friendsSent) return; p.friendsSent = t; this.tell(p.conn, t); },
  friendState(p) {
    const out = { k: 'friends', list: [], inn: [], out: [] }; for (const f of p.friends) {
      if (!f.ok) { if (f.mine) out.out.push({ p: f.id, n: f.name }); else out.inn.push({ p: f.id, n: f.name }); continue; }
      const q = this.people.get(f.id), y = q?.conn && q.lobby; out.list.push({ p: f.id, n: f.name, st: !y ? 'off' : this.playing(q) ? 'match' : this.searching(y) ? 'search' : 'on', ...(y && this.inSolo(q) && { solo: 1 }), ...([...this.asks || []].some(a => a.by === p.id && a.q === f.id) && { inv: 1 }), size: y ? y.members.length : 0, here: !!y && y === p.lobby, join: !!y && y !== p.lobby && !y.closed && y.members.length < CAP && !y.kicked.has(p.id) });
    } return out;
  },
  isFriend(p, id) { return p.friends.some(f => f.ok && f.id === id); },
};

const lead = (hub, p) => { const y = p.lobby; if (!y || y.leader !== p.id) no('Only the leader can do that.'); return y; }, member = (y, id) => y.members.find(x => x.id === id) || no('That player is not in the lobby.'), seat = i => Number.isInteger(i) && i >= 0 && i < 4;
const DO = {
  join(p, d) { const code = typeof d.code === 'string' ? d.code.trim().toUpperCase() : '', y = /^[A-Z]{4}$/.test(code) && this.codeLobby(p, code); if (!y) { this.limit('code:' + p.id, 20, 60, 'Too many tries. Wait a minute.'); no(`No lobby has the code ${/^[A-Z]{1,4}$/.test(code) ? code : 'you typed'}. Ask your friend for a new link.`); } this.lobbyJoin(p, y); },
  friend(p, d) { if (typeof d.p !== 'string' || !this.isFriend(p, d.p)) no('That player is not your friend.'); const q = this.people.get(d.p), y = q?.conn && q.lobby; if (!y) no('That friend is offline now.'); if (y.closed && !((y.invited.get(p.id) || 0) > this.now())) no('That lobby is invite only.'); this.lobbyJoin(p, y); },
  leave(p) { if (this.offered(p.lobby)) no('A match was just found. Try again in a moment.'); if (p.lobby.members.length > 1 || p.lobby.away.size) this.lobbyLeave(p); },
  mode(p, d) { const y = lead(this, p); if (!MODES.includes(d.mode) || !FORMATS.includes(d.format) || d.format === 'any' && (d.mode !== 'ranked' || y.members.length > 1) || d.mode === y.mode && d.format === y.format) return; this.shake(y, p, 'changed the mode'); y.bench.clear(); y.mode = d.mode; y.format = d.format; this.seatFree(y); },
  ready(p, d) { const y = p.lobby; if (d.on === true && !this.playing(p)) y.ready.add(p.id); else if (this.searching(y)) this.shake(y, p); else y.ready.delete(p.id); },
  play(p) { lead(this, p); this.lobbyPlay(p); },
  cancel(p) { if (this.searching(p.lobby)) this.shake(p.lobby, p); },
  kick(p, d) { const y = lead(this, p), x = member(y, d.p); if (x === p) return; this.shake(y, p, `removed ${x.name}`, { gone: x }); y.kicked.add(x.id); y.invited.delete(x.id); this.lobbyLeave(x, { text: 'The leader removed you from the lobby.' }); },
  lead(p, d) { const y = lead(this, p), x = member(y, d.p); if (!x.conn) no(`${x.name} is reconnecting.`); if (!this.searching(y)) this.shake(y, p); /* a search goes on */ y.leader = x.id; },
  closed(p, d) { lead(this, p).closed = d.on === true; },
  newcode(p) { const y = lead(this, p); this.limit('room:' + p.id, 12, 600, 'You made many codes. Wait a few minutes.'); const code = this.code(); this.lobbies.delete(y.code); y.code = code; this.lobbies.set(code, y); for (const m of y.members) this.forget(m.id); /* codes of their own that lead here too */ },
  set(p, d) { const y = lead(this, p); if (!d.set || typeof d.set !== 'object') return; this.shake(y, p, 'changed the rules'); y.set = this.roomSettings({ ...y.set, ...d.set }); },
  /** the leader puts somebody on a place (two people change places) or, with i = -1, beside the field */
  seat(p, d) { const y = lead(this, p), x = member(y, d.p), at = y.seats.findIndex(s => s?.p === x.id); if (d.i !== -1 && !(seat(d.i) && usable(y, d.i))) return; this.shake(y, p, 'changed the teams'); const old = d.i >= 0 ? y.seats[d.i] : null; if (d.i >= 0) y.bench.delete(x.id); else y.bench.add(x.id); if (old?.p && at < 0) y.bench.add(old.p); if (at >= 0) y.seats[at] = d.i >= 0 ? old : null; if (d.i >= 0) y.seats[d.i] = { p: x.id }; },
  bot(p, d) { const y = lead(this, p); if (!seat(d.i) || !usable(y, d.i) || y.seats[d.i]?.p) return; this.shake(y, p, 'changed the teams'); y.seats[d.i] = LEVELS.includes(d.level) ? { b: d.level, r: this.content.specs.has(d.r) ? d.r : this.content.ids[randomInt(this.content.ids.length)] } : null; if (!y.seats[d.i]) return; },
};
const FR = {
  add(p, d) {
    const name = typeof d.name === 'string' ? d.name.trim().slice(0, 40) : ''; this.limit('friend:' + p.id, 20, 3600, 'You sent many requests. Try again later.'); const a = name && this.store.accountByUser(name); if (!a || a.banned) no('No player has that username.'); if (a.id === p.id) no('That is you.');
    const f = p.friends.find(x => x.id === a.id); if (f?.ok) no(`${a.name} is already your friend.`); if (f && !f.mine) return FR.yes.call(this, p, { p: a.id }); if (!f) { if (p.friends.filter(x => x.ok).length >= FRIENDS) no('Your friends list is full.'); if (p.friends.filter(x => x.mine && !x.ok).length >= OPEN) no('Many of your requests are still open. Wait for answers first.'); this.store.friend(p.id, a.id, false); this.friendLoad(p.id); this.friendLoad(a.id); } this.to(p, { k: 'info', text: `Request sent to ${a.name}.` });
  },
  yes(p, d) { const f = p.friends.find(x => x.id === d.p && !x.ok && !x.mine); if (!f) return; if (p.friends.filter(x => x.ok).length >= FRIENDS) no('Your friends list is full.'); if (this.store.friends(f.id).filter(x => x.ok).length >= FRIENDS) no(`${f.name}’s friends list is full.`); this.store.friend(f.id, p.id, true); this.friendLoad(p.id); this.friendLoad(f.id); const q = this.people.get(f.id); if (q) this.to(q, { k: 'info', text: `${p.name} is your friend now.` }); },
  /** says no, takes a request back, or ends a friendship */
  remove(p, d) { if (typeof d.p !== 'string' || !p.friends.some(x => x.id === d.p)) return; this.store.unfriend(p.id, d.p); this.friendLoad(p.id); this.friendLoad(d.p); },
};
export const LOBBY_ON = {
  ...INVITES_ON,
  lobby(p, d) { if (!p.lobby || typeof d.do !== 'string' || !Object.hasOwn(DO, d.do)) return; DO[d.do].call(this, p, d); if (p.lobby) this.dirtyLobby.add(p.lobby); },
  friend(p, d) { if (typeof d.do === 'string' && Object.hasOwn(FR, d.do)) FR[d.do].call(this, p, d); },
  invite(p, d) {
    const y = p.lobby; if (typeof d.p !== 'string' || !this.isFriend(p, d.p)) no('You can invite friends.'); const q = this.people.get(d.p); if (!q?.conn) no('That friend is offline now.'); if (q.lobby === y) return; if (y.members.length >= CAP) no('Your lobby is full.'); if (y.kicked.has(q.id) && y.leader !== p.id) no('The leader removed that player.');
    this.limit('invite:' + p.id, 30, 600, 'You sent many invitations. Wait a few minutes.'); this.ask(p, q, y);
  },
};
