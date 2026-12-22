// G304: every robot, all four turns, all stations: touching the perimeter, never inside it, on its own side, clear of blocked areas.
import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs';
import { lineUp, legalSpots, blocked, box } from '../src/ui/startSpots.js'; import { footprint, wallGap } from '../src/game/geom.js';
const j = p => JSON.parse(fs.readFileSync(new URL('../assets/' + p, import.meta.url))), F = j('field/field.json'), ids = j('robots/index.json').filter(i => fs.existsSync(new URL(`../assets/robots/${i}.json`, import.meta.url)));
for (const id of ids) test(id, () => {
  const spec = j(`robots/${id}.json`);
  for (const a of ['red', 'blue']) for (let turn = 0; turn < 4; turn++) {
    const spots = legalSpots(F, a, spec, turn); assert.ok(spots.length > 20, `${a} turn ${turn}: ${spots.length} spots`);
    for (const p of spots) { const gap = wallGap({ spec, pos: p, yaw: p.yaw }, F.perimeter.inner), b = box(p, spec); assert.ok(gap > 0 && gap < .002, `gap ${gap}`); assert.ok(a === 'red' ? b.maxX <= 0 : b.minX >= 0); assert.ok(!blocked(F, a).some(o => b.minX < o.maxX && b.maxX > o.minX && b.minZ < o.maxZ && b.maxZ > o.minZ)); }
    for (const slot of [1, 2]) { const [p, q] = lineUp(F, [{ spec, alliance: a, slot, turn }, { spec, alliance: a, slot: 3 - slot }]); for (const s of [p, q]) assert.ok(Math.abs(wallGap({ spec, pos: s, yaw: s.yaw }, F.perimeter.inner)) < .002); const A = box(p, spec), B = box(q, spec); assert.ok(!(A.minX < B.maxX && A.maxX > B.minX && A.minZ < B.maxZ && A.maxZ > B.minZ), 'partners overlap'); }
  }
});
