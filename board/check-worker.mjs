// Plays one run again, in a thread of its own that check.mjs can stop. In: the text of the run. Out: {rep, ok, result, film} or {say} (a sentence for the player) or {err}.
import { parentPort, workerData } from 'node:worker_threads';
import * as R from '../vendor/rapier.mjs';
import { loadContent } from '../server/lib/content.js';
import { decode, rerun, refusal } from '../src/board/run.js';
import { filming } from '../src/replay/make.js';
import { encode as filmText } from '../src/replay/code.js';
const quiet = console.warn; console.warn = () => {}; const RAPIER = R.default?.init ? R.default : R; await RAPIER.init(); try { RAPIER.__ready = true; } catch {} const { fieldData, resolve } = loadContent(); console.warn = quiet;
parentPort.on('message', async text => {
  try {
    const rep = await decode(text), no = refusal(rep, workerData.season); if (no) return parentPort.postMessage({ say: no }); let film = null;
    const out = await rerun(rep, { RAPIER, fieldData, resolve }, sim => { film = filming(sim, { me: 0, id: '', at: rep.at, kind: 'board', seed: 1, names: sim.robots.map(r => r.spec.name) }); return film.each; });
    parentPort.postMessage({ rep, ok: out.ok, result: out.result, film: out.ok ? await filmText(film.finish()).catch(() => null) : null });
  } catch (e) { parentPort.postMessage(e.say ? { say: e.message } : { err: String(e?.message || e).slice(0, 200) }); }
});
parentPort.postMessage({ up: true });
