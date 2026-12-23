// Finding each other: sends short locked messages through all meeting points of services.js at once and hands over what arrives. Addresses are 32 hex signs; the text is seal()ed by the caller's key.
import { bytes, hex, seal, open } from './code.js';
import { signer, event, KIND } from './nostr.js';

const ADDRESS = /^[0-9a-f]{32}$/, MAX = 6000;
/** One line to one meeting point. how: {hello(ws), hear(data) -> [from, text] | true when it is ready | undefined, wrap(to, text) -> string | Promise} */
class Line {
  constructor(sig, S) { this.sig = sig; this.S = S; this.state = 'wait'; this.tries = 0; this.queue = []; this.dial(); }
  set(s) { if (this.state === s) return; this.state = s; this.sig.fire(); }
  dial() {
    if (this.sig.closed) return; const how = this.how = KINDS[this.S.kind](this.sig, this.S), W = this.sig.WebSocket; let ws; try { ws = new W(how.url); } catch { return this.lost(); } this.ws = ws; const late = setTimeout(() => ws.close(), 8000);
    ws.onopen = () => { how.hello?.(ws); if (!how.hears) ready(); }; const ready = () => { clearTimeout(late); this.tries = 0; this.set('up'); for (const [to, t] of this.queue.splice(0)) this.send(to, t); };
    ws.onmessage = e => { if (typeof e.data !== 'string' || e.data.length > MAX) return; let d; try { d = JSON.parse(e.data); } catch { return; } const r = how.hear(d); if (r === true) ready(); else if (r === false) ws.close(); else if (r) this.sig.arrived(r); };
    ws.onclose = () => { clearTimeout(late); if (ws === this.ws) this.lost(); }; ws.onerror = () => {}; this.beat = this.beat || setInterval(() => { if (this.state === 'up' && how.beat) try { this.ws.send(this.how.beat); } catch {} }, 20000);
  }
  lost() { if (this.sig.closed) return; this.set('down'); clearTimeout(this.again); this.again = setTimeout(() => this.dial(), Math.min(20000, 700 * 2 ** this.tries++) * (0.7 + Math.random() * 0.6)); }
  async send(to, text) { if (this.state !== 'up') { this.queue.push([to, text]); if (this.queue.length > 4) this.queue.shift(); return; } try { const m = await this.how.wrap(to, text); if (this.ws.readyState === 1) this.ws.send(m); } catch {} }
  close() { clearInterval(this.beat); clearTimeout(this.again); try { this.ws?.close(); } catch {} }
}
const KINDS = {
  // PeerJS's own server: made for exactly this. It knows us by an ID and hands a message to the ID it is for.
  peerjs: (sig, S) => ({ hears: true, url: `${S.url}?key=peerjs&id=sy${sig.inbox}&token=${sig.pass}&version=1.5.5`, beat: '{"type":"HEARTBEAT"}', hear: d => d?.type === 'OPEN' ? true : d?.type === 'ID-TAKEN' || d?.type === 'ERROR' ? false : d?.type === 'OFFER' ? d.payload?.x : undefined, wrap: (to, x) => JSON.stringify({ type: 'OFFER', dst: 'sy' + to, payload: { x } }) }),
  // A Nostr relay: asks for everything with our address on it. "OK false" and "CLOSED" mean that it does not want us.
  nostr: (sig, S) => { const id = 's' + hex(bytes(4)); return { url: S.url, hello: ws => ws.send(JSON.stringify(['REQ', id, { kinds: [KIND], '#x': [sig.inbox] }])), hear: d => !Array.isArray(d) ? undefined : d[0] === 'EVENT' ? d[2]?.kind === KIND && d[2].content : d[0] === 'CLOSED' && d[1] === id ? false : undefined, wrap: async (to, x) => JSON.stringify(['EVENT', await event(sig.who ||= signer(bytes(32)), to, x)]) }; },
};
export class Signal {
  /** list: services().meet; inbox: our address; pass: keeps the address ours; key: from roomKeys(); on(message) */
  constructor({ list, inbox, pass, key, on, change = () => {}, WebSocket = globalThis.WebSocket }) { Object.assign(this, { inbox, pass, key, on, change, WebSocket, closed: false, seen: new Set(), busy: 0, spent: 0, at: 0 }); if (!ADDRESS.test(inbox)) throw new Error('bad address'); this.lines = list.map(S => new Line(this, S)); }
  fire() { if (!this.closed) this.change(this); }
  get up() { return this.lines.filter(l => l.state === 'up').length; } get tried() { return this.lines.every(l => l.state !== 'wait'); }
  /** Anybody can throw things at an address, so opening them is limited: 40 at once, then 10 a second. */
  async arrived(text) {
    const t = performance.now(); this.spent = Math.max(0, this.spent - (t - this.at) / 100); this.at = t; if (this.spent > 40 || typeof text !== 'string' || text.length > MAX) return; this.spent++;
    const m = await open(this.key, text, this.inbox); if (!m || this.closed || typeof m.n !== 'string' || !/^[0-9a-f]{16}$/.test(m.n) || this.seen.has(m.n)) return; this.seen.add(m.n); if (this.seen.size > 400) this.seen.delete(this.seen.values().next().value); this.on(m);
  }
  async send(to, obj) { if (!ADDRESS.test(to)) return; const text = await seal(this.key, { ...obj, n: hex(bytes(8)) }, to); if (!this.closed) for (const l of this.lines) l.send(to, text); }
  /** the page was asleep: ask every dead line again at once */
  wake() { for (const l of this.lines) if (l.state === 'down' || l.ws?.readyState > 1) { clearTimeout(l.again); l.tries = 0; l.dial(); } }
  close() { this.closed = true; for (const l of this.lines) l.close(); }
}
