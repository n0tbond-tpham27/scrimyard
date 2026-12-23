// node --import ./test/loader.mjs --test test/round5.test.mjs   Repairs of 24 December 2026: what the bar says in AUTO, actions without a key, a new FIELD during a FLOWER job, long and odd robot names in the lab, places on long leaderboards.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const mem = {}; Object.assign(globalThis, { matchMedia: () => ({ matches: false }), innerWidth: 1440, innerHeight: 900, document: { body: {}, activeElement: null, querySelector: () => null }, addEventListener() {}, localStorage: { getItem: k => mem[k] ?? null, setItem(k, v) { mem[k] = v; }, removeItem(k) { delete mem[k]; } } });
const src = p => fs.readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');
const { autoSays, AutoLine } = await import('../src/ui/autoSays.js');

test('every goal of the AUTO routines has a sentence, short enough for a phone', () => {
  const T = ['game/maxtips.js', 'game/autos.js'].map(src).join('\n'), goals = new Set(['Done']), why = new Set();
  for (const m of T.matchAll(/p\.goal = ([^;]+);/g)) for (const s of m[1].replace(/\w+(\.\w+)* === '[^']*'/g, '').matchAll(/'([^']+)'|`([^`]+)`/g)) goals.add(s[1] ?? s[2]); for (const m of T.matchAll(/why[:=]? ?=? ?([^;}]+)[;}]/g)) for (const s of m[1].matchAll(/'([^']* [^']*)'/g)) why.add(s[1]);
  assert.ok(goals.size >= 10 && why.size >= 7, [...goals, ...why].join(' | ')); const all = []; for (const g of goals) if (g.includes('${a.why}')) for (const w of why) all.push(g.replace('${p.held}', '2').replace('${a.why}', w)); else all.push(g === 'Launch ' ? 'Launch 3' : g.replace('${p.held}', '2'));
  all.push('Collect (0/4), '); for (const g of all) { const s = autoSays('AUTO: ' + g); assert.ok(s && s.length <= 44 && /^It(s| ).*\.$/.test(s), `${g} -> ${s}`); } for (const w of why) assert.notEqual(autoSays(`AUTO: Collect (1/4), ${w}`), 'It collects balls.', w);
  assert.equal(autoSays('AUTO: run'), ''); assert.equal(autoSays(undefined), ''); const L = new AutoLine(); assert.equal(L.step('AUTO: Launch 4', 1), 'It launches its balls.'); assert.equal(L.step('AUTO: Park', 1.5), 'It launches its balls.'); assert.equal(L.step('AUTO: Park', 2.1), 'It drives to the LOADING ZONE to PARK.'); assert.equal(L.step('', 9), 'It drives to the LOADING ZONE to PARK.');
});
test('an action without a key or button is never called None', async () => {
  const { has, named, hold } = await import('../src/ui/pad/glyph.js'), keys = { device: 'keyboard', kb: { shoot: ['Space'], flower: [], reverse: [] }, gp: {} }, pad = { device: 'gamepad', kb: {}, gp: { shoot: 'b7', flower: '' }, name: () => 'RT' };
  assert.ok(has('shoot', keys) && !has('flower', keys) && !has('spin', keys) && has('flower', keys, true) && has('shoot', pad) && !has('flower', pad)); assert.equal(hold('shoot', keys), 'Hold Space'); assert.equal(hold('reverse', keys, 'Jammed, hold'), 'No key for Reverse'); assert.equal(hold('flower', pad), 'No button for Flower'); for (const [a, i] of [['flower', keys], ['spin', keys], ['flower', pad]]) assert.match(named(a, i), /^a (key|button) of your choice$/);
});
test('a new FIELD ends the FLOWER job; a key that is still down does not begin another', async () => {
  const { OnePress, FlowerAssist } = await import('../src/ui/flower.js'), A = { job: null, done: '', me: { spec: {}, held: [] } }, P = new OnePress(), c = { fwd: 0, strafe: 0, turn: 0 }, step = down => P.step(A, 1 / 60, { down, c, on: true }); assert.equal(step(true), true, 'the very first press counts'); A.job = {}; assert.equal(step(true), true);
  P.reset(); A.job = null; for (let i = 0; i < 20; i++) assert.equal(step(true), false); assert.equal(step(false), false); assert.equal(step(true), true); step(false); P.reset(); assert.equal(step(true), true, 'let go before'); const F = Object.assign(Object.create(FlowerAssist.prototype), { job: {}, done: 'done', note: 'x', was: true }); F.reset(); assert.deepEqual([F.job, F.done, F.note, F.was], [null, '', '', false]);
});
test('lab: names in every script go through the link, signs alone are no name', async () => {
  const D = await import('../src/lab/design.js'), S = await import('../src/lab/store.js'), M = await import('../src/lab/model.js'), W = await import('../src/lab/words.js');
  for (const n of ['機'.repeat(24), 'ロ'.repeat(24), '로'.repeat(24), 'Ж'.repeat(24), 'हिन्दी टीम', 'Bé Ong 10951', '𠀀'.repeat(12)]) { const d = D.tidy({ ...D.MIDDLE, name: n }); assert.equal(d.name, n); assert.deepEqual(D.decode(D.encode(d)), d, n); } const cut = D.tidy({ name: 'a' + '𠀀'.repeat(12) }); assert.doesNotThrow(() => D.encode(cut)); assert.deepEqual(D.decode(D.encode(cut)), cut); assert.equal(D.nameOf('🤖🐝'), ''); assert.equal(D.nameOf(' - . '), '');
  mem['biobuzz-drive.lab.v1'] = JSON.stringify({ list: [{ ...D.MIDDLE, name: '🤖' }] }); assert.equal(S.load().list[0].name, 'Robot'); S.add({ ...D.MIDDLE, name: 'Team 10951' }); assert.equal(S.add({ ...D.MIDDLE, name: 'Team 10951' }).name, 'Team 10951 2'); assert.equal(S.add({ ...D.MIDDLE, name: 'Team 10951 2' }).name, 'Team 10951 3');
  for (const o of [{ speed: 2.6, accel: .3 }, { speed: 1.1, half: .7 }]) { const d = D.tidy({ ...D.MIDDLE, ...o }), k = o.accel ? 'accel' : 'half', L = M.curve(d, k), at = M.counted(d, k); assert.ok(at >= L[0].x - 1e-9 && at <= L.at(-1).x); assert.match(W.tooQuick(k, d, at), /quicker than motors allow/); } const ok = D.tidy(D.MIDDLE); for (const k of ['accel', 'half', 'speed']) assert.equal(W.tooQuick(k, ok, M.counted(ok, k)), '');
  assert.match(W.versus(M.gain(ok, {}, ok), 'A', 'B'), /^No difference: A and B/); assert.match(W.checked({ n: 12, a: 98, b: 115, v: 17, lo: 9, hi: 25 }, 'Our robot 2', 'Our robot', { lo: 5, hi: 20 }), /Our robot 2 made 98 points, Our robot made 115\./);
});
test('leaderboard: more than 100 entries are counted, a date is that day everywhere', async () => {
  const E = Array.from({ length: 150 }, (_, i) => ({ n: 'd' + i, u: i + 1, v: 400 - i * 2, d: '2026-12-24', i: i + 1, r: 'run-xx' + i })), old = { from: '2026-11-01', full: E, race: [] }; globalThis.location = { protocol: 'https:', hostname: 'x', href: 'https://x/', search: '', hash: '' };
  globalThis.fetch = async u => String(u).includes('board.json') ? { ok: true, json: async () => ({ open: true, season: 1, repo: 'o/r' }) } : { ok: true, status: 200, text: async () => JSON.stringify({ v: 1, robot: 'vespa', rounds: { 1000: old, 1001: { ...old, from: '2026-12-23' } } }) };
  const N = await import('../src/board/net.js'), B = await import('../src/board/book.js'), l = await N.list('vespa'); assert.equal(l.state, 'new'); const L = B.listOf(l.d, 1001, 'full'); assert.equal(L.length, 150); assert.equal(B.placeOf(L, 'full', 123), 140); const kept = JSON.parse(JSON.parse(mem['biobuzz-drive.board.lists.v1']).vespa.text); assert.deepEqual([kept.rounds[1000].full.length, kept.rounds[1001].full.length], [100, 150]);
  assert.match(src('ui/board/kit.js'), /timeZone: 'UTC'/);
});
test('Intake and Aim that a player had moved are measured from their old places, all others from the new ones', async () => {
  const { mend } = await import('../src/ui/saved.js'), D = { keys: 2, oldPlaces: false, oldTop: [], layout: {} }, m = v => mend(v, D);
  assert.deepEqual(m({ keys: 2, layout: { e1: [.1, .2], shoot: [0, .1] } }).oldTop, ['e1']); assert.deepEqual(m({ keys: 2, layout: { e1: [.1, .2], e3: [0, .1] } }).oldTop, ['e1', 'e3']); assert.deepEqual(m({ keys: 2, layout: {} }).oldTop, []); assert.deepEqual(m({}).oldTop, []); assert.deepEqual(m(null).oldTop, []);
  assert.deepEqual(m({ keys: 2, oldTop: [], layout: { e1: [.1, .2] } }).oldTop, [], 'moved from the new place'); assert.deepEqual(m({ keys: 2, oldTop: ['x'], layout: {} }).oldTop, []); assert.deepEqual(m({ layout: { e3: [.1, .2] } }).oldTop, ['e3'], 'an even older save');
});
