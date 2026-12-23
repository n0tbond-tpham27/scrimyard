// Two sets of keys, so that two people fit on one keyboard. Only what a match needs is on them. The keys of each half lie on different rows and
// columns of most keyboards; which ones a cheap keyboard loses when many are down can only be tried out (the join page shows what arrives).
import { KB_DEFAULT } from '../store.js';
const none = Object.fromEntries(Object.keys(KB_DEFAULT).map(a => [a, []]));
export const LEFT = { ...none, up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], turnL: ['KeyQ'], turnR: ['KeyE'], shoot: ['Space'], spin: ['KeyR', 'KeyX'], flower: ['KeyF'], reverse: ['KeyG'], intake: ['KeyT'], nectar: ['KeyB'], slow: ['ShiftLeft'], camera: ['KeyC'], aim: ['KeyV'], pause: ['Escape', 'KeyP'], reset: [] };
export const RIGHT = { ...none, up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], turnL: ['KeyJ'], turnR: ['KeyL'], shoot: ['KeyK', 'Enter'], spin: ['KeyH', 'KeyN'], flower: ['KeyI'], reverse: ['KeyO'], intake: ['KeyU'], nectar: ['KeyM'], slow: ['ShiftRight'], camera: ['Period'], aim: ['Comma'], pause: ['Escape', 'KeyP'], reset: [] };
/** What can be put on another key, in this order. */
export const SHOWN = ['up', 'down', 'left', 'right', 'turnL', 'turnR', 'shoot', 'spin', 'flower', 'reverse', 'intake', 'nectar', 'slow', 'camera', 'aim'];
const CODE = /^(?!Meta|OS|Unidentified|Escape$|KeyP$)[A-Z][A-Za-z0-9]{1,31}$/;
/** Halves from what was saved: a wrong or doubled key falls back to its own default. */
export function halves(saved) {
  const used = new Set(), out = []; for (const [k, d] of [['left', LEFT], ['right', RIGHT]]) { const o = { ...d }; for (const a of SHOWN) { const v = saved?.[k]?.[a]; if (typeof v === 'string' && CODE.test(v)) o[a] = [v]; } out.push([o, d]); }
  for (const [o, d] of out) for (const a of SHOWN) { o[a] = o[a].filter(c => !used.has(c)); if (!o[a].length) o[a] = d[a].filter(c => !used.has(c)); for (const c of o[a]) used.add(c); }
  return { left: out[0][0], right: out[1][0] };
}
/** Give `code` to action `a` of one half; whoever had it gets the old key. */
export function rekey(H, half, a, code) { const n = { left: { ...H.left }, right: { ...H.right } }, old = n[half][a][0]; for (const k of ['left', 'right']) for (const x of SHOWN) if (n[k][x].includes(code)) n[k][x] = k === half && x === a ? [] : [old, ...n[k][x].filter(c => c !== code)].filter(Boolean); n[half][a] = [code]; return n; }
