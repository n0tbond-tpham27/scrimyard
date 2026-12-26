// Queues and pairing. Pure logic with a clock passed in, so 200 players can be simulated in a test.
import { team } from './rating.js';
export const QUEUES = {
  ranked1: { size: 1, ranked: true, label: 'Ranked 1v1' }, ranked2: { size: 2, ranked: true, label: 'Ranked 2v2' },
  casual1: { size: 1, ranked: false, label: 'Quick play 1v1', botsAfter: 20 }, casual2: { size: 2, ranked: false, label: 'Quick play 2v2', botsAfter: 20 },
};
export const WINDOW = { base: 90, perSecond: 6, all: 120, casualPerSecond: 40 }, PREMADE = 40; // PREMADE: two friends play better together than two strangers, estimate. all: after so many seconds in ranked everybody is near enough; points.js (fairWeight) keeps such a match fair
const DODGE = [60, 300, 900, 1800], FORGET = 24 * 3600;      // s of pause after leaving or not accepting, growing; forgotten after a day without
const RECENT = 1800, SEEN = 40;                               // s for which a wait that somebody had says something about the next one; how many are remembered

const say = t => Object.assign(new Error(t), { say: true }); // a sentence for the player
export class Matchmaker {
  /** avoid(a, b): these two must not be partners (one has blocked the other). They can still meet as opponents, otherwise blocking would be a way to dodge strong drivers. */
  constructor({ avoid = () => false } = {}) { this.avoid = avoid; this.tickets = new Map(); this.q = Object.fromEntries(Object.keys(QUEUES).map(k => [k, []])); this.n = 0; this.pen = new Map(); this.waits = Object.fromEntries(Object.keys(QUEUES).map(k => [k, []])); }
  /** players: [{id, rating:{r,rd}}]; returns a ticket or throws a sentence for the player */
  join(queue, players, now, since = now) { return this.joinAll([{ queue, players }], now, since)[0]; }
  /** Search in several queues at the same time: the first match counts, the other searches end with it. wants: [{queue, players}], the same people everywhere. */
  joinAll(wants, now, since = now) {
    if (!wants.length) throw say('Unknown queue.'); for (const { queue, players } of wants) { const Q = Object.hasOwn(QUEUES, queue) && QUEUES[queue]; if (!Q) throw say('Unknown queue.'); if (players.length > Q.size) throw say('This queue is for one driver.');
      for (const p of players) { if (this.tickets.has(p.id)) throw say('Already looking for a match.'); const wait = Q.ranked ? this.blocked(p.id, now) : 0; if (wait) throw say(`Ranked opens again in ${wait > 90 ? Math.ceil(wait / 60) + ' minutes' : Math.ceil(wait) + ' seconds'} after a match you left or did not accept.`); } }
    const all = wants.map(({ queue, players }) => { const R = team(players.map(p => p.rating)); return { id: ++this.n, queue, players, r: R.r + (players.length > 1 ? PREMADE : 0), rd: R.rd, since }; }); for (const t of all) { t.all = all; this.q[t.queue].push(t); } for (const p of all[0].players) this.tickets.set(p.id, all[0]); return all;
  }
  leave(playerId) { const t = this.tickets.get(playerId); if (!t) return null; this.drop(t); return t; }
  drop(t) { for (const x of t.all) { const l = this.q[x.queue], i = l.indexOf(x); if (i >= 0) l.splice(i, 1); for (const p of x.players) if (this.tickets.get(p.id)?.all === t.all) this.tickets.delete(p.id); } }
  window(t, now) { const w = Math.max(0, now - t.since); return QUEUES[t.queue].ranked ? w >= WINDOW.all ? 9999 : WINDOW.base + 0.25 * Math.min(t.rd, 200) + w * WINDOW.perSecond : Math.min(2000, 200 + w * WINDOW.casualPerSecond); }
  penalise(id, now) { const p = this.pen.get(id), n = p && now - p.at < FORGET ? p.n + 1 : 1; this.pen.set(id, { n, at: now, until: now + DODGE[Math.min(n, DODGE.length) - 1] }); return this.pen.get(id).until - now; }
  blocked(id, now) { const p = this.pen.get(id); return p && p.until > now ? p.until - now : 0; }
  /** [{queue, red:[tickets], blue:[tickets], gap, bots}] for everything that can start now, `most` matches at most: the others keep their place */
  tick(now, most = Infinity) {
    const out = [], take = (name, m, bots) => { for (const t of [...m.red, ...m.blue]) { this.drop(t); const w = this.waits[name]; w.push([now, now - t.since]); if (w.length > SEEN) w.shift(); } out.push({ queue: name, gap: 0, ...m, bots }); };
    for (const head of Object.values(this.q).flat().sort((a, b) => a.since - b.since)) { // whoever waited longest chooses first, whatever they search for
      const name = head.queue, Q = QUEUES[name], list = this.q[name]; if (out.length >= most) return out; if (!list.includes(head)) continue; const m = Q.size === 1 ? this.duel(head, list, now) : this.teams(head, list, now);
      if (m) { take(name, m, 0); continue; }
      if (Q.botsAfter && now - head.since > Q.botsAfter) { const mates = this.near(head, list, now).slice(0, 8), red = [head], blue = []; let r = head.players.length, b = 0; for (const t of mates) { const n = t.players.length; const fits = b + n <= Q.size && this.friendly([...blue, t]); if (fits && b < r) { blue.push(t); b += n; } else if (r + n <= Q.size && this.friendly([...red, t])) { red.push(t); r += n; } else if (fits) { blue.push(t); b += n; } } take(name, { red, blue }, Q.size * 2 - r - b); }
    }
    return out;
  }
  friendly(side) { return side.every((t, i) => side.every((u, j) => j <= i || t.players.every(a => u.players.every(b => !this.avoid(a.id, b.id))))); } // two in one ticket chose each other
  /** others both sides would accept, closest first */
  near(t, list, now) { return list.filter(o => o !== t && Math.abs(o.r - t.r) <= Math.min(this.window(t, now), this.window(o, now) + WINDOW.base)).sort((a, b) => Math.abs(a.r - t.r) - Math.abs(b.r - t.r)); }
  duel(t, list, now) { const o = this.near(t, list, now)[0]; return o ? { red: [t], blue: [o], gap: Math.abs(o.r - t.r) } : null; }
  teams(t, list, now) {
    const near = this.near(t, list, now).slice(0, 14), W = this.window(t, now); let best = null; const avg = s => s.reduce((a, x) => a + x.r * x.players.length, 0) / 2, take = (red, blue) => { const gap = Math.abs(avg(red) - avg(blue)); if (gap <= W && (!best || gap < best.gap) && this.friendly(red) && this.friendly(blue)) best = { red, blue, gap }; };
    const solos = near.filter(x => x.players.length === 1), duos = near.filter(x => x.players.length === 2);
    if (t.players.length === 2) { for (const d of duos) take([t], [d]); for (let i = 0; i < solos.length; i++) for (let j = i + 1; j < solos.length; j++) take([t], [solos[i], solos[j]]); }
    else { for (let i = 0; i < solos.length; i++) { for (const d of duos) take([t, solos[i]], [d]); for (let j = 0; j < solos.length; j++) for (let k = j + 1; k < solos.length; k++) if (j !== i && k !== i) take([t, solos[i]], [solos[j], solos[k]]); } }
    return best;
  }
  waiting() { return Object.fromEntries(Object.entries(this.q).map(([k, l]) => [k, l.reduce((s, t) => s + t.players.length, 0)])); }
  /** What a driver who searches can expect: {near: others searching for the same, wait: seconds from now | null when nobody can say, why: 'now' the people are there, 'usual' from the last waits, 'ai' AI drivers fill in}.
   *  When enough people search, the wait is worked out: the windows grow by a known speed, so the moment at which they meet is known. */
  outlook(t, now) {
    let best = { near: 0, wait: null, why: null }; for (const x of t.all) {
      const Q = QUEUES[x.queue], others = this.q[x.queue].filter(o => o !== x), need = 2 * Q.size - x.players.length, ds = others.map(o => { let s = 0; while (s < 180 && Math.abs(o.r - x.r) > Math.min(this.window(x, now + s), this.window(o, now + s) + WINDOW.base)) s += 2; return [s >= 180 ? null : s, o.players.length]; }).filter(d => d[0] != null).sort((a, b) => a[0] - b[0]); let have = 0, at = null; for (const [s, n] of ds) { have += n; if (have >= need) { at = s; break; } }
      const w = this.waits[x.queue].filter(([when]) => now - when < RECENT).map(y => y[1]).sort((a, b) => a - b), used = Math.max(0, now - x.since), usual = w.length >= 3 ? Math.max(5, w[w.length >> 1] - used) : null, ai = Q.botsAfter ? Math.max(0, Q.botsAfter - used) : null, near = others.reduce((s, o) => s + o.players.length, 0);
      const o = at != null ? { near, wait: Math.max(2, at), why: 'now' } : ai != null ? { near, wait: ai, why: 'ai' } : { near, wait: usual != null && used < 2 * w[w.length >> 1] + 30 ? usual : null, why: usual != null ? 'usual' : null }; if (o.wait != null && (best.wait == null || o.wait < best.wait)) best = { ...o, near: Math.max(near, best.near) }; else best.near = Math.max(best.near, near);
    } return best;
  }
}
