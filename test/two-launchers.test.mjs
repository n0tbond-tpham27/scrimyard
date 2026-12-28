// A robot that launches POLLEN and NECTAR from two launchers fed by one tray (path.nectar.shooter with lift). node --import ./test/loader.mjs --test test/two-launchers.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { rig } from './measure.mjs';
const spec = () => JSON.parse(fs.readFileSync(new URL('../assets/robots/hailstorm.json', import.meta.url)));
async function load(mix) { const w = await rig(spec(), { x: -1, z: 1.2, yaw: Math.PI / 2 }), r = w.r, f = [Math.cos(r.yaw), -Math.sin(r.yaw)]; [...mix].forEach((c, i) => { const d = .42 + i * .11; w.sim.balls.spawn(c === 'N' ? 'nectarRed' : 'pollen', { x: r.pos.x + f[0] * d + (i % 2 ? .05 : -.05), y: .05, z: r.pos.z + f[1] * d }, null, { fresh: true }); }); w.go(2.6, { intake: 1, fwd: .35 }); return w; }
test('it takes four in any combination and launches them all, POLLEN first', async () => {
  for (const mix of ['NNNN', 'PNPN', 'NPPP', 'PPPP']) { const w = await load(mix), r = w.r, kinds = []; assert.equal(r.held.length, 4, mix); w.put(-.32, 1.35, Math.PI / 2); w.sim.drainEvents(); w.go(9, { spin: true, autoAim: true, shoot: true }, () => { for (const e of w.sim.drainEvents()) if (e.type === 'shot') kinds.push(e.kind === 'pollen' ? 'P' : 'N'); return kinds.length >= 4; });
    assert.equal(kinds.join(''), [...mix].sort().reverse().join(''), mix); assert.equal(r.held.length, 0, mix); w.sim.dispose(); }
});
test('the FLOWER button leaves NECTAR on board, the reversed intake brings it back out', async () => { const w = await load('NN'); assert.equal(w.r.held.length, 2); w.go(1, { flower: true }); assert.equal(w.r.held.length, 2); w.go(1.5, { intake: -1 }); assert.equal(w.r.held.length, 0); w.sim.dispose(); });
