// The rules of docs/COSMETICS.md that can be measured. Runs in the browser (sheet.mjs) and in Node (tests).
import { make, roomBox, ROOM } from '../../src/cosmetics/kit.js';
// red #D3222A and blue #1F4FD1 as the ALLIANCES wear them, by hue: coral and brick are still RED at 3 m, orange and pink are not
export function teamLike(r, g, b) {
  const [R, G, B] = [r, g, b].map(v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055), hi = Math.max(R, G, B), d = hi - Math.min(R, G, B); if (hi < .45 || d / hi < .6) return false;
  const h = 60 * (hi === R ? ((G - B) / d + 6) % 6 : hi === G ? (B - R) / d + 2 : (R - G) / d + 4); return h >= 346 || h <= 13 || h >= 212 && h <= 238;
}
export function faults(item, all = []) {
  const out = [], say = t => out.push(t); if (!/^[a-z][a-z0-9-]{2,23}$/.test(item.id)) say('id'); if (all.filter(x => x.id === item.id).length > 1) say('id twice'); if (!ROOM[item.slot]) return { faults: ['slot ' + item.slot] }; if (!item.name || item.name.length > 18) say('name'); if (!item.vi || item.vi.length > 22) say('vi');
  let m; try { m = make(item); } catch (e) { return { faults: ['build: ' + e.message] }; }
  const big = m.box.clone(); for (const t of [.35, .71, 1.4, 2.1, 3.3, 4.7]) { m.update(t); m.root.updateMatrixWorld(true); big.union(m.box.clone().setFromObject(m.root, true)); } m.update(0); m.root.updateMatrixWorld(true);
  const room = roomBox(item.slot), cm = v => (v * 100).toFixed(1); for (const a of ['x', 'y', 'z']) { if (!(big.min[a] >= room.min[a] - .0012)) say(`${a} from ${cm(big.min[a])}, room from ${cm(room.min[a])} cm`); if (!(big.max[a] <= room.max[a] + .0012)) say(`${a} to ${cm(big.max[a])}, room to ${cm(room.max[a])} cm`); }
  const gap = big.min.y; if (Math.abs(gap) > .003) say(`does not touch: ${cm(gap)} cm`);
  const s = room.getSize(room.min.clone()), b = big.getSize(room.min.clone()); if (Math.max(b.x / s.x, b.y / s.y, b.z / s.z) < .72) say('small: fill the room in one direction at least');
  if (m.triangles > 2500) say(m.triangles + ' triangles'); if (m.meshes > 4) say(m.meshes + ' meshes');
  let area = 0, team = 0, bad = 0; m.root.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position.array, c = o.geometry.attributes.color.array; for (let i = 0; i < p.length; i += 9) { const ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2], vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2], q = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; if (!(q >= 0)) { bad++; continue; } area += q; const [r, g, bl] = [c[i], c[i + 1], c[i + 2]]; if (teamLike(r, g, bl)) team += q; } });
  if (bad) say('broken triangles'); if (team > area * .2) say(`${Math.round(team / area * 100)} % ALLIANCE red or blue`);
  const r = { faults: out, triangles: m.triangles, meshes: m.meshes, size: [cm(b.x), cm(b.y), cm(b.z)] }; m.dispose(); return r;
}
