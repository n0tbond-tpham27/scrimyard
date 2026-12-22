// Stress tester: sim factory, invariant checker, input generators. Independent of src/game on purpose (own recount of the score).
import fs from 'node:fs'; import RAPIER from 'rapier';
import * as FieldMod from '../src/sim/field.js'; const { startPoseFor } = FieldMod;
import { createSim } from '../src/sim/engine.js'; import { DT, GROUP } from '../src/shared/constants.js';
export { DT, RAPIER };
const url = p => new URL('../' + p, import.meta.url), J = p => JSON.parse(fs.readFileSync(url(p)));
export const field = J('assets/field/field.json');
const isO = v => v && typeof v === 'object' && !Array.isArray(v), merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isO(b[k]) && isO(o[k]) ? merge(o[k], b[k]) : b[k]; return o; };
/** every robot spec the garage offers; withPath: also apply assets/robots/<id>.path.json; variants are added as id/variant */
export function loadSpecs(withPath = true) {
  const out = {};
  for (const f of fs.readdirSync(url('assets/robots')).sort()) { if (!f.endsWith('.json') || f === 'index.json' || f.endsWith('.path.json')) continue;
    let s; try { s = J('assets/robots/' + f); } catch (e) { console.log('SPEC UNREADABLE', f, e.message); continue; } if (!s.drive || !s.shooter) continue;
    const pf = 'assets/robots/' + s.id + '.path.json'; if (withPath && fs.existsSync(url(pf))) { try { s = merge(s, J(pf)); } catch (e) { console.log('PATH UNREADABLE', pf, e.message); } }
    out[s.id] = s; for (const v of s.variants || []) if (v.patch) out[s.id + '/' + v.id] = { ...merge(s, v.patch), id: s.id, variant: v.id }; }
  return out;
}
export const rngOf = a => () => { a |= 0; a = a + 0x9E3779B9 | 0; let t = a ^ a >>> 16; t = Math.imul(t, 0x21f0aaad); t ^= t >>> 15; t = Math.imul(t, 0x735a2d97); return ((t ^ t >>> 15) >>> 0) / 4294967296; };
export const startOf = (a, s, spec) => { if (startPoseFor && spec) return startPoseFor(field, a, s, spec); const p = field.startPoses.find(p => p.alliance === a && p.slot === s); return { x: p.x, z: p.z, yaw: p.yaw }; };
export async function mk(robots, { mode = 'practice', seed = 1, options = {} } = {}) {
  return createSim({ RAPIER, fieldData: field, mode, seed, options, robots: robots.map(r => ({ controller: 'player', ...r, start: r.start || startOf(r.alliance, r.slot, r.spec) })) });
}
const V = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), sp = v => Math.hypot(v.x, v.y, v.z), num = Number.isFinite;

/** Runs after sim.step(); collects failures {sig,t,msg}. sig is de-duplicated, n counts repeats. */
export class Checker {
  constructor(sim, { every = 12, pollen = null, scores = true } = {}) {
    Object.assign(this, { sim, every, n: 0, fails: new Map(), pollen: pollen ?? 40, scores, timers: new Map(), pv: null, phases: [], clock: Infinity, fouls: [], ev: {}, lastEv: -1, rest: [], maxStep: 0, info: {} });
    const R = RAPIER; this.shapes = {}; for (const k of ['pollen', 'nectarRed', 'nectarBlue']) { const r = k === 'pollen' ? 0.0355 : 0.0457; this.shapes[k] = new R.Ball(r - 0.005); }
    this.names = new Map(); const F = sim.field; this.names.set(F.tile.handle, 'tile'); for (const k in F.walls) this.names.set(F.walls[k].handle, 'wall-' + k); F.frameColliders.forEach((c, i) => this.names.set(c.handle, 'frame' + i));
    for (const a of ['red', 'blue']) F.hives[a].colliders.forEach((c, i) => this.names.set(c.handle, 'hive-' + a + i));
    sim.robots.forEach((r, i) => r.colliders.forEach((c, k) => this.names.set(c.handle, 'robot' + i + ':' + k)));
    this.q = { x: 0, y: 0, z: 0, w: 1 };
  }
  fail(sig, msg) { const f = this.fails.get(sig); if (f) { f.n++; f.last = +this.sim.time.toFixed(2); } else this.fails.set(sig, { sig, t: +this.sim.time.toFixed(3), msg, n: 1 }); }
  /** condition must hold for `sec` before it is a failure */
  hold(key, on, sec, sig, msg) { if (!on) { this.timers.delete(key); return; } const t0 = this.timers.get(key); if (t0 === undefined) this.timers.set(key, this.sim.time); else if (this.sim.time - t0 > sec) this.fail(sig, typeof msg === 'function' ? msg() : msg); }
  events() { for (const e of this.sim.events) { if (e.__f) continue; Object.defineProperty(e, '__f', { value: 1, enumerable: false });
    this.ev[e.type] = (this.ev[e.type] || 0) + 1; if (e.type === 'humanNectar' || e.type === 'ballReturned') (this.fresh ||= new Map()).set(e.ball, e.t); if (e.type === 'foul' || e.type === 'warning') { this.fouls.push(e); const same = this.fouls.filter(x => x.rule === e.rule && x.robot === e.robot && x.type === e.type && e.t - x.t < 2); if (same.length > 2) this.fail(`foul-spam:${e.rule}`, `${same.length} ${e.type}s ${e.rule} by robot ${e.robot} within 2 s: ${e.text}`); if (!e.alliance) this.fail('foul-noalliance:' + e.rule, JSON.stringify(e)); if (e.type === 'foul' && (!num(e.points) || !e.text)) this.fail('foul-bad', JSON.stringify(e)); }
    for (const k in e) if (typeof e[k] === 'number' && Number.isNaN(e[k])) this.fail('event-nan:' + e.type + '.' + k, JSON.stringify(e)); } }
  step() {
    const { sim } = this, M = sim.match; this.n++; this.events();
    // per step: speed spikes
    const pv = this.pv; this.pv = sim.robots.map(r => ({ x: r.vel.x, y: r.vel.y, z: r.vel.z, wx: r.angvel.x, wy: r.angvel.y, wz: r.angvel.z }));
    if (pv && !this.skip) sim.robots.forEach((r, i) => { const d = Math.hypot(r.vel.x - pv[i].x, r.vel.y - pv[i].y, r.vel.z - pv[i].z), s = sp(r.vel);
      const gain = s - Math.hypot(pv[i].x, pv[i].y, pv[i].z); if (gain > (this.near(r) === 'robot' ? 1.6 : 0.7)) this.fail('robot-spike:' + this.near(r), `robot ${i} ${r.spec.id} gained ${gain.toFixed(2)} m/s in one step (v ${s.toFixed(2)}, dv ${d.toFixed(2)}) at ${P(r.pos)}`);
      if (s > 4) this.fail('robot-overspeed', `robot ${i} ${r.spec.id} ${s.toFixed(1)} m/s at ${P(r.pos)}`); if (r.vel.y > 1.2) this.fail('robot-launched', `robot ${i} ${r.spec.id} vy ${r.vel.y.toFixed(2)} at ${P(r.pos)}`);
      if (Math.hypot(r.angvel.x, r.angvel.y, r.angvel.z) > 25) this.fail('robot-spin', `robot ${i} ${r.spec.id} w ${Math.hypot(r.angvel.x, r.angvel.y, r.angvel.z).toFixed(0)}`); });
    this.skip = false;
    // clock and phases
    if (M.phase !== this.phases.at(-1)?.p) { this.phases.push({ p: M.phase, t: sim.time }); this.clock = M.clock; } else { if (M.clock > this.clock + 1e-9) this.fail('clock-up', `clock rose ${this.clock}->${M.clock} in ${M.phase}`); this.clock = M.clock; }
    if (Number.isNaN(M.clock) || M.clock < -0.01) this.fail('clock-bad', String(M.clock));
    if (this.n % this.every) return; this.deep();
  }
  near(r) { const x = Math.abs(r.pos.x), z = Math.abs(r.pos.z); const o = this.sim.robots.find(o => o !== r && Math.hypot(o.pos.x - r.pos.x, o.pos.z - r.pos.z) < 0.6); return o ? 'robot' : x > 1.4 || z > 1.4 ? 'wall/flower' : x < 1 && z < 0.9 ? 'frame' : 'open'; }
  deep() {
    const { sim } = this, B = sim.balls, W = sim.world, t = sim.time, held = new Map(), cnt = {}, seen = new Set();
    sim.robots.forEach((r, i) => { for (const b of r.held) { if (held.has(b)) this.fail('ball-held-twice', `ball ${b.id} robots ${held.get(b)} and ${i}`); held.set(b, i); if (!B.list.includes(b)) this.fail('held-ghost', `robot ${i} holds ball ${b.id} that is not in the list`); }
      if (r.held.length > Math.min(4, r.spec.path.capacity)) this.fail('over-capacity', `robot ${i} ${r.spec.id} holds ${r.held.length}`); if (r.held.length !== r.itemCount) this.fail('held-desync', `robot ${i} held ${r.held.length} items ${r.itemCount}`); });
    for (const b of B.list) {
      cnt[b.kind] = (cnt[b.kind] || 0) + 1; if (seen.has(b.id)) this.fail('dup-id', 'ball id ' + b.id); seen.add(b.id);
      if (!['free', 'held', 'staged', 'out'].includes(b.state)) this.fail('ball-state', b.state);
      const p = b.pos, tag = `${b.kind}#${b.id}`; if (!(num(p.x) && num(p.y) && num(p.z) && num(b.quat.w) && num(b.quat.x))) { this.fail('nan-ball', tag + ' ' + b.state); continue; }
      if ((b.state === 'held') !== held.has(b)) this.fail('held-mismatch:' + b.state, `${tag} state ${b.state} holder ${b.holder} but in robot ${held.get(b)}`); if (b.state === 'held') { if (b.holder !== held.get(b)) this.fail('holder-wrong', `${tag} holder ${b.holder} vs ${held.get(b)}`); if (b.body.isEnabled()) this.fail('held-enabled', tag); const r = sim.robots[b.holder]; if (r && Math.hypot(p.x - r.pos.x, p.z - r.pos.z) > 0.6) this.fail('held-far', `${tag} ${Math.hypot(p.x - r.pos.x, p.z - r.pos.z).toFixed(2)} m from robot ${b.holder} ${r.spec.id}`); continue; }
      if (b.state === 'staged') { if (b.kind === 'pollen') this.fail('pollen-staged', tag); if (Math.abs(p.x) < 1.8) this.fail('staged-infield', tag + P(p)); continue; }
      if (b.state === 'free' && !b.body.isEnabled()) this.fail('free-disabled', tag + ' free but body disabled');
      if (b.state === 'out') { if (Math.max(Math.abs(p.x), Math.abs(p.z)) < 1.74) this.hold('oi' + b.id, true, 0.5, 'out-but-inside', `${tag} state out but lies inside at ${P(p)}`); else this.timers.delete('oi' + b.id); this.hold('out' + b.id, b.kind === 'pollen' || sim.match.phase === 'teleop', 25, 'ball-out-long:' + (b.kind === 'pollen' ? 'pollen' : 'nectar'), () => `${tag} out for 25 s at ${P(p)} phase ${sim.match.phase} humans ${JSON.stringify(sim.match.humans[b.kind === 'nectarBlue' ? 'blue' : 'red'].waiting)}`); if (p.y < -0.05) this.fail('out-under-floor', tag + P(p)); continue; } this.timers.delete('out' + b.id);
      const v = b.body.linvel(), s = sp(v); if (s > 20) this.fail('ball-fast', `${tag} ${s.toFixed(1)} m/s ${P(p)}`);
      const inside = Math.max(Math.abs(p.x), Math.abs(p.z)) < 1.79; if (p.y < b.r - 0.02 && inside) this.hold('uf' + b.id, true, 0.3, 'ball-in-floor', () => `${tag} y ${p.y.toFixed(3)} ${P(p)}`); else this.timers.delete('uf' + b.id);
      if (b.body.isSleeping() && this.sleepOk?.has(b)) continue;
      // deep overlap: 5 mm smaller sphere still intersects a solid
      let hits = null; W.intersectionsWithShape(p, this.q, this.shapes[b.kind], c => { (hits ||= []).push(c); return true; }, undefined, (2 << 16) | 13, b.collider);
      const dep = new Map(); if (hits) for (const c of hits) { const n = this.names.get(c.handle) || 'static' + c.handle; if (n[0] === 'r' && sim.robots[+n[5]]._pass.some(q => q.ball === b)) continue; const k = b.collider.contactCollider(c, 0), d = k ? -k.distance : 0; if (d > (dep.get(n) || 0)) dep.set(n, d); }
      let wn = '', wd = 0; for (const [n, d] of dep) if (d > wd) { wd = d; wn = n; } const kd = wn.replace(/\d+$/, '').replace(/^robot\d:?/, 'robot'), txt = () => `${tag} ${(wd * 1000).toFixed(0)} mm inside ${wn}${wn[0] === 'r' ? ' ' + sim.robots[+wn[5]].spec.id : ''} at ${P(p)} v ${s.toFixed(2)} all ${[...dep].map(([n, d]) => n + ' ' + (d * 1000).toFixed(0)).join(',')}`;
      this.hold('in' + b.id, wd > 0.008, 0.5, 'ball-in:' + kd, txt); this.hold('id' + b.id, wd > 0.025, 0.12, 'ball-deep:' + kd, txt); this.info.maxDepth = Math.max(this.info.maxDepth || 0, wd);
      // floating: slow, off the floor, nothing touching
      let touching = false; if (s < 0.05 && p.y > b.r + 0.015) W.contactPairsWith(b.collider, c => { touching = true; }); else touching = true;
      this.hold('fl' + b.id, !touching, 0.4, 'ball-floating', () => `${tag} hangs at ${P(p)} sleeping=${b.body.isSleeping()} phase ${sim.match.phase}`);
    }
    if (cnt.pollen !== this.pollen) this.fail('count-pollen', `${cnt.pollen} POLLEN, expected ${this.pollen}`); if (cnt.nectarRed !== 8 || cnt.nectarBlue !== 8) this.fail('count-nectar', JSON.stringify(cnt));
    this.robots(held); this.hives(); if (this.scores) this.recount();
    if (W.bodies.len() !== B.list.length + sim.robots.length + 5) this.info.bodies = W.bodies.len() - B.list.length - sim.robots.length;
  }
  robots() {
    const { sim } = this, t = sim.time, W = sim.world;
    sim.robots.forEach((r, i) => {
      const id = r.spec.id, p = r.pos, T = r.telemetry; for (const o of [p, r.vel, r.quat, r.angvel]) for (const k in o) if (!num(o[k])) return this.fail('nan-robot', id + ' ' + k);
      for (const k of ['battery', 'current', 'speed', 'flywheelRPM', 'targetRPM', 'hoodDeg', 'turretDeg']) if (!num(T[k])) this.fail('nan-telemetry:' + k, id + ' ' + T[k]); for (const k in T.mech) if (!num(T.mech[k])) this.fail('nan-mech', id + ' ' + k); if (!num(T.aim.yawError)) this.fail('nan-aim', id);
      for (const w of T.wheels) if (!num(w.angle) || !num(w.load)) this.fail('nan-wheel', id);
      const m = Math.max(Math.abs(p.x), Math.abs(p.z)); if (m > 1.75) this.fail('robot-out-of-field', `robot ${i} ${id} ${P(p)}`);
      const up = r.R[4], near = this.near(r);
      this.hold('flip' + i, up < 0.5, 0.1, 'robot-flipped:' + near, () => `robot ${i} ${id} flipped at ${P(p)}`);
      this.hold('tilt' + i, up < 0.985 && up >= 0.5, 1.0, 'robot-tilted:' + near, () => `robot ${i} ${id} tilted ${(Math.acos(up) * 57.3).toFixed(0)} deg for 1 s at ${P(p)} yaw ${r.yaw.toFixed(2)} cmd ${C(r.cmd)}`);
      this.hold('climb' + i, p.y > 0.02, 0.6, 'robot-climb:' + near, () => `robot ${i} ${id} y ${p.y.toFixed(3)} for 0.6 s at ${P(p)} up ${up.toFixed(3)}`);
      if (p.y < -0.03) this.fail('robot-sunk', `robot ${i} ${id} y ${p.y.toFixed(3)}`);
      // jitter: no command for a second and nobody touching, still moving
      const c = r.enabled ? r.cmd : {}, idle = !(c.fwd || c.strafe || c.turn || c.shoot || c.autoAim || c.spin || c.flower || c.intake), other = sim.robots.some(o => o !== r && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < 0.75);
      const jit = idle && !other && (sp(r.vel) > 0.02 || Math.abs(r.angvel.y) > 0.06 || Math.hypot(r.angvel.x, r.angvel.z) > 0.15); this.hold('idle' + i, jit && up > 0.9, 2.0, 'robot-jitter:' + near, () => `robot ${i} ${id} idle 2 s but v ${sp(r.vel).toFixed(3)} w ${r.angvel.y.toFixed(3)} at ${P(p)}`);
      // penetration with statics and other robots
      let worst = 0, who = '';
      for (const a of r.colliders) W.contactPairsWith(a, b => { const nb = this.names.get(b.handle); if (b.parent()?.isDynamic() && !(nb && nb[0] === 'r')) return; if (nb === 'robot' + i) return; const k = a.contactCollider(b, 0); if (k && k.distance < worst) { worst = k.distance; who = nb || 'static' + b.handle; } });
      const kind = who.replace(/\d+$/, '').replace(/^robot\d:?/, 'robot'); this.hold('pen' + i, worst < -0.012, 0.25, 'robot-penetration:' + kind, () => `robot ${i} ${id} ${(-worst * 1000).toFixed(0)} mm into ${who} for 0.25 s at ${P(p)} cmd ${C(r.cmd)}`);
      if (worst < -0.05) this.fail('robot-deep:' + kind, `robot ${i} ${id} ${(-worst * 1000).toFixed(0)} mm into ${who} at ${P(p)}`);
    });
  }
  hives() { for (const a of ['red', 'blue']) { const h = this.sim.field.hives[a]; if (!num(h.angle)) return this.fail('nan-hive', a); if (Math.abs(h.angle) > 33 * Math.PI / 180) this.fail('hive-overtravel', `${a} ${(h.angle * 57.3).toFixed(1)} deg`);
    this.hold('tip' + a, h.state === 'tipping', 5, 'hive-hung', () => `${a} HIVE tipping for 5 s, angle ${(h.angle * 57.3).toFixed(1)}`); const o = h.body.translation(); if (V(o, h.pivot) > 0.01) this.fail('hive-off-pivot', `${a} ${V(o, h.pivot).toFixed(3)} m`); } }
  /** own reading of manual 10.5 from raw positions */
  count() {
    const { sim } = this, out = { red: {}, blue: {} }, free = sim.balls.list.filter(b => b.state === 'free'), play = sim.balls.list.filter(b => b.state === 'free' || b.state === 'held');
    for (const a of ['red', 'blue']) { const h = sim.field.hives[a], q = h.body.rotation(), H = field.hive, C = H.cell, P = H.pivot[a], ang = 2 * Math.atan2(q.x, q.w), c = Math.cos(-ang), s = Math.sin(-ang), up = ang < 0 ? 1 : -1; let n = 0;
      for (const b of free) { const y = b.pos.y - P[1], z = b.pos.z - P[2], ly = y * c - z * s, lz = (y * s + z * c) * up; if (Math.abs(b.pos.x - P[0]) < C.xHalf && lz > C.zBack - 0.01 && lz < C.zOpen && ly > C.yFloor && ly < C.yRidge) n++; } out[a].cell = h.state === 'tipping' ? 0 : 2 * n;
      const g = field.zones.garden[a]; out[a].garden = play.filter(b => { const dx = b.pos.x - Math.min(g.maxX, Math.max(g.minX, b.pos.x)), dz = b.pos.z - Math.min(g.maxZ, Math.max(g.minZ, b.pos.z)); return Math.hypot(dx, dz) < b.r; }).length; out[a].flower = 0; out[a].flowerBottom = 0; }
    for (const f of field.flowers) { const col = free.filter(b => Math.hypot(b.pos.x - f.pos[0], b.pos.z - f.pos[2]) < 0.05 && b.pos.y + b.r > field.flower.scoring.y[0] && b.pos.y - b.r < field.flower.scoring.y[1]).sort((a, b) => a.pos.y - b.pos.y), nec = col.filter(b => b.kind !== 'pollen'); if (!nec.length) continue; const al = b => b.kind === 'nectarRed' ? 'red' : 'blue'; out[al(nec[0])].flowerBottom += 5; out[al(nec.at(-1))].flower += 2 * col.length; }
    return out;
  }
  recount() {
    const M = this.sim.match, S = M.score; for (const a of ['red', 'blue']) { const s = S[a], sum = s.auto.leave + s.auto.park + s.auto.tip + s.tele.tip + s.tele.cell + s.tele.flowerBottom + s.tele.flower + s.tele.garden + s.tele.park + s.foulsFor; if (s.total !== sum && M.lateTick % 24 === 0) this.fail('score-sum', `${a} total ${s.total} parts ${sum}`); if ((s.auto.tip + s.tele.tip) !== 20 * s.tips) this.fail('score-tips', `${a} ${s.tips} tips`); if (s.tips !== this.sim.field.hives[a].tips) this.hold('tipc' + a, true, 0.2, 'tips-mismatch', () => `${a} scored ${s.tips} hive counted ${this.sim.field.hives[a].tips}`); else this.timers.delete('tipc' + a); }
    const fin = M.phase === 'post'; if (!['teleop', 'practice', 'settle'].includes(M.phase) && !fin) return; if (!fin && M.lateTick % 24) return; if (fin && this.finDone) return; if (fin) this.finDone = true;
    const c = this.count(); for (const a of ['red', 'blue']) for (const k of ['cell', 'garden', 'flower', 'flowerBottom']) { const d = S[a].tele[k] - c[a][k]; if (fin ? d !== 0 : false) this.fail('recount-final:' + k, `${a} ${k}: game ${S[a].tele[k]} recount ${c[a][k]}`); else this.hold('rc' + a + k, d !== 0, 0.5, 'recount:' + k, () => `${a} ${k}: game ${S[a].tele[k]} recount ${c[a][k]}`); }
  }
  /** call when everything should be at rest: where do balls lie that are not on the tiles, in a CELL, a FLOWER or a robot? */
  resting() { const { sim } = this, F = sim.field, out = []; for (const b of sim.balls.list) if (b.state === 'free' && b.pos.y > b.r + 0.03 && sp(b.body.linvel()) < 0.05 && !['red', 'blue'].some(a => F.hives[a].inCell(b.pos, 1) || F.hives[a].inCell(b.pos, -1)) && !F.flowers.some(f => Math.hypot(b.pos.x - f.pos.x, b.pos.z - f.pos.z) < 0.055)) { const r = sim.robots.findIndex(r => Math.hypot(r.pos.x - b.pos.x, r.pos.z - b.pos.z) < 0.35 && b.pos.y < 0.8); out.push(`${b.kind}#${b.id}${P(b.pos)}${r >= 0 ? ' on robot ' + r + ' ' + sim.robots[r].spec.id : ''}`); } return out; }
  done() { const M = this.sim.match; if (M.mode === 'match') { const want = ['pre', 'auto', 'transition', 'teleop', 'settle', 'post'], got = this.phases.map(p => p.p); const g = got[0] === 'pre' ? got : ['pre', ...got]; if (g.some((p, i) => p !== want[i])) this.fail('phase-order', got.join('>')); const at = p => this.phases.find(x => x.p === p)?.t; for (const [a, b, d] of [['auto', 'transition', 30], ['transition', 'teleop', 8], ['teleop', 'settle', 120]]) if (at(a) !== undefined && at(b) !== undefined && Math.abs(at(b) - at(a) - d) > 0.02) this.fail('phase-length', `${a} lasted ${(at(b) - at(a)).toFixed(3)}`); }
    return [...this.fails.values()]; }
}
export const P = p => `(${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)})`, C = c => Object.entries(c || {}).filter(([, v]) => v).map(([k, v]) => k + ':' + (typeof v === 'number' ? v.toFixed(2) : v)).join(' ') || 'none';
/** order-sensitive hash of the whole physical state */
export function stateHash(sim) { let h = 2166136261 | 0; const f = new Float64Array(1), u = new Uint32Array(f.buffer), add = x => { f[0] = x; h = Math.imul(h ^ u[0], 16777619); h = Math.imul(h ^ u[1], 16777619); }; for (const b of sim.balls.list) { add(b.pos.x); add(b.pos.y); add(b.pos.z); add(b.state.length); } for (const r of sim.robots) { add(r.pos.x); add(r.pos.y); add(r.pos.z); add(r.yaw); add(r.telemetry.battery); add(r.held.length); } add(sim.field.hives.red.angle); add(sim.field.hives.blue.angle); add(sim.match.score.red.total); add(sim.match.score.blue.total); return (h >>> 0).toString(16); }

// ---- input generators: cmd(robot, t) writes robot.cmd each step -------------------------------------------------------------
export const INPUTS = {
  /** believable but reckless driver: holds random sticks for 0.1..1.5 s */
  wild: rnd => { let until = 0, c = {}; return (r, t) => { if (t >= until) { until = t + 0.1 + rnd() * 1.4; const a = () => rnd() < 0.3 ? 0 : rnd() < 0.5 ? Math.sign(rnd() - 0.5) : rnd() * 2 - 1; c = { fwd: a(), strafe: a(), turn: a() * (rnd() < 0.5 ? 0.3 : 1), intake: rnd() < 0.6 ? 1 : rnd() < 0.3 ? -1 : 0, shoot: rnd() < 0.4, spin: rnd() < 0.3, autoAim: rnd() < 0.6, turret: rnd() < 0.2 ? a() : 0, hood: rnd() < 0.2 ? a() : 0, flower: rnd() < 0.3, rpmTrim: rnd() < 0.1 ? a() : 0 }; } Object.assign(r.cmd, c); }; },
  /** every command flips each step */
  toggle: rnd => { let k = 0; return r => { k++; const s = k & 1 ? 1 : -1; Object.assign(r.cmd, { fwd: s, strafe: -s, turn: s, intake: s, shoot: !!(k & 1), spin: !(k & 1), autoAim: !!(k & 2), turret: s, hood: -s, flower: !!(k & 4), rpmTrim: s }); }; },
  allon: () => r => Object.assign(r.cmd, { fwd: 1, strafe: 1, turn: 1, intake: 1, shoot: true, spin: true, autoAim: true, turret: 1, hood: 1, flower: true, rpmTrim: 1 }),
  garbage: rnd => { const G = [NaN, undefined, null, Infinity, -Infinity, 1e300, -1e9, '1', 'x', {}, [], true, false, 0, 1]; return r => { if (rnd() < 0.05) for (const k of ['fwd', 'strafe', 'turn', 'intake', 'shoot', 'spin', 'autoAim', 'turret', 'hood', 'flower', 'rpmTrim']) r.cmd[k] = G[Math.floor(rnd() * G.length)]; }; },
  /** ram straight ahead / backwards / sideways into whatever is there for seconds */
  ram: rnd => { let until = 0, c = {}; return (r, t) => { if (t >= until) { until = t + 1.5 + rnd() * 3; const q = rnd(); c = { fwd: q < 0.4 ? 1 : q < 0.7 ? -1 : 0, strafe: q >= 0.7 ? (rnd() < 0.5 ? 1 : -1) : 0, turn: rnd() < 0.3 ? (rnd() - 0.5) * 2 : 0, intake: 1, shoot: rnd() < 0.3, autoAim: rnd() < 0.3, flower: rnd() < 0.5 }; } Object.assign(r.cmd, c); }; },
  idle: () => r => Object.assign(r.cmd, { fwd: 0, strafe: 0, turn: 0, intake: 0, shoot: false, spin: false, autoAim: false, turret: 0, hood: 0, flower: false, rpmTrim: 0 }),
};
export function report(tag, C, extra = '') { const f = C.done(); console.log(`${f.length ? 'BAD ' : 'ok  '} ${tag} ${extra}`); for (const x of f) console.log(`      ${x.sig}  t=${x.t}${x.n > 1 ? ` x${x.n}..${x.last}` : ''}  ${x.msg}`); return f.length; }
