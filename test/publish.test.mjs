// node --test test/publish.test.mjs   The tool that packs the public page (tools/publish.mjs, docs/PUBLISH.md): what it writes fits together, the versions before stay, private robot data stops it. In real Chrome: tools/publish/try.mjs.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createHash } from 'node:crypto'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), there = await import('esbuild').then(() => false, () => 'esbuild is not installed: npm install'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sy-page-')); test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const run = (...a) => spawnSync(process.execPath, [path.join(repo, 'tools/publish.mjs'), ...a], { encoding: 'utf8' }), text = (d, f) => fs.readFileSync(path.join(tmp, d, f), 'utf8'), list = d => JSON.parse(/<script type="application\/json" id="files">(.*?)<\/script>/s.exec(text(d, 'index.html'))[1]), head = f => spawnSync('git', ['show', 'HEAD:' + f], { cwd: repo, encoding: 'utf8' }).stdout;

test('the page names its files with the right sums, and the versions before stay', { skip: there }, () => {
  const r = run('--out', path.join(tmp, 'a')); assert.equal(r.status, 0, r.stderr); const f = list('a'), files = { ...f.need, ...f.more };
  for (const p in files) assert.equal(createHash('sha256').update(fs.readFileSync(path.join(tmp, 'a', p))).digest('hex').slice(0, 16), files[p], p);
  for (const p of ['boot.js', 'core.js', 'shared.js', 'style.css', 'robots/index.json']) assert.ok(f.need[`live/${f.v}/${p}`], p); assert.ok(!f.need[`live/${f.v}/online.js`], 'online play is not kept for later: it needs a connection'); assert.ok(f.more[`live/${f.v}/vi.js`]);
  const [n, v] = head('live/number.txt').trim().split(' '), kept = text('a', 'live/versions.txt').trim().split('\n'); assert.equal(kept[0], f.v); assert.equal(f.n, f.v === v ? +n : +n + 1); assert.ok(kept.includes(v)); assert.ok(kept.length <= 3);
  for (const k of kept) assert.ok(fs.existsSync(path.join(tmp, 'a/live', k, 'boot.js'))); assert.deepEqual(fs.readdirSync(path.join(tmp, 'a/live')).filter(d => /^[0-9a-f]{10}$/.test(d)).sort(), [...kept].sort());
  for (const k of kept) for (const l of new Set(text('a', `live/${k}/lab.js`).match(/lib-[0-9a-f]{8}/g))) assert.ok(fs.existsSync(path.join(tmp, 'a/live', l, 'three.js')), `${k} still finds ${l}`);
  assert.equal(Object.keys(JSON.parse(text('a', 'live/models.json'))).join(), kept.join());
});
test('the same source gives the same version', { skip: there }, () => { const r = run('--out', path.join(tmp, 'b')); assert.equal(r.status, 0, r.stderr); assert.equal(text('b', 'index.html'), text('a', 'index.html')); });
test('more data about the robot of the team stops it before anything is written', { skip: there }, () => {
  for (const d of ['src', 'assets', 'vendor', 'server/lib']) fs.cpSync(path.join(repo, d), path.join(tmp, 'src', d), { recursive: true }); const f = path.join(tmp, 'src/assets/robots/lambdabot.json'), s = JSON.parse(fs.readFileSync(f, 'utf8')); s.dims.extra = 1; fs.writeFileSync(f, JSON.stringify(s));
  const r = run('--src', path.join(tmp, 'src'), '--out', path.join(tmp, 'c')); assert.equal(r.status, 1); assert.match(r.stderr, /\/dims\/extra/); assert.ok(!fs.existsSync(path.join(tmp, 'c')));
});
