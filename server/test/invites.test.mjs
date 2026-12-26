// Invitations to a lobby: seen in Solo, never during an online match, and the person who invited hears the truth.
import test from 'node:test';
import assert from 'node:assert/strict';
import { serve, Player, until, sleep } from './kit.mjs';

const PASS = 'correct horse';
const world = async (f, t) => { const srv = await serve({ publicMultiplayer: true }, t), all = [], enter = async name => { const p = new Player(srv, name); all.push(p); p.S.connect().catch(() => {}); await until(() => p.S.auth); p.S.signup(name, PASS, true); await until(() => p.S.self && p.S.lobby && p.S.friends); return p; }; try { await f(srv, enter); } finally { all.forEach(p => p.stop()); await srv.stop(); } };
const befriend = async (a, b) => { a.S.friend('add', { name: b.nick }); await until(() => b.S.friends.inn.length); b.S.friend('yes', { p: a.S.me }); await until(() => a.S.friends.list.some(f => f.p === b.S.me)); };
const told = (p, re) => until(() => p.info.some(t => re.test(t)), 8000, `${p.nick} is told ${re}, heard ${p.info}`);
const row = (p, q) => p.S.friends.list.find(f => f.p === q.S.me);
/** as if so many seconds had gone by for every invitation */
const later = (srv, s) => { for (const a of srv.hub.asks || []) { a.until -= s * 1000; if (a.last) a.last -= s * 1000; } };

test('a friend in Solo: the invitation lasts until a minute after the match, and joining still works then', () => world(async (srv, enter) => {
  const a = await enter('Ann'), b = await enter('Bob'); await befriend(a, b); b.S.send('solo', { on: true }); await until(() => row(a, b).solo, 8000);
  a.S.call('invite', { p: b.S.me }); await until(() => b.S.asked.length); await told(a, /Bob is playing Solo\. The invitation shows there/); assert.ok(!a.info.some(t => /^Invitation sent/.test(t))); await until(() => row(a, b).inv, 8000);
  const now = b.S.now.bind(b.S); let ahead = 0; b.S.now = () => now() + ahead * 1000; for (let i = 0; i < 4; i++) { ahead += 50; later(srv, 50); await sleep(700); } assert.equal(b.S.asked.length, 1, 'three minutes later it is still there');
  b.S.send('solo', { on: false }); await sleep(700); ahead += 40; later(srv, 40); await sleep(700); assert.equal(b.S.asked.length, 1, 'and 40 s after the match'); const old = a.S.lobby.code; a.S.inLobby('newcode'); await until(() => a.S.lobby.code !== old && b.S.asked[0]?.code === a.S.lobby.code);
  b.S.inLobby('join', { code: b.S.asked[0].code }); await until(() => a.S.lobby.people.length === 2); await until(() => !srv.hub.asks.size); assert.equal(b.S.asked.length, 0); assert.ok(!a.info.some(t => /did not answer|declined/.test(t)));
}));

test('declined, expired, withdrawn: both sides know', () => world(async (srv, enter) => {
  const a = await enter('Ann'), b = await enter('Bob'); await befriend(a, b); const ask = async () => { a.S.call('invite', { p: b.S.me }); await until(() => b.S.asked.length); };
  await ask(); await told(a, /^Invitation sent to Bob\.$/); b.S.decline(b.S.asked[0]); await told(a, /Bob declined your invitation/); assert.equal(b.S.asked.length, 0); await until(() => !row(a, b).inv, 8000);
  await ask(); later(srv, 61); await told(a, /Bob did not answer your invitation/); await until(() => !b.S.asked.length);
  await ask(); b.S.ws.terminate(); await until(() => !b.S.up); await until(() => b.S.up); b.S.invites = []; b.S.ws.terminate(); await until(() => !b.S.up); await until(() => b.S.up && b.S.asked.length, 8000, 'the card is back with the connection');
  a.S.friend('remove', { p: b.S.me }); await until(() => !b.S.asked.length, 8000, 'no friends any more: the invitation is gone'); assert.equal(srv.hub.asks.size, 0);
}));

test('Solo that never ends: ten minutes at most; a lost line does not count as Solo', () => world(async (srv, enter) => {
  const a = await enter('Ann'), b = await enter('Bob'); await befriend(a, b); b.S.send('solo', { on: true }); await until(() => row(a, b).solo, 8000); a.S.call('invite', { p: b.S.me }); await until(() => b.S.asked.length);
  for (const x of srv.hub.asks) x.last -= 601e3; later(srv, 61); await told(a, /did not answer/); b.S.ws.terminate(); await until(() => !b.S.up); await until(() => b.S.up); await until(() => row(a, b) && !row(a, b).solo && row(a, b).st === 'on', 8000);
}));

test('in an online match nothing is sent; the invitation comes when it is over', () => world(async (srv, enter) => {
  const a = await enter('Ann'), b = await enter('Bob'); await befriend(a, b); b.S.inLobby('mode', { mode: 'private', format: '1v1' }); await until(() => b.S.lobby.mode === 'private'); b.S.inLobby('play'); await until(() => b.sim); const run = [...srv.hub.matches.values()][0].run; await until(() => run.going);
  const heard = []; b.S.on('invited', d => heard.push(d)); a.S.call('invite', { p: b.S.me }); await told(a, /Bob is in a match and sees your invitation when it ends/); later(srv, 100); await sleep(1300); assert.equal(heard.length, 0); assert.equal(b.S.asked.length, 0); assert.ok(!a.info.some(t => /did not answer/.test(t)));
  b.S.endMatch(); await until(() => heard.length); assert.equal(heard[0].late, true); await until(() => b.S.asked.length === 1); b.S.leaveRoom(); b.S.inLobby('join', { code: b.S.asked[0].code }); await until(() => a.S.lobby.people.length === 2);
}));
