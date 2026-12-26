// The page "Teams and their CAD": in the menu, with the WXYZ credit and the link to their website.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.assign(globalThis, { innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) });
const { MODULES } = await import('../src/ui/modules.js'), { CREDITS } = await import('../src/ui/teams.js');

test('the menu has the teams page', async () => {
  const m = MODULES.find(x => x.id === 'teams');
  assert.equal(m.name, 'Teams and their CAD'); assert.equal(m.tab, 'you');
  assert.equal(typeof (await m.load()).open, 'function');
});

test('WXYZ robots link to their website and original CAD', () => {
  for (const id of ['vespa', 'wxyz-ri3d']) {
    const links = Object.fromEntries(CREDITS[id].links);
    assert.equal(links['Team website'], 'https://wxyz19705.xyz/');
    assert.ok(links['Original CAD'].startsWith('https://wxyz19705.xyz/'));
  }
});
