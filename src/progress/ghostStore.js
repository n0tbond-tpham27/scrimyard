// The saved ghosts, under a key of their own: [{id, name, key, code, value, at, src: 'me' | 'friend'}], newest first. `code` is the shareable text.
import { encode, decode, ghostKey } from './ghost.js';

export const KEY = 'biobuzz-drive.ghosts.v1';
const OLD = ['biobuzz-drive.progress.v1', 'biobuzz-drive.progress.v1.old' /* the copy kept before a newer version wrote over it */], MAX = 24;
let mem = [];
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const good = l => (Array.isArray(l) ? l : []).filter(e => e && typeof e.code === 'string' && e.code.length < 60000 && typeof e.id === 'string').slice(0, MAX).map(e => ({ ...e, name: String(e.name || '').replace(/[<>]/g, '').slice(0, 24), code: e.code.replace(/[<>]/g, '') }));
function write(l) { mem = l; try { localStorage.setItem(KEY, JSON.stringify(l)); return true; } catch { return false; } }
export function list() {
  const now = read(KEY); if (now) return good(now);
  for (const k of OLD) { const l = good(read(k)?.ghosts); if (l.length) { write(l); return l; } } // saved by an older version, inside the progress document
  return mem;
}
export const unpack = e => { try { return decode(e.code); } catch { return null; } };
/** Keep a ghost. Your own run replaces the earlier one of the same kind; friends' ghosts stay until deleted. Returns false when the browser cannot save. */
export function save(g, src = 'me') {
  const key = ghostKey(g) + (g.drill === 'race' ? `:${g.robot}` : '') /* each robot has its own fastest race */, e = { id: 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: g.name || (src === 'me' ? 'You' : 'Friend'), key, code: encode(g), value: g.value, at: Date.now(), src };
  return write([e, ...list().filter(x => src !== 'me' || x.src !== 'me' || x.key !== key)].slice(0, MAX));
}
export const remove = id => write(list().filter(e => e.id !== id));
/** Your newest (src 'me') ghost of this key, decoded, or null. */
export const mine = key => { const e = list().find(x => x.src === 'me' && x.key === key); return e ? unpack(e) : null; };
list(); // take over what an older version saved, before anything writes the progress document anew
