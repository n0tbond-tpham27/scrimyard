// A stand-in for GitHub: the few addresses that board/run.mjs asks, and a repository to clone and push to. For tests only.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { execFileSync } from 'node:child_process';
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', ...a], { cwd, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
/** A bare repository o/r.git with the files of this game on main. */
export function repo(app, { open = true, season = 1 } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'board-')), src = root + '/src'; fs.mkdirSync(src + '/assets/robots', { recursive: true }); for (const d of ['board', 'src', 'vendor', 'server/lib', '.github']) fs.cpSync(path.join(app, d), path.join(src, d), { recursive: true }); fs.copyFileSync(app + '/package.json', src + '/package.json');
  fs.mkdirSync(src + '/assets/field', { recursive: true }); fs.copyFileSync(app + '/assets/field/field.json', src + '/assets/field/field.json'); for (const f of fs.readdirSync(app + '/assets/robots')) if (/^[\w-]+\.json$/.test(f)) fs.copyFileSync(app + '/assets/robots/' + f, src + '/assets/robots/' + f); fs.writeFileSync(src + '/assets/robots/big.lo.glb', 'x'.repeat(1000));
  fs.writeFileSync(src + '/board.json', JSON.stringify({ ...JSON.parse(fs.readFileSync(app + '/board.json')), open, season, repo: 'o/r' })); git(src, 'init', '-q'); git(src, 'checkout', '-q', '-B', 'main'); git(src, 'add', '-A'); git(src, 'commit', '-qm', 'game'); fs.mkdirSync(root + '/web/o', { recursive: true }); git(root, 'clone', '-q', '--bare', src, root + '/web/o/r.git'); git(root + '/web/o/r.git', 'config', 'uploadpack.allowFilter', 'true'); git(root + '/web/o/r.git', 'config', 'uploadpack.allowAnySHA1InWant', 'true');
  const bare = root + '/web/o/r.git'; return { root, bare, web: 'file://' + root + '/web', read: f => { try { return git(bare, 'show', 'leaderboard:' + f); } catch { return null; } }, files: () => { try { return git(bare, 'ls-tree', '-r', '--name-only', 'leaderboard').split('\n'); } catch { return []; } }, commits: () => +git(bare, 'rev-list', '--count', 'leaderboard'), git: (...a) => git(bare, ...a), gone: () => fs.rmSync(root, { recursive: true, force: true }) };
}
export async function github({ fail = () => 0 } = {}) {
  const issues = [], log = [], labels = new Set(); const srv = http.createServer((q, s) => {
    let b = ''; q.on('data', d => { b += d; }); q.on('end', () => {
      const u = new URL(q.url, 'http://x'), p = u.pathname, J = (c, o) => { s.writeHead(c, { 'content-type': 'application/json' }); s.end(c === 204 ? '' : JSON.stringify(o)); }, body = b ? JSON.parse(b) : null; log.push([q.method, p, body]); const f = fail(q.method, p, body); if (f) return J(f, { message: 'no' }); if (q.headers.authorization !== 'Bearer tok') return J(401, {}); let m;
      if (q.method === 'GET' && p === '/repos/o/r/issues') return J(200, issues.filter(x => x.state === 'open' && x.labels.some(l => l.name === u.searchParams.get('labels'))).slice(0, 50));
      if (m = /^\/repos\/o\/r\/labels(?:\/(\w+))?$/.exec(p)) { if (q.method === 'POST') { labels.add(body.name); return J(201, body); } return labels.has(m[1]) ? J(200, { name: m[1] }) : J(404, {}); }
      if (m = /^\/users\/([\w-]+)$/.exec(p)) { const x = issues.find(x => x.user.login === m[1]); return x ? J(200, { id: x.user.id }) : J(404, {}); }
      if (m = /^\/repos\/o\/r\/issues\/(\d+)(\/\w+)?$/.exec(p)) { const x = issues[m[1] - 1]; if (!x) return J(404, {}); if (!m[2]) { if (q.method === 'PATCH') Object.assign(x, body); return J(200, x); } if (m[2] === '/comments') { (x.answers ||= []).push(body.body); return J(201, {}); } if (m[2] === '/lock') { x.locked = true; return J(204); } }
      J(404, { message: 'unknown ' + p }); });
  }).listen(0); await new Promise(r => srv.on('listening', r));
  return { url: 'http://127.0.0.1:' + srv.address().port, issues, log, labels, close: () => srv.close(), post(login, id, body, o = {}) { const x = { number: issues.length + 1, title: 'Leaderboard run', body, state: 'open', labels: [{ name: 'leaderboard' }], user: { login, id, type: 'User' }, ...o }; issues.push(x); return x; } };
}
/** The body of an issue, as the form writes it. */
export const form = (code, team = '') => `### Your run\n\n${code}\n\n### FTC team number (if you like)\n\n${team || '_No response_'}`;
