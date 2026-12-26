// node --import ./test/loader.mjs --test test/report.test.mjs   Bug reports: round trip, refusals, rate limit, pruning, issue length, the film of a match that is still running.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import RAPIER from 'rapier'; import { createSim } from '../src/sim/engine.js'; import { loadContent } from '../server/lib/content.js';
import { pack, unpack, issueWay, issueLink, MAX_TEXT, ISSUE_MAX } from '../src/report/code.js';
import { snapshot, bare, momentOf } from '../src/report/snapshot.js'; import { film } from '../src/replay/film.js'; import { Recorder } from '../src/analysis/recorder.js'; import * as Code from '../src/replay/code.js';
import { Bugs } from '../server/lib/bugs.js';

const SAMPLE = fs.readFileSync(new URL('./replay-sample.txt', import.meta.url), 'utf8').trim(), C = loadContent();
const base = { v: 1, at: 1000, what: 'stuck', note: 'stuck at the HIVE', marks: [84.2, 12], mode: 'solo', robots: [{ id: 'vespa', a: 0, slot: 1 }], build: 'dev', sim: 'x', errors: ['TypeError at https://10.0.0.2/a.js?join=ABCD from a@b.com'], film: SAMPLE, inputs: 'SR1.abc.def' };

test('round trip: film, marks and words come back unchanged; nothing about who or where', async () => {
  const text = await pack(base), { report, film: f } = await unpack('### The report from the game\n' + text + '\n\nmore');
  assert.equal(report.film, SAMPLE); assert.deepEqual(report.marks, [12, 84.2]); assert.equal(report.note, base.note); assert.equal(report.what, 'stuck'); assert.equal(report.inputs, base.inputs);
  assert.equal(f.end, (await Code.decode(SAMPLE)).end); assert.doesNotMatch(report.errors[0], /10\.0|ABCD|a@b/);
});
test('oversize and malformed reports are refused', async () => {
  const good = await pack(base), B = new Bugs(null);
  for (const x of ['', 'hello', good.slice(0, -40), good.replace('BR1', 'BR9'), 'BR1.AAAA.zz.', await pack({ ...base, film: 'SV1.AAAA.bbbb.' })]) { await assert.rejects(unpack(x)); assert.equal((await B.add(x)).code, 400); }
  assert.equal((await B.add('x'.repeat(MAX_TEXT + 1))).code, 413); assert.equal(B.list().length, 0);
});
test('rate limit per connection, and per day', () => {
  const B = new Bugs(null), t = 1e9; for (let i = 0; i < 5; i++) assert.equal(B.limit('a', t + i), 0); assert.equal(B.limit('a', t + 9), 429); assert.equal(B.limit('b', t + 9), 0);
  for (let k = 1; k < 4; k++) for (let i = 0; i < 5; i++) assert.equal(B.limit('a', t + k * 700e3 + i), 0); assert.equal(B.limit('a', t + 3e6), 429, '20 a day'); assert.equal(B.limit('a', t + 90e6), 0);
});
test('stored on disk, the oldest go, done ones first; read and marked as done', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bugs-')), B = new Bugs(dir, { keep: 3 }), text = await pack(base), ids = [];
  for (let i = 0; i < 3; i++) ids.push((await B.add(text, 1000 + i)).id); assert.equal(B.read(ids[0]), text); assert.ok(B.done(ids[2]));
  ids.push((await B.add(text, 2000)).id); assert.deepEqual(B.list().map(x => x.id), [ids[3], ids[1], ids[0]]); ids.push((await B.add(text, 3000)).id); assert.deepEqual(B.list().map(x => x.id), [ids[4], ids[3], ids[1]]); assert.equal(B.read('../../x'), null);
  fs.rmSync(dir, { recursive: true, force: true });
});
test('a GitHub issue: pasted when it fits, else attached', () => {
  assert.equal(issueWay('x'.repeat(ISSUE_MAX - 1500)), 'paste'); assert.equal(issueWay('x'.repeat(ISSUE_MAX - 1499)), 'attach');
  const u = new URL(issueLink('o/r', { what: 'stuck', note: 'a & b', marks: [84] }, 'attach')); assert.equal(u.searchParams.get('template'), 'bug-report.yml'); assert.equal(u.searchParams.get('when'), '1:24 after the start'); assert.equal(u.searchParams.get('note'), 'a & b'); assert.ok(u.href.length < 2000);
});
for (const mode of ['match', 'practice']) test(`a ${mode} that is still running gives a report, and goes on being filmed`, { timeout: 300000 }, async () => {
  const sim = await createSim({ RAPIER, fieldData: C.fieldData, robots: [{ spec: C.resolve('vespa'), alliance: 'red', slot: 1, controller: 'bot', bot: { level: 'regional', style: 'offense' }, plate: '12345' }], mode, seed: 5, options: {} });
  const cam = film(sim), rec = new Recorder(sim, { me: 0 }), go = n => { for (let i = 0; i < n; i++) { sim.step(); if (i % 4 === 3) { for (const e of sim.drainEvents()) rec.event(e); rec.sample(); } } };
  go(40); sim.match.start(); go(2400);
  const open = rec.over, a = snapshot(sim, { cam, rec }, { me: 0 }); assert.ok(a.end > 500 && momentOf(sim, cam) > 8); assert.equal(rec.over, open); assert.equal(cam.over, false);
  go(2400); const b = snapshot(sim, { cam, rec }, { me: 0 }); assert.ok(b.end > a.end + 500 && b.log.S.length > a.log.S.length, `the log goes on: ${a.log.S.length} ${b.log.S.length}`);
  const text = await pack({ ...base, film: await Code.encode(bare(b)) }), out = await unpack(text); assert.equal(out.film.end, b.end); assert.ok(out.film.head.robots.every(r => !r.plate)); sim.dispose();
});
