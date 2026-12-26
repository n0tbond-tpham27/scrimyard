// The robot's looks: number plate style, accent light, trail and TIP effect. All free from the start. Data and the stored choice only; src/ui/looks draws them.
// Looks never touch physics, size or collision. The server imports the list too, to check what a client says it wears.
import { HATS } from '../cosmetics/list.js';
export const KEY = 'biobuzz-drive.looks.v1';
const OLD = ['biobuzz-drive.progress.v1.old', 'biobuzz-drive.progress.v1']; // where the choice lived before

export const SLOTS = [['plate', 'Number plate'], ['accent', 'Accent light'], ['trail', 'Trail'], ['tip', 'TIP effect']];
export const LOOKS = {
  plate: [{ id: 'plain', name: 'Regulation' }, { id: 'frame', name: 'Framed' }, { id: 'hazard', name: 'Hazard tape' }, { id: 'comb', name: 'Comb' }, { id: 'blueprint', name: 'Blueprint' }, { id: 'stencil', name: 'Stencil' }, { id: 'speed', name: 'Speed lines' }, { id: 'night', name: 'Night shift' }, { id: 'champion', name: 'Cup winner' }],
  // Never plain red or blue: opponents must be able to read the ALLIANCE at a glance.
  accent: [{ id: 'none', name: 'Off' }, { id: 'honey', name: 'Honey', color: 0xf7b718 }, { id: 'white', name: 'White', color: 0xfff3cf }, { id: 'green', name: 'Go green', color: 0x3fe0a0 }, { id: 'violet', name: 'Violet', color: 0xb27bff }, { id: 'orange', name: 'Ember', color: 0xff8a2a }, { id: 'pink', name: 'Blossom', color: 0xff86c8 }, { id: 'mint', name: 'Ice', color: 0xa8f4ff }],
  trail: [{ id: 'none', name: 'Off' }, { id: 'line', name: 'Chalk line' }, { id: 'comb', name: 'Honeycomb' }, { id: 'spark', name: 'Sparks' }],
  tip: [{ id: 'none', name: 'Off' }, { id: 'pop', name: 'Pollen burst' }, { id: 'rings', name: 'Shockwave' }, { id: 'drip', name: 'Honey rain' }, { id: 'swarm', name: 'Swarm' }],
};
// Hats (src/cosmetics): none until chosen, and then the choice has no `hat` at all, so old choices and old messages are the same as before.
const KNOWN = new Set(HATS.map(h => h[0]));
export const hasHat = o => KNOWN.has(o?.hat);
export const lookById = (slot, id) => LOOKS[slot].find(l => l.id === id) || LOOKS[slot][0];
/** Any value in, known ids out: the four looks, and the hat if one is worn. */
export const cleanLook = o => ({ ...Object.fromEntries(SLOTS.map(([k]) => [k, lookById(k, o?.[k]).id])), ...(hasHat(o) && { hat: o.hat }) });
export const isPlainLook = o => !hasHat(o) && SLOTS.every(([k]) => lookById(k, o?.[k]) === LOOKS[k][0]);

let mem = null;
const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = o => { mem = o; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch {} listeners.forEach(f => f(o)); };
const listeners = new Set();
/** Called after every change of the choice. */
export const onChange = f => { listeners.add(f); return () => listeners.delete(f); };
/** A choice made before looks had a key of their own comes over, once. */
export function takeOver() {
  if (read(KEY)) return;
  for (const key of OLD) { const o = read(key)?.look; if (o && !isPlainLook(o)) return write(cleanLook(o)); }
}
/** What the player wears now. */
export const wearing = () => cleanLook(read(KEY) || mem);
export const wear = (slot, id) => write(cleanLook({ ...wearing(), [slot]: id }));
export const reset = () => write(cleanLook());
export const random = (rnd = Math.random) => { const any = list => list[rnd() * list.length | 0]; write(cleanLook({ ...Object.fromEntries(SLOTS.map(([k]) => [k, any(LOOKS[k]).id])), hat: any([['none'], ...HATS])[0] })); };
if (globalThis.document) takeOver(); // before anything rewrites the old save
