// Host side of a running match: feeds the other players' sticks into the real simulation and publishes snapshots of it.
import { DT } from '../shared/constants.js';
import { DRIVE } from '../game/autos.js';
import { BotDriver } from '../game/bots.js';
import { DriverStats } from '../ui/stats.js';
import { encodeSnap, decodeInput, packEvent, seqDiff, FLAG, EVENTS, MAX_BALLS } from './codec.js';

export const SNAP_HZ = 30;
const STALE = 0.6, HOT = 0.4, REFRESH = 4, MOVED = 6e-4, EVENT_BYTES = 1100, LATE = 48, WAIT = 14; // LATE: messages remembered for the pace of the inputs, WAIT: steps (58 ms) that a command waits at most longer than half of them need
const fresh = () => ({ seq: 0, cmd: null, at: -9, nectar: null, heard: false, g: 0, last: 0, list: [], late: [], off: null, calm: 0 });
const IDLE = Object.freeze({ fwd: 0, strafe: 0, turn: 0, intake: 0, turret: 0, hood: 0, shoot: false, spin: false, autoAim: false, flower: false, rpmTrim: 0, pilot: false });
const MECH = /^(wheel|intake|path|flywheel|turret|hood)/; // everything else is sent as a raw node angle

export class HostLink {
  /** seats: per robot {local, human}; what a robot does in AUTO stands with the robot (`auto`, game/match.js); send({s,e}) publishes; loaded() true when every driver has the field on screen; hz: snapshots a second; reliable: nothing gets lost on the way, so events go out once */
  constructor(sim, { seats, send, loaded = () => true, now = () => performance.now(), maxWait = 20, hz = SNAP_HZ, reliable = false }) {
    Object.assign(this, { sim, seats, send, loaded, now, maxWait }); this.every = Math.max(4, Math.round(1 / DT / hz)); this.reliable = reliable; this.told = 0; this.fullAt = -1; this.sum = ''; this.seq = 0; this.events = []; this.eid = 0; this.memo = new Map(); this.cursor = 0; this.over = false; this.bytes = 0;
    this.in = seats.map(fresh); this.keep = sim.robots.map(() => ({ ...IDLE }));
    this.extra = sim.robots.map(r => (r.spec.nodes || []).filter(n => !MECH.test(n.source)).map(n => n.node).slice(0, 15));
    this.stats = new DriverStats(sim, sim.robots[0]); this.asked = 0; const emit = sim.emit.bind(sim); sim.emit = (type, data = {}) => { emit(type, data); this.onEvent({ type, t: sim.time, ...data }); };
    const step = sim.step.bind(sim); sim.step = () => { this.before(); step(); this.after(); };
    const start = sim.match.start.bind(sim.match); sim.match.start = () => { if (this.wantStart == null) this.wantStart = this.now(); }; this.realStart = start;
    this.publish();
  }
  /** An input string of the driver of robot i. It says from which step of the driver's own time each command holds; the host works them off in the same rhythm, a little later (`off` steps). So the robot here does what the driver's page has shown. */
  input(i, str) {
    if (!this.seats[i]?.human || this.seats[i].local) return; const d = decodeInput(str); if (!d) return; const q = this.in[i], now = this.sim.steps;
    if (!q.heard) { q.g = d.step; q.last = d.step - 1; } const g = q.g + seqDiff(d.step, q.g & 65535); if (q.heard && g <= q.last && seqDiff(d.seq, q.seq) <= 0) return;
    if (q.heard && seqDiff(d.seq, q.seq) > 0 || !q.heard) { if (q.nectar !== null && d.nectar !== q.nectar) this.sim.match.requestNectar(this.sim.robots[i].alliance); q.nectar = d.nectar; q.seq = d.seq; } q.heard = true; q.g = Math.max(q.g, g); q.at = this.sim.time;
    const L = q.late; L.push({ at: now, by: now - g }); while (L.length > LATE || now - L[0].at > 240) L.shift(); this.pace(q);
    for (const p of [...d.past.map(p => ({ g: g - p.ago, cmd: p.cmd })).reverse(), { g, cmd: d.cmd }]) if (p.g > q.last) { q.list.push(p); q.last = p.g; } if (q.list.length > 40) q.list.splice(0, q.list.length - 40);
  }
  /** How long commands wait here: just enough that nine out of ten are here in time. A bad connection cannot make it long: what comes later than that counts at once. */
  pace(q) {
    const s = q.late.map(x => x.by).sort((a, b) => a - b), mid = s[s.length >> 1], want = Math.min(s[Math.min(s.length - 1, Math.floor(s.length * 0.9))], mid + WAIT); if (q.off === null || Math.abs(want - q.off) > 48 && s.length > 3) { q.off = want; return; }
    if (want > q.off) q.off += Math.min(want - q.off, 1 + Math.floor((want - q.off) / 4)); else if (want < q.off - 1 && ++q.calm > 6) { q.calm = 0; q.off -= 1 + Math.floor((q.off - want) / 6); }
  }
  /** the driver of robot i changed (rejoined after a reload): their counters start again */
  resetInput(i) { this.asked = 3; Object.assign(this.in[i], fresh()); }
  /** nobody drives robot i any more: an AI driver takes over (server) */
  toBot(i, level = 'regional') { const { sim } = this, r = sim.robots[i], s = this.seats[i]; if (!s.human) return; s.human = false; Object.assign(this.keep[i], IDLE); r.controller = 'bot'; const m = sim.match; m.drivers[i] = new BotDriver(sim, r, { level, style: 'offense' }, m); if (m.phase === 'auto' && !m.autos[i]) m.botAuto(i); /* the person drove in AUTO; a routine that runs goes on */ }
  /** and back */
  toHuman(i) { const r = this.sim.robots[i]; this.resetInput(i); if (this.seats[i].human) return; this.seats[i].human = true; r.controller = 'player'; r.bot = null; r.pilot = null; r.cmd.pilot = false; const m = this.sim.match; m.drivers[i] = null; if (m.plan(r) === DRIVE) m.autos[i] = null; }
  before() {
    const { sim } = this; if (this.wantStart != null && sim.match.phase === 'pre' && (this.loaded() || this.now() - this.wantStart > this.maxWait * 1000)) this.realStart();
    sim.robots.forEach((r, i) => {
      if (this.seats[i].local) return; // the UI writes the host's own command
      const q = this.in[i]; while (q.list.length && q.list[0].g + q.off <= sim.steps) q.cmd = q.list.shift().cmd; if (this.seats[i].human) Object.assign(r.cmd, q.cmd && sim.time - q.at < STALE ? q.cmd : IDLE); // silent driver: the robot stops
      else Object.assign(r.cmd, this.keep[i]);                          // an AI robot's command survives whatever the UI wrote to robots[0]
    });
  }
  after() {
    const { sim } = this; sim.robots.forEach((r, i) => { if (!this.seats[i].local && !this.seats[i].human) Object.assign(this.keep[i], r.cmd); });
    if (sim.steps % 12 === 0) this.stats.sample(12 * DT); if (sim.steps % this.every === 0) this.publish();
  }
  onEvent(e) {
    this.stats.event(e);
    const p = packEvent(this.eid + 1, e); if (!p) return; this.eid++; this.events.push(p);
    if (e.type === 'matchEnd') { this.over = true; this.asked = 1; }
  }
  /** Events for this snapshot. What can get lost is said several times: at once in every snapshot, then in every fourth; important ones for longer. */
  eventList() {
    const t = this.sim.time, age = e => t - e[1] / 1000; if (this.reliable) { const l = this.events; this.events = []; return l; } this.events = this.events.filter(e => e[2] === 'matchEnd' || age(e) < (EVENTS[e[2]] < 3 ? 1.6 : 0.7));
    let list = this.events.filter(e => age(e) < 0.11 || (this.seq + e[0]) % 4 === 0), size = JSON.stringify(list).length;
    for (let prio = 3; prio > 1 && size > EVENT_BYTES; prio--) { list = list.filter(e => EVENTS[e[2]] < prio); size = JSON.stringify(list).length; } // shots and intakes go first
    while (size > EVENT_BYTES && list.length > 1) { list = list.slice(1); size = JSON.stringify(list).length; }
    return list;
  }
  /** The score goes along when it changed (four times, for losses) and now and then */
  whole() { const m = this.sim.match, k = JSON.stringify([m.score, m.humans.red.nectarLeft, m.humans.red.allowance, m.humans.red.returned, m.humans.blue.nectarLeft, m.humans.blue.allowance, m.humans.blue.returned, m.phase]); if (k !== this.sum) { this.sum = k; this.fresh = 4; } if (this.seq % 8 === 0 || this.fresh > 0) { this.fresh--; return true; } return false; }
  publish() { const s = encodeSnap(this.snapshot()), e = this.eventList(), n = this.seq; if (this.asked > 0 && (this.reliable || n % 3 === 0) || n % 300 === 0 || this.over && n % 6 === 0) { this.asked--; e.push([0, 0, 'tally', this.stats.tally()]); } this.bytes += s.length; this.send({ s, e }); }
  snapshot() {
    const { sim } = this, m = sim.match, t = sim.time;
    return { seq: ++this.seq, more: this.whole(), t, phase: m.phase, clock: m.clock, elapsed: m.elapsed || 0, score: m.score, humans: m.humans, balls: this.balls(t),
      hives: ['red', 'blue'].map(a => { const h = sim.field.hives[a]; return { angle: h.angle, upSide: h.upSide, tipping: h.state === 'tipping' }; }),
      robots: sim.robots.map((r, i) => { const T = r.telemetry, q = this.in[i], w = r.angvel?.y ?? r.body.angvel().y;
        return { ack: q.heard ? sim.steps - q.off & 65535 : 0, stale: !q.heard || t - q.at >= STALE, x: r.pos.x, y: r.pos.y, z: r.pos.z, q: r.quat, vx: r.vel.x, vz: r.vel.z, wy: w, battery: T.battery, current: T.current, rpm: T.flywheelRPM, target: T.targetRPM, turret: T.turretDeg, hood: T.hoodDeg, intake: r.cmd.intake, err: r.poseErr,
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
