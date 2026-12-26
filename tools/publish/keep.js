// At the end of the published page: when the game is up, the service worker (sw.js) keeps this version on the device, so that the next visit starts at once and without a connection.
(() => {
  const sw = navigator.serviceWorker, wanted = !document.querySelector('#files[data-keep]'), version = __VERSION__;
  if (!sw || !wanted) { if (sw) __forget(); return; }
  if (/test-/.test(location.hash) || document.querySelector('meta[name=scrimyard-server]')) return;
  let n = 0, up = 0;
  const wait = async () => {
    if (!up && window.__game?.ready) { up = 1; sw.controller?.postMessage({ started: 1 }); n = 0; return setTimeout(wait, 3000); }
    if (!up || __game.app.busy) return ++n < 3000 && setTimeout(wait, up ? 500 : 100); // not while a match loads
    try { if (sessionStorage.healed) return delete sessionStorage.healed; } catch { return; }
    try {
      const reg = await sw.register('./sw.js', { updateViaCache: 'none' }), w = reg.active || await sw.ready.then(r => r.active);
      const tell = () => w.postMessage({ up: version, used: performance.getEntriesByType('resource').map(r => r.name.slice(new URL('./', location.href).href.length)).filter(p => /^live\/(models\/|\w+\/vi\.js$)/.test(p)) }); // which models and which language: those are kept as well
      sw.addEventListener('message', e => { window.__kept = e.data; }); sw.startMessages(); tell(); setTimeout(tell, 90000); document.addEventListener('visibilitychange', () => document.hidden && tell());
    } catch (e) { console.info('no copy kept:', e.message); }
  };
  wait();
})();
