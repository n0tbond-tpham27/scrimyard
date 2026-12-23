// Plays the working copy on this computer: node play.mjs [port]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { spawn } from 'node:child_process';
const root = path.dirname(fileURLToPath(import.meta.url)), port = +process.argv[2] || 8123;
const mime = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', webmanifest: 'application/manifest+json', css: 'text/css', svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2', wasm: 'application/wasm', glb: 'model/gltf-binary' };
http.createServer((q, s) => { let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch { s.writeHead(400); return s.end(); }
  const f = path.join(root, u === '/' ? 'src/page.html' : u.endsWith('/') ? u + 'index.html' : u); if (!f.startsWith(root + path.sep)) { s.writeHead(403); return s.end(); }
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); return s.end('not found'); } s.writeHead(200, { 'content-type': mime[path.extname(f).slice(1)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(d); }); })
  .listen(port, '127.0.0.1', () => { const url = `http://localhost:${port}/`; console.log('Playing at ' + url + '  (Ctrl+C to stop)'); if (!process.env.NO_OPEN) spawn(process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open', [url], { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); });
