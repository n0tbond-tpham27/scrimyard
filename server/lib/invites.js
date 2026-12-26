// Invitations to a lobby, from the moment one is sent until it is answered. Functions run with the hub as `this`.
// Somebody who drives Solo sees the invitation at once and has time until a minute after the match. In a match on this server nothing disturbs: the invitation comes when it is over.
// The person who invited hears what became of it. `y.invited` (lobby.js) stays what counts for the right to come in.
export const INVITE = 60, LONGEST = 600; // s: time to answer, and how long at most while they play Solo

export const INVITES = {
  /** the page said that this person drives Solo; it counts for the connection that said it */
  inSolo(p) { return !!p.conn && p.solo === p.conn; },
  /** by invites q into y */
  ask(by, q, y) {
    const l = this.asks ||= new Set(), n = this.now(); for (const a of l) if (a.q === q.id && a.by === by.id) l.delete(a);
    const a = { q: q.id, by: by.id, y, until: n + INVITE * 1000, last: null }; l.add(a); q.asksTold = null; y.invited.set(q.id, a.until); if (!this.playing(q)) this.askShow(a, q, by); this.askTell();
    this.to(by, { k: 'info', text: this.playing(q) ? `${q.name} is in a match and sees your invitation when it ends.` : this.inSolo(q) ? `${q.name} is playing Solo. The invitation shows there until a minute after the match.` : `Invitation sent to ${q.name}.` }); this.friendSend(by);
  },
  askShow(a, q, by, late = false) { a.last = this.now() + LONGEST * 1000; this.to(q, { k: 'invited', from: by.id, n: by.name, code: a.y.code, secs: INVITE, ...(late && { late }) }); },
  /** it is over; text: for the person who invited */
  askEnd(a, text) {
    this.asks.delete(a); if (![...this.asks].some(b => b.q === a.q && b.y === a.y)) a.y.invited.delete(a.q); const by = this.people.get(a.by); if (by && text) this.to(by, { k: 'info', re: 'invite', text });
  },
  /** twice a second */
  askSweep() {
    if (!this.asks) return; const n = this.now(); for (const a of this.asks) {
      const by = this.people.get(a.by), q = this.people.get(a.q), name = q?.name || this.store.account(a.q)?.name || 'Your friend'; if (!by || by.lobby !== a.y || !this.isFriend(by, a.q) || q?.lobby === a.y) { this.askEnd(a); continue; } if (!q) { this.askEnd(a, `${name} went offline before answering your invitation.`); continue; }
      const busy = this.playing(q); if (!a.last && !busy && q.conn) { a.until = n + INVITE * 1000; this.askShow(a, q, by, true); } else if (busy || this.inSolo(q)) a.until = Math.max(a.until, Math.min(n + INVITE * 1000, a.last ?? Infinity));
      if (a.until <= n) this.askEnd(a, `${name} did not answer your invitation.`); else a.y.invited.set(a.q, a.until);
    } this.askTell();
  },
  /** Everybody who is invited has the whole list, so that a card goes when the invitation does, and is back after a lost connection. */
  askTell() {
    const lists = new Map([...this.asksFor || []].map(id => [id, []])); for (const a of this.asks) if (a.last) { if (!lists.has(a.q)) lists.set(a.q, []); lists.get(a.q).push({ from: a.by, n: this.people.get(a.by)?.name || '', code: a.y.code }); }
    this.asksFor = new Set(); for (const [id, list] of lists) { const q = this.people.get(id), t = JSON.stringify({ k: 'asks', list }); if (list.length) this.asksFor.add(id); if (!q?.conn || q.asksTold === t && q.asksConn === q.conn) { if (q && !q.conn) this.asksFor.add(id); continue; } q.asksTold = t; q.asksConn = q.conn; this.tell(q.conn, t); }
  },
};
export const INVITES_ON = {
  solo(p, d) { p.solo = d.on === true ? p.conn : null; },
  decline(p, d) { for (const a of this.asks || []) if (a.q === p.id && a.by === d.p) this.askEnd(a, `${p.name} declined your invitation.`); if (this.asks) this.askTell(); },
};
