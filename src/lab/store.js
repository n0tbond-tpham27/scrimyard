// Saved designs of this device. localStorage "biobuzz-drive.lab.v1": {v, at: which one is open, list: designs}
import { tidy, START, MIDDLE } from './design.js';
const KEY = 'biobuzz-drive.lab.v1', MAX = 12; let S = null;
export const fresh = (id, name) => tidy({ ...(START[id] || MIDDLE), name });
export function load() {
  if (S) return S; let o = null; try { o = JSON.parse(localStorage.getItem(KEY)); } catch { /* no storage, or damaged: start afresh */ }
  const list = Array.isArray(o?.list) ? o.list.filter(d => d && typeof d === 'object').slice(0, MAX).map(tidy).map(d => ({ ...d, name: d.name || 'Robot' })) : []; S = { v: 1, at: 0, list, new: !list.length }; if (!list.length) list.push(fresh(null, 'Our robot')); S.at = Math.min(list.length - 1, Math.max(0, o?.at | 0)); return S;
}
export function save() { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, at: S.at, list: S.list })); return true; } catch { return false; } }
/** null when there is no room */
export function add(D) { const s = load(); if (s.list.length >= MAX) return null; let n = D.name || 'Robot', k = 2; while (s.list.some(x => x.name === n)) n = `${(D.name || 'Robot').replace(/ \d\d?$/, '').slice(0, 20)} ${k++}`; s.list.push(tidy({ ...D, name: n })); s.at = s.list.length - 1; save(); return s.list[s.at]; }
export function drop(i) { const s = load(); if (s.list.length < 2) return false; s.list.splice(i, 1); s.at = Math.min(s.at, s.list.length - 1); save(); return true; }
