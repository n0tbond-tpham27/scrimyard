// Plays a list of jobs in Node: node --import ./test/loader.mjs test/ranked/run.mjs jobs.json out.jsonl [every n-th of] [m]
import fs from 'node:fs'; import RAPIER from 'rapier';
import { createSim } from '../../src/sim/engine.js'; import { startPoseFor } from '../../src/sim/field.js'; import { loadContent } from '../../server/lib/content.js'; import { playJob } from './core.js';
const [jobs, out, n = 0, m = 1] = process.argv.slice(2), C = loadContent(), env = { RAPIER, createSim, startPoseFor, fieldData: C.fieldData, spec: id => C.specs.get(id) }, have = new Set(fs.existsSync(out) ? fs.readFileSync(out, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l).k) : []);
for (const j of JSON.parse(fs.readFileSync(jobs)).filter((j, i) => i % m === +n && !have.has(j.k))) { const t = Date.now(), r = await playJob(j, env); fs.appendFileSync(out, JSON.stringify(r) + '\n'); console.log(j.k, r.red[0], r.blue[0], r.h, ((Date.now() - t) / 1000).toFixed(0) + ' s'); }
