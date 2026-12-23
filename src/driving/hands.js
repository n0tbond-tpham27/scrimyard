// What the driver's hands did: where the drive stick pointed on the FIELD and how far, and the turn stick, 20 times a second in steps of a seventh. Kept with the film on this device, never in a shared one.
export const PER = 3, STEPS = 7;                                   // samples of the film (60 a second) between two looks
const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', q = v => Math.round(Math.max(-1, Math.min(1, v || 0)) * STEPS) + STEPS, N = 2 * STEPS + 1;
export class Hands {
  constructor() { this.k = -1; this.v = -1; this.s = ''; this.last = 0; this.n = 0; }
  /** k: sample of the film. c: the command sent to the robot. yaw: of the robot. */
  add(k, c, yaw) {
    if (k < this.k + PER || this.n > 40000) return; this.k = k; const f = c.fwd || 0, r = c.strafe || 0, x = f * Math.cos(yaw) + r * Math.sin(yaw), z = -f * Math.sin(yaw) + r * Math.cos(yaw), v = q(x) * N * N + q(z) * N + q(c.turn); if (v === this.v) return;
    let d = Math.floor(k / PER) - this.last; this.last += d; while (d > 31) { this.s += B[d & 31 | 32]; d >>= 5; } this.s += B[d] + B[v >> 6] + B[v & 63]; this.v = v; this.n++; // waiting time, then the three numbers in two characters
  }
}
/** Text to {K, X, Z, T}: from sample K[i] on the sticks stood at X, Z (FIELD) and T (turn). Null when there is none or it is damaged. */
export function handsOf(s) {
  if (typeof s !== 'string' || !s.length || s.length > 200000) return null; const K = [], X = [], Z = [], T = []; let i = 0, k = 0;
  while (i < s.length) { let d = 0, f = 1, c; do { c = B.indexOf(s[i++]); if (c < 0) return null; d += (c & 31) * f; f *= 32; } while (c > 31 && i < s.length); const a = B.indexOf(s[i++]), b = B.indexOf(s[i++]); if (a < 0 || b < 0) return null; k += d; const v = a * 64 + b; if (v >= N * N * N) return null; K.push(k * PER); X.push((Math.floor(v / N / N) - STEPS) / STEPS); Z.push((Math.floor(v / N) % N - STEPS) / STEPS); T.push((v % N - STEPS) / STEPS); }
  return { K, X, Z, T };
}
