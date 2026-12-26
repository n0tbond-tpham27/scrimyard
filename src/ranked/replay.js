// A ranked match as seed, line-up and driver input. Because the simulation has no other source of change, playing them again gives the same match, step by step:
// that is the proof a server (or anybody) can check. Runs in the page, in a worker and in Node. No DOM.
import { createSim } from '../sim/engine.js';
import { lineUp } from '../ui/startSpots.js';
import { DT } from '../shared/constants.js';
import { useExact } from '../shared/exact.js';
import { forgetSpots } from '../game/pilot.js';

/** Goes up with every change that makes a match run differently: physics, aiming, referee, AI drivers, robot files. A replay only works with the same number (test/ranked.test.mjs watches it).
 *  1: 23 December 2026, 2: aiming on the move and better AI drivers, 3: solid match loaders, 4: match loaders never lift a robot, 5: "Max tips" empties the FLOWERS (all 23 December 2026),
 *  6: AI drivers in TELEOP line up at FLOWERS and choose shooting places as "Max tips" does (24 December 2026),
 *  7: a G421 PIN that is over is forgotten, its seconds are not penalised a second time (26 December 2026) */
export const SIM = 7;
export const OLD = 'This match was played with an earlier version of the game. Robots and AI drivers have changed since then, so it cannot be played again here. Nothing is wrong with it: its result and your rating stay as they are.';
export const VERSION = 1, MARK = 2400;                      // steps between two check marks: 10 s of match
const MAX_STEPS = Math.ceil(200 / DT), MAX_OPS = 60000, MAX_BYTES = 1 << 20, SIDES = ['red1', 'red2', 'blue1', 'blue2'], ID = /^[\w.:-]{0,48}$/;
const AXES = ['fwd', 'strafe', 'turn', 'intake', 'turret', 'hood'], KEYS = ['shoot', 'spin', 'autoAim', 'flower'];
const lim = v => { v = Math.round((Number.isFinite(+v) ? +v : 0) * 100); return v > 100 ? 100 : v < -100 ? -100 : v || 0; };

// ---- one line of input: 8 small numbers. The match gets what these numbers say, not what the stick said, so nothing is lost in writing them down.
/** [fwd, strafe, turn, intake, turret, hood (hundredths), keys (bits), flywheel trim (tens of rpm)] */
export function pack(c) { const a = AXES.map(k => lim(c[k])); a.push(KEYS.reduce((s, k, i) => s | (c[k] ? 1 << i : 0), 0)); const t = Math.round((Number.isFinite(+c.rpmTrim) ? +c.rpmTrim : 0) / 10); a.push(Math.max(-120, Math.min(120, t)) || 0); return a; }
export function unpack(a) { const c = {}; AXES.forEach((k, i) => { c[k] = a[i] / 100; }); KEYS.forEach((k, i) => { c[k] = !!(a[6] >> i & 1); }); c.rpmTrim = a[7] * 10; c.pilot = false; /* a person: AI drivers get a stronger auto-aim */ return c; }

/** Leaves out trembling: a stick value stays as it was until it has moved by more than n hundredths, a little more the further the stick is out. 0 and full stick always arrive. For proofs that have to be short (src/board); without n nothing changes. */
export function near(a, last, n) { if (n) for (let i = 0; i < 6; i++) { const v = a[i], w = last[i]; if (v && v > -100 && v < 100 && Math.abs(v - w) <= n + Math.floor(Math.abs(w) / 12)) a[i] = w; } return a; }
/** 53-bit text fingerprint (cyrb53). It finds differences; it is no protection against forging, playing the match again is. */
export function print(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }
/** Everything that can be seen of the match right now: robots, balls, HIVES, score. Positions to a thousandth of a millimetre. */
export function stateHash(sim) {
  const f = v => v.toFixed(6), m = sim.match; return print([sim.steps, m.phase, m.score.red.total, m.score.blue.total, f(sim.field.hives.red.angle), f(sim.field.hives.blue.angle), ...sim.robots.flatMap(r => [f(r.pos.x), f(r.pos.y), f(r.pos.z), f(r.yaw), f(r.vel.x), f(r.vel.z), r.held.length]), ...sim.balls.list.flatMap(b => [b.state, f(b.pos.x), f(b.pos.y), f(b.pos.z)])].join());
}
/** Fingerprint of the numbers behind a match: field and robots. */
export const dataPrint = (fieldData, specs) => print(JSON.stringify([fieldData, ...specs]));

// ---- line-up ----------------------------------------------------------------------------------------------------------
/** cfg = {v, seed, auto (an AUTOS id; 'drive': the person drives in AUTO, and what they press then is in the inputs like the rest), robots: [{robot, variant?, side, strength?, style?}]}: robots[0] is the driver, the others are AI drivers. Returns what createSim wants. */
export function setup(cfg, fieldData, resolve) {
  useExact(); forgetSpots(); // the same digits in every browser and nothing left over from the match before, or two of them would play two different matches
  const robots = cfg.robots.map((r, i) => { const spec = resolve(r.robot, r.variant); if (!spec) throw new Error('unknown robot ' + r.robot); return { spec, alliance: r.side.slice(0, -1), slot: +r.side.at(-1), controller: i ? 'bot' : 'player', ...(i ? { bot: { strength: r.strength, style: r.style } } : null) }; });
  lineUp(fieldData, robots).forEach((p, i) => { robots[i].start = p; }); return { robots, options: { hiveCalibration: 'official', playerAuto: cfg.auto || 'preloads-leave' /* '' in the oldest matches meant this one */ } };
}
/** A line-up from outside, checked. Throws one plain sentence. */
export function goodCfg(c) {
  const no = t => { throw new Error('Not a Climb match: ' + t); }; if (!c || typeof c !== 'object' || c.v !== VERSION) no('other version.'); if (!Number.isInteger(c.seed) || c.seed < 0 || c.seed > 4294967295) no('seed.'); if (typeof c.auto !== 'string' || !ID.test(c.auto)) no('AUTO.');
  if (!Array.isArray(c.robots) || c.robots.length !== 4 || new Set(c.robots.map(r => r?.side)).size !== 4) no('robots.');
  return { v: VERSION, seed: c.seed, auto: c.auto, robots: c.robots.map((r, i) => { if (!SIDES.includes(r.side) || typeof r.robot !== 'string' || !ID.test(r.robot) || !r.robot || r.variant != null && (typeof r.variant !== 'string' || !ID.test(r.variant))) no('robot.'); const o = { robot: r.robot, side: r.side }; if (!i) { if (r.variant) o.variant = r.variant; } else { if (!(r.strength >= 0 && r.strength <= 4) || !['offense', 'defense'].includes(r.style)) no('AI driver.'); o.strength = r.strength; o.style = r.style; } return o; }) };
}

// ---- writing down -----------------------------------------------------------------------------------------------------
/** Sits between the driver and a running sim. `now()` is asked for the current command before every step. */
export class Recorder {
  constructor(sim, cfg, now) {
    this.sim = sim; this.cfg = cfg; this.ops = []; this.marks = []; this.last = pack({}); this.cmd = unpack(this.last); this.inside = false; this.done = null;
    const step = sim.step.bind(sim), m = sim.match, start = m.start.bind(m), ask = m.requestNectar.bind(m), me = sim.robots[0];
    sim.step = () => {
      const a = near(pack(now() || {}), this.last, this.cfg.near); if (a.some((v, i) => v !== this.last[i])) { this.ops.push([sim.steps, 'i', a]); this.last = a; this.cmd = unpack(a); } Object.assign(me.cmd, this.cmd); // the match rules clear it again while robots are disabled
      this.inside = true; try { step(); } finally { this.inside = false; } if (sim.steps % MARK === 0) this.marks.push(stateHash(sim)); if (m.phase === 'post' && !this.done) this.done = cfg.board ? alone(sim) : outcome(sim);
    };
    m.start = () => { if (m.phase === 'pre') this.ops.push([sim.steps, 's']); start(); };
    m.requestNectar = (a, o) => { if (!this.inside && a === me.alliance) { this.ops.push([sim.steps, 'n']); return ask(a); } return ask(a, o); };
  }
  /** null until the match is over */
  replay(more = {}) { return this.done && { v: VERSION, sim: SIM, cfg: this.cfg, ops: this.ops, marks: this.marks, result: this.done, ...more }; }
}
/** The same for a run for the leaderboard (src/board/run.js): one robot, Red. gave: points that its fouls gave to the other side. */
export function alone(sim) { const m = sim.match, s = m.score; return { steps: sim.steps, you: s.red.total, gave: s.blue.foulsFor, tips: s.red.tips, card: !!m.result?.disqualified?.length, hash: stateHash(sim) }; }
export function outcome(sim) { const m = sim.match, r = m.result; return { steps: sim.steps, red: m.score.red.total, blue: m.score.blue.total, winner: r.winner, red0: r.disqualified?.includes(0) || false, hash: stateHash(sim) }; }

// ---- playing again ----------------------------------------------------------------------------------------------------
/** env = {RAPIER, fieldData, resolve}. Plays the match again as fast as it can. Returns {ok, result, at}: `at` = seconds until the first check mark that differs, null when none does.
 *  Everything it says about the result comes from this run, nothing from the file. tick(fraction) may be async: it lets a page breathe, or throws to stop. watch(sim): called once, may return a function that runs after every step (src/replay/make.js films the match that way); it then takes the events. */
export async function rerun(rep, env, tick = null, watch = null) {
  if ((rep.sim || 1) !== SIM) throw new Error(OLD); const cfg = goodCfg(rep.cfg), { robots, options } = setup(cfg, env.fieldData, env.resolve), sim = await createSim({ RAPIER: env.RAPIER, fieldData: env.fieldData, robots, mode: 'match', seed: cfg.seed, options });
  try {
    const m = sim.match, me = sim.robots[0], ops = rep.ops; let k = 0, cmd = unpack(pack({})), at = null, n = 0; const each = watch?.(sim);
    while (m.phase !== 'post' && sim.steps < MAX_STEPS) {
      for (; k < ops.length && ops[k][0] === sim.steps; k++) { const o = ops[k]; if (o[1] === 's') m.start(); else if (o[1] === 'n') m.requestNectar(me.alliance); else cmd = unpack(o[2]); }
      Object.assign(me.cmd, cmd);
      if (m.phase === 'pre' && k >= ops.length) throw new Error('This match never starts.');
      sim.step(); if (each) each(); else if (sim.steps % 240 === 0) sim.drainEvents(); if (sim.steps % MARK === 0) { if (at === null && rep.marks?.[n] !== stateHash(sim)) at = sim.time; n++; if (tick) await tick(Math.min(1, sim.steps / (rep.result?.steps || 38000))); }
    }
    if (m.phase !== 'post') throw new Error('This match never ends.');
    const result = outcome(sim), R = rep.result || {}; return { ok: at === null && result.hash === R.hash && result.red === R.red && result.blue === R.blue && result.steps === R.steps, result, at };
  } finally { sim.dispose(); }
}

// ---- as text ----------------------------------------------------------------------------------------------------------
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', I64 = new Int8Array(128).fill(-1); for (let i = 0; i < 64; i++) I64[A64.charCodeAt(i)] = i;
export const to64 = b => { const out = []; let s = ''; for (let i = 0; i < b.length; i += 3) { const k = b.length - i, v = b[i] << 16 | (k > 1 ? b[i + 1] : 0) << 8 | (k > 2 ? b[i + 2] : 0); s += A64[v >> 18] + A64[v >> 12 & 63] + (k > 1 ? A64[v >> 6 & 63] : '') + (k > 2 ? A64[v & 63] : ''); if (s.length > 8000) { out.push(s); s = ''; } } return out.join('') + s; };
export const from64 = s => { const out = new Uint8Array(s.length * 3 >> 2); let v = 0, bits = 0, o = 0; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i), d = c < 128 ? I64[c] : -1; if (d < 0) return null; v = (v << 6 | d) & 0xffffff; bits += 6; if (bits >= 8) { bits -= 8; out[o++] = v >> bits & 255; } } return out; };
/** Runs bytes through a (de)compressor and stops at `max`: a small text must not unfold into gigabytes. */
export async function pipe(bytes, stream, max) { const r = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts = []; let n = 0; for (;;) { const { done, value } = await r.read(); if (done) break; if ((n += value.length) > max) { r.cancel().catch(() => {}); throw new Error('too long'); } parts.push(value); } const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; }
function opsToBytes(ops) { // step difference as a variable-length number, then what changed (one bit each), then the changed numbers
  const b = []; let at = 0, last = pack({}); for (const [step, kind, a] of ops) { let d = step - at; at = step; while (d > 127) { b.push(d & 127 | 128); d >>>= 7; } b.push(d); if (kind !== 'i') { b.push(0, kind === 's' ? 1 : 2); continue; } let mask = 0; a.forEach((v, i) => { if (v !== last[i]) mask |= 1 << i; }); if (!mask) { b.push(0, 3); continue; } b.push(mask); a.forEach((v, i) => { if (mask >> i & 1) b.push(v & 255); }); last = a; } return b;
}
function bytesToOps(b, from) {
  const ops = []; let i = from, at = 0, last = pack({}); const next = () => { if (i >= b.length) throw new Error('cut off'); return b[i++]; };
  while (i < b.length) { let d = 0, sh = 0, x; do { x = next(); d |= (x & 127) << sh; sh += 7; } while (x & 128 && sh < 28); at += d; if (at > MAX_STEPS || ops.length >= MAX_OPS) throw new Error('too long'); const mask = next(); if (!mask) { const k = next(); if (k < 1 || k > 3) throw new Error('unknown'); ops.push(k === 3 ? [at, 'i', last] : [at, k === 1 ? 's' : 'n']); continue; } const a = last.slice(); for (let j = 0; j < 8; j++) if (mask >> j & 1) { const v = next() << 24 >> 24; a[j] = j === 6 ? v & 15 : j === 7 ? Math.max(-120, Math.min(120, v)) : Math.max(-100, Math.min(100, v)); } ops.push([at, 'i', a]); last = a; } return ops;
}
/** The whole match as one line of text: SR1.<data>.<checksum>. A match on the keyboard takes about 3 kB, one on touch sticks 20 to 40 kB. */
export async function encode(rep) {
  const { ops, ...head } = rep, h = new TextEncoder().encode(JSON.stringify(head)), o = opsToBytes(ops), b = new Uint8Array(4 + h.length + o.length); new DataView(b.buffer).setUint32(0, h.length); b.set(h, 4); b.set(o, 4 + h.length);
  const s = to64(await pipe(b, new CompressionStream('deflate-raw'), MAX_BYTES)); return `SR1.${s}.${print(s)}`;
}
/** Reads it back and checks every number. Throws one plain sentence. */
export async function decode(text) {
  const m = /SR1\.([\w-]+)\.(\w+)/.exec(String(text).slice(0, 2e6)); if (!m) throw new Error('This is not the proof of a Climb match. A proof starts with SR1.'); if (print(m[1]) !== m[2]) throw new Error('The text is damaged: a part is missing or changed.');
  try {
    const b = await pipe(from64(m[1]), new DecompressionStream('deflate-raw'), MAX_BYTES), n = new DataView(b.buffer).getUint32(0); if (n > b.length - 4 || n > 20000) throw new Error('head'); const h = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), int = v => Number.isInteger(v) && v >= 0 && v < 1e5, str = (v, l) => typeof v === 'string' && v.length <= l ? v : '';
    const R = h.result || {}; if (!int(R.steps) || !int(R.red) || !int(R.blue)) throw new Error('result');
    return { v: VERSION, sim: Number.isInteger(h.sim) ? h.sim : 1, id: str(h.id, 40), at: Number.isFinite(h.at) ? h.at : 0, build: str(h.build, 40), data: str(h.data, 20), ticket: str(h.ticket, 200), cfg: goodCfg(h.cfg), ops: bytesToOps(b, 4 + n), marks: (Array.isArray(h.marks) ? h.marks : []).slice(0, 40).map(x => str(x, 16)), result: { steps: R.steps, red: R.red, blue: R.blue, winner: ['red', 'blue', 'tie'].includes(R.winner) ? R.winner : '', red0: R.red0 === true, hash: str(R.hash, 16) } };
  } catch (e) { throw new Error(/^Not a Climb/.test(e.message) ? e.message : 'The text is damaged and cannot be read.'); }
}
