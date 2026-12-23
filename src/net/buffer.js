// How far behind the newest snapshot the picture has to run so that it hardly ever has to guess. Learns from the last seconds: how evenly snapshots come and how many get lost.
const N = 60;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export class Buffer {
  constructor(every = 1 / 30) { this.every = every; this.late = []; this.v = 0; this.want = 0.06; this.loss = 0; this.jitter = 0.005; this.gaps = []; }
  /** A snapshot has come. dw: s on this page's clock since the last one, dt: s on the host's clock, lost: snapshots missing in between, scale: how fast the host's clock runs */
  add(dw, dt, lost, scale = 1) {
    this.v += dw * scale - dt; const L = this.late; L.push(this.v); if (L.length > N) L.shift(); this.every += (clamp(dt / (lost + 1), 1 / 60, 0.2) - this.every) * 0.05; for (let i = Math.min(lost, 20); i >= 0; i--) this.loss += ((i ? 1 : 0) - this.loss) * 0.02;
    if (L.length < 8) return; const s = [...L].sort((a, b) => a - b), mid = s[s.length >> 1], high = s[Math.min(s.length - 1, Math.floor(s.length * 0.9))]; this.jitter = high - s[Math.floor(s.length * 0.05)];
    const lots = clamp((this.loss - 0.03) * 8, 0, 1), want = clamp(this.every * (0.55 + 0.8 * lots) + (high - mid) + 0.006, 0.02, 0.22); this.want += (want - this.want) * (want > this.want ? 0.25 : 0.02); // quickly longer, slowly shorter
  }
  /** after a break the old numbers say nothing */
  pause() { this.late.length = 0; this.v = 0; }
}
