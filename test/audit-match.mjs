// Independent score check: plays a whole bot match and recomputes the result from raw positions and the event log (not from src/game/scoring.js).
// node --import ./test/loader.mjs test/audit-match.mjs [seed] [specs] [arm: red gets a FLOWER arm]
import { makeMatch } from './game-run.mjs';
const seed = +(process.argv[2] || 3), specs = (process.argv[3] || 'vespa,wxyz-ri3d,lambdabot,robits').split(',');
const sim = await makeMatch({ patch: process.argv[4] === 'arm' ? s => { s.flower = { ...(s.flower || {}), score: { height: 0.6, cycleS: 1.5 } }; return s; } : null, specs, seed, red: ['worlds', 'regional'], blue: ['regional', 'worlds'], styles: ['offense', 'offense', 'offense', 'defense'] }), m = sim.match, F = sim.field.data, t0 = Date.now();
const mine = { red: { tipA: 0, tipT: 0, f: 0 }, blue: { tipA: 0, tipT: 0, f: 0 } }, calls = []; let autoRead = null, teleRead = null, nect = { red: 0, blue: 0 };
// robot outline = all collider corners and edges sampled; zone test by points (independent of geom.js)
const inside = (r, z) => { const c = Math.cos(r.yaw), s = Math.sin(r.yaw); for (const k of r.spec.colliders) for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) { const x = k.c[0] + k.h[0] * i / 10, y = k.c[2] + k.h[2] * j / 10, X = r.pos.x + x * c + y * s, Z = r.pos.z - x * s + y * c; if (X > z.minX && X < z.maxX && Z > z.minZ && Z < z.maxZ) return true; } return false; };
const wall = r => { const c = Math.cos(r.yaw), s = Math.sin(r.yaw); let g = 9; for (const k of r.spec.colliders) for (const i of [-1, 1]) for (const j of [-1, 1]) { const x = k.c[0] + k.h[0] * i, y = k.c[2] + k.h[2] * j; g = Math.min(g, F.perimeter.inner - Math.max(Math.abs(r.pos.x + x * c + y * s), Math.abs(r.pos.z - x * s + y * c))); } return g; };
const read = () => { const o = {}; for (const a of ['red', 'blue']) { const R = sim.robots.filter(r => r.alliance === a); o[a] = { park: 5 * R.filter(r => inside(r, F.zones.loading[a])).length, leave: 3 * R.filter(r => wall(r) > 0.004 && Math.hypot(r.pos.x - r.startPose.x, r.pos.z - r.startPose.z) > 0.03).length }; } return o; };
m.start(); let last = 'auto', steps = 0;
while (m.phase !== 'post' && steps++ < 240 * 180) {
  const before = m.phase; sim.step();
  for (const e of sim.drainEvents()) {
    if (e.type === 'hiveTip') mine[e.alliance][before === 'auto' || before === 'transition' ? 'tipA' : 'tipT']++;
    if (e.type === 'foul') { mine[e.alliance === 'red' ? 'blue' : 'red'].f += { MINOR: 5, MAJOR: 20 }[e.level]; }
    if (['foul', 'warning', 'card'].includes(e.type)) calls.push(`${m.elapsed.toFixed(1)} ${e.type} ${e.rule} ${e.alliance}${e.robot ?? ''} ${e.text}`);
    if (e.type === 'humanNectar') nect[e.alliance]++;
  }
  if (before === 'auto' && m.phase !== 'auto') autoRead = read(); if (before === 'teleop' && m.phase !== 'teleop') teleRead = read();
}
let bad = 0; const B = sim.balls.list, cmp = (n, a, b) => { if (a !== b) { bad++; console.log(`DIFF ${n}: sim ${a}, audit ${b}`); } };
for (const a of ['red', 'blue']) {
  const s = m.score[a], h = sim.field.hives[a], g = F.zones.garden[a], f = mine[a];
  const garden = B.filter(b => b.state !== 'out' && b.state !== 'staged' && Math.hypot(b.pos.x - Math.min(Math.max(b.pos.x, g.minX), g.maxX), b.pos.z - Math.min(Math.max(b.pos.z, g.minZ), g.maxZ)) < b.r).length;
  const cell = B.filter(b => b.state === 'free' && b.pos.y > 1.05 && (b.pos.z > 0 ? 1 : -1) === h.upSide && Math.abs(b.pos.x - h.pivot.x) < 0.27 && Math.abs(b.pos.z) < 0.7).length;
  let own = 0, bot = 0; for (const q of F.flowers) { const L = B.filter(b => b.state === 'free' && Math.hypot(b.pos.x - q.pos[0], b.pos.z - q.pos[2]) < 0.055 && b.pos.y + b.r > 0.108 && b.pos.y - b.r < 0.544).sort((x, y) => x.pos.y - y.pos.y), N = L.filter(b => b.kind !== 'pollen'); if (!N.length) continue; const k = a === 'red' ? 'nectarRed' : 'nectarBlue'; if (N[0].kind === k) bot += 5; if (N.at(-1).kind === k) own += 2 * L.length; }
  cmp(a + ' leave', s.auto.leave, autoRead[a].leave); cmp(a + ' auto park', s.auto.park, autoRead[a].park); cmp(a + ' tele park', s.tele.park, teleRead[a].park);
  cmp(a + ' auto tip', s.auto.tip, 20 * f.tipA); cmp(a + ' tele tip', s.tele.tip, 20 * f.tipT); cmp(a + ' cell', s.tele.cell, 2 * cell); cmp(a + ' garden', s.tele.garden, garden); cmp(a + ' flower', s.tele.flower + s.tele.flowerBottom, own + bot); cmp(a + ' fouls', s.foulsFor, f.f);
  const tot = autoRead[a].leave + autoRead[a].park + teleRead[a].park + 20 * (f.tipA + f.tipT) + 2 * cell + garden + own + bot + f.f; cmp(a + ' total', s.total, tot);
  const lp = autoRead[a].leave + autoRead[a].park + teleRead[a].park; cmp(a + ' swarm', !!s.rp.swarm, lp >= 16); cmp(a + ' p1', !!s.rp.p1, f.tipA + f.tipT >= 4); cmp(a + ' p2', !!s.rp.p2, f.tipA + f.tipT >= 7);
  console.log(a, s.total, 'tips', s.tips, 'human NECTAR', nect[a], JSON.stringify(s.auto), JSON.stringify(s.tele), 'fouls for', s.foulsFor, 'RP', s.rp.total);
}
if (B.filter(b => b.kind === 'pollen').length !== 40 || B.filter(b => b.kind === 'nectarRed').length !== 8 || B.filter(b => b.kind === 'nectarBlue').length !== 8) { bad++; console.log('DIFF element count'); }
console.log(calls.join('\n')); console.log(bad ? `${bad} differences` : 'no differences', `seed ${seed}, ${((Date.now() - t0) / 1000).toFixed(0)} s real, ${sim.time.toFixed(0)} s simulated`); process.exitCode = bad ? 1 : 0;
