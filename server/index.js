// Scrimyard server: serves the game and runs the matches. npm start. Settings are environment variables, see docs/SERVER.md.
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Hub } from './lib/hub.js';
import { Pool, limits } from './lib/pool.js';
import { openStore } from './lib/store.js';
import { loadContent, buildId, simId } from './lib/content.js';
import { webHandler } from './lib/web.js';
import { Requests } from './lib/requests.js';
import { Bugs } from './lib/bugs.js';
import { SoloRanked, Verifier, soloHandler } from './lib/solo.js';
import { qrText } from './lib/qr.js';
const HERE = path.dirname(fileURLToPath(import.meta.url));

/** private addresses first; virtual adapters (Docker, VirtualBox, WSL) last, other devices cannot reach those */
export function lanUrls(port, proto = 'http') { const l = []; for (const [name, as] of Object.entries(os.networkInterfaces())) for (const a of as || []) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) l.push([/docker|veth|vbox|virtual|vmnet|wsl|br-|utun|tailscale/i.test(name) ? 2 : a.address.startsWith('192.168.') ? 0 : 1, `${proto}://${a.address}:${port}`]); return l.sort((a, b) => a[0] - b[0]).map(x => x[1]); }

/** One IPv6 connection owns a whole /64 of addresses, so limits count that; IPv4 stays as it is. */
export function network(ip) { if (!ip.includes(':') || ip.includes('.')) return ip; const [a, b] = ip.split('%')[0].split('::'), l = a ? a.split(':') : [], r = b ? b.split(':') : []; return (b === undefined ? l : [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r]).slice(0, 4).map(x => (parseInt(x, 16) || 0).toString(16)).join(':') + '::/64'; }

export async function startServer(o = {}) {
  const E = process.env, cfg = { port: +(E.PORT ?? 8080), host: E.HOST || '0.0.0.0', dir: E.DATA_DIR || path.join(HERE, 'data'), store: E.STORE || 'auto', workers: +(E.WORKERS || 0) || undefined, publicUrl: (E.PUBLIC_URL || '').replace(/\/$/, ''), perIp: +(E.MAX_PER_IP || 60), proxy: E.TRUST_PROXY === '1', origins: (E.ALLOW_ORIGIN || '').split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean), perMinute: +(E.CONNECTS_PER_MINUTE || 120), maxOnline: +(E.MAX_ONLINE || 500), keepDays: +(E.KEEP_DAYS ?? 400), backups: +(E.KEEP_BACKUPS ?? 14), publicMultiplayer: E.PUBLIC_MULTIPLAYER === '1', insecureLan: E.INSECURE_LAN === '1', freeChat: E.FREE_CHAT === '1', keepReplays: +(E.KEEP_REPLAYS || 2000), solo: E.SOLO === '1', cert: E.TLS_CERT, key: E.TLS_KEY, quiet: false, opts: {}, ...o };
  const log = (...a) => { if (!cfg.quiet) console.log(new Date().toISOString().slice(11, 19), ...a); }, build = buildId(), sim = simId(), content = loadContent(), store = await openStore(cfg.dir, { kind: cfg.store }), rdir = cfg.dir && path.join(cfg.dir, 'replays'); if (rdir) fs.mkdirSync(rdir, { recursive: true });
  let hub; const pool = new Pool({ size: cfg.workers, build, limit: cfg.limit || limits({ dir: cfg.dir, max: +(E.MAX_MATCHES || 0) }), onMessage: m => hub?.fromPool(m) }), urls = [];
  const saveReplay = (id, r) => { if (!rdir) return; zlib.gzip(JSON.stringify(r), (e, b) => { if (e) return; fs.writeFile(path.join(rdir, id + '.json.gz'), b, () => { if (++saved % 50 === 1) prune(); }); }); }; let saved = 0;
  const prune = () => { try { const l = fs.readdirSync(rdir).map(f => [fs.statSync(path.join(rdir, f)).mtimeMs, f]).sort((a, b) => b[0] - a[0]); for (const [, f] of l.slice(cfg.keepReplays)) fs.unlinkSync(path.join(rdir, f)); } catch {} };
  hub = new Hub({ store, pool, content, build, log, urls, opts: { freeChat: cfg.freeChat, sim, maxOnline: cfg.maxOnline, keepDays: cfg.keepDays, saveReplay, ...cfg.opts, publicMultiplayer: cfg.publicMultiplayer } });
  // A copy of the ratings every day, the newest 14 are kept. They lie on the same disk: fetch one now and then (docs/SERVER.md, "Backups").
  const bdir = cfg.dir && cfg.backups > 0 && path.join(cfg.dir, 'backups'), backup = () => { if (!bdir) return null; try { fs.mkdirSync(bdir, { recursive: true }); const ext = store.kind === 'sqlite' ? 'db' : 'jsonl', f = path.join(bdir, `scrimyard-${new Date().toISOString().slice(0, 10)}.${ext}`); if (fs.existsSync(f)) return f; store.backup(f); for (const x of fs.readdirSync(bdir).filter(x => /^scrimyard-\d{4}/.test(x)).sort().slice(0, -cfg.backups)) fs.unlinkSync(path.join(bdir, x)); return f; } catch (e) { console.error('backup', e); return null; } }; const daily = setInterval(backup, 3600e3); daily.unref(); const soon = setTimeout(backup, 60e3); soon.unref();
  const solo = cfg.solo ? new SoloRanked({ store, content, verifier: new Verifier(), saveReplay: (id, text) => { if (rdir) fs.writeFile(path.join(rdir, id + '.sr1.txt'), text, () => { if (++saved % 50 === 1) prune(); }); } }) : null; if (solo) { const gone = store.removeAccount.bind(store); store.removeAccount = id => { solo.forget(id); gone(id); }; }
  const ipOf = q => network(cfg.proxy && String(q.headers['x-forwarded-for'] || '').split(',').at(-1).trim() || q.socket.remoteAddress || '?');
  const allowed = o => cfg.origins.includes(o), handler = webHandler({ online: () => hub.status(), allowed, build, publicMultiplayer: cfg.publicMultiplayer, solo: solo && soloHandler(solo), urls, requests: new Requests(cfg.dir), bugs: new Bugs(cfg.dir, { keep: +(E.BUG_KEEP || 200) }), ipOf, status: () => ({ online: hub.online(), build, sim, rooms: hub.rooms.size, ...pool.stats }) }), tls = cfg.cert && cfg.key, server = tls ? https.createServer({ cert: fs.readFileSync(cfg.cert), key: fs.readFileSync(cfg.key) }, handler) : http.createServer(handler);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false }), ips = new Map(), came = new Map(), often = ip => { const t = Date.now(), l = (came.get(ip) || []).filter(x => t - x < 60e3); l.push(t); came.set(ip, l); if (came.size > 5000) for (const [k, v] of came) if (t - v.at(-1) > 60e3) came.delete(k); return l.length > cfg.perMinute; }, refuse = (sock, line) => { sock.write(`HTTP/1.1 ${line}\r\nConnection: close\r\n\r\n`); sock.destroy(); };
  server.on('upgrade', (q, sock, head) => {
    sock.on('error', () => {}); const ip = ipOf(q); if (q.url.split('?')[0] !== '/ws') return refuse(sock, '404 Not Found');
    const or = q.headers.origin; if (or) { let host = null; try { host = new URL(or).host; } catch {} if (host !== q.headers.host && !allowed(or)) return refuse(sock, '403 Forbidden'); } if ((ips.get(ip) || 0) >= cfg.perIp || wss.clients.size >= cfg.maxOnline + 50 || often(ip)) return refuse(sock, '429 Too Many Requests');
    wss.handleUpgrade(q, sock, head, ws => {
      ips.set(ip, (ips.get(ip) || 0) + 1); const near = /^(::1|127\.|::ffff:127\.)/.test(sock.remoteAddress || ''), said = q.headers['x-forwarded-proto'], lan = cfg.insecureLan && !said && /^(::ffff:)?(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(sock.remoteAddress || ''), /* a test at home: passwords travel in the clear */ secure = !!tls || lan || (said ? (cfg.proxy || near) && String(said).split(',').at(-1).trim() === 'https' : near), conn = { ip, secure, send: t => { if (ws.readyState === 1) ws.send(t); }, close: (c, w) => { ws.close(c, w); setTimeout(() => ws.terminate(), 2000).unref(); }, buffered: () => ws.bufferedAmount }; hub.open(conn); ws.alive = true; const hello = setTimeout(() => { if (!conn.person && !conn.auth) ws.terminate(); }, 10000), idle = setTimeout(() => { if (!conn.person) ws.close(1000, 'idle'); }, 900e3); /* a quarter of an hour to choose a username */
      ws.on('pong', () => { ws.alive = true; }); ws.on('error', () => {}); ws.on('message', (d, bin) => { ws.alive = true; if (bin) return hub.bad(conn); hub.message(conn, d.toString()); }); ws.on('close', () => { clearTimeout(hello); clearTimeout(idle); const n = ips.get(ip) - 1; if (n > 0) ips.set(ip, n); else ips.delete(ip); hub.closed(conn); });
    });
  });
  const beat = setInterval(() => { for (const ws of wss.clients) { if (!ws.alive || ws.bufferedAmount > 2e6) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 8000), tick = setInterval(() => { try { hub.tick(); } catch (e) { console.error('tick', e); } }, 50);
  await new Promise((ok, bad) => { server.once('error', bad); server.listen(cfg.port, cfg.host, ok); }); const port = server.address().port; if (cfg.publicUrl) urls.push(cfg.publicUrl); else urls.push(...lanUrls(port, tls ? 'https' : 'http')); if (!urls.length) urls.push(`http://localhost:${port}`);
  return { server, hub, solo, pool, store, port, urls, build, sim, wss, backup, async close() { clearInterval(beat); clearInterval(daily); clearTimeout(soon); clearInterval(tick); hub.shutdown(); await new Promise(r => setTimeout(r, 100)); for (const c of wss.clients) c.terminate(); server.closeAllConnections?.(); await new Promise(r => server.close(r)); await pool.close(); await solo?.verifier.close(); store.close(); } };
}

/** the page with the big code, in this computer's browser: for people who start the server with a double click */
function open(url) { const [c, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]]; try { spawn(c, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch {} }

process.stdout.on('error', () => {});
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let s; try { s = await startServer(); } catch (e) { console.error(e.code === 'EADDRINUSE' ? `Port ${process.env.PORT || 8080} is in use. Try another one: PORT=8090 npm start` : e.code === 'STORE' ? e.message : e); process.exit(1); }
  console.log(`\nScrimyard server ${s.build}, ${s.pool.size} match ${s.pool.size === 1 ? 'thread' : 'threads'}, ${s.store.kind} storage, ${s.pool.total} ${s.pool.total === 1 ? 'match' : 'matches'} 2v2 at the same time (${s.pool.limit.from})\n\nOpen on phones and laptops on the same Wi-Fi:\n${s.urls.map(u => '  ' + u).join('\n')}\n\nOn this computer: http://localhost:${s.port}    Big code for a projector: http://localhost:${s.port}/host\n`); if (process.stdout.isTTY || process.env.QR === '1') console.log(qrText(s.urls[0])); console.log('Ctrl+C stops the server.\n'); if (process.env.OPEN === '1') open(`http://localhost:${s.port}/host`);
  let stopping = false; for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { if (stopping) process.exit(1); stopping = true; console.log('Stopping'); await s.close(); process.exit(0); }); process.on('SIGUSR2', () => { console.log('Update: waiting for the running matches'); s.hub.close(async () => { console.log('The field is empty, stopping'); await s.close(); process.exit(0); }); }); process.on('unhandledRejection', e => console.error('unhandled', e));
}
