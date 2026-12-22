// Makes a drill identical for everybody who starts it with the same seed: every round draws from its own stream,
// so what you do in round 1 (which uses the sim's random numbers for shot scatter) cannot change where round 2 starts.
import { rngFrom } from '../modes/rng.js';
export const seededDrill = (d, seed) => ({ ...d, round(run, k) { const box = { rs: (seed ^ Math.imul(k + 1, 0x9E3779B1)) | 0 }; run.rng = rngFrom(box); return d.round(run, k); } });
