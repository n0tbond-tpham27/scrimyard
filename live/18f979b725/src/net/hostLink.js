// Host side of a running match: feeds the other players' sticks into the real simulation and publishes snapshots of it.
import { DT } from '../shared/constants.js';
import { makeAuto } from '../game/autos.js';
import { BotDriver } from '../game/bots.js';
import { encodeSnap, decodeInput, packEvent, seqDiff, FLAG, EVENTS, MAX_BALLS } from './codec.js';

export const SNAP_HZ = 20;
const EVERY = Math.round(1 / DT / SNAP_HZ), STALE = 0.6, HOT = 0.4, REFRESH = 4, MOVED = 6e-4, EVENT_KEEP = 1.1, EVENT_BYTES = 1100;
const IDLE = Object.freeze({ fwd: 0, strafe: 0, turn: 0, intake: 0, turret: 0, hood: 0, shoot: false, spin: false, autoAim: false, flower: false, rpmTrim: 0, pilot: false });
const MECH = /^(wheel|intake|path|flywheel|turret|hood)/; // everything else is sent as a raw node angle

export class HostLink {
  /** seats: per robot {local, human, auto}; send({s,e}) publishes; loaded() true when every driver has the field on screen */
  constructor(sim, { seats, send, loaded = () => true, now = () => performance.now(), maxWait = 20 }) {
    Object.assign(this, { sim, seats, send, loaded, now, maxWait }); this.seq = 0; this.events = []; this.eid = 0; this.memo = new Map(); this.cursor = 0; this.over = false; this.bytes = 0;
    this.in = seats.map(() => ({ seq: 0, cmd: null, at: -9, first: 0, nectar: null, heard: false })); this.keep = sim.robots.map(() => ({ ...IDLE }));
    this.extra = sim.robots.map(r => (r.spec.nodes || []).filter(n => !MECH.test(n.source)).map(n => n.node).slice(0, 15));
    const emit = sim.emit.bind(sim); sim.emit = (type, data = {}) => { emit(type, data); this.onEvent({ type, t: sim.time, ...data }); };
    const step = sim.step.bind(sim); sim.step = () => { this.before(); step(); this.after(); };
    const start = sim.match.start.bind(sim.match); sim.match.start = () => { if (this.wantStart == null) this.wantStart = this.now(); }; this.realStart = start;
    this.publish();
  }
  /** newest input string of the driver of robot i (from their presence) */
  input(i, str) {
    if (!this.seats[i]?.human || this.seats[i].local) return; const d = decodeInput(str); if (!d) return; const q = this.in[i];
    if (q.heard && seqDiff(d.seq, q.seq) <= 0) return;
    q.heard = true; q.seq = d.seq; q.cmd = d.cmd; q.at = this.sim.time;
    if (q.nectar !== null && d.nectar !== q.nectar) this.sim.match.requestNectar(this.sim.robots[i].alliance); q.nectar = d.nectar;
  }
  /** the driver of robot i changed (rejoined after a reload): their counters start again */
  resetInput(i) { Object.assign(this.in[i], { seq: 0, cmd: null, at: -9, nectar: null, heard: false }); }
  /** nobody drives robot i any more: an AI driver takes over (server) */
  toBot(i, level = 'regional') { const { sim } = this, r = sim.robots[i], s = this.seats[i]; if (!s.human) return; s.human = false; Object.assign(this.keep[i], IDLE); r.controller = 'bot'; sim.match.drivers[i] = new BotDriver(sim, r, { level, style: 'offense' }, sim.match); }
  /** and back */
  toHuman(i) { const r = this.sim.robots[i]; this.resetInput(i); if (this.seats[i].human) return; this.seats[i].human = true; r.controller = 'player'; r.bot = null; r.pilot = null; r.cmd.pilot = false; this.sim.match.drivers[i] = null; }
  before() {
    const { sim } = this; if (this.wantStart != null && sim.match.phase === 'pre' && (this.loaded() || this.now() - this.wantStart > this.maxWait * 1000)) this.realStart();
    sim.robots.forEach((r, i) => {
      if (this.seats[i].local) return; // the UI writes the host's own command
      const q = this.in[i]; if (this.seats[i].human) Object.assign(r.cmd, q.cmd && sim.time - q.at < STALE ? q.cmd : IDLE); // silent driver: the robot stops
      else Object.assign(r.cmd, this.keep[i]);                          // an AI robot's command survives whatever the UI wrote to robots[0]
    });
  }
  after() {
    const { sim } = this; sim.robots.forEach((r, i) => { if (!this.seats[i].local && !this.seats[i].human) Object.assign(this.keep[i], r.cmd); });
    if (sim.steps % EVERY === 0) this.publish();
  }
  onEvent(e) {
    if (e.type === 'phase' && e.phase === 'auto') this.seats.forEach((s, i) => { if (s.human && s.auto) { try { this.sim.match.autos[i] = makeAuto(s.auto, this.sim, this.sim.robots[i]); } catch {} } });
    const p = packEvent(this.eid + 1, e); if (!p) return; this.eid++; this.events.push(p);
    if (e.type === 'matchEnd') this.over = true;
  }
  eventList() {
    const t = this.sim.time; this.events = this.events.filter(e => t - e[1] / 1000 < EVENT_KEEP || (e[2] === 'matchEnd'));
    let list = this.events, size = JSON.stringify(list).length;
    for (let prio = 3; prio > 1 && size > EVENT_BYTES; prio--) { list = list.filter(e => EVENTS[e[2]] < prio); size = JSON.stringify(list).length; } // shots and intakes go first
    while (size > EVENT_BYTES && list.length > 1) { list = list.slice(1); size = JSON.stringify(list).length; }
    return list;
  }
  publish() { const s = encodeSnap(this.snapshot()), e = this.eventList(); this.bytes += s.length; this.send({ s, e }); }
  snapshot() {
    const { sim } = this, m = sim.match, t = sim.time;
    return { seq: ++this.seq, t, phase: m.phase, clock: m.clock, elapsed: m.elapsed || 0, score: m.score, humans: m.humans, balls: this.balls(t),
      hives: ['red', 'blue'].map(a => { const h = sim.field.hives[a]; return { angle: h.angle, upSide: h.upSide, tipping: h.state === 'tipping' }; }),
      robots: sim.robots.map((r, i) => { const T = r.telemetry, q = this.in[i], w = r.angvel?.y ?? r.body.angvel().y;
        return { ack: q.seq, age: q.heard ? t - q.at : 99, x: r.pos.x, y: r.pos.y, z: r.pos.z, q: r.quat, vx: r.vel.x, vz: r.vel.z, wy: w, battery: T.battery, current: T.current, rpm: T.flywheelRPM, target: T.targetRPM, turret: T.turretDeg, hood: T.hoodDeg, intake: r.cmd.intake,
          flags: (r.enabled ? FLAG.enabled : 0) | (T.ready ? FLAG.ready : 0) | (T.jam ? FLAG.jam : 0) | (T.over ? FLAG.over : 0) | (T.aim.locked ? FLAG.locked : 0) | (T.aim.inRange ? FLAG.inRange : 0) | (T.brownout ? FLAG.brownout : 0) | (T.aim.solution ? FLAG.solving : 0), reason: T.aim.solution?.reason || 'ok',
          wheels: T.wheels.slice(0, 15).map(x => x.omega), extra: this.extra[i].map(n => T.mech[n] || 0) }; }) };
  }
  /** Moving or just-changed balls, repeated for a while so one lost message does not matter, plus a rolling refresh of the resting ones for newcomers. */
  balls(t) {
    const out = [], rest = [];
    for (const b of this.sim.balls.list) {
      if (b.id >= MAX_BALLS) continue; let { x, y, z } = b.pos; const who = b.state === 'held' ? b.holder : b.launchedBy;
      if (b.state === 'held') { const l = this.sim.robots[b.holder].toLocal(x, y, z); x = l[0]; y = l[1]; z = l[2]; }
      let m = this.memo.get(b.id); const key = b.state + '/' + who + '/' + b.kind, eps = b.state === 'held' ? 4e-3 : MOVED, moved = !m || m.key !== key || Math.abs(m.x - x) + Math.abs(m.y - y) + Math.abs(m.z - z) > eps;
      if (!m) this.memo.set(b.id, m = {}); if (moved) { m.x = x; m.y = y; m.z = z; m.key = key; m.hot = t + HOT; }
      (moved || t < m.hot ? out : rest).push({ id: b.id, state: b.state, kind: b.kind, who, x, y, z, rest: !moved });
    }
    for (let i = 0; i < REFRESH && rest.length; i++) out.push(rest.splice(this.cursor++ % rest.length, 1)[0]);
    return out;
  }
  /** end the match now, scored as it stands */
  finish() { const m = this.sim.match; if (m.phase !== 'post' && m.mode !== 'practice') { m.finish(); this.publish(); } }
}
