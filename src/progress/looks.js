// Cosmetics: number plate styles, an accent light under the robot, a trail and a TIP effect. Every unlock is a skill, never a count of hours, and nothing is for sale.
// This file is data and rules. src/ui/progress/effects.js draws it. Nothing here touches the robots' own CAD.
import * as Store from './store.js';
import { licence, levelOf, skillById, CLASSES } from './skills.js';
import { hasFeat, featById } from './feats.js';

const free = { text: 'Yours from the start', ok: () => true }, cls = n => ({ text: `Hold licence ${CLASSES[n].toLowerCase()}`, ok: d => licence(d) >= n }), skill = (id, n) => ({ text: `${skillById(id).name} ${CLASSES[n].toLowerCase()}`, ok: d => levelOf(id, d) >= n });
const feat = id => ({ text: `Feat: ${featById(id).name}`, ok: d => hasFeat(id, d), feat: id }), robots = n => ({ text: `All 5 goals with ${n === 1 ? 'one robot' : n + ' robots'}`, ok: d => Object.values(d.mastery).filter(m => Object.keys(m).length >= 5).length >= n });
const cup = pts => ({ text: `${pts} points in a weekly cup`, ok: d => Object.values(d.cups).some(c => c.reduce((s, r) => s + (r?.best?.points || 0), 0) >= pts) });

export const SLOTS = [['plate', 'Number plate'], ['accent', 'Accent light'], ['trail', 'Trail'], ['tip', 'TIP effect']];
export const LOOKS = {
  plate: [
    { id: 'plain', name: 'Regulation', unlock: free }, { id: 'frame', name: 'Framed', unlock: cls(1) }, { id: 'hazard', name: 'Hazard tape', unlock: feat('defended') }, { id: 'comb', name: 'Comb', unlock: feat('eight') },
    { id: 'blueprint', name: 'Blueprint', unlock: robots(1) }, { id: 'stencil', name: 'Stencil', unlock: feat('clean') }, { id: 'speed', name: 'Speed lines', unlock: skill('cycling', 3) }, { id: 'night', name: 'Night shift', unlock: cls(3) }, { id: 'champion', name: 'Cup winner', unlock: cup(400) },
  ],
  // Never plain red or blue: opponents must be able to read the ALLIANCE at a glance.
  accent: [
    { id: 'none', name: 'Off', unlock: free }, { id: 'honey', name: 'Honey', color: 0xf7b718, unlock: feat('tip') }, { id: 'white', name: 'White', color: 0xfff3cf, unlock: skill('shooting', 2) }, { id: 'green', name: 'Go green', color: 0x3fe0a0, unlock: feat('latepark') },
    { id: 'violet', name: 'Violet', color: 0xb27bff, unlock: skill('auto', 3) }, { id: 'orange', name: 'Ember', color: 0xff8a2a, unlock: feat('comeback') }, { id: 'pink', name: 'Blossom', color: 0xff86c8, unlock: skill('flowers', 3) }, { id: 'mint', name: 'Ice', color: 0xa8f4ff, unlock: skill('escape', 3) },
  ],
  trail: [{ id: 'none', name: 'Off', unlock: free }, { id: 'line', name: 'Chalk line', unlock: skill('cycling', 1) }, { id: 'comb', name: 'Honeycomb', unlock: feat('cycle10') }, { id: 'spark', name: 'Sparks', unlock: skill('escape', 4) }],
  tip: [{ id: 'none', name: 'Off', unlock: free }, { id: 'pop', name: 'Pollen burst', unlock: feat('tip') }, { id: 'rings', name: 'Shockwave', unlock: feat('p1') }, { id: 'drip', name: 'Honey rain', unlock: feat('p2') }, { id: 'swarm', name: 'Swarm', unlock: skill('shooting', 4) }],
};
// Ranks of the online mode open some looks as well (ranked/points.js, REWARDS). What was given stays, whatever the rank does later.
const given = (d, slot, id) => !!d.seen?.gifts?.includes(`${slot}.${id}`);
for (const [slot] of SLOTS) for (const l of LOOKS[slot]) if (l.unlock !== free) { const own = l.unlock; l.unlock = { ...own, ok: d => own.ok(d) || given(d, slot, l.id) }; }
/** ids like 'plate.comb'. Returns the names of those that are new in the workshop. */
export function grant(ids) { const d = Store.get(), had = new Set(d.seen.gifts || []), l = ids.filter(x => !had.has(x)); if (!l.length) return []; const open = new Set(openIds(d)); d.seen.gifts = [...had, ...l]; const fresh = l.filter(x => !open.has(x)); if (fresh.length) d.seen.newLook = [...new Set([...(d.seen.newLook || []), ...fresh])]; Store.commit('look'); return fresh.map(x => { const [s, i] = x.split('.'); return lookById(s, i).name; }); }
export const lookById = (slot, id) => LOOKS[slot].find(l => l.id === id) || LOOKS[slot][0];
export const isOpen = (slot, id, doc = Store.get()) => !!LOOKS[slot].find(l => l.id === id)?.unlock.ok(doc);
/** What the player wears now. A look that is not unlocked (edited file) falls back to the free one. */
export function wearing(doc = Store.get()) { const o = {}; for (const [k] of SLOTS) { const l = lookById(k, doc.look[k]); o[k] = l.unlock.ok(doc) ? l.id : LOOKS[k][0].id; } return o; }
export function wear(slot, id) { if (!isOpen(slot, id)) return false; Store.get().look[slot] = id; markSeen(slot, id); Store.commit('look'); return true; }
export const openIds = (doc = Store.get()) => SLOTS.flatMap(([k]) => LOOKS[k].filter(l => l.unlock !== free && l.unlock.ok(doc)).map(l => `${k}.${l.id}`));
/** Looks opened since `before` (a list from openIds), for the results screen. They also get a mark in the workshop until looked at. */
export function newLooks(before) { const had = new Set(before), l = openIds().filter(x => !had.has(x)), d = Store.get(); if (l.length) d.seen.newLook = [...new Set([...(d.seen.newLook || []), ...l])]; return l.map(x => { const [slot, id] = x.split('.'); return { slot, ...lookById(slot, id) }; }); }
export const unseen = (doc = Store.get()) => doc.seen.newLook || [];
export function markSeen(slot, id) { const d = Store.get(); if (d.seen.newLook) d.seen.newLook = d.seen.newLook.filter(x => x !== `${slot}.${id}`); }
