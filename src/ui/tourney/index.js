// Tournament among the people in the room: the way in, and the list of those that were played. See docs/TOURNAMENT.md.
import { h, btn, icon, show, page, styles as modeStyles } from '../modes/common.js';
import { styles as couchStyles } from '../couch/join.js';
import * as S from '../../tourney/state.js';
import * as Store from '../../tourney/store.js';
import { nameOfWhat, placeText } from '../../tourney/text.js';
import { locale } from '../lang.js';
import { nms } from './words.js';
import { setup } from './setup.js';
import { home, remove } from './home.js';

/** In this order: of two rules that weigh the same the later sheet wins. */
let css; const styles = () => css ||= Promise.all([modeStyles(), couchStyles(), new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./tourney.css', import.meta.url).href; l.onload = l.onerror = ok; document.body.append(l); })]);
export const day = (at, long = false) => new Date(at).toLocaleDateString(locale(), long ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short' });
/** Straight on where it stopped; otherwise the list; otherwise a new one. */
export async function open(app) { await styles(); const T = Store.open(); return T ? view(app, T) : Store.all().length ? lobby(app) : fresh(app); }
/** One line for the menu. */
export function status() { const T = Store.open(); if (!T) return null; const st = S.stage(T); if (st === 'play') { const all = S.solo(T) ? T.runs : T.quals, left = (S.solo(T) ? S.runsToGo(T) : S.matchesToGo(T)).length; return `${left} of ${all.length} to go`; } return st === 'over' ? 'Finished' : 'Finals'; }

const back = app => Store.all().length ? lobby(app) : app.go('menu'), view = (app, T, tab) => home(app, T, { tab, back: () => back(app), fresh: () => fresh(app), day }), fresh = app => setup(app, { back: () => back(app), started: T => view(app, T) });
/** Everything kept on this device. */
function lobby(app) {
  const row = T => { const done = !!T.done, L = done ? S.places(T).filter(p => p.place === 1) : [], P = L[0]; return h('li', {}, h('button', { type: 'button', class: 'row', onclick: () => view(app, T) }, h('span', { class: 'hx' }, icon(done ? 'cup' : 'play', 26)), h('span', { class: 'tx' }, h('b', {}, done && P ? L.slice(0, 4).flatMap((p, i) => [i ? ', ' : '', nms(T, p.ids)]) : 'Not finished yet'), h('span', {}, `${day(T.made)}, `, nameOfWhat(T), `, ${T.teams.length} people`, done && P ? `, ${placeText(T, P.ids[0])}` : '')), icon('next', 20)),
    h('button', { type: 'button', class: 'tnx', 'aria-label': 'Delete this tournament', onclick: () => remove(app, T, () => back(app)) }, icon('bin', 24))); };
  return show(app, page('Tournaments', () => app.go('menu'), h('div', { class: 'body scroll tnlobby' }, h('ul', {}, Store.all().map(row)), h('p', { class: 'hint' }, `The last ${Store.KEEP} finished tournaments stay on this device. Nobody else sees them.`)), btn('New tournament', () => fresh(app), { cls: 'go big' }), 'tn'));
}
