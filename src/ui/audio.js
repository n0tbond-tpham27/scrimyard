// All sound is synthesised here; no recordings, and the match cues are our own (not the official ones).
import { prefs } from './store.js';
let ac, master, noise, motor, fly, roller;
const live = () => ac && ac.state === 'running';
export function unlock() {
  if (ac) { ac.resume?.().catch?.(() => {}); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); const comp = ac.createDynamicsCompressor(); master.connect(comp).connect(ac.destination);
    const len = ac.sampleRate, buf = ac.createBuffer(1, len, len), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; noise = buf;
    motor = voice(['sawtooth', 'square'], 900); fly = voice(['triangle', 'sawtooth'], 2600); roller = hiss();
    applyVolume(); ac.resume?.().catch?.(() => {});
  } catch { ac = null; }
}
export function applyVolume() { if (master) master.gain.setTargetAtTime(prefs.audio.mute ? 0 : prefs.audio.volume, ac.currentTime, .03); }
function voice(types, cut) {
  const g = ac.createGain(), f = ac.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = cut;
  const o = types.map((t, i) => { const x = ac.createOscillator(), v = ac.createGain(); x.type = t; v.gain.value = i ? .35 : .65; x.connect(v).connect(f); x.start(); return x; });
  f.connect(g).connect(master); return { g, f, o };
}
function hiss() { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = .8; g.gain.value = 0; s.connect(f).connect(g).connect(master); s.start(); return { g, f }; }
/** Continuous sounds: speeds 0..1-ish from telemetry. */
export function drone({ drive = 0, load = 0, rpm = 0, intake = 0 }) {
  if (!live()) return; const t = ac.currentTime, k = .05;
  const f0 = 70 + 420 * drive; motor.o[0].frequency.setTargetAtTime(f0, t, k); motor.o[1].frequency.setTargetAtTime(f0 * 2.02, t, k);
  motor.f.frequency.setTargetAtTime(500 + 1400 * drive, t, k); motor.g.gain.setTargetAtTime(drive < .02 ? 0 : .035 + .05 * drive + .05 * load, t, k);
  const f1 = 40 + rpm / 60 * 5; fly.o[0].frequency.setTargetAtTime(f1, t, k); fly.o[1].frequency.setTargetAtTime(f1 * 1.5, t, k); fly.g.gain.setTargetAtTime(rpm < 150 ? 0 : .02 + .05 * Math.min(1, rpm / 4500), t, k);
  roller.g.gain.setTargetAtTime(intake ? .05 : 0, t, .04);
}
export function hush() { if (ac) for (const v of [motor, fly, roller]) v?.g.gain.setTargetAtTime(0, ac.currentTime, .05); }
function tone(freq, dur, { type = 'triangle', vol = .25, at = 0, to = freq } = {}) {
  if (!live()) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + .02);
}
function thud(freq, dur, vol, q = 1.2, at = 0) {
  if (!live()) return; const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(f).connect(g).connect(master); s.start(t, Math.random() * .5); s.stop(t + dur);
}
let lastHit = 0;
export const sfx = {
  shot: () => { thud(1500, .12, .5, .7); tone(420, .13, { to: 130, vol: .2 }); },
  intake: () => { thud(500, .09, .35); tone(180, .08, { to: 260, vol: .12 }); },
  hit: v => { const n = performance.now(); if (n - lastHit < 25) return; lastHit = n; const k = Math.min(1, v / 5); thud(900 + 900 * k, .07, .06 + .3 * k, 2.5); tone(300 + 160 * k, .06, { to: 180, vol: .1 * k }); },
  bump: v => { const k = Math.min(1, v / 2.5); thud(160, .2, .25 + .5 * k, .8); tone(90, .16, { to: 45, vol: .3 * k }); },
  tip: mine => { thud(240, .35, .8, .9); tone(110, .4, { to: 52, vol: .45 }); thud(420, .28, .6, .8, .16); if (mine) [523, 659, 784, 1047].forEach((f, i) => tone(f, .32, { at: .3 + i * .075, vol: .17 })); },
  start: () => [392, 392, 587].forEach((f, i) => tone(f, i === 2 ? .75 : .16, { at: i * .17, type: 'square', vol: .13 })),
  autoEnd: () => [440, 330].forEach((f, i) => tone(f, .28, { at: i * .22, type: 'square', vol: .13 })),
  teleop: () => [523, 659, 880].forEach((f, i) => tone(f, .3, { at: i * .11, type: 'square', vol: .12 })),
  flowers: () => [784, 988, 1175, 988].forEach((f, i) => tone(f, .28, { at: i * .1, vol: .17 })),
  last20: () => [660, 660, 660].forEach((f, i) => tone(f, .13, { at: i * .19, type: 'square', vol: .13 })),
  end: () => { [330, 262, 196].forEach((f, i) => tone(f, i === 2 ? 1.1 : .3, { at: i * .27, type: 'sawtooth', vol: .14 })); },
  tick: () => tone(880, .09, { type: 'square', vol: .1 }),
  foul: () => { tone(233, .22, { type: 'square', vol: .15 }); tone(196, .32, { type: 'square', vol: .15, at: .2 }); },
  nectar: () => tone(700, .2, { to: 1100, vol: .14 }), click: () => thud(2200, .03, .12, 3),
};
