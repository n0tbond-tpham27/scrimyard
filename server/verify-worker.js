// Plays ranked replays again, one at a time (lib/solo.js).
import { parentPort } from 'node:worker_threads';
import * as R from '../vendor/rapier.mjs';
import { loadContent } from './lib/content.js';
import { rerun } from '../src/ranked/replay.js';
const RAPIER = R.default?.init ? R.default : R; await RAPIER.init(); try { RAPIER.__ready = true; } catch {} const { fieldData, resolve } = loadContent();
parentPort.on('message', async rep => { try { parentPort.postMessage({ out: await rerun(rep, { RAPIER, fieldData, resolve }) }); } catch (e) { parentPort.postMessage({ err: String(e.message || e) }); } }); parentPort.postMessage({ up: true });
