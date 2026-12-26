// Packs src/ into a few files, always cut at the same places, so that a visitor loads what the menu needs first and an update changes only the files it touches.
// Every module belongs to one chunk and has a number (live/<version>/modules.json). A chunk hands out all names of its modules under short ones: m1_0 is the first name of module 1 (numbers in base 36), n5r all of module 5r for import().
import fs from 'node:fs'; import path from 'node:path';

/** Chunk: the modules it begins with; what these import comes along. boot is on the loading screen, core is loaded by it for the menu and a match. */
export const CHUNKS = {
  boot: ['main.js'],
  core: ['render/assets.js', 'render/garageStage.js', 'ui/screens.js', 'ui/input.js', 'ui/home.js', 'ui/audio.js', 'ui/pad/index.js', 'game/autos.js', 'ui/play.js', 'aside/link.js', 'ui/progress/index.js', 'ui/analysis/index.js', 'ui/replay/index.js', 'ui/progress/licence.js', 'ui/progress/today.js'],
  online: ['ui/online.js'],
  ranked: ['ui/ranked/index.js'],
  modes: ['ui/modes/index.js', 'ui/modes/event.js', 'ui/modes/draft.js', 'ui/modes/records.js'],
  board: ['ui/board/index.js'],
  driving: ['ui/driving/index.js', 'ui/driving/part.js'],
  analysis: ['ui/analysis/live.js', 'ui/analysis/screen.js'],
  replay: ['replay/code.js', 'ui/replay/viewer.js', 'replay/old.js', 'ui/replay/list.js', 'ui/replay/share.js', 'ui/replay/sheets.js'],
  couch: ['ui/tourney/index.js', 'ui/couch/join.js'],
  engine: ['aside/engine.js'], lab: ['ui/lab/index.js'], legal: ['ui/legal.js'], live: ['ui/live.js'], music: ['ui/sound/music.js'], pads: ['ui/pad/db.js'], placeholderSpec: ['sim/placeholderSpec.js'], together: ['ui/together.js'], vi: ['ui/vi.js'],
};
/** Goes to the chunk "shared" with everything it imports, although only one chunk imports it by name: others ask for it with import(). */
const SHARED = ['net/hostLink.js', 'ranked/replay.js', 'ui/modes/drills.js', 'analysis/analyse.js', 'replay/store.js'];
/** Entry modules that may be gone or not there yet without a word: parts that existed only in some versions. */
const MAYBE = new Set(['ui/progress/licence.js', 'ui/progress/today.js', 'ui/modes/drills.js']);

/** The oldest browsers that start the game: those with import maps. The script "old" in src/page.html says the same. */
export const BROWSERS = ['chrome98', 'firefox108', 'safari16.4'];
const URLS = /new URL\((['"])(\.[^'"]+)\1, import\.meta\.url\)/g, IMPORTS = /\bimport\(\s*(['"])(\.[^'"]+)\1\s*\)/g;
const OUT = { bundle: true, minify: true, format: 'esm', target: BROWSERS, charset: 'utf8', legalComments: 'inline', write: false, logLevel: 'silent' };

/** root: folder with src and vendor. say(text): a remark for the person who publishes.
 *  → { lib: { file: content }, files: { file: content }, modules, online: files that are of no use without a connection }. libName(files) gives the folder of the libraries, whose address is part of the chunks. */
export async function pack({ esbuild, root, libName, say }) {
  const src = path.join(root, 'src'), here = p => path.relative(src, p).split(path.sep).join('/'), there = rel => path.join(src, rel), exists = rel => fs.existsSync(there(rel)), text = new Map(), read = rel => { if (!text.has(rel)) text.set(rel, fs.readFileSync(there(rel), 'utf8')); return text.get(rel); };
  const beside = (rel, p) => path.posix.normalize(path.posix.join(path.posix.dirname(rel), p));

  // ---- who imports what
  const g = await esbuild.build({ ...OUT, absWorkingDir: src, entryPoints: ['main.js'], splitting: true, outdir: 'x', metafile: true, external: ['three', 'three/*', 'rapier'] });
  const needs = {}, asked = new Set(); for (const [rel, m] of Object.entries(g.metafile.inputs)) { needs[rel] = []; for (const i of m.imports) if (!i.external) (i.kind === 'dynamic-import' ? asked.add(i.path) : needs[rel].push(i.path)); }
  const all = Object.keys(needs), walk = (from, seen, out = []) => { for (const m of from) if (!seen.has(m)) { seen.add(m); out.push(m); walk(needs[m], seen, out); } return out; };

  // ---- the cut
  const starts = Object.fromEntries(Object.entries(CHUNKS).map(([c, list]) => [c, list.filter(m => needs[m] || (MAYBE.has(m) || say(`src/${m}, a beginning of the chunk "${c}", is not part of the game any more (tools/publish/cut.mjs).`), false))]).filter(([, l]) => l.length));
  const { boot, core, ...rest } = starts, first = new Set(), chunks = { boot: walk(boot, first) }; chunks.core = walk(core, first);
  const reach = {}; const count = c => { for (const m of walk(rest[c], new Set(first))) (reach[m] ??= []).push(c); }; for (const c in rest) count(c);
  for (const m of asked) if (!first.has(m) && !reach[m] && !SHARED.includes(m)) { const c = path.basename(m, '.js').replace(/\W/g, '') + (starts[path.basename(m, '.js')] || m.endsWith('/index.js') ? '-' + m.replace(/\W/g, '') : ''); say(`src/${m} is loaded with import() and in no chunk yet: it gets its own, "${c}".`); rest[c] = [m]; count(c); }
  const common = new Set(walk(SHARED.filter(m => needs[m]), new Set(first))); for (const m in reach) if (reach[m].length > 1) common.add(m);
  chunks.shared = []; for (const c in rest) for (const m of walk(rest[c], new Set(first))) if (common.has(m) && !chunks.shared.includes(m)) chunks.shared.push(m); for (const m of common) if (!chunks.shared.includes(m)) chunks.shared.push(m);
  const done = new Set([...first, ...common]); for (const c of Object.keys(rest).sort()) { chunks[c] = walk(rest[c], done); if (!chunks[c].length) delete chunks[c]; }
  const home = {}, no = {}; let n = 0; for (const c in chunks) for (const m of chunks[c]) { home[m] = c; no[m] = (n++).toString(36); }
  const lost = all.filter(m => !home[m]); if (lost.length) throw new Error('In no chunk: ' + lost.join(', '));

  // ---- the names every module gives away
  const e = await esbuild.build({ ...OUT, absWorkingDir: src, entryPoints: all, outdir: 'x', outbase: '.', metafile: true, plugins: [{ name: 'alone', setup(b) { b.onResolve({ filter: /.*/ }, a => a.kind === 'entry-point' ? null : { path: a.path, external: true }); } }] });
  const names = {}; for (const o of Object.values(e.metafile.outputs)) names[o.entryPoint] = o.exports.sort(); for (const m of all) if (/\bexport\s*\*\s*from\b/.test(read(m))) throw new Error(`src/${m}: "export * from" hides the names from the publishing tool. Write them out.`);
  const alias = (m, i) => `m${no[m]}_${i.toString(36)}`, list = (m, f) => names[m].map((x, i) => f(x, alias(m, i))).join();
  const modules = {}; for (const c in chunks) for (const m of chunks[c]) modules[m] = [c, Object.fromEntries(names[m].map((x, i) => [x, alias(m, i)]))];

  // ---- the libraries: three.js with only what the game uses, rapier as it is
  const three = new Set(), addons = {}; for (const m of all) { for (const [, x] of read(m).matchAll(/\bTHREE\.([A-Za-z_]\w*)/g)) three.add(x); for (const [, what, from] of read(m).matchAll(/import\s*\{([^}]*)\}\s*from\s*['"](three(?:\/[^'"]*)?)['"]/g)) for (const x of what.split(',').map(s => s.trim().split(/\s+as\s+/)[0]).filter(Boolean)) from === 'three' ? three.add(x) : (addons[from] ??= new Set()).add(x); }
  const vendor = p => path.join(root, 'vendor', p === 'three' ? 'three.module.js' : p.replace('three/', ''));
  const t = await esbuild.build({ ...OUT, stdin: { contents: `export{${[...three].sort()}}from"three";` + Object.keys(addons).sort().map(a => `export{${[...addons[a]].sort()}}from"${a}";`).join(''), resolveDir: root }, outfile: 'three.js', plugins: [{ name: 'vendor', setup(b) { b.onResolve({ filter: /^three(\/|$)/ }, a => ({ path: vendor(a.path) })); } }] });
  const lib = { 'three.js': Buffer.from(t.outputFiles[0].contents) }; for (const f of fs.readdirSync(path.join(root, 'vendor')).filter(f => f.startsWith('rapier'))) lib[f] = fs.readFileSync(path.join(root, 'vendor', f)); const libs = libName(lib);

  // ---- chunks, workers, style sheets
  const files = {}, workers = {}, sheets = { 'ui/style.css': new Set(['boot']) }, chunkOf = c => './' + c + '.js';
  const addresses = (code, rel, c) => code.replace(URLS, (all, q, p) => {
    if (/\/vendor\/rapier\.mjs$/.test(p)) return `new URL("../${libs}/rapier.mjs",import.meta.url)`; const f = beside(rel, p); if (!exists(f)) return all; /* in a comment, or a mistake that the check of the finished files finds */
    if (f.endsWith('.css')) { (sheets[f] ??= new Set()).add(c); return `new URL("./${path.posix.basename(f)}",import.meta.url)`; }
    if (f.endsWith('.js')) { const w = path.posix.basename(path.posix.dirname(f)) + '-' + path.posix.basename(f); (workers[w] ??= { f, by: new Set() }).by.add(c); return `new URL("./${w}",import.meta.url)`; } throw new Error(`src/${rel}: what is ${p}?`);
  });
  const add = (name, r) => { const get = x => r.outputFiles.find(f => f.path.endsWith(x)); files[name + '.js'] = Buffer.from(get('.js').contents); files[name + '.js.map'] = JSON.stringify({ ...JSON.parse(get('.map').text), file: name + '.js' }); };
  const real = { ...OUT, absWorkingDir: root, sourcemap: true, sourcesContent: false }, into = name => path.join(root, 'live/x', name + '.js');
  for (const c in chunks) add(c, await esbuild.build({ ...real, outfile: into(c), stdin: { resolveDir: src, sourcefile: 'chunk', contents: chunks[c].map(m => (names[m].length ? `export{${list(m, (x, a) => `${x} as ${a}`)}}from"./${m}";` : `import"./${m}";`) + (asked.has(m) ? `export*as n${no[m]} from"./${m}";` : '')).join('') }, plugins: [{ name: 'cut', setup(b) {
    b.onResolve({ filter: /.*/ }, a => {
      if (a.kind === 'entry-point') return null; if (a.path === 'rapier' || a.path === 'three') return { path: a.path, external: true }; if (a.path.startsWith('three/addons/')) return { path: 'three', external: true };
      if (a.namespace === 'there' || a.kind === 'dynamic-import' && chunks[a.path.slice(2, -3)]) return { path: a.path, external: true };
      const m = here(path.resolve(a.resolveDir, a.path)); if (a.kind === 'dynamic-import' || !home[m]) return { errors: [{ text: `${a.path} is in no chunk` }] }; return home[m] === c ? { path: there(m) } : { path: m, namespace: 'there', sideEffects: !names[m].length || new RegExp(`import\\s*['"]${a.path.replaceAll('.', '\\.')}['"]`).test(read(here(a.importer))) }; // false: an import that nobody uses costs nothing
    });
    b.onLoad({ filter: /\.js$/, namespace: 'file' }, a => { const rel = here(a.path); return { loader: 'js', contents: addresses(read(rel), rel, c).replace(IMPORTS, (all, q, p) => { const m = beside(rel, p); return no[m] ? `import("${chunkOf(home[m])}").then(m=>m.n${no[m]})` : all; }) }; });
    b.onLoad({ filter: /.*/, namespace: 'there' }, a => ({ loader: 'js', contents: names[a.path].length ? `export{${list(a.path, (x, s) => `${s} as ${x}`)}}from"${chunkOf(home[a.path])}";` : `import"${chunkOf(home[a.path])}";` }));
  } }] }));
  for (const w in workers) { const r = await esbuild.build({ ...real, outfile: into(w.slice(0, -3)), entryPoints: [there(workers[w].f)] }); if (/\bnew URL\(["']\.|\bimport\(["']/.test(r.outputFiles.find(f => f.path.endsWith('.js')).text)) throw new Error(`src/${workers[w].f} loads another file. The publishing tool cannot do that in a worker yet.`); add(w.slice(0, -3), r); }
  for (const s in sheets) { const name = path.posix.basename(s); if (files[name]) throw new Error('Two style sheets with the name ' + name); const css = (await esbuild.transform(read(s), { loader: 'css', minify: true, charset: 'utf8', target: BROWSERS })).code; if (/url\((?!["']?(data:|https:))/.test(css)) throw new Error(`src/${s} names a file with url(). Use data: or set it from a script.`); files[name] = css; }
  files['modules.json'] = JSON.stringify(modules);

  // ---- do the pieces fit? Every name that one asks for must be in the other.
  await esbuild.build({ ...OUT, entryPoints: Object.keys(chunks).map(c => 'mem:' + c + '.js'), outdir: 'x', plugins: [{ name: 'fit', setup(b) { b.onResolve({ filter: /.*/ }, a => a.path === 'rapier' ? { path: a.path, external: true } : { path: a.path.replace(/^mem:|^\.\//, ''), namespace: 'mem' }); b.onLoad({ filter: /.*/, namespace: 'mem' }, a => { const f = a.path === 'three' ? lib['three.js'] : files[a.path]; return f ? { contents: f, loader: 'js' } : { errors: [{ text: 'there is no ' + a.path }] }; }); } }] })
    .then(r => { const bad = r.warnings.filter(w => /import-is-undefined/.test(w.id)); if (bad.length) throw new Error(bad.map(w => `${w.location?.file}: ${w.text}`).join('\n')); });

  const only = by => [...by].every(c => c === 'online'), online = ['online.js', 'aside-hostWorker.js', ...Object.keys(sheets).filter(s => only(sheets[s])).map(s => path.posix.basename(s)), ...Object.keys(workers).filter(w => only(workers[w].by))].filter(f => files[f]);
  return { lib, libs, files, modules, online };
}
