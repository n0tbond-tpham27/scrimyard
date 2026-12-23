// AI drivers of any strength, not only Easy, Medium and Hard. `s` runs from 0 (first day with a controller) over 1 (about Easy) and 3 (about Medium) to 4 (Hard).
// Every habit of a driver changes smoothly with it. What a value of s is worth in rating points was measured: src/ranked/scale.js, docs/RANKED.md.
const T = { // at s = 0, 1, 2, 3, 4; straight lines in between. Units as in LEVELS (bots.js)
  speed: [.24, .33, .52, .75, 1], settle: [2.2, 1.4, .55, .2, .05], aimNoise: [3, 2.2, 1, .2, 0], aimTol: [.045, .045, .038, .032, .024], think: [2.6, 1.8, .8, .35, .2],
  margin: [6, 4.5, 3.4, 2.5, 1.2], pause: [8, 5, 1.6, .35, 0], fumble: [6, 4, 1.1, .25, 0],
  cap: [1.5, 2, 3, 4, 4],                                   // balls per trip; 2.4 means 2 or 3, drawn before each trip
  flowers: [0, 0, .4, 1, 1], plan: [0, 0, .4, 1, 1],        // chance per trip that the driver thinks of FLOWERS, and looks ahead to the next CELL
  hands: [0, 0, .2, .35, 1],                                // how fluently it takes balls: 0 stops and lines up, 1 rolls through them (feel() in pilot.js)
  fly: [0, 0, 0, .3, 1],                                    // chance per trip that it launches while driving
};
const AUTO = { 'leave': [.85, .75, .2, 0, 0], 'preloads-leave': [.15, .25, .4, 0, 0], 'preloads-park': [0, 0, .25, .5, 0], 'preloads-garden': [0, 0, .15, .5, 0], 'max-tips': [0, 0, 0, 0, 1] };
/** Good and bad days: before every match a driver's strength moves by a draw with this spread. Without it the same four drivers would play almost the same match every time,
 *  a small difference in strength would decide everything, and nobody's rating would find its place among them (docs/RANKED.md). */
export const FORM = .6; export const form = rng => (rng() + rng() + rng() + rng() - 2) * Math.sqrt(3); // spread 1, never beyond 3.5
export const S_MIN = 0, S_MAX = 4, HABITS = [...Object.keys(T), 'autos'];
const at = (row, s) => { s = Math.min(S_MAX, Math.max(S_MIN, s)); const i = Math.min(3, Math.floor(s)); return row[i] + (row[i + 1] - row[i]) * (s - i); };
/** 20 names, as many of each as its share: BotDriver draws one */
const routines = s => { const out = []; let sum = 0; for (const k in AUTO) { sum += at(AUTO[k], s); while (out.length < Math.round(sum * 20)) out.push(k); } return out; };
/** The habits of a driver of strength s. `but` = {habit: other s} moves single habits (used to measure what each one is worth). */
export function habits(s, but = {}) { const L = {}; for (const k in T) L[k] = at(T[k], but[k] ?? s); L.autos = routines(but.autos ?? s); L.trips = true; return L; }
/** The nearest of the three names, for places that only know those. */
export const nearest = s => s < 2 ? 'rookie' : s < 3.5 ? 'regional' : 'worlds';
