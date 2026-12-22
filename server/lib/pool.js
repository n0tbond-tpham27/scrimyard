// Worker threads for matches: one per CPU core but one, matches go to the least busy.
import os from 'node:os';
import { Worker } from 'node:worker_threads';
export const COST = 0.3; // share of a core one match needs; see docs/SERVER.md for the measurement
export class Pool {
  constructor({ size = Math.max(1, os.cpus().length - 1), build, perWorker = Infinity, onMessage }) { Object.assign(this, { size, build, perWorker, onMessage }); this.where = new Map(); this.ws = Array.from({ length: size }, () => this.spawn()); }
  spawn() {
    const h = { ids: new Set(), busy: 0, up: false }; h.w = new Worker(new URL('../worker.js', import.meta.url), { workerData: { build: this.build } });
    h.w.on('message', m => { if (m.k === 'up') h.up = true; else if (m.k === 'load') h.busy = m.x.busy; else { if (m.k === 'end') { h.ids.delete(m.id); this.where.delete(m.id); } this.onMessage(m); } });
    h.w.on('error', e => console.error('match worker failed', e)); h.w.on('exit', () => { if (this.closed) return; for (const id of h.ids) { this.where.delete(id); this.onMessage({ k: 'end', id, x: { result: { aborted: 'server' }, replay: null } }); } this.ws[this.ws.indexOf(h)] = this.spawn(); }); return h;
  }
  free() { return this.ws.filter(h => h.ids.size < this.perWorker && (h.ids.size === 0 || Math.max(h.busy, h.ids.size * COST) + COST <= 0.95)).sort((a, b) => a.ids.size - b.ids.size || a.busy - b.busy)[0] || null; }
  start(id, cfg) { const h = this.free(); if (!h) return false; h.ids.add(id); this.where.set(id, h); h.w.postMessage({ k: 'new', id, a: cfg }); return true; }
  send(id, k, a) { this.where.get(id)?.w.postMessage({ k, id, a }); } op(id, ...a) { this.send(id, 'op', a); }
  get stats() { return { workers: this.size, matches: this.where.size, busy: this.ws.map(h => +h.busy.toFixed(2)) }; }
  async close() { this.closed = true; await Promise.all(this.ws.map(h => h.w.terminate())); }
}
