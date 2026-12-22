// Proof that a change left the physics alone: runs whole bot matches and hashes the state of every robot, ball, HIVE and the score each step.
// node --import ./test/loader.mjs test/same-physics.mjs [seeds] > before.txt, change the code, run again, diff the two files. PRACTICE=1 adds a practice run.
import { mk, loadSpecs, stateHash } from './fuzz-lib.mjs';
const S = loadSpecs(false), ids = ['lambdabot', 'vespa', 'wxyz-ri3d'], others = Object.keys(S).filter(i => !i.includes('/') && !ids.includes(i)), n = +(process.argv[2] || 3), SL = [['red', 1], ['red', 2], ['blue', 1], ['blue', 2]];
for (let seed = 1; seed <= n; seed++) {
  const four = seed === 1 ? ['lambdabot', 'vespa', 'wxyz-ri3d', 'vespa'] : SL.map((_, i) => (seed % 2 ? ids : others)[(seed * 3 + i) % (seed % 2 ? ids : others).length]).map((x, i) => S[x] ? x : ids[i % 3]);
  const sim = await mk(four.map((id, i) => ({ spec: S[id], alliance: SL[i][0], slot: SL[i][1], controller: 'bot', bot: { level: ['worlds', 'regional', 'rookie', 'worlds'][(i + seed) % 4], style: i === 3 ? 'defense' : 'offense' } })), { mode: 'match', seed });
  let roll = 2166136261 | 0; const t0 = performance.now(); sim.match.start(); const marks = [];
  while (sim.match.phase !== 'post' && sim.time < 175) { sim.step(); sim.drainEvents(); if (sim.steps % 6 === 0) roll = Math.imul(roll ^ parseInt(stateHash(sim), 16), 16777619); if (sim.steps % 4800 === 0) marks.push((roll >>> 0).toString(16)); }
  console.log(seed, four.join('+'), sim.steps, stateHash(sim), (roll >>> 0).toString(16), sim.match.score.red.total + ':' + sim.match.score.blue.total, marks.join(' ')); console.error(`seed ${seed}: ${((performance.now() - t0) / sim.steps).toFixed(3)} ms a step`); sim.dispose();
}
