// Who drives with what: the page gives everybody in the next match a controller, a half of the keyboard or, on a tablet, a half of the glass. It remembers what each person had last, and anybody can change it.
import { isTouch } from '../store.js';
import { view } from '../view.js';
import { padName } from './words.js';

let typed = false; // a tablet with a keyboard: known as soon as a real key was pressed outside of a text field
globalThis.addEventListener?.('keydown', e => { if (e.isTrusted && /^(Key[A-Z]|Arrow|Space$|Enter$)/.test(e.code) && !e.target.closest?.('input,textarea')) typed = true; }, true);
export const hasKeys = () => !isTouch() || typed;
/** All places to drive from: [{ key, kind, index?, id?, name }] */
export function devices(app, people = 2) {
  const pads = app.input.pads.all.filter(Boolean).map(p => ({ key: `pad:${p.index}:${p.id}`, kind: 'pad', index: p.index, id: p.id, name: padName(p, app.input.pads.all) }));
  const glass = isTouch() && people === 2 && Math.min(view.W, view.H) >= 700 ? ['a', 'b'].map((half, i) => ({ key: 'glass' + half, kind: 'touch', name: i ? 'Touch, second half' : 'Touch, first half' })) : []; // a tablet has room for two, a phone has not
  return [...pads, ...glass, ...(hasKeys() ? ['left', 'right'].map(half => ({ key: half, kind: 'keys', half, name: 'Keyboard' })) : [])];
}
/** people: [{ id, dev (key it had last) }] → Map id → device or null. Whoever had one keeps it, the others get what is free, controllers first. */
export function assign(people, list) {
  const out = new Map(), free = list.slice(), take = (p, i) => { if (i >= 0) out.set(p.id, free.splice(i, 1)[0]); }, id = k => String(k).replace(/^pad:\d+:/, 'pad:');
  for (const p of people) if (p.dev) take(p, free.findIndex(d => d.key === p.dev)); for (const p of people) if (p.dev && !out.has(p.id)) take(p, free.findIndex(d => d.kind === 'pad' && id(d.key) === id(p.dev))); for (const p of people) if (!out.has(p.id)) out.has(p.id) || take(p, free.length ? 0 : -1); for (const p of people) if (!out.has(p.id)) out.set(p.id, null);
  const typists = [...out.values()].filter(d => d?.kind === 'keys'); for (const [k, d] of out) if (d?.kind === 'keys') out.set(k, { ...d, alone: typists.length < 2, name: typists.length < 2 ? 'Keyboard' : d.half === 'left' ? 'Keyboard, left half' : 'Keyboard, right half' }); return out;
}
/** The next device for this person. Somebody else in the match who has it gets the old one. */
export function change(people, list, id) { const now = assign(people, list), mine = now.get(id), keys = list.map(d => d.key); if (keys.length < 2) return; const to = keys[(keys.indexOf(mine?.key) + 1) % keys.length], was = people.find(p => p.id !== id && now.get(p.id)?.key === to); for (const p of people) p.dev = now.get(p.id)?.key || p.dev; people.find(p => p.id === id).dev = to; if (was) was.dev = mine?.key || ''; }
