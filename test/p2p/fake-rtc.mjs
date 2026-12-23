// RTCPeerConnection without a browser, as far as src/net/p2p/link.js uses it: descriptions that really go through sdp.js, and two channels with delay and loss. net.walls: true = no direct way, as between two strict networks.
export function rtcWorld({ delay = 10, loss = 0 } = {}) {
  const net = { delay, loss, walls: false, pcs: new Map(), n: 0, sent: [] }, wait = (f, ms) => setTimeout(f, ms);
  class Channel { constructor(pc, sure) { Object.assign(this, { pc, sure, readyState: 'connecting', bufferedAmount: 0 }); } send(d) { if (this.readyState !== 'open') throw new Error('InvalidStateError'); const o = this.pc.other, c = o && (this.sure ? o.chans[0] : o.chans[1]); if (!this.sure && Math.random() < net.loss) return; const data = typeof d === 'string' ? d : d.slice().buffer; wait(() => c?.readyState === 'open' && this.pc.wire !== 'cut' && c.onmessage?.({ data }), net.delay); } }
  return Object.assign(net, { RTC: class {
    constructor() { this.connectionState = 'new'; this.signalingState = 'stable'; this.iceGatheringState = 'new'; this.chans = []; this.u = 'ab' + String(net.n++).padStart(4, '0'); net.pcs.set(this.u, this); this.port = 40000 + net.n; }
    addEventListener() {} createDataChannel(name, o) { const c = new Channel(this, o.ordered !== false); this.chans.push(c); return c; }
    text(type) { return { type, sdp: `v=0\r\na=candidate:1 1 udp 2122260223 192.168.1.${1 + net.n % 200} ${this.port} typ host generation 0\r\na=ice-ufrag:${this.u}\r\na=ice-pwd:abcdefghijklmnopqrstuvwx\r\na=fingerprint:sha-256 ${Array(32).fill('AB').join(':')}\r\na=mid:0\r\n` }; }
    async createOffer() { return this.text('offer'); } async createAnswer() { return this.text('answer'); }
    async setLocalDescription(d) { this.localDescription = d; this.iceGatheringState = 'complete'; this.signalingState = d.type === 'offer' ? 'have-local-offer' : 'stable'; this.meet(); }
    async setRemoteDescription(d) { this.remote = /ice-ufrag:(\S+)/.exec(d.sdp)[1]; if (d.type === 'answer') this.signalingState = 'stable'; this.meet(); }
    meet() { const o = net.pcs.get(this.remote); if (!o || o.remote !== this.u || !this.localDescription || !o.localDescription || this.other) return; if (net.walls) { for (const p of [this, o]) wait(() => { p.connectionState = 'failed'; p.onconnectionstatechange?.(); }, 60); return; } this.other = o; o.other = this; wait(() => { for (const p of [this, o]) if (p.connectionState !== 'closed') { p.connectionState = 'connected'; for (const c of p.chans) { c.readyState = 'open'; c.onopen?.(); } } }, net.delay * 3); }
    close() { this.connectionState = 'closed'; const o = this.other; for (const c of this.chans) c.readyState = 'closed'; if (o && this.wire !== 'cut') wait(() => { for (const c of o.chans) if (c.readyState === 'open') { c.readyState = 'closed'; c.onclose?.(); } }, net.delay); }
    /** the cable is pulled: nothing arrives any more, and nobody is told */
    cut() { for (const p of [this, this.other]) if (p) { p.wire = 'cut'; wait(() => { if (p.connectionState === 'connected') p.connectionState = 'disconnected'; }, 3000); } }
  } });
}
