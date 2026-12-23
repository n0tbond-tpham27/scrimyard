// What does it bring to have the flywheel at speed on arrival? An AI driver plays alone; only its use of the flywheel changes: 'late' = it spins up when it stands at its place,
// as somebody who only knows Shoot; 'auto' = late, plus the automatic of ui/spin.js; 'bot' = as AI drivers always do.
//   node --import ./test/loader.mjs test/spin-study.mjs [matches] [robots] [levels]
// 23 December 2026, 12 matches each, Hard, seeds 500 to 511, alone on the FIELD (mean, standard error):
//              total late      auto        bot          s from arriving to the first ball: late, auto   mean current late, auto
//   lambdabot  165.0 +- 6.1    174.1 +- 3.6   176.3 +- 3.3    1.24  0.94    10.5  10.7 A
//   vespa      169.2 +- 2.9    178.3 +- 4.2   173.7 +- 3.9    1.60  1.00     8.7   9.1 A
//   wxyz-ri3d  164.0 +- 5.1    173.1 +- 6.4   152.8 +- 10.7   1.08  0.89     8.3   8.2 A
// So about 9 points a match, give or take 4, against somebody who never spins up on the way, and nothing against somebody who did it by hand.
import { makeMatch } from './game-run.mjs';
import { SpinUp } from '../src/ui/spin.js';
import { DT } from '../src/shared/constants.js';
const [N = 6, ids = 'lambdabot,vespa,wxyz-ri3d', levels = 'regional'] = process.argv.slice(2), mean = l => l.reduce((a, b) => a + b, 0) / l.length;
for (const id of ids.split(',')) for (const level of levels.split(',')) {
  const R = {};
  for (const how of ['late', 'auto', 'bot']) for (let k = 0; k < +N; k++) {
    const sim = await makeMatch({ specs: [id, 'lambdabot', 'lambdabot', 'lambdabot'], red: [level, level], seed: 500 + k, controllers: ['bot', 'idle', 'idle', 'idle'] }), m = sim.match, r = sim.robots[0], d = m.drivers[0], up = new SpinUp(r.spec), old = d.update.bind(d);
    let low = 13, amps = 0, n = 0, wait = [], aimed = 0, last = 4, on = 0, shot = false;
    d.update = dt => {
      old(dt); const c = r.cmd, p = d.p, P = r.pos; n++; amps += r.telemetry.current; low = Math.min(low, r.telemetry.battery);
      if (how !== 'bot') {
        const o = sim.field.hives.red.opening?.().center, near = p.spot && Math.hypot(P.x - p.spot.x, P.z - p.spot.z) < .3 && p.speedNow < .3, at = c.shoot || near; if (!at) c.spin = false;
        if (how === 'auto') { const inRange = r.telemetry.aim.inRange || o && (P.z - o.z) * p.hive.upSide > .25 && Math.hypot(P.x - o.x, P.z - o.z) < 2; if (up.step(dt, { held: p.held, cap: p.cap, inRange }) && (p.turret || !c.autoAim)) c.spin = true; }
      }
      on += c.spin || c.shoot ? 1 : 0; const H = p.held; if (d.mode === 'shoot' && H && p.spot && Math.hypot(P.x - p.spot.x, P.z - p.spot.z) < .3) aimed += dt; if (H < last && aimed && !shot) { wait.push(aimed); shot = true; } if (!H || d.mode !== 'shoot') { aimed = 0; shot = false; } last = H;
    };
    m.start(); while (m.phase !== 'post') { sim.step(); sim.drainEvents(); }
    const s = m.score.red; (R[how] ||= []).push({ tele: s.tele.tip + s.tele.cell, total: s.total, tips: s.tips, low, amps: amps / n, on: on / n, wait: wait.length ? mean(wait) : 0 }); sim.dispose();
  }
  for (const how in R) console.log(id.padEnd(12), level.padEnd(9), how.padEnd(5), ['total', 'tele', 'tips', 'wait', 'on', 'amps', 'low'].map(k => { const l = R[how].map(x => x[k]), a = mean(l), sd = Math.sqrt(mean(l.map(v => (v - a) ** 2)) / Math.max(1, l.length - 1)); return `${k} ${a.toFixed(2)}±${sd.toFixed(2)}`; }).join('  '));
}
