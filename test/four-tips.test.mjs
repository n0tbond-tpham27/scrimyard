// The AUTO routine "4 TIPS (alone)" (src/game/fourtips.js): three TIPS nearly always, a fourth now and then, no fouls; with a partner or from far away it is "Max tips". node --import ./test/loader.mjs --test test/four-tips.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { fileURLToPath } from 'node:url';
import { envOf } from './same/env.mjs'; import { lineUp } from '../src/ui/startSpots.js'; import { PLANS } from '../src/game/fourplans.js'; import { AUTOS } from '../src/game/autos.js';
const env = await envOf(fileURLToPath(new URL('..', import.meta.url)));
/** Red's place, turned for Blue; bump: start this much beside it (m), as a drive team would */
async function run({ robot, alliance = 'red', seed, auto = '4-tips', place = PLANS[robot].start, mate = false, bump = 0, until = 38 }) {
  const M = alliance === 'red' ? 1 : -1, list = [{ spec: env.spec(robot), alliance, slot: place.slot, want: { x: M * place.x, z: M * place.z }, turn: place.turn, controller: 'player' }]; if (mate) list.push({ spec: env.spec('vespa'), alliance, slot: 3 - place.slot, controller: 'bot', bot: { level: 'regional' } });
  const at = lineUp(env.fieldData, list); list.forEach((r, i) => { r.start = at[i]; }); list[0].start.x += bump;
  const sim = await env.createSim({ RAPIER: env.RAPIER, fieldData: env.fieldData, robots: list, mode: 'match', seed, options: { playerAuto: auto } }), m = sim.match, says = new Set(), me = []; m.start(); let bad = 0;
  for (let i = 0; m.phase !== 'teleop' && sim.time < until; i++) { sim.step(); if (m.autos[0]) says.add(m.autos[0].goal); if (i % 24 === 0) me.push(sim.robots[0].pos.x, sim.robots[0].pos.z); for (const e of sim.drainEvents()) if ((e.type === 'foul' || e.type === 'warning') && e.alliance === alliance) bad++; }
  const s = m.score[alliance], r = { tips: s.tipsAuto, points: s.auto.leave + s.auto.park + s.auto.tip, bad, says, me: me.join() }; sim.dispose(); return r;
}
test('it is in the list, and every robot of the game has a plan', () => { assert.ok(AUTOS.find(a => a.id === '4-tips' && a.name && a.desc)); for (const id of ['lambdabot', 'vespa', 'wxyz-ri3d']) assert.equal(PLANS[id].stages.length, 4); });
for (const [robot, three, four] of [['lambdabot', 10, 2], ['vespa', 4, 0], ['wxyz-ri3d', 3, 0]]) test(`${robot}: TIPS from both sides`, { timeout: 600000 }, async () => {
  const L = []; for (let k = 0; k < (robot === 'lambdabot' ? 10 : 5); k++) L.push(await run({ robot, alliance: k % 2 ? 'blue' : 'red', seed: 300 + k, bump: 0.01 * (k % 3 - 1) })); const T = L.map(r => r.tips);
  assert.ok(T.filter(t => t >= 3).length >= three, `TIPS ${T}`); assert.ok(T.filter(t => t >= 4).length >= four, `TIPS ${T}`); assert.equal(L.reduce((s, r) => s + r.bad, 0), 0, 'fouls and warnings');
});
test('with a partner, and from the other end of the FIELD, it drives as "Max tips" does', { timeout: 200000 }, async () => {
  for (const o of [{ mate: true }, { place: { x: -0.3, z: -1.8, slot: 1, turn: 0 } }]) { const a = await run({ robot: 'lambdabot', seed: 7, until: 12, ...o }), b = await run({ robot: 'lambdabot', seed: 7, until: 12, auto: 'max-tips', ...o }); assert.equal(a.me, b.me); }
});
