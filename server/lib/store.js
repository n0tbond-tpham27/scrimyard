// Storage behind one small interface. SQLite through node:sqlite when this Node has it (22.5 or newer), otherwise an append-only JSON log.
import fs from 'node:fs';
import path from 'node:path';

export async function openStore(dir, { kind = 'auto' } = {}) {
  if (dir) fs.mkdirSync(dir, { recursive: true }); if (kind !== 'json') { try { const { DatabaseSync } = await import('node:sqlite'); return new SqliteStore(new DatabaseSync(dir ? path.join(dir, 'scrimyard.db') : ':memory:')); } catch (e) { if (kind === 'sqlite') throw e; } }
  return new JsonStore(dir ? path.join(dir, 'scrimyard.jsonl') : null);
}
const REC = { r: 1500, rd: 350, vol: 0.06, games: 0, wins: 0, losses: 0, ties: 0, at: 0, pts: null, shield: 0, peak: null }, MORE = { accounts: { team: 'INTEGER', country: 'TEXT', username: 'TEXT', temp: 'INTEGER DEFAULT 0' }, ratings: { pts: 'REAL', shield: 'INTEGER DEFAULT 0', peak: 'REAL' } }; // columns that came later: added to an old database on start
const FIELDS = 'r,rd,vol,games,wins,losses,ties,at,pts,shield,peak';

/* interface
   account(id) | accountByKey(hash) | accountByTag(name, tag) -> {id,name,tag,region,country,team,pass,salt,created,seen,banned,note} | null
   accountByUser(name) -> the account that signed up with this username, any case | dropKey(hash) | friend(a, b, ok): a asked b, ok = b said yes | unfriend(a, b) both directions | friends(id) -> [{id, name, ok, mine}]
   addAccount(a) | setAccount(id, patch) | addKey(hash, id) | dropKeys(id) | removeAccount(id)
   rating(id, season, ladder) -> {r,rd,vol,games,wins,losses,ties,at,pts,shield,peak} | null | setRating(id, season, ladder, rec) | ladderOf(season) -> rows
   board(season, ladder, {min, region, country, team, limit}) -> [{id,name,tag,region,country,team,...rec}], most points first | rank(season, ladder, id, min) | peaks(id) -> highest points ever
   ratings(id) -> 1v1 and 2v2 of every season [{season, ladder, ...rec}] | adoptSeason(from, to): a season from before they had years, its points moved to the ladder of eight ranks
   block(id, other, on) | blocks(id) -> [other] | stale(before) -> ids not seen since | backup(file) | since(at) -> matches
   addMatch(m, playerIds) | matches(id, limit) | matchesSince(id, at) | match(mid) | meta(k, v?) | addReport(r) | reports(limit) | close() */
class SqliteStore {
  constructor(db) {
    this.kind = 'sqlite'; this.db = db; db.exec(`PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
      CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, name TEXT NOT NULL, lname TEXT NOT NULL, tag TEXT NOT NULL, region TEXT, pass TEXT, salt TEXT, created INTEGER, seen INTEGER, banned INTEGER DEFAULT 0, note TEXT, UNIQUE(lname, tag));
      CREATE TABLE IF NOT EXISTS keys(hash TEXT PRIMARY KEY, id TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS ratings(id TEXT, season INTEGER, ladder TEXT, r REAL, rd REAL, vol REAL, games INTEGER, wins INTEGER, losses INTEGER, ties INTEGER, at INTEGER, PRIMARY KEY(id, season, ladder));
      CREATE INDEX IF NOT EXISTS board ON ratings(season, ladder, r DESC);
      CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY, at INTEGER, json TEXT); CREATE TABLE IF NOT EXISTS played(pid TEXT, mid TEXT, at INTEGER, PRIMARY KEY(pid, mid));
      CREATE TABLE IF NOT EXISTS blocks(id TEXT, other TEXT, at INTEGER, PRIMARY KEY(id, other)); CREATE INDEX IF NOT EXISTS bytime ON matches(at); CREATE INDEX IF NOT EXISTS mine ON played(pid, at);
      CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT); CREATE TABLE IF NOT EXISTS reports(at INTEGER, json TEXT);`); this.st = new Map(); for (const [t, cols] of Object.entries(MORE)) { const have = new Set(db.prepare(`PRAGMA table_info(${t})`).all().map(c => c.name)); for (const c in cols) if (!have.has(c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${cols[c]}`); }
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS byuser ON accounts(username); CREATE TABLE IF NOT EXISTS friends(a TEXT, b TEXT, ok INTEGER, at INTEGER, PRIMARY KEY(a, b)); CREATE INDEX IF NOT EXISTS asked ON friends(b)');
  }
  q(sql) { let s = this.st.get(sql); if (!s) this.st.set(sql, s = this.db.prepare(sql)); return s; }
  one(sql, ...a) { const r = this.q(sql).get(...a); return r ? { ...r } : null; } all(sql, ...a) { return this.q(sql).all(...a).map(r => ({ ...r })); } run(sql, ...a) { this.q(sql).run(...a); }
  account(id) { return this.one('SELECT * FROM accounts WHERE id=?', id); }
  accountByKey(h) { return this.one('SELECT a.* FROM keys k JOIN accounts a ON a.id=k.id WHERE k.hash=?', h); }
  accountByTag(n, t) { return this.one('SELECT * FROM accounts WHERE lname=? AND tag=?', n.toLowerCase(), t); }
  accountByUser(n) { return this.one('SELECT * FROM accounts WHERE username=?', n.toLowerCase()); } dropKey(h) { this.run('DELETE FROM keys WHERE hash=?', h); }
  friend(a, b, ok) { this.run('INSERT OR REPLACE INTO friends VALUES(?,?,?,?)', a, b, ok ? 1 : 0, Date.now()); } unfriend(a, b) { this.run('DELETE FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)', a, b, b, a); }
  friends(id) { return this.all('SELECT f.a, f.ok, a.id, a.name FROM friends f JOIN accounts a ON a.id = CASE WHEN f.a=? THEN f.b ELSE f.a END WHERE f.a=? OR f.b=?', id, id, id).map(r => ({ id: r.id, name: r.name, ok: !!r.ok, mine: r.a === id })); }
  addAccount(a) { this.run('INSERT INTO accounts(id,name,lname,tag,region,created,seen) VALUES(?,?,?,?,?,?,?)', a.id, a.name, a.name.toLowerCase(), a.tag, a.region ?? null, a.created, a.created); }
  setAccount(id, p) { for (const k of Object.keys(p)) { if (!['name', 'tag', 'region', 'country', 'team', 'pass', 'salt', 'seen', 'banned', 'note', 'username', 'temp'].includes(k)) throw new Error('field ' + k); this.run(`UPDATE accounts SET ${k}=? WHERE id=?`, p[k] ?? null, id); if (k === 'name') this.run('UPDATE accounts SET lname=? WHERE id=?', p.name.toLowerCase(), id); } }
  addKey(h, id) { this.run('INSERT OR REPLACE INTO keys VALUES(?,?)', h, id); } dropKeys(id) { this.run('DELETE FROM keys WHERE id=?', id); }
  /** all of it or nothing */
  tx(f) { this.db.exec('BEGIN IMMEDIATE'); try { f(); this.db.exec('COMMIT'); } catch (e) { try { this.db.exec('ROLLBACK'); } catch {} throw e; } }
  removeAccount(id) { for (const t of ['keys', 'accounts', 'ratings']) this.run(`DELETE FROM ${t} WHERE id=?`, id); this.run('DELETE FROM blocks WHERE id=? OR other=?', id, id); this.run('DELETE FROM friends WHERE a=? OR b=?', id, id); const mine = this.all('SELECT m.id, m.json FROM played p JOIN matches m ON m.id=p.mid WHERE p.pid=?', id); this.run('DELETE FROM played WHERE pid=?', id); for (const m of mine) this.run('UPDATE matches SET json=? WHERE id=?', JSON.stringify(anonymous(JSON.parse(m.json), id)), m.id); }
  rating(id, s, l) { return this.one(`SELECT ${FIELDS} FROM ratings WHERE id=? AND season=? AND ladder=?`, id, s, l); }
  setRating(id, s, l, x) { x = { ...REC, ...x }; this.run(`INSERT OR REPLACE INTO ratings(id,season,ladder,${FIELDS}) VALUES(${Array(14).fill('?').join()})`, id, s, l, ...FIELDS.split(',').map(k => x[k])); }
  ratings(id) { return this.all(`SELECT season, ladder, ${FIELDS} FROM ratings WHERE id=? AND ladder IN ('r1','r2')`, id); }
  adoptSeason(from, to) { this.run("UPDATE OR IGNORE ratings SET season=?, pts=MAX(0,ROUND(pts*4/3.0-100)), peak=MAX(0,ROUND(peak*4/3.0-100)) WHERE season=? AND (ladder LIKE 'r1%' OR ladder LIKE 'r2%')", to, from); }
  peaks(id) { return this.one('SELECT MAX(peak) p FROM ratings WHERE id=?', id).p; }
  block(id, other, on) { if (on) this.run('INSERT OR REPLACE INTO blocks VALUES(?,?,?)', id, other, Date.now()); else this.run('DELETE FROM blocks WHERE id=? AND other=?', id, other); } blocks(id) { return this.all('SELECT other FROM blocks WHERE id=?', id).map(r => r.other); }
  stale(before) { return this.all('SELECT id FROM accounts WHERE seen<? AND banned=0', before).map(r => r.id); } backup(file) { this.db.exec(`VACUUM INTO '${file.replaceAll("'", "''")}'`); } since(at) { return this.all('SELECT json FROM matches WHERE at>=? ORDER BY at', at).map(r => JSON.parse(r.json)); }
  board(s, l, { min = 5, region = null, country = null, team = null, limit = 100 } = {}) { return this.all(`SELECT a.id,a.name,a.tag,a.region,a.country,a.team,r.r,r.rd,r.vol,r.games,r.wins,r.losses,r.ties,r.pts,r.peak,r.at FROM ratings r JOIN accounts a ON a.id=r.id WHERE r.season=? AND r.ladder=? AND r.games>=? AND a.banned=0 AND (? IS NULL OR a.region=?) AND (? IS NULL OR a.country=?) AND (? IS NULL OR a.team=?) ORDER BY COALESCE(r.pts,r.r) DESC LIMIT ?`, s, l, min, region, region, country, country, team, team, limit); }
  rank(s, l, id, min = 5) { const me = this.rating(id, s, l); return me && me.games >= min ? this.one('SELECT COUNT(*) n FROM ratings r JOIN accounts a ON a.id=r.id WHERE season=? AND ladder=? AND games>=? AND banned=0 AND COALESCE(r.pts,r.r)>?', s, l, min, me.pts ?? me.r).n + 1 : null; }
  addMatch(m, ids) { this.run('INSERT OR REPLACE INTO matches VALUES(?,?,?)', m.id, m.at, JSON.stringify(m)); for (const p of ids) this.run('INSERT OR REPLACE INTO played VALUES(?,?,?)', p, m.id, m.at); }
  matches(id, limit = 30) { return this.all('SELECT m.json FROM played p JOIN matches m ON m.id=p.mid WHERE p.pid=? ORDER BY p.at DESC LIMIT ?', id, limit).map(r => JSON.parse(r.json)); }
  matchesSince(id, at) { return this.all('SELECT m.json FROM played p JOIN matches m ON m.id=p.mid WHERE p.pid=? AND p.at>=?', id, at).map(r => JSON.parse(r.json)); }
  match(id) { const r = this.one('SELECT json FROM matches WHERE id=?', id); return r && JSON.parse(r.json); }
  meta(k, v) { if (v !== undefined) this.run('INSERT OR REPLACE INTO meta VALUES(?,?)', k, JSON.stringify(v)); const r = this.one('SELECT v FROM meta WHERE k=?', k); return r ? JSON.parse(r.v) : null; }
  addReport(r) { this.run('INSERT INTO reports VALUES(?,?)', r.at, JSON.stringify(r)); } reports(n = 50) { return this.all('SELECT json FROM reports ORDER BY at DESC LIMIT ?', n).map(r => JSON.parse(r.json)); }
  close() { this.st.clear(); this.db.close(); }
}
export const anonymous = (m, id) => ({ ...m, players: m.players.map(p => p.id === id ? { ...p, id: null, name: 'Deleted driver', tag: '' } : p) });

/** Everything in memory, every change one line in a file. The file is rewritten on start. Fine for a LAN, use SQLite for a public server. */
class JsonStore {
  constructor(file) {
    this.kind = 'json'; this.file = file; Object.assign(this, { acc: new Map(), keys: new Map(), rat: new Map(), mat: new Map(), pl: new Map(), met: {}, rep: [], bl: new Map(), fr: new Map() });
    if (file && fs.existsSync(file)) { for (const l of fs.readFileSync(file, 'utf8').split('\n')) if (l) { try { const [op, ...a] = JSON.parse(l); this['_' + op](...a); } catch {} } this.compact(); } // a half-written last line is skipped
  }
  compact() { const L = []; for (const a of this.acc.values()) L.push(['acc', a]); for (const [h, i] of this.keys) L.push(['key', h, i]); for (const [k, v] of this.rat) L.push(['rat', k, v]); for (const m of this.mat.values()) L.push(['mat', m, [...this.pl].filter(([, l]) => l.includes(m.id)).map(([p]) => p)]); for (const k in this.met) L.push(['met', k, this.met[k]]); for (const r of this.rep) L.push(['rep', r]); for (const [k, l] of this.bl) for (const o of l) L.push(['blo', k, o, true]); for (const f of this.fr.values()) L.push(['fri', f.a, f.b, f.ok]); fs.writeFileSync(this.file + '.tmp', L.map(x => JSON.stringify(x)).join('\n') + '\n'); fs.renameSync(this.file + '.tmp', this.file); }
  log(op, ...a) { this['_' + op](...a); if (this.file) fs.appendFileSync(this.file, JSON.stringify([op, ...a]) + '\n'); }
  _acc(a) { this.acc.set(a.id, a); } _key(h, i) { this.keys.set(h, i); } _rat(k, v) { this.rat.set(k, v); } _met(k, v) { this.met[k] = v; } _rep(r) { this.rep.push(r); } _blo(i, o, on) { const l = this.bl.get(i) || new Set(); if (on) l.add(o); else l.delete(o); this.bl.set(i, l); } _mat(m, ids) { this.mat.set(m.id, m); for (const p of ids) { const l = this.pl.get(p) || []; if (!l.includes(m.id)) l.push(m.id); this.pl.set(p, l); } }
  _fri(a, b, ok) { this.fr.set(a + '|' + b, { a, b, ok }); } _unf(a, b) { this.fr.delete(a + '|' + b); this.fr.delete(b + '|' + a); } _nokey(h) { this.keys.delete(h); }
  accountByUser(n) { n = n.toLowerCase(); for (const a of this.acc.values()) if (a.username === n) return { ...a }; return null; } dropKey(h) { this.log('nokey', h); }
  friend(a, b, ok) { this.log('fri', a, b, !!ok); } unfriend(a, b) { this.log('unf', a, b); }
  friends(id) { const o = []; for (const f of this.fr.values()) if (f.a === id || f.b === id) { const x = this.acc.get(f.a === id ? f.b : f.a); if (x) o.push({ id: x.id, name: x.name, ok: f.ok, mine: f.a === id }); } return o; }
  tx(f) { f(); }
  _nokeys(id) { for (const [h, i] of this.keys) if (i === id) this.keys.delete(h); }
  _del(id) { this._nokeys(id); this.bl.delete(id); for (const l of this.bl.values()) l.delete(id); for (const [k, f] of this.fr) if (f.a === id || f.b === id) this.fr.delete(k); this.acc.delete(id); this.pl.delete(id); for (const k of this.rat.keys()) if (k.startsWith(id + '|')) this.rat.delete(k); for (const [k, m] of this.mat) if (m.players.some(p => p.id === id)) this.mat.set(k, anonymous(m, id)); }
  account(id) { const a = this.acc.get(id); return a ? { ...a } : null; } accountByKey(h) { return this.account(this.keys.get(h)); } accountByTag(n, t) { for (const a of this.acc.values()) if (a.tag === t && a.name.toLowerCase() === n.toLowerCase()) return { ...a }; return null; }
  addAccount(a) { if (this.accountByTag(a.name, a.tag)) throw new Error('UNIQUE'); this.log('acc', { region: null, pass: null, salt: null, banned: 0, note: null, seen: a.created, ...a }); } setAccount(id, p) { this.log('acc', { ...this.acc.get(id), ...p }); } addKey(h, i) { this.log('key', h, i); } dropKeys(id) { this.log('nokeys', id); } removeAccount(id) { this.log('del', id); if (this.file) this.compact(); }
  rating(id, s, l) { const r = this.rat.get(`${id}|${s}|${l}`); return r ? { ...r } : null; } setRating(id, s, l, x) { this.log('rat', `${id}|${s}|${l}`, { ...REC, ...x }); }
  rows(s, l, min) { const e = `|${s}|${l}`, o = []; for (const [k, v] of this.rat) if (k.endsWith(e) && v.games >= min) { const a = this.acc.get(k.slice(0, -e.length)); if (a && !a.banned) o.push({ id: a.id, name: a.name, tag: a.tag, region: a.region ?? null, country: a.country ?? null, team: a.team ?? null, ...v }); } return o.sort((a, b) => (b.pts ?? b.r) - (a.pts ?? a.r)); }
  ratings(id) { const o = []; for (const [k, v] of this.rat) { const [i, s, l] = k.split('|'); if (i === id && (l === 'r1' || l === 'r2')) o.push({ season: +s, ladder: l, ...v }); } return o; }
  _ado(from, to) { const up = p => p == null ? null : Math.max(0, Math.round(p * 4 / 3 - 100)); for (const [k, v] of [...this.rat]) { const [i, s, l] = k.split('|'), n = `${i}|${to}|${l}`; if (+s === from && /^r[12]/.test(l) && !this.rat.has(n)) { this.rat.delete(k); this.rat.set(n, { ...v, pts: up(v.pts), peak: up(v.peak) }); } } }
  adoptSeason(from, to) { this.log('ado', from, to); }
  peaks(id) { let p = null; for (const [k, v] of this.rat) if (k.startsWith(id + '|') && v.peak != null) p = Math.max(p ?? 0, v.peak); return p; } block(i, o, on) { this.log('blo', i, o, !!on); } blocks(i) { return [...this.bl.get(i) || []]; } stale(t) { return [...this.acc.values()].filter(a => a.seen < t && !a.banned).map(a => a.id); } backup(f) { if (this.file) fs.copyFileSync(this.file, f); } since(t) { return [...this.mat.values()].filter(m => m.at >= t).sort((a, b) => a.at - b.at); }
  board(s, l, { min = 5, region = null, country = null, team = null, limit = 100 } = {}) { return this.rows(s, l, min).filter(r => (!region || r.region === region) && (!country || r.country === country) && (!team || r.team === team)).slice(0, limit); } rank(s, l, id, min = 5) { const i = this.rows(s, l, min).findIndex(r => r.id === id); return i < 0 ? null : i + 1; }
  addMatch(m, ids) { this.log('mat', m, ids); } matches(id, n = 30) { return (this.pl.get(id) || []).slice(-n).reverse().map(i => this.mat.get(i)).filter(Boolean); } matchesSince(id, at) { return (this.pl.get(id) || []).map(i => this.mat.get(i)).filter(m => m && m.at >= at); } match(id) { return this.mat.get(id) || null; }
  meta(k, v) { if (v !== undefined) this.log('met', k, v); return this.met[k] ?? null; } addReport(r) { this.log('rep', r); } reports(n = 50) { return this.rep.slice(-n).reverse(); } close() {}
}
