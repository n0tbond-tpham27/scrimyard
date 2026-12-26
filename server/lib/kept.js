// Lobbies that are kept for people who are away: the phone sleeps while its owner pastes the link into a chat, or somebody left an empty lobby for that of a friend. Functions run with the hub as `this`.
// home: person -> the one lobby kept for them, oldest first. y.away: person -> {n: name, lead: was the leader, until}. Both always say the same. A kept lobby holds its code, so nobody else gets it.
const no = t => { throw Object.assign(new Error(t), { say: true }); };
export const KEEP = 900, MOST = 1000; // s, and how many people at most: each costs about a kilobyte

export const KEPT = {
  /** p is not in y any more, but comes back. Lost connections count, and whoever leaves an empty lobby behind; not leaving, being removed, logging out. */
  keep(p, y) {
    this.forget(p.id); y.away.set(p.id, { n: p.name, lead: y.leader === p.id && ![...y.away.values()].some(a => a.lead), until: this.now() + (this.t.away ?? KEEP) * 1000 }); this.home.set(p.id, y);
    if (this.home.size > MOST) this.forget(this.home.keys().next().value); this.dirtyLobby.add(y);
  },
  /** nothing is kept for this person any more; a lobby without anybody ends */
  forget(id) { const y = this.home.get(id); if (!y) return; this.home.delete(id); y.away.delete(id); this.dirtyLobby.add(y); if (!y.members.length && !y.away.size) this.lobbies.delete(y.code); },
  /** called about twice a second */
  keptSweep(n) { for (const [id, y] of this.home) { if (y.away.get(id).until > n) break; this.forget(id); } },
  /** p is back: into the lobby that is kept for them, or into a new one. An old leader may end a search there, as everybody who joins does; others do not. */
  homeLobby(p) {
    const y = this.home.get(p.id), a = y?.away.get(p.id); if (a && (a.lead || !this.searching(y))) try { return this.lobbyJoin(p, y); } catch (e) { if (!e.say) throw e; }
    if (y?.members.length) setImmediate(() => this.to(p, { k: 'info', text: `Your friends went on without you. Their lobby has the code ${y.code}.` })); /* after the welcome */ this.forget(p.id); this.newLobby(p);
  },
  /** Where a code leads. Nobody in that lobby: to its owner, wherever they are now, or into the empty lobby when they are away. undefined: nowhere */
  codeLobby(p, code) {
    const y = this.lobbies.get(code); if (!y || y.members.length) return y;
    for (const id of [...y.away.keys()]) {
      const a = this.store.account(id), q = this.people.get(id); if (!a || a.banned) { this.forget(id); continue; } if (!q?.lobby || q === p) continue;
      if (y.kicked.has(p.id)) no('The leader removed you. You need a new invitation.'); if (q.lobby.closed && q.lobby.leader !== id && !((q.lobby.invited.get(p.id) || 0) > this.now())) no(`${q.name} is in another lobby now, and that one is invite only.`); return q.lobby;
    }
    return y.away.size ? y : undefined;
  },
};
