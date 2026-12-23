// Keeps an online room alive while the page is not in front: the host's match goes on in a hidden tab, phones do not fall asleep during a match, and whoever comes back asks for the line at once.
// It cannot help when the device itself sleeps or a phone browser stops the whole page: then the match waits for the host, 30 s at most (HOST_SILENT in net/session.js).
let stop = null;
export function awake(app, S) {
  stop?.(); let w = null, lock = null, last = 0, n = 0; const off = [], on = (t, k, f) => { t.addEventListener(k, f); off.push(() => t.removeEventListener(k, f)); };
  const play = () => S.isHost && S.game && app.session?.online === S.game && app.screen === 'play' ? app.session : null;
  const turn = () => { const t = performance.now(), dt = Math.min(.1, (t - last) / 1000); last = t; if (!document.hidden) return; if (++n % 6 === 0) S.tick(); const s = play(); if (s && !s.paused) try { s.step(dt); } catch (e) { console.error(e); } };
  const ticker = go => { if (go && !w) try { w = new Worker(new URL('../../net/p2p/ticker.js', import.meta.url), { type: 'module' }); w.onmessage = () => { try { turn(); } finally { w?.postMessage('ok'); } }; w.onerror = () => { w = null; }; } catch { w = null; } last = performance.now(); w?.postMessage(go ? 16 : 0); };
  const hold = async () => { if (document.hidden || lock || !S.game) return; try { lock = await navigator.wakeLock?.request('screen') || null; lock?.addEventListener('release', () => { lock = null; }); } catch { lock = null; } };
  on(document, 'visibilitychange', () => { if (document.hidden) { if (S.isHost) ticker(true); } else { ticker(false); S.p2p.wake(); hold(); } }); on(window, 'pageshow', e => e.persisted && S.p2p.wake()); on(window, 'online', () => S.p2p.wake());
  on(window, 'pagehide', () => { if (S.isHost) { S.save(); S.p2p.pause(); } }); off.push(S.on('start', hold), S.on('closed', () => stop === end && end()));
  const end = () => { if (stop === end) stop = null; off.forEach(f => f()); w?.terminate(); lock?.release().catch(() => {}); }; stop = end; return end;
}
