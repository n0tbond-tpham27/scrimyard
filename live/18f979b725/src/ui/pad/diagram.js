// The controller drawing: real button names, what each one does, and what is pressed right now. Drawn here, a generic pad of our own.
import { h } from '../dom.js';
import { prefs } from '../store.js';
import { glyph, padStyle } from './glyph.js';
import { view } from '../view.js';

/** what an action is called on the drawing */
const SHORT = { shoot: 'Shoot', intakeHold: 'Intake', reverse: 'Reverse intake', slow: 'Slow', intake: 'Intake on / off', flower: 'FLOWER (hold)', aim: 'Auto-aim', nectar: 'Ask for NECTAR', hoodUp: 'Hood up', hoodDown: 'Hood down', turretL: 'Turret left', turretR: 'Turret right', camera: 'Camera', pause: 'Pause', centric: 'Field centric', spin: 'Pre-spin', skip: 'Skip', hud: 'Hide display', path: 'Shot preview', reset: 'Reset', rpmUp: 'Faster wheel', rpmDown: 'Slower wheel', map: 'Minimap', telemetry: 'Telemetry', up: 'Forward', down: 'Back', left: 'Left', right: 'Right', turnL: 'Turn left', turnR: 'Turn right' };
const BODY = 'M286 92C262 82 228 84 206 100C170 126 138 246 138 312C138 356 172 372 202 350C232 328 246 298 286 296H474C514 298 528 328 558 350C588 372 622 356 622 312C622 246 590 126 554 100C532 84 498 82 474 92C444 100 316 100 286 92Z';
const FACE = [[528, 192], [560, 160], [496, 160], [528, 128]], CROSS = [[0, -1], [0, 1], [-1, 0], [1, 0]];
/** sym: both sticks at the bottom, as on PlayStation and Logitech pads; else the left stick sits at the top, as on Xbox and Switch pads */
const places = sym => ({ L: sym ? [308, 236] : [232, 160], R: [452, 236], D: sym ? [232, 160] : [308, 236], back: sym ? [292, 126] : [342, 152], start: sym ? [468, 126] : [418, 152], home: sym ? [380, 246] : [380, 118] });
const isSym = p => { const [b] = padStyle({ pads: { cur: p } }); return b === 'ps' || /logitech|dual ?action|rumblepad|\bf[357]10\b/i.test(p?.name || ''); };

/** -> { el, draw(): show the pad as it is now }. labels: also write what the buttons do. */
export function padDiagram(input, { labels = true } = {}) {
  const el = h('div', { class: 'paddia', role: 'img' }); let key = '', on = [], sticks = [], trig = [], small = null;
  const does = i => { const l = Object.keys(SHORT).filter(a => input.gp[a] === 'b' + i); return l.map(a => SHORT[a]).join(', '); }, axis = (a, right) => { const b = input.gp[a]; return !!b && b[0] === 'a' && ((+b.slice(1) > 1) !== prefs.pad.swap) === right; };
  const build = () => {
    const p = input.pads.cur, sym = isSym(p), at = places(sym), t = [], wide = labels && !small, name = i => { const g = glyph(i, input); return { txt: g.textContent, svg: g.querySelector('svg')?.innerHTML || '' }; };
    const mark = (i, x, y, s = 1) => { const n = name(i); return n.svg ? `<g transform="translate(${x - 12 * s} ${y - 12 * s}) scale(${s})">${n.svg}</g>` : `<text x="${x}" y="${y + 6 * s}" font-size="${18 * s}">${n.txt.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`; };
    for (const [i, d] of [[6, 'M212 50V36C212 12 230 2 252 2C274 2 288 12 288 30V50Z'], [7, 'M472 50V30C472 12 486 2 508 2C530 2 548 12 548 36V50Z']]) t.push(`<clipPath id="pt${i}"><path d="${d}"/></clipPath><path class="b" d="${d}"/><rect class="fill" data-t="${i}" x="200" y="50" width="360" height="0" clip-path="url(#pt${i})"/><path class="line" d="${d}"/><g class="lab" data-i="${i}">${mark(i, i === 6 ? 250 : 510, 28)}</g>`);
    for (const [i, d] of [[4, 'M184 112C190 74 218 57 252 57H296V100Z'], [5, 'M576 112C570 74 542 57 508 57H464V100Z']]) t.push(`<path class="b line" data-i="${i}" d="${d}"/><g class="lab" data-i="${i}">${mark(i, i === 4 ? 254 : 506, 73, .85)}</g>`);
    t.push(`<path class="body" d="${BODY}"/><path class="grip" d="M160 262C148 300 146 340 170 348C196 354 214 318 236 300"/><path class="grip" d="M600 262C612 300 614 340 590 348C564 354 546 318 524 300"/>`);
    if (sym) t.push('<rect class="deco" x="320" y="112" width="120" height="66" rx="10"/>');
    for (const i of [0, 1, 2, 3]) t.push(`<circle class="b line" data-i="${i}" cx="${FACE[i][0]}" cy="${FACE[i][1]}" r="19"/><g class="lab" data-i="${i}">${mark(i, ...FACE[i], 1.05)}</g>`);
    const [dx, dy] = at.D; t.push(`<path class="well" d="M${dx - 13} ${dy - 40}h26v27h27v26h-27v27h-26v-27h-27v-26h27z"/>`); CROSS.forEach(([a, b], k) => t.push(`<path class="b" data-i="${12 + k}" d="M${dx} ${dy}l${a ? a * 12 : -11} ${b ? b * 12 : -11}${a ? `h${a * 26}v22h${-a * 26}` : `v${b * 26}h22v${-b * 26}`}z" transform="${a ? `translate(0 ${0})` : ''}"/>`));
    for (const [i, q] of [[8, at.back], [9, at.start], [16, at.home]]) t.push(`<rect class="b line" data-i="${i}" x="${q[0] - (i === 16 ? 11 : 15)}" y="${q[1] - (i === 16 ? 11 : 8)}" width="${i === 16 ? 22 : 30}" height="${i === 16 ? 22 : 16}" rx="${i === 16 ? 11 : 8}"/>`);
    for (const [i, q, s] of [[10, at.L, 'L'], [11, at.R, 'R']]) t.push(`<circle class="well" cx="${q[0]}" cy="${q[1]}" r="38"/><g data-s="${s}"><circle class="b line cap" data-i="${i}" cx="${q[0]}" cy="${q[1]}" r="26"/><circle class="ringin" cx="${q[0]}" cy="${q[1]}" r="17"/></g>`);
    if (wide) {
      const cut = l => l.length > 25 ? l.slice(0, 23) + '...' : l, text = (l, x, y, a) => `<text class="say" style="text-anchor:${a}" x="${x}" y="${y}">${cut(l)}</text>`, dot = f => `<circle class="tip" cx="${f[0]}" cy="${f[1]}" r="3.5"/>`;
      const say = (l, x, y, side, from, via) => t.push(`<path class="lead" d="M${side < 0 ? x + 8 : x - 8} ${y}${via ? `L${via.join(' ')}` : ''}L${from[0]} ${from[1]}"/>${dot(from)}${text(l, x, y + 6, side < 0 ? 'end' : 'start')}`), top = (l, x, from) => l && t.push(`<path class="lead" d="M${x} 58L${from[0]} ${from[1]}"/>${dot(from)}${text(l, x, 48, 'middle')}`);
      const stick = r => [axis('axY', r) || axis('axX', r) ? 'Drive' : '', axis('axTurn', r) ? 'Turn' : ''].filter(Boolean).join(' and '), press = i => does(i) && `Press: ${does(i)}`, pads = [12, 13, 14, 15].map(does), dpad = input.gp.hoodUp === 'b12' && input.gp.hoodDown === 'b13' && input.gp.turretL === 'b14' && input.gp.turretR === 'b15' ? 'Hood and turret' : [...new Set(pads.filter(Boolean))].slice(0, 2).join(', ') + (new Set(pads.filter(Boolean)).size > 2 ? ' ...' : '');
      const lo = (sym ? [[dpad, [dx - 38, dy]], [stick(false), [at.L[0] - 26, at.L[1] + 26]], [press(10), [at.L[0] - 6, at.L[1] + 38]]] : [[stick(false), [at.L[0] - 36, at.L[1] - 4]], [press(10), [at.L[0] - 28, at.L[1] + 26]], [dpad, [dx - 30, dy + 13]]]);
      [[does(6), [214, 26]], [does(4), [190, 88]], ...lo].filter(l => l[0]).forEach(([l, f], k) => say(l, 126, 26 + k * 62, -1, f));
      [[does(7), [546, 26]], [does(5), [570, 88]], [does(3), [545, 120]], [does(1), [579, 160]], [does(0), [546, 199]], [does(2), [498, 179], [510, 217]], [stick(true), [at.R[0] + 36, at.R[1] + 10]], [press(11), [at.R[0] + 26, at.R[1] + 27]]].filter(l => l[0]).forEach(([l, f, via], k) => say(l, 634, 26 + k * 46, 1, f, via));
      top(does(8), 334, [at.back[0], at.back[1] - 8]); top(does(9), 426, [at.start[0], at.start[1] - 8]);
    }
    el.innerHTML = `<svg viewBox="${wide ? '-60 -8 880 384' : '128 -8 504 378'}" aria-hidden="true">${t.join('')}</svg>`; on = [...el.querySelectorAll('[data-i]')]; sticks = [...el.querySelectorAll('[data-s]')]; trig = [...el.querySelectorAll('[data-t]')];
    el.setAttribute('aria-label', 'Controller. ' + [6, 7, 4, 5, 0, 1, 2, 3, 8, 9, 10, 11, 12, 13, 14, 15].map(i => does(i) && `${glyph(i, input).getAttribute('aria-label')}: ${does(i)}`).filter(Boolean).join('. '));
  };
  const draw = () => {
    const p = input.pads.cur, w = el.clientWidth; small = w > 0 && w < 620 || view.H < 520; el.classList.toggle('small', view.H < 520); const k = [p?.id, p?.brand, small, prefs.pad.names, prefs.flipAB, prefs.flipXY, prefs.pad.swap, JSON.stringify(input.gp)].join('|'); if (k !== key) { key = k; build(); }
    for (const e of on) { const v = !!p?.now[e.dataset.i]; if (e._v !== v) { e._v = v; e.classList.toggle('on', v); } }
    trig.forEach(e => { const v = p ? Math.min(1, Math.max(0, p.val[e.dataset.t])) : 0; e.setAttribute('height', (48 * v).toFixed(1)); e.setAttribute('y', (50 - 48 * v).toFixed(1)); e.classList.toggle('on', !!p?.now[e.dataset.t]); });
    sticks.forEach((e, j) => e.setAttribute('transform', `translate(${((p?.ax[2 * j] || 0) * 13).toFixed(1)} ${((p?.ax[2 * j + 1] || 0) * 13).toFixed(1)})`));
  };
  return { el, draw };
}
