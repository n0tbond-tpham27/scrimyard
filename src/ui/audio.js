// The sound of the game. Match cues: sound/cues.js. Your robot: sound/robot.js. Background music: sound/music.js. Everything is synthesised, no recordings, unless the owner adds files (assets/sounds/index.json).
import { prefs } from './store.js';
import { CUES, renderCue, level } from './sound/cues.js';
import { robotSound } from './sound/robot.js';
let ac, master, music, mduck, fx, duck, noise, robot, still = true, off = 0; const bufs = {}, playing = new Set();
const live = () => ac && ac.state === 'running';
export function unlock() {
  if (ac) { if (ac.state !== 'running') ac.resume?.().catch?.(() => {}); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); const comp = limiter(ac); master.connect(comp).connect(ac.destination); fx = ac.createGain(); fx.connect(master); duck = ac.createGain(); duck.connect(master); music = ac.createGain(); music.gain.value = 0; music.connect(comp); mduck = ac.createGain(); mduck.connect(music);
    const len = ac.sampleRate, buf = ac.createBuffer(1, len, len), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; noise = buf;
    robot = robotSound(ac, duck, noise); robot.bus.disconnect(); applyVolume(); ac.resume?.().catch?.(() => {}); prepare().then(() => { ticker = setInterval(tick, 250); });
  } catch { ac = null; }
}
/** Catches peaks when much happens at once; ordinary levels pass unchanged. */
export function limiter(ac) { const c = ac.createDynamicsCompressor(); c.threshold.value = -9; c.knee.value = 8; c.ratio.value = 10; c.attack.value = .002; c.release.value = .16; return c; }
export function applyVolume() { if (master) master.gain.setTargetAtTime(prefs.audio.mute ? 0 : +prefs.audio.volume || 0, ac.currentTime, .03); if (ac) tick(true); }

// ---- match cues --------------------------------------------------------------------------------------------------------
/** Official or own recordings, if the manifest lists any; the rest is synthesised. One after the other, so a phone keeps drawing meanwhile. */
async function prepare() {
  let files = {}; try { files = (await (await fetch('./assets/sounds/index.json')).json()).cues || {}; } catch {}
  for (const name of [...Object.keys(CUES), 'pickup']) {
    const e = typeof files[name] === 'string' ? { file: files[name] } : files[name];
    if (e?.file) try { const r = await fetch('./assets/sounds/' + e.file); if (!r.ok) throw new Error(r.status); const raw = await r.arrayBuffer(), b = await new Promise((ok, no) => { ac.decodeAudioData(raw, ok, no)?.catch?.(no); }); bufs[name] = { b, from: level(b, Math.min(1, .7 * (e.gain || 1))), counts: !!e.counts, file: true }; continue; } catch (x) { console.warn('sound file', e.file, x); }
    if (CUES[name]) try { bufs[name] = { b: await renderCue(name), from: 0 }; } catch (x) { console.warn('sound', name, x); }
  }
}
export const cueState = () => bufs;
function stopCues(k = .04) { const t = ac.currentTime; for (const p of playing) { p.g.gain.setTargetAtTime(0, t, k); p.s.stop(t + k * 6); } playing.clear(); }
/** Play a match cue now (or in `at` seconds). A new cue ends the one before; the robots step back a little while it sounds. */
function cue(name, { at = 0, over = false, plain } = {}) {
  if (!live()) return; const e = bufs[name]; if (!over) stopCues(); if (!e) return plain?.(); const t = ac.currentTime + at, s = ac.createBufferSource(), g = ac.createGain(), p = { s, g }; s.buffer = e.b; s.connect(g).connect(master); s.start(t, e.from); playing.add(p); s.onended = () => { playing.delete(p); g.disconnect(); };
  const sound = Math.max(.3, e.b.duration - e.from - (e.file ? .2 : .9)); for (const [n, v] of [[duck, .42], [fx, .6], [mduck, .2]]) { n.gain.cancelScheduledValues(t); n.gain.setTargetAtTime(v, t, .03); n.gain.setTargetAtTime(1, t + sound, .3); }
}

// ---- background music ---------------------------------------------------------------------------------------------------
const LEVEL = { menu: 1, match: .34, off: 0 }; let ticker = 0, scene = () => 'menu', band = null, loading = false, level0 = -1, silentAt = 0;
/** The app tells where the player is: 'menu', 'match' or 'off' (paused, page hidden). Asked a few times a second, so no screen has to think of the music. */
export function setScene(f) { scene = f; }
export const musicState = () => ({ level: level0, playing: band?.playing || 0, gain: music?.gain.value || 0 });
function tick(quick) {
  if (!ac || !ticker) return; const A = prefs.audio, where = scene(), want = A.mute || !A.music ? 0 : (LEVEL[where] ?? 1) * (A.musicVolume ?? .5) * .64, t = ac.currentTime;
  if (want && !band && !loading) { loading = true; import('./sound/music.js').then(async m => { band = m.player(ac, mduck, await m.band()); }).catch(x => console.warn('music', x)); }
  if (want !== level0) { music.gain.cancelScheduledValues(t); music.gain.setTargetAtTime(want, t, quick === true ? .06 : !want ? .16 : where === 'match' ? .7 : 1.1); level0 = want; silentAt = t; } // always a fade, never a cut
  if (!band || !live()) return; if (want) band.fill(t); else if (band.playing && t > silentAt + 1.4) band.stop();
}

// ---- robot -------------------------------------------------------------------------------------------------------------
/** Once per drawn frame: the sound follows this robot (sim/robot.js: telemetry, speed, current). */
export function drone(r) { if (!live() || broken) return; try { follow(r); } catch (e) { broken = true; console.warn('robot sound', e); try { robot.quiet(ac.currentTime); } catch {} } } // sound never stops the game
let broken = false; function follow(r) { if (still) { still = false; clearTimeout(off); robot.bus.connect(duck); } if (robot.set(r, ac.currentTime)) sfx.ready(); }
/** Several robots at once, one per person (ui/couch/): the first from the left, the second from the right. [] = none any more. */
let crew = []; export function drones(l) {
  if (!live() || broken) return; try { while (crew.length > l.length) { const c = crew.pop(); c.s.quiet(ac.currentTime); setTimeout(() => c.pan.disconnect(), 400); }
    l.forEach((r, i) => { if (!crew[i]) { const s = robotSound(ac, duck, noise), pan = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(); s.bus.disconnect(); s.bus.gain.value = .8; s.bus.connect(pan); pan.connect(duck); crew[i] = { s, pan }; } if (crew[i].pan.pan) crew[i].pan.pan.value = l.length < 2 ? 0 : i % 2 ? .55 : -.55; if (crew[i].s.set(r, ac.currentTime)) sfx.ready(); }); } catch (e) { broken = true; console.warn('robot sound', e); }
}
/** Silence the robot: paused, results, page hidden, match left. `cues`: end a running match cue as well. */
export function hush(cues) { if (!ac) return; for (const c of crew) c.s.quiet(ac.currentTime); if (cues) { stopCues(); for (const n of [duck, fx, mduck]) { n.gain.cancelScheduledValues(ac.currentTime); n.gain.setTargetAtTime(1, ac.currentTime, .1); } } tick(); if (still) return; still = true; robot.quiet(ac.currentTime); clearTimeout(off); off = setTimeout(() => still && robot.bus.disconnect(), 400); /* unplugged, it costs no battery */ }

// ---- short effects -----------------------------------------------------------------------------------------------------
function tone(freq, dur, { type = 'triangle', vol = .25, at = 0, to = freq } = {}) {
  if (!live()) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g).connect(fx); o.start(t); o.stop(t + dur + .02);
}
function thud(freq, dur, vol, q = 1.2, at = 0) {
  if (!live()) return; const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(f).connect(g).connect(fx); s.start(t, Math.random() * .5); s.stop(t + dur);
}
let lastHit = 0;
export const sfx = {
  /** vol: 1 for your own robot, less for the others. A catapult slams into its stop; a flywheel spits the ball out. */
  shot: (vol = 1, arm = false) => { if (arm) { thud(260, .16, .6 * vol, .9); thud(1900, .05, .35 * vol, 1.5, .03); tone(150, .16, { to: 70, vol: .22 * vol }); } else { thud(1500, .12, .5 * vol, .7); tone(420, .13, { to: 130, vol: .2 * vol }); } },
  intake: () => { thud(500, .09, .35); tone(180, .08, { to: 260, vol: .12 }); },
  hit: v => { const n = performance.now(); if (n - lastHit < 25) return; lastHit = n; const k = Math.min(1, v / 5); thud(900 + 900 * k, .07, .06 + .3 * k, 2.5); tone(300 + 160 * k, .06, { to: 180, vol: .1 * k }); },
  bump: v => { const k = Math.min(1, v / 2.5); thud(160, .2, .25 + .5 * k, .8); tone(90, .16, { to: 45, vol: .3 * k }); },
  tip: mine => { thud(240, .35, .8, .9); tone(110, .4, { to: 52, vol: .45 }); thud(420, .28, .6, .8, .16); if (mine) [523, 659, 784, 1047].forEach((f, i) => tone(f, .32, { at: .3 + i * .075, vol: .17 })); },
  // The cues of a real match, Table 9-1 of the manual. `plain`: simple tones in case the buffer is not there yet.
  start: () => cue('start', { plain: () => [349, 466, 583, 699].forEach((f, i) => tone(f, i === 3 ? .8 : .16, { at: i * .15, type: 'square', vol: .13 })) }),
  autoEnd: () => { cue('autoEnd', { plain: () => [0, .5, 1].forEach(at => tone(233, .34, { at, type: 'sawtooth', vol: .16 })) }); const p = bufs.pickup; if (p) cue('pickup', { over: true, at: p.counts ? Math.max(0, 8 - p.b.duration + p.from) : 1.7 }); },
  count: () => { if (!bufs.pickup?.counts) sfx.tick(); },
  teleop: () => cue('teleop', { plain: () => [0, .36, .72].forEach(at => tone(784, .5, { at, vol: .25 })) }),
  flowers: () => cue('flowers', { plain: () => [784, 1175, 988, 1568].forEach((f, i) => tone(f, .28, { at: i * .17, vol: .17 })) }),
  last20: () => cue('last20', { plain: () => [370, 415, 622].forEach(f => tone(f, 1.2, { vol: .12 })) }),
  end: () => cue('end', { plain: () => tone(220, 3, { type: 'sawtooth', vol: .18 }) }),
  abort: () => cue('abort', { plain: () => tone(93, 2.2, { type: 'sawtooth', vol: .3 }) }),
  tick: () => { const e = bufs.count; if (!live()) return; if (!e) return tone(880, .12, { vol: .25 }); const s = ac.createBufferSource(); s.buffer = e.b; s.connect(master); s.start(0, e.from); },
  done: () => { thud(700, .3, .1, 1); [311, 392].forEach(f => tone(f, .5, { type: 'square', vol: .08 })); }, // a drill is over
  ring: () => [784, 988, 784, 988].forEach((f, i) => tone(f, .24, { at: i * .16, vol: .17 })), // an opponent was found
  ready: () => { thud(3200, .018, .12, 4); tone(1480, .05, { type: 'sine', vol: .05 }); }, // flywheel up to speed
  foul: () => { tone(233, .22, { type: 'square', vol: .15 }); tone(196, .32, { type: 'square', vol: .15, at: .2 }); },
  nectar: () => tone(700, .2, { to: 1100, vol: .14 }), click: () => thud(2200, .03, .12, 3),
};
