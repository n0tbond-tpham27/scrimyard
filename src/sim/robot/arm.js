// Match loader: a flap in front of the intake (spec.flower.arm). It swings down, is pushed over the bottom ring of a FLOWER and lies there as a ramp: the lowest POLLEN gets onto it and rolls down to the intake, the next one drops onto the flap.
// It is solid all the way: it stops at a FLOWER, a wall, the HIVE frame or a robot instead of going through, and it cannot swing up again while it is under the middle ring.
// arm: pivot [x, y] on the robot; angle rad from folded to down; armS seconds for that; bars [x0, y0, x1, y1, thickness, z0, z1] what the field and other robots feel; faces [[x, y], [x, y]] with half width `half`: what balls feel once it is down
// (bars and faces are measured from the pivot, flap folded; cen: a point inside the flap); crest [x, y]: top edge of the ramp when it is down; nectar: how far it opens with NECTAR on board, 0 to 1; rest: which of spec.colliders is the folded flap.
// It does not feel the 9 mm bottom ring of a FLOWER (GROUP.SILL): it is made to ride over it, 2 to 9 mm above, and a real flap turns on its hinge when it touches. As one stiff piece with the robot it threw the robot up by 3 cm at full speed.
// Estimates: speed of the servo, friction, that the push lifts the first ball (it does by itself when the flap is smooth, friction below about 0.15 to 0.2), and that the next ball stays on the edge of the flap until there is room for it.
import { BALL } from '../../shared/constants.js';
import { clamp } from './mathx.js';

export const RING = 0.061;                       // m from the axis of a FLOWER to the front of its middle ring and pipes
const SOLID = (4 << 16) | 1 | 4 | 8, SKIN = 0.001, LEAN = 0.03, /* front up by about 2 degrees */ UNDER = 0.097;   // the bottom of the middle ring is 99 mm up
const flip = (x, y, a) => [x*Math.cos(a) + y*Math.sin(a), y*Math.cos(a) - x*Math.sin(a)];   // turned down by a
const zs = b => b[6] === undefined ? [[0, b[5]]] : [[(b[5] + b[6])/2, (b[6] - b[5])/2], [-(b[5] + b[6])/2, (b[6] - b[5])/2]];
/** How far the axis of a FLOWER has to be from the middle of the robot (m, straight ahead) for the flap to swing down in front of it. */
export function armRoom(spec) {
  const g = spec.flower?.arm; if (!g) return 0; if (g._room) return g._room; let far = 0;
  for (let i = 0; i <= 40; i++) for (const b of g.bars) if (b[6] === undefined) { const p = [0, 2].map(k => flip(b[k], b[k+1], g.angle*i/40)), y = p.map(q => g.pivot[1] + q[1] + b[4]/2), x = p.map(q => g.pivot[0] + q[0] + b[4]/2); for (let k = 0; k < 2; k++) if (y[k] > UNDER) far = Math.max(far, x[k]); else if (y[1-k] > UNDER) far = Math.max(far, x[k] + (x[1-k] - x[k])*(UNDER - y[k])/(y[1-k] - y[k])); }
  Object.defineProperty(g, '_room', { value:far + RING + 0.004, enumerable:false }); return g._room;
}

/** How far down (0 to 1) the flap has to be to fit under the middle ring */
function armLow(g) {
  for (let i = 40; i > 0; i--) for (const b of g.bars) for (const k of [0, 2]) if (g.pivot[1] + flip(b[k], b[k+1], g.angle*i/40)[1] + b[4]/2 > UNDER) return Math.min(1, (i + 1)/40); return 0;
}

export class LoaderArm {
  constructor(robot) {
    const R = robot.sim.RAPIER, g = this.g = robot.spec.flower.arm, W = robot.sim.world; this.robot = robot; this.at = 0; this.stop = ''; this.stopT = 0; this.out = []; this.room = armRoom(robot.spec); this.low = armLow(g); this.wide = Math.max(g.half, ...g.bars.map(b => b[6] ?? 0)) + 0.076; const S = [], P = [], Q = [];
    this.parts = g.bars.flatMap(b => zs(b).map(([z, h]) => { const x = b[2] - b[0], y = b[3] - b[1], L = Math.hypot(x, y); S.push(new R.Cuboid(L/2 - SKIN, b[4]/2 - SKIN, h - SKIN)); /* a little smaller than what the swing is checked with, so that it stops before it pushes */ P.push({ x:(b[0] + b[2])/2, y:(b[1] + b[3])/2, z }); const a = Math.atan2(y, x); Q.push({ x:0, y:0, z:Math.sin(a/2), w:Math.cos(a/2) }); return { x:(b[0] + b[2])/2, y:(b[1] + b[3])/2, z, a, shape:new R.Cuboid(L/2, b[4]/2, h) }; }));
    const add = (d, mu) => W.createCollider(d.setTranslation(g.pivot[0], g.pivot[1], 0).setDensity(0).setFriction(mu).setRestitution(0.05).setCollisionGroups(0), robot.body);
    this.bars = add(R.ColliderDesc.compound(S, P, Q), 0.1); this.rest = robot.colliders[g.rest]; this.restGroup = this.rest?.collisionGroups();
    const F = [[], [], []]; for (const [p, q] of g.faces) { const x = q[0] - p[0], y = q[1] - p[1], L = Math.hypot(x, y), h = 0.0025, mx = (p[0] + q[0])/2, my = (p[1] + q[1])/2, k = Math.sign((g.cen[0] - mx)*-y + (g.cen[1] - my)*x)*h/L, a = Math.atan2(y, x); F[0].push(new R.Cuboid(L/2, h, g.half)); F[1].push({ x:mx - y*k, y:my + x*k, z:0 }); F[2].push({ x:0, y:0, z:Math.sin(a/2), w:Math.cos(a/2) }); }
    this.ramp = add(R.ColliderDesc.compound(...F), g.mu ?? 0.15); this.ramp.setRotationWrtParent({ x:0, y:0, z:Math.sin(-g.angle/2), w:Math.cos(g.angle/2) }); this.down = false;
  }
  reset() { this.at = 0; this.stop = ''; this.stopT = 0; this.out.length = 0; this.show(); }
  /** put the colliders where the flap is */
  show() {
    const g = this.g, r = this.robot, a = -this.at*g.angle, away = this.at > 0.02, down = this.at >= 1; this.bars.setRotationWrtParent({ x:0, y:0, z:Math.sin(a/2), w:Math.cos(a/2) });
    this.bars.setCollisionGroups(away ? SOLID | r.bit : 0); this.rest?.setCollisionGroups(away ? 0 : this.restGroup);
    if (down !== this.down) { this.down = down; this.ramp.setCollisionGroups(down ? (4 << 16) | r.bit | 2 : 0); if (down) this.sweep(); }
  }
  /** balls that lie where the flap just came down are left alone until they are clear of it, instead of being thrown */
  sweep() { const r = this.robot, g = this.g; for (const b of r.sim.balls.near(r.pos, 0.5)) if (b.state === 'free') { const l = r.toLocal(b.pos.x, b.pos.y, b.pos.z); if (l[0] > g.pivot[0] + 0.02 && l[0] < g.crest[0] + 0.04 && Math.abs(l[2]) < g.half + b.r && l[1] < g.crest[1] + b.r) r.passThrough(b, 0.3); } }
  /** Where part p of the flap is when it is turned down by `at` (0 to 1) */
  pose(p, at) {
    const r = this.robot, g = this.g, a = -at*g.angle, c = Math.cos(a), s = Math.sin(a), q = r.quat, w = r.toWorld([g.pivot[0] + p.x*c - p.y*s, g.pivot[1] + p.x*s + p.y*c, p.z]), k = (p.a + a)/2, z = Math.sin(k), v = Math.cos(k);
    return [{ x:w[0], y:w[1], z:w[2] }, { x:q.x*v + q.y*z, y:q.y*v - q.x*z, z:q.z*v + q.w*z, w:q.w*v - q.z*z }];
  }
  /** What the flap would push against if it turned on to this position: a collider or null. Whatever it touches already is no hindrance as long as it does not get any deeper into it: so it can always turn away from a thing, and never moves the robot. The TILES do not count. */
  hits(at) {
    const r = this.robot, W = r.sim.world, tile = r.sim.field.tile?.handle; let hit = null;
    for (const p of this.parts) { const [x, q] = this.pose(p, at); let now = null;
      W.intersectionsWithShape(x, q, p.shape, h => { now ||= this.pose(p, this.at); const d = h.contactShape(p.shape, x, q, 0)?.distance ?? 0, d0 = h.contactShape(p.shape, now[0], now[1], 0)?.distance ?? 0; if (d < d0 - 5e-6) hit = h; return !hit; }, undefined, SOLID | r.bit, undefined, r.body, h => h.handle !== tile); if (hit) return hit; }
    return null;
  }
  touches() { const W = this.robot.sim.world; let on = false; W.contactPairsWith(this.bars, c => { if (c && !on) W.contactPair(this.bars, c, m => { if (m.numContacts()) on = true; }); }); return on; }
  /** The FLOWER this flap is in or right in front of */
  near() { const r = this.robot, g = this.g; let best = null, x = 9; for (const f of r.sim.field.flowers || []) { if (Math.abs(f.pos.x - r.pos.x) > 0.6 || Math.abs(f.pos.z - r.pos.z) > 0.6) continue; const l = r.toLocal(f.pos.x, 0, f.pos.z); if (l[0] > 0.2 && l[0] < this.room && Math.abs(l[2]) < this.wide && l[0] < x) { best = f; x = l[0]; } } return best; }
  /** Room in the robot for one more ball, counting those that roll towards the intake */
  get free() { const r = this.robot; return r.held.length + this.out.length < Math.min(4, r.path.p.capacity || 4) && this.out.length < 2; }
  step(dt, want) {
    const g = this.g, r = this.robot, f = this.near(), lane = r.path.lane?.n.lift ? null : r.path.lane, /* one that feeds a launcher has nothing to do with the flap */ top = lane?.items.length ? g.nectar ?? 1 : 1, stay = !!f && this.at >= this.low, goal = want || stay || lane?.past ? (!stay ? top : lane?.items.length ? Math.max(top, this.at) : 1) : 0;   // low enough to be under the middle ring: it goes on down and stays there until the robot has backed off
    const next = goal > this.at ? Math.min(goal, this.at + dt/g.armS) : Math.max(goal, this.at - dt/g.armS); let hit = null;
    if (next !== this.at) { hit = this.hits(next); if (!hit) { this.at = next; this.show(); } }
    if (this.at > 0 && this.at < this.low && r.R[3] > LEAN) { const back = Math.max(0, this.at - dt/g.armS); if (this.touches() && !this.hits(back)) { this.at = back; this.show(); } }   // the robot climbs up on it: the servos cannot hold that, the flap gives way
    this.stopT = hit && want ? this.stopT + dt : 0; this.stop = this.stopT > 0.1 ? hit.collisionGroups() >>> 16 & 4 ? 'robot' : f ? 'flower' : 'wall' : ''; if (lane) lane.open = Math.min(1, this.at/(g.nectar ?? 1));
    this.pull(dt, f, want && !lane?.items.length);
  }
  pull(dt, near, want) {
    const g = this.g, r = this.robot, F = r.spec.flower, up = g.crest[1] + BALL.pollen.r; r.flowerBusy = false;
    for (let i = this.out.length - 1; i >= 0; i--) { const o = this.out[i], b = o.b; if (b.state !== 'free' || (o.t += dt) > 1.5 || Math.hypot(b.pos.x - r.pos.x, b.pos.z - r.pos.z) > 0.5) this.out.splice(i, 1); }
    const b = near && this.down ? near.bottomBall() : null; if (r.hooked !== b) { if (r.hooked && r.hooked.state === 'free' && this.took) this.out.push({ b:r.hooked, t:0 }); r.hooked = b; r.hookT = 0; this.took = false; } if (!b || b.kind !== 'pollen') return; r.hookT += dt;
    const t = r.toWorld([F.tip[0], 0, F.tip[2]]), at = Math.hypot(near.pos.x - t[0], near.pos.z - t[2]) < (F.reach || 0.06), v = b.body.linvel(), l = r.toLocal(b.pos.x, b.pos.y, b.pos.z), go = this.took || want && at && r.hookT >= (F.cycleS || 0.28) - 0.2 && this.free;
    const push = (x, y, z, F) => b.body.applyImpulse({ x:clamp((x - v.x)*b.m, -F*dt, F*dt), y, z:clamp((z - v.z)*b.m, -F*dt, F*dt) }, true);
    if (go) { this.took = true; b.lastTouched = r.index; r.flowerBusy = true; }
    if (!go || l[1] < up - 0.004 && l[0] > g.crest[0] - 0.012) return push(8*(near.pos.x - b.pos.x), go ? clamp((0.6 - v.y)*b.m, 0, 4*dt) : 0, 8*(near.pos.z - b.pos.z), 1.5);   // stands in the FLOWER, on the tile or on the flap; or goes up in front of it
    const w = r.toWorld(r.path.pts[0]), dx = w[0] - b.pos.x, dz = w[2] - b.pos.z, n = Math.hypot(dx, dz) || 1; push(dx/n*0.8, 0, dz/n*0.8, 2);   // over the edge and down the ramp
  }
}
