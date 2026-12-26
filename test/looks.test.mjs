import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/progress/looks.js';

const store = new Map(); globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
const free = { plate: 'plain', accent: 'none', trail: 'none', tip: 'none' };

test('looks: all free, unknown values fall back, random and reset', () => {
  store.clear(); L.reset(); assert.deepEqual(L.wearing(), free);
  L.wear('plate', 'champion'); L.wear('tip', 'swarm'); L.wear('accent', '<b>me</b>'); assert.deepEqual(L.wearing(), { ...free, plate: 'champion', tip: 'swarm' });
  L.random(() => .999); const { hat, ...worn } = L.wearing(); assert.ok(hat); assert.deepEqual(worn, { plate: 'champion', accent: 'mint', trail: 'spark', tip: 'swarm' });
  assert.deepEqual(L.cleanLook({ plate: 'x', trail: 'comb', text: 'hi' }), { ...free, trail: 'comb' }); assert.ok(L.isPlainLook(null));
});

test('looks: a choice from the old save is taken over once', () => {
  store.clear(); store.set('biobuzz-drive.progress.v1', JSON.stringify({ v: 1, look: { plate: 'comb', accent: 'honey' } }));
  L.takeOver(); assert.deepEqual(L.wearing(), { ...free, plate: 'comb', accent: 'honey' });
  L.reset(); L.takeOver(); assert.deepEqual(L.wearing(), free);
});
