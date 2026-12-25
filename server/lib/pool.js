// Worker threads for matches, and the limit: how many matches run at the same time. A match that begins has the processor it needs until its end; when nothing is left, nobody is called to a match and the
// people who search are told so. A crowded server makes people wait, it never makes matches slow.
import os from 'node:os'; import fs from 'node:fs'; import path from 'node:path';
import { Worker } from 'node:worker_threads';
/** Share of a core that one match needs. Careful numbers for a computer nobody has measured; `npm run capacity` measures this one and writes data/capacity.json, which is used from the next start on. */
export const COST = { one: 0.14, two: 0.24 }, SPARE = 0.4;
/** What this computer carries: {one, two (cores per match), cores (to use for matches), from}. env: MAX_MATCHES sets the number of 2v2 matches by hand. */
export function limits({ dir = null, cores = os.availableParallelism?.() ?? os.cpus().length, max = 0 } = {}) {
  let m = null; try { m = JSON.parse(fs.readFileSync(path.join(dir, 'capacity.json'), 'utf8')); if (!(m.one > 0 && m.two > 0) || m.cores !== cores || m.arch !== process.arch) m = null; } catch {} // measured on another machine: does not count
  const c = m ? { one: m.one, two: m.two } : COST, use = m?.proven ? Math.min(cores * (1 - SPARE), m.proven * m.two + 1e-6) : cores * (1 - SPARE); return max > 0 ? { ...c, use: max * c.two + 1e-6, from: 'MAX_MATCHES' } : { ...c, use, from: m ? 'measured' : 'careful guess' };
}
/** one thread per core but one; on two cores two, because 40 % stay free anyway */
export const threads = (cores = os.availableParallelism?.() ?? os.cpus().length) => cores <= 2 ? cores : cores - 1;
export class Pool {
  constructor({ size = threads(), build, limit = limits(), onMessage }) { Object.assign(this, { size, build, limit, onMessage }); this.where = new Map(); this.cost = new Map(); this.lost = this.played = 0; this.ws = Array.from({ length: size }, () => this.spawn()); }
  spawn() {
    const h = { ids: new Set(), busy: 0, up: false }; h.w = new Worker(new URL('../worker.js', import.meta.url), { workerData: { build: this.build } });
    h.w.on('message', m => { if (m.k === 'up') h.up = true; else if (m.k === 'load') { h.busy = m.x.busy; this.lost += m.x.lost; this.played += m.x.played; h.slow = m.x.slow; } else { if (m.k === 'end') this.gone(m.id); this.onMessage(m); } });
    h.w.on('error', e => console.error('match worker failed', e)); h.w.on('exit', () => { if (this.closed) return; for (const id of [...h.ids]) { this.gone(id); this.onMessage({ k: 'end', id, x: { result: { aborted: 'server' }, replay: null } }); } this.ws[this.ws.indexOf(h)] = this.spawn(); }); return h;
  }
  gone(id) { this.where.get(id)?.ids.delete(id); this.where.delete(id); this.cost.delete(id); }
  get used() { let s = 0; for (const c of this.cost.values()) s += c; return s; }
  load(h) { let s = 0; for (const id of h.ids) s += this.cost.get(id) || 0; return s; }
  /** the least loaded thread that can take a match for `n` drivers, or null. The first match always runs, also on a computer that is too slow for one. */
  free(n = 4) { const c = n > 2 ? this.limit.two : this.limit.one, first = !this.cost.size; if (!first && this.used + c > this.limit.use) return null; const h = this.ws.slice().sort((a, b) => !!a.slow - !!b.slow || this.load(a) - this.load(b))[0]; return first || !h.slow && this.load(h) + c <= .9 ? h : null; }
  /** how many more 2v2 matches could start now */
  spare() { if (!this.cost.size) return Math.max(1, this.total); const two = this.limit.two; return this.free() ? Math.max(1, Math.min(Math.floor((this.limit.use - this.used) / two + 1e-6), this.ws.reduce((s, h) => s + (h.slow ? 0 : Math.max(0, Math.floor((.9 - this.load(h)) / two + 1e-6))), 0))) : 0; }
  /** 2v2 matches at the same time, at most */
  get total() { return Math.max(1, Math.min(Math.floor(this.limit.use / this.limit.two + 1e-6), this.size * Math.max(1, Math.floor(.9 / this.limit.two)))); }
  start(id, cfg) { const h = this.free(cfg.robots.length); if (!h) return false; h.ids.add(id); this.where.set(id, h); this.cost.set(id, cfg.robots.length > 2 ? this.limit.two : this.limit.one); h.w.postMessage({ k: 'new', id, a: cfg }); return true; }
  send(id, k, a) { this.where.get(id)?.w.postMessage({ k, id, a }); } op(id, ...a) { this.send(id, 'op', a); }
  get stats() { return { workers: this.size, matches: this.where.size, fields: this.total, limit: this.limit.from, busy: this.ws.map(h => +h.busy.toFixed(2)) }; }
  async close() { this.closed = true; await Promise.all(this.ws.map(h => h.w.terminate())); }
}
