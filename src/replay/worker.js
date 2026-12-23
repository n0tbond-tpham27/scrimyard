// Long work in the background. {job: 'tape', rep} or {job: 'bot', head, starts, who, level}, always with {fieldData, specs, rapier} -> {f} while running, then {bytes, ok} or {err}.
import { fromTape, withBot } from './make.js';
import { save } from './code.js';
onmessage = async ({ data: d }) => {
  try {
    const M = await import(d.rapier), RAPIER = M.default?.init ? M.default : M; await RAPIER.init?.(); try { RAPIER.__ready = true; } catch {}
    const spec = new Map(d.specs), env = { RAPIER, fieldData: d.fieldData, resolve: (id, v) => spec.get(id + '/' + (v || '')) }, tick = f => { postMessage({ f }); }, r = d.job === 'tape' ? await fromTape(d.rep, env, tick) : { film: await withBot(d.head, d.starts, d.who, d.level, env, tick), ok: true }, bytes = await save(r.film); postMessage({ bytes, ok: r.ok }, [bytes.buffer]);
  } catch (e) { postMessage({ err: String(e.message || e) }); }
};
