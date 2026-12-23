// Movement as few keys: a track keeps a sample only where a straight line (or, for a ball in the air, a parabola) from the last key would miss it by more than the tolerance.
// Works while the match runs, a few additions per sample, and needs no memory for what it leaves out. Method: "swinging door" compression. No DOM.
export const RATE = 60;                                            // samples per second of match time; key times count in these
const FALL = 9.81 / RATE / RATE / 2;                               // m per sample squared
const nums = (n, T = Int32Array) => new T(n);

/** Whole numbers that grow as needed. */
class List { constructor() { this.a = nums(32); this.n = 0; } push(v) { if (this.n === this.a.length) { const b = nums(this.n * 2); b.set(this.a); this.a = b; } this.a[this.n++] = v; } done() { return this.a.slice(0, this.n); } }

/** Kinds of a key: how to get here from the key before. */
export const LINE = 0, ARC = 1, JUMP = 2;                          // JUMP: a new stretch begins here; until then the last value stays
export class Track {
  /** unit: size of one step per number, tol: largest error allowed. fall: which number is the height of something that may fly, -1 = none. */
  constructor(unit, tol, fall = -1) {
    const d = this.d = unit.length; this.unit = unit; this.tol = tol; this.fall = fall; this.K = new List(); this.M = new List(); this.V = unit.map(() => new List()); this.S = new List();
    this.A = new Float64Array(d); this.L = new Float64Array(d); this.lo = new Float64Array(2 * d); this.hi = new Float64Array(2 * d); this.ka = this.kl = -1; this.mode = 0; this.how = LINE; this.still = true;
  }
  key(kind) { this.K.push(this.kl); this.M.push(kind); this.S.push(this.mode); for (let i = 0; i < this.d; i++) this.V[i].push(Math.round(this.L[i] / this.unit[i])); this.ka = this.kl; for (let i = 0; i < this.d; i++) { this.A[i] = this.L[i]; this.lo[i] = this.lo[i + this.d] = -1e9; this.hi[i] = this.hi[i + this.d] = 1e9; } this.still = true; this.live = 3; }
  /** v: numbers at sample k. mode: which stretch this belongs to; a change of it, or jump, starts a new one. */
  add(k, v, mode = 0, jump = false) {
    const { d, unit, tol, A, L, lo, hi } = this;
    if (this.kl < 0 || mode !== this.mode || jump) { if (this.kl > this.ka) this.key(this.how); this.mode = mode; this.kl = k; for (let i = 0; i < d; i++) L[i] = Math.round(v[i] / unit[i]) * unit[i]; this.key(JUMP); return; }
    let same = this.still; if (same) for (let i = 0; i < d; i++) if (Math.abs(v[i] - A[i]) > unit[i] * .5) { same = false; break; } if (same) { this.kl = k; this.how = LINE; return; } // at rest: nothing to do
    if (this.still && this.kl > this.ka) this.key(LINE);           // it rested until just now
    this.still = false; if (this.fit(k, v)) return; this.key(this.how); this.still = false; this.fit(k, v);
  }
  fit(k, v) { // can the stretch from the last key end here? Then remember this as its possible end.
    const { d, unit, tol, A, L, lo, hi, fall } = this, n = k - this.ka; let ok = 0;
    for (let m = 0; m < (fall < 0 ? 1 : 2); m++) { if (!(this.live >> m & 1)) continue; const o = m * d; let good = true;
      for (let i = 0; i < d; i++) { const lift = m && i === fall ? FALL * n * n : 0, s = (Math.round(v[i] / unit[i]) * unit[i] - A[i] + lift) / n; if (s < lo[o + i] || s > hi[o + i]) { good = false; break; } } if (good) ok |= 1 << m; }
    if (!ok) return false;
    for (let m = 0; m < 2; m++) { if (!(this.live >> m & 1)) continue; const o = m * d; for (let i = 0; i < d; i++) { const x = v[i] - A[i] + (m && i === fall ? FALL * n * n : 0), a = (x - tol[i]) / n, b = (x + tol[i]) / n; if (a > lo[o + i]) lo[o + i] = a; if (b < hi[o + i]) hi[o + i] = b; if (lo[o + i] > hi[o + i]) this.live &= ~(1 << m); } }
    this.how = ok & 1 ? LINE : ARC; this.kl = k; for (let i = 0; i < d; i++) L[i] = Math.round(v[i] / unit[i]) * unit[i]; return true;
  }
  end() { if (this.kl > this.ka) this.key(this.how); return { unit: this.unit, fall: this.fall, K: this.K.done(), M: this.M.done(), S: this.S.done(), V: this.V.map(l => l.done()) }; }
}
/** Reads a finished track at any time. Remembers where it was, so playing on costs next to nothing and a jump about ten steps. */
export class Reader {
  constructor(t) { this.t = t; this.i = 0; this.out = new Float64Array(t.unit.length); }
  /** The key at or before k. */
  seek(k) { const { K } = this.t, n = K.length; let i = this.i; if (K[i] <= k && (i + 1 >= n || K[i + 1] > k)) return i; if (K[i] <= k && (i + 2 >= n || K[i + 2] > k)) return this.i = i + 1; let lo = 0, hi = n; while (hi - lo > 1) { const m = lo + hi >> 1; if (K[m] <= k) lo = m; else hi = m; } return this.i = lo; }
  /** Values at sample k (may lie between two). Before the first key: the first. */
  at(k) {
    const { K, M, V, unit, fall } = this.t, o = this.out, i = this.seek(k), j = i + 1; if (j >= K.length || M[j] === JUMP || k <= K[i]) { for (let c = 0; c < o.length; c++) o[c] = V[c][i] * unit[c]; return o; }
    const n = K[j] - K[i], x = k - K[i], u = x / n; for (let c = 0; c < o.length; c++) o[c] = (V[c][i] + (V[c][j] - V[c][i]) * u) * unit[c]; if (M[j] === ARC) o[fall] += FALL * x * (n - x); return o;
  }
  /** Stretch it is in: the mode given to add(). */
  mode(k) { return this.t.S[this.seek(k)]; }
}
/** Something that changes in steps: [k, value] whenever it does. */
export class Steps { constructor() { this.K = new List(); this.V = new List(); this.v = NaN; } add(k, v) { if (v === this.v) return; this.v = v; this.K.push(k); this.V.push(v); } end() { return { K: this.K.done(), V: this.V.done() }; } }
export function stepAt(s, k) { const { K } = s; let lo = -1, hi = K.length; while (hi - lo > 1) { const m = lo + hi >> 1; if (K[m] <= k) lo = m; else hi = m; } return lo; }
