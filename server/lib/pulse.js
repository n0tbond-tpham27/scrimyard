// When do people play? Counts searches by hour of the week, so that a small crowd can find itself. Keeps 168 numbers and nothing about anybody. Old weeks fade by a fifth per week.
const HOUR = 3600e3, slot = t => { const d = new Date(t); return d.getUTCDay() * 24 + d.getUTCHours(); };
export class Pulse {
  constructor(store) { this.store = store; const s = store.meta('pulse'); this.w = Array.isArray(s?.w) && s.w.length === 168 ? s.w : Array(168).fill(0); this.week = s?.week ?? null; }
  seen(now) { const k = Math.floor(now / (168 * HOUR)); if (this.week !== k) { if (this.week != null) { const f = .8 ** Math.min(20, k - this.week); this.w = this.w.map(x => x * f); } this.week = k; } this.w[slot(now)]++; this.dirty = true; }
  save() { if (this.dirty) { this.dirty = false; this.store.meta('pulse', { week: this.week, w: this.w.map(x => +x.toFixed(2)) }); } }
  /** start of the next hour in which most people search, or null while too little is known */
  best(now) { const sum = this.w.reduce((a, b) => a + b, 0); if (sum < 40) return null; let m = 0; for (let i = 1; i < 168; i++) if (this.w[i] > this.w[m]) m = i; if (this.w[m] < 4) return null; const h0 = Math.floor(now / HOUR) * HOUR; for (let i = 0; i < 168; i++) if (slot(h0 + i * HOUR) === m) return h0 + i * HOUR; return null; }
}
/** Ranked nights: fixed hours at which everybody searches at once. [{d: 0-6 (Sunday 0), h, m, len: minutes}] in UTC -> {at, until} of the next or running one */
export function nextNight(list, now) {
  let best = null; for (const n of Array.isArray(list) ? list : []) { const t = new Date(now), day = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()); for (let i = -1; i < 8; i++) { const at = day + i * 864e5 + (n.h * 60 + n.m) * 60e3; if (new Date(at).getUTCDay() !== n.d || at + n.len * 60e3 <= now) continue; if (!best || at < best.at) best = { at, until: at + n.len * 60e3 }; break; } } return best;
}
/** 'Sat 20:00 +07:00 120' -> {d, h, m, len} in UTC, or null */
export function parseNight(text) {
  const m = /^(sun|mon|tue|wed|thu|fri|sat)\w*\s+(\d{1,2}):(\d\d)\s*(?:(?:utc|gmt)?([+-]\d{1,2})(?::?(\d\d))?|utc|gmt)?\s+(\d{2,3})\s*(?:min\w*)?$/i.exec(String(text).trim()); if (!m || +m[2] > 23 || +m[3] > 59) return null;
  const off = m[4] ? (Math.abs(+m[4]) * 60 + +(m[5] || 0)) * (m[4][0] === '-' ? -1 : 1) : 0, d = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(m[1].toLowerCase()), t = ((d * 1440 + +m[2] * 60 + +m[3] - off) % 10080 + 10080) % 10080; return { d: Math.floor(t / 1440), h: Math.floor(t % 1440 / 60), m: t % 60, len: +m[6] };
}
