// Stand-ins for the outside services of src/net/p2p/services.js, on this computer: a PeerJS server and Nostr relays, as far as the game speaks to them. For tests only.
//   node test/p2p/meet.mjs [port]     prints what to put into globalThis.__meet
import { createRequire } from 'node:module'; import crypto from 'node:crypto'; import http from 'node:http';
const { WebSocketServer } = createRequire(new URL('../../server/package.json', import.meta.url))('ws');
export async function meet(port = 0) {
  const srv = http.createServer((q, r) => { r.writeHead(404); r.end(); }), wss = new WebSocketServer({ server: srv, maxPayload: 100000, verifyClient: ({ req }) => !S.off.has(new URL(req.url, 'http://x').pathname.split('/')[1]) }), S = { log: [], off: new Set(), peers: new Map(), queue: new Map(), wss, srv };
  wss.on('connection', (ws, q) => {
    const u = new URL(q.url, 'http://x'), who = u.pathname.split('/')[1]; ws.who = who; S.log.push({ who, open: true, url: q.url }); ws.on('error', () => {});
    if (who === 'peerjs') { // like peerjs-server: one client per ID, the token keeps it, messages for somebody who is not there wait 5 s
      const id = u.searchParams.get('id'), token = u.searchParams.get('token'), old = S.peers.get(id); if (old && old.token !== token) { ws.send('{"type":"ID-TAKEN","payload":{"msg":"ID is taken"}}'); return ws.close(); } S.peers.set(id, { ws, token }); if (!old) ws.send('{"type":"OPEN"}'); for (const m of S.queue.get(id) || []) ws.send(m); S.queue.delete(id);
      ws.on('message', d => { const m = JSON.parse(d); S.log.push({ who, d: String(d) }); if (m.type === 'HEARTBEAT') return; m.src = id; const t = S.peers.get(m.dst); if (t) t.ws.send(JSON.stringify(m)); else { S.queue.set(m.dst, [...S.queue.get(m.dst) || [], JSON.stringify(m)]); setTimeout(() => { if (S.queue.delete(m.dst)) ws.send(JSON.stringify({ type: 'EXPIRE', src: m.dst, dst: id })); }, 5000).unref(); } }); ws.on('close', () => { if (S.peers.get(id)?.ws === ws) S.peers.delete(id); });
    } else { // a Nostr relay: checks the event's number, passes it to whoever asked for its tag, keeps nothing
      ws.want = new Map(); ws.on('message', d => { const m = JSON.parse(d); S.log.push({ who, d: String(d) }); if (m[0] === 'REQ') { ws.want.set(m[1], m[2]); ws.send(JSON.stringify(['EOSE', m[1]])); } else if (m[0] === 'EVENT') { const e = m[1], id = crypto.createHash('sha256').update(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])).digest('hex'), good = id === e.id && /^[0-9a-f]{128}$/.test(e.sig) && S.check?.(e) !== false; ws.send(JSON.stringify(['OK', e.id, good, good ? '' : 'invalid: bad event'])); if (good) for (const c of wss.clients) if (c.who === who && c !== ws) for (const [sub, f] of c.want) if (f.kinds.includes(e.kind) && e.tags.some(t => t[0] === 'x' && f['#x'].includes(t[1]))) c.send(JSON.stringify(['EVENT', sub, e])); } });
    }
  });
  await new Promise(r => srv.listen(port, '127.0.0.1', r)); const at = `ws://127.0.0.1:${srv.address().port}`; S.port = srv.address().port;
  S.services = { meet: [{ kind: 'peerjs', url: at + '/peerjs', name: 'local P', by: 'test', about: '#' }, { kind: 'nostr', url: at + '/n1', name: 'local 1', by: 'test', about: '#' }, { kind: 'nostr', url: at + '/n2', name: 'local 2', by: 'test', about: '#' }], stun: [] };
  /** takes a service away, for everybody who uses it now as well */
  S.down = (...l) => { for (const w of l) { S.off.add(w); for (const c of wss.clients) if (c.who === w) c.terminate(); } }; S.close = () => { for (const c of wss.clients) c.terminate(); srv.close(); }; return S;
}
if (process.argv[1]?.endsWith('meet.mjs')) { const m = await meet(+process.argv[2] || 0); console.log(JSON.stringify(m.services)); }
