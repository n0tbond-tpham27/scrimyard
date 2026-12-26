// Set "hats3": hats from the workshop, from space, and from the bees and the seasons. Sizes are written in cm.
const C = .01, PI = Math.PI;
const tools = k => {
  const T = k.THREE, B = (x, y, z, c, o) => k.box(x * C, y * C, z * C, c, o), S = (r, c, o) => k.ball(r * C, c, o), Y = (a, b, h, c, o) => k.tube(a * C, b * C, h * C, c, o), O = (r, t, c, o) => k.ring(r * C, t * C, c, o);
  const L = (pts, c, o) => k.lathe(pts.map(([r, h]) => [r * C, h * C]), c, o), W = (pts, r, c, o) => k.wire(pts.map(p => p.map(v => v * C)), r * C, c, o);
  const geo = (m, g) => (m.geometry.dispose(), m.geometry = g, m);
  const at = (p, x = 0, y = 0, z = 0) => p.at(x * C, y * C, z * C);
  /** a straight rod from a to b */
  const rod = (a, b, r, c, o = {}) => { const v = new T.Vector3(...b).sub(new T.Vector3(...a)), m = Y(r, o.r2 ?? r, v.length(), c, { seg: 8, ...o }); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()); return at(m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };
  /** turns a part so that its own +axis looks along dir */
  const aim = (m, dir, axis = [0, 1, 0]) => (m.quaternion.setFromUnitVectors(new T.Vector3(...axis), new T.Vector3(...dir).normalize()), m);
  /** a flat five-petal flower that faces dir */
  const flower = (p, dir, r, petal, heart = 0xffd23f, dot = true) => {
    const f = k.plate(s => { for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2, b = (i + 1) / 5 * PI * 2, q = (t, d) => [Math.cos(t) * d * r * C, Math.sin(t) * d * r * C]; if (!i) s.moveTo(...q(a, .35)); s.bezierCurveTo(...q(a - .1, 1.25), ...q(b + .1, 1.25), ...q(b, .35)); } }, .35 * C, petal, { curve: 3 });
    return at(k.group(f, dot && at(S(r * .3, heart, { seg: 6 }), 0, 0, .35).size(1, 1, .7)), ...p).turn(...new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(...dir).normalize())).toArray().slice(0, 3));
  };
  return { T, B, S, Y, O, L, W, geo, at, rod, aim, flower };
};

const PIECES = [
  { id: 'h3-hardhat', slot: 'hat', name: 'Hard Hat', vi: 'Mũ bảo hộ', build(k) {
    const { B, S, Y, O, L, at } = tools(k), o = 0xff7a1a, w = 0xfdf6ea;
    return [
      at(L([[0, 0], [7.2, 0], [7.4, .5], [7.2, 1.1], [5.9, 1.2], [5.8, 3.6], [5.1, 6.2], [3.6, 8.2], [1.8, 9.3], [0, 9.6]], o, { seg: 24 }), 0, 0, 0),
      at(O(5.9, .45, w, { around: 28 }), 0, 2, 0).turn(PI / 2),
      at(O(5.6, .85, o, { arc: PI, around: 16 }), 0, 4.1, 0).size(1, 1, 1.3),
      at(B(2, 3, 3.8, 0x3a3f4a), 5.4, 4.2, 0).turn(0, 0, .2),
      at(Y(1.35, 1.35, .7, 0xfff6b0, { glow: 1, seg: 14 }), 6.5, 4.4, 0).turn(0, 0, -PI / 2 + .2),
      at(O(1.45, .28, 0xc9d2dc, { metal: 1, around: 16, seg: 6 }), 6.8, 4.46, 0).turn(0, PI / 2, .2),
    ];
  } },

  { id: 'h3-propcap', slot: 'hat', name: 'Propeller Cap', vi: 'Nón chong chóng', build(k) {
    const { T, S, Y, B, geo, at, W } = tools(k), col = [0x2fbf71, 0x8a4fd8];
    const crown = Array.from({ length: 6 }, (_, i) => geo(k.dome(.062, col[i % 2]), new T.SphereGeometry(.062, 4, 8, i * PI / 3, PI / 3, 0, PI / 2)).size(1, 1.15, 1));
    const brim = geo(k.tube(.05, .05, .007, 0xff8c2b), new T.CylinderGeometry(.043, .043, .008, 14, 1, false, 0, PI)).size(.75, 1, 1.15);
    const blades = [0, 1, 2].map(i => k.group(at(S(2.5, [0xff8c2b, 0xffffff, 0xff5d8f][i], { seg: 10 }), 3.1, 0, 0).size(1.25, .18, .6).turn(.3)).turn(0, i * PI * 2 / 3, 0));
    return [crown, at(Y(6.25, 6.25, .9, 0x6a37b0, { seg: 24 }), 0, .45, 0), at(brim, 4.2, .5, 0), at(Y(.45, .45, 3, 0xdfe6ee, { seg: 8, metal: 1 }), 0, 8.2, 0),
      at(k.moving(k.group(blades, S(.9, 0xff5d8f, { seg: 10 })), { speed: 2.6 }), 0, 10, 0)];
  } },

  { id: 'h3-gearcrown', slot: 'hat', name: 'Gear Crown', vi: 'Vương miện bánh răng', build(k) {
    const { T, S, Y, L, at } = tools(k), steel = 0xb9c6d6, or = 0xff8a1f, teal = 0x1fb5a8;
    const gear = (r, n, c) => k.group(at(k.plate(s => { for (let i = 0; i < n * 4; i++) { const a = (i - .5) / (n * 4) * PI * 2, d = (i % 4 < 2 ? r : r * .76) * C; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d); } const h = new T.Path(); h.absarc(0, 0, r * .28 * C, 0, PI * 2, true); s.holes.push(h); }, 1.1 * C, c, { curve: 8 }), 0, 0, -.55).turn(0, 0, 0), at(Y(r * .34, r * .34, .5, or, { seg: 10 }), 0, 0, 0).turn(PI / 2));
    const at5 = (a, r, n, c, h) => k.group(at(gear(r, n, c), 5.7, h, 0).turn(0, PI / 2, 0)).turn(0, a, 0);
    return [
      L([[5.2, 0], [6.3, 0], [6.3, 4], [5.2, 4], [5.2, 0]], steel, { seg: 24, metal: 1 }),
      at(k.ring(.0635, .0055, teal, { around: 28, seg: 6 }), 0, .7, 0).turn(PI / 2),
      at5(0, 4.3, 8, or, 7.6),
      at5(PI * 2 / 5, 3.1, 7, teal, 6.3), at5(-PI * 2 / 5, 3.1, 7, teal, 6.3),
      at5(PI * 4 / 5, 3.1, 7, steel, 6.3), at5(-PI * 4 / 5, 3.1, 7, steel, 6.3),
    ];
  } },

  { id: 'h3-weldmask', slot: 'hat', name: 'Welding Mask', vi: 'Mặt nạ hàn', build(k) {
    const { T, B, S, Y, O, W, geo, at } = tools(k), shell = 0x2f7f8f, dark = 0x23262e, or = 0xff8a1f;
    const face = geo(k.tube(.06, .06, .08, shell), new T.CylinderGeometry(.062, .062, .08, 14, 1, true, PI / 2 - 1.15, 2.3));
    const top = geo(k.tube(.06, .06, .01, shell), new T.TorusGeometry(.062, .004, 6, 14, 2.3)).turn(PI / 2, 0, -1.15);
    const low = geo(k.tube(.06, .06, .01, shell), new T.TorusGeometry(.062, .004, 6, 14, 2.3)).turn(PI / 2, 0, -1.15);
    const mask = k.group(face, at(top, 0, 4, 0), at(low, 0, -4, 0), at(B(1.2, 3.8, 7.2, dark), 6.1, .4, 0), at(B(.5, 2.2, 5.4, 0x8dffb0, { glow: 1 }), 6.75, .4, 0));
    return [
      at(k.dome(.056, dark), 0, 0, 0).size(1, .8, 1),
      at(O(5.6, .6, or, { around: 24 }), 0, .6, 0).turn(PI / 2),
      at(mask, -1.3, 5.6, 0).turn(0, 0, .65),
      [-1, 1].map(s => [at(Y(1.5, 1.5, 1.2, or, { seg: 12 }), -.5, 4.6, s * 6.1).turn(PI / 2), at(B(1.6, 4.6, .7, dark), -.5, 2.4, s * 5.7)]),
    ];
  } },

  { id: 'h3-spool', slot: 'hat', name: 'Filament Spool', vi: 'Cuộn nhựa in 3D', build(k) {
    const { T, B, S, Y, O, W, at } = tools(k), fil = 0xff3fa4, fl = 0x2e3440;
    const flange = z => at(k.plate(s => { s.absarc(0, 0, 6 * C, 0, PI * 2); const h = new T.Path(); h.absarc(0, 0, 1.3 * C, 0, PI * 2, true); s.holes.push(h); for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3 + PI / 2, q = new T.Path(); q.absarc(0, 0, 4.7 * C, a - .7, a + .7); q.absarc(0, 0, 2.4 * C, a + .7, a - .7, true); s.holes.push(q); } }, .9 * C, fl, { curve: 10 }), 0, 6, z);
    return [
      flange(-4.2), flange(3.3),
      at(Y(5, 5, 6.6, fil, { seg: 24 }), 0, 6, 0).turn(PI / 2),
      [-2.2, 0, 2.2].map(z => at(O(5, .25, 0xd61f84, { around: 20, seg: 4 }), 0, 6, z)),
      at(Y(1.3, 1.3, 9, 0xf4f4f4, { seg: 12 }), 0, 6, 0).turn(PI / 2),
      W([[-1, 10.8, 1], [-4.5, 11.2, 1.5], [-6.5, 8.5, .5], [-5.6, 6, -1], [-6.8, 3, 0], [-6, .5, 2]], .45, fil, { along: 18, seg: 5 }),
      at(B(6, 1, 5, 0x37c8c0), 0, .5, 0),
    ];
  } },

  { id: 'h3-mecanum', slot: 'hat', name: 'Mecanum Wheel', vi: 'Bánh xe mecanum', build(k) {
    const { T, B, S, Y, L, at, aim } = tools(k), plate = 0xd7dee8, green = 0x35c24a, or = 0xff8a1f, R = 4.7;
    const rollers = Array.from({ length: 9 }, (_, i) => { const a = i / 9 * PI * 2 - PI / 2, d = [-Math.sin(a) * .72, Math.cos(a) * .72, .7]; return at(aim(L([[0, -2.9], [.8, -2.7], [1.45, -1.2], [1.6, 0], [1.45, 1.2], [.8, 2.7], [0, 2.9]], green, { seg: 10 }), d), Math.cos(a) * R, 6.3 + Math.sin(a) * R, 0); });
    const side = z => [at(Y(4.5, 4.5, .8, plate, { seg: 18, metal: 1 }), 0, 6.3, z).turn(PI / 2), at(Y(1.7, 1.7, 1.6, or, { seg: 12 }), 0, 6.3, z * 1.08).turn(PI / 2),
      [0, 1, 2, 3, 4, 5].map(i => at(S(.45, 0x2e3440, { seg: 8 }), Math.cos(i * PI / 3) * 3, 6.3 + Math.sin(i * PI / 3) * 3, z * 1.12))];
    return [rollers, side(-2.6), side(2.6), at(Y(1.2, 1.2, 9, 0x2e3440, { seg: 10 }), 0, 6.3, 0).turn(PI / 2), [-1, 1].map(s => at(B(3, 6.6, .9, 0x2e3440), 0, 3.5, s * 4.3)), at(B(6, .9, 10, 0x2e3440), 0, .45, 0)];
  } },

  { id: 'h3-lamp', slot: 'hat', name: 'Desk Lamp', vi: 'Đèn bàn', build(k) {
    const { T, B, S, Y, L, at, rod, aim } = tools(k), body = 0x14a39a, or = 0xff8a1f, dir = [.75, -.66, 0];
    const shade = at(aim(L([[4.4, 0], [3.9, 1.4], [2.4, 3.6], [1.3, 4.3], [0, 4.5]], body, { seg: 20 }), dir.map(v => -v)), 3.8, 6.4, 0).size(.82);
    const joints = [[-3.4, 1.8], [-5.8, 8], [-.4, 11.6], [1.2, 8.8]];
    return [
      at(L([[0, 0], [4.2, 0], [4.2, 1], [3, 1.9], [0, 2.1]], body, { seg: 20 }), -3.2, 0, 0),
      joints.slice(1).map((q, i) => rod([...joints[i], 0], [...q, 0], .65, 0xf1f4f8)),
      joints.slice(0, 3).map(([x, y]) => at(S(1.25, or, { seg: 10 }), x, y, 0)),
      shade,
      at(S(1.7, 0xfff3a0, { glow: 1, seg: 12 }), 4.1, 6.1, 0),
    ];
  } },

  { id: 'h3-goggles', slot: 'hat', name: 'Goggles Cap', vi: 'Nón kính bảo hộ', build(k) {
    const { T, B, S, Y, O, W, geo, at, aim } = tools(k), cap = 0x6b4bd6, frame = 0xff8a1f, glass = 0x8fe6ff;
    const brim = geo(k.tube(.05, .05, .008, cap), new T.CylinderGeometry(.046, .046, .009, 16, 1, false, 0, PI)).size(.7, 1, 1.2);
    const eye = z => { const d = [.83, .56, 0]; return [at(aim(Y(2.55, 2.55, 2, frame, { seg: 16 }), d), 4.6, 6.2, z), at(aim(Y(1.9, 1.9, .5, glass, { seg: 16 }), d), 5.6, 6.88, z), at(S(.55, 0xffffff, { glow: 1, seg: 8 }), 5.75, 7.7, z - .6).size(.4, 1, 1)]; };
    return [
      at(k.dome(.062, cap), 0, 0, 0).size(1, 1.45, 1), at(brim, 4.2, .45, 0), at(S(1, frame, { seg: 10 }), 0, 9, 0),
      eye(-2.7), eye(2.7), at(B(1.4, .8, 1.4, frame), 5, 6.3, 0),
      W([[4.4, 6, 4.6], [1.5, 4.6, 6.1], [-3.5, 4.4, 5], [-6, 4.3, 0], [-3.5, 4.4, -5], [1.5, 4.6, -6.1], [4.6, 6, -4.6]], .6, 0x2e3440, { along: 32 }),
    ];
  } },

  { id: 'h3-headphones', slot: 'hat', name: 'Headphones', vi: 'Tai nghe chụp tai', build(k) {
    const { B, S, Y, O, at } = tools(k), main = 0x7b4de0, pad = 0x2e2a3a, acc = 0x35e0c8;
    const cup = s => [at(Y(3.9, 3.9, 2.6, main, { seg: 20 }), 0, 3.9, s * 5.4).turn(PI / 2), at(O(2.9, 1, pad, { around: 20 }), 0, 3.9, s * 3.9), at(O(2, .4, acc, { glow: 1, around: 20, seg: 6 }), 0, 3.9, s * 6.75), at(S(1.3, 0xffffff, { seg: 10 }), 0, 3.9, s * 6.6).size(1, 1, .5), at(B(1.6, 2.4, 1.2, 0xd5dbe6, { metal: 1 }), 0, 7.2, s * 5.6)];
    return [cup(-1), cup(1), at(O(5.7, .95, main, { arc: PI, around: 20 }), 0, 6.3, 0).turn(0, PI / 2, 0), at(O(5.7, 1.4, pad, { arc: PI * .45, around: 10 }), 0, 6, 0).turn(0, PI / 2, 0).size(1, 1, 1)];
  } },

  { id: 'h3-astronaut', slot: 'hat', name: 'Space Helmet', vi: 'Mũ phi hành gia', build(k) {
    const { T, B, S, Y, O, geo, at } = tools(k), white = 0xf4f7fb, or = 0xff8a1f;
    const cap = (r, a, t0, t1, c, o) => geo(k.ball(r * C, c, o), new T.SphereGeometry(r * C, 16, 8, PI - a, a * 2, t0, t1));
    return [
      at(S(6, white, { seg: 24 }), 0, 6.3, 0),
      at(cap(6.12, 1.12, .72, 1.42, or), 0, 6.3, 0), at(cap(6.24, .98, .84, 1.18, 0x1b2a5e, { metal: 1 }), 0, 6.3, 0),
      at(cap(6.34, .2, 1.05, .4, 0xbfefff, { glow: 1 }), 0, 6.3, 0).turn(0, .5, 0),
      at(Y(5, 5.4, 2, or, { seg: 24 }), 0, 1, 0),
      [-1, 1].map(s => [at(Y(2, 2, 1.2, or, { seg: 12 }), -.5, 6, s * 6.1).turn(PI / 2), at(Y(1, 1, .6, 0x35e0c8, { seg: 10 }), -.5, 6, s * 6.9).turn(PI / 2)]),
      at(Y(.3, .3, 2.6, 0x8b95a6, { seg: 6 }), -3.6, 11, 0).turn(0, 0, .45), at(S(.7, 0x35e0c8, { glow: 1, seg: 8 }), -4.2, 12.2, 0),
    ];
  } },

  { id: 'h3-saucer', slot: 'hat', name: 'Little Saucer', vi: 'Đĩa bay tí hon', build(k) {
    const { T, B, S, Y, O, L, at, rod } = tools(k), hull = 0xc7cfe0, green = 0x66e05a;
    const lights = k.group([0, 1, 2, 3, 4, 5].map(i => at(S(.7, i % 2 ? 0xff5dc8 : 0x6ff5ff, { glow: 1, seg: 8 }), Math.cos(i * PI / 3) * 6.6, 0, Math.sin(i * PI / 3) * 6.6)));
    return [
      at(L([[0, 0], [5, 0], [4.6, .5], [2, 5], [0, 5]], 0xa9ffd9, { seg: 20 }), 0, 0, 0),
      [1.5, 3].map(y => at(O(4.55 - y * .58, .3, 0x35d0a0, { around: 20, seg: 6 }), 0, y, 0).turn(PI / 2)),
      at(L([[0, 0], [2.6, 0], [6.5, 1.6], [7, 2.2], [6.4, 2.8], [3.6, 3.9], [0, 4.1]], hull, { seg: 24, metal: 1 }), 0, 4.4, 0),
      at(k.moving(lights, { speed: 1.4 }), 0, 6.6, 0),
      at(S(2.5, green, { seg: 14 }), 0, 9.6, 0).size(1, .92, 1.1),
      [-1, 1].map(s => [at(S(.85, 0x1d1d2b, { seg: 10 }), 2.15, 9.9, s * 1.1).size(.6, 1.15, .85), at(S(.25, 0xffffff, { glow: 1, seg: 6 }), 2.7, 10.3, s * 1.2), rod([0, 11.3, s * .9], [-.3, 12.4, s * 2], .22, green), at(S(.55, 0xff5dc8, { seg: 8 }), -.3, 12.4, s * 2)]),
      at(O(3.6, .35, 0xff8a1f, { around: 24, seg: 6 }), 0, 8.3, 0).turn(PI / 2),
    ];
  } },

  { id: 'h3-planet', slot: 'hat', name: 'Ringed Planet', vi: 'Hành tinh có vành', build(k) {
    const { T, B, S, Y, O, L, geo, at, rod } = tools(k), R = 4.8;
    const band = (t0, t1, c) => geo(k.ball(R * C, c), new T.SphereGeometry(R * C, 24, 3, 0, PI * 2, t0, t1 - t0));
    const body = [[0, .6, 0x5b35c0], [.6, 1.05, 0x8a55e8], [1.05, 1.4, 0xff77b7], [1.4, 1.9, 0x8a55e8], [1.9, 2.25, 0xff77b7], [2.25, PI, 0x5b35c0]].map(([a, b, c]) => band(a, b, c));
    const ring = k.group(L([[5.6, -.2], [7.2, -.2], [7.2, .2], [5.6, .2], [5.6, -.2]], 0xffa53a, { seg: 28 }), L([[7.5, -.2], [8.2, -.2], [8.2, .2], [7.5, .2], [7.5, -.2]], 0x4fe0d0, { seg: 28 })).size(.86, 1, .86);
    return [
      at(k.group(body, ring).turn(.32, 0, -.2), 0, 7.4, 0),
      at(Y(.7, 1.1, 2.4, 0x3a3f5a, { seg: 10 }), 0, 1.6, 0), at(Y(3.4, 4, 1, 0x3a3f5a, { seg: 18 }), 0, .5, 0),
      rod([0, .8, 0], [-4.6, 11, -3.4], .2, 0x3a3f5a), at(S(1.25, 0xe9eef5, { seg: 10 }), -4.6, 11.2, -3.4),
    ];
  } },

  { id: 'h3-dish', slot: 'hat', name: 'Satellite Dish', vi: 'Chảo vệ tinh', build(k) {
    const { T, B, S, Y, L, O, at, rod } = tools(k), white = 0xf1f4f8, teal = 0x12a3b0, or = 0xff7a1a;
    const dish = k.group(
      L([[0, 0], [2.2, .25], [4.2, 1], [5.6, 2.1], [6.3, 3.1]], white, { seg: 24 }),
      at(O(6.3, .4, or, { around: 24, seg: 6 }), 0, 3.1, 0).turn(PI / 2), at(O(3.4, .2, teal, { around: 20, seg: 5 }), 0, .85, 0).turn(PI / 2),
      [0, 1, 2].map(i => rod([Math.cos(i * 2.1 + .5) * 5.2, 2, Math.sin(i * 2.1 + .5) * 5.2], [0, 5.6, 0], .22, 0x5a6273)),
      at(S(1.1, or, { seg: 10 }), 0, 5.6, 0), at(S(.45, 0x8dffb0, { glow: 1, seg: 8 }), 0, 6.8, 0));
    return [
      at(Y(3.2, 4.2, 1.6, teal, { seg: 18 }), -.8, .8, 0), at(Y(1.2, 1.6, 4, 0x5a6273, { seg: 10 }), -.8, 3.4, 0), at(S(1.7, teal, { seg: 12 }), -.8, 5.2, 0),
      at(dish.turn(0, 0, -.72), -.6, 5.7, 0),
    ];
  } },

  { id: 'h3-rocket', slot: 'hat', name: 'Rocket', vi: 'Tên lửa', build(k) {
    const { T, B, S, Y, L, O, at } = tools(k), white = 0xf4f6fa, red = 0x8a4be0, teal = 0x17a9bd;
    const fin = () => k.plate(s => { s.moveTo(2.2 * C, 7 * C); s.quadraticCurveTo(6.2 * C, 5.2 * C, 6.4 * C, 1.4 * C); s.lineTo(4.6 * C, 1.4 * C); s.quadraticCurveTo(4 * C, 3 * C, 2.2 * C, 3.2 * C); }, .9 * C, red, { curve: 6 });
    return [
      at(L([[0, 0], [2, 0], [2.6, .6], [3.1, 2.4], [3.3, 5], [3, 8], [2.55, 9.3], [0, 9.3]], white, { seg: 20 }), 0, 1.9, 0),
      at(L([[2.55, 0], [1.9, 1.2], [.9, 2.4], [0, 2.9]], red, { seg: 20 }), 0, 10.1, 0),
      [0, 1, 2].map(i => k.group(at(fin(), 0, 0, -.45)).turn(0, i * PI * 2 / 3 + PI / 3, 0)),
      at(O(1.35, .4, teal, { around: 16, seg: 6 }), 3.25, 7.6, 0).turn(0, PI / 2, 0), at(S(1.3, 0x9fe8ff, { seg: 12 }), 2.85, 7.6, 0).size(.5, 1, 1),
      at(Y(2.3, 1.8, 1, 0x4a5266, { seg: 14 }), 0, 1.6, 0),
      [0, 1, 2, 3, 4, 5].map(i => at(S(i % 2 ? 1.7 : 1.45, 0xdfe4ee, { seg: 10 }), Math.cos(i * PI / 3) * 2.6, i % 2 ? 1.6 : 1.35, Math.sin(i * PI / 3) * 2.6).size(1, .9, 1)),
      at(S(1.2, 0xffb020, { glow: 1, seg: 10 }), 0, 1.2, 0),
    ];
  } },

  { id: 'h3-bee', slot: 'hat', name: 'Buzzy Bee', vi: 'Ong vo ve', build(k) {
    const whole = () => {
    const { T, B, S, Y, L, O, W, geo, at, rod } = tools(k), yel = 0xffc71f, dk = 0x2b2233, wing = 0xd4f4ff;
    const seg = (t0, t1, c) => geo(k.ball(.045, c), new T.SphereGeometry(.045, 16, 2, 0, PI * 2, t0, t1 - t0));
    const body = k.group([[0, .55, dk], [.55, 1.05, yel], [1.05, 1.55, dk], [1.55, 2.1, yel], [2.1, 2.6, dk], [2.6, PI, yel]].map(([a, b, c]) => seg(a, b, c))).turn(0, 0, PI / 2).size(1, 1.25, 1);
    const wings = [-1, 1].map(s => k.group(at(S(3.2, wing, { seg: 10 }), -2.6, 2.4, 0).size(1.35, .2, .8).turn(0, 0, -.7)).turn(0, -s * .75, 0));
    return [
      at(body, -1, 5.2, 0),
      at(S(3.6, yel, { seg: 14 }), 3.4, 6.6, 0),
      [-1, 1].map(s => [at(S(1.15, dk, { seg: 8 }), 6.4, 7.2, s * 1.5).size(.6, 1.2, .9), at(S(.35, 0xffffff, { glow: 1, seg: 5 }), 7.05, 7.7, s * 1.65), at(S(.65, 0xff7a9a, { seg: 8 }), 6.3, 5.6, s * 2.5).size(.5, .7, 1),
        W([[4, 9.6, s * 1.2], [4.8, 11.4, s * 2], [6, 12, s * 2.8]], .28, dk, { along: 8 }), at(S(.75, dk, { seg: 8 }), 6.1, 12, s * 2.85)]),
      at(k.ring(.008, .0022, dk, { arc: PI, around: 8, seg: 5 }), 6.9, 5.7, 0).turn(0, PI / 2, PI),
      at(k.cone(.009, .022, dk, { seg: 8 }), -7, 5.2, 0).turn(0, 0, PI / 2).size(1, .7, 1),
      at(k.moving(k.group(wings), { axis: 'z', sway: .28 }), .4, 8.8, 0),
      [-1, 1].map(s => [-1.5, 2].map(x => rod([x, 2.5, s * 2.5], [x + .5, .3, s * 3.6], .4, dk))),
      [-1, 1].map(s => [-1.5, 2].map(x => at(S(.7, dk, { seg: 6 }), x + .5, .6, s * 3.6))),
    ];
    };
    return [k.group(whole()).size(.86)];
  } },

  { id: 'h3-beekeeper', slot: 'hat', name: 'Beekeeper Hat', vi: 'Mũ người nuôi ong', build(k) {
    const { B, S, Y, L, O, at, rod } = tools(k), straw = 0xf6f1e2, sage = 0x3fae7a, net = 0x3d4a45;
    return [
      at(L([[0, 0], [7.4, 0], [7.3, .7], [4.8, 1.2], [4.6, 3.6], [3.4, 4.8], [0, 5.2]], straw, { seg: 24 }), 0, 7.6, 0),
      at(Y(4.75, 4.85, 1.3, sage, { seg: 24 }), 0, 9.4, 0),
      Array.from({ length: 20 }, (_, i) => { const a = i / 20 * PI * 2; return rod([Math.cos(a) * 6.9, 7.8, Math.sin(a) * 6.9], [Math.cos(a) * 6.2, .2, Math.sin(a) * 6.2], .13, net, { seg: 4 }); }),
      [[5.7, 6.75], [3.9, 6.6], [2.1, 6.4]].map(([y, r]) => at(O(r, .12, net, { around: 24, seg: 4 }), 0, y, 0).turn(PI / 2)),
      at(O(6.25, .45, sage, { around: 24, seg: 6 }), 0, .45, 0).turn(PI / 2),
      at(S(1.2, 0xffc71f, { seg: 10 }), -5.4, 9.9, 1.5).size(1.3, 1, 1), at(O(1.02, .3, 0x2b2233, { around: 12, seg: 5 }), -5.4, 9.9, 1.5).turn(0, PI / 2, 0),
      [-1, 1].map(s => at(S(1, 0xd4f4ff, { seg: 8 }), -5.3, 11.2, 1.5 + s * .8).size(.8, .3, 1).turn(-s * .5)),
    ];
  } },

  { id: 'h3-sunflower', slot: 'hat', name: 'Happy Sunflower', vi: 'Hoa hướng dương', build(k) {
    const { T, B, S, Y, O, L, W, at, rod } = tools(k), petal = 0xffc21a, petal2 = 0xff9a14, seed = 0x6b3a1e, leaf = 0x35a84a;
    const petals = (n, c, r, z, off) => Array.from({ length: n }, (_, i) => { const a = (i + off) / n * PI * 2; return k.group(at(S(1.7, c, { seg: 7 }), r, 0, z).size(1.35, .65, .3)).turn(0, 0, a); });
    const head = k.group(petals(12, petal, 4.1, .2, 0), petals(12, petal2, 4, -.4, .5), at(Y(3.5, 3.5, 1.6, seed, { seg: 20 }), 0, 0, .2).turn(PI / 2),
      [-1, 1].map(s => [at(S(.6, 0x1d1420, { seg: 8 }), s * 1.3, .6, 1.1), at(S(.2, 0xffffff, { glow: 1, seg: 6 }), s * 1.1, .85, 1.65), at(S(.55, 0xff7a7a, { seg: 8 }), s * 2.2, -.5, .95).size(1, .7, .4)]),
      at(k.ring(.011, .0028, 0x1d1420, { arc: PI, around: 10, seg: 5 }), 0, -.6, 1.15).turn(0, 0, PI));
    return [
      at(k.dome(.05, leaf), 0, 0, 0).size(1, .4, 1),
      rod([-1, 1, 0], [-.8, 7, 0], .7, leaf),
      [-1, 1].map(s => at(S(2.6, 0x4cc25a, { seg: 10 }), -.8, 3, s * 4).size(.8, .22, 1.35).turn(-s * .4)),
      at(head.turn(0, PI / 2, 0).size(.94), 0, 6.9, 0),
    ];
  } },

  { id: 'h3-blossom', slot: 'hat', name: 'Tết Peach Blossom', vi: 'Cành đào ngày Tết', build(k) {
    const { T, S, Y, L, O, W, at, flower } = tools(k), bark = 0x5a3426, pink = 0xff6fa0, pale = 0xffa9c6, pot = 0x1d8fa8;
    const branch = (pts, r) => W(pts, r, bark, { along: 6, seg: 5 });
    const fl = [[[4.6, 8.2, 2.6], 1], [[1.2, 11.7, -.6], 1.05], [[-3, 10.6, -4.6], 1], [[.8, 8.6, -5.6], .9], [[-4.2, 8.8, 3.8], 1], [[-1, 11.2, 3.4], .9], [[3.4, 10.4, -2.8], .9], [[2, 6.4, 5.4], .85], [[-5, 7, -1.6], .85]];
    return [
      at(L([[0, 0], [3.2, 0], [4.6, 1.4], [4.6, 2.8], [3.7, 3.8], [4.2, 4.4], [3.4, 4.5], [0, 4.3]], pot, { seg: 20 }), 0, 0, 0),
      at(O(4.65, .35, 0xffc93c, { around: 24, seg: 6 }), 0, 2.1, 0).turn(PI / 2),
      branch([[0, 4, 0], [.8, 6, .4], [-.4, 8, -.3], [.6, 10, -.2], [1, 11.8, -.5]], .75),
      branch([[.6, 6, .4], [2.6, 7.2, 1.6], [4.4, 8, 2.6]], .45), branch([[-.3, 7.8, -.2], [-1.8, 9, -2.4], [-3, 10.4, -4.4]], .45), branch([[.2, 6.6, 0], [.4, 8, -3], [.8, 8.6, -5.4]], .35),
      branch([[-.2, 7.4, 0], [-2.4, 8, 1.8], [-4.2, 8.8, 3.6]], .4), branch([[0, 9, 0], [-.8, 10.4, 1.8], [-1, 11.2, 3.2]], .3), branch([[.4, 9.6, -.3], [2.2, 10, -1.6], [3.3, 10.4, -2.7]], .3), branch([[.3, 5.2, .2], [1.4, 6, 3], [2, 6.4, 5.2]], .35), branch([[0, 5.4, 0], [-3, 6.6, -.8], [-5, 7, -1.6]], .35),
      fl.map(([p, r], i) => [flower(p, [p[0] * .35 + .5, .8, p[2] * .35], r * 1.7, i % 3 ? pink : pale), flower([p[0] - .2, p[1] - .3, p[2]], [-1, .5, p[2] * .2], r * 1.3, i % 3 ? pale : pink, 0xffd23f, false)]),
    ];
  } },

  { id: 'h3-lion', slot: 'hat', name: 'Lion Dance', vi: 'Đầu lân múa', build(k) {
    const { T, B, S, Y, L, O, W, at, rod } = tools(k), jade = 0x12b3a0, pink = 0xff5d9e, fur = 0xfff6ea, gold = 0xffc72a, dk = 0x1d1b2a;
    const puff = (p, r, c = fur) => at(S(r, c, { seg: 6 }), ...p);
    return [
      at(S(4, pink, { seg: 12 }), 1.2, 1.8, 0).size(1.35, .45, 1.45),
      at(S(5.5, jade, { seg: 16 }), -1, 7, 0).size(1.05, .9, 1.15),
      at(S(3.2, jade, { seg: 12 }), 3.6, 5.4, 0).size(1, .7, 1.5),
      at(S(1.5, pink, { seg: 10 }), 6.3, 6, 0).size(.7, .8, 1.3),
      at(B(3, 1.2, 6, dk), 3.6, 3.5, 0),
      [-1.6, 0, 1.6].map(z => at(B(.7, 1, .9, fur), 5.5, 3.5, z)),
      [-1, 1].map(s => [at(S(2, fur, { seg: 10 }), 4.2, 8.5, s * 2.8), at(S(1.05, dk, { seg: 10 }), 5.9, 8.6, s * 2.8), at(S(.35, 0xffffff, { glow: 1, seg: 6 }), 6.8, 9.1, s * 2.5),
        [0, 1, 2].map(i => puff([3.9 - i * .5, 10.7 + (i === 1 ? .3 : 0), s * (1.8 + i * 1.3)], 1.15)),
        at(k.cone(.022, .045, pink, { seg: 10 }), -2, 10.6, s * 5).turn(s * .8), puff([-2, 11.5, s * 5.9], .8, gold)]),
      Array.from({ length: 7 }, (_, i) => { const a = -PI * .55 + i * PI * 1.1 / 6; return puff([1.5 + Math.cos(a) * 4.7, 2.2, Math.sin(a) * 6], 1.35); }),
      Array.from({ length: 5 }, (_, i) => puff([-5.4 - Math.sin(i / 4 * PI) * .7, 3 + i * 1.8, 0], 1.3, i % 2 ? pink : gold)),
      at(k.cone(.015, .035, gold, { seg: 10 }), 1.6, 11.3, 0).turn(0, 0, -.3),
      at(O(3, .35, gold, { around: 18, seg: 6 }), .6, 10.9, 0).turn(PI / 2, -.25),
    ];
  } },

  { id: 'h3-snowglobe', slot: 'hat', name: 'Snow Globe', vi: 'Quả cầu tuyết', build(k) {
    const { T, B, S, Y, L, O, geo, at } = tools(k), base = 0x7b3fb8, glass = 0xbfeaff, green = 0x1f9e5a, snow = 0xffffff;
    return [
      at(L([[0, 0], [6.2, 0], [6.2, .9], [5, 1.4], [4.6, 3], [0, 3]], base, { seg: 24 }), 0, 0, 0),
      at(O(4.9, .4, 0xffc93c, { around: 24, seg: 6 }), 0, 2.8, 0).turn(PI / 2),
      [PI / 4, -PI / 4].map(q => at(O(5.3, .2, glass, { around: 24, seg: 4 }), 0, 7.4, 0).turn(0, q, 0)), at(S(.8, glass, { seg: 8 }), 0, 12.3, 0).size(1, .7, 1),
      at(k.ring(.047, .0028, snow, { glow: 1, arc: .9, around: 8, seg: 4 }), 0, 7.4, 0).turn(0, PI / 2 + .5, .7),
      at(S(4, snow, { seg: 16 }), 1, 3.2, 0).size(.85, .4, 1),
      [[3, 5], [2.4, 6.6], [1.7, 8.1]].map(([r, y]) => at(k.cone(r * C, .028, green, { seg: 12 }), .4, y, -1.8)),
      at(S(1.7, snow, { seg: 12 }), 1.8, 5.4, 2.1), at(S(1.2, snow, { seg: 12 }), 1.8, 7.7, 2.1), at(k.cone(.0035, .016, 0xff8a1f, { seg: 8 }), 3.5, 7.7, 2.1).turn(0, 0, -PI / 2),
      [-.45, .45].map(z => at(S(.22, 0x1d1b2a, { seg: 6 }), 2.95, 8.1, 2.1 + z)), at(Y(.8, .8, 1.2, 0xff5d5d, { seg: 10 }), 1.8, 9.2, 2.1),
      [[2.5, 10, -.5], [3.6, 8, .2], [1.5, 11, 1.4], [3, 6.2, -3.4], [2, 9.4, -3.6], [3.4, 9.8, 1.2]].map(p => at(S(.32, snow, { glow: 1, seg: 6 }), ...p)),
    ];
  } },

  { id: 'h3-pumpkin', slot: 'hat', name: 'Grinning Pumpkin', vi: 'Bí ngô cười', build(k) {
    const { T, B, S, Y, W, at } = tools(k), o1 = 0xff7d12, o2 = 0xf06a08, stem = 0x3f9a3a, glow = 0xfff27a;
    const tri = (w, h) => k.plate(s => { s.moveTo(-w * C, 0); s.lineTo(w * C, 0); s.lineTo(0, h * C); }, .5 * C, glow, { glow: 1 });
    const mouth = k.plate(s => { [[-3.2, .8], [-1.8, .2], [-1.2, .9], [-.4, .1], [.6, .1], [1.2, .9], [1.8, .2], [3.2, .8], [2, -1.2], [0, -1.8], [-2, -1.2]].forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x * C, y * C)); }, .5 * C, glow, { glow: 1 });
    const face = (m, y, z, x) => at(k.group(m).turn(0, PI / 2, 0), x, y, z);
    return [
      k.around(8, i => at(S(4, i % 2 ? o2 : o1, { seg: 12 }), 3.2, 4.9, 0).size(1, 1.22, .72)),
      at(S(5.4, o2, { seg: 16 }), 0, 4.9, 0).size(1, .86, 1),
      face(tri(1.1, 1.7), 5.8, -2.2, 6.85), face(tri(1.1, 1.7), 5.8, 2.2, 6.85), face(mouth, 3.8, 0, 6.95),
      W([[0, 9, 0], [-.2, 11, 0], [1, 12.3, .2]], .85, stem, { along: 8 }),
      at(S(2.2, 0x55c24a, { seg: 10 }), -2.2, 9.8, 1.8).size(1.2, .22, .9).turn(.2, -.6, -.1),
      W([[.2, 9.8, -.3], [-1.4, 10.6, -2], [-.4, 11.2, -3], [.2, 10.4, -3.4], [-.6, 10.2, -4.2]], .25, stem, { along: 20 }),
    ];
  } },

  { id: 'h3-umbrella', slot: 'hat', name: 'Umbrella Hat', vi: 'Nón ô che mưa', build(k) {
    const { T, B, S, Y, O, geo, at, rod } = tools(k), a = 0x10b5c9, b = 0xff5d8f, R = 7.3;
    const gores = Array.from({ length: 8 }, (_, i) => geo(k.cone(R * C, .045, i % 2 ? b : a), new T.ConeGeometry(R * C, 4.4 * C, 3, 1, true, i * PI / 4, PI / 4)));
    const tips = Array.from({ length: 8 }, (_, i) => at(S(.3, 0xffffff, { seg: 6 }), Math.sin(i * PI / 4) * R, 6.8, Math.cos(i * PI / 4) * R));
    return [
      gores.map(g => at(g, 0, 9, 0)), tips, at(S(.8, 0xffd23f, { seg: 10 }), 0, 11.5, 0),
      at(Y(.45, .45, 9, 0xdfe6ee, { seg: 8, metal: 1 }), 0, 6.4, 0),
      at(O(5.2, .75, 0x2e3440, { around: 24 }), 0, .75, 0).turn(PI / 2),
      at(Y(1.3, 1.6, 1.6, 0xffd23f, { seg: 12 }), 0, 2.2, 0),
      [0, 1, 2, 3].map(i => { const q = i * PI / 2 + PI / 4; return rod([Math.cos(q) * 5.2, 1, Math.sin(q) * 5.2], [0, 2.4, 0], .4, 0x2e3440); }),
    ];
  } },

  { id: 'h3-sakura', slot: 'hat', name: 'Blossom Crown', vi: 'Vòng hoa anh đào', build(k) {
    const { T, S, W, at, flower } = tools(k), pink = 0xff8ab8, white = 0xffe4ef, leaf = 0x46b552, vine = 0x3d7a3a, R = 5.6;
    const ring = (ph, y) => W(Array.from({ length: 16 }, (_, i) => { const a = i / 16 * PI * 2, r = R + Math.cos(a * 4 + ph) * .5; return [Math.cos(a) * r, y + Math.sin(a * 4 + ph) * .55, Math.sin(a) * r]; }), .6, vine, { closed: true, along: 32, seg: 4 });
    return [
      ring(0, 1.15), ring(PI, 1.35),
      Array.from({ length: 9 }, (_, i) => { const a = i / 9 * PI * 2, big = i === 0 ? 3.5 : (i === 1 || i === 8) ? 2.9 : 2.3, h = i === 0 ? 4 : (i === 1 || i === 8) ? 3.4 : 2.8; return flower([Math.cos(a) * 5.6, h, Math.sin(a) * 5.6], [Math.cos(a), .75, Math.sin(a)], big, i % 2 ? white : pink); }),
      Array.from({ length: 9 }, (_, i) => { const a = (i + .5) / 9 * PI * 2; return k.group(at(S(1.5, leaf, { seg: 6 }), 5.8, 2.4, 0).size(.45, 1.25, .8).turn(0, 0, -.5)).turn(0, -a, 0); }),
    ];
  } },
];

// kit.group flattens one level only: here the parts may be nested as deep as is handy
export default PIECES.map(p => ({ ...p, build: k => p.build({ ...k, group: (...q) => k.group(...q.flat(Infinity)) }).flat(Infinity) }));
