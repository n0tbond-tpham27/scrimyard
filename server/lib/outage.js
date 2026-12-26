// The line of the server fails, or its process stands still: nobody left, so a ranked match counts for nobody. And what is told to people who come back too late. The rule in words: docs/RANKED_ONLINE.md, "Everybody gone at once". Functions run with the hub as `this`.
import { SEATS } from '../../src/net/shared.js';

export const TOGETHER = 12e3, STILL = 5e3, DOUBT = 864e5; // ms: losses this close together have one cause (the server looks every 8 s who still answers); a clock that jumps by more stood still; how long one benefit of the doubt lasts
const AWAY = 'You were away for more than 30 seconds, so your ranked match counts as a loss, with 10 % on top.', TEXT = {
  line: 'Everybody in your ranked match lost the connection at the same time, so the match does not count. Ranked stays open for you.',
  server: 'The server had a problem and stopped your ranked match. It does not count, and Ranked stays open for you.',
  away: 'You were away for more than 30 seconds, so your ranked match was called off. Ranked is closed for you for a while.' };

export const OUTAGE = {
  /** a connection is gone: where from and when */
  noteLoss(p, c) { const n = this.now(); p.ip = c.ip; this.losses = (this.losses || []).filter(x => n - x.at < 12e4); this.losses.push({ id: p.id, ip: c.ip, at: n }); },
  /** Every driver of this ranked match who did not leave is offline, and it happened to all within 12 s: {all, first, last}, otherwise null. */
  dark(r) {
    const run = r?.run; if (!run?.ranked) return null; const all = run.cfg.filter(c => c.p && !run.left.has(c.p)).map(c => ({ side: SEATS[c.seat][0], p: this.people.get(c.p) })); if (all.length < 2 || all.some(x => !x.p || x.p.conn || x.p.lost == null)) return null;
    const at = all.map(x => x.p.lost), first = Math.min(...at), last = Math.max(...at); return last - first <= TOGETHER ? { all, first, last } : null;
  },
  /** Could one driver or one ALLIANCE have done this? 'sure': no. 'doubt': nobody can tell. null: yes, the server was there. */
  believe({ all, first, last }, run) {
    const on = side => new Set([...all.filter(x => x.side === side).map(x => x.p.ip), ...(run.nets || []).filter(x => x.side === side).map(x => x.ip)]), red = on('red'), blue = on('blue'), own = side => all.some(x => x.side === side && !(side === 'red' ? blue : red).has(x.p.ip)); if (own('red') && own('blue')) return 'sure'; // both sides lost a line that nobody on the other side shares, also nobody who left before
    for (const q of this.people.values()) if (q.conn && q.conn.from < first && q.conn.heard > last) return null; // somebody was connected all the time
    if ((this.losses || []).some(x => x.at >= first - TOGETHER && x.at <= last + TOGETHER && !red.has(x.ip) && !blue.has(x.ip))) return 'sure'; const n = this.now(); return all.some(x => n - (this.doubted?.get(x.p.id) ?? -Infinity) < DOUBT) ? null : 'doubt';
  },
  /** Called when a driver has been away too long. 'wait': do nothing yet, 'void': the match is off and nobody left, null: the driver left. */
  outage(r) {
    if (this.nobody(r?.run)) return 'void'; const d = this.dark(r), n = this.now(); if (!d || d.first <= r.run.fault) return null; const sure = this.believe(d, r.run); if (!sure) { r.run.fault = n; return null; } /* one answer for all of them */ if (n - d.last <= this.t.reconnect * 1000) return 'wait';
    if (sure === 'doubt') { this.doubted ||= new Map(); for (const [id, at] of this.doubted) if (n - at > DOUBT) this.doubted.delete(id); for (const x of d.all) this.doubted.set(x.p.id, n); } this.log(`match ${r.run.id}: every driver lost the connection within ${Math.ceil((d.last - d.first) / 1000)} s, it does not count`); this.callOff(r, 'line'); return 'void';
  },
  /** was this match called off without anybody's fault? */
  nobody(run) { return run?.void === 'line' || run?.void === 'server'; },
  callOff(r, why) { r.run.going = true; this.voidRun(r, why); },
  /** The first driver is back after everybody was gone: the line stands again, so the 30 s of the others begin now. */
  lineBack(p) { const d = p.conn ? null : this.dark(p.room); if (d) for (const x of d.all) if (x.p !== p) x.p.lost = this.now(); },
  /** Did this process, or the whole computer, stand still? Then nobody could come back in that time, and after 30 s of it a ranked match is off. */
  awake() {
    const n = this.now(), gap = n - (this.ticked ?? n); this.ticked = n; if (gap <= STILL) return; this.log(`the server stood still for ${Math.round(gap / 1000)} s`); for (const p of this.people.values()) if (p.lost != null && p.lost <= n - gap) p.lost += gap; for (const o of this.offers.values()) o.ends += gap;
    for (const r of this.matches.values()) if (r.run) { r.run.made += gap; if (r.run.ranked && r.run.going && !r.run.void && gap >= this.t.reconnect * 1000) this.callOff(r, 'server'); }
  },
  /** Something to tell a person who is not here: kept for a day, or until the server restarts. lines: whole messages */
  keepNews(id, x) { const n = this.now(); this.news ||= new Map(); for (const [i, y] of this.news) if (n - y.at > 864e5) this.news.delete(i); this.news.set(id, { ...x, at: n }); },
  tellNews(p) { const x = this.news?.get(p.id); if (!x) return; this.news.delete(p.id); for (const l of x.lines || []) if (l) this.to(p, l); this.to(p, { k: 'info', text: x.text }); },
  /** A driver is out of a ranked match: from which network, and what they read when they are back, also while the others still play. */
  goneFor(id, run, why) { const p = this.people.get(id), side = SEATS[run.cfg.find(c => c.p === id).seat][0]; (run.nets ||= []).push({ side, ip: p?.conn?.ip ?? p?.ip }); if (why === 'lost') this.keepNews(id, { text: run.going ? AWAY : TEXT.away }); },
  /** The match is over. Whoever was away too long gets the result as soon as they are here. */
  lateResult(r, run, msg, changes, score = () => null) {
    if (!run.ranked) return; for (const { p: id } of run.cfg) { if (!id || !this.store.account(id) || !(run.left.get(id) === 'lost' || this.nobody(run) && !run.left.has(id)) || [...r.people].some(p => p.id === id)) continue;
      const off = msg.aborted && !this.nobody(run) ? 'away' : msg.aborted, end = { ...msg, aborted: off, score: score(id), change: changes[id] || null, ladders: this.card(id) }, q = this.people.get(id); if (!q) this.keepNews(id, { lines: [run.snap, end], text: TEXT[off] || AWAY }); else if (!q.room) this.to(q, end); } // in another match by now: they have read it already
  },
};
