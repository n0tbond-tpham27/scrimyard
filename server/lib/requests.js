// Robots sent in with the "Add your robot" form: one JSON line each in <data>/robot-requests.jsonl. Read them with `npm run admin -- robots`.
import fs from 'node:fs'; import path from 'node:path'; import { randomBytes } from 'node:crypto';
const MAX = { team: 80, robot: 60, cad: 300, site: 300, credit: 120, reply: 120, notes: 1200 }, NEED = ['team', 'robot', 'cad', 'reply'], KEEP = 2000, PER_HOUR = 5;
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, n), link = s => { try { return /^https?:$/.test(new URL(s).protocol); } catch { return false; } };
export function parseRequest(o) { if (!o || typeof o !== 'object' || o.own !== true) return null; const r = {}; for (const k in MAX) r[k] = clean(o[k], MAX[k]); if (NEED.some(k => !r[k]) || !link(r.cad) || r.site && !link(r.site)) return null; r.posts = o.posts === true; return r; }
export class Requests {
  constructor(dir) { this.file = dir ? path.join(dir, 'robot-requests.jsonl') : null; this.mem = []; this.hits = new Map(); }
  list() { if (!this.file) return this.mem; try { return fs.readFileSync(this.file, 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch { return []; } }
  /** -> 200 saved, 400 not valid, 429 too many, 507 full */
  add(o, ip, now = Date.now()) { const r = parseRequest(o); if (!r) return 400; for (const [k, t] of this.hits) if (now - t.at(-1) > 3600e3) this.hits.delete(k); const h = (this.hits.get(ip) || []).filter(t => now - t < 3600e3); if (h.length >= PER_HOUR) return 429; if (this.list().length >= KEEP) return 507;
    h.push(now); this.hits.set(ip, h); const row = { id: randomBytes(4).toString('hex'), at: now, ...r }; if (this.file) fs.appendFileSync(this.file, JSON.stringify(row) + '\n', { mode: 0o600 }); else this.mem.push(row); return 200; }
  remove(id) { const l = this.list(), k = l.filter(r => r.id !== id); if (k.length === l.length) return false; if (this.file) { fs.writeFileSync(this.file + '.tmp', k.map(r => JSON.stringify(r) + '\n').join(''), { mode: 0o600 }); fs.renameSync(this.file + '.tmp', this.file); } else this.mem = k; return true; }
}
