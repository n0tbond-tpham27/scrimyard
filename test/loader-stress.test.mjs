// node --import ./test/loader.mjs --test test/loader-stress.test.mjs   Whatever the driver does at a FLOWER, the match loader does not lift, throw or trap a robot. A small piece of test/loader-stress.mjs, which plays thousands.
import test from 'node:test'; import assert from 'node:assert/strict'; import { trial, ROBOTS, KINDS } from './loader-stress.mjs';
const N = +process.env.RUNS || 5;
for (const kind of KINDS) test(`${kind}: on its wheels, and free afterwards`, async () => { for (const id of ROBOTS) for (let i = 0; i < N; i++) { const x = await trial(id, kind, 5000 + i), s = JSON.stringify(x); assert.ok(x.tilt < 8.5 && x.hop < .025, s); assert.ok(!x.stuck && !x.hung, s); } });
// cases of the report: stick held, button held or let go after 0.3 s. Up to 68 degrees before
test('stick held at the FLOWER, button let go half way: the flap stays down until the robot backs out', async () => { for (const id of ROBOTS) for (const seed of [3, 10, 16]) { const x = await trial(id, 'steady', seed); assert.ok(x.tilt < 6, JSON.stringify(x)); } });
