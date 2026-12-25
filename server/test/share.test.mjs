// The ways to be a host without a rented machine: a tunnel (with a stand-in for cloudflared) and the folder for a USB stick, started like a double click does it.
import { once } from 'node:events';
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const HERE = fileURLToPath(new URL('../', import.meta.url)), sleep = ms => new Promise(r => setTimeout(r, ms)), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sy-share-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const go = (cmd, args, env, cwd) => { const p = spawn(cmd, args, { cwd, env: { ...process.env, DATA_DIR: '', WORKERS: '1', ...env } }); p.out = ''; for (const s of [p.stdout, p.stderr]) s.on('data', d => { p.out += d; }); return p; }, saw = async (p, re, ms = 60000) => { for (const t = Date.now(); Date.now() - t < ms;) { const m = re.exec(p.out); if (m) return m; await sleep(50); } throw new Error('did not say ' + re + ':\n' + p.out); };
test('share: prints the address of the tunnel, listens only on this computer, ends with it', { skip: process.platform === 'win32' }, async () => {
  const bin = path.join(tmp, 'cloudflared'); fs.writeFileSync(bin, '#!/bin/sh\necho "args $@"\necho "INF |  https://some-words-here.trycloudflare.com  |" >&2\nexec sleep 60\n', { mode: 0o755 }); const p = go(process.execPath, ['share.mjs'], { CLOUDFLARED: bin, PORT: '0', DATA_DIR: path.join(tmp, 'd1') }, HERE); await saw(p, /Send this to your friends[^]*https:\/\/some-words-here\.trycloudflare\.com/); assert.match(p.out, /Up to \d+ match/); const done = new Promise(r => p.on('exit', r)); p.kill('SIGINT'); assert.equal(await done, 0);
  const q = go(process.execPath, ['share.mjs'], { CLOUDFLARED: '/nowhere/cloudflared', PORT: '0', DATA_DIR: path.join(tmp, 'd2') }, HERE), code = new Promise(r => q.on('exit', r)); await saw(q, /"cloudflared" is missing/); assert.equal(await code, 1);
});
test('bundle: the folder starts by itself and serves the game', { skip: process.platform === 'win32' }, async () => {
  const out = path.join(tmp, 'host'); execFileSync(process.execPath, ['bundle.mjs', out], { cwd: HERE }); for (const f of ['READ ME FIRST.txt', 'start-windows.bat', 'start-mac.command', 'server/node_modules/ws/package.json']) assert.ok(fs.existsSync(path.join(out, f)), f); assert.ok(!fs.existsSync(path.join(out, 'server/test'))); assert.match(fs.readFileSync(path.join(out, 'start-windows.bat'), 'latin1'), /\r\n/);
  const none = path.join(tmp, 'bin'), opened = path.join(tmp, 'opened');
  fs.mkdirSync(none);
  for (const c of ['open', 'xdg-open']) fs.writeFileSync(path.join(none, c), `#!/bin/sh\nprintf '%s\\n' "$1" > "${opened}"\n`, { mode: 0o755 });
  const p = go(path.join(out, 'start-mac.command'), [], { PORT: '0', PATH: none + ':' + process.env.PATH, DATA_DIR: path.join(tmp, 'd3') }, os.tmpdir());
  try {
    const [, port] = await saw(p, /localhost:(\d+)\/host/);
    const base = `http://127.0.0.1:${port}`;
    const h = await fetch(base + '/host');
    assert.match(await h.text(), /<svg|qr\.svg/);
    const i = await (await fetch(base)).text();
    assert.match(i, /scrimyard-server/);
    assert.ok((await fetch(base + '/src/ui/online/hub.js')).ok);
    const deadline = Date.now() + 10000;
    const address = `http://localhost:${port}/host`;
    while (Date.now() < deadline && (!fs.existsSync(opened) || fs.readFileSync(opened, 'utf8').trim() !== address)) await sleep(50);
    assert.equal(fs.existsSync(opened) && fs.readFileSync(opened, 'utf8').trim(), address);
  } finally {
    if (p.exitCode === null && p.signalCode === null) {
      const exited = once(p, 'exit');
      p.kill('SIGTERM');
      await exited;
    }
  }
});
