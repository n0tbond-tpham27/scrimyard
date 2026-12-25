// Button pictures for prompts: plain shapes and letters drawn here, in the game's own colours.
import { h } from '../dom.js';
import { prefs } from '../store.js';
import { buttonName, yesButton } from './layouts.js';
import { keyName } from '../input.js';
import { say as own } from '../lang.js';

const S = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"';
const PS = [`<path d="M8.5 8.5l7 7M15.5 8.5l-7 7" ${S}/>`, `<circle cx="12" cy="12" r="4.4" ${S}/>`, `<path d="M8 8h8v8H8z" ${S}/>`, `<path d="M12 7l5 8.6H7z" ${S}/>`];
const SPOT = [[12, 17], [17, 12], [7, 12], [12, 7]], ARM = ['M9.5 4h5v5l-2.5 2.5L9.5 9z', 'M9.5 20h5v-5L12 12.5l-2.5 2.5z', 'M4 9.5v5h5L11.5 12 9 9.5z', 'M20 9.5v5h-5L12.5 12 15 9.5z'];
const svg = body => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const who = input => { const p = input.pads.cur; return [prefs.pad.names === 'auto' ? p?.brand || 'xbox' : prefs.pad.names, { flipAB: prefs.flipAB, flipXY: prefs.flipXY, aFirst: p?.aFirst, back: p?.back, start: p?.start }]; };
/** One button as a small picture with its name for screen readers. */
export function glyph(i, input) {
  const [brand, o] = who(input), name = buttonName(i, brand, o); let cls = 'gk', html = '';
  if (i < 4) { cls += ' face'; if (brand === 'ps') html = svg(PS[i]); else if (brand === 'gen') html = svg(SPOT.map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="${k === i ? 3.4 : 1.7}" fill="currentColor" ${k === i ? '' : 'opacity=".55"'}/>`).join('')); }
  else if (i > 11 && i < 16) { cls += ' dpad'; html = svg(ARM.map((d, k) => `<path d="${d}" fill="currentColor" ${k === i - 12 ? '' : 'opacity=".3"'}/>`).join('')); }
  else if (i === 10 || i === 11) { const t = brand === 'ps' ? name : i === 10 ? 'LS' : 'RS'; return h('span', { class: 'gk', role: 'img', translate: 'no', 'aria-label': name }, t); }
  const short = brand === 'gen' && i > 3 && i < 8 ? ['LB', 'RB', 'LT', 'RT'][i - 4] : name; return h('span', { class: cls, role: 'img', translate: 'no', 'aria-label': name, html: html || null }, !html && short);
}
/** A stick to push: 'L' or 'R'. */
export const stick = side => h('span', { class: 'gk stk', role: 'img', 'aria-label': side === 'L' ? 'Left stick' : 'Right stick' }, side);
/** The buttons of an action, for example [View][A] for a combination; null without one. */
export function forAction(a, input) { input = input.of?.(a) || input; const b = input.gp[a]; if (!b) return null; if (b[0] === 'a') { const right = (+b.slice(1) > 1) !== (prefs.pad.swap && !input.pads.cur?.one); return stick(right ? 'R' : 'L'); } return h('span', { class: 'gks' }, b.split('+').map(x => glyph(+x.slice(1), input))); }
/** input.of(a): with two people on one robot, the input of the one who has that button. */
/** Is there anything to press for this action on the device in use? The player can take a key away, and older settings may have none for a new action. */
export const has = (a, input, touch) => (input = input.of?.(a) || input).device === 'gamepad' ? !!input.gp[a] : !!touch || !!input.kb[a]?.length;
const ANY_KEY = 'a key of your choice', ANY_BUTTON = 'a button of your choice';
/** 'Hold {shoot}. It aims for you.' with pictures on a pad and key names on a keyboard. */
export function say(text, input) { return own(text).split(/(\{\w+\})/).filter(Boolean).map(t => { const a = /^\{(\w+)\}$/.exec(t)?.[1]; if (!a) return t; const I = input.of?.(a) || input; return I.device === 'gamepad' ? forAction(a, I) || h('b', {}, ANY_BUTTON) : h('b', {}, I.kb[a]?.length ? keyName(I.kb[a][0]) : ANY_KEY); }); }
/** The control for an action in one word: 'Space' on a keyboard, 'RT' on a pad, 'Shoot' (what the button says) on a touch screen. touch: the page is driven by touch. */
export const TOUCH = { shoot: 'Shoot', reverse: 'Reverse', flower: 'Flower', spin: 'Spin up', nectar: 'Nectar', intake: 'Intake', aim: 'Aim' };
export const named = (a, input, touch) => (input = input.of?.(a) || input).device === 'gamepad' ? input.gp[a] ? input.name(input.gp[a]) : ANY_BUTTON : touch ? TOUCH[a] || a : input.kb[a]?.length ? keyName(input.kb[a][0]) : ANY_KEY;
/** What the lamp at the bottom says: 'Hold Space', or that nothing is set for it. */
export const hold = (a, input, start = 'Hold') => has(a, input) ? `${start} ${named(a, input)}` : `No ${(input.of?.(a) || input).device === 'gamepad' ? 'button' : 'key'} for ${TOUCH[a] || a}`;
/** say() that also knows the touch buttons. */
export const tell = (text, input, touch) => touch && input.device !== 'gamepad' ? own(text).split(/(\{\w+\})/).filter(Boolean).map(t => { const a = /^\{(\w+)\}$/.exec(t)?.[1]; return a ? h('b', {}, TOUCH[a] || a) : t; }) : say(text, input);
/** [yes, back] in the menus. A pad without those two buttons uses the first ones it has. */
export function menuButtons(input) { const [brand, o] = who(input), y = yesButton(brand, o), have = input.pads.cur?.have, l = [y, 1 - y, 2, 3, 4, 5, 6, 7, 8, 10, 11, 9, 16].filter(i => !have || have[i]); return [l[0] ?? 0, l[1] ?? -1]; }
export { who as padStyle };
