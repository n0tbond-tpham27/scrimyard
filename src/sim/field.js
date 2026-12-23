// FIELD: static colliders, two hinged HIVES, four FLOWERS, zones, staging. Headless-safe. Geometry comes from assets/field/field.json.
import { DT, GROUP } from '../shared/constants.js';
import { extents } from '../game/geom.js';
import { twist } from './lib.js';

const RAD = Math.PI / 180;
const ALLIANCES = ['red', 'blue'];
const ONLY_ROBOT = (1 << 16) | 4, ONLY_BALL = (1 << 16) | 2;
// [restitution, friction] seen by balls (Min rule with the ball's own values). Estimates; see docs/FIELD.md.
export const SURFACE = {
  tile:      { e: 0.50, mu: 0.60 },
  panel:     { e: 0.55, mu: 0.25 },   // 3 mm clear perimeter panel
  aluminium: { e: 0.60, mu: 0.25 },
  hive:      { e: 0.32, mu: 0.25 },   // 0.5 mm PC skins laced into a frame: soft
  plastic:   { e: 0.50, mu: 0.25 },
  pipe:      { e: 0.35, mu: 0.20 },   // HIPS pipes flex
  floor:     { e: 0.60, mu: 0.45 },
};
const qAxis = (x, y, z, a) => { const s = Math.sin(a / 2), n = Math.hypot(x, y, z) || 1; return { x: x / n * s, y: y / n * s, z: z / n * s, w: Math.cos(a / 2) }; };
/** Quaternion of the rotation whose columns are the orthonormal vectors X,Y,Z. */
function qBasis(X, Y, Z) {
  const m00 = X[0], m10 = X[1], m20 = X[2], m01 = Y[0], m11 = Y[1], m21 = Y[2], m02 = Z[0], m12 = Z[1], m22 = Z[2], t = m00 + m11 + m22;
  let x, y, z, w, s;
  if (t > 0) { s = Math.sqrt(t + 1) * 2; w = s / 4; x = (m21 - m12) / s; y = (m02 - m20) / s; z = (m10 - m01) / s; }
  else if (m00 > m11 && m00 > m22) { s = Math.sqrt(1 + m00 - m11 - m22) * 2; w = (m21 - m12) / s; x = s / 4; y = (m01 + m10) / s; z = (m02 + m20) / s; }
  else if (m11 > m22) { s = Math.sqrt(1 + m11 - m00 - m22) * 2; w = (m02 - m20) / s; x = (m01 + m10) / s; y = s / 4; z = (m12 + m21) / s; }
  else { s = Math.sqrt(1 + m22 - m00 - m11) * 2; w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = s / 4; }
  return { x, y, z, w };
}
const norm = v => { const n = Math.hypot(...v); return v.map(c => c / n); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Same as Field.startPose but usable before a sim exists. `robot`: RobotSpec (real collider + wheel extents, which need not be centred) or length. */
export function startPoseFor(fieldData, alliance, slot, robot = 0.4572) {
  const s = fieldData.startPoses.find(p => p.alliance === alliance && p.slot === slot);
  const rear = typeof robot === 'number' ? robot / 2 : -extents(robot).x0, d = rear - s.forRobotHalfLength;
  return { x: s.x + Math.cos(s.yaw) * d, z: s.z - Math.sin(s.yaw) * d, yaw: s.yaw };
}

export class Field {
  constructor(sim, data) {
    this.sim = sim; this.data = data;
    this.zones = data.zones; this.allianceAreas = data.allianceAreas;
    sim.fieldBounds = { half: data.perimeter.inner, outer: data.perimeter.outer, top: data.perimeter.top };
    if (sim.balls) sim.balls._bounds = sim.fieldBounds;
    // Rapier's defaults assume metre-sized objects: contacts are predicted 20 mm ahead and then kept as stale planes, so a ball
    // "hit" pipes and edges it should clear, and 5 mm penetration is allowed. Here: 2 mm prediction, 0.5 mm slop, and stiffer
    // contacts (60 Hz) because 25 g balls get squeezed by 15 kg robots. lengthUnit also scales the sleep and push-out speeds.
    const ip = sim.world.integrationParameters, lu = 0.3;
    ip.lengthUnit = lu; ip.normalizedPredictionDistance = 0.002 / lu; ip.normalizedAllowedLinearError = 0.0005 / lu; ip.contact_natural_frequency = 60;
    this.static = sim.world.createRigidBody(sim.RAPIER.RigidBodyDesc.fixed());
    this._buildArena(data); this._buildFrame(data.frame);
    this.hives = {};
    // 'varied': real FIELDS differ within the official window, both HIVES of one FIELD alike. One seeded draw per FIELD.
    let cal = sim.options?.hiveCalibration || 'official', bal = data.hive.balance[cal] ?? data.hive.balance.official;
    if (Array.isArray(bal)) bal = bal[0] + (bal[1] - bal[0]) * sim.rng();
    for (const a of ALLIANCES) this.hives[a] = new Hive(sim, a, data.hive, cal, bal);
    this.flowers = data.flowers.map(f => new Flower(this, f, data.flower));
    if (sim.options?.stage !== false && sim.balls) this.stage();
  }

  _add(desc, surf, group = GROUP.STATIC, body = this.static) {
    const R = this.sim.RAPIER;
    desc.setRestitution(surf.e).setRestitutionCombineRule(R.CoefficientCombineRule.Min).setFriction(surf.mu).setCollisionGroups(group);
    return this.sim.world.createCollider(desc, body);
  }
  _box(c, h, surf, group, q) {
    const d = this.sim.RAPIER.ColliderDesc.cuboid(h[0], h[1], h[2]).setTranslation(c[0], c[1], c[2]);
    if (q) d.setRotation(q);
    return this._add(d, surf, group);
  }
  _buildArena({ perimeter: P, floorOutsideY: fy }) {
    const w = P.inner, o = P.outer, mid = (w + o) / 2, th = (o - w) / 2, hy = (P.top - fy) / 2, cy = (P.top + fy) / 2;
    // tile friction is high so wheels/robot parts are decided by the robot side; balls are capped by the ball's own mu
    this.tile = this._box([0, -0.1, 0], [o, 0.1, o], SURFACE.tile, GROUP.STATIC);
    this._box([0, fy - 0.1, 0], [6, 0.1, 6], SURFACE.floor, GROUP.STATIC);
    this.walls = {
      red: this._box([-mid, cy, 0], [th, hy, o], SURFACE.panel, GROUP.STATIC), blue: this._box([mid, cy, 0], [th, hy, o], SURFACE.panel, GROUP.STATIC),
      rear: this._box([0, cy, -mid], [o, hy, th], SURFACE.panel, GROUP.STATIC), audience: this._box([0, cy, mid], [o, hy, th], SURFACE.panel, GROUP.STATIC),
    };
  }
  _buildFrame(F) {
    this.frameColliders = [];
    for (const l of F.legs) {                      // local x = tube width, y = along the leg (up), z = depth
      const Y = norm(l.down.map(v => -v)); let X = l.axisX; const d = X[0] * Y[0] + X[1] * Y[1] + X[2] * Y[2];
      X = norm([X[0] - d * Y[0], X[1] - d * Y[1], X[2] - d * Y[2]]);
      this.frameColliders.push(this._box(l.c, l.h, SURFACE.aluminium, GROUP.STATIC, qBasis(X, Y, cross(X, Y))));
    }
    for (const b of F.footBars) this.frameColliders.push(this._box(b.c, b.h, SURFACE.aluminium, GROUP.STATIC));
    this._box(F.topBar.c, F.topBar.h, SURFACE.aluminium, GROUP.STATIC);
    for (const b of F.topCorners) this._box(b.c, b.h, SURFACE.plastic, GROUP.STATIC);
    for (const p of F.panels) this._box(p.c, p.h, SURFACE.plastic, GROUP.STATIC, qAxis(1, 0, 0, p.tiltDeg * RAD));
  }

  /** Put the 24 field POLLEN, 6 CELL NECTAR and 10 ALLIANCE AREA NECTAR in place (robot pre-loads are the match/robot's job). */
  stage() {
    const S = this.data.staging, B = this.sim.balls, v = p => ({ x: p[0], y: p[1], z: p[2] });
    for (const s of S.pollen) B.spawn('pollen', v(s.pos), null, { fresh: true });
    for (const a of ALLIANCES) {
      const kind = a === 'red' ? 'nectarRed' : 'nectarBlue';
      for (const p of S.nectarCell[a]) B.spawn(kind, v(p), null, { fresh: true });
      for (const p of S.nectarAlliance[a]) B.spawn(kind, v(p), null, { fresh: true, staged: true });
    }
  }
  /** Back to the pre-match state: HIVES at their start side, every ball removed, staging repeated. Robots must drop their `held` references (match.resetField does, then re-preloads). */
  reset() {
    const B = this.sim.balls;
    for (const a of ALLIANCES) this.hives[a].reset();
    if (B) { for (const b of [...B.list]) B.remove(b); B._id = 0; if (this.sim.options?.stage !== false) this.stage(); }
    this.sim.emit?.('fieldReset', {});
  }
  inZone(pos, r, zone) {
    return pos.x + r > zone.minX && pos.x - r < zone.maxX && pos.z + r > zone.minZ && pos.z - r < zone.maxZ;
  }
  /** Legal G304 start pose, rear of the robot touching the wall: {x,z,yaw}. Pass the RobotSpec (best) or a length in metres. */
  startPose(alliance, slot, robot) { return startPoseFor(this.data, alliance, slot, robot); }
  preStep(dt = DT) { this.hives.red.preStep(dt); this.hives.blue.preStep(dt); }
  postStep(dt = DT) { this.hives.red.postStep(dt); this.hives.blue.postStep(dt); }
}

/** One HIVE: a real dynamic body on a revolute joint. `angle` > 0 means the audience-side (+z) CELL is up. */
class Hive {
  constructor(sim, alliance, H, calibration, balance) {
    this.sim = sim; this.alliance = alliance; this.H = H; this.calibration = calibration;
    const R = sim.RAPIER, W = sim.world, P = H.pivot[alliance]; this.pivot = { x: P[0], y: P[1], z: P[2] };
    this.stop = H.stopDeg * RAD; this.contactAngle = H.damper.contactDeg * RAD;
    this._calm = 0; this._q = { x: 0, y: 0, z: 0, w: 1 }; this._w = { x: 0, y: 0, z: 0 }; this._at = NaN; this._cosBy = null; this._c = 1; this._s = 0;
    this._initState();
    // balance: the CELL starts to move when the ball moment (kg*m about the pivot) exceeds `balance`; M*comY*sin(stop) = balance
    this.balance = balance;
    const comY = this.balance / (H.mass * Math.sin(this.stop));
    this.body = W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(P[0], P[1], P[2]).setRotation(qAxis(1, 0, 0, -this.angle))
      .setCanSleep(false).setCcdEnabled(true).setLinearDamping(0).setAngularDamping(0)
      .setAdditionalMassProperties(H.mass, { x: 0, y: comY, z: 0 }, { x: H.ixxPivot - H.mass * comY * comY, y: H.iyy, z: H.izz }, { x: 0, y: 0, z: 0, w: 1 }));
    this.inertia = H.ixxPivot;
    const anchor = W.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(P[0], P[1], P[2]));
    const jd = R.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
    this.joint = W.createImpulseJoint(jd, anchor, this.body, true);
    this.joint.setLimits(-this.stop, this.stop);
    this.colliders = []; this._cells(H.cell);
  }
  _initState() {
    const side = this.H.start[this.alliance];
    this.angle = side * this.stop; this.omega = 0; this.upSide = side; this.state = 'stable'; this.stableSide = side;
    this.tips = 0; this.tipStart = 0; this.lastTip = null; this._counted = false;
  }
  reset() {
    const v = { x: 0, y: 0, z: 0 }; this._initState();
    this.body.setTranslation(this.pivot, true); this.body.setRotation(qAxis(1, 0, 0, -this.angle), true);
    this.body.setLinvel(v, true); this.body.setAngvel(v, true); this.body.resetForces(true); this.body.resetTorques(true);
  }
  _box(c, h, q, surf = SURFACE.hive) {
    const R = this.sim.RAPIER, d = R.ColliderDesc.cuboid(h[0], h[1], h[2]).setTranslation(c[0], c[1], c[2]).setDensity(0)
      .setRestitution(surf.e).setRestitutionCombineRule(R.CoefficientCombineRule.Min).setFriction(surf.mu).setCollisionGroups(GROUP.HIVE);
    if (q) d.setRotation(q);
    this.colliders.push(this.sim.world.createCollider(d, this.body));
  }
  _cells(C) {
    const rise = C.yRidge - C.yWallTop, slope = Math.atan2(rise, C.xHalf), hy = (C.yWallTop - C.yFloor) / 2, yc = (C.yWallTop + C.yFloor) / 2;
    // Two shells end to end: the first 40 mm at the opening has the real rim size, the rest is thicker outwards so that a ball that
    // sinks in during one step at 12 m/s is pushed back in. They must not overlap (opposite pushes trap the ball in the wall).
    const shell = (s, thick, z0, z1) => {
      const t = thick / 2, ts = Math.min(t, 0.012), depth = (z1 - z0) / 2, z = s * (z1 + z0) / 2, len = Math.hypot(rise, C.xHalf) / 2 + t;
      this._box([0, C.yFloor - t, z], [C.xHalf + 2 * ts, t, depth]);
      for (const k of [1, -1]) {
        this._box([k * (C.xHalf + ts), yc, z], [ts, hy + t, depth]);        // sides stay thinner: a ball must fall freely between the two HIVES
        this._box([k * (C.xHalf / 2 + Math.sin(slope) * t), (C.yRidge + C.yWallTop) / 2 + Math.cos(slope) * t, z], [len, t, depth], qAxis(0, 0, 1, -k * slope));
      }
    };
    for (const s of [1, -1]) {
      shell(s, C.wall, C.zOpen - 0.04, C.zOpen); shell(s, 0.030, C.zBack, C.zOpen - 0.04);
      this._box([0, (C.yRidge + C.yFloor) / 2, s * (C.zBack - 0.02)], [C.xHalf + 0.02, (C.yRidge - C.yFloor) / 2 + 0.01, 0.02]);
      this._box([0, -0.0562, s * 0.332], [0.0127, 0.0127, 0.213], null, SURFACE.aluminium);           // base tube
    }
    this._box([0, -0.035, 0], [0.0147, 0.030, 0.118], null, SURFACE.aluminium);                       // pivot plates
  }

  preStep(dt) {
    // Dampers: act only while the plunger is pushed in (last degrees before a stop) and only against closing motion.
    const { damper: D, bearing: B } = this.H, w = this.omega;
    let c = B.viscousNms, side = Math.sign(this.angle);
    if (Math.abs(this.angle) > this.contactAngle && w * side > 0) c += D.cNmsPerRad;
    let L = this.inertia * w * (1 - 1 / (1 + c * dt / this.inertia));
    L += Math.sign(w) * Math.min(Math.abs(this.inertia * w - L), B.coulombNm * dt);
    if (L) twist(this.body, L, 0, 0, false);     // body turns about x with -omega, so +L opposes
  }
  postStep(dt = DT) {
    const q = this.body.rotation(this._q ||= { x: 0, y: 0, z: 0, w: 1 });
    this.angle = -2 * Math.atan2(q.x, q.w); this.omega = -this.body.angvel(this._w ||= { x: 0, y: 0, z: 0 }).x;
    const a = this.angle, s = Math.sign(a) || this.upSide;
    if (Math.abs(a) > 2 * RAD) this.upSide = s;                            // the CELL that currently points up
    // 'tipping' = really on its way: past the damper, or leaving the stop. Creeping back onto a stop after a knock counts as stable.
    const settled = Math.abs(a) > this.stop - 1.2 * RAD, away = -s * this.omega;                 // away > 0: moving off the stop
    if (this.state === 'stable') { if (Math.abs(a) < this.contactAngle || (Math.abs(a) < this.stop - 1.5 * RAD && away > 0.05)) { this.state = 'tipping'; this.tipStart = this.sim.time; } this._calm = 0; }
    else {
      this._calm = settled && Math.abs(this.omega) < 0.15 ? 1 : Math.abs(a) > this.contactAngle && Math.abs(this.omega) < 0.05 ? (this._calm || 0) + dt : 0;
      if (this._calm > 0.3) this.state = 'stable';
    }
    // Manual 10.5.1: from one stable state to the other AND the damper that was not touching begins to touch.
    if (s === -this.stableSide && Math.abs(a) >= this.contactAngle && !this._counted) {
      this._counted = true; this.tips++;
      const e = { alliance: this.alliance, upSide: s, duration: this.sim.time - this.tipStart, tips: this.tips, speed: Math.abs(this.omega) };
      this.lastTip = e; for (const b of this.sim.balls?.list || []) b.touchedSinceTip = false;
      this.sim.emit?.('hiveTip', e);
    }
    if (s === -this.stableSide && this.state === 'stable') { this.stableSide = s; this._counted = false; }
    else if (settled && s === this.stableSide) this._counted = false;       // wavered back to where it was: no new state reached
  }
  /** World point -> HIVE frame (origin on the pivot, level). */
  toLocal(p) {
    const y = p.y - this.pivot.y, z = p.z - this.pivot.z, c = Math.cos(this.angle), s = Math.sin(this.angle);
    return { x: p.x - this.pivot.x, y: y * c - z * s * 1, z: z * c + y * s * 1 };
  }
  toWorld(l) {
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    return { x: this.pivot.x + l.x, y: this.pivot.y + l.y * c + l.z * s, z: this.pivot.z + l.z * c - l.y * s };
  }
  /** Opening of the upward CELL (or the given side): outward normal, size, pentagon corners in world coordinates. */
  opening(side = this.upSide) {
    const C = this.H.cell, c = Math.cos(this.angle), s = Math.sin(this.angle), z = side * C.zOpen, W = (x, y) => this.toWorld({ x, y, z });
    return { center: W(0, (C.yFloor + C.yWallTop) / 2 + 0.03), normal: { x: 0, y: side * s, z: side * c }, up: { x: 0, y: c, z: -s }, width: this.H.opening.width, height: this.H.opening.height, side,
      polygon: [W(-C.xHalf, C.yFloor), W(C.xHalf, C.yFloor), W(C.xHalf, C.yWallTop), W(0, C.yRidge), W(-C.xHalf, C.yWallTop)], depth: C.zOpen - C.zBack };
  }
  inCell(pos, side = this.upSide) {
    const C = this.H.cell, ax = Math.abs(pos.x - this.pivot.x); if (!(ax < C.xHalf + 0.005)) return false;
    if (this._at !== this.angle || this._cosBy !== Math.cos) { this._at = this.angle; this._cosBy = Math.cos; this._c = Math.cos(this.angle); this._s = Math.sin(this.angle); } // asked for every ball: the same angle all the time
    const c = this._c, s = this._s, y = pos.y - this.pivot.y, w = pos.z - this.pivot.z, z = (w * c + y * s) * side, h = y * c - w * s;
    return z > C.zBack - 0.01 && z < C.zOpen && h > C.yFloor - 0.005 && h < C.yRidge - Math.max(0, ax) * (C.yRidge - C.yWallTop) / C.xHalf + 0.005;
  }
  /** Balls whose centre is inside the CELL (upward one by default). */
  contents(side = this.upSide) { const out = [], L = this.sim.balls?.list; if (L) for (let i = 0; i < L.length; i++) if (L[i].state === 'free' && this.inCell(L[i].pos, side)) out.push(L[i]); return out; }
  /** Ball moment about the pivot (kg*m) as a fraction of what tips the HIVE from rest: UI/bot helper. */
  load() { let m = 0; for (const b of this.contents()) m += b.m * Math.abs(b.pos.z - this.pivot.z); return m / this.balance; }
}

/** One FLOWER: rigid ring segments and pipes; balls stack for real inside. */
class Flower {
  constructor(field, f, F) {
    this.field = field; this.id = f.id; this.wall = f.wall; this.pos = { x: f.pos[0], y: 0, z: f.pos[2] }; this.F = F;
    this.topOpening = { x: this.pos.x, y: F.topRing.y[1], z: this.pos.z, r: F.topRing.r };
    // local frame: +n points into the FIELD, t along the wall
    const n = { rear: [0, 1], audience: [0, -1], red: [1, 0], blue: [-1, 0] }[f.wall], t = [-n[1], n[0]];
    this.normal = { x: n[0], y: 0, z: n[1] };
    const at = (a, b) => [this.pos.x + n[0] * a + t[0] * b, this.pos.z + n[1] * a + t[1] * b];
    const yawN = Math.atan2(-n[1], n[0]), R = field.sim.RAPIER;
    const ring = (r, y0, y1, thick, from = -Math.PI, to = Math.PI, N = 12) => {
      const da = (to - from) / N, hw = (r + thick) * Math.tan(da / 2);
      for (let i = 0; i < N; i++) {
        const a = from + (i + 0.5) * da, [x, z] = at(Math.cos(a) * (r + thick / 2), Math.sin(a) * (r + thick / 2));
        shapes.push(new R.Cuboid(thick / 2, (y1 - y0) / 2, hw)); pos.push({ x, y: (y0 + y1) / 2, z }); rot.push(qAxis(0, 1, 0, yawN - a));
      }
    };
    const shapes = [], pos = [], rot = [];           // all ring segments of a FLOWER form one compound collider (cheap for the broad phase)
    const S = SURFACE.plastic;
    ring(F.bottomRing.rInnerTop - 0.0008, 0, F.bottomRing.yTop, 0.018);
    ring(F.middleRing.rSim, F.middleRing.yPlate[0], F.middleRing.yPlate[1], 0.018);
    ring(F.middleRing.rSocket, F.middleRing.yPlate[1], F.middleRing.yTop, 0.012);
    ring(F.topRing.r, F.topRing.y[0], F.topRing.y[1], 0.012);
    ring(F.backstop.r, F.backstop.y[0], F.backstop.y[1], 0.008, Math.PI * 0.58, Math.PI * 1.42, 6);
    field._add(R.ColliderDesc.compound(shapes, pos, rot), S, ONLY_BALL);
    // capsules, not cylinders: Rapier's cylinder-ball distance was up to 5 mm off here and wedged NECTAR (3.2 mm clearance)
    for (const a of [1, -1]) {
      for (const b of [1, -1]) {
        const [x, z] = at(a * F.pipes.offset, b * F.pipes.offset), hh = (F.pipes.y1 - F.pipes.y0) / 2;
        field._add(R.ColliderDesc.capsule(hh - F.pipes.r, F.pipes.r).setTranslation(x, F.pipes.y0 + hh, z), SURFACE.pipe, GROUP.STATIC);
      }
      const [x, z] = at(-0.0463, a * 0.0318);                                              // aluminium "peanut" supports behind the retrieval opening
      field._add(R.ColliderDesc.capsule(0.040, 0.012).setTranslation(x, 0.056, z), SURFACE.aluminium, GROUP.STATIC);
    }
    // solid outlines the ROBOT feels (balls use the ring segments)
    const [side, front, back] = F.outline, mid = (back - front) / 2, half = (front + back) / 2, q = qAxis(0, 1, 0, yawN);
    for (const [y0, y1] of [[0, F.bottomRing.yTop], [F.middleRing.yPlate[0], F.middleRing.yTop], F.topRing.y]) {
      const [x, z] = at(-mid, 0);
      field._box([x, (y0 + y1) / 2, z], [half, (y1 - y0) / 2, side], S, y0 ? ONLY_ROBOT : GROUP.SILL, q);
    }
  }
  _in(b, y0, y1, r) { const x = b.pos.x - this.pos.x, z = b.pos.z - this.pos.z; if (x > 0.06 || x < -0.06 || z > 0.06 || z < -0.06) return false; /* r is never more than 0.052 */ return b.pos.y + b.r > y0 && b.pos.y - b.r < y1 && Math.hypot(b.pos.x - this.pos.x, b.pos.z - this.pos.z) < r; }
  /** Every ball standing in the FLOWER, bottom -> top (includes the one in the bottom ring, which does not score). */
  column() { const out = [], L = this.field.sim.balls.list, top = this.F.backstop.y[1]; for (let i = 0; i < L.length; i++) if (L[i].state === 'free' && this._in(L[i], 0, top, 0.052)) out.push(L[i]); return out.length > 1 ? out.sort((a, b) => a.pos.y - b.pos.y) : out; }
  /** Balls at least partially between the top and middle rings (manual 10.5.2), bottom -> top. */
  scoringBalls() { const [a, c] = this.F.scoring.y; return this.column().filter(b => this._in(b, a, c, 0.052)); }
  /** Ball in the bottom ring (the one a robot can pull out), or null. */
  bottomBall() { const b = this.column()[0]; return b && b.pos.y < this.F.retrieval.y[1] ? b : null; }
}
