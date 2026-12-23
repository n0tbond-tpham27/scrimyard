// Plays full matches for "Check it" in the background: {start: {rapier, fieldData, specs}} once, then {seed, robots} -> {seed, pts} or {err}. The same robots as in the match farm (robot.js).
import { createSim } from '../sim/engine.js';
import { startPoseFor } from '../sim/field.js';
import { labSim } from './robot.js';
let env = null;
onmessage = async ({ data }) => {
  try {
    if (data.start) { const M = await import(data.start.rapier), RAPIER = M.default?.init ? M.default : M; await RAPIER.init(); try { RAPIER.__ready = true; } catch {} env = { RAPIER, createSim, startPoseFor, fieldData: data.start.fieldData, spec: id => data.start.specs[id] }; return postMessage({ ready: 1 }); }
    const sim = await labSim(env, data), m = sim.match; for (let i = 0; i < 40; i++) sim.step(); sim.drainEvents(); m.start(); for (let i = 0; m.phase !== 'post' && i < 60000; i++) { sim.step(); if (i % 240 === 0) sim.drainEvents(); }
    const pts = m.score.red.total - m.score.red.foulsFor; sim.dispose(); postMessage({ id: data.id, pts });
  } catch (e) { postMessage({ id: data.id, err: String(e.message || e) }); }
};
