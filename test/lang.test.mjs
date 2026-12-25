// The Vietnamese laid over the game: src/ui/lang.js and the dictionary. node --import ./test/loader.mjs --test test/lang.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import * as L from '../src/ui/lang.js'; import vi from '../src/ui/vi.js';
const small = { default: { 'Play': 'Chơi', 'Red': 'Đỏ', 'Easy': 'Dễ', '{n} balls': '{n} quả', '{a} HIVE tipped, +20': 'HIVE {a} đã lật, +20', '{a} to {b}': '{b} từ {a}', 'Hold {k}': 'Giữ {k}', 'Left Shift': 'Shift trái', 'Done.': 'Xong.', 'Load': 'Lượt', 'Load%wheel': 'Tải', 'Press {flower}: go': 'Bấm {flower}: đi', 'robot': 'robot' } };
const NAMES = /\{[a-z]\d*\}/g, TOKENS = /\{[a-zA-Z]\w+\}/g;

test('English is given back untouched, and nothing is loaded for it', () => { const o = {}; assert.equal(L.lang(), 'en'); assert.equal(L.say('Play'), 'Play'); assert.equal(L.say(o), o); assert.equal(L.say(null), null); assert.equal(L.locale(), undefined); L.use(small); assert.equal(L.say('Play'), 'Play'); L.use(null); });
test('without a choice it is English; with AUTO the first language of the browser decides', async () => {
  const set = l => Object.defineProperty(globalThis, 'navigator', { value: { languages: l, language: l[0] }, configurable: true }), was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  set(['vi-VN', 'en']); assert.equal(L.guess(), L.AUTO ? 'vi' : 'en'); assert.equal(await L.begin('', false), 'en'); assert.equal(L.guess(true), 'vi'); assert.equal(await L.begin('en', true), 'en'); assert.equal(L.lang(), 'en');
  set(['en-US', 'vi']); assert.equal(L.guess(true), 'en'); assert.equal(await L.begin('', true), 'en'); assert.equal(await L.begin('vi', false), 'vi', 'a choice always counts'); await L.choose('en');
  set(['vi']); assert.equal(await L.begin('', true), 'vi'); await L.choose('en'); L.use(null); Object.defineProperty(globalThis, 'navigator', was);
});
test('sentences, placeholders, fallback', async () => {
  assert.equal(await L.choose('vi'), 'vi'); L.use(small); const s = L.say;
  assert.equal(s('Play'), 'Chơi'); assert.equal(s(' Play '), ' Chơi '); assert.equal(s('4 balls'), '4 quả'); assert.equal(s('Red HIVE tipped, +20'), 'HIVE Đỏ đã lật, +20');
  assert.equal(s('Nobody wrote this one'), 'Nobody wrote this one'); assert.equal(s('Done. Nobody wrote this one.'), 'Xong. Nobody wrote this one.'); assert.equal(s('12:30'), '12:30'); assert.equal(s(''), '');
  assert.equal(s('Many balls'), 'Many balls', '{n} is a number'); assert.equal(s('Hold Back'), 'Giữ Back', 'names on controllers stay'); assert.equal(s('Hold Left Shift'), 'Giữ Shift trái'); assert.equal(s('Press {flower}: go'), 'Bấm {flower}: đi');
  assert.equal(s('Load'), 'Lượt'); assert.equal(s('Load', 'wheel'), 'Tải'); assert.equal(s('Play', 'nowhere'), 'Chơi'); assert.equal(s('$& Easy to $1'), '$1 từ $& Easy'); assert.equal(L.quiet(() => s('Play')), 'Play');
  assert.equal(s('One long sentence that nobody ever wrote in here to that other long sentence'), 'One long sentence that nobody ever wrote in here to that other long sentence', 'a short pattern does not take what is no part of it');
  assert.equal(s(s('Play')), 'Chơi', 'Vietnamese is left alone'); assert.equal(s('constructor'), 'constructor');
  L.collect(true); L.missed.clear(); s('Something new'); assert.ok(L.missed.has('Something new')); L.collect(false);
});
test('a name with Vietnamese letters does not keep its sentence in English, and what is Vietnamese already is left alone', async () => {
  L.use({ default: vi }); await L.choose('vi'); const s = L.say, is = (a, b) => assert.equal(s(a), b); is('Paused by Đức', 'Đức đã tạm dừng'); is('Paused by Đức and Hà', 'Đức và Hà đã tạm dừng'); is('Đức: controller gone', 'Đức: mất tay cầm'); is('Đức is in. The matches that are still open were drawn again.', 'Đức đã vào. Các trận chưa đấu đã được xếp lại.'); is('Nguyễn Thị Minh Khai', 'Nguyễn Thị Minh Khai');
  const VI = /[àáâãèéêìíòóôõùúýăđĩũơưÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂĐĨŨƠƯ\u1ea0-\u1ef9]/, odd = []; for (const v of Object.values(vi)) for (const n of ['Đức', 'Minh', '7']) { const t = v.replace(/\{([a-z]\d*)\}/g, (_, k) => /^[nm]/.test(k) ? '3' : k[0] === 'k' ? 'Space' : n); if (VI.test(t) && s(t) !== t) odd.push(`${t} → ${s(t)}`); } assert.deepEqual(odd, []); L.use(small);
});
test('switching back gives English', async () => { assert.equal(await L.choose('en'), 'en'); assert.equal(L.say('Play'), 'Play'); assert.equal(L.locale(), undefined); });
test('the dictionary: every placeholder exists, no button picture is lost, no empty entry', () => {
  assert.ok(Object.keys(vi).length > 3000); for (const [k, v] of Object.entries(vi)) { assert.ok(typeof v === 'string' && v.trim(), k); for (const p of v.match(NAMES) || []) assert.ok(k.includes(p), `${k}: ${p}`); assert.deepEqual([...(v.match(TOKENS) || [])].sort(), [...(k.match(TOKENS) || [])].sort(), k); assert.equal(v, v.normalize('NFC'), k); assert.ok(!/  /.test(v), k); }
});
test('sentences of the game with their numbers', async () => {
  const d = await import('../src/ui/vi.js'); L.use(d); await L.choose('vi'); const s = L.say, is = (a, b) => assert.equal(s(a), b);
  is('Red 1, against two medium robots', 'Đỏ 1, đấu với hai robot vừa'); is('Blue 2, against one easy robot, no partner', 'Xanh 2, đấu với một robot dễ, không có đồng đội'); is('Red 1, field to yourself', 'Đỏ 1, một mình trên sân'); is('Red, 3 tips', 'Đỏ, 3 TIP'); is('3 to tip', 'còn 3 quả'); is('Blue 1 fouled Red 2', 'Xanh 1 phạm lỗi với Đỏ 2');
  is('Hold Space', 'Giữ Space'); is('Hold RT', 'Giữ RT'); is('Over 4, hold G', 'Quá 4, giữ G'); is('Open beta, so expect bugs. Unofficial fan-made simulator of the 2026-27 FTC game BIOBUZZ. Not affiliated with or endorsed by FIRST.', 'Bản beta mở nên có thể còn lỗi. Trình mô phỏng do người hâm mộ làm, không chính thức, cho game FTC BIOBUZZ mùa 2026-27. Không liên kết với FIRST và không được FIRST bảo trợ.');
  is('You stood 2.1 s at your shooting place before the first ball left (middle of 7 loads). Medium bots with this robot need 0.6 s.', 'Bạn đứng 2.1 giây ở chỗ bắn trước khi quả đầu bắn ra (trung vị của 7 lượt bóng). Bot mức Vừa với robot này cần 0.6 giây.');
  L.use(null); await L.choose('en');
});
