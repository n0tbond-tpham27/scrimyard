// The code of a lobby goes on leading to its people while they are away for some minutes: a phone in the chat app, a lobby left for that of a friend.
import test from 'node:test';
import assert from 'node:assert/strict';
import { serve, Player, until, sleep } from './kit.mjs';

const PASS = 'correct horse', T = { reconnect: .4, away: 60 };
async function join(srv, name, disk = null) { const p = new Player(srv, name, { disk }); p.S.connect().catch(() => {}); await until(() => p.S.auth || p.S.self); if (p.S.auth) p.S.signup(name, PASS, true); await until(() => p.S.self && p.S.lobby && p.S.friends); return p; }
const world = (f, t = {}) => async () => { const srv = await serve({ publicMultiplayer: true }, { ...T, ...t }), all = [], enter = async (...a) => { const p = await join(srv, ...a); all.push(p); return p; }; try { await f(srv, enter); } finally { all.forEach(p => p.stop()); await srv.stop(); } };
const go = (p, code) => p.S.inLobby('join', { code }), names = p => p.S.lobby.people.map(x => x.n).sort().join(), said = (p, re) => until(() => p.errors.some(e => re.test(e)), 8000, `${p.nick} hears ${re}, heard ${p.errors}`);
/** the page is gone, and the server has given up waiting for it */
const lose = async (srv, p) => { const id = p.S.me; p.stop(); await until(() => !srv.hub.people.has(id)); };

test('kept: the phone sleeps, the friend comes first and waits, the owner is back in the same lobby', world(async (srv, enter) => {
  const a = await enter('Ann'), b = await enter('Bob'), code = a.S.lobby.code; a.S.inLobby('mode', { mode: 'private', format: '1v1' }); a.S.inLobby('closed', { on: true }); await until(() => a.S.lobby.closed && a.S.lobby.mode === 'private');
  await lose(srv, a); go(b, code); await until(() => b.S.lobby.code === code); assert.deepEqual(b.S.lobby.away, ['Ann']); assert.equal(b.S.leads, true, 'nobody has to wait for ever'); assert.equal(b.S.lobby.mode, 'private');
  const a2 = await enter('Ann', a.disk); await until(() => a2.S.lobby.people.length === 2); assert.equal(a2.S.lobby.code, code); assert.equal(a2.S.leads, true, 'it is Ann’s lobby'); assert.equal(a2.S.lobby.closed, true); await until(() => b.S.lobby.people.length === 2); assert.equal(b.S.lobby.away, undefined); assert.equal(b.S.leads, false);
}));
test('kept: alone and away, the same code and settings, no code twice', world(async (srv, enter) => {
  const a = await enter('Ann'), code = a.S.lobby.code; a.S.inLobby('mode', { mode: 'ranked', format: 'any' }); await until(() => a.S.lobby.format === 'any'); await lose(srv, a); const real = srv.hub.opts.rngCode, l = [...code].map(c => 'ABCDEFGHJKLMNPQRSTUVWXYZ'.indexOf(c)); let n = 0; srv.hub.opts.rngCode = () => n < 4 ? l[n++] : real(); assert.notEqual(srv.hub.code(), code); srv.hub.opts.rngCode = real;
  const a2 = await enter('Ann', a.disk); assert.equal(a2.S.lobby.code, code); assert.equal(a2.S.lobby.format, 'any'); assert.equal(srv.hub.lobbies.size, 1); assert.equal(srv.hub.home.size, 0);
}));
test('kept: a friend was there already, so the lead passes on and comes back', world(async (srv, enter) => {
  const a = await enter('Ann'), b = await enter('Bob'), code = a.S.lobby.code; go(b, code); await until(() => b.S.lobby.people.length === 2); await lose(srv, a); await until(() => b.S.leads); assert.deepEqual(b.S.lobby.away, ['Ann']);
  const a2 = await enter('Ann', a.disk); await until(() => a2.S.lobby.people.length === 2); assert.equal(a2.S.lobby.code, code); assert.equal(a2.S.leads, true);
  await lose(srv, a2); await until(() => b.S.leads); await lose(srv, b); const b2 = await enter('Bob', b.disk), a3 = await enter('Ann', a.disk); await until(() => a3.S.lobby.people.length === 2); assert.equal(names(b2), 'Ann,Bob'); assert.equal(a3.S.leads, true, 'also when both were gone');
}));
test('kept: in the lobby of somebody else, the code leads there', world(async (srv, enter) => {
  const [a, b, c, d] = [await enter('Ann'), await enter('Bob'), await enter('Cat'), await enter('Dan')], code = a.S.lobby.code; go(d, code); await until(() => a.S.lobby.people.length === 2); a.S.inLobby('kick', { p: d.S.me }); await until(() => a.S.lobby.people.length === 1);
  go(a, b.S.lobby.code); await until(() => a.S.lobby.people.length === 2); go(d, code); await said(d, /removed you/); go(c, code); await until(() => c.S.lobby.people.length === 3); assert.equal(c.S.lobby.code, b.S.lobby.code); c.S.inLobby('leave'); await until(() => b.S.lobby.people.length === 2);
  b.S.inLobby('closed', { on: true }); await until(() => a.S.lobby.closed); go(c, code); await said(c, /invite only/); assert.equal(c.S.lobby.people.length, 1);
  a.S.inLobby('leave'); await until(() => a.S.lobby.people.length === 1); assert.equal(a.S.lobby.code, code, 'back in the own lobby'); go(c, code); await until(() => a.S.lobby.people.length === 2); d.errors.length = 0; go(d, code); await said(d, /removed you/);
}));
test('kept: a new code ends the old one, everywhere', world(async (srv, enter) => {
  const [a, b, c] = [await enter('Ann'), await enter('Bob'), await enter('Cat')], code = a.S.lobby.code, old = b.S.lobby.code; go(a, old); await until(() => a.S.lobby.people.length === 2); b.S.inLobby('newcode'); await until(() => b.S.lobby.code !== old);
  for (const x of [old, code]) { c.errors.length = 0; go(c, x); await said(c, new RegExp(`No lobby has the code ${x}. Ask your friend for a new link.`)); }
}));
test('kept: logged out or away too long, the code is dead and nothing stays behind', world(async (srv, enter) => {
  const a = await enter('Ann'), b = await enter('Bob'), c = await enter('Cat'), code = a.S.lobby.code; go(a, b.S.lobby.code); await until(() => b.S.lobby.people.length === 2); a.S.logout(); await until(() => b.S.lobby.people.length === 1); go(c, code); await said(c, /No lobby/); assert.equal(srv.hub.lobbies.size, 2);
  const mine = b.S.lobby.code; await lose(srv, b); assert.equal(srv.hub.lobbies.size, 2); await until(() => srv.hub.lobbies.size === 1); assert.equal(srv.hub.home.size, 0); c.errors.length = 0; go(c, mine); await said(c, /No lobby/); assert.equal((await enter('Bob', b.disk)).S.lobby.people.length, 1);
}, { away: 1.5 }));
test('kept: full, or a match was just found: a lobby of their own, and a sentence', world(async (srv, enter) => {
  const a = await enter('Ann'), code = a.S.lobby.code; await lose(srv, a); const l = []; for (const n of ['Bob', 'Cat', 'Dan', 'Eve']) { const p = await enter(n); go(p, code); await until(() => p.S.lobby.code === code); l.push(p); } assert.equal(l[0].S.lobby.people.length, 4);
  const a2 = await enter('Ann', a.disk); assert.notEqual(a2.S.lobby.code, code); assert.equal(a2.S.lobby.people.length, 1); await until(() => a2.info.some(t => t.includes(code))); assert.equal(srv.hub.home.size, 4, 'their own four, not Ann’s');
}));
test('kept: who waits alone can leave, the lobby stays for the owner; a banned owner is not waited for', world(async (srv, enter) => {
  const a = await enter('Ann'), b = await enter('Bob'), code = a.S.lobby.code, own = b.S.lobby.code; await lose(srv, a); go(b, code); await until(() => b.S.lobby.away); b.S.inLobby('leave'); await until(() => b.S.lobby.code === own); assert.ok(srv.hub.lobbies.has(code));
  srv.store.setAccount(a.S.me, { banned: 1 }); go(b, code); await said(b, /No lobby/); assert.equal(srv.hub.lobbies.has(code), false);
}));
test('kept: many abandoned lobbies do not fill the memory', async () => {
  const { KEPT, MOST } = await import('../lib/kept.js'), hub = { ...KEPT, home: new Map(), lobbies: new Map(), dirtyLobby: new Set(), now: () => 0, t: {} }; for (let i = 0; i < MOST + 50; i++) { const y = { code: 'C' + i, leader: i, members: [], away: new Map() }; hub.lobbies.set(y.code, y); hub.keep({ id: i, name: 'P' + i }, y); } assert.equal(hub.home.size, MOST); assert.equal(hub.lobbies.size, MOST); assert.equal(hub.lobbies.has('C0'), false);
});
