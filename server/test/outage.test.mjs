// The line of the server fails, or its process stands still: such a match counts for nobody. Pulling the own plug still costs. On the real hub with a clock of its own (crowd.mjs).
import test from 'node:test'; import assert from 'node:assert/strict';
import { world } from './crowd.mjs';
const same = assert.equal, soon = () => new Promise(f => setImmediate(f)), L = D => D.length > 2 ? 'r2' : 'r1';
/** drivers with 900 % each, in a ranked match that has run for a minute. ips: one per driver; others: people who are online and do not play */
async function match(ips, { others = [], W = null, D = null, load = true } = {}) {
  W ||= await world(); const names = ['Ann', 'Ben', 'Cho', 'Dan']; D ||= ips.map((ip, i) => W.driver(names[i], { ip })); const more = others.map((ip, i) => W.driver('Other ' + i, { ip }));
  for (const d of D) { W.store.setRating(d.id, W.hub.s, L(D), { r: 1500, rd: 60, vol: .06, games: 30, wins: 15, losses: 15, ties: 0, at: W.clock.t - 3600e3, pts: 900, peak: 900 }); d.last.found = d.last.end = null; d.say('queue', { q: 'ranked' + D.length / 2 }); }
  for (let i = 0; i < 60 && !D.every(d => d.last.found); i++) W.run(1000); for (const d of D) d.say('accept', { id: d.last.found.id, on: true }); const [[id, r]] = W.hub.matches; if (load) { for (const d of D) d.say('loaded', { m: d.last.start.m }); W.run(60000, 1000); }
  const red = D.filter(d => r.run.cfg.find(c => c.p === d.id).seat < 2), blue = D.filter(d => !red.includes(d)); return { W, D, id, r, red, blue, more };
}
const cut = (W, l) => { for (const d of l) W.hub.closed(d.conn); }, wait = async (W, s) => { for (let i = 0; i < s; i++) { W.run(1000, 1000); await soon(); } };
const back = (W, d, ip = d.conn.ip) => W.driver(d.name, { key: d.key, ip }), pts = (W, d, l = 'r1') => W.hub.rating(d.id, l).pts, ban = (W, d) => W.hub.mm.blocked(d.id, W.clock.t / 1000);
const free = (M, l = L(M.D)) => { for (const d of M.D) { same(pts(M.W, d, l), 900, d.name); same(M.W.hub.rating(d.id, l).games, 30); same(ban(M.W, d), 0); } same(M.W.store.match(M.id) ?? null, null); same(M.W.hub.matches.size, 0); };
const left = (W, d, l = 'r1') => { same(pts(W, d, l), 870, d.name); assert.ok(ban(W, d) > 0); };

test('the line of the server fails: no progress, no rating, no pause, and everybody reads why', async () => {
  for (const ips of [['1', '2'], ['1', '2', '3', '4']]) {
    const M = await match(ips, { others: ['9'] }), { W, D } = M; cut(W, [...M.more, ...D.slice(1)]); await wait(W, 8); cut(W, [D[0]]); /* the server looks every 8 s who still answers */ await wait(W, 45); free(M);
    for (const d of D) { const b = back(W, d); same(b.last.end.aborted, 'line'); same(b.last.end.id, M.id); assert.match(b.last.info.text, /Everybody .* lost the connection .* does not count/); W.hub.closed(b.conn); same(back(W, d).last.end, undefined, 'only once'); }
  }
});
test('one driver, or one ALLIANCE, who pulls the plug has left, and reads it when they are back', async () => {
  const M = await match(['1', '2']), { W, D: [a, b] } = M; cut(W, [a]); await wait(W, 33); left(W, a); assert.ok(pts(W, b) > 900); const x = back(W, a); same(x.last.end.id, M.id); same(x.last.end.aborted, null); same(x.last.end.change.by, -30); same(x.last.end.change.away, true); assert.match(x.last.info.text, /away for more than 30 seconds/);
  const T = await match(['1', '2', '3', '4']); cut(T.W, T.red); await wait(T.W, 33); for (const d of T.red) left(T.W, d, 'r2'); for (const d of T.blue) assert.ok(pts(T.W, d, 'r2') > 900);
});
test('both gone, but not at the same time: two people who left', async () => { const M = await match(['1', '2']); cut(M.W, [M.D[0]]); await wait(M.W, 20); cut(M.W, [M.D[1]]); await wait(M.W, 40); left(M.W, M.D[0]); assert.ok(pts(M.W, M.D[1]) > 900); });
test('one Wi-Fi fails: a stranger who stays connected shows that it was not the server', async () => {
  let M = await match(['1', '1'], { others: ['9'] }); cut(M.W, M.D); for (let i = 0; i < 40; i++) { M.more[0].say('ping', { t: 1 }); await wait(M.W, 1); } for (const d of M.D) left(M.W, d);
  M = await match(['1', '1'], { others: ['1'] }); cut(M.W, M.D); for (let i = 0; i < 40; i++) { M.more[0].say('ping', { t: 1 }); await wait(M.W, 1); } for (const d of M.D) left(M.W, d);
  M = await match(['1', '2'], { others: ['9'] }); cut(M.W, M.D); for (let i = 0; i < 40; i++) { M.more[0].say('ping', { t: 1 }); await wait(M.W, 1); } free(M); // two networks at the same moment: nobody can do that alone
});
test('one ALLIANCE that reaches every line of the match cannot void it either', async () => {
  const M = await match(['1', '2', '3', '4'], { others: ['9'] }), { W } = M; W.hub.people.get(M.red[0].id).conn.ip = '1'; for (const d of [...M.blue]) d.conn.ip = '1'; M.red[1].conn.ip = '2'; cut(W, M.D); for (let i = 0; i < 40; i++) { M.more[0].say('ping', { t: 1 }); await wait(W, 1); } for (const d of M.D) left(W, d, 'r2');
});
test('one network and nobody else online: believed once a day; when others were cut off too, every time', async () => {
  const M = await match(['1', '1']), { W } = M; cut(W, M.D); await wait(W, 40); free(M); let D = M.D.map(d => back(W, d)); let N = await match(null, { W, D }); cut(W, D); await wait(W, 40); for (const d of D) left(W, d);
  const P = await match(['1', '1'], { others: ['9'] }); cut(P.W, [...P.D, ...P.more]); await wait(P.W, 40); free(P); P.more = [back(P.W, P.more[0])]; D = P.D.map(d => back(P.W, d)); N = await match(null, { W: P.W, D }); cut(P.W, [...D, ...P.more]); await wait(P.W, 40); free(N);
});
test('the line is back after 28 s: the first one is there at once, the others get their 30 seconds from then on', async () => {
  let M = await match(['1', '2']); cut(M.W, M.D); await wait(M.W, 28); back(M.W, M.D[0]); await wait(M.W, 5); back(M.W, M.D[1]); await wait(M.W, 40); same(M.W.hub.matches.size, 1, 'the match goes on'); for (const d of M.D) same(ban(M.W, d), 0);
  M = await match(['1', '2']); cut(M.W, M.D); await wait(M.W, 10); back(M.W, M.D[0]); await wait(M.W, 32); left(M.W, M.D[1]); assert.ok(pts(M.W, M.D[0]) > 900);
});
test('the line fails while the field loads: no pause from Ranked; one who drops out alone gets one, and reads it', async () => {
  let M = await match(['1', '2'], { load: false }); cut(M.W, M.D); await wait(M.W, 60); free(M); same(back(M.W, M.D[0]).last.end.aborted, 'line');
  M = await match(['1', '2'], { load: false }); M.D[1].say('loaded', { m: M.D[1].last.start.m }); cut(M.W, [M.D[0]]); await wait(M.W, 60); same(pts(M.W, M.D[0]), 900); assert.ok(ban(M.W, M.D[0]) > 0); same(ban(M.W, M.D[1]), 0); const x = back(M.W, M.D[0]); same(x.last.end.aborted, 'away'); assert.match(x.last.info.text, /called off/); same(M.D[1].last.end.aborted, 'no-show');
});
test('the line fails while a match waits for Accept: no pause either', async () => { const W = await world(), D = ['1', '2'].map((ip, i) => W.driver('D ' + i + 'x', { ip })); for (const d of D) d.say('queue', { q: 'ranked1' }); W.run(1000); assert.ok(D.every(d => d.last.found)); cut(W, D); await wait(W, 40); for (const d of D) same(ban(W, d), 0); });
test('the server stands still: 40 s void the match, 20 s do not count as time that somebody was away', async () => {
  let M = await match(['1', '2']); M.W.clock.t += 40000; M.W.run(100); await soon(); free(M); for (const d of M.D) same(d.last.end.aborted, 'server'); same(M.W.hub.mm.tickets.size, 0);
  M = await match(['1', '2']); M.W.clock.t += 40000; M.W.pool.end(M.id, { red: { total: 9 }, blue: { total: 5 }, winner: 'red' }); free(M); // the match thread went on without the drivers
  M = await match(['1', '2']); cut(M.W, [M.D[0]]); await wait(M.W, 15); M.W.clock.t += 20000; await wait(M.W, 10); same(M.W.hub.matches.size, 1); back(M.W, M.D[0]); await wait(M.W, 30); same(ban(M.W, M.D[0]), 0);
});
test('2v2: whoever comes back while the others still play reads it at once, and gets the result after the match', async () => {
  const M = await match(['1', '2', '3', '4']), { W } = M, a = M.red[0]; cut(W, [a]); await wait(W, 35); const x = back(W, a); assert.match(x.last.info.text, /away for more than 30 seconds/); same(x.last.end, undefined); W.pool.end(M.id, { red: { total: 90 }, blue: { total: 60 }, winner: 'red' }); same(x.last.end.id, M.id); same(x.last.end.change.by, -30);
});
test('an answer holds for all who went in that moment, and whoever left before counts for the networks', async () => {
  const M = await match(['1', '1', '1', '1']), { W, D } = M; W.hub.doubted = new Map([[D[2].id, W.clock.t]]); cut(W, D); await wait(W, 40); for (const d of D) left(W, d, 'r2'); // one of four had the benefit of the doubt already
  const N = await match(['1', '2', '3', '4'], { others: ['9'] }); for (const d of [...N.blue, N.red[0]]) d.conn.ip = '1'; N.red[0].say('leave'); await wait(N.W, 1); cut(N.W, [N.red[1], ...N.blue]); for (let i = 0; i < 40; i++) { N.more[0].say('ping', { t: 1 }); await wait(N.W, 1); } for (const d of N.D) left(N.W, d, 'r2');
});
