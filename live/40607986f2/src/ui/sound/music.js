// Background music: a calm bossa for the menus, our own composition, written for this game. The chords, the form and the rhythms are written down here; the vibraphone line is put together
// from short rhythms and chord notes, so it comes out a little different every time round. The form is 64 bars, almost three minutes.
// The instruments are rendered once into one buffer (notes laid end to end); playing is then only starting pieces of it, which is cheap on a phone and needs no download.
import { env, gain, filt, osc, noise, hall } from './cues.js';
const RATE = 32000, BPM = 88, BEAT = 60 / BPM; export const BAR = 4 * BEAT;
const hz = m => 440 * 2 ** ((m - 69) / 12);

// ---- the piece: chord = bass note, then the notes of the right hand ------------------------------------------------------
const CH = {
  F: [41, 57, 60, 64, 67], Em: [40, 55, 59, 62, 67], Dm: [38, 53, 57, 60, 64], C: [36, 52, 55, 59, 62], Bb: [46, 57, 60, 62, 65], Am: [45, 55, 60, 64, 67], Gm: [43, 53, 57, 58, 62], Cs: [48, 58, 62, 65, 69], C13: [48, 58, 62, 64, 69],
  Db: [37, 53, 56, 60, 63], Cm: [36, 51, 55, 58, 62], Fm: [41, 56, 60, 63, 67], Eb: [39, 55, 58, 62, 65], Am9: [45, 55, 59, 60, 64], D13: [38, 54, 59, 60, 64], Bbm: [46, 58, 61, 65, 67],
};
const PART = {
  A: ['F', 'Em', 'Dm', 'C', 'Bb', 'Am', 'Gm', 'Cs'], B: ['Db', 'Cm', 'Fm', 'Eb', 'Db', 'Eb', 'Gm', 'C13'],
  C: ['Am9', 'D13', 'Gm', 'C13', 'F', 'Dm', 'Gm', 'Cs'], D: ['Bb', 'Bbm', 'Am', 'D13', 'Gm', 'Bbm', 'F', 'Cs'],
};
/** part, how busy: 0 piano and bass, 1 with the shaker, 2 with rim and kick, tune: how often the vibraphone speaks. */
export const FORM = [['A', 1, 0], ['A', 2, .8], ['B', 2, .55], ['A', 2, .75], ['C', 2, .8], ['D', 0, .5], ['C', 1, .6], ['B', 2, .4]];
const COMP = [[[0, 1.3], [1.5, .8], [3, .7]], [[.5, .8], [2, 1.2], [3.5, .4]], [[0, 2.2], [2.5, 1.2]], [[0, 1.2], [2.5, .5], [3.5, .5]]]; // beat, length
const TUNE = [[[.5, .5, 0], [1, .5, 1], [1.5, 1.8, 1]], [[1, 1, 0], [2, .5, -1], [2.5, 1.4, -1]], [[0, 1.4, 0], [1.5, .5, 1], [2, 1.8, -1]], [[1.5, .5, -1], [2, .5, 1], [2.5, .5, 1], [3, 1.5, 0]], [[.5, 2.6, 0]], [[0, .5, 0], [.5, 1, 1], [2.5, 1.4, -2]]]; // beat, length, step
/** The notes of bar n (0, 1, 2 ...): [instrument, beat, midi note, length in beats, loudness]. `mem` remembers where the tune is; rnd() gives 0..1. */
export function bar(n, mem, rnd) {
  const i = n % 64, [part, busy, tune] = FORM[i >> 3], k = i & 7, [bass, ...hand] = CH[PART[part][k]], next = CH[k < 7 ? PART[part][k + 1] : PART[FORM[((i >> 3) + 1) % 8][0]][0]][0], out = [];
  const comp = COMP[busy ? (k % 2 ? 1 : k === 6 ? 3 : 0) : 2]; for (const [b, len] of comp) hand.forEach((m, j) => out.push(['ep', b + j * .012 + (busy ? 0 : j * .03), m, len, (b % 1 ? .5 : .62) * (.9 + .2 * rnd()) * (j === 3 ? 1.12 : 1)]));
  const fifth = bass + 7 > 48 ? bass - 5 : bass + 7; out.push(['bass', 0, bass, 1.35, .9]); if (busy) out.push(['bass', 1.5, bass, .4, .5], ['bass', 2, fifth, 1.35, .8], ['bass', 3.5, next + (next > bass ? -1 : 1), .42, .45]); else out.push(['bass', 2, fifth, 1.7, .55]);
  if (busy) for (let b = 0; b < 8; b++) out.push([b % 2 ? 'shakeUp' : 'shake', b / 2, 0, 1, (b % 4 === 2 ? .8 : b % 2 ? .4 : .55) * (.85 + .3 * rnd())]);
  if (busy > 1) { for (const b of k % 2 ? [1, 2.5] : [0, 1.5, 3]) out.push(['rim', b, 0, 1, .5 + .15 * rnd()]); out.push(['kick', 0, 0, 1, .55], ['kick', 2, 0, 1, .4]); }
  // the tune: one rhythm holds for four bars, so it sounds meant; it breathes in the bars between
  if (k % 4 === 0) mem.r = rnd() * TUNE.length | 0; const speak = k % 4 === 3 ? tune * .35 : k % 4 === 1 ? tune * .8 : tune;
  if (tune && rnd() < speak) { const set = []; for (let m = 67; m <= 84; m++) if (hand.some(x => (x - m) % 12 === 0)) set.push(m); let at = 0; const near = mem.last || 76; set.forEach((m, j) => { if (Math.abs(m - near) < Math.abs(set[at] - near)) at = j; });
    for (const [b, len, st] of TUNE[k % 4 === 2 ? (mem.r + 1) % TUNE.length : mem.r]) { at += st; if (at < 0) at = 1; if (at >= set.length) at = set.length - 2; out.push(['vib', b, mem.last = set[at], len, .62 + .2 * rnd()]); } }
  return out;
}

// ---- the instruments ---------------------------------------------------------------------------------------------------
const KEYS = { ep: [52, 56, 60, 64, 68], vib: [68, 72, 76, 80, 84], bass: [37, 42, 47] }, LONG = { ep: 3.4, vib: 3.2, bass: 1.9, shake: .14, shakeUp: .12, rim: .5, kick: .4 }, GAP = .02;
/** where each note starts in the buffer */
export const MAP = {}; let total = 0; for (const k in LONG) for (const m of KEYS[k] || [0]) { MAP[k + m] = total; total += LONG[k] + GAP; }
const fade = (ac, to, t, s) => { const g = gain(ac, 1, to); g.gain.setValueAtTime(1, t + s - .12); g.gain.linearRampToValueAtTime(0, t + s - .005); return g; };
export async function band(make = window.OfflineAudioContext || window.webkitOfflineAudioContext) {
  const ac = new make(1, Math.ceil(total * RATE), RATE);
  const dying = (to, t, v, tau, up = .003) => { const g = gain(ac, 0, to); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + up); g.gain.setTargetAtTime(0, t + up, tau); return g; };
  for (const k in LONG) for (const m of KEYS[k] || [0]) {
    const t = MAP[k + m] + .002, s = LONG[k] - .004, end = t + s, f = hz(m), cut = fade(ac, ac.destination, t, s);
    if (k === 'ep') { // electric piano: a soft bell on a warm tone, two layers of it
      const room = hallLite(ac, cut, .22), o = dying(room, t, .3, .95 * (60 / m), .007), car = osc(ac, 'sine', f, t, end, o), idx = dying(car.frequency, t, f * .75, .24, .002); osc(ac, 'sine', f, t, end, idx); const slow = dying(car.frequency, t, f * .35, 1.2, .002); osc(ac, 'sine', f * 1.0015, t, end, slow);
      osc(ac, 'sine', f * 7.02, t, end, dying(room, t, .022, .07, .001)); osc(ac, 'triangle', f * 1.003, t, end, dying(room, t, .07, .7, .006));
    } else if (k === 'vib') { const room = hallLite(ac, cut, .4), trem = gain(ac, .85, room); osc(ac, 'sine', 4.6, t, end, gain(ac, .15, trem.gain)); for (const [r, v, d] of [[1, .3, .85], [3.98, .05, .22], [10.1, .012, .04]]) osc(ac, 'sine', f * r, t, end, dying(trem, t, v, d, .003)); }
    else if (k === 'bass') { const low = filt(ac, 'lowpass', 520, .7, cut), o = dying(low, t, .5, .62, .012); osc(ac, 'triangle', f, t, end, o); osc(ac, 'sine', f, t, end, gain(ac, .5, o)); osc(ac, 'sine', f * 2, t, end, dying(low, t, .16, .2, .008)); noise(ac, t, t + .03, filt(ac, 'bandpass', 700, 1, dying(cut, t, .04, .008, .002))); }
    else if (k === 'rim') { const o = dying(hallLite(ac, cut, .35), t, .3, .012, .001); osc(ac, 'triangle', 830, t, end, o); osc(ac, 'sine', 1720, t, end, gain(ac, .5, o)); }
    else if (k === 'kick') { const o = osc(ac, 'sine', 95, t, end, dying(cut, t, .5, .07, .005)); o.frequency.setTargetAtTime(48, t, .03); }
    else { const up = k === 'shakeUp', g = gain(ac, 0, cut); env(g, t, up ? [[0, 0], [.035, .12], [.09, 0]] : [[0, 0], [.012, .2], [.045, .07], [.11, 0]]); noise(ac, t, end, filt(ac, 'highpass', 3800, .6, filt(ac, 'lowpass', 8200, .6, g))); }
  }
  return ac.startRendering();
}
let ir = null; const hallLite = (ac, out, wet) => { const mix = gain(ac, 1, out), v = ac.createConvolver(); if (ir?.ac !== ac) { const n = RATE * 1.5 | 0, b = ac.createBuffer(1, n, RATE), d = b.getChannelData(0); let lp = 0; for (let i = 0; i < n; i++) { lp += .3 * (Math.random() * 2 - 1 - lp); d[i] = i < 600 ? 0 : lp * Math.exp(-5 * i / n) * (1 - i / n); } ir = { ac, b }; } v.buffer = ir.b; mix.connect(v); v.connect(gain(ac, wet, out)); return mix; };

// ---- playing -------------------------------------------------------------------------------------------------------------
const MIX = { ep: .46, vib: .62, bass: .52, shake: .5, shakeUp: .5, rim: .3, kick: .55 };
export function player(ac, out, buf, rnd = Math.random) {
  const pan = (p, wob) => { if (!ac.createStereoPanner) return out; const n = ac.createStereoPanner(); n.pan.value = p; n.connect(out); if (wob) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = .9; g.gain.value = wob; o.connect(g).connect(n.pan); o.start(); } return n; };
  const bus = {}; { const ep = pan(-.12, .22), vib = pan(.3), mid = pan(0), sh = pan(-.35), rim = pan(.22); Object.assign(bus, { ep, vib, bass: mid, kick: mid, shake: sh, shakeUp: sh, rim }); }
  const mem = {}, on = new Set(); let n = 0, next = 0;
  function note([k, beat, m, len, v], t0) {
    const keys = KEYS[k], from = keys ? keys.reduce((a, b) => Math.abs(b - m) < Math.abs(a - m) ? b : a) : 0, rate = keys ? 2 ** ((m - from) / 12) : 1, t = t0 + beat * BEAT + rnd() * .009, whole = LONG[k] / rate, s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = buf; s.playbackRate.value = rate; g.gain.value = v * MIX[k]; s.connect(g).connect(bus[k]); const hold = keys ? len * BEAT + (k === 'vib' ? .5 : 0) : 9, rel = k === 'bass' ? .05 : k === 'ep' ? .13 : .3; let dur = whole; if (hold + rel * 7 < whole) { g.gain.setValueAtTime(v * MIX[k], t + hold); g.gain.setTargetAtTime(0, t + hold, rel); dur = hold + rel * 7; }
    s.start(t, MAP[k + from], dur * rate); on.add(s); s.onended = () => { on.delete(s); g.disconnect(); };
  }
  return {
    /** Write the coming bars; call it a few times a second. Two bars ahead: a loading screen may hold up the page for seconds. */
    fill(now, ahead = 2 * BAR) { if (next < now) next = now + .12; while (next < now + ahead) { for (const e of bar(n, mem, rnd)) note(e, next); n++; next += BAR; } },
    /** After a fade: drop what is still to come. It goes on with the next bar later. */
    stop() { for (const s of on) try { s.stop(); } catch {} on.clear(); next = 0; }, get playing() { return on.size; },
  };
}
