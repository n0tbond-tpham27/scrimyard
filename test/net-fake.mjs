// In-memory stand-in for the artifact `room` capability, built from its published contract: presence sent whole and coalesced (30/s), emits + presence share 40/s (burst 80),
// emits over budget dropped, 4 KiB per message, topic permissions, latest-wins presence, onPeers at most once per 16 ms. Adds latency, jitter and loss. Virtual clock: nothing waits for real.
export class FakeRoom {
  constructor({ latency = 45, jitter = 25, loss = 0.05, seed = 5, topics = { chat: 'interact' } } = {}) { Object.assign(this, { latency, jitter, loss, topics }); let s = seed; this.rnd = () => (s = s * 16807 % 2147483647) / 2147483647; this.t = 0; this.q = []; this.n = 0; this.peers = new Map(); this.errors = []; }
  now() { return this.t; }
  at(dt, fn) { this.q.push({ t: this.t + dt, n: this.n++, fn }); }
  sleep(ms) { return new Promise(r => this.at(ms, r)); }
  /** move the virtual clock on, running everything due, letting promises settle in between */
  async advance(ms) { const end = this.t + ms; for (;;) { let k = -1; for (let i = 0; i < this.q.length; i++) if (this.q[i].t <= end && (k < 0 || this.q[i].t < this.q[k].t || this.q[i].t === this.q[k].t && this.q[i].n < this.q[k].n)) k = i; if (k < 0) break; const e = this.q.splice(k, 1)[0]; this.t = Math.max(this.t, e.t); e.fn(); await null; await null; await null; } this.t = end; await null; }
  peer(label, { level = 'interact', by = null } = {}) { return new Peer(this, label, level, by); }
}
const LEVEL = { view: 0, interact: 1, admin: 2 }, err = (code, message = code) => Object.assign(new Error(message), { code });
class Peer {
  constructor(net, label, level, by) { Object.assign(this, { net, label, level, by, rooms: new Map(), tokens: 80, refill: 0, stats: { out: 0, msgs: 0, dropped: 0, max: 0, in: 0 }, up: true }); net.peers.set(label, this); this.api = this.make(''); this.lobby = this.api; }
  spend() { const n = this.net; this.tokens = Math.min(80, this.tokens + (n.t - this.refill) * 0.04); this.refill = n.t; if (this.tokens < 1) return false; this.tokens--; return true; }
  size(d) { const n = Buffer.byteLength(JSON.stringify(d)); if (n > 4096) { this.net.errors.push(`${this.label}: ${n} bytes`); throw err('invalid_argument', 'over 4096 bytes'); } return n; }
  count(n) { this.stats.out += n; this.stats.msgs++; this.stats.max = Math.max(this.stats.max, n); }
  others(name) { return [...this.net.peers.values()].filter(p => p !== this && p.up && p.rooms.has(name)); }
  deliver(to, fn, size, reliable) { const n = this.net; if (!reliable && n.rnd() < n.loss) return; n.at(n.latency + n.rnd() * n.jitter * 2 - n.jitter * (n.rnd() < 0.03 ? -3 : 0), () => { if (to.up) { to.stats.in += size; fn(); } }); }
  make(name) {
    const self = this, net = this.net, st = { mine: {}, ver: 0, seen: new Map(), subs: new Set(), topics: new Map(), conn: new Set(), dirty: null, wait: false, left: false, cache: null }; this.rooms.set(name, st);
    const sender = (p) => ({ peer: p.label, by: p.by, isMe: p === self, sameTab: p === self, kind: 'viewer', guest: false });
    const snap = () => st.cache ||= Object.freeze([{ ...sender(self), presence: Object.freeze({ ...st.mine }), updatedAt: net.t }, ...[...st.seen.values()].map(x => x.peer)]);
    const flush = () => { if (st.dirty) return; st.dirty = { joined: [], left: [], updated: [] }; net.at(16, () => { const d = st.dirty; st.dirty = null; if (st.left || !self.up) return; const peers = snap(); for (const f of st.subs) f({ peers, ...d }); }); };
    st.hearPresence = (from, ver, json) => { const o = st.seen.get(from.label), first = !o; if (o && o.ver >= ver || !from.rooms.has(name) || !from.up) return; /* a server would not let a message overtake its sender's goodbye */ st.cache = null; const peer = Object.freeze({ ...sender(from), presence: Object.freeze(JSON.parse(json)), updatedAt: net.t }); st.seen.set(from.label, { ver, peer }); flush(); (first ? st.dirty.joined : st.dirty.updated).push(peer); };
    st.hearLeave = from => { const o = st.seen.get(from.label); if (!o) return; st.seen.delete(from.label); st.cache = null; flush(); st.dirty.left.push(o.peer); };
    const push = () => { if (st.wait || st.left) return; st.wait = true; const go = () => { if (st.left || !self.up) return; if (!self.spend()) return net.at(25, go); st.wait = false; const json = JSON.stringify(st.mine), ver = ++st.ver; self.count(json.length); for (const p of self.others(name)) self.deliver(p, () => p.rooms.get(name)?.hearPresence(self, ver, json), json.length, false); }; net.at(33, go); };
    // arrivals: both sides learn about each other, reliably
    for (const p of this.others(name)) { const o = p.rooms.get(name); this.deliver(p, () => o.hearPresence(self, ++st.ver, JSON.stringify(st.mine)), 60, true); p.deliver(self, () => st.hearPresence(p, o.ver, JSON.stringify(o.mine)), 60, true); }
    const guard = () => { if (st.left) throw err('invalid_argument', 'left'); };
    return { name,
      async presence(patch) { guard(); const m = { ...st.mine }; for (const k in patch) if (patch[k] === null) delete m[k]; else m[k] = JSON.parse(JSON.stringify(patch[k])); self.size(m); st.mine = m; st.cache = null; push(); },
      async emit(topic, data) { guard(); if (!/^[a-z][a-z0-9_.-]{0,47}$/.test(topic)) throw err('invalid_argument'); if (LEVEL[self.level] < LEVEL[net.topics[topic] || 'admin']) throw err('not_permitted'); const n = self.size(data ?? null); if (!self.spend()) { self.stats.dropped++; return; } self.count(n); const json = JSON.stringify(data); const hear = p => { for (const f of p.rooms.get(name)?.topics.get(topic) || []) f({ topic, data: JSON.parse(json), peer: self.label, by: self.by, isMe: p === self, sameTab: p === self, kind: 'viewer', guest: false }); }; hear(self); for (const p of self.others(name)) self.deliver(p, () => hear(p), n, false); },
      on(topic, f) { if (!st.topics.has(topic)) st.topics.set(topic, new Set()); st.topics.get(topic).add(f); return () => st.topics.get(topic).delete(f); },
      peers: () => snap(), onPeers(f) { st.subs.add(f); net.at(1, () => { if (st.subs.has(f)) { const peers = snap(); f({ peers, joined: peers, left: [], updated: [] }); } }); return () => st.subs.delete(f); },
      connected: () => self.up, onConnection(f) { st.conn.add(f); net.at(1, () => f(self.up)); return () => st.conn.delete(f); },
      async leave() { if (st.left) return; st.left = true; for (const p of self.others(name)) self.deliver(p, () => p.rooms.get(name)?.hearLeave(self), 20, true); self.rooms.delete(name); },
      ...(name ? {} : { async join(n) { if (!/^[a-z0-9][a-z0-9_.-]{0,47}$/.test(n)) throw err('invalid_argument'); if (self.denyJoin) throw err('not_permitted'); await net.sleep(net.latency * 2); return self.rooms.get(n)?.api || (self.make(n)); } }) };
  }
  /** the browser tab is closed or its connection dies */
  kill() { for (const [name, st] of this.rooms) for (const p of this.others(name)) this.deliver(p, () => p.rooms.get(name)?.hearLeave(this), 20, true); this.up = false; }
}
