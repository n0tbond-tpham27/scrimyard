// A thin bar under the scoreboard for spectators: the chance to win, right now. Off unless switched on under Settings, Game. Never shown to somebody who drives.
import { h } from '../dom.js';
import { outlook } from '../../analysis/models.js';
export function bar(play, rec) {
  const r = h('i'), a = h('b'), b = h('b'), el = h('div', { class: 'anlive', role: 'img', 'aria-label': 'Chance to win' }, a, h('span', {}, r), b); play.hud.root.append(el); const { step } = play; let n = 0;
  play.step = dt => { step.call(play, dt); if (++n % 20 || rec.S.length < 2 || rec.over) return; const w = rec.n * 5, v = { S: rec.S, F: rec.F.subarray(0, rec.nf * w), n: rec.n, shots: rec.shots, robots: rec.sim.robots.map(q => ({ a: q.alliance === 'red' ? 0 : 1 })) }, p = outlook(v, rec.S.length - 1).p; r.style.transform = `scaleX(${p.toFixed(3)})`; a.textContent = Math.round(p * 100) + '%'; b.textContent = Math.round(100 - p * 100) + '%'; };
}
