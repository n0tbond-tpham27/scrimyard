// The one owner of the screen wake lock. Whoever needs the screen to stay on says so with need(fn): the lock is held while any fn() is true and the page is in front.
// Without navigator.wakeLock, or when the browser says no, nothing happens and nothing is said.
const needs = new Set(); let lock = null, asking = false, refused = false, timer = null, watching = false;
export function need(fn) {
  needs.add(fn);
  if (!watching) { watching = true; document.addEventListener('visibilitychange', () => { refused = false; sync(); }); }
  if (!timer) { timer = setInterval(sync, 1000); timer.unref?.(); }
  sync();
  return () => { needs.delete(fn); if (!needs.size) { clearInterval(timer); timer = null; } sync(); };
}
const wanted = () => !document.hidden && [...needs].some(f => { try { return f(); } catch { return false; } });
export async function sync() {
  if (!wanted()) { refused = false; const l = lock; lock = null; l?.release().catch(() => {}); return; }
  if (lock || asking || refused || !navigator.wakeLock) return;
  asking = true;
  try { const l = await navigator.wakeLock.request('screen'); lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; }); } catch { refused = true; }
  asking = false; if (lock && !wanted()) sync();
}
/** A session with a server: searching, a match offered, loading, playing or watching, or Ready pressed in a lobby. */
export const serverWaits = S => !S.closed && !!(S.queue || S.offer || S.game && !S.game.sim?.match.result && S.outcome?.m !== S.game.m || S.room?.st === 'lobby' && S.ready || S.lobby?.people.some(p => p.p === S.me && p.rdy));
/** A match on this device or a replay, while nobody has to touch the screen: AUTO, the change to TELEOP, a replay that runs. */
export const handsOff = app => { const s = app.session; return !!s && (app.screen === 'replay' ? !!s.playing : app.screen === 'play' && !s.paused && ['auto', 'transition'].includes(s.sim?.match.phase)); };
