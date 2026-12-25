// Shared pieces of the mode screens: styles, launching a session, robot tiles, score cards, sheets.
import { h, btn, icon, segmented, select } from '../dom.js';
import { getSpec, allSpecs, withVariant } from '../../render/assets.js';
import { prefs, save as savePrefs } from '../store.js';
import { other } from '../../modes/summary.js';
export { h, btn, icon, segmented, prefs, allSpecs, getSpec };

let css; // the stylesheet loads with the first mode screen
export const styles = () => css ||= new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./modes.css', import.meta.url).href; l.onload = l.onerror = ok; document.head.append(l); });
/** Put a full-screen page up. */
export async function show(app, el, dark = false) { await styles(); app.leave(); app.screen = 'mode'; app.input.active = false; app.mount(el, dark); return el; }
export const page = (title, back, body, foot, cls = '') => h('main', { class: 'screen opaque mode ' + cls }, h('header', { class: 'topbar' }, back && btn('Back', back, { ic: 'back', cls: 'flat' }), h('h2', {}, title)), body, foot && h('div', { class: 'foot' }, foot));

export const robotName = id => getSpec(id)?.name || id;
export const mySpec = () => withVariant(getSpec(prefs.robot), prefs.variant[prefs.robot]);
export const LEVEL = { rookie: 'Easy', regional: 'Medium', worlds: 'Hard', idle: 'Idle' }; // the same words as in the match settings
export const LEVELS = ['rookie', 'regional', 'worlds'].map(l => [l, LEVEL[l]]);
export const signed = v => v > 0 ? `+${v}` : v < 0 ? `\u2212${-v}` : '0';
export const colour = a => a === 'red' ? 'Red' : 'Blue';
export const robotPic = id => { const img = h('img', { alt: '', loading: 'lazy', src: `./assets/robots/${id}.jpg`, onerror: () => img.replaceWith(h('span', { class: 'noimg' }, icon('gear', 30))) }); return h('span', { class: 'pic' }, img); };

/** The AUTO routine is the same setting as in match setup. */
export function autoPick(app) { const S = prefs.setup; if (!app.autos?.length) return null; if (!app.autos.some(a => a.id === S.auto)) S.auto = app.autos.find(a => a.id === 'preloads-leave')?.id || app.autos[0].id; return select('Your AUTO routine', app.autos.map(a => [a.id, a.name]), S.auto, v => { S.auto = v; savePrefs(); }); }
/** Start a session described by a mode. See docs/MODES.md for the fields. */
export const launch = (app, cfg) => app.play(cfg);
/** Player first (the session follows robots[0]); entries: {spec, alliance, slot, bot?} */
export const seats = list => list.slice().sort((a, b) => !!a.bot - !!b.bot).map(r => ({ ...r, controller: r.bot ? 'bot' : 'player' }));

/** side: a drawer from the left with `rail` (buttons) down its edge, instead of a box in the middle */
export function sheet(title, body, foot, close, { side = false, rail = null } = {}) {
  const s = h('div', { class: side ? 'sheet drawer' : 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, rail, h('header', {}, h('h2', {}, title), btn('Close', () => done(), { cls: 'flat' })), h('div', { class: 'body scroll' }, body), foot && h('footer', {}, foot)), v = h('div', { class: side ? 'veil drawer' : 'veil' }, s), from = document.activeElement;
  const done = () => { v.remove(); removeEventListener('keydown', key, true); from?.focus?.(); close?.(); };
  const key = e => { if (e.key === 'Escape' && s.querySelector('.wait')) return; /* a key is being chosen: Escape ends that */ if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); } else if (e.key === 'Tab') { const f = [...s.querySelectorAll('button,select,input,a')].filter(x => !x.disabled && x.offsetParent), i = f.indexOf(document.activeElement); if (f.length && (e.shiftKey ? i <= 0 : i === f.length - 1 || i < 0)) { e.preventDefault(); f.at(e.shiftKey ? -1 : 0).focus(); } } };
  addEventListener('keydown', key, true); v.addEventListener('pointerdown', e => { if (e.target === v) done(); }); document.getElementById('ui').append(v); s.querySelector('header button').focus({ preventScroll: true }); return done;
}

/** Score breakdown of a stored or simulated match. names: {red:[..], blue:[..]}; yours: 'red' | 'blue' | null; title: how it ended for you, when that is more than the score (RED CARD). */
export function scoreCard(res, names, yours, title = null) {
  const { red: R, blue: B } = res, win = R.total === B.total ? null : R.total > B.total ? 'red' : 'blue';
  const head = a => h('div', { class: a[0] }, h('b', {}, String(res[a].total)), h('span', {}, colour(a), yours === a && !names[a].includes('You') && ' (you)', h('small', {}, names[a].map(n => h('i', {}, n)))));
  const row = (label, k, x = 1) => R[k] || B[k] ? h('tr', {}, h('th', { scope: 'row' }, label), h('td', {}, String(R[k] * x)), h('td', {}, String(B[k] * x))) : null;
  const rp = (label, k) => h('tr', {}, h('th', { scope: 'row' }, label), ['red', 'blue'].map(a => h('td', {}, h('span', { class: `rp ${a}${res[a][k] ? ' on' : ''}` }, String(res[a][k])))));
  const tele = s => s.tips - s.tipsAuto, sec = t => h('tr', { class: 'sec' }, h('th', { scope: 'col' }, t), h('td', {}, 'Red'), h('td', {}, 'Blue'));
  return h('div', { class: 'mcard' }, h('div', { class: 'final' }, head('red'), h('div', { class: 'v' }, title ? title : !win ? 'Tie' : yours ? win === yours ? 'You win' : 'You lose' : `${colour(win)} wins`), head('blue')),
    h('table', { class: 'tbl' }, h('tbody', {}, sec('AUTO'), row('LEAVE', 'leave'), row('PARK', 'autoPark'), row('HIVE TIPS', 'tipsAuto', 20), sec('TELEOP'),
      tele(R) || tele(B) ? h('tr', {}, h('th', { scope: 'row' }, 'HIVE TIPS'), h('td', {}, String(tele(R) * 20)), h('td', {}, String(tele(B) * 20))) : null, row('Left in the CELL', 'cell'), row('FLOWERS', 'flower'), row('GARDEN', 'garden'), row('PARK', 'park'), row('From fouls', 'fouls'),
      sec('Ranking points'), rp('SWARM', 'swarm'), rp('POLLINATOR 1', 'p1'), rp('POLLINATOR 2', 'p2'), rp('Win or tie', 'win'))));
}
export const statList = rows => h('dl', { class: 'mstats' }, rows.map(([k, v, small]) => h('div', {}, h('dt', {}, k), h('dd', {}, v, small && h('small', {}, ' ' + small)))));
/** The normal results screen with this mode's own way on. actions: buttons, last one is the primary. */
export function resultsWith(app, s, actions, note) {
  const el = app.screens.results(app, s.sim, s.stats, s.me); el.querySelector('.bar').replaceChildren(...[note && h('p', { class: 'hint grow' }, note), ...actions].filter(Boolean)); return el;
}
export const tint = a => a === 'red' ? 'red' : 'blue';
export { other };
