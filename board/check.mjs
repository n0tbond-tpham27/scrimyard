// Is a run real? Everything in it comes from a stranger: it is played again in a thread that is stopped when it takes too long or too much memory.
import { Worker } from 'node:worker_threads';
export class Checker {
  constructor({ season = 1, patience = 120e3, file = new URL('./check-worker.mjs', import.meta.url) } = {}) { Object.assign(this, { season, patience, file }); }
  /** One thread for all runs; a new one after trouble. Whatever it says or does ends the job that is going on. */
  up() { if (this.w) return; const w = this.w = new Worker(this.file, { workerData: { season: this.season }, resourceLimits: { maxOldGenerationSizeMb: 1024 }, env: {} /* no token in there */ }), end = x => { if (this.w === w) this.end?.(x); }; w.on('message', m => m.up || end(m)); w.on('error', e => end({ err: String(e.message) })); w.on('exit', () => end({ err: 'stopped' })); }
  /** {rep, ok, result, film} | {say} | {err}. One at a time. */
  async run(text) { this.up(); let t; const w = this.w, out = await new Promise(ok => { this.end = ok; t = setTimeout(() => ok({ err: 'time' }), this.patience); w.postMessage(text); }); clearTimeout(t); this.end = null; if (out.err) { this.w = null; await w.terminate().catch(() => {}); } return out; }
  close() { const w = this.w; this.w = null; return w?.terminate(); }
}
