// Scrimyard identity: name, voice, colours, and one parametric symbol, the Chomp bot. Styles: brand.css.
export const NAME = 'Scrimyard', TAGLINE = 'Practice like it counts.', DESCRIPTOR = 'Driving sim for FTC teams';

export const COLORS = { yard: '#FFC21A', tyre: '#1A1206', ball: '#FFFFFF', shade: '#E8A600', pale: '#FFF1C7', red: '#D3222A', blue: '#1F4FD1' };
/** ink = the robot, ball = the ball, ground = what it sits on. The robot is never yellow: dark on light, white on dark. */
export const SCHEMES = {
  yard: { ground: COLORS.yard, ink: COLORS.tyre, ball: COLORS.ball },
  light: { ground: '#FFFFFF', ink: COLORS.tyre, ball: COLORS.yard },
  dark: { ground: COLORS.tyre, ink: '#FFFFFF', ball: COLORS.yard },
  biobuzz: { ground: '#F7B718', ink: '#23160B', ball: '#FFF3CF' }, // season skin
  mono: { ground: 'transparent', ink: 'currentColor', ball: 'currentColor' },
};

/* <symbol> Pure, no imports. logo-lab.html carries a copy made by work/src/brand-build.mjs. */
const TAU = Math.PI * 2, n2 = v => +v.toFixed(2), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, tand = a => Math.tan(a * TAU / 360), sind = a => Math.sin(a * TAU / 360);
/** Lengths in units where the body is 100 square and centred on 0,0. Angles in degrees. The robot faces right, then tilts. */
export const DEFAULTS = { mouthAngle: 64, apex: 21, tilt: -18, wheelSize: 35, wheelInset: .45, cornerRadius: 9, eyeX: -14, eyeY: -22, eyeSize: 12, blink: 0, ballDistance: 67, ballRadius: 20, droop: 0, tier: 0, detail: 1 };
export const LIMITS = { mouthAngle: [0, 78], apex: [15, 28], tilt: [-40, 40], wheelSize: [30, 40], wheelInset: [.3, .7], cornerRadius: [3, 13], eyeX: [-22, -6], eyeY: [-25, -16], eyeSize: [8, 14], blink: [0, 1], ballDistance: [58, 82], ballRadius: [14, 23], droop: [0, 24], tier: [0, 5], detail: [0, 2] };
/** Pull any setting back to one that still reads as the mark. The ball is pushed out until it clears both jaws. */
export function constrain(p = {}) {
  const o = { ...DEFAULTS, ...p }; for (const k in LIMITS) o[k] = clamp(Number.isFinite(+o[k]) ? +o[k] : DEFAULTS[k], ...LIMITS[k]);
  o.tier = Math.round(o.tier); o.detail = Math.round(o.detail);
  const open = sind(o.mouthAngle / 2), need = open > .3 ? o.apex + (o.ballRadius + 6) / open : 50 + o.ballRadius + 8; o.ballDistance = clamp(Math.max(o.ballDistance, Math.min(need, 50 + o.ballRadius + 8)), 50, 90); return o;
}
/** Closed polygon [x, y, radius] with rounded corners, as path data. */
function poly(pts) {
  let d = ''; const n = pts.length;
  pts.forEach((V, i) => { const P = pts[(i + n - 1) % n], N = pts[(i + 1) % n], a = [P[0] - V[0], P[1] - V[1]], b = [N[0] - V[0], N[1] - V[1]], la = Math.hypot(...a), lb = Math.hypot(...b), u = [a[0] / la, a[1] / la], v = [b[0] / lb, b[1] / lb], t2 = Math.tan(Math.acos(clamp(u[0] * v[0] + u[1] * v[1], -1, 1)) / 2);
    const t = Math.min((V[2] || 0) / t2, la * .49, lb * .49), r = t * t2; if (!(t > .05) || r > 400) { d += `${d ? 'L' : 'M'}${n2(V[0])} ${n2(V[1])}`; return; }
    d += `${d ? 'L' : 'M'}${n2(V[0] + u[0] * t)} ${n2(V[1] + u[1] * t)}A${n2(r)} ${n2(r)} 0 0 ${u[0] * v[1] - u[1] * v[0] < 0 ? 1 : 0} ${n2(V[0] + v[0] * t)} ${n2(V[1] + v[1] * t)}`; });
  return d + 'Z';
}
/**
 * The symbol: a robot seen from above, square body, four wheels, intake open towards one ball. Pure: same params, same path data.
 * Extra raw params for animation: x, y (offset), ball (scale 0 to 1).
 * @returns {{ink:string, ball:string, d:string, box:number[], wheels:number[][]}} Draw ball first, ink over it. d is both, for one-colour use.
 */
export function makeSymbol(params, { raw = false, box = 'fit', pad = 0 } = {}) {
  const p = raw ? { ...DEFAULTS, ...params } : constrain(params), B = 50, L = p.wheelSize, W = L * .76, out = W * (1 - p.wheelInset), E = out * .5, top = B + out, y1 = top - W, X = B + E;
  const cs = Math.cos(p.tilt * TAU / 360), sn = Math.sin(p.tilt * TAU / 360), ox = p.x || 0, oy = p.y || 0, rot = (x, y) => [x * cs - y * sn + ox, x * sn + y * cs + oy];
  const R = p.cornerRadius, rj = Math.min(3.5, R * .5), half = [];
  // One jaw per side: the mouth edge runs from the front of the wheel to the apex, and the front face fills in as the mouth shuts.
  const jaw = s => { const reach = X - p.apex, y = clamp(s * reach * tand(p.mouthAngle / 2) + reach * tand(p.droop), -y1, y1), near = clamp((Math.abs(y) - (y1 - 16)) / 16, 0, 1), x = mix(B, X, near); return { y, x, step: y1 - Math.abs(y) > 1.5 }; };
  const up = jaw(-1), dn = jaw(1), shut = dn.y - up.y < 1.6;
  const side = s => [[-B, s * y1, rj], [-X, s * y1, R * .6], [-X, s * top, R], [-X + L, s * top, R], [-X + L, s * B, rj], [X - L, s * B, rj], [X - L, s * top, R], [X, s * top, R], [X, s * y1, R * .45]];
  const mouth = []; if (up.step) mouth.push([up.x, -y1, 1], [up.x, up.y, 3]); if (!shut) mouth.push([p.apex, 0, 3]); if (dn.step) mouth.push([dn.x, dn.y, 3], [dn.x, y1, 1]);
  for (const q of [...side(-1), ...(shut ? [[B, -y1, 1], [B, y1, 1]] : mouth), ...side(1).reverse()]) half.push([...rot(q[0], q[1]), q[2]]);
  let ink = poly(half);
  const hole = pts => { ink += poly(pts.map(([x, y, r = 0]) => [...rot(x, y), r])); }; // wound the other way, so it cuts out under either fill rule
  if (p.eyeSize > 0) { const [x, y] = [p.eyeX, p.eyeY], r = p.eyeSize, ry = Math.max(r * (1 - p.blink), r * .22), a = rot(x + r, y), b = rot(x - r, y); ink += `M${a.map(n2).join(' ')}A${n2(r)} ${n2(ry)} ${n2(p.tilt)} 0 0 ${b.map(n2).join(' ')}A${n2(r)} ${n2(ry)} ${n2(p.tilt)} 0 0 ${a.map(n2).join(' ')}Z`; }
  if (p.detail >= 2) for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const k of [-1, 0, 1]) { // roller slant, the way mecanum wheels look from above
    const cx = sx * (X - L / 2) + k * L * .27, a = sy * (top - W * .2), b = sy * (top - W * .8), s = sx * L * .13, w = L * .045, q = [[cx + s - w, a], [cx + s + w, a], [cx - s + w, b], [cx - s - w, b]]; hole(sy < 0 ? q.reverse() : q); }
  for (let i = 0; i < p.tier; i++) { const x = -38 + i * 9.8; hole([[x, 8, 1.5], [x, 32, 1.5], [x + 5.4, 32, 1.5], [x + 5.4, 8, 1.5]]); }
  const br = p.ballRadius * (p.ball ?? 1), [bx, by] = rot(p.ballDistance, p.ballDrop || 0), ball = br > .3 ? `M${n2(bx + br)} ${n2(by)}A${n2(br)} ${n2(br)} 0 1 1 ${n2(bx - br)} ${n2(by)}A${n2(br)} ${n2(br)} 0 1 1 ${n2(bx + br)} ${n2(by)}Z` : '';
  const xs = half.map(q => q[0]), ys = half.map(q => q[1]); if (br > .3) { xs.push(bx - br, bx + br); ys.push(by - br, by + br); }
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), yb = Math.max(...ys), S = box === 'stable' ? 184 : Math.max(x1 - x0, yb - y0) * (1 + 2 * pad), [cx, cy] = box === 'stable' ? [6, -2] : [(x0 + x1) / 2, (y0 + yb) / 2];
  return { ink, ball, d: ball + ink, box: (box === 'tight' ? [x0, y0, x1 - x0, yb - y0] : [cx - S / 2, cy - S / 2, S, S]).map(n2) };
}
/** What each pixel size can carry. Small: bigger wheels, eye and ball, no fine cuts. Large: roller slants. */
export const detailFor = size => size <= 20 ? { detail: 0, eyeSize: 14, ballRadius: 23, ballDistance: 72, cornerRadius: 6, wheelSize: 37, wheelInset: .36, mouthAngle: 70 } : size <= 40 ? { detail: 0, eyeSize: 13, ballRadius: 21.5, ballDistance: 69, wheelInset: .41 } : size < 96 ? { detail: 1 } : { detail: 2 };

const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1), inOut = t => t * t * (3 - 2 * t), out3 = t => 1 - (1 - t) ** 3, bump = t => Math.sin(Math.PI * clamp(t, 0, 1));
/** Animations. Each maps t (0 to 1) to raw params for makeSymbol; every one ends on the logo, except loss, which ends asleep. */
export const POSES = {
  /** Loader, loops, 900 ms: jaws shut on the ball, a small gulp, open, a new ball pops up. */
  chomp(t) { const shut = inOut(seg(t, .12, .34)) * (1 - inOut(seg(t, .46, .68))), eaten = t >= .34 && t < .7; return { mouthAngle: DEFAULTS.mouthAngle * (1 - shut), ballDistance: mix(DEFAULTS.ballDistance, 30, inOut(seg(t, .1, .34))) + (t >= .34 ? 32 : 0), ball: eaten ? 0 : t >= .7 ? out3(seg(t, .7, .9)) : 1, x: 5 * bump(seg(t, .1, .4)), blink: .5 * shut }; },
  /** Boot, 1200 ms: drives in from the left, skids round to the logo's angle, eats the ball, opens again on a fresh one. */
  boot(t) { const go = out3(seg(t, 0, .4)), skid = seg(t, .26, .56), c = seg(t, .58, 1), a = POSES.chomp(c), swing = out3(skid); return { ...a, x: mix(-250, 0, go) + 10 * bump(skid) + (c > 0 ? a.x : 0), y: 5 * bump(skid), tilt: DEFAULTS.tilt * swing - 14 * bump(skid), ball: t < .3 ? 0 : c > 0 ? a.ball : out3(seg(t, .3, .45)) }; },
  /** Win, 1100 ms: two full spins on the spot, ball held in the open mouth, a blink on landing. */
  win(t) { const s = 1 - (1 - t) ** 3; return { tilt: DEFAULTS.tilt - 720 * s, mouthAngle: DEFAULTS.mouthAngle, blink: bump(seg(t, .86, 1)) }; },
  /** Loss, 1000 ms: the ball rolls off, the jaw drops, the eye closes. Ends there. */
  loss(t) { const a = inOut(seg(t, .15, .75)); return { ballDistance: DEFAULTS.ballDistance + 42 * out3(t), ballDrop: 30 * t * t, ball: 1 - seg(t, .55, .85), mouthAngle: mix(DEFAULTS.mouthAngle, 26, a), droop: 22 * a, tilt: mix(DEFAULTS.tilt, 6, a), blink: inOut(seg(t, .45, .9)) }; },
};
export const POSE_MS = { chomp: 900, boot: 1200, win: 1100, loss: 1000 };
/* </symbol> */

const lum = h => { const [r, g, b] = [1, 3, 5].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
/** Team skin: the team's colour becomes the ground; robot and ball pick whichever of dark, white and yellow stand out on it. */
export function teamTint(hex) { const g = /^#[0-9a-f]{6}$/i.test(hex) ? hex : COLORS.yard, dark = contrast(g, COLORS.tyre) >= contrast(g, '#FFFFFF'); return { ground: g, ink: dark ? COLORS.tyre : '#FFFFFF', ball: dark ? (contrast(g, '#FFFFFF') > 1.25 ? '#FFFFFF' : COLORS.yard) : COLORS.yard }; }

const attr = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), scheme = v => typeof v === 'string' ? SCHEMES[v] || SCHEMES.mono : { ...SCHEMES.mono, ...v };
/** variant: a SCHEMES key or {ground, ink, ball}. ground: paint the background too, with corner rounding `round` (0 to .5). */
export function symbolSVG({ size = 32, variant = 'mono', params = {}, title = '', ground = false, pad = ground ? .15 : 0, round = .23 } = {}) {
  const c = scheme(variant), s = makeSymbol({ ...detailFor(size), ...params }, { pad }), [x, y, w, h] = s.box;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="sy-mark" width="${size}" height="${size}" viewBox="${s.box.join(' ')}" ${title ? `role="img" aria-label="${attr(title)}"` : 'aria-hidden="true"'}>${ground ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${n2(w * round)}" fill="${attr(c.ground)}"/>` : ''}<path fill="${attr(c.ball)}" d="${s.ball}"/><path fill="${attr(c.ink)}" d="${s.ink}"/></svg>`;
}
/** Ranked badge: 0 to 5 tally marks cut into the robot's back. Use at 40 px and up. */
export const tierBadge = (tier, size = 56, variant = 'yard') => symbolSVG({ size, variant, ground: true, params: { tier }, title: `Tier ${tier} of 5` });
/**
 * A live symbol. play('chomp') loops until stop(); play('boot' | 'win' | 'loss') runs once and resolves at the end.
 * With reduced motion every play() jumps straight to its last frame, and chomp stays still.
 */
export function mountMark(host, { size = 160, variant = 'yard', flip = false } = {}) {
  const c = scheme(variant), NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), ball = document.createElementNS(NS, 'path'), ink = document.createElementNS(NS, 'path'), det = detailFor(size); let raf = 0, end = null;
  svg.setAttribute('class', 'sy-mark sy-live'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('viewBox', '-86 -94 184 184'); svg.setAttribute('width', size); svg.setAttribute('height', size); if (flip) svg.style.transform = 'scaleX(-1)';
  ball.setAttribute('fill', c.ball); ink.setAttribute('fill', c.ink); svg.append(ball, ink); host.append(svg);
  const pose = p => { const s = makeSymbol({ ...det, ...p }, { raw: true, box: 'stable' }); ball.setAttribute('d', s.ball); ink.setAttribute('d', s.ink); }, still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const stop = () => { cancelAnimationFrame(raf); end?.(); end = null; };
  const play = (name, ms = POSE_MS[name]) => { stop(); if (still()) { pose(POSES[name](name === 'chomp' ? 0 : 1)); return Promise.resolve(); } return new Promise(done => { end = done; let t0; const f = now => { t0 ??= now; let t = (now - t0) / ms; if (name === 'chomp') t %= 1; else if (t >= 1) { pose(POSES[name](1)); end = null; return done(); } pose(POSES[name](t)); raf = requestAnimationFrame(f); }; pose(POSES[name](0)); raf = requestAnimationFrame(f); }); };
  pose({}); return { el: svg, pose, play, stop, remove() { stop(); svg.remove(); } };
}

const WORD = { box: '1.7 -113.5 753.9 133.5', d: 'M86.6 -55.6Q79.7 -59.7 71.9 -61.8Q64.2 -63.8 53.2 -64.5Q52.3 -64.7 51.5 -64.7Q50.6 -64.8 49.9 -64.8Q47.1 -64.8 47.1 -62.6Q47.1 -61.3 48.6 -60.8Q50.1 -60.4 52.7 -60.1Q57.8 -59.5 63.4 -58.6Q69 -57.8 74.3 -56.1Q79.6 -54.4 84 -51.2Q88.3 -47.9 90.8 -42.6Q93.4 -37.3 93.4 -29.2Q93.4 -20.3 89.2 -14.2Q85.1 -8.2 78 -4.6Q70.9 -1 61.9 0.5Q52.9 2.1 43.2 2.1Q32.1 2.2 21.1 0.8Q10.1 -0.5 1.7 -2.6L5.3 -48.3Q8.3 -46.1 12.5 -43.6Q16.6 -41 23.8 -39Q30.9 -36.9 42.6 -35.7Q43.2 -35.6 43.8 -35.6Q44.4 -35.6 44.9 -35.6Q46.4 -35.6 47.1 -36Q47.8 -36.4 47.8 -37.7Q47.8 -39.1 46.6 -39.5Q45.3 -39.9 42.7 -40.3Q35.7 -41 28.8 -42.5Q21.8 -43.9 16.1 -46.9Q10.4 -49.9 6.9 -55.2Q3.5 -60.5 3.5 -69.1Q3.5 -81.3 9.3 -88.5Q15.1 -95.7 24.9 -98.9Q34.8 -102.1 47 -102.1Q57.3 -102.1 68.4 -100.2Q79.6 -98.3 90.5 -95.1ZM111.8 -82.6H168.7A9 9 0 0 1 177.7 -73.6V-66.6L133.8 -41.3L177.7 -16V-9A9 9 0 0 1 168.7 0H111.8A15 15 0 0 1 96.8 -15V-67.6A15 15 0 0 1 111.8 -82.6ZM240.5 -82.6Q242.1 -82.6 244.4 -82.4Q246.6 -82.2 249.1 -81.6L245.2 -39.5L244.9 -39.4Q243 -40.1 240.3 -40.8Q237.5 -41.6 233.6 -41.6Q230.8 -41.6 227.5 -40.8Q224.3 -40 222 -38.1Q219.7 -36.1 219.7 -32.5V0.1L183 0V-60.3Q183 -64.8 182.9 -70.1Q182.7 -75.3 182.1 -80.5H212.3Q214.9 -75.7 215.8 -69.6Q216.6 -63.5 216.8 -58.2H217.8Q217.8 -60 218.8 -64Q219.7 -67.9 222.3 -72.2Q224.8 -76.5 229.2 -79.5Q233.6 -82.6 240.5 -82.6ZM290.6 0H253.2V-80.5H290.6ZM397.1 -82.6Q404.9 -82.6 409.5 -80.1Q414 -77.7 416.2 -73.3Q418.4 -69 419.2 -63.2Q419.9 -57.5 420 -51V0L383.8 0.1V-48.1Q383.8 -48.4 383.3 -50Q382.9 -51.6 380.3 -51.6Q377.7 -51.6 377.2 -50Q376.8 -48.4 376.8 -48.1V0L342.2 0.1V-48.1Q342.2 -48.4 341.8 -50Q341.3 -51.6 338.7 -51.6Q336.1 -51.6 335.6 -50Q335.2 -48.4 335.2 -48.1V0H296.8V-52.2Q296.8 -56.4 296.8 -64.3Q296.9 -72.2 295.8 -80.5H328.8Q330.4 -72.3 330.4 -63.6H331.6Q331.6 -68.7 333.6 -73Q335.6 -77.3 340.1 -79.9Q344.7 -82.6 352.2 -82.6Q360.6 -82.6 365.3 -80.2Q370 -77.8 372.1 -73.5Q374.3 -69.2 374.8 -63.6H376Q376 -68.7 378 -73Q380 -77.3 384.7 -79.9Q389.4 -82.6 397.1 -82.6ZM481.7 20H433.8L447.1 -12.2L422.7 -80.5H464.8L468.3 -36.2H470.5L470.6 -80.5H512.7ZM595.6 0H562.3Q561.8 -2.5 561.5 -5.1Q561.2 -7.8 561.2 -11.6H560Q560 -8.8 558.1 -5.6Q556.2 -2.5 552.1 -0.2Q547.9 2.1 540.9 2.1Q531.3 2.1 525.7 -1.2Q520.1 -4.4 517.8 -9.5Q515.5 -14.7 515.5 -20.6V-26.9Q515.5 -39.4 523.2 -45.1Q531 -50.8 549.6 -50.8Q552.2 -50.8 554.9 -50.6Q557.5 -50.5 560.5 -50.3Q560.8 -52.5 559.8 -53.5Q558.8 -54.5 557.4 -54.7Q554.9 -54.9 552.7 -55.1Q550.4 -55.3 548.2 -55.3Q537.8 -55.3 530.7 -52.9Q523.6 -50.4 519.6 -48.1L517.3 -76.1Q528.7 -79.5 538.6 -81Q548.6 -82.6 556.9 -82.6Q574.8 -82.6 584.6 -75.4Q594.4 -68.2 594.4 -54.4V-15.1Q594.8 -7.4 595.6 0ZM557.9 -24.4V-32.6Q557.9 -33.1 557.5 -34.6Q557 -36.1 554.4 -36.1Q551.8 -36.1 551.4 -34.6Q550.9 -33.1 550.9 -32.6V-24.4Q550.9 -24 551.4 -22.5Q551.8 -20.9 554.4 -20.9Q557 -20.9 557.5 -22.5Q557.9 -24 557.9 -24.4ZM657.5 -82.6Q659.1 -82.6 661.4 -82.4Q663.6 -82.2 666.1 -81.6L662.2 -39.5L661.9 -39.4Q660 -40.1 657.3 -40.8Q654.5 -41.6 650.6 -41.6Q647.8 -41.6 644.5 -40.8Q641.3 -40 639 -38.1Q636.8 -36.1 636.8 -32.5V0.1L600 0V-60.3Q600 -64.8 599.9 -70.1Q599.7 -75.3 599.1 -80.5H629.4Q631.9 -75.7 632.8 -69.6Q633.6 -63.5 633.8 -58.2H634.8Q634.8 -60 635.8 -64Q636.8 -67.9 639.3 -72.2Q641.8 -76.5 646.2 -79.5Q650.6 -82.6 657.5 -82.6ZM754.5 -24.3Q754.5 -19 754.7 -12.7Q754.9 -6.5 755.6 0H719.4Q718.8 -4.3 718.8 -8.5Q718.8 -12.7 719 -17H717.8Q717.7 -12.6 715.5 -8.2Q713.4 -3.8 709 -0.8Q704.7 2.1 697.9 2.1Q687.7 2.1 681.8 -1.7Q676 -5.5 673.2 -11.8Q670.5 -18.1 669.8 -25.6Q669.1 -33.1 669.1 -40.6Q669.1 -49 670.1 -56.6Q671 -64.2 673.9 -70.1Q676.8 -76 682.3 -79.4Q687.9 -82.7 697.1 -82.6Q704.7 -82.6 709.3 -80.3Q713.9 -78.1 716.6 -74.8V-104.4H754.5ZM714.3 -31.7V-49.2Q714.3 -49.6 713.8 -51.2Q713.4 -52.7 710.8 -52.7Q708.2 -52.7 707.7 -51.2Q707.3 -49.6 707.3 -49.2V-31.7Q707.3 -31.2 707.7 -29.7Q708.2 -28.2 710.8 -28.2Q713.4 -28.2 713.8 -29.7Q714.3 -31.2 714.3 -31.7Z', dot: 'M286.4 -99A14.5 14.5 0 1 1 257.4 -99A14.5 14.5 0 1 1 286.4 -99Z' };
/** The wordmark as outlines: Gasoek One (SIL OFL 1.1) with the c redrawn as the robot's body and mouth, and the i's dot as its ball. Needs no font. */
export const wordmarkSVG = ({ height = 32, color = 'currentColor', ball = color, title = NAME } = {}) => { const [, , w, h] = WORD.box.split(' ').map(Number); return `<svg xmlns="http://www.w3.org/2000/svg" class="sy-word" height="${height}" width="${n2(height * w / h)}" viewBox="${WORD.box}" role="img" aria-label="${attr(title)}"><path fill="${attr(color)}" d="${WORD.d}"/><path fill="${attr(ball)}" d="${WORD.dot}"/></svg>`; };

/**
 * Voice. Dry, short, kind. The joke is on the situation or on us, never on the driver. No exclamation marks, no emoji.
 * Errors do not joke: what happened, then what to do.
 */
export const VOICE = {
  loading: ['Taping down the field', 'Counting the balls again', 'Finding the charged battery', 'Asking who has the 3 mm hex key', 'Untangling the driver station', 'Zip-tying the last thing', 'Reading the manual, properly this time', 'Tightening the set screw that always loosens', 'Feeding the robot'],
  start: ['Hands off the sticks.', 'Drivers behind the line.', 'Two and a half minutes. Plenty.', 'Batteries in. Probably.', 'This one counts. Emotionally.'],
  tip: ['Tipped.', 'Down it goes.', 'Gravity did the rest.', 'All part of the plan.', 'Balance is overrated.'],
  tipAgainst: ['They tipped one.', 'That was theirs.', 'Your turn.'],
  win: ['You win. Act surprised.', 'You win. Pack up slowly.', 'You win. The robot also helped.', 'You win. Write down what you changed.'],
  loss: ['Close enough to be annoying.', 'They had that one. Next one is yours.', 'Good data. Bad score.', 'Lost it. The drive back is where the ideas are.'],
  lossBig: ['That happens to good robots too.', 'Well, now you know what they do.'],
  tie: ['A tie. Nobody is happy, so it was fair.', 'Dead even. Again?'],
  best: ['New best. Screenshot it.', 'Your best so far. No pressure.'],
  empty: { // [what is missing, what to do]
    replays: ['No replays yet.', 'Finish a match and it lands here.'], history: ['No matches yet.', 'Play one and your scores start here.'],
    friends: ['Nobody here yet.', 'Send your drive partner the room code.'], lobby: ['Waiting for a second driver.', 'Share the code, or fill the seat with an AI.'],
    ranked: ['No rank yet.', 'Play a ranked match to start one.'], search: ['No robot by that name.', 'Try the team number.'], leaderboard: ['Nobody has set a score here.', 'That makes yours the record.'],
  },
  error: {
    load: 'This part did not load. Check your connection, then try again.', webgl: 'This browser cannot draw the field. Update it, or open Scrimyard in another browser.', robot: 'That robot did not load. Pick another, or try this one again.',
    offline: 'You are offline. Practice and AI matches still work.', hostLeft: 'The host left, so this match has no result.', dropped: 'The connection dropped. Rejoin with the same room code.', roomFull: 'That room is full. Ask the host for another, or start your own.', badCode: 'No room has that code. Check it with the host.', storage: 'This browser is not saving data, so settings reset when you close the tab.',
  },
};
/** A line from a list, never the same one twice running. */
const lastLine = new Map();
export function line(list) { if (list.length < 2) return list[0]; let i; do i = Math.floor(Math.random() * list.length); while (i === lastLine.get(list)); lastLine.set(list, i); return list[i]; }

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
/**
 * Boot screen content: the live robot, the wordmark, one line of text and a tape progress strip. Returns { progress(0..1, text), done() }.
 * progress is real progress only; the robot chomps while it waits. done() settles on the logo at once; never hold a finished load back to show more animation.
 */
export function bootScreen(host, { size = 220, text = line(VOICE.loading) } = {}) {
  const root = el('div', 'sy-boot'), bot = el('div', 'sy-boot-bot'), word = el('div', 'sy-boot-word'), msg = el('p', '', text), bar = el('div', 'sy-boot-bar'), fill = el('i'); word.innerHTML = wordmarkSVG({ height: 46, ball: COLORS.ball }); bar.append(fill); root.append(bot, word, bar, msg); host.replaceChildren(root);
  const m = mountMark(bot, { size, variant: 'yard' }); let over = false; m.play('boot').then(() => { if (!over) m.play('chomp'); });
  return { root, mark: m, progress(v, t) { fill.style.transform = `scaleX(${clamp(v, 0, 1)})`; if (t) msg.textContent = t; }, done() { over = true; fill.style.transform = 'none'; m.stop(); m.pose({}); } };
}
/**
 * The moment a goal tips, 1.2 s: a strip of alliance tape slaps in, goes over, and its balls roll down into a waiting robot.
 * Top third only, takes no clicks, announced once. With reduced motion it is a still strip that fades.
 * o: { alliance: 'red' | 'blue', text, points, from: 'left' | 'right' }
 */
export function tipMoment(root, { alliance = 'red', text = line(VOICE.tip), points = 0, from = alliance === 'blue' ? 'right' : 'left' } = {}) {
  root.querySelector('.sy-tip')?.remove(); const e = el('div', `sy-tip ${alliance === 'blue' ? 'blue' : 'red'} ${from}`); e.setAttribute('role', 'status');
  const strip = el('div', 'sy-tip-strip'), copy = el('div', 'sy-tip-copy'), balls = el('div', 'sy-tip-balls'), bot = el('div', 'sy-tip-bot'); copy.append(el('b', '', text)); if (points) copy.append(el('span', '', `+${points}`));
  balls.setAttribute('aria-hidden', 'true'); for (let i = 0; i < 3; i++) { const b = el('i'); b.style.setProperty('--i', i); balls.append(b); }
  strip.append(copy); e.append(strip, balls, bot); root.append(e); const m = mountMark(bot, { size: 90, variant: 'dark', flip: from === 'left' }), shut = (t, a) => bump(seg(t, a, a + .11));
  let t0, raf; const f = now => { t0 ??= now; const t = (now - t0) / 1200; m.pose({ ball: 0, tilt: 0, detail: 0, mouthAngle: 74 * (1 - Math.max(shut(t, .5), shut(t, .61), shut(t, .72))) }); if (t < 1) raf = requestAnimationFrame(f); };
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) m.pose({ ball: 0, tilt: 0, detail: 0, mouthAngle: 50 }); else raf = requestAnimationFrame(f);
  setTimeout(() => { cancelAnimationFrame(raf); m.remove(); e.remove(); }, 1300); return e;
}
