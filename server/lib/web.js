// Serves the game's own files, the host page and a tiny status API. Only listed folders are readable.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ROOT, forPlayers } from './content.js';
import { qrSvg } from './qr.js';
import { bugPost } from './bugs.js';
const HERE = fileURLToPath(new URL('../', import.meta.url)), TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', webmanifest: 'application/manifest+json', glb: 'model/gltf-binary', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2', wasm: 'application/wasm', txt: 'text/plain; charset=utf-8' };
const HEAD = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://raw.githubusercontent.com ws: wss: data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** POST api/robots: JSON up to 8 kB, only from our own pages */
function robotForm(q, s, send, requests, ipOf) {
  let own = false; try { own = !q.headers.origin || new URL(q.headers.origin).host === q.headers.host; } catch {} if (!own) return send(q, s, 403, TYPE.txt, 'Forbidden'); if (!/^application\/json/.test(q.headers['content-type'] || '')) return send(q, s, 415, TYPE.txt, 'Send JSON');
  let t = '', n = 0; q.setEncoding('utf8'); q.on('error', () => {}); q.on('data', d => { n += d.length; if (n <= 8000) t += d; }); q.on('end', () => { let code = 400; if (n > 8000) code = 413; else try { code = requests.add(JSON.parse(t), ipOf(q)); } catch (e) { if (!(e instanceof SyntaxError)) { console.error('robot form', e); code = 500; } } send(q, s, code, TYPE.json, JSON.stringify({ ok: code === 200 }), { 'cache-control': 'no-store' }); });
}
export function webHandler({ build, urls, status, publicMultiplayer = false, online = () => ({}), allowed = () => false, requests, bugs = null, solo = null, ipOf = q => q.socket.remoteAddress || '?' }) {
  const cache = new Map(), page = () => { // the page learns that it comes from a server, and gets local fonts
    const own = path.join(ROOT, 'src/page.html'); /* the public copy: its index.html is packed for the web page and knows no server */ let t = fs.readFileSync(fs.existsSync(own) ? own : path.join(ROOT, 'index.html'), 'utf8').replace(/<link[^>]+fonts\.(googleapis|gstatic)\.com[^>]*>\s*/g, ''); const extra = `<meta name="scrimyard-server" content="${build}">\n${publicMultiplayer ? '<meta name="scrimyard-public-multiplayer" content="1">\n' : ''}${fs.existsSync(path.join(HERE, 'fonts/fonts.css')) ? '<link rel="stylesheet" href="./server/fonts/fonts.css">\n' : ''}`; return t.replace(/<meta charset="utf-8">\s*/i, m => m + extra); };
  const send = (q, s, code, type, body, extra = {}) => { s.writeHead(code, { ...HEAD, 'content-type': type, 'content-length': Buffer.byteLength(body), ...extra }); s.end(q.method === 'HEAD' ? undefined : body); };
  const file = (rel) => { let base = ROOT; if (rel.startsWith('server/fonts/')) base = path.dirname(path.resolve(HERE)); else if (!/^(src|vendor|assets)\/|^board\.json$/.test(rel)) return null; const f = path.join(base, rel); return f.startsWith(base) && !/(^|\/)\./.test(rel) ? f : null; };
  return (q, s) => {
    try {
      if (solo && q.url.startsWith('/api/solo/')) return void solo(q, s);
      if (q.url.split('?')[0] === '/api/online') { const o = q.headers.origin; return send(q, s, 200, TYPE.json, JSON.stringify(online()), { 'cache-control': 'no-store', vary: 'origin', ...(o && allowed(o) ? { 'access-control-allow-origin': o, 'cross-origin-resource-policy': 'cross-origin' } : {}) }); } // the page on another address asks this first
      if (requests && q.method === 'POST' && q.url === '/api/robots') return robotForm(q, s, send, requests, ipOf);
      if (bugs && q.method === 'POST' && q.url === '/api/bugs') return bugPost(q, s, send, bugs, ipOf);
      if (q.method !== 'GET' && q.method !== 'HEAD') return send(q, s, 405, TYPE.txt, 'Method not allowed'); const u = new URL(q.url, 'http://x'); let rel; try { rel = decodeURIComponent(u.pathname).slice(1); } catch { return send(q, s, 400, TYPE.txt, 'Bad address'); }
      if (rel === '' || rel === 'index.html') return send(q, s, 200, TYPE.html, page(), { 'cache-control': 'no-cache' }); if (rel === 'healthz') return send(q, s, 200, TYPE.txt, 'ok'); if (rel === 'api/status') return send(q, s, 200, TYPE.json, JSON.stringify(status()), { 'cache-control': 'no-store' });
      if (rel === 'qr.svg') { const c = u.searchParams.get('join') || '', i = Math.max(0, Math.min(urls.length - 1, +u.searchParams.get('n') || 0)); return send(q, s, 200, TYPE.svg, qrSvg((urls[i] || 'http://localhost') + (/^[A-Z]{4}$/.test(c) ? '/?join=' + c : '')), { 'cache-control': 'no-store' }); }
      if (rel === 'host') return send(q, s, 200, TYPE.html, fs.readFileSync(path.join(HERE, 'host.html'), 'utf8').replace('<!--URLS-->', urls.map((x, i) => `<figure><img src="./qr.svg?n=${i}" alt="QR code for ${esc(x)}"><figcaption><a href="${esc(x)}">${esc(x)}</a></figcaption></figure>`).join('')), { 'cache-control': 'no-store' });
      const f = file(rel); let st; try { st = f && fs.statSync(f); } catch {} if (!st?.isFile()) return send(q, s, 404, TYPE.txt, 'Not found'); const ext = f.split('.').pop(), type = TYPE[ext] || 'application/octet-stream'; let c = cache.get(f);
      if (!c || c.m !== st.mtimeMs) { const b = forPlayers(rel, fs.readFileSync(f)); c = { m: st.mtimeMs, b, tag: `"${createHash('sha1').update(b).digest('base64url').slice(0, 16)}"`, z: /js|css|json|svg|glb/.test(ext) && b.length > 1000 ? zlib.gzipSync(b, { level: 6 }) : null }; cache.set(f, c); }
      const head = { etag: c.tag, 'cache-control': 'no-cache', vary: 'accept-encoding' }; if (q.headers['if-none-match'] === c.tag) { s.writeHead(304, { ...HEAD, ...head }); return s.end(); }
      if (c.z && c.z.length < c.b.length && /\bgzip\b/.test(q.headers['accept-encoding'] || '')) return send(q, s, 200, type, c.z, { ...head, 'content-encoding': 'gzip' }); send(q, s, 200, type, c.b, head);
    } catch (e) { console.error('http', q.url, e); if (!s.headersSent) send(q, s, 500, TYPE.txt, 'Something went wrong'); else s.end(); }
  };
}
