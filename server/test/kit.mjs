// Helpers: a real server on a free port, a bad network in between, and players without a screen.
import net from 'node:net'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { WebSocket } from 'ws';
import * as R from '../../vendor/rapier.mjs';
import { startServer } from '../index.js';
import { loadContent } from '../lib/content.js';
import { ServerSession } from '../../src/net/wsSession.js';
const RAPIER = R.default?.init ? R.default : R; await RAPIER.init(); try { RAPIER.__ready = true; } catch {}
export const content = loadContent(), sleep = ms => new Promise(r => setTimeout(r, ms));
/** Waits for something to happen instead of for a time: a busy machine is slow, not wrong. */
export async function until(f, ms = 45000, what = f.toString().slice(0, 90)) { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error('timed out: ' + what); await sleep(20); } }
export async function serve(opts = {}, t = {}) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sy-ws-')), s = await startServer({ port: 0, host: '127.0.0.1', dir, quiet: true, workers: 1, ...opts, opts: { ...opts.opts, t: { count: 0.3, vote: 4, ...t } } }); return { ...s, dir, async stop() { await s.close(); fs.rmSync(dir, { recursive: true, force: true }); } }; }
/** TCP proxy: one-way delay with jitter, and for a share of the chunks a stall like a lost packet waiting for its retransmission. Order is kept, as TCP does. */
export function badNetwork(port, { delay = 45, jitter = 25, loss = 0.05, stall = 220, seed = 11 } = {}) {
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const socks = new Set(), pipe = (a, b) => { let free = 0; a.on('data', d => { const t = Date.now(), at = Math.max(free, t + delay + (rnd() * 2 - 1) * jitter + (rnd() < loss ? stall : 0)); free = at; setTimeout(() => { if (!b.destroyed) b.write(d); }, at - t); }); a.on('close', () => setTimeout(() => b.destroy(), 5)); a.on('error', () => b.destroy()); };
  const s = net.createServer(a => { a.setNoDelay(true); const b = net.connect(port, '127.0.0.1'); b.setNoDelay(true); socks.add(a); pipe(a, b); pipe(b, a); }); return new Promise(r => s.listen(0, '127.0.0.1', () => r({ port: s.address().port, cut() { for (const x of socks) x.destroy(); socks.clear(); }, close() { this.cut(); s.close(); } })));
}
export const robots = { resolve: content.resolve, fallback: content.ids[0] };
export class Player {
  constructor(srv, nick, { port = srv.port, robot = 'vespa', disk = null, auto = 'drive' /* what a page sends that nobody has changed */ } = {}) { this.srv = srv; const store = {}; this.disk = disk || { get: () => store, set: p => Object.assign(store, p) }; this.nick = nick; this.errors = []; this.info = []; this.bytes = 0; this.heard = []; this.err = []; this.ended = []; const me = this; class Counted extends WebSocket { constructor(u) { super(u); this.on('message', d => { me.bytes += d.length; }); } }
    this.S = new ServerSession({ url: `ws://127.0.0.1:${port}/ws`, build: srv.build, robots, WebSocket: Counted, disk: this.disk, profile: { nick, robot, variant: '', auto } }); this.S.on('error', t => this.errors.push(t)); this.S.on('info', t => this.info.push(t)); this.S.on('start', g => this.start(g)); this.t0 = performance.now(); this.beat = setInterval(() => this.S.tick(), 100); this.loop = setInterval(() => this.frame(), 16); this.drive = true; }
  async in() { await this.S.connect(); return this; }
  async start(g) { this.g = g; if (this.noLoad) return; this.sim = null; const s = await g.createSim({ RAPIER, fieldData: content.fieldData }); if (this.g === g) this.sim = s; }
  frame() {
    const s = this.sim, n = performance.now(), dt = Math.min(0.1, (n - (this.last || n)) / 1000); this.last = n; if (!s || s.disposed) return; if (this.drive && s.me === 0) { const a = n / 1000 + this.nick.length; Object.assign(s.robots[0].cmd, { fwd: Math.sin(a), strafe: 0.4 * Math.sin(a * .7), turn: Math.sin(a * .4) > .5 ? .4 : 0, intake: 1, shoot: a % 6 > 4.5, autoAim: true }); } s.advance(dt);
    for (const e of s.drainEvents()) if (e.type === 'matchEnd') this.ended.push(e); if (s.predicting) this.err.push(s.err.pos); if (s.newest && s.newest.t !== this.heard.at(-1)?.[0]) this.heard.push([s.newest.t, performance.now()]);
  }
  /** ms on the clock when this page first knew the moment t of the match */
  knew(t) { return this.heard.find(x => x[0] >= t)?.[1]; }
  /** the connection breaks; resolves when a new one stands */
  async drop() { const was = this.S.ws; was.terminate(); await until(() => this.S.ws !== was && this.S.up); } stop() { clearInterval(this.beat); clearInterval(this.loop); this.S.closed = true; clearTimeout(this.S.rt); this.S.ws?.terminate(); }
}
export const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0; };
