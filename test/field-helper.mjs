// Minimal sim (no robots, no match) for the field tests. Kept as a helper: it has no tests of its own.
import RAPIER from 'rapier';
import { readFileSync } from 'node:fs';
import { DT, G } from '../src/shared/constants.js';
import { Balls } from '../src/sim/balls.js';
import { Field } from '../src/sim/field.js';
export { DT, G, RAPIER };
export const fieldData = JSON.parse(readFileSync(new URL('../assets/field/field.json', import.meta.url)));
let ready = false;
export async function miniSim(options = {}) {
  if (!ready) { await RAPIER.init(); ready = true; }
  const world = new RAPIER.World({ x: 0, y: -G, z: 0 }); world.timestep = DT;
  let a = options.seed ?? 1;
  const rng = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const sim = { RAPIER, world, options, time: 0, steps: 0, rng, events: [], robots: [], emit(type, d = {}) { this.events.push({ type, t: this.time, ...d }); },
    step() { this.field.preStep(DT); this.balls.preStep(DT); world.step(); this.balls.postStep(DT); this.field.postStep(DT); this.time += DT; this.steps++; },
    run(s, each) { for (let i = 0, n = Math.round(s / DT); i < n; i++) { this.step(); each?.(this); } } };
  sim.balls = new Balls(sim); sim.field = new Field(sim, fieldData);
  return sim;
}
/** World position / velocity for something given in the frame of the (upward) CELL. */
export const inHive = (h, x, y, z) => h.toWorld({ x, y, z: z * h.upSide });
