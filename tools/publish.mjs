// npm run publish-page: packs src/ for the public page (GitHub Pages serves this repository as it is). Writes index.html and live/. docs/PUBLISH.md
//   --out DIR   leave the repository alone and put a whole copy of the site there, to try it
//   --src DIR   pack another checkout, for example an old commit
//   --site URL  address of the page, for the picture that messengers show
//   --robot-data-is-public   see robotGuard()
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { parseArgs } from 'node:util'; import { pack, BROWSERS } from './publish/cut.mjs';
const KEEP = 3, OWN = 'lambdabot'; // so many versions stay, for visitors whose page is open during an update; OWN: robot of the team, whose data is not all public
const { values: arg } = parseArgs({ options: { out: { type: 'string' }, src: { type: 'string' }, site: { type: 'string', default: 'https://n0tbond-tpham27.github.io/scrimyard/' }, 'robot-data-is-public': { type: 'boolean' } } });
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), root = path.resolve(arg.src || repo), out = path.resolve(arg.out || repo), at = (...p) => path.join(root, ...p), sum = (a, b) => createHash(a).update(b).digest('hex');
const notes = [], say = t => notes.push(t), stop = t => { console.error('Stopped, nothing written.\n' + t); process.exit(1); };
const esbuild = await import('esbuild').catch(() => stop('esbuild is missing. Run: npm install'));
const { forPlayers, simId } = await import(pathToFileURL(at('server/lib/content.js'))); // the same cut of the robot data and the same number of the simulation as on the server
const git = (dir, ...a) => { try { return execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 }); } catch { return null; } };
for (const f of ['src/page.html', 'assets/field/field.json', 'src/sim/robot.js']) if (fs.readFileSync(at(f), 'utf8').includes('\r')) stop(`${f} has Windows line ends, so the numbers of version and simulation would be wrong. Run: git config core.autocrlf false, then check the files out again.`);

// ---- what is public now: as committed. A build that was made and not committed does not count, so the tool can run again and again.
const was = f => git(repo, 'show', 'HEAD:live/' + f) ?? (fs.existsSync(path.join(repo, 'live', f)) ? fs.readFileSync(path.join(repo, 'live', f), 'utf8') : ''), lines = t => t.split('\n').map(s => s.trim()).filter(Boolean);
const [oldN, oldV] = was('number.txt').trim().split(' '), oldVersions = lines(was('versions.txt')), oldLibs = lines(was('libs.txt')), oldModels = JSON.parse(was('models.json') || '{}');

// ---- robots, models, field
const models = {}, robots = {}, kind = {}, big = {}; // big: robot -> its two models
const model = f => { const b = fs.readFileSync(at(f)), p = path.posix.parse(f), to = `live/models/${p.name}.${sum('sha1', b).slice(0, 8)}${p.ext}`; models[to] = b; return to; };
const ids = JSON.parse(fs.readFileSync(at('assets/robots/index.json'), 'utf8')); robots['robots/index.json'] = JSON.stringify(ids);
for (const id of ids) { const s = JSON.parse(forPlayers(`assets/robots/${id}.json`, fs.readFileSync(at(`assets/robots/${id}.json`)))); if (id === OWN) robotGuard(s, fs.readFileSync(at(s.glb))); big[id] = []; for (const k of ['glb', 'glbLo']) if (s[k]) { s[k] = model(s[k]); big[id].push(s[k]); kind[s[k]] = id + (k === 'glb' ? '' : '.lo'); } if (big[id].length === 1) big[id].push(big[id][0]); robots[`robots/${id}.json`] = JSON.stringify(s); }
const field = { 'assets/field/field.glb': model('assets/field/field.glb'), 'assets/field/field.json': model('assets/field/field.json') };
/** Parts of the team's robot are kept private. Its public data may not grow without somebody looking at it. */
function robotGuard(s, glb) {
  const paths = (o, p = '', r = new Set()) => { if (o && typeof o === 'object') for (const k in o) { const q = p + '/' + (Array.isArray(o) ? '*' : k); r.add(q); paths(o[k], q, r); } return r; }, f = path.join(repo, 'live', oldV || '-', 'robots', OWN + '.json'); if (arg['robot-data-is-public'] || !fs.existsSync(f)) return;
  const old = JSON.parse(fs.readFileSync(f, 'utf8')), known = paths(old), more = [...paths(s)].filter(p => !known.has(p)), glbNew = !path.basename(old.glb).includes(sum('sha1', glb).slice(0, 8));
  if (more.length || glbNew) stop(`The robot data of the team (assets/robots/${OWN}) holds more than the public page has today:\n${more.map(p => '  ' + p).join('\n')}${glbNew ? '\n  another 3D model' : ''}\nAsk the captain whether all of it may be public. If yes: npm run publish-page -- --robot-data-is-public`);
}

// ---- scripts and styles
const mini = async (code, loader) => (await esbuild.transform(code, { loader, minify: true, charset: 'utf8', target: BROWSERS })).code.trim();
const all = o => { const h = createHash('sha1'); for (const k of Object.keys(o).sort()) h.update(k).update(o[k]); return h.digest('hex'); };
const { lib, libs, files, online } = await pack({ esbuild, root, say, libName: o => 'lib-' + all(o).slice(0, 8) }).catch(e => stop(e.errors?.map(x => `${x.location?.file || ''} ${x.text}`).join('\n') || e.stack));
Object.assign(files, robots); const v = all(files).slice(0, 10), V = `live/${v}/`, n = v === oldV ? +oldN : (+oldN || 0) + 1;

// ---- index.html
const sha = b => sum('sha256', b).slice(0, 16), need = {}, more = {}, L = `live/${libs}/`, wasm = Object.keys(lib).find(f => f.endsWith('.wasm'));
for (const f of Object.keys(files).sort()) if (f === 'vi.js') more[V + f] = sha(files[f]), kind[V + f] = 'vi'; else if (!/\.map$|^modules\.json$/.test(f) && !online.includes(f)) need[V + f] = sha(files[f]);
for (const f of ['three.js', 'rapier.mjs', wasm]) need[L + f] = sha(lib[f]); for (const f of Object.values(field)) need[f] = sha(models[f]);
const pictures = d => fs.readdirSync(at(d)).filter(f => /\.(jpg|png|webp)$/.test(f)).sort().map(f => d + '/' + f); const vi = more[V + 'vi.js']; delete more[V + 'vi.js'];
for (const f of Object.values(big).flat()) more[f] = sha(models[f]); if (vi) more[V + 'vi.js'] = vi; for (const f of [...pictures('assets/robots'), ...pictures('assets/ui'), 'assets/sounds/index.json']) more[f] = sha(fs.readFileSync(at(f)));
const kinds = Object.fromEntries(Object.keys(more).filter(f => kind[f]).map(f => [f, kind[f]]));
const inline = async (id, fill = {}) => { let t = fs.readFileSync(path.join(repo, 'tools/publish', id + '.js'), 'utf8'); for (const k in fill) t = t.replaceAll(k, () => fill[k]); return `<script id="${id}">${await mini(t, 'js')}</script>`; };
const J = JSON.stringify, tag = (rel, href, x = '') => `<link rel="${rel}"${x} href="./${href}">`, fetched = f => tag('preload', f, ' as="fetch" crossorigin');
const head = [await inline('heal'), `<script type="importmap">\n${J({ imports: { three: `./${L}three.js`, rapier: `./${L}rapier.mjs` } })}\n</script>`, tag('modulepreload', V + 'boot.js'), tag('modulepreload', V + 'core.js'), tag('modulepreload', L + 'three.js'), tag('modulepreload', L + 'rapier.mjs').replace('>', ' fetchpriority="low">'), fetched(field['assets/field/field.json']), ...Object.keys(robots).map(f => fetched(V + f)),
  await inline('first', { __MODELS__: J(big), __STARTER__: ids.includes(OWN) ? OWN : ids[0], __LATER__: J([L + wasm, field['assets/field/field.glb']]) })];
const foot = [tag('stylesheet', V + 'style.css'), `<script id="robots">window.__robots=${J(V + 'robots/')},window.__files=${J(field)};</script>`, `<script type="application/json" id="files">${J({ v, n, need, more, kind: kinds })}</script>`, `<script type="module" src="./${V}boot.js" onerror="__heal({message:'module'},1)"></script>`, await inline('keep', { __VERSION__: J(v) })];
let page = fs.readFileSync(at('src/page.html'), 'utf8'); const swap = (what, by) => { let hit = 0; page = page.replace(what, (...m) => (hit++, typeof by === 'function' ? by(...m) : by)); if (hit !== 1) stop(`src/page.html has changed: ${what} is there ${hit} times, once is expected (tools/publish.mjs).`); };
const style = /<style>([^]*?)<\/style>/.exec(page)?.[1] ?? '', old = /<script id="old">([^]*?)<\/script>/.exec(page)?.[1] ?? '', [styleMin, oldMin] = [await mini(style, 'css'), await mini(old, 'js')];
swap(/<meta charset="utf-8">/, m => `${m}\n<meta name="scrimyard-sim" content="${simId()}">`); swap(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${arg.site}">`); swap(/(<meta property="og:image" content=")[^"]*?(assets\/[^"]*">)/, (_, a, b) => a + arg.site + b);
swap(/<link rel="stylesheet" href="\.\/src\/ui\/style\.css">\n/, ''); swap(/<style>[^]*?<\/style>/, () => `<style>${styleMin}</style>`); swap(/<script type="importmap">[^]*?<\/script>/, () => head.join('\n')); swap(/<script id="old">[^]*?<\/script>/, () => `<script id="old">${oldMin}</script>`); swap(/<script type="module" src="\.\/src\/main\.js"><\/script>/, () => foot.join('\n')); page = page.replace(/^ +/gm, '');
if (/\.\/(src|vendor)\//.test(page)) stop('src/page.html names another file in src or vendor, the tool does not know what to do with it.');

// ---- what stays: this version and the two before it, with their libraries and models
const versions = [v, ...oldVersions.filter(x => x !== v)].slice(0, KEEP), libList = [libs, ...oldLibs.filter(x => x !== libs)].slice(0, KEEP), modelsOf = Object.fromEntries(versions.map(x => [x, x === v ? Object.keys(models).sort() : oldModels[x] || []])), stay = new Set(Object.values(modelsOf).flat());
if (out !== repo) { fs.mkdirSync(out, { recursive: true }); for (const f of ['.nojekyll', 'sw.js', 'online.json', 'board.json', 'assets', 'live']) { const from = path.join(f === 'assets' ? root : repo, f); if (fs.existsSync(from)) fs.cpSync(from, path.join(out, f), { recursive: true }); } }
const live = path.join(out, 'live'), missing = [...versions.slice(1), ...libList.slice(1), ...[...stay].filter(f => !models[f]).map(f => f.slice(5))].filter(f => !fs.existsSync(path.join(live, f))); if (missing.length) stop(`live/ lacks ${missing.join(', ')}, which visitors may still use. Run: git checkout HEAD -- live`);
const put = (f, b) => { const p = path.join(out, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, b); };
for (const [dir, o] of [[V, files], [L, lib]]) { fs.rmSync(path.join(out, dir), { recursive: true, force: true }); for (const f in o) put(dir + f, o[f]); } for (const f in models) put(f, models[f]);
const from = Object.fromEntries(lines(was('from.txt')).map(l => [l.split(' ')[1], l])), commit = git(root, 'rev-parse', '--short', 'HEAD')?.trim() || 'unknown', dirty = git(root, 'status', '--porcelain', '--', 'src', 'vendor', 'assets', 'server/lib/content.js')?.trim();
if (v !== oldV || !from[v]) from[v] = `${n} ${v} ${commit}${dirty ? '+changes' : ''}`;
put('live/versions.txt', versions.join('\n') + '\n'); put('live/libs.txt', libList.join('\n') + '\n'); put('live/number.txt', `${n} ${v}\n`); put('live/models.json', JSON.stringify(modelsOf, null, 1).replace(/^ +/gm, '') + '\n'); put('live/from.txt', versions.map(x => from[x]).filter(Boolean).join('\n') + '\n'); put('index.html', page);
for (const d of fs.readdirSync(live, { withFileTypes: true })) if (d.isDirectory() && (/^[0-9a-f]{10}$/.test(d.name) && !versions.includes(d.name) || /^lib-[0-9a-f]{8}$/.test(d.name) && !libList.includes(d.name))) fs.rmSync(path.join(live, d.name), { recursive: true }); for (const f of fs.readdirSync(path.join(live, 'models'))) if (!stay.has('live/models/' + f)) fs.rmSync(path.join(live, 'models', f));

// ---- what the person should know
if (dirty) say('src, vendor or assets hold changes that are not committed, and they are in this build.');
const server = (() => { try { return JSON.parse(fs.readFileSync(path.join(repo, 'online.json'), 'utf8')).server?.trim() || ''; } catch { return ''; } })();
if (server) { const wire = +/\bWIRE = (\d+)/.exec(fs.readFileSync(at('src/net/wire.js'), 'utf8'))?.[1], s = await fetch(new URL('/api/online', server), { signal: AbortSignal.timeout(6000) }).then(r => r.json()).catch(() => null), [lo, hi] = Array.isArray(s?.wire) ? s.wire : [], pub = git(repo, 'show', 'HEAD:online.json');
  say(!s || lo === undefined ? `WARNING: online.json names ${server}, but it does not answer. Players see "Offline".` : wire < lo || wire > hi ? `WARNING: this page speaks language ${wire}, the server in online.json ${lo} to ${hi}. Players cannot play online, and a reload does not help. Empty "server" in online.json, or bring the server to the same commit.` : `online.json names ${server}: it speaks the language of this page (${wire}).`);
  if (pub && !JSON.parse(pub).server) say('WARNING: online.json is filled in, but not yet committed. Put it out only after this page is public, or visitors with the old page cannot play online.'); }
const mb = o => (Object.entries(o).filter(([f]) => !f.endsWith('.map')).reduce((a, [, b]) => a + Buffer.byteLength(b), 0) / 1e6).toFixed(1);
console.log(v === oldV ? `Build ${n}, version ${v}: the scripts are the ones that are public already.` : `Build ${n}, version ${v}, from commit ${commit}. Simulation ${simId()}.`); console.log(`${V} ${mb(files)} MB, ${L} ${mb(lib)} MB${oldLibs.includes(libs) ? ' (as before)' : ''}. Kept: ${versions.slice(1).join(', ')}.`); for (const t of notes) console.log('- ' + t);
console.log(out === repo ? 'Try it: node play.mjs, then http://localhost:8123/index.html. Public after: git add -A live index.html, commit, push to main.' : `A copy of the site is in ${out}.`);
