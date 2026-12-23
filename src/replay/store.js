// The films kept on this device, in IndexedDB (about 45 kB each). The newest KEEP stay, and up to STARS that the player marked. Without storage (private windows, a full disk) the last few live until the page closes.
export const DB = 'scrimyard-films', KEEP = 30, STARS = 20, MAX = 12 << 20, LIVE = 4; // MAX: bytes in all
const F = 'film', L = 'line'; let db = null, broken = false; const mem = new Map();  // id -> {line, bytes}
const wish = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error || new Error('storage')); });
function open() {
  if (broken) return Promise.reject(new Error('storage')); return db ||= new Promise((ok, no) => { let r; try { r = indexedDB.open(DB, 1); } catch (e) { return no(e); } const slow = setTimeout(() => no(new Error('slow')), 4000); r.onupgradeneeded = () => { r.result.createObjectStore(F); r.result.createObjectStore(L, { keyPath: 'id' }); }; r.onblocked = () => no(new Error('blocked')); r.onerror = () => no(r.error); r.onsuccess = () => { clearTimeout(slow); const d = r.result; d.onversionchange = () => { d.close(); db = null; }; ok(d); }; }).catch(e => { broken = true; db = null; throw e; });
}
async function run(mode, f) { const d = await open(), t = d.transaction([F, L], mode), end = new Promise((ok, no) => { t.oncomplete = ok; t.onabort = t.onerror = () => no(t.error || new Error('storage')); }); end.catch(() => {}); const v = await f(t.objectStore(F), t.objectStore(L)); await end; return v; }
const okLine = l => l && typeof l === 'object' && typeof l.id === 'string' && Number.isFinite(l.at) && Number.isFinite(l.size) && Array.isArray(l.robots);
/** Lines that have to go so that the limits hold, oldest first. Marked ones go last. */
export function surplus(lines, { keep = KEEP, max = MAX } = {}) { const l = [...lines].sort((a, b) => b.at - a.at), out = []; let n = 0, sum = 0; for (const x of l.filter(x => x.star)) sum += x.size; for (const x of l.filter(x => !x.star)) { if (++n > keep || (sum += x.size) > max) { out.push(x.id); sum -= n > keep ? 0 : x.size; } } return out; }
/** Newest first: {id, at, me, robots, red, blue, you, opp, kind, size, star}. */
export async function list() { let l = []; try { l = (await run('readonly', (f, s) => wish(s.getAll()))).filter(okLine); } catch {} const have = new Set(l.map(x => x.id)); return [...l, ...[...mem.values()].map(x => x.line).filter(x => !have.has(x.id))].sort((a, b) => b.at - a.at); }
/** False when it is only kept until the page closes. */
export async function put(line, bytes) {
  line = { star: false, ...line, size: bytes.length }; mem.set(line.id, { line, bytes }); while (mem.size > LIVE) mem.delete(mem.keys().next().value);
  for (let tries = 0; tries < 6; tries++) try { await run('readwrite', async (f, s) => { const old = (await wish(s.getAll())).filter(okLine); for (const id of surplus([line, ...old.filter(x => x.id !== line.id)], { keep: Math.max(1, KEEP - tries * 6) })) if (id !== line.id) { f.delete(id); s.delete(id); } f.put(bytes, line.id); s.put(line); }); return true; } catch (e) { if (broken || e?.name !== 'QuotaExceededError') return false; } return false; // full: with fewer of the old ones
}
export async function get(id) { const m = mem.get(id); if (m) return m.bytes; try { const b = await run('readonly', f => wish(f.get(id))); return b instanceof Uint8Array ? b : null; } catch { return null; } }
export async function remove(id) { mem.delete(id); try { await run('readwrite', (f, s) => { f.delete(id); s.delete(id); }); } catch {} }
/** False when STARS are marked already. */
export async function star(id, on) { const m = mem.get(id); try { return await run('readwrite', async (f, s) => { const all = (await wish(s.getAll())).filter(okLine), l = all.find(x => x.id === id); if (!l) return false; if (on && all.filter(x => x.star).length >= STARS) return false; l.star = on; s.put(l); if (m) m.line.star = on; return true; }); } catch { return false; } }
/** The film that belongs to a match in Records or in the ranked logbook: same score, ended within a minute of it. */
export async function find({ at, you, opp }) { return (await list()).filter(l => Math.abs(l.at - at) < 60000 && l.you === you && l.opp === opp).sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0] || null; }
/** Everything is gone. For the delete button on the Privacy page. */
export async function wipe() { mem.clear(); try { (await open()).close(); } catch {} db = null; await new Promise(ok => { try { const r = indexedDB.deleteDatabase(DB); r.onsuccess = r.onerror = r.onblocked = ok; } catch { ok(); } setTimeout(ok, 2000); }); }
