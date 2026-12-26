// Accounts, lobbies and friends of a public server, over real sockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { serve, Player, until, sleep } from './kit.mjs';
import { resetPassword } from '../lib/accounts.js';
import { WIRE } from '../../src/net/wire.js';

const PASS = 'correct horse';
/** a player who signs up (or logs in, with `login`) */
async function join(srv, name, { login = null, disk = null, robot } = {}) { const p = new Player(srv, name, { disk, ...(robot ? { robot } : {}) }); p.S.connect().catch(() => {}); await until(() => p.S.auth || p.S.self); if (p.S.auth) login ? p.S.login(name, login) : p.S.signup(name, PASS, true); await until(() => p.S.self && p.S.lobby && p.S.friends || p.errors.length); return p; }
const world = async (f, t) => { const srv = await serve({ publicMultiplayer: true }, t), all = [], enter = async (...a) => { const p = await join(srv, ...a); all.push(p); return p; }; try { await f(srv, enter); } finally { all.forEach(p => p.stop()); await srv.stop(); } };
const said = (p, re) => until(() => p.errors.some(e => re.test(e)), 8000, `${p.nick} hears ${re}, heard ${p.errors}`);
const together = async (a, ...l) => { for (const p of l) p.S.inLobby('join', { code: a.S.lobby.code }); await until(() => a.S.lobby.people.length === l.length + 1); };
const ready = async (a, ...l) => { for (const p of l) p.S.inLobby('ready', { on: true }); await until(() => !a.S.lobby.why, 8000, 'ready: ' + a.S.lobby.why); };
const befriend = async (a, b) => { a.S.friend('add', { name: b.nick }); await until(() => b.S.friends.inn.length); b.S.friend('yes', { p: a.S.me }); await until(() => a.S.friends.list.some(f => f.p === b.S.me)); };

test('accounts: sign up, log in elsewhere, log out, change, wrong passwords', () => world(async (srv, enter) => {
  const a = await enter('Minh_01'); assert.equal(a.S.self.name, 'Minh_01'); const id = a.S.me; assert.ok(!JSON.stringify(srv.store.account(id)).includes(PASS));
  const taken = await enter('MINH_01'); assert.match(taken.errors[0], /taken/); assert.equal(taken.S.self, null);
  for (const [n, p, old, re] of [['Đức Anh', PASS, true, /without spaces or accents/], ['ab', PASS, true, /3 to 16/], ['Fine_name', 'short', true, /at least 8/], ['Fine_name', PASS, false, /parent/]]) { taken.errors.length = 0; taken.S.signup(n, p, old); await said(taken, re); }
  taken.errors.length = 0; taken.S.login('Minh_01', 'wrong wrong'); await said(taken, /do not match/); taken.errors.length = 0; taken.S.login('Nobody_here', 'wrong wrong'); await said(taken, /do not match/);
  taken.S.login('minh_01', PASS); await until(() => taken.S.self?.id === id); await until(() => a.S.closed); assert.match(a.S.why, /somewhere else/);
  taken.S.call('passwd', { old: 'not this one', pass: 'new password 1' }); await said(taken, /old password/); taken.S.call('passwd', { old: PASS, pass: 'new password 1' }); await until(() => taken.info.some(t => /changed/.test(t)));
  const old = await enter('Minh_01', { login: 'x', disk: a.disk }); assert.equal(old.S.self, null, 'the first device is logged out'); old.errors.length = 0; old.S.login('Minh_01', 'new password 1'); await until(() => old.S.self);
  const key = old.S.key; old.S.logout(); await until(() => old.S.closed); assert.notEqual(old.S.key, key); assert.equal(srv.hub.people.size, 0); assert.equal(srv.hub.lobbies.size, 0);
  const next = await enter('Minh_01', { login: 'new password 1', disk: old.disk }); assert.equal(next.S.me, id);
}));

test('accounts: a guest driver keeps rank, a password from the admin has to be changed', () => world(async (srv, enter) => {
  const p = new Player(srv, 'Late Servo'), { createHash } = await import('node:crypto'), g = srv.hub.create('Late Servo', createHash('sha256').update(p.S.key).digest('hex')); srv.store.setRating(g.id, srv.hub.s, 'r2', { r: 1700, rd: 80, vol: .06, games: 9, wins: 6, losses: 3, ties: 0, at: Date.now(), pts: 950 }); p.stop();
  const a = new Player(srv, 'x', { disk: p.disk }); a.S.connect().catch(() => {}); await until(() => a.S.auth); assert.equal(a.S.auth.guest, 'Late Servo'); a.S.signup('Servo_VN', PASS, true); await until(() => a.S.self); assert.equal(a.S.me, g.id); assert.equal(a.S.self.ladders.r2.k.pts, 950); a.S.send('profile', { name: 'Other name' }); await sleep(100); assert.equal(srv.store.account(g.id).name, 'Servo_VN'); a.stop();
  const temp = resetPassword(srv.store, srv.store.accountByUser('servo_vn')), b = new Player(srv, 'x'); try {
    b.S.connect().catch(() => {}); await until(() => b.S.auth); b.S.login('Servo_VN', temp); await until(() => b.S.auth.must); assert.equal(b.S.self, null); b.S.signup('Another_1', PASS, true); await said(b, /new password first/); b.S.newPassword('my own password'); await until(() => b.S.self); assert.equal(b.S.me, g.id); assert.ok(!srv.store.account(g.id).temp);
  } finally { b.stop(); }
}));

test('accounts: a copied device key is worth nothing, a guest driver survives somebody else’s login, a second hello is ignored', () => world(async (srv, enter) => {
  const { createHash } = await import('node:crypto'), hash = k => createHash('sha256').update(k).digest('hex'); await enter('Owner_1'); const p = new Player(srv, 'x'), first = p.S.key, g = srv.hub.create('Late Servo', hash(first)); try {
    p.S.connect().catch(() => {}); await until(() => p.S.auth); p.S.login('Owner_1', PASS); await until(() => p.S.self); assert.notEqual(p.S.key, first); assert.equal(srv.store.accountByKey(hash(first)).id, g.id, 'the key from before the login still belongs to the guest only'); p.S.logout(); await until(() => p.S.closed); assert.equal(p.S.key, first); } finally { p.stop(); }
  const q = new Player(srv, 'x', { disk: p.disk }); try { q.S.connect().catch(() => {}); await until(() => q.S.auth); assert.equal(q.S.auth.guest, 'Late Servo'); q.S.signup('Servo_2', PASS, true); await until(() => q.S.self); assert.equal(q.S.me, g.id); assert.equal(srv.store.accountByKey(hash(first)), null, 'claimed: the old key is gone'); } finally { q.stop(); }
  const w = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`), n = srv.hub.people.size, got = [], k = 'g'.repeat(40); srv.store.addKey(hash(k), srv.store.accountByUser('owner_1').id); await new Promise(r => w.on('open', r)); w.on('message', d => got.push(JSON.parse(d).k)); w.send(JSON.stringify({ k: 'hello', v: WIRE, key: 'h'.repeat(40) })); w.send(JSON.stringify({ k: 'signup', name: 'Two_hello', pass: PASS, old: true, key: 'i'.repeat(40) })); w.send(JSON.stringify({ k: 'hello', v: WIRE, key: k })); await until(() => got.includes('welcome')); await sleep(200); assert.equal(got.filter(x => x === 'welcome').length, 1); assert.equal(srv.hub.people.get(srv.store.accountByUser('two_hello').id).conn !== null, true); w.terminate();
}));

test('accounts: a class behind one address logs in at once, and one locked name does not lock the others', () => world(async (srv, enter) => {
  const a = await enter('Pupil'); await enter('Other'); const go = (name, pass, i) => new Promise((ok, bad) => { const w = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`); w.on('error', bad); w.on('open', () => { w.send(JSON.stringify({ k: 'hello', v: WIRE, key: String(i).padStart(40, 'x') })); w.send(JSON.stringify({ k: 'login', name, pass, key: String(i).padStart(40, 'y') })); }); w.on('message', d => { const m = JSON.parse(d); if (m.k === 'welcome' || m.k === 'err') { w.terminate(); ok(m); } }); });
  const l = await Promise.all(Array.from({ length: 8 }, (_, i) => go('Pupil', PASS, i))); assert.ok(l.every(m => m.k === 'welcome')); for (let i = 0; i < 9; i++) await go('Pupil', 'wrong wrong', 20 + i); assert.match((await go('Pupil', PASS, 40)).text, /quarter/); assert.equal(srv.hub.tries.get('in:127.0.0.1').length, 8, 'a refused try is not charged to the address'); assert.equal((await go('Other', PASS, 41)).k, 'welcome');
}));

test('before login nothing else is answered; http from elsewhere is refused', () => world(async srv => {
  assert.match(await fetch(`http://127.0.0.1:${srv.port}/?join=ABCD`).then(r => r.text()), /name="scrimyard-public-multiplayer" content="1"/);
  const talk = (list, headers = {}) => new Promise((ok, no) => { const w = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`, { headers }), got = []; w.on('open', () => { for (const m of list) w.send(JSON.stringify(m)); setTimeout(() => { w.terminate(); ok(got); }, 500); }); w.on('message', d => got.push(JSON.parse(d))); w.on('error', no); });
  const hello = { k: 'hello', v: WIRE, key: 'q'.repeat(40) }; assert.deepEqual((await talk([hello, { k: 'list' }, { k: 'lobby', do: 'play' }, { k: 'queue', q: 'casual1' }, { k: 'who', p: 'x' }, { k: 'friend', do: 'add', name: 'x' }, { k: 'newpass', pass: 'long enough' }])).map(m => m.k), ['auth']); assert.equal(srv.hub.people.size, 0);
  assert.equal((await talk([hello], { 'x-forwarded-proto': 'http' }))[0].k, 'old'); // passwords only over https
  const w = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`); await new Promise(r => w.on('open', r)); w.send(JSON.stringify(hello)); w.send(JSON.stringify({ k: 'signup', name: 'Gone_fast', pass: PASS, old: true })); await sleep(15); w.terminate(); await sleep(400); const a = srv.store.accountByUser('Gone_fast'); assert.ok(!a || a.pass, 'no half account');
  const many = await talk([hello, ...Array.from({ length: 12 }, () => ({ k: 'login', name: 'Someone', pass: 'nope nope' }))]); assert.ok(many.some(m => /do not match/.test(m.text)));
}));

test('lobby: code, kick, invite only, leader, full, ready, modes', () => world(async (srv, enter) => {
  const [a, b, c, d, e] = [await enter('Ann'), await enter('Bob'), await enter('Cat'), await enter('Dan'), await enter('Eve')], L = () => a.S.lobby; assert.match(L().code, /^[A-Z]{4}$/); assert.equal(L().why, null, 'alone, Play works at once');
  b.S.inLobby('join', { code: 'ZZZZ' }); await said(b, /No lobby/); await together(a, b, c, d); e.S.inLobby('join', { code: L().code.toLowerCase() }); await said(e, /full/); assert.equal(e.S.lobby.people.length, 1); assert.match(L().why, /up to 2/);
  b.S.inLobby('mode', { mode: 'private', format: '2v2' }); await said(b, /Only the leader/); a.S.inLobby('mode', { mode: 'private', format: '2v2' }); await until(() => /Waiting for Bob, Cat, Dan/.test(L().why)); await ready(a, b, c, d); a.S.inLobby('set', { set: { robots: 'starter', chat: 'text', pub: true } }); await until(() => L().set.robots === 'starter' && L().people.every(p => !p.rdy)); assert.equal(L().set.pub, false); assert.equal(L().set.chat, 'quick');
  a.S.inLobby('kick', { p: d.S.me }); await until(() => d.S.lobby.code !== L().code); d.S.inLobby('join', { code: L().code }); await said(d, /removed you/); const code = L().code; a.S.inLobby('newcode'); await until(() => L().code !== code); e.S.inLobby('join', { code }); await said(e, /No lobby/); assert.equal(b.S.lobby.code, L().code);
  a.S.inLobby('leave'); await until(() => b.S.leads && a.S.lobby.people.length === 1); assert.equal(b.S.lobby.people.length, 2); b.S.inLobby('lead', { p: c.S.me }); await until(() => c.S.leads); const w = c.S.ws; c.S.closed = true; w.terminate(); await until(() => b.S.lobby.people.some(p => !p.on)); await until(() => b.S.leads && b.S.lobby.people.length === 1, 8000);
}, { reconnect: 1 }));

test('friends: request, crossing, presence, invite, join, invite only', () => world(async (srv, enter) => {
  const [a, b, c] = [await enter('Ann'), await enter('Bob'), await enter('Cat')]; a.S.friend('add', { name: 'nobody' }); await said(a, /No player/); a.S.friend('add', { name: 'ANN' }); await said(a, /That is you/); await befriend(a, b); a.S.friend('add', { name: 'Cat' }); await until(() => c.S.friends.inn.length); c.S.friend('add', { name: 'Ann' }); await until(() => a.S.friends.list.length === 2);
  c.S.call('invite', { p: b.S.me }); await said(c, /invite friends/); a.S.call('invite', { p: b.S.me }); await until(() => b.S.asked.length); assert.equal(b.S.asked[0].n, 'Ann'); b.S.inLobby('join', { code: b.S.asked[0].code }); await until(() => a.S.lobby.people.length === 2); assert.equal(b.S.asked.length, 0);
  a.S.inLobby('closed', { on: true }); await until(() => c.S.friends.list[0].size === 2 && !c.S.friends.list[0].join, 8000); c.S.inLobby('friend', { p: a.S.me }); await said(c, /invite only/); a.S.inLobby('closed', { on: false }); await until(() => c.S.friends.list[0].join, 8000); c.S.inLobby('friend', { p: a.S.me }); await until(() => a.S.lobby.people.length === 3);
  a.S.inLobby('kick', { p: c.S.me }); await until(() => c.S.lobby.people.length === 1); a.S.friend('remove', { p: c.S.me }); await until(() => a.S.friends.list.length === 1);
  const id = b.S.me; b.stop(); await until(() => a.S.friends.list[0].st === 'off', 8000); a.S.friend('remove', { p: id }); await until(() => !a.S.friends.list.length); assert.deepEqual(srv.store.friends(id), []);
}));

test('mute: covers the chat for me alone; friends, requests, invitations and lobbies stay as they are', () => world(async (srv, enter) => {
  const [a, b, c] = [await enter('Ann'), await enter('Bob'), await enter('Cat')]; await befriend(a, b); a.S.cover(b.S.me, true); await until(() => a.S.covers(b.S.me)); assert.ok(a.info.some(t => /^Muted/.test(t))); await sleep(150); assert.ok(!b.info.some(t => /[Mm]ute/.test(t)) && !b.S.covers(a.S.me), 'the other person is not told'); assert.equal(a.S.friends.list.length, 1); assert.equal(b.S.friends.list.length, 1);
  b.S.call('invite', { p: a.S.me }); await until(() => a.S.asked.length); b.S.inLobby('friend', { p: a.S.me }); await until(() => a.S.lobby.people.length === 2); c.S.inLobby('join', { code: a.S.lobby.code }); await until(() => a.S.lobby.people.length === 3);
  a.S.inLobby('mode', { mode: 'private', format: '2v2' }); await until(() => a.S.lobby.mode === 'private'); await ready(a, b, c); a.S.inLobby('play'); await until(() => [a, b, c].every(p => p.S.room)); b.S.say(0); await until(() => a.S.lines.some(l => l.peer === b.S.me) && c.S.lines.some(l => l.peer === b.S.me)); assert.equal(a.S.lines.find(l => l.peer === b.S.me).text, 'Good luck!', 'it arrives, the page covers it'); assert.ok(!c.S.covers(b.S.me));
  a.S.mute(b.S.me, true); await until(() => a.S.players.find(p => p.peer === b.S.me).muted); c.S.lines.length = 0; await sleep(700); b.S.say(1); await said(b, /The host muted you/); assert.equal(c.S.lines.filter(l => l.peer === b.S.me).length, 0, 'mute for everyone is another thing: it stops the message'); a.S.cover(b.S.me, false); await until(() => !a.S.covers(b.S.me)); assert.ok(a.S.players.find(p => p.peer === b.S.me).muted, 'and the two do not touch each other'); a.S.cover(b.S.me, true); await until(() => a.S.covers(b.S.me));
  await a.drop(); assert.ok(a.S.covers(b.S.me), 'after a reconnect'); a.S.friend('remove', { p: b.S.me }); await until(() => !b.S.friends.list.length); b.S.friend('add', { name: 'Ann' }); await until(() => a.S.friends.inn.length); assert.equal(a.S.friends.inn[0].n, 'Bob', 'a request of somebody muted is there like any other'); a.S.friend('yes', { p: b.S.me }); await until(() => a.S.friends.list.length === 1); assert.ok(a.S.covers(b.S.me));
}));

test('ranked 2v2 by two lobbies: ratings move, everybody is back with their friends; a join during the offer costs nobody', () => world(async (srv, enter) => {
  const [a, b, c, d, e] = [await enter('Ann'), await enter('Bob'), await enter('Cat'), await enter('Dan'), await enter('Eve')], P = [a, b, c, d]; await together(a, b); await together(c, d); for (const p of [a, c]) p.S.inLobby('mode', { mode: 'ranked', format: '2v2' }); await until(() => a.S.lobby.mode === 'ranked' && c.S.lobby.mode === 'ranked'); await ready(a, b); await ready(c, d);
  a.S.inLobby('play'); await until(() => b.S.queue && b.S.lobby.st === 'search'); b.S.inLobby('cancel'); await until(() => !a.S.queue && a.S.lobby.people.every(p => !p.rdy)); await ready(a, b); a.S.inLobby('play'); c.S.inLobby('play'); await until(() => P.every(p => p.S.offer));
  e.S.inLobby('join', { code: a.S.lobby.code }); await said(e, /just found/); assert.ok(P.every(p => p.S.offer && !p.S.penalty)); P.forEach(p => p.S.accept(true)); await until(() => P.every(p => p.sim)); const run = [...srv.hub.matches.values()][0].run, side = p => p.sim.robots[0].alliance; assert.equal(side(a), side(b)); assert.notEqual(side(a), side(c));
  e.S.inLobby('join', { code: a.S.lobby.code }); await until(() => a.S.lobby.people.length === 3); assert.match(a.S.lobby.why, /up to 2/); await until(() => run.going); c.S.leaveRoom(); d.S.leaveRoom(); await until(() => a.S.outcome?.change); assert.equal(a.S.outcome.winner, side(a)); assert.ok(srv.store.rating(a.S.me, 2026, 'r2').r > 1500); assert.ok(srv.store.rating(c.S.me, 2026, 'r2').r < 1500);
  assert.equal(c.S.lobby.code, d.S.lobby.code); a.S.leaveRoom(); b.S.leaveRoom(); await until(() => a.S.lobby.people.every(p => !p.busy)); assert.equal(b.S.lobby.code, a.S.lobby.code); assert.deepEqual(a.S.lobby.people.map(p => p.n), ['Ann', 'Bob', 'Eve']); assert.equal(a.S.lobby.people[0].rdy, false);
}, { versus: 0 }));

test('private: teams, AI drivers, 1v1 with a spectator, no ratings, straight into the next one', () => world(async (srv, enter) => {
  const [a, b, c] = [await enter('Ann'), await enter('Bob'), await enter('Cat')]; await together(a, b, c); a.S.inLobby('mode', { mode: 'private', format: '1v1' }); await until(() => a.S.lobby.mode === 'private'); assert.deepEqual(a.S.lobby.seats.map(s => s.x ? 'x' : s.p === a.S.me ? 'a' : s.p === b.S.me ? 'b' : s), ['a', 'x', 'b', 'x']); a.S.inLobby('seat', { p: c.S.me, i: 2 }); await until(() => a.S.lobby.seats[2].p === c.S.me);
  await ready(a, b, c); a.S.inLobby('play'); await until(() => [a, b, c].every(p => p.sim)); assert.equal(b.g.role, 'spectator'); assert.equal(c.g.role, 'driver'); assert.equal(a.g.host, true); const run = [...srv.hub.matches.values()][0].run; await until(() => run.going); a.S.endMatch(); await until(() => a.S.outcome); assert.equal(srv.store.rating(a.S.me, 2026, 'r1'), null);
  a.S.inLobby('mode', { mode: 'private', format: '2v2' }); await until(() => a.S.lobby.format === '2v2' && a.S.lobby.seats.filter(s => s.p).length === 3); a.S.inLobby('play'); await said(a, /Waiting for/); const i = a.S.lobby.seats.findIndex(s => !s); a.S.inLobby('bot', { i, level: 'rookie' }); await until(() => a.S.lobby.seats[i].b === 'rookie');
  const last = a.g; for (const p of [b, c]) p.S.leaveRoom(); await ready(a, b, c); a.S.inLobby('play'); await until(() => a.g !== last && a.g.cfg.length === 4); assert.equal(a.g.cfg.filter(x => !x.p).length, 1);
}));

test('AUTO: whoever chose nothing drives from the first second, in Ranked, Quick Play and Private; a routine is respected; a page of the version before still works', { timeout: 240000 }, () => world(async (srv, enter) => {
  const [a, b] = [await enter('Ann'), await enter('Bob')], live = () => [...srv.hub.matches.values()][0]?.run, autos = g => Object.fromEntries(g.cfg.filter(c => c.p).map(c => [c.p, c.auto])), autoRuns = p => until(() => p.sim?.match.phase === 'auto' && p.sim.match.clock < 28, 60000);
  assert.equal(srv.hub.people.get(a.S.me).prof.auto, 'drive'); for (const [say, want] of [['max-tips', 'max-tips'], ['', 'drive'], ['gone', 'drive'], ['<b>', 'drive']]) { b.S.setProfile({ auto: say }); await until(() => b.S.self.prof.auto === want); }
  // ranked: one drives, the other lets a routine do it
  b.S.setProfile({ auto: 'preloads-leave' }); await until(() => b.S.self.prof.auto === 'preloads-leave'); for (const p of [a, b]) { p.S.inLobby('mode', { mode: 'ranked', format: '1v1' }); await until(() => p.S.lobby.mode === 'ranked'); p.S.inLobby('play'); } await until(() => a.S.offer && b.S.offer, 60000); a.S.accept(true); b.S.accept(true); await until(() => a.sim && b.sim, 60000); assert.deepEqual(autos(a.g), { [a.S.me]: 'drive', [b.S.me]: 'preloads-leave' });
  await autoRuns(a); await autoRuns(b); const at = { ...a.sim.robots[0].pos }; await until(() => a.sim.match.clock < 25 && b.sim.match.clock < 25); assert.equal(a.sim.predicting, true, 'its own robot moves at once'); assert.equal(b.sim.predicting, false, 'this one is watched'); assert.ok(Math.hypot(a.sim.robots[0].pos.x - at.x, a.sim.robots[0].pos.z - at.z) > .1); assert.ok(a.sim.jumps < 2, 'jumps ' + a.sim.jumps);
  srv.pool.op(live().id, 'end'); await until(() => a.S.outcome && b.S.outcome, 60000);
  // private: the same for a friend's match, with nothing chosen
  b.S.setProfile({ auto: '' }); await until(() => b.S.self.prof.auto === 'drive'); for (const p of [a, b]) p.S.leaveRoom(); await together(a, b); a.S.inLobby('mode', { mode: 'private', format: '1v1' }); await until(() => a.S.lobby.mode === 'private'); await ready(a, b); let was = a.g; a.S.inLobby('play'); await until(() => a.g !== was && a.g?.cfg.length === 2, 60000); assert.deepEqual(Object.values(autos(a.g)), ['drive', 'drive']); await until(() => live()); srv.pool.op(live().id, 'end'); await until(() => !live(), 60000);
  // quick play, against an AI driver: that one has a routine of its own
  b.S.inLobby('leave'); a.S.leaveRoom(); await until(() => a.S.lobby.people.length === 1); a.S.inLobby('mode', { mode: 'quick', format: '1v1' }); await until(() => a.S.lobby.mode === 'quick'); was = a.g; a.S.inLobby('play'); await until(() => a.S.queue); for (const l of Object.values(srv.hub.mm.q)) for (const t of l) t.since = Math.min(t.since, Date.now() / 1000 - 30); await until(() => a.g !== was && a.g?.kind === 'casual', 60000); assert.deepEqual(a.g.cfg.map(c => c.auto).sort(), ['', 'drive']);
}));
test('quick play 1v1 alone gets an AI driver', () => world(async (srv, enter) => {
  const a = await enter('Ann'); a.S.inLobby('mode', { mode: 'quick', format: '1v1' }); await until(() => a.S.lobby.format === '1v1'); a.S.inLobby('play'); await until(() => a.S.queue); srv.hub.mm.tickets.get(a.S.me).since -= 30; for (const l of Object.values(srv.hub.mm.q)) for (const t of l) t.since = Math.min(t.since, Date.now() / 1000 - 30); await until(() => a.g); assert.equal(a.g.kind, 'casual'); assert.equal(a.g.cfg.filter(x => !x.p).length, 1);
}));

test('offline when the match ends: back in time, the page shows the true final score', () => world(async (srv, enter) => {
  const a = await enter('Ann'); a.S.inLobby('mode', { mode: 'private', format: '1v1' }); await until(() => a.S.lobby.mode === 'private'); a.S.inLobby('bot', { i: 2, level: 'regional' }); await until(() => a.S.lobby.seats[2]?.b); a.S.inLobby('play'); await until(() => a.sim); const [id, r] = [...srv.hub.matches][0]; await until(() => r.run.going); await until(() => a.sim.match.phase !== 'pre'); await sleep(6000);
  const dial = a.S.dial; a.S.dial = () => {}; a.S.ws.terminate(); await until(() => !a.S.up); await sleep(12000); srv.pool.op(id, 'end'); await until(() => !srv.hub.matches.size); a.S.dial = dial; a.S.dial(); await until(() => a.S.outcome?.id === id && a.sim.match.result, 10000); const s = a.sim.match.score; assert.deepEqual([s.red.total, s.blue.total], [r.last.red, r.last.blue]); assert.equal(a.sim.match.result.red, r.last.red); assert.ok(r.last.red + r.last.blue > 0, 'something was scored');
}));

test('launch: other people cannot lock an owner out, a ban ends the visit', () => world(async (srv, enter) => {
  const a = await enter('Owner_9'), h = srv.hub; for (let i = 0; i < 9; i++) h.tries.set('in:203.0.113.7/owner_9', Array(8).fill(Date.now())); const b = await enter('Owner_9', { login: PASS }); assert.equal(b.S.me, a.S.me, 'wrong tries from another address do not count here');
  const c = await enter('Cat_9'), id = c.S.me; srv.store.setAccount(id, { banned: 1, note: 'Banned for a test.' }); await until(() => c.S.closed || !c.S.up, 9000); assert.ok(!h.people.has(id)); assert.match(c.S.why || c.S.final, /Banned for a test/);
}));
test('launch: private practice ends, a long pause ends, the last field stays free for the search', () => world(async (srv, enter) => {
  const l = [await enter('Ann'), await enter('Bob'), await enter('Cat')], begin = async p => { p.S.inLobby('mode', { mode: 'private', format: '1v1' }); await until(() => p.S.lobby.mode === 'private'); p.S.inLobby('set', { set: { mode: 'practice' } }); await until(() => p.S.lobby.set.mode === 'practice'); p.S.inLobby('play'); };
  const free = srv.pool.spare(); assert.ok(free >= 2); srv.pool.limit.use = 2 * srv.pool.limit.two + 1e-6; await begin(l[0]); await until(() => l[0].sim); await begin(l[1]); await said(l[1], /Every field/); assert.ok(srv.pool.spare() >= 1);
  const r = [...srv.hub.matches.values()][0]; await until(() => r.run?.going); l[0].S.send('pause', { on: true }); await until(() => r.paused); await until(() => !r.paused, 8000); await until(() => srv.hub.matches.size === 0, 15000);
}, { pause: 1, own: 6 }));
test('launch: deleted during a match: nothing about them is stored', () => world(async (srv, enter) => {
  const a = await enter('Ann'), b = await enter('Bob'); await together(a, b); a.S.inLobby('mode', { mode: 'private', format: '1v1' }); await until(() => a.S.lobby.mode === 'private'); await ready(a, b); a.S.inLobby('play'); await until(() => a.sim && b.sim); const [mid, r] = [...srv.hub.matches][0], id = b.S.me; await until(() => r.run.going);
  srv.hub.message(srv.hub.people.get(id).conn, JSON.stringify({ k: 'erase', sure: 'Bob' })); await until(() => !srv.store.account(id)); a.S.send('end'); await until(() => srv.store.match(mid)); const m = JSON.stringify(srv.store.match(mid)); assert.ok(!m.includes(id) && !m.includes('Bob')); assert.equal(srv.store.matches(id).length, 0);
}));
test('launch: names and addresses', async () => {
  const { userProblem } = await import('../../src/shared/names.js'), { network } = await import('../index.js'); for (const n of ['0903_123_456', 'Admin_', 'Scrimyard_Staff']) assert.ok(userProblem(n), n); for (const n of ['Admiral_1', 'Team_36789', 'firstly']) assert.equal(userProblem(n), null, n);
  assert.equal(network('2001:db8:1:2:3:4:5:6'), network('2001:db8:1:2::9')); assert.notEqual(network('2001:db8:1:2::9'), network('2001:db8:1:3::9')); assert.equal(network('::ffff:10.0.0.1'), '::ffff:10.0.0.1'); assert.equal(network('10.0.0.1'), '10.0.0.1');
});
const either = async p => { p.S.inLobby('mode', { mode: 'ranked', format: 'any' }); await until(() => p.S.lobby.format === 'any'); }, accept = (...l) => Promise.all(l.map(async p => { await until(() => p.S.offer); p.S.accept(true); }));
test('launch: Either finds whoever searches 1v1 or 2v2, a friend who joins makes it 2v2', () => world(async (srv, enter) => {
  const [a, b, c, d] = [await enter('Ann'), await enter('Bob'), await enter('Cat'), await enter('Dan')], solo = async (p, format) => { p.S.inLobby('mode', { mode: 'ranked', format }); await until(() => p.S.lobby.format === format && p.S.lobby.mode === 'ranked'); };
  a.S.inLobby('mode', { mode: 'quick', format: 'any' }); await either(a); assert.equal(a.S.lobby.mode, 'ranked'); a.S.inLobby('play'); await until(() => a.S.queue?.qs?.length === 2);
  await solo(b, '1v1'); b.S.inLobby('play'); await accept(a, b); await until(() => a.sim && b.sim); assert.equal(a.g.format, '1v1');
  await either(c); await together(c, d); await until(() => c.S.lobby.format === '2v2'); c.S.inLobby('mode', { mode: 'ranked', format: 'any' }); await sleep(200); assert.equal(c.S.lobby.format, '2v2', 'Either is for one');
  srv.hub.mm.penalise(d.S.me, Date.now() / 1000); await ready(c, d); c.S.inLobby('play'); await said(c, /Dan left a match/);
}));
test('launch: three in 2v2 and one with Either make a match', async () => {
  const { Matchmaker } = await import('../lib/matchmaker.js'), P = (id) => [{ id, rating: { r: 1500, rd: 60 } }], m = new Matchmaker(); for (const id of ['a', 'b', 'c']) m.join('ranked2', P(id), 0); m.joinAll(['ranked1', 'ranked2'].map(queue => ({ queue, players: P('d') })), 0); assert.equal(m.tick(1).length, 1); assert.equal(m.tickets.size, 0);
});
test('launch: a short break while the field loads costs nothing, staying away does', () => world(async (srv, enter) => {
  const [a, b] = [await enter('Ann'), await enter('Bob')]; for (const p of [a, b]) { p.S.inLobby('mode', { mode: 'ranked', format: '1v1' }); await until(() => p.S.lobby.format === '1v1'); p.S.inLobby('play'); } b.noLoad = true; await accept(a, b); await until(() => a.sim && b.g); const r = [...srv.hub.matches.values()][0];
  await sleep(1200); await b.drop(); await sleep(1600); assert.ok(r.run && !r.run.going && !r.run.left.size, 'time goes on for them'); b.noLoad = false; await b.start(b.g); await until(() => r.run?.going); assert.equal(srv.hub.mm.blocked(b.S.me, Date.now() / 1000), 0);
}, { load: 2, reconnect: 4 }));
test('launch: nobody holds up a match for ever by dropping out', () => world(async (srv, enter) => {
  const [a, b] = [await enter('Ann'), await enter('Bob')]; for (const p of [a, b]) { p.S.inLobby('mode', { mode: 'ranked', format: '1v1' }); await until(() => p.S.lobby.format === '1v1'); p.S.inLobby('play'); } b.noLoad = true; await accept(a, b); await until(() => a.sim && b.g); const t = Date.now(), iv = setInterval(() => b.S.ws?.terminate(), 900);
  try { await until(() => srv.hub.mm.blocked(b.S.me, Date.now() / 1000) > 0, 9000); } finally { clearInterval(iv); } assert.ok(Date.now() - t < 7000); assert.equal(srv.hub.mm.blocked(a.S.me, Date.now() / 1000), 0);
}, { load: 1, reconnect: 2 }));

// ---- a search that ends says why (lib/stopped.js) ----
const sized = async (p, format, mode = 'ranked') => { p.S.inLobby('mode', { mode, format }); await until(() => p.S.lobby.mode === mode && p.S.lobby.format === format); };
const hears = (p, t) => until(() => p.info.includes(t), 8000, `${p.nick} hears "${t}", heard ${JSON.stringify(p.info)}`);
/** Ann and Bob search 2v2 together */
const duo = async enter => { const a = await enter('Ann'), b = await enter('Bob'); await together(a, b); await sized(a, '2v2'); await ready(a, b); a.S.inLobby('play'); await until(() => a.S.queue && b.S.queue); a.info.length = b.info.length = 0; return [a, b]; };
const again = async (a, b) => { await until(() => !a.S.queue && !b.S.queue); await ready(a, b); a.S.inLobby('play'); await until(() => a.S.queue && b.S.queue); a.info.length = b.info.length = 0; };
test('search notice: cancel, mode, a third friend, removed, left: the others read who and what now', () => world(async (srv, enter) => {
  const [a, b] = await duo(enter), READY = 'Press Ready again.', BOTH = 'Press Play again when everybody is ready.';
  b.S.inLobby('cancel'); await hears(a, `Bob stopped the search. ${BOTH}`); assert.deepEqual(b.info, [], 'whoever did it knows'); await again(a, b);
  b.S.stopFinding(); await hears(a, `Bob stopped the search. ${BOTH}`); await again(a, b);
  a.S.inLobby('mode', { mode: 'quick', format: '2v2' }); await hears(b, `Ann changed the mode, so the search stopped. ${READY}`); await until(() => a.S.lobby.mode === 'quick'); await again(a, b);
  a.S.inLobby('lead', { p: b.S.me }); await until(() => b.S.leads); await sleep(200); assert.ok(a.S.queue && b.S.queue && srv.hub.mm.tickets.size === 2, 'another leader is no reason to stop'); b.S.inLobby('lead', { p: a.S.me }); await until(() => a.S.leads);
  const c = await enter('Cat'); c.S.inLobby('join', { code: a.S.lobby.code }); await hears(a, 'Cat joined, so the search stopped. Choose a mode for 3 players.'); await hears(b, 'Cat joined, so the search stopped. The leader chooses a mode for 3 players.'); a.S.inLobby('kick', { p: c.S.me }); await until(() => a.S.lobby.people.length === 2); await again(a, b);
  a.S.inLobby('kick', { p: b.S.me }); await hears(b, 'The leader removed you from the lobby.'); assert.equal(b.info.length, 1, String(b.info)); assert.equal(b.S.queue, null);
  const code = a.S.lobby.code; b.S.friend('add', { name: 'Ann' }); await until(() => a.S.friends.inn.length); a.S.friend('yes', { p: b.S.me }); await until(() => a.S.friends.list.length); a.S.call('invite', { p: b.S.me }); await until(() => b.S.asked.length); b.S.inLobby('join', { code }); await until(() => a.S.lobby.people.length === 2); await again(a, b);
  a.S.inLobby('leave'); await hears(b, 'Ann left the lobby, so the search stopped. Press Play again.'); await until(() => b.S.leads);
}));
test('search notice: a friend comes while somebody searches alone', () => world(async (srv, enter) => {
  const a = await enter('Ann'), b = await enter('Bob'); await sized(a, 'any'); a.S.inLobby('play'); await until(() => a.S.queue); b.S.inLobby('join', { code: a.S.lobby.code }); await hears(a, 'Bob joined, so the search stopped. Press Play again when everybody is ready.');
  b.S.inLobby('leave'); await until(() => a.S.lobby.people.length === 1); await sized(a, '1v1'); a.S.inLobby('play'); await until(() => a.S.queue); b.S.inLobby('join', { code: a.S.lobby.code }); await hears(a, 'Bob joined, so the search stopped. Choose a mode for 2 players.');
}));
test('search notice: a lost connection, for the partner and for whoever comes back', () => world(async (srv, enter) => {
  const [a, b] = await duo(enter), away = async (p, f) => { const dial = p.S.dial; p.S.dial = () => {}; p.S.ws.terminate(); await until(() => !srv.hub.people.get(p.S.me)?.conn); await f(); p.S.dial = dial; p.S.dial(); await until(() => p.S.up); };
  await away(b, () => hears(a, 'Bob lost the connection, so the search stopped. Press Play again when everybody is ready.')); await hears(b, 'You lost the connection, so the search stopped. Press Ready again.'); await again(a, b);
  await away(b, async () => { a.S.inLobby('cancel'); await until(() => !srv.hub.mm.tickets.size); }); await hears(b, 'Ann stopped the search. Press Ready again.'); await again(a, b);
  await away(b, () => sleep(100)); await sleep(1500); assert.ok(b.S.queue, 'a short break stops nothing'); assert.deepEqual(b.info, []);
  await away(b, () => until(() => !srv.hub.people.has(b.S.me), 9000)); await hears(b, 'The connection was lost, so the search stopped. Press Play again.');
}, { queueGrace: 1, reconnect: 4 }));
test('search notice: a found match that does not start', () => world(async (srv, enter) => {
  const [a, b] = await duo(enter), [c, d] = [await enter('Cat'), await enter('Dan')], P = [a, b, c, d]; await together(c, d); await sized(c, '2v2'); await ready(c, d); c.S.inLobby('play'); await until(() => P.every(p => p.S.offer)); b.S.accept(false);
  await hears(a, 'Bob did not accept the match, so the search stopped. Press Play again when everybody is ready.'); await hears(c, 'Someone did not accept. You are first in line again.'); assert.ok(c.S.queue && d.S.queue);
  srv.hub.mm.pen.clear(); await until(() => !b.S.offer && !a.S.queue); await ready(a, b); a.S.inLobby('play'); await until(() => P.every(p => p.S.offer)); c.info.length = a.info.length = 0; let done = 0; srv.hub.close(() => done++); await hears(c, 'The server updates itself, so the search stopped. Press Play again in a few minutes.'); assert.ok(!c.info.some(t => /accept/.test(t)), 'nobody is blamed'); await until(() => P.every(p => !p.S.queue && !p.S.offer)); assert.equal(srv.hub.mm.tickets.size, 0); assert.equal(srv.hub.mm.pen.size, 0);
}));
test('search notice: a press meant for the search does not refuse the match found in the same moment', () => world(async (srv, enter) => {
  const [a, b] = await duo(enter), [c, d] = [await enter('Cat'), await enter('Dan')], P = [a, b, c, d]; await together(c, d); await sized(c, '2v2'); await ready(c, d); c.S.inLobby('play'); await until(() => P.every(p => p.S.offer));
  a.S.stopFinding(); b.S.inLobby('cancel'); b.S.inLobby('leave'); await said(b, /just found/); await sleep(100); assert.equal(srv.hub.offers.size, 1); assert.equal(srv.hub.mm.pen.size, 0); assert.equal(a.S.lobby.people.length, 2); await accept(...P); await until(() => P.every(p => p.sim));
}));
// ---- the seat after more than 30 s, and the pause of a host who is gone (the 30 s are 1 s here) ----
const gone = async (p, s = 2.5) => { const dial = p.S.dial; p.S.dial = () => {}; p.S.ws.terminate(); await sleep(s * 1000); p.S.dial = dial; p.S.dial(); await until(() => p.S.up); };
const practice = async (srv, enter, mode) => { const [a, b] = [await enter('Ann'), await enter('Bob')]; await together(a, b); const format = mode === 'quick' ? '2v2' : '1v1'; a.S.inLobby('mode', { mode, format }); await until(() => a.S.lobby.mode === mode && a.S.lobby.format === format); if (mode === 'private') a.S.inLobby('set', { set: { mode: 'practice' } }); await ready(a, b); a.S.inLobby('play'); if (mode === 'quick') { await until(() => a.S.queue); for (const l of Object.values(srv.hub.mm.q)) for (const t of l) t.since = Math.min(t.since, Date.now() / 1000 - 30); } await until(() => a.sim && b.sim); return [a, b]; };
const sticks = async (a, b) => {
  a.drive = false; const still = () => Object.assign(a.sim.robots[0].cmd, { fwd: 0, strafe: 0, turn: 0, shoot: false, autoAim: false }); const at = () => { const q = b.sim.robots[b.g.order.indexOf(a.g.order[0])].pos; return [q.x, q.z]; }, far = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1]);
  still(); await sleep(1500); const p0 = at(); await sleep(1500); assert.ok(far(p0, at()) < 0.05, 'nobody else drives it'); const t = Date.now(), seen = []; await until(() => { const k = Math.floor((Date.now() - t) / 700) % 4; Object.assign(a.sim.robots[0].cmd, [{ fwd: 1, strafe: 0 }, { fwd: -1, strafe: 0 }, { fwd: 0, strafe: 1 }, { fwd: 0, strafe: -1 }][k]); seen.push(far(p0, at())); return seen.at(-1) > 0.2; }, 9000, 'the robot answers to the sticks').catch(e => { throw new Error(e.message + ` moved ${Math.max(...seen)} newest ${a.sim.newest?.t} me ${a.sim.me} up ${a.S.up} room ${a.S.room?.st} hold ${a.sim.hold}`); });
};
test('seat: back after more than 30 s in a private match, the robot is theirs again, also a second time', () => world(async (srv, enter) => {
  const [a, b] = await practice(srv, enter, 'private'); const r = [...srv.hub.matches.values()][0]; await until(() => r.run.going);
  for (let i = 0; i < 2; i++) { await gone(b); await until(() => !r.run.left.size && !r.run.bots.size && b.S.room?.st === 'match', 8000, 'seat back'); await until(() => a.S.lines.filter(l => /Bob.* is back\./.test(l.text)).length === i + 1, 8000, 'X is back'); }
  await sticks(b, a);
  b.S.leaveRoom(); await until(() => r.run.left.size); await gone(b); await sleep(500); assert.equal(b.S.room, null, 'left is left'); assert.equal(r.run.bots.size, 1);
}, { reconnect: 1 }));
test('seat: back after more than 30 s in quick play, after a page reload too', () => world(async (srv, enter) => {
  const [a, b] = await practice(srv, enter, 'quick'); const r = [...srv.hub.matches.values()][0]; await until(() => r.run.going);
  b.stop(); await until(() => r.run.left.get(b.S.me) === 'lost', 8000); const c = await enter('Bob', { disk: b.disk }); await until(() => c.sim, 8000, 'the field again'); assert.ok(!r.run.left.size && !r.run.bots.size); assert.equal(c.g.role, 'driver'); assert.equal(a.S.room.st, 'match');
}, { reconnect: 1 }));
test('seat: ranked stays as it is, left is left', () => world(async (srv, enter) => {
  const [a, b] = [await enter('Ann'), await enter('Bob')]; for (const p of [a, b]) { p.S.inLobby('mode', { mode: 'ranked', format: '1v1' }); await until(() => p.S.lobby.format === '1v1'); p.S.inLobby('play'); } await accept(a, b); await until(() => a.sim && b.sim); const r = [...srv.hub.matches.values()][0], run = r.run; await until(() => run.going);
  await gone(b); await sleep(500); assert.equal(run.left.get(b.S.me), 'lost'); assert.equal(srv.hub.people.get(b.S.me).room, null);
}, { reconnect: 1 }));
test('seat: the host pauses and is gone, the match goes on and the next host has the buttons', () => world(async (srv, enter) => {
  const [a, b] = await practice(srv, enter, 'private'); const r = [...srv.hub.matches.values()][0]; await until(() => r.run.going);
  a.S.pause(true); await until(() => b.S.room.paused); const dial = a.S.dial; a.S.dial = () => {}; a.S.ws.terminate(); await until(() => b.S.isHost && !b.S.room.paused, 8000, 'pause lifted'); b.S.pause(true); await until(() => r.paused);
  a.S.dial = dial; a.S.dial(); await until(() => r.people.has(srv.hub.people.get(a.S.me)) && a.S.room.host === b.S.me, 8000); assert.equal(a.S.isHost, false); assert.equal(r.paused, true, 'the new host decides'); b.S.pause(false); await until(() => !a.S.room.paused);
}, { reconnect: 1 }));
test('looks: the others get known ids in the match, nothing else', () => world(async (srv, enter) => {
  const a = await enter('Ann'), b = await enter('Ben'); await together(a, b);
  a.S.send('profile', { look: { plate: 'comb', tip: 'swarm', accent: 'not a look', text: 'rude' } });
  await until(() => a.S.self.prof.look); assert.deepEqual(a.S.self.prof.look, { plate: 'comb', accent: 'none', trail: 'none', tip: 'swarm' });
  a.S.send('profile', { robot: a.S.self.prof.robot }); a.S.inLobby('mode', { mode: 'private', format: '1v1' }); await until(() => a.S.lobby.mode === 'private'); await ready(a, b); a.S.inLobby('play'); await until(() => b.S.game);
  assert.deepEqual(b.S.game.cfg.find(c => c.p === a.S.me).look, { plate: 'comb', accent: 'none', trail: 'none', tip: 'swarm' });
  assert.equal(b.S.game.cfg.find(c => c.p === b.S.me).look, undefined);
}));

test('looks: others get the hat by its known id, and no other hat', () => world(async (srv, enter) => {
  const a = await enter('Ann'), b = await enter('Ben'), { HATS } = await import('../../src/cosmetics/list.js'), hat = HATS[0][0]; await together(a, b);
  a.S.send('profile', { look: { hat: 'not-a-hat' } }); await until(() => a.S.self.prof); b.S.send('profile', { look: { hat } });
  await until(() => b.S.self.prof.look?.hat); assert.equal(b.S.self.prof.look.hat, hat); assert.equal(a.S.self.prof.look?.hat, undefined);
  await until(() => a.S.lobby.people.find(p => p.p === b.S.me)?.look?.hat === hat); assert.equal(b.S.lobby.people.find(p => p.p === a.S.me).look, undefined); // the others see it in the lobby already
  a.S.send('profile', { robot: a.S.self.prof.robot }); a.S.inLobby('mode', { mode: 'private', format: '1v1' }); await until(() => a.S.lobby.mode === 'private'); await ready(a, b); a.S.inLobby('play'); await until(() => a.S.game);
  assert.equal(a.S.game.cfg.find(c => c.p === b.S.me).look.hat, hat); assert.equal(a.S.game.cfg.find(c => c.p === a.S.me).look, undefined);
}));
