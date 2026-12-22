// Scrimyard server: serves the game and runs the matches. npm start. Settings are environment variables, see docs/SERVER.md.
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Hub } from './lib/hub.js';
import { Pool } from './lib/pool.js';
import { openStore } from './lib/store.js';
import { loadContent, buildId } from './lib/content.js';
import { webHandler } from './lib/web.js';
import { Requests } from './lib/requests.js';
import { SoloRanked, Verifier, soloHandler } from './lib/solo.js';
import { qrText } from './lib/qr.js';
const HERE = path.dirname(fileURLToPath(import.meta.url));

/** private addresses first; virtual adapters (Docker, VirtualBox, WSL) last, other devices cannot reach those */
export function lanUrls(port, proto = 'http') { const l = []; for (const [name, as] of Object.entries(os.networkInterfaces())) for (const a of as || []) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) l.push([/docker|veth|vbox|virtual|vmnet|wsl|br-|utun|tailscale/i.test(name) ? 2 : a.address.startsWith('192.168.') ? 0 : 1, `${proto}://${a.address}:${port}`]); return l.sort((a, b) => a[0] - b[0]).map(x => x[1]); }

export async function startServer(o = {}) {
  const E = process.env, cfg = { port: +(E.PORT ?? 8080), host: E.HOST || '0.0.0.0', dir: E.DATA_DIR || path.join(HERE, 'data'), store: E.STORE || 'auto', workers: +(E.WORKERS || 0) || undefined, publicUrl: (E.PUBLIC_URL || '').replace(/\/$/, ''), perIp: +(E.MAX_PER_IP || 60), proxy: E.TRUST_PROXY === '1', origins: (E.ALLOW_ORIGIN || '').split(',').filter(Boolean), freeChat: E.FREE_CHAT === '1', keepReplays: +(E.KEEP_REPLAYS || 2000), solo: E.SOLO === '1', cert: E.TLS_CERT, key: E.TLS_KEY, quiet: false, opts: {}, ...o };
  const log = (...a) => { if (!cfg.quiet) console.log(new Date().toISOString().slice(11, 19), ...a); }, build = buildId(), content = loadContent(), store = await openStore(cfg.dir, { kind: cfg.store }), rdir = cfg.dir && path.join(cfg.dir, 'replays'); if (rdir) fs.mkdirSync(rdir, { recursive: true });
  let hub; const pool = new Pool({ size: cfg.workers, build, onMessage: m => hub?.fromPool(m) }), urls = [];
  const saveReplay = (id, r) => { if (!rdir) return; zlib.gzip(JSON.stringify(r), (e, b) => { if (e) return; fs.writeFile(path.join(rdir, id + '.json.gz'), b, () => { if (++saved % 50 === 1) prune(); }); }); }; let saved = 0;
  const prune = () => { try { const l = fs.readdirSync(rdir).map(f => [fs.statSync(path.join(rdir, f)).mtimeMs, f]).sort((a, b) => b[0] - a[0]); for (const [, f] of l.slice(cfg.keepReplays)) fs.unlinkSync(path.join(rdir, f)); } catch {} };
  hub = new Hub({ store, pool, content, build, log, urls, opts: { freeChat: cfg.freeChat, saveReplay, ...cfg.opts } });
  const solo = cfg.solo ? new SoloRanked({ store, content, verifier: new Verifier(), saveReplay: (id, text) => { if (rdir) fs.writeFile(path.join(rdir, id + '.sr1.txt'), text, () => { if (++saved % 50 === 1) prune(); }); } }) : null; if (solo) { const gone = store.removeAccount.bind(store); store.removeAccount = id => { solo.forget(id); gone(id); }; }
  const handler = webHandler({ build, solo: solo && soloHandler(solo), urls, requests: new Requests(cfg.dir), ipOf: q => cfg.proxy && String(q.headers['x-forwarded-for'] || '').split(',').at(-1).trim() || q.socket.remoteAddress || '?', status: () => ({ online: [...hub.people.values()].filter(p => p.conn).length, rooms: hub.rooms.size, ...pool.stats }) }), tls = cfg.cert && cfg.key, server = tls ? https.createServer({ cert: fs.readFileSync(cfg.cert), key: fs.readFileSync(cfg.key) }, handler) : http.createServer(handler);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false }), ips = new Map(), refuse = (sock, line) => { sock.write(`HTTP/1.1 ${line}\r\nConnection: close\r\n\r\n`); sock.destroy(); };
  server.on('upgrade', (q, sock, head) => {
    sock.on('error', () => {}); const ip = cfg.proxy && String(q.headers['x-forwarded-for'] || '').split(',').at(-1).trim() || sock.remoteAddress || '?'; if (q.url.split('?')[0] !== '/ws') return refuse(sock, '404 Not Found');
    const or = q.headers.origin; if (or) { let host = null; try { host = new URL(or).host; } catch {} if (host !== q.headers.host && !cfg.origins.includes(or)) return refuse(sock, '403 Forbidden'); } if ((ips.get(ip) || 0) >= cfg.perIp) return refuse(sock, '429 Too Many Requests');
    wss.handleUpgrade(q, sock, head, ws => {
      ips.set(ip, (ips.get(ip) || 0) + 1); const conn = { ip, send: t => { if (ws.readyState === 1) ws.send(t); }, close: (c, w) => { ws.close(c, w); setTimeout(() => ws.terminate(), 2000).unref(); }, buffered: () => ws.bufferedAmount }; hub.open(conn); ws.alive = true; const hello = setTimeout(() => { if (!conn.person) ws.terminate(); }, 10000);
      ws.on('pong', () => { ws.alive = true; }); ws.on('error', () => {}); ws.on('message', (d, bin) => { ws.alive = true; if (bin) return hub.bad(conn); hub.message(conn, d.toString()); }); ws.on('close', () => { clearTimeout(hello); const n = ips.get(ip) - 1; if (n > 0) ips.set(ip, n); else ips.delete(ip); hub.closed(conn); });
    });
  });
  const beat = setInterval(() => { for (const ws of wss.clients) { if (!ws.alive || ws.bufferedAmount > 2e6) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 8000), tick = setInterval(() => { try { hub.tick(); } catch (e) { console.error('tick', e); } }, 50);
  await new Promise((ok, bad) => { server.once('error', bad); server.listen(cfg.port, cfg.host, ok); }); const port = server.address().port; if (cfg.publicUrl) urls.push(cfg.publicUrl); else urls.push(...lanUrls(port, tls ? 'https' : 'http')); if (!urls.length) urls.push(`http://localhost:${port}`);
  return { server, hub, solo, pool, store, port, urls, build, wss, async close() { clearInterval(beat); clearInterval(tick); hub.shutdown(); await new Promise(r => setTimeout(r, 100)); for (const c of wss.clients) c.terminate(); server.closeAllConnections?.(); await new Promise(r => server.close(r)); await pool.close(); await solo?.verifier.close(); store.close(); } };
}

process.stdout.on('error', () => {});
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let s; try { s = await startServer(); } catch (e) { console.error(e.code === 'EADDRINUSE' ? `Port ${process.env.PORT || 8080} is in use. Try another one: PORT=8090 npm start` : e); process.exit(1); }
  console.log(`\nScrimyard server ${s.build}, ${s.pool.size} match ${s.pool.size === 1 ? 'thread' : 'threads'}, ${s.store.kind} storage\n\nOpen on phones and laptops on the same Wi-Fi:\n${s.urls.map(u => '  ' + u).join('\n')}\n\nOn this computer: http://localhost:${s.port}    Big code for a projector: http://localhost:${s.port}/host\n`); if (process.stdout.isTTY || process.env.QR === '1') console.log(qrText(s.urls[0])); console.log('Ctrl+C stops the server.\n');
  let stopping = false; for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { if (stopping) process.exit(1); stopping = true; console.log('Stopping'); await s.close(); process.exit(0); }); process.on('unhandledRejection', e => console.error('unhandled', e));
}
