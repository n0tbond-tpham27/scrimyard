// Does this version start, open the accounts, and does a match begin? Used by deploy/update.sh before a new version goes into service. Own port, a copy of the accounts, a few seconds.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { startServer } from './index.js';
/** the copy the new version may open and change. A database that cannot even be copied is not the fault of the new version: it is left out */
async function copyOfAccounts(dir) {
  const db = dir && process.env.STORE !== 'json' && path.join(dir, 'scrimyard.db'); if (!db || !fs.existsSync(db)) return null;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sy-try-')); process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
  try { const { DatabaseSync } = await import('node:sqlite'), d = new DatabaseSync(db); try { d.exec(`VACUUM INTO '${path.join(tmp, 'scrimyard.db').replaceAll("'", "''")}'`); } finally { d.close(); } return tmp; }
  catch (e) { console.error(`The accounts could not be copied, so they are not tried. (${e.message})`); return null; }
}
const give = setTimeout(() => { console.error('took too long'); process.exit(1); }, 90000);
try {
  const s = await startServer({ port: 0, host: '127.0.0.1', dir: await copyOfAccounts(process.env.DATA_DIR), quiet: true, workers: 1, cert: null, key: null }), r = await fetch(`http://127.0.0.1:${s.port}/api/online`); if (!r.ok || !(await r.json()).wire) throw new Error('no answer');
  const ids = s.hub.content.ids, end = new Promise((ok, no) => { const f = s.hub.fromPool.bind(s.hub); s.hub.fromPool = m => { if (m.id !== 'try') return f(m); if (m.k === 's') ok(); if (m.k === 'end') no(new Error('the match ended: ' + m.x.result.aborted)); }; }); s.pool.start('try', { id: 'try', m: 1, seed: 1, mode: 'match', options: {}, robots: [{ robot: ids[0], variant: '', alliance: 'red', slot: 1, human: true, level: 'regional', auto: '' }, { robot: ids.at(-1), variant: '', alliance: 'blue', slot: 1, human: true, level: 'regional', auto: '' }] }); await end; await s.close(); clearTimeout(give); process.exit(0);
} catch (e) { console.error(e.code === 'STORE' ? e.message : e); process.exit(1); }
