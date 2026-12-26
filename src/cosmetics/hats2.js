// Silly things worn as hats: food, animals, plants, objects.
const PI = Math.PI;
const INK = 0x1d1a24, WHITE = 0xfdf8ee, PINK = 0xff7fa8;

/** two shiny eyes looking to +x */
const eyes = (k, x, y, z, r = .006) => [-1, 1].flatMap(s => [k.ball(r, INK, { seg: 10 }).at(x, y, s * z), k.ball(r * .35, WHITE, { seg: 6 }).at(x + r * .8, y + r * .4, s * z + r * .2)]);
/** a rope that is rounded at both ends */
const limb = (k, pts, r, color, o = {}) => [k.wire(pts, r, color, { along: o.along || 8, seg: 8 }), k.ball(r, color, { seg: 8 }).at(...pts[0]), k.ball(o.tip || r, color, { seg: 8 }).at(...pts[pts.length - 1])];

/** the same toolkit with coarser round things, to stay inside the triangle budget */
const lean = (k, f) => ({ ...k,
  ball: (r, c, o = {}) => k.ball(r, c, { ...o, seg: Math.max(6, Math.round((o.seg || 16) * f)) }),
  ring: (r, t, c, o = {}) => k.ring(r, t, c, { ...o, seg: Math.max(5, Math.round((o.seg || 8) * f)), around: Math.max(8, Math.round((o.around || 24) * f)) }),
  wire: (pts, r, c, o = {}) => k.wire(pts, r, c, { ...o, seg: Math.max(5, Math.round((o.seg || 6) * f)), along: Math.max(2, Math.round((o.along || 20) * f)) }),
});

const PIECES = [
  { id: 'h2-duck', slot: 'hat', name: 'Teal Duck', vi: 'Vịt cao su xanh', build: k => {
    const T = 0x19bfb4, D = 0x0f9e99, O = 0xff8a2a;
    return [
      k.ball(.05, T, { seg: 20 }).size(1.2, .8, 1.05).at(-.006, .0403, 0),
      k.cone(.024, .04, T, { seg: 12 }).turn(0, 0, .75).at(-.052, .062, 0),
      k.ball(.035, T, { seg: 20 }).at(.022, .09, 0),
      k.ball(.016, O, { seg: 12 }).size(1.15, .5, 1.25).at(.056, .083, 0),
      ...eyes(k, .049, .1, .016),
      ...[-1, 1].map(s => k.ball(.026, D, { seg: 14 }).size(1.25, .7, .4).turn(0, 0, .25).at(-.012, .046, s * .05)),
    ];
  } },
  { id: 'h2-pancakes', slot: 'hat', name: 'Pancake Stack', vi: 'Chồng bánh kếp', build: k => {
    const CAKE = 0xf0ad52, EDGE = 0xfbd98f, SYR = 0xa4420f;
    const cake = (y, x, z, r) => [k.lathe([[0, 0], [r - .006, 0], [r, .006], [r, .010]], EDGE).at(x, y, z), k.lathe([[r, .010], [r, .014], [r - .006, .019], [0, .019]], CAKE).at(x, y, z)];
    return [
      k.lathe([[0, 0], [.05, 0], [.074, .01], [.07, .013], [0, .013]], 0xb9a2f0),
      ...cake(.012, 0, 0, .062), ...cake(.030, .003, -.002, .059), ...cake(.048, -.002, .002, .056),
      k.lathe([[0, 0], [.044, 0], [.04, .006], [0, .007]], SYR).at(0, .066, 0),
      ...[[.3, .032], [1.7, .02], [3.4, .036], [4.9, .024]].flatMap(([a, len]) => limb(k, [[Math.cos(a) * .035, .07, Math.sin(a) * .035], [Math.cos(a) * .056, .066, Math.sin(a) * .056], [Math.cos(a) * .059, .066 - len, Math.sin(a) * .059]], .006, SYR)),
      k.box(.028, .012, .028, 0xffe27a).turn(0, .5, 0).at(-.012, .077, -.008),
      k.lathe([[0, 0], [.012, .008], [.018, .022], [.013, .03], [0, .032]], 0xe8324f, { seg: 14 }).turn(0, 0, -.25).at(.014, .07, .012),
      k.around(5, () => k.ball(.008, 0x37a84a, { seg: 8 }).size(1.3, .35, .6).at(.008, 0, 0)).at(.022, .102, .012),
    ];
  } },
  { id: 'h2-pho', slot: 'hat', name: 'Phở Bowl', vi: 'Tô phở', build: k => {
    const B = 0x1f8f7a, broth = 0xd9842b;
    const stick = (z) => k.wire([[-.066, .1, z - .018], [.05, .068, z + .006]], .0036, 0xb4532a, { along: 1, seg: 8 });
    return [
      k.lathe([[0, 0], [.032, 0], [.034, .01], [.056, .028], [.069, .052], [.072, .064]], B),
      k.lathe([[.072, .064], [.069, .068], [.064, .064], [.056, .05]], WHITE),
      k.ring(.0635, .004, WHITE, { around: 32 }).turn(PI / 2, 0, 0).at(0, .043, 0),
      k.lathe([[0, .0615], [.064, .0615]], broth),
      ...[0, 1, 2, 3].map(i => k.wire([[-.04, .063, -.03 + i * .012], [-.012, .07, -.01 + i * .008], [.01, .064, -.03 + i * .014], [.038, .068, -.018 + i * .012]], .0033, 0xfff1c4, { along: 14 })),
      ...[[.028, .022, .3], [.008, .037, -.4]].map(([x, z, a]) => k.box(.03, .005, .022, 0xc4626a).turn(0, a, .12).at(x, .068, z)),
      ...[[-.026, .03], [-.04, .008], [.042, .004], [-.008, -.038]].map(([x, z]) => k.ring(.008, .003, 0x3fae3a, { around: 10, seg: 6 }).turn(PI / 2, 0, 0).at(x, .068, z)),
      ...[[.024, -.038, .2], [.038, -.026, 1.3], [-.028, -.03, 2.4]].map(([x, z, a]) => k.ball(.015, 0x2c9440, { seg: 10 }).size(1.25, .3, .65).turn(0, a, .2).at(x, .068, z)),
      k.ring(.007, .0026, 0xe23a2e, { around: 10, seg: 6 }).turn(PI / 2, 0, 0).at(.044, .069, .024),
      stick(.012), stick(.03),
    ];
  } },
  { id: 'h2-banhmi', slot: 'hat', name: 'Bánh Mì', vi: 'Ổ bánh mì', build: k => {
    const crust = 0xdd8a2e, crumb = 0xffe6ad;
    const half = (y, sy, c) => k.lathe([[0, -.07], [.016, -.064], [.027, -.045], [.032, -.015], [.032, .015], [.027, .045], [.016, .064], [0, .07]], c, { seg: 20 }).turn(PI / 2, 0, 0).at(0, y, 0).size(1.2, 1, sy);
    return [
      half(.022, .68, crust),
      k.box(.058, .006, .112, crumb).at(0, .042, 0),
      ...[-1, 1].flatMap(s => [
        k.wire([[s * .033, .046, -.052], [s * .042, .052, -.026], [s * .034, .045, 0], [s * .043, .052, .026], [s * .033, .046, .052]], .007, 0x49b83c, { along: 24 }),
        ...[-.033, 0, .033].map(z => k.tube(.012, .012, .006, 0x8fd86a, { seg: 14 }).turn(0, 0, PI / 2 - s * .35).at(s * .032, .056, z + .012)),
        ...[-.022, .016].map((z, i) => k.wire([[s * .02, .058, z - .026], [s * .04, .059, z], [s * .026, .058, z + .026]], .0035, i ? 0xff7a1f : WHITE, { along: 8 })),
      ]),
      k.box(.04, .012, .11, 0xc9605c).at(0, .052, 0),
      half(.078, .72, crust).turn(PI / 2, 0, 0),
      ...[-.035, 0, .035].map(z => k.ball(.012, crumb, { seg: 10 }).size(2.2, .42, .55).turn(0, -.6, 0).at(0, .1, z)),
    ];
  } },
  { id: 'h2-donut', slot: 'hat', name: 'Doughnut', vi: 'Bánh vòng dâu', build: k => {
    const dough = 0xe9a24c, ice = 0xff6fa5, R = .046, r = .027;
    const col = [0x35d0e0, WHITE, 0x7b4bd6, 0x45c46a];
    const sprinkles = Array.from({ length: 22 }, (_, i) => {
      const a = i / 22 * PI * 2, t = [-.55, .1, .7, -.15][i % 4], d = R + Math.sin(t) * (r + .001);
      return k.box(.012, .004, .004, col[(i * 3 + 1) % 4]).turn(0, -a + (i % 3 - 1) * 1.1, 0).at(Math.cos(a) * d, .034 + Math.cos(t) * (r * .92 + .0015), Math.sin(a) * d);
    });
    const icing = k.ring(R, r, ice, { seg: 14, around: 40 });
    const p = icing.geometry.attributes.position; // only the upper part of the ring, with a wavy rim
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(y, x), low = -.002 + .006 * Math.sin(a * 7) + .003 * Math.sin(a * 4); const nz = Math.max(z, low); const l = Math.hypot(x, y), rad = Math.sqrt(Math.max(0, r * r - nz * nz)), nl = nz === z ? l : R + Math.sign(l - R) * rad; p.setXYZ(i, x * nl / l, y * nl / l, nz * .98); }
    icing.geometry.computeVertexNormals();
    return [
      k.ring(R, r - .0012, dough, { seg: 14, around: 32 }).turn(PI / 2, 0, 0).at(0, .026, 0).size(1, 1, .95),
      icing.turn(-PI / 2, 0, 0).at(0, .031, 0), ...sprinkles,
    ];
  } },
  { id: 'h2-melon', slot: 'hat', name: 'Watermelon Slice', vi: 'Miếng dưa hấu', build: k => {
    // half a round slice standing across, rind down
    const half = (r, c, t, y) => k.plate(s => { s.moveTo(-r, 0); s.absarc(0, 0, r, PI, PI * 2, false); s.lineTo(-r, 0); }, t, c, { curve: 24 }).turn(0, PI / 2, 0).at(-t / 2, y, 0);
    const Y = .0765; // the flat tops step up 1 mm each, rind lowest, so no two share a plane
    const seeds = [[-.042, -.02], [-.018, -.034], [.012, -.025], [.04, -.018], [-.012, -.012], [.02, -.048]];
    return [
      half(.0745, 0x1f8f43, .036, Y - .002), half(.066, 0xe9f7c9, .0385, Y - .001), half(.058, 0xff6f91, .041, Y),
      ...[-1, 1].flatMap(s => seeds.map(([z, y]) => k.ball(.0045, INK, { seg: 8 }).size(.6, 1.5, 1).at(s * .0207, Y + y, z))),
      k.lathe([[0, 0], [.04, 0], [.036, .006], [0, .008]], 0x1f8f43).size(.55, 1, 1),
    ];
  } },
  { id: 'h2-egg', slot: 'hat', name: 'Fried Egg', vi: 'Trứng ốp la', build: k => {
    const blob = (s, g = 1) => { const n = 40; for (let i = 0; i <= n; i++) { const a = i / n * PI * 2, r = g * (.062 + .007 * Math.sin(a * 3 + 1) + .004 * Math.sin(a * 5)); i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } };
    return [
      k.plate(s => blob(s), .007, 0xc97a2c, { curve: 4 }).turn(-PI / 2, 0, 0),
      k.plate(s => blob(s, .93), .008, WHITE, { bevel: .003, curve: 4 }).turn(-PI / 2, 0, 0).at(0, .006, 0),
      k.dome(.033, 0xff9d0a).size(1, .85, 1).at(.006, .016, .004),
      k.ball(.007, 0xfff0c0, { seg: 10 }).size(1, .5, 1.4).at(.02, .039, .014),
      ...[[-.038, -.02], [-.02, .038], [.036, -.03]].map(([x, z]) => k.dome(.008, WHITE, { seg: 10 }).at(x, .016, z)),
    ];
  } },
  { id: 'h2-cat', slot: 'hat', name: 'Napping Cat', vi: 'Mèo ngủ cuộn tròn', build: k => {
    const G = 0x8b93a8, S = 0x565d75;
    const hx = .03, hz = .022;
    return [
      k.lathe([[0, 0], [.066, 0], [.073, .01], [.066, .018], [0, .018]], 0xe2557a),
      k.ball(.056, G, { seg: 24 }).size(1.05, .7, 1.05).at(-.008, .048, -.006),
      ...[-.03, -.009, .012].map(dx => { // tabby stripes lying in the fur, their ends sunk under it
        const q = Math.sqrt(1 - (dx / .0588) ** 2);
        return k.wire([-1, -.67, -.33, 0, .33, .67, 1].map(u => { const d = Math.abs(u) === 1 ? .9 : .975; return [-.008 + dx * d, .048 + .0392 * q * d * Math.cos(u), -.006 + .0588 * q * d * Math.sin(u)]; }), .004, S, { along: 16 });
      }),
      k.ball(.033, G, { seg: 20 }).size(1, .92, 1.08).at(hx, .05, hz),
      ...[-1, 1].flatMap(s => [
        k.cone(.015, .028, G, { seg: 10 }).turn(s * .35, 0, -.1).at(hx, .083, hz + s * .021),
        k.cone(.008, .018, PINK, { seg: 8 }).turn(s * .35, 0, -.1).at(hx + .008, .081, hz + s * .021),
        k.ring(.0075, .0018, INK, { arc: PI, around: 8, seg: 5 }).turn(0, PI / 2, PI).at(hx + .0325, .056, hz + s * .013),
      ]),
      k.ball(.012, WHITE, { seg: 10 }).size(.6, .7, 1.3).at(hx + .029, .041, hz),
      k.ball(.0035, PINK, { seg: 8 }).at(hx + .037, .046, hz),
      ...limb(k, [[-.045, .03, -.038], [-.02, .026, -.063], [.025, .025, -.055], [.055, .026, -.028], [.06, .026, .002]], .01, S, { along: 20 }),
      ...[-.016, .014].map(z => k.ball(.011, WHITE, { seg: 10 }).size(1.3, .8, 1).at(.052, .022, hz + z)),
    ];
  } },
  { id: 'h2-bunny', slot: 'hat', name: 'Bunny Ears', vi: 'Tai thỏ', build: k => {
    const ear = (s, bent) => {
      const up = [k.ball(.02, WHITE, { seg: 16 }).size(.55, 2.3, 1).at(0, .044, 0), k.ball(.0125, PINK, { seg: 12 }).size(.45, 2.9, .9).at(.0085, .045, 0)];
      const tip = bent ? [k.ball(.019, WHITE, { seg: 16 }).size(.6, 1.6, 1).turn(0, 0, -.95).at(.017, .073, 0), k.ball(.0115, PINK, { seg: 10 }).size(.45, 1.9, .85).turn(0, 0, -.95).at(.0232, .0778, 0)] : [];
      return k.group(bent ? [k.ball(.019, WHITE, { seg: 16 }).size(.55, 1.9, 1).at(0, .038, 0), k.ball(.012, PINK, { seg: 12 }).size(.45, 2.3, .9).at(.0085, .038, 0), ...tip] : up).turn(s * .24, 0, 0).at(0, .026, s * .031);
    };
    return [
      k.ring(.058, .008, 0xff5c93, { arc: PI, around: 24 }).turn(0, PI / 2, 0).at(0, .002, 0).size(1, .55, 1),
      ear(-1, false), ear(1, true),
      ...[-1, 1].map(s => k.ball(.012, 0xff5c93, { seg: 10 }).size(1, .7, 1.4).at(0, .034, s * .014)),
      k.ball(.009, 0xffd1e0, { seg: 10 }).at(0, .037, 0),
    ];
  } },
  { id: 'h2-frog', slot: 'hat', name: 'Happy Frog', vi: 'Bạn ếch vui', build: k => {
    const G = 0x52c443, D = 0x2f9a35;
    return [
      k.ball(.055, G, { seg: 24 }).size(1, .75, 1.15).at(-.006, .045, 0),
      k.ball(.04, 0xe6f7a8, { seg: 16 }).size(.6, .7, 1.1).at(.03, .031, 0),
      ...[-1, 1].flatMap(s => [
        k.ball(.023, G, { seg: 16 }).at(.016, .09, s * .033),
        k.ball(.016, WHITE, { seg: 14 }).at(.028, .093, s * .034),
        k.ball(.0085, INK, { seg: 10 }).at(.0405, .095, s * .034),
        k.ball(.008, PINK, { seg: 10 }).size(.4, .8, 1.3).at(.046, .051, s * .041),
        k.ball(.03, D, { seg: 14 }).size(1.2, .65, .7).at(-.022, .024, s * .053),
        ...[-.012, 0, .012].map(dz => k.ball(.0075, D, { seg: 8 }).size(1.8, .7, 1).at(.054 - Math.abs(dz) * .5, .006, s * .034 + dz)),
        k.wire([[.03, .032, s * .034], [.05, .008, s * .034]], .008, G, { along: 2, seg: 8 }),
      ]),
      k.wire([[.04, .06, -.028], [.05, .05, 0], [.04, .06, .028]], .0028, INK, { along: 14 }),
    ];
  } },
  { id: 'h2-octopus', slot: 'hat', name: 'Octopus', vi: 'Bạch tuộc', build: k => {
    const P = 0xa259e0, L = 0xd9a6ff;
    const arm = i => {
      const a = (i + .5) / 8 * PI * 2, c = Math.cos(a), s = Math.sin(a), tw = i % 2 ? .28 : -.28;
      const at = (d, y, da = 0) => [Math.cos(a + da) * d, y, Math.sin(a + da) * d];
      return [k.wire([[c * .026, .036, s * .026], at(.049, .012), at(.063, .009, tw * .4), at(.063, .022, tw)], .0085, P, { along: 14, seg: 8 }), k.ball(.0085, L, { seg: 8 }).at(...at(.063, .022, tw))];
    };
    return [
      ...Array.from({ length: 8 }, (_, i) => arm(i)).flat(),
      k.ball(.046, P, { seg: 24 }).size(1, 1.1, 1).at(-.004, .068, 0),
      ...[-1, 1].flatMap(s => [k.ball(.012, WHITE, { seg: 14 }).at(.036, .067, s * .018), k.ball(.0068, INK, { seg: 10 }).at(.046, .067, s * .018), k.ball(.007, PINK, { seg: 8 }).size(.4, .7, 1.2).at(.038, .05, s * .03)]),
      k.ring(.006, .0022, INK, { arc: PI, around: 8, seg: 6 }).turn(0, PI / 2, PI).at(.042, .051, 0),
      ...[[-.02, .112, .012, .008], [-.034, .098, -.014, .006], [0, .116, -.012, .0055]].map(([x, y, z, r]) => k.ball(r, L, { seg: 10 }).at(x, y, z)),
    ];
  } },
  { id: 'h2-cactus', slot: 'hat', name: 'Potted Cactus', vi: 'Chậu xương rồng', build: k => {
    const G = 0x35a85a, POT = 0xd8623a;
    const spines = [];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 7; i++) { const a = (i + j * .5) / 7 * PI * 2, y = .057 + j * .014; spines.push(k.cone(.0022, .009, WHITE, { seg: 5 }).turn(0, -a, -PI / 2).at(Math.cos(a) * .0255, y, Math.sin(a) * .0255)); }
    return [
      k.lathe([[0, 0], [.032, 0], [.042, .032]], POT), k.lathe([[.042, .032], [.049, .032], [.049, .045], [.04, .045]], 0xee7b4d), k.lathe([[0, .042], [.041, .042]], 0x5b3626),
      k.lathe([[0, .04], [.023, .04], [.024, .095], [.019, .108], [.01, .114], [0, .116]], G, { seg: 14 }),
      ...limb(k, [[0, .062, .018], [0, .064, .043], [0, .074, .05], [0, .095, .05]], .012, G, { along: 12 }),
      ...limb(k, [[0, .05, -.018], [0, .051, -.039], [0, .06, -.047], [0, .074, -.047]], .0105, G, { along: 12 }),
      ...spines,
      k.around(6, () => k.ball(.008, PINK, { seg: 10 }).size(1.3, .5, .8).at(.0085, 0, 0)).at(0, .117, 0),
      k.ball(.006, 0xffd94a, { seg: 10 }).at(0, .12, 0),
    ];
  } },
  { id: 'h2-shroom', slot: 'hat', name: 'Mushroom Cap', vi: 'Mũ cây nấm', build: k => {
    const CAP = 0x7a4fd6, STEM = 0xfbeed2;
    const spot = (a, t, r) => { const x = Math.sin(t) * Math.cos(a), y = Math.cos(t), z = Math.sin(t) * Math.sin(a); return k.ball(r, WHITE, { seg: 12 }).size(1, .35, 1).turn(z * t / Math.sin(t || 1), 0, -x * t / Math.sin(t || 1)).at(x * .072, .058 + y * .058, z * .072); };
    return [
      k.lathe([[0, 0], [.03, 0], [.034, .012], [.027, .04], [.025, .062]], STEM),
      k.lathe([[.025, .058], [.072, .058]], 0xf2d9b0),
      k.lathe([[.072, .058], [.074, .066], [.066, .089], [.048, .106], [.025, .114], [0, .116]], CAP, { seg: 28 }),
      spot(0, .75, .016), spot(2.1, .8, .014), spot(4.2, .72, .015), spot(1.05, 1.25, .01), spot(3.15, 1.15, .012), spot(5.3, 1.2, .01), spot(0, 0.001, .012),
      ...eyes(k, .029, .034, .011, .0055),
      ...[-1, 1].map(s => k.ball(.005, PINK, { seg: 8 }).size(.4, .7, 1.2).at(.029, .024, s * .018)),
    ];
  } },
  { id: 'h2-teapot', slot: 'hat', name: 'Little Teapot', vi: 'Ấm trà nhỏ', build: k => {
    const M = 0x34c3a0, A = 0xff7f9f;
    return [
      k.lathe([[0, 0], [.028, 0], [.032, .008], [.047, .024], [.051, .044], [.043, .066], [.028, .076], [0, .076]], M),
      k.ring(.0505, .0045, WHITE, { around: 32 }).turn(PI / 2, 0, 0).at(0, .043, 0),
      k.lathe([[0, .074], [.03, .074], [.031, .08], [.018, .09], [0, .092]], A),
      k.ball(.01, WHITE, { seg: 12 }).at(0, .098, 0),
      k.wire([[0, .03, .04], [0, .042, .054], [0, .064, .058], [0, .078, .065]], .0085, M, { along: 16, seg: 10 }),
      k.ring(.0092, .0026, A, { around: 12 }).turn(-.95, 0, 0).at(0, .078, .065),
      k.wire([[0, .066, -.038], [0, .07, -.062], [0, .048, -.065], [0, .028, -.043]], .0068, A, { along: 16, seg: 8 }),
    ];
  } },
  { id: 'h2-cone', slot: 'hat', name: 'Traffic Cone', vi: 'Cọc tiêu giao thông', build: k => {
    const O = 0xff6a13;
    const band = (y0, y1, c) => { const r = y => .048 - (y - .012) / .112 * .038; return k.lathe([[r(y0), y0], [r(y1), y1]], c); };
    return [
      k.box(.118, .012, .118, 0x2d2b36).at(0, .006, 0),
      k.box(.104, .003, .104, O).at(0, .0135, 0),
      band(.012, .042, O), band(.042, .062, WHITE), band(.062, .082, O), band(.082, .098, WHITE), band(.098, .124, O),
      k.lathe([[.01, .124], [.006, .128], [0, .128]], O),
    ];
  } },
  { id: 'h2-fishbowl', slot: 'hat', name: 'Goldfish Bowl', vi: 'Bể cá vàng', build: k => {
    const WATER = 0x45bdf0, GLASS = 0xdff6ff, F = 0xff7a14;
    const fish = s => {
      const Z = s * .058, d = s; // one swims each way, so both sides show a fish
      return [
        k.ball(.019, F, { seg: 16 }).size(1.25, .9, .55).at(d * .006, .055, Z),
        k.plate(p => { p.moveTo(0, 0); p.lineTo(-.022, .017); p.quadraticCurveTo(-.015, 0, -.022, -.017); p.lineTo(0, 0); }, .006, 0xffa43a).turn(0, d > 0 ? 0 : PI, 0).at(-d * .014, .055, Z - d * .003),
        k.ball(.005, WHITE, { seg: 10 }).at(d * .018, .06, Z + s * .009), k.ball(.0028, INK, { seg: 8 }).at(d * .0195, .06, Z + s * .0132),
      ];
    };
    return [
      k.lathe([[0, 0], [.036, 0], [.04, .008]], GLASS), k.lathe([[.04, .008], [.058, .025], [.065, .05], [.058, .078], [.046, .09]], WATER),
      k.lathe([[0, .09], [.046, .09]], 0x8fdcff),
      k.lathe([[.046, .09], [.042, .102], [.048, .108]], GLASS), k.ring(.048, .004, GLASS, { around: 28 }).turn(PI / 2, 0, 0).at(0, .108, 0),
      ...fish(1), ...fish(-1),
      k.group(
        k.ball(.017, F, { seg: 16 }).size(1.35, .95, .75),
        k.plate(p => { p.moveTo(0, 0); p.lineTo(-.018, .014); p.quadraticCurveTo(-.011, 0, -.018, -.014); p.lineTo(0, 0); }, .005, 0xffa43a).at(-.019, 0, -.0025),
        ...[-1, 1].flatMap(s => [k.ball(.0048, WHITE, { seg: 10 }).at(.013, .004, s * .0105), k.ball(.0028, INK, { seg: 8 }).at(.0145, .004, s * .0143)]),
      ).turn(0, .5, .55).at(0, .103, 0),
      ...[[-.022, .096, -.014, .006], [.018, .098, .018, .005]].map(([x, y, z, r]) => k.ball(r, GLASS, { seg: 10 }).at(x, y, z)),
      ...[[.03, .012], [-.02, .03]].map(([x, z]) => k.wire([[x, .089, z], [x + .006, .1, z - .004], [x, .11, z]], .003, 0x37b84e, { along: 8 })),
      k.ball(.006, WHITE, { seg: 8 }).size(.4, 2, 1).at(.0635, .07, .012),
    ];
  } },
  { id: 'h2-snail', slot: 'hat', name: 'Slow Snail', vi: 'Ốc sên thong thả', build: k => {
    const B = 0x7ed6a5, SH = 0xf0627e, SW = 0xffd3b0;
    const spiral = s => { const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * PI * 4.4, r = .036 * (1 - t * .9); pts.push([-.012 + Math.cos(a) * r, .061 + Math.sin(a) * r, s * (.032 + t * .006)]); } return k.wire(pts, .0045, SW, { along: 60, seg: 6 }); };
    return [
      ...limb(k, [[-.058, .0145, 0], [-.02, .0145, 0], [.028, .0145, 0], [.048, .022, 0], [.05, .055, 0]], .014, B, { along: 20 }),
      k.ball(.022, B, { seg: 18 }).at(.05, .064, 0),
      ...[-1, 1].flatMap(s => [
        k.wire([[.05, .08, s * .009], [.056, .104, s * .02]], .0042, B, { along: 2, seg: 8 }),
        k.ball(.01, WHITE, { seg: 12 }).at(.056, .108, s * .021), k.ball(.0055, INK, { seg: 8 }).at(.0645, .108, s * .021),
        k.ball(.0052, PINK, { seg: 8 }).size(.5, .7, 1).at(.069, .06, s * .012),
      ]),
      k.ball(.047, SH, { seg: 24 }).size(1, 1, .72).at(-.012, .065, 0),
      spiral(1), spiral(-1),
    ];
  } },
  { id: 'h2-axolotl', slot: 'hat', name: 'Axolotl', vi: 'Kỳ giông hồng', build: k => {
    const P = 0xff9ec1, G = 0xe8487f;
    return [
      k.ball(.04, P, { seg: 18 }).size(1.3, .62, .9).at(-.018, .025, 0),
      ...limb(k, [[-.048, .022, 0], [-.066, .034, .016], [-.055, .05, .036]], .0095, P, { along: 12, tip: .006 }),
      k.ball(.04, P, { seg: 24 }).size(.95, .82, 1.15).at(.022, .05, 0),
      ...[-1, 1].flatMap(s => [
        ...[[.094, .056], [.072, .068], [.046, .064]].flatMap(([y, z]) => limb(k, [[.012, .058 + (y - .07) * .3, s * .035], [.006, y, s * z]], .005, G, { along: 2, tip: .008 })),
        k.ball(.0068, INK, { seg: 10 }).at(.056, .058, s * .022), k.ball(.0022, WHITE, { seg: 6 }).at(.0625, .061, s * .021),
        k.ball(.0075, G, { seg: 10 }).size(.4, .65, 1.2).at(.056, .044, s * .03),
        k.ball(.011, P, { seg: 10 }).size(1.3, .75, 1).at(.042, .008, s * .03), ...limb(k, [[.012, .025, s * .022], [.04, .01, s * .03]], .0085, P, { along: 2 }),
        k.ball(.011, P, { seg: 10 }).size(1.3, .75, 1).at(-.038, .008, s * .032),
      ]),
      k.wire([[.055, .045, -.012], [.061, .039, 0], [.055, .045, .012]], .0022, INK, { along: 10 }),
    ];
  } },
];

// share of the full roundness each piece can afford
const COARSE = { 'h2-duck': .9, 'h2-pancakes': .85, 'h2-pho': .85, 'h2-cat': .75, 'h2-frog': .68, 'h2-octopus': .65, 'h2-fishbowl': .75, 'h2-snail': .7, 'h2-axolotl': .7 };
export default PIECES.map(p => COARSE[p.id] ? { ...p, build: k => p.build(lean(k, COARSE[p.id])) } : p);
