// One direct connection between two browsers: a sure channel for the lobby (JSON, in order) and a fast one for sticks and pictures of the match (binary, lost packets are not sent again).
import { readSdp, pack, unpack, writeSdp } from './sdp.js';
import { toB64, fromB64 } from '../codec.js';

const SNAP = 1, INPUT = 2, PING = 3, PONG = 4, enc = new TextEncoder(), dec = new TextDecoder('utf-8', { fatal: true });
const GATHER = 1500, FULL = 12000; // ms to wait for our own addresses at most; bytes that may wait in the fast channel before a picture is left out
/** {m, s, e} or {im, i} as bytes. The base64 of codec.js turns back into the bytes it was made from. */
export function packFast(d) {
  const input = 'i' in d, s = input ? d.i : d.s, raw = fromB64(s, 6000); if (!raw || toB64(raw) !== s) return null; const e = input ? new Uint8Array(0) : enc.encode(JSON.stringify(d.e || [])), b = new Uint8Array(7 + e.length + raw.length), v = new DataView(b.buffer);
  b[0] = input ? INPUT : SNAP; v.setUint32(1, (input ? d.im : d.m) >>> 0); v.setUint16(5, e.length); b.set(e, 7); b.set(raw, 7 + e.length); return b;
}
export function readFast(b) {
  if (b.length < 8) return null; const v = new DataView(b.buffer, b.byteOffset, b.byteLength), m = v.getUint32(1), n = v.getUint16(5); if (7 + n >= b.length) return null; const raw = toB64(b.subarray(7 + n));
  if (b[0] === INPUT) return n ? null : { im: m, i: raw }; if (b[0] !== SNAP) return null; try { const e = JSON.parse(dec.decode(b.subarray(7, 7 + n))); return Array.isArray(e) ? { m, s: raw, e } : null; } catch { return null; }
}
export class Link {
  /** on: {json(obj), fast(obj), open(), closed(why)}; most: {json, fast} the largest message in bytes that is accepted */
  constructor({ ice = [], on, most = { json: 16384, fast: 6000 }, RTC = globalThis.RTCPeerConnection }) {
    Object.assign(this, { on, most, state: 'new', rtt: null, bytes: { in: 0, out: 0 }, skipped: 0, made: performance.now() }); const pc = this.pc = new RTC({ iceServers: ice.map(urls => ({ urls })), bundlePolicy: 'max-bundle' });
    const sure = this.sure = pc.createDataChannel('sure', { negotiated: true, id: 0 }), fast = this.fast = pc.createDataChannel('fast', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 }); fast.binaryType = 'arraybuffer';
    const ready = () => { if (this.state === 'new' && sure.readyState === 'open' && fast.readyState === 'open') { this.state = 'open'; this.heard = performance.now(); this.ping(); this.beat = setInterval(() => this.ping(), 1000); on.open?.(); } }; sure.onopen = fast.onopen = ready;
    sure.onmessage = e => this.gotJson(e.data); fast.onmessage = e => this.gotFast(e.data); sure.onclose = fast.onclose = () => this.close('lost'); pc.onconnectionstatechange = () => { if (pc.connectionState === 'closed' || pc.connectionState === 'failed' && !(this.patient && this.state === 'new')) this.close(this.state === 'open' ? 'lost' : 'blocked'); }; // patient: the answer still travels by hand
  }
  gotJson(t) { this.heard = performance.now(); if (typeof t !== 'string' || t.length > this.most.json) return this.on.bad?.(); this.bytes.in += t.length; let d; try { d = JSON.parse(t); } catch { return this.on.bad?.(); } if (d && typeof d === 'object' && !Array.isArray(d)) this.on.json(d); else this.on.bad?.(); }
  gotFast(a) {
    this.heard = performance.now(); if (!(a instanceof ArrayBuffer) || a.byteLength > this.most.fast || !a.byteLength) return this.on.bad?.(); const b = new Uint8Array(a); this.bytes.in += b.length;
    if (b[0] === PING) { if (b.length === 9) { b[0] = PONG; this.raw(b); } this.on.ping?.(); return; } if (b[0] === PONG) { if (b.length === 9) { const ms = performance.now() - new DataView(a).getFloat64(1); if (ms >= 0 && ms < 1e4) this.rtt = this.rtt === null ? ms : this.rtt + (ms - this.rtt) * .3; } return; }
    const d = readFast(b); if (d) this.on.fast(d); else this.on.bad?.();
  }
  raw(b) { if (this.fast.readyState !== 'open') return false; try { this.fast.send(b); this.bytes.out += b.length; return true; } catch { return false; } }
  ping() { const b = new Uint8Array(9); b[0] = PING; new DataView(b.buffer).setFloat64(1, performance.now()); this.raw(b); }
  /** A picture that cannot leave now is old when it can: leave it out. */
  sendFast(b) { if (this.fast.bufferedAmount > FULL) { this.skipped++; return false; } return this.raw(b); }
  send(obj) { if (this.sure.readyState !== 'open') return false; const t = JSON.stringify(obj); try { this.sure.send(t); this.bytes.out += t.length; return true; } catch { return false; } }
  // ---- the two descriptions. Each is complete: our own addresses are collected first, so one message each way is enough.
  async gathered() { const pc = this.pc; await new Promise(ok => { const t = setTimeout(ok, GATHER); let soon; const end = () => { clearTimeout(t); clearTimeout(soon); ok(); }; if (pc.iceGatheringState === 'complete') end(); pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && end()); pc.addEventListener('icecandidate', e => { if (e.candidate?.type === 'srflx' || / typ srflx/.test(e.candidate?.candidate || '')) soon ||= setTimeout(end, 150); }); }); const d = readSdp(pc.localDescription.sdp); this.mid = d.mid; this.found = d.list; return pack(d); }
  async offer() { await this.pc.setLocalDescription(await this.pc.createOffer()); return this.gathered(); }
  async answer(theirs) { const d = unpack(theirs); if (!d) throw new Error('bad description'); await this.pc.setRemoteDescription({ type: 'offer', sdp: writeSdp(d, 'offer') }); await this.pc.setLocalDescription(await this.pc.createAnswer()); return this.gathered(); }
  async accept(theirs) { const d = unpack(theirs); if (!d || this.pc.signalingState !== 'have-local-offer') throw new Error('bad description'); await this.pc.setRemoteDescription({ type: 'answer', sdp: writeSdp(d, 'answer', this.mid) }); }
  silent() { return this.state === 'open' ? performance.now() - this.heard : 0; }
  /** Nothing heard for `ms`, and the browser below says too that the other side is gone. If it still answers down there, only the other page is busy (it loads the field, say): then wait four times as long. */
  dead(ms) { const s = this.silent(); return s > ms && (s > 4 * ms || this.pc.connectionState !== 'connected'); }
  /** last words, then the end */
  bye(obj) { this.send(obj); setTimeout(() => this.close('closed'), 300); }
  close(why = 'closed') { if (this.state === 'closed') return; const was = this.state; this.state = 'closed'; clearInterval(this.beat); try { this.pc.close(); } catch {} this.on.closed?.(why, was); }
}
/** Lets `rate` things a second through, `burst` at once. */
export class Bucket { constructor(rate, burst) { Object.assign(this, { rate, burst, left: burst, at: performance.now(), over: 0 }); } take() { const t = performance.now(); this.left = Math.min(this.burst, this.left + (t - this.at) / 1000 * this.rate); this.at = t; if (this.left < 1) { this.over++; return false; } this.left--; return true; } }
