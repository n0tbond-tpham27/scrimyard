// Small pieces that all pages of a tournament use.
import { h } from '../dom.js';
import { say } from '../lang.js';
import { getSpec, allSpecs } from '../../render/assets.js';
import { AI, team } from '../../tourney/state.js';
import { roundMinutes } from '../../tourney/plan.js';

/** A name as it was typed: never translated, always text. */
export const nm = (T, id, cls = '') => id === AI ? h('span', { class: 'nm ai ' + cls }, 'AI') : h('span', { class: 'nm ' + cls, translate: 'no' }, team(T, id).name);
/** 'Final' in the bracket: the word means something else at the end of a match. */
export const roundOf = s => s.round === 'Final' ? say('Final', 'bracket') : s.round;
/** Several names with '+' or ',' between them. */
export const nms = (T, ids, by = ' + ') => ids.flatMap((id, i) => i ? [by, nm(T, id)] : [nm(T, id)]);
export const robotName = id => getSpec(id)?.name.split(/[,(]/)[0].trim() || allSpecs()[0]?.name || id;
export const specOf = id => getSpec(id) || allSpecs()[0];
export const about = s => { const m = roundMinutes(s); return m === 1 ? 'about 1 minute' : m < 90 ? `about ${m} minutes` : `about ${Math.round(m / 30) / 2} hours`; };
/** 'Controller', or 'Controller 2' when there are several. */
export const padName = (p, all) => { const l = all.filter(Boolean); return l.length < 2 ? p.name || 'Controller' : `Controller ${l.indexOf(p) + 1}`; };
/** For the size of a big name: letters of its longest word, or half of the whole when that is more. */
export const wide = name => { const l = [...name].length; return Math.max(4, ...name.split(' ').map(w => [...w].length), Math.ceil(l / 2)); };
