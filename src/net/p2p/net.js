// The room as a star: the host's browser in the middle, one Link to every guest. Both ends look like the `room` that net/session.js expects: presence(patch), onPeers, emit, on, onConnection, leave.
// The host gives everybody their label, checks everything that comes in, and passes on what the others need (who is there, quick phrases). Guests never talk to each other.
import { Signal } from './signal.js';
import { Link, Bucket, packFast } from './link.js';
import { roomKeys, bytes, hex, toText, fromText } from './code.js';
import { PHRASES } from '../shared.js';
import { PROTO, cleanText } from '../codec.js';

export const WIRE = 1, HOLD = 30, MAX_GUESTS = 5; // s a seat is kept for somebody who dropped out; people beside the host
const HOST = 'host', SILENT = { guest: 3500, host: 8000 }, TRY = 11000, FIND = 13000, GIVE_UP = 45000, HI = 6000, WAITING = 4;
export const TEXT = {
  'no-meeting': 'None of the meeting points answered. This network may block them, or you are offline. Try another network, or connect without a meeting point.',
  'no-room': 'No open room answered to this code. Check the code, and ask whether the host still has the page open.',
  blocked: 'The room is there, but these two networks do not let your browsers talk to each other directly. That is common on school Wi-Fi and mobile data. Put both devices on the same Wi-Fi or one phone’s hotspot, or play over the LAN server.',
  version: 'You and the host have different versions of the game. Both reload the page, then try again.', full: 'This room is full.', shut: 'The host has closed this room for new people.', kicked: 'The host removed you from this room.', flood: 'This page sent too much and was disconnected.',
  elsewhere: 'You opened this room in another tab.', 'host-left': 'The host closed the room.', lost: 'The connection to the host was lost and did not come back.', paste: 'That code is not complete. Copy all of it and paste it again.', 'no-webrtc': 'This browser cannot connect to others directly (WebRTC is missing or switched off).',
};
export const sorry = code => Object.assign(new Error(TEXT[code] || TEXT.lost), { code });
const isId = s => typeof s === 'string' && /^(host|g[0-9a-f]{12})$/.test(s), int = (v, a, b, d) => Number.isInteger(v) && v >= a && v <= b ? v : d, word = v => typeof v === 'string' && /^[\w.-]{1,40}$/.test(v) && !/^(__|constructor$|prototype$)/.test(v) ? v : '';
/** What a player says about himself, built anew from checked pieces. */
export const cleanMe = p => p && typeof p === 'object' && !Array.isArray(p) ? { v: PROTO, n: cleanText(p.n, 16), r: word(p.r), vr: word(p.vr), a: word(p.a), w: int(p.w, -1, 3, null), wn: int(p.wn, 0, 1e6, 0), rd: int(p.rd, 0, 1e6, 0), ld: int(p.ld, 0, 1e6, 0) } : null;
const idOf = async tok => 'g' + hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('scrimyard ' + tok)))).slice(0, 12);
// ---- codes that travel by hand: kind, 4 bytes that pair question and answer, the description, 2 bytes to notice a cut copy
const sum = b => { let a = 1, c = 0; for (const x of b) { a = (a + x) % 251; c = (c + a) % 251; } return [a, c]; };
export const byHand = (kind, tag, d) => { const b = [kind, ...tag, ...d]; return toText(Uint8Array.from([...b, ...sum(b)])); };
export function readByHand(text, kind) { const m = /[#&]friend=([\w-]+)/.exec(String(text)); const b = fromText(m ? m[1] : String(text).replace(/\s+/g, ''), 1200); if (!b || b.length < 60 || b[0] !== kind) return null; const n = b.length - 2, s = sum(b.subarray(0, n)); return s[0] === b[n] && s[1] === b[n + 1] ? { tag: hex(b.subarray(1, 5)), d: b.subarray(5, n) } : null; }

class Net {
  constructor(env) { Object.assign(this, { env, list: env.services, people: new Map(), mine: {}, subs: new Set(), chat: new Set(), conn: new Set(), up: false, closed: false, breaks: [], heard: { over() {}, back() {}, note() {}, state() {} } }); this.ice = env.services.stun.map(s => s.url); }
  person(id, presence = {}) { const p = { peer: id, sameTab: id === this.me, isMe: id === this.me, kind: 'viewer', guest: false, presence, on: true }; this.people.set(id, p); return p; }
  tell(kind, p) { if (this.closed) return; const c = { peers: [...this.people.values()], joined: [], left: [], updated: [] }; if (kind) c[kind].push(p); for (const f of [...this.subs]) f(c); }
  peers() { return [...this.people.values()]; }
  onPeers(f) { this.subs.add(f); queueMicrotask(() => this.subs.has(f) && f({ peers: this.peers(), joined: this.peers(), left: [], updated: [] })); return () => this.subs.delete(f); }
  on(topic, f) { this.chat.add(f); return () => this.chat.delete(f); }
  onConnection(f) { this.conn.add(f); return () => this.conn.delete(f); }
  connected() { return this.up; } setUp(v) { if (this.up === v) return; this.up = v; for (const f of [...this.conn]) f(v); }
  hearChat(id, d) { if (Number.isInteger(d.q) && PHRASES[d.q]) for (const f of [...this.chat]) f({ topic: 'chat', data: { q: d.q }, peer: id, sameTab: false, kind: 'viewer' }); }
  /** session.js puts everything into presence. Sticks and pictures of the match take the fast channel, the rest the sure one; its heartbeat `b` is not needed here. */
  async presence(patch) {
    if (this.closed) return; const sure = {}; let some = false; for (const k in patch) { if (k === 'b') continue; if (patch[k] === null) delete this.mine[k]; else this.mine[k] = patch[k]; if (k === 'p' || k === 'h') { sure[k] = patch[k]; some = true; } }
    const me = this.people.get(this.me); if (me) me.presence = { ...this.mine }; if (typeof patch.s === 'string' || typeof patch.i === 'string') this.sendFast(patch); if (some) this.sendSure(sure); if (some) this.tell('updated', me);
  }
  /** Was this page itself held up? Then silence says nothing about the line: what arrived is still waiting to be read. */
  slept() { const t = performance.now(), late = t - (this.lookAt ?? t) > 1500; this.lookAt = t; return late; }
  signal(o) { return new Signal({ list: this.list.meet, WebSocket: this.env.WebSocket, ...o }); }
  link(o) { return new Link({ ice: this.ice, RTC: this.env.RTC, ...o }); }
}

export class HostNet extends Net {
  /** kept: what an earlier load of this page left behind ({guests: labels}), so that its guests can come back after a reload */
  constructor(env, code, kept = null) { super(env); Object.assign(this, { code, me: HOST, up: true, guests: new Map(), banned: new Set(), muted: new Set(), door: true, waiting: new Set(), asked: new Map(), invites: new Map(), known: new Set(kept?.guests || []) }); this.person(HOST); this.clock = setInterval(() => this.look(), 500); }
  async open() { const k = await roomKeys(this.code); if (this.closed) return; this.sig = this.signal({ ...k, on: m => this.request(m), change: s => this.heard.state(s) }); }
  wake() { this.sig?.wake(); }
  // ---- somebody knocks
  async request(m) {
    if (m.t !== 'o' || !/^[0-9a-f]{32}$/.test(m.from) || !/^[0-9a-f]{8}$/.test(m.a)) return; const say = o => this.sig?.send(m.from, { a: m.a, ...o }); if (m.v !== WIRE + '.' + PROTO) return say({ t: 'no', why: 'version' });
    const old = this.asked.get(m.a); if (old) return old !== 'busy' && say(old); if (this.waiting.size >= WAITING) return; this.asked.set(m.a, 'busy'); if (this.asked.size > 60) this.asked.delete(this.asked.keys().next().value);
    const d = fromText(m.d, 1200), L = this.accept(TRY); try { if (!d) throw 0; const a = { t: 'a', d: toText(await L.answer(d)) }; this.asked.set(m.a, a); say(a); } catch { L.close('bad'); }
  }
  /** a Link that has not said who it is yet */
  accept(ms) {
    let done = false, late = setTimeout(() => { if (!done) { const net = L.state === 'new'; L.close('blocked'); if (net) this.heard.note('Somebody tried to join, but your two networks do not connect directly. Try the same Wi-Fi or a phone’s hotspot.'); } }, ms);
    const L = this.link({ most: { json: 2000, fast: 80 }, on: { open: () => { clearTimeout(late); late = setTimeout(() => !done && L.close('silent'), HI); }, json: d => { if (L.guest) return this.fromGuest(L, d); if (done || d.k !== 'hi') return; done = true; clearTimeout(late); this.waiting.delete(L); this.meet(L, d); }, fast: d => L.guest && this.sticks(L, d), ping: () => L.guest && this.count(L, L.quick), bad: () => this.count(L, L.slow), closed: () => { clearTimeout(late); this.waiting.delete(L); this.gone(L); } } });
    L.slow = new Bucket(10, 40); L.quick = new Bucket(130, 160); this.waiting.add(L); return L;
  }
  async meet(L, d) {
    if (d.v !== WIRE + '.' + PROTO) return L.bye({ k: 'x', why: 'version' }); if (typeof d.tok !== 'string' || !/^[0-9a-f]{32}$/.test(d.tok)) return L.close('bad'); const id = await idOf(d.tok), was = this.guests.get(id); if (this.closed || L.state !== 'open') return;
    if (this.banned.has(id)) return L.bye({ k: 'x', why: 'kicked' }); if (!was && !this.known.has(id)) { if (!this.door) return L.bye({ k: 'x', why: 'shut' }); if (this.guests.size >= MAX_GUESTS) return L.bye({ k: 'x', why: 'full' }); }
    if (was?.link) { const o = was.link; o.guest = null; o.bye({ k: 'x', why: 'elsewhere' }); } const p = was ? this.people.get(id) : this.person(id); this.known.add(id); L.guest = id; const G = { link: L, lostAt: null }; this.guests.set(id, G); p.on = true; p.presence = { ...p.presence, i: undefined };
    L.send({ k: 'w', you: id }); for (const q of this.people.values()) if (q !== p) L.send({ k: 's', f: q.peer, on: q.on, d: q.peer === HOST ? { p: this.mine.p, h: this.mine.h } : { p: q.presence.p } }); if (typeof this.mine.s === 'string') this.fastTo(L, this.mine);
    this.others(id, { k: 's', f: id, on: true, d: { p: p.presence.p } }); this.tell(was ? 'updated' : 'joined', p); if (was || d.again) this.heard.back(id, !!d.fresh);
  }
  // ---- what guests send. Everything is counted; who floods is thrown out.
  count(L, bucket) { if (bucket.take()) return true; if (L.guest && bucket.over > (bucket === L.slow ? 200 : 6000)) { const id = L.guest; L.bye({ k: 'x', why: 'flood' }); this.drop(id); } return false; }
  fromGuest(L, d) {
    if (!this.count(L, L.slow)) return; const p = this.people.get(L.guest); if (!p) return;
    if (d.k === 's') { const me = cleanMe(d.d?.p); if (!me) return; p.presence = { ...p.presence, p: me }; this.others(L.guest, { k: 's', f: L.guest, on: true, d: { p: me } }); this.tell('updated', p); }
    else if (d.k === 'c' && !this.muted.has(L.guest) && Number.isInteger(d.q) && PHRASES[d.q]) { this.others(L.guest, { k: 'c', f: L.guest, q: d.q }); this.hearChat(L.guest, d); }
    else if (d.k === 'out') this.drop(L.guest);
  }
  sticks(L, d) { if (!('i' in d) || !this.count(L, L.quick)) return; const p = this.people.get(L.guest); if (!p) return; p.presence = { ...p.presence, i: d.i, im: d.im }; this.tell('updated', p); }
  // ---- out to the guests
  others(but, d) { for (const [id, G] of this.guests) if (id !== but) G.link?.send(d); }
  sendSure(d) { this.others(null, { k: 's', f: HOST, on: true, d }); }
  fastTo(L, d) { const b = packFast(d); if (b) L.sendFast(b); else L.send({ k: 'f', m: d.m, s: d.s, e: d.e }); }
  sendFast(d) { const b = packFast(d), end = d.e?.some?.(e => e[2] === 'matchEnd'); if (this.endM !== d.m) { this.endM = d.m; this.ends = 0; } for (const G of this.guests.values()) if (G.link) { if (b) G.link.sendFast(b); if (!b || end && this.ends < 3) G.link.send({ k: 'f', m: d.m, s: d.s, e: d.e }); } if (end) this.ends++; }
  async emit(topic, d) { if (Number.isInteger(d?.q)) this.others(null, { k: 'c', f: HOST, q: d.q }); }
  // ---- who is still there
  gone(L) { const id = L.guest, G = id && this.guests.get(id); if (!G || G.link !== L) return; G.link = null; G.lostAt = performance.now(); const p = this.people.get(id); p.on = false; p.presence = { ...p.presence, i: undefined }; this.others(id, { k: 'on', f: id, on: false }); this.tell('updated', p); }
  look() { const t = performance.now(), late = this.slept(); for (const [id, G] of this.guests) if (G.link) { if (late) G.link.heard = t; if (G.link.dead(SILENT.host)) G.link.close('lost'); } else if (t - G.lostAt > HOLD * 1000) this.drop(id); }
  drop(id) { const G = this.guests.get(id), p = this.people.get(id); if (!G) return; this.guests.delete(id); this.people.delete(id); if (G.link) { G.link.guest = null; const L = G.link; setTimeout(() => L.close(), 400); } this.others(id, { k: 'l', f: id }); this.tell('left', p); }
  kick(id) { this.banned.add(id); this.door = false; this.guests.get(id)?.link?.send({ k: 'x', why: 'kicked' }); this.drop(id); }
  // ---- without a meeting point: one code to the guest, one back
  async invite() { const tag = bytes(4), L = this.accept(20 * 60000); L.patient = true; for (const [t, o] of this.invites) if (o.state === 'new' && this.invites.size > 2) { o.close(); this.invites.delete(t); break; } this.invites.set(hex(tag), L); return byHand(1, tag, await L.offer()); }
  /** the code that came back */
  async welcome(text) { const a = readByHand(text, 2), L = a && this.invites.get(a.tag); if (!a) throw sorry('paste'); if (!L || L.state === 'closed') throw new Error('That answer belongs to an older invitation. Send a new one.'); this.invites.delete(a.tag); try { await L.accept(a.d); } catch { throw sorry('paste'); } }
  async leave() { if (this.closed) return; this.others(null, { k: 'x', why: 'host-left' }); this.shut(300); }
  /** the page goes away: perhaps only a reload, so the guests wait a moment */
  pause() { this.others(null, { k: 'away' }); }
  shut(ms = 0) { this.closed = true; clearInterval(this.clock); this.sig?.close(); setTimeout(() => { for (const L of [...this.waiting, ...[...this.guests.values()].map(G => G.link)]) L?.close(); }, ms); }
}

export class GuestNet extends Net {
  /** tok: 32 hex signs that only this tab knows; the host makes our label from it, so that we get our seat back */
  constructor(env, code, tok, { again = false } = {}) { super(env); Object.assign(this, { code, tok, me: null, again, fresh: true, step: 'keys', L: null, sig: null }); }
  set(step) { this.step = step; this.heard.state(step); }
  /** Finds the room and connects. Rejects with a sentence and a `code`. */
  async connect(max = FIND) {
    if (!(this.env.RTC || globalThis.RTCPeerConnection)) throw sorry('no-webrtc'); const inbox = hex(bytes(16)), keys = await roomKeys(this.code); if (this.closed) throw sorry('lost'); let hear = () => {}; this.set('meeting');
    const sig = this.sig = this.signal({ inbox, pass: hex(bytes(16)), key: keys.key, on: m => hear(m) }), end = performance.now() + max; let blocked = false;
    try {
      while (!this.closed && (performance.now() < end || blocked)) { // a line that was refused gets a second try, whatever the time
        const a = hex(bytes(4)); let bad = null; const L = this.newLink(), out = new Promise((ok, no) => { L.settle = ok; L.fail = no; }); out.catch(() => {}); const d = toText(await L.offer()); if (this.closed) break; let answered = false;
        hear = m => { if (m.a !== a || answered) return; if (m.t === 'no') { bad = sorry(['version', 'full', 'shut', 'kicked'].includes(m.why) ? m.why : 'no-room'); L.fail(bad); } else if (m.t === 'a') { answered = true; this.set('connecting'); const b = fromText(m.d, 1200); (b ? L.accept(b) : Promise.reject()).catch(() => L.fail(sorry('blocked'))); } };
        const ask = () => { if (!answered) sig.send(keys.inbox, { t: 'o', a, from: inbox, d, v: WIRE + '.' + PROTO }); }; ask(); if (this.step !== 'connecting') this.set('asking'); const more = setInterval(ask, 2500); let t0 = performance.now();
        const watch = setInterval(() => { if (answered && t0 > 0) t0 = -performance.now(); if (t0 < 0 && performance.now() + t0 > TRY || !answered && performance.now() > end) L.fail(answered ? sorry('blocked') : sorry(sig.up ? 'no-room' : 'no-meeting')); }, 200);
        try { await out; return; } catch (e) { L.close(); if (bad || ['no-room', 'no-meeting'].includes(e.code) || TEXT[e.code] && e.code !== 'blocked' && e.code !== 'lost') throw e; if (blocked) throw e; blocked = e.code === 'blocked'; } finally { clearInterval(more); clearInterval(watch); hear = () => {}; }
      }
      throw sorry(blocked ? 'blocked' : sig.up ? 'no-room' : 'no-meeting');
    } finally { sig.close(); if (this.sig === sig) this.sig = null; } // connected or not: the meeting points are not needed any more
  }
  newLink() {
    const L = this.link({ on: { open: () => { L.send({ k: 'hi', v: WIRE + '.' + PROTO, tok: this.tok, fresh: this.fresh, again: this.again }); setTimeout(() => L.guest || L.fail?.(sorry('lost')), HI); }, json: d => this.fromHost(L, d), fast: d => L === this.L && this.picture(d), closed: why => { if (!L.guest) return L.fail?.(sorry(why === 'blocked' ? 'blocked' : 'lost')); if (L === this.L) this.lost(); } } }); return L;
  }
  fromHost(L, d) {
    if (d.k === 'x') { const why = Object.hasOwn(TEXT, d.why) ? d.why : 'lost'; if (!L.guest) return L.fail?.(sorry(why)); if (L === this.L) this.over(why); return; }
    if (d.k === 'w' && !L.guest && isId(d.you) && d.you !== HOST) { L.guest = d.you; const first = !this.me; this.me = d.you; this.L = L; this.people.clear(); this.person(d.you, { ...this.mine }); this.clock ||= setInterval(() => { if (this.slept() && this.L) this.L.heard = performance.now(); if (this.L?.dead(SILENT.guest)) this.L.close('lost'); }, 500); if (this.mine.p) L.send({ k: 's', d: { p: this.mine.p } }); this.fresh = false; this.again = true; this.set('in'); this.setUp(true); L.settle?.(first); return; }
    if (L !== this.L) return; const f = d.f; if (d.k === 'away') { this.awayAt = performance.now(); return this.heard.away?.(); } if (!isId(f) || f === this.me) return;
    if (d.k === 's' && d.d && typeof d.d === 'object') { let p = this.people.get(f); const isNew = !p; if (isNew) { if (this.people.size > MAX_GUESTS) return; p = this.person(f); } p.on = d.on !== false; const n = { ...p.presence }, me = cleanMe(d.d.p); if (me) n.p = me; if (f === HOST && 'h' in d.d) { if (d.d.h && typeof d.d.h === 'object') n.h = d.d.h; else delete n.h; } p.presence = n; this.tell(isNew ? 'joined' : 'updated', p); }
    else if (d.k === 'f' && f === undefined) this.picture(d); else if (d.k === 'on') { const p = this.people.get(f); if (p) { p.on = d.on === true; this.tell('updated', p); } } else if (d.k === 'l') { const p = this.people.get(f); if (p && f !== HOST) { this.people.delete(f); this.tell('left', p); } } else if (d.k === 'c') this.hearChat(f, d);
  }
  picture(d) { if (typeof d.s !== 'string' || !Number.isInteger(d.m) || !Array.isArray(d.e)) return; const p = this.people.get(HOST); if (!p) return; p.presence = { ...p.presence, m: d.m, s: d.s, e: d.e }; this.tell('updated', p); }
  sendSure(d) { if ('p' in d) this.L?.send({ k: 's', d: { p: d.p } }); }
  sendFast(d) { const b = packFast(d); if (b) this.L?.sendFast(b); }
  async emit(topic, d) { if (Number.isInteger(d?.q)) this.L?.send({ k: 'c', q: d.q }); }
  /** The line broke: keep trying for a while, with a new connection each time. Without a code (connected by hand) there is no way back. */
  async lost() { if (this.closed || this.trying) return; const from = performance.now(); this.setUp(false); if (!this.code) return this.over('lost'); this.trying = true; const t = performance.now(); let last = null; while (!this.closed && performance.now() - t < GIVE_UP) { try { await this.connect(20000); this.trying = false; this.breaks.push([Math.round(from), Math.round(performance.now() - from)]); return; } catch (e) { last = e.code; if (['kicked', 'version', 'full', 'shut'].includes(e.code)) break; await new Promise(r => setTimeout(r, 700)); } } this.trying = false; if (!this.closed) this.over(['kicked', 'version', 'full', 'shut'].includes(last) ? last : 'lost'); }
  /** the page was asleep (locked phone): look at once instead of waiting for the clock */
  wake() { if (this.closed) return; this.sig?.wake(); const L = this.L; if (L && L.state === 'open') { const h = L.heard; L.ping(); setTimeout(() => { if (L.heard === h && L.state === 'open') L.close('lost'); }, 2500); } }
  /** Without a meeting point: takes the host's code, gives the one to send back, and connects when the host has entered it. */
  async answerTo(text) { const o = readByHand(text, 1); if (!o) throw sorry('paste'); const L = this.newLink(); L.patient = true; const done = new Promise((ok, no) => { L.settle = ok; L.fail = no; }); done.catch(() => {}); this.hand = L; const code = byHand(2, o.tag.match(/../g).map(x => parseInt(x, 16)), await L.answer(o.d)); return { code, done }; }
  over(why) { if (this.closed) return; this.shut(); this.heard.over(TEXT[why], why); }
  async leave() { if (this.closed) return; this.L?.send({ k: 'out' }); this.shut(300); }
  shut(ms = 0) { this.closed = true; this.setUp(false); clearInterval(this.clock); this.sig?.close(); const L = this.L || this.hand; setTimeout(() => L?.close(), ms); }
}
