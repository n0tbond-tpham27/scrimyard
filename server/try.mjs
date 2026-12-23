// Does this version start, and does a match begin? Used by deploy/update.sh before a new version goes into service. Own port, no storage, a few seconds.
import { startServer } from './index.js';
const give = setTimeout(() => { console.error('took too long'); process.exit(1); }, 90000);
try {
  const s = await startServer({ port: 0, host: '127.0.0.1', dir: null, quiet: true, workers: 1, cert: null, key: null }), r = await fetch(`http://127.0.0.1:${s.port}/api/online`); if (!r.ok || !(await r.json()).wire) throw new Error('no answer');
  const ids = s.hub.content.ids, end = new Promise((ok, no) => { const f = s.hub.fromPool.bind(s.hub); s.hub.fromPool = m => { if (m.id !== 'try') return f(m); if (m.k === 's') ok(); if (m.k === 'end') no(new Error('the match ended: ' + m.x.result.aborted)); }; }); s.pool.start('try', { id: 'try', m: 1, seed: 1, mode: 'match', options: {}, robots: [{ robot: ids[0], variant: '', alliance: 'red', slot: 1, human: true, level: 'regional', auto: '' }, { robot: ids.at(-1), variant: '', alliance: 'blue', slot: 1, human: true, level: 'regional', auto: '' }] }); await end; await s.close(); clearTimeout(give); process.exit(0);
} catch (e) { console.error(e); process.exit(1); }
