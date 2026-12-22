// Queues and pairing. Pure logic with a clock passed in, so 200 players can be simulated in a test.
import { team } from './rating.js';
export const QUEUES = {
  ranked1: { size: 1, ranked: true, label: 'Ranked 1v1' }, ranked2: { size: 2, ranked: true, label: 'Ranked 2v2' },
  casual1: { size: 1, ranked: false, label: 'Quick play 1v1', botsAfter: 20 }, casual2: { size: 2, ranked: false, label: 'Quick play 2v2', botsAfter: 20 },
};
export const WINDOW = { base: 90, perSecond: 6, max: 600, casualPerSecond: 40 }, PREMADE = 40; // PREMADE: two friends play better together than two strangers, estimate
const DODGE = [60, 300, 900, 1800], FORGET = 24 * 3600;      // s of pause after leaving or not accepting, growing; forgotten after a day without

const say = t => Object.assign(new Error(t), { say: true }); // a sentence for the player
export class Matchmaker {
  constructor() { this.tickets = new Map(); this.q = Object.fromEntries(Object.keys(QUEUES).map(k => [k, []])); this.n = 0; this.pen = new Map(); }
  /** players: [{id, rating:{r,rd}}]; returns a ticket or throws a sentence for the player */
  join(queue, players, now, since = now) {
    const Q = QUEUES[queue]; if (!Q) throw say('Unknown queue.'); if (players.length > Q.size) throw say('This queue is for one driver.');
    for (const p of players) { if (this.tickets.has(p.id)) throw say('Already looking for a match.'); const wait = Q.ranked ? this.blocked(p.id, now) : 0; if (wait) throw say(`Ranked opens again in ${wait > 90 ? Math.ceil(wait / 60) + ' minutes' : Math.ceil(wait) + ' seconds'} after a match you left or did not accept.`); }
    const R = team(players.map(p => p.rating)), t = { id: ++this.n, queue, players, r: R.r + (players.length > 1 ? PREMADE : 0), rd: R.rd, since }; for (const p of players) this.tickets.set(p.id, t); this.q[queue].push(t); return t;
  }
  leave(playerId) { const t = this.tickets.get(playerId); if (!t) return null; this.drop(t); return t; }
  drop(t) { const l = this.q[t.queue], i = l.indexOf(t); if (i >= 0) l.splice(i, 1); for (const p of t.players) if (this.tickets.get(p.id) === t) this.tickets.delete(p.id); }
  window(t, now) { const w = Math.max(0, now - t.since); return QUEUES[t.queue].ranked ? Math.min(WINDOW.max, WINDOW.base + 0.25 * Math.min(t.rd, 200) + w * WINDOW.perSecond) : Math.min(2000, 200 + w * WINDOW.casualPerSecond); }
  penalise(id, now) { const p = this.pen.get(id), n = p && now - p.at < FORGET ? p.n + 1 : 1; this.pen.set(id, { n, at: now, until: now + DODGE[Math.min(n, DODGE.length) - 1] }); return this.pen.get(id).until - now; }
  blocked(id, now) { const p = this.pen.get(id); return p && p.until > now ? p.until - now : 0; }
  /** [{queue, red:[tickets], blue:[tickets], gap, bots}] for everything that can start now */
  tick(now) {
    const out = [];
    for (const [name, Q] of Object.entries(QUEUES)) {
      const list = this.q[name]; for (const head of [...list].sort((a, b) => a.since - b.since)) { // whoever waited longest chooses first
        if (!list.includes(head)) continue; const m = Q.size === 1 ? this.duel(head, list, now) : this.teams(head, list, now);
        if (m) { for (const t of [...m.red, ...m.blue]) this.drop(t); out.push({ queue: name, ...m, bots: 0 }); continue; }
        if (Q.botsAfter && now - head.since > Q.botsAfter) { const mates = this.near(head, list, now).slice(0, 8), red = [head], blue = []; let r = head.players.length, b = 0; for (const t of mates) { const n = t.players.length; if (b + n <= Q.size && b < r) { blue.push(t); b += n; } else if (r + n <= Q.size) { red.push(t); r += n; } else if (b + n <= Q.size) { blue.push(t); b += n; } } for (const t of [...red, ...blue]) this.drop(t); out.push({ queue: name, red, blue, gap: 0, bots: Q.size * 2 - r - b }); }
      }
    }
    return out;
  }
  /** others both sides would accept, closest first */
  near(t, list, now) { return list.filter(o => o !== t && Math.abs(o.r - t.r) <= Math.min(this.window(t, now), this.window(o, now) + WINDOW.base)).sort((a, b) => Math.abs(a.r - t.r) - Math.abs(b.r - t.r)); }
  duel(t, list, now) { const o = this.near(t, list, now)[0]; return o ? { red: [t], blue: [o], gap: Math.abs(o.r - t.r) } : null; }
  teams(t, list, now) {
    const near = this.near(t, list, now).slice(0, 14), W = this.window(t, now); let best = null; const avg = s => s.reduce((a, x) => a + x.r * x.players.length, 0) / 2, take = (red, blue) => { const gap = Math.abs(avg(red) - avg(blue)); if (gap <= W && (!best || gap < best.gap)) best = { red, blue, gap }; };
    const solos = near.filter(x => x.players.length === 1), duos = near.filter(x => x.players.length === 2);
    if (t.players.length === 2) { for (const d of duos) take([t], [d]); for (let i = 0; i < solos.length; i++) for (let j = i + 1; j < solos.length; j++) take([t], [solos[i], solos[j]]); }
    else { for (let i = 0; i < solos.length; i++) { for (const d of duos) take([t, solos[i]], [d]); for (let j = 0; j < solos.length; j++) for (let k = j + 1; k < solos.length; k++) if (j !== i && k !== i) take([t, solos[i]], [solos[j], solos[k]]); } }
    return best;
  }
  waiting() { return Object.fromEntries(Object.entries(this.q).map(([k, l]) => [k, l.reduce((s, t) => s + t.players.length, 0)])); }
}
