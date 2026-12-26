// The pictures of fit.mjs --pictures DIR: each robot with eight different hats from the front, and one from the player's chase camera (Chrome).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const ROOT = path.resolve(import.meta.dirname, '../..'), pp = createRequire(ROOT + '/package.json')('puppeteer-core'), T = { js: 'text/javascript', mjs: 'text/javascript', html: 'text/html', json: 'application/json' };
const page = `<!doctype html><style>body{margin:0;background:#3a2a16;color:#fff;font:600 16px sans-serif}p{margin:0;padding:6px 10px}canvas{display:block}</style><p id="t"></p><script type="importmap">{"imports":{"three":"/vendor/three.module.js","three/addons/":"/vendor/addons/"}}</script><script type="module">
import * as THREE from 'three'; import { RobotView } from '/src/render/robotView.js'; import { dress, BY_ID } from '/src/cosmetics/wear.js'; import { CameraRig } from '/src/render/cameras.js';
window.draw = async (id, pick, turn) => {
  const spec = await (await fetch('/assets/robots/' + id + '.json')).json(), all = [...BY_ID.values()], hats = pick.length ? pick.map(x => BY_ID.get(x)) : Array.from({ length: 8 }, (_, i) => all[(i * 7 + turn * 2) % all.length]);
  const R = window.R ||= new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(1200, 1110); R.outputColorSpace = THREE.SRGBColorSpace; document.body.append(R.domElement);
  const S = new THREE.Scene(); S.background = new THREE.Color(0xd9c9a8); S.add(new THREE.HemisphereLight(0xffffff, 0x8a7a60, 2)); const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(1, 2, .8); S.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x77736b, roughness: 1 })); floor.position.y = -.002; S.add(floor);
  const view = new RobotView(spec, { alliance: 'red', plate: String(spec.team), shadows: false }); if (!await view.load()) throw new Error('model'); S.add(view.group);
  document.getElementById('t').textContent = spec.name + ' from the front, last picture: the chase camera. ' + hats.map(h => h.name).join(', ');
  R.setScissorTest(true); const C = new THREE.PerspectiveCamera(30, 400 / 370, .02, 20), rig = new CameraRig(); rig.set('chase'); C.position.set(...(id === 'lambdabot' ? [1.05, .95, 1.15] : [1.45, .7, .42])); C.lookAt(0, .27, 0); // from the front; Chilicola a little from the side and above, or the launcher stands before the hat
  const shot = (i, cam) => { const x = i % 3 * 400, y = (2 - (i / 3 | 0)) * 370; R.setViewport(x, y, 400, 370); R.setScissor(x, y, 400, 370); R.render(S, cam); };
  hats.forEach((h, i) => { const worn = dress(view, { hat: h.id }); worn.frame(0, null, '', true); shot(i, C); if (i === 7) { rig.update(1, { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), yaw: 0, alliance: 'red', slot: 1, spec, centric: 'robot', fov: 50, aspect: 400 / 370 }); shot(8, rig.cam); } worn.dispose(); });
};
window.ready = true;</script>`;
export async function pictures(dir, pick) {
  fs.mkdirSync(dir, { recursive: true });
  const srv = http.createServer((q, a) => { const p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') { a.setHeader('content-type', 'text/html'); return a.end(page); } const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { a.statusCode = 404; return a.end(); } a.setHeader('content-type', T[f.split('.').pop()] || 'application/octet-stream'); fs.createReadStream(f).pipe(a); }).listen(0, '127.0.0.1');
  await new Promise(r => srv.once('listening', r)); const b = await pp.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const p = await b.newPage(); p.on('pageerror', e => console.log('error', String(e).slice(0, 300))); await p.setViewport({ width: 1200, height: 1150 }); await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction(() => window.ready, { timeout: 60000 });
    const ids = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/robots/index.json'))); for (let i = 0; i < ids.length; i++) { await p.evaluate((id, l, t) => window.draw(id, l, t), ids[i], pick || [], i + 1); const out = path.join(dir, `fit-${ids[i]}.png`); await p.screenshot({ path: out }); console.log(out); }
  } finally { await b.close(); srv.close(); }
}
