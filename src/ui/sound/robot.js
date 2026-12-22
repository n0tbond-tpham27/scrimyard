// What your robot sounds like: drive motors, rollers and tiles, flywheel, intake. All of it follows the simulation's own numbers (wheel speed, current, flywheel RPM).
// The nodes are made once and never stop; only their settings change, so there is nothing to click and nothing to clean up.
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, rise = (x, a, b) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
/** Move a setting smoothly. Skips changes nobody hears, which also keeps the audio thread's lists short. */
function to(p, v, t, k) { if (!(v - v === 0) || Math.abs(v - (p._v ?? NaN)) <= Math.abs(v) * .001 + 1e-5) return; p._v = v; p.setTargetAtTime(v, t, k); }
const wave = (ac, parts) => { const n = Math.max(...Object.keys(parts)) + 1, a = new Float32Array(n), b = new Float32Array(n); for (const k in parts) { a[k] = parts[k] * Math.cos(k * 2.4); b[k] = parts[k] * Math.sin(k * 2.4); } return ac.createPeriodicWave(a, b); };

/** How a drive sounds follows from its gearing. A gearbox whines at the tooth rate of its planet stages; a bare motor on a belt or open gears growls and hisses. Tooth counts are estimates. */
export function voiceOf(spec) {
  const d = spec.drive || {}, model = d.motors?.[0]?.model || '', inside = +(/^gobilda-([\d.]+)/.exec(model)?.[1] || 1), bare = model === 'gobilda-1', ratio = inside * (d.gear || 1), k = {};
  if (bare) { const n = Math.round(clamp(27 - ratio, 12, 20)); Object.assign(k, { 1: .55, 2: .6, 3: .34, 4: .2, 6: .24, 7: .1, [n - 1]: .1, [n]: .3, [n + 1]: .13, [2 * n]: .12 }); }
  else { const s = Math.sqrt(ratio), n = Math.round(14 * (s - 1) / s), m = Math.max(2, Math.round(n / s)); Object.assign(k, { 1: .3, 2: .22, [n - 1]: .13, [n + 1]: .16, [2 * n]: .24, [3 * n]: .07 }); k[m] = .5; k[2 * m] = .24; k[n] = .62; if (model === 'am-neverest') { k[n - 1] = .3; k[n + 1] = .34; k[5] = .3; } }
  return { bare, ratio, partials: k, wheels: Math.min(4, d.motors?.length || 4), mecanum: d.type !== 'tank', chain: spec.shooter?.type === 'catapult' ? 0 : spec.shooter?.gear || 1 };
}

export function robotSound(ac, out, noise) {
  const bus = ac.createGain(); bus.connect(out);
  const gain = (v, dst) => { const g = ac.createGain(); g.gain.value = v; if (dst) g.connect(dst); return g; }, filt = (type, f, q, dst) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(dst); return b; };
  const hiss = (dst, rate = 1) => { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; s.connect(dst); s.start(0, rate * .13 % 1); return s; }, osc = (dst, detune = 0) => { const o = ac.createOscillator(); o.frequency.value = 0; o.detune.value = detune; o.connect(dst); o.start(); return o; };
  // drive: one voice per motor, slightly apart, with an uneven run so it is never a pure tone
  const dG = gain(0, bus), dF = filt('lowpass', 600, .5, dG), sway = gain(600), slowNoise = filt('lowpass', 9, .5, sway); hiss(slowNoise); const M = [-7, 5, 11, -3].map(c => { const g = gain(.3, dF), o = osc(g, c); sway.connect(o.detune); return { o, g }; });
  // mecanum rollers: noise in bursts, one burst per roller that lands; front and rear pair a little apart
  const rG = gain(0, bus), rF = filt('bandpass', 1300, 1.1, filt('lowpass', 2600, .6, rG)), chop = [0, 1].map(() => { const g = gain(.35, rF), depth = gain(.6, g.gain), o = osc(depth); hiss(g, .9); return o; });
  const tG = gain(0, bus), tF = filt('lowpass', 150, .8, tG); hiss(tF, .5); // tiles
  // flywheel
  const fG = gain(0, bus), fF = filt('lowpass', 700, .6, fG), F = [0, 7].map(c => osc(gain(.5, fF), c)), aG = gain(0, bus), aF = filt('bandpass', 600, .7, aG); hiss(aF, 1.1);
  // intake
  const iG = gain(0, bus), iF = filt('bandpass', 760, .8, iG), iO = osc(filt('lowpass', 1300, .5, gain(.5, iG))); hiss(iF, .8); iO.setPeriodicWave(wave(ac, { 1: .4, 2: .3, 3: .4, 5: .2, 9: .35, 18: .1 }));
  chop.forEach(o => o.setPeriodicWave(wave(ac, { 1: .7, 2: .4, 3: .25, 4: .12 }))); F.forEach(o => o.setPeriodicWave(wave(ac, { 1: .42, 2: .28, 3: .14, 6: .5, 7: .1, 12: .3, 13: .06, 18: .12, 24: .05 })));
  let spec = null, V = null, last = 0, calmF = 0, calmI = 0, armed = false;
  /** Follow robot r at time t. Returns true at the moment its flywheel comes up to speed. */
  function set(r, t) {
    if (r.spec !== spec) { spec = r.spec; V = voiceOf(spec); const w = wave(ac, V.partials); M.forEach((m, i) => { m.o.setPeriodicWave(w); to(m.g.gain, i < V.wheels ? 1.2 / V.wheels : 0, t, .02); }); armed = false; }
    const T = r.telemetry || {}, W = T.wheels || [], dt = clamp(t - last, 0, .1); last = t; let sum = 0, hit = false;
    for (let i = 0; i < V.wheels; i++) { const n = Math.abs(W[i]?.omega || 0) / 6.2832 * V.ratio; sum += n; } const rev = sum / V.wheels, amps = Math.max(0, r.drive?.amps ?? (T.current || 0) - 3), load = rise(amps, 4, 34) * (r.enabled === false ? 0 : 1), x = clamp(rev / 95, 0, 1.15);
    for (let i = 0; i < V.wheels; i++) to(M[i].o.frequency, Math.max(Math.abs(W[i]?.omega || 0) / 6.2832 * V.ratio, 14 * load), t, .022); // a stalled motor still hums
    const on = Math.max(rise(rev, 1.5, 14), .8 * rise(load, .15, .6)), h = V.bare ? 1.2 : 1;
    to(dG.gain, on * (.04 + .06 * x + .06 * load) * h, t, on > .5 ? .025 : .05); to(dF.frequency, 420 + (V.bare ? 2100 : 1700) * x + 900 * load, t, .04);
    // sideways speed: that is when mecanum rollers really turn
    const c = Math.cos(r.yaw || 0), s = Math.sin(r.yaw || 0), v = r.vel, ahead = Math.abs(v.x * c - v.z * s), side = Math.abs(v.x * s + v.z * c), turn = Math.abs(r.angvel?.y || 0) * .2, roll = W.length ? Math.abs(W[0].omega || 0) / 6.2832 : 0, go = rise(Math.max(roll / 3, side), .12, 1);
    if (V.mecanum) { to(rG.gain, go * (.03 + .035 * clamp(roll / 9, 0, 1) + .07 * clamp(side + turn, 0, 1.6)), t, .04); to(rF.frequency, 900 + 700 * clamp(roll / 9, 0, 1), t, .06); to(chop[0].frequency, roll * 10, t, .03); to(chop[1].frequency, roll * 10.35, t, .03); } else { to(rG.gain, .1 * rise(turn, .15, .9), t, .05); to(rF.frequency, 700, t, .1); }
    to(tG.gain, rise(Math.max(ahead, side), .1, 1.8) * .32, t, .06);
    // flywheel: pitch is the measured speed, so a shot is heard as a dip (made a little deeper, a few percent are easy to miss); harder work is louder and brighter, a wheel that only holds its speed fades back
    if (V.chain) {
      const rpm = T.flywheelRPM || 0, want = T.targetRPM || 0, dip = want > 10 ? 1.2 * Math.max(0, want - rpm) * rise(rpm / want, .6, .9) : 0, f = (rpm - dip) * V.chain / 60, y = clamp(f / 95, 0, 1.2), up = rise(rpm, 90, 900), work = want > 10 ? clamp((want - rpm) / (.12 * want), 0, 1) : 0;
      calmF += ((want > 10 && work < .25 ? 1 : 0) - calmF) * Math.min(1, dt / (work > .25 ? .12 : 1.6)); for (const o of F) to(o.frequency, f, t, .014);
      to(fG.gain, up * (.085 + .07 * y) * (want > 10 ? 1 + .7 * work - .42 * calmF : .7), t, .03); to(fF.frequency, 600 + 2200 * y + 1300 * work, t, .04); to(aG.gain, up * y * (.09 + .06 * work - .035 * calmF), t, .05); to(aF.frequency, 350 + 1500 * y, t, .05);
      if (want < 10 || rpm < .8 * want) armed = want > 10; else if (armed && rpm > .98 * want) { armed = false; hit = true; }
    } else { to(fG.gain, 0, t, .05); to(aG.gain, 0, t, .05); }
    const q = r.enabled === false ? 0 : r.cmd?.intake || 0; calmI += ((q ? 1 : 0) - calmI) * Math.min(1, dt / 1.8);
    to(iG.gain, q ? .075 - .035 * calmI : 0, t, q ? .05 : .07); to(iO.frequency, q ? q < 0 ? 62 : 74 : 0, t, q ? .07 : .12); return hit;
  }
  const quiet = t => { for (const g of [dG, rG, tG, fG, aG, iG]) to(g.gain, 0, t, .04); armed = false; };
  return { bus, set, quiet };
}
