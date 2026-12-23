// Work on the speed of the simulation must not change a match. 15 matches and practice runs (all robots, all levels, people with random sticks, resets, fouls, flipped and wedged robots, NECTAR, FLOWERS, volleys)
// are played and compared with what the simulation did before it was made quicker: every body, ball, motor, AI driver, referee count, score, random draw and event, every 8 steps.
// node --import ./test/loader.mjs --test test/same.test.mjs      ONLY=0,8 plays some. A difference: test/same/two.mjs finds the step and the part. A change that is meant to change matches: test/same/write.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url'; import { SCENES } from './same/play.mjs'; import { roll, SPAN } from './same/roll.mjs'; import { envOf } from './same/env.mjs';
const want = JSON.parse(fs.readFileSync(new URL('./same/reference.json', import.meta.url))), only = process.env.ONLY?.split(',').map(Number), env = await envOf(fileURLToPath(new URL('..', import.meta.url))); env.exact();
SCENES.forEach((s, i) => test(`${i} ${s.name}`, { skip: only && !only.includes(i) }, async () => {
  const w = want[i], g = await roll(s, env), at = w.marks.findIndex((m, k) => m !== g.marks[k]); assert.equal(g.name, w.name); assert.ok(at < 0, `the match is another one from somewhere between ${at * SPAN / 240} and ${(at + 1) * SPAN / 240} s on`); assert.deepEqual(g, w);
}));
