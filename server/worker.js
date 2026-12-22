// Runs matches. The main thread only moves messages, so a slow or broken match never blocks the lobby.
import { parentPort, workerData } from 'node:worker_threads';
import * as R from '../vendor/rapier.mjs';
import { loadContent } from './lib/content.js';
import { MatchRun } from './lib/run.js';
const RAPIER = R.default?.init ? R.default : R; await RAPIER.init(); try { RAPIER.__ready = true; } catch {}
const { fieldData, resolve } = loadContent(), runs = new Map(), early = new Map(), post = (k, id, x) => parentPort.postMessage({ k, id, x });
const stop = (id, why) => { const r = runs.get(id); if (!r) return; runs.delete(id); if (!r.ended) { try { r.close(why); } catch { post('end', id, { result: { aborted: why }, replay: null }); } } r.dispose(); };
parentPort.on('message', async ({ k, id, a }) => {
  if (k === 'new') { early.set(id, []); try { const r = await MatchRun.create({ RAPIER, fieldData, resolve, cfg: a, onSnap: s => post('s', id, s), onEnd: result => post('end', id, { result, replay: { ...r.replay(workerData.build), result } }) }); runs.set(id, r); post('ready', id); for (const m of early.get(id)) handle(m, r); } catch (e) { console.error(e); post('end', id, { result: { aborted: 'server' }, replay: null }); } early.delete(id); return; }
  const r = runs.get(id); if (r) handle({ k, id, a }, r); else early.get(id)?.push({ k, id, a });
});
function handle({ k, id, a }, r) {
  if (k === 'op') { try { r.op(...a); } catch (e) { console.error('match', id, e); stop(id, 'server'); } } else if (k === 'pause') r.paused = !!a; else if (k === 'refresh') r.refresh(); else if (k === 'kill') stop(id, a || 'ended');
}
const FRAME = 1000 / 60; let next = performance.now(), last = next, busy = 0, since = next;
function loop() {
  const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000); last = t; for (const [id, r] of runs) { try { r.frame(dt, t); } catch (e) { console.error('match', id, e); stop(id, 'server'); continue; } if (r.ended) { runs.delete(id); r.dispose(); } }
  const e = performance.now(); busy += e - t; if (e - since > 1000) { post('load', null, { busy: busy / (e - since), n: runs.size }); busy = 0; since = e; } next = Math.max(next + FRAME, e - 100); setTimeout(loop, Math.max(0, next - e));
}
loop(); post('up');
