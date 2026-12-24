// The page's end of a simulation that runs in a worker (worker.js). The page reads input, asks for the steps of this frame and draws what has come back: one frame later than if it had waited, but it never waits.
// Used by play.js when wanted() says so. When a worker cannot start, play.js makes its simulation as ever. When one dies during a match, the match is played again from its inputs on the page, to the same bit, and goes on there.
import { DT } from '../shared/constants.js';
import { sin } from '../shared/exact.js';
import { prefs } from '../ui/store.js';
import { createMirror } from './mirror.js';
import { Places } from './state.js';

const PATIENCE = 2.5, LOAD = 45000, START = 20000, STEPS = 1 / DT, MAX_LAG = 12, FILM = 4;       // s without an answer; ms for loading, a slow connection included; ms to set up a match; steps a second; steps the picture may trail; films (replay) look at every 4th step
const host = { w: null, ready: null, broken: 0, link: null, id: 0 };
const flags = () => globalThis.location?.hash || '';

const QUICK = 1, SLOW = 2.25; // ms for one physics step, measured in the last match (play.js). A phone below QUICK draws 60 pictures a second anyway and would only feel its sticks one picture later; a computer above SLOW needs help
/** Should this session run in a worker? A phone: yes, until a match has shown that it is quick enough without. Others only after a match in which the physics took too much of a frame. Not for a guest of an online match (that simulation is elsewhere already), but for its host, and not for drills, which move robots and balls by hand (cfg.near: true says so for other modes). */
export function wanted(app, cfg = null) {
  if (typeof Worker === 'undefined' || host.broken > 1 || cfg?.online && !cfg.online.hostArgs || cfg?.near || cfg?.options?.stage === false) return false; if (/noaside/.test(flags())) return false; if (/aside/.test(flags())) return true;
  if (app.testMode || prefs.aside === 'off') return false; if (prefs.aside === 'on') return true; if (!((navigator.hardwareConcurrency || 4) > 2)) return false; return prefs.stepMs ? prefs.stepMs > (app.mobile ? QUICK : SLOW) : !!app.mobile;
}
/** Start the worker and its physics library. Called while the menu is open, and again before a match. */
export function warm(net = false) {
  if (net && host.ready && !host.net) { try { host.w?.terminate(); } catch {} host.w = host.ready = null; } // the one that waits cannot host
  return host.ready ||= new Promise((ok, no) => {
    let up = false; const w = host.w = (host.net = net) ? new Worker(new URL('./hostWorker.js', import.meta.url), { type: 'module' }) : new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }), t = setTimeout(() => no(new Error('the worker did not start')), LOAD), bad = e => { clearTimeout(t); no(e); if (host.w !== w || !up) return; if (host.link) host.link.lost(e); else drop(); };
    w.onmessage = ({ data: m }) => { if (m.t === 'ready') { clearTimeout(t); up = true; ok(w); } else if (m.t === 'err') bad(new Error(m.text)); else host.link?.hear(m); }; w.onerror = e => { e.preventDefault?.(); bad(new Error(e.message || 'the worker did not load')); }; w.onmessageerror = () => bad(new Error('message lost'));
    w.postMessage({ t: 'load', rapier: import.meta.resolve ? import.meta.resolve('rapier') : new URL('../../vendor/rapier.mjs', import.meta.url).href });
  }).catch(e => { drop(); throw e; });
}
function drop() { try { host.w?.terminate(); } catch {} host.w = host.ready = null; host.broken++; }

/** What createSim() gets, for a simulation in the worker. Resolves to a Link, or fails: then the page makes its own. */
export async function open(app, { fieldData, robots, mode, seed, options, net }, { watch = false } = {}) {
  await warm(!!net); const l = new Link(app, { fieldData, robots: robots.map(r => ({ ...r })), mode, seed, options, watch, net }); host.link?.close(); host.link = l; let t;
  try { await Promise.race([l.opened, new Promise((_, no) => { t = setTimeout(() => no(new Error('no answer')), START); })]); return l; } catch (e) { l.close(); drop(); throw e; } finally { clearTimeout(t); }
}

// Commands in rows of 10 numbers, for playing a match again
const NUM = ['fwd', 'strafe', 'turn', 'intake', 'turret', 'hood', 'rpmTrim'], BOOL = ['shoot', 'spin', 'autoAim', 'flower', 'pilot'], ROW = 10, MAX_ROWS = 60000;
class Log {
  constructor() { this.F = new Float64Array(ROW * 4096); this.n = 0; this.acts = new Map(); }
  add(m, n) { if (this.n >= MAX_ROWS) return this.full = true; let { F } = this, o = this.n * ROW, b = 0, k = 1; if (o + ROW > F.length) { F = new Float64Array(F.length * 2); F.set(this.F); this.F = F; } if (m.acts) this.acts.set(this.n, m.acts); this.n++;
    const c = m.c; if (c) { b = k; k = 2; for (const x of NUM) { if (c[x] !== undefined) b += k; k *= 2; } for (const x of BOOL) { if (c[x] !== undefined) b += k; k *= 2; if (c[x]) b += k; k *= 2; } } else k = 2 ** 18; b += (m.hand ? k : 0) + (m.assist ? 2 * k : 0) + (m.auto ? 4 * k : 0); F[o++] = n; F[o++] = m.dt; F[o++] = b; for (const x of NUM) F[o++] = c?.[x] ?? 0; }
  row(i) { const { F } = this; let o = i * ROW; const n = F[o++], dt = F[o++]; let b = F[o++]; const bit = () => { const v = b % 2; b = (b - v) / 2; return v; }, has = bit(), c = {}; for (const x of NUM) { const v = F[o++]; if (bit()) c[x] = v; } for (const x of BOOL) { const h = bit(), v = bit(); if (h) c[x] = !!v; } return { n, dt, c: has ? c : null, hand: !!bit(), assist: !!bit(), auto: !!bit(), acts: this.acts.get(i) }; }
}

export class Link {
  constructor(app, args) {
    Object.assign(this, { app, args, id: ++host.id, acts: [], out: [], inbox: [], back: [], log: new Log(), wait: 0, ms: 0, load: .5, tape: null, engine: null, track: [], spare: [], V: 0, D: 0, lag: 0, late: 0, frames: 0 });
    this.sim = createMirror({ ...args, act: (...a) => { this.acts.push(a); } }); this.step0 = this.sim.step; this.opened = new Promise((ok, no) => { this.ok = ok; this.no = no; }); this.opened.catch(() => {}); this.exact = Math.sin === sin;
    host.w.postMessage({ t: 'open', id: this.id, ...args, exact: this.exact });
  }
  hear(m) {
    if (m.id !== this.id || this.closed) return; if (m.net) for (const x of m.net) this.port ? this.port.send(x) : (this.early ||= []).push(x); /* out at once, not with the next picture */ if (m.t === 'open') { for (const a of ['red', 'blue']) this.sim.field.hives[a].balance = m.balance; this.sim.robots.forEach((r, i) => { r.startPose = m.starts[i]; }); this.take(m, null); this.D = this.V = this.sim.steps - 1; return this.ok(this); }
    this.wait = 0; this.inbox.push([m, this.out.shift()]);
  }
  /** Take over one answer. play: gets its events; without it (the first one) nobody listens yet. */
  take(a, m, play = null) {
    const { sim } = this; if (a.reset) { sim.forgetBalls(); this.track.length = 0; } if (a.F) { const F = new Float64Array(a.F); sim.feed(a.at.map(o => [F, o])); while (sim.waiting) { sim.step(); this.track.push((this.spare.pop() || new Places(sim.robots.length)).take(sim)); } if (this.back.length < 4) this.back.push(a.F); while (this.track.length > 9) this.spare.push(this.track.shift()); }
    if (a.rare) sim.rare(a.rare); if (a.newLog) sim.match.log = []; if (a.log) sim.match.log.push(...a.log); if (a.tape) this.tape = a.tape; if (!m) return;
    this.log.add(m, a.n); this.took += m.dt; this.ms = a.ms; if (a.n) this.load += (a.ms / a.n / 1000 / DT - this.load) * .08; this.V = Math.max(this.V, sim.steps - 1 + m.left); if (a.slow) { play.acc = Math.min(play.acc, DT * .99); play.slowFor++; }
    const A = play.flower; if (A) { A.job = a.job ? A.job || {} : null; A.done = a.done; if (a.note) A.note = a.note; } if (a.reset) { this.V = sim.steps; play.wasReset(); } for (const e of a.ev) { e.t ??= sim.time; if (e.type === 'matchEnd' && this.port) this.port.over = true; play.event(e); }
  }
  /** One frame of the page: first what has come back, then the driver, then the order for this frame's steps. */
  frame(play, dt) {
    this.took = 0; if (this.fixing) return; let got = 0; if (play.flower) play.flower.note = ''; while (this.inbox.length) { const [a, m] = this.inbox.shift(); this.take(a, m, play); got++; } this.clock(got, dt);
    if (this.out.length && (this.wait += Math.min(dt, .1)) > PATIENCE) return this.lost(new Error('no answer')); // counted in frames that were drawn: a page in the background waits for nothing
    play.command(dt); play.nectarWaits(); const full = this.out.length >= (this.load > .95 ? 1 : 2); /* two orders on the way hide a slow frame now and then; a worker that is always too slow would only make the driver wait longer */ play.acc += dt; if (play.acc > .1) { if (full) play.slowFor++; play.acc = .1; } if (full) return; // it is behind: the next order has the steps of both frames
    let n = 0; while (play.acc >= DT) { play.acc -= DT; n++; } const m = { n, dt, left: play.acc / DT, c: play.cfg?.watch ? null : { ...play.sent }, hand: !!play.manual, assist: !!prefs.flowerAssist, auto: !!(prefs.setup.driveAuto && play.solo), every: this.sim.step === this.step0 ? 0 : FILM };
    const P = this.port; if (P && !P.all && P.loaded()) { P.all = true; this.acts.push(['net', 'loaded', []]); }
    if (this.acts.length) { m.acts = this.acts; this.acts = []; } this.out.push(m); this.post(m); this.frames++;
  }
  post(m) { if (this.engine) { this.hear({ t: 'frame', id: this.id, ...this.engine.frame({ ...m, back: this.back.splice(0) }) }); return; } const b = this.back.splice(0); host.w.postMessage({ t: 'frame', id: this.id, ...m, back: b }, b); }
  /** The moment to draw, in steps. As a rule the newest known one, which is that of the frame before. When an answer comes late, the picture goes on at an even pace and trails a little; it catches up slowly. */
  clock(got, dt) { const on = this.D + dt * STEPS; if (got === 1) { this.lag = Math.max(0, this.lag * .97 - .02); this.D = Math.max(this.D, this.V - this.lag); } else { this.D = Math.max(this.D, Math.min(this.V, on)); if (!got && this.frames > 2) this.late++; } this.lag = Math.min(MAX_LAG, this.V - this.D); this.D = this.V - this.lag; }
  /** The two known moments around the one to draw, and how far it is from the first to the second: [a, b, t]. */
  between() { const T = this.track; let i = T.length - 1; while (i > 0 && T[i].step >= this.D) i--; const a = T[i], b = T[i + 1] || a; return [a, b, b.step > a.step ? Math.min(1, Math.max(0, (this.D - a.step) / (b.step - a.step))) : 1]; }
  /** Host of an online match: what net/session.js uses of a HostLink. The other drivers' sticks travel with the order for the next frame, so a match that has to be played again here has them too. */
  hostPort({ send, loaded }) {
    const act = (k, ...a) => { if (this.acts.length < 2000) this.acts.push(['net', k, a]); }, P = this.port = { send, loaded, all: false, seen: new Map(), over: false, input: (i, s) => { if (typeof s !== 'string' || s.length > 60 || P.seen.get(i) === s) return; P.seen.set(i, s); act('input', i, s); }, resetInput: i => { P.seen.delete(i); act('resetInput', i); }, toBot: (i, l) => act('toBot', i, l), toHuman: i => act('toHuman', i), finish: () => act('finish'), publish: () => {} };
    for (const x of this.early || []) send(x); this.early = null; return P;
  }
  /** For a ranked match (ui/ranked/session.js): the worker writes the inputs down. Looks like ranked/replay.js Recorder. */
  record(cfg) { const self = this; this.acts.push(['record', cfg]); return { get done() { return self.tape?.result || null; }, replay: (more = {}) => self.tape && { ...self.tape, ...more } }; }

  /** The worker is gone: play the match again here, up to where it was, and go on without it. */
  async lost(e) {
    if (this.closed || this.fixing || this.engine) return; this.fixing = true; this.no(e); console.warn('worker', e); drop(); const play = this.play; if (!play) return;
    try {
      await this.app.physics(); const { Engine } = await import('./engine.js'); if (this.args.net) Engine.Host = (await import('../net/hostLink.js')).HostLink; const E = Object.assign(new Engine(this.app.RAPIER), { brake: 30 }) /* now the page waits for it */, L = this.log, say = f => play.hud.say('One moment', `Bringing the match back, ${Math.round(f * 100)} %`, 0); await E.open({ ...this.args, exact: this.exact }); if (this.closed) return E.close(); let t = performance.now();
      while (this.inbox.length) { const [a, m] = this.inbox.shift(); this.take(a, m, play); }
      if (L.full) { this.out.length = 0; this.sim.forgetBalls(); this.out.push({ n: 1, dt: DT, left: 0, c: null, acts: [['reset']] }); play.hud.toast('The physics had to start again, so the field was reset.', '', 5000); }
      else for (let i = 0; i < L.n; i++) { E.frame(L.row(i), true); if (performance.now() - t > 30) { say(i / L.n); await new Promise(r => setTimeout(r)); if (this.closed) return E.close(); t = performance.now(); } }
      if (!L.full && (E.sim.steps !== this.sim.steps || E.sim.robots.some((r, i) => r.pos.x !== this.sim.robots[i].pos.x))) console.warn('worker: the match came back differently'); this.same = E.sim.steps === this.sim.steps;
      this.engine = E; this.wait = 0; this.back.length = 0; const again = this.out.splice(0); for (const m of again) { this.out.push(m); this.post(m); } play.hud.say('Go', null, 600);
    } catch (x) { console.error(x); play.hud.say('The match stopped', 'Something went wrong with the physics. Go back to the menu and start again.', 0); } finally { this.fixing = false; }
  }
  close() { if (this.closed) return; this.closed = true; this.engine?.close(); if (host.link === this) host.link = null; if (!this.engine) try { host.w?.postMessage({ t: 'close', id: this.id }); } catch {} this.sim.dispose(); }
}
/** For tests. */
export const worker = () => host;
