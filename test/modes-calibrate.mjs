// Collects calibration matches for the fast match model by playing real bot matches headless.
//   node --import ./test/loader.mjs test/modes-calibrate.mjs run <from> <to>   appends one JSON line per match to test/modes-cal.jsonl
//   node --import ./test/loader.mjs test/modes-calibrate.mjs fit [first] [holdout]   uses matches from number `first` on; with `holdout`, matches from there on only test the fit
//                                          fits the model and writes src/modes/calibration.js
import fs from 'node:fs';
const FILE = new URL('./modes-cal.jsonl', import.meta.url), OUT = new URL('../src/modes/calibration.js', import.meta.url);
const [cmd, a, b] = process.argv.slice(2), LEVELS = ['rookie', 'regional', 'worlds'];
if (cmd === 'run') {
  const { makeMatch } = await import('./game-run.mjs'), { compactScore } = await import('../src/modes/summary.js');
  const ids = JSON.parse(fs.readFileSync(new URL('../assets/robots/index.json', import.meta.url))).filter(id => fs.existsSync(new URL(`../assets/robots/${id}.json`, import.meta.url)));
  for (let k = +a; k < +b; k++) {
    // balanced plan: every robot and level comes round equally often, partners and opponents change
    const specs = [0, 1, 2, 3].map(i => ids[(k * 4 + i * (1 + k % 3) + (k / 5 | 0)) % ids.length]), lv = [0, 1, 2, 3].map(i => LEVELS[(k + i * (1 + (k / 3 | 0) % 2) + (i > 1 ? k / 2 | 0 : 0)) % 3]);
    const t0 = Date.now(), sim = await makeMatch({ specs, red: lv.slice(0, 2), blue: lv.slice(2), seed: 1000 + k }), m = sim.match;
    const st = sim.robots.map(() => ({ shots: 0, auto: 0, tele: 0 })), seen = new Map(); let n = 0; m.start();
    while (m.phase !== 'post') {
      sim.step(); if (++n % 12) continue;
      for (const e of sim.drainEvents()) if (e.type === 'shot') st[e.robot].shots++;
      for (const c of ['red', 'blue']) for (const ball of sim.field.hives[c].contents()) {
        const i = ball.launchedBy; if (i == null || seen.get(ball.id) === ball.launchTime || sim.robots[i].alliance !== c) continue;
        seen.set(ball.id, ball.launchTime); st[i][m.phase === 'auto' || m.phase === 'transition' ? 'auto' : 'tele'] += ball.m;
      }
    }
    const foulBy = c => m.log.filter(l => l.type === 'foul' && l.alliance === c).map(l => l.level);
    fs.appendFileSync(FILE, JSON.stringify({ k, specs, lv, robots: st.map(s => ({ shots: s.shots, auto: +s.auto.toFixed(4), tele: +s.tele.toFixed(4) })), red: compactScore(m.score.red), blue: compactScore(m.score.blue), fouls: { red: foulBy('red'), blue: foulBy('blue') }, s: Math.round((Date.now() - t0) / 1000) }) + '\n');
    console.log(k, specs.join(' '), lv.join(' '), m.score.red.total, m.score.blue.total, Math.round((Date.now() - t0) / 1000) + ' s'); sim.dispose();
  }
}
if (cmd === 'fit') {
  const all = fs.readFileSync(FILE, 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(m => m.k >= +(a || 0)), M = all.filter(m => m.k < +(b || 1e9)), T = b ? all.filter(m => m.k >= +b) : M, mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1), sd = a => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, a.length - 1)); }, r3 = v => +v.toFixed(3), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const obs = M.flatMap(m => m.robots.map((r, i) => ({ id: m.specs[i], lv: m.lv[i], tele: r.tele, auto: r.auto }))), A = M.flatMap(m => ['red', 'blue'].map((c, k) => ({ lv: m.lv.slice(k * 2, k * 2 + 2), s: m[c], tele: m.robots[k * 2].tele + m.robots[k * 2 + 1].tele, auto: m.robots[k * 2].auto + m.robots[k * 2 + 1].auto, foul: m.fouls[c] })));
  // tele output = robot factor x level output, robot factors pulled towards 1 (as if each had two more average matches)
  const L = Object.fromEntries(LEVELS.map(l => [l, mean(obs.filter(o => o.lv === l).map(o => o.tele))])), Q = Object.fromEntries([...new Set(obs.map(o => o.id))].map(id => [id, 1]));
  for (let k = 0; k < 40; k++) { for (const id in Q) { const o = obs.filter(x => x.id === id); Q[id] = (o.reduce((s, x) => s + x.tele * L[x.lv], 0) + 2 * mean(Object.values(L)) ** 2) / (o.reduce((s, x) => s + L[x.lv] ** 2, 0) + 2 * mean(Object.values(L)) ** 2); } for (const l of LEVELS) { const o = obs.filter(x => x.lv === l); L[l] = o.reduce((s, x) => s + x.tele * Q[x.id], 0) / o.reduce((s, x) => s + Q[x.id] ** 2, 0); } }
  const line = (x, y) => { const mx = mean(x), my = mean(y), b = x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / x.reduce((s, v) => s + (v - mx) ** 2, 0), a = my - b * mx; return { base: r3(a), perKg: r3(b), sd: r3(sd(y.map((v, i) => v - a - b * x[i]))) }; };
  const tip = line(A.map(a => a.tele + a.auto), A.map(a => a.s.tips)), tipAuto = line(A.map(a => a.auto), A.map(a => a.s.tipsAuto));
  // share of robots per level that got the points: an ALLIANCE only tells the sum, so solve least squares over its two levels
  const share = (key, pts) => { const n = 3, X = [...Array(n)].map((_, i) => { const r = Array(n + 1).fill(0); r[i] = 1; r[n] = mean(A.map(a => a.s[key] / pts)) / 2; return r; }); for (const a of A) { const c = LEVELS.map(l => a.lv.filter(x => x === l).length); for (let i = 0; i < n; i++) { X[i][n] += c[i] * a.s[key] / pts; for (let j = 0; j < n; j++) X[i][j] += c[i] * c[j]; } } for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) if (k !== i) { const f = X[k][i] / X[i][i]; for (let j = i; j <= n; j++) X[k][j] -= f * X[i][j]; } return X.map((r, i) => r3(clamp(r[n] / r[i], .02, .98))); };
  const leave = share('leave', 3), autoPark = share('autoPark', 5), park = share('park', 5), nMajor = mean(A.map(a => a.foul.filter(x => x === 'MAJOR').length)) / 2, nMinor = mean(A.map(a => a.foul.filter(x => x === 'MINOR').length)) / 2;
  const level = Object.fromEntries(LEVELS.map((l, i) => [l, { tele: r3(L[l]), auto: r3(mean(obs.filter(o => o.lv === l).map(o => o.auto))), leave: leave[i], autoPark: autoPark[i], park: park[i], major: r3(nMajor), minor: r3(nMinor) }]));
  const CAL = { matches: M.length, robot: Object.fromEntries(Object.entries(Q).map(([k, v]) => [k, r3(v)])), level, noise: { tele: r3(sd(obs.map(o => o.tele / (L[o.lv] * Q[o.id])))), auto: r3(clamp(sd(obs.map(o => o.auto / level[o.lv].auto)), 0, .8)) }, tip, tipAuto, cell: { mean: r3(mean(A.map(a => a.s.cell / 2))), sd: r3(sd(A.map(a => a.s.cell / 2))) }, garden: { mean: r3(mean(A.map(a => a.s.garden))), sd: r3(sd(A.map(a => a.s.garden))) } };
  fs.writeFileSync(OUT, `// Written by test/modes-calibrate.mjs from ${M.length} full bot matches in the real simulation. Mass in kg launched into the own CELL.\nexport const CAL = ${JSON.stringify(CAL, null, 1).replace(/\n\s{3,}/g, ' ').replace(/\n  }/g, ' }')};\n`);
  // same line-ups through the fast model
  const { fastMatch } = await import('../src/modes/model.js?fit'), { rngFrom } = await import('../src/modes/rng.js'), rng = rngFrom({ rs: 5 }), team = (m, k) => [0, 1].map(i => ({ robot: m.specs[k + i], level: m.lv[k + i] })), real = [], fast = []; let hit = 0;
  for (const m of T) { const sim = { red: 0, blue: 0 }; for (let i = 0; i < 300; i++) { const f = fastMatch({ red: team(m, 0), blue: team(m, 2) }, rng); for (const c of ['red', 'blue']) { fast.push(f[c].total); sim[c] += f[c].total / 300; } } real.push(m.red.total, m.blue.total); hit += (sim.red > sim.blue) === (m.red.total > m.blue.total); m.sim = sim; }
  const err = T.flatMap(m => ['red', 'blue'].map(c => m[c].total - m.sim[c]));
  console.log(`fitted on ${M.length}, tested on ${T.length}\nreal  mean ${mean(real).toFixed(1)} sd ${sd(real).toFixed(1)}\nmodel mean ${mean(fast).toFixed(1)} sd ${sd(fast).toFixed(1)}\nper ALLIANCE error sd ${sd(err).toFixed(1)}, favourite won ${hit} of ${T.length}`); console.log(CAL);
}
