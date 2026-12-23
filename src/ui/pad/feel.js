// How a push becomes a speed, how a trigger becomes a press, and which action a button means. No page needed: tested in test/pad.test.mjs.
import { N, BACK } from './layouts.js';

/** Round dead zone: nothing inside it, then a smooth start from zero, and full speed a little before the rim because worn sticks do not reach it. Writes to out[0], out[1]. */
export const RIM = .03;
export function radial(x, y, dead, out) { const m = Math.hypot(x, y); if (m <= dead || !m) { out[0] = out[1] = 0; return 0; } const r = Math.min(1, (m - dead) / Math.max(.05, 1 - dead - RIM)), k = r / m; out[0] = x * k; out[1] = y * k; return r; }
/** 0 = straight line, 1 = cube: soft around the middle, still full at the end. */
export const curve = (v, e) => { const m = Math.min(1, Math.abs(v)); return Math.sign(v) * ((1 - e) * m + e * m * m * m); };
/** Pressed above `on`, let go only well below it, so a finger resting near the point does not stutter. */
export const pressed = (was, v, on) => was ? v > on * .65 : v >= on;
/** Take the resting position out, and stretch both sides so that the ends stay at 1. */
export const centred = (v, zero) => { const d = v - zero; return d === 0 ? 0 : d > 0 ? Math.min(1, d / (1 - zero)) : Math.max(-1, d / (1 + zero)); };

/** Bindings: 'b7' one button, 'b8+b12' hold Back and press d-pad up. Hold Back, and its own action waits until you let go without a combination. */
export class Binds {
  /** hold: actions that last while the button is down; also: those of them that a tap starts too */
  constructor(hold, also = []) { this.hold = new Set(hold); this.fires = new Set(also); this.plain = [...Array(N)].map(() => []); this.combo = [...Array(N)].map(() => []); this.via = new Uint8Array(N); this.down = new Uint8Array(N); this.used = false; this.key = {}; }
  /** Rebuild only when something changed. */
  sync(gp) {
    let same = true; for (const a in gp) if (this.key[a] !== gp[a]) { same = false; break; } if (same) return; this.key = { ...gp }; for (let i = 0; i < N; i++) { this.plain[i].length = 0; this.combo[i].length = 0; }
    for (const a in gp) { const m = /^b(\d+)(?:\+b(\d+))?$/.exec(gp[a] || ''); if (!m) continue; const i = +(m[2] ?? m[1]); if (i < N) (m[2] ? this.combo : this.plain)[i].push(a); } this.mod = this.combo.some(l => l.length);
  }
  edge(i, on, fire) {
    if (on) { this.down[i] = 1; const c = i !== BACK && this.down[BACK] && this.combo[i].length > 0; this.via[i] = c ? 1 : 0; if (i === BACK) this.used = false; if (c) this.used = true; if (i === BACK && this.mod) return; for (const a of c ? this.combo[i] : this.plain[i]) if (!this.hold.has(a) || this.fires.has(a)) fire(a); return; }
    if (!this.down[i]) return; this.down[i] = 0; if (i === BACK && this.mod && !this.used) for (const a of this.plain[i]) if (!this.hold.has(a)) fire(a);
  }
  /** Writes true or false for every hold action. */
  held(out) { for (const a of this.hold) out[a] = false; for (let i = 0; i < N; i++) if (this.down[i]) for (const a of this.via[i] ? this.combo[i] : this.plain[i]) if (this.hold.has(a)) out[a] = true; }
  clear() { this.down.fill(0); this.via.fill(0); this.used = true; }
}
/** Give `code` to action `a`. Whoever had it gets the old one of `a`, so nothing ends up without a button by accident. Returns the other action, or null. */
export function rebind(gp, a, code) { const axis = code[0] === 'a', other = Object.keys(gp).find(o => o !== a && gp[o] === code && (gp[o][0] === 'a') === axis) || null; if (other) gp[other] = gp[a] || ''; gp[a] = code; return other; }

const NEED = [['shoot'], ['intake', 'intakeHold'], ['pause'], ['reverse'], ['flower'], ['nectar'], ['slow'], ['skip'], ['camera']], LIKE = { shoot: [7, 5, 0], intake: [6, 4, 1], pause: [9, 16, 8], reverse: [4, 2], slow: [5, 6] };
/** A pad with fewer controls: keep every binding it can do, then put what a match needs on the buttons it has, taking them from what matters least. have: 24 yes or no. Returns null when nothing is missing. */
export function adapt(gp, have) {
  const ok = b => b.split('+').every(x => have[+x.slice(1)]), stick = have[N] && have[N + 1], pad = [12, 13, 14, 15].every(i => have[i]); let less = false; const out = { ...gp };
  for (const a in out) { const b = out[a]; if (!b) continue; if (b[0] === 'a' ? !have[N + +b.slice(1)] : !ok(b)) { out[a] = ''; less = true; } } if (!less) return null;
  if (!stick && pad) { for (const a in out) if (/^b1[2-5]$/.test(out[a])) out[a] = ''; Object.assign(out, { up: 'b12', down: 'b13', left: 'b14', right: 'b15' }); }
  const rank = a => { const i = NEED.findIndex(l => l.includes(a)); return i < 0 ? 99 : i; }, moves = a => /^(up|down|left|right)$/.test(a), single = b => /^b\d+$/.test(b || '');
  NEED.forEach((l, r) => { if (l.some(a => out[a])) return; const a = l[0], used = new Set(Object.values(out).flatMap(b => b && b[0] === 'b' ? b.split('+') : [])), free = [...(LIKE[a] || []), ...Array.from({ length: 12 }, (_, i) => i), 16].find(i => have[i] && !used.has('b' + i)); if (free !== undefined) { out[a] = 'b' + free; return; }
    const from = Object.keys(out).filter(x => single(out[x]) && !moves(x) && rank(x) > r).sort((x, y) => rank(y) - rank(x))[0]; if (from) { out[a] = out[from]; out[from] = ''; } });
  return out;
}
