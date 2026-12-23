// What two browsers have to tell each other, in about 100 bytes instead of 1,500 letters. The other side's text never reaches the browser as it came: only numbers that were checked here
// go into a description written by us. Data channels only.
const HEAD = 0xb1, RE = /^candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)\b/i, MDNS = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i, MAXC = 8;
const v4 = s => { const p = s.split('.'); if (p.length !== 4) return null; const b = p.map(Number); return b.every((x, i) => Number.isInteger(x) && x >= 0 && x < 256 && String(x) === p[i]) ? b : null; };
function v6(s) { if (!/^[0-9a-f:.]+$/i.test(s) || !s.includes(':')) return null; const last = v4(s.slice(s.lastIndexOf(':') + 1)); if (last) s = s.slice(0, s.lastIndexOf(':') + 1) + (last[0] << 8 | last[1]).toString(16) + ':' + (last[2] << 8 | last[3]).toString(16); const h = s.split('::'); if (h.length > 2) return null; const w = x => x ? x.split(':') : [], a = w(h[0]), b = w(h[1]), n = 8 - a.length - b.length; if (h.length === 2 ? n < 1 : n !== 0) return null; const l = [...a, ...Array(n).fill('0'), ...b].map(x => /^[0-9a-f]{1,4}$/i.test(x) ? parseInt(x, 16) : -1); return l.includes(-1) ? null : l.flatMap(x => [x >> 8, x & 255]); }
const line = (sdp, k) => new RegExp('^a=' + k + ':(.*?)\\s*$', 'm').exec(sdp)?.[1];
/** {ufrag, pwd, print: 32 bytes, list: [{kind:'host'|'srflx', at, port}]} of our own description */
export function readSdp(sdp) {
  const print = /^sha-256 ([0-9A-F:]{95})$/i.exec(line(sdp, 'fingerprint') || '')?.[1].split(':').map(x => parseInt(x, 16)), list = []; if (!print) throw new Error('no SHA-256 fingerprint');
  for (const l of sdp.split(/\r?\n/)) { const m = l.startsWith('a=candidate:') && RE.exec(l.slice(2)); if (m && +m[2] > 9 && !list.some(c => c.at === m[1] && c.port === +m[2])) list.push({ kind: m[3].toLowerCase(), at: m[1].toLowerCase(), port: +m[2] }); }
  return { ufrag: line(sdp, 'ice-ufrag'), pwd: line(sdp, 'ice-pwd'), print, mid: line(sdp, 'mid') || '0', list };
}
/** The addresses worth telling when there are more than fit: the ones seen from outside first, then the local ones, IPv4 before IPv6. */
const pickBest = l => [...l].sort((a, b) => (a.kind === 'srflx' ? 0 : 1) - (b.kind === 'srflx' ? 0 : 1) || a.at.includes(':') - b.at.includes(':')).slice(0, MAXC);
export function pack(d) {
  const o = [HEAD, d.ufrag.length, ...[...d.ufrag].map(c => c.charCodeAt(0)), d.pwd.length, ...[...d.pwd].map(c => c.charCodeAt(0)), ...d.print], L = [];
  for (const c of pickBest(d.list)) { const m = MDNS.exec(c.at), a = v4(c.at) || v6(c.at) || m && m.slice(1).join('').match(/../g).map(x => parseInt(x, 16)); if (a) L.push([(c.kind === 'srflx' ? 4 : 0) | (m ? 2 : a.length === 4 ? 0 : 1), ...a, c.port >> 8, c.port & 255]); }
  return Uint8Array.from([...o, L.length, ...L.flat()]);
}
/** The same object back, or null when anything about it is wrong. */
export function unpack(b) {
  try {
    let i = 0; const u8 = () => { if (i >= b.length) throw 0; return b[i++]; }, take = n => { if (i + n > b.length) throw 0; return [...b.subarray(i, i += n)]; }, word = (a, z) => { const s = String.fromCharCode(...take(u8())); if (s.length < a || s.length > z || !/^[A-Za-z0-9+/]+$/.test(s)) throw 0; return s; };
    if (u8() !== HEAD) return null; const d = { ufrag: word(4, 64), pwd: word(22, 128), print: take(32), mid: '0', list: [] }, n = u8(); if (n > MAXC) return null;
    for (let k = 0; k < n; k++) { const f = u8(), t = f & 3; if (f > 6 || t === 3) return null; const a = take(t ? 16 : 4), port = u8() << 8 | u8(); if (port < 10) return null; const x = a.map(v => v.toString(16).padStart(2, '0')).join(''); d.list.push({ kind: f & 4 ? 'srflx' : 'host', port, at: t === 0 ? a.join('.') : t === 2 ? x.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5.local') : x.match(/.{4}/g).map(w => parseInt(w, 16).toString(16)).join(':') }); }
    return i === b.length ? d : null;
  } catch { return null; }
}
/** A full description for setRemoteDescription. mid: the one our own browser used. */
export function writeSdp(d, type, mid = '0') {
  const c = d.list.map((c, i) => `a=candidate:${i + 1} 1 udp ${((c.kind === 'host' ? 126 : 100) * 2 ** 24 + (65535 - i) * 256 + 255)} ${c.at} ${c.port} typ ${c.kind}${c.kind === 'srflx' ? ' raddr 0.0.0.0 rport 0' : ''}`);
  return ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', `a=group:BUNDLE ${mid}`, 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', ...c, 'a=end-of-candidates', `a=ice-ufrag:${d.ufrag}`, `a=ice-pwd:${d.pwd}`, `a=fingerprint:sha-256 ${d.print.map(x => x.toString(16).padStart(2, '0').toUpperCase()).join(':')}`, `a=setup:${type === 'offer' ? 'actpass' : 'active'}`, `a=mid:${mid}`, 'a=sctp-port:5000', 'a=max-message-size:65536', ''].join('\r\n');
}
