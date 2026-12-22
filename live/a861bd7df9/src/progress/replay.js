// Instant highlights: the last 12 seconds of poses, the moments worth seeing again, and the camera path for them. No drawing here.
const HZ = 20, SECONDS = 12, KEEP = 3, BALL = 5;                    // samples per second, buffer length, clips kept per match, numbers per ball
const KINDS = ['pollen', 'nectarRed', 'nectarBlue'];

export class ReplayBuffer {
  constructor(sim, me = sim.robots[0], { seconds = SECONDS } = {}) {
    Object.assign(this, { sim, me, max: seconds * HZ, frames: [], clips: [], pending: [], last: -1 });
    this.mech = sim.robots.map(r => (r.spec.nodes || []).filter(n => /^(turret|hood|catapult|flower)/.test(n.source || '')).map(n => n.node).slice(0, 4));
  }
  /** Call every frame (or 20 times a second). Paused time is not recorded because sim.time stands still. */
  push() {
    const { sim } = this, t = sim.time; if (t - this.last < 1 / HZ - 1e-6 && t >= this.last) return; if (t < this.last || t - this.last > 1) this.frames.length = 0; this.last = t; const old = this.frames.length >= this.max ? this.frames.shift() : null;
    const f = { t, up: [sim.field.hives.red.angle, sim.field.hives.blue.angle], r: sim.robots.map((r, i) => { const m = r.telemetry?.mech || {}; return [r.pos.x, r.pos.y, r.pos.z, r.quat.x, r.quat.y, r.quat.z, r.quat.w, ...this.mech[i].map(n => m[n] || 0)]; }) }, n = sim.balls.list.length, b = old?.b?.length >= n * BALL ? old.b : new Float32Array((n + 6) * BALL); let c = 0;
    for (const x of sim.balls.list) { if (x.state === 'out' && x.body && !x.body.isEnabled?.()) continue; b[c++] = x.id; b[c++] = KINDS.indexOf(x.kind); b[c++] = x.pos.x; b[c++] = x.pos.y; b[c++] = x.pos.z; } f.b = b; f.n = c / BALL; this.frames.push(f);
    while (this.pending.length && t >= this.pending[0].until) this.cut(this.pending.shift());
  }
  /** Something worth seeing happened now. {type:'tip'|'buzzer'|'shot', title, score, pivot:{x,y,z}, from?:{x,z}} */
  mark(m) { const t = this.sim.time; if (this.pending.some(p => p.type === m.type && t - p.t < 1.5)) return; this.pending.push({ ...m, t, until: t + (m.type === 'tip' ? 1.8 : 1.4) }); }
  cut(m) {
    const a = m.t - (m.type === 'tip' ? 4.2 : 3.4), frames = this.frames.filter(f => f.t >= a && f.t <= m.until + .05).map(f => ({ ...f, b: f.b.slice(0, f.n * BALL) })); if (frames.length < HZ) return;
    this.clips.push({ ...m, mech: this.mech, frames, t0: frames[0].t, t1: frames.at(-1).t }); this.clips.sort((x, y) => y.score - x.score || y.t - x.t); this.clips.length = Math.min(this.clips.length, KEEP); this.onClip?.(this.clips.find(c => c.t === m.t));
  }
  /** Finish clips that are still waiting for their last second (the match ended). */
  flush() { while (this.pending.length) this.cut(this.pending.shift()); return this.clips; }
  get best() { return this.clips[0] || null; }
}
const lerp = (a, b, u) => a + (b - a) * u;
/** Everything to draw at clip time t: {robots:[{pos,quat,mech}], balls:[{id,kind,x,y,z}], hives:{red,blue}} */
export function frameAt(clip, t) {
  const F = clip.frames; let i = Math.min(F.length - 2, Math.max(0, Math.floor((t - clip.t0) * HZ))); while (i > 0 && F[i].t > t) i--; while (i < F.length - 2 && F[i + 1].t <= t) i++; const a = F[i], b = F[i + 1], u = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t || 1)));
  const robots = a.r.map((p, k) => { const q = b.r[k], dot = p[3] * q[3] + p[4] * q[4] + p[5] * q[5] + p[6] * q[6], s = dot < 0 ? -1 : 1, w = [3, 4, 5, 6].map(j => lerp(p[j], q[j] * s, u)), n = Math.hypot(...w) || 1, mech = {}; clip.mech[k].forEach((name, j) => { mech[name] = lerp(p[7 + j], q[7 + j], Math.abs(q[7 + j] - p[7 + j]) > 3 ? 0 : u); }); return { pos: { x: lerp(p[0], q[0], u), y: lerp(p[1], q[1], u), z: lerp(p[2], q[2], u) }, quat: { x: w[0] / n, y: w[1] / n, z: w[2] / n, w: w[3] / n }, mech }; });
  const next = new Map(); for (let k = 0; k < b.n; k++) next.set(b.b[k * BALL], k * BALL); const balls = [];
  for (let k = 0; k < a.n; k++) { const o = k * BALL, p = next.get(a.b[o]); let x = a.b[o + 2], y = a.b[o + 3], z = a.b[o + 4]; if (p !== undefined && (b.b[p + 2] - x) ** 2 + (b.b[p + 3] - y) ** 2 + (b.b[p + 4] - z) ** 2 < .5) { x = lerp(x, b.b[p + 2], u); y = lerp(y, b.b[p + 3], u); z = lerp(z, b.b[p + 4], u); } balls.push({ id: a.b[o], kind: KINDS[a.b[o + 1]], x, y, z }); }
  return { robots, balls, hives: { red: lerp(a.up[0], b.up[0], u), blue: lerp(a.up[1], b.up[1], u) } };
}

// ---- timing and camera ------------------------------------------------------------------------------------------------
const smooth = u => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
/** Playback speed at clip time t: normal, then slow around the moment. */
export const speedAt = (clip, t) => { const d = t - clip.t; return 1 - .68 * smooth((d + 1.1) / .45) * (1 - smooth((d - .55) / .5)); };
/** Seconds a viewer waits for the whole clip. */
export function runTime(clip) { let t = clip.t0, s = 0; while (t < clip.t1) { t += speedAt(clip, t) / 60; s += 1 / 60; } return s; }
/** Camera for clip time t and viewing time s (seconds since the cut). It is already moving on the first frame and never stops or eases in. */
export function cameraAt(clip, t, s, { robot = 0, aspect = 1.6, still = false } = {}) {
  const p = clip.pivot, k = Math.max(0, Math.min(1, (t - clip.t0) / (clip.t - clip.t0))), r = frameAt(clip, t).robots[robot].pos, from = clip.from || r, base = Math.atan2(from.x - p.x, from.z - p.z), dir = Math.sign(from.x * from.z) || 1;
  const a = base + dir * (.95 - (still ? .3 : .11 * s)), far = (aspect < 1 ? 3.3 : 2.5) - (still ? .2 : .07 * s), h = .62 + (still ? .2 : .055 * s), w = .3 + .62 * smooth(k * 1.15);
  const pos = { x: p.x * .6 + Math.sin(a) * far, y: h, z: p.z * .6 + Math.cos(a) * far }; pos.x = Math.max(-2.7, Math.min(2.7, pos.x)); pos.z = Math.max(-2.7, Math.min(2.7, pos.z));
  return { pos, look: { x: lerp(r.x, p.x, w), y: lerp(.2, p.y * .92, w), z: lerp(r.z, p.z, w) }, fov: aspect < 1 ? 66 : 40 };
}

/** Feeds the buffer from sim events: which moments are kept and what they are called. */
export function spot(buffer, e, obs) {
  const { sim, me } = buffer, m = sim.match, left = m.phase === 'teleop' ? m.clock : null, own = sim.field.hives[me.alliance], pivot = own.pivot, clock = s => `0:${String(Math.max(0, Math.ceil(s))).padStart(2, '0')}`;
  if (e.type === 'hiveTip' && e.alliance === me.alliance) { const t = obs?.tips.at(-1), l = t ? [t.pollen && `${t.pollen} POLLEN`, t.nectar && `${t.nectar} NECTAR`].filter(Boolean).join(' and ') : '', late = m.phase === 'settle' ? 3 : left != null && left <= 10 ? 2 : 0; buffer.mark({ type: 'tip', title: `TIP${l ? ' with ' + l : ''}${m.phase === 'settle' ? ', after the buzzer' : left != null && left <= 30 ? `, ${clock(left)} left` : m.phase === 'auto' ? ' in AUTO' : ''}`, score: 2 + late + (t?.mine ? 1 : 0) + (t?.nectar >= 3 ? .5 : 0) + (t?.mine || 0) * .05, pivot: { ...pivot }, from: { x: me.pos.x, z: me.pos.z } }); }
}
/** A ball that went in during the last 3 seconds or after the buzzer. Call after Observer.sample(). */
export function spotBuzzer(buffer, obs) {
  const m = buffer.sim.match; if (m.phase !== 'settle' && !(m.phase === 'teleop' && m.clock <= 3)) return; const s = obs.shots.filter(s => s.in && !s.told && buffer.sim.time - s.inAt < .3)[0]; if (!s) return; s.told = true;
  buffer.mark({ type: 'buzzer', title: m.phase === 'settle' ? 'In after the buzzer' : `In with ${m.clock.toFixed(1)} s left`, score: 4.4, pivot: { ...buffer.sim.field.hives[buffer.me.alliance].pivot }, from: { x: buffer.me.pos.x, z: buffer.me.pos.z } });
}
