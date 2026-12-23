// The simulation in a thread of its own. Messages in: {t: 'load', rapier}, {t: 'open', id, ...}, {t: 'frame', id, ...}, {t: 'close'}; out: {t: 'ready'}, {t: 'open' | 'frame', id, ...}, {t: 'err', text}.
import { Engine } from './engine.js';
let E = null, open = Promise.resolve(), id = -1; const fail = e => postMessage({ t: 'err', text: String(e?.stack || e?.message || e) }), send = (t, i, a) => postMessage({ t, id: i, ...a }, a.F ? [a.F] : []);
onmessage = ({ data: m }) => {
  if (m.t === 'frame') { if (m.id !== id || !E?.sim) return; try { send('frame', m.id, E.frame(m)); } catch (e) { fail(e); } return; }
  open = open.then(async () => {
    if (m.t === 'load') { const M = await import(m.rapier), R = M.default?.init ? M.default : M; await R.init(); try { R.__ready = true; } catch {} E = new Engine(R); postMessage({ t: 'ready' }); }
    else if (m.t === 'open') { id = -1; const a = await E.open(m); id = m.id; send('open', m.id, a); } else if (m.t === 'close' && m.id === id) { id = -1; E.close(); }
  }).catch(fail);
};
