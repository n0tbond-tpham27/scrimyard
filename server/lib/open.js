// Opens the accounts in the data folder. Rule: when there are accounts and they cannot be opened, the server does not start. An empty database instead would make every account look gone and every username free to take.
// The messages point to "Backups" in docs/SERVER.md. Keep both the same.
import fs from 'node:fs';
import path from 'node:path';

const BACKUP = 'put a backup back, see "Backups" in docs/SERVER.md';
const WHY = {
  damaged: `the file is damaged: ${BACKUP}`,
  locked: 'another program is using it: stop that program (a second server?), then start again',
  rights: 'this user may not read and write it: start this as the user who owns the file, or give the file and its folder to this user',
  full: 'the disk is full: make room, then start again',
  disk: 'the disk gives an error: check that it is neither full nor broken, then start again',
  newer: 'a newer version of the game wrote it: update the game, then start again',
  node: `Node.js ${process.version} is too old for it: install Node.js 22.13 or newer`,
  other: 'of an error we do not know: keep the file, and send this line to somebody who can help',
};
const SQLITE = { 3: 'rights', 5: 'locked', 6: 'locked', 8: 'rights', 10: 'disk', 11: 'damaged', 13: 'full', 14: 'rights', 23: 'rights', 26: 'damaged' }, SYSTEM = { EACCES: 'rights', EPERM: 'rights', EROFS: 'rights', EISDIR: 'rights', ENOSPC: 'full', EDQUOT: 'full', EIO: 'disk', EBUSY: 'locked' };
const stop = text => Object.assign(new Error(text), { code: 'STORE' });
const cannot = (file, why, e) => stop(`The accounts in ${file} cannot be opened, because ${WHY[why]}.${e ? ` (${e.message.replace(/\s+/g, ' ')})` : ''}`);
const wrap = (file, e) => e.code === 'STORE' ? e : cannot(file, SQLITE[e.errcode & 255] || SYSTEM[e.code] || 'other', e);
const filled = f => { try { return fs.statSync(f).size > 0; } catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return false; throw wrap(f, e); } };

export const countAccounts = s => s.kind === 'sqlite' ? s.one('SELECT COUNT(*) n FROM accounts').n : s.acc.size;

/** kind: auto, sqlite, json. make: false opens only what is there (admin.mjs), it neither starts an empty database nor takes an old one over. sqlite: for tests, how to load node:sqlite */
export async function openFolder(dir, { kind = 'auto', make = true, sqlite = () => import('node:sqlite') }, Sqlite, Json) {
  let lib = null; if (kind !== 'json') try { lib = await sqlite(); } catch {}
  if (!dir) { if (!lib && kind === 'sqlite') throw stop(`STORE=sqlite needs Node.js 22.13 or newer, this is ${process.version}.`); return lib ? new Sqlite(new lib.DatabaseSync(':memory:')) : new Json(null); }
  const db = path.join(dir, 'scrimyard.db'), log = path.join(dir, 'scrimyard.jsonl'); if (make) try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { throw wrap(dir, e); }
  const hasDb = filled(db), hasLog = filled(log);
  if (!hasDb && !hasLog) {
    if (!make) throw stop(`There are no accounts in ${dir}: set DATA_DIR to the data folder of the server.`);
    if (copies(dir)) throw stop(`${db} is missing or empty, but there are backups next to it: ${BACKUP}. To start with no accounts, move the folder "backups" away.`);
  }
  if (kind === 'json') { if (hasDb && !hasLog) throw stop(`STORE=json is set, but the accounts are in ${db}: take STORE=json away, then start again.`); return json(log, Json); }
  if (!lib) { if (hasDb) throw cannot(db, 'node'); if (kind === 'sqlite') throw stop(`STORE=sqlite needs Node.js 22.13 or newer, this is ${process.version}.`); return json(log, Json); }
  if (!make && !hasDb) return json(log, Json);
  const s = database(lib, db, Sqlite); if (!hasLog) return s;
  if (countAccounts(s) || !make) { console.error(`${log} holds accounts too. It is not used, the accounts are in scrimyard.db.`); return s; }
  try { takeOver(log, s, Json); return s; } catch (e) { s.close(); if (!hasDb) for (const x of ['', '-wal', '-shm']) fs.rmSync(db + x, { force: true }); throw e.code === 'STORE' ? e : stop(`The accounts in ${log} (from an older Node.js) could not be moved to scrimyard.db, and nothing was changed: start with STORE=json to go on with the old file. (${e.message.replace(/\s+/g, ' ')})`); }
}

function copies(dir) { try { return fs.readdirSync(path.join(dir, 'backups')).some(f => /\.(db|jsonl)$/.test(f)); } catch { return false; } }

function database(lib, file, Sqlite) {
  let db; try {
    db = new lib.DatabaseSync(file); db.exec('PRAGMA busy_timeout=3000'); const one = q => Object.values(db.prepare(q).get())[0];
    if (one('PRAGMA user_version') > 0) throw cannot(file, 'newer'); // nobody counts it up yet. A version whose database older ones must not touch does
    const ok = one('PRAGMA quick_check(1)'); if (ok !== 'ok') throw cannot(file, 'damaged', { message: ok }); // 70 ms for 120 MB
    const s = new Sqlite(db); db.exec('BEGIN IMMEDIATE; PRAGMA user_version=0; ROLLBACK'); return s; // a file that can only be read opens without a word: try to write
  } catch (e) { try { db?.close(); } catch {} throw wrap(file, e); }
}

/** A last line that was cut off is normal after a power cut. Other lines that cannot be read: a copy stays, because the file is written anew on every start. */
function json(file, Json) {
  try {
    const l = filled(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean) : [], bad = l.map(x => { try { return !Array.isArray(JSON.parse(x)); } catch { return true; } });
    if (l.length && bad.every(Boolean)) throw cannot(file, 'damaged'); if (bad.slice(0, -1).some(Boolean)) { const f = aside(file, 'damaged'); fs.copyFileSync(file, f); console.error(`${bad.filter(Boolean).length} of ${l.length} lines in ${file} are damaged and left out. The file as it was: ${f}`); }
    return new Json(file);
  } catch (e) { throw wrap(file, e); }
}
const aside = (file, what) => `${file}.${what}-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`;

/** from a server that ran on a Node.js without SQLite: all of it or nothing */
function takeOver(file, s, Json) {
  const o = json(file, Json), who = new Map(), known = ['name', 'tag', 'region', 'country', 'team', 'pass', 'salt', 'seen', 'banned', 'note', 'username', 'temp']; for (const [p, l] of o.pl) for (const m of l) who.set(m, [...who.get(m) || [], p]);
  s.tx(() => {
    for (const a of o.acc.values()) { s.addAccount(a); s.setAccount(a.id, Object.fromEntries(known.filter(k => a[k] != null).map(k => [k, a[k]]))); } for (const [h, id] of o.keys) s.addKey(h, id);
    for (const [k, r] of o.rat) { const [id, season, ...l] = k.split('|'); s.setRating(id, +season, l.join('|'), r); } for (const m of o.mat.values()) s.addMatch(m, who.get(m.id) || []);
    for (const k in o.met) s.meta(k, o.met[k]); for (const r of o.rep) s.addReport(r); for (const f of o.fr.values()) s.friend(f.a, f.b, f.ok); for (const [id, l] of o.bl) for (const x of l) s.run('INSERT OR REPLACE INTO blocks VALUES(?,?,?)', id, x, Date.now());
  });
  const old = aside(file, 'imported'); try { fs.renameSync(file, old); } catch {} console.log(`${o.acc.size} accounts moved from scrimyard.jsonl to scrimyard.db. The old file: ${old}`);
}
