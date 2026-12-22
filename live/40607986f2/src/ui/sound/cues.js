// The match cues, made here from oscillators and noise: no recordings. What plays when follows Table 9-1 "Audio cues" of the Competition Manual (Section 9.11): cavalry charge,
// buzzer x 3, 3-2-1, 3 bells, chime, train whistle, 3-second buzzer, foghorn. The sounds themselves are our own. Each one is rendered once into a buffer, so a phone only has to play it.
// Any cue can be replaced by a file: see assets/sounds/index.json and handoff/frontend.md, "Sound".
const RATE = 32000;
/** Loudness curve of a gain: points [time, value], straight lines between them. */
export const env = (g, t, pts) => { g.gain.setValueAtTime(0, 0); g.gain.setValueAtTime(pts[0][1], t + pts[0][0]); for (const [x, v] of pts.slice(1)) g.gain.linearRampToValueAtTime(v, t + x); };
export const gain = (ac, v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
export const filt = (ac, type, f, q, to, db = 0) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = db; b.connect(to); return b; };
export const osc = (ac, type, f, t, end, to) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(to); o.start(t); o.stop(end); return o; };
const curve = k => { const c = new Float32Array(1025); for (let i = 0; i < 1025; i++) c[i] = Math.tanh((i / 512 - 1) * k) / Math.tanh(k); return c; };
const drive = (ac, k, to) => { const w = ac.createWaveShaper(); w.curve = curve(k); w.connect(to); return w; };
export function noise(ac, t, end, to) { const n = ac._noise ||= (() => { const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })(), s = ac.createBufferSource(); s.buffer = n; s.loop = true; s.connect(to); s.start(t); s.stop(end); return s; }
/** The room: a sports hall, short and dark. */
export function hall(ac, out, wet, s = 1.1) {
  const n = ac.sampleRate * s | 0, b = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const x = i / n, k = .55 - .45 * x; lp += k * ((Math.random() * 2 - 1) - lp); d[i] = i < 300 ? 0 : lp * (1 - x) * Math.exp(-4.5 * x); } }
  const v = ac.createConvolver(); v.buffer = b; const pre = ac.createDelay(.1); pre.delayTime.value = .018; const mix = gain(ac, 1, out); mix.connect(pre); pre.connect(v); v.connect(gain(ac, wet, out)); return mix;
}

// ---- bugle ------------------------------------------------------------------------------------------------------------
const BUGLE = 116.54, E8 = .098; // a bugle has no valves: it only plays the harmonics of its tube, here 3, 4, 5 and 6 of a low B flat
/** [harmonic, start, length] in triplet steps: three galloping calls that climb, then the long top note. */
export const CHARGE = [[3, 0, 1], [3, 1, 1], [3, 2, 1], [4, 3, 3], [4, 6, 1], [4, 7, 1], [4, 8, 1], [5, 9, 3], [5, 12, 1], [5, 13, 1], [5, 14, 1], [6, 15, 2], [5, 17, 1], [6, 18, 11]].map(([h, a, n]) => ({ f: BUGLE * h, at: .01 + a * E8, s: n * E8 }));
function bugle(ac, to, { f, at, s }, tune, late) {
  const t = at + late, end = t + s + .1, long = s > .4, hold = t + Math.max(.05, s - .025), out = gain(ac, 0, to), bright = filt(ac, 'lowpass', 900, .6, out), lip = drive(ac, 1.6, bright), v = 1 + tune * .0012;
  env(out, t, [[0, 0], [.014, 1], [.06, .8], [Math.max(.066, s - .036), long ? .92 : .7], [s + (long ? .09 : -.006), 0]]);
  bright.frequency.setValueAtTime(700, t); bright.frequency.linearRampToValueAtTime(f * 7.5 + 900, t + .022); bright.frequency.setTargetAtTime(f * 4.4 + 500, t + .03, .05); if (long) bright.frequency.setTargetAtTime(f * 6.5 + 900, t + .2, .3); bright.frequency.setTargetAtTime(600, hold, .03); // brass: louder is brighter
  const a = osc(ac, 'sawtooth', f * v * .972, t, end, gain(ac, .5, lip)), b = osc(ac, 'square', f * v * .972, t, end, gain(ac, .13, lip)); for (const o of [a, b]) o.frequency.setTargetAtTime(f * v, t, .012); // the lip slides into the note
  if (long) { const depth = gain(ac, 0); env(depth, t, [[0, 0], [.25, 0], [.6, f * .0075], [s, f * .009]]); osc(ac, 'sine', 5.4 + tune * .1, t, end, depth); depth.connect(a.frequency); depth.connect(b.frequency); }
  const air = gain(ac, 0, to); env(air, t, [[0, .16], [.03, .05], [s, .012], [s + .02, 0]]); noise(ac, t, end, filt(ac, 'bandpass', 2300, .9, air)); // breath and tongue
}
function start(ac, out) { const room = hall(ac, out, .55), bell = filt(ac, 'peaking', 1350, 1.1, filt(ac, 'highpass', 260, .7, room), 6), brass = filt(ac, 'peaking', 2600, 1.4, bell, 4); for (const n of CHARGE) { bugle(ac, gain(ac, .6, brass), n, 0, 0); bugle(ac, gain(ac, .34, brass), n, 1.3, .007); bugle(ac, gain(ac, .3, brass), n, -1.2, .012); } }

// ---- horn of the scoreboard -------------------------------------------------------------------------------------------
function buzzer(ac, to, t, s, f = 233) {
  const g = gain(ac, 0, to); env(g, t, [[0, 0], [.012, 1], [.05, .9], [s - .03, .9], [s, 0]]); const box = filt(ac, 'peaking', 950, 1.2, filt(ac, 'lowpass', 3600, .7, g), 7), hard = drive(ac, 2.6, box), beat = gain(ac, .8, hard);
  osc(ac, 'square', 60, t, t + s + .02, gain(ac, .16, beat.gain)); // mains hum shakes the reed
  for (const [k, v] of [[1, .3], [1.006, .24], [1.26, .2], [1.5, .16], [2.01, .1]]) osc(ac, 'sawtooth', f * k, t, t + s + .02, gain(ac, v, beat));
}
const autoEnd = (ac, out) => { const r = hall(ac, out, .4, .9); for (let i = 0; i < 3; i++) buzzer(ac, r, .005 + i * .5, .34); };
const end = (ac, out) => buzzer(ac, hall(ac, out, .45), .005, 3, 220);

// ---- bells, chime, whistle, foghorn -------------------------------------------------------------------------------------
function strike(ac, to, t, f, parts, click = .3) {
  for (const [k, v, s] of parts) { const g = gain(ac, 0, to); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .002); g.gain.setTargetAtTime(0, t + .002, s / 5); osc(ac, 'sine', f * k, t, t + s + .02, g); }
  if (click) { const g = gain(ac, 0, to); env(g, t, [[0, click], [.012, 0]]); noise(ac, t, t + .02, filt(ac, 'highpass', 2500, .7, g)); }
}
const GONG = [[1, .5, 1.5], [1.003, .3, 1.5], [1.48, .2, .9], [2.09, .32, 1.1], [2.76, .2, .7], [3.63, .14, .45], [5.1, .1, .25]], BAR = [[.5, .12, 1.3], [1, .6, 1.6], [3.93, .16, .5], [9.2, .05, .12]];
const teleop = (ac, out) => { const r = hall(ac, out, .35, .9); for (let i = 0; i < 3; i++) strike(ac, r, .005 + i * .36, 784, GONG, .35); };
const flowers = (ac, out) => { const r = hall(ac, out, .5); [[0, 783.99], [.17, 1174.66], [.34, 987.77], [.56, 1567.98]].forEach(([t, f]) => strike(ac, r, .005 + t, f, BAR, .05)); };
function last20(ac, out) {
  const r = hall(ac, out, .55), toot = (t, s) => { const g = gain(ac, 0, r), warm = filt(ac, 'lowpass', 2600, .6, g), pipes = drive(ac, 1.3, warm); env(g, t, [[0, 0], [.05, .75], [.12, 1], [s - .12, .95], [s, 0]]);
    for (const [f, v] of [[311.1, .22], [370, .2], [415.3, .2], [493.9, .19], [622.3, .13]]) { const m = gain(ac, v, pipes), o = osc(ac, 'triangle', f * .94, t, t + s + .02, m), h = osc(ac, 'sawtooth', f * .94, t, t + s + .02, gain(ac, .16, m)); for (const x of [o, h]) { x.frequency.setTargetAtTime(f, t, .045); x.frequency.setTargetAtTime(f * .95, t + s - .16, .08); } } // steam pressure bends the chord up, then lets it sag
    const st = gain(ac, 0, g); st.gain.value = .13; noise(ac, t, t + s + .02, filt(ac, 'bandpass', 1900, .7, st)); };
  toot(.005, .42); toot(.56, 1.25);
}
function abort(ac, out) {
  const r = hall(ac, out, .7, 1.4), g = gain(ac, 0, r), t = .005, s = 2.4; env(g, t, [[0, 0], [.09, .85], [.4, 1], [s - .25, .95], [s, 0]]); const horn = filt(ac, 'peaking', 420, 1, filt(ac, 'lowpass', 1500, .8, g), 6), d = drive(ac, 3, horn);
  for (const [f, v] of [[92.5, .4], [93.1, .3], [138.6, .22], [185, .12]]) { const o = osc(ac, 'sawtooth', f * .93, t, t + s + .02, gain(ac, v, d)); o.frequency.setTargetAtTime(f, t, .07); o.frequency.setTargetAtTime(f * .86, t + s - .35, .16); }
}
const count = (ac, out) => { const g = gain(ac, 0, out); env(g, .003, [[0, 0], [.004, 1], [.11, .85], [.15, 0]]); osc(ac, 'sine', 880, 0, .2, gain(ac, .8, g)); osc(ac, 'triangle', 1760, 0, .2, gain(ac, .16, g)); };

/** name: seconds with the tail, highest sample (the level), how it is made. Files may exist for these and for `pickup`, the spoken "Drivers, pick up your controllers". */
export const CUES = { start: [3.9, .88, start], autoEnd: [2, .74, autoEnd], teleop: [2.5, .85, teleop], count: [.2, .26, count], last20: [2.6, .8, last20], flowers: [2.4, .62, flowers], end: [3.7, .78, end], abort: [3.4, .92, abort] };
export async function renderCue(name, make = window.OfflineAudioContext || window.webkitOfflineAudioContext) {
  const [s, peak, build] = CUES[name], ac = new make(2, s * RATE | 0, RATE); build(ac, ac.destination); const b = await ac.startRendering(); level(b, peak);
  const n = b.length, fade = RATE * .06 | 0; for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < fade; i++) d[n - 1 - i] *= i / fade; } return b; // the tail ends in silence, not in a click
}
/** Bring a buffer to a given highest sample. Returns where the sound begins, in seconds. */
export function level(b, peak) {
  let top = 0, at = 0; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) top = Math.max(top, Math.abs(d[i])); } if (!top) return 0;
  const d0 = b.getChannelData(0); while (at < d0.length && Math.abs(d0[at]) < top * .02) at++; const k = peak / top; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= k; } return Math.max(0, at / b.sampleRate - .004);
}
