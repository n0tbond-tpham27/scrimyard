// One run for the leaderboard: how it is set up, written down, read and played again. Same idea and same tools as src/ranked/replay.js, with one robot instead of four. Runs in the page, in a worker and in Node. No DOM.
import { createSim } from '../sim/engine.js';
import { lineUp } from '../ui/startSpots.js';
import { DT, MATCH } from '../shared/constants.js';
import { useExact } from '../shared/exact.js';
import { forgetSpots } from '../game/pilot.js';
import { AUTOS, DRIVE } from '../game/autos.js';
import { SIM, pack, unpack, alone, print, pipe, to64, from64 } from '../ranked/replay.js';
import { BOARDS, TIPS, roundOf, seedOf, boardOf, worth, PACE, LIMITS } from './rules.js';

export const V = 1, NEAR = 2;                                   // NEAR: see near() in src/ranked/replay.js
const MAX_STEPS = Math.ceil(195 / DT), MAX_BYTES = 1 << 18, HEAD = 1500, ID = /^[\w-]{1,40}$/, RUN = /^[a-z0-9-]{6,24}$/;
const no = t => { throw Object.assign(new Error(t), { say: true }); };

/** cfg = {v, board, robot, auto, round, near}. Everything else is fixed: Red 1, the usual starting place, official HIVE balance, fouls on. */
export const makeCfg = (board, robot, auto, season = 1) => ({ v: V, board, robot, auto: board === 'race' ? '' : auto, round: roundOf(robot, season), near: NEAR });
export function goodCfg(c) {
  if (!c || typeof c !== 'object' || c.v !== V || !BOARDS.some(b => b.id === c.board) || typeof c.robot !== 'string' || !ID.test(c.robot) || !Number.isInteger(c.round) || c.round < 1001 || c.round > 9999999) no('This is not a run for the leaderboard.');
  if (c.board === 'race' ? c.auto !== '' : !AUTOS.some(a => a.id === c.auto)) no('This AUTO routine does not exist.'); return { v: V, board: c.board, robot: c.robot, auto: c.auto, round: c.round, near: NEAR };
}
/** The AUTO routine "Max tips" got better with SIM 5. Runs from before were driven after the old one: they are played again with that, so they stay true and stay on their list. */
const routine = (auto, sim) => auto === 'max-tips' && sim < 5 ? 'max-tips-4' : auto;
/** What createSim() and the page's Play want. sim: number of the simulation that the run was driven with. */
export function setup(cfg, fieldData, resolve, by = SIM) {
  useExact(); forgetSpots(); const spec = resolve(cfg.robot); if (!spec) no('This version of the game does not have the robot of this run.'); const r = { spec, alliance: 'red', slot: 1, controller: 'player' }; r.start = lineUp(fieldData, [r])[0];
  return { robots: [r], seed: seedOf(cfg.board, cfg.round), options: { hiveCalibration: 'official', ...(cfg.board === 'race' ? { race: { alliance: 'red', tips: TIPS } } : { playerAuto: routine(cfg.auto, by) }) } };
}
/** The finished run in full: time = steps from the start signal to the end. rec: what the Recorder wrote down (`replay()`). */
const timed = (r, ops) => ({ ...r, time: r.steps - (ops.find(o => o[1] === 's')?.[0] ?? r.steps) });
export const finished = (rec, more) => ({ id: more.id, at: more.at, build: more.build, real: more.real, sim: rec.sim, cfg: goodCfg(rec.cfg), ops: rec.ops, result: timed(rec.result, rec.ops) });

// ---- inputs as bytes: each kind of number in a row of its own and only the differences, which packs a third smaller than the form of src/ranked. So most runs fit into a link.
const AXES = 8, MAX_OPS = 40000, LOW = [-100, -100, -100, -100, -100, -100, 0, -120], HIGH = [100, 100, 100, 100, 100, 100, 15, 120];
function opsOut(ops) {
  const R = [...Array(2 + AXES)].map(() => []), put = (r, d) => { while (d > 127) { r.push(d & 127 | 128); d >>>= 7; } r.push(d); }; let at = 0, last = pack({});
  for (const [step, kind, a] of ops) { put(R[0], step - at); at = step; if (kind !== 'i') { put(R[1], kind === 's' ? 256 : 257); continue; } let mask = 0; a.forEach((v, i) => { const d = v - last[i]; if (d) { mask |= 1 << i; put(R[2 + i], d < 0 ? -2 * d - 1 : 2 * d); } }); put(R[1], mask); last = a; }
  const out = []; put(out, ops.length); for (const r of R) put(out, r.length); return out.concat(...R);
}
function opsIn(b, from) {
  let i = from; const get = q => { let d = 0, sh = 0, x; do { if (q.i >= q.end || sh > 21) throw 0; x = b[q.i++]; d |= (x & 127) << sh; sh += 7; } while (x & 128); return d; }, h = { i, end: b.length }, n = get(h), len = [...Array(2 + AXES)].map(() => get(h)); if (n > MAX_OPS) throw 0; i = h.i; const R = len.map(l => { const q = { i, end: i + l }; i += l; return q; }); if (i !== b.length) throw 0;
  const ops = []; let at = 0, last = pack({}), going = false; for (let k = 0; k < n; k++) { at += get(R[0]); if (at > MAX_STEPS) throw 0; const m = get(R[1]); if (m === 256) { if (going) throw 0; going = true; ops.push([at, 's']); continue; } if (m === 257) { ops.push([at, 'n']); continue; } if (m > 255) throw 0; const a = last.slice(); for (let j = 0; j < AXES; j++) if (m >> j & 1) { const d = get(R[2 + j]); a[j] += d & 1 ? -(d + 1) / 2 : d / 2; if (!(a[j] >= LOW[j] && a[j] <= HIGH[j])) throw 0; } ops.push([at, 'i', a]); last = a; }
  if (R.some(q => q.i !== q.end)) throw 0; return ops;
}

// ---- as text: SB1.<data>.<checksum>. with a point at the end, so that a text cut off while copying is noticed --------------------
/** rep = {id, at, build, cfg, ops, real (s that what `driven` says took on the clock), result}. */
export async function encode(rep) {
  const h = new TextEncoder().encode(JSON.stringify([V, rep.cfg.board, rep.cfg.robot, rep.cfg.auto, rep.cfg.round, rep.id, rep.at, rep.build, Math.round(rep.real * 100) / 100, rep.sim, rep.result.steps, rep.result.time, rep.result.you, rep.result.gave, rep.result.tips, rep.result.hash])), o = opsOut(rep.ops), b = new Uint8Array(2 + h.length + o.length); new DataView(b.buffer).setUint16(0, h.length); b.set(h, 2); b.set(o, 2 + h.length);
  const s = to64(await pipe(b, new CompressionStream('deflate-raw'), MAX_BYTES)); return `SB1.${s}.${print(s)}.`;
}
const FIND = /SB1\.([\w-]{20,60000})\.(\w{4,16})\./;
export const find = text => FIND.exec(typeof text === 'string' ? text.slice(0, 70000) : '')?.[0] || null;
/** Checks every number. Throws one plain sentence. */
export async function decode(text) {
  const m = FIND.exec(typeof text === 'string' ? text.slice(0, 70000) : ''); if (!m || m[0].length > LIMITS.text) no('There is no complete run in this text.'); if (print(m[1]) !== m[2]) no('The run is damaged: a part is missing or changed.'); let h, ops;
  try {
    const raw = from64(m[1]), b = await pipe(raw, new DecompressionStream('deflate-raw'), MAX_BYTES), n = new DataView(b.buffer).getUint16(0); if (n > HEAD || n > b.length - 2) throw 0; h = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(b.subarray(2, 2 + n))); ops = opsIn(b, 2 + n); if (!Array.isArray(h) || h.length !== 16) throw 0;
  } catch { no('The run is damaged and cannot be read.'); }
  const [v, board, robot, auto, round, id, at, build, real, sim, steps, time, you, gave, tips, hash] = h, int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b, cfg = goodCfg({ v, board, robot, auto, round });
  if (typeof id !== 'string' || !RUN.test(id) || !int(at, 1.7e12, 9e12) || typeof build !== 'string' || !/^[\w-]{0,40}$/.test(build) || typeof real !== 'number' || !(real >= 0 && real < 1e5) || !int(sim, 0, 1e6) || !int(steps, 1, MAX_STEPS) || !int(time, 1, steps) || !int(you, 0, 9999) || !int(gave, 0, 9999) || !int(tips, 0, 99) || typeof hash !== 'string' || !/^\w{4,16}$/.test(hash)) no('The run is damaged: a number makes no sense.');
  return { id, at, build, real, sim, cfg, ops, result: { steps, time, you, gave, tips, card: false, hash } };
}
/** Seconds of the run in which the person drives: these are measured on the clock of the device. The race: all of it; a full match: TELEOP, and AUTO too for those who drive it themselves. */
export const driven = (cfg, result) => cfg.board === 'race' ? result.time * DT : MATCH.TELEOP + (cfg.auto === DRIVE ? MATCH.AUTO : 0);
/** How fast the run was on its device, 1 = real time. As the page measured it: a changed page could write anything here. */
export const paceOf = rep => rep.real > 0 ? driven(rep.cfg, rep.result) / rep.real : 0;
/** Why a run that is real still does not count, or ''. */
export function refusal(rep, season = 1, r = rep.result) {
  const now = roundOf(rep.cfg.robot, season); if (rep.cfg.round !== now) return rep.cfg.round < now ? 'A new round has begun since this run, because of an update of the game or a new season. Reload the game and drive again.' : 'This run comes from a newer version of the game than the one that checks it. Try again in an hour.';
  if (r.card) return 'A run with a RED CARD does not count.'; if (worth(rep.cfg.board, r) == null) return rep.cfg.board === 'race' ? `The HIVE did not tip ${TIPS} times.` : 'A run needs at least one point.';
  if (!(paceOf(rep) >= PACE)) return `The device played this run in slow motion (${Math.round(100 * paceOf(rep))} % of real speed). That makes driving easier, so it does not count.`; if (paceOf(rep) > 1.05) return 'The clock of this run makes no sense.'; return '';
}

// ---- playing again -------------------------------------------------------------------------------------------------------------
/** env = {RAPIER, fieldData, resolve}. Everything it says about the result comes from this run, nothing from the text. watch(sim) may return a function for after every step (src/replay/make.js). */
export async function rerun(rep, env, watch = null) {
  const cfg = goodCfg(rep.cfg), { robots, seed, options } = setup(cfg, env.fieldData, env.resolve, rep.sim || 1), sim = await createSim({ RAPIER: env.RAPIER, fieldData: env.fieldData, robots, mode: 'match', seed, options });
  try {
    const m = sim.match, me = sim.robots[0], ops = rep.ops; let k = 0, cmd = unpack(pack({})), began = -1; const each = watch?.(sim);
    while (m.phase !== 'post' && sim.steps < MAX_STEPS) {
      for (; k < ops.length && ops[k][0] === sim.steps; k++) { const o = ops[k]; if (o[1] === 's') { if (began < 0) began = sim.steps; m.start(); } else if (o[1] === 'n') m.requestNectar('red'); else cmd = unpack(o[2]); }
      Object.assign(me.cmd, cmd); if (m.phase === 'pre' && (k >= ops.length || sim.steps > 4800)) no('This run never starts.'); sim.step(); if (each) each(); else if (sim.steps % 240 === 0) sim.drainEvents();
    }
    if (m.phase !== 'post') no('This run never ends.'); const result = { ...alone(sim), time: sim.steps - began }, R = rep.result; return { ok: ['steps', 'time', 'you', 'gave', 'tips', 'hash'].every(x => result[x] === R[x]), result };
  } finally { sim.dispose(); }
}
