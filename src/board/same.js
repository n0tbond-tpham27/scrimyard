// Has somebody sent another person's run, perhaps with a few changes? Runs are public, so copying is easy. Two people never press the same things at the same steps: 1/240 s and a hundredth of the stick decide.
// A run is cut into groups of four inputs in a row, each with the time since the one before; the smallest 24 fingerprints of these groups stand for the run (a "bottom-k sketch"), so moving, trimming or extending it changes little.
export const SKETCH = 24, ALIKE = .2; const GROUP = 4;
function mix(s) { let a = 0x811c9dc5; for (let i = 0; i < s.length; i++) a = Math.imul(a ^ s.charCodeAt(i), 16777619); a ^= a >>> 15; a = Math.imul(a, 0x2c1b3c6d); a ^= a >>> 12; a = Math.imul(a, 0x297a2d39); return (a ^ a >>> 15) >>> 0; }
export function sketch(ops) { const l = ops.filter(o => o[1] === 'i').map((o, i, a) => (i ? o[0] - a[i - 1][0] : 0) + ':' + o[2].join()), seen = new Set(); for (let i = 1; i + GROUP <= l.length; i++) seen.add(mix(l.slice(i, i + GROUP).join(';'))); return [...seen].sort((a, b) => a - b).slice(0, SKETCH); }
/** Share of what two runs have together, 0 to 1. */
export function alike(a, b) { if (!a.length || !b.length) return 0; const A = new Set(a), B = new Set(b), all = [...new Set([...a, ...b])].sort((x, y) => x - y).slice(0, SKETCH); return all.filter(x => A.has(x) && B.has(x)).length / all.length; }
