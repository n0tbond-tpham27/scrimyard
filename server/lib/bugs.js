// Bug reports sent by the game: one text file each in <data>/bugs, never served. The newest BUG_KEEP stay, those marked done go first. Read with `npm run admin -- bugs`.
import fs from 'node:fs'; import path from 'node:path'; import { randomBytes } from 'node:crypto';
import { unpack, MAX_TEXT } from '../../src/report/code.js';

const PER_WINDOW = 5, WINDOW = 600e3, PER_DAY = 20, DAY = 864e5, FILE = /^([0-9a-z]{9}-[0-9a-f]{6})(\.done)?\.txt$/;
export class Bugs {
  constructor(dir, { keep = 200 } = {}) { this.dir = dir ? path.join(dir, 'bugs') : null; this.keep = keep >= 1 ? Math.floor(keep) : 200; this.hits = new Map(); this.busy = 0; this.mem = new Map(); }
  /** newest first: {id, done, file} */
  list() { let l; try { l = this.dir ? fs.readdirSync(this.dir) : [...this.mem.keys()]; } catch { l = []; } return l.map(f => ({ f, m: FILE.exec(f) })).filter(x => x.m).map(x => ({ id: x.m[1], done: !!x.m[2], file: x.f })).sort((a, b) => b.id.localeCompare(a.id)); }
  read(id) { const x = this.list().find(x => x.id === id); return x ? this.dir ? fs.readFileSync(path.join(this.dir, x.file), 'utf8') : this.mem.get(x.file) : null; }
  done(id) { const x = this.list().find(x => x.id === id); if (!x) return false; if (!x.done) { if (this.dir) fs.renameSync(path.join(this.dir, x.file), path.join(this.dir, id + '.done.txt')); else { this.mem.set(id + '.done.txt', this.mem.get(x.file)); this.mem.delete(x.file); } } return true; }
  prune() { const l = this.list(); if (l.length <= this.keep) return; for (const x of l.sort((a, b) => a.done - b.done || b.id.localeCompare(a.id)).slice(this.keep)) if (this.dir) fs.rmSync(path.join(this.dir, x.file), { force: true }); else this.mem.delete(x.file); }
  /** 0 = may send. Counts every try, also a refused report: reading one costs time. */
  limit(ip, now = Date.now()) { for (const [k, t] of this.hits) if (now - t.at(-1) > DAY) this.hits.delete(k); const h = (this.hits.get(ip) || []).filter(t => now - t < DAY); if (h.length >= PER_DAY || h.filter(t => now - t < WINDOW).length >= PER_WINDOW || this.busy >= 4) return 429; h.push(now); this.hits.set(ip, h); return 0; }
  /** -> {code: 200 saved | 400 not a report | 413 too long, id} */
  async add(text, now = Date.now()) {
    if (text.length > MAX_TEXT) return { code: 413 };
    this.busy++; try { await unpack(text); } catch { return { code: 400 }; } finally { this.busy--; }
    const id = now.toString(36).padStart(9, '0') + '-' + randomBytes(3).toString('hex'), m = /BR1\.[\w-]+\.\w+\./.exec(text.replace(/\s+/g, ''))[0];
    if (this.dir) { fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 }); fs.writeFileSync(path.join(this.dir, id + '.txt'), m, { mode: 0o600 }); } else this.mem.set(id + '.txt', m);
    this.prune(); return { code: 200, id };
  }
}
/** POST api/bugs: text, only from our own pages */
export function bugPost(q, s, send, bugs, ipOf) {
  const say = (code, o = {}) => send(q, s, code, 'application/json', JSON.stringify({ ok: code === 200, ...o }), { 'cache-control': 'no-store' });
  let own = false; try { own = !q.headers.origin || new URL(q.headers.origin).host === q.headers.host; } catch {}
  if (!own) return say(403); if (!/^text\/plain/.test(q.headers['content-type'] || '')) return say(415);
  const no = bugs.limit(ipOf(q)); if (no) { q.resume(); return say(no); }
  let t = '', n = 0; q.setEncoding('utf8'); q.on('error', () => {}); q.on('data', d => { n += d.length; if (n <= MAX_TEXT) t += d; });
  q.on('end', () => { if (n > MAX_TEXT) return say(413); bugs.add(t).then(r => say(r.code, r.id ? { id: r.id } : {})).catch(e => { console.error('bug report', e); say(500); }); });
}
