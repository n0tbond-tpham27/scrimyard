// "Max tips" empties the FLOWERS: every robot, six starting places, alone and with partners of every level. The 30 s of AUTO only. More runs and tables: test/autos/study.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
import { envOf } from './same/env.mjs'; import { playAuto, ROBOTS, PLACES } from './autos/core.js'; import { good, jobsFor, table } from './autos/study.mjs';
const ALL = [], LEFT = []; const env = await envOf(fileURLToPath(new URL('..', import.meta.url))), mine = r => r.visits.filter(v => v.r === 0);
for (const [who, want] of [['alone', 2.2], ['rookie', 1.8], ['regional', 2.2], ['worlds', 2.7]]) test(`FLOWERS and TIPS, partner and opponents: ${who}`, { timeout: 900000 }, async () => {
  const L = []; for (const j of jobsFor({ seeds: who === 'alone' ? [20, 21] : [20], withs: [who] })) L.push(await playAuto(j, env)); const V = L.flatMap(mine), bad = V.filter(v => !good(v) && v.why !== 'robot' && v.why !== 'end of AUTO');
  assert.ok(V.length >= (who === 'worlds' ? 0.8 : 1.7) * L.length, `${V.length} tries in ${L.length} matches`); ALL.push([V.length, bad]); assert.ok(bad.length <= 0.05 * V.length, `${bad.length} of ${V.length} tries did not bring what fits: ${JSON.stringify(bad)}`);
  for (const r of L) { const at = `${r.robot} from ${r.place}, ${r.alliance}, seed ${r.seed}`; if (r.left > 2 && !r.says.some(t => /robot at the|partner/.test(t))) LEFT.push(at); assert.equal(r.foul, 0, 'foul: ' + at); assert.equal(r.both, 0, 'both robots after the same FLOWER: ' + at); for (const t of r.says) assert.ok(t.length < 56, t); }
  const t = table(L); assert.ok(+t.tips >= want, `${t.tips} TIPS a match`);
});
test('98 of 100 tries bring everything that fits, and no FLOWER stays full', () => { assert.ok(LEFT.length <= 2, 'POLLEN left on the own side in more than 2 of 90 matches: ' + LEFT.join('; ')); const n = ALL.reduce((s, x) => s + x[0], 0), bad = ALL.flatMap(x => x[1]); assert.ok(n > 150 && bad.length <= 0.02 * n, `${bad.length} of ${n}: ${JSON.stringify(bad)}`); });
test('pushed off the line in the middle of it: lines up again and gets the POLLEN', { timeout: 200000 }, async () => {
  for (const robot of ROBOTS) for (const off of [-0.09, 0.09]) { let hit = 0, id = null; const r = await playAuto({ robot, place: 'audience', alliance: 'red', seed: 5 }, env, sim => {
    const m = sim.robots[0], f = sim.field.flowers.find(f => f.id === m.pilot?.flowerId); if (hit || !f || m.flowerArm < 1 || m.held.length > 1) return; const n = f.normal, d = (m.pos.x - f.pos.x) * n.x + (m.pos.z - f.pos.z) * n.z; if (d > 0.36) return; hit = sim.time; id = f.id;
    const p = m.body.translation(); m.body.setTranslation({ x: p.x + n.x * 0.1 - n.z * off, y: p.y, z: p.z + n.z * 0.1 + n.x * off }, true); m.body.setLinvel({ x: 0, y: 0, z: 0 }, true); });
    const v = mine(r).find(v => v.f === id); assert.ok(hit && good(v) && v.t1 - hit < 5, `${robot} ${off}: ${JSON.stringify(mine(r))}`); }
});
