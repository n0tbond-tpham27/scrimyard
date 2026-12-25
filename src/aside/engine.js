// The simulation behind a link: it gets one message for every frame of the page and answers with what has become of the match. Runs in worker.js, or on the page itself when a worker has died (link.js).
// It does what Play.step() does, in the same order and with the same numbers, so a match comes out the same, bit for bit, wherever it runs. No clock decides anything here but the brake for slow devices.
import { createSim } from '../sim/engine.js';
import { DT, MATCH } from '../shared/constants.js';
import { useExact } from '../shared/exact.js';
import { forgetSpots } from '../game/pilot.js';
import { Recorder } from '../ranked/replay.js';
import { FlowerAssist, flowerCommand } from '../ui/flower.js';
import { write, sizeOf, partsOf } from './state.js';
import { rare } from './mirror.js';

const NET = new Set(['input', 'resetInput', 'toBot', 'toHuman', 'finish', 'publish']);
export const BRAKE = 45;                                      // ms of physics for one order: what does not fit is lost and the match runs slower. More than the 30 of Play.step(), because the page does not wait for it: at 30 pictures a second an order is 33 ms of match, and with 30 a phone that could just keep up was held back (docs/PERFORMANCE.md)
export class Engine {
  /** net/hostLink.js, set by whoever may have to run an online match: hostWorker.js, or link.js after a fault. Everybody else does without its code. */
  static Host = null;
  constructor(RAPIER) { this.RAPIER = RAPIER; this.pool = []; this.brake = BRAKE; }
  async open(m) {
    this.close(); if (m.exact) useExact(); forgetSpots(); /* a match must not depend on what was played before it */ const sim = this.sim = await createSim({ RAPIER: this.RAPIER, fieldData: m.fieldData, robots: m.robots, mode: m.mode, seed: m.seed, options: m.options }); this.sent = []; this.all = false; // m.net: other people drive along (net/session.js): their sticks come as orders, the snapshots for them go out with the answers
    if (m.net && !Engine.Host) throw new Error('this worker cannot host'); this.net = m.net ? new Engine.Host(sim, { ...m.net, loaded: () => this.all, send: x => this.sent.push(x) }) : null;
    this.me = sim.robots[0]; this.A = m.watch ? null : new FlowerAssist(sim, this.me); this.watch = m.watch; this.parts = sim.robots.map(r => partsOf(r.spec)); this.cmd = {}; this.was = ''; this.log = null; this.logN = 0; this.rec = null; this.taped = false; this.states = [];
    for (let i = 0; i < 40 && sim.match.phase === 'pre'; i++) sim.step(); sim.drainEvents(); this.keep(); return Object.assign(this.answer(0, 0), { balance: sim.field.hives.red.balance, starts: sim.robots.map(r => r.startPose) });
  }
  keep() { const { sim } = this; this.states.push(0); this.at ||= []; const n = sizeOf(sim, this.parts), o = this.used || 0; if (!this.F || this.F.length < o + n) { const F = this.fresh(Math.max(o + n, (o + n) * 1.3 | 0)); if (o) F.set(this.F.subarray(0, o)); if (this.F) this.pool.push(this.F.buffer); this.F = F; } this.states[this.states.length - 1] = o; this.used = write(sim, this.F, o, this.parts); }
  fresh(n) { const i = this.pool.findIndex(b => b.byteLength >= n * 8); return new Float64Array(i >= 0 ? this.pool.splice(i, 1)[0] : n * 8); }
  /** m: {n steps, c command, dt, flags, acts, every, back: used buffers}. quick: play it again without telling (link.js, after a fault). */
  frame(m, quick = false) {
    const { sim, me } = this, now = () => performance.now(), t0 = now(); if (m.back) for (const b of m.back) if (this.pool.length < 4) this.pool.push(b); let reset = false;
    for (const [k, a, b] of m.acts || []) { if (k === 'start') sim.match.start(); else if (k === 'reset') { sim.match.resetField(); this.A?.reset(); reset = true; } else if (k === 'nectar') sim.match.requestNectar(a, b ? { force: true } : undefined); else if (k === 'skip') { sim.match.scoring.assessAuto(); sim.match.setPhase('teleop', MATCH.TELEOP); } else if (k === 'net') { if (a === 'loaded') this.all = true; else if (NET.has(a)) this.net?.[a](...b); } else if (k === 'record') this.rec = new Recorder(sim, a, () => this.cmd); }
    if (m.c) { let c = m.c; if (this.A && !m.hand) c = flowerCommand(this.A, c, m.dt, { on: m.assist, driving: m.auto || !['auto', 'transition'].includes(sim.match.phase) }); this.cmd = c; Object.assign(me.cmd, c); }
    let n = 0, slow = false; if (reset && !m.n && !quick) this.keep(); // so that it can be seen in a pause too
    while (n < m.n) { sim.step(); n++; if (!quick && (n >= m.n - 1 || m.every && sim.steps % m.every === 0)) this.keep(); if (!quick && n % 4 === 0 && n < m.n && now() - t0 > this.brake) { slow = true; if (n < m.n - 1 && !(m.every && sim.steps % m.every === 0)) this.keep(); break; } }
    if (quick) { sim.drainEvents(); this.sent.length = 0; return null; } return Object.assign(this.answer(n, now() - t0), { slow, reset });
  }
  answer(n, ms) {
    const { sim, A } = this, a = { n, ms, F: this.F?.buffer, at: this.states, ev: sim.drainEvents() }, r = JSON.stringify(rare(sim)), L = sim.match.log; if (r !== this.was) a.rare = this.was = r;
    if (L !== this.log) { this.log = L; this.logN = 0; a.newLog = true; } if (L.length > this.logN) { a.log = L.slice(this.logN); this.logN = L.length; }
    if (A) { a.job = !!A.job; a.done = A.done; a.note = A.note || ''; } if (this.rec?.done && !this.taped) { this.taped = true; a.tape = this.rec.replay(); }
    if (this.sent.length) { a.net = this.sent; this.sent = []; }
    this.F = null; this.used = 0; this.states = []; return a;
  }
  close() { try { this.sim?.dispose(); } catch {} this.sim = this.me = this.A = this.rec = this.log = null; this.F = null; this.used = 0; this.states = []; }
}
