// Where is the ranked server? A page that came from a Scrimyard server uses that one. The public page is only files, so it reads one address from online.json, beside index.html. That file can be changed
// without publishing a new version. Nothing is asked of the server before a player opens Ranked, except on the Compete page: is it there, and how many people are searching?
import { WIRE } from './wire.js';
const meta = n => globalThis.document?.querySelector(`meta[name=${n}]`)?.content || '';
export const PUBLIC_MULTIPLAYER = meta('scrimyard-public-multiplayer') === '1';
export const SERVED = !!meta('scrimyard-server'), SIM = meta('scrimyard-sim'); // SIM: number of the simulation this page was published with (server/simid.mjs)
/** https://host[:port] -> the same without a path, or null. http only for this computer: a page on https could not use anything else. */
export function cleanServer(s) { if (typeof s !== 'string' || !s.trim()) return null; try { const u = new URL(s.trim().replace(/^ws/i, 'http')); return u.protocol === 'https:' || u.protocol === 'http:' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname) ? u.origin : null; } catch { return null; } }
const quick = (url, ms, o = {}) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); return fetch(url, { cache: 'no-store', credentials: 'omit', ...o, signal: c.signal }).finally(() => clearTimeout(t)); };
let known = null, last = null;
/** {url (of the socket), base} or null when no server is set */
export function server() {
  if (SERVED) return Promise.resolve({ base: location.origin, url: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws` });
  return known ||= quick('./online.json', 5000).then(r => r.ok ? r.json() : null).then(d => { const b = cleanServer(d?.server); return b && { base: b, url: b.replace(/^http/, 'ws') + '/ws' }; }).catch(() => { known = null; /* no connection: ask again next time */ return null; });
}
/** What the server says about itself: {state: 'none' | 'down' | 'old' (the page is behind) | 'updating' (the server is behind) | 'up', online, searching, playing, night, busy, ...}. Kept for 20 s. */
export async function status(fresh = false) {
  if (last && !fresh && Date.now() - last.at < 20000) return last; const s = await server(); if (!s) return { state: 'none' };
  try { const r = await quick(s.base + '/api/online', 6000), d = await r.json(), [lo, hi] = Array.isArray(d.wire) ? d.wire : [0, 0]; last = { ...d, state: WIRE < lo ? 'old' : WIRE > hi ? 'updating' : 'up' }; } catch { last = { state: 'down' }; } last.at = Date.now(); last.base = s.base; return last;
}
