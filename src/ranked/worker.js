// Plays a ranked match again in the background: {rep, fieldData, specs, rapier} -> {f} while running, then {out} or {err}.
import { rerun } from './replay.js';
onmessage = async ({ data }) => {
  try {
    const M = await import(data.rapier), RAPIER = M.default?.init ? M.default : M; await RAPIER.init(); try { RAPIER.__ready = true; } catch {}
    const spec = new Map(data.specs.map(([k, s]) => [k, s])), out = await rerun(data.rep, { RAPIER, fieldData: data.fieldData, resolve: (id, v) => spec.get(id + '/' + (v || '')) }, f => { postMessage({ f }); }); postMessage({ out });
  } catch (e) { postMessage({ err: String(e.message || e) }); }
};
