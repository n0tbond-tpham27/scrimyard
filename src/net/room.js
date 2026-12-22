// The only network this page has: the artifact `room` capability. Missing (null) means single-player, never an error.
export const DECLARATION = { room: { topics: { chat: 'interact' } }, user: {} };
export const UNAVAILABLE = 'Online play needs people who are signed in to Claude and invited to this page with permission to interact. Everything else works without it.';
let pending = null, settled = null;
/** Resolves the room namespace or null. Never rejects. The platform may take a minute to say no, so callers show a "looking" state meanwhile. */
export function getRoom() {
  return pending ||= (async () => { try { const c = globalThis.window?.claude ?? globalThis.claude; return typeof c?.use === 'function' ? await c.use('room') || null : null; } catch { return null; } })().then(r => (settled = { room: r }, r));
}
export const isOnlineAvailable = async () => !!(await getRoom());
/** true / false once known, undefined while still asking */
export const onlineNow = () => settled ? !!settled.room : undefined;

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O
export const newCode = (rnd = Math.random) => Array.from({ length: 4 }, () => LETTERS[rnd() * LETTERS.length | 0]).join('');
export const cleanCode = s => String(s ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
export const roomName = code => 'biobuzz-' + code.toLowerCase();
