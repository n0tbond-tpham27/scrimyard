// Somebody you muted, on your page: covered in the chat until you tap the message, no bubble over the match. The real session (net/wsSession.js) and the real chat (ui/online/common.js) on a page of a few lines.
import test from 'node:test'; import assert from 'node:assert/strict';
class Node1 { constructor() { this.parentNode = null; } get isConnected() { return true; } remove() { const p = this.parentNode; if (p) { p.childNodes.splice(p.childNodes.indexOf(this), 1); this.parentNode = null; } } replaceWith(n) { const p = this.parentNode, i = p.childNodes.indexOf(this); n.remove(); p.childNodes[i] = n; n.parentNode = p; this.parentNode = null; } }
class Text1 extends Node1 { constructor(t) { super(); this.nodeType = 3; this.data = String(t); } get textContent() { return this.data; } set textContent(t) { this.data = String(t); } }
class El extends Node1 {
  constructor(tag) { super(); Object.assign(this, { nodeType: 1, tagName: tag.toUpperCase(), childNodes: [], attrs: {}, on: {}, dataset: {}, className: '', hidden: false, disabled: false, scrollTop: 0, scrollHeight: 0 }); this.style = { setProperty() {} }; }
  setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return this.attrs[k] ?? null; } addEventListener(k, f) { this.on[k] = f; } blur() { this.blurred = true; }
  append(...l) { for (const x of l) { const n = x instanceof Node1 ? x : new Text1(x); n.remove(); n.parentNode = this; this.childNodes.push(n); } } replaceChildren(...l) { for (const n of [...this.childNodes]) n.remove(); this.append(...l); }
  get children() { return this.childNodes.filter(n => n.nodeType === 1); } get firstChild() { return this.childNodes[0] ?? null; } get lastChild() { return this.childNodes.at(-1) ?? null; } get textContent() { return this.childNodes.map(n => n.textContent).join(''); } set textContent(t) { this.replaceChildren(t); }
  all(f) { return this.children.flatMap(c => [...(f(c) ? [c] : []), ...c.all(f)]); } get html() { return JSON.stringify([this.tagName, this.className, this.attrs, this.title, this.childNodes.map(n => n.html ?? n.data)]); }
}
globalThis.document = { createElement: t => new El(t), createElementNS: (_, t) => new El(t), createTextNode: t => new Text1(t), querySelector: () => null, addEventListener() {}, documentElement: { style: {} }, body: new El('body') }; globalThis.innerWidth = 844; globalThis.innerHeight = 390; globalThis.location ||= { hash: '', search: '', href: 'http://x/' }; globalThis.matchMedia ||= () => ({ matches: false, addEventListener() {} });
const { chatBox, overlay } = await import('../src/ui/online/common.js'), { ServerSession } = await import('../src/net/wsSession.js');

const COVER = 'Muted message. Tap to view', me = muted => ({ id: 'me', name: 'Ann', muted: muted.map(p => ({ p, n: 'Ben' })) });
function world() {
  let ws; class WS { constructor() { ws = this; this.readyState = 1; this.sent = []; } send(t) { this.sent.push(JSON.parse(t)); } close() {} }
  const S = new ServerSession({ url: 'ws://x', WebSocket: WS, disk: { get: () => ({}), set() {} }, profile: { nick: 'Ann' }, now: () => performance.now() }); S.dial(); const hear = o => ws.onmessage({ data: JSON.stringify(o) }); hear({ k: 'welcome', me: me([]) });
  hear({ k: 'room', code: 'ABCD', kind: 'custom', st: 'match', set: { chat: 'text' }, seats: [], people: [] }); return { S, hear, sent: () => ws.sent, says: (p, n, text) => hear({ k: 'chat', p, n, text }) };
}
const covers = e => e.all(x => x.className === 'on-cover'), line = (log, i) => log.children.at(i).textContent;

test('a covered message: the name shows, the text is nowhere until a tap, and a tap covers it again', () => {
  const { S, hear, says, sent } = world(), off = [], box = chatBox(S, off), log = box.children[0]; says('ben', 'Ben', 'first words'); says('cat', 'Cat', 'hello all'); assert.equal(line(log, 0), 'Ben: first words');
  S.cover('ben', true); assert.deepEqual(sent().at(-1), { k: 'cover', p: 'ben', on: true }); hear({ k: 'me', me: me(['ben']) }); assert.equal(line(log, 0), 'Ben: ' + COVER, 'what was there already is covered'); says('ben', 'Ben', 'second words'); assert.equal(line(log, 2), 'Ben: ' + COVER); assert.equal(S.lines.at(-1).text, 'second words', 'it did arrive'); assert.equal(line(log, 1), 'Cat: hello all', 'the others stay as they are');
  assert.ok(!/first words|second words/.test(box.html), 'not in an attribute either'); const [x, y] = covers(log); assert.equal(x.tagName, 'BUTTON'); assert.equal(x.attrs.type, 'button'); assert.equal(x.attrs['aria-expanded'], 'false');
  y.on.click({ detail: 1 }); assert.equal(line(log, 2), 'Ben: second words'); assert.equal(y.attrs['aria-expanded'], 'true'); assert.ok(y.blurred, 'Space shoots and does not press it again'); assert.equal(line(log, 0), 'Ben: ' + COVER, 'only this one'); hear({ k: 'me', me: me(['ben']) }); assert.equal(line(log, 2), 'Ben: second words', 'news about something else covers nothing');
  y.on.click({ detail: 0 }); assert.equal(line(log, 2), 'Ben: ' + COVER); assert.ok(!/second words/.test(box.html)); x.on.click({ detail: 0 }); assert.ok(!x.blurred, 'the keyboard stays on it'); assert.equal(line(chatBox(S, off).children[0], 0), 'Ben: ' + COVER, 'another look at the chat starts covered');
  hear({ k: 'me', me: me([]) }); assert.equal(covers(log).length, 0); assert.equal(line(log, 2), 'Ben: second words', 'unmuted: all of it is back');
});
test('own messages and those of the game are never covered; the list stays at 60', () => { const { S, hear, says } = world(), log = chatBox(S, []).children[0]; hear({ k: 'me', me: me(['ben', 'me']) }); S.say('mine'); hear({ k: 'chat', note: true, text: 'Ben left.' }); assert.equal(line(log, 0), 'Ann (you): mine'); assert.equal(line(log, 1), 'Ben left.'); for (let i = 0; i < 70; i++) says('ben', 'Ben', 'n' + i); assert.equal(log.children.length, 60); hear({ k: 'me', me: me([]) }); assert.equal(line(log, -1), 'Ben: n69'); assert.equal(log.children.length, 60); });
test('in a match: no bubble, no dot and no sound from somebody muted, and the message waits in the chat', () => {
  const { S, hear, says } = world(); let sounds = 0; const g = { mode: 'match', role: 'driver', sim: null }, app = { audio: { sfx: new Proxy({}, { get: () => () => sounds++ }) } }; S.game = g; const el = overlay(S, g, app), [, peek, box] = el.children, dot = el.all(x => x.tagName === 'I')[0];
  says('ben', 'Ben', 'one'); says('cat', 'Cat', 'two'); assert.equal(peek.children.length, 2); assert.equal(dot.hidden, false); hear({ k: 'me', me: me(['ben']) }); assert.equal(peek.textContent, 'Cat: two', 'the bubble that is up goes'); peek.replaceChildren(); dot.hidden = true;
  says('ben', 'Ben', 'three'); assert.equal(peek.children.length, 0); assert.equal(dot.hidden, true); assert.equal(sounds, 0); assert.equal(line(box.children[0], -1), 'Ben: ' + COVER); assert.ok(!/three/.test(el.html)); says('cat', 'Cat', 'four'); assert.equal(peek.textContent, 'Cat: four'); S.game = null; // ends the timers of the overlay
});
test('sessions without accounts have nobody to mute', () => { const S = { transport: 'p2p', lines: [], on: (_, f) => { S.f ||= f; return () => {}; }, say() {} }, log = chatBox(S, []).children[0]; S.f({ peer: 'a', nick: 'Ben', text: 'hi' }); assert.equal(line(log, 0), 'Ben: hi'); });
