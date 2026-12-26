// The end of a search, told to everybody who searched and did not end it themselves: who did what, and what to press now. Functions run with the hub as `this`.
const MOST = { '1v1': 1, '2v2': 2, any: 2 }; // any: a second person makes it 2v2
/** what: 'joined', or a whole sentence without the name: 'stopped the search.' */
export const stopped = (name, what) => what.endsWith('.') ? `${name} ${what}` : `${name} ${what}, so the search stopped.`;

export const STOPPED = {
  /** The search of x is over. text: why, empty for whoever ended it. more: how many come into the lobby right now */
  searchOver(x, text = '', more = 0) { if (!x) return; if (!x.conn) { if (text) x.missed = text; return; } this.to(x, { k: 'queue', queue: null, ...(text ? { text: `${text} ${this.searchNext(x, more)}` } : {}) }); },
  searchNext(x, more = 0) {
    const y = x.lobby; if (!y) return 'You can search again.'; const n = y.members.length + more, lead = y.leader === x.id;
    if (y.mode !== 'private' && n > MOST[y.format]) return lead ? `Choose a mode for ${n} players.` : `The leader chooses a mode for ${n} players.`; return !lead ? 'Press Ready again.' : n > 1 ? 'Press Play again when everybody is ready.' : 'Press Play again.';
  },
  /** what x did not hear while the connection was gone, for the welcome */
  searchMissed(x) { const t = x.missed; x.missed = null; if (!t || x.room || this.mm.tickets.has(x.id) || [...this.offers.values()].some(o => o.ids.includes(x.id))) return {}; return { missed: t.endsWith('stopped.') || t.endsWith('the search.') ? `${t} ${this.searchNext(x)}` : t }; },
};
