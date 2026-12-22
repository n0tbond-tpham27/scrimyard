// Skill check for every robot in assets/robots/index.json, alone on the FIELD: preloads into the CELL, emptying a FLOWER, picking up from the floor.
// node --import ./test/loader.mjs test/game-skills.mjs [id ...]
import fs from 'node:fs';
import { makeMatch } from './game-run.mjs';
import { canExtract } from '../src/game/pilot.js';
const root = new URL('../assets/robots/', import.meta.url), ids = process.argv.slice(2).length ? process.argv.slice(2) : JSON.parse(fs.readFileSync(new URL('index.json', root))).map(x => x.id || x);
let bad = 0;
for (const id of ids) {
  if (!fs.existsSync(new URL(id + '.json', root))) { console.log(id, 'no spec yet'); continue; }
  const sim = await makeMatch({ specs: [id, 'ph', 'ph', 'ph'], mode: 'practice', controllers: ['bot', 'idle', 'idle', 'idle'], red: ['worlds', 'worlds'], seed: 3 });
  const r = sim.robots[0], d = sim.match.drivers[0], p = d.p, n = { shot: 0, intake: 0 }, out = [];
  const run = (fn, max) => { let done = false; d.run = () => { if (!done) done = fn(); }; const t0 = sim.time; while (!done && sim.time - t0 < max) { sim.step(); for (const e of sim.drainEvents()) if (e.robot === 0 && e.type in n) n[e.type]++; } return +(sim.time - t0).toFixed(1); };
  const tShoot = run(() => p.shootAll() || !p.held, 14), inCell = sim.field.hives.red.contents().length - 3, tips = sim.field.hives.red.tips; out.push(`shoot ${n.shot} in ${tShoot}s (cell +${tips ? 'TIP' : inCell}, spots ${p.spots.ok.length}/65)`);
  if (n.shot < 3) { bad++; out.push('<< SHOOT ' + r.telemetry.aim.solution?.reason + ` at ${r.pos.x.toFixed(2)},${r.pos.z.toFixed(2)}`); }
  if (canExtract(r.spec)) {
    const f = sim.field.flowers[3], n0 = f.column().length; let min = 9; const t = run(() => { const more = p.extract(f), q = p.flowerPose(f); min = Math.min(min, Math.hypot(r.pos.x - q.x, r.pos.z - q.z)); return !more; }, 16), left = f.column().length;
    out.push(`flower ${n0 - left}/${n0} out, holds ${r.held.length}, ${t}s, closest ${(min * 1000).toFixed(0)} mm`); if (n0 - left < 2) { bad++; out.push('<< FLOWER'); }
  }
  for (const b of [...r.held]) sim.balls.remove(b); r.path.clear(); r.syncHeld(); const open = [[-0.3, 1.0], [0, 1.15], [0.3, 0.95]].map(([x, z]) => sim.balls.spawn('pollen', { x, y: 0.04, z }));
  p.target = null; const h0 = n.intake; let b = null; const t = run(() => { if (p.held >= p.cap) return true; b = p.target || p.pick(new Set(), q => open.includes(q)); if (!b) return true; p.goal = 'c'; p.collect(b); return false; }, 14); out.push(`floor pickups ${n.intake - h0} in ${t}s`);
  if (n.intake - h0 < 1 && p.held < p.cap) { bad++; out.push('<< PICKUP'); }
  console.log(id.padEnd(17), out.join(' | ')); sim.dispose();
}
console.log(bad ? `${bad} problems` : 'all fine'); process.exitCode = bad ? 1 : 0;
