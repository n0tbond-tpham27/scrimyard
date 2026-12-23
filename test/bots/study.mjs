// node --import ./test/loader.mjs test/bots/study.mjs worlds 0 10 [--out=file.jsonl]   plays matches 0 to 9 of a level and prints where points and time went
import fs from 'node:fs'; import RAPIER from 'rapier'; import { createSim } from '../../src/sim/engine.js'; import { startPoseFor } from '../../src/sim/field.js'; import { Recorder } from '../../src/analysis/recorder.js'; import { playStudy, levelJob, table } from './core.js';
const J = p => JSON.parse(fs.readFileSync(new URL('../../' + p, import.meta.url))), cache = {}; export const env = { RAPIER, createSim, startPoseFor, Recorder, fieldData: J('assets/field/field.json'), spec: id => cache[id] ??= J(`assets/robots/${id}.json`) };
if (process.argv[1]?.endsWith('study.mjs')) {
  const [lv = 'worlds', a = 0, b = 5] = process.argv.slice(2).filter(x => !x.startsWith('--')), out = process.argv.find(x => x.startsWith('--out='))?.slice(6), L = [];
  for (let k = +a; k < +b; k++) { const t = process.cpuUsage().user, m = await playStudy(levelJob(k, isNaN(+lv) ? lv : +lv), env); m.cpu = (process.cpuUsage().user - t) / 1e6; L.push(m); if (out) fs.appendFileSync(out, JSON.stringify(m) + '\n'); console.error(k, m.red[0], m.blue[0], m.cpu.toFixed(0) + ' s'); }
  for (const [k, v] of Object.entries(table(L))) console.log(k.padEnd(12), typeof v === 'number' ? v.toFixed(2) : JSON.stringify(v));
}
