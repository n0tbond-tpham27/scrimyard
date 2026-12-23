// Stands on the page for a simulation that runs in a worker: the same robots, FIELD and match rules, but nothing in it moves by itself. link.js fills it with what the worker sends.
// The classes are the real ones, so everything that asks (display, statistics, FLOWER help, shot preview, analysis, films) gets the same answers. Only the physics library is a dummy.
import { Field } from '../sim/field.js';
import { Robot } from '../sim/robot.js';
import { Match } from '../game/match.js';
import { HumanCrew } from '../game/human.js';
import { BALL } from '../shared/constants.js';
import { read, partsOf } from './state.js';

// Swallows every call that builds or moves a body. As a number it is 0.
const nothing = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'then' || k === Symbol.iterator ? undefined : nothing, set: () => true, apply: () => nothing, construct: () => nothing });
const blank = () => ({ auto: { leave: 0, park: 0, tip: 0 }, tele: { tip: 0, cell: 0, flowerBottom: 0, flower: 0, garden: 0, park: 0 }, tips: 0, tipsAuto: 0, foulsFor: 0, fouls: 0, total: 0, rp: { swarm: false, p1: false, p2: false, win: 0, total: 0 } });

/** What a frame does not change: sent as text, and only when it is different from the last time. */
export const rare = sim => { const m = sim.match, h = p => ({ nectarLeft: p.nectarLeft, allowance: p.allowance, returned: p.returned, queue: p.queue, waiting: p.waiting, by: p.by, entered: p.entered, auto: p.auto }); return { score: m.score, flowers: m.scoring.flowers, result: m.result, red: h(m.humans.red), blue: h(m.humans.blue), tips: [sim.field.hives.red.tips, sim.field.hives.blue.tips], jams: sim.robots.map(r => r.telemetry.jamCause || null), goal: m.autos?.[0]?.goal || '' /* what the player's robot does in AUTO (ui/autoSays.js) */ }; };

/** act(name, ...values): asks the worker for something. */
export function createMirror({ fieldData, robots, mode, options = {}, act }) {
  const list = [], byId = []; let states = [];
  const sim = { RAPIER: nothing, world: nothing, mode, options: { ...options, stage: false }, time: 0, steps: 0, events: [], paused: false, aside: true, rng: () => .5,
    emit(type, data = {}) { this.events.push({ type, t: this.time, ...data }); }, drainEvents() { const e = this.events; this.events = []; return e; },
    ball(id, kind) { let b = byId[id]; if (!b || kind && b.kind !== kind) { const K = BALL[kind || 'pollen'], still = { x: 0, y: 0, z: 0 }; b = byId[id] = { id, kind: kind || 'pollen', r: K.r, m: K.m, on: true, state: 'free', holder: null, pos: { x: 0, y: 0, z: 0 }, quat: { x: 0, y: 0, z: 0, w: 1 }, lastTouched: null, launchedBy: null, launchTime: -1, collider: null }; b.body = { isEnabled: () => b.on, isSleeping: () => !b.on, linvel: () => still, angvel: () => still }; } return b; },
    /** Moments that wait to be taken over, oldest first: [numbers, where they begin]. One step takes one of them, so whoever hooks into step() sees each. */
    feed(l) { states = l; }, get waiting() { return states.length; }, step() { const s = states.shift(); if (s) read(sim, s[0], s[1], parts); }, advance: () => 0,
    /** The balls were taken away and laid out anew: none of the old ones comes back. */
    forgetBalls() { byId.length = list.length = 0; }, dispose() { this.disposed = true; } };
  sim.balls = { list, near(p, r) { return list.filter(b => b.state === 'free' && Math.hypot(b.pos.x - p.x, b.pos.y - p.y, b.pos.z - p.z) <= r); }, staged: k => list.filter(b => b.kind === k && b.state === 'staged'), count: (k, s) => list.filter(b => (!k || b.kind === k) && (!s || b.state === s)).length };
  sim.field = new Field(sim, fieldData); sim.robots = robots.map((r, i) => Object.assign(new Robot(sim, i, r.spec, r), { controller: r.controller || 'idle', bot: r.bot || null, enabled: false, startPose: { x: r.start?.x || 0, z: r.start?.z || 0, yaw: r.start?.yaw || 0 } })); const parts = sim.robots.map(r => partsOf(r.spec));
  const m = sim.match = Object.assign(Object.create(Match.prototype), { sim, opts: { mode, ...options }, mode, log: [], phase: 'pre', clock: 30, elapsed: 0, result: null, half: fieldData.perimeter.inner, scoring: { score: { red: blank(), blue: blank() }, flowers: [] }, drivers: [], autos: [] }); m.humans = new HumanCrew(m);
  m.start = () => { if (m.phase === 'pre') act('start'); }; m.resetField = () => act('reset'); m.skipAuto = () => act('skip'); m.setPhase = () => {}; m.requestNectar = (a, o) => { const ok = m.humans[a].request(o?.force); if (ok) act('nectar', a, !!o?.force); return ok; };
  sim.rare = t => { const d = JSON.parse(t); m.scoring.score = d.score; m.scoring.flowers = d.flowers; m.result = d.result; for (const a of ['red', 'blue']) Object.assign(m.humans[a], d[a]); sim.field.hives.red.tips = d.tips[0]; sim.field.hives.blue.tips = d.tips[1]; m.autos = d.goal ? [{ goal: d.goal }] : []; d.jams.forEach((j, i) => { sim.robots[i].telemetry.jamCause = j; }); };
  return sim;
}
