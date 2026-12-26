// What the game has saved in this browser: the old text is put aside before a newer version writes over it, and everything goes into one file and back.
/** Keys whose old text is kept under key + '.old': what was removed from them exists nowhere else. */
// The copies: 'biobuzz-drive.progress.v1.old' has looks in .look (worn), .seen.gifts and .seen.newLook (what is open follows from the rest), ghosts in .ghosts (beside .skills, .feats, .mastery, .daily, .cups);
// 'biobuzz-drive.records.v1.old' has the drill results in .drills; 'biobuzz-drive.tourney.v1.old' has the whole list in .list.
export const OLD = ['biobuzz-drive.progress.v1', 'biobuzz-drive.records.v1', 'biobuzz-drive.tourney.v1'];
/** What goes into the file: every key of the game, new ones too. Not the two of the online account, which stay in this browser. */
export const PREFIX = 'biobuzz-drive.', PRIVATE = ['biobuzz-drive.server', 'biobuzz-drive.online'];
export const owns = k => k.startsWith(PREFIX) && !PRIVATE.some(p => k === p || k.startsWith(p + '.'));
export const MAX = 16e6;
/** Call before writing over key, when its stored text holds something the new one will not. Copies it once; a copy that is there stays. False: there is no room, so do not write. */
export function keepOld(key, older) {
  try {
    const s = localStorage.getItem(key); if (s == null || localStorage.getItem(key + '.old') != null) return true;
    let v; try { v = JSON.parse(s); } catch { return true; /* damaged: nothing reads it */ }
    if (v && typeof v === 'object' && older(v)) localStorage.setItem(key + '.old', s); return true;
  } catch { return false; }
}
/** The text of the file. */
export function pack(at = Date.now()) { const keys = {}; for (const k of Object.keys(localStorage).filter(owns).sort()) { const s = localStorage.getItem(k); if (s != null) keys[k] = s; } return JSON.stringify({ app: 'scrimyard', v: 1, at, keys }); }
const obj = v => !!v && typeof v === 'object' && !Array.isArray(v);
/** What a file holds, {key: text}, or null when it is not a whole file of this kind. */
export function unpack(text) {
  try {
    if (typeof text !== 'string' || text.length > MAX) return null; const f = JSON.parse(text); if (!obj(f) || f.app !== 'scrimyard' || f.v !== 1 || !obj(f.keys)) return null;
    const all = Object.entries(f.keys); if (!all.length || !all.every(([k, s]) => owns(k) && typeof s === 'string' && JSON.parse(s) !== undefined)) return null; return f.keys;
  } catch { return null; }
}
/** Writes what unpack() gave. What the file does not name stays, and so does a kept old copy that is there already. All or nothing: false when there is no room. */
export function restore(keys) {
  const was = new Map();
  try {
    for (const [k, s] of Object.entries(keys)) { if (!owns(k) || k.endsWith('.old') && localStorage.getItem(k) != null) continue; was.set(k, localStorage.getItem(k)); localStorage.setItem(k, s); }
    return true;
  } catch {
    for (const k of was.keys()) try { localStorage.removeItem(k); } catch {}
    for (const [k, s] of was) if (s != null) try { localStorage.setItem(k, s); } catch {}
    return false;
  }
}
