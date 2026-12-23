// One direction of a simulated network. Everything is drawn from a seed. Delays are half of the round trip people know as "ping".
//  ping, jitter ms (spread of single packets), loss share, burst {start, stay}: chance per packet that a bad stretch begins / goes on (all lost in it),
//  stall {every, len} s: now and then nothing comes for a while and then everything at once (a phone's Wi-Fi saving power or changing channel),
//  ordered: like a WebSocket, nothing is lost or overtaken, a lost packet holds up all later ones until it was sent again (one round trip and three more packets, as TCP does it).
export const NETS = {
  lan: { name: 'lan', ping: 6, jitter: 1, loss: 0 },
  p20: { name: 'p20', ping: 20, jitter: 4, loss: 0.01 }, p60: { name: 'p60', ping: 60, jitter: 10, loss: 0.01 }, p120: { name: 'p120', ping: 120, jitter: 18, loss: 0.02 }, p200: { name: 'p200', ping: 200, jitter: 30, loss: 0.03 },
  loss10: { name: 'loss10', ping: 60, jitter: 10, loss: 0.10 }, burst: { name: 'burst', ping: 60, jitter: 10, loss: 0.01, burst: { start: 0.012, stay: 0.72 } }, reorder: { name: 'reorder', ping: 60, jitter: 60, loss: 0.02 },
  wifi: { name: 'wifi', ping: 40, jitter: 14, loss: 0.02, burst: { start: 0.004, stay: 0.6 }, stall: { every: 2.5, len: 0.14 } },
  wifiws: { name: 'wifiws', ping: 40, jitter: 14, loss: 0.02, stall: { every: 2.5, len: 0.14 }, ordered: true }, tcp60: { name: 'tcp60', ping: 60, jitter: 10, loss: 0.02, ordered: true },
};
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export class Link {
  constructor(net, seed = 1) { this.n = net; this.r = rng(seed); this.q = []; this.now = 0; this.bad = false; this.last = 0; this.k = 0; this.stallAt = net.stall ? this.r() * 2 * net.stall.every : Infinity; this.sent = this.lost = 0; }
  send(x) {
    const { n, r, now } = this; this.sent++; const J = (r() + r() + r()) / 3 * 2 * n.jitter; let at = now + (n.ping / 2 + J * 0.5 + (r() < 0.03 ? n.jitter * 2 : 0)) / 1000; // most packets close together, a tail to the late side
    this.bad = n.burst ? this.bad ? r() < n.burst.stay : r() < n.burst.start : false; let gone = this.bad || r() < n.loss;
    if (at > this.stallAt) { if (at < this.stallAt + this.stallLen) at = this.stallAt + this.stallLen + r() * 0.004; else this.stallAt = now + n.stall.every * (0.4 + 1.2 * r()); } if (n.stall) this.stallLen = n.stall.len * (0.5 + r());
    if (n.ordered) { if (gone) at += n.ping / 1000 + 0.07; gone &&= r() < n.loss; if (gone) at += Math.max(0.2, n.ping / 1000 * 2); at = Math.max(at, this.last + 1e-4); this.last = at; } else if (gone) { this.lost++; return; }
    this.q.push({ at, k: this.k++, x });
  }
  run(now) { this.now = now; for (;;) { let b = null; for (const e of this.q) if (e.at <= now && (!b || e.at < b.at || e.at === b.at && e.k < b.k)) b = e; if (!b) return; this.q.splice(this.q.indexOf(b), 1); this.to?.(b.x); } }
}
