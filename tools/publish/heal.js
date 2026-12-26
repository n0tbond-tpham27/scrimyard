// In the head of the published page, before everything else. A file of the game that did not arrive, or a mixture of two versions: forget the saved copies and load the page once more.
for (const type of ['error', 'unhandledrejection']) addEventListener(type, e => { e = e.reason || e; if (!window.__game?.ready && (__lost(e) || e.message && /\/live\//.test((e.filename || '') + e.stack))) __heal(e); });
/** Does this look like a script that is missing or does not fit the others? */
function __lost(e) { return /export|import|module|fetch|load failed/i.test(e?.message || ''); }
/** Removes the service worker of this page and its copies. Waits 2 s at most. */
function __forget() {
  const sw = navigator.serviceWorker;
  return Promise.race([Promise.all([
    sw && sw.getRegistrations().then(all => Promise.all(all.filter(r => new URL('./', location.href).href === r.scope).map(r => r.unregister()))),
    window.caches && caches.keys().then(all => Promise.all(all.filter(k => k.startsWith('scrimyard-')).map(k => caches.delete(k))))]).catch(() => {}), new Promise(ok => setTimeout(ok, 2000))]);
}
/** true: the page is about to load again. `last`: nothing else will say anything on the loading screen. */
function __heal(e, last) {
  // The game runs already: only make sure that the next visit is a fresh one, unless it was just the connection.
  if (window.__game?.ready) { if (navigator.serviceWorker?.controller && navigator.onLine && !e?.slow && !/failed to fetch|networkerror|load failed/i.test(e?.message || '')) __forget(); return false; }
  if (window.__old || navigator.onLine === false || !navigator.serviceWorker?.controller && !__lost(e)) return false;
  try { if (sessionStorage.healed) throw 0; sessionStorage.healed = 1; } catch { if (last) document.getElementById('boot-msg').textContent = 'The game’s files did not arrive. Check your connection, wait a minute, then reload the page.'; return false; } // once per tab
  __forget().then(() => fetch(location.pathname, { cache: 'reload' })).catch(() => {}).then(() => location.reload()); return true;
}
