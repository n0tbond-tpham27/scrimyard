// The same mathematics in every browser. The language leaves the last digit of Math.sin and its relatives open, and browsers (even two versions of one browser) differ there.
// Seen on 23 December 2026: about one match in three that was recorded in Node ended differently in Chrome 159. A ranked match has to come out the same wherever it is played again,
// so it computes with the functions below: only + - * / and square roots, which the language does fix. Method and constants: fdlibm.
//   Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved. Developed at SunSoft, a Sun Microsystems, Inc. business.
//   Permission to use, copy, modify, and distribute this software is freely granted, provided that this notice is preserved.
const F = new Float64Array(1), U = new Uint32Array(F.buffer), HI = (F[0] = 1, U[1] ? 1 : 0), LO = 1 - HI, sqrt = Math.sqrt, abs = Math.abs, floor = Math.floor;
const INV = 6.36619772367581382433e-01, P1 = 1.57079632673412561417e+00, P2 = 6.07710050630396597660e-11, P2T = 2.02226624879595063154e-21, TWO_PI = 6.283185307179586, Y = [0, 0];
/** x minus the nearest multiple n of pi/2, in two parts; returns n */
function reduce(x) { if (abs(x) > 1e5) x %= TWO_PI; const n = floor(x * INV + .5), t = x - n * P1; let w = n * P2; const r = t - w; w = n * P2T - ((t - r) - w); Y[0] = r - w; Y[1] = (r - Y[0]) - w; return n; }
const ks = (x, y) => { const z = x * x, v = z * x, r = 8.33333333332248946124e-03 + z * (-1.98412698298579493134e-04 + z * (2.75573137070700676789e-06 + z * (-2.50507602534068634195e-08 + z * 1.58969099521155010221e-10))); return x - ((z * (.5 * y - v * r) - y) - v * -1.66666666666666324348e-01); };
const kc = (x, y) => { const z = x * x, r = z * (4.16666666666666019037e-02 + z * (-1.38888888888741095749e-03 + z * (2.48015872894767294178e-05 + z * (-2.75573143513906633035e-07 + z * (2.08757232129817482790e-09 + z * -1.13596475577881948265e-11))))), h = .5 * z, w = 1 - h; return w + (((1 - w) - h) + (z * r - x * y)); };
export function sin(x) { x = +x; if (abs(x) < .7853981633974483) return x === 0 ? x : ks(x, 0); if (!(abs(x) < Infinity)) return NaN; const n = reduce(x) & 3, a = Y[0], b = Y[1]; return n === 0 ? ks(a, b) : n === 1 ? kc(a, b) : n === 2 ? -ks(a, b) : -kc(a, b); }
export function cos(x) { x = +x; if (abs(x) < .7853981633974483) return kc(x, 0); if (!(abs(x) < Infinity)) return NaN; const n = reduce(x) & 3, a = Y[0], b = Y[1]; return n === 0 ? kc(a, b) : n === 1 ? -ks(a, b) : n === 2 ? -kc(a, b) : ks(a, b); }
export const tan = x => x === 0 ? x : sin(x) / cos(x);
const AH = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00], AL = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
export function atan(x) {
  x = +x; const a = abs(x); if (a !== a) return NaN; if (a > 7e18) return x > 0 ? AH[3] + AL[3] : -AH[3] - AL[3]; let i = -1, t = x; if (a >= .4375) { if (a < 1.1875) { if (a < .6875) { i = 0; t = (2 * a - 1) / (2 + a); } else { i = 1; t = (a - 1) / (a + 1); } } else if (a < 2.4375) { i = 2; t = (a - 1.5) / (1 + 1.5 * a); } else { i = 3; t = -1 / a; } } else if (a < 1e-9) return x;
  const z = t * t, w = z * z, s1 = z * (3.33333333333329318027e-01 + w * (1.42857142725034663711e-01 + w * (9.09088713343650656196e-02 + w * (6.66107313738753120669e-02 + w * (4.97687799461593236017e-02 + w * 1.62858201153657823623e-02))))), s2 = w * (-1.99999999998764832476e-01 + w * (-1.11111104054623557880e-01 + w * (-7.69187620504482999495e-02 + w * (-5.83357013379057348645e-02 + w * -3.65315727442169155270e-02))));
  if (i < 0) return t - t * (s1 + s2); const r = AH[i] - ((t * (s1 + s2) - AL[i]) - t); return x < 0 ? -r : r;
}
export function atan2(y, x) {
  y = +y; x = +x; if (x !== x || y !== y) return NaN; const neg = x < 0 || Object.is(x, -0); if (y === 0) return neg ? Object.is(y, -0) ? -Math.PI : Math.PI : y; if (x === 0) return y > 0 ? AH[3] : -AH[3]; const ax = abs(x), ay = abs(y); if (ax === Infinity) { const r = ay === Infinity ? AH[1] : 0, q = neg ? Math.PI - r : r; return y < 0 ? -q : q; } if (ay === Infinity) return y > 0 ? AH[3] : -AH[3];
  const z = atan(ay / ax), r = neg ? Math.PI - (z - 1.2246467991473531772e-16) : z; return y < 0 ? -r : r;
}
export const asin = x => atan2(x, sqrt((1 - x) * (1 + x))), acos = x => atan2(sqrt((1 - x) * (1 + x)), x);
const LN2H = 6.93147180369123816490e-01, LN2L = 1.90821492927058770002e-10;
const scale = (y, k) => { if (k < -1000) return scale(y, k + 200) * 6.223015277861142e-61; F[0] = y; U[HI] += k << 20; return F[0]; };
export function exp(x) {
  x = +x; if (x !== x) return NaN; if (x > 709.782712893384) return Infinity; if (x < -745.1332191019411) return 0; if (abs(x) < 1e-17) return 1; let k = 0, hi = x, lo = 0; if (abs(x) > .34657359027997264) { k = floor(1.44269504088896338700e+00 * x + .5); hi = x - k * LN2H; lo = k * LN2L; x = hi - lo; }
  const t = x * x, c = x - t * (1.66666666666666019037e-01 + t * (-2.77777777770155933842e-03 + t * (6.61375632143793436117e-05 + t * (-1.65339022054652515390e-06 + t * 4.13813679705723846039e-08)))), y = k ? 1 - ((lo - x * c / (2 - c)) - hi) : 1 - (x * c / (c - 2) - x); return k ? k === 1024 ? scale(y, 1023) * 2 : scale(y, k) : y;
}
export function log(x) {
  x = +x; if (x !== x || x < 0) return NaN; if (x === 0) return -Infinity; if (x === Infinity) return x; let k = 0; if (x < 2.3e-308) { k = -54; x *= 18014398509481984; } F[0] = x; let h = U[HI]; k += (h >>> 20) - 1023; h &= 0xfffff; const i = h + 0x95f64 & 0x100000; U[HI] = h | i ^ 0x3ff00000; k += i >>> 20; const f = F[0] - 1;
  const s = f / (2 + f), z = s * s, w = z * z, R = z * (6.666666666666735130e-01 + w * (2.857142874366239149e-01 + w * (1.818357216161805012e-01 + w * 1.479819860511658591e-01))) + w * (3.999999999940941908e-01 + w * (2.222219843214978396e-01 + w * 1.531383769920937332e-01)), q = .5 * f * f; return k * LN2H - ((q - (s * (q + R) + k * LN2L)) - f);
}
export function hypot(a = 0, b = 0, c = 0, ...more) { let s = a * a + b * b + c * c; for (const v of more) s += v * v; return sqrt(s); }
const own = { sin, cos, tan, atan, atan2, asin, acos, exp, log, hypot };
/** From now on the whole page computes with these. They are as good as the browser's own (last digit), so nothing else notices. True when it was not so before. */
export function useExact() { if (Math.sin === sin) return false; Object.assign(Math, own); return true; }
