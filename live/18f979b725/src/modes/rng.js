// Seeded random numbers whose state is one integer, so a saved event continues with the same luck.
export function rngFrom(box, key = 'rs') {           // box[key] holds the state and is updated on every draw
  return () => { let a = box[key] = (box[key] + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export const gauss = rng => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
export const pickOne = (list, rng) => list[Math.floor(rng() * list.length)];
export function shuffle(list, rng) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function poisson(mean, rng) { let k = 0, p = Math.exp(-mean), s = p; const u = rng(); while (u > s && k < 12) { k++; p *= mean / k; s += p; } return k; }
