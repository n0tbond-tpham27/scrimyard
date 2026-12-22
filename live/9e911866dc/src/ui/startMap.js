// Top-down field map for match setup: drag your robot along the legal stretches of wall.
import { pt, rect as pos } from './view.js';
import { h } from './dom.js';
import { extents } from '../game/geom.js';
import { legalSpots, nearest, lineUp, box } from './startSpots.js';
const S = 100, NS = 'http://www.w3.org/2000/svg', el = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p?.append(e); return e; };
const rect = (b, cls, p, extra) => el('rect', { x: b.minX * S, y: b.minZ * S, width: (b.maxX - b.minX) * S, height: (b.maxZ - b.minZ) * S, class: cls, ...extra }, p);

/** others: [{spec, alliance, slot}] drawn as quiet outlines. onmove({x,z}) reports the chosen spot. */
export function startMap(F, { spec, alliance, slot, start, turn, others }, onmove) {
  const svg = el('svg', { viewBox: '-190 -190 380 380', role: 'group', 'aria-label': 'Field seen from above, audience at the bottom', class: 'fmap' });
  rect({ minX: -1.84, maxX: 1.84, minZ: -1.84, maxZ: 1.84 }, 'wall', svg); rect({ minX: -1.79, maxX: 1.79, minZ: -1.79, maxZ: 1.79 }, 'tile', svg);
  let d = ''; for (let i = -2; i <= 2; i++) d += `M${i * 59.8}-179V179M-179 ${i * 59.8}H179`; el('path', { d, class: 'seam' }, svg);
  const spots = legalSpots(F, alliance, spec, turn), legal = el('g', { class: 'legal ' + alliance }, svg); for (const p of spots) rect(box(p, spec), '', legal);
  for (const a of ['red', 'blue']) { rect(F.zones.loading[a], a + ' zone', svg); rect(F.zones.garden[a], a, svg); const x = a === 'red' ? -.33 : .33; for (const q of [1, -1]) rect({ minX: x - .25, maxX: x + .25, minZ: q > 0 ? .24 : -.54, maxZ: q > 0 ? .54 : -.24 }, a + (q === F.hive.start[a] ? '' : ' down'), svg); }
  for (const f of F.flowers) el('polygon', { points: [...Array(6)].map((_, i) => `${f.pos[0] * S + 9 * Math.cos(i * Math.PI / 3)},${f.pos[2] * S + 9 * Math.sin(i * Math.PI / 3)}`).join(' '), class: 'fl' }, svg);
  const team = [{ spec, alliance, slot, want: start, turn }, ...others], poses = lineUp(F, team);
  const bot = (e, p, me) => { const g = el('g', { class: `bot ${e.alliance}${me ? ' me' : ''}` }, svg), E = extents(e.spec), r = el('g', {}, g); el('rect', { x: E.x0 * S, y: E.z0 * S, width: (E.x1 - E.x0) * S, height: (E.z1 - E.z0) * S }, r); el('path', { d: `M${E.x1 * S + 9} 0l-8-7v14z` }, r); el('text', { y: 7 }, g).textContent = (e.alliance === 'red' ? 'R' : 'B') + e.slot; const put = q => { g.setAttribute('transform', `translate(${q.x * S} ${q.z * S})`); r.setAttribute('transform', `rotate(${-q.yaw * 57.2958})`); }; put(p); return { g, put }; };
  team.slice(1).forEach((e, i) => bot(e, poses[i + 1], false)); const me = bot(team[0], poses[0], true); let cur = poses[0], pid = null;
  Object.entries({ tabindex: 0, role: 'slider', 'aria-label': 'Your start position. Use the arrow keys to move along the wall.', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 50 }).forEach(([k, v]) => me.g.setAttribute(k, v));
  const go = (x, z) => { const p = nearest(spots, x, z); if (!p) return; cur = p; me.put(p); me.g.setAttribute('aria-valuetext', `${Math.round(Math.abs(p.x) * 100)} cm from the centre line`); }, at = e => { const p = pt(e), r = pos(svg), k = 380 / Math.min(r.width, r.height); return { x: (p.x - r.x - r.width / 2) * k, y: (p.y - r.y - r.height / 2) * k }; }; // own sums: browsers disagree about getScreenCTM on a turned page
  svg.addEventListener('pointerdown', e => { pid = e.pointerId; try { svg.setPointerCapture(pid); } catch {} const p = at(e); go(p.x / S, p.y / S); e.preventDefault(); });
  svg.addEventListener('pointermove', e => { if (e.pointerId !== pid) return; const p = at(e); go(p.x / S, p.y / S); });
  for (const t of ['pointerup', 'pointercancel']) svg.addEventListener(t, e => { if (e.pointerId === pid) { pid = null; onmove({ x: cur.x, z: cur.z }); } });
  me.g.addEventListener('keydown', e => { const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!k) return; e.preventDefault(); const next = spots.filter(p => (p.x - cur.x) * k[0] + (p.z - cur.z) * k[1] > .005), p = nearest(next, cur.x + k[0] * .1, cur.z + k[1] * .1); if (p) { go(p.x, p.z); onmove({ x: p.x, z: p.z }); } });
  return h('div', { class: 'mapwrap' }, svg);
}
