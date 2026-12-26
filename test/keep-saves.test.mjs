// Saves written by the last version before the parts were removed (fixture, made with its own modules): nothing of them may be lost.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const F = JSON.parse(fs.readFileSync(new URL('./keep-saves.fixture.json', import.meta.url))), mem = new Map(); let full = false;
globalThis.localStorage = new Proxy({ getItem: k => mem.get(k) ?? null, setItem(k, v) { if (full) throw new Error('QuotaExceededError'); mem.set(k, String(v)); }, removeItem(k) { mem.delete(k); } }, { ownKeys: () => [...mem.keys()], getOwnPropertyDescriptor: (t, k) => mem.has(k) ? { enumerable: true, configurable: true } : Reflect.getOwnPropertyDescriptor(t, k) });
const PR = 'biobuzz-drive.progress.v1', RE = 'biobuzz-drive.records.v1', TO = 'biobuzz-drive.tourney.v1';
const Keep = await import('../src/shared/keep.js'), Store = await import('../src/progress/store.js'), Rec = await import('../src/modes/records.js'), Tour = await import('../src/tourney/store.js'), State = await import('../src/tourney/state.js');
const old = () => { mem.clear(); full = false; for (const [k, v] of Object.entries(F.keys)) mem.set(k, v); Tour.forget(); };
const start = () => { Store.useAdapter(); Rec.reload(); Tour.forget(); Tour.all(); };
const stored = () => JSON.parse(mem.get(TO)).list;

test('first start: the old progress and records are kept byte for byte, a second start changes nothing', () => {
  old(); start(); assert.equal(mem.get(PR + '.old'), F.keys[PR]); assert.equal(mem.get(RE + '.old'), F.keys[RE]); assert.equal(JSON.parse(mem.get(PR)).v, 2); assert.ok(!('drills' in JSON.parse(mem.get(RE))));
  const after = JSON.stringify([...mem]); start(); Store.commit(); assert.equal(mem.get(PR + '.old'), F.keys[PR]); start(); assert.equal(mem.get(RE + '.old'), F.keys[RE]); assert.equal(JSON.stringify([...mem]), after);
});
test('full storage: nothing old is written over, the game goes on from memory', () => {
  old(); full = true; start(); Store.get().seen.playS = 99; assert.equal(Store.commit(), false); assert.equal(Store.get().seen.playS, 99); Rec.clearRecords(); assert.equal(Rec.history().length, 0);
  const [T] = Tour.all(); assert.equal(Tour.save(T), false); assert.deepEqual(Object.fromEntries(mem), F.keys);
});
test('tournaments: a leftover Task becomes race, drill drive-offs stay in the storage after a save and a delete', () => {
  old(); const [race, duel, done, open] = F.ids; assert.deepEqual(Tour.all().map(T => T.id).sort(), [race, duel].sort()); assert.equal(Tour.get(duel).opts.what, 'race');
  assert.ok(Tour.save(Tour.get(duel))); assert.equal(mem.get(TO + '.old'), F.keys[TO]); assert.deepEqual(stored().map(T => T.id).sort(), [...F.ids].sort());
  const was = JSON.parse(F.keys[TO]).list; for (const id of [done, open]) assert.deepEqual(stored().find(T => T.id === id), was.find(T => T.id === id));
  Tour.forget(); Tour.drop(race); Tour.remember({}); assert.deepEqual(stored().map(T => T.id).sort(), [duel, done, open].sort()); assert.equal(mem.get(TO + '.old'), F.keys[TO]);
  assert.ok(State.whole(JSON.parse(JSON.stringify(Tour.get(duel)))));
});
test('file: everything comes back, the online account stays out', () => {
  old(); start(); Tour.save(Tour.all()[0]); mem.set('biobuzz-drive.v1', '{"number":"10951"}'); mem.set('biobuzz-drive.server', '{"key":"SECRET"}'); mem.set('biobuzz-drive.online', '{"nick":"x"}'); mem.set('biobuzz-drive.newpart.v1', '[1]');
  const text = Keep.pack(), was = new Map(mem); assert.ok(!text.includes('SECRET') && !text.includes('nick')); mem.clear();
  assert.ok(Keep.restore(Keep.unpack(text))); was.delete('biobuzz-drive.server'); was.delete('biobuzz-drive.online'); assert.deepEqual([...mem].sort(), [...was].sort());
  mem.set(PR + '.old', '{"v":1}'); Keep.restore(Keep.unpack(text)); assert.equal(mem.get(PR + '.old'), '{"v":1}', 'a kept copy is never written over');
});
test('file: an old-version save in it is kept again when it is migrated', () => {
  old(); const text = Keep.pack(); mem.clear(); assert.ok(Keep.restore(Keep.unpack(text))); start(); assert.equal(mem.get(PR + '.old'), F.keys[PR]);
});
test('file: broken or foreign files are refused, a full storage changes nothing', () => {
  const f = keys => JSON.stringify({ app: 'scrimyard', v: 1, keys });
  for (const x of ['', 'x', 'null', '{}', '{"app":"scrimyard","v":1,"keys":{}}', f({ 'biobuzz-drive.server': '{}' }), f({ other: '{}' }), f({ [PR]: 'not json' }), f({ [PR]: 4 }), f({ 'biobuzz-drive.online': '{}' }), f({ [PR]: '{}' }).slice(0, -3)]) assert.equal(Keep.unpack(x), null, x);
  old(); const before = [...mem]; let n = 0; const set = localStorage.setItem; localStorage.setItem = (k, v) => { if (++n === 2) throw new Error('full'); set(k, v); };
  assert.equal(Keep.restore({ [PR]: '{"v":2}', [RE]: '{"v":1}' }), false); localStorage.setItem = set; assert.deepEqual([...mem].sort(), before.sort());
});
