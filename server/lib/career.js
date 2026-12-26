// What the Career page shows: for every season the rank, the peak and the stats of 1v1 and 2v2, and the robot that was driven most.
import { rankOf, seasonOf } from '../../src/ranked/points.js';
import { scoreOf } from '../../src/shared/verdict.js';
const MODE = { '1v1': 'r1', '2v2': 'r2' }, blank = () => ({ n: 0, total: 0, best: 0, run: 0, streak: 0, robots: {} });

export function career(hub, id) {
  const stats = new Map(), of = (s, l) => { const k = s + l; if (!stats.has(k)) stats.set(k, blank()); return stats.get(k); };
  // ponytail: reads up to 5000 stored matches for every visit (30 a minute at most); keep sums in the ratings table when drivers have that many
  for (const m of hub.store.matches(id, 5000).reverse()) {
    if (m.kind !== 'ranked' || !m.winner || !MODE[m.format]) continue; const me = m.players.find(p => p.id === id); if (!me) continue;
    const x = of(seasonOf(m.at), MODE[m.format]), own = m[me.side]?.total ?? 0; x.n++; x.total += own; x.best = Math.max(x.best, own);
    x.run = scoreOf(m, me) === 1 ? x.run + 1 : 0; x.streak = Math.max(x.streak, x.run); x.robots[me.robot] = (x.robots[me.robot] || 0) + 1;
  }
  const most = l => { const n = {}; for (const x of l) for (const r in x.robots) n[r] = (n[r] || 0) + x.robots[r]; return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; };
  const rows = hub.store.ratings(id).filter(r => r.season > 2000 && r.games), seasons = [...new Set([hub.s, ...rows.map(r => r.season)])].sort((a, b) => b - a);
  return { seasons: seasons.map(s => {
    const x = { r1: of(s, 'r1'), r2: of(s, 'r2') };
    return { s, robot: most([x.r1, x.r2]), ladders: Object.fromEntries(['r1', 'r2'].map(l => {
      const r = rows.find(q => q.season === s && q.ladder === l), c = x[l]; if (!r) return [l, { k: rankOf(null), games: 0 }];
      return [l, { k: hub.rankFor(r), peak: rankOf(Math.max(r.peak ?? 0, hub.points(r))), games: r.games, wins: r.wins, losses: r.losses, ties: r.ties, rank: hub.store.rank(s, l, id, 1), ...(c.n ? { avg: Math.round(c.total / c.n), best: c.best, total: c.total, streak: c.streak } : {}), robot: most([c]) }];
    })) };
  }), robot: most([...stats.values()]) };
}
