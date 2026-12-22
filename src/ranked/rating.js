// Rating maths for both sides: ranked matches against AI drivers on this device, and the server. No DOM, no storage, no clock.
// Glicko-2 (Glickman, "Example of the Glicko-2 system", 2013). One match is one rating period, which is what games with instant updates do.
// A driver in a team of two decides only half of the team's strength, so a match says less about each of them: `share`. See docs/RANKED.md.
export const START = { r: 1500, rd: 350, vol: 0.06 }, PLACEMENT = 5, SEASON_WEEKS = 10;
const K = 173.7178, TAU = 0.5, RD_MIN = 45, RD_MAX = 350;
const g = phi => 1 / Math.sqrt(1 + 3 * phi * phi / (Math.PI * Math.PI));
/** Chance that a beats b, both {r, rd} */
export const expected = (a, b) => 1 / (1 + Math.exp(-g(Math.hypot(a.rd, b.rd) / K) * (a.r - b.r) / K));
/** new {r,rd,vol} after one result against `o` (score 1, 0.5 or 0). weight scales the change (a player whose partner left loses half);
 *  share: how much of the own side's strength is this player (1 alone, 1/2 in a team of two; p.r is then the team's average) */
export function update(p, o, score, weight = 1, share = 1) {
  const mu = (p.r - 1500) / K, phi = p.rd / K, mj = (o.r - 1500) / K, G = g(o.rd / K) * share, E = 1 / (1 + Math.exp(-g(o.rd / K) * (mu - mj))), v = 1 / (G * G * E * (1 - E)), d = v * G * (score - E);
  const a = Math.log(p.vol * p.vol), f = x => { const e = Math.exp(x), q = phi * phi + v + e; return e * (d * d - q) / (2 * q * q) - (x - a) / (TAU * TAU); };
  let A = a, B; if (d * d > phi * phi + v) B = Math.log(d * d - phi * phi - v); else { let k = 1; while (f(a - k * TAU) < 0 && k < 100) k++; B = a - k * TAU; }
  let fA = f(A), fB = f(B); for (let i = 0; i < 100 && Math.abs(B - A) > 1e-6; i++) { const C = A + (A - B) * fA / (fB - fA), fC = f(C); if (fC * fB <= 0) { A = B; fA = fB; } else fA /= 2; B = C; fB = fC; }
  const vol = Math.exp(A / 2), star = Math.hypot(phi, vol), ph = 1 / Math.sqrt(1 / (star * star) + 1 / v), r = 1500 + K * (mu + ph * ph * G * (score - E));
  return { r: p.r + (r - p.r) * weight, rd: Math.min(RD_MAX, Math.max(RD_MIN, ph * K)), vol };
}
/** a team as one opponent: mean rating, and how unsure that mean is */
export const team = ps => ({ r: ps.reduce((s, p) => s + p.r, 0) / ps.length, rd: Math.sqrt(ps.reduce((s, p) => s + p.rd * p.rd, 0)) / ps.length, vol: 0.06 });
/** Each driver is rated on their own strength plus their partner's: the expected result comes from the team averages, the size of the change from their own
 *  uncertainty, and a partner whose rating is unsure makes the result count less, like an unsure opponent. */
export function rateMatch(red, blue, score /* red: 1, 0.5, 0 */, weights = new Map()) {
  const R = team(red.map(p => p.rating)), B = team(blue.map(p => p.rating)), out = new Map();
  for (const [side, own, opp, s] of [[red, R, B, score], [blue, B, R, 1 - score]]) for (const p of side) {
    const mates = Math.sqrt(side.reduce((x, q) => q === p ? x : x + q.rating.rd * q.rating.rd, 0)) / side.length, shift = p.rating.r - own.r;
    const n = update({ ...p.rating, r: own.r }, { r: opp.r, rd: Math.hypot(opp.rd, mates) }, s, weights.get(p.id) ?? 1, 1 / side.length); out.set(p.id, { r: n.r + shift, rd: n.rd, vol: n.vol });
  }
  return out;
}
/** weeks without a ranked match make a rating less certain; the rating itself stays */
export const idle = (p, weeks) => ({ ...p, rd: Math.min(RD_MAX, Math.sqrt(p.rd * p.rd + Math.max(0, weeks) * 18 * 18)) });
/** new season: a quarter of the way back to the middle, and unsure again */
export const softReset = p => ({ r: 1500 + (p.r - 1500) * 0.75, rd: Math.max(p.rd, 160), vol: p.vol });
/** 95 times out of 100 the true rating lies in here */
export const band = p => [Math.round(p.r - 1.96 * p.rd), Math.round(p.r + 1.96 * p.rd)];

/** Tiers, named after a driver's way up. Bounds are estimates to be tuned with real players. */
export const TIERS = [['Pit Crew', 0], ['Second Driver', 1300], ['Lead Driver', 1425], ['First Pick', 1550], ['Alliance Captain', 1700], ['Finalist', 1875]];
export function tier(r, games = PLACEMENT) {
  if (games < PLACEMENT) return { placed: false, left: PLACEMENT - games, done: games };
  let i = TIERS.length - 1; while (i > 0 && r < TIERS[i][1]) i--; const lo = i ? TIERS[i][1] : 1150, hi = TIERS[i + 1]?.[1] ?? null, k = hi ? Math.max(0, Math.min(0.999, (r - lo) / (hi - lo))) : 1;
  return { placed: true, index: i, name: TIERS[i][0], step: hi ? 1 + (k * 3 | 0) : null, rating: Math.round(r), progress: +k.toFixed(3), next: hi ? { name: TIERS[i + 1][0], points: Math.max(1, Math.ceil(hi - r)) } : null };
}
/** 'Lead Driver II' */
export const tierText = t => t.placed ? t.name + (t.step ? ' ' + 'I'.repeat(4 - t.step) : '') : 'In placement';
