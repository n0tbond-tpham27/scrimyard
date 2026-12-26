// node --test test/files.test.mjs   Which files a stranger can ask for: only those of the game, on every system.
import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process';
import { inside, find } from '../lib/files.js'; import { webHandler } from '../lib/web.js'; import { ROOT } from '../lib/content.js';
const DIRS = ['src', 'vendor', 'assets', 'server/fonts'], FILES = ['board.json'], SYSTEMS = [[path.win32, 'C:\\Users\\x\\scrimyard\\'], [path.win32, '\\\\pc\\share\\scrimyard'], [path.posix, '/home/x/scrimyard/']];
const walk = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap(e => e.name.startsWith('.') ? [] : e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]);
/** The path as it is sent, without the clean-up that fetch does */
const ask = (port, p) => new Promise((ok, no) => http.get({ port, host: '127.0.0.1', path: p, agent: false }, r => { const l = []; r.on('data', d => l.push(d)); r.on('end', () => ok({ code: r.statusCode, body: Buffer.concat(l) })); }).on('error', no));
const BAD = ['src/a%5c..%5c..%5cserver%5cdata%5cscrimyard.db', 'src/%5c..%5c..%5cserver/data/scrimyard.db', 'src%5c..%5cserver%5cdata%5cscrimyard.db', 'server/fonts/a%5c..%5c..%5cdata%5cscrimyard.db', 'server/fonts/..%5cdata%5cscrimyard.db', 'src/a%5c..%5c..%5c.git%5cconfig', 'src/a%5c..%5c..%5c..%5cother.txt', 'src/..%2fserver/data/scrimyard.db', 'src/ui%2f..%2f..%2f.git/config',
  'src/..%20/server/data/scrimyard.db', 'src/.../x', 'src/.git/config', 'src/C:/Windows/win.ini', 'src/main.js:Zone.Identifier', 'src/main.js::$DATA', 'src/main.js%00.png', 'src/main.js.', 'src/main.js%20', 'src./main.js', 'assets/robots/LAMBDA~1.JSO', 'src//main.js', 'src/', 'src', '', 'SRC/main.js', 'board.json/', 'Board.json', 'server/data/scrimyard.db', 'server/index.js', 'server/fonts', '.git/config', 'package.json', '%5c%5cpc%5cshare%5cx', '/etc/passwd', 'C:%5cWindows%5cwin.ini'];
test('Windows, Mac and Linux paths: nothing outside the folders of the game', () => {
  for (const [p, root] of SYSTEMS) for (const b of BAD) assert.equal(inside(p, root, DIRS, FILES, decodeURIComponent(b)), null, `${root} ${b}`);
});
test('every file of the game is still found, with the rules of every system', () => {
  const all = [...DIRS.flatMap(walk), ...FILES]; assert.ok(all.length > 300);
  for (const f of all) { for (const [p, root] of SYSTEMS) assert.equal(inside(p, root, DIRS, FILES, f)?.file, p.resolve(root, f), f); assert.equal(find(ROOT, DIRS, FILES, f), path.join(ROOT, f), f); }
});
test('a link that leads out of a folder is not followed, a wrong capital is not a second name', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sy-files-')); t.after(() => fs.rmSync(dir, { recursive: true })); for (const d of ['real/src/ui', 'real/server/data']) fs.mkdirSync(path.join(dir, d), { recursive: true }); fs.writeFileSync(path.join(dir, 'real/server/data/db'), 'secret'); fs.writeFileSync(path.join(dir, 'real/src/ui/a.js'), '1');
  try { fs.symlinkSync(path.join(dir, 'real/server/data'), path.join(dir, 'real/src/out'), 'junction'); fs.symlinkSync(path.join(dir, 'real/server/data/db'), path.join(dir, 'real/src/db')); fs.symlinkSync(path.join(dir, 'real'), path.join(dir, 'game'), 'junction'); } catch (e) { return t.skip('no links here: ' + e.code); }
  const real = path.join(dir, 'real'), game = path.join(dir, 'game'); assert.equal(find(real, ['src'], [], 'src/out/db'), null); assert.equal(find(real, ['src'], [], 'src/db'), null); assert.equal(find(real, ['src'], [], 'src/ui/A.js'), null); assert.equal(find(real, ['src'], [], 'src/ui/none.js'), null);
  assert.equal(find(real, ['src'], [], 'src/ui/a.js'), path.join(real, 'src/ui/a.js')); assert.equal(find(game, ['src'], [], 'src/ui/a.js'), path.join(game, 'src/ui/a.js'), 'the whole game may lie behind a link');
});
test('over http: every file of the page comes, private ones never', async () => {
  const srv = http.createServer(webHandler({ build: 't', urls: [], status: () => ({}) })); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const { port } = srv.address();
  try { for (const f of [...DIRS.flatMap(walk), ...FILES]) { const r = await ask(port, '/' + f); assert.equal(r.code, 200, f); if (!f.endsWith('lambdabot.json')) assert.ok(r.body.equals(fs.readFileSync(path.join(ROOT, f))), f); }
    for (const b of BAD.filter(Boolean)) { const r = await ask(port, '/' + b); assert.equal(r.code, 404, b); } assert.equal((await ask(port, '/')).code, 200); } finally { srv.closeAllConnections(); srv.close(); }
});
test('play.mjs on a developer\'s computer gives neither .git nor the database', async () => {
  const s = http.createServer(); await new Promise(r => s.listen(0, '127.0.0.1', r)); const { port } = s.address(); await new Promise(r => s.close(r));
  const p = spawn(process.execPath, [path.join(ROOT, 'play.mjs'), String(port)], { env: { ...process.env, NO_OPEN: '1' } }); try { await new Promise((ok, no) => { p.stdout.once('data', ok); p.once('exit', no); });
    for (const f of ['', 'src/main.js', 'src/ui/style.css?v=1', 'vendor/rapier.mjs', 'assets/robots/index.json', 'board.json', 'index.html', 'src/page.html']) assert.equal((await ask(port, '/' + f)).code, 200, f);
    for (const f of ['.gitignore', '.git', '.git/config', '.github/workflows/leaderboard.yml', 'server/data/scrimyard.db', 'SERVER/data/scrimyard.db', 'src/a%5c..%5c..%5c.gitignore', 'src/..%2f.gitignore', '..%2f', '%00', 'src']) assert.equal((await ask(port, '/' + f)).code, 404, f); } finally { p.kill(); }
});
