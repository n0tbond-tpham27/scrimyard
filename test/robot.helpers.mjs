// Shared set-up for robot tests: the real field, balls and robots with a stub match, stepped exactly like src/sim/engine.js; no DOM.
import RAPIER from 'rapier';
import fs from 'node:fs';
import { Balls } from '../src/sim/balls.js';
import { Field } from '../src/sim/field.js';
import { Robot } from '../src/sim/robot.js';
import { DT, G } from '../src/shared/constants.js';
import { PLACEHOLDER_MECANUM } from '../src/sim/placeholderSpec.js';
export { PLACEHOLDER_MECANUM };
const url = p => new URL('../' + p, import.meta.url);
export const fieldData = JSON.parse(fs.readFileSync(url('assets/field/field.json')));
/** objects merge, arrays and scalars replace */
export function merge(a, b) { for (const k in b) a[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? merge(a[k], b[k]) : b[k]; return a; }
export function loadSpecs() {
  const o = [PLACEHOLDER_MECANUM];
  for (const f of fs.readdirSync(url('assets/robots')).filter(f => f.endsWith('.json') && !f.endsWith('.path.json') && f !== 'index.json').sort()) { try { const s = JSON.parse(fs.readFileSync(url('assets/robots/' + f))); if (!s.drive || !s.shooter) continue; const pf = url('assets/robots/' + s.id + '.path.json'); if (!s.path.zones && fs.existsSync(pf)) merge(s, JSON.parse(fs.readFileSync(pf))); o.push(s); } catch (e) { console.log('skip', f, e.message); } }
  return o;
}
function mulberry32(a){ return () => { a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
await RAPIER.init();
/** the engine minus the match */
export function miniSim(robots, { seed = 1, mode = 'practice', options = {} } = {}) {
  const world = new RAPIER.World({ x:0, y:-G, z:0 }); world.timestep = DT;
  const sim = { RAPIER, world, mode, options, time:0, steps:0, rng:mulberry32(seed), events:[], emit(type, d = {}) { this.events.push({ type, t:this.time, ...d }); },
    drainEvents() { const e = this.events; this.events = []; return e; },
    step() { for (const r of this.robots) r.preStep(DT); this.field.preStep(DT); this.balls.preStep(DT); world.step(); for (const r of this.robots) r.postStep(DT); this.balls.postStep(DT); this.field.postStep(DT); this.time += DT; this.steps++; } };
  sim.balls = new Balls(sim); sim.field = new Field(sim, fieldData); sim.robots = robots.map((r, i) => new Robot(sim, i, r.spec, r)); return sim;
}
/** practice sim with robots placed; `clear` removes all balls */
export async function make(specs, { starts = [], seed = 1, clear = true, mode = 'practice', alliance = 'red', alliances } = {}) {
  const robots = specs.map((spec, i) => ({ spec:structuredClone(spec), alliance:alliances?.[i] || alliance, slot:i+1, controller:'idle', start:starts[i] || { x:0, z:1.2 + i*0.1, yaw:0 } }));
  const sim = miniSim(robots, { mode, seed });
  if (clear) for (const b of sim.balls.list.slice()) { for (const r of sim.robots) { r.path.items.length = 0; r.syncHeld(); } sim.balls.remove(b); }
  for (const r of sim.robots) r.enabled = true;
  return sim;
}
export function run(sim, sec, each) { const n = Math.round(sec*240); for (let i = 0; i < n; i++) { each?.(i/240, i); sim.step(); } }
export const DEG = 180/Math.PI;
