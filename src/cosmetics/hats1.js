// Hats people wear. Everything is drawn in centimetres and shrunk once by cm(). +x is the front.
const PI = Math.PI;
const cm = (k, ...parts) => [k.group(...parts).size(.01)];
/** move every vertex of a part: f(vector) changes it in place */
function bend(k, part, f) {
  const g = part.geometry, p = g.attributes.position, v = new k.THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return part;
}
/** a soft tapering tail along a curve, in stripes of the given colours */
function tail(k, points, radius, colors) {
  const T = k.THREE, curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))), up = new T.Vector3(0, 1, 0), n = colors.length;
  return colors.map((c, i) => bend(k, k.tube(1, 1, 1, c, { open: 1, seg: n > 6 ? 16 : 20 }), v => {
    const t = (i + Math.round((v.y + .5) * 4) / 4) / n, q = new T.Quaternion().setFromUnitVectors(up, curve.getTangentAt(t));
    const side = new T.Vector3(v.x, 0, v.z).multiplyScalar(radius(t)).applyQuaternion(q); v.copy(curve.getPointAt(t)).add(side);
  }));
}
const star = (R, r, n = 5) => s => { for (let i = 0; i <= n * 2; i++) { const a = PI / 2 + i * PI / n, d = i % 2 ? r : R; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d); } };

export default [
  { id: 'h1-tophat', slot: 'hat', name: 'Top Hat', vi: 'Mũ chóp cao', build(k) {
    return cm(k,
      k.lathe([[0, 0], [7, 0], [7.3, .5], [7, 1.1], [6.6, .9], [0, .9]], 0x2b2d4a),
      k.lathe([[4.7, .8], [4.4, 5], [4.9, 11.6], [4.6, 12], [0, 12]], 0x2b2d4a),
      k.tube(4.74, 4.85, 2.6, 0xf08a24, { open: 1, seg: 24 }).at(0, 2.3, 0),
      // bow and buckle on the right side
      k.box(2.6, 2, .5, 0xf08a24).at(-1.1, 2.3, 4.9).turn(0, 0, .25), k.box(2.6, 2, .5, 0xf08a24).at(1.1, 2.3, 4.9).turn(0, 0, -.25),
      k.box(1.2, 2.3, 1, 0xfff1d0).at(0, 2.3, 4.9));
  } },

  { id: 'h1-bobble', slot: 'hat', name: 'Bobble Hat', vi: 'Mũ len quả bông', build(k) {
    const knit = 0x18968c, cream = 0xfff1d8;
    const ribs = (part, n, d) => bend(k, part, v => { const f = 1 + d * Math.cos(Math.atan2(v.z, v.x) * n); v.x *= f; v.z *= f; });
    return cm(k,
      ribs(k.lathe([[5.9, 0], [6.5, .3], [6.7, 1.6], [6.4, 3], [5.6, 3.1]], cream, { seg: 72 }), 24, .035),
      ribs(k.lathe([[5.9, 2.6], [5.95, 4.6], [5.2, 6.8], [3.6, 8.4], [1.6, 9.3], [0, 9.4]], knit, { seg: 64 }), 16, .035),
      ribs(k.lathe([[5.9, 4.1], [6.12, 4.6], [5.75, 5.7]], cream, { seg: 64 }), 16, .035),
      bend(k, k.ball(2.4, cream, { seg: 20 }), v => { const h = Math.sin(v.x * 5.1) * Math.sin(v.y * 4.3) * Math.sin(v.z * 4.7); v.multiplyScalar(1 + .16 * h); }).at(0, 10.4, 0));
  } },

  { id: 'h1-cap', slot: 'hat', name: 'Baseball Cap', vi: 'Mũ lưỡi trai', build(k) {
    const green = 0x23834a, cream = 0xfff1d8;
    const dome = (c, o) => k.dome(1, c, o).size(5.3, 6.2, 5.3).at(-2.15, .6, 0);
    return cm(k,
      dome(green), k.tube(5.35, 5.35, .8, 0x17603a, { open: 1, seg: 28 }).at(-2.15, .4, 0),
      // cream front panel, a skin just over the crown
      bend(k, k.ball(1, cream, { seg: 20 }), v => { const a = Math.max(-.85, Math.min(.85, Math.atan2(v.z, v.x))), e = Math.max(.06, Math.min(1.05, Math.asin(Math.max(-1, Math.min(1, v.y))))); v.set(Math.cos(a) * Math.cos(e) * 5.47, Math.sin(e) * 6.36, Math.sin(a) * Math.cos(e) * 5.47); }).at(-2.15, .6, 0),
      // peak
      bend(k, k.plate(s => { s.moveTo(0, -4.6); s.bezierCurveTo(3.6, -5.8, 6.1, -3.8, 6.1, 0); s.bezierCurveTo(6.1, 3.8, 3.6, 5.8, 0, 4.6); s.quadraticCurveTo(1.8, 0, 0, -4.6); }, .7, 0x17603a, { curve: 10 }), v => { const x = v.x, y = v.y, z = v.z; v.set(x, z - .028 * y * y + .75 - .02 * x, y); }).at(1.35, .15, 0),
      k.ball(.75, 0xf08a24, { seg: 12 }).at(-2.15, 6.9, 0),
      k.group(k.plate(star(1.7, .8), .5, 0xf08a24).turn(0, PI / 2, 0)).turn(0, 0, .55).at(2.55, 3.7, 0));
  } },

  { id: 'h1-nonla', slot: 'hat', name: 'Nón Lá', vi: 'Nón lá', build(k) {
    const leaf = 0xf3e2ae, stitch = 0xc29a55, silk = 0xd8438f;
    const R = 7.3, y0 = 2.3, H = 7.8, r = y => R * (1 - (y - y0) / H);
    const ribbon = s => k.wire([[-.6, 4.6, 4.6 * s], [.2, 2, 6.1 * s], [3.2, .5, 5.6 * s], [6, .55, 2.8 * s], [6.7, 1.1, .3 * s]], .42, silk, { along: 22, seg: 6 });
    const loop = s => k.wire([[6.8, 1.2, 0], [7, 2.1, 1.5 * s], [6.9, 1.6, 2.8 * s], [6.9, .5, 1.9 * s], [6.8, 1.1, 0]], .45, silk, { along: 16, seg: 5 });
    return cm(k,
      k.lathe([[R, y0], [r(y0 + .5), y0 + .5], [r(9.8), 9.8], [0, y0 + H + .15]], leaf, { seg: 32 }),
      k.lathe([[R - .35, y0 - .02], [0, y0 + H - .9]], 0xd9bd7c, { seg: 32 }),
      [3.1, 4, 5, 6, 7, 8, 9].map(y => k.ring(r(y) + .03, .08, stitch, { seg: 3, around: 20 }).turn(PI / 2, 0, 0).at(0, y, 0)),
      k.ring(R - .05, .22, stitch, { seg: 5, around: 32 }).turn(PI / 2, 0, 0).at(0, y0 + .05, 0),
      // inner head band it rests on
      k.tube(3.2, 3.2, 3.8, 0x8c6a35, { open: 1 }).at(0, 1.9, 0),
      ribbon(1), ribbon(-1), loop(1), loop(-1), k.ball(.8, silk, { seg: 10 }).at(6.7, 1.15, 0));
  } },

  { id: 'h1-sunhat', slot: 'hat', name: 'Straw Sun Hat', vi: 'Mũ cói đi biển', build(k) {
    const straw = 0xf2d58c, weave = 0xcfa453, coral = 0xf26b5b;
    const wave = v => { const d = Math.hypot(v.x, v.z), a = Math.atan2(v.z, v.x); if (d > 4.7) v.y += (d - 4.7) / 2.6 * (.5 - .5 * Math.cos(2 * a)) * .9; };
    const flower = k.group(k.around(6, () => k.ball(1, 0xffffff, { seg: 8 }).size(1.1, .4, .75).at(1.25, 0, 0)), k.ball(.75, 0xf08a24, { seg: 8 }).at(0, .35, 0));
    return cm(k,
      [[0, 4.6, .9], [4.6, 5.6, .72], [5.6, 6.5, .8], [6.5, 7.35, .85]].map(([a, b, y], i) => bend(k, k.lathe([[a, y - .7], [b, y - .65], [b, y + .05], [a, y + .15]], i % 2 ? weave : straw, { seg: 40 }), wave)),
      k.lathe([[4.7, .7], [4.55, 4.6], [3.9, 6.3], [2.4, 7.2], [0, 7.4]], straw, { seg: 32 }),
      k.ring(3.3, .16, weave, { seg: 4, around: 32 }).turn(PI / 2, 0, 0).at(0, 6.72, 0),
      k.tube(4.76, 4.86, 2, coral, { open: 1, seg: 32 }).at(0, 2.1, 0),
      k.box(.6, 1.5, 3.4, coral).at(-5.4, 1.7, 1).turn(.35, -.1, -.35), k.box(.6, 1.5, 3.4, coral).at(-5.4, 1.7, -1).turn(-.35, .1, -.35),
      k.ball(.95, coral, { seg: 10 }).at(-4.9, 2.1, 0),
      flower.turn(1.15, .75, 0).at(3.55, 2.5, 3.55));
  } },

  { id: 'h1-chef', slot: 'hat', name: 'Chef Hat', vi: 'Mũ đầu bếp', build(k) {
    const white = 0xfdfcf7, teal = 0x1d8f9c;
    return cm(k,
      k.tube(4.5, 4.5, 4.8, white, { seg: 32, open: 1 }).at(0, 2.4, 0),
      k.tube(4.62, 4.62, 1.3, teal, { seg: 32, open: 1 }).at(0, .65, 0),
      // one puffy pleated crown
      bend(k, k.lathe([[4.45, 4.4], [5.6, 5.3], [6.7, 7.2], [6.9, 9], [6, 10.8], [3.9, 12], [1.8, 12.5], [0, 12.3]], white, { seg: 64 }), v => { const a = Math.atan2(v.z, v.x), w = Math.min(1, Math.max(0, (v.y - 4.4) / 2)), f = 1 + w * (.085 * Math.abs(Math.sin(a * 4)) - .05); v.x *= f; v.z *= f; v.y += w * (v.y > 9 ? .35 * Math.abs(Math.sin(a * 4)) : 0); }),
      [-.34, .34].map(a => k.ball(.55, teal).at(Math.cos(a) * 4.5, 2.9, Math.sin(a) * 4.5)));
  } },

  { id: 'h1-beret', slot: 'hat', name: 'Beret', vi: 'Mũ nồi', build(k) {
    const plum = 0x8a2f73;
    const top = k.group(
      k.lathe([[4.6, -.8], [6.4, -.1], [6.9, 1.1], [6, 2.4], [3.6, 3.3], [0, 3.6]], plum, { seg: 32 }),
      k.wire([[0, 3.4, 0], [0, 4.6, 0], [.5, 5.4, .2]], .45, plum, { along: 8 }),
      k.ball(.47, plum).at(.5, 5.4, .2),
      // a little star pin lying on the cloth
      k.group(k.group(k.plate(star(1.5, .7), .5, 0xfff1d8).turn(-PI / 2, 0, 0)).turn(0, 0, -.42).at(4.5, 2.85, 0)).turn(0, -.3, 0)).turn(.27, 0, -.1).at(-.3, 3.2, .3);
    return cm(k,
      k.lathe([[4.7, 0], [4.9, .5], [4.8, 1.6], [4.6, 3.2], [3.6, 4.2]], 0x3d1a40, { seg: 32 }), top);
  } },

  { id: 'h1-bowler', slot: 'hat', name: 'Bowler Hat', vi: 'Mũ quả dưa', build(k) {
    const coal = 0x3a3f47, mint = 0x39b98a;
    const curl = v => { const d = Math.hypot(v.x, v.z); if (d > 5.3) v.y += (d - 5.3) * Math.abs(v.z / d) * .75; };
    return cm(k,
      bend(k, k.lathe([[4.9, 0], [6.8, .1], [7.2, .9], [6.6, 1.15], [6.2, .8], [4.9, .9]], coal, { seg: 40 }), curl),
      k.lathe([[5.1, .5], [5.2, 4], [4.9, 6.4], [3.8, 8.3], [2, 9.4], [0, 9.7]], coal, { seg: 32 }),
      k.tube(5.3, 5.3, 2, mint, { open: 1, seg: 32 }).at(0, 2.1, 0),
      // a feather tucked in the band
      k.group(k.plate(s => { s.moveTo(0, .2); s.quadraticCurveTo(1.7, 1.4, 1.5, 3); s.lineTo(.7, 3.1); s.lineTo(1.4, 3.8); s.quadraticCurveTo(1.1, 5.4, 0, 6.4); s.quadraticCurveTo(-1.5, 4.8, -1.4, 2.8); s.lineTo(-.6, 2.5); s.lineTo(-1.2, 1.8); s.quadraticCurveTo(-.9, .7, 0, .2); }, .4, 0xf08a24, { curve: 8 }), k.wire([[0, -.4, .3], [0, 3, .55], [.05, 5.6, .45]], .14, 0xfff1d8)).turn(-.05, 0, .55).at(1.2, 2, 5.4));
  } },

  { id: 'h1-cowboy', slot: 'hat', name: 'Cowboy Hat', vi: 'Mũ cao bồi', build(k) {
    const hide = 0xa45a2c, dark = 0x70391c, turq = 0x22b5b0;
    const roll = v => { const s = Math.max(0, Math.abs(v.z) - 3.6) / 3.6; v.y += s * s * 3.4 - Math.max(0, Math.abs(v.x) - 4.5) * .12; };
    return cm(k, k.group(
      // brim: an oval with its sides rolled up
      [k.lathe([[4.4, 1], [5.5, 1], [6.4, 1], [6.9, 1.05], [7.15, 1.35], [6.9, 1.6], [6.4, 1.6], [5.5, 1.6], [4.4, 1.6]], hide, { seg: 48 }),
        k.ring(7.05, .25, dark, { around: 48 }).turn(PI / 2, 0, 0).at(0, 1.35, 0)].map(p => { if (p.rotation.x) { p.geometry.rotateX(PI / 2); p.geometry.translate(0, 1.35, 0); p.rotation.set(0, 0, 0); p.position.set(0, 0, 0); } return bend(k, p, v => { v.x *= 1.025; roll(v); }); }),
      // crown with a crease along the top and pinched front
      bend(k, k.lathe([[4.86, 1.15], [4.8, 3], [4.4, 6.5], [4, 8.8], [3, 9.8], [1.5, 10], [0, 10]], hide, { seg: 40 }), v => { if (v.y > 6) { const w = (v.y - 6) / 4; v.y -= w * 2.2 * Math.max(0, 1 - Math.abs(v.z) / 2.4); if (v.x > 0) v.z *= 1 - .28 * w * (v.x / 4.4); } v.x *= 1.08; }),
      k.tube(4.86, 4.98, 1.7, turq, { open: 1, seg: 40 }).size(1.085, 1, 1.01).at(0, 2.55, 0),
      k.plate(star(1.5, .7), .5, 0xfff1d8).turn(0, PI / 2, 0).at(5.2, 2.7, 0)).at(0, -.65, 0));
  } },

  { id: 'h1-bucket', slot: 'hat', name: 'Bucket Hat', vi: 'Mũ tai bèo', build(k) {
    const sage = 0x4f9d7d, dk = 0x2f6c58, cream = 0xfff1d8;
    const loop = (r, y, c) => k.ring(r, .11, c, { seg: 4, around: 40 }).turn(PI / 2, 0, 0).at(0, y, 0);
    return cm(k,
      k.lathe([[7.3, 0], [7.4, .35], [5.2, 3.2], [4.9, 3]], sage, { seg: 40 }),
      loop(6.75, 1.25, cream), loop(6.05, 2.15, cream),
      k.lathe([[5.2, 3], [4.6, 7.4], [4, 8.2], [0, 8.5]], sage, { seg: 40 }),
      k.tube(5.03, 5.22, 1.6, dk, { open: 1, seg: 40 }).at(0, 4, 0),
      k.group(k.box(1, 2.9, 3.4, cream), k.box(1.2, .9, 3.6, 0xf08a24).at(0, 1.2, 0), k.ball(.35, dk).at(.65, 1.1, 0)).turn(0, 0, .13).at(4.8, 5.2, 0));
  } },

  { id: 'h1-party', slot: 'hat', name: 'Party Hat', vi: 'Mũ sinh nhật', build(k) {
    const pink = 0xe8488a, teal = 0x22b5b0, cream = 0xfff1d8;
    const R = 5.4, H = 10.6, r = y => R * (1 - (y - .5) / H) + .1;
    return cm(k,
      Array.from({ length: 6 }, (_, i) => { const a = .5 + i * 1.6, b = a + 1.6; return k.tube(r(b), r(a), 1.6, i % 2 ? teal : pink, { open: 1, seg: 32 }).at(0, (a + b) / 2, 0); }),
      k.around(16, () => k.ball(1.05, cream, { seg: 8 }).at(R + .1, .95, 0)),
      bend(k, k.ball(1.8, cream, { seg: 20 }), v => { const h = Math.sin(v.x * 6) * Math.sin(v.y * 5.3) * Math.sin(v.z * 5.6); v.multiplyScalar(1 + .25 * h); }).at(0, 10.9, 0));
  } },

  { id: 'h1-wizard', slot: 'hat', name: 'Wizard Hat', vi: 'Mũ phù thủy', build(k) {
    const night = 0x4a2f9e, gold = 0xffd257;
    const pts = [[0, .5, 0], [-.1, 4, 0], [-.5, 7.4, 0], [-1.6, 10, 0], [-3.6, 11.2, .2], [-5.6, 10.2, .6], [-6.2, 8.4, 1]];
    const onCone = (a, y, R, part) => k.group(part.at(0, 0, 0)).turn(0, PI / 2 - a, 0).at(Math.cos(a) * R, y, Math.sin(a) * R);
    const stars = [[0, 4.3, 1.5], [1.9, 6.2, 1], [-1.8, 5.2, 1.15], [3.4, 3.6, 1]].map(([a, y, s]) => { const rr = 5.1 * Math.pow(1 - (y - .5) / 16.2, .95), x = y > 5.5 ? -.3 : -.1; const g = k.plate(star(s, s * .45), .6, gold); g.turn(-.3, 0, 0); return k.group(onCone(a, y, rr - .15, g)).at(x, 0, 0); });
    return cm(k,
      k.lathe([[4.6, 0], [7.2, 0], [7.4, .5], [6.8, .9], [4.8, 1]], night, { seg: 40 }),
      tail(k, pts, t => Math.max(.12, 5.1 * Math.pow(1 - t, .95)), Array(8).fill(night)),
      k.tube(4.95, 5.35, 1.4, 0x22b5b0, { open: 1, seg: 40 }).at(-.03, 1.6, 0),
      stars,
      k.ball(.85, gold, { glow: 1 }).at(-6.2, 8.1, 1.05));
  } },

  { id: 'h1-grad', slot: 'hat', name: 'Graduation Cap', vi: 'Mũ cử nhân', build(k) {
    const navy = 0x27305c, gold = 0xf7b62b;
    return cm(k,
      k.lathe([[5, 0], [5.3, .5], [4.6, 4.2], [3.6, 5.4]], navy, { seg: 32 }),
      k.box(10.4, .9, 10.4, navy).turn(0, PI / 4, 0).at(0, 5.6, 0),
      k.tube(5.22, 5.3, .9, 0x8a2f73, { open: 1, seg: 32 }).at(0, .75, 0),
      k.tube(1, 1.1, .6, gold).at(0, 6.3, 0),
      k.wire([[0, 6.4, 0], [2.4, 6.45, 2.4], [3.9, 6.3, 3.9], [4.5, 5.2, 4.5], [4.6, 4, 4.6]], .28, gold, { along: 24 }),
      k.ball(.65, gold).at(4.6, 4, 4.6),
      k.tube(.45, 1.15, 3, gold, { seg: 12 }).at(4.6, 2.3, 4.6));
  } },

  { id: 'h1-aviator', slot: 'hat', name: 'Aviator Cap', vi: 'Mũ phi công', build(k) {
    const hide = 0x8b4a2a, fur = 0xfff1d8, brass = 0xd9a441, lens = 0x3fc4d6;
    const goggle = s => k.group(
      k.tube(1.85, 2, 1.5, brass, { metal: 1, seg: 14 }).turn(0, 0, -PI / 2),
      k.ball(1.55, lens, { seg: 12 }).size(.5, 1, 1).at(.65, 0, 0),
      k.ball(.35, 0xffffff, { glow: 1, seg: 8 }).at(1.35, .55, .5)).turn(0, -.3 * s, .3).at(5.2, 5.2, 2.25 * s);
    const flap = s => k.group(
      k.ball(1, hide, { seg: 12 }).size(2.7, 3.2, .8),
      k.ball(1, fur, { seg: 12 }).size(2.9, 1, 1.05).at(0, -2.3, 0)).turn(-.22 * s, 0, 0).at(-.4, 3.3, 5.6 * s);
    return cm(k,
      k.lathe([[5.6, .6], [5.9, 3], [5.4, 5.8], [3.8, 7.9], [2, 8.8], [0, 9.1]], hide, { seg: 32 }),
      k.ring(5.7, .7, fur, { seg: 6, around: 24 }).turn(PI / 2, 0, 0).at(0, .7, 0),
      k.wire([[5.6, 3.6, 0], [4.9, 6.9, 0], [2.6, 8.75, 0], [0, 9.2, 0], [-2.6, 8.75, 0], [-4.9, 6.9, 0], [-5.9, 3, 0]], .22, 0x5a2d18, { along: 20, seg: 4 }),
      flap(1), flap(-1),
      k.tube(5.85, 5.95, 1.2, 0x2b2d4a, { open: 1, seg: 32 }).at(0, 4.7, 0),
      goggle(1), goggle(-1), k.box(.6, .5, 1.6, brass, { metal: 1 }).at(5.8, 5.4, 0));
  } },

  { id: 'h1-crown', slot: 'hat', name: 'Crown', vi: 'Vương miện', build(k) {
    const gold = 0xffc62e, velvet = 0x7b2a86, green = 0x1fb57a, pink = 0xf0508c;
    const n = 6, R = 6;
    const band = bend(k, k.tube(R, R, 1, gold, { open: 1, seg: 60, metal: 1 }), v => { const t = v.y + .5, a = Math.atan2(v.z, v.x), u = (a / (2 * PI) * n + n) % 1, tip = 1 - Math.abs(2 * u - 1); const f = 1 + t * .08; v.x *= f; v.z *= f; v.y = .4 + t * (3.6 + 4.6 * tip); });
    const at = (i, off) => (i + off) / n * 2 * PI;
    return cm(k,
      band,
      k.ring(R + .05, .6, gold, { metal: 1, seg: 6, around: 30 }).turn(PI / 2, 0, 0).at(0, .6, 0),
      Array.from({ length: n }, (_, i) => { const a = at(i, .5); return k.ball(.9, gold, { metal: 1, seg: 8 }).at(Math.cos(a) * R * 1.08, 9.1, Math.sin(a) * R * 1.08); }),
      Array.from({ length: n }, (_, i) => { const a = at(i, .5), a2 = at(i, 0); return [k.group(k.ball(1.25, i % 2 ? green : pink, { seg: 8 }).size(.55, 1.2, 1)).turn(0, -a, 0).at(Math.cos(a) * (R + .25), 3.6, Math.sin(a) * (R + .25)), k.ball(.55, 0xffffff, { seg: 6 }).at(Math.cos(a2) * (R + .2), 2.3, Math.sin(a2) * (R + .2))]; }).flat(),
      k.dome(1, velvet, { seg: 16 }).size(5.9, 6.6, 5.9).at(0, 1, 0),
      k.ball(1, gold, { metal: 1, seg: 12 }).at(0, 8.2, 0));
  } },

  { id: 'h1-nightcap', slot: 'hat', name: 'Sleeping Cap', vi: 'Mũ ngủ', build(k) {
    const blue = 0x9a7be0, cream = 0xfff1d8;
    const pts = [[0, .8, 0], [0, 4.6, 0], [-.2, 8, .8], [-.8, 9.3, 2.6], [-1.2, 8, 4.6], [-1.2, 5.4, 5.4], [-1, 3.4, 5.6]];
    return cm(k,
      tail(k, pts, t => .65 + 4.9 * Math.pow(1 - t, 1.5), Array.from({ length: 10 }, (_, i) => i % 2 ? cream : blue)),
      k.ring(5.45, .9, cream, { around: 36 }).turn(PI / 2, 0, 0).at(0, .9, 0),
      bend(k, k.ball(1.75, cream, { seg: 18 }), v => { const h = Math.sin(v.x * 6) * Math.sin(v.y * 5.3) * Math.sin(v.z * 5.6); v.multiplyScalar(1 + .2 * h); }).at(-1, 2.5, 5.45));
  } },

  { id: 'h1-newsboy', slot: 'hat', name: 'Newsboy Cap', vi: 'Mũ bánh tiêu', build(k) {
    const slate = 0x5d7488, dk = 0x3d4f60, cream = 0xfff1d8;
    const shape = new k.THREE.SplineCurve([[5, .4], [6.6, 2.4], [6.1, 4.3], [4, 5.7], [1.8, 6.3], [0, 6.4]].map(p => new k.THREE.Vector2(...p))).getPoints(12).map(p => [p.x, p.y]);
    const lean = v => { v.y += Math.max(0, v.x + 5) * .1; v.x = v.x * 1.01 - .55; };
    return cm(k,
      k.lathe([[4.9, 0], [5.15, 1], [4.95, 2.4]], dk, { seg: 32 }).at(-.5, 0, 0),
      // eight panels in two shades
      bend(k, k.lathe(shape, slate, { seg: 32 }), lean),
      Array.from({ length: 8 }, (_, i) => { const a = i / 8 * 2 * PI; return bend(k, k.wire(shape.map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r]), .17, cream, { along: 12, seg: 5 }), lean); }),
      k.ball(1, dk, { seg: 12 }).size(1.1, .65, 1.1).at(-.7, 6.55, 0),
      bend(k, k.plate(s => { s.moveTo(0, -4.6); s.bezierCurveTo(3, -4.8, 4.2, -2.6, 4.2, 0); s.bezierCurveTo(4.2, 2.6, 3, 4.8, 0, 4.6); s.quadraticCurveTo(1.4, 0, 0, -4.6); }, .8, dk, { curve: 16 }), v => { const x = v.x, y = v.y, z = v.z; v.set(x, z - .03 * y * y - .05 * x, y); }).at(3.2, 1.65, 0));
  } },
];
